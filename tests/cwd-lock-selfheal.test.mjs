// cwd advisory lock: self-heal, and the leak paths it exists to close.
//
// The incident behind src/cwd-lock.mjs: two workers writing one repo at once
// left a half-written file behind. The fix REFUSES a second writer instead of
// queueing it — which is correct, but it also means a lock whose holder is
// already dead pins that workspace forever. This file covers the two halves:
//
//   1. the synchronous primitive (`acquireCwdLock`) is UNCHANGED — acquire,
//      conflict, re-acquire after release, and the allowConcurrent no-op;
//   2. `acquireCwdLockWithSelfHeal` evicts a holder that a probe PROVES dead,
//      and is conservative on everything else: a live holder, a failed probe, a
//      throwing probe, and a slot legitimately taken over by a third acquirer
//      during the probe are all refused rather than guessed about;
//   3. end-to-end through the REAL `src/server.mjs` MCP server against a stub
//      HTTP hub: a hub job that settled (or became unreachable) while the local
//      lock was still held must not pin that cwd forever.
//
// Isolation: HOME / USERPROFILE point at a temp dir before anything resolves
// ~/.config/dsh-crew, the lock table's cwds are fresh temp directories (so no
// test can collide with another), and each MCP child is killed in `finally`.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHubRouter } from '../src/mcp/hub-router.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-cwdlocks-home-'));
const TMP_BASE = mkdtempSync(join(tmpdir(), 'dsh-crew-cwdlocks-cwd-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;

process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;

const {
  CwdLockError,
  acquireCwdLock,
  acquireCwdLockWithSelfHeal,
  getCwdLocks,
  normalizeCwd,
  releaseCwdLockByJobId,
  updateCwdLockHolder,
} = await import('../src/cwd-lock.mjs');

const createdDirs = [TMP_BASE];

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  for (const dir of createdDirs.reverse()) rmSync(dir, { recursive: true, force: true });
});

/** A fresh, real, empty directory — one per cwd under test. */
function tempCwd(label) {
  const dir = mkdtempSync(join(TMP_BASE, `${label}-`));
  createdDirs.push(dir);
  return dir;
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** The holder currently recorded for one cwd, or null. */
function holderOf(cwd) {
  const key = normalizeCwd(cwd);
  return getCwdLocks().find((entry) => entry.cwd === key)?.holder ?? null;
}

const isCwdLockError = (err) => err instanceof CwdLockError && err.name === 'CwdLockError';

// ---------- 1. the synchronous primitive: zero regression ----------

test('acquireCwdLock still takes, refuses, re-takes and honours allowConcurrent', () => {
  const cwd = tempCwd('sync');

  // 1. A free cwd is acquired, and the holder records who took it.
  const first = acquireCwdLock({
    cwd, jobId: 'job-a', backend: 'cli', mode: 'cli', startedAt: 'start-a',
  });
  assert.notEqual(first.holder, null);
  assert.equal(first.holder.jobId, 'job-a');
  assert.equal(first.holder.backend, 'cli');
  assert.equal(first.holder.mode, 'cli');
  assert.equal(first.holder.startedAt, 'start-a');
  assert.equal(first.holder.cwd, normalizeCwd(cwd), 'the holder carries the canonical key');
  assert.deepEqual(holderOf(cwd), first.holder, 'the table holds exactly this holder');

  // 2. A second writer is REFUSED (never queued), with the holder details the
  //    caller needs to decide whether to wait, cancel or retry.
  assert.throws(
    () => acquireCwdLock({ cwd, jobId: 'job-b', backend: 'hub', mode: 'hub', startedAt: 'start-b' }),
    (err) => {
      assert.ok(isCwdLockError(err), `expected a CwdLockError, got ${err?.name}: ${err?.message}`);
      assert.deepEqual(err.holder, {
        jobId: 'job-a', backend: 'cli', mode: 'cli', startedAt: 'start-a', cwd: normalizeCwd(cwd),
      });
      assert.match(err.message, /already held by a running worker/);
      assert.match(err.message, /job-a/);
      assert.match(err.message, /allow_concurrent_cwd: true/);
      return true;
    },
  );
  assert.equal(holderOf(cwd).jobId, 'job-a', 'a refused acquire leaves the holder untouched');

  // A differently-spelled but identical path is the same workspace.
  assert.throws(
    () => acquireCwdLock({ cwd: `${cwd}${sep}.`, jobId: 'job-c' }),
    (err) => isCwdLockError(err) && err.holder.jobId === 'job-a',
  );

  // 3. Release is idempotent, and afterwards the cwd can be taken again.
  first.release();
  first.release();
  first.release();
  assert.equal(holderOf(cwd), null, 'the released entry is gone');
  const second = acquireCwdLock({ cwd, jobId: 'job-d', backend: 'cli', mode: 'cli', startedAt: 'start-d' });
  assert.equal(holderOf(cwd).jobId, 'job-d');

  // A stale release of the PREVIOUS holder must not free the new one.
  first.release();
  assert.equal(holderOf(cwd).jobId, 'job-d', 'release() only ever removes its own holder');

  // 4. allowConcurrent is a deliberate no-op: it never takes or disturbs the lock.
  const concurrent = acquireCwdLock({ cwd, jobId: 'job-e', allowConcurrent: true });
  assert.equal(concurrent.holder, null);
  assert.equal(typeof concurrent.release, 'function');
  concurrent.release();
  assert.equal(holderOf(cwd).jobId, 'job-d', 'the real holder is untouched by a concurrent dispatch');

  // ...and a concurrent acquire on a FREE cwd takes nothing either.
  second.release();
  const free = tempCwd('sync-free');
  acquireCwdLock({ cwd: free, jobId: 'job-f', allowConcurrent: true }).release();
  assert.equal(holderOf(free), null, 'allowConcurrent never inserts an entry');
  const real = acquireCwdLock({ cwd: free, jobId: 'job-g', backend: 'cli', mode: 'cli', startedAt: 'start-g' });
  assert.equal(holderOf(free).jobId, 'job-g', 'the cwd was still free for a real dispatch');
  real.release();
});

test('updateCwdLockHolder backfills the hub job id and releaseCwdLockByJobId frees that cwd', () => {
  const cwd = tempCwd('backfill');
  const lock = acquireCwdLock({ cwd, jobId: null, backend: 'hub', mode: 'hub', startedAt: 'start-h' });
  assert.equal(holderOf(cwd).jobId, null, 'a hub dispatch learns its job id only after the spawn answers');

  updateCwdLockHolder({ cwd, jobId: 'hub-42' });
  assert.equal(holderOf(cwd).jobId, 'hub-42');
  updateCwdLockHolder({ cwd: tempCwd('backfill-none'), jobId: 'hub-ignored' }); // no entry: a no-op, never a throw

  // Looking a lock up by job id frees it, and reports whether it did.
  assert.equal(releaseCwdLockByJobId('unknown-job'), false);
  assert.equal(releaseCwdLockByJobId('hub-42'), true);
  assert.equal(holderOf(cwd), null);
  assert.equal(releaseCwdLockByJobId('hub-42'), false, 'the second release finds nothing');
  lock.release(); // already gone: still safe
});

// ---------- 2. acquireCwdLockWithSelfHeal ----------

test('a holder the probe proves dead is evicted once and the acquire is retried', async () => {
  const cwd = tempCwd('heal-stale');
  const dead = acquireCwdLock({ cwd, jobId: 'dead-job', backend: 'hub', mode: 'hub', startedAt: 'start-dead' });

  const probed = [];
  const healed = await acquireCwdLockWithSelfHeal({
    cwd,
    jobId: 'new-job',
    backend: 'hub',
    mode: 'hub',
    startedAt: 'start-new',
    async isHolderStale(holder) {
      probed.push({ ...holder });
      return true;
    },
  });

  assert.deepEqual(probed, [{
    jobId: 'dead-job', backend: 'hub', mode: 'hub', startedAt: 'start-dead', cwd: normalizeCwd(cwd),
  }], 'the probe is asked about the holder that actually blocked us');
  assert.equal(healed.holder.jobId, 'new-job');
  assert.equal(holderOf(cwd).jobId, 'new-job', 'the stale entry was replaced, not merely bypassed');
  assert.equal(getCwdLocks().length, 1, 'exactly one entry: the eviction removed the old one');

  // The ironic race: the DEAD holder's lock object is released late. The guard
  // in release() compares identity, so the new holder survives it.
  dead.release();
  assert.equal(holderOf(cwd).jobId, 'new-job', 'a late release of the evicted holder cannnot free the new one');

  healed.release();
  assert.equal(holderOf(cwd), null);
});

test('a probe that says the holder is alive is believed: conservative CwdLockError, lock intact', async () => {
  const cwd = tempCwd('heal-alive');
  const live = acquireCwdLock({ cwd, jobId: 'live-job', backend: 'hub', mode: 'hub', startedAt: 'start-live' });

  let calls = 0;
  await assert.rejects(
    () => acquireCwdLockWithSelfHeal({
      cwd,
      jobId: 'new-job',
      backend: 'hub',
      mode: 'hub',
      startedAt: 'start-new',
      async isHolderStale() { calls += 1; return false; },
    }),
    (err) => {
      assert.ok(isCwdLockError(err), `expected CwdLockError, got ${err?.name}`);
      assert.equal(err.holder.jobId, 'live-job', 'the refusal still names the live holder');
      return true;
    },
  );
  assert.equal(calls, 1, 'exactly one probe, and no retry storm against a live holder');
  assert.deepEqual(holderOf(cwd), live.holder, 'the live lock is left exactly as it was');

  // A 0/undefined-style falsy answer is also "not stale" (BooleanPromise).
  for (const falsy of [0, '', null, undefined, NaN]) {
    await assert.rejects(
      () => acquireCwdLockWithSelfHeal({
        cwd, jobId: 'new-job', backend: 'hub', mode: 'hub', startedAt: 'start-new',
        async isHolderStale() { return falsy; },
      }),
      isCwdLockError,
      `a ${String(falsy)} probe answer must not evict`,
    );
  }
  assert.equal(holderOf(cwd).jobId, 'live-job');
  live.release();
});

test('a probe that fails never evicts: both a rejected and a throwing probe are refused', async () => {
  const cwd = tempCwd('heal-probe-err');
  const live = acquireCwdLock({ cwd, jobId: 'maybe-alive', backend: 'hub', mode: 'hub', startedAt: 'start-x' });

  // 1. The probe rejects (a network cut, a timeout, a hub answering garbage):
  //    BooleanPromise turns it into false and the ORIGINAL CwdLockError is thrown.
  await assert.rejects(
    () => acquireCwdLockWithSelfHeal({
      cwd, jobId: 'new-job', backend: 'hub', mode: 'hub', startedAt: 'start-new',
      async isHolderStale() { throw new Error('ECONNRESET talking to the hub'); },
    }),
    (err) => {
      assert.ok(isCwdLockError(err), `a broken probe must surface the lock refusal, got ${err?.name}: ${err?.message}`);
      assert.equal(err.holder.jobId, 'maybe-alive');
      return true;
    },
  );
  assert.equal(holderOf(cwd).jobId, 'maybe-alive', 'a failed probe NEVER evicts');

  // 2. A probe that throws SYNCHRONOUSLY escapes the wrapper (the call happens
  //    before BooleanPromise can catch it) — but it still evicts nothing, which
  //    is the property that matters: "cannot tell" is never "stale".
  const boom = new Error('probe threw synchronously');
  await assert.rejects(
    () => acquireCwdLockWithSelfHeal({
      cwd, jobId: 'new-job', backend: 'hub', mode: 'hub', startedAt: 'start-new',
      isHolderStale() { throw boom; },
    }),
    (err) => err === boom,
  );
  assert.equal(holderOf(cwd).jobId, 'maybe-alive', 'a sync throw never evicts either');

  // 3. No probe at all: the refusal is immediate, with no retry.
  await assert.rejects(
    () => acquireCwdLockWithSelfHeal({ cwd, jobId: 'new-job', backend: 'hub', mode: 'hub', startedAt: 'start-new' }),
    (err) => isCwdLockError(err) && err.holder.jobId === 'maybe-alive',
  );

  live.release();
  assert.equal(holderOf(cwd), null);
});

test('a slot legitimately taken over during the probe is never deleted under the new holder', async () => {
  // The exact race the eviction guard exists for: our probe is async, so between
  // "ask" and "delete" the old holder can release and a THIRD acquirer can take
  // the freed slot. Deleting by cwd alone would hand a live writer's repo to us.
  const cwd = tempCwd('heal-race');
  const oldHolder = acquireCwdLock({ cwd, jobId: 'old-job', backend: 'hub', mode: 'hub', startedAt: 'start-old' });
  let intruder = null;

  await assert.rejects(
    () => acquireCwdLockWithSelfHeal({
      cwd,
      jobId: 'my-job',
      backend: 'hub',
      mode: 'hub',
      startedAt: 'start-mine',
      async isHolderStale(holder) {
        assert.equal(holder.jobId, 'old-job');
        // The old job settles and releases, and another dispatcher wins the slot.
        oldHolder.release();
        intruder = acquireCwdLock({
          cwd, jobId: 'intruder-job', backend: 'hub', mode: 'hub', startedAt: 'start-intruder',
        });
        // The probe was asked about the OLD holder, and its answer is true — this
        // is precisely why the eviction must re-check the identity.
        return true;
      },
    }),
    (err) => {
      assert.ok(isCwdLockError(err), `expected CwdLockError, got ${err?.name}: ${err?.message}`);
      assert.equal(err.holder.jobId, 'intruder-job', 'the refusal names the NEW holder, not the stale one');
      assert.equal(err.holder.startedAt, 'start-intruder', 'jobId + startedAt identify the real holder');
      return true;
    },
  );

  // The intruder's lock survived: it was not deleted, and it still blocks.
  assert.equal(holderOf(cwd).jobId, 'intruder-job', 'the new holder was NEVER deleted');
  assert.throws(
    () => acquireCwdLock({ cwd, jobId: 'anyone' }),
    (err) => isCwdLockError(err) && err.holder.jobId === 'intruder-job',
  );

  intruder.release();
  assert.equal(holderOf(cwd), null);
});

test('the retry is exactly one: a lock that keeps reappearing cannot livelock the wrapper', async () => {
  const cwd = tempCwd('heal-once');
  const holder = acquireCwdLock({ cwd, jobId: 'zombie', backend: 'hub', mode: 'hub', startedAt: 'start-z' });

  let probes = 0;
  // Track the re-acquired holder so we can release it after the test.
  let reacquiredHolder;
  await assert.rejects(
    () => acquireCwdLockWithSelfHeal({
      cwd, jobId: 'mine', backend: 'hub', mode: 'hub', startedAt: 'start-m',
      async isHolderStale() {
        probes += 1;
        // "Stale" every single time: the probe says the holder is dead, the
        // wrapper evicts it, but the zombie immediately re-takes the slot with
        // a new startedAt.  The eviction's jobId+startedAt guard sees the
        // mismatch and refuses to delete the new holder, so the second
        // acquireCwdLock attempt still collides.  Without the single-retry
        // cap this would spin forever.
        holder.release();
        reacquiredHolder = acquireCwdLock({
          cwd, jobId: 'zombie', backend: 'hub', mode: 'hub', startedAt: 'start-z-revived',
        });
        return true;
      },
    }),
    isCwdLockError,
  );
  assert.equal(probes, 1, 'a second attempt must not probe again');
  assert.equal(holderOf(cwd).jobId, 'zombie');
  reacquiredHolder.release();
});

test('allowConcurrent bypasses the self-heal entirely (no probe, no lock)', async () => {
  const cwd = tempCwd('heal-concurrent');
  const holder = acquireCwdLock({ cwd, jobId: 'busy', backend: 'hub', mode: 'hub', startedAt: 'start-b' });

  let probed = false;
  const result = await acquireCwdLockWithSelfHeal({
    cwd,
    jobId: 'readonly',
    backend: 'hub',
    mode: 'hub',
    startedAt: 'start-r',
    allowConcurrent: true,
    async isHolderStale() { probed = true; return true; },
  });
  assert.equal(result.holder, null);
  assert.equal(probed, false, 'a concurrent dispatch does not even ask');
  assert.equal(holderOf(cwd).jobId, 'busy', 'and it never disturbs the real holder');

  result.release();
  holder.release();
});

// ---------- stub hub + MCP server (scenario 3) ----------

/**
 * A stub hub on loopback, enough for src/server.mjs's dispatch path.
 *
 * `plan` hands out the job view for each successive POST /jobs; anything beyond
 * the plan settles as `done`. `failGet` makes GET /jobs/:id DESTROY the socket,
 * which is how a hub that is gone mid-wait is simulated: server.mjs sees a
 * network failure, not a status code.
 *
 * The remaining knobs model the DISTINCT hub answers the lock rules branch on,
 * because "the hub failed" is not one state — a 404 (the hub does not know the
 * job) is proof of settlement, while a 500 or a cut socket is proof of nothing:
 *
 *   forgetId   GET /jobs/:id answers 404 `no such job` (a job the hub dropped)
 *   httpStatus GET /jobs/:id answers that status code (e.g. 500)
 *   noIdSpawns the next N POST /jobs answers a job WITHOUT an id
 *   waitStatus GET /jobs/wait answers that status code (the batch wait fails)
 *   cancelStatus POST /jobs/:id/cancel answers that status code
 *
 * A GET for a job the stub still reports as `running` honours `?wait=` by
 * actually waiting, so the client's long-poll loop behaves like it would against
 * the real hub instead of hot-spinning.
 */
function makeStubHub() {
  const state = {
    spawns: [], jobs: new Map(), plan: [], gets: [], cancels: [], lists: 0,
    failGet: new Set(), forgetId: new Set(), httpStatus: new Map(),
    noIdSpawns: 0, waitStatus: 0, waits: 0, batches: 0, cancelStatus: new Map(), spawnStatus: 0, nextId: 0,
  };

  const json = (res, status, body) => {
    const payload = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) });
    res.end(payload);
  };

  const nextView = () => (state.plan.length > 0
    ? state.plan.shift()
    : { id: `hub-auto-${(state.nextId += 1)}`, status: 'done', result: 'stub done', tokens: { input: 1, output: 1, reasoning: 0 } });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname.replace(/^\/_dsh\/dsh-crew/, '');
    const readBody = async () => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      return raw === '' ? {} : JSON.parse(raw);
    };

    if (path === '/ping') return json(res, 200, { ok: true, service: 'dsh-crew-hub' });
    if (path === '/providers') return json(res, 200, { ok: true, providers: [], bindings: null });

    if (path === '/jobs' && req.method === 'GET') {
      state.lists += 1;
      return json(res, 200, { ok: true, jobs: [...state.jobs.values()] });
    }
    if (path === '/jobs' && req.method === 'POST') {
      const body = await readBody();
      state.spawns.push(body);
      if (state.spawnStatus !== 0) {
        // The hub refuses the dispatch outright: the client's spawn() throws.
        return json(res, state.spawnStatus, { ok: false, error: `stub spawn failure (${state.spawnStatus})` });
      }
      if (state.noIdSpawns > 0) {
        // A hub that accepted the dispatch but answered without a job id. No
        // entry is recorded: there is no id to record it under.
        state.noIdSpawns -= 1;
        return json(res, 200, { ok: true, job: { status: 'running', task: body?.task ?? null } });
      }
      const view = nextView();
      state.jobs.set(view.id, view);
      return json(res, 200, { ok: true, job: view });
    }
    if (path === '/jobs/batch' && req.method === 'POST') {
      const body = await readBody();
      state.batches += 1;
      const views = (body?.jobs ?? []).map((spec) => {
        state.spawns.push(spec);
        const view = nextView();
        state.jobs.set(view.id, view);
        return view;
      });
      return json(res, 200, { ok: true, jobs: views });
    }

    // MUST precede the `:id` wildcard, or the multi-job wait is answered as
    // "job id 'wait'" — exactly the routing trap the real hub documents.
    if (path === '/jobs/wait' && req.method === 'GET') {
      state.waits += 1;
      if (state.waitStatus !== 0) return json(res, state.waitStatus, { ok: false, error: `stub wait failed (${state.waitStatus})` });
      const ids = (url.searchParams.get('ids') ?? '').split(',').map((id) => id.trim()).filter((id) => id !== '');
      const settled = [];
      const running = [];
      const missing = [];
      for (const id of ids) {
        const job = state.jobs.get(id);
        if (job === undefined) missing.push(id);
        else if (job.status === 'running') running.push(id);
        else settled.push({ ...job });
      }
      return json(res, 200, { ok: true, settled, running, missing, maxSettleSeq: 0 });
    }

    const jobMatch = path.match(/^\/jobs\/([^/]+)$/);
    if (jobMatch && req.method === 'GET') {
      const id = decodeURIComponent(jobMatch[1]);
      const wait = Number(url.searchParams.get('wait') ?? '0');
      state.gets.push({ id, wait });
      if (state.failGet.has(id)) {
        // A dead hub: the connection is cut before anything is written.
        res.destroy();
        return undefined;
      }
      if (state.httpStatus.has(id)) {
        const status = state.httpStatus.get(id);
        return json(res, status, { ok: false, error: `stub hub failure (${status})` });
      }
      if (state.forgetId.has(id)) return json(res, 404, { ok: false, error: 'no such job' });
      const job = state.jobs.get(id);
      if (job === undefined) return json(res, 404, { ok: false, error: 'no such job' });
      if (job.status === 'running' && Number.isFinite(wait) && wait > 0) {
        await sleep(Math.min(wait, 5) * 1000);
      }
      return json(res, 200, { ok: true, job });
    }

    const cancelMatch = path.match(/^\/jobs\/([^/]+)\/cancel$/);
    if (cancelMatch && req.method === 'POST') {
      await readBody();
      const id = decodeURIComponent(cancelMatch[1]);
      state.cancels.push(id);
      const failure = state.cancelStatus.get(id);
      if (failure !== undefined) {
        // A cancel the hub refuses: 404 = "no such job" (the job is gone),
        // 500 = the hub broke while disposing (the job may still run).
        return json(res, failure, { ok: false, error: failure === 404 ? 'no such job' : `stub cancel failure (${failure})` });
      }
      const job = state.jobs.get(id);
      const cancelled = { ...(job ?? { id }), status: 'cancelled', error: 'cancelled by request' };
      state.jobs.set(id, cancelled);
      return json(res, 200, { ok: true, job: cancelled });
    }

    if (path === '/sessions' && req.method === 'GET') return json(res, 200, { ok: true, sessions: [] });

    return json(res, 404, { ok: false, error: `stub hub: no route for ${req.method} ${path}` });
  });

  return {
    server,
    state,
    async listen() {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      this.url = `http://127.0.0.1:${port}`;
      return this.url;
    },
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/** Spawn the REAL src/server.mjs over stdio, pointed at one stub hub. */
async function startServer(hubUrl, extraEnv = {}) {
  const child = spawn(process.execPath, [join(ROOT, 'src', 'server.mjs')], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOME: ISOLATED_HOME,
      USERPROFILE: ISOLATED_HOME,
      // The explicit hub wins over any config/discovery file.
      DSHPLUGIN_CREW_HUB: hubUrl,
      // An inherited ceiling would make workspace-write dispatches illegal.
      DSH_CREW_MAX_PERMISSION: '',
      ...extraEnv,
    },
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
      const message = JSON.parse(line);
      if (message.id !== undefined && pending.has(message.id)) {
        const waiter = pending.get(message.id);
        pending.delete(message.id);
        clearTimeout(waiter.timer);
        waiter.resolve(message);
      }
    }
  });
  child.stderr.on('data', () => {});

  const request = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 30_000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  await request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'cwd-lock-selfheal-test', version: '0.0.0' },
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
    child,
    request,
    callTool,
    async stop() {
      child.kill();
      await new Promise((resolve) => child.once('exit', resolve));
    },
  };
}

// ---------- 3. end-to-end: the leak paths through the real MCP server ----------

test('a hub job that settled while the local lock was still held is evicted on the next dispatch', async () => {
  // The leak: a hub job settles without this process ever hearing about it, so
  // the advisory lock is never released. Before self-heal that cwd was refused
  // forever, and the only way out was a manual dsh_worker_status/cancel.
  const workspace = tempCwd('e2e-settled');
  const stub = makeStubHub();
  // Spawn 1 stays `running` past the caller's (1 s) deadline, which is exactly
  // the case where server.mjs KEEPS the lock. Spawn 2 is the healed dispatch.
  stub.state.plan.push({
    id: 'hub-lock-1', status: 'running', sessionId: 'session-lock-1', tier: 'flash', task: 'predecessor',
    tokens: { input: 1, output: 0, reasoning: 0 },
  });
  stub.state.plan.push({
    id: 'hub-done-2', status: 'done', result: 'second dispatch ok', tokens: { input: 2, output: 3, reasoning: 0 },
  });
  const hubUrl = await stub.listen();
  const mcp = await startServer(hubUrl);
  try {
    await mcp.callTool('dsh_worker_config', { mode: 'hub' });

    // 1. The predecessor exceeds its deadline and stays running on the hub, so
    //    this session keeps its cwd lock (that is correct: the job is live).
    const first = await mcp.callTool('dsh_swarm_worker', {
      task: 'predecessor that outlives the call',
      cwd: workspace,
      timeout_seconds: 1,
      wait: true,
    });
    assert.equal(first.isError, false, first.text);
    assert.equal(first.payload.id, 'hub-lock-1');
    assert.equal(first.payload.status, 'running', first.text);
    assert.equal(stub.state.spawns.length, 1);

    // 2. The lock is really held, under the hub job id, and a second writer is
    //    refused — the guardrail still works while the holder is alive.
    const status = await mcp.callTool('dsh_worker_status', {});
    const locks = (Array.isArray(status.payload) ? status.payload : []).filter((e) => e?.kind === 'cwd-lock');
    assert.equal(locks.length, 1, `expected one cwd lock, got ${JSON.stringify(status.payload)}`);
    assert.equal(locks[0].holder.jobId, 'hub-lock-1');
    assert.equal(locks[0].holder.mode, 'hub');

    const refused = await mcp.callTool('dsh_swarm_worker', { task: 'too early', cwd: workspace, wait: true });
    assert.equal(refused.payload.rejected_by, 'cwd-lock', `a live holder must still be honoured: ${refused.text}`);
    assert.equal(refused.payload.holder?.jobId, 'hub-lock-1');
    assert.equal(stub.state.spawns.length, 1, 'the refused dispatch spawned nothing');

    // 3. The hub settles the predecessor unobserved by this process.
    stub.state.jobs.get('hub-lock-1').status = 'failed';
    stub.state.jobs.get('hub-lock-1').stopReason = 'stalled';
    const probesBefore = stub.state.gets.filter((g) => g.id === 'hub-lock-1' && g.wait === 0).length;

    // 4. The next same-cwd writer must get through: the probe finds the job
    //    settled, the stale entry is evicted, and the acquire is retried.
    const healed = await mcp.callTool('dsh_swarm_worker', { task: 'same cwd, after settle', cwd: workspace, wait: true });
    assert.equal(healed.payload.rejected_by, undefined, `the stale lock must not refuse this dispatch: ${healed.text}`);
    assert.equal(healed.isError, false, healed.text);
    assert.equal(healed.payload.id, 'hub-done-2');
    assert.equal(healed.payload.status, 'done');
    assert.equal(stub.state.spawns.length, 2, 'the healed dispatch really reached the hub');

    const probesAfter = stub.state.gets.filter((g) => g.id === 'hub-lock-1' && g.wait === 0).length;
    assert.equal(probesAfter, probesBefore + 1, 'exactly one staleness probe, and it is what unblocked the dispatch');
  } finally {
    await mcp.stop();
    await stub.close();
  }
});

test('a hub.get network failure conservatively preserves the lock while unreachable, then self-heals on recovery', async () => {
  // #7 conservative rule: runOnce spawns a job, then the hub connection drops
  // mid-wait and the catch probe fails at the transport layer too. Because a
  // live writer may still be running behind the broken socket, the lock MUST
  // survive while the probe cannot reach the job; once the hub recovers and
  // reports settlement, the next dispatch self-heals via holderIsStale so the
  // cwd is not locked forever.
  const workspace = tempCwd('e2e-network');
  const stub = makeStubHub();
  stub.state.plan.push({
    id: 'hub-net-1', status: 'running', sessionId: 'session-net-1', tier: 'flash', task: 'vanishing job',
    tokens: { input: 0, output: 0, reasoning: 0 },
  });
  stub.state.plan.push({
    id: 'hub-net-2', status: 'done', result: 'after the disconnect', tokens: { input: 1, output: 1, reasoning: 0 },
  });
  stub.state.plan.push({
    id: 'hub-net-3', status: 'done', result: 'third ok', tokens: { input: 1, output: 1, reasoning: 0 },
  });
  // Every read of the first job fails at the transport layer initially.
  stub.state.failGet.add('hub-net-1');
  const hubUrl = await stub.listen();
  const mcp = await startServer(hubUrl);
  try {
    await mcp.callTool('dsh_worker_config', { mode: 'hub' });

    // 1. The dispatch fails: the hub accepted the spawn, then the connection for
    //    the wait and the catch probe was cut. (A thrown tool error is what an MCP caller sees.)
    const broken = await mcp.callTool('dsh_swarm_worker', { task: 'wait on a dead hub', cwd: workspace, timeout_seconds: 1, wait: true });
    assert.equal(broken.isError, true, `expected the transport failure to surface, got ${broken.text}`);
    assert.equal(stub.state.spawns.length, 1);
    // The failure was a READ failure: the spawn itself had answered.
    assert.ok(
      stub.state.gets.some((g) => g.id === 'hub-net-1' && g.wait > 0),
      'the wait really was attempted against the job the hub handed back',
    );
    assert.ok(
      stub.state.gets.some((g) => g.id === 'hub-net-1' && g.wait === 0),
      'the catch path probed the job with wait=0 before deciding the lock',
    );

    // 2. While GET /jobs/hub-net-1 still fails at the transport layer, a second
    //    writer MUST be refused with cwd-lock (conservative lock preservation).
    const refused = await mcp.callTool('dsh_swarm_worker', { task: 'same cwd while still disconnected', cwd: workspace, wait: true });
    assert.equal(refused.payload.rejected_by, 'cwd-lock', `a transport failure must conservatively keep the lock: ${refused.text}`);
    assert.equal(refused.payload.holder?.jobId, 'hub-net-1');
    assert.equal(stub.state.spawns.length, 1, 'no second writer was admitted while hub-net-1 was unreachable');

    // 3. Once the hub recovers and reports hub-net-1 settled, the next
    //    dispatch self-heals via holderIsStale and succeeds.
    stub.state.failGet.delete('hub-net-1');
    stub.state.jobs.get('hub-net-1').status = 'done';
    const next = await mcp.callTool('dsh_swarm_worker', { task: 'same cwd after recovery', cwd: workspace, wait: true });
    assert.equal(next.payload.rejected_by, undefined, `a recovered settled job must self-heal the lock: ${next.text}`);
    assert.equal(next.isError, false, next.text);
    assert.equal(next.payload.id, 'hub-net-2');
    assert.equal(next.payload.status, 'done');
    assert.equal(stub.state.spawns.length, 2, 'the follow-up really reached the hub');

    // 4. And the cwd is not pinned afterwards either: the settled follow-up
    //    released its own lock, so a third dispatch is admitted.
    const third = await mcp.callTool('dsh_swarm_worker', { task: 'third dispatch', cwd: workspace, wait: true });
    assert.equal(third.payload.rejected_by, undefined, `the cwd must stay usable: ${third.text}`);
    assert.equal(third.payload.status, 'done');
    assert.equal(stub.state.spawns.length, 3);

    const finalStatus = await mcp.callTool('dsh_worker_status', {});
    const remaining = (Array.isArray(finalStatus.payload) ? finalStatus.payload : [])
      .filter((e) => e?.kind === 'cwd-lock');
    assert.deepEqual(remaining, [], 'no lock is left behind after the dispatches settle');
  } finally {
    await mcp.stop();
    await stub.close();
  }
});

test('dsh_worker_status preserves hub cwd-locks when the hub is unreachable', async () => {
  // Regression for server.mjs:854 — when hubAvailable() returned false,
  // `remote` fell back to `[]` instead of `null`, entering `if (remote !== null)`
  // and wiping every live hub cwd-lock while the hub was temporarily down.
  const workspace = tempCwd('e2e-hub-down-status');
  const stub = makeStubHub();
  stub.state.plan.push({
    id: 'hub-down-1', status: 'running', sessionId: 'session-down-1', tier: 'flash', task: 'still running on hub',
    tokens: { input: 1, output: 0, reasoning: 0 },
  });
  const hubUrl = await stub.listen();
  const mcp = await startServer(hubUrl);
  let closed = false;
  try {
    await mcp.callTool('dsh_worker_config', { mode: 'hub' });

    // 1. Spawn a job that remains running past timeout_seconds so the MCP server keeps its cwd-lock.
    const first = await mcp.callTool('dsh_swarm_worker', {
      task: 'long running writer',
      cwd: workspace,
      timeout_seconds: 1,
      wait: true,
    });
    assert.equal(first.isError, false, first.text);
    assert.equal(first.payload.id, 'hub-down-1');
    assert.equal(first.payload.status, 'running', first.text);

    // 2. Take the hub offline. Call dsh_worker_status twice:
    //    - first call invalidates any positive probe cache via hub.list() ECONNREFUSED;
    //    - second call hits the `hubUp === false` branch directly.
    await stub.close();
    closed = true;

    for (const round of ['first', 'second']) {
      const status = await mcp.callTool('dsh_worker_status', {});
      assert.equal(status.isError, false, `${round} status call failed: ${status.text}`);
      const locks = (Array.isArray(status.payload) ? status.payload : []).filter((e) => e?.kind === 'cwd-lock');
      assert.equal(locks.length, 1, `${round} status call must preserve hub cwd-lock while hub is down, got ${JSON.stringify(status.payload)}`);
      assert.equal(locks[0].holder.jobId, 'hub-down-1');
      assert.equal(locks[0].holder.mode, 'hub');
    }
  } finally {
    await mcp.stop();
    if (!closed) await stub.close();
  }
});

// ---------- 4. Batch 1: the lock-leak paths ----------
//
// Every test here asserts BOTH halves of the rule that decides whether a cwd may
// be unlocked after a hub failure:
//
//   POSITIVE proof of settlement (404 / `no such job`) -> the lock is released,
//   so the cwd becomes usable again;
//   NO proof (5xx, timeout, cut socket, a hub that answered nothing) -> the lock
//   SURVIVES, because a live writer may still be behind the broken connection.
//
// Asserting only the first half is how the earlier code "passed": the wait path
// released nothing on a 404 (pinning the cwd forever) while the allHub catch
// released on anything at all (letting a second writer into a repo the first one
// still owned). The "lock survived" half is checked from OUTSIDE, by dispatching
// into the same cwd and requiring `rejected_by: 'cwd-lock'`.

/** The cwd-lock entries the real MCP server currently reports. */
async function cwdLocksOf(mcp) {
  const status = await mcp.callTool('dsh_worker_status', {});
  return (Array.isArray(status.payload) ? status.payload : []).filter((e) => e?.kind === 'cwd-lock');
}

/**
 * A PATH no CLI can be found on.
 *
 * A batch item naming a `worker` is what makes a batch MIXED (not all-hub), so
 * it takes the per-item Promise.all path instead of spawnBatch. The CLI profile
 * must never actually launch on the machine running the tests — the real `agy`
 * would read user config — so the child gets a PATH that cannot resolve it and
 * startCliJob settles on ENOENT instead of running anything.
 */
const UNRESOLVABLE_PATH = mkdtempSync(join(TMP_BASE, 'empty-path-'));

/** A mixed batch: one hub item (under test) plus one CLI item to force the branch. */
function mixedBatch(workspace, cliWorkspace) {
  return [
    { task: 'hub item under test', cwd: workspace },
    { task: 'cli item that only forces the mixed branch', worker: 'agy', cwd: cliWorkspace },
  ];
}

test('a mixed batch hub spawn with no job id releases the lock and reports DISPATCH_NO_JOB_ID', async () => {
  // The leak: `registerHubJob(item, spawned)` ran with `spawned` carrying no id,
  // writing `jobId: undefined` into the lock table. No later release path can
  // name that holder, so the cwd stayed pinned forever.
  const workspace = tempCwd('mixed-no-id');
  const cliWorkspace = tempCwd('mixed-no-id-cli');
  const stub = makeStubHub();
  stub.state.noIdSpawns = 1;
  const hubUrl = await stub.listen();
  const mcp = await startServer(hubUrl, { PATH: UNRESOLVABLE_PATH, Path: UNRESOLVABLE_PATH });
  try {
    await mcp.callTool('dsh_worker_config', { mode: 'hub' });

    const res = await mcp.callTool('dsh_swarm_worker', { tasks: mixedBatch(workspace, cliWorkspace), wait: false });
    assert.equal(stub.state.spawns.length, 1, 'the hub item did reach the hub');
    assert.equal(stub.state.batches, 0, 'a mixed batch is started per item, not through spawnBatch');

    const hubItem = (res.payload.jobs ?? [])[0];
    assert.equal(hubItem.code, 'DISPATCH_NO_JOB_ID', res.text);
    assert.match(hubItem.error, /returned no job id/);
    assert.equal(hubItem.cwd, workspace, 'the refusal names the workspace it could not start');
    // No HUB job id was invented for the failed item. (The batch also carries a
    // CLI item, whose local `cli-… id legitimately appears here.)
    assert.deepEqual(
      res.payload.job_ids.filter((id) => id.startsWith('hub-')),
      [],
      `no hub job id was invented: ${res.text}`,
    );

    // THE POINT: the reservation was released, so no ghost holder pins the cwd.
    const locks = await cwdLocksOf(mcp);
    assert.equal(
      locks.some((l) => l.cwd.toLowerCase().includes('mixed-no-id') && !l.cwd.includes('cli')),
      false,
      `a dispatch that never became a job must not hold its cwd: ${JSON.stringify(locks)}`,
    );

    // Proven from outside: the same cwd accepts the next dispatch instead of
    // being refused by a holder whose jobId is undefined.
    stub.state.plan.push({
      id: 'hub-after-no-id', status: 'done', result: 'second dispatch ok', tokens: { input: 1, output: 1, reasoning: 0 },
    });
    const next = await mcp.callTool('dsh_swarm_worker', { task: 'same cwd afterwards', cwd: workspace, wait: true });
    assert.equal(next.payload.rejected_by, undefined, `the cwd must still be usable: ${next.text}`);
    assert.equal(next.payload.id, 'hub-after-no-id');
  } finally {
    await mcp.stop();
    await stub.close();
  }
});

test('a mixed batch hub spawn that throws releases the lock instead of pinning the cwd', async () => {
  // The sibling case: the per-item `catch` must release the reservation it took.
  // A thrown spawn that left its lock behind pins the cwd exactly like a
  // forgotten id does.
  const workspace = tempCwd('mixed-spawn-500');
  const cliWorkspace = tempCwd('mixed-spawn-500-cli');
  const stub = makeStubHub();
  stub.state.spawnStatus = 500;
  const hubUrl = await stub.listen();
  const mcp = await startServer(hubUrl, { PATH: UNRESOLVABLE_PATH, Path: UNRESOLVABLE_PATH });
  try {
    await mcp.callTool('dsh_worker_config', { mode: 'hub' });
    const res = await mcp.callTool('dsh_swarm_worker', { tasks: mixedBatch(workspace, cliWorkspace), wait: false });
    const hubItem = (res.payload.jobs ?? [])[0];
    assert.match(String(hubItem?.error), /stub spawn failure \(500\)/, res.text);
    assert.equal(hubItem.cwd, workspace);

    stub.state.spawnStatus = 0;
    stub.state.plan.push({
      id: 'hub-after-500', status: 'done', result: 'ok after the 500', tokens: { input: 1, output: 1, reasoning: 0 },
    });
    const next = await mcp.callTool('dsh_swarm_worker', { task: 'after the 500', cwd: workspace, wait: true });
    assert.equal(next.payload.rejected_by, undefined, `a thrown spawn must not pin its cwd: ${next.text}`);
    assert.equal(next.payload.id, 'hub-after-500');
  } finally {
    await mcp.stop();
    await stub.close();
  }
});


/** The lock entries holding a cwd, from the real server's own lock table. */
async function locksHolding(mcp, workspace) {
  const locks = await cwdLocksOf(mcp);
  const key = normalizeCwd(workspace).toLowerCase();
  return locks.filter((l) => String(l.cwd).toLowerCase() === key);
}

test('mixed batch wait: a 404 releases the lock, a 500 keeps it', async () => {
  // The wait phase calls hub.get(view.id, timeout) per item. When THAT call
  // fails, only positive proof of settlement may unlock the cwd:
  //   - 404 / `no such job` -> the hub does not know the job, so it is gone;
  //   - 5xx / timeout / cut socket -> the job may still be running: ask once
  //     more (wait=0), and keep the lock unless that answer proves otherwise.
  //
  // The lock table is read DIRECTLY after the failure. Dispatching again would
  // be confounded by the acquire-time self-heal, which legitimately evicts a
  // holder a probe proves dead — that is a different mechanism than the one
  // under test here.
  for (const verdict of ['not-found', 'server-error']) {
    const workspace = tempCwd(`mixed-wait-${verdict}`);
    const cliWorkspace = tempCwd(`mixed-wait-${verdict}-cli`);
    const stub = makeStubHub();
    const jobId = `hub-wait-${verdict}`;
    stub.state.plan.push({ id: jobId, status: 'running', task: 'runs on the hub', tokens: { input: 0, output: 0, reasoning: 0 } });
    // The spawn answers; every later read of that job then fails the given way.
    if (verdict === 'not-found') stub.state.forgetId.add(jobId);
    else stub.state.httpStatus.set(jobId, 500);
    const hubUrl = await stub.listen();
    const mcp = await startServer(hubUrl, { PATH: UNRESOLVABLE_PATH, Path: UNRESOLVABLE_PATH });
    try {
      await mcp.callTool('dsh_worker_config', { mode: 'hub' });
      // wait:true drives the batch into the wait phase, whose catch decides the
      // lock. Both items stay in-flight, so a per-item failure is reported.
      const res = await mcp.callTool('dsh_swarm_worker', { tasks: mixedBatch(workspace, cliWorkspace), wait: true });
      const hubResult = (res.payload.results ?? [])[0];
      assert.equal(hubResult?.id, jobId, `${verdict}: the hub item is reported: ${res.text}`);
      assert.equal(hubResult?.retryable, true, `${verdict}: the wait failure is retryable`);
      assert.match(String(hubResult?.error), verdict === 'not-found' ? /no such job/ : /500/, `${verdict}: ${res.text}`);

      const held = await locksHolding(mcp, workspace);
      if (verdict === 'not-found') {
        assert.deepEqual(held, [], 'a 404 is proof the holder is gone, so its cwd must be released');
      } else {
        assert.equal(held.length, 1, `a 500 proves nothing about the job, so its cwd must stay locked: ${JSON.stringify(held)}`);
        assert.equal(held[0].holder.jobId, jobId, 'the lock still names the job it was held for');
        assert.equal(held[0].holder.mode, 'hub');
      }
    } finally {
      await mcp.stop();
      await stub.close();
    }
  }
});

test('allHub wait: a 404 while reconciling releases the lock, a 500 keeps it', async () => {
  // The allHub catch reconciles every id with hub.get before releasing anything.
  // A 404 there used to fall back to a synthetic { status: 'running' } view,
  // which pinned the cwd forever; a 5xx must still keep the lock.
  for (const verdict of ['not-found', 'server-error']) {
    const workspace = tempCwd(`allhub-${verdict}`);
    const stub = makeStubHub();
    const jobId = `hub-all-${verdict}`;
    stub.state.plan.push({ id: jobId, status: 'running', task: 'batch member', tokens: { input: 0, output: 0, reasoning: 0 } });
    // /jobs/wait itself fails, so control reaches the reconciliation block.
    stub.state.waitStatus = 500;
    if (verdict === 'not-found') stub.state.forgetId.add(jobId);
    else stub.state.httpStatus.set(jobId, 500);
    const hubUrl = await stub.listen();
    const mcp = await startServer(hubUrl);
    try {
      await mcp.callTool('dsh_worker_config', { mode: 'hub' });
      const res = await mcp.callTool('dsh_swarm_worker', {
        tasks: [{ task: 'all-hub batch member', cwd: workspace }],
        wait: true,
      });
      assert.equal(res.isError, true, `${verdict}: a batch wait failure surfaces as a tool error`);
      assert.ok(stub.state.waits >= 1, `${verdict}: the batch really went through /jobs/wait`);
      assert.ok(
        stub.state.gets.some((g) => g.id === jobId && g.wait === 0),
        `${verdict}: the reconciliation probed the job without waiting`,
      );

      const held = await locksHolding(mcp, workspace);
      if (verdict === 'not-found') {
        assert.deepEqual(held, [], 'a 404 during reconciliation proves the job is gone, so the cwd is released');
      } else {
        assert.equal(held.length, 1, `a 500 during reconciliation proves nothing, so the cwd stays locked: ${JSON.stringify(held)}`);
        assert.equal(held[0].holder.jobId, jobId);
      }
    } finally {
      await mcp.stop();
      await stub.close();
    }
  }
});

test('dsh_worker_result and dsh_worker_cancel release the lock on 404 but never on a 5xx', async () => {
  // Both tools talk to the hub about ONE known job id. A 404 / `no such job`
  // means the hub no longer has that job, so its cwd lock is garbage and must be
  // released. A 5xx, a timeout or a cut socket means the request may simply not
  // have been answered: the worker may still be writing, so the lock stays.
  //
  // Each tool is exercised twice (404 then 500) against its own fresh lock, so
  // the two outcomes are observed independently.
  for (const tool of ['dsh_worker_result', 'dsh_worker_cancel']) {
    for (const verdict of ['not-found', 'server-error']) {
      const workspace = tempCwd(`${tool}-${verdict}`);
      const stub = makeStubHub();
      const jobId = `hub-tool-${verdict}`;
      // A job that outlives the dispatch keeps the lock — that is the state
      // whose release decision is under test.
      stub.state.plan.push({ id: jobId, status: 'running', task: 'still running', tokens: { input: 0, output: 0, reasoning: 0 } });
      const hubUrl = await stub.listen();
      const mcp = await startServer(hubUrl);
      try {
        await mcp.callTool('dsh_worker_config', { mode: 'hub' });
        const dispatched = await mcp.callTool('dsh_swarm_worker', {
          task: 'a worker that outlives its dispatch',
          cwd: workspace,
          timeout_seconds: 1,
          wait: true,
        });
        assert.equal(dispatched.payload.status, 'running', `${tool}/${verdict}: ${dispatched.text}`);
        assert.equal((await locksHolding(mcp, workspace)).length, 1, `${tool}/${verdict}: the running job holds its cwd`);

        // Make the hub answer the tool's request with the failure under test.
        if (tool === 'dsh_worker_result') {
          if (verdict === 'not-found') stub.state.forgetId.add(jobId);
          else stub.state.httpStatus.set(jobId, 500);
        } else {
          stub.state.cancelStatus.set(jobId, verdict === 'not-found' ? 404 : 500);
        }

        const answer = await mcp.callTool(tool, { job_id: jobId });
        assert.equal(answer.isError, false, `${tool}/${verdict}: the failure is answered, not thrown: ${answer.text}`);

        const held = await locksHolding(mcp, workspace);
        if (verdict === 'not-found') {
          assert.deepEqual(held, [], `${tool}: a 404 proves the job is gone, so the cwd is released`);
        } else {
          assert.equal(held.length, 1, `${tool}: a 500 proves nothing, so the cwd stays locked: ${JSON.stringify(held)}`);
          assert.equal(held[0].holder.jobId, jobId);
        }
      } finally {
        await mcp.stop();
        await stub.close();
      }
    }
  }
});

test('hubRouter.holderIsStale releases on 404 or settled hub job and keeps on 500 or running', async () => {
  const stub = makeStubHub();
  const hubUrl = await stub.listen();
  try {
    const router = createHubRouter({
      getConfig: () => ({ hub_target: 'auto', hub_auto_start: false, hub_profile: 'web', hub_boot_timeout_sec: 5, hub_idle_shutdown_sec: 60 }),
    });
    const workspace = tempCwd('holder-stale');

    // 1. Running hub job -> not stale (false)
    stub.state.jobs.set('hub-run-1', { id: 'hub-run-1', status: 'running', cwd: workspace, tokens: { input: 0, output: 0, reasoning: 0 } });
    router.recordJobRoute('hub-run-1', { url: hubUrl, kind: 'desktop' });
    assert.equal(await router.holderIsStale({ jobId: 'hub-run-1', mode: 'hub' }), false);

    // 2. Settled hub job -> stale (true)
    stub.state.jobs.set('hub-done-1', { id: 'hub-done-1', status: 'done', cwd: workspace, tokens: { input: 0, output: 0, reasoning: 0 } });
    router.recordJobRoute('hub-done-1', { url: hubUrl, kind: 'desktop' });
    assert.equal(await router.holderIsStale({ jobId: 'hub-done-1', mode: 'hub' }), true);

    // 3. 404 (unknown job) -> stale (true)
    router.recordJobRoute('hub-404-1', { url: hubUrl, kind: 'desktop' });
    assert.equal(await router.holderIsStale({ jobId: 'hub-404-1', mode: 'hub' }), true);

    // 4. 500 -> conservative false (keep lock)
    stub.state.httpStatus.set('hub-500-1', 500);
    router.recordJobRoute('hub-500-1', { url: hubUrl, kind: 'desktop' });
    assert.equal(await router.holderIsStale({ jobId: 'hub-500-1', mode: 'hub' }), false);

    // 5. CLI holder with missing local job -> stale (true)
    assert.equal(await router.holderIsStale({ jobId: 'cli-missing-1', mode: 'cli' }), true);
  } finally {
    await stub.close();
  }
});
