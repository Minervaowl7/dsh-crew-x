// Opt-in persistent DSH sessions on the Hub (batch 2).
//
// A persistent session is ONE reusable DSH agent/session that several turns
// run on, so a forwarded subagent keeps its conversation instead of paying for
// a cold context on every dispatch. These tests drive the pool through a fake
// `ctx` — the same fake-agent harness style as tests/worker-permission.test.mjs
// — so a bad turn cannot reach a real DSH profile or the user's config.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// Isolate HOME / USERPROFILE before importing anything that resolves
// ~/.config/dsh-crew, so a run never touches the real profile.
const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-psess-home-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;

const { WorkerRegistry } = await import('../src/hub/index.mjs');
const psessMod = await import('../src/hub/persistent-sessions.mjs');
const {
  HubRequestError,
  resolvePersistedApprovalPolicy,
  resolvePersistedSessionPreset,
  validateSessionTurnBinding,
  createPersistentSessionRecord,
  summarizePersistentSession,
} = psessMod;

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  rmSync(ISOLATED_HOME, { recursive: true, force: true });
});

// ---------- fake hub context ----------

/**
 * Build a fake `ctx` for WorkerRegistry.
 *
 * `script` may override what a followup does:
 *   - onFollowup({ emit, ask, record, agent }) — defaults to one assistant text
 *     plus a completed turn/end.
 *   - onResume(options) — supplies a persisted session for ctx.agents.resume.
 */
function makeCtx({ onFollowup, onResume } = {}) {
  const log = {
    creates: [], resumes: [], appends: [], followups: [], routes: [],
    flushes: 0, disposes: 0, cancels: [], questions: [], modelSelects: [],
  };
  const askHandlers = new Map();
  const builtAgents = new Map();

  const buildAgent = (options, header = null, events = [], persistedModel = null) => {
    const record = {
      sessionId: options.sessionId,
      cwd: options.meta?.cwd ?? header?.cwd ?? null,
      preset: options.meta?.agentPreset,
      agentOptions: options.agentOptions,
      sandboxModes: [],
      followups: 0,
      cancels: [],
      disposed: 0,
      pending: null,
      route: null,
    };
    const listeners = {};
    // The active model selection, as the runtime's `agent.model.current()` sees
    // it. It starts from a persisted selection when the resumed log carries one
    // (which may differ from the requested agentOptions), else from the
    // `agentOptions` handed to create(). A resumed log may carry a DIFFERENT
    // selection, and the hub must switch it with `agent.model.select()` before
    // the next followup().
    const initialModel = persistedModel ?? options.agentOptions;
    let activeModel = initialModel === undefined ? undefined : { ...initialModel };
    const session = {
      header: header ?? { cwd: record.cwd },
      events,
      async append(type, data) {
        if (type === 'sandbox/mode') record.sandboxModes.push(data?.mode);
        if (Array.isArray(events)) events.push({ type, data });
        log.appends.push({ type, mode: data?.mode, policy: data?.policy, sessionId: options.sessionId });
      },
    };
    const emit = (type, data) => {
      for (const fn of listeners['session/event'] ?? []) fn(session, { type, data });
    };
    const fail = (error) => {
      for (const fn of listeners['agent/error'] ?? []) fn({ error });
    };
    const ask = (questions) => askHandlers.get(options.sessionId)?.({ questions });
    /**
     * What the model would actually be called with for this turn.
     *
     * `dsh-agent-loop` 0.2.2+ fixes the request from `agent.model.current()`
     * during step preparation, before `agent/request` hooks run, and rejects a
     * hook that changes provider/model/reasoningEffort. So the request starts
     * from the ACTIVE selection (`agent.model.current()`), and the hub's
     * `system-prompt/assemble` hook must still populate the prompt variables.
     * An `agent/request` hook (legacy model selection) would be a contract
     * violation and fails the pre-step invariant.
     */
    const resolveRoute = async () => {
      let assembled = { variables: {} };
      for (const fn of listeners['system-prompt/assemble'] ?? []) {
        assembled = await fn({ variables: {} }, undefined, async () => assembled);
      }
      const fixed = agent.model.current();
      let request = fixed === undefined
        ? {}
        : { provider: fixed.provider, model: fixed.model, reasoningEffort: fixed.reasoningEffort };
      for (const fn of listeners['agent/request'] ?? []) {
        request = await fn({}, async () => ({ ...request }));
      }
      return {
        assembled,
        provider: request.provider ?? assembled.variables.provider,
        model: request.model ?? assembled.variables.model,
        ...(request.reasoningEffort === undefined ? {} : { reasoningEffort: request.reasoningEffort }),
      };
    };
    const agent = {
      session,
      id: options.sessionId,
      model: {
        current() { return activeModel === undefined ? undefined : { ...activeModel }; },
        select(sel) {
          log.modelSelects.push({ sessionId: options.sessionId, ...sel });
          activeModel = { ...sel };
        },
      },
      async whenIdle() { await record.pending; },
      followup(message) {
        record.followups += 1;
        log.followups.push({ sessionId: options.sessionId, text: message?.content?.[0]?.text ?? null });
        record.pending = Promise.resolve()
          .then(async () => {
            record.route = await resolveRoute();
            log.routes.push(record.route);
            if (onFollowup) {
              await onFollowup({ emit, fail, ask, record, agent, route: record.route });
              return;
            }
            emit('assistant/message', { message: { content: [{ type: 'text', text: 'ok' }] } });
            emit('turn/end', { reason: { kind: 'completed' } });
          })
          .catch(() => {});
      },
      cancel(cause) {
        record.cancels.push(cause);
        log.cancels.push(cause);
      },
    };
    builtAgents.set(options.sessionId, { record, agent, listeners, session });
    return { record, agent, listeners, session };
  };

  const setupCtx = (built) => ({
    agent: { session: built.session, id: built.record.sessionId },
    on(name, fn) {
      (built.listeners[name] ??= []).push(fn);
      if (name === 'user-questions/request') askHandlers.set(built.record.sessionId, fn);
    },
  });

  const ctx = {
    logger: { warn() {}, info() {} },
    get(name) {
      if (name === 'agentPresets') {
        return { async resolve(id) { return { id: id ?? 'builtin-default' }; }, async mount() {} };
      }
      return undefined;
    },
    sessions: { async flush() { log.flushes += 1; } },
    agents: {
      async create(options) {
        const built = buildAgent(options);
        log.creates.push(built.record);
        await options.setup(setupCtx(built));
        return { agent: built.agent, async dispose() { built.record.disposed += 1; log.disposes += 1; } };
      },
      ...(onResume === undefined ? {} : {
        async resume(options) {
          log.resumes.push({ sessionId: options.resumeSessionId });
          return onResume({ options, log, buildAgent, setupCtx });
        },
      }),
    },
  };
  return { ctx, log, agents: builtAgents };
}

/** A registry whose reaper timer is off, so `reapIdleSessions(now)` drives it. */
function makeRegistry(fake, { config = {} } = {}) {
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({
    preset_flash: 'flash-preset', preset_pro: 'pro-preset',
    flash_model: 'flash-model', pro_model: 'pro-model',
    ...config,
  });
  return registry;
}

/** The {provider, model, reasoningEffort} a resolved route reports. */
function routeOf(route) {
  return {
    ...(route?.provider === undefined ? {} : { provider: route.provider }),
    ...(route?.model === undefined ? {} : { model: route.model }),
    ...(route?.reasoningEffort === undefined ? {} : { reasoningEffort: route.reasoningEffort }),
  };
}

// ---------- 1. pure helpers ----------

test('resolvePersistedSessionPreset reads the newest logged selection, then the header', () => {
  assert.equal(resolvePersistedSessionPreset({
    header: { agentPreset: 'header-one' },
    events: [
      { type: 'agent-preset/selected', data: { agentPreset: 'first' } },
      { type: 'turn/end', data: { reason: { kind: 'completed' } } },
      { type: 'agent-preset/selected', data: { agentPreset: 'second' } },
    ],
  }), 'second', 'the last selection wins, not the first');
  assert.equal(resolvePersistedSessionPreset({ header: { agentPreset: 'header-one' }, events: [] }), 'header-one');
  assert.equal(resolvePersistedSessionPreset({ header: {}, events: [] }), null);
  // Defensive: a backend may hand back a half-shaped log.
  assert.equal(resolvePersistedSessionPreset({ events: 'nope', header: { agentPreset: 'h' } }), 'h');
  assert.equal(resolvePersistedSessionPreset({ events: [null, {}, { type: 'agent-preset/selected' }] }), null);
  assert.equal(resolvePersistedSessionPreset(undefined), null);
  // A `presetId` payload is accepted too.
  assert.equal(resolvePersistedSessionPreset({
    header: {}, events: [{ type: 'agent-preset/selected', data: { presetId: 'p-1' } }],
  }), 'p-1');
});

test('an empty newest agent-preset/selected payload stops resolution and never falls back', () => {
  // Issue #11.1: the newest selection with NO usable id is an explicit empty
  // selection, not a missing record. Falling back would silently resurrect a
  // preset the user already cleared.
  const events = [
    { type: 'agent-preset/selected', data: { agentPreset: 'first' } },
    { type: 'turn/end', data: { reason: { kind: 'completed' } } },
    { type: 'agent-preset/selected', data: {} },
  ];
  assert.equal(resolvePersistedSessionPreset({ events }), null,
    'must not fall back to the older "first" selection');
  assert.equal(
    resolvePersistedSessionPreset({ header: { agentPreset: 'header-one' }, events }),
    null,
    'must not fall back to header.agentPreset either',
  );
  // A newest selection event with no payload at all stops the same way.
  assert.equal(resolvePersistedSessionPreset({
    header: { agentPreset: 'header-one' },
    events: [
      { type: 'agent-preset/selected', data: { agentPreset: 'first' } },
      { type: 'agent-preset/selected' },
    ],
  }), null);
  // Null, non-object, or blank-string payloads also stop without falling back.
  for (const data of [null, 'x', [], { agentPreset: '   ' }, { agentPreset: '', id: '' }]) {
    assert.equal(
      resolvePersistedSessionPreset({
        header: { agentPreset: 'header-one' },
        events: [
          { type: 'agent-preset/selected', data: { agentPreset: 'first' } },
          { type: 'agent-preset/selected', data },
        ],
      }),
      null,
      `empty/invalid payload ${JSON.stringify(data)} must stop resolution`,
    );
  }
});

test('cwd is locked (with separator/case equivalence) while preset is only locked when explicit', () => {
  // Same workspace, different spelling: must NOT throw on any platform.
  assert.doesNotThrow(() => validateSessionTurnBinding({
    expectedCwd: 'D:\\work\\proj', actualCwd: 'D:/work/proj/', expectedPreset: 'p', explicitPreset: undefined,
  }));
  assert.doesNotThrow(() => validateSessionTurnBinding({
    expectedCwd: 'd:\\work\\proj', actualCwd: 'D:\\WORK\\proj', expectedPreset: 'p',
  }));
  assert.doesNotThrow(() => validateSessionTurnBinding({
    expectedCwd: '/srv/work', actualCwd: '/srv/work/', expectedPreset: 'p',
  }));
  // A different workspace is a hard error.
  for (const bad of ['D:\\work\\other', '/srv/other']) {
    assert.throws(
      () => validateSessionTurnBinding({ expectedCwd: 'D:\\work\\proj', actualCwd: bad, expectedPreset: 'p' }),
      (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'SESSION_CWD_MISMATCH',
    );
  }
  // Tolerant preset inheritance: no explicit preset never throws, whatever the
  // config now says; an explicit equal preset is fine; a different one is not.
  for (const explicit of [undefined, null, '', '   ']) {
    assert.doesNotThrow(() => validateSessionTurnBinding({
      expectedCwd: '/w', actualCwd: '/w', expectedPreset: 'locked', explicitPreset: explicit,
    }));
  }
  assert.doesNotThrow(() => validateSessionTurnBinding({
    expectedCwd: '/w', actualCwd: '/w', expectedPreset: 'locked', explicitPreset: 'locked',
  }));
  assert.throws(
    () => validateSessionTurnBinding({
      expectedCwd: '/w', actualCwd: '/w', expectedPreset: 'locked', explicitPreset: 'other',
    }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'SESSION_PRESET_MISMATCH',
  );
});

test('record + summary expose the documented shape and omit unset optional fields', () => {
  const rec = createPersistentSessionRecord({
    sessionId: 's-1', cwd: 'D:\\w', preset: 'p', tier: 'flash', model: 'm', provider: 'prov',
    selection: { provider: 'prov', model: 'm', reasoningEffort: 'max' },
  });
  assert.equal(rec.sessionId, 's-1');
  assert.equal(rec.dshSessionId, 's-1');
  assert.equal(rec.effectiveCwd, 'D:\\w');
  assert.equal(rec.turns, 0);
  assert.equal(rec.status, 'idle');
  assert.equal(rec.selectionRef.current.model, 'm');

  const fresh = summarizePersistentSession(rec);
  assert.equal(fresh.session_id, 's-1');
  assert.equal(fresh.turns, 0);
  assert.equal(fresh.status, 'idle');
  assert.match(fresh.last_active_iso, /^\d{4}-\d\d-\d\dT/);
  assert.equal('worktree_path' in fresh, false, 'no worktree keys before a degradation');
  assert.equal('degraded_from' in fresh, false);

  const degraded = summarizePersistentSession({
    ...rec, worktreePath: 'C:\\tmp\\wt', isolation: 'git-worktree', degradedFrom: 'workspace-write',
    dshSessionId: 's-1-wt',
  });
  assert.equal(degraded.worktree_path, 'C:\\tmp\\wt');
  assert.equal(degraded.isolation, 'git-worktree');
  assert.equal(degraded.degraded_from, 'workspace-write');
  assert.equal(degraded.dsh_session_id, 's-1-wt');
});

// ---------- 2. multi-turn reuse ----------

test('a persistent session reuses one underlying handle across turns', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'first', cwd: ISOLATED_HOME, tier: 'flash', persistent: true });
  assert.equal(turn1.persistent, true);
  assert.equal(turn1.turnIndex, 1);
  await turn1.promise;
  assert.equal(turn1.status, 'done');
  const sessionId = turn1.sessionId;
  assert.match(sessionId, /^session-/);

  const turn2 = await registry.spawn({ task: 'second', sessionId });
  assert.equal(turn2.sessionId, sessionId, 'the external id is stable across turns');
  assert.equal(turn2.turnIndex, 2);
  await turn2.promise;
  assert.equal(turn2.status, 'done');

  assert.equal(fake.log.creates.length, 1, 'turn 2 must not create a second agent');
  assert.equal(fake.log.creates[0].sessionId, sessionId);
  assert.equal(fake.log.creates[0].followups, 2);
  assert.equal(fake.log.disposes, 0, 'a persistent handle must survive turn end');
  assert.equal(fake.log.flushes, 2, 'each turn settles independently (one flush per turn)');

  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(rec.turns, 2);
  assert.equal(rec.status, 'idle');
  const [summary] = registry.listPersistentSessions();
  assert.equal(summary.session_id, sessionId);
  assert.equal(summary.turns, 2);

  // The view keeps every one-shot field and adds the persistent pair.
  const view = registry.view(turn2, true);
  assert.equal(view.persistent, true);
  assert.equal(view.turnIndex, 2);
  assert.equal(view.mode, 'hub');
  assert.equal(view.sessionId, sessionId);
  assert.ok('permission' in view && 'effective_sandbox_mode' in view && 'preset' in view);
});

// ---------- 3. dynamic switching ----------

test('tier and effort switch between turns through the shared selection', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, tier: 'flash', effort: 'max', persistent: true });
  await turn1.promise;
  const sessionId = turn1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  const selectionRef = rec.selectionRef;
  assert.deepEqual(routeOf(fake.log.routes[0]), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'max',
  });
  assert.equal(fake.log.creates[0].agentOptions.model, 'flash-model');
  // The prompt-side hook is still installed and fills the prompt variables;
  // there is NO agent/request hook any more. Selection is synced through
  // agent.model.select() (the initial agentOptions already match turn 1, so no
  // redundant select call is made yet).
  const built = fake.agents.get(sessionId);
  assert.equal((built.listeners['agent/request'] ?? []).length, 0,
    'installModelSelection must not register an agent/request hook');
  assert.ok((built.listeners['system-prompt/assemble'] ?? []).length > 0,
    'system-prompt/assemble must still be registered');
  assert.equal(fake.log.routes[0].assembled.variables.provider, 'deepseek-official');
  assert.equal(fake.log.routes[0].assembled.variables.model, 'flash-model');
  assert.deepEqual(built.agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'max',
  });
  assert.equal(fake.log.modelSelects.length, 0, 'turn 1 already matches its agentOptions');

  const turn2 = await registry.spawn({ task: 'b', sessionId, tier: 'pro', effort: 'high' });
  await turn2.promise;

  assert.equal(turn2.tier, 'pro');
  assert.equal(turn2.model, 'pro-model');
  assert.equal(rec.tier, 'pro');
  assert.equal(rec.model, 'pro-model');
  // The SAME ref object the agent's model-selection hooks were installed with
  // must carry the new route, otherwise a switch would never reach the model.
  assert.equal(rec.selectionRef, selectionRef);
  assert.deepEqual(rec.selectionRef.current, { provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high' });
  // ...and the hooks really did resolve to the new route on the reused runtime.
  assert.deepEqual(routeOf(fake.log.routes[1]), {
    provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high',
  });
  assert.equal(fake.log.creates.length, 1, 'switching tier must not rebuild the agent');
  assert.equal(fake.log.routes[1].assembled.variables.model, 'pro-model',
    'the shared selection reaches the prompt variables on the reused runtime');
  assert.deepEqual(built.agent.model.current(), {
    provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high',
  }, 'the switched selection is synced into the active model via agent.model.select()');
  assert.deepEqual(fake.log.modelSelects.map((s) => routeOf(s)), [
    { provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high' },
  ]);
  assert.equal(fake.log.creates[0].followups, 2);
  assert.equal((fake.agents.get(sessionId).listeners['agent/request'] ?? []).length, 0);

  const turn3 = await registry.spawn({ task: 'c', sessionId, tier: 'flash', effort: 'off' });
  await turn3.promise;
  assert.equal(rec.selectionRef.current.model, 'flash-model');
  assert.equal(rec.selectionRef.current.reasoningEffort, 'off');
  // Switching BACK must reach the model on the same handle too.
  assert.deepEqual(routeOf(fake.log.routes[2]), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'off',
  });
  assert.equal(fake.log.creates.length, 1);
  assert.equal(fake.log.routes[2].assembled.variables.model, 'flash-model');
  assert.deepEqual(built.agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'off',
  });
  assert.equal(fake.log.modelSelects.length, 2, 'each mismatching switch calls agent.model.select() once');
  assert.equal((fake.agents.get(sessionId).listeners['agent/request'] ?? []).length, 0);
});

test('newer dsh-agent step-preparation invariant: cross-turn and post-resume switches call agent.model.select() before followup', async () => {
  const modelSelectCalls = [];
  const makeStrictAgent = ({ sessionId, options, persistedModel = null }) => {
    let activeModel = persistedModel ?? {
      provider: options.provider,
      model: options.model,
      reasoningEffort: options.reasoningEffort,
    };
    const listeners = {};
    const session = {
      header: { cwd: ISOLATED_HOME, agentPreset: 'pro-preset' },
      events: [],
      async append() {},
    };
    const emit = (type, data) => {
      for (const fn of listeners['session/event'] ?? []) fn(session, { type, data });
    };
    const fail = (error) => {
      for (const fn of listeners['agent/error'] ?? []) fn({ error });
    };
    let pending = null;
    const agent = {
      session,
      id: sessionId,
      model: {
        current() { return { ...activeModel }; },
        select(sel) {
          modelSelectCalls.push({ sessionId, ...sel });
          activeModel = { ...sel };
        },
      },
      async whenIdle() { await pending; },
      followup() {
        // Step preparation snapshots `agent.model.current()` BEFORE hooks run.
        const fixed = agent.model.current();
        pending = Promise.resolve().then(async () => {
          let assembled = { variables: {} };
          for (const fn of listeners['system-prompt/assemble'] ?? []) {
            assembled = await fn({ variables: {} }, undefined, async () => assembled);
          }
          // Step preparation fixes the request from `agent.model.current()`
          // (dsh-agent-loop 0.2.2+); a hook may only respond to it, not change
          // provider/model/reasoningEffort.
          let req = {
            provider: fixed.provider,
            model: fixed.model,
            reasoningEffort: fixed.reasoningEffort,
          };
          for (const fn of listeners['agent/request'] ?? []) {
            req = await fn({}, async () => ({ ...req }));
          }
          if (req.provider !== fixed.provider || req.model !== fixed.model || req.reasoningEffort !== fixed.reasoningEffort) {
            const err = new Error(
              `agent "${sessionId}": agent/request proposed "${req.provider}/${req.model}" after step preparation fixed "${fixed.provider}/${fixed.model}"; use agent.model.select() before step preparation`,
            );
            fail(err);
            emit('turn/end', { reason: { kind: 'error' } });
            return;
          }
          emit('assistant/message', { message: { content: [{ type: 'text', text: `${fixed.provider}/${fixed.model}/${fixed.reasoningEffort}` }] } });
          emit('turn/end', { reason: { kind: 'completed' } });
        });
      },
      cancel() {},
    };
    return {
      agent,
      listeners,
      session,
      async dispose() {},
    };
  };

  let created = null;
  let resumed = null;
  const strictCreate = (opts, persistedModel = null) => makeStrictAgent({
    sessionId: opts.sessionId ?? opts.resumeSessionId,
    options: opts.agentOptions,
    persistedModel,
  });
  const ctx = {
    logger: { warn() {}, info() {} },
    get(name) {
      if (name === 'agentPresets') return { async resolve(id) { return { id: id ?? 'builtin-default' }; }, async mount() {} };
      return undefined;
    },
    sessions: { async flush() {} },
    agents: {
      async create(opts) {
        created = strictCreate(opts);
        await opts.setup({
          agent: created.agent,
          on(name, fn) { (created.listeners[name] ??= []).push(fn); },
        });
        return { agent: created.agent, dispose: created.dispose };
      },
      async resume(opts) {
        // Simulate a persisted JSONL log whose lastUsed selection was `pro-model`.
        resumed = strictCreate(opts, { provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high' });
        await opts.setup({
          agent: resumed.agent,
          on(name, fn) { (resumed.listeners[name] ??= []).push(fn); },
        });
        return { agent: resumed.agent, dispose: resumed.dispose };
      },
    },
  };

  const registry = new WorkerRegistry({ ...ctx }, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({
    preset_flash: 'flash-preset', preset_pro: 'pro-preset',
    flash_model: 'flash-model', pro_model: 'pro-model',
  });

  // Turn 1: pro/high — matches agentOptions, so no redundant model.select() needed.
  const t1 = await registry.spawn({ task: 'turn1', cwd: ISOLATED_HOME, tier: 'pro', effort: 'high', persistent: true });
  await t1.promise;
  assert.equal(t1.status, 'done');
  assert.equal(t1.result, 'deepseek-official/pro-model/high');
  assert.equal(modelSelectCalls.length, 0);
  assert.deepEqual(created.agent.model.current(), {
    provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high',
  });

  // Turn 2: switch pro -> flash (the exact failing scenario on newer DSH Desktop).
  const t2 = await registry.spawn({ task: 'turn2', sessionId: t1.sessionId, tier: 'flash', effort: 'high' });
  await t2.promise;
  assert.equal(t2.status, 'done', `expected turn2 done, got ${t2.status}: ${t2.error}`);
  assert.equal(t2.result, 'deepseek-official/flash-model/high');
  assert.equal(modelSelectCalls.length, 1);
  assert.deepEqual(modelSelectCalls[0], {
    sessionId: t1.sessionId, provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  });
  assert.deepEqual(created.agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  });

  // Turn 3: effort-only change (high -> off) must also sync model.select().
  const t3 = await registry.spawn({ task: 'turn3', sessionId: t1.sessionId, tier: 'flash', effort: 'off' });
  await t3.promise;
  assert.equal(t3.status, 'done', `expected turn3 done, got ${t3.status}: ${t3.error}`);
  assert.equal(t3.result, 'deepseek-official/flash-model/off');
  assert.equal(modelSelectCalls.length, 2);
  assert.deepEqual(created.agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'off',
  });

  // Turn 4: simulate Hub restart by clearing in-memory session pool and resuming with tier='flash',
  // while persisted session still records `pro-model`. `model.select()` must update it before followup.
  registry.persistentSessions.clear();
  const t4 = await registry.spawn({ task: 'turn4', cwd: ISOLATED_HOME, sessionId: t1.sessionId, tier: 'flash', effort: 'max' });
  await t4.promise;
  assert.equal(t4.status, 'done', `expected resumed turn4 done, got ${t4.status}: ${t4.error}`);
  assert.equal(t4.result, 'deepseek-official/flash-model/max');
  assert.equal(modelSelectCalls.length, 3);
  assert.deepEqual(modelSelectCalls[2], {
    sessionId: t1.sessionId, provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'max',
  });
  assert.deepEqual(resumed.agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'max',
  }, 'the resumed runtime syncs its persisted selection to the requested tier/effort');

  // Neither the created nor the resumed runtime may carry an agent/request
  // hook: model selection now travels through agent.model.select() alone.
  assert.equal((created.listeners['agent/request'] ?? []).length, 0,
    'the created persistent runtime must not register agent/request');
  assert.equal((resumed.listeners['agent/request'] ?? []).length, 0,
    'the resumed persistent runtime must not register agent/request');
  assert.ok((created.listeners['system-prompt/assemble'] ?? []).length > 0,
    'the created runtime still registers system-prompt/assemble');
  assert.ok((resumed.listeners['system-prompt/assemble'] ?? []).length > 0,
    'the resumed runtime still registers system-prompt/assemble');
});

test('permission switches between turns by appending a new sandbox/mode before the followup', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({
    task: 'read', cwd: ISOLATED_HOME, permission: 'read-only', persistent: true,
  });
  await turn1.promise;
  const sessionId = turn1.sessionId;

  const turn2 = await registry.spawn({ task: 'write', sessionId, permission: 'workspace-write' });
  await turn2.promise;

  const sandboxAppends = fake.log.appends.filter((a) => a.type === 'sandbox/mode');
  assert.deepEqual(sandboxAppends.map((a) => a.mode), ['read-only', 'workspace-write']);
  // Both appends land on the same session *before* each followup.
  assert.deepEqual(sandboxAppends.map((a) => a.sessionId), [sessionId, sessionId]);
  assert.equal(turn2.permission, 'workspace-write');
  assert.equal(registry.persistentSessions.get(sessionId).permission, 'workspace-write');
  assert.equal(fake.log.creates.length, 1, 'a sandbox switch must not rebuild the agent');
});

// ---------- 4. tolerant preset inheritance ----------

test('an omitted preset inherits the turn-1 preset even after the config default changed', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, tier: 'flash', persistent: true });
  await turn1.promise;
  const sessionId = turn1.sessionId;
  assert.equal(turn1.preset, 'flash-preset');

  // The user edits the panel's default preset (or switches flash <-> pro)
  // between turns: the live session keeps its locked composition.
  registry.getConfig = () => ({ preset_flash: 'brand-new-default', preset_pro: 'pro-preset' });

  const turn2 = await registry.spawn({ task: 'b', sessionId, tier: 'pro' });
  await turn2.promise;
  assert.equal(turn2.status, 'done');
  assert.equal(turn2.preset, 'flash-preset', 'inherited, not re-resolved');
  assert.equal(fake.log.creates.length, 1);

  // An explicit preset equal to turn 1 is accepted.
  const turn3 = await registry.spawn({ task: 'c', sessionId, preset: 'flash-preset' });
  await turn3.promise;
  assert.equal(turn3.status, 'done');

  // An explicit, DIFFERENT preset is refused and does not disturb the session.
  await assert.rejects(
    () => registry.spawn({ task: 'd', sessionId, preset: 'brand-new-default' }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'SESSION_PRESET_MISMATCH',
  );
  assert.equal(registry.persistentSessions.get(sessionId).status, 'idle', 'a refused turn releases the session');

  // ...and the session still works afterwards.
  const turn4 = await registry.spawn({ task: 'e', sessionId });
  await turn4.promise;
  assert.equal(turn4.status, 'done');
});

test('an explicit preset: "default" on a follow-up is the DEFAULT preset, not a mismatch', async () => {
  // DEFECT: `"default"` is the documented way to name the host's default preset,
  // and the host resolves it to a REAL id at creation (here: `builtin-default`,
  // exactly what the fake preset service does for an undefined id). The session
  // was therefore locked to that real id, and a later turn that explicitly said
  // `preset: "default"` compared the LITERAL string against it and threw
  // SESSION_PRESET_MISMATCH for a perfectly valid continuation.
  //
  // The fix canonicalises the caller's name through the same service before the
  // comparison, so `"default"` and the id it resolves to are the same preset —
  // while a genuinely different preset still differs and still throws.
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  // Turn 1: created with an explicit `preset: "default"`.
  const turn1 = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, persistent: true, preset: 'default' });
  await turn1.promise;
  const sessionId = turn1.sessionId;
  assert.equal(turn1.status, 'done');
  assert.equal(turn1.preset, 'builtin-default', 'creation locks the RESOLVED id, not the literal "default"');
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(rec.preset, 'builtin-default');

  // Turn 2: the SAME canonical preset, named explicitly as "default". This is the
  // case that used to throw. It must continue the SAME session/runtime.
  const turn2 = await registry.spawn({ task: 'b', sessionId, cwd: ISOLATED_HOME, preset: 'default' });
  await turn2.promise;
  assert.equal(turn2.status, 'done', 'an explicit "default" continues the session instead of being refused');
  assert.equal(turn2.preset, 'builtin-default');
  assert.equal(fake.log.creates.length, 1, 'the follow-up reused the runtime; nothing was rebuilt');
  assert.equal(rec.status, 'idle');

  // Turn 3: a genuinely DIFFERENT preset must still be refused. The canonical
  // comparison must not have weakened the rule into "anything about default".
  await assert.rejects(
    () => registry.spawn({ task: 'c', sessionId, cwd: ISOLATED_HOME, preset: 'other-preset' }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'SESSION_PRESET_MISMATCH',
  );
  assert.equal(fake.log.creates.length, 1, 'a refused turn built no runtime');
  assert.equal(registry.persistentSessions.get(sessionId).status, 'idle', 'a refused turn releases the session');

  // ...and the session still accepts its own default afterwards.
  const turn4 = await registry.spawn({ task: 'd', sessionId, preset: 'default' });
  await turn4.promise;
  assert.equal(turn4.status, 'done');
});

test('an unresolvable preset service cannot turn "default" into a silent mismatch', async () => {
  // The pure helper has no service access by design, so the canonicalisation
  // lives in the hub. When the hub has NO preset service, none could have been
  // resolved at creation either: the literal IS the locked value and must match.
  const fake = makeCtx();
  const ctxWithoutPresets = {
    ...fake.ctx,
    get(name) { return name === 'agentPresets' ? undefined : fake.ctx.get(name); },
  };
  const registry = new WorkerRegistry(ctxWithoutPresets, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({ preset_flash: 'flash-preset', preset_pro: 'pro-preset' });

  const turn1 = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, persistent: true, preset: 'default' });
  await turn1.promise;
  assert.equal(turn1.preset, 'default', 'with no service the literal is what got locked');

  const turn2 = await registry.spawn({ task: 'b', sessionId: turn1.sessionId, preset: 'default' });
  await turn2.promise;
  assert.equal(turn2.status, 'done', 'literal == literal is still an accepted continuation');
  registry.clearTurnWatchdog(turn2);
});

test('a different cwd is refused but a differently-spelled same cwd is accepted', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, persistent: true });
  await turn1.promise;
  const sessionId = turn1.sessionId;

  const other = join(ISOLATED_HOME, 'elsewhere');
  await assert.rejects(
    () => registry.spawn({ task: 'b', sessionId, cwd: other }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'SESSION_CWD_MISMATCH',
  );

  // Same directory, POSIX-slash form plus a trailing separator: not a change.
  const aliasCwd = ISOLATED_HOME.replace(/\\/g, '/') + '/';
  const turn2 = await registry.spawn({ task: 'c', sessionId, cwd: aliasCwd });
  await turn2.promise;
  assert.equal(turn2.status, 'done');
  assert.equal(registry.persistentSessions.get(sessionId).cwd, ISOLATED_HOME, 'the locked baseline never moves');
});

// ---------- 5. permission auto -> git worktree continuation ----------

test('auto ACL failure moves the runtime onto a worktree while session_id and cwd stay put', async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-session');
  const fake = makeCtx({
    onFollowup({ emit, fail, record }) {
      if (record.sessionId.endsWith('-wt')) {
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'patched in worktree' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      // First runtime: the sandbox runner cannot be granted write access.
      fail(new Error('SetNamedSecurityInfoW failed: Win32 5'));
      emit('turn/end', { reason: { kind: 'error' } });
    },
  });
  const registry = makeRegistry(fake);
  const worktreeCalls = [];
  const createWorktree = async ({ jobId }) => {
    worktreeCalls.push(jobId);
    return { worktreePath, repoRoot: ISOLATED_HOME, cwd: worktreePath };
  };

  const turn1 = await registry.spawn({
    task: 'edit', cwd: ISOLATED_HOME, permission: 'auto', persistent: true, createWorktree,
  });
  await turn1.promise;
  const sessionId = turn1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);

  assert.equal(worktreeCalls.length, 1);
  assert.equal(worktreeCalls[0], sessionId, 'the worktree is keyed by the external session id');
  assert.equal(fake.log.creates.length, 2, 'the degraded turn re-runs on a new runtime');
  assert.equal(fake.log.creates[0].cwd, ISOLATED_HOME);
  assert.equal(fake.log.creates[1].cwd, worktreePath);
  assert.equal(fake.log.creates[1].sessionId, `${sessionId}-wt`, 'the underlying id is decoupled');
  assert.equal(fake.log.disposes, 1, 'the pre-worktree runtime is torn down');
  assert.deepEqual(fake.log.creates[1].sandboxModes, ['workspace-write'], 'never escalates to full-access');
  assert.equal(turn1.status, 'done');
  assert.equal(turn1.result, 'patched in worktree');
  assert.equal(turn1.worktree_path, worktreePath);
  assert.equal(turn1.isolation, 'git-worktree');
  assert.equal(turn1.degraded_from, 'workspace-write');
  assert.equal(turn1.sessionId, sessionId, 'the reported session id is still the external one');

  // The external identity and the comparison baseline never move.
  assert.equal(rec.sessionId, sessionId);
  assert.equal(rec.cwd, ISOLATED_HOME, 'cwd stays the original comparison baseline');
  assert.equal(rec.effectiveCwd, worktreePath);
  assert.equal(rec.dshSessionId, `${sessionId}-wt`);
  assert.match(rec.dshSessionId, /-wt$/);

  // Later turns keep the ORIGINAL session_id and cwd and continue on the worktree.
  const turn2 = await registry.spawn({ task: 'more', sessionId, cwd: ISOLATED_HOME, permission: 'auto' });
  await turn2.promise;
  assert.equal(turn2.status, 'done');
  assert.equal(fake.log.creates.length, 2, 'turn 2 reuses the worktree runtime');
  assert.equal(fake.log.followups.at(-1).sessionId, `${sessionId}-wt`);
  assert.equal(turn2.worktree_path, worktreePath);
  assert.equal(turn2.isolation, 'git-worktree');
  assert.equal(turn2.degraded_from, 'workspace-write');
  assert.equal(registry.persistentSessions.get(sessionId), rec);
});

// ---------- 6. serialisation ----------

test('a concurrent turn on a running session is refused with SESSION_BUSY', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const fake = makeCtx({
    async onFollowup({ emit }) {
      await gate;
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'slow', cwd: ISOLATED_HOME, persistent: true });
  const sessionId = turn1.sessionId;

  await assert.rejects(
    () => registry.spawn({ task: 'intruder', sessionId }),
    (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_BUSY',
  );

  release();
  await turn1.promise;
  // The refused turn must not have left the session busy.
  assert.equal(registry.persistentSessions.get(sessionId).status, 'idle');
  const turn2 = await registry.spawn({ task: 'next', sessionId });
  await turn2.promise;
  assert.equal(turn2.turnIndex, 2);
});

test('two concurrent turns race at canonicalPresetId: the first keeps the lock, the second gets 409 SESSION_BUSY', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);
  const seed = await registry.spawn({ task: 'seed', cwd: ISOLATED_HOME, persistent: true });
  await seed.promise;
  const sessionId = seed.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(rec.status, 'idle');

  const originalCanonical = registry.canonicalPresetId.bind(registry);
  let releaseCanonical;
  const canonicalGate = new Promise((resolve) => { releaseCanonical = resolve; });
  let canonicalCalls = 0;
  registry.canonicalPresetId = async (value) => {
    canonicalCalls += 1;
    await canonicalGate;
    return originalCanonical(value);
  };

  // The first turn synchronously claims the session and then suspends inside
  // `await canonicalPresetId(...)`.
  const first = registry.spawnPersistentTurn({ sessionId, task: 'winner', preset: 'flash-preset' });
  while (canonicalCalls === 0) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rec.status, 'running', 'the lock is taken before awaiting the preset service');

  // The intruder arrives while the first turn is still inside canonicalPresetId.
  await assert.rejects(
    () => registry.spawnPersistentTurn({ task: 'intruder', sessionId, preset: 'flash-preset' }),
    (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_BUSY',
    'the second turn must be strictly 409 SESSION_BUSY',
  );
  assert.equal(canonicalCalls, 1, 'the busy check short-circuits before touching the preset service again');
  assert.equal(rec.status, 'running', 'the refused turn must not release the winner\'s lock');

  releaseCanonical();
  const winner = await first;
  await winner.promise;
  assert.equal(winner.status, 'done');
  assert.equal(fake.log.followups.length, 2, 'seed + exactly one winner: the busy turn never started');
  assert.equal(fake.log.creates.length, 1, 'no second runtime was created');
  assert.equal(rec.turns, 2, 'the refused turn did not bump the turn counter');
  assert.equal(rec.status, 'idle');
});

test('a close while canonicalPresetId is pending yields 409 SESSION_CLOSED and never rolls the record back to idle', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);
  const seed = await registry.spawn({ task: 'seed', cwd: ISOLATED_HOME, persistent: true });
  await seed.promise;
  const sessionId = seed.sessionId;
  const rec = registry.persistentSessions.get(sessionId);

  const originalCanonical = registry.canonicalPresetId.bind(registry);
  let releaseCanonical;
  const canonicalGate = new Promise((resolve) => { releaseCanonical = resolve; });
  let entered = false;
  registry.canonicalPresetId = async (value) => {
    entered = true;
    await canonicalGate;
    return originalCanonical(value);
  };

  const pending = registry.spawnPersistentTurn({ sessionId, task: 'loses the race', preset: 'flash-preset' });
  while (!entered) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rec.status, 'running');

  await registry.closePersistentSession(sessionId, { reason: 'race-close' });
  assert.equal(rec.status, 'closed', 'close owns the record status once it has run');
  assert.equal(registry.persistentSessions.has(sessionId), false);

  releaseCanonical();
  await assert.rejects(
    pending,
    (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_CLOSED',
    'the in-flight turn must observe the close after the preset await',
  );
  assert.equal(rec.status, 'closed', 'the catch must NOT roll a concurrently closed record back to idle');
  assert.equal(fake.log.followups.length, 1, 'only the seed turn ever reached the runtime');
  assert.equal(rec.turns, 1);
});

test('a close during openAgentHandle disposes the late handle immediately and clears both handle refs', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const disposeCalls = [];
  const originalDisposeJobHandle = registry.disposeJobHandle.bind(registry);
  registry.disposeJobHandle = async (job, handle, options) => {
    disposeCalls.push({ job, handle });
    return originalDisposeJobHandle(job, handle, options);
  };

  const originalOpen = registry.openAgentHandle.bind(registry);
  let releaseOpen;
  const openGate = new Promise((resolve) => { releaseOpen = resolve; });
  let entered = false;
  registry.openAgentHandle = async (rec, opts) => {
    entered = true;
    await openGate;
    return originalOpen(rec, opts);
  };

  const job = await registry.spawnPersistentSession({ task: 'open then close', cwd: ISOLATED_HOME });
  while (!entered) await new Promise((resolve) => setImmediate(resolve));
  const sessionId = job.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(rec.activeJob, job);
  assert.equal(rec.handle, null, 'the runtime has not been handed back yet');
  assert.equal(job.handle, null);

  await registry.closePersistentSession(sessionId, { reason: 'race-close' });
  assert.equal(rec.status, 'closed');
  assert.equal(rec.handle, null);
  assert.equal(job.status, 'cancelled');
  assert.equal(fake.log.disposes, 0, 'close had no handle to dispose yet');

  // Let agents.create() resolve NOW: the handle belongs to a closed turn.
  releaseOpen();
  await job.promise;

  assert.equal(fake.log.creates.length, 1, 'the suspended create did complete');
  assert.equal(fake.log.followups.length, 0, 'the late handle must never receive a followup');
  assert.equal(fake.log.appends.length, 0, 'no sandbox append may run on the closed turn');
  assert.equal(fake.log.disposes, 1, 'the late-arriving handle is disposed exactly once');
  assert.equal(disposeCalls.length, 1, 'cleanup goes through disposeJobHandle');
  assert.equal(disposeCalls[0].job, job);
  assert.notEqual(disposeCalls[0].handle, null, 'disposeJobHandle received the leaked handle');
  assert.equal(rec.handle, null, 'rec.handle must not keep the disposed handle');
  assert.equal(job.handle, null, 'job.handle must not keep the disposed handle');
});

test('a turn watchdog timeout during openAgentHandle disposes the late handle immediately and clears both handle refs', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const originalOpen = registry.openAgentHandle.bind(registry);
  let releaseOpen;
  const openGate = new Promise((resolve) => { releaseOpen = resolve; });
  let entered = false;
  registry.openAgentHandle = async (rec, opts) => {
    entered = true;
    await openGate;
    return originalOpen(rec, opts);
  };

  const job = await registry.spawnPersistentSession({ task: 'timeout during open', cwd: ISOLATED_HOME });
  while (!entered) await new Promise((resolve) => setImmediate(resolve));
  const sessionId = job.sessionId;
  const rec = registry.persistentSessions.get(sessionId);

  registry.fireTurnWatchdog(rec, job, 50);
  assert.equal(job.settled, true);
  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'timeout');
  assert.equal(rec.status, 'idle');
  assert.equal(fake.log.disposes, 0);

  releaseOpen();
  await job.promise;

  assert.equal(fake.log.creates.length, 1);
  assert.equal(fake.log.followups.length, 0, 'timed-out turn must never run followup');
  assert.equal(fake.log.disposes, 1, 'late handle from timed-out openAgentHandle must be disposed immediately');
  assert.equal(rec.handle, null, 'rec.handle must not retain the disposed handle');
  assert.equal(job.handle, null, 'job.handle must not retain the disposed handle');
});

// ---------- 7. needs_input keeps the handle ----------

test('needs_input cancels only the turn and keeps the reusable handle', async () => {
  const fake = makeCtx({
    async onFollowup({ ask, emit }) {
      await ask([{ id: 'overwrite', question: 'Overwrite the existing file?' }]).catch(() => {});
      emit('turn/end', { reason: { kind: 'cancelled' } });
    },
  });
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'edit', cwd: ISOLATED_HOME, persistent: true });
  const sessionId = turn1.sessionId;
  await turn1.promise;

  assert.equal(turn1.status, 'needs_input');
  assert.equal(turn1.questions[0].id, 'overwrite');
  assert.equal(JSON.parse(turn1.result).needs_input, true);
  assert.equal(fake.log.disposes, 0, 'a persistent session must not be disposed for a question');
  assert.equal(fake.log.cancels.length, 1, 'the in-flight turn is cancelled instead');
  assert.equal(registry.persistentSessions.get(sessionId).status, 'idle');

  // The same runtime serves a later turn.
  const turn2 = await registry.spawn({ task: 'continue', sessionId });
  await turn2.promise;
  assert.equal(fake.log.creates.length, 1);
});

// ---------- 8. Hub restart recovery ----------

test('an unknown session id resumes the persisted log once and validates its header', async () => {
  const resumeCalls = [];
  const fake = makeCtx({
    onResume({ options, log, buildAgent, setupCtx }) {
      resumeCalls.push(options.resumeSessionId);
      const built = buildAgent(
        { sessionId: options.resumeSessionId, meta: { cwd: ISOLATED_HOME } },
        { cwd: ISOLATED_HOME, agentPreset: 'flash-preset' },
        [
          { type: 'turn/end', data: { reason: { kind: 'completed' } } },
          { type: 'turn/end', data: { reason: { kind: 'completed' } } },
        ],
        { provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high' },
      );
      // The resumed agent answers the turn through the SAME followup path the
      // real loop uses; only then do the record listeners see it.
      built.agent.followup = (message) => {
        built.record.followups += 1;
        log.followups.push({ sessionId: options.resumeSessionId, text: message?.content?.[0]?.text ?? null });
        built.record.pending = Promise.resolve().then(() => {
          const emit = (type, data) => {
            for (const fn of built.listeners['session/event'] ?? []) fn(built.session, { type, data });
          };
          emit('assistant/message', { message: { content: [{ type: 'text', text: 'resumed ok' }] } });
          emit('turn/end', { reason: { kind: 'completed' } });
        });
      };
      return options.setup(setupCtx(built)).then(() => {
        log.creates.push(built.record);
        return { agent: built.agent, async dispose() { built.record.disposed += 1; log.disposes += 1; } };
      });
    },
  });
  const registry = makeRegistry(fake);

  const turn = await registry.spawn({ task: 'after restart', sessionId: 'session-lost-1', cwd: ISOLATED_HOME });
  await turn.promise;

  assert.deepEqual(resumeCalls, ['session-lost-1']);
  assert.equal(fake.log.resumes.length, 1);
  assert.equal(turn.status, 'done');
  assert.equal(turn.result, 'resumed ok');
  const rec = registry.persistentSessions.get('session-lost-1');
  assert.equal(rec.preset, 'flash-preset', 'the persisted preset is adopted');
  assert.equal(rec.turns, 3, 'the turn counter continues from the persisted log (2 settled + this one)');
  assert.equal(turn.turnIndex, 3);

  // A SECOND turn on the same id must reuse the recovered record, not resume again.
  const turn2 = await registry.spawn({ task: 'next', sessionId: 'session-lost-1', cwd: ISOLATED_HOME });
  await turn2.promise;
  assert.equal(fake.log.resumes.length, 1, 'recovery happens once per session');
  assert.equal(turn2.turnIndex, 4);

  // The resumed runtime has no legacy agent/request hook: the persisted log's
  // model selection is synced through agent.model.select(), and the prompt
  // variables still come from system-prompt/assemble.
  const resumedBuilt = fake.agents.get('session-lost-1');
  assert.equal((resumedBuilt.listeners['agent/request'] ?? []).length, 0,
    'a resumed persistent runtime must not register agent/request');
  assert.ok((resumedBuilt.listeners['system-prompt/assemble'] ?? []).length > 0,
    'a resumed persistent runtime must still register system-prompt/assemble');
  assert.deepEqual(resumedBuilt.agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  }, 'the resumed runtime syncs its persisted selection to the requested tier/effort');
  assert.deepEqual(fake.log.modelSelects.filter((s) => s.sessionId === 'session-lost-1'), [{
    sessionId: 'session-lost-1', provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  }], 'the first resumed turn calls agent.model.select() once to adopt the requested selection');
  assert.deepEqual(fake.agents.get('session-lost-1').agent.model.current(), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  });
  assert.deepEqual(fake.log.routes, [], 'this test overrides followup(), so no route was recorded');
});

test('a resumed persisted session differs from the requested tier/effort: no agent/request, agent.model.select() syncs it', async () => {
  // The persisted log's last selection was pro-model/high; the caller resumes
  // with a different tier/effort (flash/off). On dsh-agent-loop 0.2.2+ the
  // request is fixed from agent.model.current() in step preparation, so the hub
  // must sync it through agent.model.select() BEFORE followup() — an
  // agent/request hook rewriting provider/model/reasoningEffort would trip the
  // pre-step invariant.
  const fake = makeCtx({
    onResume({ options, buildAgent, setupCtx }) {
      const built = buildAgent(
        { sessionId: options.resumeSessionId, meta: { cwd: ISOLATED_HOME }, agentOptions: options.agentOptions },
        { cwd: ISOLATED_HOME, agentPreset: 'flash-preset' },
        [
          { type: 'turn/end', data: { reason: { kind: 'completed' } } },
          { type: 'turn/end', data: { reason: { kind: 'completed' } } },
        ],
        { provider: 'deepseek-official', model: 'pro-model', reasoningEffort: 'high' },
      );
      return options.setup(setupCtx(built)).then(() => {
        fake.log.creates.push(built.record);
        return { agent: built.agent, async dispose() { built.record.disposed += 1; fake.log.disposes += 1; } };
      });
    },
  });
  const registry = makeRegistry(fake);

  const rec = await registry.recoverPersistentSessionOnce('session-lost-sync', {
    cwd: ISOLATED_HOME, tier: 'flash', effort: 'off',
  });
  assert.equal(rec.tier, 'flash');
  assert.equal(rec.model, 'flash-model');
  assert.equal(rec.provider, 'deepseek-official');
  const resumedBuilt = fake.agents.get('session-lost-sync');
  assert.equal((resumedBuilt.listeners['agent/request'] ?? []).length, 0);
  assert.ok((resumedBuilt.listeners['system-prompt/assemble'] ?? []).length > 0);
  // The recovered runtime was created with the requested options and no turn
  // has run yet.
  assert.deepEqual(fake.log.modelSelects, [], 'recovery itself does not run a turn or call select()');
  assert.equal(fake.log.followups.length, 0);

  const turn = await registry.spawnPersistentTurn({
    task: 'first turn after recovery', sessionId: 'session-lost-sync', tier: 'flash', effort: 'off',
  });
  await turn.promise;
  assert.equal(turn.status, 'done', `expected done, got ${turn.status}: ${turn.error}`);
  assert.deepEqual(fake.log.modelSelects, [{
    sessionId: 'session-lost-sync', provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'off',
  }], 'the turn syncs the requested selection through agent.model.select()');
  assert.deepEqual(routeOf(fake.log.routes[0]), {
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'off',
  });
  assert.equal(fake.log.routes[0].assembled.variables.model, 'flash-model');
  assert.equal((fake.agents.get('session-lost-sync').listeners['agent/request'] ?? []).length, 0);
});

test('a resume after a Hub restart accepts an explicit preset: "default" too', async () => {
  // Same defect on the RECOVERY path: the persisted log records the REAL preset
  // id the default resolved to, so a caller coming back after a hub restart with
  // `preset: "default"` must resume, not be told its own default is a conflict.
  const fake = makeCtx({
    onResume({ options, buildAgent, setupCtx }) {
      const built = buildAgent(
        { sessionId: options.resumeSessionId, meta: { cwd: ISOLATED_HOME } },
        { cwd: ISOLATED_HOME, agentPreset: 'builtin-default' },
        [],
      );
      return options.setup(setupCtx(built)).then(() => {
        fake.log.creates.push(built.record);
        return { agent: built.agent, async dispose() { built.record.disposed += 1; fake.log.disposes += 1; } };
      });
    },
  });
  const registry = makeRegistry(fake);

  const turn = await registry.spawn({
    task: 'resume with default', sessionId: 'session-default-1', cwd: ISOLATED_HOME, preset: 'default',
  });
  await turn.promise;
  assert.equal(turn.status, 'done', 'an explicit "default" resumes a session created under the default preset');
  assert.equal(registry.persistentSessions.get('session-default-1').preset, 'builtin-default');

  // A genuinely different preset is still refused on the recovery path.
  await assert.rejects(
    () => registry.spawn({ task: 'x', sessionId: 'session-default-2', cwd: ISOLATED_HOME, preset: 'other-preset' }),
    (err) => err instanceof HubRequestError && err.code === 'SESSION_RESUME_FAILED'
      && /SESSION_PRESET_MISMATCH|does not match/.test(err.message),
  );
});

test('a failed resume or a header mismatch reports SESSION_RESUME_FAILED', async () => {
  // 1. The persistence backend has nothing to load.
  const brokenFake = makeCtx({
    onResume() { throw new Error('no persisted session log'); },
  });
  const brokenRegistry = makeRegistry(brokenFake);
  await assert.rejects(
    () => brokenRegistry.spawn({ task: 'x', sessionId: 'session-gone', cwd: ISOLATED_HOME }),
    (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_RESUME_FAILED'
      && /no persisted session log/.test(err.message),
  );

  // 2. The persisted log belongs to a different workspace.
  const mismatchedFake = makeCtx({
    onResume({ options, buildAgent, setupCtx }) {
      const built = buildAgent({ sessionId: options.resumeSessionId, meta: {} }, { cwd: 'D:\\somewhere\\else' }, []);
      return options.setup(setupCtx(built)).then(() => ({
        agent: built.agent, async dispose() {},
      }));
    },
  });
  const mismatchedRegistry = makeRegistry(mismatchedFake);
  await assert.rejects(
    () => mismatchedRegistry.spawn({ task: 'x', sessionId: 'session-elsewhere', cwd: ISOLATED_HOME }),
    (err) => err instanceof HubRequestError && err.code === 'SESSION_RESUME_FAILED'
      && /SESSION_CWD_MISMATCH|does not match/.test(err.message),
  );

  // 3. No resume support at all (old host).
  const plainFake = makeCtx();
  const plainRegistry = makeRegistry(plainFake);
  await assert.rejects(
    () => plainRegistry.spawn({ task: 'x', sessionId: 'session-unknown', cwd: ISOLATED_HOME }),
    (err) => err instanceof HubRequestError && err.code === 'SESSION_RESUME_FAILED',
  );
});

// ---------- 9. close + tombstone ----------

test('closePersistentSession disposes the runtime and tombstones the id against revival', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, persistent: true });
  await turn1.promise;
  const sessionId = turn1.sessionId;

  const closed = await registry.closePersistentSession(sessionId, { reason: 'done' });
  assert.deepEqual(closed, { session_id: sessionId, closed: true });
  assert.equal(registry.persistentSessions.has(sessionId), false);
  assert.equal(registry.listPersistentSessions().length, 0);
  assert.ok(registry.closedSessions.has(sessionId));
  assert.equal(fake.log.disposes, 1);

  await assert.rejects(
    () => registry.spawn({ task: 'revive', sessionId, cwd: ISOLATED_HOME }),
    (err) => err instanceof HubRequestError && err.status === 409 && err.code === 'SESSION_CLOSED',
  );
  assert.equal(fake.log.creates.length, 1, 'a closed session must never be recreated');
});

test('the tombstone table is bounded so a long-lived hub cannot grow without limit', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);
  for (let i = 0; i < 1005; i += 1) registry.rememberClosedSession(`s-${i}`);
  assert.equal(registry.closedSessions.size, 1000);
  assert.equal(registry.closedSessions.has('s-0'), false, 'the oldest tombstones are evicted');
  assert.equal(registry.closedSessions.has('s-1004'), true);
});

// ---------- 10. idle reaper ----------

test('the idle reaper closes idle sessions only, honoring the configured timeout', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const turnA = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, persistent: true });
  await turnA.promise;
  const idleId = turnA.sessionId;

  const turnB = await registry.spawn({ task: 'b', cwd: ISOLATED_HOME, persistent: true });
  await turnB.promise;
  const busyId = turnB.sessionId;

  const now = Date.now();
  registry.persistentSessions.get(idleId).lastActiveAt = now - 31 * 60_000; // past 30 min
  registry.persistentSessions.get(busyId).lastActiveAt = now - 31 * 60_000;
  registry.persistentSessions.get(busyId).status = 'running'; // never reap a live turn

  const closed = registry.reapIdleSessions(now);
  assert.deepEqual(closed, [idleId]);
  // M-22: record stays visible as 'closing' while async handle disposal finishes,
  // then disappears from persistentSessions once teardown resolves.
  assert.equal(registry.persistentSessions.get(idleId)?.status, 'closing');
  assert.equal(registry.persistentSessions.has(busyId), true, 'a running session is never reaped');
  assert.ok(registry.closedSessions.has(idleId));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(registry.persistentSessions.has(idleId), false);

  // A session inside the window survives.
  registry.persistentSessions.get(busyId).status = 'idle';
  registry.persistentSessions.get(busyId).lastActiveAt = now - 5 * 60_000;
  assert.deepEqual(registry.reapIdleSessions(now), []);

  // The panel switch turns reaping off entirely.
  registry.getConfig = () => ({ persistent_session_idle_timeout_enabled: false });
  registry.persistentSessions.get(busyId).lastActiveAt = now - 10 * 60 * 60_000;
  assert.deepEqual(registry.reapIdleSessions(now), []);
  assert.equal(registry.persistentSessions.has(busyId), true);

  // Minutes are clamped to 1..1440.
  registry.getConfig = () => ({ persistent_session_idle_timeout_enabled: true, persistent_session_idle_timeout_minutes: 0 });
  registry.persistentSessions.get(busyId).lastActiveAt = now - 2 * 60_000;
  assert.deepEqual(registry.reapIdleSessions(now), [busyId], '0 minutes clamps up to 1 minute');
});

test('the reaper timer is opt-out for tests and unref-ed for production', async () => {
  const fake = makeCtx();
  const manual = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  assert.equal(manual.reaperTimer, null, 'a 0 interval disables the timer');

  const timerRegistry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 60_000 });
  assert.notEqual(timerRegistry.reaperTimer, null);
  await timerRegistry.dispose();
  assert.equal(timerRegistry.reaperTimer, null, 'dispose clears the timer');
});

// ---------- 11. one-shot handle leak ----------

test('one-shot jobs dispose their handle at the end; persistent turns do not', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const oneShot = await registry.spawn({ task: 'once', cwd: ISOLATED_HOME });
  await oneShot.promise;
  assert.equal(oneShot.status, 'done');
  assert.notEqual(oneShot.persistent, true);
  assert.equal(registry.view(oneShot).persistent, false);
  assert.equal(registry.view(oneShot).turnIndex, null);
  assert.equal(fake.log.disposes, 1, 'the one-shot runtime is released (leak fix)');
  assert.equal(oneShot.handle, null);

  const persistent = await registry.spawn({ task: 'many', cwd: ISOLATED_HOME, persistent: true });
  await persistent.promise;
  assert.equal(fake.log.disposes, 1, 'a persistent turn keeps its runtime alive');
  assert.equal(registry.view(persistent).persistent, true);
});

// ---------- 12. dispose ----------

test('hub dispose closes every persistent session', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);
  const turn = await registry.spawn({ task: 'a', cwd: ISOLATED_HOME, persistent: true });
  await turn.promise;
  const sessionId = turn.sessionId;

  await registry.dispose();
  assert.equal(registry.persistentSessions.size, 0);
  assert.ok(registry.closedSessions.has(sessionId));
  assert.equal(fake.log.disposes, 1);
});

// ---------- 13. HTTP routes ----------

test('the session routes answer with the pool, map HubRequestError status/code, and reject non-loopback', async () => {
  const fake = makeCtx();
  const routes = [];
  const ctx = {
    ...fake.ctx,
    settings: { get() { return undefined; } },
    tools: { register() { return () => {}; } },
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {}; },
    logger: { warn() {}, info() {} },
    get(name) { return fake.ctx.get(name); },
    inject(_names, cb) {
      cb({
        webServer: {
          register(spec) { routes.push(spec); return () => {}; },
          address() { return { address: '127.0.0.1', port: 45678 }; },
          server: { once() {}, removeListener() {} },
        },
      });
    },
  };

  const { apply } = await import('../src/hub/index.mjs');
  await apply(ctx);

  const sessionsRoute = routes.find((r) => r.path.endsWith('/sessions'));
  assert.ok(sessionsRoute !== undefined, 'the sessions route is registered');
  assert.equal(sessionsRoute.kind, 'prefix');
  // The pre-existing routes are still registered alongside it.
  for (const suffix of ['/ping', '/jobs', '/config', '/providers', '/worker-probe']) {
    assert.ok(routes.some((r) => r.path.endsWith(suffix)), `${suffix} route still registered`);
  }
  assert.equal(new Set(routes.map((r) => r.path)).size, routes.length, 'no route path is duplicated');

  const call = async ({ method, path, body, remoteAddress = '127.0.0.1' }) => {
    const chunks = [Buffer.from(JSON.stringify(body ?? {}))];
    const req = {
      method,
      url: `/_dsh/dsh-crew/sessions${path}`,
      headers: { host: '127.0.0.1:45678', 'content-type': 'application/json' },
      socket: { remoteAddress },
      async *[Symbol.asyncIterator]() { for (const c of chunks) yield c; },
    };
    const answer = { status: 0, body: null, headers: {} };
    const res = {
      writeHead(status, headers) { answer.status = status; answer.headers = headers; },
      end(payload) { answer.body = payload === undefined ? null : JSON.parse(payload); },
    };
    await sessionsRoute.handler(req, res);
    return answer;
  };

  const empty = await call({ method: 'GET', path: '' });
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body, { ok: true, sessions: [] });
  assert.equal(empty.headers['cache-control'], 'no-store', 'the sessions view is never cached');

  // Non-loopback callers are refused outright, and no session state is touched.
  const foreign = await call({ method: 'GET', path: '', remoteAddress: '10.1.2.3' });
  assert.equal(foreign.status, 403);
  assert.deepEqual(foreign.body, { ok: false, error: 'loopback only' });
  const foreignClose = await call({ method: 'POST', path: '/session-x/close', remoteAddress: '10.1.2.3' });
  assert.equal(foreignClose.status, 403);

  // A turn route needs a real session; an unknown id surfaces 409 + code.
  const missing = await call({ method: 'POST', path: '/session-unknown/turns', body: { task: 'x', cwd: ISOLATED_HOME } });
  assert.equal(missing.status, 409);
  assert.equal(missing.body.ok, false);
  assert.equal(missing.body.code, 'SESSION_RESUME_FAILED');

  // A bad request (no task) keeps its 400 + code.
  const badBody = await call({ method: 'POST', path: '/session-unknown/turns', body: { cwd: ISOLATED_HOME } });
  assert.equal(badBody.status, 409);
  assert.equal(badBody.body.code, 'SESSION_RESUME_FAILED', 'resume runs before the body contract');

  // M-22: anonymous close on an unknown/forged session id does NOT record a tombstone
  // (preventing a 1000-fake-ID eviction attack).
  const closed = await call({ method: 'POST', path: '/session-unknown/close', body: {} });
  assert.equal(closed.status, 200);
  assert.deepEqual(closed.body, { ok: true, session_id: 'session-unknown', closed: false, not_found: true });

  // ...so a later turn on it still fails with SESSION_RESUME_FAILED rather than SESSION_CLOSED.
  const notTombstoned = await call({ method: 'POST', path: '/session-unknown/turns', body: { task: 'x', cwd: ISOLATED_HOME } });
  assert.equal(notTombstoned.status, 409);
  assert.equal(notTombstoned.body.code, 'SESSION_RESUME_FAILED');

  const unknown = await call({ method: 'GET', path: '/a/b' });
  assert.equal(unknown.status, 404);
});

// ---------- 14. realm isolation ----------

test('the persistent-session modules import no host-realm packages', () => {
  for (const file of [
    'src/hub/persistent-sessions.mjs',
    'src/hub/index.mjs',
    'src/hub/http-helpers.mjs',
    'src/hub/routes.mjs',
    'src/hub/one-shot-runner.mjs',
    'src/hub/persistent-runner.mjs',
    'src/hub/watchdogs.mjs',
    'src/hub/managed-lifecycle.mjs',
    'src/hub/job-guards.mjs',
  ]) {
    const source = readFileSync(join(ROOT, file), 'utf8');
    const specifiers = [
      ...[...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]),
      ...[...source.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]),
      ...[...source.matchAll(/import\(\s*[`'"]([^`'"]+)[`'"]/g)].map((m) => m[1]),
    ];
    for (const specifier of specifiers) {
      assert.ok(
        specifier.startsWith('node:') || specifier.startsWith('./') || specifier.startsWith('../'),
        `${file} imports a non-relative, non-builtin module: ${specifier}`,
      );
    }
  }
});

// ---------- 15. custom_tiers in persistent sessions (v0.5.0 Wave 2) ----------

test('spawnPersistentSession and startPersistentTurn support custom_tiers and fail closed with INVALID_TIER when unknown or revoked', async () => {
  const fake = makeCtx();
  let activeConfig = {
    preset_flash: 'flash-preset',
    preset_pro: 'pro-preset',
    flash_model: 'flash-model',
    pro_model: 'pro-model',
    custom_tiers: [
      { id: 'qwen-coder', provider: 'ollama', model: 'qwen3:32b', preset: 'coder-preset' },
    ],
  };
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => activeConfig;

  // Unknown tier on spawnPersistentSession -> 400 INVALID_TIER before creating any session.
  await assert.rejects(
    () => registry.spawnPersistentSession({ task: 'bad', cwd: ISOLATED_HOME, tier: 'no-such-tier' }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'INVALID_TIER',
  );
  assert.equal(registry.persistentSessions.size, 0);

  // Configured custom tier starts a persistent session with its route & preset.
  const turn1 = await registry.spawnPersistentSession({
    task: 'first custom turn',
    cwd: ISOLATED_HOME,
    tier: 'qwen-coder',
  });
  await turn1.promise;
  assert.equal(turn1.status, 'done');
  assert.equal(turn1.tier, 'qwen-coder');
  assert.equal(turn1.provider, 'ollama');
  assert.equal(turn1.model, 'qwen3:32b');
  assert.equal(turn1.preset, 'coder-preset');
  assert.deepEqual(routeOf(fake.log.routes[0]), {
    provider: 'ollama', model: 'qwen3:32b', reasoningEffort: 'high',
  });

  // Continuing on an unknown explicit tier fails with 400 INVALID_TIER without mutating the record.
  const sessionId = turn1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  await assert.rejects(
    () => registry.spawnPersistentTurn({ task: 'bad turn', sessionId, tier: 'ghost-tier' }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'INVALID_TIER',
  );
  assert.equal(rec.tier, 'qwen-coder');
  assert.equal(rec.turns, 1);
  assert.equal(rec.status, 'idle');

  // Revoke the custom tier from config.json; continuing the existing session (with omitted tier)
  // MUST fail closed with 400 INVALID_TIER instead of reusing stale custom tier state.
  activeConfig = {
    ...activeConfig,
    custom_tiers: [],
  };
  await assert.rejects(
    () => registry.spawnPersistentTurn({ task: 'after revoke', sessionId }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'INVALID_TIER',
  );
  assert.equal(rec.turns, 1);
  assert.equal(rec.status, 'idle');
  assert.equal(fake.log.followups.length, 1, 'revoked custom tier must never reach followup');
});

test('recoverPersistentSessionOnce accepts configured custom_tiers and rejects unknown or revoked tiers with 400 INVALID_TIER', async () => {
  let resumeCalls = 0;
  const fake = makeCtx({
    onResume({ options, buildAgent, setupCtx }) {
      resumeCalls += 1;
      const built = buildAgent(
        { sessionId: options.resumeSessionId, meta: { cwd: ISOLATED_HOME } },
        { cwd: ISOLATED_HOME, agentPreset: 'coder-preset' },
        [{ type: 'turn/end', data: { reason: { kind: 'completed' } } }],
      );
      return options.setup(setupCtx(built)).then(() => {
        fake.log.creates.push(built.record);
        return { agent: built.agent, async dispose() {} };
      });
    },
  });
  let activeConfig = {
    flash_model: 'flash-model',
    pro_model: 'pro-model',
    custom_tiers: [
      { id: 'qwen-coder', provider: 'ollama', model: 'qwen3:32b', preset: 'coder-preset' },
    ],
  };
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => activeConfig;

  const rec = await registry.recoverPersistentSessionOnce('session-custom-resume', {
    cwd: ISOLATED_HOME,
    tier: 'qwen-coder',
  });
  assert.equal(rec.tier, 'qwen-coder');
  assert.equal(rec.provider, 'ollama');
  assert.equal(rec.model, 'qwen3:32b');
  assert.equal(resumeCalls, 1);

  // Revoking the custom tier causes recovery for that tier to fail closed with 400 INVALID_TIER before agents.resume().
  activeConfig = { ...activeConfig, custom_tiers: [] };
  await assert.rejects(
    () => registry.recoverPersistentSessionOnce('session-custom-revoked', {
      cwd: ISOLATED_HOME,
      tier: 'qwen-coder',
    }),
    (err) => err instanceof HubRequestError && err.status === 400 && err.code === 'INVALID_TIER',
  );
  assert.equal(resumeCalls, 1, 'revoked custom tier must fail before agents.resume()');
});



test('cancelling a persistent turn during pre-turn whenIdle, model.select, or session.append never invokes followup and keeps session idle and reusable', async () => {
  const defer = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  for (const stage of ['whenIdle', 'modelSelect', 'sessionAppend']) {
    const fake = makeCtx();
    const registry = makeRegistry(fake);

    const turn1 = await registry.spawnPersistentSession({
      task: 'turn 1',
      cwd: ISOLATED_HOME,
      effort: 'high',
    });
    await turn1.promise;
    assert.equal(turn1.status, 'done');
    assert.equal(fake.log.followups.length, 1);

    const sessionId = turn1.sessionId;
    const rec = registry.persistentSessions.get(sessionId);
    const built = fake.agents.get(sessionId);
    const entered = defer();
    const release = defer();

    const origWhenIdle = built.agent.whenIdle.bind(built.agent);
    const origSelect = built.agent.model.select.bind(built.agent.model);
    const origAppend = built.session.append.bind(built.session);
    let armed = true;

    if (stage === 'whenIdle') {
      built.agent.whenIdle = async () => {
        if (armed) {
          armed = false;
          entered.resolve();
          await release.promise;
          return;
        }
        return origWhenIdle();
      };
    } else if (stage === 'modelSelect') {
      built.agent.model.select = async (sel) => {
        if (armed) {
          armed = false;
          entered.resolve();
          await release.promise;
          return origSelect(sel);
        }
        return origSelect(sel);
      };
    } else {
      built.session.append = async (type, data) => {
        if (armed) {
          armed = false;
          entered.resolve();
          await release.promise;
          return origAppend(type, data);
        }
        return origAppend(type, data);
      };
    }

    const selectsBefore = fake.log.modelSelects.length;
    const appendsBefore = fake.log.appends.length;

    const turn2 = await registry.spawnPersistentTurn({
      task: `cancelled during ${stage}`,
      sessionId,
      effort: 'max',
    });
    await entered.promise;

    await registry.cancel(turn2.id);
    assert.equal(turn2.status, 'cancelled', stage);
    assert.equal(rec.status, 'idle', `${stage}: session returns to idle on cancel`);

    release.resolve();
    await turn2.promise;

    assert.equal(fake.log.followups.length, 1, `${stage}: cancelled turn must never call followup`);
    if (stage === 'whenIdle') {
      assert.equal(fake.log.modelSelects.length, selectsBefore, 'whenIdle cancel must skip model.select');
      assert.equal(fake.log.appends.length, appendsBefore, 'whenIdle cancel must skip session.append');
    } else if (stage === 'modelSelect') {
      assert.equal(fake.log.appends.length, appendsBefore, 'model.select cancel must skip session.append');
    }
    assert.equal(rec.status, 'idle', `${stage}: session stays idle after cancelled attempt exits`);

    const turn3 = await registry.spawnPersistentTurn({
      task: `follow-up after ${stage} cancel`,
      sessionId,
      effort: 'high',
    });
    await turn3.promise;
    assert.equal(turn3.status, 'done', `${stage}: subsequent turn must succeed`);
    assert.equal(rec.status, 'idle');
    assert.equal(fake.log.followups.length, 2, `${stage}: only turn 1 and turn 3 invoke followup`);
  }
});

test('superseded persistent turn whose delayed session.append resolves during a newer turn does not invoke followup or disturb the newer turn', async () => {
  const defer = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  const fake = makeCtx();
  const registry = makeRegistry(fake);
  const turn1 = await registry.spawnPersistentSession({ task: 'turn 1', cwd: ISOLATED_HOME });
  await turn1.promise;
  const sessionId = turn1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  const built = fake.agents.get(sessionId);

  const entered = defer();
  const release = defer();
  const origAppend = built.session.append.bind(built.session);
  let blockNext = true;
  built.session.append = async (type, data) => {
    if (blockNext) {
      blockNext = false;
      entered.resolve();
      await release.promise;
      return origAppend(type, data);
    }
    return origAppend(type, data);
  };

  const turn2 = await registry.spawnPersistentTurn({ task: 'superseded turn 2', sessionId });
  await entered.promise;
  await registry.cancel(turn2.id);
  assert.equal(rec.status, 'idle');

  const turn3 = await registry.spawnPersistentTurn({ task: 'active turn 3', sessionId });
  await turn3.promise;
  assert.equal(turn3.status, 'done');

  release.resolve();
  await turn2.promise;

  assert.equal(fake.log.followups.length, 2);
  assert.deepEqual(fake.log.followups.map((f) => f.text), ['turn 1', 'active turn 3']);
  assert.equal(rec.status, 'idle');
});

test('late-resolving cancelled Turn 1 openAgentHandle does not overwrite or leak Turn 2 live rec.handle', async () => {
  const defer = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  const fake = makeCtx();
  const entered1 = defer();
  const release1 = defer();
  const origCreate = fake.ctx.agents.create.bind(fake.ctx.agents);
  let createCalls = 0;
  let handle1Disposes = 0;
  let handle2Disposes = 0;
  let handle1 = null;
  let handle2 = null;

  fake.ctx.agents.create = async (options) => {
    createCalls += 1;
    const callIndex = createCalls;
    if (callIndex === 1) {
      entered1.resolve();
      await release1.promise;
    }
    const created = await origCreate(options);
    const wrapped = {
      agent: created.agent,
      async dispose() {
        if (callIndex === 1) handle1Disposes += 1;
        if (callIndex === 2) handle2Disposes += 1;
        return created.dispose();
      },
    };
    if (callIndex === 1) handle1 = wrapped;
    if (callIndex === 2) handle2 = wrapped;
    return wrapped;
  };

  const registry = makeRegistry(fake);
  const turn1 = await registry.spawnPersistentSession({ task: 'turn 1', cwd: ISOLATED_HOME });
  await entered1.promise;

  const sessionId = turn1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(rec.handle, null);

  await registry.cancel(turn1.id);
  assert.equal(turn1.status, 'cancelled');
  assert.equal(rec.status, 'idle');

  const turn2 = await registry.spawnPersistentTurn({ task: 'turn 2', sessionId });
  await turn2.promise;
  assert.equal(turn2.status, 'done');
  assert.equal(rec.handle, handle2);
  assert.notEqual(handle2, null);

  release1.resolve();
  await turn1.promise;

  assert.notEqual(handle1, null);
  assert.equal(rec.handle, handle2, 'late Turn 1 create must not overwrite Turn 2 live handle');
  assert.equal(turn1.handle, null);
  assert.equal(handle1Disposes, 1, 'late Turn 1 handle must be disposed instead of leaked');
  assert.equal(handle2Disposes, 0, 'Turn 2 live handle must not be disposed');
  assert.deepEqual(fake.log.followups.map((f) => f.text), ['turn 2']);

  const turn3 = await registry.spawnPersistentTurn({ task: 'turn 3', sessionId });
  await turn3.promise;
  assert.equal(turn3.status, 'done');
  assert.equal(createCalls, 2, 'Turn 3 reuses Turn 2 live handle');
  assert.equal(rec.handle, handle2);
});

test('cancelled Turn 1 awaiting createWorktree does not mutate rec, write .degradation.json, or dispose Turn 2 handle', async () => {
  const defer = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  const worktreePath = join(ISOLATED_HOME, 'wt-cancel-race');
  const markerPath = `${worktreePath}.degradation.json`;
  const wtEntered = defer();
  const wtRelease = defer();
  const removedWorktrees = [];
  let followupCalls = 0;

  const fake = makeCtx({
    onFollowup({ emit, fail }) {
      followupCalls += 1;
      if (followupCalls === 1) {
        fail(new Error('SetNamedSecurityInfoW failed: Win32 5'));
        emit('turn/end', { reason: { kind: 'error' } });
        return;
      }
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'turn 2 ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({
    task: 'acl turn 1',
    cwd: ISOLATED_HOME,
    permission: 'auto',
    persistent: true,
    createWorktree: async () => {
      wtEntered.resolve();
      await wtRelease.promise;
      return { worktreePath, repoRoot: ISOLATED_HOME, cwd: worktreePath };
    },
    removeWorktree: async (wt) => {
      removedWorktrees.push(wt);
      return true;
    },
  });
  await wtEntered.promise;

  const sessionId = turn1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  await registry.cancel(turn1.id);
  assert.equal(turn1.status, 'cancelled');
  assert.equal(rec.status, 'idle');

  const turn2 = await registry.spawn({ task: 'healthy turn 2', sessionId, permission: 'auto' });
  await turn2.promise;
  assert.equal(turn2.status, 'done');
  const turn2Handle = rec.handle;
  assert.notEqual(turn2Handle, null);
  const disposesAfterTurn2 = fake.log.disposes;

  wtRelease.resolve();
  await turn1.promise;

  assert.equal(rec.worktreePath, null);
  assert.equal(rec.effectiveCwd, ISOLATED_HOME);
  assert.equal(rec.isolation, null);
  assert.equal(rec.degradedFrom, null);
  assert.equal(rec.dshSessionId, sessionId);
  assert.equal(existsSync(markerPath), false);
  assert.equal(removedWorktrees.length, 1);
  assert.equal(removedWorktrees[0]?.worktreePath, worktreePath);
  assert.equal(rec.handle, turn2Handle);
  assert.equal(fake.log.disposes, disposesAfterTurn2);
  assert.deepEqual(fake.log.followups.map((f) => f.text), ['acl turn 1', 'healthy turn 2']);
});

test('cancelling a persistent turn during wsRegistry.resolveByPath or create skips downstream workspace calls', async () => {
  const defer = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  for (const stage of ['resolveByPath', 'create']) {
    const fake = makeCtx();
    const entered = defer();
    const release = defer();
    const wsLog = { resolves: 0, creates: 0, attaches: [] };
    let blockNext = true;

    const origGet = fake.ctx.get.bind(fake.ctx);
    fake.ctx.get = (name) => {
      if (name === 'workspaceRegistry') {
        return {
          async resolveByPath() {
            wsLog.resolves += 1;
            if (blockNext && stage === 'resolveByPath') {
              blockNext = false;
              entered.resolve();
              await release.promise;
            }
            return null;
          },
          async create() {
            wsLog.creates += 1;
            if (blockNext && stage === 'create') {
              blockNext = false;
              entered.resolve();
              await release.promise;
            }
            return {
              async attachSession(sid) {
                wsLog.attaches.push(sid);
              },
            };
          },
        };
      }
      return origGet(name);
    };

    const registry = makeRegistry(fake);
    const turn1 = await registry.spawnPersistentSession({ task: `cancel during ${stage}`, cwd: ISOLATED_HOME });
    await entered.promise;

    const sessionId = turn1.sessionId;
    const rec = registry.persistentSessions.get(sessionId);
    await registry.cancel(turn1.id);
    assert.equal(turn1.status, 'cancelled', stage);
    assert.equal(rec.status, 'idle', stage);

    release.resolve();
    await turn1.promise;

    assert.equal(wsLog.resolves, 1, stage);
    assert.equal(wsLog.creates, stage === 'resolveByPath' ? 0 : 1, stage);
    assert.deepEqual(wsLog.attaches, [], stage);
    assert.equal(fake.log.followups.length, 0, stage);
    assert.equal(rec.status, 'idle', stage);
  }
});



test('resolvePersistedApprovalPolicy reads the newest approval/policy event from snapshotEvents or events', () => {
  assert.equal(typeof psessMod.resolvePersistedApprovalPolicy, 'function');
  const resolvePolicy = psessMod.resolvePersistedApprovalPolicy;

  assert.equal(resolvePolicy({
    snapshotEvents() {
      return [
        { type: 'approval/policy', data: { policy: 'ask' } },
        { type: 'turn/end', data: { reason: { kind: 'completed' } } },
        { type: 'approval/policy', data: { policy: 'never' } },
      ];
    },
  }), 'never');

  assert.equal(resolvePolicy({
    events: [
      { type: 'approval/policy', data: { policy: 'never' } },
      { type: 'approval/policy', data: { policy: 'ask' } },
    ],
  }), 'ask');

  assert.equal(resolvePolicy({ events: [{ type: 'turn/end', data: {} }] }), null);
  assert.equal(resolvePolicy({ events: [{ type: 'approval/policy', data: { policy: 'unknown' } }] }), null);
  assert.equal(resolvePolicy(undefined), null);
});

test('persistent session syncs approval/policy across deny -> deny -> abort -> wait -> deny without extra ask appends', async () => {
  let turnNo = 0;
  const fake = makeCtx({
    async onFollowup({ emit }) {
      turnNo += 1;
      if (turnNo === 1) {
        emit('approval/asked', { id: 'p-req-1', toolName: 'fl_bash', callId: 'pc1', reason: 'read-only bash' });
        emit('approval/decided', { id: 'p-req-1', outcome: 'rejected' });
      }
      emit('assistant/message', { message: { content: [{ type: 'text', text: `turn-${turnNo}` }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const t1 = await registry.spawn({
    task: 't1 deny',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'deny',
    persistent: true,
  });
  await t1.promise;
  const sessionId = t1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);

  assert.equal(t1.status, 'done');
  assert.equal(t1.blockedAction, null);
  assert.equal(t1.approvalDenials, 1);
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'never');

  const policyAppends = () => fake.log.appends
    .filter((a) => a.sessionId === sessionId && a.type === 'approval/policy')
    .map((a) => a.policy);
  assert.deepEqual(policyAppends(), ['never']);

  const t2 = await registry.spawn({ task: 't2 deny', sessionId, on_approval: 'deny' });
  await t2.promise;
  assert.equal(t2.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'never');
  assert.deepEqual(policyAppends(), ['never']);

  const t3 = await registry.spawn({ task: 't3 abort', sessionId, on_approval: 'abort' });
  await t3.promise;
  assert.equal(t3.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.deepEqual(policyAppends(), ['never', 'ask']);

  const t4 = await registry.spawn({ task: 't4 wait', sessionId, on_approval: 'wait' });
  await t4.promise;
  assert.equal(t4.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.deepEqual(policyAppends(), ['never', 'ask']);

  const t5 = await registry.spawn({ task: 't5 deny again', sessionId, on_approval: 'deny' });
  await t5.promise;
  assert.equal(t5.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'never');
  assert.deepEqual(policyAppends(), ['never', 'ask', 'never']);
});

test('recoverPersistentSessionOnce detects persisted approval/policy never and restores ask on the next abort turn', async () => {
  const fake = makeCtx({
    onResume({ options, buildAgent, setupCtx }) {
      const events = options.resumeSessionId === 'session-persisted-never'
        ? [
            { type: 'sandbox/mode', data: { mode: 'read-only' } },
            { type: 'approval/policy', data: { policy: 'never' } },
            { type: 'turn/end', data: { reason: { kind: 'completed' } } },
          ]
        : [
            { type: 'sandbox/mode', data: { mode: 'read-only' } },
            { type: 'turn/end', data: { reason: { kind: 'completed' } } },
          ];
      const built = buildAgent(
        { sessionId: options.resumeSessionId, meta: { cwd: ISOLATED_HOME } },
        { cwd: ISOLATED_HOME, agentPreset: 'flash-preset' },
        events,
      );
      return options.setup(setupCtx(built)).then(() => {
        fake.log.creates.push(built.record);
        return { agent: built.agent, async dispose() {} };
      });
    },
  });
  const registry = makeRegistry(fake);

  const recNever = await registry.recoverPersistentSessionOnce('session-persisted-never', { cwd: ISOLATED_HOME });
  assert.equal(resolvePersistedApprovalPolicy(recNever.handle?.agent?.session), 'never');

  const resumedTurn = await registry.spawnPersistentTurn({
    sessionId: 'session-persisted-never',
    task: 'now default abort',
    cwd: ISOLATED_HOME,
    on_approval: 'abort',
  });
  await resumedTurn.promise;
  assert.equal(resumedTurn.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(recNever.handle?.agent?.session), 'ask');
  assert.deepEqual(
    fake.log.appends
      .filter((a) => a.sessionId === 'session-persisted-never' && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['ask'],
  );

  const recClean = await registry.recoverPersistentSessionOnce('session-persisted-clean', { cwd: ISOLATED_HOME });
  assert.equal(resolvePersistedApprovalPolicy(recClean.handle?.agent?.session), null);
  const cleanTurn = await registry.spawnPersistentTurn({
    sessionId: 'session-persisted-clean',
    task: 'still abort',
    cwd: ISOLATED_HOME,
    on_approval: 'abort',
  });
  await cleanTurn.promise;
  assert.equal(resolvePersistedApprovalPolicy(recClean.handle?.agent?.session), 'ask');
  assert.deepEqual(
    fake.log.appends
      .filter((a) => a.sessionId === 'session-persisted-clean' && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['ask'],
  );

  // R8-4: second abort turn stays idempotent (no duplicate ask append)
  const cleanTurn2 = await registry.spawnPersistentTurn({
    sessionId: 'session-persisted-clean',
    task: 'second abort idempotent',
    cwd: ISOLATED_HOME,
    on_approval: 'abort',
  });
  await cleanTurn2.promise;
  assert.deepEqual(
    fake.log.appends
      .filter((a) => a.sessionId === 'session-persisted-clean' && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['ask'],
  );
});

test('spawnPersistentSession applies preset_readonly on turn 1 only when permission is read-only and preset is omitted', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake, { config: { preset_readonly: 'readonly-audit-preset' } });

  const ro = await registry.spawnPersistentSession({
    task: 'ro persistent',
    cwd: ISOLATED_HOME,
    tier: 'pro',
    permission: 'read-only',
  });
  await ro.promise;
  assert.equal(ro.preset, 'readonly-audit-preset');

  const rw = await registry.spawnPersistentSession({
    task: 'rw persistent',
    cwd: ISOLATED_HOME,
    tier: 'pro',
    permission: 'workspace-write',
  });
  await rw.promise;
  assert.equal(rw.preset, 'pro-preset');

  const explicit = await registry.spawnPersistentSession({
    task: 'explicit persistent',
    cwd: ISOLATED_HOME,
    tier: 'pro',
    permission: 'read-only',
    preset: 'explicit-preset',
  });
  await explicit.promise;
  assert.equal(explicit.preset, 'explicit-preset');
});

test('recreated handle after abortForBudget re-appends approval/policy never on the next deny turn', async () => {
  let turnNo = 0;
  const fake = makeCtx({
    async onFollowup({ emit }) {
      turnNo += 1;
      if (turnNo === 1) {
        emit('step/start', { turn: 1, step: 1 });
        emit('step/start', { turn: 1, step: 2 });
        return new Promise(() => {});
      }
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'turn 2 ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const t1 = await registry.spawn({
    task: 't1 budget stop under deny',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'deny',
    max_steps: 1,
    persistent: true,
  });
  const deadline = Date.now() + 4000;
  while (!t1.settled && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(t1.settled, true);
  assert.equal(t1.status, 'failed');
  assert.equal(t1.stopReason, 'budget_exceeded');

  const sessionId = t1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(rec.handle, null);
  assert.equal(fake.log.creates.length, 1);

  const appendsBeforeTurn2 = fake.log.appends.length;
  const t2 = await registry.spawn({
    task: 't2 deny on recreated handle',
    sessionId,
    on_approval: 'deny',
  });
  await t2.promise;

  assert.equal(t2.status, 'done');
  assert.equal(fake.log.creates.length, 2);
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'never');
  assert.deepEqual(
    fake.log.appends
      .slice(appendsBeforeTurn2)
      .filter((a) => a.sessionId === sessionId && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['never'],
  );
});

test('cancelled abort turn awaiting approval/policy ask leaves ask persisted, skips followup, and lets next deny turn append never', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const t1 = await registry.spawn({
    task: 't1 deny',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'deny',
    persistent: true,
  });
  await t1.promise;
  const sessionId = t1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'never');
  assert.equal(fake.log.followups.length, 1);

  let releaseAskAppend;
  const askGate = new Promise((resolve) => { releaseAskAppend = resolve; });
  let askAppendStarted = false;
  const originalAppend = rec.handle.agent.session.append.bind(rec.handle.agent.session);
  rec.handle.agent.session.append = async (type, data) => {
    const out = await originalAppend(type, data);
    if (type === 'approval/policy' && data?.policy === 'ask') {
      askAppendStarted = true;
      await askGate;
    }
    return out;
  };

  const t2 = await registry.spawn({
    task: 't2 abort cancelled during ask sync',
    sessionId,
    on_approval: 'abort',
  });
  while (!askAppendStarted) await new Promise((resolve) => setImmediate(resolve));

  await registry.cancel(t2.id);
  assert.equal(t2.status, 'cancelled');
  assert.equal(t2.settled, true);

  releaseAskAppend();
  await t2.promise;

  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.equal(fake.log.followups.length, 1);

  const t3 = await registry.spawn({
    task: 't3 deny after cancelled ask transition',
    sessionId,
    on_approval: 'deny',
  });
  await t3.promise;

  assert.equal(t3.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'never');
  assert.equal(fake.log.followups.length, 2);
  assert.deepEqual(
    fake.log.appends
      .filter((a) => a.sessionId === sessionId && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['never', 'ask', 'never'],
  );
});

test('failed append(never) keeps persisted ask intact and lets the next abort turn stay idempotent', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const t1 = await registry.spawn({
    task: 't1 abort seed',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'abort',
    persistent: true,
  });
  await t1.promise;
  const sessionId = t1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');

  let failNeverOnce = true;
  const originalAppend = rec.handle.agent.session.append.bind(rec.handle.agent.session);
  rec.handle.agent.session.append = async (type, data) => {
    if (failNeverOnce && type === 'approval/policy' && data?.policy === 'never') {
      failNeverOnce = false;
      throw new Error('disk full during approval/policy append');
    }
    return originalAppend(type, data);
  };

  const t2 = await registry.spawn({
    task: 't2 deny with failing append',
    sessionId,
    on_approval: 'deny',
  });
  await t2.promise;

  assert.equal(t2.status, 'failed');
  assert.match(t2.error, /disk full/);
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.equal(fake.log.followups.length, 1);

  const t3 = await registry.spawn({
    task: 't3 abort after failed deny',
    sessionId,
    on_approval: 'abort',
  });
  await t3.promise;

  assert.equal(t3.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.deepEqual(
    fake.log.appends
      .filter((a) => a.sessionId === sessionId && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['ask'],
  );
});

test('externally appended approval/policy never in session log triggers ask on the next abort turn', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const t1 = await registry.spawn({
    task: 't1 abort',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'abort',
    persistent: true,
  });
  await t1.promise;
  const sessionId = t1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);

  rec.handle.agent.session.events.push({ type: 'approval/policy', data: { policy: 'never' } });

  const appendsBefore = fake.log.appends.length;
  const t2 = await registry.spawn({ task: 't2 abort restores ask', sessionId, on_approval: 'abort' });
  await t2.promise;

  assert.equal(t2.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.deepEqual(
    fake.log.appends
      .slice(appendsBefore)
      .filter((a) => a.sessionId === sessionId && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['ask'],
  );
});

test('openAgentHandle ignores dead jobs: skips turnJob.handle when cancelled and preserves rec.handle on needs_input', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const existingHandle = { agent: { id: 'existing' }, async dispose() {} };
  const rec = createPersistentSessionRecord({ sessionId: 's-open-guard', cwd: ISOLATED_HOME });
  rec.status = 'running';
  rec.handle = existingHandle;
  rec.turnEpoch = 1;

  const cancelledJob = {
    id: 'job-cancelled',
    turnEpoch: 1,
    settled: false,
    _aborting: false,
    status: 'cancelled',
    handle: null,
  };
  rec.activeJob = cancelledJob;
  const openedCancelled = await registry.openAgentHandle(rec, {
    attemptCwd: ISOLATED_HOME,
    attemptSessionId: 's-open-guard',
    presetId: undefined,
    turnJob: cancelledJob,
  });
  assert.ok(openedCancelled);
  assert.equal(cancelledJob.handle, null);
  assert.equal(rec.handle, existingHandle);

  rec.turnEpoch = 2;
  const needsInputJob = {
    id: 'job-needs-input',
    turnEpoch: 2,
    settled: false,
    _aborting: false,
    status: 'needs_input',
    handle: null,
  };
  rec.activeJob = needsInputJob;
  const openedNeedsInput = await registry.openAgentHandle(rec, {
    attemptCwd: ISOLATED_HOME,
    attemptSessionId: 's-open-guard',
    presetId: undefined,
    turnJob: needsInputJob,
  });
  assert.ok(openedNeedsInput);
  assert.equal(needsInputJob.handle, null);
  assert.equal(rec.handle, existingHandle);
});

test('R7-7: persistent createWorktree rejecting after cancel preserves cancelled status and does not mutate rec', async () => {
  let rejectWorktree;
  let worktreeStarted = false;
  const fake = makeCtx({
    async onFollowup({ emit }) {
      emit('turn/end', { reason: { kind: 'error', message: 'SetNamedSecurityInfoW failed: Win32 5' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'persistent wt reject after cancel',
    cwd: ISOLATED_HOME,
    permission: 'auto',
    persistent: true,
    createWorktree: () => {
      worktreeStarted = true;
      return new Promise((_, reject) => { rejectWorktree = reject; });
    },
  });

  const deadline = Date.now() + 4000;
  while (!worktreeStarted && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(worktreeStarted, true);
  await registry.cancel(job.id);
  rejectWorktree(new Error('git worktree add failed late'));
  await job.promise;

  const rec = registry.persistentSessions.get(job.sessionId);
  assert.equal(job.settled, true);
  assert.equal(job.status, 'cancelled');
  assert.equal(job.stopReason, 'cancelled');
  assert.equal(job.error, 'cancelled by request');
  assert.equal(rec.worktreePath, null);
  assert.equal(rec.isolation, null);
});

test('R8-7: deny -> abort -> external write never -> abort appends [never, ask, ask]', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const t1 = await registry.spawn({
    task: 't1 deny',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'deny',
    persistent: true,
  });
  await t1.promise;
  const sessionId = t1.sessionId;
  const rec = registry.persistentSessions.get(sessionId);

  const t2 = await registry.spawn({ task: 't2 abort', sessionId, on_approval: 'abort' });
  await t2.promise;

  rec.handle.agent.session.events.push({ type: 'approval/policy', data: { policy: 'never' } });

  const t3 = await registry.spawn({ task: 't3 abort restores ask again', sessionId, on_approval: 'abort' });
  await t3.promise;

  assert.equal(t3.status, 'done');
  assert.equal(resolvePersistedApprovalPolicy(rec.handle?.agent?.session), 'ask');
  assert.deepEqual(
    fake.log.appends
      .filter((a) => a.sessionId === sessionId && a.type === 'approval/policy')
      .map((a) => a.policy),
    ['never', 'ask', 'ask'],
  );
});

test('Issue #12: after denial abort, reopen the existing log and retire its prompt sections', async () => {
  let resumed;
  const fake = makeCtx({
    async onResume({ options, buildAgent, setupCtx }) {
      const built = buildAgent(
        { sessionId: options.resumeSessionId },
        { cwd: ISOLATED_HOME, agentPreset: 'flash-preset' },
        [{ type: 'approval/policy', data: { policy: 'never' } }],
      );
      await options.setup(setupCtx(built));
      return { agent: built.agent, async dispose() {} };
    },
    async onFollowup({ emit, record }) {
      if (!fake.log.resumes.length) {
        emit('approval/asked', { id: 'a' });
        return;
      }
      const { listeners } = fake.agents.get(record.sessionId);
      resumed = await listeners['system-prompt/assemble'][1]({}, {}, async () => ({ sections: [] }));
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);
  const first = await registry.spawn({
    persistent: true, task: 'deny', cwd: ISOLATED_HOME, permission: 'read-only',
    on_approval: 'deny', max_approval_denials: 1, max_steps: 1,
  });
  await registry.wait(first.id, 2000);
  assert.equal(first.stopReason, 'approval_denied_loop');
  fake.ctx.agents.create = async () => { throw new Error('session already exists'); };
  const second = await registry.spawnPersistentTurn({
    sessionId: first.sessionId, task: 'resume', on_approval: 'abort',
  });
  await second.promise;
  assert.equal(second.status, 'done', second.error);
  assert.deepEqual(fake.log.resumes, [{ sessionId: first.sessionId }]);
  assert.equal(second.maxApprovalDenials, 5);
  assert.equal(fake.log.appends.at(-1).policy, 'ask');
  assert.equal(resumed.sections.length, 2);
  assert.ok(resumed.sections.every((s) => s.retire === true));
});

test('Issue #12: recoverPersistentSessionOnce installs worker prompt guidance on resumed handles', async () => {
  let assembledOnResume = null;
  const fake = makeCtx({
    onResume({ options, buildAgent, setupCtx }) {
      const built = buildAgent(
        { sessionId: options.resumeSessionId, meta: { cwd: ISOLATED_HOME } },
        { cwd: ISOLATED_HOME, agentPreset: 'flash-preset' },
        [{ type: 'turn/end', data: { reason: { kind: 'completed' } } }],
      );
      return options.setup(setupCtx(built)).then(() => {
        fake.log.creates.push(built.record);
        return { agent: built.agent, async dispose() {} };
      });
    },
    onFollowup: async ({ emit, record }) => {
      const built = fake.agents.get(record.sessionId);
      const chain = built.listeners['system-prompt/assemble'] ?? [];
      let idx = 0;
      const base = { sections: [{ name: 'base', order: 0, text: 'base' }], variables: {} };
      const run = async () => (idx >= chain.length ? base : chain[idx++](base, undefined, run));
      assembledOnResume = await run();
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'resumed ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const rec = await registry.recoverPersistentSessionOnce('session-issue12-resume', { cwd: ISOLATED_HOME });
  assert.ok(rec);
  const turn = await registry.spawnPersistentTurn({
    sessionId: 'session-issue12-resume',
    task: 'read-only resume audit',
    cwd: ISOLATED_HOME,
    permission: 'read-only',
    on_approval: 'deny',
    max_steps: 1,
  });
  await turn.promise;

  assert.equal(turn.status, 'done');
  const names = assembledOnResume.sections.filter((s) => !s.retire).map((s) => s.name);
  assert.match(assembledOnResume.sections.find((s) => s.name === 'dsh-crew:step-budget-final').text, /step 1 of 1/);
  assert.ok(names.includes('dsh-crew:readonly-deny-guidance'));
  assert.ok(names.includes('dsh-crew:step-budget-final'));
});
