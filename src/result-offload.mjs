// @ts-check
// Large-result & failed-job report offloading for DSH workers.
//
// Deliberately imports ONLY Node built-ins and ./summary-parser.mjs (zero
// @deepseek-ai/* imports) so the MCP server remains completely decoupled from
// host-realm SDK modules.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseWorkerSummary } from './summary-parser.mjs';

// Pure-character inline threshold (the primary policy). Independent of the
// legacy token budget below: 20_000 characters is a human-scale answer, while
// 1500 output tokens used to cut perfectly usable replies short.
export const DEFAULT_INLINE_MAX_CHARS = 20_000;
// Legacy token/char thresholds, kept exported so older callers and tests keep
// resolving these symbols instead of crashing on a missing import.
export const DEFAULT_OUTPUT_TOKEN_LIMIT = 1500;
export const DEFAULT_CHAR_LIMIT = 4000;
export const PARTIAL_RESULT_PREVIEW_LIMIT = 1200;

// Report index bounds: enough headings to navigate a report, and a tail
// excerpt short enough to inline next to the summary.
const REPORT_INDEX_MAX_HEADINGS = 60;
const REPORT_INDEX_TAIL_MAX_CHARS = 600;

const DEFAULT_FS_OPS = {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
};

const FALLBACK_ERROR_CODES = new Set(['EACCES', 'EPERM', 'EROFS', 'ENOTDIR', 'EBADF', 'EIO']);

/**
 * Resolve effective offload thresholds.
 * When `inlineLimit` (positive integer) is specified, it sets the output-token
 * threshold directly and scales the character threshold proportionally
 * (`round(inlineLimit * 4000 / 1500)`), so `inlineLimit = 1500` reproduces the
 * exact default `(1500 tokens, 4000 chars)`.
 */
export function resolveOffloadLimits(inlineLimit) {
  if (inlineLimit === undefined || inlineLimit === null) {
    return { tokenLimit: DEFAULT_OUTPUT_TOKEN_LIMIT, charLimit: DEFAULT_CHAR_LIMIT };
  }
  if (!Number.isInteger(inlineLimit) || inlineLimit <= 0) {
    throw new RangeError(`inline_limit must be a positive integer (got ${JSON.stringify(inlineLimit)})`);
  }
  const charLimit = Math.max(1, Math.round((inlineLimit * DEFAULT_CHAR_LIMIT) / DEFAULT_OUTPUT_TOKEN_LIMIT));
  return { tokenLimit: inlineLimit, charLimit };
}

/** Coerce any result value to the text that will actually be measured/written. */
function toResultText(result) {
  if (typeof result === 'string') return result;
  return result == null ? '' : String(result);
}

/**
 * Validate the pure-character threshold: an integer >= -1 (0 forces offload,
 * -1 forbids it, positive values are a real character budget).
 */
function resolveInlineMaxChars(inlineMaxChars) {
  if (!Number.isInteger(inlineMaxChars) || inlineMaxChars < -1) {
    throw new RangeError(
      `inline_max_chars must be an integer >= -1 (got ${JSON.stringify(inlineMaxChars)})`,
    );
  }
  return inlineMaxChars;
}

/**
 * True when the result must be offloaded to a report file.
 *
 * Precedence (exactly five levels):
 *   1. `fullReply === true` or `inlineMaxChars === -1` -> false (never offload).
 *   2. `inlineMaxChars === 0` -> true (always offload).
 *   3. `inlineMaxChars` given -> pure-character test `text.length > inlineMaxChars`.
 *   4. only legacy `inlineLimit` given -> the old token/char double threshold.
 *   5. neither given -> pure-character test against DEFAULT_INLINE_MAX_CHARS.
 */
/**
 * @param {{ result?: unknown, tokens?: { output?: number } | null, inlineLimit?: number | null, inlineMaxChars?: number | null, fullReply?: boolean }} [options]
 */
export function shouldOffloadResult({ result, tokens, inlineLimit, inlineMaxChars, fullReply } = {}) {
  const text = toResultText(result);

  // (1) Explicit opt-out: whole reply travels inline, no report file.
  if (fullReply === true || inlineMaxChars === -1) return false;

  // (2) Explicit opt-in: always write a report.
  if (inlineMaxChars === 0) return true;

  // (3) Character budget named directly.
  if (inlineMaxChars !== undefined && inlineMaxChars !== null) {
    const limit = resolveInlineMaxChars(inlineMaxChars);
    return text.length > limit;
  }

  // (4) Backwards compatibility: the legacy token/char thresholds.
  if (inlineLimit !== undefined && inlineLimit !== null) {
    const { tokenLimit, charLimit } = resolveOffloadLimits(inlineLimit);
    const outputTokens = typeof tokens?.output === 'number' && Number.isFinite(tokens.output)
      ? tokens.output
      : null;
    return (outputTokens !== null && outputTokens > tokenLimit) || text.length > charLimit;
  }

  // (5) Default: pure-character threshold.
  return text.length > DEFAULT_INLINE_MAX_CHARS;
}

/**
 * Build a navigation index for a report that has already been written.
 *
 * Every line number is 1-based and derived from the exact markdown string on
 * disk (same string, same split), so `start_line` / `end_line` map straight
 * onto what `read_file` reports. Headings inside fenced code blocks are never
 * treated as headings.
 */
export function buildReportIndex(markdown, reportPath) {
  const content = String(markdown ?? '');
  const lines = content.split(/\r?\n/);
  const total_chars = content.length;
  const total_lines = lines.length;

  const allHeadings = [];
  let fenceChar = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = /^\s*(```|~~~)/.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (fenceChar === null) {
        fenceChar = marker;
        continue;
      }
      if (marker === fenceChar) {
        fenceChar = null;
        continue;
      }
    }
    if (fenceChar !== null) continue; // inside a fence: headings are literal text
    const headingMatch = /^(#{1,3})\s+(.+?)\s*#*$/.exec(line);
    if (!headingMatch) continue;
    allHeadings.push({
      level: headingMatch[1].length,
      title: headingMatch[2].trim(),
      start_line: i + 1,
      end_line: total_lines,
    });
  }

  // A section ends where the next sibling-or-shallower heading begins.
  for (let i = 0; i < allHeadings.length; i += 1) {
    const current = allHeadings[i];
    let next = null;
    for (let j = i + 1; j < allHeadings.length; j += 1) {
      if (allHeadings[j].level <= current.level) {
        next = allHeadings[j];
        break;
      }
    }
    current.end_line = next ? next.start_line - 1 : total_lines;
  }

  const headingsTruncated = allHeadings.length > REPORT_INDEX_MAX_HEADINGS;
  const headings = headingsTruncated
    ? allHeadings.slice(0, REPORT_INDEX_MAX_HEADINGS)
    : allHeadings;

  return {
    path: reportPath,
    total_chars,
    total_lines,
    headings,
    ...(headingsTruncated ? { headings_truncated: true } : {}),
    tail_summary: buildTailSummary(lines),
  };
}

/** Last one or two non-empty paragraphs of the report, capped in length. */
function buildTailSummary(lines) {
  const paragraphs = [];
  let current = [];
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (line.trim() === '') {
      if (current.length > 0) {
        paragraphs.push(current.slice().reverse().join('\n'));
        current = [];
        if (paragraphs.length >= 2) break;
      }
      continue;
    }
    current.push(line);
  }
  if (current.length > 0 && paragraphs.length < 2) {
    paragraphs.push(current.slice().reverse().join('\n'));
  }
  const summary = paragraphs.slice().reverse().join('\n\n').trim();
  return summary.length > REPORT_INDEX_TAIL_MAX_CHARS
    ? summary.slice(0, REPORT_INDEX_TAIL_MAX_CHARS)
    : summary;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** @param {Date | number} [date] */
export function formatReportTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return (
    `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`
    + `-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`
  );
}

function sanitizeSegment(value, fallback = 'item') {
  const cleaned = String(value ?? '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^\.+/, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

export function workspaceSlug(cwd) {
  const resolved = resolve(String(cwd || process.cwd()));
  const base = sanitizeSegment(basename(resolved) || 'workspace', 'workspace').slice(0, 40);
  const hash = createHash('sha256').update(resolved).digest('hex').slice(0, 8);
  return `${base}-${hash}`;
}

/**
 * @param {{ cwd?: string, reportDir?: string }} [options]
 */
export function resolveReportTarget({ cwd, reportDir } = {}) {
  const workDir = resolve(String(cwd || process.cwd()));
  const defaultDir = resolve(workDir, '.dsh-reports');
  const configured = typeof reportDir === 'string' ? reportDir.trim() : '';
  const targetDir = configured ? resolve(workDir, configured) : defaultDir;
  return {
    workDir,
    targetDir,
    isDefaultDotReports: targetDir === defaultDir,
  };
}

/**
 * @param {{ fallbackRoot?: string, env?: Record<string, any>, homeDir?: string }} [options]
 */
export function resolveFallbackReportsRoot({ fallbackRoot, env, homeDir } = {}) {
  if (typeof fallbackRoot === 'string' && fallbackRoot.trim() !== '') {
    return resolve(fallbackRoot.trim());
  }
  const home = homeDir ?? env?.HOME ?? env?.USERPROFILE ?? homedir();
  return join(resolve(home), '.config', 'dsh-crew', 'reports');
}

/**
 * Idempotently ensure `<workDir>/.gitignore` ignores `.dsh-reports/`.
 * Never throws if `.gitignore` itself cannot be updated.
 */
export function ensureGitignoreHasReports(workDir, fsOps = DEFAULT_FS_OPS) {
  const gitignorePath = join(workDir, '.gitignore');
  try {
    if (fsOps.existsSync(gitignorePath)) {
      const existing = fsOps.readFileSync(gitignorePath, 'utf8');
      const lines = existing.split(/\r?\n/).map((line) => line.trim());
      if (lines.some((line) => /^\/?\.dsh-reports\/?$/.test(line))) {
        return { updated: false, path: gitignorePath };
      }
      const prefix = existing.length === 0 || existing.endsWith('\n') ? '' : '\n';
      fsOps.writeFileSync(gitignorePath, `${existing}${prefix}.dsh-reports/\n`, 'utf8');
      return { updated: true, path: gitignorePath };
    }
    fsOps.writeFileSync(gitignorePath, '.dsh-reports/\n', 'utf8');
    return { updated: true, path: gitignorePath };
  } catch {
    return { updated: false, path: gitignorePath };
  }
}

function assertDirWritable(dir, fsOps) {
  fsOps.mkdirSync(dir, { recursive: true });
  const probe = join(dir, `.dsh-write-probe-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  fsOps.writeFileSync(probe, '', { flag: 'wx' });
  try {
    fsOps.unlinkSync(probe);
  } catch {
    // Best-effort cleanup of probe file.
  }
}

function isWriteFallbackError(err) {
  if (!err) return false;
  if (FALLBACK_ERROR_CODES.has(err.code)) return true;
  return /EACCES|EPERM|EROFS|permission denied|read-only/i.test(String(err.message ?? err));
}

/** Compact, single-line rendering of an arbitrary blocked-action value. */
function describeBlockedAction(blockedAction) {
  if (blockedAction == null) return null;
  if (typeof blockedAction === 'string') {
    const trimmed = blockedAction.trim();
    return trimmed === '' ? null : trimmed.replace(/\s+/g, ' ');
  }
  try {
    const json = JSON.stringify(blockedAction);
    if (typeof json === 'string') return json;
  } catch {
    // Fall through to String() for cyclic / otherwise unserialisable values.
  }
  return String(blockedAction).replace(/\s+/g, ' ');
}

/**
 * @param {any} job
 * @param {{ summaryMissing?: boolean }} [options]
 */
export function formatReportMarkdown(job, { summaryMissing } = {}) {
  const tokens = job?.tokens ?? {};
  const lines = [
    `# DSH Worker Report: ${job?.id ?? 'unknown'}`,
    '',
    `- status: ${job?.status ?? 'unknown'}`,
    `- stopReason: ${job?.stopReason ?? 'none'}`,
    `- tier: ${job?.tier ?? 'n/a'}`,
    `- model: ${job?.model ?? 'n/a'}`,
    `- provider: ${job?.provider ?? 'n/a'}`,
    `- effort: ${job?.effort ?? 'n/a'}`,
    `- mode: ${job?.mode ?? 'n/a'}`,
    `- permission: ${job?.permission ?? 'n/a'}`,
    `- effective_sandbox_mode: ${job?.effective_sandbox_mode ?? 'n/a'}`,
    `- preset: ${job?.preset ?? 'n/a'}`,
    `- cwd: ${job?.cwd ?? 'n/a'}`,
  ];
  // Persistent sessions: name the session and the turn so a stored report can
  // be traced back to the conversation it came from.
  if (job?.sessionId) lines.push(`- sessionId: ${job.sessionId}`);
  if (job?.turnIndex != null) lines.push(`- turnIndex: ${job.turnIndex}`);
  lines.push(
    `- tokens: input=${tokens.input ?? 0}, output=${tokens.output ?? 0}, reasoning=${tokens.reasoning ?? 0}`,
    `- toolCalls: ${job?.toolCalls ?? 0}`,
    `- startedAt: ${job?.startedAt ?? 'n/a'}`,
    `- endedAt: ${job?.endedAt ?? 'n/a'}`,
    `- summary_missing: ${Boolean(summaryMissing)}`,
  );
  // Phase 1/2 observability fields, appended only when the job actually carries
  // them so older job shapes produce byte-identical reports.
  if (job?.durationMs != null) lines.push(`- durationMs: ${job.durationMs}`);
  if (job?.lastTool) lines.push(`- lastTool: ${job.lastTool}`);
  if (job?.lastEventAt) lines.push(`- lastEventAt: ${job.lastEventAt}`);
  if (job?.dispose_timed_out != null) lines.push(`- dispose_timed_out: ${Boolean(job.dispose_timed_out)}`);
  const blockedAction = describeBlockedAction(job?.blockedAction);
  if (blockedAction) lines.push(`- blockedAction: ${blockedAction}`);
  if (Array.isArray(job?.modifiedFiles) && job.modifiedFiles.length > 0) {
    lines.push('- modifiedFiles:', ...job.modifiedFiles.map((file) => `  - ${file}`));
  }
  if (job?.error) lines.push(`- error: ${job.error}`);
  lines.push('', '## Full Output', '');
  const body = typeof job?.result === 'string' ? job.result : (job?.result == null ? '' : String(job.result));
  lines.push(body || '_No output captured._', '');
  return lines.join('\n');
}

/**
 * Write `markdown` as a report for `job`, falling back to the per-workspace
 * report root when the primary directory is not writable.
 *
 * Exported because the HUB now writes a report at settlement time, and it must
 * use the exact same path/fallback/.gitignore rules as the MCP-layer offload —
 * two implementations of "where does a report live" would drift.
 *
 * @param {{
 *   job: any,
 *   markdown: string,
 *   reportDir?: string,
 *   fallbackRoot?: string,
 *   env?: Record<string, any>,
 *   homeDir?: string,
 *   now?: Date | number,
 *   fsOps?: typeof DEFAULT_FS_OPS,
 * }} options
 */
export function writeReportWithFallback({
  job,
  markdown,
  reportDir,
  fallbackRoot,
  env,
  homeDir,
  now,
  fsOps = DEFAULT_FS_OPS,
}) {
  const stamp = formatReportTimestamp(now);
  const safeId = sanitizeSegment(job?.id, 'job');
  const fileName = `${stamp}-${safeId}.md`;
  const { workDir, targetDir, isDefaultDotReports } = resolveReportTarget({ cwd: job?.cwd, reportDir });
  const primaryPath = join(targetDir, fileName);

  try {
    assertDirWritable(targetDir, fsOps);
    fsOps.writeFileSync(primaryPath, markdown, 'utf8');
    if (isDefaultDotReports) ensureGitignoreHasReports(workDir, fsOps);
    return { reportPath: primaryPath, usedFallback: false };
  } catch (err) {
    if (!isWriteFallbackError(err)) throw err;
  }

  const fbRoot = resolveFallbackReportsRoot({ fallbackRoot, env, homeDir });
  const fbDir = join(fbRoot, workspaceSlug(workDir));
  const fbPath = join(fbDir, fileName);
  fsOps.mkdirSync(dirname(fbPath), { recursive: true });
  fsOps.writeFileSync(fbPath, markdown, 'utf8');
  return { reportPath: fbPath, usedFallback: true };
}

/**
 * Process a settled worker job view.
 *
 * Options: `{ inlineLimit, inlineMaxChars, fullReply, reportDir, cwd,
 * fallbackRoot, env, homeDir, now, fsOps }`. `inlineMaxChars` is the
 * pure-character policy (0 = always offload, -1 = never offload, positive =
 * character budget); the legacy `inlineLimit` token/char policy still applies
 * when `inlineMaxChars` is not supplied.
 *
 * - Always extracts `{ summary, summary_missing }` via `parseWorkerSummary`.
 * - For `status === 'done'` within the inline threshold: returns inline
 *   `result` + `summary` + `summary_missing` (no file written).
 * - For `status === 'done'` above the threshold: writes the report, then
 *   returns `report_path`, `report_index`, `summary`, `summary_missing` and
 *   omits `result` unless the caller asked for the full reply.
 * - For non-`'done'` settled jobs (`failed`, `cancelled`, `needs_input`, etc.):
 *   always writes the report and returns status/error/stopReason plus
 *   `report_path`, `report_index`, `summary`, `summary_missing`, and a partial
 *   `result` capped at `min(charCap, PARTIAL_RESULT_PREVIEW_LIMIT)` unless
 *   `fullReply === true` / `inlineMaxChars === -1`, in which case the partial
 *   result is returned verbatim.
 * @param {any} view
 * @param {Record<string, any>} [options]
 */
export function offloadWorkerResult(view, options = {}) {
  if (!view || typeof view !== 'object' || view.status === 'running' || !view.id) {
    return view;
  }

  const { inlineLimit, inlineMaxChars, fullReply = false } = options;
  // `options.cwd` fills in for a view that does not carry one, so the report
  // still lands under the dispatching workspace.
  const targetView = view.cwd == null && options.cwd != null
    ? { ...view, cwd: options.cwd }
    : view;

  const noOffload = fullReply === true || inlineMaxChars === -1;
  const rawResult = toResultText(view.result);

  const { summary, summary_missing } = parseWorkerSummary(rawResult, { permission: view.permission });
  const isSuccess = view.status === 'done';
  const exceedsLimit = shouldOffloadResult({
    result: rawResult,
    tokens: view.tokens,
    inlineLimit,
    inlineMaxChars,
    fullReply,
  });

  if (isSuccess && !exceedsLimit) {
    return {
      ...view,
      summary,
      summary_missing,
    };
  }

  const markdown = formatReportMarkdown(targetView, { summaryMissing: summary_missing });
  const { reportPath } = writeReportWithFallback({
    job: targetView,
    markdown,
    reportDir: options.reportDir,
    fallbackRoot: options.fallbackRoot,
    env: options.env,
    homeDir: options.homeDir,
    now: options.now,
    fsOps: options.fsOps,
  });

  const reportIndex = buildReportIndex(markdown, reportPath);

  const out = {
    ...view,
    report_path: reportPath,
    report_index: reportIndex,
    summary,
    summary_missing,
  };

  // The caller asked for the whole result inline: keep it verbatim, report or
  // no report.
  if (noOffload) {
    return out;
  }

  if (isSuccess) {
    delete out.result;
    return out;
  }

  // Failed / non-done job: preserve short partial output verbatim, or provide a
  // bounded preview when the partial output is overlong.
  let positiveCharCap;
  if (inlineMaxChars > 0) {
    positiveCharCap = inlineMaxChars;
  } else if (inlineMaxChars === 0) {
    // Forced offload: no character budget was named by the caller.
    positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
  } else if (inlineLimit !== undefined && inlineLimit !== null) {
    positiveCharCap = resolveOffloadLimits(inlineLimit).charLimit;
  } else {
    positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
  }
  const previewCap = Math.min(positiveCharCap, PARTIAL_RESULT_PREVIEW_LIMIT);
  if (typeof out.result === 'string' && out.result.length > previewCap) {
    out.result = `${out.result.slice(0, previewCap)}… [truncated; see report_path / report_index]`;
  }
  return out;
}
