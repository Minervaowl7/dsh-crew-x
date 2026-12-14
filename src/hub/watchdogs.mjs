// @ts-check
// Stall watchdogs, wall-clock turn watchdogs, hard budget aborts, approval
// fast-path handling, bounded handle teardown, and session event folding for
// the dsh-crew hub (Hub realm).
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules.

import { detectWindowsAclFailure } from '../permission-policy.mjs';
import {
  DISPOSE_TIMEOUT_WARNING,
  WRITE_TOOLS,
  disposeHandleBounded,
  extractToolResultInfo,
  pendingWritePath,
  recordModifiedPaths,
  settleJob,
} from './job-guards.mjs';

// How long ONE persistent turn may stay `running` before the hub gives the
// session back. Without this, an agent/tool/worktree that never settles leaves
// `rec.status === 'running'` forever: the idle reaper skips running sessions by
// design, so every later turn on that session would be 409 SESSION_BUSY until
// someone cancelled the job, closed the session, or restarted the hub.
//
// This value is the FALLBACK for a caller that names no budget at all (a direct
// API caller, or an MCP layer too old to send one). The watchdog must never cut
// a legitimate long turn short: the MCP layer's `timeout_seconds` accepts up to
// 7200 s, so `src/server.mjs` derives a `turnTimeoutMs` from it (its own deadline
// plus a margin, i.e. the watchdog always fires AFTER the caller would have given
// up) and sends it on every persistent dispatch. The watchdog exists to reclaim
// a hung turn, not to enforce the caller's deadline.
//
// The fallback therefore covers the LARGEST caller budget the documented API
// allows, plus the same margin rule src/server.mjs uses (max(120 s, 10 %)), so a
// silent caller can never be killed earlier than an explicit 2 h one would be.
// A wedged session still recovers on its own — just not at the cost of a healthy
// long turn. `0` or negative disables the watchdog entirely.
export const MAX_CALLER_TURN_BUDGET_MS = 7_200_000;
export const DEFAULT_PERSISTENT_TURN_TIMEOUT_MS = MAX_CALLER_TURN_BUDGET_MS + Math.max(120_000, MAX_CALLER_TURN_BUDGET_MS / 10);

// Ceiling for a caller-supplied watchdog budget. `setTimeout` stores its delay
// in a 32-bit signed int: anything above 2^31-1 ms OVERFLOWS and fires
// IMMEDIATELY, which would fail a healthy turn instead of waiting for it. 24 h
// is far beyond any real turn and safely inside that range, so a garbage value
// is clamped here rather than detonating the watchdog.
export const MAX_PERSISTENT_TURN_TIMEOUT_MS = 86_400_000;

/**
 * Resolve the watchdog budget from named candidates, in priority order.
 *
 * Only an explicit, numeric 0/negative value DISABLES the watchdog. A value that
 * is present but unusable (a typo in config, a blank string, a NaN from a bad
 * conversion) falls THROUGH to the next candidate instead of silently switching
 * the watchdog off: a hub with a broken setting must still be able to reclaim a
 * wedged session. A finite positive value is clamped to
 * MAX_PERSISTENT_TURN_TIMEOUT_MS.
 *
 * Returns `{ ms, source }`; `ms <= 0` means "disabled".
 */
export function resolveTurnTimeoutMs(candidates) {
  for (const { value, source } of candidates) {
    if (value === undefined || value === null) continue;
    // Only a NUMBER or a NUMERIC STRING can name a budget. Without this guard
    // `Number(false) === 0` and `Number(null) === 0` would read as an explicit
    // "disabled", so a boolean/object typo would silently switch the safety net
    // off — the opposite of what the caller meant.
    if (typeof value !== 'number' && typeof value !== 'string') continue;
    // A blank string means "not configured", not "0 ms".
    if (typeof value === 'string' && value.trim() === '') continue;
    const ms = Number(value);
    if (!Number.isFinite(ms)) continue;
    if (ms <= 0) return { ms, source };
    return { ms: Math.min(ms, MAX_PERSISTENT_TURN_TIMEOUT_MS), source };
  }
  return { ms: DEFAULT_PERSISTENT_TURN_TIMEOUT_MS, source: 'default' };
}

/**
 * Fold one session event into a turn job's counters.
 *
 * Shared by the one-shot and persistent runners so the two views report the
 * same turn/step/tool/token numbers; `markAcl` records a Windows ACL failure
 * for the auto-worktree degradation decision.
 *
 * A `tool/result` can only be an ACL failure when the TOOL FAILED: a successful
 * `read_file`/`grep` legitimately returns file content such as
 * `SetNamedSecurityInfoW(p, SE_FILE_OBJECT, …)`, and treating that as a sandbox
 * failure degraded a perfectly healthy turn into a throwaway worktree. So the
 * event's own error payload is what gets inspected, never the whole event —
 * which would also match the successful result's output text.
 *
 * Bookkeeping only: this never ends a job, never touches a timer and never
 * publishes. Callers decide what an event MEANS for the job's lifecycle.
 */
export function applyJobEvent(job, event, markAcl) {
  switch (event?.type) {
    case 'step/start':
      job.turn = event.data?.turn ?? job.turn;
      job.step = event.data?.step ?? job.step;
      break;
    case 'tool/call': {
      const name = event.data?.name ?? null;
      job.currentTool = name;
      job.lastTool = name;
      job.toolCalls += 1;
      // Remember WHICH path a write tool is touching, keyed by the call so the
      // matching result can accept or discard it. A call whose arguments do not
      // parse is simply not tracked.
      if (name !== null && WRITE_TOOLS.has(name) && job._pendingWriteCalls instanceof Map) {
        const path = pendingWritePath(event.data);
        if (path !== null) job._pendingWriteCalls.set(event.data?.callId ?? null, path);
      }
      break;
    }
    case 'tool/result': {
      const { callId, failed, error, metaPaths } = extractToolResultInfo(event.data);
      if (error !== undefined && error !== null && detectWindowsAclFailure(error)) markAcl();
      let pendingPath = null;
      if (job._pendingWriteCalls instanceof Map && callId !== null) {
        pendingPath = job._pendingWriteCalls.get(callId) ?? null;
        job._pendingWriteCalls.delete(callId);
      } else if (job._pendingWriteCalls instanceof Map && callId === null) {
        pendingPath = job._pendingWriteCalls.get(null) ?? null;
        job._pendingWriteCalls.delete(null);
      }
      // A FAILED write changed nothing, so neither pendingPath nor metaPaths is recorded.
      if (!failed && job._modifiedFilesSet instanceof Set) {
        recordModifiedPaths(job._modifiedFilesSet, { pendingPath, metaPaths, cwd: job.cwd ?? null });
        job.modifiedFiles = [...job._modifiedFilesSet];
      }
      job.currentTool = null;
      break;
    }
    case 'assistant/message': {
      const u = event.data?.usage;
      if (u) {
        job.tokens.input += u.inputTokens ?? 0;
        job.tokens.output += u.outputTokens ?? 0;
        job.tokens.reasoning += u.reasoningTokens ?? u.reasoning_tokens ?? 0;
      }
      const text = (event.data?.message?.content ?? [])
        .filter((c) => c?.type === 'text').map((c) => c.text).join('');
      if (text) job.texts.push(text);
      break;
    }
    case 'turn/end':
      if (detectWindowsAclFailure(event.data?.reason)) markAcl();
      job.stopReason = event.data?.reason?.kind ?? null;
      job.reasonDetail = event.data?.reason;
      break;
  }
}

/**
 * Read one `approval/asked` payload into the job's observable `blockedAction`.
 *
 * This is a SESSION event (it arrives through `session/event`), not a Cordis
 * top-level event. The payload's own field names vary by host version, so each
 * spelling is accepted and the whole record is clipped: a caller must be able
 * to see WHAT is blocked without a runaway payload landing in the status shard.
 */
export function describeBlockedAction(job, event) {
  const d = event?.data ?? {};
  const toolName = d.toolName ?? d.tool ?? job?.currentTool ?? job?.lastTool ?? null;
  const reason = typeof d.reason === 'string' ? d.reason.slice(0, 500) : null;
  return {
    id: d.id ?? null,
    toolName: typeof toolName === 'string' && toolName !== '' ? toolName : null,
    callId: d.callId ?? null,
    reason,
  };
}

/**
 * Dispose one handle under the registry's time budget and RECORD an overrun.
 *
 * Every teardown in the hub funnels through here so the outcome is observable:
 * a dispose that overran does not mean the child process is gone, and a caller
 * that saw a clean `cancelled` job would have no way to know. The flag is
 * written onto the job (when there is one) and published, then returned so the
 * caller can react without re-reading the job.
 */
export async function disposeJobHandle(registry, job, handle, { publish = true } = {}) {
  const { timedOut } = await disposeHandleBounded(handle, registry.disposeTimeoutMs);
  if (timedOut && job !== null && job !== undefined) {
    job.dispose_timed_out = true;
    job.dispose_warning = DISPOSE_TIMEOUT_WARNING;
    if (publish) registry.publish();
  }
  return timedOut;
}

/**
 * (Re)arm the no-event watchdog. A disabled budget, or a job that is already
 * settled, arms nothing — an armed timer on a dead job would fire a second
 * terminal transition.
 */
export function armStallWatchdog(registry, job, rec = null) {
  if (!job) return;
  if (!Number.isFinite(job.stallTimeoutSec) || job.stallTimeoutSec <= 0 || job.settled) return;
  if (job.stallTimer != null) {
    try { clearTimeout(job.stallTimer); } catch {}
    job.stallTimer = null;
  }
  job.stallTimer = setTimeout(() => {
    // A rejected `fireStallWatchdog` must never surface as an unhandled
    // rejection from a timer callback.
    registry.fireStallWatchdog(job, rec).catch((err) => {
      registry.ctx?.logger?.warn?.(`dsh-crew: stall watchdog failed for ${job.id}: ${err?.message ?? err}`);
    });
  }, job.stallTimeoutSec * 1000);
  // Never hold the process (or `node --test`) open for a watchdog.
  job.stallTimer.unref?.();
}

/** Record session activity and restart the no-event budget from now. */
export function touchStallWatchdog(registry, job, rec = null) {
  if (!job) return;
  const now = Date.now();
  job.lastEventMs = now;
  job.lastEventAt = new Date(now).toISOString();
  // A job whose ACL degradation is in flight must not get a FRESH silence
  // budget: the runtime is being cancelled and the next attempt re-arms its
  // own. Re-arming here would count the relocation time against the worker.
  if (job._aclDegrading === true) return;
  if (!job.settled && !job._aborting && job.stallTimeoutSec > 0) registry.armStallWatchdog(job, rec);
}

/** Cancel the no-event watchdog. Idempotent and safe on an already-fired timer. */
export function clearStallWatchdog(job) {
  if (job?.stallTimer != null) {
    try { clearTimeout(job.stallTimer); } catch {}
    job.stallTimer = null;
  }
}

/**
 * The worker went silent: reclaim the job instead of waiting forever.
 *
 * Order matters. `_aborting` is set and both timers are cleared FIRST, so the
 * attempt's own `finally` and any late event see a job that is already being
 * taken down and stand aside. Only then is the handle cancelled (best effort:
 * a wedged runtime may not answer) and disposed under the time budget, and
 * only then does the job settle — a caller released by `settleJob` must never
 * observe a half-torn-down job.
 */
export async function fireStallWatchdog(registry, job, rec = null) {
  if (!job || job.settled || job._aborting) return;
  job._aborting = true;
  registry.clearStallWatchdog(job);
  try { job.handle?.agent?.cancel?.({ kind: 'hook', reason: 'stalled' }); } catch {}
  const handle = job.handle;
  job.handle = null;
  // A persistent turn's runtime lives on the RECORD, not only on the job: if
  // this timeout is the one that owns the handle, the record must forget it
  // too, or every later turn would reuse a disposed runtime.
  if (rec !== null && rec !== undefined && rec.handle === handle) rec.handle = null;
  // The terminal state must be written no matter how the teardown goes: a
  // throwing dispose would otherwise leave the job forever `running` (and its
  // callers blocked in `?wait=`). `_aborting` keeps the attempt's own
  // `finally` out of the way, so this is the only writer.
  let timedOut = false;
  try {
    timedOut = await registry.disposeJobHandle(job, handle, { publish: false });
  } finally {
    settleJob(registry, job, {
      status: 'failed',
      stopReason: 'stalled',
      error: `worker stalled: no session events for ${job.stallTimeoutSec}s (lastTool=${job.lastTool ?? 'none'})`,
      result: job.texts.at(-1) ?? '',
      rec,
    });
    // The handle teardown happened BEFORE the terminal state existed; publish
    // once more so the shard carries `dispose_timed_out` WITH the settled job.
    if (timedOut) registry.publish();
  }
}

/**
 * Stop a job that blew a HARD budget.
 *
 * This is a hard counter, not a heuristic: the caller named a number, the
 * event stream already moved the counter past it, and the job is taken down
 * at once with `stopReason: 'budget_exceeded'`. Nothing here guesses about
 * whether the worker "seemed" unfinished — that is exactly why the two
 * budgets are separate from the stall and wall-clock watchdogs, which answer
 * different questions (silence, and elapsed time).
 *
 * Order matters and mirrors `fireStallWatchdog`: `_aborting` and both timers
 * are cleared FIRST, so the attempt's own `finally`, a late event, and a
 * concurrently firing watchdog all stand aside; the handle is then cancelled
 * best-effort and disposed under the time budget; and only then is the
 * terminal state written. `settleJob` keeps `modifiedFiles`, `tokens`, `step`
 * and `texts` exactly as they stood, because the partial work is the most
 * useful thing a caller can get back from a budget stop.
 */
export async function abortForBudget(registry, job, rec = null, reason = 'budget exceeded') {
  if (!job || job.settled || job._aborting) return;
  job._aborting = true;
  registry.clearStallWatchdog(job);
  try { job.handle?.agent?.cancel?.({ kind: 'hook', reason: 'budget_exceeded' }); } catch {}
  const handle = job.handle;
  job.handle = null;
  // Same rule as the stall/approval paths: a persistent record that this
  // takeover disposes must not keep pointing at the dead runtime.
  if (rec !== null && rec !== undefined && rec.handle === handle) rec.handle = null;
  // `settleJob` runs in `finally`: a teardown that throws must not leave the
  // job `running` (and its `?wait=` callers blocked) forever.
  let timedOut = false;
  try {
    timedOut = await registry.disposeJobHandle(job, handle, { publish: false });
  } finally {
    settleJob(registry, job, {
      status: 'failed',
      stopReason: 'budget_exceeded',
      error: reason,
      result: job.texts.at(-1) ?? '',
      rec,
    });
    // The teardown happened BEFORE the terminal state existed; publish once
    // more so the shard carries `dispose_timed_out` WITH the settled job.
    if (timedOut) registry.publish();
  }
}

/**
 * Decide what an `approval/asked` SESSION event means for the turn.
 *
 * Nobody attends a worker session, so an escalation that waits for a human
 * waits forever — and the wall-clock watchdog would only rescue it much
 * later. Under the default `onApproval: 'abort'` the turn is taken down as
 * soon as the escalation is SEEN; `onApproval: 'wait'` records it and keeps
 * waiting for a caller/human that may still answer.
 *
 * `job.modifiedFiles` and `job.texts` are deliberately preserved: the work
 * done before the escalation is the most useful thing the caller can get back,
 * and it is the whole reason `result` falls back to the last transcript entry.
 *
 * ONE EXCEPTION, and it is narrow on purpose: `permission: 'auto'` exists to
 * keep a task alive when the Windows sandbox cannot grant ACLs. The worker
 * model reacts to that failure by asking for `danger-full-access`, which is
 * exactly the escalation this fail-closed path would otherwise turn into a
 * dead job — killing the temporary-worktree fallback `auto` was created for.
 * So when BOTH the auto-degrade budget is still available AND an ACL failure is
 * on record, the escalation becomes a cancellation of THIS attempt instead of a
 * terminal `approval_required`. `_aclDegrading` tells the runner to relocate the
 * attempt; the job is deliberately NOT settled and `_aborting` stays false, so
 * the runner (not this takeover) owns the transition. Everything else — a
 * non-`auto` permission, an ordinary escalation with no ACL failure, or the
 * retry on the worktree itself (`_allowAutoDegrade === false`) — keeps the
 * fail-closed behaviour unchanged.
 */
export async function handleApprovalAsked(registry, job, event, rec = null) {
  if (!job) return;
  job.blockedAction = describeBlockedAction(job, event);
  if (job.onApproval === 'wait') {
    registry.publish();
    return;
  }
  if (job.settled || job._aborting || job._aclDegrading) return;
  // The ACL-triggered case: evidence from THIS attempt (`aclDetected`, set by
  // applyJobEvent / agent/error) or from the escalation's own payload.
  const aclTriggered = job.aclDetected === true
    || detectWindowsAclFailure([job.error, job.reasonDetail, event?.data?.reason]);
  if (job._allowAutoDegrade === true && aclTriggered) {
    // Cancel only: no `_aborting`, no `settleJob`. The runner sees `_aclDegrading`,
    // wakes from `whenIdle()` (exactly as it already does for every other
    // `agent.cancel()` in this file) and returns `{ aclFailed: true }`, which is
    // what triggers the worktree. The recorded `blockedAction` is cleared there.
    //
    // The no-event watchdog is deliberately left ARMED. `cancel()` is expected
    // to release the pending `whenIdle()`, but if a runtime does not answer it,
    // this must not become a job that waits forever: the silence budget then
    // reclaims the turn as `stalled`, which is the honest outcome.
    job._aclDegrading = true;
    try { job.handle?.agent?.cancel?.({ kind: 'hook', reason: 'windows_acl_degrade' }); } catch {}
    return;
  }
  job._aborting = true;
  registry.clearStallWatchdog(job);
  try { job.handle?.agent?.cancel?.({ kind: 'hook', reason: 'approval_required' }); } catch {}
  const handle = job.handle;
  job.handle = null;
  // Same rule as the stall path: a persistent record whose runtime this
  // takeover disposes must not keep pointing at it.
  if (rec !== null && rec !== undefined && rec.handle === handle) rec.handle = null;
  const blocked = job.blockedAction;
  // `settleJob` runs in `finally`: a teardown that throws must not leave the
  // job `running` with an escalation nobody can answer (fail-closed).
  let timedOut = false;
  try {
    timedOut = await registry.disposeJobHandle(job, handle, { publish: false });
  } finally {
    settleJob(registry, job, {
      status: 'failed',
      stopReason: 'approval_required',
      error: `approval required for ${blocked.toolName ?? 'action'}: ${blocked.reason ?? 'escalation requested'}`,
      result: job.texts.at(-1) ?? '',
      rec,
    });
    if (timedOut) registry.publish();
  }
}

/** Cancel one turn's watchdog timer (idempotent, safe on a fired timer). */
export function clearTurnWatchdog(job) {
  if (job?.watchdogTimer != null) {
    try { clearTimeout(job.watchdogTimer); } catch {}
    job.watchdogTimer = null;
  }
}

/**
 * Does this turn still own its session record?
 *
 * TWO guards, and both must pass. `turnEpoch` is the primary authority: it is
 * monotonic, so a turn that already timed out (or was superseded) can never
 * be mistaken for the current owner — object identity alone would let a
 * settled job's late callback clobber a successor's `running` state and
 * silently release the busy lock. `activeJob` stays as belt-and-braces for the
 * close/cancel paths, which null it out directly.
 */
export function stillOwnsTurn(rec, job) {
  if (rec === null || rec === undefined || job === null || job === undefined) return false;
  if (rec.turnEpoch !== job.turnEpoch) return false;
  return rec.activeJob === job;
}

/**
 * Arm the per-turn watchdog.
 *
 * Without it a turn whose agent never settles leaves the record `running`
 * forever, and the idle reaper deliberately skips running sessions — so every
 * later turn would be SESSION_BUSY with no way back short of a cancel, a close
 * or a hub restart.
 */
export function armTurnWatchdog(registry, rec, job, spec = {}) {
  const { ms, source } = resolveTurnTimeoutMs([
    { value: spec.turnTimeoutMs, source: 'turn' },
    { value: registry.persistentTurnTimeoutMs, source: 'config' },
  ]);
  // Always record the resolved budget, including a disabled one, so the value
  // a caller asked for is observable without waiting for the timer.
  job.watchdogMs = ms;
  job.watchdogSource = source;
  if (!Number.isFinite(ms) || ms <= 0) return;
  job.watchdogTimer = setTimeout(() => registry.fireTurnWatchdog(rec, job, ms), ms);
  // Never hold the process (or `node --test`) open for a watchdog.
  job.watchdogTimer.unref?.();
}

/**
 * The watchdog fired: give the session back.
 *
 * The timed-out `run()` promise may never settle, so the release CANNOT be
 * left to its `finally` — this handler performs it. The agent handle is
 * deliberately NOT disposed: the whole point is to keep the session usable,
 * exactly as the `needs_input` path does.
 */
export function fireTurnWatchdog(registry, rec, job, ms) {
  // A newer turn may already own the record (the hung turn was superseded).
  // Then this timer is a stale no-op — it must not touch anything.
  // A job whose takeover is already in progress (`_aborting`) is likewise
  // skipped: whoever set that flag owns the terminal state and the handle.
  if (!registry.stillOwnsTurn(rec, job) || job.settled || job._aborting) {
    registry.clearTurnWatchdog(job);
    return;
  }
  registry.clearTurnWatchdog(job);
  const minutes = Math.round((ms / 60_000) * 10) / 10;
  try { job.handle?.agent?.cancel?.({ kind: 'timeout', reason: 'persistent-turn-timeout' }); } catch {}
  // The terminal state goes through the same idempotent gate as every other
  // path: this also disarms the no-event watchdog, so a turn reclaimed here
  // can never be taken down a SECOND time by the stall guard (which would
  // dispose the handle this path deliberately keeps).
  settleJob(registry, job, {
    status: 'failed',
    stopReason: 'timeout',
    error: `persistent turn timed out after ${ms} ms (${minutes} min): the worker never settled, so the hub reclaimed the session. The session itself is intact and returned to idle — the next turn on this session_id is accepted; retry the task, or close the session with dsh_session_close if it should be abandoned.`,
    rec,
  });
}
