// Regression tests for CLI-worker stdout handling (Todo #10).
//
// Each case spawns a REAL `node` child script through startCliJob() using a
// custom `worker` profile object (backend: 'grok'), so the full spawn path is
// exercised on Windows and POSIX:
//   - POSIX: the profile points straight at an executable .mjs with a shebang.
//   - Windows: the profile points at an npm-style .cmd shim in the same temp
//     dir; prepareSpawnSpec() resolves it and unwrapCmdShim() turns it into
//     `node <fake-cli.mjs> <grok args>` (see src/win-spawn.mjs), so no cmd.exe
//     re-parsing and no shell are needed to launch the fake CLI.
//
// Every case owns a fresh temp root (workspace + isolated HOME for the status
// shard) and removes it in finally, so nothing touches the real home dir.

import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startCliJob } from '../src/cli-workers.mjs';

/** Run one case inside an isolated temp root; always restore env and clean up. */
async function withTempCase(tag, fn) {
  const root = mkdtempSync(join(tmpdir(), `dsh-crew-cli-${tag}-`));
  const work = join(root, 'work');
  const home = join(root, 'home');
  mkdirSync(work);
  mkdirSync(home);
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  try {
    return await fn({ root, work, home });
  } finally {
    if (prevHome === undefined) delete process.env.HOME;
    else process.env.HOME = prevHome;
    if (prevUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = prevUserProfile;
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/** Resolve once the job settles (settle() wakes every waiter) or fail loudly. */
async function settledJob(job, timeoutMs = 20_000) {
  if (job._settled) return job;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`job ${job.id} did not settle within ${timeoutMs}ms (status=${job.status})`));
    }, timeoutMs);
    job.waiters.push(() => {
      clearTimeout(timer);
      resolve();
    });
  });
  return job;
}

/**
 * Write a fake Grok CLI into `dir` and return the path to use as profile.cli.
 *
 * `bodyLines` is the JS body after a `#!/usr/bin/env node` shebang. Both the
 * POSIX launcher and the Windows shim's target are the same .mjs file, so all
 * three cases run identical code on every platform.
 */
function writeFakeGrokCli(dir, bodyLines) {
  const script = join(dir, 'fake-grok.mjs');
  writeFileSync(script, ['#!/usr/bin/env node', ...bodyLines, ''].join('\n'), 'utf8');
  if (process.platform === 'win32') {
    const shim = join(dir, 'fake-grok.cmd');
    writeFileSync(
      shim,
      [
        '@echo off',
        'node "%~dp0fake-grok.mjs" %*',
        '# cmd-shim-target=fake-grok.mjs',
        '',
      ].join('\r\n'),
      'utf8',
    );
    return shim;
  }
  chmodSync(script, 0o755);
  return script;
}

/** Custom worker profile: same shape as WORKER_PROFILES.agy, fake cli path. */
function fakeAgyProfile(cli) {
  return {
    name: 'agy',
    backend: 'agy',
    cli,
    model: 'gemini-3-flash',
    effort: null,
    effortMap: null,
  };
}

/** Custom worker profile: same shape as WORKER_PROFILES.grok, fake cli path. */
function fakeGrokProfile(cli) {
  return {
    name: 'grok',
    backend: 'grok',
    cli,
    model: 'grok-4.5',
    effort: null,
    effortMap: null,
  };
}

test('Grok stream without a result event falls back to accumulated message text, not empty _text', async () => {
  await withTempCase('grok-fallback', async ({ work }) => {
    const expected = 'Grok fallback: 中文回退文本必须保留。';
    const cli = writeFakeGrokCli(work, [
      "import { writeSync } from 'node:fs';",
      "const emit = (ev) => writeSync(1, JSON.stringify(ev) + '\\n');",
      "emit({ type: 'system', subtype: 'init', session_id: 'fake-grok', model: 'grok-4.5', permissionMode: 'bypassPermissions', tools: [] });",
      "emit({ type: 'stream_event', event: { type: 'message_start', message: { id: 'msg_1' } } });",
      `emit({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: ${JSON.stringify('Grok fallback: ')} } } });`,
      `emit({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: ${JSON.stringify('中文回退文本必须保留。')} } } });`,
      `emit({ type: 'assistant', message: { content: [{ type: 'text', text: ${JSON.stringify(expected)} }], usage: { input_tokens: 12, output_tokens: 5 }, stop_reason: 'end_turn' } });`,
      '// Deliberately no result event; exit 0 naturally so close falls back to _msgText.',
    ]);

    const job = await startCliJob({
      worker: fakeGrokProfile(cli),
      task: 'grok fallback test',
      cwd: work,
      timeoutMs: 20_000,
    });
    await settledJob(job);

    assert.equal(job.status, 'done', `unexpected status ${job.status}: ${job.error}`);
    assert.notEqual(job.result, '', 'Grok fallback must not resolve to an empty string');
    assert.equal(job.result, expected);
    assert.equal(job.stopReason, 'end_turn');
    assert.deepEqual(job.tokens, { input: 12, output: 5, reasoning: 0 });
  });
});

test('agy stream without a result event falls back to accumulated _text', async () => {
  await withTempCase('agy-fallback', async ({ work }) => {
    const expected = 'Agy fallback: 累积文本回退。';
    const cli = writeFakeGrokCli(work, [
      "import { writeSync } from 'node:fs';",
      "const emit = (ev) => writeSync(1, JSON.stringify(ev) + '\\n');",
      "emit({ event: 'init', init: { permission_mode: 'accept-edits', tools: ['read_file'] } });",
      `emit({ event: 'step_update', step_update: { step_index: 0, step_type: 'agent_response', text_delta: ${JSON.stringify('Agy fallback: ')} } });`,
      `emit({ event: 'step_update', step_update: { step_index: 1, step_type: 'agent_response', text_delta: ${JSON.stringify('累积文本回退。')} } });`,
    ]);

    const job = await startCliJob({
      worker: fakeAgyProfile(cli),
      task: 'agy fallback test',
      cwd: work,
      timeoutMs: 20_000,
    });
    await settledJob(job);

    assert.equal(job.status, 'done', `unexpected status ${job.status}: ${job.error}`);
    assert.equal(job.result, expected);
    assert.equal(job.stopReason, 'completed');
  });
});

test('a final NDJSON result line without a trailing newline is flushed on close', async () => {
  await withTempCase('no-final-newline', async ({ work }) => {
    const expected = '末行没有换行也必须被 close 冲洗捕获。';
    const cli = writeFakeGrokCli(work, [
      "import { writeSync } from 'node:fs';",
      "writeSync(1, JSON.stringify({ type: 'system', subtype: 'init', session_id: 'fake-grok' }) + '\\n');",
      `writeSync(1, JSON.stringify({ type: 'result', subtype: 'success', result: ${JSON.stringify(expected)}, usage: { input_tokens: 4, output_tokens: 6 }, is_error: false }));`,
      '// No trailing newline: the close handler must flush the leftover buffer.',
    ]);

    const job = await startCliJob({
      worker: fakeGrokProfile(cli),
      task: 'unterminated final line test',
      cwd: work,
      timeoutMs: 20_000,
    });
    await settledJob(job);

    assert.equal(job.status, 'done', `unexpected status ${job.status}: ${job.error}`);
    assert.equal(job.result, expected);
    assert.equal(job._rawLines.length, 2, 'both the init line and the flushed result line must be recorded');
  });
});

test('multi-byte Chinese text split across 2-byte stdout chunks stays intact (no U+FFFD)', async () => {
  await withTempCase('utf8-split', async ({ work }) => {
    const expected = '中文多字节：你好，世界！——跨 2 字节分片仍然完整 🚀';
    const cli = writeFakeGrokCli(work, [
      "import { writeSync } from 'node:fs';",
      `const line = JSON.stringify({ type: 'result', subtype: 'success', result: ${JSON.stringify(expected)}, usage: { input_tokens: 3, output_tokens: 9 }, is_error: false }) + '\\n';`,
      "const bytes = Buffer.from(line, 'utf8');",
      "if (bytes.length <= 2) process.exit(2);",
      'let offset = 0;',
      'const pump = () => {',
      '  if (offset >= bytes.length) return;',
      '  writeSync(1, bytes.subarray(offset, Math.min(offset + 2, bytes.length)));',
      '  offset += 2;',
      '  setTimeout(pump, 3);',
      '};',
      'pump();',
    ]);

    const job = await startCliJob({
      worker: fakeGrokProfile(cli),
      task: 'utf8 2-byte chunk test',
      cwd: work,
      timeoutMs: 30_000,
    });
    await settledJob(job, 30_000);

    assert.equal(job.status, 'done', `unexpected status ${job.status}: ${job.error}`);
    assert.equal(job.result, expected);
    assert.equal(job.result.includes('\uFFFD'), false, 'multi-byte characters must not decode to U+FFFD');
  });
});
