// v0.6.1 hub-launcher hardening (Todo #3 + #4):
//  - log-tail redaction (query secrets + Authorization bearer tokens)
//  - host DSH home resolution without touching legacy plugin warnings
//  - gentle static precheck of the target profile's package.json
//  - dynamic early stop when a listening hub answers 404 on the ping route
//  - orphan cleanup: terminate a spawned child that was never handed off

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { ensureManagedWebHub, readLogTail, redactLogText } from '../src/hub-launcher.mjs';
import {
  acquireBootLock,
  isPidAlive,
  releaseBootLock,
  writeManagedHubDiscovery,
} from '../src/hub-discovery.mjs';
import { pluginEnv, resetPluginEnvWarnings, resolveDshHome } from '../src/plugin-env.mjs';

const LIVE_PID = process.pid;
const DEAD_PID = 999999999;
const PING_ROUTE = '/_dsh/dsh-crew/ping';
const fastSleep = () => Promise.resolve();

function makeSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-v061-hub-launcher-'));
  return {
    dir,
    dshHome: join(dir, 'dsh-home'),
    discoveryFile: join(dir, 'managed-hub.json'),
    lockFile: join(dir, 'hub-boot.lock'),
    logFile: join(dir, 'managed-hub.log'),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/** Write `<dshHome>/profiles/<profile>/package.json`; strings are written raw. */
function writeProfilePackage(sb, pkg, profile = 'web') {
  const dir = join(sb.dshHome, 'profiles', profile);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'package.json');
  writeFileSync(file, typeof pkg === 'string' ? pkg : JSON.stringify(pkg, null, 2));
  return file;
}

/** Fake child process with unref/listener/kill recorders. */
function makeFakeChild(pid = LIVE_PID) {
  const listeners = new Map();
  return {
    pid,
    unrefCalled: false,
    killCalls: [],
    unref() { this.unrefCalled = true; },
    kill(signal) { this.killCalls.push(signal); return true; },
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

/** Common sandboxed options; every call pins dshHome so the host ~/.dsh is never read. */
function baseOptions(sb, extra = {}) {
  return {
    discoveryFile: sb.discoveryFile,
    lockFile: sb.lockFile,
    logFile: sb.logFile,
    dshHome: sb.dshHome,
    sleep: fastSleep,
    bootTimeoutSec: 5,
    ...extra,
  };
}

/** A cold start that succeeds on its first poll: spawn publishes discovery, ping says ok. */
async function runSuccessfulColdStart(sb, extra = {}) {
  const spawnCalls = [];
  const child = makeFakeChild();
  const result = await ensureManagedWebHub(baseOptions(sb, {
    spawnImpl: (command, args, opts) => {
      spawnCalls.push({ command, args, opts });
      writeManagedHubDiscovery({ url: 'http://127.0.0.1:51234', pid: LIVE_PID, file: sb.discoveryFile });
      return child;
    },
    pingUrl: async () => ({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }),
    ...extra,
  }));
  return { result, spawnCalls, child };
}

// ---------------------------------------------------------------------------
// 1. Log-tail redaction
// ---------------------------------------------------------------------------

test('redactLogText scrubs query secrets (case-insensitive) and Authorization bearer tokens', () => {
  assert.equal(redactLogText(''), '');
  assert.equal(redactLogText(undefined), '');
  assert.equal(redactLogText(null), '');
  assert.equal(redactLogText(123), '');
  assert.equal(redactLogText({}), '');

  assert.equal(redactLogText('?token=abc'), '?token=<redacted>');
  assert.equal(redactLogText('&token=abc'), '&token=<redacted>');
  assert.equal(redactLogText('?access_token=abc'), '?access_token=<redacted>');
  assert.equal(redactLogText('&access_token=abc'), '&access_token=<redacted>');
  assert.equal(redactLogText('?api_key=abc'), '?api_key=<redacted>');
  assert.equal(redactLogText('&api_key=abc'), '&api_key=<redacted>');
  assert.equal(redactLogText('?key=abc'), '?key=<redacted>');
  assert.equal(redactLogText('&key=abc'), '&key=<redacted>');
  assert.equal(redactLogText('?secret=abc'), '?secret=<redacted>');
  assert.equal(redactLogText('&secret=abc'), '&secret=<redacted>');
  assert.equal(redactLogText('?auth=abc'), '?auth=<redacted>');
  assert.equal(redactLogText('&auth=abc'), '&auth=<redacted>');

  // The parameter NAME keeps its original case; the value is replaced.
  assert.equal(
    redactLogText('?TOKEN=one&Access_Token=two&API_KEY=three&Key=four&SECRET=five&Auth=six'),
    '?TOKEN=<redacted>&Access_Token=<redacted>&API_KEY=<redacted>&Key=<redacted>&SECRET=<redacted>&Auth=<redacted>',
  );

  // A secret ends at `&`; following parameters survive.
  assert.equal(redactLogText('/x?foo=1&token=abc&bar=2'), '/x?foo=1&token=<redacted>&bar=2');

  // Non-secret lookalikes are untouched.
  assert.equal(redactLogText('?monkey=abc&tokens=1&keyring=2&authz=3'), '?monkey=abc&tokens=1&keyring=2&authz=3');
  assert.equal(redactLogText('plain log line without secrets'), 'plain log line without secrets');

  // Authorization: Bearer ...
  assert.equal(redactLogText('Authorization: Bearer abc.def-123'), 'Authorization: Bearer <redacted>');
  assert.equal(redactLogText('authorization: bearer   xyz'), 'authorization: bearer   <redacted>');
  assert.equal(
    redactLogText('proxy Authorization :  Bearer\tsecret value'),
    'proxy Authorization :  Bearer\t<redacted> value',
  );
  // A non-Bearer authorization scheme is not touched.
  assert.equal(redactLogText('Authorization: Basic dXNlcjpwYXNz'), 'Authorization: Basic dXNlcjpwYXNz');

  // Both patterns in one tail.
  assert.equal(
    redactLogText('Authorization: Bearer top-secret\nGET /?token=abc&key=def'),
    'Authorization: Bearer <redacted>\nGET /?token=<redacted>&key=<redacted>',
  );

  // A printed `dsh web:` URL loses its token but keeps the origin.
  assert.equal(
    redactLogText('dsh web: http://127.0.0.1:51234/?token=super-secret-token'),
    'dsh web: http://127.0.0.1:51234/?token=<redacted>',
  );
});

test('readLogTail redacts query secrets and bearer tokens in the returned tail', () => {
  const sb = makeSandbox();
  try {
    writeFileSync(
      sb.logFile,
      'boot\nAuthorization: Bearer hidden.bearer\nGET http://127.0.0.1:1/?token=hidden.query&key=hidden.key\n',
    );
    const tail = readLogTail(sb.logFile);
    assert.match(tail, /boot/);
    assert.match(tail, /Authorization: Bearer <redacted>/);
    assert.match(tail, /\?token=<redacted>&key=<redacted>/);
    assert.equal(tail.includes('hidden.bearer'), false);
    assert.equal(tail.includes('hidden.query'), false);
    assert.equal(tail.includes('hidden.key'), false);
    // The file on disk is untouched: redaction only affects returned text.
    assert.match(readFileSync(sb.logFile, 'utf8'), /hidden\.bearer/);
    // Narrow tails are redacted the same way.
    const narrow = readLogTail(sb.logFile, 40);
    assert.equal(narrow.includes('hidden.query'), false);
    assert.equal(narrow.includes('hidden.key'), false);
  } finally {
    sb.cleanup();
  }
});

test('boot-lock timeout errors carry the redacted log tail', async () => {
  const sb = makeSandbox();
  const holder = acquireBootLock({ file: sb.lockFile, pid: LIVE_PID });
  assert.equal(holder.acquired, true);
  try {
    writeFileSync(
      sb.logFile,
      'peer log: dsh web: http://127.0.0.1:50001/?token=locksecret\nAuthorization: Bearer lockbearer\n',
    );
    let spawnCount = 0;
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 0,
        spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
      })),
      (err) => {
        assert.match(err.message, /Timed out waiting for managed web hub boot lock \(0s\)/);
        assert.match(err.message, /peer log/);
        assert.match(err.message, /token=<redacted>/);
        assert.match(err.message, /Authorization: Bearer <redacted>/);
        assert.equal(err.message.includes('locksecret'), false, 'the query token must not leak');
        assert.equal(err.message.includes('lockbearer'), false, 'the bearer token must not leak');
        return true;
      },
    );
    assert.equal(spawnCount, 0);
    assert.equal(existsSync(sb.lockFile), true, "the lock holder's lock must not be released by a loser");
  } finally {
    releaseBootLock(holder);
    sb.cleanup();
  }
});

test('withLogTail-based boot failures carry the redacted log tail', async () => {
  const sb = makeSandbox();
  let clock = 1_000_000;
  try {
    writeFileSync(
      sb.logFile,
      'ready at http://127.0.0.1:50002/?auth=bootsecret\nAuthorization: Bearer bootbearer\n',
    );
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 2,
        now: () => { clock += 500; return clock; },
        spawnImpl: () => makeFakeChild(),
        pingUrl: async () => null,
      })),
      (err) => {
        assert.match(err.message, /Timed out after 2s waiting for the managed web hub to become ready/);
        assert.match(err.message, /auth=<redacted>/);
        assert.match(err.message, /Authorization: Bearer <redacted>/);
        assert.equal(err.message.includes('bootsecret'), false, 'the auth value must not leak');
        assert.equal(err.message.includes('bootbearer'), false, 'the bearer token must not leak');
        return true;
      },
    );
  } finally {
    sb.cleanup();
  }
});

// ---------------------------------------------------------------------------
// 2. Host DSH home resolution
// ---------------------------------------------------------------------------

test('resolveDshHome honours DSH_HOME (trimmed) and otherwise falls back to <home>/.dsh', () => {
  assert.equal(resolveDshHome({ env: { DSH_HOME: '/host/dsh-home' }, home: '/users/tester' }), '/host/dsh-home');
  assert.equal(resolveDshHome({ env: { DSH_HOME: '  /host/trimmed  ' }, home: '/users/tester' }), '/host/trimmed');

  // Blank DSH_HOME is "not set": fall back to <home>/.dsh.
  assert.equal(resolveDshHome({ env: { DSH_HOME: '   ' }, home: '/users/tester' }), join('/users/tester', '.dsh'));
  assert.equal(resolveDshHome({ env: {}, home: '/users/tester' }), join('/users/tester', '.dsh'));

  // home defaults to env.HOME, then env.USERPROFILE, then homedir().
  assert.equal(
    resolveDshHome({ env: { HOME: '/home/alice', USERPROFILE: '/profile/bob' } }),
    join('/home/alice', '.dsh'),
  );
  assert.equal(resolveDshHome({ env: { USERPROFILE: '/profile/bob' } }), join('/profile/bob', '.dsh'));
  assert.equal(resolveDshHome({ env: {} }), join(homedir(), '.dsh'));
});

test('resolveDshHome reads the host variable silently without touching legacy plugin warnings', () => {
  resetPluginEnvWarnings();
  const captured = [];
  const originalWrite = process.stderr.write;
  const env = { DSH_HOME: '/host/dsh-home', DSH_CREW_HUB: 'legacy-value' };
  let resolved;
  process.stderr.write = (chunk) => { captured.push(String(chunk)); return true; };
  try {
    resolved = resolveDshHome({ env, home: '/users/tester' });
  } finally {
    process.stderr.write = originalWrite;
  }
  assert.equal(resolved, '/host/dsh-home');
  assert.deepEqual(captured, [], 'reading DSH_HOME must not print a deprecation warning');

  // The legacy plugin variable is still owed its usual warning on pluginEnv.
  const warnings = [];
  pluginEnv('CREW_HUB', { env, warn: (message) => warnings.push(message) });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /DSH_CREW_HUB is deprecated/);
  resetPluginEnvWarnings();
});

// ---------------------------------------------------------------------------
// 3. Gentle static precheck
// ---------------------------------------------------------------------------

test('static precheck: a readable profile package.json without dsh-crew-x fails fast before spawning', async () => {
  const profiles = [
    ['web', { name: 'profile-web', dependencies: { 'some-other-plugin': '1.0.0' } }],
    ['ops', {}],
  ];
  for (const [profile, pkg] of profiles) {
    const sb = makeSandbox();
    try {
      const pkgPath = writeProfilePackage(sb, pkg, profile);
      let spawnCount = 0;
      await assert.rejects(
        () => ensureManagedWebHub(baseOptions(sb, {
          profile,
          spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
        })),
        (err) => {
          assert.equal(err instanceof Error, true, 'a real Error is thrown');
          assert.equal(
            err.message,
            `Managed web hub profile "${profile}" (${pkgPath}) does not include dsh-crew-x`,
          );
          return true;
        },
      );
      assert.equal(spawnCount, 0, `${profile}: no child may be spawned`);
      assert.equal(existsSync(sb.logFile), false, `${profile}: the log is not even prepared`);
      assert.equal(existsSync(sb.lockFile), false, `${profile}: the boot lock is released`);
      assert.equal(existsSync(sb.dshHome), true, `${profile}: the sandbox profile was actually present`);
    } finally {
      sb.cleanup();
    }
  }
});

test('static precheck: dsh-crew-x only nested inside other fields still fails fast', async () => {
  const sb = makeSandbox();
  try {
    writeProfilePackage(sb, {
      dependencies: { other: { 'dsh-crew-x': '1.0.0' } },
      devDependencies: { nested: { dependencies: { 'dsh-crew-x': '1.0.0' } } },
      dsh: {
        profile: {
          bundles: ['dsh-crew-y', { name: 'dsh-crew-x-extra' }, { label: 'dsh-crew-x' }],
        },
      },
    });
    let spawnCount = 0;
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
      })),
      /does not include dsh-crew-x/,
    );
    assert.equal(spawnCount, 0);
  } finally {
    sb.cleanup();
  }
});

test('static precheck: dsh-crew-x declared in deps, optional deps, or dsh.profile.bundles passes through to spawn', async () => {
  const cases = [
    ['dependencies', { dependencies: { 'dsh-crew-x': '^0.6.0' } }],
    ['empty version string still declares the dependency', { dependencies: { 'dsh-crew-x': '' } }],
    ['devDependencies', { devDependencies: { 'dsh-crew-x': '0.6.0' } }],
    ['optionalDependencies', { optionalDependencies: { 'dsh-crew-x': '0.6.0' } }],
    ['bundles array bare name', { dsh: { profile: { bundles: ['other', 'dsh-crew-x'] } } }],
    ['bundles array versioned spec', { dsh: { profile: { bundles: ['other', 'dsh-crew-x@0.6.0'] } } }],
    ['bundles array object item', { dsh: { profile: { bundles: [{ name: 'other' }, { name: 'dsh-crew-x' }] } } }],
    ['bundles array id/spec item', { dsh: { profile: { bundles: [{ id: 'dsh-crew-x' }] } } }],
    ['bundles string', { dsh: { profile: { bundles: 'dsh-crew-x' } } }],
    ['bundles plain object key', { dsh: { profile: { bundles: { other: '1.0.0', 'dsh-crew-x': true } } } }],
    ['unrecognized bundles shape passes through', { dsh: { profile: { bundles: 123 } } }],
    ['bundleDependencies array', { bundleDependencies: ['dsh-crew-x'] }],
    ['dependency present even when bundles is empty', { dependencies: { 'dsh-crew-x': '0.6.0' }, dsh: { profile: { bundles: [] } } }],
  ];
  for (const [label, pkg] of cases) {
    const sb = makeSandbox();
    try {
      writeProfilePackage(sb, pkg);
      const { result, spawnCalls } = await runSuccessfulColdStart(sb);
      assert.equal(spawnCalls.length, 1, `${label}: spawn must be allowed`);
      assert.equal(result.reused, false, label);
      assert.equal(result.url, 'http://127.0.0.1:51234', label);
    } finally {
      sb.cleanup();
    }
  }
});

test('static precheck: missing, unreadable, corrupt, or non-plain-object package.json passes through to spawn', async () => {
  const malformed = [
    ['missing file', null],
    ['corrupt JSON', '{"dependencies": '],
    ['top-level array', '[]'],
    ['top-level string', '"just a string"'],
    ['top-level number', '42'],
    ['top-level null', 'null'],
    ['top-level boolean', 'true'],
  ];
  for (const [label, content] of malformed) {
    const sb = makeSandbox();
    try {
      if (content !== null) writeProfilePackage(sb, content);
      const { result, spawnCalls } = await runSuccessfulColdStart(sb);
      assert.equal(spawnCalls.length, 1, `${label}: spawn must still be attempted`);
      assert.equal(result.reused, false, label);
    } finally {
      sb.cleanup();
    }
  }

  // A directory where package.json should be is unreadable: also pass through.
  const sb = makeSandbox();
  try {
    mkdirSync(join(sb.dshHome, 'profiles', 'web', 'package.json'), { recursive: true });
    const { spawnCalls } = await runSuccessfulColdStart(sb);
    assert.equal(spawnCalls.length, 1, 'an unreadable package.json must pass through');
  } finally {
    sb.cleanup();
  }
});

test('without explicit dshHome, ensureManagedWebHub locates the profile through resolveDshHome({ env })', async () => {
  const sb = makeSandbox();
  try {
    const pkgPath = writeProfilePackage(sb, { dependencies: { other: '1.0.0' } });
    let spawnCount = 0;
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile: sb.discoveryFile,
        lockFile: sb.lockFile,
        logFile: sb.logFile,
        sleep: fastSleep,
        bootTimeoutSec: 5,
        env: { DSH_HOME: sb.dshHome },
        spawnImpl: () => { spawnCount += 1; return makeFakeChild(); },
      }),
      (err) => {
        assert.equal(err.message, `Managed web hub profile "web" (${pkgPath}) does not include dsh-crew-x`);
        return true;
      },
    );
    assert.equal(spawnCount, 0);
  } finally {
    sb.cleanup();
  }
});

// ---------------------------------------------------------------------------
// 4. Dynamic early stop
// ---------------------------------------------------------------------------

test('a cold-started hub answering 404 on the real ping route is stopped early with a redacted tail', async () => {
  const sb = makeSandbox();
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    res.statusCode = 404;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: 'not found' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const terminateCalls = [];
  const child = makeFakeChild(DEAD_PID);
  let spawnCount = 0;
  try {
    const startedAt = Date.now();
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 30,
        spawnImpl: () => {
          spawnCount += 1;
          writeFileSync(sb.logFile, `\u001b[32mdsh web: ${origin}/?token=super-secret-token\u001b[0m\n`);
          return child;
        },
        terminateChild: async (c) => { terminateCalls.push(c); },
      })),
      (err) => {
        assert.ok(err.message.includes(origin), `message names the normalized origin: ${err.message}`);
        assert.match(err.message, /returned HTTP 404 on \/_dsh\/dsh-crew\/ping/);
        assert.match(err.message, /profile "web" does not appear to include dsh-crew-x/);
        assert.match(err.message, /token=<redacted>/);
        assert.equal(err.message.includes('super-secret-token'), false, 'the log token must be redacted');
        return true;
      },
    );
    assert.equal(spawnCount, 1);
    assert.equal(terminateCalls.length, 1, 'the never-handed-off child must be terminated');
    assert.equal(terminateCalls[0], child);
    assert.ok(requests.length >= 1, 'the ping route was actually probed');
    for (const url of requests) assert.equal(url, PING_ROUTE, 'the token must not ride along in the request');
    assert.ok(Date.now() - startedAt < 10_000, 'early stop must not wait for the 30s boot timeout');
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(() => resolve()));
    sb.cleanup();
  }
});

test('injected probePingStatus returning 404 or { status: 404 } triggers the early stop with a bare origin', async () => {
  for (const [label, probeResult] of [['number 404', 404], ['object status 404', { status: 404 }]]) {
    const sb = makeSandbox();
    try {
      const origin = 'http://127.0.0.1:54321';
      const probed = [];
      const terminateCalls = [];
      const child = makeFakeChild(DEAD_PID);
      await assert.rejects(
        () => ensureManagedWebHub(baseOptions(sb, {
          bootTimeoutSec: 30,
          spawnImpl: () => {
            writeFileSync(sb.logFile, `dsh web: ${origin}/?token=probe-secret\n`);
            return child;
          },
          probePingStatus: async (value) => { probed.push(value); return probeResult; },
          terminateChild: async (c) => { terminateCalls.push(c); },
        })),
        (err) => {
          assert.ok(err.message.includes(`Managed web hub at ${origin} returned HTTP 404 on ${PING_ROUTE}`), label);
          assert.match(err.message, /profile "web" does not appear to include dsh-crew-x/, label);
          assert.match(err.message, /token=<redacted>/, label);
          assert.equal(err.message.includes('probe-secret'), false, label);
          return true;
        },
      );
      assert.deepEqual(probed, [origin], `${label}: probe receives the bare origin, never the token`);
      assert.equal(terminateCalls.length, 1, label);
      assert.equal(terminateCalls[0], child, label);
    } finally {
      sb.cleanup();
    }
  }
});

test('injected pingUrl returning { status: 404 } triggers the early stop', async () => {
  const sb = makeSandbox();
  try {
    const origin = 'http://127.0.0.1:54322';
    const pinged = [];
    const terminateCalls = [];
    const child = makeFakeChild(DEAD_PID);
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 30,
        spawnImpl: () => {
          writeFileSync(sb.logFile, `dsh web: ${origin}/?auth=ping-secret\n`);
          return child;
        },
        pingUrl: async (url) => { pinged.push(url); return { ok: false, status: 404 }; },
        terminateChild: async (c) => { terminateCalls.push(c); },
      })),
      (err) => {
        assert.ok(err.message.includes(`Managed web hub at ${origin} returned HTTP 404 on ${PING_ROUTE}`));
        assert.match(err.message, /auth=<redacted>/);
        assert.equal(err.message.includes('ping-secret'), false);
        return true;
      },
    );
    assert.deepEqual(pinged, [origin], 'pingUrl receives the normalized origin, never the token URL');
    assert.equal(terminateCalls.length, 1);
    assert.equal(terminateCalls[0], child);
  } finally {
    sb.cleanup();
  }
});

test('non-404 ping statuses never trigger the early stop; probePingStatus takes precedence over pingUrl', async () => {
  const cases = [
    ['pingUrl null', { pingUrl: async () => null }],
    ['pingUrl { ok: false } without status', { pingUrl: async () => ({ ok: false }) }],
    ['pingUrl { status: 200 }', { pingUrl: async () => ({ status: 200 }) }],
    ['probePingStatus null', { probePingStatus: async () => null }],
    ['probePingStatus 200', { probePingStatus: async () => 200 }],
    ['probePingStatus { status: 500 }', { probePingStatus: async () => ({ status: 500 }) }],
    [
      'probePingStatus null wins over pingUrl { status: 404 }',
      { probePingStatus: async () => null, pingUrl: async () => ({ ok: false, status: 404 }) },
    ],
  ];
  for (const [label, extra] of cases) {
    const sb = makeSandbox();
    let clock = 1_000_000;
    try {
      const origin = 'http://127.0.0.1:54323';
      const terminateCalls = [];
      await assert.rejects(
        () => ensureManagedWebHub(baseOptions(sb, {
          bootTimeoutSec: 2,
          now: () => { clock += 500; return clock; },
          spawnImpl: () => {
            writeFileSync(sb.logFile, `dsh web: ${origin}/?token=non404-secret\n`);
            return makeFakeChild(DEAD_PID);
          },
          terminateChild: async (c) => { terminateCalls.push(c); },
          ...extra,
        })),
        (err) => {
          assert.match(err.message, /Timed out after 2s waiting for the managed web hub to become ready/, label);
          assert.equal(/HTTP 404/.test(err.message), false, `${label}: no early-stop error`);
          assert.equal(err.message.includes('non404-secret'), false, `${label}: tail is redacted`);
          return true;
        },
      );
      assert.equal(terminateCalls.length, 1, `${label}: a boot timeout still terminates the child`);
    } finally {
      sb.cleanup();
    }
  }
});

// ---------------------------------------------------------------------------
// 5. Orphan cleanup
// ---------------------------------------------------------------------------

test('bootTimeout terminates a spawned child that was never handed off', async () => {
  const sb = makeSandbox();
  let clock = 1_000_000;
  try {
    const terminateCalls = [];
    const child = makeFakeChild(DEAD_PID);
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 2,
        now: () => { clock += 500; return clock; },
        spawnImpl: () => {
          writeFileSync(sb.logFile, 'still binding...\n');
          return child;
        },
        pingUrl: async () => null,
        terminateChild: async (c) => { terminateCalls.push(c); },
      })),
      /Timed out after 2s waiting for the managed web hub to become ready/,
    );
    assert.equal(terminateCalls.length, 1);
    assert.equal(terminateCalls[0], child);
  } finally {
    sb.cleanup();
  }
});

test('a child that already exited is not terminated again', async () => {
  const cases = [
    ['non-zero exit', (child) => child.emitExit(7, null), /exited before becoming ready \(exit code 7\)/],
    ['zero exit', (child) => child.emitExit(0, null), /exited with code 0 before becoming ready/],
  ];
  for (const [label, emit, expected] of cases) {
    const sb = makeSandbox();
    try {
      const terminateCalls = [];
      const child = makeFakeChild(DEAD_PID);
      await assert.rejects(
        () => ensureManagedWebHub(baseOptions(sb, {
          bootTimeoutSec: 5,
          spawnImpl: () => {
            writeFileSync(sb.logFile, 'fatal: exited before listening\n');
            queueMicrotask(() => emit(child));
            return child;
          },
          pingUrl: async () => null,
          terminateChild: async (c) => { terminateCalls.push(c); },
        })),
        (err) => {
          assert.match(err.message, expected, label);
          assert.match(err.message, /fatal: exited before listening/, label);
          return true;
        },
      );
      assert.equal(terminateCalls.length, 0, `${label}: no termination for an already-exited child`);
    } finally {
      sb.cleanup();
    }
  }
});

test('a hub handed off on success is never terminated', async () => {
  const sb = makeSandbox();
  try {
    const terminateCalls = [];
    const child = makeFakeChild(LIVE_PID);
    const result = await ensureManagedWebHub(baseOptions(sb, {
      spawnImpl: () => {
        writeManagedHubDiscovery({ url: 'http://127.0.0.1:51234', pid: LIVE_PID, file: sb.discoveryFile });
        return child;
      },
      pingUrl: async () => ({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }),
      terminateChild: async (c) => { terminateCalls.push(c); },
    }));
    assert.equal(result.reused, false);
    assert.equal(result.url, 'http://127.0.0.1:51234');
    assert.equal(terminateCalls.length, 0);
  } finally {
    sb.cleanup();
  }
});

test('default terminateChild never signals the current test process when child.pid === process.pid', async () => {
  const sb = makeSandbox();
  let clock = 1_000_000;
  const originalKill = process.kill;
  const killCalls = [];
  process.kill = (pid, signal) => {
    killCalls.push({ pid, signal });
    return originalKill.call(process, pid, signal);
  };
  try {
    const child = makeFakeChild(process.pid);
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 2,
        now: () => { clock += 500; return clock; },
        spawnImpl: () => {
          writeFileSync(sb.logFile, 'still binding...\n');
          return child;
        },
        pingUrl: async () => null,
      })),
      /Timed out after 2s waiting for the managed web hub to become ready/,
    );
    assert.equal(child.killCalls.length, 0, 'child.kill() must not be called for our own pid');
    const selfKills = killCalls.filter((c) => c.pid === process.pid || c.pid === -process.pid);
    assert.deepEqual(selfKills, [], 'no signal may be sent to our own pid or process group');
    // The test process is still alive and well.
    assert.equal(isPidAlive(process.pid), true);
  } finally {
    process.kill = originalKill;
    sb.cleanup();
  }
});

test('default terminateChild falls back to child.kill() for an invalid pid', async () => {
  const sb = makeSandbox();
  let clock = 1_000_000;
  try {
    const child = makeFakeChild(0);
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 2,
        now: () => { clock += 500; return clock; },
        spawnImpl: () => {
          writeFileSync(sb.logFile, 'still binding...\n');
          return child;
        },
        pingUrl: async () => null,
      })),
      /Timed out after 2s waiting for the managed web hub to become ready/,
    );
    assert.equal(child.killCalls.length, 1, 'an invalid pid falls back to child.kill()');
  } finally {
    sb.cleanup();
  }
});

test('default terminateChild actually reaps a real detached child after a boot timeout', async () => {
  const sb = makeSandbox();
  let clock = 1_000_000;
  const realChild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  realChild.unref();
  const pid = realChild.pid;
  assert.ok(Number.isInteger(pid) && pid > 0 && pid !== process.pid, 'the probe child has its own pid');
  try {
    await assert.rejects(
      () => ensureManagedWebHub(baseOptions(sb, {
        bootTimeoutSec: 2,
        now: () => { clock += 500; return clock; },
        spawnImpl: () => realChild,
        pingUrl: async () => null,
      })),
      /Timed out after 2s waiting for the managed web hub to become ready/,
    );
    let alive = isPidAlive(pid);
    const waitUntil = Date.now() + 3000;
    while (alive !== false && Date.now() < waitUntil) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      alive = isPidAlive(pid);
    }
    assert.equal(alive, false, `real child ${pid} should have been terminated by the default terminator`);
  } finally {
    if (isPidAlive(pid) !== false) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
    sb.cleanup();
  }
});

// ---------------------------------------------------------------------------
// 6. Real-path non-404 continuity and sibling realm guard
// ---------------------------------------------------------------------------

test('default HTTP probe continues polling on non-404 (503 -> 200) and succeeds without terminating', async () => {
  const sb = makeSandbox();
  let pingCalls = 0;
  let origin = '';
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === PING_ROUTE) {
      pingCalls += 1;
      if (pingCalls === 1) {
        res.statusCode = 503;
        res.end(JSON.stringify({ ok: false }));
        return;
      }
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const terminateCalls = [];
  const child = makeFakeChild(LIVE_PID);
  try {
    let sleeps = 0;
    const result = await ensureManagedWebHub(baseOptions(sb, {
      bootTimeoutSec: 5,
      sleep: async () => {
        sleeps += 1;
        if (sleeps === 1) {
          writeManagedHubDiscovery({ url: origin, pid: LIVE_PID, file: sb.discoveryFile });
        }
      },
      spawnImpl: () => {
        writeFileSync(sb.logFile, `dsh web: ${origin}/?token=live-secret\n`);
        return child;
      },
      terminateChild: async (c) => { terminateCalls.push(c); },
    }));
    assert.equal(result.reused, false);
    assert.equal(result.url, origin);
    assert.equal(terminateCalls.length, 0);
    assert.ok(pingCalls >= 2, '503 on first probe must not abort; subsequent 200 succeeds');
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(() => resolve()));
    sb.cleanup();
  }
});

test('default HTTP probe ignores ECONNREFUSED when log origin is not listening yet', async () => {
  const sb = makeSandbox();
  // Reserve an ephemeral port and close it immediately so probes get ECONNREFUSED.
  const closedServer = createServer();
  await new Promise((resolve) => closedServer.listen(0, '127.0.0.1', resolve));
  const deadOrigin = `http://127.0.0.1:${closedServer.address().port}`;
  await new Promise((resolve) => closedServer.close(() => resolve()));

  const readyServer = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === PING_ROUTE) {
      res.end(JSON.stringify({ ok: true, draining: false, managed: true, kind: 'web-managed', profile: 'web' }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false }));
  });
  await new Promise((resolve) => readyServer.listen(0, '127.0.0.1', resolve));
  const readyOrigin = `http://127.0.0.1:${readyServer.address().port}`;

  const terminateCalls = [];
  let sleeps = 0;
  try {
    const result = await ensureManagedWebHub(baseOptions(sb, {
      bootTimeoutSec: 5,
      sleep: async () => {
        sleeps += 1;
        if (sleeps === 1) {
          writeManagedHubDiscovery({ url: readyOrigin, pid: LIVE_PID, file: sb.discoveryFile });
        }
      },
      spawnImpl: () => {
        writeFileSync(sb.logFile, `dsh web: ${deadOrigin}/?token=unused\n`);
        return makeFakeChild(LIVE_PID);
      },
      terminateChild: async (c) => { terminateCalls.push(c); },
    }));
    assert.equal(result.reused, false);
    assert.equal(result.url, readyOrigin);
    assert.equal(terminateCalls.length, 0);
  } finally {
    readyServer.closeAllConnections?.();
    await new Promise((resolve) => readyServer.close(() => resolve()));
    sb.cleanup();
  }
});

test('src/plugin-env.mjs keeps strict realm isolation (node:* builtins only)', () => {
  const source = readFileSync(new URL('../src/plugin-env.mjs', import.meta.url), 'utf8');
  const specs = [
    ...[...source.matchAll(/^\s*import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]),
    ...[...source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
  ];
  for (const spec of specs) {
    assert.equal(spec.startsWith('@deepseek-ai/'), false, `must not import ${spec}`);
    assert.equal(spec.startsWith('node:'), true, `plugin-env.mjs may only import node:* builtins, got ${spec}`);
  }
});
