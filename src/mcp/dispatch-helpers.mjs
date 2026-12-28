// @ts-check
// Shared pure helpers extracted from swarm-dispatch.mjs (L-28).
// Realm-isolated: Node built-ins and local pure modules only.

import { isAbsolute } from 'node:path';
import { redactHubUrl } from './hub-router.mjs';

export const MAX_POLL_SLICE_SECONDS = 60;

// H-01: strict hub job id format (prevents path traversal / query / fragment injection).
export const HUB_JOB_ID_RE = /^hub-[A-Za-z0-9._-]+$/;

/**
 * Validate a `hub-*` job id strictly at the MCP boundary (H-01).
 * Rejects `/`, `\`, `?`, `#`, `..`, whitespace, or control chars.
 */
export function isValidHubJobId(jobId) {
  if (typeof jobId !== 'string') return false;
  if (!HUB_JOB_ID_RE.test(jobId)) return false;
  return !jobId.includes('..');
}

// M-04: reject NUL / C0 / C1 control characters in report_dir.
// eslint-disable-next-line no-control-regex
const REPORT_DIR_CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * Validate session `report_dir` at the MCP boundary (M-04).
 * Empty string resets to `<cwd>/.dsh-reports`. Non-empty values must be safe
 * relative subdirectories without control chars, NUL, drive letters, or `..`
 * path segments escaping the workspace.
 */
export function validateReportDir(reportDir) {
  if (reportDir === undefined || reportDir === null) return { ok: true, value: '' };
  if (typeof reportDir !== 'string') return { ok: false, error: 'report_dir must be a string' };
  if (reportDir === '') return { ok: true, value: '' };
  if (REPORT_DIR_CONTROL_RE.test(reportDir)) {
    return { ok: false, error: 'report_dir must not contain control characters' };
  }
  const trimmed = reportDir.trim();
  if (trimmed === '') return { ok: true, value: '' };
  if (isAbsolute(trimmed) || /^[A-Za-z]:/.test(trimmed) || trimmed.startsWith('\\\\') || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    return { ok: false, error: 'report_dir must be a relative subdirectory inside the workspace' };
  }
  const parts = trimmed.replace(/\\/g, '/').split('/');
  if (parts.some((p) => p === '..')) {
    return { ok: false, error: 'report_dir must not traverse outside the workspace (".." is forbidden)' };
  }
  return { ok: true, value: trimmed };
}

/**
 * L-05: sanitize manually-edited invalid `inline_max_chars` so post-success
 * formatting never throws RangeError.
 */
export function sanitizeInlineMaxChars(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < -1) return undefined;
  return value;
}

/**
 * Shell-quote a token for watch_cmd output. Safe for simple IDs/URLs (left
 * unquoted) and escapes quotes/metacharacters when present.
 */
export function quoteWatchToken(text) {
  const value = String(text ?? '');
  return /[\s"'`$&|;<>()^%]/.test(value)
    ? `"${value.replace(/(["$`])/g, '\\$1')}"`
    : value;
}

/**
 * M-08: build a Hub-only `dsh-watch.mjs` command.
 * Filters out local `cli-*` IDs; returns `null` when no Hub IDs remain.
 */
export function buildWatchCommand(watchScript, ids, pinnedUrl) {
  const hubIds = (Array.isArray(ids) ? ids : []).filter(
    (id) => typeof id === 'string' && id.startsWith('hub-'),
  );
  if (hubIds.length === 0) return null;
  const script = quoteWatchToken(watchScript);
  const pin = typeof pinnedUrl === 'string' && pinnedUrl !== '' ? ` --hub-url ${quoteWatchToken(pinnedUrl)}` : '';
  return `node ${script} --job ${quoteWatchToken(hubIds.join(','))} --mode any --coalesce 0 --deadline 0${pin}`;
}

export function hubFields(hubInfo) {
  return hubInfo
    ? { hub_target: hubInfo.kind ?? null, hub_url: redactHubUrl(hubInfo.url) }
    : {};
}

export function buildHubPayload(item, { orchestrator, cfg, persistent = false }) {
  const { perm, merged } = item;
  return {
    task: item.taskWithContract,
    tier: item.tier,
    effort: item.effort,
    cwd: item.workDir,
    ...(typeof merged.workspace_id === 'string' && merged.workspace_id.trim() !== ''
      ? { workspace_id: merged.workspace_id.trim() }
      : {}),
    source: orchestrator,
    preset: item.effectivePreset,
    permission: perm.permission,
    allow_concurrent_cwd: item.allowConcurrent,
    maxPermission: perm.childMaxPermission,
    ...item.binding,
    ...(persistent ? { persistent: true } : {}),
    report_dir: cfg.report_dir,
    inline_max_chars: merged.inline_max_chars !== undefined ? merged.inline_max_chars : cfg.inline_max_chars,
    ...(merged.inline_limit === undefined ? {} : { inline_limit: merged.inline_limit }),
    ...(merged.full_reply === undefined ? {} : { full_reply: merged.full_reply }),
    stall_timeout_sec: merged.stall_timeout_sec ?? cfg.stall_timeout_sec,
    on_approval: merged.on_approval ?? cfg.on_approval,
    max_steps: merged.max_steps !== undefined ? merged.max_steps : cfg.max_steps,
    max_output_tokens: merged.max_output_tokens !== undefined ? merged.max_output_tokens : cfg.max_output_tokens,
    origin_chain: item.origin.chain,
    origin_depth: item.origin.depth,
  };
}

export function resultOptionsFor(item, sessionConfig) {
  return {
    inline_limit: item.merged.inline_limit,
    inline_max_chars: item.merged.inline_max_chars,
    full_reply: item.merged.full_reply,
    sessionConfig,
  };
}

/**
 * M-07: structured error envelope returned when waiting fails AFTER the Hub
 * already accepted the job(s), preserving identifiers, partial results, and
 * recovery guidance while locks remain safely tracked.
 */
export function buildWaitFailurePayload({
  err,
  jobId = null,
  jobIds = null,
  sessionId = null,
  hubInfo = null,
  results = null,
  watchScript = null,
}) {
  const ids = Array.isArray(jobIds) && jobIds.length > 0
    ? jobIds
    : (typeof jobId === 'string' && jobId !== '' ? [jobId] : []);
  const watchCmd = watchScript && ids.length > 0
    ? buildWatchCommand(watchScript, ids, hubInfo?.url)
    : null;
  return {
    ok: false,
    error: `hub wait failed after dispatch was accepted: ${err?.message ?? String(err)}`,
    code: 'HUB_WAIT_FAILED',
    retryable: true,
    ...(jobId ? { job_id: jobId } : {}),
    ...(ids.length > 0 ? { job_ids: ids } : {}),
    ...(sessionId ? { session_id: sessionId } : {}),
    ...hubFields(hubInfo),
    ...(Array.isArray(results) && results.length > 0 ? { partial_results: results } : {}),
    ...(watchCmd ? { watch_cmd: watchCmd } : {}),
    note: 'The job(s) were already accepted by the Hub and locks stay tracked until settled or confirmed gone. Use watch_cmd or dsh_worker_result to retrieve results.',
  };
}
