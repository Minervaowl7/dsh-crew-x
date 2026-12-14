// v0.3.0 Batch 1 foundation: settlement-time offload, the event-driven
// multi-job wait, atomic batch enqueue, the issue-#1 hub-side model guard, the
// async status shard, and the hub client's transient-failure recovery.
//
// What is under test here is SHIPPED code. The DSH runtime is faked (`ctx.agents`,
// `ctx.sessions`, `ctx.get`) and the HTTP layer is driven through the real route
// handlers, because a real DSH profile is exactly what a test must never touch.
//
// Isolation: HOME / USERPROFILE point at a temp dir BEFORE src/hub/index.mjs is
// imported (it resolves ~/.config/dsh-crew when it reads config), and the session
// permission ceiling is cleared so an inherited DSH_CREW_MAX_PERMISSION cannot
// change what these jobs are allowed to do.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync,
} from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-v030-home-'));
const WORKSPACE = mkdtempSync(join(tmpdir(), 'dsh-crew-v030-ws-'));
const OTHER_WORKSPACE = mkdtempSync(join(tmpdir(), 'dsh-crew-v030-ws2-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
const ORIG_MAX_PERMISSION = process.env.DSH_CREW_MAX_PERMISSION;

process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;
delete process.env.DSH_CREW_MAX_PERMISSION;

const {
  WorkerRegistry,
  settleJob,
} = await import('../src/hub/index.mjs');
const { writeShardAtomically, createShardWriter, readMergedStatus, clampShardJobs } =
  await import('../src/status-shard.mjs');
const { createHubClient } = await import('../src/hub-client.mjs');
const { configuredBindings, isBindingAllowed } = await import('../src/tier-binding.mjs');

// `createShardWriter` registers process-level exit/SIGINT/SIGTERM listeners by
// design (it must delete its shard on exit). This file creates several writers
// across several tests, so it raises the ceiling once rather than emitting a
// spurious MaxListenersExceededWarning for a leak that is not there.
process.setMaxListeners(Math.max(process.getMaxListeners(), 50));

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  if (ORIG_MAX_PERMISSION === undefined) delete process.env.DSH_CREW_MAX_PERMISSION;
  else process.env.DSH_CREW_MAX_PERMISSION = ORIG_MAX_PERMISSION;
  for (const dir of [ISOLATED_HOME, WORKSPACE, OTHER_WORKSPACE]) {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- small async helpers ----------

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Poll `predicate` until it is true or the budget runs out. */
async function until(predicate, timeoutMs = 4000, stepMs = 10) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(stepMs);
  }
  return predicate();
}

/** A promise that never settles: "this turn hangs". */
const never = () => new Promise(() => {});

// ---------- fake hub context ----------

/**
 * A fake `ctx` for WorkerRegistry.
 *
 * `onFollowup({ emit, record })` decides what one turn does, so a test can drive
 * completion, hang, or emit events without a runtime.
 */
function makeCtx({ onFollowup, dispose } = {}) {
  const log = { creates: [], followups: [], disposes: 0, flushes: 0 };
  const agents = new Map();

  const buildAgent = (options) => {
    const record = { sessionId: options.sessionId, followups: 0, cancels: [], pending: null };
    const listeners = {};
    const session = {
      header: { cwd: options.meta?.cwd ?? null },
      events: [],
      async append() {},
    };
    const emit = (type, data) => {
      for (const fn of listeners['session/event'] ?? []) fn(session, { type, data });
    };
    const agent = {
      session,
      id: options.sessionId,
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
      cancel(cause) { record.cancels.push(cause); },
    };
    agents.set(options.sessionId, { emit, record, agent, session, listeners });
    return { record, agent, listeners, session };
  };

  const defaultTurn = (emit) => {
    emit('assistant/message', { message: { content: [{ type: 'text', text: 'ok' }] } });
    emit('turn/end', { reason: { kind: 'completed' } });
  };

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

/** A registry whose reaper is off and whose tier bindings are pinned. */
function makeRegistry(fake, { config = {}, options = {} } = {}) {
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0, ...options });
  registry.getConfig = () => ({
    flash_provider: 'deepseek-official',
    flash_model: 'flash-model',
    pro_provider: 'deepseek-official',
    pro_model: 'pro-model',
    ...config,
  });
  return registry;
}

/** A turn that finishes immediately with `text`. */
function finishingTurn(text) {
  return async ({ emit }) => {
    emit('assistant/message', { message: { content: [{ type: 'text', text }] } });
    emit('turn/end', { reason: { kind: 'completed' } });
  };
}

// =========================================================================
// 1. settlement-time offload
// =========================================================================

test('settleJob skips the offload hook entirely when the registry is null', async () => {
  const fake = makeCtx({ onFollowup: finishingTurn('done body') });
  const registry = makeRegistry(fake, { options: { offloadReports: false } });

  // A job with a REAL workspace: with a registry it would be written. With
  // `registry === null` the pure state machine must not write anything.
  const job = {
    id: 'job-null-registry',
    status: 'running',
    stopReason: null,
    error: null,
    texts: ['done body'],
    cwd: WORKSPACE,
    waiters: [],
    _disposers: [],
    settled: false,
  };

  let woken = 0;
  job.waiters.push(() => { woken += 1; });

  assert.equal(settleJob(null, job, { status: 'done', stopReason: 'completed', result: 'done body' }), true);
  assert.equal(job.settled, true);
  assert.equal(job.status, 'done');
  assert.equal(job.result, 'done body', 'the pure path still records the body');
  assert.equal(woken, 1, 'the waiters are still released without a registry');

  // No summary, no report, no settle sequence: none of that happened.
  assert.equal(job.report_path, undefined, 'a null registry must not have produced a report');
  assert.equal(job.settleSeq, undefined);
  assert.equal(job.summary, undefined);

  // And definitively nothing on disk.
  assert.equal(existsSync(join(WORKSPACE, '.dsh-reports')), false,
    'a null-registry settle must not create a reports directory');
  assert.equal(registry.offloadReports, false);
});

test('settleJob writes a .dsh-reports report in a real workspace and KEEPS job.result', async () => {
  const body = 'CHANGED:\n- src/a.mjs\nVERIFIED:\n- npm test\nUNVERIFIED:\n- none\n\nAll done.';
  const fake = makeCtx({ onFollowup: finishingTurn(body) });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'write it down', cwd: WORKSPACE, permission: 'workspace-write' });
  await job.promise;

  assert.equal(job.status, 'done');
  // THE invariant: the in-memory body survives settlement untouched, so a later
  // `dsh_worker_result({ full_reply: true })` can read the whole thing back.
  assert.equal(job.result, body, 'the in-memory result must not be truncated or deleted');

  assert.equal(typeof job.report_path, 'string', 'a settled job carries its report path');
  assert.equal(job.report_path.endsWith('.md'), true);
  const reportsDir = join(WORKSPACE, '.dsh-reports');
  assert.equal(existsSync(reportsDir), true, 'the report lands in <cwd>/.dsh-reports');
  assert.equal(dirname(job.report_path), reportsDir, 'and in THIS workspace');
  assert.equal(existsSync(job.report_path), true);

  const onDisk = readFileSync(job.report_path, 'utf8');
  assert.match(onDisk, /# DSH Worker Report:/, 'the report carries its header');
  assert.ok(onDisk.includes('All done.'), 'the whole body is in the report');

  // The navigation index is derived from the exact string on disk.
  assert.equal(job.report_index.path, job.report_path);
  assert.ok(job.report_index.total_lines > 0);
  assert.ok(Array.isArray(job.report_index.headings));
  assert.equal(typeof job.tail_summary, 'string');

  // The summary contract was parsed off the body.
  assert.equal(job.summary_missing, false, 'a well-formed contract is parsed');
  assert.equal(job.summary.type, 'implementation');
  assert.deepEqual(job.summary.changed, ['src/a.mjs']);

  // A monotonic settlement index names the order jobs ended in.
  assert.equal(Number.isInteger(job.settleSeq), true);
  assert.ok(job.settleSeq > 0);

  // .gitignore is kept idempotent for the default report dir.
  const gitignore = readFileSync(join(WORKSPACE, '.gitignore'), 'utf8');
  assert.match(gitignore, /\.dsh-reports\//);
});

test('settleJob creates no stray directories for a virtual (nonexistent) cwd', async () => {
  const fake = makeCtx({ onFollowup: finishingTurn('fixture body') });
  const registry = makeRegistry(fake);

  // Exactly the shape tests/worker-handoff-registry.test.mjs uses: a cwd that
  // does not exist anywhere. Writing `/.dsh-reports` at the filesystem root (or
  // `D:\.dsh-reports`) is the bug this pins down.
  const job = await registry.spawn({ task: 'fixture only', cwd: '/fixture', permission: 'workspace-write' });
  await job.promise;

  assert.equal(job.status, 'done');
  assert.equal(job.result, 'fixture body');
  assert.equal(job.report_path, undefined, 'no report path for a virtual workspace');
  assert.equal(existsSync(join('/fixture', '.dsh-reports')), false);
  // The settle still happened: sequence and summary are independent of disk.
  assert.ok(job.settleSeq > 0);
  assert.equal(typeof job.summary, 'object');
});

test('a needs_input job keeps its JSON result through settlement', async () => {
  let disposed = false;
  const agent = {
    session: { async append() {} },
    async whenIdle() { await this.pending; },
    pending: Promise.resolve(),
    followup() {
      this.pending = handler({ questions: [{ id: 'q1', question: 'Overwrite the file?' }] }).catch(() => {});
    },
  };
  let handler;
  const ctx = {
    logger: { warn() {}, info() {} },
    get() { return undefined; },
    sessions: { async flush() {} },
    agents: {
      async create(options) {
        await options.setup({ agent: { session: agent.session }, on(name, fn) { if (name === 'user-questions/request') handler = fn; } });
        return { agent, async dispose() { disposed = true; } };
      },
    },
  };
  const registry = new WorkerRegistry(ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({ flash_model: 'flash-model', pro_model: 'pro-model' });

  const job = await registry.spawn({ task: 'needs an answer', cwd: WORKSPACE, permission: 'workspace-write' });
  await job.promise;

  assert.equal(job.status, 'needs_input');
  assert.equal(disposed, true, 'the runtime is stopped before another step can run');
  // THE regression this pins: settlement must not overwrite the handoff payload
  // with the last assistant text. The JSON is the only thing that carries the
  // question back to the orchestrator.
  const parsed = JSON.parse(job.result);
  assert.equal(parsed.needs_input, true);
  assert.equal(parsed.questions[0].id, 'q1');
  // And the report, if one was written, contains that same JSON.
  if (job.report_path !== undefined) {
    assert.ok(readFileSync(job.report_path, 'utf8').includes('needs_input'));
  }
});

test('dispose_timed_out is recorded BEFORE settlement, so the report says so', async () => {
  // A handle whose dispose() never resolves: the bounded teardown gives up and
  // the flag must already be on the job when settleJob runs.
  const fake = makeCtx({ onFollowup: () => never(), dispose: never });
  const registry = makeRegistry(fake, { options: { disposeTimeoutMs: 60 } });

  const job = await registry.spawn({ task: 'wedge the teardown', cwd: WORKSPACE, stall_timeout_sec: 1 });
  assert.equal(await until(() => job.settled, 6000), true, 'the stall watchdog must reclaim the job');

  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'stalled');
  assert.equal(job.dispose_timed_out, true, 'the overrun is observable on the job');

  // The ordering claim: the flag existed before the report was written, so the
  // on-disk report carries it too.
  assert.equal(typeof job.report_path, 'string', 'the stalled job still got a report');
  const onDisk = readFileSync(job.report_path, 'utf8');
  assert.match(onDisk, /dispose_timed_out: true/,
    'the report must record the teardown overrun (flag written before settleJob)');
});

test('view surfaces the settlement facts, and only withResult carries the index', async () => {
  const fake = makeCtx({ onFollowup: finishingTurn('CHANGED:\n- x\nVERIFIED:\n- y\nUNVERIFIED:\n- none') });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'view me', cwd: WORKSPACE, permission: 'workspace-write' });
  await job.promise;

  const plain = registry.view(job);
  assert.equal(typeof plain.settleSeq, 'number');
  assert.equal(plain.report_path, job.report_path);
  assert.equal(plain.summary.type, 'implementation');
  assert.equal(plain.summary_missing, false);
  assert.equal(typeof plain.tail_summary, 'string');
  assert.equal(plain.report_index, undefined, 'the heading index is not on the cheap list view');
  assert.equal(plain.result, undefined, 'nor is the body');

  const full = registry.view(job, true);
  assert.equal(full.result, job.result, 'withResult still carries the untouched body');
  assert.deepEqual(full.report_index, job.report_index);
  assert.equal(full.stopReason, 'completed');
});

// =========================================================================
// 2. GET /jobs/wait
// =========================================================================

/** Build the real routes the hub registers, without a DSH runtime. */
async function buildRoutes(options) {
  // `node --test --test-isolation=none` imports EVERY test file before running
  // any test, and each one points HOME at its own temp dir at module scope. The
  // last file loaded therefore wins for the whole process, so the assignment at
  // the top of this file is undone by the time these tests execute. Re-assert it
  // here, where the hub actually reads its config from.
  process.env.HOME = ISOLATED_HOME;
  process.env.USERPROFILE = ISOLATED_HOME;
  const fake = makeCtx(options);
  // `extend` lets a test add the one service a route needs (e.g. `agents.resume`
  // for the session-resume path) without reimplementing the whole fake.
  options?.extend?.(fake.ctx);
  const routes = [];
  const ctx = {
    ...fake.ctx,
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {}; },
    inject(_names, cb) {
      return cb({
        webServer: {
          register(spec) { routes.push(spec); return () => {}; },
          address() { return { address: '127.0.0.1', port: 0 }; },
          server: { once() {}, removeListener() {} },
        },
      });
    },
  };
  const { apply } = await import('../src/hub/index.mjs');
  const dispose = await apply(ctx);
  const route = (path) => routes.find((r) => (r.kind === 'exact' ? r.path === path : path.startsWith(r.path)));
  return { routes, route, fake, dispose };
}

/**
 * Drive one route with a fake req/res, capturing status and JSON body.
 *
 * `onCreate` receives the fake `res` so a test can simulate a client hang-up by
 * emitting `close` before the handler answers.
 */
function makeCaller(route, { path, method = 'GET', body, contentType = 'application/json' } = {}) {
  return async ({ onCreate } = {}) => {
    const raw = JSON.stringify(body ?? {});
    const req = {
      method,
      url: path,
      headers: {
        host: '127.0.0.1:45678',
        ...(body === undefined ? {} : { 'content-type': contentType }),
      },
      socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(raw); },
    };
    const answer = { status: 0, body: null, closed: false };
    const listeners = new Map();
    const res = {
      writableEnded: false,
      writeHead(status) { answer.status = status; },
      end(payload) {
        answer.body = payload === undefined ? null : JSON.parse(payload);
        res.writableEnded = true;
      },
      on(name, fn) { listeners.set(name, fn); },
      removeListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
    };
    onCreate?.(res, { emitClose: () => { answer.closed = true; listeners.get('close')?.(); } });
    await route.handler(req, res);
    return answer;
  };
}

test('GET /jobs/wait is matched before the /jobs/:id wildcard', async () => {
  const { route } = await buildRoutes({ onFollowup: () => never() });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  assert.ok(jobsRoute, 'the jobs route is registered');

  // A request for /jobs/wait must NOT be answered as "job id 'wait'" (404).
  const answer = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs/wait?ids=missing-one&mode=all&wait=0',
  })();
  assert.equal(answer.status, 200, 'the wait route answered, not the :id wildcard');
  assert.equal(answer.body.ok, true);
  assert.deepEqual(answer.body.missing, ['missing-one']);
  assert.deepEqual(answer.body.running, []);
  assert.deepEqual(answer.body.settled, []);
});

test('GET /jobs/wait validates its query parameters', async () => {
  const { route } = await buildRoutes({ onFollowup: () => never() });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  const call = (query) => makeCaller(jobsRoute, { path: `/_dsh/dsh-crew/jobs/wait${query}` })();

  // No ids at all -> 400 (an empty id list is a caller bug, not "wait for nothing").
  for (const query of ['', '?ids=', '?ids=,,,']) {
    const refused = await call(query);
    assert.equal(refused.status, 400, `ids query ${JSON.stringify(query)} must be refused`);
    assert.equal(refused.body.ok, false);
  }

  // A bad mode is refused rather than silently treated as 'all'.
  const badMode = await call('?ids=a&mode=some');
  assert.equal(badMode.status, 400);
  // A fractional / negative wait is refused (garbage must not mean "no wait").
  for (const bad of ['-1', '1.5', 'abc']) {
    const refused = await call(`?ids=a&wait=${bad}`);
    assert.equal(refused.status, 400, `wait=${bad} must be refused`);
  }
  // A non-integer coalesce_ms is refused too.
  const badCoalesce = await call('?ids=a&coalesce_ms=lots');
  assert.equal(badCoalesce.status, 400);

  // An over-limit wait is CLAMPED (it returns promptly for an unknown id rather
  // than refusing the caller for asking for too long a window).
  const clamped = await call('?ids=unknown-id&wait=600&mode=all');
  assert.equal(clamped.status, 200);
  assert.deepEqual(clamped.body.missing, ['unknown-id']);
});

test('GET /jobs/wait reports unknown ids in missing[] and dedupes them', async () => {
  const { route } = await buildRoutes({ onFollowup: () => never() });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  const answer = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs/wait?ids=ghost-a,ghost-b,ghost-a&mode=all&wait=0',
  })();
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body.missing, ['ghost-a', 'ghost-b'], 'deduped, order preserved');
  assert.deepEqual(answer.body.running, []);
  assert.deepEqual(answer.body.settled, []);
});

test('GET /jobs/wait mode=all returns instantly when everything already settled', async () => {
  const { route, fake } = await buildRoutes({ onFollowup: finishingTurn('quick') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  // The route builds its OWN registry, so drive it through the HTTP surface:
  // create two jobs, let them settle, then wait for them.
  const spawn = makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs', method: 'POST',
    body: { task: 'one', cwd: WORKSPACE, permission: 'read-only' },
  });
  const first = await spawn();
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const id = first.body.job.id;
  await until(() => fake.log.creates.length >= 1, 3000);

  const started = Date.now();
  const answer = await makeCaller(jobsRoute, {
    path: `/_dsh/dsh-crew/jobs/wait?ids=${id}&mode=all&wait=30`,
  })();
  const elapsed = Date.now() - started;
  assert.equal(answer.status, 200);
  // A settled job must answer at once, not park for 30 s.
  assert.ok(elapsed < 2500, `must not wait out the window for an already-settled job (took ${elapsed}ms)`);
  assert.ok(answer.body.settled.some((v) => v.id === id), 'the settled job is reported');
  assert.equal(answer.body.running.length, 0);
});

test('aborting a waitMany signal leaves job.waiters empty (client hang-up path)', async () => {
  // The HTTP route wires `res.on('close')` to an AbortController; this is the
  // exact contract it depends on, asserted at the seam that owns the waiters.
  const fake = makeCtx({ onFollowup: () => never() });
  const registry = makeRegistry(fake);

  const a = await registry.spawn({ task: 'a', cwd: WORKSPACE, permission: 'read-only' });
  const b = await registry.spawn({ task: 'b', cwd: OTHER_WORKSPACE, permission: 'read-only' });

  const ac = new AbortController();
  const waiting = registry.waitMany({
    ids: [a.id, b.id], mode: 'all', timeoutMs: 30_000, signal: ac.signal,
  });

  // The callbacks are mounted while it waits.
  assert.equal(await until(() => a.waiters.length === 1 && b.waiters.length === 1, 3000), true,
    'the wait mounts one callback on every running job');

  // The client hangs up.
  ac.abort();
  const result = await waiting;

  assert.equal(result.ok, true, 'an aborted wait still answers with its snapshot');
  assert.deepEqual(result.running, [a.id, b.id]);
  // THE anti-leak requirement.
  assert.equal(a.waiters.length, 0, 'no callback survives the abort on job A');
  assert.equal(b.waiters.length, 0, 'no callback survives the abort on job B');

  await registry.cancel(a.id);
  await registry.cancel(b.id);
});

test('GET /jobs/wait aborts its wait when the response closes early', async () => {
  const { route, fake } = await buildRoutes({ onFollowup: () => never() });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  const spawned = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs', method: 'POST',
    body: { task: 'hang forever', cwd: WORKSPACE, permission: 'read-only' },
  })();
  assert.equal(spawned.status, 200, JSON.stringify(spawned.body));
  const id = spawned.body.job.id;

  // A 60 s wait on a job that never settles: the ONLY thing that can end it is
  // the close listener the route installs. Without it this test would hang.
  const raw = '';
  const req = {
    method: 'GET',
    url: `/_dsh/dsh-crew/jobs/wait?ids=${id}&mode=all&wait=60`,
    headers: { host: '127.0.0.1:45678', 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { if (raw !== '') yield Buffer.from(raw); },
  };
  const listeners = new Map();
  const answer = { status: 0, body: null };
  const res = {
    writableEnded: false,
    writeHead(status) { answer.status = status; },
    end(payload) { answer.body = payload === undefined ? null : JSON.parse(payload); res.writableEnded = true; },
    on(name, fn) { listeners.set(name, fn); },
    removeListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
  };

  const started = Date.now();
  // Hang up shortly after the handler parked.
  const timer = setTimeout(() => { listeners.get('close')?.(); }, 80);
  await jobsRoute.handler(req, res);
  clearTimeout(timer);
  const elapsed = Date.now() - started;

  assert.ok(elapsed < 5000, `the close event must end the wait, not the 60 s timer (took ${elapsed}ms)`);
  // The route removes its listener in `finally`, so nothing is left attached.
  assert.equal(listeners.has('close'), false, 'the route detaches its close listener');

  // And the job is no longer carrying a waiter from this request.
  const listed = await makeCaller(jobsRoute, { path: '/_dsh/dsh-crew/jobs' })();
  const entry = listed.body.jobs.find((j) => j.id === id);
  assert.ok(entry, 'the job is still listed');
  assert.equal(entry.status, 'running');
  assert.ok(fake.log.creates.length >= 1);
});

test('a settled job wakes a parked waitMany instead of leaving it to time out', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const fake = makeCtx({
    onFollowup: async ({ emit }) => {
      await gate;
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'late ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);
  const job = await registry.spawn({ task: 'eventually', cwd: WORKSPACE, permission: 'read-only' });

  const started = Date.now();
  const waiting = registry.waitMany({ ids: [job.id], mode: 'all', timeoutMs: 20_000 });
  await sleep(60);
  release();
  const result = await waiting;
  const elapsed = Date.now() - started;

  assert.equal(result.settled.length, 1, 'the settled job is reported');
  assert.equal(result.settled[0].id, job.id);
  // Event-driven, not poll-driven: it must wake on settlement.
  assert.ok(elapsed < 5000, `the wait must be woken by the settle, not by its timer (took ${elapsed}ms)`);
  assert.deepEqual(result.running, []);
});

test('waitMany removes its waiter from every job on timeout', async () => {
  const fake = makeCtx({ onFollowup: () => never() });
  const registry = makeRegistry(fake);

  const a = await registry.spawn({ task: 'a', cwd: WORKSPACE, permission: 'read-only' });
  const b = await registry.spawn({ task: 'b', cwd: OTHER_WORKSPACE, permission: 'read-only' });
  assert.equal(a.waiters.length, 0);
  assert.equal(b.waiters.length, 0);

  const started = Date.now();
  const result = await registry.waitMany({ ids: [a.id, b.id], mode: 'all', timeoutMs: 120 });
  const elapsed = Date.now() - started;

  assert.ok(elapsed >= 100, `the window must be honoured (took ${elapsed}ms)`);
  assert.deepEqual(result.running, [a.id, b.id]);
  assert.deepEqual(result.settled, []);
  // THE anti-leak requirement: after the window closes, no callback survives.
  assert.equal(a.waiters.length, 0, 'job A has no leftover waiter');
  assert.equal(b.waiters.length, 0, 'job B has no leftover waiter');

  // Clean up the hanging jobs so the process can exit.
  await registry.cancel(a.id);
  await registry.cancel(b.id);
});

test('waitMany mode=any returns on the FIRST settlement and unloads the rest', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      if (record.sessionId.includes('slow')) await gate;
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  const slow = await registry.spawn({ task: 'slow', cwd: WORKSPACE, permission: 'read-only' });
  // Force the "slow" job to be the one that hangs: its session id is random, so
  // gate on the settle of the OTHER job instead.
  release();

  const fast = await registry.spawn({ task: 'fast', cwd: OTHER_WORKSPACE, permission: 'read-only' });

  const result = await registry.waitMany({
    ids: [slow.id, fast.id], mode: 'any', timeoutMs: 5000,
  });
  assert.equal(result.ok, true);
  assert.ok(result.settled.length >= 1, 'the settled job is reported');
  assert.ok(result.settled.some((v) => v.id === fast.id), 'mode=any reports the job that finished');
  // Whatever is still running keeps NO waiter from this call.
  if (result.running.includes(slow.id)) {
    assert.equal(slow.waiters.length, 0, 'the finished wait left no callback behind');
  }
  await registry.cancel(slow.id).catch(() => {});
});

test('waitMany settled entries carry the fields a watcher needs (no second fetch)', async () => {
  const fake = makeCtx({
    onFollowup: finishingTurn('CHANGED:\n- a.mjs\nVERIFIED:\n- ran it\nUNVERIFIED:\n- none\n\nbody text'),
  });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({ task: 'report me', cwd: WORKSPACE, permission: 'workspace-write' });
  await job.promise;

  const result = await registry.waitMany({ ids: [job.id], mode: 'all', timeoutMs: 0 });
  assert.equal(result.ok, true);
  assert.equal(result.settled.length, 1);
  const view = result.settled[0];

  // The documented zero-fetch contract.
  for (const key of ['id', 'status', 'stopReason', 'summary', 'summary_missing', 'report_path', 'report_index',
    'tail_summary', 'error', 'startedAt', 'endedAt', 'settleSeq']) {
    assert.ok(key in view, `settled[] must carry ${key}`);
  }
  assert.equal(view.id, job.id);
  assert.equal(view.status, 'done');
  assert.equal(view.stopReason, 'completed');
  assert.equal(view.report_path, job.report_path);
  assert.equal(view.summary_missing, false);
  assert.equal(typeof view.tail_summary, 'string');

  // `running` is an array of full ID STRINGS, so the caller can pass it straight
  // back as ?ids= without reshaping it.
  assert.ok(Array.isArray(result.running));
  assert.equal(typeof result.maxSettleSeq, 'number');
  assert.ok(result.maxSettleSeq > 0);
  // The body is deliberately NOT in a multi-job wait payload.
  assert.equal(view.result, undefined, 'the body stays out of a multi-job wait');
});

test('waitMany mode=any coalescing window is FIXED and does not slide', async () => {
  // Two fast jobs settle close together. With a 150ms window the FIRST settle
  // opens it; the second settle must NOT restart it.
  const gates = new Map();
  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      const gate = gates.get(record.sessionId);
      if (gate !== undefined) await gate;
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const registry = makeRegistry(fake);

  let openA;
  let openB;
  const gateA = new Promise((r) => { openA = r; });
  const gateB = new Promise((r) => { openB = r; });
  // The registry mints session ids; capture them as the jobs are created by
  // pre-registering a gate for each created session.
  const created = [];
  const realCreate = fake.ctx.agents.create;
  fake.ctx.agents.create = async (options) => {
    created.push(options.sessionId);
    return realCreate(options);
  };

  const jobA = await registry.spawn({ task: 'A', cwd: WORKSPACE, permission: 'read-only' });
  const jobB = await registry.spawn({ task: 'B', cwd: OTHER_WORKSPACE, permission: 'read-only' });
  gates.set(created[0], gateA);
  gates.set(created[1], gateB);

  const started = Date.now();
  const waiting = registry.waitMany({
    ids: [jobA.id, jobB.id], mode: 'any', timeoutMs: 10_000, coalesceMs: 150,
  });

  // First settle opens the window.
  openA();
  await until(() => jobA.settled, 2000);
  // Then the second settle, well INSIDE the window. A sliding window would move
  // the deadline out; a fixed one keeps it where the first settle put it.
  await sleep(40);
  openB();

  const result = await waiting;
  const elapsed = Date.now() - started;

  assert.equal(result.ok, true);
  assert.ok(result.settled.length >= 1);
  // The window is bounded by the FIRST settlement plus coalesceMs, plus slack —
  // never resynchronised to the later settlement.
  assert.ok(elapsed < 150 + 900, `the coalescing window must not slide (took ${elapsed}ms)`);
});

test('waitMany mode=any with coalesce_ms=0 returns immediately on the first settle', async () => {
  const fake = makeCtx({ onFollowup: () => never() });
  const registry = makeRegistry(fake);

  const stuck = await registry.spawn({ task: 'stuck', cwd: WORKSPACE, permission: 'read-only' });
  const quickFake = fake;
  // Settle one of them by cancelling it.
  const started = Date.now();
  const waiting = registry.waitMany({ ids: [stuck.id], mode: 'any', timeoutMs: 5000, coalesceMs: 0 });
  setTimeout(() => { registry.cancel(stuck.id); }, 50);
  const result = await waiting;
  const elapsed = Date.now() - started;

  assert.equal(result.ok, true);
  assert.ok(elapsed < 800, `coalesce_ms=0 must not add a trailing window (took ${elapsed}ms)`);
  assert.equal(quickFake.log.creates.length, 1);
});

/**
 * A registry whose jobs hold their turn open, released on demand.
 *
 * Gates are bound by CREATION ORDER, not by session id and not by a map filled
 * after the fact: `onFollowup` runs on a promise chain started inside `spawn()`,
 * so anything assigned after the `await` would be a race. The gate promise
 * exists before the job does, and the index is taken at `agents.create` time
 * (which happens strictly in creation order).
 */
function makeGatedRegistry({ count = 2 } = {}) {
  const order = [];
  const gates = Array.from({ length: count }, () => {
    let release;
    const promise = new Promise((resolve) => { release = resolve; });
    return { promise, release };
  });
  const fake = makeCtx({
    onFollowup: async ({ emit, record }) => {
      const at = order.indexOf(record.sessionId);
      const gate = gates[at];
      if (gate !== undefined) await gate.promise;
      emit('assistant/message', { message: { content: [{ type: 'text', text: 'ok' }] } });
      emit('turn/end', { reason: { kind: 'completed' } });
    },
  });
  const realCreate = fake.ctx.agents.create;
  fake.ctx.agents.create = async (options) => {
    if (!order.includes(options.sessionId)) order.push(options.sessionId);
    return realCreate(options);
  };
  const registry = makeRegistry(fake);
  return { registry, fake, order, gates, open: (i) => gates[i].release() };
}

test('waitMany mode=any answers AT ONCE when the opening snapshot already satisfies it', async () => {
  // THE regression: A has already settled while B is still running, so the
  // condition mode=any exists for is true BEFORE the wait starts. Nothing has
  // been "coalesced" yet — no settlement arrived while waiting — so the caller
  // must not be made to sit through the merge window. It used to: the very
  // first evaluate() opened the window and the call returned coalesceMs later.
  const { registry, open } = makeGatedRegistry();

  const a = await registry.spawn({ task: 'A', cwd: WORKSPACE, permission: 'read-only' });
  open(0);
  await a.promise;
  assert.equal(a.settled, true, 'A must be settled BEFORE the wait starts');

  const b = await registry.spawn({ task: 'B', cwd: OTHER_WORKSPACE, permission: 'read-only' });
  assert.equal(b.status, 'running', 'B is still running when the wait opens');

  const started = Date.now();
  const result = await registry.waitMany({
    ids: [a.id, b.id], mode: 'any', timeoutMs: 30_000, coalesceMs: 500,
  });
  const elapsed = Date.now() - started;

  assert.equal(result.ok, true);
  assert.deepEqual(result.running, [b.id], 'the still-running job is reported');
  assert.equal(result.settled.length, 1);
  assert.equal(result.settled[0].id, a.id);
  // The whole point: far below the 500 ms window it must not have consumed.
  assert.ok(elapsed < 250,
    `an already-satisfied any-wait must return immediately (took ${elapsed}ms of a 500ms window)`);

  await registry.cancel(b.id);
});

test('waitMany mode=any does NOT leak a waiter per coalescing round', async () => {
  // Round 1 parks with A/B running. A settles: that wake-up opens the fixed
  // merge window, the loop runs again and re-parks on B for the rest of the
  // window. Before this was fixed, every round mounted a DISTINCT callback and
  // `finally` could only remove the newest one — B kept one dead closure per
  // round forever, woken (and retained) by every later settlement.
  const { registry, open } = makeGatedRegistry();

  const a = await registry.spawn({ task: 'A', cwd: WORKSPACE, permission: 'read-only' });
  const b = await registry.spawn({ task: 'B', cwd: OTHER_WORKSPACE, permission: 'read-only' });

  const ac = new AbortController();
  const waiting = registry.waitMany({
    ids: [a.id, b.id], mode: 'any', timeoutMs: 30_000, coalesceMs: 400, signal: ac.signal,
  });
  assert.equal(await until(() => a.waiters.length === 1 && b.waiters.length === 1, 2000), true,
    'round 1 parks one callback on each running job');

  // A settles: round 1 ends, the merge window opens, round 2 parks again.
  open(0);
  assert.equal(await until(() => a.settled, 2000), true);
  assert.equal(await until(() => b.waiters.length === 1, 2000), true,
    'round 2 parks exactly ONE callback on the surviving job');

  // The client hangs up mid-window, i.e. while round 2 is parked.
  ac.abort();
  const result = await waiting;

  assert.equal(result.ok, true);
  assert.deepEqual(result.running, [b.id]);
  assert.equal(b.waiters.length, 0, 'every round\u2019s callback is gone from the surviving job');

  // A later settlement must not wake anything that was left behind.
  open(1);
  assert.equal(await until(() => b.settled, 2000), true);
  assert.equal(b.waiters.length, 0, 'and nothing is re-added by a later settle');
});

test('waitMany mode=all does NOT leak a waiter across sequential settlements', async () => {
  // mode=all re-parks after EVERY settlement: A settles, B is still running, so
  // round 2 parks on B. Each round used to leave its own callback in
  // `b.waiters`, and only the last one was removable.
  const { registry, open } = makeGatedRegistry();

  const a = await registry.spawn({ task: 'A', cwd: WORKSPACE, permission: 'read-only' });
  const b = await registry.spawn({ task: 'B', cwd: OTHER_WORKSPACE, permission: 'read-only' });

  const ac = new AbortController();
  const waiting = registry.waitMany({
    ids: [a.id, b.id], mode: 'all', timeoutMs: 30_000, signal: ac.signal,
  });

  open(0);
  assert.equal(await until(() => a.settled, 2000), true);
  // Round 2 is now parked on B alone. If the first round's callback were still
  // there this would be 2.
  assert.equal(await until(() => b.waiters.length === 1, 2000), true,
    'the second round installs exactly one callback, not one per round');

  ac.abort();
  const result = await waiting;

  assert.equal(result.ok, true);
  assert.deepEqual(result.running, [b.id]);
  assert.equal(b.waiters.length, 0, 'aborting after a mid-wait round leaves nothing behind');

  open(1);
  assert.equal(await until(() => b.settled, 2000), true);
  assert.equal(b.waiters.length, 0);
});

test('waitMany mode=all ending normally leaves no waiter on any job', async () => {
  // The same anti-leak claim on the SUCCESS path (every job settled), which is
  // the one that must not leave anything behind whichever way it exits.
  const { registry, open } = makeGatedRegistry();

  const a = await registry.spawn({ task: 'A', cwd: WORKSPACE, permission: 'read-only' });
  const b = await registry.spawn({ task: 'B', cwd: OTHER_WORKSPACE, permission: 'read-only' });

  const waiting = registry.waitMany({ ids: [a.id, b.id], mode: 'all', timeoutMs: 20_000 });
  open(0);
  await until(() => a.settled, 2000);
  open(1);

  const result = await waiting;
  assert.deepEqual(result.running, []);
  assert.equal(result.settled.length, 2);
  assert.equal(a.waiters.length, 0, 'a settled job holds no callback');
  assert.equal(b.waiters.length, 0, 'a settled job holds no callback');
});

test('a virtual cwd plus a real report_dir writes ONLY into report_dir (no /fixture)', async () => {
  // The combination that used to escape: `cwd` is a path that does not exist on
  // this disk (`/fixture`, the shape other suites use) while `report_dir` IS a
  // real directory. The report writer resolves its target against `cwd`, so
  // handing it the virtual path created `/.dsh-reports` or `D:\fixture\.dsh-reports`
  // — a stray directory at the filesystem root.
  const reportDir = mkdtempSync(join(tmpdir(), 'dsh-crew-v030-rd-'));
  try {
    const fake = makeCtx({ onFollowup: finishingTurn('explicit body') });
    const registry = makeRegistry(fake);

    const job = await registry.spawn({
      task: 'explicit target only',
      cwd: '/fixture',
      report_dir: reportDir,
      permission: 'workspace-write',
    });
    await job.promise;

    assert.equal(job.status, 'done');
    assert.equal(typeof job.report_path, 'string', 'the report was still written');
    // It landed in the directory the caller named, resolved against itself.
    assert.equal(dirname(job.report_path), reportDir,
      `the report must land in report_dir, got ${job.report_path}`);
    assert.equal(existsSync(job.report_path), true);

    // Nothing was created for the virtual cwd on either form of the root.
    for (const stray of ['/.dsh-reports', join('/fixture', '.dsh-reports'), 'D:\\fixture\\.dsh-reports']) {
      assert.equal(existsSync(stray), false, `a virtual cwd must not create ${stray}`);
    }
    // And the explicit directory was not turned into a nested dot-reports tree
    // either: the report sits directly in it.
    assert.equal(existsSync(join(reportDir, '.dsh-reports')), false);
  } finally {
    rmSync(reportDir, { recursive: true, force: true });
  }
});

test('reportWorkspaceFor refuses a RELATIVE report_dir when the cwd is virtual', async () => {
  // A relative report_dir has no absolute base once the workspace is proven
  // virtual: resolving it against `/fixture` is exactly the stray-root bug. The
  // hub must skip the disk write instead of guessing a directory.
  const fake = makeCtx({ onFollowup: finishingTurn('no target') });
  const registry = makeRegistry(fake);

  const job = await registry.spawn({
    task: 'relative target',
    cwd: '/fixture',
    report_dir: '.dsh-reports',
    permission: 'workspace-write',
  });
  await job.promise;

  assert.equal(job.status, 'done');
  assert.equal(job.report_path, undefined, 'no report path was invented');
  assert.equal(existsSync(join('/fixture', '.dsh-reports')), false);
  assert.equal(existsSync('/.dsh-reports'), false);
  // Settlement itself is unaffected: the body survives in memory.
  assert.equal(job.result, 'no target');
  assert.ok(job.settleSeq > 0);
});

// =========================================================================
// 3. POST /jobs/batch
// =========================================================================

test('POST /jobs/batch refuses a non-JSON content type with 415', async () => {
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  const body = { jobs: [{ task: 'x', cwd: WORKSPACE, permission: 'read-only' }] };
  // No header at all, plus each cross-origin "simple request" media type.
  const variants = [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'];
  for (const contentType of variants) {
    const raw = JSON.stringify(body);
    const req = {
      method: 'POST',
      url: '/_dsh/dsh-crew/jobs/batch',
      headers: { host: '127.0.0.1:45678', ...(contentType === undefined ? {} : { 'content-type': contentType }) },
      socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { yield Buffer.from(raw); },
    };
    const answer = { status: 0, body: null };
    const res = {
      writableEnded: false,
      writeHead(status) { answer.status = status; },
      end(payload) { answer.body = payload === undefined ? null : JSON.parse(payload); answer.writableEnded = true; },
      on() {},
      removeListener() {},
    };
    await jobsRoute.handler(req, res);
    assert.equal(answer.status, 415, `content-type ${contentType} must be refused`);
    assert.equal(answer.body.code, 'UNSUPPORTED_MEDIA_TYPE');
  }

  // A proper JSON body passes the guard (and enqueues).
  const accepted = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs/batch', method: 'POST', body,
    contentType: 'application/json; charset=utf-8',
  })();
  assert.equal(accepted.status, 200);
});

test('POST /jobs/batch accepts a payload well over the 64KB default limit', async () => {
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  // ~120 KB of briefs: exactly the fan-out size the route exists for, and far
  // past readBody's 64 KB default.
  const padding = 'x'.repeat(12_000);
  const specs = Array.from({ length: 10 }, (_, i) => ({
    task: `batch item ${i} ${padding}`,
    cwd: i % 2 === 0 ? WORKSPACE : OTHER_WORKSPACE,
    permission: 'read-only',
    allow_concurrent_cwd: true,
  }));
  assert.ok(JSON.stringify({ jobs: specs }).length > 64 * 1024, 'the payload must exceed the old limit');

  const answer = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs/batch', method: 'POST', body: { jobs: specs },
  })();
  assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 300));
  assert.equal(answer.body.ok, true);
  assert.equal(answer.body.jobs.length, 10, 'every item was enqueued');
  for (const job of answer.body.jobs) assert.match(job.id, /^hub-/);
});

test('POST /jobs/batch refuses persistent items with PERSISTENT_BATCH_UNSUPPORTED', async () => {
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  for (const item of [{ persistent: true }, { sessionId: 'session-x' }, { session_id: 'session-x' }]) {
    const answer = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs/batch',
      method: 'POST',
      body: { jobs: [{ task: 'ok', cwd: WORKSPACE, permission: 'read-only' }, { task: 'no', cwd: WORKSPACE, ...item }] },
    })();
    assert.equal(answer.status, 400, `persistent item ${JSON.stringify(item)} must refuse the batch`);
    assert.equal(answer.body.code, 'PERSISTENT_BATCH_UNSUPPORTED');
  }
});

test('POST /jobs/batch is atomic: an invalid item leaves NOTHING enqueued', async () => {
  const { route, fake } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  const before = fake.log.creates.length;

  // Item 1 is valid, item 2 is not. Phase one must reject the whole batch.
  const cases = [
    { label: 'relative cwd', bad: { task: 'bad', cwd: 'relative/dir' }, code: 'INVALID_CWD' },
    { label: 'unknown tier', bad: { task: 'bad', cwd: WORKSPACE, tier: 'turbo' }, code: 'INVALID_TIER' },
    { label: 'bad effort', bad: { task: 'bad', cwd: WORKSPACE, effort: 'turbo' }, code: 'INVALID_EFFORT' },
    // The permission refusal keeps the permission-policy module's own stable code.
    { label: 'bad permission', bad: { task: 'bad', cwd: WORKSPACE, permission: 'god-mode' }, code: 'unknown-permission' },
  ];

  for (const { label, bad, code } of cases) {
    const answer = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs/batch',
      method: 'POST',
      body: { jobs: [{ task: 'good', cwd: WORKSPACE, permission: 'read-only' }, bad] },
    })();
    assert.ok(answer.status >= 400, `${label}: the batch must be refused`);
    assert.equal(answer.body.ok, false);
    assert.equal(answer.body.code, code, `${label}: a stable code travels with the refusal`);
    assert.match(String(answer.body.error), /jobs\[1\]/, `${label}: the refusal names the offending item`);
  }

  // THE atomicity claim: no runtime was ever created for a refused batch.
  assert.equal(fake.log.creates.length, before,
    'a refused batch must not have started any worker');
});

test('POST /jobs/batch refuses a whole batch when one item names an unconfigured model', async () => {
  const { route, fake } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  const before = fake.log.creates.length;

  const answer = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs/batch',
    method: 'POST',
    body: {
      jobs: [
        { task: 'fine', cwd: WORKSPACE, permission: 'read-only' },
        { task: 'off-route', cwd: WORKSPACE, permission: 'read-only', provider: 'codex', model: 'gpt-6.2-astra' },
      ],
    },
  })();
  assert.equal(answer.status, 403, JSON.stringify(answer.body));
  assert.equal(answer.body.code, 'MODEL_NOT_ALLOWED');
  assert.match(answer.body.error, /jobs\[1\]/, 'the refusal names the offending item');
  assert.equal(fake.log.creates.length, before, 'the valid item must not have started either');
});

test('POST /jobs/batch refuses a missing or non-string task BEFORE starting anything', async () => {
  // THE phase-1/phase-2 contract: anything phase one accepts must be startable.
  // A brief-less item passed pre-flight and then exploded in phase two, on
  // `clipTask(undefined).length`, with the earlier items already running — the
  // one outcome "atomic" exists to prevent.
  const { route, fake } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  const before = fake.log.creates.length;

  const bad = [
    { label: 'missing task', item: { cwd: WORKSPACE, permission: 'read-only' } },
    { label: 'empty task', item: { task: '', cwd: WORKSPACE, permission: 'read-only' } },
    { label: 'blank task', item: { task: '   ', cwd: WORKSPACE, permission: 'read-only' } },
    { label: 'numeric task', item: { task: 42, cwd: WORKSPACE, permission: 'read-only' } },
    { label: 'null task', item: { task: null, cwd: WORKSPACE, permission: 'read-only' } },
  ];
  for (const { label, item } of bad) {
    const answer = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs/batch', method: 'POST',
      body: { jobs: [{ task: 'good', cwd: WORKSPACE, permission: 'read-only' }, item] },
    })();
    assert.equal(answer.status, 400, `${label}: the batch must be refused (${JSON.stringify(answer.body)})`);
    assert.equal(answer.body.ok, false);
    assert.equal(answer.body.code, 'INVALID_BATCH_ARGS', `${label}: a stable code travels with the refusal`);
    assert.match(String(answer.body.error), /jobs\[1\]/, `${label}: the refusal names the offending item`);
    assert.match(String(answer.body.error), /task/, `${label}: and says which field`);
  }
  assert.equal(fake.log.creates.length, before, 'a refused batch started no worker at all');
});

test('POST /jobs/batch refuses a blank or non-string tier instead of reinterpreting it', async () => {
  // Phase one normalised `tier` with `nonBlank(...) ?? 'flash'` and phase two
  // then ran the RAW spec. A `tier: ''` / `tier: null` therefore validated as
  // "flash", and only item 2's raw `null` reached `spawnOneShot` (whose default
  // covers `undefined` only) — after item 1 had started. The pre-flight now
  // refuses the ambiguous spelling and phase two runs the normalised value, so
  // the two phases cannot disagree.
  const { route, fake } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  const before = fake.log.creates.length;

  for (const tier of ['', '   ', null, 7]) {
    const answer = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs/batch', method: 'POST',
      body: {
        jobs: [
          { task: 'good', cwd: WORKSPACE, permission: 'read-only' },
          { task: 'ambiguous tier', cwd: WORKSPACE, permission: 'read-only', tier },
        ],
      },
    })();
    assert.equal(answer.status, 400, `tier ${JSON.stringify(tier)} must refuse the batch`);
    assert.equal(answer.body.code, 'INVALID_TIER');
    assert.match(answer.body.error, /jobs\[1\]/);
  }
  assert.equal(fake.log.creates.length, before, 'nothing was started for a refused batch');

  // An ABSENT tier is different from a blank one: it means "the default", and
  // that keeps working for every item in the batch.
  const accepted = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs/batch', method: 'POST',
    body: {
      jobs: [
        { task: 'implicit one', cwd: WORKSPACE, permission: 'read-only' },
        { task: 'implicit two', cwd: OTHER_WORKSPACE, permission: 'read-only' },
      ],
    },
  })();
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.jobs.length, 2);
});

test('POST /jobs/batch publishes the status shard exactly ONCE for the whole fan-out', async () => {
  // The spec is explicit: one HTTP request enqueues the batch and triggers ONE
  // merged publish afterwards. The turns are held OPEN here on purpose, so no
  // settlement can add a publish of its own — the count then belongs to the
  // enqueue path alone.
  const fake = makeCtx({ onFollowup: () => never() });
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({
    flash_provider: 'deepseek-official',
    flash_model: 'flash-model',
    pro_provider: 'deepseek-official',
    pro_model: 'pro-model',
  });

  const published = [];
  registry.publish = function publishSpy() {
    // Mirror the real suppression rule so the count measures EFFECTIVE shard
    // writes only: a publish swallowed by the enclosing batch is not a write.
    if ((this._suppressPublish ?? 0) > 0) {
      this._publishDeferred = true;
      return;
    }
    published.push([...this.jobs.values()].map((j) => j.id));
  };

  const spawned = await registry.spawnBatch([
    { task: 'one', cwd: WORKSPACE, permission: 'read-only', allow_concurrent_cwd: true },
    { task: 'two', cwd: WORKSPACE, permission: 'read-only', allow_concurrent_cwd: true },
    { task: 'three', cwd: OTHER_WORKSPACE, permission: 'read-only' },
    { task: 'four', cwd: OTHER_WORKSPACE, permission: 'read-only' },
  ]);

  assert.equal(spawned.length, 4);
  assert.equal(published.length, 1, `the batch must publish once, got ${published.length}`);
  assert.equal(published[0].length, 4, 'and that one publish carries the whole batch');

  for (const job of spawned) await registry.cancel(job.id);
});

test('a phase-2 failure still flushes the status state of the items already started', async () => {
  // Publishing is suppressed while the batch starts, so a throw in phase two
  // used to skip the single post-batch publish entirely and leave the started
  // items invisible to the panel and to every shard reader.
  const fake = makeCtx({ onFollowup: () => never() });
  const registry = new WorkerRegistry(fake.ctx, { publish() {} }, { reaperIntervalMs: 0 });
  registry.getConfig = () => ({
    flash_provider: 'deepseek-official',
    flash_model: 'flash-model',
    pro_provider: 'deepseek-official',
    pro_model: 'pro-model',
  });

  const published = [];
  registry.publish = function publishSpy() {
    // Mirror the real suppression rule so the count measures EFFECTIVE shard
    // writes only: a publish swallowed by an enclosing batch is not a write.
    if ((this._suppressPublish ?? 0) > 0) {
      this._publishDeferred = true;
      return;
    }
    published.push(this.jobs.size);
  };

  // Item 1 starts; item 2 fails INSIDE phase two. The injection point is the
  // awaited loader in `spawnOneShot`, which phase one never touches: the second
  // item's dispatch throws after the first item is already running.
  let loaderCalls = 0;
  const realGet = fake.ctx.get.bind(fake.ctx);
  fake.ctx.get = (name) => {
    if (name !== 'loader') return realGet(name);
    return {
      async await() {
        loaderCalls += 1;
        if (loaderCalls === 2) throw new Error('runtime exploded');
      },
    };
  };

  await assert.rejects(
    () => registry.spawnBatch([
      { task: 'starts fine', cwd: WORKSPACE, permission: 'read-only' },
      { task: 'blows up', cwd: OTHER_WORKSPACE, permission: 'read-only' },
    ]),
    /runtime exploded/,
  );

  assert.equal(published.length, 1, `the started item must be published once, got ${published.length}`);
  assert.equal(published[0], 1, 'the publish carries the item that really started');
  assert.equal(registry._suppressPublish, 0, 'the suppression depth is balanced after the throw');

  for (const job of [...registry.jobs.values()]) await registry.cancel(job.id);
});

// =========================================================================
// 4. Issue #1 — hub-side defence in depth
// =========================================================================

test('WorkerRegistry refuses a dispatch onto an unconfigured model route', async () => {
  const fake = makeCtx({ onFollowup: finishingTurn('ok') });
  const registry = makeRegistry(fake);

  await assert.rejects(
    () => registry.spawn({
      task: 'sneak', cwd: WORKSPACE, permission: 'read-only',
      provider: 'codex', model: 'gpt-6.2-astra',
    }),
    (err) => err?.status === 403 && err?.code === 'MODEL_NOT_ALLOWED',
    'an explicit unconfigured route must be refused',
  );
  // Refused BEFORE any runtime or job exists.
  assert.equal(fake.log.creates.length, 0, 'no agent was created');
  assert.equal(registry.jobs.size, 0, 'no job was registered');
});

test('the configured route still dispatches normally (the guard is not a blanket refusal)', async () => {
  const fake = makeCtx({ onFollowup: finishingTurn('ok') });
  const registry = makeRegistry(fake);

  // The tier's own configured route, named explicitly.
  const job = await registry.spawn({
    task: 'legit', cwd: WORKSPACE, permission: 'read-only',
    provider: 'deepseek-official', model: 'flash-model',
  });
  await job.promise;
  assert.equal(job.status, 'done');
  // And the tier default (naming nothing) works too.
  const implicit = await registry.spawn({ task: 'implicit', cwd: OTHER_WORKSPACE, permission: 'read-only', tier: 'pro' });
  await implicit.promise;
  assert.equal(implicit.status, 'done');
});

test('WorkerRegistry refuses a persistent session on an unconfigured route', async () => {
  const fake = makeCtx({ onFollowup: finishingTurn('ok') });
  const registry = makeRegistry(fake);

  await assert.rejects(
    () => registry.spawnPersistentSession({
      task: 'persist onto a stranger', cwd: WORKSPACE, permission: 'read-only',
      provider: 'codex', model: 'gpt-6.2-astra',
    }),
    (err) => err?.status === 403 && err?.code === 'MODEL_NOT_ALLOWED',
  );
  // No half-created session left behind.
  assert.equal(registry.persistentSessions.size, 0, 'no session record was inserted');
  assert.equal(fake.log.creates.length, 0);
});

test('POST /jobs answers 403 MODEL_NOT_ALLOWED for an unconfigured route', async () => {
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');

  // The hub the route built reads the isolated HOME config, which has no
  // bindings, so the shipped defaults are the allow list.
  const answer = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs', method: 'POST',
    body: { task: 'sneak', cwd: WORKSPACE, permission: 'read-only', provider: 'codex', model: 'gpt-6.2-astra' },
  })();
  assert.equal(answer.status, 403, JSON.stringify(answer.body));
  assert.equal(answer.body.ok, false);
  assert.equal(answer.body.code, 'MODEL_NOT_ALLOWED');
  assert.match(answer.body.error, /not configured/);
});

test('POST /worker-probe answers 403 MODEL_NOT_ALLOWED and never probes', async () => {
  const { route, fake } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const probeRoute = route('/_dsh/dsh-crew/worker-probe');
  assert.ok(probeRoute, 'the probe route is registered');

  // A route nobody configured must be refused BEFORE reaching ctx.llm: probing
  // is a real (billable) model call.
  const answer = await makeCaller(probeRoute, {
    path: '/_dsh/dsh-crew/worker-probe', method: 'POST',
    body: { provider: 'codex', model: 'gpt-6.2-astra' },
  })();
  assert.equal(answer.status, 403, JSON.stringify(answer.body));
  assert.equal(answer.body.ok, false);
  assert.equal(answer.body.code, 'MODEL_NOT_ALLOWED');
  assert.match(answer.body.error, /not configured/);
  assert.equal(fake.log.creates.length, 0);
});

test('POST /worker-probe still refuses a blank provider or model with 400', async () => {
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const probeRoute = route('/_dsh/dsh-crew/worker-probe');

  for (const body of [{ provider: '', model: 'm' }, { provider: 'p', model: '   ' }, { provider: 'p' }, {}]) {
    const answer = await makeCaller(probeRoute, {
      path: '/_dsh/dsh-crew/worker-probe', method: 'POST', body,
    })();
    assert.equal(answer.status, 400, `blank probe ${JSON.stringify(body)} must be a 400`);
  }
});

test('the hub allow list follows the config: a configured custom route passes', async () => {
  // Configure a custom route through the isolated HOME, then confirm the guard
  // accepts exactly that pair and still refuses a neighbour.
  const cfgDir = join(ISOLATED_HOME, '.config', 'dsh-crew');
  mkdirSync(cfgDir, { recursive: true });
  const cfgPath = join(cfgDir, 'config.json');
  const original = existsSync(cfgPath) ? readFileSync(cfgPath, 'utf8') : null;
  writeFileSync(cfgPath, JSON.stringify({
    flash_provider: 'workbuddy', flash_model: 'deepseek-v4.1-flash',
    pro_provider: 'workbuddy', pro_model: 'deepseek-v4.1-flash',
  }));

  try {
    const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
    const jobsRoute = route('/_dsh/dsh-crew/jobs');

    const allowed = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs', method: 'POST',
      body: { task: 'allowed', cwd: WORKSPACE, permission: 'read-only', provider: 'workbuddy', model: 'deepseek-v4.1-flash' },
    })();
    assert.equal(allowed.status, 200, JSON.stringify(allowed.body));

    // A neighbour from the same provider is still not configured.
    const refused = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs', method: 'POST',
      body: { task: 'nope', cwd: WORKSPACE, permission: 'read-only', provider: 'workbuddy', model: 'glm-5.3-flash' },
    })();
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, 'MODEL_NOT_ALLOWED');
  } finally {
    if (original === null) rmSync(cfgPath, { force: true });
    else writeFileSync(cfgPath, original);
  }
});

test('the allow list is the exact pair, so a cross-tier mixture is refused', async () => {
  const cfgDir = join(ISOLATED_HOME, '.config', 'dsh-crew');
  mkdirSync(cfgDir, { recursive: true });
  const cfgPath = join(cfgDir, 'config.json');
  const original = existsSync(cfgPath) ? readFileSync(cfgPath, 'utf8') : null;
  writeFileSync(cfgPath, JSON.stringify({
    flash_provider: 'alpha', flash_model: 'small',
    pro_provider: 'beta', pro_model: 'large',
  }));
  try {
    const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
    const jobsRoute = route('/_dsh/dsh-crew/jobs');
    // flash's provider + pro's model: both halves configured, the PAIR is not.
    const answer = await makeCaller(jobsRoute, {
      path: '/_dsh/dsh-crew/jobs', method: 'POST',
      body: { task: 'cross', cwd: WORKSPACE, permission: 'read-only', provider: 'alpha', model: 'large' },
    })();
    assert.equal(answer.status, 403, 'the cross-product must be refused');
    assert.equal(answer.body.code, 'MODEL_NOT_ALLOWED');
  } finally {
    if (original === null) rmSync(cfgPath, { force: true });
    else writeFileSync(cfgPath, original);
  }
});

test('WorkerRegistry refuses an unconfigured route on startPersistentTurn (session follow-up)', async () => {
  // Reachable straight from `POST /sessions/:id/turns`, so the guard must be
  // here too — and BEFORE `rec` is mutated, or a refusal would leave the
  // session claiming a route it never dispatched to.
  const fake = makeCtx({ onFollowup: finishingTurn('ok') });
  const registry = makeRegistry(fake);

  const rec = {
    sessionId: 'session-follow-up',
    cwd: WORKSPACE,
    tier: 'flash',
    model: 'flash-model',
    provider: 'deepseek-official',
    permission: 'read-only',
    preset: null,
    selectionRef: { current: { provider: 'deepseek-official', model: 'flash-model' }, assembled: undefined },
    turns: 0,
    turnEpoch: 0,
    handle: null,
    activeJob: null,
    status: 'idle',
    dshSessionId: 'session-follow-up',
    effectiveCwd: WORKSPACE,
  };
  registry.persistentSessions.set(rec.sessionId, rec);

  assert.throws(
    () => registry.startPersistentTurn(rec, {
      task: 'hijack the session',
      provider: 'codex',
      model: 'gpt-6.2-astra',
    }),
    (err) => err?.status === 403 && err?.code === 'MODEL_NOT_ALLOWED',
    'a follow-up turn must not route onto an unconfigured model',
  );
  // The record is untouched: same route, same counters, no job.
  assert.equal(rec.selectionRef.current.model, 'flash-model', 'the selection was not rewritten');
  assert.equal(rec.turns, 0, 'no turn was counted');
  assert.equal(rec.activeJob, null);
  assert.equal(rec.status, 'idle');
  assert.equal(fake.log.creates.length, 0, 'no runtime was created');
  assert.equal(registry.jobs.size, 0, 'no job was registered');
});

test('WorkerRegistry refuses an unconfigured route on recoverPersistentSessionOnce', async () => {
  // The Hub-restart resume path is reachable straight from HTTP too: resuming a
  // persisted log onto a route this plugin never configured is the same bypass.
  const fake = makeCtx({ onFollowup: finishingTurn('ok') });
  let resumed = 0;
  fake.ctx.agents.resume = async () => { resumed += 1; throw new Error('should not be reached'); };
  const registry = makeRegistry(fake);

  await assert.rejects(
    () => registry.recoverPersistentSessionOnce('session-orphan', {
      cwd: WORKSPACE,
      provider: 'codex',
      model: 'gpt-6.2-astra',
    }),
    (err) => err?.status === 403 && err?.code === 'MODEL_NOT_ALLOWED',
    'a resume onto an unconfigured model must be refused',
  );
  assert.equal(resumed, 0, 'agents.resume() was never called');
  assert.equal(registry.persistentSessions.size, 0, 'no session record was inserted');
});

test('POST /sessions/:id/turns answers 403 MODEL_NOT_ALLOWED on an unconfigured route', async () => {
  const { route, fake } = await buildRoutes({
    onFollowup: finishingTurn('ok'),
    extend(ctx) {
      // The route reaches `agents.resume` for an unknown session id; it must
      // never get that far on a refused route.
      ctx.agents.resume = async () => { throw new Error('resume must not be reached'); };
    },
  });
  const sessionsRoute = route('/_dsh/dsh-crew/sessions');
  assert.ok(sessionsRoute, 'the sessions route is registered');

  const answer = await makeCaller(sessionsRoute, {
    path: '/_dsh/dsh-crew/sessions/session-unknown/turns',
    method: 'POST',
    body: { task: 'steer it elsewhere', cwd: WORKSPACE, provider: 'codex', model: 'gpt-6.2-astra' },
  })();

  assert.equal(answer.status, 403, JSON.stringify(answer.body));
  assert.equal(answer.body.ok, false);
  assert.equal(answer.body.code, 'MODEL_NOT_ALLOWED');
  assert.match(answer.body.error, /not configured/);
  assert.equal(fake.log.creates.length, 0, 'no runtime was created');
});

test('POST /sessions/:id/turns still accepts the configured route (guard is not a blanket)', async () => {
  // The positive control for the route above: same handler, configured route.
  // The hub reads its allow list from the isolated HOME's config, so the route
  // is written there for the duration of this test.
  const cfgDir = join(ISOLATED_HOME, '.config', 'dsh-crew');
  mkdirSync(cfgDir, { recursive: true });
  const cfgPath = join(cfgDir, 'config.json');
  const original = existsSync(cfgPath) ? readFileSync(cfgPath, 'utf8') : null;
  writeFileSync(cfgPath, JSON.stringify({
    flash_provider: 'deepseek-official', flash_model: 'flash-model',
    pro_provider: 'deepseek-official', pro_model: 'pro-model',
  }));

  try {
    const { route } = await buildRoutes({
      onFollowup: finishingTurn('CHANGED:\n- x\nVERIFIED:\n- y\nUNVERIFIED:\n- none'),
      extend(ctx) {
        ctx.agents.resume = async (options) => {
          // A minimal resumed handle: the log's cwd must agree with the request,
          // and one turn runs to completion.
          const listeners = {};
          const session = { header: { cwd: WORKSPACE }, events: [], async append() {} };
          const agent = {
            session,
            async whenIdle() {},
            followup() {
              for (const fn of listeners['session/event'] ?? []) {
                fn(session, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'resumed ok' }] } } });
                fn(session, { type: 'turn/end', data: { reason: { kind: 'completed' } } });
              }
            },
          };
          await options.setup?.({
            agent: { session, id: 'resumed' },
            on(name, fn) { (listeners[name] ??= []).push(fn); },
          });
          return { agent, async dispose() {} };
        };
      },
    });
    const sessionsRoute = route('/_dsh/dsh-crew/sessions');

    const answer = await makeCaller(sessionsRoute, {
      path: '/_dsh/dsh-crew/sessions/session-valid/turns',
      method: 'POST',
      body: { task: 'continue please', cwd: WORKSPACE, provider: 'deepseek-official', model: 'flash-model' },
    })();
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    assert.equal(answer.body.ok, true);
    assert.equal(answer.body.session_id, 'session-valid');
  } finally {
    if (original === null) rmSync(cfgPath, { force: true });
    else writeFileSync(cfgPath, original);
  }
});

// =========================================================================
// 5. status-shard: async debounce, Windows rename contention, cleanup
// =========================================================================

test('clampShardJobs keeps every live job and only the newest settled ones', () => {
  const live = Array.from({ length: 5 }, (_, i) => ({ id: `run-${i}`, status: 'running' }));
  const settled = Array.from({ length: 80 }, (_, i) => ({
    id: `done-${i}`,
    status: i % 2 === 0 ? 'done' : 'failed',
    endedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
  }));

  const clamped = clampShardJobs([...live, ...settled], 50);
  assert.equal(clamped.filter((j) => j.status === 'running').length, 5, 'every live row survives');
  assert.equal(clamped.filter((j) => j.status !== 'running').length, 50, 'history is capped');
  // Newest-first within the retained history.
  const kept = clamped.filter((j) => j.status !== 'running');
  assert.equal(kept[0].id, 'done-79', 'the newest settled job is retained');
  assert.equal(kept.at(-1).id, 'done-30', 'the oldest retained is the 50th newest');
  // Live rows come first once trimming is needed, so the actionable ones are
  // not buried behind 50 rows of history.
  assert.deepEqual(clamped.slice(0, 5).map((j) => j.id), live.map((j) => j.id));

  // Nothing to trim: the caller's own order is handed straight back.
  const small = [{ id: 'a', status: 'done' }, { id: 'b', status: 'running' }];
  assert.deepEqual(clampShardJobs(small, 50), small);
});

test('high-frequency publish() coalesces into one disk write', async () => {
  const writer = createShardWriter('v030-burst');
  try {
    // 200 publishes inside one debounce window: an `onEvent` burst.
    for (let i = 0; i < 200; i += 1) {
      writer.publish([{ id: `job-${i}`, status: i === 199 ? 'running' : 'done', startedAt: new Date().toISOString() }]);
    }
    await writer.flush();

    const data = JSON.parse(readFileSync(writer.file, 'utf8'));
    assert.equal(data.writer, writer.writer);
    // The LAST published state won: a coalescing writer converges on the newest.
    assert.equal(data.jobs.length, 1);
    assert.equal(data.jobs[0].id, 'job-199');
    // No temp file survives a clean flush.
    assert.equal(existsSync(writer.tmpFile), false, 'the temp file is renamed away');
  } finally {
    writer.dispose();
  }
});

test('the shard temp file is named .json.tmp so readers ignore it', async () => {
  const writer = createShardWriter('v030-tmpname');
  try {
    assert.equal(writer.file.endsWith('.json'), true);
    assert.equal(writer.tmpFile.endsWith('.json.tmp'), true,
      'a .tmp suffix keeps readMergedStatus (which filters on .json) from reading it');
    writer.publish([{ id: 'tmp-probe', status: 'running' }]);
    await writer.flush();
    // The merged reader never surfaces a temp file as a shard.
    const merged = readMergedStatus({});
    assert.equal(merged.some((j) => j.id === 'tmp-probe'), true);
  } finally {
    writer.dispose();
  }
});

test('writeShardAtomically retries a Windows EBUSY rename and then succeeds', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shard-rename-'));
  const file = join(dir, 'w-1.json');
  const tmpFile = join(dir, 'w-1.json.tmp');
  const slept = [];
  let renameCalls = 0;

  const result = await writeShardAtomically(file, tmpFile, '{"ok":1}', {
    // Two EBUSY failures, then success: exactly the reader-holds-the-file window.
    rename: async () => {
      renameCalls += 1;
      if (renameCalls <= 2) {
        const err = new Error('resource busy');
        err.code = 'EBUSY';
        throw err;
      }
    },
    writeFile: async (target, body) => writeFileSync(target, body),
    unlink: async () => {},
    sleep: async (ms) => { slept.push(ms); },
    // Short delays so the test does not actually wait out the real ladder.
    retryDelaysMs: [1, 2],
  });

  assert.equal(result, true, 'the write eventually landed');
  assert.equal(renameCalls, 3, 'two retries then success');
  assert.deepEqual(slept, [1, 2], 'the back-off ladder was walked in order');
});

test('writeShardAtomically gives up on EPERM and degrades to a direct write', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shard-degrade-'));
  const file = join(dir, 'w-2.json');
  const tmpFile = join(dir, 'w-2.json.tmp');
  let renameCalls = 0;
  let writeFileCalls = 0;

  const result = await writeShardAtomically(file, tmpFile, '{"degraded":true}', {
    rename: async () => {
      renameCalls += 1;
      const err = new Error('operation not permitted');
      err.code = 'EPERM';
      throw err;
    },
    writeFile: async (target, body) => { writeFileCalls += 1; writeFileSync(target, body); },
    unlink: async () => {},
    sleep: async () => {},
    retryDelaysMs: [0, 0],
  });

  assert.equal(result, true, 'the degraded write counts as success');
  assert.equal(renameCalls, 3, 'three attempts before degrading');
  assert.equal(writeFileCalls, 1, 'exactly one fallback write');
  assert.equal(readFileSync(file, 'utf8'), '{"degraded":true}');
});

test('writeShardAtomically reports failure when even the fallback cannot write', async () => {
  const result = await writeShardAtomically('/nope/file.json', '/nope/file.json.tmp', '{}', {
    rename: async () => { const e = new Error('busy'); e.code = 'EBUSY'; throw e; },
    writeFile: async () => { throw new Error('still no'); },
    unlink: async () => {},
    sleep: async () => {},
    retryDelaysMs: [0],
  });
  assert.equal(result, false, 'a genuinely unwritable target is reported, not thrown');
});

test('cleanup() removes both the shard and its temp file and cancels the timer', async () => {
  const writer = createShardWriter('v030-cleanup');
  // Publish without flushing: the debounce timer is armed.
  writer.publish([{ id: 'never-written', status: 'running' }]);
  await writer.flush();
  assert.equal(existsSync(writer.file), true, 'the shard exists before cleanup');

  // Simulate a leftover temp file from an interrupted atomic write.
  writeFileSync(writer.tmpFile, '{"stale":true}');
  assert.equal(existsSync(writer.tmpFile), true);

  const filePath = writer.file;
  const tmpPath = writer.tmpFile;
  writer.dispose();

  assert.equal(existsSync(filePath), false, 'cleanup removed the .json shard');
  assert.equal(existsSync(tmpPath), false, 'cleanup removed the .json.tmp file');

  // A publish after dispose is a no-op, not a resurrected file.
  writer.publish([{ id: 'zombie', status: 'running' }]);
  await sleep(20);
  assert.equal(existsSync(filePath), false, 'a disposed writer stays silent');
});

test('publishNow writes synchronously, and flush() waits for the async path', async () => {
  const writer = createShardWriter('v030-now');
  try {
    writer.publishNow([{ id: 'sync-row', status: 'done' }]);
    // Read IMMEDIATELY, with no await: this is the publishStatus contract.
    const data = JSON.parse(readFileSync(writer.file, 'utf8'));
    assert.equal(data.jobs[0].id, 'sync-row');

    writer.publish([{ id: 'async-row', status: 'done' }]);
    await writer.flush();
    const after = JSON.parse(readFileSync(writer.file, 'utf8'));
    assert.equal(after.jobs[0].id, 'async-row');
  } finally {
    writer.dispose();
  }
});

test("the 'mcp' writer publishes synchronously on EVERY call (publishStatus contract)", async () => {
  // `src/jobs.mjs#publishStatus` (a CRITICAL symbol left at zero diff) is called
  // several times per job lifecycle, and its callers read the shard on the very
  // next line AFTER THE LAST CALL. A once-only synchronous write would lose the
  // later states, so the whole per-kind default lives in the writer: `mcp`
  // publishes through `publishNow` every time, `hub` keeps the debounce.
  //
  // The shard path is `<kind>-<pid>`, so every writer of the same kind in this
  // process shares one file. The `mcp` assertions are therefore made with NO
  // await in between (nothing else can interleave), and the debounced side uses
  // a kind unique to this test so no other writer's timer can rewrite the file
  // underneath the assertion.
  const rowsIn = (writer) => {
    try {
      const shard = JSON.parse(readFileSync(writer.file, 'utf8'));
      return shard.writer === writer.writer ? shard.jobs.map((j) => j.id) : [];
    } catch { return []; }
  };

  const mcp = createShardWriter('mcp');
  const hub = createShardWriter(`v030-hubdebounce-${Date.now().toString(36)}`);
  const stamp = Date.now().toString(36);
  const first = `mcp-first-${stamp}`;
  const second = `mcp-second-${stamp}`;
  const deferred = `hub-deferred-${stamp}`;
  try {
    // Two consecutive publishes with NO await in between: both must be on disk,
    // i.e. the second read sees the second state.
    mcp.publish([{ id: first, status: 'running' }]);
    assert.deepEqual(rowsIn(mcp), [first], 'the very first publish is already on disk');
    mcp.publish([{ id: second, status: 'done' }]);
    assert.deepEqual(rowsIn(mcp), [second],
      'EVERY publish is synchronous, so the last one is what a reader sees');
    // It wrote in place: no temp file, no queued async state.
    assert.equal(existsSync(mcp.tmpFile), false);

    // A non-`mcp` writer is still debounced: nothing on disk yet.
    hub.publish([{ id: deferred, status: 'running' }]);
    assert.equal(existsSync(hub.file), false, 'the hub writer still coalesces');
    await hub.flush();
    assert.deepEqual(rowsIn(hub), [deferred], 'flush() lands it');
  } finally {
    mcp.dispose();
    hub.dispose();
  }
});

test('a debounceMs option still overrides the per-kind default in both directions', async () => {
  const stamp = Date.now().toString(36);
  const slow = `slow-${stamp}`;
  const immediate = `immediate-${stamp}`;
  // Both kinds are unique to this test: the file is `<kind>-<pid>`, and a stray
  // writer of the same kind from another test would share it.
  const debouncedMcp = createShardWriter(`v030-slowmcp-${stamp}`, { debounceMs: 5_000 });
  const syncHub = createShardWriter(`v030-fasthub-${stamp}`, { debounceMs: 0 });
  const rowsIn = (writer) => {
    try {
      return JSON.parse(readFileSync(writer.file, 'utf8')).jobs.map((j) => j.id);
    } catch { return []; }
  };
  try {
    debouncedMcp.publish([{ id: slow, status: 'running' }]);
    assert.equal(rowsIn(debouncedMcp).includes(slow), false, 'an explicit debounce wins over the kind default');

    syncHub.publish([{ id: immediate, status: 'running' }]);
    assert.equal(rowsIn(syncHub).includes(immediate), true, 'an explicit 0 wins too');
  } finally {
    debouncedMcp.dispose();
    syncHub.dispose();
  }
});

// =========================================================================
// 6. hub-client: transient-failure recovery
// =========================================================================

/** A stub hub that answers `ping` and `GET /jobs`, failing the first `failures`. */
async function startFlakyHub({ failures = 0, failKind = 'ECONNRESET', pingFailures = 0 } = {}) {
  const state = { jobGets: 0, pings: 0 };
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/_dsh/dsh-crew/ping') {
      state.pings += 1;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'dsh-crew-hub' }));
      return;
    }
    if (path === '/_dsh/dsh-crew/jobs') {
      state.jobGets += 1;
      if (state.jobGets <= failures) {
        // Destroy the socket: the client sees ECONNRESET / UND_ERR_SOCKET.
        req.socket.destroy();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, jobs: [{ id: 'job-ok', status: 'done' }] }));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'no route' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    server,
    state,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('hub-client survives transient GET blips without dropping the hub', async () => {
  const stub = await startFlakyHub({ failures: 2 });
  try {
    const client = createHubClient({
      env: { DSHPLUGIN_CREW_HUB: stub.url },
      readConfig: () => ({}),
      readDiscovery: () => null,
    });
    assert.equal(await client.hubAvailable(), true);
    const baseBefore = client.getActiveHubUrl();

    // The first GET is reset twice, then answers: the bounded ladder recovers.
    const jobs = await client.hub.list();
    assert.deepEqual(jobs, [{ id: 'job-ok', status: 'done' }]);
    assert.equal(stub.state.jobGets, 3, 'two failed attempts then a success');
    assert.equal(client.getActiveHubUrl(), baseBefore, 'the base did NOT move for a transient blip');
  } finally {
    await stub.close();
  }
});

test('hub-client keeps 7 concurrent GETs alive across a transient outage', async () => {
  const stub = await startFlakyHub({ failures: 6 });
  try {
    const client = createHubClient({
      env: { DSHPLUGIN_CREW_HUB: stub.url },
      readConfig: () => ({}),
      readDiscovery: () => null,
    });
    assert.equal(await client.hubAvailable(), true);

    // 7 readers in flight; the first several hit a destroyed socket. Every one
    // must still resolve — a per-request ladder, not a shared "hub is down" flag.
    const results = await Promise.allSettled(
      Array.from({ length: 7 }, () => client.hub.list()),
    );
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    assert.equal(fulfilled.length, 7, `all seven readers must recover, got ${JSON.stringify(results.map((r) => r.status))}`);
    for (const r of fulfilled) assert.deepEqual(r.value, [{ id: 'job-ok', status: 'done' }]);
  } finally {
    await stub.close();
  }
});

test('hub-client fails fast on ECONNREFUSED (no retry ladder, no doubled probe cost)', async () => {
  // A closed port: find one by binding and immediately releasing it.
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const deadPort = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));

  const client = createHubClient({
    env: { DSHPLUGIN_CREW_HUB: `http://127.0.0.1:${deadPort}` },
    readConfig: () => ({}),
    readDiscovery: () => null,
  });

  // The point of the assertion is not the exact number: it is that a refused
  // port does NOT pay the transient ladder (250/750/1500 ms) on top of the
  // connection failure, which would make `mode: "auto"` offline fallback feel
  // broken on Windows.
  const started = Date.now();
  const up = await client.hubAvailable({ force: true });
  const elapsed = Date.now() - started;

  assert.equal(up, false);
  assert.equal(client.getActiveHubUrl(), null);
  assert.ok(elapsed < 1500,
    `a refused port must fail fast, not walk the transient ladder (took ${elapsed}ms; the ladder alone is 2500ms)`);
});

test('hub-client POST (spawn) re-discovers a restarted hub port on ECONNREFUSED', async () => {
  const mkStub = async (label) => {
    const server = http.createServer(async (req, res) => {
      const path = new URL(req.url, 'http://localhost').pathname;
      res.writeHead(200, { 'content-type': 'application/json' });
      if (path === '/_dsh/dsh-crew/ping') {
        res.end(JSON.stringify({ ok: true, service: 'dsh-crew-hub', label }));
        return;
      }
      if (path === '/_dsh/dsh-crew/jobs' && req.method === 'POST') {
        res.end(JSON.stringify({ ok: true, job: { id: `job-${label}`, status: 'running' } }));
        return;
      }
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return {
      url: `http://127.0.0.1:${server.address().port}`,
      close: () => {
        server.closeAllConnections?.();
        return new Promise((resolve) => server.close(resolve));
      },
    };
  };

  const hubA = await mkStub('A');
  const hubB = await mkStub('B');
  let discoveryUrl = hubA.url;
  try {
    const client = createHubClient({
      env: {},
      readConfig: () => ({}),
      readDiscovery: () => ({ url: discoveryUrl, pid: process.pid }),
    });
    assert.equal(await client.hubAvailable(), true);
    assert.equal(client.getActiveHubUrl(), hubA.url);

    // Hub A dies and Hub B starts on a new ephemeral port.
    await hubA.close();
    discoveryUrl = hubB.url;

    // A POST hitting ECONNREFUSED never reached Hub A, so it must fail over to Hub B.
    const job = await client.hub.spawn({ task: 'failover post', cwd: WORKSPACE });
    assert.equal(job.id, 'job-B');
    assert.equal(client.getActiveHubUrl(), hubB.url);
  } finally {
    await hubA.close().catch(() => {});
    await hubB.close().catch(() => {});
  }
});

test('hub-client exposes waitJobs and spawnBatch on the documented routes', async () => {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/_dsh/dsh-crew/ping') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'dsh-crew-hub' }));
      return;
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    seen.push({ method: req.method, path: url.pathname, query: url.search, body: raw });
    res.writeHead(200, { 'content-type': 'application/json' });
    if (url.pathname === '/_dsh/dsh-crew/jobs/wait') {
      res.end(JSON.stringify({ ok: true, settled: [], running: ['a', 'b'], missing: [], maxSettleSeq: 0 }));
      return;
    }
    if (url.pathname === '/_dsh/dsh-crew/jobs/batch') {
      res.end(JSON.stringify({ ok: true, jobs: [{ id: 'hub-1' }, { id: 'hub-2' }] }));
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const client = createHubClient({
      env: { DSHPLUGIN_CREW_HUB: `http://127.0.0.1:${server.address().port}` },
      readConfig: () => ({}),
      readDiscovery: () => null,
    });

    const waited = await client.hub.waitJobs({ ids: ['a', 'b'], mode: 'any', wait: 5, coalesceMs: 120 });
    assert.deepEqual(waited.settled, []);
    assert.deepEqual(waited.running, ['a', 'b']);
    const waitCall = seen.find((s) => s.path === '/_dsh/dsh-crew/jobs/wait');
    assert.ok(waitCall, 'the client called /jobs/wait');
    assert.equal(waitCall.method, 'GET');
    assert.match(decodeURIComponent(waitCall.query), /ids=a,b/);
    assert.match(decodeURIComponent(waitCall.query), /mode=any/);
    assert.match(decodeURIComponent(waitCall.query), /coalesce_ms=120/);

    const spawned = await client.hub.spawnBatch([{ task: 'x' }, { task: 'y' }]);
    assert.deepEqual(spawned, [{ id: 'hub-1' }, { id: 'hub-2' }]);
    const batchCall = seen.find((s) => s.path === '/_dsh/dsh-crew/jobs/batch');
    assert.equal(batchCall.method, 'POST');
    assert.deepEqual(JSON.parse(batchCall.body), { jobs: [{ task: 'x' }, { task: 'y' }] });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('the negative probe cache is short, so a newly started hub is seen promptly', async () => {
  // The TTL is a constant now (1 s): a stale negative verdict must not keep a
  // live hub invisible for seconds after the user starts DSH.
  const src = readFileSync(join(ROOT, 'src', 'hub-client.mjs'), 'utf8');
  const m = /NEGATIVE_PROBE_TTL_MS\s*=\s*([\d_]+)/.exec(src);
  assert.ok(m, 'NEGATIVE_PROBE_TTL_MS is declared');
  assert.equal(Number(m[1].replace(/_/g, '')), 1000);
  // And the ping budget/recovery knobs the transient path depends on.
  assert.match(src, /PING_TIMEOUT_MS\s*=\s*2_000/);
  assert.match(src, /PING_RETRY_DELAY_MS\s*=\s*250/);
  assert.match(src, /GET_RETRY_DELAYS_MS\s*=\s*\[250,\s*750,\s*1_500\]/);
});

// =========================================================================
// 7. realm isolation (the modules touched by this batch)
// =========================================================================

test('every module this batch touched imports no host-realm or third-party package', () => {
  const files = [
    'src/tier-binding.mjs',
    'src/status-shard.mjs',
    'src/hub/job-guards.mjs',
    'src/hub/index.mjs',
    'src/hub/http-helpers.mjs',
    'src/hub/routes.mjs',
    'src/hub/one-shot-runner.mjs',
    'src/hub/persistent-runner.mjs',
    'src/hub/watchdogs.mjs',
    'src/result-offload.mjs',
    'src/summary-parser.mjs',
  ];
  for (const file of files) {
    const src = readFileSync(join(ROOT, file), 'utf8');
    const imports = [...src.matchAll(/^\s*import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    const dynamicImports = [...src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    for (const spec of [...imports, ...dynamicImports]) {
      assert.equal(spec.startsWith('@deepseek-ai/'), false, `${file} must not import ${spec}`);
      const allowed = spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../');
      assert.equal(allowed, true, `${file} imports a non-builtin, non-sibling module: ${spec}`);
    }
  }
});

// =========================================================================
// 8. the allow-list helpers the hub relies on
// =========================================================================

test('the hub guard and tier-binding agree on what is configured', async () => {
  const cfg = { flash_provider: 'a', flash_model: 'b', pro_provider: 'c', pro_model: 'd' };
  const allowed = configuredBindings(cfg);
  assert.deepEqual(allowed, [{ provider: 'a', model: 'b' }, { provider: 'c', model: 'd' }]);
  for (const binding of allowed) assert.equal(isBindingAllowed(binding, cfg), true);
  assert.equal(isBindingAllowed({ provider: 'a', model: 'd' }, cfg), false);
});

// =========================================================================
// 9. custom_tiers (v0.5.0 Wave 2 — routes, one-shot, batch)
// =========================================================================

test('POST /config rejects invalid custom_tiers with 400 INVALID_CONFIG without polluting disk, and GET /providers exposes custom_tiers', async () => {
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const configRoute = route('/_dsh/dsh-crew/config');
  const providersRoute = route('/_dsh/dsh-crew/providers');
  const cfgPath = join(ISOLATED_HOME, '.config', 'dsh-crew', 'config.json');
  const original = existsSync(cfgPath) ? readFileSync(cfgPath, 'utf8') : null;

  try {
    const validRes = await makeCaller(configRoute, {
      path: '/_dsh/dsh-crew/config',
      method: 'POST',
      body: {
        custom_tiers: [
          { id: 'Qwen3', provider: 'ollama', model: 'qwen3:32b', preset: 'coder' },
        ],
      },
    })();
    assert.equal(validRes.status, 200, JSON.stringify(validRes.body));
    assert.deepEqual(validRes.body.config.custom_tiers, [
      { id: 'Qwen3', provider: 'ollama', model: 'qwen3:32b', preset: 'coder' },
    ]);
    const savedBefore = readFileSync(cfgPath, 'utf8');

    for (const bad of [
      'not-an-array',
      [{ id: 'FLASH', provider: 'ollama', model: 'qwen3' }],
      [{ id: 'bad id', provider: 'ollama', model: 'qwen3' }],
      [{ id: 'dup', provider: 'ollama', model: 'm1' }, { id: 'DUP', provider: 'ollama', model: 'm2' }],
      [{ id: 'empty-model', provider: 'ollama', model: '   ' }],
      Array.from({ length: 65 }, (_, i) => ({ id: `t-${i}`, provider: 'p', model: `m-${i}`, preset: 'default' })),
    ]) {
      const badRes = await makeCaller(configRoute, {
        path: '/_dsh/dsh-crew/config',
        method: 'POST',
        body: { custom_tiers: bad },
      })();
      assert.equal(badRes.status, 400, `expected 400 for ${JSON.stringify(bad).slice(0, 80)}`);
      assert.equal(badRes.body.ok, false);
      assert.equal(badRes.body.code, 'INVALID_CONFIG');
      assert.equal(typeof badRes.body.error, 'string');
      assert.equal(readFileSync(cfgPath, 'utf8'), savedBefore, 'failed POST /config must not mutate disk config');
    }

    const providersRes = await makeCaller(providersRoute, {
      path: '/_dsh/dsh-crew/providers',
      method: 'GET',
    })();
    assert.equal(providersRes.status, 200, JSON.stringify(providersRes.body));
    assert.equal(providersRes.body.ok, true);
    assert.ok(Array.isArray(providersRes.body.providers));
    assert.ok(providersRes.body.bindings?.flash && providersRes.body.bindings?.pro);
    assert.deepEqual(providersRes.body.custom_tiers, [
      { id: 'Qwen3', provider: 'ollama', model: 'qwen3:32b', preset: 'coder', explicit_opt_in: true },
    ]);
  } finally {
    if (original === null) rmSync(cfgPath, { force: true });
    else writeFileSync(cfgPath, original);
  }
});

test('spawnOneShot and spawnBatch accept configured custom_tiers and reject unknown tiers with 400 INVALID_TIER', async () => {
  const customCfg = {
    custom_tiers: [
      { id: 'coder-local', provider: 'ollama', model: 'qwen3-coder', preset: 'coder-preset' },
    ],
  };
  const fake = makeCtx({ onFollowup: finishingTurn('custom ok') });
  const registry = makeRegistry(fake, { config: customCfg });

  const oneShot = await registry.spawn({
    task: 'run custom tier',
    tier: 'coder-local',
    cwd: WORKSPACE,
    permission: 'read-only',
  });
  await oneShot.promise;
  assert.equal(oneShot.status, 'done');
  assert.equal(oneShot.tier, 'coder-local');
  assert.equal(oneShot.provider, 'ollama');
  assert.equal(oneShot.model, 'qwen3-coder');
  assert.equal(oneShot.preset, 'coder-preset');

  const batch = await registry.spawnBatch([
    { task: 'b1', tier: 'coder-local', cwd: WORKSPACE, permission: 'read-only', allow_concurrent_cwd: true },
    { task: 'b2', tier: 'flash', cwd: OTHER_WORKSPACE, permission: 'read-only' },
  ]);
  await Promise.all(batch.map((j) => j.promise));
  assert.equal(batch[0].tier, 'coder-local');
  assert.equal(batch[0].provider, 'ollama');
  assert.equal(batch[0].model, 'qwen3-coder');
  assert.equal(batch[0].preset, 'coder-preset');

  for (const badTier of ['missing-tier', '', null]) {
    await assert.rejects(
      () => registry.spawn({ task: 'nope', tier: badTier, cwd: WORKSPACE, permission: 'read-only' }),
      (err) => err?.status === 400 && err?.code === 'INVALID_TIER',
      `spawnOneShot must reject ${JSON.stringify(badTier)} with 400 INVALID_TIER`,
    );
    await assert.rejects(
      () => registry.spawnBatch([{ task: 'nope', tier: badTier, cwd: WORKSPACE, permission: 'read-only' }]),
      (err) => err?.status === 400 && err?.code === 'INVALID_TIER',
      `spawnBatch must reject ${JSON.stringify(badTier)} with 400 INVALID_TIER`,
    );
  }

  // HTTP POST /jobs also returns 400 INVALID_TIER for an unknown tier.
  const { route } = await buildRoutes({ onFollowup: finishingTurn('ok') });
  const jobsRoute = route('/_dsh/dsh-crew/jobs');
  const httpBad = await makeCaller(jobsRoute, {
    path: '/_dsh/dsh-crew/jobs',
    method: 'POST',
    body: { task: 'unknown tier', cwd: WORKSPACE, permission: 'read-only', tier: 'not-configured' },
  })();
  assert.equal(httpBad.status, 400, JSON.stringify(httpBad.body));
  assert.equal(httpBad.body.ok, false);
  assert.equal(httpBad.body.code, 'INVALID_TIER');
});
