// v0.4.0 Batch 3: hub routing (`hub_target` auto/desktop/web), on-demand
// managed-hub launch, per-job / per-session route pinning, and `--hub-url`.
//
// What is under test is SHIPPED code driven the way an MCP caller drives it:
// the real `src/server.mjs` over stdio against loopback HTTP doubles, plus the
// hub client's routing primitives called directly with injected readers.
//
// Isolation (non-negotiable):
//  - HOME / USERPROFILE point at a temp dir BEFORE anything resolves
//    ~/.config/dsh-crew, and every discovery/config value is ALSO injected
//    explicitly, so no test can read — let alone delete — the real
//    hub.json / managed-hub.json / config.json.
//  - A managed-hub auto-start is observed through a FAKE `dsh` on a temp PATH
//    that records its invocations. Nothing here ever runs a real `dsh web`.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-v040-home-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;
// NOTE: DSHPLUGIN_CREW_HUB is deliberately NOT deleted here. Every resolution
// below either injects `env` explicitly or runs in a child process whose env is
// built from scratch, so an inherited pin cannot leak into these assertions —
// and mutating the shared process env at module scope would disturb the other
// suites when node runs several test files in one process.

const TEMP_DIRS = [ISOLATED_HOME];

function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), `dsh-crew-v040-${prefix}-`));
  TEMP_DIRS.push(dir);
  return dir;
}

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME; else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = ORIG_USERPROFILE;
  for (const dir of TEMP_DIRS) {
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

const {
  createHubClient,
  resolveHubTarget,
  withDrainingRetry,
  isHubShuttingDownError,
  forBase,
  probeBaseInfo,
  pingBase,
} = await import('../src/hub-client.mjs');

// ---------------------------------------------------------------------------
// loopback hub doubles
// ---------------------------------------------------------------------------

const openServers = new Set();

after(async () => {
  for (const entry of [...openServers]) {
    if (!entry.server.listening) continue;
    entry.server.closeAllConnections?.();
    await new Promise((resolve) => entry.server.close(() => resolve()));
  }
});

/**
 * One stub hub.
 *
 * `identity` is what `/ping` answers: `managed`/`draining`/`kind`/`profile` are
 * exactly the fields `probeBaseInfo` reads, so a test can describe a Desktop
 * hub, a managed web hub, or one that is already draining.
 *
 * `spawnStatus` / `spawnCode` let a test answer `503 HUB_SHUTTING_DOWN` for the
 * FIRST n write dispatches — the draining-hub retry contract.
 */
async function startHub({
  label = 'hub',
  managed = false,
  draining = false,
  kind,
  profile,
  jobs = [],
  spawnStatus = 0,
  spawnCode = null,
  spawnFailures = 0,
  closeStatus = 0,
} = {}) {
  const state = {
    label,
    pings: 0,
    lists: 0,
    spawns: [],
    turns: [],
    closes: [],
    gets: [],
    waits: 0,
    providers: 0,
    probes: 0,
    draining,
    spawnFailuresLeft: spawnFailures,
    nextId: 0,
    jobs: new Map(jobs.map((j) => [j.id, { ...j }])),
  };

  const send = (res, status, body) => {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
    res.end(text);
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname.replace(/^\/_dsh\/dsh-crew/, '');
    const body = async () => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      return raw === '' ? {} : JSON.parse(raw);
    };

    if (path === '/ping') {
      state.pings += 1;
      return send(res, 200, {
        ok: true,
        service: 'dsh-crew-hub',
        managed,
        draining: state.draining,
        ...(kind !== undefined ? { kind } : (managed ? { kind: 'web-managed' } : {})),
        ...(profile !== undefined ? { profile } : (managed ? { profile: 'web' } : {})),
      });
    }
    if (path === '/providers') {
      state.providers += 1;
      return send(res, 200, { ok: true, providers: [], bindings: null });
    }
    if (path === '/jobs' && req.method === 'GET') {
      state.lists += 1;
      return send(res, 200, { ok: true, jobs: [...state.jobs.values()] });
    }
    if (path === '/jobs' && req.method === 'POST') {
      const spec = await body();
      state.spawns.push(spec);
      if (state.spawnFailuresLeft > 0) {
        state.spawnFailuresLeft -= 1;
        return send(res, spawnStatus || 503, {
          ok: false,
          error: 'hub is shutting down',
          ...(spawnCode ? { code: spawnCode } : {}),
        });
      }
      state.nextId += 1;
      const job = {
        id: `hub-${label}-${state.nextId}`,
        status: 'done',
        stopReason: 'completed',
        result: 'ok',
        cwd: spec.cwd,
        // A persistent create answers with the session it minted.
        ...(spec.persistent === true ? { sessionId: `session-${label}-${state.nextId}`, turnIndex: 1 } : {}),
      };
      state.jobs.set(job.id, job);
      return send(res, 200, { ok: true, job });
    }
    if (path === '/worker-probe' && req.method === 'POST') {
      state.probes += 1;
      await body();
      return send(res, 200, { ok: true, result: { tool_call_verified: true, status: 'verified' } });
    }
    if (path === '/jobs/batch' && req.method === 'POST') {
      const payload = await body();
      const views = [];
      for (const spec of payload.jobs ?? []) {
        state.spawns.push(spec);
        state.nextId += 1;
        const job = { id: `hub-${label}-${state.nextId}`, status: 'done', stopReason: 'completed', result: 'ok', cwd: spec.cwd };
        state.jobs.set(job.id, job);
        views.push(job);
      }
      return send(res, 200, { ok: true, jobs: views });
    }
    if (path === '/jobs/wait') {
      state.waits += 1;
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);
      const settled = [];
      const running = [];
      const missing = [];
      for (const id of ids) {
        const job = state.jobs.get(id);
        if (!job) { missing.push(id); continue; }
        if (job.status === 'running') running.push(id); else settled.push(job);
      }
      return send(res, 200, { ok: true, settled, running, missing, maxSettleSeq: settled.length });
    }
    const jobMatch = /^\/jobs\/([^/]+)$/.exec(path);
    if (jobMatch && req.method === 'GET') {
      const id = decodeURIComponent(jobMatch[1]);
      state.gets.push(id);
      const job = state.jobs.get(id);
      if (!job) return send(res, 404, { ok: false, error: 'no such job' });
      return send(res, 200, { ok: true, job });
    }
    const cancelMatch = /^\/jobs\/([^/]+)\/cancel$/.exec(path);
    if (cancelMatch && req.method === 'POST') {
      const id = decodeURIComponent(cancelMatch[1]);
      const job = state.jobs.get(id);
      if (!job) return send(res, 404, { ok: false, error: 'no such job' });
      job.status = 'cancelled';
      return send(res, 200, { ok: true, job });
    }
    const turnMatch = /^\/sessions\/([^/]+)\/turns$/.exec(path);
    if (turnMatch && req.method === 'POST') {
      const sessionId = decodeURIComponent(turnMatch[1]);
      const spec = await body();
      state.turns.push({ sessionId, body: spec });
      state.nextId += 1;
      const job = { id: `hub-${label}-turn-${state.nextId}`, status: 'done', sessionId, stopReason: 'completed', result: 'turn ok' };
      state.jobs.set(job.id, job);
      return send(res, 200, { ok: true, session_id: sessionId, turn_index: 2, job });
    }
    const closeMatch = /^\/sessions\/([^/]+)\/close$/.exec(path);
    if (closeMatch && req.method === 'POST') {
      const sessionId = decodeURIComponent(closeMatch[1]);
      state.closes.push(sessionId);
      if (closeStatus !== 0) return send(res, closeStatus, { ok: false, error: 'no such session', code: 'SESSION_CLOSED' });
      return send(res, 200, { ok: true, session_id: sessionId, closed: true });
    }
    if (path === '/sessions' && req.method === 'GET') {
      return send(res, 200, { ok: true, sessions: [] });
    }
    return send(res, 404, { ok: false, error: `stub hub: no route for ${req.method} ${path}` });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const entry = { server, state, url: `http://127.0.0.1:${server.address().port}` };
  openServers.add(entry);
  return entry;
}

// ---------------------------------------------------------------------------
// 1. resolveHubTarget
// ---------------------------------------------------------------------------

const liveDiscovery = (url) => ({ url, pid: process.pid, startedAt: '2026-01-01T00:00:00.000Z' });

test('resolveHubTarget auto: prefers a Desktop hub over a live managed one, and never launches', async () => {
  const desktop = await startHub({ label: 'desk', managed: false });
  const managed = await startHub({ label: 'mgd', managed: true });
  let launched = 0;
  try {
    const resolved = await resolveHubTarget({
      target: 'auto',
      allowAutoStart: true,
      autoStart: true,
      env: {},
      config: { hub_url: desktop.url },
      discovery: liveDiscovery(desktop.url),
      managedDiscovery: liveDiscovery(managed.url),
      ensureManaged: async () => { launched += 1; return { url: managed.url, kind: 'web-managed', reused: false }; },
    });
    assert.equal(resolved?.url, desktop.url);
    assert.equal(resolved?.kind, 'desktop');
    assert.equal(resolved?.managed, false);
    assert.equal(launched, 0, 'a reachable Desktop hub must not trigger a cold start');
  } finally {
    for (const s of [desktop, managed]) {
      s.server.closeAllConnections?.();
      await new Promise((r) => s.server.close(r));
    }
  }
});

test('resolveHubTarget auto: falls back to an ALIVE managed-hub.json record', async () => {
  const desktop = await startHub({ label: 'dead-desk' });
  const deadUrl = desktop.url;
  desktop.server.closeAllConnections?.();
  await new Promise((r) => desktop.server.close(r));

  const managed = await startHub({ label: 'mgd2', managed: true });
  let launched = 0;
  try {
    const resolved = await resolveHubTarget({
      target: 'auto',
      allowAutoStart: true,
      env: {},
      // The Desktop record is stale: its port is closed. The managed record is
      // alive, so it is the answer.
      config: { hub_url: deadUrl },
      discovery: liveDiscovery(deadUrl),
      managedDiscovery: liveDiscovery(managed.url),
      ensureManaged: async () => { launched += 1; throw new Error('must not be called'); },
    });
    assert.equal(resolved?.url, managed.url);
    assert.equal(resolved?.kind, 'web-managed');
    assert.equal(resolved?.managed, true);
    assert.equal(launched, 0);
  } finally {
    managed.server.closeAllConnections?.();
    await new Promise((r) => managed.server.close(r));
  }
});

test('resolveHubTarget auto: falls back to ensureManaged only when allowAutoStart && autoStart', async () => {
  const autoStarted = await startHub({ label: 'auto', managed: true });
  const calls = [];
  const options = (extra) => ({
    target: 'auto',
    env: {},
    config: { hub_url: 'http://127.0.0.1:1' },
    discovery: null,
    managedDiscovery: null,
    ensureManaged: async (opts) => {
      calls.push(opts);
      return { url: autoStarted.url, kind: 'web-managed', reused: false };
    },
    ...extra,
  });
  try {
    // No permission -> null, and ensureManaged is never called.
    const denied = await resolveHubTarget(options({ allowAutoStart: false, autoStart: true }));
    assert.equal(denied, null);
    assert.equal(calls.length, 0, 'a read-only resolution must never cold-start a hub');

    // Permission but auto_start off -> still null.
    const off = await resolveHubTarget(options({ allowAutoStart: true, autoStart: false }));
    assert.equal(off, null);
    assert.equal(calls.length, 0);

    // Both -> launched, and the boot knobs travel.
    const launched = await resolveHubTarget(options({
      allowAutoStart: true,
      autoStart: true,
      profile: 'webx',
      bootTimeoutSec: 7,
      idleShutdownSec: 11,
    }));
    assert.equal(launched?.url, autoStarted.url);
    assert.equal(launched?.managed, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].profile, 'webx');
    assert.equal(calls[0].bootTimeoutSec, 7);
    assert.equal(calls[0].idleShutdownSec, 11);
  } finally {
    autoStarted.server.closeAllConnections?.();
    await new Promise((r) => autoStarted.server.close(r));
  }
});

test('resolveHubTarget skips a draining hub everywhere', async () => {
  const draining = await startHub({ label: 'drain', managed: true, draining: true });
  let launched = 0;
  try {
    const managed = await resolveHubTarget({
      target: 'auto',
      allowAutoStart: false,
      env: {},
      config: { hub_url: 'http://127.0.0.1:1' },
      discovery: null,
      managedDiscovery: liveDiscovery(draining.url),
      ensureManaged: async () => { launched += 1; return null; },
    });
    assert.equal(managed, null, 'a draining hub is never routed to');
    assert.equal(launched, 0);

    const web = await resolveHubTarget({
      target: 'web',
      allowAutoStart: false,
      env: {},
      config: null,
      discovery: null,
      managedDiscovery: liveDiscovery(draining.url),
    });
    assert.equal(web, null);

    // ...but probeBaseInfo still SEES it, which is what makes the skip explicit.
    const info = await probeBaseInfo(draining.url);
    assert.equal(info?.ok, true);
    assert.equal(info?.draining, true);
    assert.equal(await pingBase(draining.url), false, 'pingBase reports a draining hub as unavailable');
  } finally {
    draining.server.closeAllConnections?.();
    await new Promise((r) => draining.server.close(r));
  }
});

test('resolveHubTarget desktop: never auto-starts and never accepts a managed hub', async () => {
  const managed = await startHub({ label: 'mgd3', managed: true });
  let launched = 0;
  try {
    const resolved = await resolveHubTarget({
      target: 'desktop',
      allowAutoStart: true,
      autoStart: true,
      env: {},
      config: { hub_url: managed.url },
      discovery: liveDiscovery(managed.url),
      managedDiscovery: liveDiscovery(managed.url),
      ensureManaged: async () => { launched += 1; return { url: managed.url, kind: 'web-managed' }; },
    });
    assert.equal(resolved, null, 'a managed hub is not a desktop target');
    assert.equal(launched, 0, 'desktop must never cold-start a managed hub');

    // With a real Desktop hub present it IS returned.
    const desktop = await startHub({ label: 'desk-real', managed: false });
    try {
      const hit = await resolveHubTarget({
        target: 'desktop',
        allowAutoStart: true,
        env: {},
        config: { hub_url: desktop.url },
        discovery: liveDiscovery(desktop.url),
        managedDiscovery: liveDiscovery(managed.url),
      });
      assert.equal(hit?.url, desktop.url);
      assert.equal(hit?.managed, false);
      assert.equal(hit?.kind, 'desktop');
    } finally {
      desktop.server.closeAllConnections?.();
      await new Promise((r) => desktop.server.close(r));
    }
  } finally {
    managed.server.closeAllConnections?.();
    await new Promise((r) => managed.server.close(r));
  }
});

test('resolveHubTarget web: skips the Desktop hub, prefers managed-hub.json, honors DSHPLUGIN_CREW_HUB', async () => {
  const desktop = await startHub({ label: 'desk4', managed: false });
  const managed = await startHub({ label: 'mgd4', managed: true });
  try {
    const hit = await resolveHubTarget({
      target: 'web',
      allowAutoStart: false,
      env: {},
      config: { hub_url: desktop.url },
      discovery: liveDiscovery(desktop.url),
      managedDiscovery: liveDiscovery(managed.url),
    });
    assert.equal(hit?.url, managed.url, 'web must not answer with the Desktop hub');
    assert.equal(hit?.kind, 'web-managed');

    // The explicit pin wins outright — even when it IS the desktop hub, because
    // the user asked for THAT url on purpose.
    const pinned = await resolveHubTarget({
      target: 'web',
      allowAutoStart: false,
      env: { DSHPLUGIN_CREW_HUB: desktop.url },
      config: { hub_url: managed.url },
      discovery: liveDiscovery(managed.url),
      managedDiscovery: liveDiscovery(managed.url),
    });
    assert.equal(pinned?.url, desktop.url);
    assert.equal(pinned?.kind, 'web-manual', 'a non-managed explicit pin is a manual web hub');
    assert.equal(pinned?.managed, false);
  } finally {
    for (const s of [desktop, managed]) {
      s.server.closeAllConnections?.();
      await new Promise((r) => s.server.close(r));
    }
  }
});

test('resolveHubTarget web: auto-starts when nothing is recorded and permission is given', async () => {
  const managed = await startHub({ label: 'mgd5', managed: true });
  const calls = [];
  try {
    const hit = await resolveHubTarget({
      target: 'web',
      allowAutoStart: true,
      autoStart: true,
      profile: 'web',
      env: {},
      config: null,
      discovery: null,
      managedDiscovery: null,
      ensureManaged: async (opts) => {
        calls.push(opts);
        return { url: managed.url, kind: 'web-managed', reused: true };
      },
    });
    assert.equal(hit?.url, managed.url);
    assert.equal(hit?.reused, true);
    assert.equal(calls.length, 1);

    // Without permission the same call answers null instead of spawning.
    const denied = await resolveHubTarget({
      target: 'web',
      allowAutoStart: false,
      autoStart: true,
      env: {},
      config: null,
      discovery: null,
      managedDiscovery: null,
      ensureManaged: async () => { throw new Error('must not be called'); },
    });
    assert.equal(denied, null);
  } finally {
    managed.server.closeAllConnections?.();
    await new Promise((r) => managed.server.close(r));
  }
});

test('resolveHubTarget auto: an explicit dead DSHPLUGIN_CREW_HUB never cold-starts a real hub', async () => {
  // The regression this pins: a caller (or a test) that pins the env var at a
  // dead port must get "unavailable", never a spawned `dsh web`.
  let launched = 0;
  const resolved = await resolveHubTarget({
    target: 'auto',
    allowAutoStart: true,
    autoStart: true,
    env: { DSHPLUGIN_CREW_HUB: 'http://127.0.0.1:1' },
    config: null,
    discovery: null,
    managedDiscovery: null,
    ensureManaged: async () => { launched += 1; return { url: 'http://127.0.0.1:2', kind: 'web-managed' }; },
  });
  assert.equal(resolved, null);
  assert.equal(launched, 0, 'an explicit override is exclusive: no silent managed boot');
});

test('the default hub client exports the routing surface (and the singleton pins too)', async () => {
  assert.equal(typeof resolveHubTarget, 'function');
  assert.equal(typeof withDrainingRetry, 'function');
  assert.equal(typeof isHubShuttingDownError, 'function');
  assert.equal(typeof forBase, 'function');
  assert.equal(typeof probeBaseInfo, 'function');
  assert.equal(typeof pingBase, 'function');
  const pinned = forBase('http://127.0.0.1:4567/');
  assert.equal(pinned.url, 'http://127.0.0.1:4567', 'the pinned url is normalized');
  for (const method of ['ping', 'probeInfo', 'probe', 'spawn', 'spawnBatch', 'list', 'waitJobs',
    'providers', 'get', 'cancel', 'sessionTurn', 'listSessions', 'closeSession']) {
    assert.equal(typeof pinned[method], 'function', `pinned client must expose ${method}()`);
  }
});

test('forBase rejects an empty or non-http URL with a clear error', () => {
  for (const bad of ['', '   ', 'not-a-url', 'ftp://127.0.0.1:3080', null, undefined]) {
    assert.throws(() => forBase(bad), /hub\.forBase/, `forBase(${JSON.stringify(bad)}) must throw`);
  }
});

// ---------------------------------------------------------------------------
// 2. forBase pinning
// ---------------------------------------------------------------------------

test('forBase(pinnedUrl) never diverts to a hub that appears in discovery later', async () => {
  const pinnedHub = await startHub({ label: 'pin', jobs: [{ id: 'hub-pin-1', status: 'done', result: 'pinned body' }] });
  const otherHub = await startHub({ label: 'other', jobs: [{ id: 'hub-other-1', status: 'done', result: 'other body' }] });
  try {
    const client = createHubClient({
      env: {},
      readConfig: () => ({ hub_url: pinnedHub.url }),
      readDiscovery: () => null,
      readManagedDiscovery: () => null,
    });
    const pinned = client.forBase(pinnedHub.url);
    assert.equal(await pinned.ping(), true);

    // A "Desktop instance opens": config + discovery now point at the OTHER hub.
    const client2 = createHubClient({
      env: {},
      readConfig: () => ({ hub_url: otherHub.url }),
      readDiscovery: () => liveDiscovery(otherHub.url),
      readManagedDiscovery: () => null,
    });
    const stillPinned = client2.forBase(pinnedHub.url);

    assert.deepEqual(await stillPinned.list(), [{ id: 'hub-pin-1', status: 'done', result: 'pinned body' }]);
    assert.deepEqual(await stillPinned.get('hub-pin-1', 0), { id: 'hub-pin-1', status: 'done', result: 'pinned body' });
    assert.equal(otherHub.state.lists, 0, 'the pinned client never read the other hub');
    assert.equal(otherHub.state.gets.length, 0, 'nor fetched from it');

    // ...and the pinned client did not move this process's active base.
    assert.equal(client2.getActiveHubUrl(), null, 'a pinned call must not mutate activeBase');

    // waitJobs and sessionTurn are pinned too.
    const waited = await stillPinned.waitJobs({ ids: ['hub-pin-1'], mode: 'all', wait: 0 });
    assert.equal(waited.settled.length, 1);
    assert.equal(otherHub.state.waits, 0);

    const turn = await stillPinned.sessionTurn('session-pin', { task: 'x' });
    assert.equal(turn.sessionId, 'session-pin');
    assert.equal(otherHub.state.turns.length, 0, 'a pinned session turn never reaches another hub');
  } finally {
    for (const s of [pinnedHub, otherHub]) {
      s.server.closeAllConnections?.();
      await new Promise((r) => s.server.close(r));
    }
  }
});

test('forBase surfaces a refused port as an error instead of re-discovering another hub', async () => {
  const dead = await startHub({ label: 'gone' });
  const deadUrl = dead.url;
  dead.server.closeAllConnections?.();
  await new Promise((r) => dead.server.close(r));

  const alive = await startHub({ label: 'alive' });
  try {
    const client = createHubClient({
      env: {},
      readConfig: () => ({ hub_url: deadUrl }),
      // Discovery "knows" a live hub: the DYNAMIC client would switch to it.
      readDiscovery: () => liveDiscovery(alive.url),
    });
    const pinned = client.forBase(deadUrl);
    await assert.rejects(() => pinned.list(), (err) => err instanceof Error);
    assert.equal(alive.state.lists, 0, 'a pinned client must not fail over to a discovered hub');
    assert.equal(client.getActiveHubUrl(), null, 'and must not record an active base for the switch');

    // The dynamic client on the same config DOES switch, which is the behaviour
    // the pin exists to opt out of.
    const dynamicJobs = await client.hub.list();
    assert.deepEqual(dynamicJobs, []);
    assert.equal(alive.state.lists, 1);
  } finally {
    alive.server.closeAllConnections?.();
    await new Promise((r) => alive.server.close(r));
  }
});

// ---------------------------------------------------------------------------
// 3. draining-hub retry
// ---------------------------------------------------------------------------

test('isHubShuttingDownError matches only 503 + HUB_SHUTTING_DOWN', () => {
  assert.equal(isHubShuttingDownError({ status: 503, code: 'HUB_SHUTTING_DOWN' }), true);
  assert.equal(isHubShuttingDownError({ status: '503', code: 'HUB_SHUTTING_DOWN' }), true);
  assert.equal(isHubShuttingDownError({ status: 503, code: 'SOMETHING_ELSE' }), false);
  assert.equal(isHubShuttingDownError({ status: 500, code: 'HUB_SHUTTING_DOWN' }), false);
  assert.equal(isHubShuttingDownError({ code: 'HUB_SHUTTING_DOWN' }), false);
  assert.equal(isHubShuttingDownError(null), false);
  assert.equal(isHubShuttingDownError(new Error('boom')), false);
});

test('withDrainingRetry re-resolves and retries ONCE after 503 HUB_SHUTTING_DOWN', async () => {
  let resolutions = 0;
  const seen = [];
  const result = await withDrainingRetry(
    async () => {
      resolutions += 1;
      return resolutions === 1 ? 'draining-hub' : 'fresh-hub';
    },
    async (target) => {
      seen.push(target);
      if (target === 'draining-hub') throw Object.assign(new Error('shutting down'), { status: 503, code: 'HUB_SHUTTING_DOWN' });
      return `ran on ${target}`;
    },
  );
  assert.equal(result, 'ran on fresh-hub');
  assert.deepEqual(seen, ['draining-hub', 'fresh-hub']);
  assert.equal(resolutions, 2);
});

test('withDrainingRetry does NOT retry any other failure', async () => {
  let resolutions = 0;
  await assert.rejects(
    () => withDrainingRetry(
      async () => { resolutions += 1; return 'hub-a'; },
      async () => { throw Object.assign(new Error('boom'), { status: 500 }); },
    ),
    (err) => err.status === 500,
  );
  assert.equal(resolutions, 1, 'a non-draining error must not re-resolve');

  // A second draining 503 also surfaces: exactly ONE retry.
  let attempts = 0;
  await assert.rejects(
    () => withDrainingRetry(
      async () => 'hub-a',
      async () => {
        attempts += 1;
        throw Object.assign(new Error('shutting down'), { status: 503, code: 'HUB_SHUTTING_DOWN' });
      },
    ),
    (err) => err.status === 503 && err.code === 'HUB_SHUTTING_DOWN',
  );
  assert.equal(attempts, 2, 'the retry happens exactly once');
});

test('withDrainingRetry rethrows the ORIGINAL error when nothing re-resolves', async () => {
  await assert.rejects(
    () => withDrainingRetry(
      async () => null,
      async () => { throw Object.assign(new Error('shutting down'), { status: 503, code: 'HUB_SHUTTING_DOWN' }); },
    ),
    (err) => err.status === 503 && /shutting down/.test(err.message),
  );
});

// ---------------------------------------------------------------------------
// 4. MCP server integration
// ---------------------------------------------------------------------------

/**
 * A fake `dsh` on a temp PATH.
 *
 * Auto-start detection must be an OBSERVATION, not an inference: this script
 * appends one line per invocation to `recordFile`. `ensureManagedWebHub` spawns
 * `dsh --profile <p> --no-open --port 0` through `prepareSpawnSpec`, which resolves a bare
 * `dsh` on PATH — on Windows that means a `dsh.cmd` batch file (never
 * `shell: true`), which unwraps/spawns fine. The script itself just records and
 * exits non-zero, so the boot fails fast and the caller reports "unavailable".
 */
function makeFakeDshPath() {
  const dir = tempDir('fake-dsh');
  const recordFile = join(dir, 'invocations.log');
  writeFileSync(recordFile, '');
  const scriptPath = join(dir, 'fake-dsh.mjs');
  writeFileSync(scriptPath, [
    "import { appendFileSync } from 'node:fs';",
    `appendFileSync(${JSON.stringify(recordFile)}, process.argv.slice(2).join(' ') + '\\n');`,
    'process.exitCode = 3;',
    '',
  ].join('\n'));

  if (process.platform === 'win32') {
    // prepareSpawnSpec resolves dsh -> dsh.cmd through PATHEXT; a hand-written
    // .cmd is run by cmd.exe with a verbatim argument line (no shell:true).
    const cmdPath = join(dir, 'dsh.cmd');
    writeFileSync(cmdPath, `@echo off\r\n"${process.execPath}" "${scriptPath}" %*\r\n`);
  } else {
    const shPath = join(dir, 'dsh');
    writeFileSync(shPath, `#!/bin/sh\nexec "${process.execPath}" "${scriptPath}" "$@"\n`);
    chmodSync(shPath, 0o755);
  }
  return {
    dir,
    recordFile,
    invocations: () => readFileSync(recordFile, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean),
  };
}

/** Spawn the REAL src/server.mjs over stdio with an isolated HOME and PATH. */
async function startServer({ env = {}, fakeDsh = null, config = null } = {}) {
  // Start from a clean isolated config dir every time: a leftover hub.json or
  // managed-hub.json from an earlier test would silently redirect resolution.
  const cfgDir = join(ISOLATED_HOME, '.config', 'dsh-crew');
  rmSync(cfgDir, { recursive: true, force: true });
  if (config !== null) {
    mkdirSync(cfgDir, { recursive: true });
    writeFileSync(join(cfgDir, 'config.json'), JSON.stringify(config, null, 2));
  }

  const childEnv = {
    ...process.env,
    HOME: ISOLATED_HOME,
    USERPROFILE: ISOLATED_HOME,
    DSH_CREW_MAX_PERMISSION: '',
    ...env,
  };
  // The routing assertions depend on the child's env being under THIS test's
  // control. `pluginEnv` also reads the legacy `DSH_CREW_HUB` name, so both
  // spellings are stripped and only an explicitly requested pin is restored.
  delete childEnv.DSHPLUGIN_CREW_HUB;
  delete childEnv.DSH_CREW_HUB;
  if (env.DSHPLUGIN_CREW_HUB !== undefined) childEnv.DSHPLUGIN_CREW_HUB = env.DSHPLUGIN_CREW_HUB;
  if (fakeDsh) {
    childEnv.PATH = `${fakeDsh.dir}${delimiter}${childEnv.PATH ?? ''}`;
    childEnv.Path = childEnv.PATH;
  }

  const child = spawn(process.execPath, [join(ROOT, 'src', 'server.mjs')], {
    cwd: ROOT,
    env: childEnv,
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
        const waiter = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
      }
    }
  });
  child.stderr.on('data', () => {});

  const request = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 25_000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  await request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'hub-routing-v040', version: '0.0.0' },
  });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const callTool = async (name, args) => {
    const res = await request('tools/call', { name, arguments: args });
    const raw = res.result?.content?.[0]?.text ?? '';
    let payload;
    try { payload = JSON.parse(raw); } catch { payload = raw; }
    return { res, payload, text: raw, isError: res.result?.isError === true };
  };

  return {
    callTool,
    request,
    child,
    async stop() {
      child.kill();
      await new Promise((resolve) => child.once('exit', resolve));
    },
  };
}

const flashConfig = (extra = {}) => ({
  mode: 'auto',
  // Deliberately a CLOSED port: a real DSH may well be listening on :3080, and
  // these tests must never probe — let alone dispatch to — it. Each test that
  // needs a live hub pins one explicitly.
  hub_url: 'http://127.0.0.1:1',
  // Auto-start is OFF by default so no test can reach a real `dsh` unless it
  // says so; the tests that exercise launch permission enable it explicitly
  // (and always run behind the fake `dsh` shim installed by startServer).
  hub_auto_start: false,
  flash_provider: 'deepseek-official',
  flash_model: 'deepseek-v4.1-flash',
  pro_provider: 'deepseek-official',
  pro_model: 'deepseek-v4.1-flash',
  ...extra,
});

function codeOf(payload) {
  return payload && typeof payload === 'object' ? payload.code ?? null : null;
}

test('tools/list advertises the five hub routing knobs on dsh_worker_config', async () => {
  // A bare config (no hub_* overrides) so the DEFAULTS are what gets reported.
  // The fake `dsh` is a safety net: if reading the defaults ever resolved with
  // launch permission, the invocation would be RECORDED here instead of booting
  // a real hub on this machine.
  const fakeDsh = makeFakeDshPath();
  const mcp = await startServer({
    fakeDsh,
    config: {
      mode: 'auto',
      hub_url: 'http://127.0.0.1:1',
      flash_provider: 'deepseek-official',
      flash_model: 'deepseek-v4.1-flash',
      pro_provider: 'deepseek-official',
      pro_model: 'deepseek-v4.1-flash',
    },
  });
  try {
    const listed = await mcp.request('tools/list', {});
    const tools = new Map((listed.result?.tools ?? []).map((t) => [t.name, t]));
    const props = tools.get('dsh_worker_config').inputSchema.properties ?? {};
    assert.equal(props.hub_target?.type, 'string');
    assert.ok(JSON.stringify(props.hub_target).includes('auto'));
    assert.ok(JSON.stringify(props.hub_target).includes('desktop'));
    assert.ok(JSON.stringify(props.hub_target).includes('web'));
    assert.equal(props.hub_auto_start?.type, 'boolean');
    assert.ok(JSON.stringify(props.hub_idle_shutdown_sec).includes('integer'));
    assert.equal(props.hub_profile?.type, 'string');
    assert.equal(props.hub_profile?.minLength, 1);
    assert.equal(props.hub_profile?.maxLength, 64);
    assert.equal(props.hub_profile?.pattern, '^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$');
    assert.ok(JSON.stringify(props.hub_boot_timeout_sec).includes('integer'));

    const cfg = await mcp.callTool('dsh_worker_config', {});
    assert.equal(cfg.payload.hub_target, 'auto');
    assert.equal(cfg.payload.hub_auto_start, true);
    assert.equal(cfg.payload.hub_idle_shutdown_sec, 300);
    assert.equal(cfg.payload.hub_profile, 'web');
    assert.equal(cfg.payload.hub_boot_timeout_sec, 60);
    assert.deepEqual(fakeDsh.invocations(), [], 'reading config defaults must never spawn a hub');
  } finally {
    await mcp.stop();
  }
});

test('dsh_worker_config reports the resolved hub WITHOUT auto-starting one', async () => {
  const fakeDsh = makeFakeDshPath();
  const hub = await startHub({ label: 'cfg', managed: true });
  try {
    // hub_target: 'web' with nothing recorded would auto-start if the tool were
    // allowed to — it is not, and the empty invocation log proves it.
    const mcp = await startServer({
      fakeDsh,
      config: flashConfig({ hub_target: 'web', hub_auto_start: true, hub_url: 'http://127.0.0.1:1' }),
      env: {},
    });
    try {
      const cfg = await mcp.callTool('dsh_worker_config', {});
      assert.equal(cfg.payload.hub_reachable, false, cfg.text);
      assert.equal(cfg.payload.hub_url, null);
      assert.equal(cfg.payload.active_hub_kind, null);
      assert.equal(cfg.payload.hub_target, 'web', 'the CONFIG value must not be overwritten by the resolved kind');
      assert.deepEqual(fakeDsh.invocations(), [], 'a read-only config call must never spawn a hub');
      assert.equal(cfg.payload.available_providers, undefined);
      assert.equal(cfg.payload.available_providers_summary, null);
      const cfgExpanded = await mcp.callTool('dsh_worker_config', { include_providers: true });
      assert.equal(cfgExpanded.payload.available_providers, null);
    } finally {
      await mcp.stop();
    }

    // With a live hub the same call resolves it and names its kind.
    const pinned = await startHub({ label: 'cfg2', managed: false });
    try {
      const mcp2 = await startServer({
        fakeDsh,
        config: flashConfig({ hub_target: 'auto', hub_url: pinned.url }),
        env: { DSHPLUGIN_CREW_HUB: pinned.url },
      });
      try {
        const cfg2 = await mcp2.callTool('dsh_worker_config', {});
        assert.equal(cfg2.payload.hub_reachable, true, cfg2.text);
        assert.equal(cfg2.payload.hub_url, pinned.url);
        assert.equal(cfg2.payload.active_hub_kind, 'desktop');
        assert.equal(cfg2.payload.hub_target, 'auto');
        assert.deepEqual(fakeDsh.invocations(), [], 'still no auto-start');
      } finally {
        await mcp2.stop();
      }
    } finally {
      pinned.server.closeAllConnections?.();
      await new Promise((r) => pinned.server.close(r));
    }
  } finally {
    hub.server.closeAllConnections?.();
    await new Promise((r) => hub.server.close(r));
  }
});

test('dsh_worker_status / dsh_worker_result never auto-start a hub either', async () => {
  const fakeDsh = makeFakeDshPath();
  const mcp = await startServer({
    fakeDsh,
    config: flashConfig({ hub_target: 'web', hub_auto_start: true, hub_url: 'http://127.0.0.1:1' }),
  });
  try {
    const status = await mcp.callTool('dsh_worker_status', {});
    assert.equal(status.isError, false, status.text);
    assert.deepEqual(status.payload, [], 'no jobs and no locks, from a hub that is not running');

    const result = await mcp.callTool('dsh_worker_result', { job_id: 'hub-not-there' });
    assert.ok(result.payload.error, result.text);

    assert.deepEqual(fakeDsh.invocations(), [], 'status/result must never cold-start a hub');
  } finally {
    await mcp.stop();
  }
});

test('dsh_worker_probe on a DISALLOWED route never launches a hub', async () => {
  const fakeDsh = makeFakeDshPath();
  // Only the flash route is configured; codex is not in the allow list.
  const mcp = await startServer({
    fakeDsh,
    config: flashConfig({ hub_target: 'web', hub_auto_start: true, hub_url: 'http://127.0.0.1:1' }),
  });
  try {
    const refused = await mcp.callTool('dsh_worker_probe', { provider: 'codex', model: 'gpt-6.2-astra' });
    assert.equal(codeOf(refused.payload), 'MODEL_NOT_ALLOWED', refused.text);
    assert.deepEqual(fakeDsh.invocations(), [], 'the allow-list gate must precede any hub work');
  } finally {
    await mcp.stop();
  }
});

test('dsh_worker_probe on an ALLOWED route surfaces hub_target and hub_url', async () => {
  const hub = await startHub({ label: 'probe', managed: true, kind: 'web-managed', profile: 'web' });
  const fakeDsh = makeFakeDshPath();
  try {
    // The managed record is live, so `hub_target: web` resolves it with no boot.
    const mcp = await startServer({
      fakeDsh,
      env: {},
      config: flashConfig({ hub_target: 'web', hub_auto_start: true }),
    });
    try {
      // Point the resolution at the live stub through the managed discovery file.
      const managedFile = join(ISOLATED_HOME, '.config', 'dsh-crew', 'managed-hub.json');
      mkdirSync(dirname(managedFile), { recursive: true });
      writeFileSync(managedFile, JSON.stringify({ url: hub.url, pid: process.pid, kind: 'web-managed', profile: 'web' }));

      const probe = await mcp.callTool('dsh_worker_probe', {});
      assert.equal(probe.isError, false, probe.text);
      assert.equal(probe.payload.tool_call_verified, true, probe.text);
      assert.equal(probe.payload.hub_target, 'web-managed', probe.text);
      assert.equal(probe.payload.hub_url, hub.url, probe.text);
      assert.ok(hub.state.probes >= 1, 'the probe really reached the resolved hub');
      assert.deepEqual(fakeDsh.invocations(), [], 'a recorded live hub means no cold start');
    } finally {
      await mcp.stop();
      rmSync(join(ISOLATED_HOME, '.config', 'dsh-crew', 'managed-hub.json'), { force: true });
    }
  } finally {
    hub.server.closeAllConnections?.();
    await new Promise((r) => hub.server.close(r));
  }
});

test('dsh_swarm_worker DOES auto-start a managed web hub when allowed', { timeout: 60_000 }, async () => {
  // The dispatch path is the one place a cold start is legitimate, so it must
  // actually reach `dsh --profile <p> --no-open --port 0`. The fake `dsh` records the argv and
  // exits non-zero, so the boot fails fast; `mode: "hub"` then refuses instead of
  // silently falling back to a standalone runtime this test never wants to run.
  const fakeDsh = makeFakeDshPath();
  const cwd = tempDir('launch-cwd');
  const mcp = await startServer({
    fakeDsh,
    env: {},
    config: flashConfig({
      mode: 'hub',
      hub_target: 'web',
      hub_auto_start: true,
      // Fake `dsh` exits immediately with code 3, so boot still fails fast; a 10s
      // budget avoids racing Windows `cmd.exe` + `node.exe` shim startup latency.
      hub_boot_timeout_sec: 10,
      hub_profile: 'web',
    }),
  });
  try {
    const res = await mcp.callTool('dsh_swarm_worker', { task: 'needs a hub', cwd, wait: false });
    assert.equal(res.isError, true, `mode: "hub" with no hub must refuse: ${res.text}`);
    assert.match(res.text, /no DSH hub is reachable/);

    const invocations = fakeDsh.invocations();
    assert.ok(invocations.length >= 1, 'the dispatch path must have tried to start a hub');
    assert.match(invocations[0], /--profile web --no-open --port 0/);
  } finally {
    await mcp.stop();
  }
});

test('dsh_swarm_worker returns hub_target, hub_url and a --hub-url watch_cmd', async () => {
  const hub = await startHub({ label: 'swarm' });
  const cwd = tempDir('swarm-cwd');
  try {
    const mcp = await startServer({
      env: { DSHPLUGIN_CREW_HUB: hub.url },
      config: flashConfig({ mode: 'auto' }),
    });
    try {
      const res = await mcp.callTool('dsh_swarm_worker', { task: 'routed dispatch', cwd, wait: false });
      assert.equal(res.isError, false, res.text);
      assert.equal(res.payload.hub_target, 'desktop', res.text);
      assert.equal(res.payload.hub_url, hub.url);
      assert.ok(
        res.payload.watch_cmd.endsWith(`--deadline 0 --hub-url ${hub.url}`),
        `watch_cmd must pin the hub: ${res.payload.watch_cmd}`,
      );
      assert.equal(hub.state.spawns.length, 1);
    } finally {
      await mcp.stop();
    }
  } finally {
    hub.server.closeAllConnections?.();
    await new Promise((r) => hub.server.close(r));
  }
});

test('dsh_swarm_worker survives ONE 503 HUB_SHUTTING_DOWN by re-resolving', async () => {
  // First dispatch is refused as draining; the retry must land.
  const first = await startHub({ label: 'drainy', spawnStatus: 503, spawnCode: 'HUB_SHUTTING_DOWN', spawnFailures: 1 });
  const cwd = tempDir('drain-cwd');
  try {
    const mcp = await startServer({
      env: { DSHPLUGIN_CREW_HUB: first.url },
      config: flashConfig({ mode: 'auto' }),
    });
    try {
      const res = await mcp.callTool('dsh_swarm_worker', { task: 'draining retry', cwd, wait: false });
      // With an explicit pin the re-resolve answers the SAME hub, and the second
      // attempt succeeds because the stub only refuses once.
      assert.equal(res.isError, false, res.text);
      assert.equal(res.payload.ok, true, res.text);
      assert.equal(first.state.spawns.length, 2, 'exactly one retry');
      assert.equal(res.payload.hub_url, first.url);
    } finally {
      await mcp.stop();
    }
  } finally {
    first.server.closeAllConnections?.();
    await new Promise((r) => first.server.close(r));
  }
});

test('a persistent session stays pinned to its hub and dsh_session_close cleans the route', async () => {
  const original = await startHub({ label: 'sess', managed: true });
  // The Desktop hub that appears later has never heard of the session: it answers
  // SESSION_CLOSED, which is what makes the second close observable.
  const newcomer = await startHub({ label: 'desk-new', managed: false, closeStatus: 404 });
  const cwd = tempDir('sess-cwd');
  const crewDir = join(ISOLATED_HOME, '.config', 'dsh-crew');
  const managedFile = join(crewDir, 'managed-hub.json');
  const desktopFile = join(crewDir, 'hub.json');
  try {
    const mcp = await startServer({
      env: {},
      // The create turn resolves the MANAGED hub, because that is the kind this
      // target asks for.
      config: flashConfig({ mode: 'auto', persistent_sessions: true, hub_target: 'web' }),
    });
    try {
      writeFileSync(managedFile, JSON.stringify({ url: original.url, pid: process.pid, kind: 'web-managed', profile: 'web' }));

      const first = await mcp.callTool('dsh_swarm_worker', { task: 'turn one', cwd, persistent: true });
      assert.equal(first.isError, false, first.text);
      const sessionId = first.payload.session_id;
      assert.ok(sessionId, first.text);
      assert.equal(original.state.spawns.length, 1);
      assert.equal(first.payload.hub_url, original.url, first.text);
      assert.equal(first.payload.hub_target, 'web-managed', first.text);

      // A Desktop DSH instance opens and publishes hub.json, and the session
      // target is switched back to 'auto' — which WOULD prefer that Desktop hub
      // from now on. The persistent follow-up must still not move.
      writeFileSync(desktopFile, JSON.stringify({ url: newcomer.url, pid: process.pid }));
      await mcp.callTool('dsh_worker_config', { hub_target: 'auto' });

      const second = await mcp.callTool('dsh_swarm_worker', { task: 'turn two', cwd, session_id: sessionId, tier: 'pro' });
      assert.equal(second.isError, false, second.text);
      assert.equal(original.state.turns.length, 1, 'the follow-up reached the ORIGINAL hub');
      assert.equal(newcomer.state.turns.length, 0, 'and never the freshly discovered Desktop hub');
      assert.equal(newcomer.state.spawns.length, 0);
      assert.equal(second.payload.hub_url, original.url, 'the answer still names the session hub');

      // Closing targets the original hub too.
      const closed = await mcp.callTool('dsh_session_close', { session_id: sessionId });
      assert.equal(closed.payload.closed, true, closed.text);
      assert.deepEqual(original.state.closes, [sessionId]);
      assert.equal(newcomer.state.closes.length, 0);

      // After the close the route is gone, so a second close re-resolves (and
      // now lands on the Desktop hub, which has no such session) rather than
      // replaying a stale entry against the original one.
      const again = await mcp.callTool('dsh_session_close', { session_id: sessionId });
      assert.equal(again.payload.closed, false, again.text);
      assert.deepEqual(original.state.closes, [sessionId], 'the original hub was not asked twice');
      assert.equal(newcomer.state.closes.length, 1, 'the re-resolved hub answered the second close');
    } finally {
      await mcp.stop();
      rmSync(managedFile, { force: true });
      rmSync(desktopFile, { force: true });
    }
  } finally {
    for (const s of [original, newcomer]) {
      s.server.closeAllConnections?.();
      await new Promise((r) => s.server.close(r));
    }
  }
});

test('route maps are bounded so a long-lived session cannot grow them forever', async () => {
  // M-02: all route & metadata maps use bounded LRU eviction (protecting active locks).
  const source = readFileSync(join(ROOT, 'src', 'mcp', 'hub-router.mjs'), 'utf8');
  assert.match(source, /const MAX_ROUTE_ENTRIES = 2000;/);
  assert.match(source, /const hubJobRoutes = new Map\(\)/);
  assert.match(source, /const hubSessionRoutes = new Map\(\)/);
  assert.match(source, /const hubOrigins = new Map\(\)/);
  assert.match(source, /const hubDispatchMeta = new Map\(\)/);
  assert.match(source, /lruSet\(hubJobRoutes,/);
  assert.match(source, /lruSet\(hubSessionRoutes,/);
  assert.match(source, /lruSet\(hubOrigins,/);
  assert.match(source, /lruSet\(hubDispatchMeta,/);
});

test('read-only tools pass allowAutoStart: false and dispatch paths pass true', async () => {
  const source = [
    readFileSync(join(ROOT, 'src', 'server.mjs'), 'utf8'),
    readFileSync(join(ROOT, 'src', 'mcp', 'hub-router.mjs'), 'utf8'),
    readFileSync(join(ROOT, 'src', 'mcp', 'swarm-dispatch.mjs'), 'utf8'),
  ].join('\n');
  // Every read/control site (including dsh_worker_probe, H-02) must resolve without launch permission.
  const falseCount = (source.match(/resolve(?:HubOptions|Target)\(false\)/g) ?? []).length;
  const trueCount = (source.match(/resolve(?:HubOptions|Target)\(true\)/g) ?? []).length;
  assert.ok(falseCount >= 5, `expected at least 5 read-only resolutions (including probe), saw ${falseCount}`);
  assert.ok(trueCount >= 1, `expected dispatch path to allow launch, saw ${trueCount}`);
  assert.match(source, /runWithDrainingRetry\([\s\S]*?allowAutoStart:\s*false/);
});

test('the MCP server keeps every v0.3 tool and gains no new one', async () => {
  const mcp = await startServer({ config: flashConfig({ hub_auto_start: true }) });
  try {
    const listed = await mcp.request('tools/list', {});
    const names = (listed.result?.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(names, [
      'dsh_session_close',
      'dsh_swarm_worker',
      'dsh_worker_cancel',
      'dsh_worker_config',
      'dsh_worker_probe',
      'dsh_worker_result',
      'dsh_worker_status',
    ]);
    assert.equal(existsSync(join(ISOLATED_HOME, '.config', 'dsh-crew', 'hub.json')), false,
      'nothing in this suite may create a real discovery record');
  } finally {
    await mcp.stop();
  }
});

test('hub-client stays Realm-isolated: node: builtins and sibling modules only', () => {
  for (const rel of ['src/hub-client.mjs', 'scripts/dsh-watch.mjs']) {
    const source = readFileSync(join(ROOT, rel), 'utf8');
    const specs = [
      ...[...source.matchAll(/^\s*import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]),
      ...[...source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
    ];
    for (const spec of specs) {
      assert.equal(spec.startsWith('@deepseek-ai/'), false, `${rel} must not import ${spec}`);
      assert.equal(
        spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../'),
        true,
        `${rel} imports a non-builtin, non-sibling module: ${spec}`,
      );
    }
  }
});

test('dsh-watch.mjs declares no third-party dependency and imports the loopback normalizer', () => {
  const source = readFileSync(join(ROOT, 'scripts', 'dsh-watch.mjs'), 'utf8');
  assert.match(source, /import \{ normalizeLoopbackHubUrl \} from '\.\.\/src\/hub-discovery\.mjs';/);
  assert.match(source, /'--hub-url'/);
});
