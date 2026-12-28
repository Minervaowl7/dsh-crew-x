// v0.8.0 T2 black-box tests:
// - 2.3 workspace/session-stop event releases active persistent sessions (matching sessionId & dshSessionId) and cancels running one-shot jobs
// - 3.1 agent-team.defaultEnabled isolation when ctx.get('agentTeams') exists (0.3 no-op)
// - 3.2(Hub) Workspace v3 optional workspace_id / workspaceId via wsRegistry.get with fallback
// - 3.3 Async session.readEvents() migration with 0.3 snapshotEvents() fallback

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { apply, WorkerRegistry } from '../src/hub/index.mjs';
import * as persistentSessions from '../src/hub/persistent-sessions.mjs';

async function withIsolatedHome(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-t2-home-'));
  const origHome = process.env.HOME;
  const origUserProfile = process.env.USERPROFILE;
  const origManaged = process.env.DSHPLUGIN_CREW_MANAGED_HUB;
  process.env.HOME = dir;
  process.env.USERPROFILE = dir;
  delete process.env.DSHPLUGIN_CREW_MANAGED_HUB;
  try {
    return await fn(dir);
  } finally {
    if (origHome === undefined) delete process.env.HOME; else process.env.HOME = origHome;
    if (origUserProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = origUserProfile;
    if (origManaged === undefined) delete process.env.DSHPLUGIN_CREW_MANAGED_HUB; else process.env.DSHPLUGIN_CREW_MANAGED_HUB = origManaged;
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeFakeAgentHost({
  holdFollowup = false,
  workspaceRegistry,
  agentTeams,
  passAgentToSetup = true,
  resumeSession,
  onFollowup,
} = {}) {
  const listenersByEvent = new Map();
  const routes = new Map();
  const createdHandles = [];
  const warnings = [];
  const noopShard = { writer: 'test-t2', publish() {}, dispose() {} };

  const webServer = {
    register(spec) {
      routes.set(spec.path, spec.handler);
      return () => routes.delete(spec.path);
    },
  };

  const services = new Map();
  if (workspaceRegistry !== undefined) services.set('workspaceRegistry', workspaceRegistry);
  if (agentTeams !== undefined) services.set('agentTeams', agentTeams);

  const makeHandle = (sessionId, meta, setup) => {
    const agentListeners = new Map();
    const appendedEvents = [];
    let disposed = 0;
    let cancelledWith = [];
    let releaseIdle = null;
    let idlePromise = Promise.resolve();

    const agentCtx = {
      on(ev, fn) {
        const list = agentListeners.get(ev) ?? [];
        list.push(fn);
        agentListeners.set(ev, list);
        return () => {
          const cur = agentListeners.get(ev) ?? [];
          const idx = cur.indexOf(fn);
          if (idx >= 0) cur.splice(idx, 1);
        };
      },
      get(key) {
        if (key === 'agent') return agent;
        return undefined;
      },
    };

    const emit = (ev, ...args) => {
      for (const fn of agentListeners.get(ev) ?? []) {
        try { fn(...args); } catch {}
      }
    };

    const session = {
      id: sessionId,
      header: { cwd: meta?.cwd, agentPreset: meta?.agentPreset },
      appendedEvents,
      async append(type, data) {
        appendedEvents.push({ type, data });
      },
      async readEvents() {
        return [...appendedEvents];
      },
      snapshotEvents() {
        return [...appendedEvents];
      },
    };

    const agent = {
      session,
      model: {
        current: () => ({ provider: 'deepseek-official', model: 'deepseek-chat', reasoningEffort: 'high' }),
        async select() {},
      },
      whenIdle: () => idlePromise,
      cancel(cause) {
        cancelledWith.push(cause);
        if (releaseIdle) {
          const done = releaseIdle;
          releaseIdle = null;
          done();
        }
      },
      followup(msg) {
        if (holdFollowup) {
          idlePromise = new Promise((resolve) => { releaseIdle = resolve; });
          if (onFollowup) void onFollowup({ sessionId, msg, emit, agent, release: () => agent.cancel({ kind: 'user' }) });
          return;
        }
        idlePromise = (async () => {
          if (onFollowup) {
            await onFollowup({ sessionId, msg, emit, session, agent });
          } else {
            emit('session/event', session, {
              type: 'assistant/message',
              data: { content: [{ type: 'text', text: 'CHANGED:\n- none\nVERIFIED:\n- ok\nUNVERIFIED:\n- none' }] },
            });
            emit('session/event', session, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
          }
        })();
      },
    };

    const handle = {
      sessionId,
      agent,
      appendedEvents,
      get disposed() { return disposed; },
      get cancelledWith() { return cancelledWith; },
      release() {
        if (releaseIdle) {
          const done = releaseIdle;
          releaseIdle = null;
          done();
        }
      },
      async dispose() {
        disposed += 1;
        if (releaseIdle) {
          const done = releaseIdle;
          releaseIdle = null;
          done();
        }
      },
    };

    return { handle, runSetup: () => setup?.(agentCtx, passAgentToSetup ? agent : undefined) };
  };

  const ctx = {
    agents: {
      async create({ sessionId, meta, setup }) {
        const built = makeHandle(sessionId, meta, setup);
        await built.runSetup();
        createdHandles.push(built.handle);
        return built.handle;
      },
      async resume({ resumeSessionId, setup }) {
        if (!resumeSession) throw new Error('no resumeSession configured');
        const built = makeHandle(resumeSessionId, resumeSession.header, setup);
        built.handle.agent.session = resumeSession;
        await built.runSetup();
        createdHandles.push(built.handle);
        return built.handle;
      },
    },
    sessions: { async flush() {} },
    agentDefaultModel: {},
    tools: { register: () => () => {} },
    llm: {
      registerAdapter: () => () => {},
      async listModels() { return []; },
      async resolveModelInfo() { return { inputModalities: ['text'] }; },
    },
    attachments: { async readImage() { throw new Error('unused'); } },
    get: (name) => services.get(name),
    inject(_deps, cb) { return cb({ webServer }); },
    effect: (fn) => fn(),
    on(event, fn) {
      const list = listenersByEvent.get(event) ?? [];
      list.push(fn);
      listenersByEvent.set(event, list);
      return () => {
        const cur = listenersByEvent.get(event) ?? [];
        const idx = cur.indexOf(fn);
        if (idx >= 0) cur.splice(idx, 1);
      };
    },
    logger: {
      info() {},
      warn(msg) { warnings.push(String(msg)); },
    },
  };

  async function emitHostEvent(event, payload) {
    const list = [...(listenersByEvent.get(event) ?? [])];
    for (const fn of list) await fn(payload);
  }

  async function callRoute(path, method, body) {
    const handler = routes.get(path) ?? [...routes.entries()].find(([k]) => path.startsWith(k))?.[1];
    assert.ok(handler, `missing route for ${path}`);
    const req = Object.assign(new EventEmitter(), {
      method,
      url: path,
      headers: { host: '127.0.0.1:3080', 'content-type': 'application/json' },
      socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() {
        if (body !== undefined) yield Buffer.from(JSON.stringify(body));
      },
    });
    let status = 0;
    let raw = '';
    const res = {
      writeHead(s) { status = s; },
      end(chunk) { raw = String(chunk ?? ''); },
    };
    await handler(req, res);
    return { status, json: JSON.parse(raw) };
  }

  return { ctx, noopShard, createdHandles, warnings, listenersByEvent, emitHostEvent, callRoute };
}

// ---------- 2.3 workspace/session-stop ----------

test('T2/2.3: apply(ctx) subscribes to workspace/session-stop, closes matching persistent sessions (sessionId & dshSessionId), cancels running one-shot jobs, ignores non-matching IDs, and unsubscribes on dispose', async () => {
  await withIsolatedHome(async (homeDir) => {
    let holdFlag = false;
    const host = makeFakeAgentHost({
      holdFollowup: false,
      onFollowup: async ({ emit, session, agent }) => {
        if (holdFlag) {
          await new Promise((resolve) => {
            const origCancel = agent.cancel;
            agent.cancel = (cause) => { origCancel.call(agent, cause); resolve(); };
          });
          return;
        }
        emit('session/event', session, { type: 'assistant/message', data: { content: [{ type: 'text', text: 'VERDICT: PASS\nFINDINGS:\n- none' }] } });
        emit('session/event', session, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
      },
    });

    const dispose = await apply(host.ctx);
    try {
      assert.equal(
        (host.listenersByEvent.get('workspace/session-stop') ?? []).length,
        1,
        'apply(ctx) must register one workspace/session-stop listener',
      );

      // 1. Spawn an idle persistent session
      const rIdle = await host.callRoute('/_dsh/dsh-crew/jobs', 'POST', {
        task: 'idle persistent',
        cwd: homeDir,
        permission: 'read-only',
        persistent: true,
      });
      assert.equal(rIdle.status, 200);
      const idleSessionId = rIdle.json.job.sessionId;
      // Wait for turn 1 to settle to idle
      await host.callRoute(`/_dsh/dsh-crew/jobs/${encodeURIComponent(rIdle.json.job.id)}?wait=5`, 'GET');

      // 2. Spawn a second persistent session that stays live
      const rKeep = await host.callRoute('/_dsh/dsh-crew/jobs', 'POST', {
        task: 'keep persistent',
        cwd: homeDir,
        permission: 'read-only',
        persistent: true,
      });
      assert.equal(rKeep.status, 200);
      const keepSessionId = rKeep.json.job.sessionId;
      await host.callRoute(`/_dsh/dsh-crew/jobs/${encodeURIComponent(rKeep.json.job.id)}?wait=5`, 'GET');

      // 3. Spawn a running one-shot job
      holdFlag = true;
      const rOneShot = await host.callRoute('/_dsh/dsh-crew/jobs', 'POST', {
        task: 'running one-shot',
        cwd: homeDir,
        permission: 'read-only',
      });
      assert.equal(rOneShot.status, 200);
      const oneShotJobId = rOneShot.json.job.id;
      const oneShotSessionId = rOneShot.json.job.sessionId;
      // Give async spawnOneShot a tick to attach handle
      await new Promise((r) => setTimeout(r, 25));

      // Non-matching sessionIds -> zero side effects
      await host.emitHostEvent('workspace/session-stop', { sessionIds: ['session-unrelated-xyz'] });
      let sessList = await host.callRoute('/_dsh/dsh-crew/sessions', 'GET');
      assert.equal(sessList.json.sessions.length, 2, 'non-matching session-stop must not close persistent sessions');
      let osStatus = await host.callRoute(`/_dsh/dsh-crew/jobs/${encodeURIComponent(oneShotJobId)}`, 'GET');
      assert.equal(osStatus.json.job.status, 'running', 'non-matching session-stop must not cancel running one-shot');

      // Match idle persistent session by sessionId AND running one-shot by job.sessionId
      await host.emitHostEvent('workspace/session-stop', { sessionIds: [idleSessionId, oneShotSessionId] });

      sessList = await host.callRoute('/_dsh/dsh-crew/sessions', 'GET');
      assert.deepEqual(
        sessList.json.sessions.map((s) => s.session_id),
        [keepSessionId],
        'matching persistent session must be closed while unrelated session survives',
      );
      const closedHandle = host.createdHandles.find((h) => h.sessionId === idleSessionId);
      assert.equal(closedHandle?.disposed, 1, 'closed persistent session handle must be disposed');

      // Closed persistent session must be tombstoned (409 SESSION_CLOSED)
      const rAfterClose = await host.callRoute(`/_dsh/dsh-crew/sessions/${encodeURIComponent(idleSessionId)}/turns`, 'POST', {
        task: 'should fail closed',
        cwd: homeDir,
      });
      assert.equal(rAfterClose.status, 409);
      assert.equal(rAfterClose.json.code, 'SESSION_CLOSED');

      osStatus = await host.callRoute(`/_dsh/dsh-crew/jobs/${encodeURIComponent(oneShotJobId)}`, 'GET');
      assert.equal(osStatus.json.job.status, 'cancelled', 'matching running one-shot must be cancelled');
      const oneShotHandle = host.createdHandles.find((h) => h.sessionId === oneShotSessionId);
      assert.equal(oneShotHandle?.disposed, 1, 'cancelled one-shot handle must be disposed');
    } finally {
      await dispose();
    }
    assert.equal(
      (host.listenersByEvent.get('workspace/session-stop') ?? []).length,
      0,
      'dispose() must remove workspace/session-stop listener',
    );
  });
});

test('T2/2.3: workspace/session-stop also matches degraded persistent sessions by dshSessionId (-wt)', async () => {
  await withIsolatedHome(async (homeDir) => {
    const host = makeFakeAgentHost();
    const registry = new WorkerRegistry(host.ctx, host.noopShard, {
      reaperIntervalMs: 0,
      offloadReports: false,
      closedSessionsFile: join(homeDir, 'closed.json'),
    });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    const job = await registry.spawnPersistentSession({
      task: 'start persistent',
      cwd: homeDir,
      permission: 'read-only',
    });
    await job.promise;

    const rec = registry.persistentSessions.get(job.sessionId);
    assert.ok(rec);
    // Simulate a worktree-degraded persistent session where dshSessionId differs from sessionId
    rec.dshSessionId = `${rec.sessionId}-wt`;
    const handle = rec.handle;

    assert.equal(typeof registry.handleWorkspaceSessionStop, 'function');
    await registry.handleWorkspaceSessionStop([rec.dshSessionId]);

    assert.equal(registry.persistentSessions.has(rec.sessionId), false, 'degraded session must be closed when matched via dshSessionId');
    assert.equal(handle.disposed, 1);
    assert.equal(registry.closedSessions.has(rec.sessionId), true);
  });
});

// ---------- 3.1 agent-team.defaultEnabled isolation ----------

test('T2/3.1: isolates agent-team.defaultEnabled via setup team/mode append and post-create fallback, while staying no-op on DSH 0.3', async () => {
  await withIsolatedHome(async (homeDir) => {
    // Case A: agentTeams present + setup receives agent -> appends team/mode { enabled: false } in setup
    {
      const setEnabledCalls = [];
      const agentTeams = {
        isEnabled: () => false,
        async setEnabled(agent, enabled) { setEnabledCalls.push({ agent, enabled }); },
      };
      const host = makeFakeAgentHost({ agentTeams, passAgentToSetup: true });
      const registry = new WorkerRegistry(host.ctx, host.noopShard, { reaperIntervalMs: 0, offloadReports: false, closedSessionsFile: null });
      registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

      const osJob = await registry.spawnOneShot({ task: 'one-shot team check', cwd: homeDir, permission: 'read-only' });
      await osJob.promise;
      assert.equal(osJob.status, 'done');
      assert.ok(
        host.createdHandles[0].appendedEvents.some((e) => e.type === 'team/mode' && e.data?.enabled === false),
        'one-shot must append team/mode { enabled: false } when agentTeams service exists',
      );

      const psJob = await registry.spawnPersistentSession({ task: 'persistent team check', cwd: homeDir, permission: 'read-only' });
      await psJob.promise;
      assert.equal(psJob.status, 'done');
      assert.ok(
        host.createdHandles[1].appendedEvents.some((e) => e.type === 'team/mode' && e.data?.enabled === false),
        'persistent session must append team/mode { enabled: false } when agentTeams service exists',
      );
      await registry.dispose();
    }

    // Case B: setup does NOT receive agent & agentTeams.isEnabled(agent) === true -> post-create setEnabled(agent, false) fallback
    {
      const setEnabledCalls = [];
      const agentTeams = {
        isEnabled: () => true,
        async setEnabled(agent, enabled) { setEnabledCalls.push({ id: agent.session.id, enabled }); },
      };
      const host = makeFakeAgentHost({ agentTeams, passAgentToSetup: false });
      const registry = new WorkerRegistry(host.ctx, host.noopShard, { reaperIntervalMs: 0, offloadReports: false, closedSessionsFile: null });
      registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

      const osJob = await registry.spawnOneShot({ task: 'fallback one-shot', cwd: homeDir, permission: 'read-only' });
      await osJob.promise;
      assert.equal(osJob.status, 'done');
      assert.equal(setEnabledCalls.length, 1);
      assert.equal(setEnabledCalls[0].enabled, false);

      const psJob = await registry.spawnPersistentSession({ task: 'fallback persistent', cwd: homeDir, permission: 'read-only' });
      await psJob.promise;
      assert.equal(psJob.status, 'done');
      assert.equal(setEnabledCalls.length, 2);
      assert.equal(setEnabledCalls[1].enabled, false);
      await registry.dispose();
    }

    // Case C: agentTeams.setEnabled throws -> warns without failing dispatch
    {
      const agentTeams = {
        isEnabled: () => true,
        async setEnabled() { throw new Error('team-service-boom'); },
      };
      const host = makeFakeAgentHost({ agentTeams, passAgentToSetup: false });
      const registry = new WorkerRegistry(host.ctx, host.noopShard, { reaperIntervalMs: 0, offloadReports: false, closedSessionsFile: null });
      registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

      const job = await registry.spawnOneShot({ task: 'warn not throw', cwd: homeDir, permission: 'read-only' });
      await job.promise;
      assert.equal(job.status, 'done', 'agentTeams failure must degrade to warn without breaking dispatch');
      assert.ok(host.warnings.some((w) => /team-service-boom|agentTeams/i.test(w)));
    }

    // Case D: DSH 0.3 (no agentTeams service) -> zero team/mode events
    {
      const host = makeFakeAgentHost({ agentTeams: undefined, passAgentToSetup: true });
      const registry = new WorkerRegistry(host.ctx, host.noopShard, { reaperIntervalMs: 0, offloadReports: false, closedSessionsFile: null });
      registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

      const job = await registry.spawnOneShot({ task: 'dsh 0.3 compat', cwd: homeDir, permission: 'read-only' });
      await job.promise;
      assert.equal(job.status, 'done');
      assert.equal(
        host.createdHandles[0].appendedEvents.some((e) => e.type === 'team/mode'),
        false,
        'must not append team/mode on DSH 0.3 when agentTeams service is absent',
      );
    }
  });
});

// ---------- 3.2(Hub) Workspace v3 optional workspace_id / workspaceId ----------

test('T2/3.2(Hub): one-shot and persistent sessions honor optional workspace_id / workspaceId via wsRegistry.get with warn+fallback on miss', async () => {
  await withIsolatedHome(async (homeDir) => {
    const calls = { get: [], resolveByPath: [], create: [], attach: [] };
    const wsById = new Map([
      ['ws-second', { id: 'ws-second', async attachSession(sid) { calls.attach.push({ ws: 'ws-second', sid }); } }],
      ['ws-persist', { id: 'ws-persist', async attachSession(sid) { calls.attach.push({ ws: 'ws-persist', sid }); } }],
    ]);
    const defaultWs = { id: 'ws-default', async attachSession(sid) { calls.attach.push({ ws: 'ws-default', sid }); } };

    const workspaceRegistry = {
      async get(id) {
        calls.get.push(id);
        return wsById.get(id);
      },
      async resolveByPath(cwd) {
        calls.resolveByPath.push(cwd);
        return defaultWs;
      },
      async create(cwd) {
        calls.create.push(cwd);
        return defaultWs;
      },
    };

    const host = makeFakeAgentHost({ workspaceRegistry });
    const registry = new WorkerRegistry(host.ctx, host.noopShard, { reaperIntervalMs: 0, offloadReports: false, closedSessionsFile: null });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    // 1. One-shot with explicit workspace_id -> uses get('ws-second'), skips resolveByPath
    const j1 = await registry.spawnOneShot({
      task: 'one-shot explicit ws',
      cwd: homeDir,
      permission: 'read-only',
      workspace_id: 'ws-second',
    });
    await j1.promise;
    assert.deepEqual(calls.get, ['ws-second']);
    assert.equal(calls.resolveByPath.length, 0, 'explicit workspace_id hit must not call resolveByPath');
    assert.deepEqual(calls.attach.at(-1), { ws: 'ws-second', sid: j1.sessionId });

    // 2. Persistent session with workspaceId -> Turn 1 and Turn 2 (omitting workspaceId) both attach to ws-persist
    const p1 = await registry.spawnPersistentSession({
      task: 'turn 1',
      cwd: homeDir,
      permission: 'read-only',
      workspaceId: 'ws-persist',
    });
    await p1.promise;
    assert.deepEqual(calls.attach.at(-1), { ws: 'ws-persist', sid: p1.sessionId });

    const p2 = await registry.spawnPersistentTurn({
      sessionId: p1.sessionId,
      task: 'turn 2',
      cwd: homeDir,
      permission: 'read-only',
    });
    await p2.promise;
    assert.deepEqual(calls.attach.at(-1), { ws: 'ws-persist', sid: p1.sessionId });
    assert.equal(calls.resolveByPath.length, 0);

    // 3. Unknown workspace_id -> warns and falls back to resolveByPath(cwd)
    const jMiss = await registry.spawnOneShot({
      task: 'missing ws id',
      cwd: homeDir,
      permission: 'read-only',
      workspace_id: 'ws-does-not-exist',
    });
    await jMiss.promise;
    assert.equal(calls.resolveByPath.length, 1, 'missing workspace_id must fall back to resolveByPath');
    assert.deepEqual(calls.attach.at(-1), { ws: 'ws-default', sid: jMiss.sessionId });
    assert.ok(host.warnings.some((w) => w.includes('ws-does-not-exist')), 'missing workspace_id must log a warning');

    await registry.dispose();
  });
});

// ---------- 3.3 Async session.readEvents() migration ----------

test('T2/3.3: readSessionEvents, syncApprovalPolicy, and recoverPersistentSessionOnce prefer async session.readEvents() while keeping sync exports for 0.3 compat', async () => {
  assert.equal(typeof persistentSessions.readSessionEvents, 'function', 'must export async readSessionEvents');
  assert.equal(typeof persistentSessions.snapshotEvents, 'function', 'must retain sync snapshotEvents export');
  assert.equal(typeof persistentSessions.resolvePersistedSessionPreset, 'function', 'must retain sync resolvePersistedSessionPreset');
  assert.equal(typeof persistentSessions.resolvePersistedApprovalPolicy, 'function', 'must retain sync resolvePersistedApprovalPolicy');

  // 1. DSH 0.4 session exposing ONLY async readEvents() (snapshotEvents throws if touched)
  const storedEvents = [
    { type: 'agent-preset/selected', data: { agentPreset: 'ptc' } },
    { type: 'approval/policy', data: { policy: 'never' } },
    { type: 'turn/end', data: {} },
    { type: 'turn/end', data: {} },
  ];
  let readEventsCalls = 0;
  const appends = [];
  const dsh04Session = {
    header: { cwd: '', agentPreset: 'standard' },
    async readEvents() {
      readEventsCalls += 1;
      return [...storedEvents];
    },
    snapshotEvents() {
      throw new Error('deprecated snapshotEvents() must not be called when readEvents() exists');
    },
    async append(type, data) {
      appends.push({ type, data });
      storedEvents.push({ type, data });
    },
  };

  const events = await persistentSessions.readSessionEvents(dsh04Session);
  assert.equal(events.length, 4);
  assert.equal(readEventsCalls, 1);

  // syncApprovalPolicy reads async 'never' -> idempotent for 'deny' (0 appends), writes 'ask' for 'abort'
  await persistentSessions.syncApprovalPolicy(dsh04Session, 'deny');
  assert.equal(appends.length, 0, 'must see persisted policy="never" via readEvents() and skip redundant append');
  await persistentSessions.syncApprovalPolicy(dsh04Session, 'abort');
  assert.deepEqual(appends, [{ type: 'approval/policy', data: { policy: 'ask' } }]);

  // 2. DSH 0.3 session exposing ONLY sync snapshotEvents()
  const dsh03Session = {
    snapshotEvents: () => [{ type: 'approval/policy', data: { policy: 'ask' } }],
  };
  const ev03 = await persistentSessions.readSessionEvents(dsh03Session);
  assert.equal(ev03.length, 1);
  assert.equal(ev03[0].data.policy, 'ask');

  // 3. recoverPersistentSessionOnce on a DSH 0.4 readEvents()-only session resolves preset and turn count without calling snapshotEvents()
  await withIsolatedHome(async (homeDir) => {
    dsh04Session.header.cwd = homeDir;
    const host = makeFakeAgentHost({ resumeSession: dsh04Session });
    const registry = new WorkerRegistry(host.ctx, host.noopShard, { reaperIntervalMs: 0, offloadReports: false, closedSessionsFile: null });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    const rec = await registry.recoverPersistentSessionOnce('session-v04-resume', { cwd: homeDir });
    assert.equal(rec.preset, 'ptc', 'must resolve persisted preset from async readEvents()');
    assert.equal(rec.turns, 2, 'must count settled turns from async readEvents()');
    await registry.dispose();
  });
});


// ---------- T2 audit regression tests ----------

test('T2-audit: workspace/session-stop handles real DSH 0.4 singular { sessionId } payload', async () => {
  await withIsolatedHome(async (homeDir) => {
    const host = makeFakeAgentHost();
    const dispose = await apply(host.ctx);
    try {
      const rPers = await host.callRoute('/_dsh/dsh-crew/jobs', 'POST', {
        task: 'persistent singular stop',
        cwd: homeDir,
        permission: 'read-only',
        persistent: true,
      });
      assert.equal(rPers.status, 200);
      const sessionId = rPers.json.job.sessionId;
      await host.callRoute(`/_dsh/dsh-crew/jobs/${encodeURIComponent(rPers.json.job.id)}?wait=5`, 'GET');

      // Real DSH 0.4 emits { sessionId } (singular), not { sessionIds: [...] }
      await host.emitHostEvent('workspace/session-stop', { sessionId });

      const sessList = await host.callRoute('/_dsh/dsh-crew/sessions', 'GET');
      assert.equal(sessList.json.sessions.length, 0, 'singular { sessionId } payload must close matching persistent session');
      const handle = host.createdHandles.find((h) => h.sessionId === sessionId);
      assert.equal(handle?.disposed, 1);
    } finally {
      await dispose();
    }
  });
});

test('T2-audit: workspace/session-stop during in-flight recoverPersistentSession tombstones and disposes handle instead of reviving', async () => {
  await withIsolatedHome(async (homeDir) => {
    let releaseResume;
    const resumeGate = new Promise((resolve) => { releaseResume = resolve; });
    const resumeSession = {
      header: { cwd: homeDir, agentPreset: 'standard' },
      async readEvents() {
        return [{ type: 'turn/end', data: {} }];
      },
    };
    const host = makeFakeAgentHost({ resumeSession });
    const origResume = host.ctx.agents.resume;
    host.ctx.agents.resume = async (opts) => {
      await resumeGate;
      return origResume(opts);
    };

    const registry = new WorkerRegistry(host.ctx, host.noopShard, {
      reaperIntervalMs: 0,
      offloadReports: false,
      closedSessionsFile: null,
    });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    const resumePromise = registry.recoverPersistentSession('session-in-flight-stop', { cwd: homeDir });
    // Emit stop while agents.resume is still pending (record is in resumeInFlight, not persistentSessions)
    await registry.handleWorkspaceSessionStop({ sessionId: 'session-in-flight-stop' });
    releaseResume();

    await assert.rejects(
      resumePromise,
      (err) => err?.code === 'SESSION_CLOSED',
      'resume interrupted by workspace/session-stop must fail with SESSION_CLOSED',
    );
    assert.equal(registry.persistentSessions.has('session-in-flight-stop'), false);
    assert.equal(registry.closedSessions.has('session-in-flight-stop'), true);
    assert.equal(host.createdHandles[0]?.disposed, 1, 'late resumed handle must be disposed');
  });
});

test('T2-audit: workspace/session-stop skips persistent session already in closing state (preserves Seam B visibility)', async () => {
  await withIsolatedHome(async (homeDir) => {
    const host = makeFakeAgentHost();
    const registry = new WorkerRegistry(host.ctx, host.noopShard, {
      reaperIntervalMs: 0,
      offloadReports: false,
      closedSessionsFile: null,
    });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    const job = await registry.spawnPersistentSession({
      task: 'closing visibility test',
      cwd: homeDir,
      permission: 'read-only',
    });
    await job.promise;

    const rec = registry.persistentSessions.get(job.sessionId);
    let releaseDispose;
    const origDispose = rec.handle.dispose.bind(rec.handle);
    rec.handle.dispose = () => new Promise((resolve) => {
      releaseDispose = () => { void origDispose(); resolve(); };
    });

    const firstClose = registry.closePersistentSession(job.sessionId, { reason: 'manual' });
    assert.equal(rec.status, 'closing');

    // Second stop while first close is still disposing handle must NOT delete rec prematurely
    await registry.handleWorkspaceSessionStop({ sessionId: job.sessionId });
    assert.equal(registry.persistentSessions.get(job.sessionId)?.status, 'closing');

    releaseDispose();
    await firstClose;
    assert.equal(registry.persistentSessions.has(job.sessionId), false);
  });
});

test('T2-audit: recoverPersistentSessionOnce disposes handle when post-resume readEvents() rejects', async () => {
  await withIsolatedHome(async (homeDir) => {
    let calls = 0;
    const flakySession = {
      header: { cwd: homeDir, agentPreset: 'standard' },
      async readEvents() {
        calls += 1;
        if (calls === 1) return []; // succeeds inside setup
        throw new Error('disk-read-boom'); // fails post-resume
      },
    };
    const host = makeFakeAgentHost({ resumeSession: flakySession });
    const registry = new WorkerRegistry(host.ctx, host.noopShard, {
      reaperIntervalMs: 0,
      offloadReports: false,
      closedSessionsFile: null,
    });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    await assert.rejects(
      registry.recoverPersistentSessionOnce('session-read-fail', { cwd: homeDir }),
      (err) => err?.code === 'SESSION_RESUME_FAILED',
    );
    assert.equal(registry.persistentSessions.has('session-read-fail'), false);
    assert.equal(host.createdHandles[0]?.disposed, 1, 'live handle must be disposed when post-resume readEvents() fails');
  });
});

test('T2-audit: attachWorkspaceSession falls back to resolveByPath(cwd) when wsRegistry.get throws or explicit ws.attachSession rejects', async () => {
  await withIsolatedHome(async (homeDir) => {
    const calls = { resolveByPath: [], attach: [] };
    const fallbackWs = { id: 'ws-fallback', async attachSession(sid) { calls.attach.push({ ws: 'ws-fallback', sid }); } };
    const strictWs = {
      id: 'ws-strict',
      async attachSession() { throw new Error('session cwd mismatch'); },
    };

    const workspaceRegistry = {
      async get(id) {
        if (id === 'ws-throws') throw new Error('get-exploded');
        if (id === 'ws-strict') return strictWs;
        return null;
      },
      async resolveByPath(cwd) {
        calls.resolveByPath.push(cwd);
        return fallbackWs;
      },
      async create() {
        return fallbackWs;
      },
    };

    const host = makeFakeAgentHost({ workspaceRegistry });
    const registry = new WorkerRegistry(host.ctx, host.noopShard, {
      reaperIntervalMs: 0,
      offloadReports: false,
      closedSessionsFile: null,
    });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    const j1 = await registry.spawnOneShot({
      task: 'ws get throws',
      cwd: homeDir,
      permission: 'read-only',
      workspace_id: 'ws-throws',
    });
    await j1.promise;
    assert.deepEqual(calls.attach.at(-1), { ws: 'ws-fallback', sid: j1.sessionId });

    const j2 = await registry.spawnOneShot({
      task: 'ws attachSession rejects',
      cwd: homeDir,
      permission: 'read-only',
      workspace_id: 'ws-strict',
    });
    await j2.promise;
    assert.deepEqual(calls.attach.at(-1), { ws: 'ws-fallback', sid: j2.sessionId });
    assert.equal(calls.resolveByPath.length, 2);
  });
});

test('T6-e2e-fix: workspace/session-stop registers with { prepend: true } and cancels one-shot jobs in parallel with slow persistent closes', async () => {
  await withIsolatedHome(async (homeDir) => {
    const host = makeFakeAgentHost({ holdFollowup: true });
    let stopOpts = null;
    const origOn = host.ctx.on.bind(host.ctx);
    host.ctx.on = (event, fn, opts) => {
      if (event === 'workspace/session-stop') stopOpts = opts;
      return origOn(event, fn, opts);
    };

    const dispose = await apply(host.ctx);
    try {
      assert.deepEqual(stopOpts, { prepend: true }, 'workspace/session-stop must register with { prepend: true }');

      const rPers = await host.callRoute('/_dsh/dsh-crew/jobs', 'POST', {
        task: 'slow-dispose persistent',
        cwd: homeDir,
        permission: 'read-only',
        persistent: true,
      });
      const rOne = await host.callRoute('/_dsh/dsh-crew/jobs', 'POST', {
        task: 'concurrent one-shot',
        cwd: homeDir,
        permission: 'read-only',
      });
      assert.equal(rPers.status, 200);
      assert.equal(rOne.status, 200);
      const pSid = rPers.json.job.sessionId;
      const oSid = rOne.json.job.sessionId;

      // Delay persistent handle dispose and assert one-shot cancel STILL starts before persistent dispose finishes.
      let releasePersDispose;
      const persHandle = host.createdHandles.find((h) => h.sessionId === pSid);
      const oneHandle = host.createdHandles.find((h) => h.sessionId === oSid);
      assert.ok(persHandle && oneHandle);
      const origPersDispose = persHandle.dispose.bind(persHandle);
      persHandle.dispose = () => new Promise((resolve) => {
        releasePersDispose = () => { void origPersDispose(); resolve(); };
      });

      const stopPromise = host.emitHostEvent('workspace/session-stop', { sessionIds: [pSid, oSid] });
      // Wait a microtask: one-shot cancel must already have fired while persistent dispose is still pending!
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(oneHandle.disposed, 1, 'one-shot handle must be cancelled/disposed in parallel, not blocked by persistent dispose');
      assert.equal(persHandle.disposed, 0, 'persistent dispose gate still held');

      releasePersDispose();
      await stopPromise;
      assert.equal(persHandle.disposed, 1);
      const oView = await host.callRoute(`/_dsh/dsh-crew/jobs/${encodeURIComponent(rOne.json.job.id)}`, 'GET');
      assert.equal(oView.json.job.status, 'cancelled');
    } finally {
      await dispose();
    }
  });
});

test('T6-e2e-fix: workspace/session-stop awaits unsettled one-shot job already mid-flush/dispose before returning', async () => {
  await withIsolatedHome(async (homeDir) => {
    const host = makeFakeAgentHost();
    let releaseFlush;
    const flushStarted = new Promise((resolve) => {
      host.ctx.sessions.flush = () => new Promise((resFlush) => {
        resolve();
        releaseFlush = resFlush;
      });
    });

    const registry = new WorkerRegistry(host.ctx, host.noopShard, {
      reaperIntervalMs: 0,
      offloadReports: false,
      closedSessionsFile: null,
    });
    registry.getConfig = () => ({ default_tier: 'flash', default_effort: 'high' });

    const job = await registry.spawnOneShot({
      task: 'mid-flush one-shot',
      cwd: homeDir,
      permission: 'read-only',
    });
    await flushStarted;
    // Job exited whenIdle() and set status='done', but is still mid-flush (settled === false, handle still open!)
    assert.equal(job.settled, false);
    assert.equal(host.createdHandles[0]?.disposed, 0);

    let stopFinished = false;
    const stopPromise = registry.handleWorkspaceSessionStop({ sessionIds: [job.sessionId] }).then(() => {
      stopFinished = true;
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(stopFinished, false, 'workspace/session-stop must wait for unsettled mid-flush one-shot disposal');

    releaseFlush();
    await stopPromise;
    assert.equal(stopFinished, true);
    assert.equal(job.settled, true);
    assert.equal(host.createdHandles[0]?.disposed, 1, 'one-shot handle must be disposed before workspace/session-stop resolves');
  });
});
