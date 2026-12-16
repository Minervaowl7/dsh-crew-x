import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { readProcessName, readProcessCommand, detectOrchestrator } from '../src/process-info.mjs';
import { procCommand, isWorkerCommand, killWorkerProcess } from '../src/proc-kill.mjs';

const windowsRecord = (overrides = {}) => ({
  ProcessId: 42,
  Name: 'Codex.exe',
  CommandLine: '"C:\\工作区\\grok\\grok.exe" -p "test" --output-format streaming-messages-json',
  ...overrides,
});

test('Windows queries CIM directly and preserves quoted Unicode command lines', () => {
  const record = windowsRecord();
  let calls = 0;
  const run = (file, args, options) => {
    calls += 1;
    assert.equal(file, 'powershell.exe');
    assert.ok(args.includes('-NoProfile') && args.includes('-NonInteractive'));
    assert.match(args.at(-1), /Get-CimInstance Win32_Process/);
    assert.match(args.at(-1), /ProcessId = 42/);
    assert.equal(options.windowsHide, true);
    assert.equal(options.timeout, 10_000);
    return '\ufeff' + JSON.stringify(record);
  };
  assert.deepEqual(readProcessName(42, { platform: 'win32', run }), { ok: true, name: 'Codex.exe' });
  assert.deepEqual(readProcessCommand(42, { platform: 'win32', run }), { ok: true, command: record.CommandLine });
  assert.equal(calls, 2);
  assert.ok(isWorkerCommand(record.CommandLine));
});

test('Windows absent, inaccessible, malformed and wrong-pid records fail distinctly', () => {
  const read = (output) => readProcessCommand(42, { platform: 'win32', run: () => output });
  assert.equal(read('null').reason, 'no-such-process');
  assert.equal(read(JSON.stringify(windowsRecord({ CommandLine: null }))).reason, 'process-query-failed');
  assert.equal(read(JSON.stringify(windowsRecord({ ProcessId: 43 }))).reason, 'process-query-failed');
  assert.equal(read('unexpected output').reason, 'process-query-failed');
  const error = Object.assign(new Error('CIM access denied'), { status: 1 });
  assert.equal(readProcessCommand(42, { platform: 'win32', run: () => { throw error; } }).reason, 'process-query-failed');
});

test('invalid process ids never reach a shell or process query', () => {
  for (const pid of [0, -1, 1.5, '42; Stop-Process -Id 1', null, undefined]) {
    assert.equal(readProcessCommand(pid, { platform: 'win32', run: () => assert.fail('query executed') }).reason, 'bad-pid');
  }
});

test('POSIX inspection keeps argument arrays and distinguishes missing from unreadable processes', () => {
  const run = (file, args) => {
    assert.equal(file, 'ps');
    assert.deepEqual(args, ['-p', '42', '-o', 'command=']);
    return '/Users/fini/.local/bin/agy --print t --output-format stream-json\n';
  };
  assert.equal(readProcessCommand(42, { platform: 'linux', run }).ok, true);
  assert.equal(readProcessCommand(42, { platform: 'darwin', run: () => '' }).reason, 'no-such-process');
  assert.equal(readProcessCommand(42, { platform: 'linux', run: () => { throw Object.assign(new Error(), { status: 1 }); } }).reason, 'no-such-process');
  assert.equal(readProcessCommand(42, { platform: 'linux', run: () => { throw new Error('permission denied'); } }).reason, 'ps-failed');
  assert.equal(procCommand(42, () => 'injected command').command, 'injected command');
});

test('orchestrator detection uses the parent executable name and keeps explicit Claude identity', () => {
  assert.equal(detectOrchestrator({ env: {}, parentPid: 42, readName: (pid) => {
    assert.equal(pid, 42);
    return { ok: true, name: 'C:\\Program Files\\Codex\\Codex.exe' };
  } }), 'codex');
  assert.equal(detectOrchestrator({ env: {}, readName: () => ({ ok: true, name: 'claude.exe' }) }), 'claude-code');
  assert.equal(detectOrchestrator({ env: {}, readName: () => ({ ok: false, reason: 'process-query-failed' }) }), 'unknown');
  assert.equal(detectOrchestrator({ env: { CLAUDECODE: '1' }, readName: () => assert.fail('unnecessary query') }), 'claude-code');
});

test('quoted worker executables require both the executable and backend markers', () => {
  assert.ok(isWorkerCommand('"C:\\Program Files\\agy\\agy.exe" --print test --output-format stream-json'));
  assert.ok(isWorkerCommand('"C:\\Program Files\\grok\\grok.exe" -p test --output-format streaming-messages-json'));
  // Unwrapped node CLI entry scripts are accepted when they carry a CLI marker.
  assert.ok(isWorkerCommand('node /work/agy/bin.js --print x --output-format stream-json'));
  assert.ok(isWorkerCommand('"C:\\Program Files\\nodejs\\node.exe" C:\\work\\grok\\bin.js -p x --include-partial-messages'));
  // A bare node process without a CLI marker is not a worker.
  assert.equal(isWorkerCommand('"C:\\Program Files\\nodejs\\node.exe" unrelated.js'), false);
  assert.equal(isWorkerCommand('node unrelated.js --print x'), false);
  // Retired standalone DSH runtime shapes are NOT workers.
  assert.equal(isWorkerCommand('node /work/dsh-sdk-jsonrpc-demo/lib/bin.js /work/worker.cordis.yml'), false);
  assert.equal(isWorkerCommand('cmd.exe /c "node dsh-sdk-jsonrpc-demo/lib/bin.js worker.cordis.yml"'), false);
  assert.equal(isWorkerCommand('/bin/sh /repo/node_modules/.bin/dsh-jsonrpc-agent /repo/worker.cordis.yml'), false);
  assert.equal(isWorkerCommand('bash -c "node /repo/cmd.js dsh-jsonrpc-agent worker.cordis.yml"'), false);
});

test('Windows PowerShell .ps1 shims are recognized for agy/grok, inline commands and retired shims are not', () => {
  const agyShim = 'powershell.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\agy.ps1 --print x --output-format stream-json';
  const grokShim = 'pwsh.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\grok.ps1 -p x --output-format streaming-messages-json';
  assert.ok(isWorkerCommand(agyShim));
  assert.ok(isWorkerCommand(grokShim));
  assert.ok(isWorkerCommand('pwsh -NoProfile -File /repo/node_modules/.bin/agy.ps1 --output-format stream-json'));
  assert.equal(isWorkerCommand('pwsh.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\agy.ps1'), false,
    'a .ps1 shim without the matching CLI marker is not enough');
  // Retired standalone shim is rejected.
  assert.equal(isWorkerCommand('powershell.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\dsh-jsonrpc-agent.ps1 --config worker.cordis.yml'), false);
  assert.equal(isWorkerCommand('pwsh.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\dsh-jsonrpc-agent.ps1 worker.cordis.yml'), false);
  // Arbitrary inline scripts are never a shape this plugin spawns.
  assert.equal(isWorkerCommand('powershell.exe -Command "Start-Sleep 60"'), false);
  assert.equal(isWorkerCommand('cmd.exe /c echo hi'), false);
  assert.equal(isWorkerCommand('powershell.exe -Command "node dsh-jsonrpc-agent.ps1 worker.cordis.yml"'), false);
  assert.equal(isWorkerCommand('powershell.exe -Command "agy.ps1 --output-format stream-json"'), false);
  assert.equal(isWorkerCommand('powershell.exe -EncodedCommand ZQBjAGgAbwA='), false);
  // Missing -File, unrelated .ps1 script, or colon-form inline flags must also be rejected.
  assert.equal(isWorkerCommand('powershell.exe -NoProfile agy --output-format stream-json'), false);
  assert.equal(isWorkerCommand('powershell.exe -NoProfile -File C:\\repo\\unrelated.ps1 --print agy --output-format stream-json'), false);
  assert.equal(isWorkerCommand('powershell.exe -Command: "agy.ps1 --output-format stream-json"'), false);
  assert.equal(isWorkerCommand('powershell.exe -c: "grok.ps1 --output-format streaming-messages-json"'), false);
});

test('Windows group termination degrades after the command check instead of refusing', async () => {
  const nonWorkerSignals = [];
  await assert.rejects(
    killWorkerProcess({
      pid: 42,
      pgid: 42,
      platform: 'win32',
      ps: () => 'sleep 300',
      kill: (...args) => nonWorkerSignals.push(args),
    }),
    (error) => error.code === 'not-a-worker',
  );
  assert.deepEqual(nonWorkerSignals, [], 'no signal may be sent to an unverified pid');

  const signals = [];
  const calls = [];
  const killed = await killWorkerProcess({
    pid: 42,
    pgid: 42,
    platform: 'win32',
    graceMs: 0,
    ps: () => 'powershell.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\agy.ps1 --print x --output-format stream-json',
    kill: (target, signal) => { signals.push([target, signal]); calls.push(target); },
    alive: () => false,
    taskkill: (pid) => { calls.push(`taskkill:${pid}`); return true; },
  });
  assert.equal(killed.ok, true);
  assert.equal(killed.killed, true);
  assert.equal(killed.alreadyGone, false);
  assert.equal(killed.group, false, 'win32 cannot do a POSIX group kill');
  assert.equal(killed.degradedFromGroupKill, true);
  assert.equal(killed.pgid, null);
  // The signal goes to the pid itself, never to -pgid on Windows.
  assert.deepEqual(signals, [[42, 'SIGTERM']]);
  assert.equal(calls.includes(-42), false);
});

test('Windows escalation sweeps the tree with the injected taskkill stub', async () => {
  const taskkills = [];
  const signals = [];
  const killed = await killWorkerProcess({
    pid: 77,
    platform: 'win32',
    graceMs: 0,
    ps: () => 'pwsh.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\agy.ps1 --print x --output-format stream-json',
    kill: (target, signal) => { signals.push([target, signal]); },
    alive: () => true,
    taskkill: (pid) => { taskkills.push(pid); return true; },
  });
  assert.equal(killed.signal, 'SIGKILL');
  assert.deepEqual(taskkills, [77]);
  // taskkill succeeded, so no SIGKILL fallback was needed.
  assert.deepEqual(signals, [[77, 'SIGTERM']]);
  assert.equal(killed.degradedFromGroupKill, false, 'no pgid was requested');

  const fallbackSignals = [];
  const failed = await killWorkerProcess({
    pid: 78,
    platform: 'win32',
    graceMs: 0,
    ps: () => 'pwsh.exe -NoProfile -File C:\\repo\\node_modules\\.bin\\grok.ps1 --output-format streaming-messages-json',
    kill: (target, signal) => { fallbackSignals.push([target, signal]); },
    alive: () => true,
    taskkill: () => false,
  });
  assert.equal(failed.signal, 'SIGKILL');
  assert.deepEqual(fallbackSignals, [[78, 'SIGTERM'], [78, 'SIGKILL']]);
});

test('native process inspection refuses an unrelated child and kills only the verified fixture', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh process inspection '));
  const binDir = join(dir, 'agy', 'bin');
  mkdirSync(binDir, { recursive: true });
  const script = join(binDir, 'bin.js');
  writeFileSync(script, 'setInterval(() => {}, 1000);\n');
  // An unwrapped agy CLI entry script with the real CLI stdout marker:
  // node .../agy/bin.js --print x --output-format stream-json
  const worker = spawn(process.execPath, [script, '--print', 'x', '--output-format', 'stream-json'], { stdio: 'ignore' });
  const unrelated = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  try {
    await Promise.all([once(worker, 'spawn'), once(unrelated, 'spawn')]);
    const info = readProcessCommand(worker.pid);
    assert.equal(info.ok, true, JSON.stringify(info));
    assert.ok(info.command.includes('agy'), info.command);
    assert.ok(info.command.includes('--output-format stream-json'), info.command);
    assert.equal(readProcessName(worker.pid).ok, true);
    await assert.rejects(killWorkerProcess({ pid: unrelated.pid, graceMs: 100 }), (error) => error.code === 'not-a-worker');
    assert.doesNotThrow(() => process.kill(unrelated.pid, 0));
    // Electron's Node mode is not a worker executable; normal Node and both CI
    // platforms exercise the actual verified termination path.
    if (/^node(?:\.exe)?$/i.test(basename(process.execPath))) {
      const exited = once(worker, 'exit');
      const killed = await killWorkerProcess({ pid: worker.pid, graceMs: 100 });
      assert.equal(killed.ok, true);
      assert.equal(killed.group, false);
      await exited;
    }
  } finally {
    worker.kill();
    unrelated.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
