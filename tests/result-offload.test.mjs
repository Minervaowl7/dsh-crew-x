import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// Isolate HOME / USERPROFILE before importing any config-reading module so
// tests never touch the real %USERPROFILE%\.config\dsh-crew\.
const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-offload-home-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;

const {
  DEFAULT_OUTPUT_TOKEN_LIMIT,
  DEFAULT_CHAR_LIMIT,
  DEFAULT_INLINE_MAX_CHARS,
  resolveOffloadLimits,
  shouldOffloadResult,
  buildReportIndex,
  ensureGitignoreHasReports,
  offloadWorkerResult,
} = await import('../src/result-offload.mjs');

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  rmSync(ISOLATED_HOME, { recursive: true, force: true });
});

test('result-offload.mjs keeps strict realm isolation (zero @deepseek-ai/* imports)', () => {
  const src = readFileSync(join(ROOT, 'src', 'result-offload.mjs'), 'utf8');
  assert.equal(/(?:from|import\s*\()\s*['"]@deepseek-ai\//.test(src), false);
});

test('resolveOffloadLimits keeps the legacy token/char thresholds for inline_limit callers', () => {
  assert.deepEqual(resolveOffloadLimits(), {
    tokenLimit: DEFAULT_OUTPUT_TOKEN_LIMIT,
    charLimit: DEFAULT_CHAR_LIMIT,
  });
  assert.deepEqual(resolveOffloadLimits(1500), { tokenLimit: 1500, charLimit: 4000 });
  assert.deepEqual(resolveOffloadLimits(300), { tokenLimit: 300, charLimit: 800 });
  assert.throws(() => resolveOffloadLimits(0), RangeError);
  assert.throws(() => resolveOffloadLimits(-5), RangeError);
  assert.throws(() => resolveOffloadLimits(12.5), RangeError);
});

test('default policy is a pure 50,000-character budget, independent of output tokens', () => {
  assert.equal(DEFAULT_INLINE_MAX_CHARS, 50_000);

  // Token counts no longer drive the default decision...
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(8_000), tokens: { output: 2_500 } }), false);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(50_000), tokens: { output: 99_999 } }), false);
  // ...characters do, and the boundary is exact (> 50_000).
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(50_001) }), true);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(51_000), tokens: { output: 1 } }), true);
  assert.equal(shouldOffloadResult({ result: '' }), false);

  // An out-of-range char budget is a caller error, not a silent fallback.
  assert.throws(() => shouldOffloadResult({ result: 'x', inlineMaxChars: -2 }), RangeError);
  assert.throws(() => shouldOffloadResult({ result: 'x', inlineMaxChars: 1.5 }), RangeError);

  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-default-'));
  const opts = { now: new Date(2026, 10, 22, 12, 0, 0), fallbackRoot: join(ISOLATED_HOME, 'fb') };

  // 8,000 chars + 2,500 output tokens: one-step passthrough, no report at all.
  const eightK = 'a'.repeat(8_000);
  const passthrough = offloadWorkerResult({
    id: 'job-8k',
    status: 'done',
    stopReason: 'completed',
    tier: 'pro',
    cwd: ws,
    mode: 'standalone',
    permission: 'workspace-write',
    tokens: { input: 100, output: 2500, reasoning: 0 },
    toolCalls: 1,
    result: eightK,
  }, opts);
  assert.equal(passthrough.result, eightK);
  assert.equal(passthrough.report_path, undefined);
  assert.equal(passthrough.report_index, undefined);
  assert.equal(passthrough.summary_missing, true); // no summary block in this body
  assert.equal(existsSync(join(ws, '.dsh-reports')), false);

  // Exactly 50,000 chars still travels inline.
  const exactlyFiftyK = offloadWorkerResult({
    id: 'job-50k',
    status: 'done',
    cwd: ws,
    tokens: { input: 1, output: 9_000, reasoning: 0 },
    result: 'b'.repeat(50_000),
  }, opts);
  assert.equal(exactlyFiftyK.result.length, 50_000);
  assert.equal(exactlyFiftyK.report_path, undefined);
  assert.equal(existsSync(join(ws, '.dsh-reports')), false);

  // 50,001 chars is the first offloaded size.
  const overByOne = offloadWorkerResult({
    id: 'job-50k1',
    status: 'done',
    cwd: ws,
    tokens: { input: 1, output: 1, reasoning: 0 },
    toolCalls: 0,
    result: 'c'.repeat(50_001),
  }, opts);
  assert.equal('result' in overByOne, false);
  assert.equal(isAbsolute(overByOne.report_path), true);
  assert.equal(existsSync(overByOne.report_path), true);
  assert.equal(overByOne.report_index.path, overByOne.report_path);
  assert.ok(overByOne.report_index.total_chars > 50_001);
  assert.ok(readFileSync(overByOne.report_path, 'utf8').includes('c'.repeat(50_001)));

  // 51,000 chars (the size every "large" fixture uses) offloads too.
  const overByThousand = offloadWorkerResult({
    id: 'job-51k',
    status: 'done',
    cwd: ws,
    tokens: { input: 1, output: 1, reasoning: 0 },
    result: 'd'.repeat(51_000),
  }, opts);
  assert.equal('result' in overByThousand, false);
  assert.equal(overByThousand.report_index.path, overByThousand.report_path);
  assert.ok(readFileSync(overByThousand.report_path, 'utf8').includes('d'.repeat(51_000)));
});

test('offload precedence: full_reply / -1 forbid offload, 0 forces it, inline_max_chars outranks inline_limit', () => {
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(50_000), fullReply: true }), false);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(50_000), inlineMaxChars: -1 }), false);
  assert.equal(shouldOffloadResult({ result: '', inlineMaxChars: 0 }), true);
  assert.equal(shouldOffloadResult({ result: 'tiny', inlineMaxChars: 0 }), true);
  // Level 1 (full_reply) is checked before level 2 (forced offload).
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(50_000), inlineMaxChars: 0, fullReply: true }), false);
  // Level 3 (explicit char budget) wins over the legacy token threshold.
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(50), inlineLimit: 10, inlineMaxChars: 100 }), false);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(101), inlineLimit: 1_000_000, inlineMaxChars: 100 }), true);
});

test('small done results stay inline with parsed summary and create no report file', () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-small-'));
  const view = {
    id: 'hub-small-1',
    status: 'done',
    stopReason: 'completed',
    tier: 'flash',
    model: 'deepseek-v4-flash',
    provider: 'deepseek-official',
    effort: 'max',
    cwd: ws,
    mode: 'hub',
    permission: 'read-only',
    effective_sandbox_mode: 'read-only',
    preset: 'minimal',
    tokens: { input: 100, output: 120, reasoning: 0 },
    toolCalls: 1,
    result: 'VERDICT: PASS\nFINDINGS:\n- none\n\nLooks clean.',
  };

  const out = offloadWorkerResult(view, { fallbackRoot: join(ISOLATED_HOME, 'fb') });
  assert.equal(out.result, view.result);
  assert.equal(out.report_path, undefined);
  assert.equal(out.summary_missing, false);
  assert.equal(out.summary.type, 'read-only');
  assert.equal(out.summary.verdict, 'PASS');
  assert.deepEqual(out.summary.findings, []);
  assert.equal(existsSync(join(ws, '.dsh-reports')), false);
});

test('done results over the 50,000-char default offload to <cwd>/.dsh-reports, keep .gitignore idempotent, and omit result unless fullReply', () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-large-'));
  writeFileSync(join(ws, '.gitignore'), 'node_modules/', 'utf8'); // deliberately no trailing newline

  const longBody = 'x'.repeat(51_000);
  const view = {
    id: 'job-large-1',
    status: 'done',
    stopReason: 'completed',
    tier: 'pro',
    model: 'deepseek-v4-pro',
    provider: 'deepseek-official',
    effort: 'max',
    cwd: ws,
    mode: 'standalone',
    permission: 'workspace-write',
    effective_sandbox_mode: 'workspace-write',
    preset: 'default',
    tokens: { input: 200, output: 1800, reasoning: 50 },
    toolCalls: 4,
    result: `CHANGED:\n- src/a.mjs\nVERIFIED:\n- npm test (pass)\nUNVERIFIED:\n- none\n\n${longBody}`,
  };

  const fixedNow = new Date(2026, 10, 22, 15, 30, 45);
  const opts = { now: fixedNow, fallbackRoot: join(ISOLATED_HOME, 'fb') };
  const out = offloadWorkerResult(view, opts);

  assert.equal('result' in out, false);
  assert.equal(isAbsolute(out.report_path), true);
  assert.equal(out.report_path, join(ws, '.dsh-reports', '20261122-153045-job-large-1.md'));
  assert.equal(existsSync(out.report_path), true);
  const fileText = readFileSync(out.report_path, 'utf8');
  assert.ok(fileText.includes(longBody));
  assert.equal(out.report_index.path, out.report_path);
  assert.equal(out.report_index.total_lines, fileText.split(/\r?\n/).length);
  assert.ok(out.report_index.headings.some((h) => h.title === 'Full Output'));
  assert.equal(out.summary_missing, false);
  assert.deepEqual(out.summary.changed, ['src/a.mjs']);
  assert.equal(out.tokens.output, 1800);
  assert.equal(out.toolCalls, 4);

  const giAfterFirst = readFileSync(join(ws, '.gitignore'), 'utf8');
  assert.equal(giAfterFirst, 'node_modules/\n.dsh-reports/\n');

  // A second large offload (new id) must NOT duplicate .dsh-reports/ in .gitignore.
  const out2 = offloadWorkerResult({ ...view, id: 'job-large-2' }, opts);
  assert.equal(out2.report_path, join(ws, '.dsh-reports', '20261122-153045-job-large-2.md'));
  assert.equal(existsSync(out2.report_path), true);
  assert.equal(readFileSync(join(ws, '.gitignore'), 'utf8'), 'node_modules/\n.dsh-reports/\n');

  // full_reply: true is level 1 of the precedence ladder: a done job keeps the
  // whole result inline and writes nothing at all.
  const outFull = offloadWorkerResult({ ...view, id: 'job-large-3' }, { ...opts, fullReply: true });
  assert.equal(outFull.status, 'done');
  assert.equal(outFull.result, view.result);
  assert.equal(outFull.report_path, undefined);
  assert.equal(outFull.report_index, undefined);
  assert.equal(existsSync(join(ws, '.dsh-reports', '20261122-153045-job-large-3.md')), false);
  assert.equal(readFileSync(join(ws, '.gitignore'), 'utf8'), 'node_modules/\n.dsh-reports/\n');

  // ensureGitignoreHasReports creates .gitignore when missing and recognizes .dsh-reports without trailing slash.
  const wsNoGi = mkdtempSync(join(ISOLATED_HOME, 'ws-nogi-'));
  assert.equal(ensureGitignoreHasReports(wsNoGi).updated, true);
  assert.equal(readFileSync(join(wsNoGi, '.gitignore'), 'utf8'), '.dsh-reports/\n');
  writeFileSync(join(wsNoGi, '.gitignore'), '.dsh-reports\n', 'utf8');
  assert.equal(ensureGitignoreHasReports(wsNoGi).updated, false);
});

test('unwritable primary directory falls back safely to isolated fallbackRoot/<workspace-slug>/', () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-ro-'));
  const fbRoot = join(ISOLATED_HOME, 'isolated-reports-root');
  const baseView = {
    id: 'hub-fb-1',
    status: 'done',
    stopReason: 'completed',
    tier: 'flash',
    cwd: ws,
    mode: 'hub',
    permission: 'read-only',
    tokens: { input: 50, output: 2000, reasoning: 0 },
    toolCalls: 2,
    result: `VERDICT: PASS\nFINDINGS:\n- none\n\n${'e'.repeat(51_000)}`,
  };

  // Simulate EACCES on primary directory while allowing fallbackRoot writes.
  const fsOps = {
    existsSync,
    readFileSync,
    unlinkSync,
    mkdirSync(dir, opts) {
      if (resolve(dir).startsWith(resolve(ws))) {
        const err = new Error('permission denied');
        err.code = 'EACCES';
        throw err;
      }
      return mkdirSync(dir, opts);
    },
    writeFileSync(file, data, opts) {
      if (resolve(file).startsWith(resolve(ws))) {
        const err = new Error('permission denied');
        err.code = 'EACCES';
        throw err;
      }
      return writeFileSync(file, data, opts);
    },
  };

  // Triggered by the default 50,000-char policy (the 2,000 output tokens alone
  // would no longer offload anything).
  const out = offloadWorkerResult(baseView, {
    fallbackRoot: fbRoot,
    now: new Date(2026, 10, 22, 9, 5, 3),
    fsOps,
  });

  assert.equal('result' in out, false);
  assert.ok(out.report_path.startsWith(fbRoot), `expected ${out.report_path} under ${fbRoot}`);
  assert.match(out.report_path, /20261122-090503-hub-fb-1\.md$/);
  assert.equal(existsSync(out.report_path), true);
  assert.equal(out.report_index.path, out.report_path);
  assert.equal(existsSync(join(ws, '.gitignore')), false);

  // inline_max_chars: 0 forces the same fallback path for an otherwise tiny reply.
  const forced = offloadWorkerResult(
    { ...baseView, id: 'hub-fb-2', result: 'VERDICT: PASS\nFINDINGS:\n- none\n' },
    { inlineMaxChars: 0, fallbackRoot: fbRoot, now: new Date(2026, 10, 22, 9, 5, 4), fsOps },
  );
  assert.equal('result' in forced, false);
  assert.ok(forced.report_path.startsWith(fbRoot), `expected ${forced.report_path} under ${fbRoot}`);
  assert.match(forced.report_path, /20261122-090504-hub-fb-2\.md$/);
  assert.equal(existsSync(forced.report_path), true);
});

test('failed jobs always write report_path and preserve error, stopReason, and short or truncated partial result', () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-fail-'));
  const shortFailed = offloadWorkerResult({
    id: 'job-fail-1',
    status: 'failed',
    error: 'tool crashed',
    stopReason: 'error',
    tier: 'flash',
    cwd: ws,
    mode: 'standalone',
    permission: 'workspace-write',
    tokens: { input: 10, output: 25, reasoning: 0 },
    toolCalls: 1,
    result: 'partial output before crash',
  });

  assert.equal(shortFailed.error, 'tool crashed');
  assert.equal(shortFailed.stopReason, 'error');
  assert.equal(shortFailed.result, 'partial output before crash');
  assert.equal(shortFailed.summary_missing, true);
  assert.equal(existsSync(shortFailed.report_path), true);
  const reportText = readFileSync(shortFailed.report_path, 'utf8');
  assert.match(reportText, /- error: tool crashed/);
  assert.match(reportText, /partial output before crash/);
  assert.ok(shortFailed.report_index);

  const longPartial = 'z'.repeat(2000);
  const longFailed = offloadWorkerResult({
    id: 'job-fail-2',
    status: 'failed',
    error: 'max_tokens',
    stopReason: 'max_tokens',
    cwd: ws,
    permission: 'workspace-write',
    tokens: { input: 10, output: 1900, reasoning: 0 },
    result: longPartial,
  });
  assert.match(longFailed.result, /… \[truncated; see report_path \/ report_index\]$/);
  assert.ok(longFailed.result.length < longPartial.length);
  assert.ok(readFileSync(longFailed.report_path, 'utf8').includes(longPartial));

  // A diagnostic report is still written when the caller asks for the full
  // reply (or pins -1), but the partial result must come back verbatim.
  const longPartialFull = 'q'.repeat(3_000);
  const failedFull = offloadWorkerResult({
    id: 'job-fail-3',
    status: 'failed',
    error: 'boom',
    stopReason: 'error',
    cwd: ws,
    permission: 'workspace-write',
    tokens: { input: 1, output: 1, reasoning: 0 },
    result: longPartialFull,
  }, { fullReply: true, now: new Date(2026, 10, 22, 9, 30, 0) });
  assert.equal(failedFull.status, 'failed');
  assert.equal(failedFull.result, longPartialFull);
  assert.equal(failedFull.result.length, 3_000);
  assert.equal(existsSync(failedFull.report_path), true);
  assert.match(readFileSync(failedFull.report_path, 'utf8'), /- error: boom/);
  assert.ok(failedFull.report_index);
  assert.equal(failedFull.report_index.path, failedFull.report_path);

  const failedNoOffload = offloadWorkerResult({
    id: 'job-fail-4',
    status: 'failed',
    error: 'boom',
    stopReason: 'error',
    cwd: ws,
    permission: 'workspace-write',
    tokens: { input: 1, output: 1, reasoning: 0 },
    result: longPartialFull,
  }, { inlineMaxChars: -1, now: new Date(2026, 10, 22, 9, 30, 1) });
  assert.equal(failedNoOffload.result, longPartialFull);
  assert.equal(existsSync(failedNoOffload.report_path), true);
});

test('inline_max_chars: 0 forces offload with exact 1-based heading lines and fenced code excluded', () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-index-'));
  const id = 'job-index-1';
  // Multi-level headings plus ``` and ~~~ fences whose bodies contain
  // `# not a heading` / `## fence comment` — none of which may be indexed.
  const body = [
    '# Alpha',
    'alpha intro paragraph',
    '',
    '## Alpha One',
    'alpha one body',
    '',
    '```bash',
    '# not a heading',
    'echo hi',
    '## fence comment',
    '```',
    '',
    'alpha one after fence',
    '',
    '### Alpha One Detail',
    'detail body',
    '',
    '## Alpha Two',
    'alpha two body',
    '',
    '~~~js',
    '# not a heading',
    '## fence comment',
    '~~~',
    '',
    'alpha two after fence',
    '',
    '# Beta',
    'beta body',
  ].join('\n');

  const out = offloadWorkerResult({
    id,
    status: 'done',
    stopReason: 'completed',
    tier: 'pro',
    cwd: ws,
    mode: 'standalone',
    permission: 'workspace-write',
    tokens: { input: 1, output: 1, reasoning: 0 },
    toolCalls: 0,
    result: body,
  }, { inlineMaxChars: 0, now: new Date(2026, 10, 22, 16, 0, 0), fallbackRoot: join(ISOLATED_HOME, 'fb') });

  // Forced offload despite a short reply: result is dropped for a done job.
  assert.equal('result' in out, false);
  assert.equal(isAbsolute(out.report_path), true);
  assert.equal(existsSync(out.report_path), true);

  const markdown = readFileSync(out.report_path, 'utf8');
  const lines = markdown.split(/\r?\n/);
  const index = out.report_index;
  assert.equal(index.path, out.report_path);
  assert.equal(index.total_lines, lines.length);
  assert.equal(index.total_chars, markdown.length);
  // The primitive is deterministic over the exact on-disk string.
  assert.deepEqual(index, buildReportIndex(markdown, out.report_path));

  const headingRe = /^(#{1,3})\s+(.+?)\s*#*$/;
  const titles = index.headings.map((h) => h.title);
  assert.deepEqual(titles, [
    `DSH Worker Report: ${id}`,
    'Full Output',
    'Alpha',
    'Alpha One',
    'Alpha One Detail',
    'Alpha Two',
    'Beta',
  ]);
  // Fenced lines stay literal text: never collected as headings.
  assert.equal(titles.includes('not a heading'), false);
  assert.equal(titles.includes('fence comment'), false);
  assert.equal(index.headings_truncated, undefined);

  // Every start_line points at the literal heading text on disk (1-based).
  for (const h of index.headings) {
    const line = lines[h.start_line - 1];
    assert.notEqual(line, undefined, `line ${h.start_line} is missing`);
    const m = headingRe.exec(line);
    assert.ok(m, `line ${h.start_line} is not a heading: ${JSON.stringify(line)}`);
    assert.equal(m[1].length, h.level, `level mismatch at line ${h.start_line}`);
    assert.equal(m[2].trim(), h.title, `title mismatch at line ${h.start_line}`);
    assert.equal(line, `${'#'.repeat(h.level)} ${h.title}`, `raw heading mismatch at line ${h.start_line}`);
  }

  // end_line is the line before the next sibling-or-shallower heading, or EOF.
  for (let i = 0; i < index.headings.length; i += 1) {
    const h = index.headings[i];
    const next = index.headings.slice(i + 1).find((other) => other.level <= h.level);
    assert.equal(
      h.end_line,
      next ? next.start_line - 1 : lines.length,
      `end_line for ${JSON.stringify(h.title)}`,
    );
    assert.ok(h.end_line >= h.start_line, `end_line before start_line for ${JSON.stringify(h.title)}`);
  }

  // Spot checks on the exact structure the report shape produces.
  const byTitle = new Map(index.headings.map((h) => [h.title, h]));
  const alpha = byTitle.get('Alpha');
  assert.equal(lines[alpha.start_line - 1], '# Alpha');
  assert.equal(alpha.level, 1);
  assert.equal(alpha.end_line, byTitle.get('Beta').start_line - 1);

  const fullOutput = byTitle.get('Full Output');
  assert.equal(lines[fullOutput.start_line - 1], '## Full Output');
  assert.equal(fullOutput.end_line, alpha.start_line - 1);

  const detail = byTitle.get('Alpha One Detail');
  assert.equal(lines[detail.start_line - 1], '### Alpha One Detail');
  assert.equal(detail.end_line, byTitle.get('Alpha Two').start_line - 1);

  // A section also swallows its own subsections: Alpha One ends where Alpha Two
  // begins, not where its child `### Alpha One Detail` begins.
  const alphaOne = byTitle.get('Alpha One');
  assert.equal(lines[alphaOne.start_line - 1], '## Alpha One');
  assert.equal(alphaOne.end_line, byTitle.get('Alpha Two').start_line - 1);

  // The fenced comments still exist verbatim on disk — only the index ignores them.
  assert.ok(lines.includes('# not a heading'));
  assert.ok(lines.includes('## fence comment'));

  assert.equal(typeof index.tail_summary, 'string');
  assert.ok(index.tail_summary.length > 0);
  assert.ok(index.tail_summary.length <= 600, `tail_summary too long: ${index.tail_summary.length}`);
  assert.ok(index.tail_summary.includes('beta body'));
});

test('inline_max_chars: -1 never offloads, even for a 30,000-character reply', () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-neg-'));
  const big = 'w'.repeat(30_000);

  assert.equal(shouldOffloadResult({ result: big, tokens: { output: 99_999 }, inlineMaxChars: -1 }), false);

  const out = offloadWorkerResult({
    id: 'job-neg-1',
    status: 'done',
    stopReason: 'completed',
    tier: 'pro',
    cwd: ws,
    mode: 'standalone',
    permission: 'workspace-write',
    tokens: { input: 1, output: 99_999, reasoning: 0 },
    toolCalls: 3,
    result: big,
  }, { inlineMaxChars: -1, fallbackRoot: join(ISOLATED_HOME, 'fb') });

  assert.equal(out.result, big);
  assert.equal(out.result.length, 30_000);
  assert.equal(out.report_path, undefined);
  assert.equal(out.report_index, undefined);
  assert.equal(typeof out.summary_missing, 'boolean');
  assert.equal(existsSync(join(ws, '.dsh-reports')), false);
});

test('legacy inline_limit keeps the old token/char double threshold end-to-end', () => {
  // Decision level: `inlineLimit` given and `inlineMaxChars` absent reproduces
  // the original (token > limit) OR (chars > derived limit) contract.
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(4000), tokens: { output: 1500 }, inlineLimit: 1500 }), false);
  assert.equal(shouldOffloadResult({ result: 'short', tokens: { output: 1501 }, inlineLimit: 1500 }), true);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(4001), tokens: undefined, inlineLimit: 1500 }), true);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(800), tokens: { output: 300 }, inlineLimit: 300 }), false);
  assert.equal(shouldOffloadResult({ result: 'a'.repeat(801), tokens: { output: 10 }, inlineLimit: 300 }), true);
  assert.equal(shouldOffloadResult({ result: 'short', tokens: { output: 301 }, inlineLimit: 300 }), true);

  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-legacy-'));
  const opts = { now: new Date(2026, 10, 22, 17, 0, 0), fallbackRoot: join(ISOLATED_HOME, 'fb') };
  const reply = 'a'.repeat(5_000);

  // Without inline_limit the pure-char default keeps a 5,000-char reply inline,
  // even though it burns far more than 1,500 output tokens.
  const inlineOut = offloadWorkerResult({
    id: 'job-legacy-1',
    status: 'done',
    cwd: ws,
    permission: 'workspace-write',
    tokens: { input: 1, output: 9_000, reasoning: 0 },
    result: reply,
  }, opts);
  assert.equal(inlineOut.result, reply);
  assert.equal(inlineOut.report_path, undefined);
  assert.equal(existsSync(join(ws, '.dsh-reports')), false);

  // With inline_limit: 1500 the derived 4,000-char cap still offloads it.
  const legacyOut = offloadWorkerResult({
    id: 'job-legacy-2',
    status: 'done',
    cwd: ws,
    permission: 'workspace-write',
    tokens: { input: 1, output: 10, reasoning: 0 },
    result: reply,
  }, { ...opts, inlineLimit: 1500 });
  assert.equal('result' in legacyOut, false);
  assert.equal(existsSync(legacyOut.report_path), true);
  assert.ok(readFileSync(legacyOut.report_path, 'utf8').includes(reply));

  // The token half of the legacy threshold still fires on its own.
  const legacyTokenOut = offloadWorkerResult({
    id: 'job-legacy-3',
    status: 'done',
    cwd: ws,
    permission: 'workspace-write',
    tokens: { input: 1, output: 1600, reasoning: 0 },
    result: 'VERDICT: PASS\nFINDINGS:\n- none\n',
  }, { ...opts, inlineLimit: 1500 });
  assert.equal('result' in legacyTokenOut, false);
  assert.equal(existsSync(legacyTokenOut.report_path), true);
});

test('MCP server integrates summary contract, offload, inline_max_chars, legacy inline_limit, full_reply, and report_dir end-to-end', async () => {
  const ws = mkdtempSync(join(ISOLATED_HOME, 'ws-mcp-'));
  const customDir = 'custom-reports';
  const spawnedRequests = [];
  const hubJobs = new Map();

  const hubServer = http.createServer(async (req, res) => {
    if (req.url === '/_dsh/dsh-crew/ping') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'dsh-crew-hub' }));
      return;
    }
    if (req.url === '/_dsh/dsh-crew/providers') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, providers: [] }));
      return;
    }
    if (req.url === '/_dsh/dsh-crew/jobs' && req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const payload = JSON.parse(raw);
      spawnedRequests.push(payload);
      const id = `hub-e2e-${spawnedRequests.length}`;
      const isFail = payload.task.includes('FAIL_CASE');
      const isMedium = payload.task.includes('MEDIUM_CASE');
      const job = isFail
        ? {
            id,
            status: 'failed',
            error: 'worker aborted',
            stopReason: 'error',
            tier: payload.tier,
            model: 'deepseek-v4-flash',
            provider: 'deepseek-official',
            effort: payload.effort,
            cwd: payload.cwd,
            mode: 'hub',
            permission: payload.permission,
            effective_sandbox_mode: 'workspace-write',
            preset: payload.preset,
            tokens: { input: 40, output: 50, reasoning: 0 },
            toolCalls: 1,
            result: 'incomplete output without summary',
          }
        : {
            id,
            status: 'done',
            stopReason: 'completed',
            tier: payload.tier,
            model: 'deepseek-v4-flash',
            provider: 'deepseek-official',
            effort: payload.effort,
            cwd: payload.cwd,
            mode: 'hub',
            permission: payload.permission,
            effective_sandbox_mode: payload.permission === 'read-only' ? 'read-only' : 'workspace-write',
            preset: payload.preset,
            tokens: { input: 80, output: isMedium ? 250 : 1800, reasoning: 0 },
            toolCalls: 2,
            result: isMedium
              ? 'VERDICT: PASS\nFINDINGS:\n- none\n\nMedium detail.'
              : `VERDICT: PASS\nFINDINGS:\n- none\n\n${'L'.repeat(51000)}`,
          };
      hubJobs.set(id, job);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, job: { id, status: 'running', permission: payload.permission } }));
      return;
    }
    if (req.url?.startsWith('/_dsh/dsh-crew/jobs/')) {
      const id = req.url.split('/').pop().split('?')[0];
      const job = hubJobs.get(id);
      if (!job) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'no such job' }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, job }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolveListen) => hubServer.listen(0, '127.0.0.1', resolveListen));
  const { port } = hubServer.address();
  const env = { ...process.env, HOME: ISOLATED_HOME, USERPROFILE: ISOLATED_HOME, DSHPLUGIN_CREW_HUB: `http://127.0.0.1:${port}` };

  const child = spawn(process.execPath, [join(ROOT, 'src', 'server.mjs')], {
    cwd: ROOT,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const pending = new Map();
  let buf = '';
  let nextId = 1;
  child.stdout.on('data', (chunk) => {
    buf += chunk.toString();
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(p.timer);
        p.resolve(msg);
      }
    }
  });

  const request = (method, params) => new Promise((resolveReq, rejectReq) => {
    const id = nextId++;
    const timer = setTimeout(() => rejectReq(new Error(`timeout waiting for ${method}`)), 10_000);
    pending.set(id, { resolve: resolveReq, reject: rejectReq, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  try {
    await request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'offload-e2e', version: '0.0.0' },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

    // ---------- tool surface ----------
    const listed = await request('tools/list', {});
    const toolList = listed.result?.tools ?? [];
    const tools = new Map(toolList.map((t) => [t.name, t]));
    assert.equal(toolList.length, 7, `expected exactly 7 tools, got ${toolList.length}: ${JSON.stringify([...tools.keys()])}`);
    assert.deepEqual([...tools.keys()].sort(), [
      'dsh_session_close',
      'dsh_swarm_worker',
      'dsh_worker_cancel',
      'dsh_worker_config',
      'dsh_worker_probe',
      'dsh_worker_result',
      'dsh_worker_status',
    ]);

    const propsOf = (name) => tools.get(name)?.inputSchema?.properties ?? {};

    for (const toolName of ['dsh_swarm_worker', 'dsh_worker_result']) {
      if (toolName === 'dsh_worker_result') assert.equal(propsOf(toolName).wait_seconds, undefined);
      const props = propsOf(toolName);
      assert.ok(JSON.stringify(props.inline_limit).includes('integer'));
      assert.ok(JSON.stringify(props.full_reply).includes('boolean'));
      assert.ok(JSON.stringify(props.inline_max_chars).includes('integer'));
      assert.ok(
        JSON.stringify(props.inline_max_chars ?? {}).includes('-1'),
        `${toolName}.inline_max_chars must allow -1: ${JSON.stringify(props.inline_max_chars)}`,
      );
    }

    const dispatchProps = propsOf('dsh_swarm_worker');
    assert.ok(JSON.stringify(dispatchProps.stall_timeout_sec).includes('integer'));
    const approval = JSON.stringify(dispatchProps.on_approval ?? {});
    assert.ok(approval.includes('abort') && approval.includes('wait'));
    for (const key of ['max_steps', 'max_output_tokens']) {
      const schema = JSON.stringify(dispatchProps[key] ?? {});
      assert.ok(schema.includes('integer') && schema.includes('null'), `${key}: ${schema}`);
    }
    assert.ok(JSON.stringify(dispatchProps.tasks).includes('array'));
    assert.ok(JSON.stringify(dispatchProps.wait).includes('boolean'));

    assert.ok(JSON.stringify(propsOf('dsh_worker_config').inline_max_chars).includes('integer'));
    assert.equal(propsOf('dsh_worker_config').report_dir?.type, 'string');
    assert.equal(dispatchProps.persistent?.type, 'boolean');
    assert.equal(dispatchProps.session_id?.type, 'string');

    // ---------- session config defaults ----------
    const cfgDefault = JSON.parse((await request('tools/call', {
      name: 'dsh_worker_config',
      arguments: {},
    })).result.content[0].text);
    assert.equal(cfgDefault.inline_max_chars, 50000);
    assert.equal(cfgDefault.max_steps, null);
    assert.equal(cfgDefault.max_output_tokens, null);
    assert.equal(cfgDefault.stall_timeout_sec, 180);
    assert.equal(cfgDefault.on_approval, 'abort');
    assert.equal(cfgDefault.report_dir, '');

    // An integer cap is accepted, and an explicit null switches it back off.
    const cfgSteps = JSON.parse((await request('tools/call', {
      name: 'dsh_worker_config',
      arguments: { max_steps: 7 },
    })).result.content[0].text);
    assert.equal(cfgSteps.max_steps, 7);
    const cfgStepsOff = JSON.parse((await request('tools/call', {
      name: 'dsh_worker_config',
      arguments: { max_steps: null },
    })).result.content[0].text);
    assert.equal(cfgStepsOff.max_steps, null);

    // Configure hub mode + custom report_dir, then verify reset via empty string.
    const cfg1 = JSON.parse((await request('tools/call', {
      name: 'dsh_worker_config',
      arguments: { mode: 'hub', report_dir: customDir },
    })).result.content[0].text);
    assert.equal(cfg1.report_dir, customDir);
    assert.equal(cfg1.inline_max_chars, 50000);

    // 1. Large read-only blocking run -> offloaded by the 50,000-char default to
    //    the custom report_dir, with summary parsed and result omitted.
    const runLarge = await request('tools/call', {
      name: 'dsh_swarm_worker',
      arguments: { task: 'Audit file', cwd: ws, permission: 'read-only', wait: true },
    });
    const largePayload = JSON.parse(runLarge.result.content[0].text);
    const firstSpawn = spawnedRequests[0];
    assert.match(firstSpawn.task, /\bVERDICT\b/);
    assert.match(firstSpawn.task, /\bFINDINGS\b/);
    // Execution primitives travel with the dispatch.
    assert.equal(firstSpawn.stall_timeout_sec, 180);
    assert.equal(firstSpawn.on_approval, 'abort');
    assert.equal(firstSpawn.max_steps, null);
    assert.equal(firstSpawn.max_output_tokens, null);
    assert.equal('result' in largePayload, false);
    assert.equal(largePayload.summary_missing, false);
    assert.equal(largePayload.summary.verdict, 'PASS');
    assert.ok(largePayload.report_path.startsWith(resolve(ws, customDir)));
    assert.equal(existsSync(largePayload.report_path), true);
    assert.equal(largePayload.report_index.path, largePayload.report_path);
    assert.ok(largePayload.report_index.total_lines > 1);
    assert.ok(largePayload.report_index.headings.some((h) => h.title === 'Full Output'));

    // 2. Reset report_dir to '' -> returns to <cwd>/.dsh-reports + .gitignore;
    //    the same 21,000-char reply still offloads under the default policy.
    await request('tools/call', { name: 'dsh_worker_config', arguments: { report_dir: '' } });
    const runDefault = await request('tools/call', {
      name: 'dsh_swarm_worker',
      arguments: { task: 'Audit defaults', cwd: ws, permission: 'read-only', wait: true },
    });
    const defaultPayload = JSON.parse(runDefault.result.content[0].text);
    assert.equal('result' in defaultPayload, false);
    assert.ok(defaultPayload.report_path.startsWith(resolve(ws, '.dsh-reports')));
    assert.equal(existsSync(defaultPayload.report_path), true);
    assert.equal(defaultPayload.report_index.path, defaultPayload.report_path);
    assert.equal(existsSync(join(ws, '.gitignore')), true);

    // 3. full_reply: true under the new precedence keeps a done job inline and
    //    generates no report_path at all.
    const runFull = await request('tools/call', {
      name: 'dsh_swarm_worker',
      arguments: { task: 'Audit again\nVERDICT: PASS\nFINDINGS:\n- none', cwd: ws, permission: 'read-only', full_reply: true, wait: true },
    });
    // Task already had VERDICT & FINDINGS -> not appended twice.
    assert.equal(spawnedRequests.at(-1).task, 'Audit again\nVERDICT: PASS\nFINDINGS:\n- none');
    const fullPayload = JSON.parse(runFull.result.content[0].text);
    assert.equal(fullPayload.status, 'done');
    assert.equal('report_path' in fullPayload, false);
    assert.equal('report_index' in fullPayload, false);
    assert.ok(fullPayload.result.includes('LLLL'));
    assert.ok(fullPayload.result.length >= 21_000);

    // 4. Async spawn + dsh_worker_result with the legacy inline_limit override:
    //    the old token/char threshold still offloads a short reply.
    const spawnMed = await request('tools/call', {
      name: 'dsh_swarm_worker',
      arguments: { task: 'MEDIUM_CASE check', cwd: ws, permission: 'read-only' },
    });
    const medJobId = JSON.parse(spawnMed.result.content[0].text).job_ids[0];
    const medRes = await request('tools/call', {
      name: 'dsh_worker_result',
      arguments: { job_id: medJobId, inline_limit: 200 },
    });
    const medPayload = JSON.parse(medRes.result.content[0].text);
    assert.equal('result' in medPayload, false);
    assert.equal(medPayload.summary_missing, false);
    assert.equal(existsSync(medPayload.report_path), true);
    assert.equal(medPayload.report_index.path, medPayload.report_path);

    // 5. Failed job via dsh_swarm_worker + dsh_worker_result -> offloaded with
    //    error/stopReason/summary_missing.
    const spawnFail = await request('tools/call', {
      name: 'dsh_swarm_worker',
      arguments: { task: 'FAIL_CASE edit', cwd: ws },
    });
    const failSpawn = spawnedRequests.at(-1);
    assert.match(failSpawn.task, /\bCHANGED\b/);
    assert.match(failSpawn.task, /\bVERIFIED\b/);
    assert.match(failSpawn.task, /\bUNVERIFIED\b/);
    const failJobId = JSON.parse(spawnFail.result.content[0].text).job_ids[0];
    const failRes = await request('tools/call', {
      name: 'dsh_worker_result',
      arguments: { job_id: failJobId },
    });
    const failPayload = JSON.parse(failRes.result.content[0].text);
    assert.equal(failPayload.status, 'failed');
    assert.equal(failPayload.error, 'worker aborted');
    assert.equal(failPayload.stopReason, 'error');
    assert.equal(failPayload.summary_missing, true);
    assert.equal(failPayload.result, 'incomplete output without summary');
    assert.equal(existsSync(failPayload.report_path), true);
    assert.ok(failPayload.report_index);

    // Repeated dsh_worker_result calls reuse the same report_path (even across seconds).
    await new Promise((r) => setTimeout(r, 1100));
    const failRes2 = await request('tools/call', {
      name: 'dsh_worker_result',
      arguments: { job_id: failJobId },
    });
    const failPayload2 = JSON.parse(failRes2.result.content[0].text);
    assert.equal(failPayload2.report_path, failPayload.report_path);

    // CLI worker profiles reject explicit permission since they cannot enforce DSH sandbox modes.
    const cliPermErr = await request('tools/call', {
      name: 'dsh_swarm_worker',
      arguments: { task: 'check', worker: 'agy', permission: 'read-only', cwd: ws, wait: true },
    });
    assert.equal(cliPermErr.result.isError, true);
    assert.match(cliPermErr.result.content[0].text, /cannot enforce DSH sandbox permission/);
  } finally {
    child.kill();
    await new Promise((resolveExit) => child.once('exit', resolveExit));
    await new Promise((resolveClose) => hubServer.close(resolveClose));
  }
});
