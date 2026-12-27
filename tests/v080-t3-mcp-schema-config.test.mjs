// v0.8.0 T3 black-box tests:
// - 4.1 MCP 7-tool Schema slimming (<= 7,600 chars) + M-03 .passthrough() preservation over real stdio JSON-RPC
// - 4.3 dsh_worker_config({}) folds available_providers into compact available_providers_summary (<= 2,200 chars),
//       retains silent /providers check for providers_warning, and expands full list only on include_providers: true
// - 3.2(MCP) optional workspace_id passthrough on dsh_swarm_worker (single, batch, persistent) & buildHubPayload

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildHubPayload } from '../src/mcp/dispatch-helpers.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function makeLargeProviders() {
  return [
    { id: 'deepseek-official', name: 'DeepSeek API', models: [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }, { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash' }] },
    { id: 'deepseek-account', name: 'DeepSeek Account', models: [{ id: 'deepseek-flash', name: 'DeepSeek Flash' }, { id: 'deepseek-v4-pro', name: 'DeepSeek Pro' }] },
    {
      id: 'workbuddy',
      name: 'WorkBuddy',
      models: Array.from({ length: 12 }, (_, i) => ({ id: `wb-model-${i}`, name: `WorkBuddy Model ${i} · x0.1${i}` })),
    },
    {
      id: 'workbuddy-global',
      name: 'WorkBuddy Global',
      models: Array.from({ length: 24 }, (_, i) => ({ id: `wbg-model-${i}`, name: `WorkBuddy Global Model ${i} · x1.${i}` })),
    },
  ];
}

async function startStubHub({ providers = makeLargeProviders() } = {}) {
  const state = { spawns: [], batches: [], turns: [], providerCalls: 0, nextId: 0, jobs: new Map() };
  const send = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const readJson = async (req) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname.replace(/^\/_dsh\/dsh-crew/, '');
    if (path === '/ping' && req.method === 'GET') {
      return send(res, 200, { ok: true, service: 'dsh-crew-hub', draining: false, managed: false, kind: 'desktop' });
    }
    if (path === '/providers' && req.method === 'GET') {
      state.providerCalls += 1;
      return send(res, 200, { ok: true, providers });
    }
    if (path === '/jobs' && req.method === 'POST') {
      const body = await readJson(req);
      state.spawns.push(body);
      state.nextId += 1;
      const id = `hub-t3-${state.nextId}`;
      const sessionId = body.persistent ? `session-t3-${state.nextId}` : `session-os-${state.nextId}`;
      const job = {
        id,
        sessionId,
        status: 'done',
        stopReason: 'completed',
        result: 'VERDICT: PASS\nFINDINGS:\n- none',
        cwd: body.cwd,
        permission: body.permission,
        tier: body.tier,
      };
      state.jobs.set(id, job);
      return send(res, 200, { ok: true, job });
    }
    if (path === '/jobs/batch' && req.method === 'POST') {
      const body = await readJson(req);
      state.batches.push(body.jobs ?? []);
      const jobs = (body.jobs ?? []).map((spec) => {
        state.nextId += 1;
        const id = `hub-t3-b-${state.nextId}`;
        const job = { id, status: 'running', cwd: spec.cwd, permission: spec.permission, tier: spec.tier };
        state.jobs.set(id, job);
        return job;
      });
      return send(res, 200, { ok: true, jobs });
    }
    const jobGet = /^\/jobs\/([^/]+)$/.exec(path);
    if (jobGet && req.method === 'GET') {
      const job = state.jobs.get(decodeURIComponent(jobGet[1]));
      if (!job) return send(res, 404, { ok: false, error: 'not found' });
      return send(res, 200, { ok: true, job });
    }
    const turnMatch = /^\/sessions\/([^/]+)\/turns$/.exec(path);
    if (turnMatch && req.method === 'POST') {
      const sessionId = decodeURIComponent(turnMatch[1]);
      const body = await readJson(req);
      state.turns.push({ sessionId, body });
      state.nextId += 1;
      const id = `hub-t3-turn-${state.nextId}`;
      const job = { id, sessionId, status: 'done', stopReason: 'completed', result: 'VERDICT: PASS\nFINDINGS:\n- none', cwd: body.cwd };
      state.jobs.set(id, job);
      return send(res, 200, { ok: true, session_id: sessionId, turn_index: 2, job });
    }
    return send(res, 404, { ok: false, error: `unhandled ${req.method} ${path}` });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    state,
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

async function startMcpServer({ config = {}, env = {} } = {}) {
  const homeDir = mkdtempSync(join(tmpdir(), 'dsh-t3-mcp-'));
  const cfgDir = join(homeDir, '.config', 'dsh-crew');
  mkdirSync(cfgDir, { recursive: true });
  writeFileSync(join(cfgDir, 'config.json'), JSON.stringify({
    mode: 'auto',
    hub_url: 'http://127.0.0.1:1',
    hub_auto_start: false,
    flash_provider: 'deepseek-official',
    flash_model: 'deepseek-v4.1-flash',
    pro_provider: 'deepseek-official',
    pro_model: 'deepseek-chat',
    persistent_sessions: true,
    ...config,
  }));

  const childEnv = {
    ...process.env,
    HOME: homeDir,
    USERPROFILE: homeDir,
    DSH_CREW_MAX_PERMISSION: '',
    ...env,
  };
  delete childEnv.DSHPLUGIN_CREW_HUB;
  delete childEnv.DSH_CREW_HUB;
  if (env.DSHPLUGIN_CREW_HUB !== undefined) childEnv.DSHPLUGIN_CREW_HUB = env.DSHPLUGIN_CREW_HUB;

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
        const w = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(w.timer);
        w.resolve(msg);
      }
    }
  });
  child.stderr.on('data', () => {});

  const request = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 20_000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  await request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'v080-t3-test', version: '0.0.0' },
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
    homeDir,
    request,
    callTool,
    async stop() {
      child.kill();
      await new Promise((resolve) => child.once('exit', resolve));
      rmSync(homeDir, { recursive: true, force: true });
    },
  };
}

// ---------- 4.1 MCP Schema slimming + M-03 .passthrough() ----------

test('T3/4.1: tools/list compact JSON is <= 7,600 chars while preserving all 7 tools, Zod bounds, and M-03 .passthrough()', async () => {
  const stub = await startStubHub();
  const mcp = await startMcpServer({
    config: { hub_url: stub.url },
    env: { DSHPLUGIN_CREW_HUB: stub.url },
  });
  try {
    const listed = await mcp.request('tools/list', {});
    const tools = listed.result?.tools ?? [];
    assert.equal(tools.length, 7, 'all 7 MCP tools must remain registered');
    const serialized = JSON.stringify(tools);
    assert.ok(
      serialized.length <= 7600,
      `tools/list compact JSON must be <= 7,600 chars (~1.8k tokens), got ${serialized.length} chars`,
    );

    const byName = new Map(tools.map((t) => [t.name, t]));
    const cfgProps = byName.get('dsh_worker_config').inputSchema.properties ?? {};
    assert.equal(cfgProps.include_providers?.type, 'boolean', 'dsh_worker_config must expose include_providers boolean');
    assert.equal(cfgProps.hub_profile?.minLength, 1);
    assert.equal(cfgProps.hub_profile?.maxLength, 64);
    assert.equal(cfgProps.hub_profile?.pattern, '^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$');

    const swarmProps = byName.get('dsh_swarm_worker').inputSchema.properties ?? {};
    assert.equal(swarmProps.workspace_id?.type, 'string', 'dsh_swarm_worker must expose workspace_id');
    assert.equal(swarmProps.workspace_id?.minLength, 1);

    // M-03: top-level and tasks[] direct provider/model overrides must STILL be refused over real stdio JSON-RPC
    const topOverride = await mcp.callTool('dsh_swarm_worker', {
      task: 'bypass top level',
      provider: 'deepseek-official',
      model: 'deepseek-v4-pro',
      permission: 'read-only',
      wait: false,
    });
    assert.equal(topOverride.isError, true, 'top-level provider/model override must fail closed (M-03)');
    assert.equal(topOverride.payload.code, 'MODEL_NOT_ALLOWED');

    const batchOverride = await mcp.callTool('dsh_swarm_worker', {
      tasks: [{
        task: 'bypass batch item',
        provider: 'deepseek-official',
        model: 'deepseek-v4-pro',
        permission: 'read-only',
      }],
      wait: false,
    });
    assert.equal(batchOverride.isError, true, 'tasks[] provider/model override must fail closed (M-03)');
    assert.equal(batchOverride.payload.code, 'MODEL_NOT_ALLOWED');
    assert.equal(stub.state.spawns.length, 0, 'refused M-03 overrides must never reach the hub');
    assert.equal(stub.state.batches.length, 0);
  } finally {
    await mcp.stop();
    await stub.close();
  }
});

// ---------- 4.3 dsh_worker_config default folding & include_providers ----------

test('T3/4.3: dsh_worker_config({}) folds available_providers into compact summary (<= 2,200 chars), preserves providers_warning, and expands only on include_providers: true', async () => {
  const stub = await startStubHub();
  const mcp = await startMcpServer({
    config: {
      hub_url: stub.url,
      custom_tiers: [{ id: 'missing-route', provider: 'ollama', model: 'qwen3', preset: 'default' }],
    },
    env: { DSHPLUGIN_CREW_HUB: stub.url },
  });
  try {
    // 1. Default call folds available_providers, stays <= 2,200 chars, still checks /providers for providers_warning
    const folded = await mcp.callTool('dsh_worker_config', {});
    assert.equal(folded.isError, false, folded.text);
    assert.equal(folded.payload.available_providers, undefined, 'default config call must omit available_providers');
    assert.equal(folded.payload.include_providers, undefined, 'include_providers must not leak into config output');
    assert.ok(folded.payload.available_providers_summary && typeof folded.payload.available_providers_summary === 'object');
    assert.equal(folded.payload.available_providers_summary.count, 4);
    assert.deepEqual(
      folded.payload.available_providers_summary.ids,
      ['deepseek-official', 'deepseek-account', 'workbuddy', 'workbuddy-global'],
    );
    assert.match(folded.payload.available_providers_summary.hint ?? '', /include_providers/);
    assert.equal(stub.state.providerCalls, 1, 'must still query /providers silently to validate custom routes');
    assert.match(folded.payload.providers_warning ?? '', /"ollama"/, 'providers_warning must still trigger when folded');
    assert.ok(
      folded.text.length <= 2200,
      `default dsh_worker_config({}) JSON must be <= 2,200 chars, got ${folded.text.length} chars`,
    );

    // 2. include_providers: true expands the full available_providers list and does NOT persist into sessionOverrides
    const expanded = await mcp.callTool('dsh_worker_config', { include_providers: true });
    assert.equal(expanded.isError, false, expanded.text);
    assert.ok(Array.isArray(expanded.payload.available_providers), 'include_providers: true must return full available_providers array');
    assert.equal(expanded.payload.available_providers.length, 4);
    assert.equal(expanded.payload.available_providers[3].models.length, 24);
    assert.equal(expanded.payload.include_providers, undefined, 'include_providers must not be stored in sessionOverrides');

    // 3. Subsequent default call folds again (proving include_providers was not persisted)
    const foldedAgain = await mcp.callTool('dsh_worker_config', {});
    assert.equal(foldedAgain.payload.available_providers, undefined);
    assert.equal(foldedAgain.payload.available_providers_summary?.count, 4);
  } finally {
    await mcp.stop();
    await stub.close();
  }

  // 4. Unreachable hub -> summary is null by default, available_providers is null when include_providers: true
  const mcpOffline = await startMcpServer({
    config: { hub_url: 'http://127.0.0.1:1', hub_auto_start: false },
    env: {},
  });
  try {
    const offDefault = await mcpOffline.callTool('dsh_worker_config', {});
    assert.equal(offDefault.payload.hub_reachable, false);
    assert.equal(offDefault.payload.available_providers, undefined);
    assert.equal(offDefault.payload.available_providers_summary, null);

    const offExpanded = await mcpOffline.callTool('dsh_worker_config', { include_providers: true });
    assert.equal(offExpanded.payload.available_providers, null);
  } finally {
    await mcpOffline.stop();
  }
});

// ---------- 3.2(MCP) workspace_id passthrough ----------

test('T3/3.2(MCP): buildHubPayload and dsh_swarm_worker forward optional workspace_id for single, batch, and persistent dispatches', async () => {
  // Unit check on buildHubPayload
  const baseItem = {
    taskWithContract: 'do thing',
    tier: 'flash',
    effort: 'high',
    workDir: ROOT,
    effectivePreset: 'default',
    perm: { permission: 'read-only', childMaxPermission: 'read-only' },
    allowConcurrent: true,
    binding: { provider: 'deepseek-official', model: 'deepseek-v4.1-flash' },
    origin: { chain: [], depth: 0 },
    merged: { workspace_id: 'ws-unit-1' },
  };
  const withWs = buildHubPayload(baseItem, { orchestrator: 'test', cfg: { report_dir: '', inline_max_chars: 50000, stall_timeout_sec: 180, on_approval: 'abort', max_steps: null, max_output_tokens: null } });
  assert.equal(withWs.workspace_id, 'ws-unit-1');

  const withoutWs = buildHubPayload(
    { ...baseItem, merged: {} },
    { orchestrator: 'test', cfg: { report_dir: '', inline_max_chars: 50000, stall_timeout_sec: 180, on_approval: 'abort', max_steps: null, max_output_tokens: null } },
  );
  assert.equal(Object.hasOwn(withoutWs, 'workspace_id'), false, 'omitted workspace_id must not pollute hub payload');

  // End-to-end stdio MCP check against stub Hub
  const stub = await startStubHub();
  const mcp = await startMcpServer({
    config: { hub_url: stub.url, persistent_sessions: true },
    env: { DSHPLUGIN_CREW_HUB: stub.url },
  });
  try {
    // 1. Single task with workspace_id
    const single = await mcp.callTool('dsh_swarm_worker', {
      task: 'single task',
      permission: 'read-only',
      allow_concurrent_cwd: true,
      workspace_id: 'ws-alpha',
      wait: false,
    });
    assert.equal(single.isError, false, single.text);
    assert.equal(stub.state.spawns.at(-1)?.workspace_id, 'ws-alpha');

    // 2. Batch with top-level workspace_id + per-item override
    const batch = await mcp.callTool('dsh_swarm_worker', {
      workspace_id: 'ws-shared',
      permission: 'read-only',
      allow_concurrent_cwd: true,
      tasks: [
        { task: 'item 1', workspace_id: 'ws-override-1' },
        { task: 'item 2' },
      ],
      wait: false,
    });
    assert.equal(batch.isError, false, batch.text);
    assert.equal(stub.state.batches.length, 1);
    assert.equal(stub.state.batches[0][0].workspace_id, 'ws-override-1');
    assert.equal(stub.state.batches[0][1].workspace_id, 'ws-shared');

    // 3. Persistent session create + follow-up turn with workspace_id
    const pCreate = await mcp.callTool('dsh_swarm_worker', {
      task: 'persistent turn 1',
      persistent: true,
      permission: 'read-only',
      allow_concurrent_cwd: true,
      workspace_id: 'ws-persist',
    });
    assert.equal(pCreate.isError, false, pCreate.text);
    assert.equal(stub.state.spawns.at(-1)?.workspace_id, 'ws-persist');
    const sid = pCreate.payload.session_id ?? pCreate.payload.sessionId;
    assert.ok(sid);

    const pTurn2 = await mcp.callTool('dsh_swarm_worker', {
      task: 'persistent turn 2',
      session_id: sid,
      permission: 'read-only',
      allow_concurrent_cwd: true,
      workspace_id: 'ws-persist',
    });
    assert.equal(pTurn2.isError, false, pTurn2.text);
    assert.equal(stub.state.turns.at(-1)?.body?.workspace_id, 'ws-persist');

    // 4. Whitespace-only workspace_id is rejected at MCP boundary (single & batch item)
    const blankSingle = await mcp.callTool('dsh_swarm_worker', {
      task: 'blank ws single',
      permission: 'read-only',
      allow_concurrent_cwd: true,
      workspace_id: '   ',
      wait: false,
    });
    assert.equal(blankSingle.isError, true, 'whitespace-only workspace_id must be rejected at MCP boundary');

    const blankBatchItem = await mcp.callTool('dsh_swarm_worker', {
      workspace_id: 'ws-shared',
      permission: 'read-only',
      allow_concurrent_cwd: true,
      tasks: [{ task: 'blank ws item', workspace_id: '  \t ' }],
      wait: false,
    });
    assert.equal(blankBatchItem.isError, true, 'whitespace-only tasks[].workspace_id must be rejected instead of silently clobbering top-level workspace_id');
  } finally {
    await mcp.stop();
    await stub.close();
  }

  // Defensive unit check: buildHubPayload still omits whitespace-only workspace_id
  const blankUnit = buildHubPayload(
    { ...baseItem, merged: { workspace_id: '   ' } },
    { orchestrator: 'test', cfg: { report_dir: '', inline_max_chars: 50000, stall_timeout_sec: 180, on_approval: 'abort', max_steps: null, max_output_tokens: null } },
  );
  assert.equal(Object.hasOwn(blankUnit, 'workspace_id'), false, 'buildHubPayload must omit whitespace-only workspace_id');
});

test('T3/4.3 audit regression: >16 providers truncate summary ids and stay <= 2,200 chars; include_providers+reset never leaks', async () => {
  const manyProviders = Array.from({ length: 30 }, (_, i) => ({
    id: `provider-${String(i).padStart(2, '0')}`,
    name: `Provider ${i}`,
    models: [{ id: `m-${i}`, name: `Model ${i}` }],
  }));
  const stub = await startStubHub({ providers: manyProviders });
  const mcp = await startMcpServer({
    config: { hub_url: stub.url },
    env: { DSHPLUGIN_CREW_HUB: stub.url },
  });
  try {
    const folded = await mcp.callTool('dsh_worker_config', { reset: true, include_providers: false });
    assert.equal(folded.isError, false, folded.text);
    assert.equal(folded.payload.include_providers, undefined);
    assert.equal(folded.payload.available_providers, undefined);
    assert.equal(folded.payload.available_providers_summary?.count, 30);
    assert.equal(folded.payload.available_providers_summary?.ids?.length, 16);
    assert.equal(folded.payload.available_providers_summary?.truncated, true);
    assert.ok(
      folded.text.length <= 2200,
      `folded config with 30 providers must stay <= 2,200 chars, got ${folded.text.length}`,
    );

    const expanded = await mcp.callTool('dsh_worker_config', { include_providers: true });
    assert.equal(expanded.payload.available_providers?.length, 30);
    assert.equal(expanded.payload.available_providers_summary, undefined);
  } finally {
    await mcp.stop();
    await stub.close();
  }
});
