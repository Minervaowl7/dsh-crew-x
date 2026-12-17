// v0.6.1 hub security regressions (#1, #2, #9, #11.2).
//
// #1   only the 5 routes external MCP / dsh-watch rely on stay anonymous;
//      the 8 panel-only management routes defer to DSH 0.3.x auth: required.
// #2   POST /jobs/:id/cancel always requires application/json, and a supplied
//      Origin header must be a bare loopback http(s) authority.
// #9   /config validates every known field (400 INVALID_CONFIG), malformed
//      percent-encoded path params return 400 INVALID_PATH, and POST routes
//      that expect a JSON object reject null / arrays / primitives with 400.
// #11.2 install routes no longer add an unbounded `?t=Date.now()` ESM cache
//      entry per request; the cache key changes only with install.mjs mtime.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { mountHubRoutes } from '../src/hub/routes.mjs';
import {
  decodePathSegment,
  isLoopbackOrigin,
  isLoopbackRequest,
  readJsonObjectBody,
} from '../src/hub/http-helpers.mjs';
import { HubRequestError } from '../src/hub/persistent-sessions.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ROUTE_BASE = '/_dsh/dsh-crew';

function mountRoutes({ hub = {}, lifecycle = {} } = {}) {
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
    hub,
    lifecycle: {
      touchActivity() {},
      isManaged: () => false,
      isDraining: () => false,
      enterWaiter() {},
      leaveWaiter() {},
      ...lifecycle,
    },
    getPublishedHubUrl: () => null,
    captureRequestUrl() {},
  });
  return { specs, disposers };
}

function specFor(specs, path) {
  const spec = specs.find((s) => (s.kind === 'exact'
    ? s.path === path
    : path === s.path || path.startsWith(`${s.path}/`)));
  assert.ok(spec, `route for ${path} is registered`);
  return spec;
}

/**
 * Drive one route handler with a realistic req/res pair. `body` is serialized
 * as JSON; `rawBody` sends exact bytes; omitting both sends an empty stream.
 */
async function callRoute(spec, {
  method = 'GET',
  path = spec.path,
  remoteAddress = '127.0.0.1',
  host = '127.0.0.1:45678',
  contentType = 'application/json',
  body,
  rawBody,
  origin,
  extraHeaders = {},
} = {}) {
  const headers = {};
  if (host !== null) headers.host = host;
  if (contentType !== null) headers['content-type'] = contentType;
  if (origin !== undefined) headers.origin = origin;
  Object.assign(headers, extraHeaders);
  const chunks = [];
  if (rawBody !== undefined) chunks.push(Buffer.from(rawBody));
  else if (body !== undefined) chunks.push(Buffer.from(JSON.stringify(body)));
  const req = {
    method,
    url: path,
    headers,
    socket: { remoteAddress },
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk;
    },
  };
  const answer = { status: 0, body: null };
  const res = {
    writableEnded: false,
    writeHead(status) { answer.status = status; },
    end(payload) {
      answer.body = payload === undefined ? null : JSON.parse(String(payload));
      res.writableEnded = true;
    },
    on() {},
    removeListener() {},
  };
  await spec.handler(req, res);
  return answer;
}

// ---------- #1 auth tightening ----------

test('#1 only 5 MCP/watch routes carry auth: anonymous; 8 panel routes defer to host auth', () => {
  const { specs, disposers } = mountRoutes();
  assert.equal(specs.length, 13, 'the hub registers exactly 13 routes');

  const anonymous = specs.filter((s) => s.auth === 'anonymous').map((s) => s.path).sort();
  assert.deepEqual(anonymous, [
    `${ROUTE_BASE}/jobs`,
    `${ROUTE_BASE}/ping`,
    `${ROUTE_BASE}/providers`,
    `${ROUTE_BASE}/sessions`,
    `${ROUTE_BASE}/worker-probe`,
  ], 'only /ping, /jobs, /sessions, /providers and /worker-probe may be anonymous');

  for (const suffix of [
    '/provider-test', '/config', '/install/status', '/install',
    '/proc-alive', '/proc-kill', '/vision-models', '/presets',
  ]) {
    const spec = specs.find((s) => s.path === `${ROUTE_BASE}${suffix}`);
    assert.ok(spec, `${suffix} route is registered`);
    assert.equal('auth' in spec, false, `${suffix} must not carry an explicit auth field`);
    assert.equal(spec.auth, undefined, `${suffix} defers to the DSH 0.3.x default auth: 'required'`);
  }
  for (const dispose of disposers) assert.equal(typeof dispose, 'function');
});

function listClientSourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listClientSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('#1 all client fetch call sites across src/client explicitly carry credentials: same-origin', () => {
  const clientFiles = listClientSourceFiles(join(ROOT, 'src', 'client'));
  let totalFetches = 0;
  for (const file of clientFiles) {
    const source = readFileSync(file, 'utf8');
    const starts = [...source.matchAll(/\bfetch\s*\(/g)].map((m) => m.index);
    totalFetches += starts.length;
    for (let i = 0; i < starts.length; i += 1) {
      const end = i + 1 < starts.length ? starts[i + 1] : source.length;
      const call = source.slice(starts[i], end);
      assert.match(call, /credentials:\s*'same-origin'/, `${file} fetch call #${i + 1} must send same-origin credentials`);
    }
  }
  assert.equal(totalFetches, 5, 'the client has exactly 5 fetch call sites');
});

// ---------- #2 cancel CSRF guard + Origin validation ----------

test('#2 POST /jobs/:id/cancel requires application/json unconditionally, even with no body', async () => {
  const cancelCalls = [];
  const hub = {
    async cancel(id) {
      cancelCalls.push(id);
      return { id, status: 'done' };
    },
    view(job) {
      return { ...job };
    },
  };
  const { specs } = mountRoutes({ hub });
  const cancel = specFor(specs, `${ROUTE_BASE}/jobs/job-x/cancel`);

  for (const options of [
    { contentType: null },
    { contentType: 'text/plain' },
    { contentType: 'application/x-www-form-urlencoded' },
    { contentType: 'multipart/form-data' },
    { contentType: null, extraHeaders: { 'content-length': '0' } },
    { contentType: 'text/plain', extraHeaders: { 'content-length': '2' }, rawBody: '{}' },
  ]) {
    const answer = await callRoute(cancel, {
      method: 'POST',
      path: `${ROUTE_BASE}/jobs/job-x/cancel`,
      ...options,
    });
    assert.equal(answer.status, 415, `expected 415 for ${JSON.stringify(options)}`);
    assert.equal(answer.body.ok, false);
    assert.equal(answer.body.code, 'UNSUPPORTED_MEDIA_TYPE');
  }
  assert.deepEqual(cancelCalls, [], 'refused cancels must never reach hub.cancel');

  const accepted = await callRoute(cancel, {
    method: 'POST',
    path: `${ROUTE_BASE}/jobs/job%2Dx/cancel`,
    body: {},
  });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.ok, true);
  assert.deepEqual(cancelCalls, ['job-x'], 'the decoded id reaches hub.cancel');
});

test('#2 isLoopbackRequest validates a supplied Origin as a bare loopback http(s) origin', () => {
  const withOrigin = (origin) => ({
    socket: { remoteAddress: '127.0.0.1' },
    headers: origin === undefined ? { host: '127.0.0.1:3080' } : { host: '127.0.0.1:3080', origin },
  });

  const allowedOrigins = [
    'http://localhost:3080',
    'http://127.0.0.1:3080',
    'http://[::1]:3080',
    'https://127.0.0.2:8443',
    'https://localhost',
    'http://127.8.9.10:3080',
  ];
  for (const origin of allowedOrigins) {
    assert.equal(isLoopbackOrigin(origin), true, `${origin} must be an allowed loopback origin`);
    assert.equal(isLoopbackRequest(withOrigin(origin)), true, `${origin} must be allowed`);
  }
  assert.equal(isLoopbackRequest(withOrigin(undefined)), true, 'no Origin header preserves the existing guard');

  const refusedOrigins = [
    'null', 'NULL', 'Null',
    '',
    ' ',
    ' http://localhost:3080',
    'http://localhost:3080 ',
    'http://localhost:3080\n',
    'http://localhost:3080\u0000',
    'localhost:3080',
    'http://user@localhost:3080',
    'http://user:pass@localhost:3080',
    'http://localhost:3080/path',
    'http://localhost:3080/',
    'http://localhost:3080?x=1',
    'http://localhost:3080#frag',
    'http://localhost\\@evil.example',
    'http://evil.example:3080',
    'http://127.0.0.1.evil.example',
    'https://127.0.0.1.evil.example',
    'http://127.0.0.1:3080.evil.example',
    'ftp://localhost:3080',
    'file://localhost',
    'javascript:alert(1)',
    'http://[::1]:bad',
    123,
    null,
    ['http://localhost:3080'],
    { origin: 'http://localhost:3080' },
  ];
  for (const origin of refusedOrigins) {
    assert.equal(isLoopbackOrigin(origin), false, `${JSON.stringify(origin)} must be refused`);
    assert.equal(isLoopbackRequest(withOrigin(origin)), false, `${JSON.stringify(origin)} must be refused`);
  }

  // The peer/Host checks still apply independently of Origin, and IPv4-mapped / zone-id loopback peers work.
  assert.equal(isLoopbackRequest({
    socket: { remoteAddress: '::ffff:127.0.0.1' },
    headers: { host: '127.0.0.1:3080', origin: 'http://localhost:3080' },
  }), true, 'IPv4-mapped loopback remoteAddress is allowed');
  assert.equal(isLoopbackRequest({
    socket: { remoteAddress: '::1%lo0' },
    headers: { host: '[::1]:3080', origin: 'http://[::1]:3080' },
  }), true, 'IPv6 loopback remoteAddress with zone id is allowed');
  assert.equal(isLoopbackRequest({
    socket: { remoteAddress: '10.1.2.3' },
    headers: { host: '127.0.0.1:3080', origin: 'http://localhost:3080' },
  }), false, 'a non-loopback peer stays refused');
  assert.equal(isLoopbackRequest({
    socket: { remoteAddress: '127.0.0.1' },
    headers: { host: 'evil.example:3080', origin: 'http://localhost:3080' },
  }), false, 'a non-loopback Host stays refused');
});

test('#2 routes return 403 for hostile Origin values and 200 for loopback or absent Origin', async () => {
  const { specs } = mountRoutes();
  const ping = specFor(specs, `${ROUTE_BASE}/ping`);
  const jobs = specFor(specs, `${ROUTE_BASE}/jobs`);

  for (const origin of [
    'http://evil.example:3080',
    'null',
    'NULL',
    'http://user@localhost:3080',
    'http://localhost:3080/path',
    'http://localhost:3080?x=1',
    'http://localhost:3080#x',
    'not-a-url',
    '',
  ]) {
    const answer = await callRoute(ping, { origin });
    assert.equal(answer.status, 403, `ping must refuse Origin ${JSON.stringify(origin)}`);
    assert.deepEqual(answer.body, { ok: false, error: 'loopback only' });
    const jobsAnswer = await callRoute(jobs, { path: `${ROUTE_BASE}/jobs`, origin });
    assert.equal(jobsAnswer.status, 403, `jobs must refuse Origin ${JSON.stringify(origin)}`);
  }

  for (const origin of [
    'http://localhost:3080',
    'http://127.0.0.1:3080',
    'http://[::1]:3080',
    'https://127.0.0.2:8443',
  ]) {
    const answer = await callRoute(ping, { origin });
    assert.equal(answer.status, 200, `ping must allow Origin ${origin}`);
    assert.equal(answer.body.ok, true);
  }
  const noOrigin = await callRoute(ping, {});
  assert.equal(noOrigin.status, 200, 'a request without Origin is still allowed');
});

// ---------- #9 validation + HTTP 400 boundaries ----------

test('#9 POST /config returns 400 INVALID_CONFIG for invalid fields and 400 INVALID_JSON for non-object bodies', async () => {
  const { specs } = mountRoutes();
  const config = specFor(specs, `${ROUTE_BASE}/config`);

  const invalidConfigs = [
    { default_tier: 'ultra' },
    { default_effort: 'medium' },
    { mode: 'desktop' },
    { tier_policy: 'both' },
    { on_approval: 'ask' },
    { hub_target: 'cloud' },
    { default_timeout_seconds: 0 },
    { default_timeout_seconds: 7201 },
    { default_timeout_seconds: 1.5 },
    { persistent_session_idle_timeout_minutes: 0 },
    { persistent_session_idle_timeout_minutes: 1441 },
    { stall_timeout_sec: -1 },
    { stall_timeout_sec: 7201 },
    { max_steps: 0 },
    { max_steps: '10' },
    { max_output_tokens: 1.5 },
    { inline_max_chars: -2 },
    { hub_idle_shutdown_sec: 86401 },
    { hub_boot_timeout_sec: 0 },
    { escalate_on_failure: 'yes' },
    { persistent_sessions: 1 },
    { vision_provider: 42 },
    { vision_model: 'bad\u0000model' },
    { flash_model: 'bad\u0007model' },
    { report_dir: 'bad\u009fdir' },
    { hub_url: 'javascript:alert(1)' },
    { hub_url: 'ftp://localhost:3080' },
    { hub_profile: '-bad' },
    { hub_profile: 'a..b' },
    { hub_profile: 'has space' },
    { hub_profile: 'a/b' },
    { hub_profile: '' },
    { custom_providers: [null] },
    { extra_models: { ollama: [1] } },
    { custom_tiers: [{ id: 'flash', provider: 'p', model: 'm' }] },
  ];
  for (const body of invalidConfigs) {
    const answer = await callRoute(config, { method: 'POST', path: `${ROUTE_BASE}/config`, body });
    assert.equal(answer.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    assert.equal(answer.body.ok, false);
    assert.equal(answer.body.code, 'INVALID_CONFIG', `expected INVALID_CONFIG for ${JSON.stringify(body)}`);
  }

  for (const body of [null, [1, 2], 'str']) {
    const answer = await callRoute(config, { method: 'POST', path: `${ROUTE_BASE}/config`, body });
    assert.equal(answer.status, 400, `expected 400 for JSON body ${JSON.stringify(body)}`);
    assert.equal(answer.body.ok, false);
    assert.equal(answer.body.code, 'INVALID_JSON');
  }

  const malformed = await callRoute(config, { method: 'POST', path: `${ROUTE_BASE}/config`, rawBody: '{bad' });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body.code, 'INVALID_JSON');
});

test('#9 decodePathSegment maps malformed percent-encoding to HubRequestError 400 INVALID_PATH', () => {
  assert.equal(decodePathSegment('job%2Dx'), 'job-x');
  assert.equal(decodePathSegment('a%20b'), 'a b');
  for (const bad of ['%', '%ZZ', '%E0%A4%A', '%C0%AF']) {
    assert.throws(
      () => decodePathSegment(bad),
      (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'INVALID_PATH',
      `expected INVALID_PATH for ${bad}`,
    );
  }
});

test('#9 malformed percent-encoded path params on jobs and sessions routes return 400 INVALID_PATH', async () => {
  const { specs } = mountRoutes();
  const cases = [
    [`${ROUTE_BASE}/sessions/%ZZ/turns`, 'POST', {}],
    [`${ROUTE_BASE}/sessions/%ZZ/close`, 'POST', {}],
    [`${ROUTE_BASE}/jobs/%ZZ/cancel`, 'POST', {}],
    [`${ROUTE_BASE}/jobs/%ZZ`, 'GET', undefined],
  ];
  for (const [path, method, body] of cases) {
    const spec = specFor(specs, path);
    const answer = await callRoute(spec, {
      method,
      path,
      ...(body !== undefined ? { body } : {}),
    });
    assert.equal(answer.status, 400, `${method} ${path}`);
    assert.equal(answer.body.ok, false);
    assert.equal(answer.body.code, 'INVALID_PATH', `${method} ${path}`);
  }
});

test('#9 JSON-object POST routes reject null, arrays and strings with 400 instead of 500', async () => {
  const { specs } = mountRoutes();
  const cases = [
    ['/install', `${ROUTE_BASE}/install`],
    ['/config', `${ROUTE_BASE}/config`],
    ['/sessions/:id/turns', `${ROUTE_BASE}/sessions/session-x/turns`],
    ['/sessions/:id/close', `${ROUTE_BASE}/sessions/session-x/close`],
    ['/worker-probe', `${ROUTE_BASE}/worker-probe`],
    ['/proc-kill', `${ROUTE_BASE}/proc-kill`],
    ['/provider-test', `${ROUTE_BASE}/provider-test`],
    ['/jobs', `${ROUTE_BASE}/jobs`],
    ['/jobs/batch', `${ROUTE_BASE}/jobs/batch`],
  ];
  for (const [label, path] of cases) {
    const spec = specFor(specs, path);
    for (const body of [null, [1, 2], 'str']) {
      const answer = await callRoute(spec, { method: 'POST', path, body });
      assert.equal(answer.status, 400, `${label} with ${JSON.stringify(body)} must return 400`);
      assert.equal(answer.body.ok, false, `${label} with ${JSON.stringify(body)}`);
      assert.equal(answer.body.code, 'INVALID_JSON', `${label} with ${JSON.stringify(body)}`);
    }
  }
});

// ---------- #11.2 install module cache ----------

test('#11.2 install routes drop the Date.now() cache-bust and reuse one mtime cache key', async () => {
  const source = readFileSync(join(ROOT, 'src', 'hub', 'routes.mjs'), 'utf8');
  assert.equal(source.includes('?t=${Date.now()}'), false, 'the per-request Date.now() query is gone');
  assert.equal(source.includes('Date.now()'), false, 'routes.mjs has no unbounded timestamp cache-bust');
  assert.match(source, /statSync\(/, 'install.mjs mtime is stat-ed');
  assert.match(source, /\.mtimeMs\b/, 'the cache key follows mtimeMs');

  const { specs } = mountRoutes();
  const status = specFor(specs, `${ROUTE_BASE}/install/status`);
  const resolved = [];
  const loaded = [];
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.includes('install/install.mjs')) resolved.push(specifier);
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.includes('install/install.mjs')) loaded.push(url);
      return nextLoad(url, context);
    },
  });
  try {
    const first = await callRoute(status, { path: `${ROUTE_BASE}/install/status` });
    const second = await callRoute(status, { path: `${ROUTE_BASE}/install/status` });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.ok, true);
    assert.equal(second.status, 200, JSON.stringify(second.body));
    assert.equal(second.body.ok, true);
  } finally {
    hooks.deregister();
  }

  assert.ok(resolved.length >= 2, `both calls resolve the installer module: ${JSON.stringify(resolved)}`);
  const uniqueSpecifiers = [...new Set(resolved)];
  assert.equal(uniqueSpecifiers.length, 1, `consecutive calls must reuse one cache key: ${JSON.stringify(resolved)}`);
  assert.match(uniqueSpecifiers[0], /install\/install\.mjs\?mtime=\d/, 'the query key is the file mtime');
  assert.equal(loaded.length <= 1, true, `the untouched installer module is loaded at most once: ${JSON.stringify(loaded)}`);
});

test('#9 readJsonObjectBody decodes multi-byte UTF-8 split across chunk boundaries without corruption', async () => {
  const payload = Buffer.from(JSON.stringify({ note: '中文跨分片测试🚀' }), 'utf8');
  const split = payload.indexOf(0xe4) + 1; // split inside the 3-byte UTF-8 sequence for '中'
  assert.ok(split > 0 && split < payload.length);
  const req = {
    async *[Symbol.asyncIterator]() {
      yield payload.subarray(0, split);
      yield payload.subarray(split);
    },
  };
  const parsed = await readJsonObjectBody(req);
  assert.deepEqual(parsed, { note: '中文跨分片测试🚀' });
});

test('#9 POST /worker-probe maps unexpected internal faults to 500 rather than 400', async () => {
  const specsWithFaultyHub = [];
  mountHubRoutes({
    ctx: { llm: {} },
    webServer: { register(spec) { specsWithFaultyHub.push(spec); return () => {}; } },
    hub: { getConfig() { throw new Error('internal config fault'); } },
    lifecycle: { touchActivity() {}, isManaged: () => false, isDraining: () => false, enterWaiter() {}, leaveWaiter() {} },
    getPublishedHubUrl: () => null,
    captureRequestUrl() {},
  });
  const faultyProbe = specFor(specsWithFaultyHub, `${ROUTE_BASE}/worker-probe`);
  const answer = await callRoute(faultyProbe, {
    method: 'POST',
    path: `${ROUTE_BASE}/worker-probe`,
    body: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
  });
  assert.equal(answer.status, 500);
  assert.equal(answer.body.ok, false);
  assert.match(answer.body.error, /internal config fault/);
});
