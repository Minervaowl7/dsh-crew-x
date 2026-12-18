import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ensureManagedWebHub, readLogTail } from '../src/hub-launcher.mjs';
import {
  acquireBootLock,
  readManagedHubDiscovery,
  releaseBootLock,
  writeManagedHubDiscovery,
} from '../src/hub-discovery.mjs';

const LIVE_PID = process.pid;
const DEAD_PID = 999999999;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-hub-launcher-'));
  return {
    dir,
    discoveryFile: join(dir, 'managed-hub.json'),
    lockFile: join(dir, 'hub-boot.lock'),
    logFile: join(dir, 'managed-hub.log'),
    dshHome: join(dir, 'dsh-home'),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/**
 * A fake child process. Emits nothing on its own; tests drive `emitExit` and
 * assert on the captured spawn arguments.
 */
function makeFakeChild(pid = LIVE_PID) {
  const listeners = new Map();
  return {
    pid,
    unrefCalled: false,
    unref() { this.unrefCalled = true; },
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return this;
    },
    removeListener(event, handler) {
      listeners.get(event)?.delete(handler);
      return this;
    },
    emitExit(code = 0, signal = null) {
      for (const handler of listeners.get('exit') ?? []) handler(code, signal);
    },
  };
}

const fastSleep = () => Promise.resolve();

test('single-flight coalesces concurrent calls into one spawn', async () => {
  const sb = makeSandbox();
  const spawnCalls = [];
  const child = makeFakeChild();

  const options = {
    discoveryFile: sb.discoveryFile,
    lockFile: sb.lockFile,
    logFile: sb.logFile,
    dshHome: sb.dshHome,
    sleep: fastSleep,
    bootTimeoutSec: 5,
    spawnImpl: (command, args, opts) => {
      spawnCalls.push({ command, args, opts });
      // Behave like a real hub child: publish discovery once running.
      writeManagedHubDiscovery({ url: 'http://127.0.0.1:51234', pid: LIVE_PID, file: sb.discoveryFile });
      return child;
    },
    pingUrl: async () => ({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }),
  };

  try {
    // Both calls happen in the same tick, so the second must join the first flight.
    const [r1, r2] = await Promise.all([ensureManagedWebHub(options), ensureManagedWebHub(options)]);
    assert.equal(spawnCalls.length, 1);
    assert.equal(r1.url, 'http://127.0.0.1:51234');
    assert.equal(r1.reused, false);
    assert.deepEqual(r2, r1);
    assert.equal(child.unrefCalled, true);
  } finally {
    sb.cleanup();
  }
});

test('reuses an already-running managed hub without spawning', async () => {
  const sb = makeSandbox();
  writeManagedHubDiscovery({
    url: 'http://127.0.0.1:51234',
    pid: LIVE_PID,
    profile: 'web',
    kind: 'web-managed',
    file: sb.discoveryFile,
  });

  let spawnCount = 0;
  try {
    const result = await ensureManagedWebHub({
      discoveryFile: sb.discoveryFile,
      lockFile: sb.lockFile,
      logFile: sb.logFile,
      dshHome: sb.dshHome,
      sleep: fastSleep,
      spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
      pingUrl: async (url) => ({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web', url }),
    });

    assert.equal(spawnCount, 0);
    assert.equal(result.url, 'http://127.0.0.1:51234');
    assert.equal(result.pid, LIVE_PID);
    assert.equal(result.reused, true);
    assert.equal(result.managed, true);
    assert.equal(result.kind, 'web-managed');
    assert.equal(result.profile, 'web');
  } finally {
    sb.cleanup();
  }
});

test('a draining managed hub is ignored and a fresh one is cold-started', async () => {
  const sb = makeSandbox();
  writeManagedHubDiscovery({ url: 'http://127.0.0.1:51234', pid: LIVE_PID, file: sb.discoveryFile });

  const spawnCalls = [];
  let pingedExisting = 0;
  let spawned = false;

  try {
    const result = await ensureManagedWebHub({
      discoveryFile: sb.discoveryFile,
      lockFile: sb.lockFile,
      logFile: sb.logFile,
      dshHome: sb.dshHome,
      sleep: fastSleep,
      bootTimeoutSec: 5,
      spawnImpl: (command, args, opts) => {
        spawnCalls.push({ command, args, opts });
        spawned = true;
        writeManagedHubDiscovery({ url: 'http://127.0.0.1:60001', pid: LIVE_PID, file: sb.discoveryFile });
        return makeFakeChild();
      },
      pingUrl: async (url) => {
        if (url === 'http://127.0.0.1:51234') {
          pingedExisting += 1;
          return { ok: true, draining: true, managed: true, kind: 'web-managed', profile: 'web' };
        }
        return spawned ? { ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' } : null;
      },
    });

    assert.ok(pingedExisting >= 1);
    assert.equal(spawnCalls.length, 1);
    assert.equal(result.url, 'http://127.0.0.1:60001');
    assert.equal(result.reused, false);
  } finally {
    sb.cleanup();
  }
});

test('cold start uses a shell-free detached spec with DSHPLUGIN_ env only', async () => {
  const sb = makeSandbox();
  const spawnCalls = [];
  const child = makeFakeChild();

  try {
    await ensureManagedWebHub({
      profile: 'web',
      idleShutdownSec: 120,
      dshBin: 'dsh',
      env: { PATH: '/usr/bin', HOME: '/home/tester', DSHPLUGIN_CREW_MANAGED_HUB: 'stale' },
      discoveryFile: sb.discoveryFile,
      lockFile: sb.lockFile,
      logFile: sb.logFile,
      dshHome: sb.dshHome,
      sleep: fastSleep,
      bootTimeoutSec: 5,
      spawnImpl: (command, args, opts) => {
        spawnCalls.push({ command, args, opts });
        writeManagedHubDiscovery({ url: 'http://127.0.0.1:60002', pid: LIVE_PID, file: sb.discoveryFile });
        return child;
      },
      pingUrl: async () => ({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }),
    });

    assert.equal(spawnCalls.length, 1);
    const [{ command, args, opts }] = spawnCalls;

    // Spawn shape: never a shell, always hidden, always detached.
    assert.notEqual(opts?.shell, true);
    assert.equal('shell' in (opts ?? {}), false);
    assert.equal(opts.windowsHide, true);
    assert.equal(opts.detached, true);
    assert.equal(typeof command, 'string');
    assert.ok(command.length > 0);
    // prepareSpawnSpec may prepend an interpreter/script (unwrapped shim) or
    // collapse everything into one verbatim cmd.exe argument, so assert on the
    // command tail in either form.
    const tail = ['--profile', 'web', '--no-open', '--port', '0'];
    const profileIdx = args.indexOf('--profile');
    if (profileIdx >= 0) {
      assert.deepEqual(args.slice(profileIdx, profileIdx + tail.length), tail);
    } else {
      const line = args.join(' ');
      for (const token of tail) assert.ok(line.includes(token), `${token} missing from ${line}`);
    }
    assert.ok(Array.isArray(opts.stdio));
    assert.equal(opts.stdio[0], 'ignore');

    // Env: the three DSHPLUGIN_ variables, and *no* DSH_ variables added.
    assert.equal(opts.env.DSHPLUGIN_CREW_MANAGED_HUB, '1');
    assert.equal(opts.env.DSHPLUGIN_CREW_HUB_PROFILE, 'web');
    assert.equal(opts.env.DSHPLUGIN_CREW_IDLE_SHUTDOWN_SEC, '120');
    assert.equal(opts.env.PATH, '/usr/bin');
    const dshKeys = Object.keys(opts.env).filter((key) => /^DSH_/.test(key));
    assert.deepEqual(dshKeys, []);
  } finally {
    sb.cleanup();
  }
});

test('early child exit surfaces the failure and the log tail', async () => {
  const sb = makeSandbox();
  try {
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile: sb.discoveryFile,
        lockFile: sb.lockFile,
        logFile: sb.logFile,
        dshHome: sb.dshHome,
        sleep: fastSleep,
        bootTimeoutSec: 5,
        spawnImpl: () => {
          writeFileSync(sb.logFile, 'fatal: profile "web" not found\n');
          const child = makeFakeChild(DEAD_PID);
          // Exit before the boot loop's first readiness probe.
          queueMicrotask(() => child.emitExit(7, null));
          return child;
        },
        pingUrl: async () => null,
      }),
      (err) => {
        assert.equal(err instanceof Error, true);
        assert.match(err.message, /exited before becoming ready \(exit code 7\)/);
        assert.match(err.message, /profile "web" not found/);
        return true;
      },
    );
  } finally {
    sb.cleanup();
  }
});

test('boot timeout fails with the timeout value and the log tail', async () => {
  const sb = makeSandbox();
  let clock = 1_000_000;
  try {
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile: sb.discoveryFile,
        lockFile: sb.lockFile,
        logFile: sb.logFile,
        dshHome: sb.dshHome,
        bootTimeoutSec: 2,
        now: () => { clock += 500; return clock; },
        sleep: fastSleep,
        spawnImpl: () => {
          writeFileSync(sb.logFile, 'hub: still binding port...\n');
          return makeFakeChild(DEAD_PID);
        },
        pingUrl: async () => null,
      }),
      (err) => {
        assert.match(err.message, /2s/);
        assert.match(err.message, /still binding port/);
        return true;
      },
    );
  } finally {
    sb.cleanup();
  }
});

test('a waiter blocked on the cross-process boot lock reuses the winner hub without spawning', async () => {
  const sb = makeSandbox();

  // Simulate another process holding the boot lock while it cold-starts a hub.
  const holder = acquireBootLock({ file: sb.lockFile, pid: LIVE_PID });
  assert.equal(holder.acquired, true);

  let spawnCount = 0;
  let lockReleased = false;
  try {
    const result = await ensureManagedWebHub({
      discoveryFile: sb.discoveryFile,
      lockFile: sb.lockFile,
      logFile: sb.logFile,
      dshHome: sb.dshHome,
      bootTimeoutSec: 5,
      sleep: async () => {
        // The peer finishes: it publishes discovery and drops the lock.
        if (!lockReleased) {
          lockReleased = true;
          writeManagedHubDiscovery({ url: 'http://127.0.0.1:60003', pid: LIVE_PID, file: sb.discoveryFile });
          releaseBootLock(holder);
        }
      },
      spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
      pingUrl: async (url) => (url === 'http://127.0.0.1:60003'
        ? { ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }
        : null),
    });

    assert.equal(spawnCount, 0);
    assert.equal(result.reused, true);
    assert.equal(result.url, 'http://127.0.0.1:60003');
    assert.equal(lockReleased, true);
    assert.equal(readManagedHubDiscovery({ file: sb.discoveryFile })?.url, 'http://127.0.0.1:60003');
  } finally {
    releaseBootLock(holder);
    sb.cleanup();
  }
});

test('readLogTail returns "" for missing/empty files and the last maxBytes otherwise', () => {
  const sb = makeSandbox();
  try {
    assert.equal(readLogTail(join(sb.dir, 'nope.log')), '');
    assert.equal(readLogTail(sb.logFile), '');

    writeFileSync(sb.logFile, '');
    assert.equal(readLogTail(sb.logFile), '');
    assert.equal(readLogTail(sb.logFile, 0), '');
    assert.equal(readLogTail(sb.logFile, -1), '');

    writeFileSync(sb.logFile, 'abcdefghij');
    assert.equal(readLogTail(sb.logFile, 4), 'ghij');
    assert.equal(readLogTail(sb.logFile, 1000), 'abcdefghij');
    assert.equal(readLogTail(sb.logFile, 1), 'j');

    // The real tail of a longer file is returned verbatim.
    writeFileSync(sb.logFile, 'line-1\nline-2\nline-3\n');
    assert.equal(readLogTail(sb.logFile, 7), 'line-3\n');
    assert.equal(readFileSync(sb.logFile, 'utf8'), 'line-1\nline-2\nline-3\n');
  } finally {
    sb.cleanup();
  }
});

test('hub-launcher.mjs keeps strict realm isolation and never touches the DSH_ env namespace', () => {
  const source = readFileSync(join(ROOT, 'src', 'hub-launcher.mjs'), 'utf8');
  const specs = [
    ...[...source.matchAll(/^\s*import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]),
    ...[...source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
  ];
  for (const spec of specs) {
    assert.equal(spec.startsWith('@deepseek-ai/'), false, `must not import ${spec}`);
    const allowed = spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../');
    assert.equal(allowed, true, `non-builtin, non-sibling import: ${spec}`);
  }
  // No `shell: true` anywhere, and no DSH_-prefixed env name (only DSHPLUGIN_).
  assert.equal(/shell\s*:\s*true/.test(source), false);
  const codeLines = source
    .split(/\r?\n/)
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n');
  assert.equal(/\bDSH_[A-Z0-9_]/.test(codeLines), false, 'env vars must use the DSHPLUGIN_ prefix, never DSH_');
  for (const name of ['DSHPLUGIN_CREW_MANAGED_HUB', 'DSHPLUGIN_CREW_HUB_PROFILE', 'DSHPLUGIN_CREW_IDLE_SHUTDOWN_SEC']) {
    assert.ok(codeLines.includes(name), `cold start must set ${name}`);
  }
});

test('GLOBAL_CONFIG_DEFAULTS carries the five v0.4.0 hub defaults without disturbing existing keys', () => {
  const source = readFileSync(join(ROOT, 'src', 'config-store.mjs'), 'utf8');
  const defaultsStart = source.indexOf('export const GLOBAL_CONFIG_DEFAULTS = {');
  assert.ok(defaultsStart > 0, 'GLOBAL_CONFIG_DEFAULTS must be exported');
  const block = source.slice(defaultsStart, source.indexOf('\n};', defaultsStart));

  const expectations = {
    hub_target: "'auto'",
    hub_auto_start: 'true',
    hub_idle_shutdown_sec: '300',
    hub_profile: "'web'",
    hub_boot_timeout_sec: '60',
  };
  for (const [key, value] of Object.entries(expectations)) {
    const match = new RegExp(`\\n\\s*${key}:\\s*([^,\\n]+),`).exec(block);
    assert.ok(match, `${key} must be a default`);
    assert.equal(match[1].trim(), value, `${key} default`);
  }

  // Pre-existing keys keep their values, and the defaults stay launch-only:
  // nothing here may cold-start a hub on its own.
  assert.match(block, /\n\s*hub_url:\s*'http:\/\/127\.0\.0\.1:3080',/);
  assert.match(block, /\n\s*mode:\s*'auto',/);
  assert.match(block, /\n\s*default_tier:\s*'flash',/);
  assert.match(block, /\n\s*preset_flash:\s*'default',/);
  // readGlobalConfig/writeGlobalConfig keep their signatures.
  assert.match(source, /export function readGlobalConfig\(\)\s*\{/);
  assert.match(source, /export function writeGlobalConfig\(patch\)\s*\{/);
});

test('default HTTP pingUrl reuses a real loopback hub and skips a draining one', async () => {
  const sb = makeSandbox();
  let draining = false;
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/_dsh/dsh-crew/ping') {
      res.end(JSON.stringify({ ok: true, service: 'dsh-crew-hub', draining, managed: true, kind: 'web-managed', profile: 'web' }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  writeManagedHubDiscovery({ url, pid: LIVE_PID, file: sb.discoveryFile });

  try {
    let spawnCount = 0;
    const res = await ensureManagedWebHub({
      discoveryFile: sb.discoveryFile,
      lockFile: sb.lockFile,
      logFile: sb.logFile,
      dshHome: sb.dshHome,
      spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
    });
    assert.equal(spawnCount, 0);
    assert.equal(res.reused, true);
    assert.equal(res.url, url);

    draining = true;
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile: sb.discoveryFile,
        lockFile: sb.lockFile,
        logFile: sb.logFile,
        dshHome: sb.dshHome,
        bootTimeoutSec: 0,
        sleep: fastSleep,
        spawnImpl: () => { throw new Error('boom-sync'); },
      }),
      /Failed to spawn managed web hub: boom-sync/,
    );
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(() => resolve()));
    sb.cleanup();
  }
});
