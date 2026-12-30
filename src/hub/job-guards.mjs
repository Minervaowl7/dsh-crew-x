// @ts-check
// Pure lifecycle guards for hub turn jobs (Hub realm).
//
// Everything here is either plain data or logic over plain objects, so it can
// be unit-tested without a DSH runtime, and so the hub file keeps a single
// concern: the actual wiring.
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules. Importing @deepseek-ai/* or any npm package here would
// create duplicate module realms (symbol identity mismatches in the tool
// runtime). Only Node built-ins (e.g. `node:path`) are permitted here.

import { isAbsolute, resolve } from 'node:path';

/** How long a single `handle.dispose()` may block a cancel/settle path. */
export const DEFAULT_DISPOSE_TIMEOUT_MS = 5_000;

/** No session event for this long means the worker stalled. `0` disables. */
export const DEFAULT_STALL_TIMEOUT_SEC = 180;

/** Maximum denied-approval audit records retained per job. */
export const MAX_DENIED_APPROVALS = 20;

/** Consecutive denied approvals under `on_approval: 'deny'` before aborting as a denial loop (`0` disables). */
export const DEFAULT_MAX_CONSECUTIVE_APPROVAL_DENIALS = 5;

export const MAX_STALL_TIMEOUT_SEC = 86_400;

/**
 * Operator-facing explanation for a dispose that overran its budget.
 *
 * A bounded dispose gives up waiting, it does NOT kill anything: the runtime's
 * own child process can still be exiting in the background, and a caller that
 * sees a clean `cancelled` job would have no way to know.
 */
export const DISPOSE_TIMEOUT_WARNING = 'underlying handle.dispose() timed out after 5s; a background child process may still be exiting';

/**
 * Tool names whose successful result may have MODIFIED the workspace.
 *
 * Only a successful call counts, and the path is taken from the call's own
 * arguments (plus any diff metadata the result carries), so the list stays a
 * hint for the viewer rather than a claim about what happened on disk.
 */
export const WRITE_TOOLS = new Set([
  'write',
  'edit',
  'write_file',
  'edit_file',
  'apply_patch',
  'create_file',
  'delete_file',
  'multi_edit',
]);

/** Tool `meta.operation` values that indicate a file mutation on disk. */
export const FILE_MUTATION_OPERATIONS = new Set([
  'create',
  'update',
  'delete',
  'write',
  'edit',
  'rename',
  'move',
  'patch',
]);

/** Stop reasons after which the underlying handle may be wedged or still draining. */
const ABNORMAL_ABORT_REASONS = new Set(['stalled', 'timeout', 'approval_required', 'approval_denied_loop', 'budget_exceeded', 'cancelled']);

/** True while a job is still active and has not settled, aborted, cancelled, or paused for input. */
export function isJobLive(job) {
  return Boolean(job)
    && !job.settled
    && !job._aborting
    && job.status !== 'cancelled'
    && job.status !== 'needs_input';
}

/** True while a persistent session record is open and this job still owns its active turn. */
export function isTurnLive(registry, rec, job) {
  return Boolean(rec)
    && rec.status !== 'closed'
    && registry.stillOwnsTurn(rec, job)
    && isJobLive(job);
}

/** Reset attempt-scoped ACL-degrade fields before relocating a job to a temporary worktree. */
export function resetJobForAclDegrade(job) {
  job.status = 'running';
  job._aclDegrading = false;
  job._allowAutoDegrade = false;
  job.blockedAction = null;
}

/**
 * Dispose ONE agent handle with a hard time budget.
 *
 * The runtime's own `dispose()` can hang (a child process that never exits, a
 * closed pipe, a wedged sandbox teardown). Awaiting it unbounded means a single
 * cancel or a hub shutdown can hang forever and, worse, leaves every caller
 * blocked on a job that will never settle. So the promise is raced against a
 * timer and the caller gets `{ timedOut: true }` instead of a hang.
 *
 * `disposePromise` gets a no-op rejection handler of its own: the race settles
 * at `timeoutMs`, and the REAL dispose may reject long after that, which would
 * otherwise surface as an UnhandledPromiseRejection and take the host down.
 *
 * Returns `{ timedOut, error }` and never throws.
 */
export async function disposeHandleBounded(handle, timeoutMs = DEFAULT_DISPOSE_TIMEOUT_MS) {
  if (!handle || typeof handle.dispose !== 'function') return { timedOut: false, error: null };
  let timer = null;
  let settled = false;
  const disposePromise = Promise.resolve()
    .then(() => handle.dispose())
    .then(() => ({ timedOut: false, error: null }))
    .catch((err) => ({ timedOut: false, error: err }));
  disposePromise.catch(() => {}); // 防止超 5s 后迟到 reject 导致 UnhandledPromiseRejection
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => {
      if (!settled) resolve({ timedOut: true, error: null });
    }, timeoutMs);
    timer.unref?.();
  });
  const outcome = await Promise.race([disposePromise, timeoutPromise]);
  settled = true;
  if (timer !== null) clearTimeout(timer);
  return outcome;
}

function numericCandidate(value) {
  if (value === undefined || value === null) return null;
  // Only a NUMBER or a NUMERIC STRING names a budget: `Number(false) === 0`
  // would read as an explicit "disabled", i.e. a typo could switch a safety net
  // off, which is the opposite of what the caller meant.
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Resolve the no-event stall budget in SECONDS (0 disables the watchdog).
 *
 * `spec.stall_timeout_sec` wins, then a camelCase spelling, then the hub's own
 * default. A value that is present but unusable (NaN, a blank string, a
 * negative number) falls THROUGH instead of silently disabling the watchdog: a
 * hub with a broken setting must still be able to reclaim a stalled worker.
 */
export function resolveStallTimeoutSec(candidates, fallback = DEFAULT_STALL_TIMEOUT_SEC) {
  for (const { value } of candidates) {
    const n = numericCandidate(value);
    if (n === null || n < 0) continue;
    return Math.min(Math.floor(n), MAX_STALL_TIMEOUT_SEC);
  }
  return fallback;
}

/**
 * Map a crew `on_approval` setting to DSH's durable `approval/policy` event value.
 *
 * @param {unknown} onApproval
 * @returns {import('../types.d.ts').DshApprovalPolicy}
 */
export function dshApprovalPolicyFor(onApproval) {
  return onApproval === 'deny' ? 'never' : 'ask';
}

/**
 * Resolve the approval policy: `'abort'` (default, fail-closed), `'wait'`, or `'deny'`.
 *
 * An unrecognised value is NOT passed through — it degrades to the default, so
 * a typo can never turn an unattended escalation into an indefinite wait.
 *
 * @param {Array<{ value: unknown }>} candidates
 * @param {import('../types.d.ts').OnApprovalPolicy} [fallback]
 * @returns {import('../types.d.ts').OnApprovalPolicy}
 */
export function resolveOnApproval(candidates, fallback = 'abort') {
  for (const { value } of candidates) {
    if (typeof value !== 'string') continue;
    const mode = value.trim().toLowerCase();
    if (mode === 'abort' || mode === 'wait' || mode === 'deny') return mode;
  }
  return fallback;
}

/** A positive integer budget, or `null` when the caller named none. */
export function resolveOptionalCount(candidates) {
  for (const { value } of candidates) {
    const n = numericCandidate(value);
    if (n === null) continue;
    if (n <= 0) return null;
    return Math.floor(n);
  }
  return null;
}

/**
 * Resolve the consecutive denied-approval circuit-breaker limit for
 * `on_approval: 'deny'` (`0` disables).
 *
 * Non-numeric, blank, negative, or fractional `< 1` values fall through so a
 * typo can never silently switch the denial-loop circuit breaker off.
 */
export function resolveMaxApprovalDenials(candidates, fallback = DEFAULT_MAX_CONSECUTIVE_APPROVAL_DENIALS) {
  for (const { value } of candidates) {
    const n = numericCandidate(value);
    if (n === null || n < 0) continue;
    // A tiny nonzero numeric string can underflow to 0 in Number().
    if (n === 0) {
      if (typeof value === 'number' || /^0+(?:\.0+)?$/.test(value.trim())) return 0;
      continue;
    }
    if (n < 1) continue;
    return Math.floor(n);
  }
  return fallback;
}

/**
 * The workspace path a write tool was called on.
 *
 * `arguments` arrives either as an already-parsed object or as the raw JSON
 * string the model produced, and the argument name varies by tool, so every
 * documented spelling is accepted. A malformed payload yields `null` (nothing
 * recorded) instead of throwing inside an event handler.
 */
export function pendingWritePath(data) {
  let args = data?.arguments;
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { return null; }
  }
  if (args === null || typeof args !== 'object') return null;
  const path = args.file_path ?? args.path ?? args.target_file ?? args.filePath;
  return typeof path === 'string' && path !== '' ? path : null;
}

/**
 * Parse a `tool/result` event payload across both real DSH session logs and
 * synthetic unit-test fixtures.
 *
 * In `@deepseek-ai/dsh-session`, `tool/result` carries no top-level `callId`:
 * correlation lives on `message.toolCallId`, `message.source.callId`, or the
 * `tool-result` content block's `toolCallId`, and `isError` may live on that
 * content block rather than on `message` itself.
 */
export function extractToolResultInfo(data) {
  const msg = data?.message;
  const blocks = Array.isArray(msg?.content) ? msg.content : [];
  const resultBlock = blocks.find((b) => b?.type === 'tool-result') ?? blocks[0] ?? null;

  const error = data?.error;
  const failed = (error !== undefined && error !== null)
    || msg?.isError === true
    || resultBlock?.isError === true;

  const rawCallId = data?.callId
    ?? msg?.toolCallId
    ?? msg?.source?.callId
    ?? resultBlock?.toolCallId
    ?? null;
  const callId = typeof rawCallId === 'string' && rawCallId !== '' ? rawCallId : null;

  const metaPaths = [];
  const seenMeta = new Set();
  const pushMetaPath = (p) => {
    if (typeof p === 'string' && p !== '' && !seenMeta.has(p)) {
      seenMeta.add(p);
      metaPaths.push(p);
    }
  };

  const meta = data?.meta;
  if (meta && typeof meta === 'object') {
    if (Array.isArray(meta.diffs)) {
      for (const diff of meta.diffs) pushMetaPath(diff?.path);
    }
    const op = typeof meta.operation === 'string' ? meta.operation.trim().toLowerCase() : '';
    if (FILE_MUTATION_OPERATIONS.has(op)) {
      pushMetaPath(meta.path);
    }
  }

  return { callId, failed, error, metaPaths };
}

function canonicalCompareKey(p, cwd) {
  if (typeof p !== 'string' || p === '') return '';
  const full = (!isAbsolute(p) && typeof cwd === 'string' && cwd !== '') ? resolve(cwd, p) : p;
  const normalized = full.replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

/**
 * Record modified file paths into `modifiedSet` while deduplicating relative
 * call arguments against canonical `meta.path` entries for the same file.
 */
export function recordModifiedPaths(modifiedSet, { pendingPath = null, metaPaths = [], cwd = null } = {}) {
  if (!(modifiedSet instanceof Set)) return;
  const existingKeys = new Set();
  for (const existing of modifiedSet) existingKeys.add(canonicalCompareKey(existing, cwd));

  const metaKeys = new Set(metaPaths.map((p) => canonicalCompareKey(p, cwd)));
  const addIfNew = (p) => {
    if (typeof p !== 'string' || p === '') return;
    const key = canonicalCompareKey(p, cwd);
    if (existingKeys.has(key)) return;
    existingKeys.add(key);
    modifiedSet.add(p);
  };

  // When meta already names the canonical path for the same file (e.g. write
  // called with relative "a.txt" and meta.path reports "C:\\...\\a.txt"),
  // prefer the meta path so modifiedFiles does not list the same file twice.
  if (typeof pendingPath === 'string' && pendingPath !== '') {
    const pendingKey = canonicalCompareKey(pendingPath, cwd);
    if (!metaKeys.has(pendingKey)) addIfNew(pendingPath);
  }
  for (const p of metaPaths) addIfNew(p);
}

/**
 * Move one job into its terminal state, exactly once.
 *
 * Every path that can end a turn (normal completion, cancel, stall watchdog,
 * approval abort, hub disposal, session close) funnels through here, because
 * those paths RACE: a cancelled job whose `run()` settles a moment later must
 * not overwrite the cancel, and two of them must not both release the session.
 * `job.settled` is the single authority; the second caller gets `false` and
 * touches nothing.
 *
 * Taking the job down also takes down everything attached to it — the stall
 * watchdog, the turn watchdog, registered disposers and in-flight write
 * bookkeeping — BEFORE the terminal state is written, so no timer can fire
 * against a half-settled job.
 *
 * `registry` is the owning WorkerRegistry (for `publish`, `stillOwnsTurn` and
 * timer helpers); it may be `null` for a pure unit test of the state machine.
 *
 * `registry.onJobSettled?.(job)` runs AFTER the terminal state is written and
 * BEFORE `publish()` and the waiters are woken, so a job released into a
 * caller's hands already carries its summary/report. It is contained: an
 * offload that throws must never strand a caller blocked in `wait()`.
 *
 * @param {any} registry
 * @param {import('../types.d.ts').JobRecord | null | undefined} job
 * @param {{ status?: string, stopReason?: string | null, error?: string | null, result?: string | null, rec?: import('../types.d.ts').PersistentSessionRecord | null }} [outcome]
 */
export function settleJob(registry, job, { status, stopReason, error, result, rec } = {}) {
  if (!job || job.settled === true) return false;
  job.settled = true;

  try { registry?.clearStallWatchdog?.(job); } catch { /* timer already gone */ }
  try { registry?.clearTurnWatchdog?.(job); } catch { /* timer already gone */ }
  // Whatever the job attached to itself dies with it. Drained (spliced) rather
  // than iterated, so a disposer that settles the job again cannot recurse.
  const disposers = Array.isArray(job._disposers) ? job._disposers.splice(0) : [];
  for (const dispose of disposers) {
    // A disposer may be ASYNC (a runtime handle releases by awaiting). Calling it
    // here and dropping the promise would leave an eventual rejection unhandled,
    // which crashes the hub process by default. Swallow it: a disposer's own
    // failure is not the settlement's business, and the job is already terminal.
    try {
      const maybe = dispose?.();
      if (maybe && typeof maybe.then === 'function') maybe.catch(() => {});
    } catch { /* one bad disposer must not strand the rest */ }
  }
  try { job._pendingWriteCalls?.clear?.(); } catch { /* not a Map yet */ }
  try { job._activeTools?.clear?.(); } catch {}

  if (status !== undefined) job.status = status;
  if (job.onApproval === 'deny') job.blockedAction = null;
  if (stopReason !== undefined) job.stopReason = stopReason;
  if (error !== undefined) job.error = error;
  // The transcript's last assistant message is the best answer the job had,
  // even when the turn ended abnormally: a caller that receives it can still
  // act on partial work instead of a bare error.
  job.result = result === undefined ? (job.texts?.at(-1) ?? '') : result;
  job.currentTool = null;
  job.streamState = 'idle';
  job.endedAt = job.endedAt ?? new Date().toISOString();

  // Release the persistent session, but ONLY from the turn that still owns it:
  // a superseded turn settling late must never clear a successor's `running`
  // state (that is what `turnEpoch` exists for).
  //
  // Contained: the session pool is a separate concern that may be gone (hub
  // disposing), may throw (`get` on a torn-down map), or may report an odd
  // record. None of that may stop the terminal state from reaching the caller —
  // `onJobSettled`, `publish()` and the waiter wakeup below are what actually
  // hand the result over.
  try {
    const record = rec ?? (job.persistent === true ? registry?.persistentSessions?.get?.(job.sessionId) : undefined);
    if (job.persistent === true && record !== undefined && record !== null) {
      const owns = typeof registry?.stillOwnsTurn === 'function' ? registry.stillOwnsTurn(record, job) : true;
      if (owns) {
        record.lastActiveAt = Date.now();
        if (record.status === 'running') record.status = 'idle';
        if (ABNORMAL_ABORT_REASONS.has(job.stopReason)) {
          // A turn ended by the stall watchdog, the wall-clock watchdog or an
          // approval abort may have left a wedged handle behind. Hand the session
          // to a NEW epoch so no zombie callback can speak for it again, and
          // release the record outright: the next turn must be admitted.
          record.turnEpoch += 1;
          record.activeJob = null;
        }
      }
    }
  } catch { /* persistent session release failure must not strand settlement */ }

  try { registry?.onJobSettled?.(job); } catch { /* offload failure must never block waiter wakeup */ }
  try { registry?.publish?.(); } catch { /* shard writer unavailable */ }
  // A caller blocked in `wait()` must be released by whoever ends the job.
  if (Array.isArray(job.waiters)) {
    for (const wake of job.waiters.splice(0)) {
      try { wake(); } catch { /* one bad waiter must not strand the rest */ }
    }
  }
  return true;
}
