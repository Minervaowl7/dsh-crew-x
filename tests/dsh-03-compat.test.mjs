// dsh-03 compatibility: host API changes introduced by
// `dsh-host-webserver@0.3.0-rc.3` (required `auth` on route specs),
// `dsh-llm@0.3.0-rc.3` (adapter.prepareCall / imageRequestPricing /
// imageRequestTarget), and the DSH 0.3 Session's `snapshotEvents()` accessor.
//
// What is under test is SHIPPED code. No real DSH profile is touched: route
// specs are collected through a mock webServer, the LLM runtime is faked, and
// the managed hub is exercised against a real loopback HTTP server.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { mountHubRoutes } from '../src/hub/routes.mjs';
import { WorkerRegistry } from '../src/hub/index.mjs';
import { HubRequestError, snapshotEvents, resolvePersistedSessionPreset } from '../src/hub/persistent-sessions.mjs';
import { countSettledTurns } from '../src/hub/persistent-runner.mjs';
import { installVisionRoute } from '../src/vision-route.mjs';
import { ensureManagedWebHub, extractHubUrlFromStdout } from '../src/hub-launcher.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ROUTE_BASE = '/_dsh/dsh-crew';

// ---------- hub routes ----------

/**
 * Mount the real routes on a mock webServer and return the collected specs.
 * Every handler only needs the loopback guard / content-type guard / ping
 * response here, so the hub and lifecycle can stay inert.
 */
function mountRoutes() {
  const specs = [];
  const webServer = {
    register(spec) {
      specs.push(spec);
      return () => {};
    },
  };
  const disposers = mountHubRoutes({
    ctx: {},
    webServer,
    hub: {},
    lifecycle: {
      touchActivity() {},
      isManaged: () => false,
      isDraining: () => false,
      enterWaiter() {},
      leaveWaiter() {},
    },
    getPublishedHubUrl: () => null,
    captureRequestUrl() {},
  });
  return { specs, disposers };
}

/** Drive one route handler with a fake req/res and capture the JSON answer. */
async function callRoute(spec, {
  method = 'GET',
  path = spec.path,
  remoteAddress = '127.0.0.1',
  host = '127.0.0.1:45678',
  contentType = 'application/json',
  extraHeaders = {},
} = {}) {
  const req = {
    method,
    url: path,
    headers: host === null ? { ...extraHeaders } : { host, ...(contentType === null ? {} : { 'content-type': contentType }), ...extraHeaders },
    socket: { remoteAddress },
    async *[Symbol.asyncIterator]() {},
  };
  const answer = { status: 0, body: null };
  const res = {
    writableEnded: false,
    writeHead(status) { answer.status = status; },
    end(payload) {
      answer.body = payload === undefined ? null : JSON.parse(payload);
      res.writableEnded = true;
    },
    on() {},
    removeListener() {},
  };
  await spec.handler(req, res);
  return answer;
}

test('13 hub routes split into exactly 5 anonymous routes and 8 host-authenticated panel routes', () => {
  const { specs, disposers } = mountRoutes();
  assert.equal(specs.length, 13, 'the hub registers exactly 13 routes');
  const anonymousPaths = [
    `${ROUTE_BASE}/ping`,
    `${ROUTE_BASE}/jobs`,
    `${ROUTE_BASE}/sessions`,
    `${ROUTE_BASE}/providers`,
    `${ROUTE_BASE}/worker-probe`,
  ];
  const hostAuthPaths = [
    `${ROUTE_BASE}/provider-test`,
    `${ROUTE_BASE}/config`,
    `${ROUTE_BASE}/install/status`,
    `${ROUTE_BASE}/install`,
    `${ROUTE_BASE}/proc-alive`,
    `${ROUTE_BASE}/proc-kill`,
    `${ROUTE_BASE}/vision-models`,
    `${ROUTE_BASE}/presets`,
  ];
  for (const spec of specs) {
    assert.equal(typeof spec.handler, 'function', `${spec.path} has a handler`);
  }
  const anonymous = specs.filter((s) => s.auth === 'anonymous').map((s) => s.path).sort();
  assert.deepEqual(anonymous, [...anonymousPaths].sort(), 'only the 5 MCP/watch-dependent routes are anonymous');
  for (const path of hostAuthPaths) {
    const spec = specs.find((s) => s.path === path);
    assert.ok(spec, `${path} is registered`);
    assert.equal(spec.auth, undefined, `${path} must defer to the DSH 0.3.x default auth: 'required'`);
    assert.equal('auth' in spec, false, `${path} must not carry an explicit auth field`);
  }
  const paths = specs.map((s) => `${s.kind}:${s.path}`);
  assert.equal(new Set(paths).size, 13, 'no route is registered twice');
  // The full route surface is still present.
  for (const suffix of [
    '/worker-probe', '/ping', '/proc-alive', '/proc-kill', '/jobs', '/sessions', '/config',
    '/presets', '/providers', '/vision-models', '/provider-test', '/install/status', '/install',
  ]) {
    assert.ok(specs.some((s) => s.path === `${ROUTE_BASE}${suffix}`), `${suffix} route is registered`);
  }
  for (const dispose of disposers) assert.equal(typeof dispose, 'function');
});

test('ping refuses non-loopback remoteAddress and non-loopback Host, allows loopback', async () => {
  const { specs } = mountRoutes();
  const ping = specs.find((s) => s.path === `${ROUTE_BASE}/ping`);
  assert.ok(ping, 'the ping route is registered');

  const foreignPeer = await callRoute(ping, { remoteAddress: '10.1.2.3' });
  assert.equal(foreignPeer.status, 403);
  assert.deepEqual(foreignPeer.body, { ok: false, error: 'loopback only' });

  const foreignHost = await callRoute(ping, { remoteAddress: '127.0.0.1', host: 'evil.example:3080' });
  assert.equal(foreignHost.status, 403);
  assert.deepEqual(foreignHost.body, { ok: false, error: 'loopback only' });

  const missingHost = await callRoute(ping, { remoteAddress: '127.0.0.1', host: null });
  assert.equal(missingHost.status, 403);

  const allowed = await callRoute(ping, { remoteAddress: '127.0.0.1', host: '127.0.0.1:45678' });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.ok, true);
  assert.equal(allowed.body.service, 'dsh-crew-hub');

  const allowedIpv6 = await callRoute(ping, { remoteAddress: '::1', host: '[::1]:45678' });
  assert.equal(allowedIpv6.status, 200);

  const allowedLocalhost = await callRoute(ping, { remoteAddress: '127.0.0.1', host: 'localhost:45678' });
  assert.equal(allowedLocalhost.status, 200);
});

test('all 13 routes enforce the loopback 403 guard for non-loopback peers and hosts', async () => {
  const { specs } = mountRoutes();
  assert.equal(specs.length, 13);
  for (const spec of specs) {
    const path = spec.kind === 'prefix' ? `${spec.path}/probe-item` : spec.path;
    const byIp = await callRoute(spec, { path, remoteAddress: '10.1.2.3' });
    assert.equal(byIp.status, 403, `${spec.path} must reject non-loopback remoteAddress`);
    const byHost = await callRoute(spec, { path, remoteAddress: '127.0.0.1', host: 'evil.example:3080' });
    assert.equal(byHost.status, 403, `${spec.path} must reject non-loopback Host`);
  }
});

test('the write routes still refuse a non-JSON body with 415', async () => {
  const { specs } = mountRoutes();
  const writes = [
    { path: `${ROUTE_BASE}/worker-probe`, method: 'POST' },
    { path: `${ROUTE_BASE}/proc-kill`, method: 'POST' },
    { path: `${ROUTE_BASE}/jobs`, method: 'POST' },
    { path: `${ROUTE_BASE}/jobs/batch`, method: 'POST' },
    { path: `${ROUTE_BASE}/jobs/job-x/cancel`, method: 'POST', extraHeaders: { 'content-length': '2' } },
    { path: `${ROUTE_BASE}/sessions/session-x/turns`, method: 'POST' },
    { path: `${ROUTE_BASE}/sessions/session-x/close`, method: 'POST' },
    { path: `${ROUTE_BASE}/config`, method: 'POST' },
    { path: `${ROUTE_BASE}/provider-test`, method: 'POST' },
    { path: `${ROUTE_BASE}/install`, method: 'POST' },
  ];
  for (const { path, method, extraHeaders } of writes) {
    const spec = specs.find((s) => (s.kind === 'exact' ? s.path === path : path.startsWith(s.path)));
    assert.ok(spec, `route for ${path} is registered`);
    const answer = await callRoute(spec, { method, path, contentType: 'text/plain', extraHeaders });
    assert.equal(answer.status, 415, `${method} ${path} must refuse text/plain`);
    assert.equal(answer.body.code, 'UNSUPPORTED_MEDIA_TYPE');
  }
});

// ---------- snapshotEvents ----------

test('snapshotEvents prefers session.snapshotEvents() and falls back to session.events', () => {
  const fromMethod = [{ type: 'turn/end' }];
  let calls = 0;
  const methodSession = {
    events: [{ type: 'unused' }],
    snapshotEvents() { calls += 1; return fromMethod; },
  };
  assert.equal(snapshotEvents(methodSession), fromMethod, 'the accessor wins over a plain events field');
  assert.equal(calls, 1, 'the accessor is actually called');

  const onlyMethod = { snapshotEvents: () => [{ type: 'turn/end' }] };
  assert.equal(snapshotEvents(onlyMethod).length, 1, 'no .events property is required');

  const plain = { events: [{ type: 'turn/end' }] };
  assert.equal(snapshotEvents(plain), plain.events, 'a plain events array is the fallback');

  // Defensive: non-array results and missing sessions read as an empty log,
  // without falling back to `.events` when `snapshotEvents()` exists.
  assert.deepEqual(snapshotEvents({ events: [{ type: 'unused' }], snapshotEvents: () => null }), []);
  assert.deepEqual(snapshotEvents({ events: [{ type: 'unused' }], snapshotEvents: () => 'nope' }), []);
  assert.deepEqual(snapshotEvents({ events: 'not-array' }), []);
  assert.deepEqual(snapshotEvents(null), []);
  assert.deepEqual(snapshotEvents(undefined), []);
});

test('DSH 0.3 Session objects with only snapshotEvents() drive preset resolution and turn counting', () => {
  // The 0.3 host Session: no public `.events`, only `snapshotEvents()`.
  const events = [
    { type: 'turn/end', data: {} },
    { type: 'agent-preset/selected', data: { agentPreset: 'first' } },
    { type: 'turn/end', data: {} },
    { type: 'agent-preset/selected', data: { agentPreset: 'second' } },
    { type: 'turn/end', data: {} },
  ];
  const session = {
    header: { agentPreset: 'header-preset' },
    snapshotEvents: () => events,
  };
  assert.equal('events' in session, false, 'the fixture really has no .events property');
  assert.equal(resolvePersistedSessionPreset(session), 'second', 'the newest recorded selection wins');
  assert.equal(countSettledTurns(session), 3);

  // No usable selection event: fall back to the session header.
  const headerOnly = {
    header: { agentPreset: 'header-preset' },
    snapshotEvents: () => [{ type: 'turn/end' }],
  };
  assert.equal(resolvePersistedSessionPreset(headerOnly), 'header-preset');
  assert.equal(countSettledTurns(headerOnly), 1);
});

// ---------- vision-route ----------

/** Install the vision route against a fake LLM runtime and return the adapter. */
function installVisionFake() {
  let adapter = null;
  const streamCalls = [];
  const llm = {
    registerAdapter(providers, a) {
      assert.deepEqual(providers, ['deepseek-vision']);
      adapter = a;
      return () => {};
    },
    async listModels() { return []; },
    async resolveModelInfo(provider, model) {
      assert.equal(provider, 'deepseek-official');
      return { provider, model, name: 'DeepSeek Chat' };
    },
    async *stream(options) {
      streamCalls.push(options);
      yield { type: 'text-delta', text: 'ok' };
    },
  };
  const ctx = {
    llm,
    on() { return () => {}; },
    logger: { info() {}, warn() {} },
  };
  const dispose = installVisionRoute(ctx, () => ({ vision_provider: 'off' }));
  assert.ok(adapter, 'the deepseek-vision adapter was registered');
  return { adapter, streamCalls, dispose };
}

test('vision adapter.prepareCall resolves the deepseek-vision model and exposes a stream', async () => {
  const { adapter, dispose } = installVisionFake();
  try {
    assert.equal(typeof adapter.prepareCall, 'function');
    const prepared = await adapter.prepareCall('deepseek-vision', 'deepseek-chat');
    assert.equal(prepared.model.provider, 'deepseek-vision', 'the model keeps the vision provider id');
    assert.deepEqual(prepared.model.inputModalities, ['text', 'image']);
    assert.equal(typeof prepared.stream, 'function');
  } finally {
    dispose();
  }
});

test('vision adapter prepared.stream strips image blocks and delegates to deepseek-official', async () => {
  const { adapter, streamCalls, dispose } = installVisionFake();
  try {
    const prepared = await adapter.prepareCall('deepseek-vision', 'deepseek-chat');
    const options = {
      provider: 'deepseek-vision',
      model: 'deepseek-chat',
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'look' }, { type: 'image', attachment: { name: 'x.png' } }] },
      ],
    };
    const chunks = [];
    for await (const chunk of prepared.stream(options)) chunks.push(chunk);

    assert.equal(streamCalls.length, 1, 'the call was forwarded once');
    const forwarded = streamCalls[0];
    assert.equal(forwarded.provider, 'deepseek-official', 'forwarded to the delegate provider');
    assert.equal(forwarded.messages[0].content.some((b) => b.type === 'image'), false, 'image block stripped');
    assert.deepEqual(forwarded.messages[0].content, [{ type: 'text', text: 'look' }]);
    assert.deepEqual(chunks, [{ type: 'text-delta', text: 'ok' }]);
  } finally {
    dispose();
  }
});

test('vision adapter provides imageRequestPricing and imageRequestTarget as callable methods', () => {
  const { adapter, dispose } = installVisionFake();
  try {
    assert.equal(typeof adapter.imageRequestPricing, 'function');
    assert.equal(typeof adapter.imageRequestTarget, 'function');
    assert.doesNotThrow(() => adapter.imageRequestPricing('deepseek-vision', 'deepseek-chat'));
    assert.doesNotThrow(() => adapter.imageRequestTarget('deepseek-vision', 'deepseek-chat', { mediaType: 'image/png' }));
    assert.equal(adapter.imageRequestPricing('deepseek-vision', 'deepseek-chat'), undefined);
    const target = adapter.imageRequestTarget('deepseek-vision', 'deepseek-chat', { mediaType: 'image/png', width: 640, height: 480, bytes: 12345 });
    assert.deepEqual(target, { width: 640, height: 480, maxImageBytes: 12345, imageTargetBytes: 12345 });
  } finally {
    dispose();
  }
});

// ---------- hub-launcher ----------

test('extractHubUrlFromStdout returns a clean origin and never the token', () => {
  assert.equal(
    extractHubUrlFromStdout('dsh web: http://127.0.0.1:51234/?token=secret-token\n'),
    'http://127.0.0.1:51234',
  );
  assert.equal(
    extractHubUrlFromStdout('starting...\ndsh web: http://127.0.0.1:51234/?token=secret-token\nready'),
    'http://127.0.0.1:51234',
  );
  assert.equal(extractHubUrlFromStdout('dsh web: http://[::1]:51234/?token=secret-token'), 'http://[::1]:51234');
  assert.equal(extractHubUrlFromStdout('dsh web: http://localhost:51234/?token=secret-token'), 'http://localhost:51234');

  // ANSI colour codes around the announcement.
  assert.equal(
    extractHubUrlFromStdout('\u001b[32mdsh web: http://127.0.0.1:51234/?token=abc\u001b[0m'),
    'http://127.0.0.1:51234',
  );

  // Several `dsh web:` lines: the last valid one wins.
  assert.equal(
    extractHubUrlFromStdout('dsh web: http://127.0.0.1:1111/?token=a\ndsh web: http://127.0.0.1:2222/?token=b'),
    'http://127.0.0.1:2222',
  );

  // A generic http(s) URL line works too when no announcement is present.
  assert.equal(extractHubUrlFromStdout('listening on http://127.0.0.1:3456/?token=x'), 'http://127.0.0.1:3456');

  // Invalid or non-loopback URLs yield null.
  assert.equal(extractHubUrlFromStdout('dsh web: http://evil.example:51234/?token=x'), null);
  assert.equal(extractHubUrlFromStdout('dsh web: not-a-url'), null);
  assert.equal(extractHubUrlFromStdout(''), null);
  assert.equal(extractHubUrlFromStdout('no urls here'), null);
  assert.equal(extractHubUrlFromStdout(undefined), null);
});

test('a token-bearing discovery URL is normalized before ping and result delivery', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-03-compat-'));
  const discoveryFile = join(dir, 'managed-hub.json');
  const requests = [];
  let origin = '';
  const server = createServer((req, res) => {
    requests.push(req.url);
    res.setHeader('content-type', 'application/json');
    if (req.url === '/_dsh/dsh-crew/ping') {
      res.end(JSON.stringify({ ok: true, service: 'dsh-crew-hub', draining: false, managed: true, kind: 'web-managed', profile: 'web' }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;

  try {
    // Write the discovery record by hand: the launcher must itself normalize a
    // token-bearing URL rather than trusting the file.
    writeFileSync(discoveryFile, JSON.stringify({
      url: `${origin}/?token=secret-token`,
      pid: process.pid,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const result = await ensureManagedWebHub({
      discoveryFile,
      lockFile: join(dir, 'hub-boot.lock'),
      logFile: join(dir, 'managed-hub.log'),
      bootTimeoutSec: 3,
      sleep: () => Promise.resolve(),
      spawnImpl: () => { throw new Error('a reusable hub must not be spawned'); },
    });

    assert.equal(result.reused, true);
    assert.equal(result.url, origin, 'the result carries a clean origin, never the token');
    assert.ok(requests.length >= 1, 'the default ping reached the server');
    for (const url of requests) {
      assert.equal(url, '/_dsh/dsh-crew/ping', `the ping must hit the exact ping path, got ${url}`);
      assert.equal(url.includes('?token='), false, 'the token must never be sent');
    }
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('defaultPingUrl builds the ping URL from the normalized loopback origin', () => {
  // The default ping is private; this source-level guard pins the normalization
  // that keeps a `?token=...` suffix out of the request path.
  const source = readFileSync(join(ROOT, 'src', 'hub-launcher.mjs'), 'utf8');
  const start = source.indexOf('async function defaultPingUrl(');
  assert.ok(start > 0, 'defaultPingUrl is defined');
  const body = source.slice(start, source.indexOf('catch {', start));
  assert.match(body, /const base = normalizeLoopbackHubUrl\(url\);/);
  assert.equal(body.includes('String(url ?? \'\')'), false, 'the old raw-string trimming is gone');
});

// ---------- Cordis 0.3 Context Proxy resume ----------

/**
 * Build a strict DSH 0.3 Cordis Context Proxy that forbids direct `.agent`
 * property access without `inject`, while exposing `.get('agent')` and `.on()`.
 */
function createStrictCordisAgentCtx({ getAgent, listeners }) {
  const target = {
    get(name) {
      if (name === 'agent') return getAgent?.();
      return undefined;
    },
    on(name, fn) {
      (listeners[name] ??= []).push(fn);
    },
  };
  return new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop === 'agent') {
        throw new Error('cannot get property "agent" without inject');
      }
      return Reflect.get(obj, prop, receiver);
    },
  });
}

function createResumeTestRegistry({ onResume, mountedPresets = [] }) {
  const ctx = {
    logger: { warn() {}, info() {} },
    get(name) {
      if (name === 'agentPresets') {
        return {
          async resolve(id) { return { id: id ?? 'builtin-default' }; },
          async mount(_agentCtx, presetId) { mountedPresets.push(presetId); },
        };
      }
      return undefined;
    },
    sessions: { async flush() {} },
    agents: {
      async resume(options) {
        return onResume(options);
      },
    },
  };
  const registry = new WorkerRegistry(ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({
    preset_flash: 'flash-preset',
    preset_pro: 'pro-preset',
    flash_model: 'flash-model',
    pro_model: 'pro-model',
  });
  return registry;
}

test('recoverPersistentSessionOnce reads session from setup 2nd arg (agent) under strict Cordis Proxy', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-03-cordis-arg-'));
  const otherDir = join(dir, 'other-workspace');
  try {
    const events = [
      { type: 'turn/end', data: {} },
      { type: 'agent-preset/selected', data: { agentPreset: 'persisted-preset' } },
      { type: 'turn/end', data: {} },
    ];
    const mountedPresets = [];
    let resumeMode = 'valid';
    const registry = createResumeTestRegistry({
      mountedPresets,
      async onResume(options) {
        const listeners = {};
        const session = {
          header: { cwd: resumeMode === 'valid' ? dir : otherDir, agentPreset: 'header-preset' },
          snapshotEvents: () => events,
        };
        const agent = { session, id: options.resumeSessionId };
        // `get('agent')` returns undefined here to prove the 2nd parameter (`agent?.session`) is used.
        const agentCtx = createStrictCordisAgentCtx({ getAgent: () => undefined, listeners });
        await options.setup(agentCtx, agent);
        return { agent, async dispose() {} };
      },
    });

    const rec = await registry.recoverPersistentSessionOnce('session-cordis-arg', {
      cwd: dir,
      tier: 'flash',
      worktreeBaseDir: dir,
    });
    assert.equal(rec.preset, 'persisted-preset');
    assert.equal(rec.turns, 2);
    assert.deepEqual(mountedPresets, ['persisted-preset']);

    resumeMode = 'mismatch';
    await assert.rejects(
      () => registry.recoverPersistentSessionOnce('session-cordis-arg-mismatch', {
        cwd: dir,
        tier: 'flash',
        worktreeBaseDir: dir,
      }),
      (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_RESUME_FAILED'
        && /SESSION_CWD_MISMATCH|does not match/.test(err.message),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('recoverPersistentSessionOnce falls back to agentCtx.get("agent")?.session under strict Cordis Proxy', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-03-cordis-get-'));
  const otherDir = join(dir, 'other-workspace');
  try {
    const events = [
      { type: 'turn/end', data: {} },
      { type: 'agent-preset/selected', data: { agentPreset: 'fallback-preset' } },
      { type: 'turn/end', data: {} },
    ];
    const mountedPresets = [];
    let resumeMode = 'valid';
    const registry = createResumeTestRegistry({
      mountedPresets,
      async onResume(options) {
        const listeners = {};
        const session = {
          header: { cwd: resumeMode === 'valid' ? dir : otherDir, agentPreset: 'header-preset' },
          snapshotEvents: () => events,
        };
        const agent = { session, id: options.resumeSessionId };
        const agentCtx = createStrictCordisAgentCtx({ getAgent: () => agent, listeners });
        // Omit the 2nd parameter (`agent`) so recovery must use `agentCtx.get('agent')?.session`.
        await options.setup(agentCtx);
        return { agent, async dispose() {} };
      },
    });

    const rec = await registry.recoverPersistentSessionOnce('session-cordis-get', {
      cwd: dir,
      tier: 'flash',
      worktreeBaseDir: dir,
    });
    assert.equal(rec.preset, 'fallback-preset');
    assert.equal(rec.turns, 2);
    assert.deepEqual(mountedPresets, ['fallback-preset']);

    resumeMode = 'mismatch';
    await assert.rejects(
      () => registry.recoverPersistentSessionOnce('session-cordis-get-mismatch', {
        cwd: dir,
        tier: 'flash',
        worktreeBaseDir: dir,
      }),
      (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_RESUME_FAILED'
        && /SESSION_CWD_MISMATCH|does not match/.test(err.message),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
