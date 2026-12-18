// v0.6.1 Track E (#5/#7/#8): MCP client concurrency, conservative lock probes,
// and redacted hub-probe diagnostics.
//
// Isolation mirrors tests/hub-routing-v040.test.mjs and
// tests/cwd-lock-selfheal.test.mjs:
//  - HOME / USERPROFILE point at a fresh temp dir BEFORE the hub client is
//    imported, and MCP children inherit that isolated home.
//  - Every HTTP double is a loopback server that is closed in `finally`/`after`.
//  - Every `src/server.mjs` child is stopped in `finally`; its PATH is empty for
//    mixed-batch tests so the real `agy` CLI can never run.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-v061-e-home-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;

const TEMP_DIRS = [ISOLATED_HOME];

function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), `dsh-crew-v061-e-${prefix}-`));
  TEMP_DIRS.push(dir);
  return dir;
}

// A directory with no executable in it: used only for the CLI item that forces
// a mixed batch. Spawning `agy` then fails harmlessly with ENOENT.
const EMPTY_PATH = tempDir('empty-path');
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

const {
  createHubClient,
  getLastProbeDiagnostics,
  resetHubClientState,
} = await import('../src/hub-client.mjs');
const { createSwarmDispatcher } = await import('../src/mcp/swarm-dispatch.mjs');
const { createHubRouter } = await import('../src/mcp/hub-router.mjs');
const { readGlobalConfig } = await import('../src/config-store.mjs');
const { getCwdLocks, normalizeCwd } = await import('../src/cwd-lock.mjs');

const ORIG_PLUGIN_HUB = process.env.DSHPLUGIN_CREW_HUB;
const ORIG_LEGACY_HUB = process.env.DSH_CREW_HUB;
const ORIG_PATH = process.env.PATH ?? process.env.Path;

function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function resetProcessHubEnv() {
  restoreEnv('DSHPLUGIN_CREW_HUB', ORIG_PLUGIN_HUB);
  restoreEnv('DSH_CREW_HUB', ORIG_LEGACY_HUB);
  resetHubClientState();
}

/** @type {Set<import('node:http').Server>} */
const OPEN_SERVERS = new Set();

after(async () => {
  for (const server of [...OPEN_SERVERS]) {
    try { server.closeAllConnections?.(); } catch {}
    try {
      if (server.listening) await new Promise((resolve) => server.close(() => resolve()));
    } catch {}
  }
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  for (const dir of TEMP_DIRS.reverse()) {
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

// ---------------------------------------------------------------------------
// HTTP + MCP helpers
// ---------------------------------------------------------------------------

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(text),
  });
  res.end(text);
  return true;
}

function sendRaw(res, status, text, contentType = 'text/plain') {
  res.writeHead(status, {
    'content-type': contentType,
    'content-length': Buffer.byteLength(text),
  });
  res.end(text);
  return true;
}

async function startHttp(handler) {
  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain' });
      if (!res.writableEnded) res.end(`stub handler error: ${err?.message ?? String(err)}`);
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  OPEN_SERVERS.add(server);
  return {
    server,
    url: `http://127.0.0.1:${server.address().port}`,
    async close() {
      server.closeAllConnections?.();
      if (server.listening) await new Promise((resolve) => server.close(() => resolve()));
      OPEN_SERVERS.delete(server);
    },
  };
}

/**
 * A configurable loopback hub double.
 *
 * Route hooks receive one context object and return truthy when they wrote the
 * response themselves. Returning false/undefined lets the default hub response
 * run, which is why a hook can first mutate `state` (for example set draining)
 * and then fall through to `createJob`.
 */
async function startHubStub(options = {}) {
  const state = {
    label: options.label ?? 'hub',
    pings: 0,
    spawns: [],
    batches: 0,
    waits: 0,
    gets: [],
    lists: 0,
    nextId: 0,
    jobs: new Map(),
    draining: Boolean(options.draining),
    spawnStatus: 0,
    spawnCode: null,
    waitStatus: 0,
    ...(options.state ?? {}),
  };

  let stub = null;
  const handler = async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname.replace(/^\/_dsh\/dsh-crew/, '');
    let bodyPromise = null;
    const readBody = () => {
      if (!bodyPromise) {
        bodyPromise = (async () => {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          try { return raw === '' ? {} : JSON.parse(raw); } catch { return {}; }
        })();
      }
      return bodyPromise;
    };
    const createJob = (spec, status = 'running', extra = {}) => {
      state.nextId += 1;
      const job = {
        id: `${state.label}-${state.nextId}`,
        status,
        task: spec?.task ?? null,
        cwd: spec?.cwd,
        tokens: { input: 0, output: 0, reasoning: 0 },
        ...extra,
      };
      if (status === 'done' && !Object.hasOwn(job, 'result')) job.result = options.doneResult ?? 'ok';
      state.jobs.set(job.id, job);
      return job;
    };
    const ctx = {
      req,
      res,
      url,
      path,
      state,
      stub,
      options,
      readBody,
      createJob,
      json: sendJson,
      raw: sendRaw,
      sleep,
    };

    if (path === '/ping') {
      state.pings += 1;
      if (options.ping) {
        const handled = await options.ping(ctx);
        if (handled) return;
      }
      return sendJson(res, 200, {
        ok: true,
        service: 'dsh-crew-hub',
        managed: Boolean(options.managed),
        draining: Boolean(state.draining),
        ...(options.kind !== undefined ? { kind: options.kind } : (options.managed ? { kind: 'web-managed' } : {})),
        ...(options.profile !== undefined ? { profile: options.profile } : (options.managed ? { profile: 'web' } : {})),
      });
    }

    if (path === '/providers') {
      return sendJson(res, 200, { ok: true, providers: [], bindings: null });
    }

    if (path === '/jobs' && req.method === 'GET') {
      state.lists += 1;
      return sendJson(res, 200, { ok: true, jobs: [...state.jobs.values()] });
    }

    if (path === '/jobs' && req.method === 'POST') {
      const spec = await readBody();
      state.spawns.push(spec);
      if (options.spawn) {
        const handled = await options.spawn(ctx, spec);
        if (handled) return;
      }
      if (state.spawnStatus) {
        return sendJson(res, state.spawnStatus, {
          ok: false,
          error: `stub spawn failure (${state.spawnStatus})`,
          ...(state.spawnCode ? { code: state.spawnCode } : {}),
        });
      }
      const job = createJob(spec, options.spawnedStatus ?? state.spawnedStatus ?? 'running', { cwd: spec.cwd });
      return sendJson(res, 200, { ok: true, job });
    }

    if (path === '/jobs/batch' && req.method === 'POST') {
      state.batches += 1;
      const payload = await readBody();
      const specs = Array.isArray(payload.jobs) ? payload.jobs : [];
      for (const spec of specs) state.spawns.push(spec);
      if (options.batch) {
        const handled = await options.batch(ctx, specs);
        if (handled) return;
      }
      if (state.spawnStatus) {
        return sendJson(res, state.spawnStatus, {
          ok: false,
          error: `stub spawn failure (${state.spawnStatus})`,
          ...(state.spawnCode ? { code: state.spawnCode } : {}),
        });
      }
      const batchStatus = options.batchStatus ?? options.spawnedStatus ?? state.spawnedStatus ?? 'running';
      const views = specs.map((spec) => createJob(spec, batchStatus, { cwd: spec.cwd }));
      return sendJson(res, 200, { ok: true, jobs: views });
    }

    if (path === '/jobs/wait' && req.method === 'GET') {
      state.waits += 1;
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);
      if (options.wait) {
        const handled = await options.wait(ctx, ids);
        if (handled) return;
      }
      if (state.waitStatus) {
        return sendJson(res, state.waitStatus, { ok: false, error: `stub wait failure (${state.waitStatus})` });
      }
      const settled = [];
      const running = [];
      const missing = [];
      for (const id of ids) {
        const job = state.jobs.get(id);
        if (!job) {
          missing.push(id);
        } else if (job.status === 'running') {
          running.push(id);
        } else {
          const view = { ...job };
          if (options.waitOmitResult) delete view.result;
          settled.push(view);
        }
      }
      return sendJson(res, 200, { ok: true, settled, running, missing, maxSettleSeq: settled.length });
    }

    const jobMatch = /^\/jobs\/([^/]+)$/.exec(path);
    if (jobMatch && req.method === 'GET') {
      const id = decodeURIComponent(jobMatch[1]);
      const wait = Number(url.searchParams.get('wait') ?? '0');
      state.gets.push({ id, wait });
      const job = state.jobs.get(id);
      if (options.getJob) {
        const handled = await options.getJob(ctx, id, wait, job);
        if (handled) return;
      }
      if (!job) return sendJson(res, 404, { ok: false, error: 'no such job' });
      if (options.defaultGetStatus && job.status === 'running') {
        return sendJson(res, 200, {
          ok: true,
          job: {
            ...job,
            status: options.defaultGetStatus,
            result: options.defaultGetResult ?? 'ok',
            tokens: { input: 1, output: 1, reasoning: 0 },
          },
        });
      }
      return sendJson(res, 200, { ok: true, job });
    }

    if (path === '/worker-probe' && req.method === 'POST') {
      await readBody();
      return sendJson(res, 200, { ok: true, result: { tool_call_verified: true, status: 'verified' } });
    }

    if (path === '/sessions' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, sessions: [] });
    }

    return sendJson(res, 404, { ok: false, error: `stub hub: no route for ${req.method} ${path}` });
  };

  const entry = await startHttp(handler);
  stub = { ...entry, state };
  return stub;
}

function crewConfigDir() {
  return join(ISOLATED_HOME, '.config', 'dsh-crew');
}

function writeCrewFiles({ config = null, discovery = null } = {}) {
  const dir = crewConfigDir();
  rmSync(dir, { recursive: true, force: true });
  if (config !== null || discovery !== null) mkdirSync(dir, { recursive: true });
  if (config !== null) writeFileSync(join(dir, 'config.json'), JSON.stringify(config, null, 2));
  if (discovery !== null) writeFileSync(join(dir, 'hub.json'), JSON.stringify(discovery, null, 2));
}

/** Spawn the REAL src/server.mjs over stdio against an isolated HOME/config. */
async function startMcp({ config = null, discovery = null, env = {}, emptyPath = false } = {}) {
  writeCrewFiles({ config, discovery });
  const childEnv = {
    ...process.env,
    HOME: ISOLATED_HOME,
    USERPROFILE: ISOLATED_HOME,
    DSH_CREW_MAX_PERMISSION: '',
    ...env,
  };
  // Never let an ambient pin from the test runner leak into a child that did
  // not ask for one. Only the explicit env argument above may restore a pin.
  delete childEnv.DSHPLUGIN_CREW_HUB;
  delete childEnv.DSH_CREW_HUB;
  if (env.DSHPLUGIN_CREW_HUB !== undefined) childEnv.DSHPLUGIN_CREW_HUB = env.DSHPLUGIN_CREW_HUB;
  if (env.DSH_CREW_HUB !== undefined) childEnv.DSH_CREW_HUB = env.DSH_CREW_HUB;
  if (emptyPath) {
    childEnv.PATH = EMPTY_PATH;
    childEnv.Path = EMPTY_PATH;
  }

  const child = spawn(process.execPath, [join(ROOT, 'src', 'server.mjs')], {
    cwd: ROOT,
    env: childEnv,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  child.on('error', () => {});
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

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

  const request = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`timeout waiting for ${method}; stderr=${stderr.slice(0, 500)}`));
    }, 40_000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  await request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'v061-mcp-client-concurrency', version: '0.0.0' },
  });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const callTool = async (name, args) => {
    const res = await request('tools/call', { name, arguments: args });
    const raw = res.result?.content?.[0]?.text ?? '';
    let payload;
    try { payload = JSON.parse(raw); } catch { payload = raw; }
    return { res, payload, text: raw, isError: res.result?.isError === true, stderr };
  };

  return {
    child,
    callTool,
    request,
    async stop() {
      try { child.stdin.end(); } catch {}
      if (child.exitCode === null) {
        child.kill();
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 3_000);
          child.once('exit', () => { clearTimeout(timer); resolve(); });
        });
      }
    },
  };
}

const SHARED_KEYS = [
  'tier', 'effort', 'worker', 'cwd', 'timeout_seconds', 'allow_concurrent_cwd',
  'permission', 'preset', 'inline_limit', 'inline_max_chars', 'full_reply',
  'stall_timeout_sec', 'on_approval', 'max_steps', 'max_output_tokens',
];

/**
 * The real dispatcher + real router in THIS process, driven the way
 * src/server.mjs drives them. Used for #5/#7 so those assertions can also be
 * exercised where a nested `node src/server.mjs` child is sandbox-blocked.
 * The #8 integration test still uses the real stdio MCP server.
 */
function createDirectDispatcher(configPatch = {}) {
  const buildConfig = () => ({ ...readGlobalConfig(), ...configPatch, enabled: true });
  const hubRouter = createHubRouter({ getConfig: buildConfig });
  const dispatcher = createSwarmDispatcher({
    getSessionConfig: buildConfig,
    syncSessionConfig: buildConfig,
    hubRouter,
    sharedKeys: SHARED_KEYS,
    watchScript: join(ISOLATED_HOME, 'watch-unused.mjs'),
  });
  const call = async (args) => {
    const res = await dispatcher(args);
    const text = res.content[0].text;
    let payload;
    try { payload = JSON.parse(text); } catch { payload = text; }
    return { payload, text };
  };
  return { hubRouter, dispatcher, call };
}

// ---------------------------------------------------------------------------
// #8: probe diagnostics
// ---------------------------------------------------------------------------

test('#8 non-JSON 401/403/404/5xx keep their status, non-hub/draining payloads are diagnosed, and diagnostics stay redacted/bounded', async () => {
  assert.equal(typeof getLastProbeDiagnostics, 'function', 'module singleton exports getLastProbeDiagnostics');
  const secrets = ['bearer-secret-token', 'query-secret-token', 'alice:pw'];
  const hub = await startHubStub({
    label: 'diagnostic',
    state: { mode: 'healthy', status: 0 },
    ping: async ({ state, res }) => {
      if (state.mode === 'status') {
        return sendRaw(
          res,
          state.status,
          `denied ${state.status} http://alice:pw@example.test/x Bearer bearer-secret-token ?token=query-secret-token`,
          'text/plain',
        );
      }
      if (state.mode === 'invalid_json') {
        return sendRaw(res, 200, '{not-json Bearer bearer-secret-token ?token=query-secret-token', 'application/json');
      }
      if (state.mode === 'non_hub') {
        return sendJson(res, 200, {
          ok: true,
          service: 'some-other-service',
          note: 'Bearer bearer-secret-token ?token=query-secret-token',
        });
      }
      return false; // healthy default
    },
  });

  try {
    const client = createHubClient({
      env: { DSHPLUGIN_CREW_HUB: hub.url },
      readConfig: () => ({ hub_url: hub.url }),
      readDiscovery: () => null,
      readManagedDiscovery: () => null,
    });
    try {
      for (const [status, reason] of [
        [401, 'unauthorized'],
        [403, 'forbidden'],
        [404, 'not_found'],
        [500, 'http_error'],
        [503, 'http_error'],
      ]) {
        hub.state.mode = 'status';
        hub.state.status = status;
        client.resetHubClientState();
        assert.equal(await client.probeBaseInfo(hub.url), null, `HTTP ${status} must not identify a hub`);
        const diagnostics = client.getLastProbeDiagnostics();
        assert.equal(diagnostics.length, 1, `HTTP ${status}: expected one diagnostic`);
        assert.equal(diagnostics[0].url, hub.url);
        assert.equal(diagnostics[0].status, status, `HTTP ${status} status must be preserved through non-JSON text`);
        assert.equal(diagnostics[0].reason, reason, `HTTP ${status} reason`);
        assert.match(diagnostics[0].detail, /<redacted>/, `HTTP ${status} detail is redacted`);
        for (const secret of secrets) {
          assert.equal(diagnostics[0].detail.includes(secret), false, `HTTP ${status} leaked ${secret}: ${diagnostics[0].detail}`);
        }
      }

      hub.state.mode = 'healthy';
      client.resetHubClientState();
      hub.state.status = 200;
      hub.state.draining = true;
      const draining = await client.probeBaseInfo(hub.url);
      assert.equal(draining?.ok, true, 'probeBaseInfo still reports a draining hub');
      assert.equal(draining?.draining, true, 'draining flag is preserved');
      assert.equal(draining?.managed, false);
      assert.deepEqual(client.getLastProbeDiagnostics(), [{
        url: hub.url,
        status: 200,
        reason: 'draining',
        detail: 'hub is draining (shutting down)',
      }]);

      hub.state.draining = false;
      const healthy = await client.probeBaseInfo(hub.url);
      assert.equal(healthy?.ok, true);
      assert.equal(healthy?.draining, false);
      assert.deepEqual(client.getLastProbeDiagnostics(), [], 'a healthy non-draining probe clears diagnostics');

      hub.state.mode = 'non_hub';
      client.resetHubClientState();
      assert.equal(await client.probeBaseInfo(hub.url), null);
      const nonHubDiag = client.getLastProbeDiagnostics();
      assert.equal(nonHubDiag.length, 1);
      assert.equal(nonHubDiag[0].status, 200);
      assert.equal(nonHubDiag[0].reason, 'non_hub_service');
      for (const secret of ['bearer-secret-token', 'query-secret-token']) {
        assert.equal(nonHubDiag[0].detail.includes(secret), false, `non-hub detail leaked ${secret}`);
      }

      hub.state.mode = 'invalid_json';
      client.resetHubClientState();
      assert.equal(await client.probeBaseInfo(hub.url), null);
      const invalidJsonDiag = client.getLastProbeDiagnostics();
      assert.equal(invalidJsonDiag.length, 1);
      assert.equal(invalidJsonDiag[0].status, 200);
      assert.equal(invalidJsonDiag[0].reason, 'invalid_json');
      for (const secret of ['bearer-secret-token', 'query-secret-token']) {
        assert.equal(invalidJsonDiag[0].detail.includes(secret), false, `invalid-json detail leaked ${secret}`);
      }

      // Bounded ring: repeated failures never grow beyond 20 entries.
      hub.state.mode = 'status';
      hub.state.status = 500;
      client.resetHubClientState();
      for (let i = 0; i < 25; i += 1) await client.probeBaseInfo(hub.url);
      assert.equal(client.getLastProbeDiagnostics().length, 20, 'diagnostics are bounded to the latest 20');

      // resetHubClientState() is an explicit clear point.
      client.resetHubClientState();
      assert.deepEqual(client.getLastProbeDiagnostics(), []);

      // hubAvailable(): a new round starts clean, fails with diagnostics, and a
      // successful probe clears them again.
      hub.state.mode = 'status';
      hub.state.status = 503;
      assert.equal(await client.hubAvailable({ force: true }), false);
      assert.equal(client.getLastProbeDiagnostics().length, 1);
      assert.equal(client.getLastProbeDiagnostics()[0].status, 503);
      hub.state.mode = 'healthy';
      assert.equal(await client.hubAvailable({ force: true }), true);
      assert.deepEqual(client.getLastProbeDiagnostics(), [], 'hubAvailable success clears the round diagnostics');

      // resolveHubTarget(): old diagnostics are discarded at round start too.
      hub.state.mode = 'status';
      hub.state.status = 401;
      await client.probeBaseInfo(hub.url);
      assert.equal(client.getLastProbeDiagnostics().length, 1);
      hub.state.mode = 'healthy';
      const resolved = await client.resolveHubTarget({
        target: 'auto',
        allowAutoStart: false,
        env: { DSHPLUGIN_CREW_HUB: hub.url },
        config: { hub_url: hub.url },
        discovery: null,
        managedDiscovery: null,
      });
      assert.equal(resolved?.url, hub.url);
      assert.deepEqual(client.getLastProbeDiagnostics(), [], 'resolveHubTarget success clears the round diagnostics');
    } finally {
      client.resetHubClientState();
    }

    // Transport errors are recorded with status null, and the final failing
    // error survives the single transient retry.
    let transportCalls = 0;
    const transportUrl = 'http://alice:pw@127.0.0.1:1/?token=query-secret-token';
    const transportClient = createHubClient({
      env: { DSHPLUGIN_CREW_HUB: transportUrl },
      readConfig: () => ({ hub_url: transportUrl }),
      readDiscovery: () => null,
      readManagedDiscovery: () => null,
      fetchImpl: async () => {
        transportCalls += 1;
        throw Object.assign(
          new Error('socket reset at http://alice:pw@example.test/x Bearer bearer-secret-token ?token=query-secret-token'),
          { code: 'ECONNRESET' },
        );
      },
    });
    assert.equal(await transportClient.probeBaseInfo(transportUrl), null);
    assert.equal(transportCalls, 2, 'a transient transport error is retried exactly once');
    const transportDiag = transportClient.getLastProbeDiagnostics();
    assert.equal(transportDiag.length, 1);
    assert.equal(transportDiag[0].url, 'http://127.0.0.1:1', 'URL credentials/query are stripped from diagnostic URLs');
    assert.equal(transportDiag[0].status, null);
    assert.equal(transportDiag[0].reason, 'transport_error');
    for (const secret of secrets) {
      assert.equal(transportDiag[0].detail.includes(secret), false, `transport detail leaked ${secret}`);
    }

    let refusedCalls = 0;
    const refusedClient = createHubClient({
      env: { DSHPLUGIN_CREW_HUB: 'http://127.0.0.1:1' },
      readConfig: () => ({ hub_url: 'http://127.0.0.1:1' }),
      readDiscovery: () => null,
      readManagedDiscovery: () => null,
      fetchImpl: async () => {
        refusedCalls += 1;
        throw Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), { code: 'ECONNREFUSED' });
      },
    });
    assert.equal(await refusedClient.probeBaseInfo('http://127.0.0.1:1'), null);
    assert.equal(refusedCalls, 1, 'ECONNREFUSED is not retried');
    const refusedDiag = refusedClient.getLastProbeDiagnostics()[0];
    assert.equal(refusedDiag.status, null);
    assert.equal(refusedDiag.reason, 'connection_refused');
    assert.equal(refusedDiag.url, 'http://127.0.0.1:1');

    // A response double that only implements .json() still identifies the hub.
    const jsonOnlyClient = createHubClient({
      env: {},
      readConfig: () => ({}),
      readDiscovery: () => null,
      readManagedDiscovery: () => null,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          service: 'dsh-crew-hub',
          managed: false,
          draining: false,
          kind: 'desktop',
        }),
      }),
    });
    const jsonOnlyInfo = await jsonOnlyClient.probeBaseInfo('http://mock-hub.invalid');
    assert.equal(jsonOnlyInfo?.ok, true);
    assert.equal(jsonOnlyInfo?.kind, 'desktop');
    assert.deepEqual(jsonOnlyClient.getLastProbeDiagnostics(), []);
  } finally {
    await hub.close();
  }
});

test('#8 desktop target records managed_hub_rejected, and ensureManaged failures record auto_start_failed', async () => {
  const managed = await startHubStub({ label: 'managed-hub', managed: true });
  try {
    const client = createHubClient({
      env: {},
      readConfig: () => ({}),
      readDiscovery: () => null,
      readManagedDiscovery: () => null,
    });
    const target = await client.resolveHubTarget({
      target: 'desktop',
      allowAutoStart: false,
      env: { DSHPLUGIN_CREW_HUB: managed.url },
      config: { hub_url: managed.url },
      discovery: null,
      managedDiscovery: null,
    });
    assert.equal(target, null, 'desktop target must refuse a managed hub');
    assert.deepEqual(client.getLastProbeDiagnostics(), [{
      url: managed.url,
      status: 200,
      reason: 'managed_hub_rejected',
      detail: 'desktop target requires a non-managed hub',
    }]);

    let autoStart = null;
    client.resetHubClientState();
    const failed = await client.resolveHubTarget({
      target: 'web',
      autoStart: true,
      allowAutoStart: true,
      env: {},
      config: {},
      discovery: null,
      managedDiscovery: null,
      ensureManaged: async () => {
        autoStart = {
          calls: (autoStart?.calls ?? 0) + 1,
        };
        throw Object.assign(new Error('boot failed Bearer boot-secret ?token=boot-query-secret'), { status: 503 });
      },
    });
    assert.equal(failed, null);
    assert.equal(autoStart?.calls, 1);
    const bootDiag = client.getLastProbeDiagnostics();
    assert.equal(bootDiag.length, 1);
    assert.equal(bootDiag[0].url, null);
    assert.equal(bootDiag[0].status, 503);
    assert.equal(bootDiag[0].reason, 'auto_start_failed');
    assert.equal(bootDiag[0].detail.includes('boot-secret'), false);
    assert.equal(bootDiag[0].detail.includes('boot-query-secret'), false);
    assert.match(bootDiag[0].detail, /<redacted>/);

    client.resetHubClientState();
    const empty = await client.resolveHubTarget({
      target: 'web',
      autoStart: true,
      allowAutoStart: true,
      env: {},
      config: {},
      discovery: null,
      managedDiscovery: null,
      ensureManaged: async () => ({ url: '' }),
    });
    assert.equal(empty, null);
    const emptyDiag = client.getLastProbeDiagnostics();
    assert.equal(emptyDiag.length, 1);
    assert.deepEqual(emptyDiag[0], {
      url: null,
      status: null,
      reason: 'auto_start_failed',
      detail: 'managed hub launch returned no URL',
    });
  } finally {
    await managed.close();
  }
});

test('#8 real MCP tools expose redacted hub_diagnostics for config, probe, and HUB_UNAVAILABLE', async () => {
  const hub = await startHubStub({
    label: 'diag-mcp',
    ping: async ({ res }) => sendRaw(
      res,
      403,
      'forbidden Bearer mcp-bearer-secret http://mcp-user:mcp-pass@example.test/x?token=mcp-query-secret',
      'text/plain',
    ),
  });
  const cwd = tempDir('diag-cwd');
  const mcp = await startMcp({
    env: { DSHPLUGIN_CREW_HUB: hub.url },
    config: { mode: 'hub', hub_target: 'auto', hub_url: hub.url, hub_auto_start: false },
  });
  const assertDiagnostics = (payload, text, label) => {
    assert.ok(Array.isArray(payload.hub_diagnostics) && payload.hub_diagnostics.length > 0, `${label}: missing hub_diagnostics: ${text}`);
    const d = payload.hub_diagnostics[0];
    assert.equal(d.url, hub.url, `${label}: URL must be redacted to the pin`);
    assert.equal(d.status, 403, `${label}: status 403 must survive non-JSON`);
    assert.equal(d.reason, 'forbidden', `${label}: reason`);
    assert.match(d.detail, /<redacted>/, `${label}: detail is redacted`);
    for (const secret of ['mcp-bearer-secret', 'mcp-query-secret', 'mcp-user', 'mcp-pass']) {
      assert.equal(text.includes(secret), false, `${label}: tool output leaked ${secret}: ${text}`);
    }
  };
  try {
    const cfg = await mcp.callTool('dsh_worker_config', {});
    assert.equal(cfg.isError, false, cfg.text);
    assert.equal(cfg.payload.hub_reachable, false, cfg.text);
    assert.equal(cfg.payload.hub_url, null, cfg.text);
    assertDiagnostics(cfg.payload, cfg.text, 'dsh_worker_config');

    const probe = await mcp.callTool('dsh_worker_probe', {});
    assert.equal(probe.payload.status, 'hub_unavailable', probe.text);
    assert.equal(probe.payload.tool_call_verified, false, probe.text);
    assertDiagnostics(probe.payload, probe.text, 'dsh_worker_probe');

    const dispatch = await mcp.callTool('dsh_swarm_worker', { task: 'needs a hub', cwd, wait: false });
    assert.equal(dispatch.isError, true, dispatch.text);
    assert.equal(dispatch.payload.code, 'HUB_UNAVAILABLE', dispatch.text);
    assertDiagnostics(dispatch.payload, dispatch.text, 'dsh_swarm_worker');
    assert.equal(hub.state.spawns.length, 0, 'no dispatch was accepted');
  } finally {
    await mcp.stop();
    await hub.close();
  }
});

test('#8 HUB_UNAVAILABLE from the dispatcher carries redacted hub_diagnostics (in-process)', async () => {
  const hub = await startHubStub({
    label: 'diag-direct',
    ping: async ({ res }) => sendRaw(
      res,
      401,
      'denied Bearer direct-bearer-secret http://direct-user:direct-pass@example.test/x?token=direct-query-secret',
      'text/plain',
    ),
  });
  process.env.DSHPLUGIN_CREW_HUB = hub.url;
  resetHubClientState();
  const { call } = createDirectDispatcher({ mode: 'hub', hub_target: 'auto', hub_auto_start: false });
  try {
    const cwd = tempDir('diag-direct-cwd');
    const res = await call({ task: 'needs a reachable hub', cwd, wait: false });
    assert.equal(res.payload.code, 'HUB_UNAVAILABLE', res.text);
    assert.ok(Array.isArray(res.payload.hub_diagnostics) && res.payload.hub_diagnostics.length > 0, res.text);
    const d = res.payload.hub_diagnostics[0];
    assert.equal(d.url, hub.url);
    assert.equal(d.status, 401);
    assert.equal(d.reason, 'unauthorized');
    for (const secret of ['direct-bearer-secret', 'direct-query-secret', 'direct-user', 'direct-pass']) {
      assert.equal(res.text.includes(secret), false, `HUB_UNAVAILABLE leaked ${secret}: ${res.text}`);
    }
    assert.equal(hub.state.spawns.length, 0, 'the refusal happened before any dispatch');
  } finally {
    resetProcessHubEnv();
    await hub.close();
  }
});

// ---------------------------------------------------------------------------
// #5: allHub batch wait backfills missing result bodies
// ---------------------------------------------------------------------------

test('#5 allHub wait:true backfills settled views missing result concurrently, preserves origin, and isolates 500/404 refetch failures', async () => {
  const hub = await startHubStub({
    label: 'refetch',
    batchStatus: 'running',
    state: {
      refetchActive: 0,
      refetchMaxActive: 0,
      refetchFailures: new Map(),
    },
    wait: async ({ state, url, res, json }) => {
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);
      const settled = [];
      const missing = [];
      for (const id of ids) {
        const job = state.jobs.get(id);
        if (!job) {
          missing.push(id);
          continue;
        }
        const view = { ...job, status: 'done' };
        delete view.result; // /jobs/wait deliberately omits the result body
        settled.push(view);
      }
      return json(res, 200, { ok: true, settled, running: [], missing, maxSettleSeq: settled.length });
    },
    getJob: async ({ state, res, json }, id, wait, job) => {
      if (wait !== 0) return false;
      state.refetchActive += 1;
      state.refetchMaxActive = Math.max(state.refetchMaxActive, state.refetchActive);
      try {
        await sleep(120);
      } finally {
        state.refetchActive -= 1;
      }
      const failure = state.refetchFailures.get(id);
      if (failure) {
        return json(res, failure, {
          ok: false,
          error: failure === 404 ? 'no such job' : `refetch failed (${failure})`,
        });
      }
      return json(res, 200, {
        ok: true,
        job: {
          id,
          status: 'done',
          cwd: job?.cwd,
          result: `refetched body for ${id}`,
          tokens: { input: 1, output: 1, reasoning: 0 },
        },
      });
    },
  });
  hub.state.refetchFailures.set('refetch-2', 500);
  hub.state.refetchFailures.set('refetch-3', 404);

  process.env.DSHPLUGIN_CREW_HUB = hub.url;
  resetHubClientState();
  const { call } = createDirectDispatcher({ mode: 'hub', hub_auto_start: false });
  try {
    const cwdA = tempDir('refetch-a');
    const cwdB = tempDir('refetch-b');
    const cwdC = tempDir('refetch-c');
    const res = await call({
      tasks: [
        { task: 'refetch succeeds', cwd: cwdA },
        { task: 'refetch gets 500', cwd: cwdB },
        { task: 'refetch gets 404', cwd: cwdC },
      ],
      wait: true,
      timeout_seconds: 5,
    });
    assert.equal(res.payload.ok, true, res.text);
    assert.equal(hub.state.batches, 1, 'allHub batch used /jobs/batch');
    assert.equal(hub.state.waits, 1, 'allHub wait used /jobs/wait');

    const results = res.payload.results;
    assert.equal(results.length, 3, res.text);
    assert.equal(results[0].id, 'refetch-1');
    assert.equal(results[0].status, 'done');
    assert.equal(results[0].result, 'refetched body for refetch-1', 'successful refetch replaces the settled view body');
    for (const index of [1, 2]) {
      assert.equal(results[index].status, 'done', `failed refetch must retain the settled view: ${res.text}`);
      assert.equal(Object.hasOwn(results[index], 'result'), false, 'failed refetch did not invent a result');
      assert.equal(results[index].error, undefined, 'single refetch failure must not add a batch error');
      assert.equal(results[index].retryable, undefined, 'single refetch failure must not mark the item retryable');
    }
    for (const view of results) {
      assert.equal(typeof view.origin_depth, 'number', `origin_depth preserved: ${JSON.stringify(view)}`);
      assert.ok(Array.isArray(view.origin_chain) && view.origin_chain.length > 0, `origin_chain preserved: ${JSON.stringify(view)}`);
    }

    const backfills = hub.state.gets.filter((g) => g.wait === 0 && g.id.startsWith('refetch-'));
    assert.deepEqual(backfills.map((g) => g.id).sort(), ['refetch-1', 'refetch-2', 'refetch-3']);
    assert.ok(
      hub.state.refetchMaxActive >= 2,
      `the three GET /jobs/:id?wait=0 backfills must overlap; observed max concurrency ${hub.state.refetchMaxActive}`,
    );
  } finally {
    resetProcessHubEnv();
    await hub.close();
  }
});

// ---------------------------------------------------------------------------
// #7: runOnce lock probe is conservative on failed probes, releases on 404
// ---------------------------------------------------------------------------

test('#7 runOnce keeps the cwd lock on 5xx/network probe failures and releases it only on 404/no-such-job', async () => {
  const hub = await startHubStub({
    label: 'ro',
    state: { behaviors: new Map() },
    defaultGetStatus: 'done',
    defaultGetResult: 'settled ok',
    getJob: async ({ state, res, json }, id, wait) => {
      const behavior = state.behaviors.get(id);
      if (!behavior) return false;
      const verdict = wait > 0 ? behavior.wait : behavior.probe;
      if (verdict === 'destroy') {
        res.destroy();
        return true;
      }
      if (typeof verdict === 'number') {
        return json(res, verdict, { ok: false, error: `injected ${verdict} for wait=${wait}` });
      }
      return false;
    },
  });
  process.env.DSHPLUGIN_CREW_HUB = hub.url;
  resetHubClientState();
  const { dispatcher, call } = createDirectDispatcher({ mode: 'hub', hub_auto_start: false });
  try {
    const cases = [
      { name: '500-and-500', wait: 500, probe: 500, keep: true },
      { name: 'network-and-network', wait: 'destroy', probe: 'destroy', keep: true },
      { name: '500-and-404', wait: 500, probe: 404, keep: false },
    ];
    for (const c of cases) {
      const cwd = tempDir(`runonce-${c.name}`);
      const expectedId = `${hub.state.label}-${hub.state.nextId + 1}`;
      hub.state.behaviors.set(expectedId, { wait: c.wait, probe: c.probe });
      const spawnsBefore = hub.state.spawns.length;

      await assert.rejects(
        () => dispatcher({
          task: `runOnce lock scenario ${c.name}`,
          cwd,
          timeout_seconds: 1,
          wait: true,
        }),
        (err) => Boolean(err),
        `${c.name}: the blocking dispatch must surface the failure`,
      );
      assert.equal(hub.state.spawns.length, spawnsBefore + 1, `${c.name}: the hub accepted exactly one spawn`);
      assert.equal([...hub.state.jobs.keys()].at(-1), expectedId, `${c.name}: job id`);

      const reads = hub.state.gets.filter((g) => g.id === expectedId);
      assert.ok(reads.some((g) => g.wait > 0), `${c.name}: runOnce waited with get(id, timeout)`);
      assert.ok(reads.some((g) => g.wait === 0), `${c.name}: catch probed with get(id, 0)`);

      const locks = getCwdLocks().filter((entry) => entry.cwd === normalizeCwd(cwd));
      if (c.keep) {
        assert.equal(locks.length, 1, `${c.name}: a 5xx/network probe proves nothing, so the cwd lock stays`);
        assert.equal(locks[0].holder.jobId, expectedId, `${c.name}: lock keeps the job holder`);
        assert.equal(locks[0].holder.mode, 'hub');

        const refused = await call({
          task: 'same cwd must be refused while the lock is kept',
          cwd,
          timeout_seconds: 1,
          wait: true,
        });
        assert.equal(refused.payload.rejected_by, 'cwd-lock', `${c.name}: a new same-cwd task must not steal the lock: ${refused.text}`);
        assert.equal(refused.payload.holder?.jobId, expectedId, `${c.name}: refusal names the conserved holder`);
        assert.equal(hub.state.spawns.length, spawnsBefore + 1, `${c.name}: the refused dispatch spawned nothing`);
      } else {
        assert.deepEqual(locks, [], `${c.name}: a 404 probe is proof the job is gone, so the cwd lock is released`);
        const next = await call({
          task: 'same cwd after a 404 probe released the lock',
          cwd,
          timeout_seconds: 1,
          wait: true,
        });
        assert.equal(next.payload.rejected_by, undefined, `${c.name}: the freed cwd accepts the next task: ${next.text}`);
        assert.equal(next.payload.status, 'done', next.text);
        assert.equal(hub.state.spawns.length, spawnsBefore + 2, `${c.name}: the follow-up really reached the hub`);
      }
    }
  } finally {
    resetProcessHubEnv();
    await hub.close();
  }
});

// ---------------------------------------------------------------------------
// #7: mixed batch binds each hub job to the hub that actually accepted it
// ---------------------------------------------------------------------------

test('#7 mixed batch binds each hub job to its actual accepting hub across a 503 rebind and out-of-order replies', async () => {
  const hubA = await startHubStub({
    label: 'hub-a',
    state: { rejectedRebind: false },
    spawn: async ({ state, res, json, createJob }, spec) => {
      const task = String(spec?.task ?? '');
      if (task.includes('rebind-503')) {
        state.rejectedRebind = true;
        // A draining hub: keep reporting itself on /ping as draining so the
        // retry's resolveHubTarget must skip it and select hub-b instead.
        state.draining = true;
        return json(res, 503, {
          ok: false,
          error: 'hub is shutting down',
          code: 'HUB_SHUTTING_DOWN',
        });
      }
      if (task.includes('stay-on-hub-a')) await sleep(120); // makes hub-a answer LAST
      const job = createJob(spec, 'running', { cwd: spec.cwd });
      return json(res, 200, { ok: true, job });
    },
    getJob: async ({ state, res, json }, id, wait, job) => {
      if (!job) return false;
      await sleep(5);
      return json(res, 200, {
        ok: true,
        job: {
          ...job,
          status: 'done',
          result: `done by ${state.label} for ${id}`,
          tokens: { input: 1, output: 1, reasoning: 0 },
        },
      });
    },
  });
  const hubB = await startHubStub({
    label: 'hub-b',
    getJob: async ({ state, res, json }, id, wait, job) => {
      if (!job) return false;
      await sleep(5);
      return json(res, 200, {
        ok: true,
        job: {
          ...job,
          status: 'done',
          result: `done by ${state.label} for ${id}`,
          tokens: { input: 1, output: 1, reasoning: 0 },
        },
      });
    },
  });
  // Custom config hub_url is tried first, the live discovery record second.
  // After hub-a starts draining, re-resolution therefore lands on hub-b.
  // Running in a dedicated MCP child process ensures hub-discovery resolves
  // ISOLATED_HOME cleanly even under `node --test --test-isolation=none`.
  const mcp = await startMcp({
    config: {
      mode: 'hub',
      hub_target: 'auto',
      hub_auto_start: false,
      hub_url: hubA.url,
    },
    discovery: {
      url: hubB.url,
      pid: process.pid,
      startedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    emptyPath: true,
  });
  try {
    const tasks = [
      { task: 'stay-on-hub-a while rebind finishes', cwd: tempDir('mixed-stay') },
      { task: 'rebind-503 must move to hub-b', cwd: tempDir('mixed-rebind') },
      { task: 'third hub item races the rebind', cwd: tempDir('mixed-third') },
      { task: 'cli side item only forces the mixed branch', worker: 'agy', cwd: tempDir('mixed-cli') },
    ];
    const res = await mcp.callTool('dsh_swarm_worker', { tasks, wait: true, timeout_seconds: 5 });
    assert.equal(res.isError, false, res.text);
    assert.equal(res.payload.ok, true, res.text);
    assert.equal(hubA.state.batches, 0, 'mixed batch never uses hub-a spawnBatch');
    assert.equal(hubB.state.batches, 0, 'mixed batch never uses hub-b spawnBatch');
    assert.equal(hubA.state.rejectedRebind, true, 'hub-a actually issued the 503 HUB_SHUTTING_DOWN');
    assert.ok(hubA.state.jobs.size >= 1, 'the delayed hub-a reply was accepted and kept on hub-a');
    assert.ok(hubB.state.jobs.size >= 1, 'the rebound item was accepted by hub-b');

    const hubResults = res.payload.results.filter((entry) => typeof entry?.id === 'string' && entry.id.startsWith('hub-'));
    assert.equal(hubResults.length, 3, `three hub items must return: ${res.text}`);
    for (const view of hubResults) {
      assert.equal(view.status, 'done', `every hub item settled: ${res.text}`);
      assert.equal(view.error, undefined, `no cross-hub 404/retryable error: ${res.text}`);
      assert.equal(view.retryable, undefined, `no cross-hub retry marker: ${res.text}`);
      const inA = hubA.state.jobs.has(view.id);
      const inB = hubB.state.jobs.has(view.id);
      assert.equal(inA !== inB, true, `${view.id} belongs to exactly one accepting hub`);
      const owner = inA ? hubA : hubB;
      const ownerName = inA ? 'hub-a' : 'hub-b';
      const other = inA ? hubB : hubA;
      assert.equal(view.result, `done by ${ownerName} for ${view.id}`, `${view.id}: body came from its accepting hub`);
      assert.ok(owner.state.gets.some((g) => g.id === view.id && g.wait > 0), `${view.id}: wait:true GET reached the accepting hub`);
      assert.equal(other.state.gets.some((g) => g.id === view.id), false, `${view.id}: no GET ever crossed to the other hub`);
    }

    // Follow-up dsh_worker_result reads use the per-job hubJobRoutes recorded at
    // spawn time: a mis-bound route would send these GETs to the other hub and return 404.
    for (const view of hubResults) {
      const inA = hubA.state.jobs.has(view.id);
      const owner = inA ? hubA : hubB;
      const ownerName = inA ? 'hub-a' : 'hub-b';
      const other = inA ? hubB : hubA;
      const before = owner.state.gets.length;
      const back = await mcp.callTool('dsh_worker_result', { job_id: view.id });
      assert.equal(back.isError, false, back.text);
      assert.equal(back.payload.error, undefined, `dsh_worker_result used the recorded route for ${view.id}: ${back.text}`);
      assert.equal(back.payload.status, 'done');
      assert.equal(back.payload.result, `done by ${ownerName} for ${view.id}`, `recorded route for ${view.id} read the right hub`);
      assert.ok(owner.state.gets.length > before, `recorded route for ${view.id} pointed at ${ownerName}`);
      assert.equal(other.state.gets.some((g) => g.id === view.id), false, `${view.id}: follow-up read never crossed hubs`);
    }
  } finally {
    await mcp.stop();
    writeCrewFiles({});
    await hubA.close();
    await hubB.close();
  }
});

test('#7 allHub batch wait:true binds waitClient and reconcileAllHubWait to the rebound hub after 503 HUB_SHUTTING_DOWN', async () => {
  const hubA = await startHubStub({
    label: 'allhub-a',
    batch: async ({ state, res, json }) => {
      state.draining = true;
      return json(res, 503, {
        ok: false,
        error: 'hub is shutting down',
        code: 'HUB_SHUTTING_DOWN',
      });
    },
  });
  const hubB = await startHubStub({
    label: 'allhub-b',
    batchStatus: 'running',
    waitOmitResult: true,
    wait: async ({ state, url, res, json }) => {
      if (state.failWaitOnB) {
        return json(res, 500, { ok: false, error: 'wait failed on hub-b' });
      }
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);
      const settled = ids.map((id) => {
        const job = state.jobs.get(id);
        if (job) job.status = 'done';
        const view = { ...job, status: 'done' };
        delete view.result;
        return view;
      });
      return json(res, 200, { ok: true, settled, running: [], missing: [], maxSettleSeq: settled.length });
    },
    getJob: async ({ res, json }, id, wait, job) => {
      if (!job) return false;
      if (wait === 0 && job.status === 'done') {
        return json(res, 200, {
          ok: true,
          job: { ...job, result: `allhub-b body for ${id}`, tokens: { input: 1, output: 1, reasoning: 0 } },
        });
      }
      return json(res, 200, { ok: true, job });
    },
  });

  const mcp = await startMcp({
    config: { mode: 'hub', hub_target: 'auto', hub_auto_start: false, hub_url: hubA.url },
    discovery: {
      url: hubB.url,
      pid: process.pid,
      startedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  });
  try {
    // 1. Successful rebind: hubA returns 503 HUB_SHUTTING_DOWN on /jobs/batch,
    //    re-resolving to hubB. waitJobs + backfill GETs + hub_url must all use hubB.
    const res = await mcp.callTool('dsh_swarm_worker', {
      tasks: [
        { task: 'allhub item 1', cwd: tempDir('allhub-rebind-1') },
        { task: 'allhub item 2', cwd: tempDir('allhub-rebind-2') },
      ],
      wait: true,
      timeout_seconds: 5,
    });
    assert.equal(res.isError, false, res.text);
    assert.equal(res.payload.hub_url, hubB.url, `allHub must report rebound hubB: ${res.text}`);
    assert.equal(hubA.state.waits, 0, 'hubA never received /jobs/wait');
    assert.ok(hubB.state.waits >= 1, 'hubB received /jobs/wait');
    assert.deepEqual(
      res.payload.results.map((r) => r.result),
      ['allhub-b body for allhub-b-1', 'allhub-b body for allhub-b-2'],
    );

    // 2. Rebind + wait failure -> reconcileAllHubWait must probe hubB (not hubA),
    //    and since hubB still reports jobs as running, locks stay held.
    hubA.state.draining = false;
    hubB.state.failWaitOnB = true;
    const lockedCwd = tempDir('allhub-reconcile-b');
    const failed = await mcp.callTool('dsh_swarm_worker', {
      tasks: [
        { task: 'allhub reconcile 1', cwd: lockedCwd },
        { task: 'allhub reconcile 2', cwd: tempDir('allhub-reconcile-b2') },
      ],
      wait: true,
      timeout_seconds: 5,
    });
    assert.equal(failed.isError, true, failed.text);
    assert.equal(hubA.state.gets.length, 0, 'reconcileAllHubWait never probed hubA');
    assert.ok(
      hubB.state.gets.some((g) => g.id === 'allhub-b-3' && g.wait === 0),
      'reconcileAllHubWait probed rebound hubB with wait=0',
    );
  } finally {
    await mcp.stop();
    writeCrewFiles({});
    await hubA.close();
    await hubB.close();
  }
});

test('#7 runOnce spawn failure releases lock cleanly, and runPersistent releases on 404 probe', async () => {
  const hub = await startHubStub({
    label: 'edge',
    spawn: async ({ state, res, json, createJob }, spec) => {
      if (state.failSpawn500) {
        return json(res, 500, { ok: false, error: 'spawn exploded' });
      }
      const job = createJob(spec, 'running', {
        cwd: spec.cwd,
        ...(spec.persistent ? { sessionId: 'sess-edge-1' } : {}),
      });
      return json(res, 200, { ok: true, job });
    },
    getJob: async ({ state, res, json }, id, wait) => {
      if (state.forgetAfterSpawn && id === state.forgetAfterSpawn) {
        return json(res, wait > 0 ? 500 : 404, { ok: false, error: wait > 0 ? 'wait 500' : 'no such job' });
      }
      return false;
    },
  });

  process.env.DSHPLUGIN_CREW_HUB = hub.url;
  resetHubClientState();
  const { dispatcher, call } = createDirectDispatcher({
    mode: 'hub',
    hub_auto_start: false,
    persistent_sessions: true,
  });
  try {
    // 1. spawn() throws 500 before usedClient/spawned are assigned: catch must not
    //    TypeError and the reserved cwd lock must be released.
    hub.state.failSpawn500 = true;
    const spawnFailCwd = tempDir('spawn-500-cwd');
    await assert.rejects(
      () => dispatcher({ task: 'spawn fails 500', cwd: spawnFailCwd, wait: true }),
      /spawn exploded/,
    );
    assert.deepEqual(
      getCwdLocks().filter((entry) => entry.cwd === normalizeCwd(spawnFailCwd)),
      [],
      'failed spawn must release its cwd lock without throwing in catch',
    );

    // 2. runPersistent: get(id, timeout) fails with 500 and catch probe gets 404
    //    -> M1 aligned with runOnce: 404 releases the cwd lock.
    hub.state.failSpawn500 = false;
    hub.state.forgetAfterSpawn = 'edge-1';
    const persistCwd = tempDir('persist-404-cwd');
    await assert.rejects(
      () => dispatcher({ task: 'persistent 404 probe', cwd: persistCwd, persistent: true, wait: true }),
      /wait 500/,
    );
    assert.deepEqual(
      getCwdLocks().filter((entry) => entry.cwd === normalizeCwd(persistCwd)),
      [],
      'persistent catch probe receiving 404 must release the cwd lock',
    );

    // Follow-up dispatch into persistCwd succeeds.
    hub.state.forgetAfterSpawn = null;
    const ok = await call({ task: 'after persist 404', cwd: persistCwd, wait: false });
    assert.equal(ok.payload.ok, true, ok.text);
  } finally {
    resetProcessHubEnv();
    await hub.close();
  }
});
