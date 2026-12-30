// Batch 2b: `permission: 'auto'` must survive an ACL failure that the worker
// model answers with an escalation request.
//
// THE BUG. On Windows with `permission: 'auto'`, a tool hits
// `SetNamedSecurityInfoW failed (Win32 5)`; `applyJobEvent` records it, but the
// model's very next move is an `approval/asked` escalation to
// `danger-full-access`. Under the default `on_approval: 'abort'` the fast path
// settled the job as `stopReason: 'approval_required'` AND set `_aborting`, so
// `runAttempt` / `runPersistentAttempt` saw `job.settled || job._aborting` and
// returned `{ aclFailed: false }`. The temporary git-worktree fallback that
// `auto` exists FOR therefore never ran, and the task died for good.
//
// THE FIX. One narrow exception: when the attempt may still degrade AND an ACL
// failure is on record, an `approval/asked` becomes a cancellation of THIS
// attempt (`_aclDegrading`) instead of a terminal state, so the runner can move
// the work onto a temporary worktree. Every other shape keeps the exact
// fail-closed `approval_required` behaviour — the three negative tests below pin
// that down, including the "second attempt after degrading" case, which must not
// loop.
//
// Isolation: HOME / USERPROFILE point at a temp dir BEFORE src/hub/index.mjs is
// imported (it resolves ~/.config/dsh-crew at module scope), and the session
// permission ceiling is cleared so an inherited DSH_CREW_MAX_PERMISSION cannot
// change what these jobs are allowed to do. Nothing here may reach a real
// profile or the real ~/.config/dsh-crew/hub.json.
//
// The DSH runtime is faked (`ctx.agents`, `ctx.sessions`, `ctx.get`), because a
// real profile is exactly what a test must never touch. Everything these tests
// are about is the SHIPPED hub code: the two runners and the approval fast path.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-acl-approval-home-'));
const WORKSPACE = mkdtempSync(join(tmpdir(), 'dsh-crew-acl-approval-ws-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
const ORIG_MAX_PERMISSION = process.env.DSH_CREW_MAX_PERMISSION;

process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;
delete process.env.DSH_CREW_MAX_PERMISSION;

const { WorkerRegistry } = await import('../src/hub/index.mjs');

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  if (ORIG_MAX_PERMISSION === undefined) delete process.env.DSH_CREW_MAX_PERMISSION;
  else process.env.DSH_CREW_MAX_PERMISSION = ORIG_MAX_PERMISSION;
  rmSync(ISOLATED_HOME, { recursive: true, force: true });
  rmSync(WORKSPACE, { recursive: true, force: true });
});

// ---------- small async helpers ----------

/** A promise that never settles: "the turn is parked, waiting for an answer". */
const never = () => new Promise(() => {});

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Poll `predicate` until it is true or the budget runs out (returns its last value). */
async function until(predicate, timeoutMs = 4000, stepMs = 10) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(stepMs);
  }
  return predicate();
}

/** The exact message a real Windows sandbox failure carries in a tool result. */
const ACL_MESSAGE = 'SetNamedSecurityInfoW failed (Win32 5): C:\\repo\\src';

// ---------- fake hub context ----------

/**
 * Fake `ctx` for WorkerRegistry.
 *
 * `onFollowup({ emit, fail, record, agent, session, log })` decides what one
 * turn does. `emit(type, data)` raises a `session/event` exactly as the host
 * does, so the real listeners (`applyJobEvent`, the stall watchdog, the approval
 * fast path) run for real.
 *
 * THE ONE DETAIL THAT MATTERS HERE: `agent.cancel()` both records its cause AND
 * releases the turn's `whenIdle()` — a cancelled runtime wakes the attempt that
 * is parked on it, which is precisely the transition this fix depends on. A fake
 * `cancel()` that only recorded would make every degradation test time out.
 */
function makeCtx({ onFollowup } = {}) {
  const log = { creates: [], followups: [], appends: [], disposes: 0, flushes: 0, cancels: [] };

  const defaultTurn = (emit) => {
    emit('assistant/message', { message: { content: [{ type: 'text', text: 'ok' }] } });
    emit('turn/end', { reason: { kind: 'completed' } });
  };

  const buildAgent = (options) => {
    const record = {
      sessionId: options.sessionId,
      cwd: options.meta?.cwd ?? null,
      preset: options.meta?.agentPreset,
      followups: 0,
      cancels: [],
      pending: null,
    };
    const listeners = {};
    const session = {
      header: { cwd: record.cwd },
      events: [],
      async append(type, data) {
        this.events.push({ type, data });
        log.appends.push({ type, mode: data?.mode, policy: data?.policy, sessionId: options.sessionId });
      },
    };
    const emit = (type, data) => {
      for (const fn of listeners['session/event'] ?? []) fn(session, { type, data });
    };
    const fail = (error) => {
      for (const fn of listeners['agent/error'] ?? []) fn({ error });
    };
    // The resolver of the CURRENT turn's `whenIdle()` promise. `cancel()` and a
    // finished script both release it; whichever runs first wins, exactly like a
    // real runtime (a resolve is idempotent, so a late second call is a no-op).
    let release = null;
    const agent = {
      session,
      id: options.sessionId,
      async whenIdle() { await record.pending; },
      followup(message) {
        record.followups += 1;
        log.followups.push({ sessionId: options.sessionId, cwd: record.cwd, text: message?.content?.[0]?.text ?? null });
        record.pending = new Promise((resolve) => { release = resolve; });
        Promise.resolve()
          .then(() => (onFollowup
            ? onFollowup({ emit, fail, record, agent, session, log })
            : defaultTurn(emit)))
          .catch(() => {})
          .then(() => {
            const done = release;
            release = null;
            if (done !== null) done();
          });
      },
      cancel(cause) {
        record.cancels.push(cause);
        log.cancels.push(cause);
        // A real DSH runtime resolves the pending idle wait on cancel; without
        // this the attempt would hang and no degradation could ever happen.
        const done = release;
        release = null;
        if (done !== null) done();
      },
    };
    return { record, agent, listeners, session };
  };

  const ctx = {
    logger: { warn() {}, info() {} },
    get(name) {
      if (name === 'agentPresets') {
        return {
          async resolve(id) { return { id: id ?? 'builtin-default' }; },
          async mount() {},
        };
      }
      return undefined;
    },
    sessions: { async flush() { log.flushes += 1; } },
    agents: {
      async create(options) {
        const built = buildAgent(options);
        log.creates.push({ sessionId: options.sessionId, cwd: options.meta?.cwd ?? null });
        await options.setup({
          agent: { session: built.session, id: built.record.sessionId },
          on(name, fn) { (built.listeners[name] ??= []).push(fn); },
        });
        return {
          agent: built.agent,
          async dispose() { log.disposes += 1; },
        };
      },
    },
  };

  return { ctx, log };
}

/** A registry whose reaper timer is off and whose tier bindings are pinned. */
function makeRegistry(fake) {
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({
    preset_flash: 'acl-approval-flash-preset',
    preset_pro: 'acl-approval-pro-preset',
    flash_model: 'acl-approval-flash-model',
    pro_model: 'acl-approval-pro-model',
  });
  return registry;
}

/** A `createWorktree` mock that records every call and hands back a temp path. */
function worktreeMock(worktreePath, calls) {
  return async ({ cwd, jobId }) => {
    calls.push({ cwd, jobId });
    return { worktreePath, repoRoot: ISOLATED_HOME, cwd: worktreePath };
  };
}

/** The cancel causes the hub handed to the runtime, in order. */
function cancelReasons(fake) {
  return fake.log.cancels.map((cause) => cause?.reason ?? null);
}

/**
 * Compare two paths the way the hub's own canonicalisation would: separators
 * normalised, and case-insensitive on Windows (where `C:\Temp\x` and
 * `c:\temp\x` name the same directory). A strict `===` here would fail on a
 * platform detail rather than on the behaviour under test.
 */
function samePath(a, b) {
  const norm = (p) => {
    const s = String(p ?? '').replace(/\\/g, '/').replace(/\/+$/, '');
    return process.platform === 'win32' ? s.toLowerCase() : s;
  };
  return norm(a) === norm(b);
}

// ---------- 1. one-shot `auto`: degrade instead of approval_required ----------

test('one-shot auto: an ACL failure followed by an escalation degrades to a worktree and finishes', async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-oneshot');
  const worktreeCalls = [];

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (samePath(record.cwd, worktreePath)) {
        // The retried attempt runs in the worktree and simply succeeds.
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'patched in the worktree' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      // 1. the sandbox really failed,
      emit('tool/call', { name: 'bash', callId: 'c1' });
      emit('tool/result', { callId: 'c1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      // 2. and the model reacts by asking for danger-full-access.
      emit('approval/asked', {
        id: 'req-1', toolName: 'bash', callId: 'c1', reason: 'need danger-full-access to write',
      });
      // Nobody will ever answer: the approval fast path is what owns this turn.
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'patch the ACL failure',
    cwd: WORKSPACE,
    permission: 'auto',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    stall_timeout_sec: 0,
  });
  await job.promise;
  assert.equal(await until(() => job.settled, 4000), true, 'the job must reach a terminal state');

  // The escalation became a DEGRADATION, never an approval abort.
  assert.ok(cancelReasons(fake).includes('windows_acl_degrade'),
    `expected a windows_acl_degrade cancel, got ${JSON.stringify(cancelReasons(fake))}`);
  assert.equal(cancelReasons(fake).includes('approval_required'), false,
    'the escalation must not be answered with an approval_required abort');
  assert.notEqual(job.stopReason, 'approval_required', 'the job must not fail closed under permission: auto');

  // The worktree fallback ran exactly once, on the retry.
  assert.equal(worktreeCalls.length, 1, 'the auto worktree fallback must run');
  assert.equal(samePath(worktreeCalls[0].cwd, WORKSPACE), true, 'the worktree is created from the caller workspace');
  assert.equal(fake.log.creates.length, 2, 'the degraded turn re-ran on a new runtime');
  assert.equal(samePath(fake.log.creates[1].cwd, worktreePath), true, 'the retry runs IN the worktree');

  // And the retry's own result is what the caller sees.
  assert.equal(job.status, 'done', `the retried turn must succeed: ${job.error}`);
  assert.equal(job.stopReason, 'completed');
  assert.equal(job.result, 'patched in the worktree');
  assert.equal(job.isolation, 'git-worktree');
  assert.equal(samePath(job.worktree_path, worktreePath), true);
  assert.equal(job.degraded_from, 'workspace-write', 'never escalated to full access');
  assert.equal(job.blockedAction, null, 'the escalation that triggered the degrade is cleared');
});

// ---------- 2. persistent `auto`: the same, through the record ----------

test('persistent auto: an ACL failure followed by an escalation degrades the session to a worktree', async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-persistent');
  const worktreeCalls = [];

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (samePath(record.cwd, worktreePath)) {
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'done in the worktree' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      emit('tool/call', { name: 'bash', callId: 'p1' });
      emit('tool/result', { callId: 'p1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', {
        id: 'req-p1', toolName: 'bash', callId: 'p1', reason: 'need danger-full-access to write',
      });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const turn = await registry.spawn({
    persistent: true,
    task: 'patch the ACL failure',
    cwd: WORKSPACE,
    permission: 'auto',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    turnTimeoutMs: 0,
    stall_timeout_sec: 0,
  });
  const sessionId = turn.sessionId;
  await turn.promise;
  assert.equal(await until(() => turn.settled, 4000), true, 'the turn must reach a terminal state');

  assert.ok(cancelReasons(fake).includes('windows_acl_degrade'),
    `expected a windows_acl_degrade cancel, got ${JSON.stringify(cancelReasons(fake))}`);
  assert.equal(cancelReasons(fake).includes('approval_required'), false,
    'a persistent auto turn must not abort with approval_required');
  assert.notEqual(turn.stopReason, 'approval_required');

  assert.equal(worktreeCalls.length, 1, 'the session degrades onto a worktree exactly once');
  assert.equal(worktreeCalls[0].jobId, sessionId, 'the worktree is keyed by the caller-facing session id');
  assert.equal(fake.log.creates.length, 2, 'the degraded turn re-ran on a new runtime');
  assert.equal(samePath(fake.log.creates[1].cwd, worktreePath), true, 'the retried runtime is opened IN the worktree');
  assert.equal(fake.log.creates[1].sessionId, `${sessionId}-wt`);

  assert.equal(turn.status, 'done', `the retried turn must succeed: ${turn.error}`);
  assert.equal(turn.stopReason, 'completed');
  assert.equal(turn.result, 'done in the worktree');
  assert.equal(turn.isolation, 'git-worktree');
  assert.equal(samePath(turn.worktree_path, worktreePath), true);
  assert.equal(turn.blockedAction, null);

  // The session record keeps the caller identity and reports the degradation.
  const rec = registry.persistentSessions.get(sessionId);
  assert.ok(rec, 'the persistent record still exists');
  assert.equal(samePath(rec.cwd, WORKSPACE), true, 'the caller-facing cwd is untouched');
  assert.equal(rec.isolation, 'git-worktree');
  assert.equal(samePath(rec.effectiveCwd, worktreePath), true);
  assert.equal(rec.status, 'idle', 'the session is handed back to idle');
});

// ---------- 3. NEGATIVE: a non-`auto` permission keeps failing closed ----------

test('workspace-write: an ACL failure plus an escalation still settles as approval_required, no worktree', async () => {
  const worktreeCalls = [];
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('tool/call', { name: 'bash', callId: 'c3' });
      emit('tool/result', { callId: 'c3', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', {
        id: 'req-3', toolName: 'bash', callId: 'c3', reason: 'need danger-full-access to write',
      });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'write with ACL trouble',
    cwd: WORKSPACE,
    permission: 'workspace-write',
    createWorktree: async (args) => { worktreeCalls.push(args); throw new Error('must not be called'); },
    stall_timeout_sec: 0,
  });
  await job.promise;
  assert.equal(await until(() => job.settled, 4000), true, 'the job must reach a terminal state');

  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'approval_required', 'only permission: auto may degrade');
  assert.match(job.error, /approval required for bash/);
  assert.deepEqual(job.blockedAction, {
    id: 'req-3', toolName: 'bash', callId: 'c3', reason: 'need danger-full-access to write',
  });
  assert.equal(worktreeCalls.length, 0, 'no worktree may be created outside permission: auto');
  assert.equal(cancelReasons(fake).at(-1), 'approval_required', 'the runtime is cancelled for the approval abort');
  assert.equal(cancelReasons(fake).includes('windows_acl_degrade'), false);
  assert.equal(fake.log.creates.length, 1, 'no retry runtime was built');
});

// ---------- 4. NEGATIVE: `auto` + escalation WITHOUT any ACL failure ----------

test('auto without an ACL failure: an ordinary escalation still fails closed, no worktree', async () => {
  const worktreeCalls = [];
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      // Nothing in here is an ACL failure: the model merely wants to run curl.
      emit('tool/call', { name: 'bash', callId: 'c4' });
      emit('approval/asked', { id: 'req-4', toolName: 'bash', callId: 'c4', reason: 'wants to run curl' });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'curl something',
    cwd: WORKSPACE,
    permission: 'auto',
    createWorktree: async (args) => { worktreeCalls.push(args); throw new Error('must not be called'); },
    stall_timeout_sec: 0,
  });
  await job.promise;
  assert.equal(await until(() => job.settled, 4000), true, 'the job must reach a terminal state');

  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'approval_required', 'auto is not a blanket approval bypass');
  assert.match(job.error, /wants to run curl/);
  assert.equal(worktreeCalls.length, 0, 'no ACL failure means no relocation');
  assert.equal(cancelReasons(fake).includes('windows_acl_degrade'), false);
  assert.equal(cancelReasons(fake).at(-1), 'approval_required');
});

// ---------- 5. NEGATIVE: no second degrade after the worktree retry ----------

test('auto after degrading once: an escalation in the worktree still fails closed, and never loops', async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-once-only');
  const worktreeCalls = [];
  let worktreeTurns = 0;

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (samePath(record.cwd, worktreePath)) {
        worktreeTurns += 1;
        // The retried attempt hits the same wall: ACL text AND an escalation.
        emit('tool/call', { name: 'bash', callId: 'w1' });
        emit('tool/result', { callId: 'w1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
        emit('approval/asked', {
          id: 'req-5b', toolName: 'bash', callId: 'w1', reason: 'need danger-full-access in the worktree',
        });
        return never();
      }
      emit('tool/call', { name: 'bash', callId: 'c5' });
      emit('tool/result', { callId: 'c5', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', {
        id: 'req-5a', toolName: 'bash', callId: 'c5', reason: 'need danger-full-access to write',
      });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'patch it, wherever it lands',
    cwd: WORKSPACE,
    permission: 'auto',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    stall_timeout_sec: 0,
  });
  await job.promise;
  assert.equal(await until(() => job.settled, 4000), true, 'the job must reach a terminal state');

  assert.equal(worktreeTurns, 1, 'the retried attempt really ran in the worktree');
  assert.equal(worktreeCalls.length, 1, 'degradation happens at most ONCE per job');
  assert.equal(cancelReasons(fake).filter((r) => r === 'windows_acl_degrade').length, 1,
    'exactly one degradation cancel: the second escalation must not degrade again');
  assert.equal(cancelReasons(fake).at(-1), 'approval_required',
    'the exhausted retry falls back to the fail-closed approval abort');

  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'approval_required');
  assert.match(job.error, /approval required for bash/);
  assert.equal(job.isolation, 'git-worktree', 'the job still reports where it ran');
  assert.equal(samePath(job.worktree_path, worktreePath), true, 'and the worktree it degraded onto');
  assert.equal(fake.log.creates.length, 2, 'no third runtime was built');
});

test('persistent auto after degrading on turn 1: turn 2 escalation in worktree fails closed with approval_required', async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-persistent-turn2');
  const worktreeCalls = [];
  let turnNumber = 0;

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      turnNumber += 1;
      if (turnNumber === 1) {
        emit('tool/call', { name: 'bash', callId: 'pt1' });
        emit('tool/result', { callId: 'pt1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
        emit('approval/asked', {
          id: 'req-pt1', toolName: 'bash', callId: 'pt1', reason: 'need danger-full-access to write',
        });
        return never();
      }
      if (turnNumber === 2 && samePath(record.cwd, worktreePath)) {
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'turn 1 succeeded in worktree' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      // Turn 2 on the already-degraded persistent session hits ACL + approval/asked.
      emit('tool/call', { name: 'bash', callId: 'pt2' });
      emit('tool/result', { callId: 'pt2', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', {
        id: 'req-pt2', toolName: 'bash', callId: 'pt2', reason: 'need danger-full-access on turn 2',
      });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const turn1 = await registry.spawn({
    persistent: true,
    task: 'turn 1 degrades to worktree',
    cwd: WORKSPACE,
    permission: 'auto',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    turnTimeoutMs: 0,
    stall_timeout_sec: 0,
  });
  await turn1.promise;
  assert.equal(turn1.status, 'done');
  assert.equal(turn1.isolation, 'git-worktree');
  assert.equal(worktreeCalls.length, 1);

  const turn2 = await registry.spawn({
    sessionId: turn1.sessionId,
    task: 'turn 2 hits approval_required in worktree',
    cwd: WORKSPACE,
    permission: 'auto',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    turnTimeoutMs: 0,
    stall_timeout_sec: 0,
  });
  await turn2.promise;
  assert.equal(await until(() => turn2.settled, 4000), true, 'turn 2 must settle');

  assert.equal(worktreeCalls.length, 1, 'already-degraded persistent session must not create another worktree');
  assert.equal(turn2.status, 'failed');
  assert.equal(turn2.stopReason, 'approval_required');
  assert.match(turn2.error, /approval required for bash/);
  assert.equal(cancelReasons(fake).filter((r) => r === 'windows_acl_degrade').length, 1);
  assert.equal(cancelReasons(fake).at(-1), 'approval_required');
});

test("one-shot auto + on_approval: 'deny' degrades on ACL failure and re-applies approval/policy never on worktree retry", async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-oneshot-deny');
  const worktreeCalls = [];

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (samePath(record.cwd, worktreePath)) {
        emit('tool/call', { name: 'fl_bash', callId: 'wt-1' });
        emit('approval/asked', { id: 'req-wt-1', toolName: 'fl_bash', callId: 'wt-1', reason: 'network blocked' });
        emit('approval/decided', { id: 'req-wt-1', outcome: 'rejected' });
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'finished in worktree under deny' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      emit('tool/call', { name: 'bash', callId: 'c1' });
      emit('tool/result', { callId: 'c1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', { id: 'req-acl-1', toolName: 'bash', callId: 'c1', reason: 'need danger-full-access' });
      emit('approval/decided', { id: 'req-acl-1', outcome: 'rejected' });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'patch under deny',
    cwd: WORKSPACE,
    permission: 'auto',
    on_approval: 'deny',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    stall_timeout_sec: 0,
  });
  await job.promise;
  assert.equal(await until(() => job.settled, 4000), true);

  assert.equal(worktreeCalls.length, 1);
  assert.equal(fake.log.creates.length, 2);
  assert.deepEqual(cancelReasons(fake), ['windows_acl_degrade']);
  assert.equal(job.status, 'done', `expected done after worktree retry, got ${job.status}: ${job.error}`);
  assert.equal(job.isolation, 'git-worktree');
  assert.equal(job.blockedAction, null);
  assert.equal(job.approvalDenials, 1);
  assert.equal(job.deniedApprovals.length, 1);
  assert.equal(job.deniedApprovals[0].id, 'req-wt-1');

  const firstPolicyAppends = fake.log.appends.filter((a) => a.sessionId === fake.log.creates[0].sessionId && a.type === 'approval/policy');
  const retryPolicyAppends = fake.log.appends.filter((a) => a.sessionId === fake.log.creates[1].sessionId && a.type === 'approval/policy');
  assert.deepEqual(firstPolicyAppends.map((a) => a.policy), ['never']);
  assert.deepEqual(retryPolicyAppends.map((a) => a.policy), ['never']);
});

test("persistent auto + on_approval: 'deny' degrades onto -wt session and re-applies approval/policy never", async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-persistent-deny');
  const worktreeCalls = [];

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (samePath(record.cwd, worktreePath)) {
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'persistent worktree ok' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      emit('tool/call', { name: 'bash', callId: 'pd1' });
      emit('tool/result', { callId: 'pd1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', { id: 'req-pd1', toolName: 'bash', callId: 'pd1', reason: 'need danger-full-access' });
      emit('approval/decided', { id: 'req-pd1', outcome: 'rejected' });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const turn = await registry.spawn({
    persistent: true,
    task: 'persistent auto deny',
    cwd: WORKSPACE,
    permission: 'auto',
    on_approval: 'deny',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    turnTimeoutMs: 0,
    stall_timeout_sec: 0,
  });
  await turn.promise;
  assert.equal(await until(() => turn.settled, 4000), true);

  assert.equal(worktreeCalls.length, 1);
  assert.equal(turn.status, 'done', `expected done after persistent worktree retry: ${turn.error}`);
  assert.equal(turn.isolation, 'git-worktree');
  assert.equal(turn.approvalDenials, 0);
  assert.equal(turn.blockedAction, null);

  const rec = registry.persistentSessions.get(turn.sessionId);
  assert.equal(rec.dshSessionId, `${turn.sessionId}-wt`);

  const wtPolicyAppends = fake.log.appends.filter((a) => a.sessionId === `${turn.sessionId}-wt` && a.type === 'approval/policy');
  assert.deepEqual(wtPolicyAppends.map((a) => a.policy), ['never']);
});

test("Issue #12: auto + on_approval: 'deny' resets consecutiveApprovalDenials on worktree degrade retry", async () => {
  const worktreePath = join(ISOLATED_HOME, 'wt-oneshot-deny-streak');
  const worktreeCalls = [];

  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (samePath(record.cwd, worktreePath)) {
        // 3 consecutive denials in the worktree (< limit 5) would have tripped if pre-degrade streak leaked
        for (let i = 1; i <= 3; i += 1) {
          emit('step/start', { turn: 1, step: i });
          emit('tool/call', { name: 'fl_bash', callId: `wt-s-${i}` });
          emit('approval/asked', { id: `req-wt-s-${i}`, toolName: 'fl_bash', callId: `wt-s-${i}`, reason: 'denied' });
          emit('approval/decided', { id: `req-wt-s-${i}`, outcome: 'rejected' });
          emit('tool/result', { callId: `wt-s-${i}`, error: 'approval rejected' });
          emit('step/end', { turn: 1, step: i });
        }
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'completed after streak reset' }] } });
        emit('turn/end', { reason: { kind: 'completed' } });
        return;
      }
      // 3 denials on first attempt, then ACL failure triggers worktree degrade
      for (let i = 1; i <= 3; i += 1) {
        emit('step/start', { turn: 1, step: i });
        emit('tool/call', { name: 'fl_bash', callId: `pre-${i}` });
        emit('approval/asked', { id: `req-pre-${i}`, toolName: 'fl_bash', callId: `pre-${i}`, reason: 'denied' });
        emit('approval/decided', { id: `req-pre-${i}`, outcome: 'rejected' });
        emit('tool/result', { callId: `pre-${i}`, error: 'approval rejected' });
        emit('step/end', { turn: 1, step: i });
      }
      emit('tool/call', { name: 'bash', callId: 'acl-1' });
      emit('tool/result', { callId: 'acl-1', error: { name: 'Win32Error', message: ACL_MESSAGE } });
      emit('approval/asked', { id: 'req-acl-s1', toolName: 'bash', callId: 'acl-1', reason: 'need danger-full-access' });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'auto deny streak reset on degrade',
    cwd: WORKSPACE,
    permission: 'auto',
    on_approval: 'deny',
    createWorktree: worktreeMock(worktreePath, worktreeCalls),
    stall_timeout_sec: 0,
  });
  await job.promise;
  assert.equal(await until(() => job.settled, 4000), true);

  assert.equal(worktreeCalls.length, 1);
  assert.equal(job.status, 'done', `worktree retry must reset denial streak: ${job.error}`);
  assert.equal(job.approvalDenials, 3);
  assert.equal(job.consecutiveApprovalDenials, 3);
});
