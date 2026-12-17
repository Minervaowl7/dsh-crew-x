// Phase 1 hub resilience: the four failure modes that used to wedge a worker.
//
//   1. BOUNDED DISPOSE     a `handle.dispose()` that never settles must not hang a
//                          cancel, a stall abort, or a hub shutdown — and the
//                          overrun must be OBSERVABLE on the job view.
//   2. NO-EVENT WATCHDOG   a worker that goes silent is reclaimed; one that keeps
//                          emitting session events is not. `0` disables it.
//   3. approval/asked      an unattended escalation fails closed in SECONDS under
//                          the default `on_approval: 'abort'`; `'wait'` records it
//                          and lets the turn finish.
//   4. OBSERVABILITY       modifiedFiles / lastTool / reasoning tokens / duration.
//
// The DSH runtime is faked (`ctx.agents`, `ctx.sessions`, `ctx.get`), because a
// real profile is exactly what a test must never touch. Everything these tests
// are about is the SHIPPED hub code: WorkerRegistry's lifecycle guards and the
// pure helpers re-exported from src/hub/job-guards.mjs.
//
// Isolation: HOME / USERPROFILE point at a temp dir BEFORE src/hub/index.mjs is
// imported (it resolves ~/.config/dsh-crew at module scope), and the session
// permission ceiling is cleared so an inherited DSH_CREW_MAX_PERMISSION cannot
// change what these jobs are allowed to do.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-resilience-home-'));
const WORKSPACE = mkdtempSync(join(tmpdir(), 'dsh-crew-resilience-ws-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
const ORIG_MAX_PERMISSION = process.env.DSH_CREW_MAX_PERMISSION;

process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;
delete process.env.DSH_CREW_MAX_PERMISSION;

const {
  WorkerRegistry,
  DEFAULT_DISPOSE_TIMEOUT_MS,
  DEFAULT_STALL_TIMEOUT_SEC,
  DISPOSE_TIMEOUT_WARNING,
  WRITE_TOOLS,
  disposeHandleBounded,
  isLoopbackRequest,
  pendingWritePath,
  resolveDefaultEffort,
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
} = await import('../src/hub/index.mjs');
// The same guards are also importable directly; the hub re-exports them so
// callers (and these tests) keep one entry point.
const guards = await import('../src/hub/job-guards.mjs');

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

/** A promise that never settles: "the runtime is wedged / waiting forever". */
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

// ---------- fake hub context ----------

/**
 * Fake `ctx` for WorkerRegistry.
 *
 * `onFollowup({ emit, record, agent, session, log })` decides what one turn does.
 * `emit(type, data)` raises a `session/event` exactly as the host does, so a test
 * drives the real listeners (`applyJobEvent`, the stall watchdog, the approval
 * fast path) without a DSH profile.
 *
 * `dispose` replaces the handle's `dispose()` — the hooked one is how a wedged
 * teardown is simulated. `agents` keeps every built agent so a test can raise a
 * LATE event after the job already settled.
 */
function makeCtx({ onFollowup, dispose } = {}) {
  const log = { creates: [], followups: [], appends: [], disposes: 0, flushes: 0, cancels: [], modelSelectCalls: [] };
  const agents = new Map();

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
    // The active model selection, as the runtime's `agent.model.current()`
    // reports it: initialised from the `agentOptions` handed to create().
    let activeModel = options.agentOptions === undefined ? undefined : { ...options.agentOptions };
    const listeners = {};
    const session = {
      header: { cwd: record.cwd },
      events: [],
      async append(type, data) {
        log.appends.push({ type, mode: data?.mode, sessionId: options.sessionId });
      },
    };
    const emit = (type, data) => {
      for (const fn of listeners['session/event'] ?? []) fn(session, { type, data });
    };
    const agent = {
      session,
      id: options.sessionId,
      model: {
        current() { return activeModel === undefined ? undefined : { ...activeModel }; },
        select(sel) {
          log.modelSelectCalls.push({ sessionId: options.sessionId, ...sel });
          activeModel = { ...sel };
        },
      },
      async whenIdle() { await record.pending; },
      followup(message) {
        record.followups += 1;
        log.followups.push({ sessionId: options.sessionId, text: message?.content?.[0]?.text ?? null });
        record.pending = Promise.resolve()
          .then(() => (onFollowup
            ? onFollowup({ emit, record, agent, session, log })
            : defaultTurn(emit)))
          .catch(() => {});
      },
      cancel(cause) {
        record.cancels.push(cause);
        log.cancels.push(cause);
      },
    };
    agents.set(options.sessionId, { emit, record, agent, session, listeners });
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
        log.creates.push(built.record);
        await options.setup({
          agent: { session: built.session, id: built.record.sessionId },
          on(name, fn) { (built.listeners[name] ??= []).push(fn); },
        });
        return {
          agent: built.agent,
          async dispose() {
            log.disposes += 1;
            if (dispose !== undefined) return dispose();
            return undefined;
          },
        };
      },
    },
  };

  return { ctx, log, agents };
}

/** A registry whose reaper timer is off and whose tier bindings are pinned. */
function makeRegistry(fake, options = {}) {
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0, ...options });
  registry.getConfig = () => ({
    preset_flash: 'resilience-flash-preset',
    preset_pro: 'resilience-pro-preset',
    flash_model: 'flash-model',
    pro_model: 'pro-model',
  });
  return registry;
}

/** A turn that touches the workspace once and then goes completely silent. */
function silentAfterOneToolCall({ emit }) {
  emit('tool/call', { name: 'bash', callId: 'c1' });
  return never();
}

// ---------- 0. the guard surface ----------

test('the hub re-exports the lifecycle guards, so callers have one entry point', () => {
  for (const key of [
    'DEFAULT_DISPOSE_TIMEOUT_MS',
    'DEFAULT_STALL_TIMEOUT_SEC',
    'DISPOSE_TIMEOUT_WARNING',
    'WRITE_TOOLS',
    'disposeHandleBounded',
    'pendingWritePath',
    'resolveOnApproval',
    'resolveOptionalCount',
    'resolveStallTimeoutSec',
    'settleJob',
  ]) {
    assert.ok(key in guards, `src/hub/job-guards.mjs must export ${key}`);
  }
  // Identity, not just presence: a second module instance would break identity
  // checks (the realm rule the hub file documents).
  assert.equal(guards.disposeHandleBounded, disposeHandleBounded);
  assert.equal(guards.settleJob, settleJob);
  assert.equal(guards.resolveStallTimeoutSec, resolveStallTimeoutSec);
  assert.equal(guards.WRITE_TOOLS, WRITE_TOOLS);
  assert.equal(DEFAULT_DISPOSE_TIMEOUT_MS, 5_000);
  assert.equal(DEFAULT_STALL_TIMEOUT_SEC, 180);
  assert.match(DISPOSE_TIMEOUT_WARNING, /timed out/);
});

test('pure resolvers: whole seconds, disabled budgets, and fall-through on garbage', () => {
  // `resolveStallTimeoutSec` floors (`Math.floor(n)`), which is WHY the tests
  // below pass `stall_timeout_sec: 1` and never a fraction: a fractional budget
  // would silently become a whole second anyway.
  assert.equal(resolveStallTimeoutSec([{ value: 1.9 }]), 1, 'only whole seconds survive');
  assert.equal(resolveStallTimeoutSec([{ value: 1 }]), 1);
  assert.equal(resolveStallTimeoutSec([{ value: 0 }]), 0, 'an explicit 0 disables the watchdog');
  assert.equal(resolveStallTimeoutSec([{ value: -5 }, { value: 2 }]), 2, 'a negative budget falls through');
  assert.equal(resolveStallTimeoutSec([{ value: '3' }]), 3, 'a numeric string is a budget');
  assert.equal(resolveStallTimeoutSec([{ value: '' }, { value: '   ' }, { value: null }]), DEFAULT_STALL_TIMEOUT_SEC);
  assert.equal(resolveStallTimeoutSec([{ value: Number.NaN }], 7), 7, 'NaN falls through to the fallback');
  assert.equal(resolveStallTimeoutSec([]), DEFAULT_STALL_TIMEOUT_SEC);

  // Approval policy is fail-closed: anything unrecognised degrades to 'abort',
  // so a typo can never produce an indefinite wait.
  assert.equal(resolveOnApproval([{ value: 'WAIT' }]), 'wait');
  assert.equal(resolveOnApproval([{ value: ' Abort ' }]), 'abort');
  assert.equal(resolveOnApproval([{ value: 'nonsense' }]), 'abort');
  assert.equal(resolveOnApproval([{ value: undefined }, { value: 'wait' }]), 'wait');
  assert.equal(resolveOnApproval([]), 'abort');

  assert.equal(resolveOptionalCount([{ value: 12.7 }]), 12);
  assert.equal(resolveOptionalCount([{ value: 0 }]), null);
  assert.equal(resolveOptionalCount([{ value: -3 }]), null);
  assert.equal(resolveOptionalCount([{ value: undefined }]), null);

  // A write call's path, from either a parsed object or the raw JSON the model
  // produced, and never a throw on a malformed payload.
  assert.equal(pendingWritePath({ arguments: '{"file_path":"a/b.mjs"}' }), 'a/b.mjs');
  assert.equal(pendingWritePath({ arguments: { path: 'c.mjs' } }), 'c.mjs');
  assert.equal(pendingWritePath({ arguments: { target_file: 'd.mjs' } }), 'd.mjs');
  assert.equal(pendingWritePath({ arguments: '{not json' }), null);
  assert.equal(pendingWritePath({}), null);
  assert.equal(pendingWritePath(null), null);
  assert.ok(WRITE_TOOLS.has('write') && WRITE_TOOLS.has('edit') && WRITE_TOOLS.has('apply_patch'));

  // The terminal-state gate is idempotent and drains everything hanging off the job.
  const calls = { stall: 0, turn: 0, published: 0 };
  let woken = 0;
  let disposed = 0;
  const pending = new Map([['c1', 'src/a.mjs']]);
  const gateRegistry = {
    clearStallWatchdog() { calls.stall += 1; },
    clearTurnWatchdog() { calls.turn += 1; },
    publish() { calls.published += 1; },
  };
  const job = {
    settled: false, status: 'running', stopReason: null, error: null, texts: ['partial'],
    currentTool: 'bash', endedAt: null,
    waiters: [() => { woken += 1; }],
    _disposers: [() => { disposed += 1; }],
    _pendingWriteCalls: pending,
  };
  assert.equal(settleJob(gateRegistry, job, {
    status: 'failed', stopReason: 'stalled', error: 'boom', result: 'partial',
  }), true);
  assert.equal(job.settled, true);
  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'stalled');
  assert.equal(job.error, 'boom');
  assert.equal(job.result, 'partial');
  assert.equal(job.currentTool, null);
  assert.ok(job.endedAt !== null);
  assert.deepEqual(calls, { stall: 1, turn: 1, published: 1 });
  assert.equal(woken, 1, 'a caller blocked in wait() is released');
  assert.equal(disposed, 1, 'registered disposers are drained');
  assert.equal(pending.size, 0, 'in-flight write bookkeeping is dropped');
  assert.equal(job.waiters.length, 0);
  // A second settle is refused and touches nothing: this is what keeps a late
  // `run()` from overwriting a cancel/stall/abort that already won the race.
  assert.equal(settleJob(gateRegistry, job, { status: 'cancelled', error: 'late' }), false);
  assert.equal(job.status, 'failed');
  assert.equal(job.error, 'boom');
  assert.deepEqual(calls, { stall: 1, turn: 1, published: 1 });
  assert.equal(settleJob(null, null, {}), false, 'a null job is answered, never thrown at');
});

// ---------- 0b. settleJob contains its own side effects ----------
//
// settleJob is the single terminal-state gate: 27 upstream symbols, every path
// that can end a turn. Nothing it does AFTER writing the terminal state may be
// able to strand the caller — not a bad disposer, not a broken session pool.

test('settleJob swallows an ASYNC disposer rejection instead of crashing the hub', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => { unhandled.push(reason); };
  process.on('unhandledRejection', onUnhandled);
  try {
    let secondRan = 0;
    const job = {
      settled: false, status: 'running', texts: [], waiters: [],
      _disposers: [
        // A runtime handle that releases by awaiting: calling it without
        // handling the promise used to leave a bare rejection pending, which
        // Node turns into an unhandledRejection and a dead hub process.
        () => new Promise((_resolve, reject) => { setTimeout(() => reject(new Error('async dispose failed')), 10); }),
        () => { secondRan += 1; },
      ],
    };
    assert.equal(settleJob({}, job, { status: 'done' }), true);
    assert.equal(job.status, 'done', 'settlement is not blocked by the bad disposer');
    assert.equal(secondRan, 1, 'a disposer that rejects asynchronously must not stop the ones after it');
    await sleep(60); // let the abandoned rejection land
    assert.deepEqual(unhandled, [], 'the async disposer rejection must be swallowed');
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('settleJob still settles and wakes waiters when the persistent session pool throws', async () => {
  // Two failure shapes, both real: `get` throws (torn-down Map) and
  // `stillOwnsTurn` throws (a registry mid-dispose). Either used to abort
  // settleJob before onJobSettled / publish / the waiter wakeup ran, leaving a
  // caller blocked in wait() forever on an already-terminal job.
  for (const failing of ['pool-get-throws', 'still-owns-throws']) {
    const calls = { onJobSettled: 0, publish: 0 };
    let woken = 0;
    const job = {
      settled: false, status: 'running', stopReason: 'stalled', texts: ['partial work'],
      persistent: true, sessionId: 'session-throws', waiters: [() => { woken += 1; }],
    };
    const registry = {
      persistentSessions: {
        get() { throw new Error('session pool torn down'); },
      },
      stillOwnsTurn() { throw new Error('registry disposing'); },
      onJobSettled() { calls.onJobSettled += 1; },
      publish() { calls.publish += 1; },
    };
    if (failing === 'still-owns-throws') {
      // Reach the second failure: `get` answers, `stillOwnsTurn` explodes.
      registry.persistentSessions = {
        get() { return { status: 'running', lastActiveAt: 0, turnEpoch: 1, activeJob: job }; },
      };
    }
    assert.equal(settleJob(registry, job, { status: 'failed', error: 'boom' }), true, failing);
    assert.equal(job.status, 'failed', `${failing}: terminal state written`);
    assert.equal(job.result, 'partial work', `${failing}: partial work is kept`);
    assert.equal(calls.onJobSettled, 1, `${failing}: onJobSettled still runs`);
    assert.equal(calls.publish, 1, `${failing}: publish() still runs`);
    assert.equal(woken, 1, `${failing}: a caller blocked in wait() is still released`);
    assert.equal(job.waiters.length, 0, `${failing}: waiters are drained`);
  }
});

// ---------- 0b. the DNS-rebinding / Host-header gate ----------
//
// isLoopbackRequest guards all 13 loopback routes. The peer-address check alone
// is not enough: a hostile page can point `evil.com` at 127.0.0.1, so the
// `Host` header has to name a loopback authority too. The old parse
// (`host.split(':')[0]`) broke this three ways and every one GRANTED access.
test('isLoopbackRequest accepts exactly the loopback authorities', () => {
  const req = (host, remoteAddress = '127.0.0.1') => ({
    headers: host === undefined ? {} : { host },
    socket: { remoteAddress },
  });

  // Accepted: IPv4, `localhost`, and the bracketed IPv6 literal a browser sends
  // for http://[::1]:port. `new URL` keeps the brackets, so '[::1]' must match.
  for (const host of ['[::1]:3080', '[::1]', '127.0.0.1:3080', '127.0.0.1', 'localhost:3080', 'localhost', 'LOCALHOST:3080', '127.0.1.1:9']) {
    assert.equal(isLoopbackRequest(req(host)), true, `expected ${JSON.stringify(host)} to be loopback`);
  }
  // The peer-address half is unchanged and still required.
  assert.equal(isLoopbackRequest({ headers: { host: '[::1]:3080' }, socket: { remoteAddress: '::1' } }), true,
    'an IPv6 loopback peer is loopback');

  // Refused: userinfo (`evil.com@127.0.0.1` parses to loopback), a path smuggled
  // into the header, an unparseable port, a foreign host, and the whitespace /
  // backslash forms `new URL` would otherwise normalise away.
  for (const host of ['evil.com@127.0.0.1', '127.0.0.1/x', '[::1]:bad', 'evil.com', 'evil.com:3080',
    '127.0.0.1#@evil', '127.0.0.1?x=1', 'evil.com\\@127.0.0.1', '127.0.0.1:3 080', '[::1]:3080/x',
    'localhost:3080#frag']) {
    assert.equal(isLoopbackRequest(req(host)), false, `expected ${JSON.stringify(host)} to be refused`);
  }
  // A missing / empty / non-string Host is never loopback (no authority to trust).
  for (const host of [undefined, '', '   ', null, 42]) {
    assert.equal(isLoopbackRequest(req(host)), false, `expected ${JSON.stringify(host)} to be refused`);
  }
  // The peer address must itself be loopback, whatever the Host claims. Passed
  // as an explicit socket so the helper's own default cannot mask the case.
  assert.equal(isLoopbackRequest(req('localhost:3080', '10.1.2.3')), false);
  assert.equal(isLoopbackRequest({ headers: { host: '127.0.0.1:3080' }, socket: { remoteAddress: undefined } }), false);
  assert.equal(isLoopbackRequest({ headers: { host: '127.0.0.1:3080' } }), false);
  assert.equal(isLoopbackRequest({ headers: { host: '127.0.0.1:3080' }, socket: {} }), false);
  // A request with no headers object at all is refused rather than thrown at.
  assert.equal(isLoopbackRequest({ socket: { remoteAddress: '127.0.0.1' } }), false);
  assert.equal(isLoopbackRequest(undefined), false);
});

// ---------- 1. bounded dispose ----------

test('disposeHandleBounded gives up at its budget instead of hanging on a wedged handle', async () => {
  const started = Date.now();
  const outcome = await disposeHandleBounded({ dispose: never }, 50);
  const elapsed = Date.now() - started;
  assert.deepEqual(outcome, { timedOut: true, error: null });
  assert.ok(elapsed >= 40, `must wait out its own budget, got ${elapsed}ms`);
  assert.ok(elapsed < 1000, `must not wait longer than its budget allowed, got ${elapsed}ms`);
});

test('a dispose that rejects AFTER the budget never becomes an unhandled rejection', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => { unhandled.push(reason); };
  process.on('unhandledRejection', onUnhandled);
  try {
    const outcome = await disposeHandleBounded({
      // The race settles at 50ms; the REAL dispose rejects at 80ms. Without the
      // internal no-op handler that late rejection would take the host down.
      dispose: () => new Promise((_resolve, reject) => {
        setTimeout(() => reject(new Error('late dispose failure')), 80);
      }),
    }, 50);
    assert.equal(outcome.timedOut, true);
    assert.equal(outcome.error, null, 'a timeout is not an error payload');
    await sleep(120); // let the abandoned rejection land
    assert.deepEqual(unhandled, [], 'the abandoned dispose rejection must be swallowed');
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('disposeHandleBounded reports a real failure instead of throwing, and no-ops on nothing', async () => {
  const boom = new Error('dispose exploded');
  const failed = await disposeHandleBounded({ dispose: async () => { throw boom; } }, 50);
  assert.equal(failed.timedOut, false);
  assert.equal(failed.error, boom, 'the failure is returned, not thrown');

  // No handle / no dispose method: there is nothing to tear down and certainly
  // nothing to time out.
  for (const handle of [undefined, null, {}, { dispose: 'not a function' }]) {
    assert.deepEqual(await disposeHandleBounded(handle, 50), { timedOut: false, error: null });
  }
});

test('cancel() reaches a terminal state inside the dispose budget and records the overrun', async () => {
  const fake = makeCtx({ onFollowup: async () => never(), dispose: never });
  const registry = makeRegistry(fake, { disposeTimeoutMs: 50 });
  assert.equal(registry.disposeTimeoutMs, 50, 'the injected budget is used, not the 5s default');

  const job = await registry.spawn({ task: 'hang forever', cwd: WORKSPACE });
  assert.equal(await until(() => job.handle !== null && fake.log.followups.length === 1), true,
    'the job owns its handle and is mid-turn before the cancel');

  const started = Date.now();
  const cancelled = await registry.cancel(job.id);
  const elapsed = Date.now() - started;
  assert.equal(cancelled, job);
  assert.equal(job.settled, true);
  assert.equal(job.status, 'cancelled');
  assert.equal(job.stopReason, 'cancelled');
  assert.equal(job.error, 'cancelled by request');
  assert.ok(elapsed < 1500, `cancel must not wait out a hung dispose, took ${elapsed}ms`);

  const view = registry.view(job, true);
  assert.equal(view.status, 'cancelled');
  assert.equal(view.dispose_timed_out, true, 'the overrun is observable on the job view');
  assert.equal(view.dispose_warning, DISPOSE_TIMEOUT_WARNING);
  assert.match(view.dispose_warning, /timed out/);

  // A wedged runtime may still emit after the cancel. None of it may rewrite a
  // job that already reached its terminal state.
  const built = fake.agents.get(job.sessionId);
  built.emit('assistant/message', { message: { content: [{ type: 'text', text: 'late text' }] } });
  built.emit('tool/call', { name: 'bash', callId: 'late-1' });
  built.emit('turn/end', { reason: { kind: 'completed' } });
  assert.equal(job.status, 'cancelled', 'a late turn/end must not revive the job');
  assert.equal(job.stopReason, 'cancelled');
  assert.equal(job.error, 'cancelled by request');
  assert.equal(job.stopReason, 'cancelled');
  assert.equal(job.lastTool, null, 'late tool activity is ignored');
  assert.deepEqual(job.texts, [], 'late text is ignored');
  assert.equal(registry.view(job, true).result, '', 'the reported result stays the settled one');
  registry.clearStallWatchdog(job);
});

test('a stall abort with a wedged handle still writes the terminal state and flags the overrun', async () => {
  const fake = makeCtx({ onFollowup: silentAfterOneToolCall, dispose: never });
  const registry = makeRegistry(fake, { disposeTimeoutMs: 50 });

  const job = await registry.spawn({ task: 'stalls with a wedged handle', cwd: WORKSPACE, stall_timeout_sec: 1 });
  assert.equal(await until(() => job.settled, 5000), true, 'the stall watchdog must settle the job');

  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'stalled');
  assert.match(job.error, /worker stalled/);
  const view = registry.view(job, true);
  assert.equal(view.dispose_timed_out, true);
  assert.equal(view.dispose_warning, DISPOSE_TIMEOUT_WARNING);
  assert.equal(view.status, 'failed', 'the terminal state is written even when the teardown overran');
});

test('a hung dispose never blocks hub dispose()', async () => {
  const fake = makeCtx({ onFollowup: async () => never(), dispose: never });
  const registry = makeRegistry(fake, { disposeTimeoutMs: 50 });
  const job = await registry.spawn({ task: 'hang', cwd: WORKSPACE });
  assert.equal(await until(() => job.handle !== null), true);

  const started = Date.now();
  await registry.dispose();
  const elapsed = Date.now() - started;
  assert.equal(job.settled, true);
  assert.equal(job.status, 'cancelled');
  assert.equal(job.stopReason, 'hub_disposed');
  assert.ok(elapsed < 1500, `shutdown must stay bounded, took ${elapsed}ms`);
  assert.equal(registry.view(job, true).dispose_timed_out, true);
});

// ---------- 2. no-event stall watchdog ----------

test('a worker that goes silent is reclaimed as stalled and the error names the last tool', async () => {
  const fake = makeCtx({ onFollowup: silentAfterOneToolCall });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'silent', cwd: WORKSPACE, stall_timeout_sec: 1 });
  assert.equal(job.stallTimeoutSec, 1, 'the budget is the whole second that was asked for');
  assert.notEqual(job.stallTimer, null, 'the watchdog is armed before the runtime is even created');
  assert.equal(await until(() => job.settled, 5000), true, 'silence must be reclaimed, not waited on');

  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'stalled');
  assert.match(job.error, /no session events for 1s/);
  assert.match(job.error, /lastTool=bash/, 'the error says WHAT the worker was last doing');
  assert.equal(job.stallTimer, null, 'the watchdog is disarmed by the terminal transition');
  assert.equal(job.handle, null, 'the runtime is yielded, not left hanging off the job');
  assert.ok(fake.log.disposes >= 1, 'the abandoned runtime is torn down on the way out');

  const view = registry.view(job, true);
  assert.equal(view.lastTool, 'bash', 'the last tool survives the terminal transition');
  assert.equal(view.currentTool, null);
  assert.equal(view.dispose_timed_out, false, 'an ordinary dispose never flags an overrun');
  assert.ok(view.endedAt !== null);
});

test('a worker that never emits anything at all is reclaimed too (lastTool=none)', async () => {
  const fake = makeCtx({ onFollowup: async () => never() });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'totally silent', cwd: WORKSPACE, stall_timeout_sec: 1 });
  assert.equal(await until(() => job.settled, 5000), true);
  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'stalled');
  assert.match(job.error, /lastTool=none/);
});

test('events inside the stall budget reset it: a chatty turn still completes', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      // Three beats 400 ms apart = 1.2 s of wall clock against a 1 s silence
      // budget, so nothing is starved: each event re-arms the watchdog.
      for (let i = 0; i < 3; i += 1) {
        await sleep(400);
        emit('tool/call', { name: 'bash', callId: `beat-${i}` });
        emit('tool/result', { callId: `beat-${i}`, output: 'ok' });
      }
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'finished after beats' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'chatty', cwd: WORKSPACE, stall_timeout_sec: 1 });
  await job.promise;

  assert.equal(job.status, 'done', `a live worker must never be killed by the watchdog: ${job.error}`);
  assert.equal(job.stopReason, 'completed');
  assert.equal(job.error, null);
  assert.equal(job.toolCalls, 3);
  assert.equal(job.stallTimer, null, 'the watchdog is disarmed when the turn ends');
  const view = registry.view(job, true);
  assert.equal(view.lastTool, 'bash');
  assert.equal(view.result, 'finished after beats');
});

test('stall_timeout_sec: 0 disables the watchdog entirely', async () => {
  const fake = makeCtx({ onFollowup: silentAfterOneToolCall });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'no watchdog please', cwd: WORKSPACE, stall_timeout_sec: 0 });
  assert.equal(job.stallTimeoutSec, 0);
  assert.equal(job.stallTimer, null, 'no timer is armed for a disabled budget');

  await sleep(1300); // longer than the 1 s budget the previous tests used
  assert.equal(job.status, 'running', 'a disabled watchdog must never reclaim the job');
  assert.equal(job.settled, false);
  assert.equal(job.error, null);

  // Nobody else will ever end this job: clean it up explicitly.
  await registry.cancel(job.id);
  assert.equal(job.status, 'cancelled');
});

test('a late stall timer cannot fire against an already settled job', async () => {
  const fake = makeCtx();
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'quick', cwd: WORKSPACE, stall_timeout_sec: 1 });
  await job.promise;
  assert.equal(job.status, 'done');

  // Simulate the racy case on purpose: re-arm on a settled job and wait past the
  // budget. `armStallWatchdog` must refuse to arm anything.
  registry.armStallWatchdog(job);
  assert.equal(job.stallTimer, null, 'a settled job never gets an armed watchdog');
  await sleep(1100);
  assert.equal(job.status, 'done', 'the terminal state is untouched');
  assert.equal(job.stopReason, 'completed');
});

// ---------- 3. approval/asked ----------

test('approval/asked aborts by default: seconds-level failure, blockedAction, partial work kept', async () => {
  let approvalAt = 0;
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      // Work produced BEFORE the escalation is what the caller can still use.
      emit('tool/call', { name: 'write', callId: 'w1', arguments: { file_path: 'src/partial.mjs' } });
      emit('tool/result', { callId: 'w1', meta: { diffs: [{ path: 'src/partial.mjs' }] } });
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'partial work before the escalation' }] } });
      approvalAt = Date.now();
      emit('approval/asked', { id: 'req-1', toolName: 'bash', callId: 'c1', reason: 'needs escalation' });
      // Nobody attends a worker session: without the fast path this would wait
      // for a human forever (the wall-clock watchdog being hours away).
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'escalates', cwd: WORKSPACE, stall_timeout_sec: 5 });
  assert.equal(await until(() => job.settled, 4000), true, 'the escalation must not be waited on');

  const elapsed = Date.now() - approvalAt;
  assert.ok(approvalAt > 0, 'the approval event really fired');
  assert.ok(elapsed >= 0 && elapsed < 1000, `expected a ~instant abort, took ${elapsed}ms`);

  const view = registry.view(job, true);
  assert.equal(view.status, 'failed');
  assert.equal(view.stopReason, 'approval_required');
  assert.deepEqual(view.blockedAction, {
    id: 'req-1', toolName: 'bash', callId: 'c1', reason: 'needs escalation',
  });
  assert.match(view.error, /approval required for bash/);
  assert.match(view.error, /needs escalation/);
  // The whole point of preserving the partial work: modifiedFiles and the last
  // transcript entry survive the abort.
  assert.deepEqual(view.modifiedFiles, ['src/partial.mjs']);
  assert.equal(view.result, 'partial work before the escalation');
  assert.equal(job.stallTimer, null, 'the watchdog is cleared by the takeover');
  assert.ok(fake.log.cancels.length >= 1, 'the runtime is cancelled before it is disposed');
  assert.equal(fake.log.cancels.at(-1).reason, 'approval_required');
  assert.ok(fake.log.disposes >= 1);
});

test("on_approval: 'wait' records the blocked action but lets the turn finish", async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('approval/asked', { id: 'req-2', toolName: 'edit', callId: 'c2', reason: 'confirm overwrite' });
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'waited then finished' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'waits', cwd: WORKSPACE, on_approval: 'wait' });
  await job.promise;

  assert.equal(job.onApproval, 'wait');
  assert.equal(job.status, 'done', `a 'wait' turn must not be aborted: ${job.error}`);
  assert.equal(job.stopReason, 'completed');
  const view = registry.view(job, true);
  assert.deepEqual(view.blockedAction, {
    id: 'req-2', toolName: 'edit', callId: 'c2', reason: 'confirm overwrite',
  });
  assert.equal(view.result, 'waited then finished');
  assert.equal(fake.log.cancels.length, 0, 'nothing was cancelled in wait mode');
});

test('an unrecognised on_approval still fails closed', async () => {
  let approvalAt = 0;
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      approvalAt = Date.now();
      emit('approval/asked', { id: 'req-3', toolName: 'bash', reason: 'escalate' });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'typo', cwd: WORKSPACE, on_approval: 'wait-for-human' });
  assert.equal(await until(() => job.settled, 4000), true);
  assert.equal(job.onApproval, 'abort', 'a typo degrades to the fail-closed default');
  assert.equal(job.stopReason, 'approval_required');
  assert.ok(Date.now() - approvalAt < 1000);
  assert.deepEqual(job.blockedAction, { id: 'req-3', toolName: 'bash', callId: null, reason: 'escalate' });
});

// ---------- 4. observability ----------

test('successful write/edit results are collected into modifiedFiles, deduped, lastTool kept', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('tool/call', { name: 'write', callId: 'c1', arguments: { file_path: 'src/a.mjs' } });
      emit('tool/result', { callId: 'c1', meta: { diffs: [{ path: 'src/a.mjs' }] } });
      emit('tool/call', { name: 'edit', callId: 'c2', arguments: { path: 'src/b.mjs' } });
      // The same path twice (call arguments AND the diff metadata) plus a file
      // only the diff knows about: the set must dedupe, in first-seen order.
      emit('tool/result', {
        callId: 'c2',
        meta: { diffs: [{ path: 'src/b.mjs' }, { path: 'src/c.mjs' }, { path: 'src/a.mjs' }] },
      });
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'edited three files' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'edits', cwd: WORKSPACE });
  await job.promise;
  assert.equal(job.status, 'done');

  const view = registry.view(job, true);
  assert.deepEqual(view.modifiedFiles, ['src/a.mjs', 'src/b.mjs', 'src/c.mjs'],
    'exact first-seen order, no duplicates, no invented paths');
  assert.equal(view.lastTool, 'edit', 'lastTool is NOT cleared when the turn ends');
  assert.equal(view.currentTool, null, 'currentTool IS cleared');
  assert.equal(view.toolCalls, 2);
  assert.equal(view.result, 'edited three files');
  // `lastTool` lives on the JOB view, not on the settled transcript.
  assert.equal(job.lastTool, 'edit');
});

test('a FAILED tool result never records a modified file, whatever it carries', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      // 1. an explicit error payload next to a diff claim
      emit('tool/call', { name: 'write', callId: 'e1', arguments: { file_path: 'src/denied.mjs' } });
      emit('tool/result', { callId: 'e1', error: 'EACCES', meta: { diffs: [{ path: 'src/denied.mjs' }] } });
      // 2. the "isError" shape a tool result may carry instead
      emit('tool/call', { name: 'edit', callId: 'e2', arguments: { file_path: 'src/failed.mjs' } });
      emit('tool/result', {
        callId: 'e2', message: { isError: true }, meta: { diffs: [{ path: 'src/failed.mjs' }] },
      });
      // 3. a successful call still records, so this cannot pass by inertness
      emit('tool/call', { name: 'write', callId: 'ok1', arguments: { file_path: 'src/ok.mjs' } });
      emit('tool/result', { callId: 'ok1', meta: { diffs: [{ path: 'src/ok.mjs' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'writes', cwd: WORKSPACE });
  await job.promise;

  assert.equal(job.status, 'done', `a failed write is not a failed turn: ${job.error}`);
  assert.deepEqual(job.modifiedFiles, ['src/ok.mjs'], 'only the successful write is reported');
  assert.equal(job._pendingWriteCalls.size, 0, 'every tracked call is consumed, failed or not');
});

test('token usage, reasoning tokens and duration are observable on the job view', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('assistant/message', {
        message: { content: [{ type: 'text', text: 'answer' }] },
        usage: { inputTokens: 11, outputTokens: 5, reasoningTokens: 7 },
      });
      // The host reports the reasoning count under EITHER spelling; both count.
      emit('assistant/message', {
        message: { content: [{ type: 'text', text: 'again' }] },
        usage: { inputTokens: 1, outputTokens: 2, reasoning_tokens: 3 },
      });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'counts', cwd: WORKSPACE });
  await job.promise;

  const view = registry.view(job, true);
  assert.equal(view.tokens.input, 12);
  assert.equal(view.tokens.output, 7);
  assert.equal(view.tokens.reasoning, 10, 'both spellings are counted');
  assert.equal(view.reasoning_tokens, 10);
  assert.equal(view.reasoning_tokens, view.tokens.reasoning, 'the flat field mirrors tokens.reasoning');
  assert.ok(view.durationMs >= 0, `duration must be a real span, got ${view.durationMs}`);
  assert.ok(view.endedAt !== null, 'a settled job carries its end timestamp');
  assert.equal(view.result, 'again', 'the last assistant text is the result');

  // A live job keeps growing its duration from its own timestamps (no timer).
  const live = registry.view(job);
  assert.ok(live.durationMs >= 0);
  assert.equal(live.reasoning_tokens, 10);
});

// Phase 2 hub resilience: two more ways a worker could run away, and the ONE
// resolver that decides how hard it thinks.
//
//   5. HARD STEP BUDGET      `max_steps` is a hard counter, not a heuristic: the
//                            step that crosses it takes the job down at once,
//                            with the partial work (files, transcript) intact.
//                            `null` releases a config-wide cap per dispatch.
//   6. HARD OUTPUT BUDGET    `max_output_tokens` counts the assistant usage the
//                            event stream reports, and stops the turn the moment
//                            the running total reaches it.
//   7. ONE EFFORT RESOLVER   four entry points used to answer "which reasoning
//                            effort" separately (two honoured
//                            `cfg.default_effort`, two hard-coded 'max').
//                            resolveDefaultEffort is now the single authority and
//                            every dispatch path provably goes through it.
//
// Phase 1 above is untouched: the fakes, the helpers and every scenario 0-4
// stay exactly as they were. Everything below only ADDS harness on top (an
// `agents.create()` probe and a config-aware registry), because neither can be
// expressed by wrapping the shipped code.

/** The newest job a fake registry tracks — the one currently running. */
function soleJob(registry) {
  return [...registry.jobs.values()].at(-1);
}

/**
 * A Phase-1 fake ctx that ALSO records the `agentOptions` the hub hands to
 * `agents.create()`. `agentOptions` carries the reasoning effort on the WIRE,
 * which is what the effort tests must inspect instead of trusting `job.effort`.
 */
function makeEffortProbe(options) {
  const fake = makeCtx(options);
  fake.log.agentOptions = [];
  const create = fake.ctx.agents.create;
  fake.ctx.agents.create = async (createOptions) => {
    fake.log.agentOptions.push({
      sessionId: createOptions?.sessionId,
      agentOptions: createOptions?.agentOptions ?? null,
    });
    return create(createOptions);
  };
  return fake;
}

/** The `agentOptions` the hub handed to the runtime for one session. */
function createdAgentOptions(fake, sessionId) {
  const entry = [...fake.log.agentOptions].reverse().find((e) => e.sessionId === sessionId);
  assert.ok(entry, `no agents.create() was observed for ${sessionId}`);
  return entry.agentOptions;
}

/**
 * The reasoning effort the hub actually SENDS on a request.
 *
 * Since `dsh-agent-loop` 0.2.2+ model selection is set through
 * `agent.model.select()` before `followup()`, so `agent/request` must not be
 * registered (a hook rewriting provider/model/reasoningEffort after step
 * preparation trips the pre-step invariant). What remains of the legacy
 * hook pair is `system-prompt/assemble`, which must still fill the prompt
 * template's provider/model variables, and the resolved effort must be the
 * agent's ACTIVE model selection (`agent.model.current()`).
 */
async function requestEffort(fake, sessionId) {
  const built = fake.agents.get(sessionId);
  assert.ok(built, `no fake agent for ${sessionId}`);
  assert.equal((built.listeners['agent/request'] ?? []).length, 0,
    'installModelSelection must not register an agent/request hook any more');
  const assemble = (built.listeners['system-prompt/assemble'] ?? [])[0];
  assert.ok(assemble !== undefined,
    'the system-prompt/assemble model-selection hook must be installed on the agent context');
  const assembled = await assemble({}, undefined, async () => ({ variables: {} }));
  assert.ok(assembled?.variables?.provider, 'system-prompt/assemble must populate the provider variable');
  assert.ok(assembled?.variables?.model, 'system-prompt/assemble must populate the model variable');
  return built.agent.model.current()?.reasoningEffort;
}

/** The Phase-1 registry, with extra hub config (`default_effort`, `max_steps`, …). */
function makeConfiguredRegistry(fake, config = {}) {
  const registry = makeRegistry(fake);
  registry.getConfig = () => ({
    preset_flash: 'resilience-flash-preset',
    preset_pro: 'resilience-pro-preset',
    flash_model: 'flash-model',
    pro_model: 'pro-model',
    ...config,
  });
  return registry;
}

// ---------- 5. hard execution budgets: max_steps ----------

test('max_steps is a HARD budget: the step that crosses it stops the one-shot at once, partial work kept', async () => {
  let atStepTwo = null;
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      // Real work first: a successful write and a partial answer are exactly
      // what a budget stop must hand back to the caller.
      emit('tool/call', { name: 'write', callId: 'w1', arguments: { file_path: 'src/partial.mjs' } });
      emit('tool/result', { callId: 'w1', meta: { diffs: [{ path: 'src/partial.mjs' }] } });
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'step 1-2 partial' }] } });
      emit('step/start', { turn: 1, step: 1 });
      emit('step/start', { turn: 1, step: 2 });
      const job = soleJob(registry);
      atStepTwo = { step: job.step, settled: job.settled, modifiedFiles: [...job.modifiedFiles] };
      // The THIRD step crosses `max_steps: 2`, and the worker then hangs — the
      // budget, not the stall watchdog, is what has to reclaim it.
      emit('step/start', { turn: 1, step: 3 });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'step budget', cwd: WORKSPACE, max_steps: 2 });
  assert.equal(job.maxSteps, 2, 'the caller budget is what the job carries');
  assert.equal(await until(() => job.settled, 4000), true, 'the step budget must stop the job, not wait for a stall');

  assert.deepEqual(atStepTwo, { step: 2, settled: false, modifiedFiles: ['src/partial.mjs'] },
    'step 2 is INSIDE a budget of 2: the job must still be running with its work recorded');
  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'budget_exceeded');
  assert.match(job.error, /max_steps exceeded/);
  assert.match(job.error, /\(3 > 2\)/, 'the error names the step that crossed the budget');

  const view = registry.view(job, true);
  assert.equal(view.stopReason, 'budget_exceeded');
  assert.deepEqual(view.modifiedFiles, ['src/partial.mjs'], 'the write done before the stop is preserved');
  assert.equal(view.result, 'step 1-2 partial', 'the partial transcript is the result');
  assert.equal(view.step, 3, 'the step counter that tripped the budget is observable');
  assert.equal(job.handle, null, 'the runtime is released, not left hanging off a settled job');
  assert.deepEqual(fake.log.cancels.at(-1), { kind: 'hook', reason: 'budget_exceeded' },
    'the runtime is cancelled with the budget reason before it is disposed');
  assert.ok(fake.log.disposes >= 1, 'the runtime is torn down on the way out');
  assert.equal(job._pendingWriteCalls.size, 0, 'in-flight write bookkeeping dies with the job');
  assert.equal(job.stallTimer, null, 'no watchdog may outlive the budget stop');
});

test('a persistent turn that crosses max_steps returns the session to idle, and the next turn runs unlimited', async () => {
  let turnNo = 0;
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      turnNo += 1;
      if (turnNo === 1) {
        emit('tool/call', { name: 'write', callId: 'p1', arguments: { file_path: 'src/partial.mjs' } });
        emit('tool/result', { callId: 'p1', meta: { diffs: [{ path: 'src/partial.mjs' }] } });
        emit('assistant/message', { message: { content: [{ type: 'text', text: 'persistent partial' }] } });
        emit('step/start', { turn: 1, step: 1 });
        emit('step/start', { turn: 1, step: 2 }); // 2 > max_steps: 1
        return never();
      }
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'second turn finished' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const first = await registry.spawn({ persistent: true, task: 'trip the step budget', cwd: WORKSPACE, max_steps: 1 });
  const rec = registry.persistentSessions.get(first.sessionId);
  assert.ok(rec, 'the persistent record exists');
  assert.equal(first.maxSteps, 1);
  const epochBefore = rec.turnEpoch;

  assert.equal(await until(() => first.settled, 4000), true);
  assert.equal(first.status, 'failed');
  assert.equal(first.stopReason, 'budget_exceeded');
  assert.match(first.error, /max_steps exceeded/);
  assert.match(first.error, /\(2 > 1\)/);
  assert.deepEqual(first.modifiedFiles, ['src/partial.mjs']);
  assert.equal(first.result, 'persistent partial');

  // The session SURVIVES the budget stop: it is idle again, the dead runtime is
  // forgotten, and no zombie turn can speak for it (the epoch moved on).
  assert.equal(rec.status, 'idle', 'the record is handed back to idle');
  assert.equal(rec.activeJob, null);
  assert.equal(rec.handle, null, 'the record must not keep pointing at the disposed runtime');
  assert.ok(rec.turnEpoch > epochBefore, 'an abnormal stop bumps the epoch');
  const createsBefore = fake.log.creates.length;

  // A later turn that names NO budget is admitted and completes normally.
  const second = await registry.spawnPersistentTurn({ sessionId: first.sessionId, task: 'second turn' });
  assert.equal(second.maxSteps, null, 'the config names no cap, so this turn is unlimited');
  await second.promise;
  assert.equal(second.status, 'done', `the follow-up turn must be admitted: ${second.error}`);
  assert.equal(second.stopReason, 'completed');
  assert.equal(second.result, 'second turn finished');
  assert.ok(fake.log.creates.length > createsBefore, 'the released runtime is replaced, not reused');
  assert.equal(rec.status, 'idle');
});

test('max_steps falls back to cfg, and an explicit null releases the config-wide cap', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      const job = soleJob(registry);
      if (job.maxSteps !== null) {
        emit('tool/call', { name: 'write', callId: 'c1', arguments: { file_path: 'src/capped.mjs' } });
        emit('tool/result', { callId: 'c1', meta: { diffs: [{ path: 'src/capped.mjs' }] } });
        emit('step/start', { turn: 1, step: 1 });
        emit('step/start', { turn: 1, step: 2 }); // 2 > cfg.max_steps: 1
        return never();
      }
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'unlimited turn finished' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeConfiguredRegistry(fake, { max_steps: 1 });

  // 1. Nothing named by the caller: the hub's own config supplies the budget.
  const capped = await registry.spawn({ task: 'cfg cap', cwd: WORKSPACE });
  assert.equal(capped.maxSteps, 1, 'cfg.max_steps is the fallback when the caller names none');
  assert.equal(await until(() => capped.settled, 4000), true);
  assert.equal(capped.status, 'failed');
  assert.equal(capped.stopReason, 'budget_exceeded');
  assert.match(capped.error, /max_steps exceeded/);
  assert.deepEqual(capped.modifiedFiles, ['src/capped.mjs']);

  // 2. An EXPLICIT `null` is not "unset": it is a caller saying "no cap", and it
  //    must beat the config rather than inherit it.
  const released = await registry.spawn({ task: 'release the cap', cwd: WORKSPACE, max_steps: null });
  assert.equal(released.maxSteps, null, 'an explicit null releases the config cap');
  await released.promise;
  assert.equal(released.status, 'done', `an unlimited turn must be able to finish: ${released.error}`);
  assert.equal(released.stopReason, 'completed');
  assert.equal(released.result, 'unlimited turn finished');
  assert.equal(released.step, 0, 'no step event was emitted, and none was required');
});

// ---------- 6. hard execution budgets: max_output_tokens ----------

test('max_output_tokens is a HARD budget: the message that reaches it stops the turn, usage and text kept', async () => {
  let afterFirstSegment = null;
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('tool/call', { name: 'write', callId: 'o1', arguments: { file_path: 'src/partial.mjs' } });
      emit('tool/result', { callId: 'o1', meta: { diffs: [{ path: 'src/partial.mjs' }] } });
      // 60 < 100: this segment is INSIDE the budget.
      emit('assistant/message', {
        message: { content: [{ type: 'text', text: 'segment one' }] },
        usage: { inputTokens: 10, outputTokens: 60, reasoningTokens: 5 },
      });
      const job = soleJob(registry);
      afterFirstSegment = { output: job.tokens.output, settled: job.settled, texts: [...job.texts] };
      // 60 + 45 = 105 >= 100: the running total crosses the budget HERE.
      emit('assistant/message', {
        message: { content: [{ type: 'text', text: 'segment two' }] },
        usage: { inputTokens: 1, outputTokens: 45 },
      });
      return never();
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'token budget', cwd: WORKSPACE, max_output_tokens: 100 });
  assert.equal(job.maxOutputTokens, 100);
  assert.equal(await until(() => job.settled, 4000), true, 'the token budget must stop the job, not wait for a stall');

  assert.deepEqual(afterFirstSegment, { output: 60, settled: false, texts: ['segment one'] },
    'a segment below the budget must not stop anything');
  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'budget_exceeded');
  assert.match(job.error, /max_output_tokens exceeded/);
  assert.match(job.error, /\(105 >= 100\)/, 'the error names the running total and the budget');

  const view = registry.view(job, true);
  assert.equal(view.tokens.output, 105, 'the overshooting total is observable');
  assert.deepEqual(view.modifiedFiles, ['src/partial.mjs'], 'the write done before the stop is preserved');
  assert.equal(view.result, 'segment two', 'the LAST partial segment is the result');
  assert.equal(job.handle, null);
  assert.deepEqual(fake.log.cancels.at(-1), { kind: 'hook', reason: 'budget_exceeded' });
  assert.ok(fake.log.disposes >= 1);
  assert.equal(job.stallTimer, null);
});

// ---------- 7. one effort resolver for every entry point ----------

test('resolveDefaultEffort: explicit wins, an invalid explicit effort is a 400, then fallback -> cfg -> max', () => {
  const refused = (err) => {
    assert.equal(err.status, 400, 'an unusable effort is a client error, never a silent default');
    assert.equal(err.code, 'INVALID_EFFORT');
    assert.match(err.message, /unknown effort/);
    return true;
  };

  // 1. An explicit, valid effort always wins.
  assert.equal(resolveDefaultEffort('high', {}), 'high');
  assert.equal(resolveDefaultEffort(' off ', { default_effort: 'high' }), 'off', 'it is trimmed, and beats cfg');
  assert.equal(resolveDefaultEffort('max', { default_effort: 'off' }, 'off'), 'max');

  // 2. An explicit but INVALID effort fails loud: it must never quietly run at
  //    'max' under a setting the caller never chose.
  for (const bogus of ['turbo', 'MAXIMUM', 5, {}]) {
    assert.throws(() => resolveDefaultEffort(bogus, { default_effort: 'high' }), refused,
      `effort ${JSON.stringify(bogus)} must be refused`);
  }

  // 3. A blank/absent value is NOT explicit, so it falls through the chain.
  assert.equal(resolveDefaultEffort('   ', { default_effort: 'off' }), 'off');
  assert.equal(resolveDefaultEffort('', { default_effort: 'off' }), 'off');
  assert.equal(resolveDefaultEffort(undefined, {}), 'high');

  // 4. fallbackEffort (a live session's current choice) outranks cfg.
  assert.equal(resolveDefaultEffort(undefined, { default_effort: 'high' }, 'off'), 'off');
  assert.equal(resolveDefaultEffort(null, { default_effort: 'high' }, 'off'), 'off');

  // 5. Only cfg is configured: it is used, for BOTH shipped values.
  assert.equal(resolveDefaultEffort(undefined, { default_effort: 'high' }), 'high');
  assert.equal(resolveDefaultEffort(undefined, { default_effort: 'off' }), 'off');
  assert.equal(resolveDefaultEffort(undefined, { default_effort: ' max ' }), 'max');

  // 6. Nothing usable anywhere: 'high', and a GARBAGE config value cannot break
  //    the chain either.
  assert.equal(resolveDefaultEffort(undefined, {}), 'high');
  assert.equal(resolveDefaultEffort(undefined, undefined), 'high');
  assert.equal(resolveDefaultEffort(undefined, null, null), 'high');
  assert.equal(resolveDefaultEffort(undefined, { default_effort: 'turbo' }), 'high',
    'an invalid CONFIG value degrades to the default instead of throwing');
  assert.equal(resolveDefaultEffort(undefined, { default_effort: '' }, ''), 'high');
  assert.equal(resolveDefaultEffort(undefined, { default_effort: 'turbo' }, 'max'), 'max',
    'an invalid config value also yields to a valid fallback');
});

test('spawnOneShot takes the effort from cfg.default_effort, never a hard-coded max', async () => {
  // 1. cfg.default_effort is honoured on the job, on the wire (agentOptions) and
  //    on the REQUEST itself.
  const fake = makeEffortProbe();
  const registry = makeConfiguredRegistry(fake, { default_effort: 'high' });
  const configured = await registry.spawn({ task: 'effort from config', cwd: WORKSPACE });
  await configured.promise;
  assert.equal(configured.effort, 'high', 'cfg.default_effort must beat the old hard-coded max');
  assert.equal(registry.view(configured, true).effort, 'high', 'the job view reports the resolved effort');
  assert.equal(createdAgentOptions(fake, configured.sessionId).reasoningEffort, 'high',
    'the runtime is created with the configured effort');
  assert.equal(await requestEffort(fake, configured.sessionId), 'high',
    'the outgoing REQUEST carries the configured effort');

  // 2. An explicit spec.effort overrides cfg.
  const explicit = await registry.spawn({ task: 'explicit effort', cwd: WORKSPACE, effort: 'off' });
  await explicit.promise;
  assert.equal(explicit.effort, 'off');
  assert.equal(createdAgentOptions(fake, explicit.sessionId).reasoningEffort, 'off');
  assert.equal(await requestEffort(fake, explicit.sessionId), 'off');

  // 3. cfg.default_effort: 'off' is a real setting, not "off means default".
  const offFake = makeEffortProbe();
  const offRegistry = makeConfiguredRegistry(offFake, { default_effort: 'off' });
  const off = await offRegistry.spawn({ task: 'cfg off', cwd: WORKSPACE });
  await off.promise;
  assert.equal(off.effort, 'off');
  assert.equal(createdAgentOptions(offFake, off.sessionId).reasoningEffort, 'off');

  // 4. Nothing configured anywhere: the documented 'high' fallback.
  const plainFake = makeEffortProbe();
  const plainRegistry = makeRegistry(plainFake); // no default_effort at all
  const plain = await plainRegistry.spawn({ task: 'no cfg effort', cwd: WORKSPACE });
  await plain.promise;
  assert.equal(plain.effort, 'high', 'the one remaining fallback is high');
  assert.equal(createdAgentOptions(plainFake, plain.sessionId).reasoningEffort, 'high');

  // 5. An invalid cfg value degrades to 'high' instead of failing the dispatch.
  const bogusFake = makeEffortProbe();
  const bogusRegistry = makeConfiguredRegistry(bogusFake, { default_effort: 'turbo' });
  const bogus = await bogusRegistry.spawn({ task: 'bogus cfg effort', cwd: WORKSPACE });
  await bogus.promise;
  assert.equal(bogus.effort, 'high');

  // 6. An explicit INVALID effort is refused BEFORE any runtime is built, so a
  //    typo cannot burn a budget under a setting the caller never chose.
  const strictFake = makeEffortProbe();
  const strictRegistry = makeConfiguredRegistry(strictFake, { default_effort: 'high' });
  await assert.rejects(
    strictRegistry.spawn({ task: 'typo effort', cwd: WORKSPACE, effort: 'turbo' }),
    (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.code, 'INVALID_EFFORT');
      return true;
    },
  );
  assert.equal(strictFake.log.creates.length, 0, 'a rejected effort never reaches agents.create()');
});

test('spawnPersistentSession and startPersistentTurn resolve the effort through the same rule', async () => {
  const fake = makeEffortProbe();
  const registry = makeConfiguredRegistry(fake, { default_effort: 'high' });

  // First turn: inherited from cfg, on the record and on the wire.
  const first = await registry.spawnPersistentSession({ task: 'first turn', cwd: WORKSPACE });
  const rec = registry.persistentSessions.get(first.sessionId);
  assert.ok(rec);
  assert.equal(first.effort, 'high', 'a new persistent session must not hard-code max');
  assert.equal(rec.selectionRef.current.reasoningEffort, 'high');
  assert.equal(createdAgentOptions(fake, first.sessionId).reasoningEffort, 'high');
  await first.promise;
  assert.equal(rec.status, 'idle');
  assert.equal(await requestEffort(fake, first.sessionId), 'high');

  // Second turn: an EXPLICIT effort overrides cfg on the reused runtime.
  const second = await registry.spawnPersistentTurn({ sessionId: first.sessionId, task: 'switch to off', effort: 'off' });
  assert.equal(second.effort, 'off');
  assert.equal(rec.selectionRef.current.reasoningEffort, 'off');
  await second.promise;
  assert.equal(rec.status, 'idle');
  assert.equal(await requestEffort(fake, first.sessionId), 'off', 'the reused runtime sends the switched effort');

  // Third turn: names NO effort, so the PREVIOUS choice ('off') wins over
  // cfg.default_effort ('high') — cfg is the last resort, not the first.
  const third = await registry.spawnPersistentTurn({ sessionId: first.sessionId, task: 'inherit the effort' });
  assert.equal(third.effort, 'off', 'a continuation inherits the session choice, not cfg');
  assert.equal(rec.selectionRef.current.reasoningEffort, 'off');
  await third.promise;
  assert.equal(rec.status, 'idle');
  assert.equal(await requestEffort(fake, first.sessionId), 'off');

  // cfg.default_effort: 'off' on a persistent session too.
  const offFake = makeEffortProbe();
  const offRegistry = makeConfiguredRegistry(offFake, { default_effort: 'off' });
  const off = await offRegistry.spawnPersistentSession({ task: 'cfg off', cwd: WORKSPACE });
  assert.equal(off.effort, 'off');
  assert.equal(createdAgentOptions(offFake, off.sessionId).reasoningEffort, 'off');
  await off.promise;

  // And with nothing configured, the fallback is still 'high'.
  const plainFake = makeEffortProbe();
  const plainRegistry = makeRegistry(plainFake);
  const plain = await plainRegistry.spawnPersistentSession({ task: 'no cfg effort', cwd: WORKSPACE });
  assert.equal(plain.effort, 'high');
  assert.equal(createdAgentOptions(plainFake, plain.sessionId).reasoningEffort, 'high');
  await plain.promise;
});

// ---------- 7b. model selection through agent.model.select() ----------
//
// `dsh-agent-loop` 0.2.2+ fixes the request from `agent.model.current()` during
// step preparation, BEFORE `agent/request` hooks run; a hook that rewrites
// provider/model/reasoningEffort afterwards trips the pre-step invariant. So the
// hub now syncs the active model via `agent.model.select()` before `followup()`
// and installs NO `agent/request` hook at all.

/**
 * A fake ctx that lets a test pin what `agent.model.current()` initially
 * reports (e.g. `undefined`, or an object with a dropped reasoningEffort) and
 * records the ORDER of `select()` vs `followup()`.
 */
function makeOneShotModelProbe(initialCurrent, { hasCurrent = true } = {}) {
  const fake = makeEffortProbe();
  const state = { active: initialCurrent, followupActive: undefined, selectCalls: [], order: [] };
  const create = fake.ctx.agents.create;
  fake.ctx.agents.create = async (createOptions) => {
    const handle = await create(createOptions);
    const built = fake.agents.get(createOptions.sessionId);
    built.agent.model = {
      ...(hasCurrent ? { current() { return state.active === undefined ? undefined : { ...state.active }; } } : {}),
      async select(sel) {
        await Promise.resolve();
        state.selectCalls.push({ sessionId: createOptions.sessionId, ...sel });
        state.order.push('select');
        state.active = { ...sel };
      },
    };
    const originalFollowup = built.agent.followup;
    built.agent.followup = (message) => {
      state.order.push('followup');
      state.followupActive = state.active === undefined ? undefined : { ...state.active };
      return originalFollowup(message);
    };
    return handle;
  };
  return { fake, state };
}

test('spawnOneShot calls agent.model.select() before followup when agent.model.current() is undefined', async () => {
  const { fake, state } = makeOneShotModelProbe(undefined);
  const registry = makeConfiguredRegistry(fake, { default_effort: 'high' });

  const job = await registry.spawn({ task: 'sync undefined current', cwd: WORKSPACE });
  await job.promise;
  assert.equal(job.status, 'done');
  assert.equal(job.effort, 'high');

  assert.deepEqual(state.selectCalls, [{
    sessionId: job.sessionId, provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  }], 'an undefined current selection must be synced through agent.model.select()');
  assert.deepEqual(state.order, ['select', 'followup'],
    'await agent.model.select() must settle BEFORE followup()');
  assert.deepEqual(state.followupActive, { provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high' },
    'the active selection must already be applied when followup() starts');
  assert.deepEqual(state.active, { provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high' },
    'the active selection reflects the resolved effort after the turn');

  const built = fake.agents.get(job.sessionId);
  assert.equal((built.listeners['agent/request'] ?? []).length, 0,
    'spawnOneShot must not register an agent/request hook to rewrite provider/model/reasoningEffort');
  assert.ok((built.listeners['system-prompt/assemble'] ?? []).length > 0,
    'the system-prompt/assemble hook still populates prompt provider/model variables');
  const assembled = await built.listeners['system-prompt/assemble'][0]({}, undefined, async () => ({ variables: {} }));
  assert.equal(assembled.variables.provider, 'deepseek-official');
  assert.equal(assembled.variables.model, 'flash-model');
});

test('spawnOneShot calls agent.model.select() when agent.model omits current()', async () => {
  const { fake, state } = makeOneShotModelProbe(undefined, { hasCurrent: false });
  const registry = makeConfiguredRegistry(fake, { default_effort: 'high' });

  const job = await registry.spawn({ task: 'sync without current()', cwd: WORKSPACE });
  await job.promise;
  assert.equal(job.status, 'done');
  assert.deepEqual(state.selectCalls, [{
    sessionId: job.sessionId, provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  }]);
  assert.deepEqual(state.order, ['select', 'followup']);
  assert.deepEqual(state.followupActive, { provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high' });
});

test('spawnOneShot syncs a mismatched agent.model.current() (dropped reasoningEffort) via select() instead of agent/request', async () => {
  // The runtime's `agent.model.current()` can lag behind the selection the hub
  // resolved (e.g. `AgentOptions` dropped reasoningEffort), so it reports
  // { provider, model, reasoningEffort: undefined } even though one-shot asks
  // for 'high'. `agent.model.select()` must fix that before followup().
  const { fake, state } = makeOneShotModelProbe({
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: undefined,
  });
  const registry = makeConfiguredRegistry(fake, { default_effort: 'high' });

  const job = await registry.spawn({ task: 'sync dropped effort', cwd: WORKSPACE });
  await job.promise;
  assert.equal(job.status, 'done');
  assert.equal(job.effort, 'high', 'cfg.default_effort resolves the effort');
  assert.equal(createdAgentOptions(fake, job.sessionId).reasoningEffort, 'high');

  assert.deepEqual(state.selectCalls, [{
    sessionId: job.sessionId, provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  }], 'a mismatched effort must be synced through agent.model.select()');
  assert.ok(state.selectCalls.length === 1);
  assert.ok(state.order.indexOf('select') !== -1 && state.order.indexOf('select') < state.order.indexOf('followup'),
    'agent.model.select() must run BEFORE followup()');
  assert.equal(state.active.reasoningEffort, 'high');
  const built = fake.agents.get(job.sessionId);
  assert.equal((built.listeners['agent/request'] ?? []).length, 0,
    'no agent/request hook may be installed to rewrite the request');
});

test('spawnOneShot does not call agent.model.select() when agent.model.current() already matches', async () => {
  const { fake, state } = makeOneShotModelProbe({
    provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high',
  });
  const registry = makeConfiguredRegistry(fake, { default_effort: 'off' });

  const job = await registry.spawn({ task: 'already matches', cwd: WORKSPACE, effort: 'high' });
  await job.promise;
  assert.equal(job.status, 'done');
  assert.equal(state.selectCalls.length, 0, 'a matching current selection needs no redundant select()');
  assert.deepEqual(state.order, ['followup']);
  assert.deepEqual(state.active, { provider: 'deepseek-official', model: 'flash-model', reasoningEffort: 'high' });
});

// ---------- 8. real DSH tool/result parsing & one-shot soft cancel ----------

test('real DSH create tool/result (empty diffs, message.toolCallId) records canonical path once without relative+absolute duplication', async () => {
  const expectedPath = join(WORKSPACE, 'a.txt');
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('tool/call', {
        name: 'write',
        callId: 'call_00_create',
        arguments: JSON.stringify({ file_path: 'a.txt', content: 'a' }),
      });
      emit('tool/result', {
        message: {
          toolCallId: 'call_00_create',
          content: [{ type: 'tool-result', toolCallId: 'call_00_create', content: [] }],
        },
        meta: { operation: 'create', path: expectedPath, diffs: [] },
      });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'create file', cwd: WORKSPACE });
  await job.promise;

  const view = registry.view(job, true);
  assert.equal(view.status, 'done');
  assert.deepEqual(view.modifiedFiles, [expectedPath]);
  assert.equal(job._pendingWriteCalls.size, 0);
});

test('real DSH tool/result matches message.source.callId and content[0].toolCallId when diffs is empty and meta.path is absent', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('tool/call', {
        name: 'write',
        callId: 'call_src_1',
        arguments: JSON.stringify({ file_path: 'legacy-one.txt', content: '1' }),
      });
      emit('tool/result', {
        message: { source: { callId: 'call_src_1' }, content: [] },
        meta: { diffs: [] },
      });
      emit('tool/call', {
        name: 'write',
        callId: 'call_blk_2',
        arguments: JSON.stringify({ file_path: 'legacy-two.txt', content: '2' }),
      });
      emit('tool/result', {
        message: {
          content: [{ type: 'tool-result', toolCallId: 'call_blk_2', content: [] }],
        },
        meta: { diffs: [] },
      });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'legacy creates', cwd: WORKSPACE });
  await job.promise;

  const view = registry.view(job, true);
  assert.equal(view.status, 'done');
  assert.deepEqual(view.modifiedFiles, ['legacy-one.txt', 'legacy-two.txt']);
  assert.equal(job._pendingWriteCalls.size, 0);
});

test('ToolResultBlock.isError === true suppresses modifiedFiles even without top-level error or message.isError', async () => {
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      emit('tool/call', {
        name: 'write',
        callId: 'c_err',
        arguments: JSON.stringify({ file_path: 'src/blocked.mjs', content: 'x' }),
      });
      emit('tool/result', {
        message: {
          content: [{ type: 'tool-result', toolCallId: 'c_err', isError: true }],
        },
        meta: { operation: 'create', path: 'src/blocked.mjs', diffs: [] },
      });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'blocked write', cwd: WORKSPACE });
  await job.promise;

  const view = registry.view(job, true);
  assert.equal(view.status, 'done');
  assert.deepEqual(view.modifiedFiles, []);
  assert.equal(job._pendingWriteCalls.size, 0);
});

test('one-shot cancel() signals agent.cancel({ kind: "user" }) before dispose while preserving status and dispose_timed_out', async () => {
  const fake = makeCtx({ onFollowup: async () => never(), dispose: never });
  const registry = makeRegistry(fake, { disposeTimeoutMs: 50 });

  const job = await registry.spawn({ task: 'cancelable one-shot', cwd: WORKSPACE });
  assert.equal(await until(() => job.handle !== null && fake.log.followups.length === 1), true);

  await registry.cancel(job.id);
  const built = fake.agents.get(job.sessionId);
  assert.deepEqual(built.record.cancels, [{ kind: 'user' }]);
  assert.equal(job.status, 'cancelled');
  assert.equal(job.stopReason, 'cancelled');

  const view = registry.view(job, true);
  assert.equal(view.status, 'cancelled');
  assert.equal(view.dispose_timed_out, true);
  registry.clearStallWatchdog(job);
});
