// @ts-check
// Persistent-session pool, turn runner, Hub-restart recovery, and idle reaper
// for the dsh-crew hub (Hub realm).
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules.

import { randomUUID } from 'node:crypto';
import { isAbsoluteCwd, canonicalCwd } from '../paths.mjs';
import { installWorkerQuestionHandoff } from '../worker-question.mjs';
import {
  resolveWorkerPermission,
  resolveEffectivePreset,
  detectWindowsAclFailure,
  createTempWorktree,
  detectPersistedWorktree,
  writeWorktreeMarker,
} from '../permission-policy.mjs';
import { isKnownTier, resolveTierBinding } from '../tier-binding.mjs';
import {
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
} from './job-guards.mjs';
import {
  HubRequestError,
  createPersistentSessionRecord,
  resolvePersistedSessionPreset,
  snapshotEvents,
  summarizePersistentSession,
  validateSessionTurnBinding,
} from './persistent-sessions.mjs';
import { applyJobEvent } from './watchdogs.mjs';
import {
  nonBlank,
  assertBindingAllowed,
  resolveOffloadInlineMaxChars,
  resolveOffloadInlineLimit,
  resolveDefaultEffort,
  installModelSelection,
  userMessage,
} from './one-shot-runner.mjs';

/** @typedef {import('../types.d.ts').DispatchSpec} DispatchSpec */
/** @typedef {import('../types.d.ts').JobRecord} JobRecord */
/** @typedef {import('../types.d.ts').PersistentSessionRecord} PersistentSessionRecord */

// Persistent-session pool limits. The tombstone table is bounded so a
// long-lived hub cannot grow without limit, while still remembering every
// recently closed id (a closed session must never be revived, not even by the
// Hub-restart resume path).
export const CLOSED_SESSIONS_LIMIT = 1000;
export const DEFAULT_REAPER_INTERVAL_MS = 30_000;
export const DEFAULT_IDLE_TIMEOUT_MINUTES = 30;
export const MAX_IDLE_TIMEOUT_MINUTES = 1440;

/** Minutes for the idle reaper, clamped to the documented 1..1440 range. */
export function clampIdleMinutes(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_IDLE_TIMEOUT_MINUTES;
  return Math.min(MAX_IDLE_TIMEOUT_MINUTES, Math.max(1, Math.round(n)));
}

/** The number of settled turns a persisted session log recorded. */
export function countSettledTurns(session) {
  const events = snapshotEvents(session);
  let turns = 0;
  for (const event of events) if (event?.type === 'turn/end') turns += 1;
  return turns;
}

/** The {provider, model, reasoningEffort} agent options for one record. */
export function agentOptionsFor(rec) {
  const current = rec?.selectionRef?.current ?? {};
  return {
    ...(current.provider === undefined ? {} : { provider: current.provider }),
    ...(current.model === undefined ? {} : { model: current.model }),
    ...(current.reasoningEffort === undefined ? {} : { reasoningEffort: current.reasoningEffort }),
  };
}

/**
 * Turn-event listeners live on the agent for the WHOLE session (it outlives
 * one turn), so they forward into whatever turn is active right now and
 * ignore events once that turn settled. ACL detection is recorded on the turn
 * job, because the degradation decision is per turn.
 */
export function installRecordEventListeners(registry, rec, agentCtx) {
  agentCtx.on('session/event', (_session, event) => {
    const job = rec.activeJob;
    if (job === null || job === undefined || job.status !== 'running') return;
    if (job.settled || job._aborting || job._aclDegrading) return;
    applyJobEvent(job, event, () => { job.aclDetected = true; });
    registry.touchStallWatchdog(job, rec);
    if (!job.settled && !job._aborting) {
      if (job.maxSteps !== null && job.step > job.maxSteps) {
        registry.abortForBudget(job, rec, `max_steps exceeded (${job.step} > ${job.maxSteps})`).catch((err) => {
          registry.ctx?.logger?.warn?.(`dsh-crew: budget abort failed for ${job.id}: ${err?.message ?? err}`);
        });
      } else if (job.maxOutputTokens !== null && job.tokens.output >= job.maxOutputTokens) {
        registry.abortForBudget(job, rec, `max_output_tokens exceeded (${job.tokens.output} >= ${job.maxOutputTokens})`).catch((err) => {
          registry.ctx?.logger?.warn?.(`dsh-crew: budget abort failed for ${job.id}: ${err?.message ?? err}`);
        });
      } else if (event?.type === 'approval/asked') {
        registry.handleApprovalAsked(job, event, rec).catch((err) => {
          registry.ctx?.logger?.warn?.(`dsh-crew: approval abort failed for ${job.id}: ${err?.message ?? err}`);
        });
      }
    }
    registry.publish();
  });
  agentCtx.on('agent/error', (payload) => {
    const job = rec.activeJob;
    if (job === null || job === undefined || job.status !== 'running') return;
    if (job.settled || job._aborting || job._aclDegrading) return;
    const err = payload?.error;
    if (detectWindowsAclFailure(err)) job.aclDetected = true;
    if (job.status !== 'needs_input') job.error = err?.message ?? String(err);
  });
}

/** Open a fresh runtime for a record (first turn, recovery, or re-created after degradation). */
export async function openAgentHandle(registry, rec, { attemptCwd, attemptSessionId, presetId, turnJob }) {
  const handle = await registry.ctx.agents.create({
    sessionId: attemptSessionId,
    meta: { cwd: attemptCwd, ...(presetId === undefined ? {} : { agentPreset: presetId }) },
    agentOptions: registry.agentOptionsFor(rec),
    setup: async (agentCtx) => {
      installModelSelection(agentCtx, rec.selectionRef);
      const presets = registry.ctx.get('agentPresets');
      if (presets !== undefined) await presets.mount(agentCtx, presetId);
      const job = () => rec.activeJob;
      installWorkerQuestionHandoff(agentCtx, job, () => registry.publish());
      registry.installRecordEventListeners(rec, agentCtx);
    },
  });
  rec.handle = handle;
  turnJob.handle = handle;
  return handle;
}

/**
 * Run exactly ONE turn on the record's runtime.
 *
 * `reuseHandle` is false only when this turn must build a runtime (first
 * turn, post-restart recovery, or the retry after an ACL degradation).
 * Returns `{ aclFailed }` instead of throwing when the turn hit a Windows ACL
 * failure in `auto` mode and may still be retried elsewhere.
 */
export async function runPersistentAttempt(registry, rec, job, {
  attemptCwd, attemptSessionId, presetId, perm, allowDegrade, reuseHandle, task,
}) {
  let handle = reuseHandle ? rec.handle : null;
  job.aclDetected = false;
  job._allowAutoDegrade = Boolean(allowDegrade && perm.permission === 'auto');
  job._aclDegrading = false;
  try {
    if (handle === null) {
      handle = await registry.openAgentHandle(rec, { attemptCwd, attemptSessionId, presetId, turnJob: job });
    } else {
      job.handle = handle;
    }
    // The runtime can have been closed/cancelled WHILE create()/resume() was
    // awaiting. Nothing else will dispose THIS handle (close saw no handle
    // when it ran), so release it here instead of leaking the process.
    if (
      rec.status === 'closed' || !registry.stillOwnsTurn(rec, job) || job.settled || job._aborting
      || job.status === 'needs_input' || job.status === 'cancelled'
    ) {
      if (rec.handle === handle) rec.handle = null;
      job.handle = null;
      await registry.disposeJobHandle(job, handle);
      return { aclFailed: false };
    }
    try {
      const wsRegistry = registry.ctx.get('workspaceRegistry');
      if (wsRegistry !== undefined) {
        const ws = (await wsRegistry.resolveByPath(attemptCwd)) ?? (await wsRegistry.create(attemptCwd));
        await ws.attachSession(attemptSessionId);
      }
    } catch (err) {
      registry.ctx.logger?.warn?.(`dsh-crew: workspace attach failed for ${attemptCwd}: ${err?.message ?? err}`);
    }
    await handle.agent.whenIdle();
    if (typeof handle?.agent?.session?.append !== 'function') {
      throw new Error('agent session does not support sandbox/mode append');
    }
    const selected = rec.selectionRef?.current;
    const agentModel = handle?.agent?.model;
    if (typeof agentModel?.select === 'function' && selected?.provider && selected?.model) {
      const current = typeof agentModel.current === 'function' ? agentModel.current() : undefined;
      const matchesCurrent = current !== undefined
        && current.provider === selected.provider
        && current.model === selected.model
        && current.reasoningEffort === selected.reasoningEffort;
      if (!matchesCurrent) {
        await agentModel.select({
          provider: selected.provider,
          model: selected.model,
          ...(selected.reasoningEffort === undefined ? {} : { reasoningEffort: selected.reasoningEffort }),
        });
      }
    }
    await handle.agent.session.append('sandbox/mode', { mode: perm.effective_sandbox_mode });
    if (rec.status === 'closed') return { aclFailed: false };
    job.permission = perm.permission;
    job.effective_sandbox_mode = perm.effective_sandbox_mode;
    handle.agent.followup(userMessage(task));
    await handle.agent.whenIdle();
    if (!registry.stillOwnsTurn(rec, job) || job.settled || job._aborting) return { aclFailed: false };
    if (
      !job.settled && !job._aborting && job.status !== 'cancelled' && registry.stillOwnsTurn(rec, job)
      && job._aclDegrading === true && allowDegrade && perm.permission === 'auto'
    ) {
      job._aclDegrading = false;
      job._allowAutoDegrade = false;
      job.blockedAction = null;
      if (rec.handle === handle) rec.handle = null;
      job.handle = null;
      await registry.disposeJobHandle(job, handle);
      return { aclFailed: true };
    }
    if (job.status !== 'needs_input' && job.status !== 'cancelled') {
      job.result = job.texts.at(-1) ?? '';
      job.status = job.stopReason === 'completed' ? 'done' : 'failed';
    }
    if (job.status === 'failed' && !job.error) job.error = `turn ended: ${job.stopReason ?? 'unknown'}`;
    await registry.ctx.sessions.flush(handle.agent.session);
  } catch (err) {
    if (detectWindowsAclFailure(err)) job.aclDetected = true;
    const isAcl = job._aclDegrading === true
      || job.aclDetected === true
      || detectWindowsAclFailure([job.error, job.reasonDetail, err]);
    if (job.settled || job._aborting || job.status === 'cancelled') return { aclFailed: false };
    if (registry.stillOwnsTurn(rec, job) && allowDegrade && perm.permission === 'auto' && isAcl) {
      job._aclDegrading = false;
      job._allowAutoDegrade = false;
      job.blockedAction = null;
      if (rec.handle === handle) rec.handle = null;
      job.handle = null;
      await registry.disposeJobHandle(job, handle);
      return { aclFailed: true };
    }
    if (!reuseHandle) {
      if (rec.handle === handle) rec.handle = null;
      job.handle = null;
      await registry.disposeJobHandle(job, handle);
    }
    throw err;
  }

  const isAcl = job._aclDegrading === true
    || job.aclDetected === true
    || detectWindowsAclFailure([job.error, job.reasonDetail]);
  if (
    !job.settled && !job._aborting && job.status !== 'cancelled' && registry.stillOwnsTurn(rec, job)
    && (job._aclDegrading === true || job.status === 'failed')
    && allowDegrade && perm.permission === 'auto' && isAcl
  ) {
    job._aclDegrading = false;
    job._allowAutoDegrade = false;
    job.blockedAction = null;
    if (rec.handle === handle) rec.handle = null;
    job.handle = null;
    await registry.disposeJobHandle(job, handle);
    return { aclFailed: true };
  }
  return { aclFailed: false };
}

/**
 * Create a turn job on a record and start running it.
 *
 * Dynamic switching happens here, before the turn runs: tier/effort move the
 * record's `selectionRef.current` and the sandbox mode is re-appended by the
 * attempt itself.
 *
 * @param {any} registry
 * @param {PersistentSessionRecord} rec
 * @param {DispatchSpec} spec
 * @returns {JobRecord}
 */
export function startPersistentTurn(registry, rec, spec) {
  const cfg = registry.getConfig?.() ?? {};
  if (spec.tier !== undefined && nonBlank(spec.tier) === null) {
    throw new HubRequestError(`tier must be a non-empty string (got ${JSON.stringify(spec.tier)})`, { status: 400, code: 'INVALID_TIER' });
  }
  const tier = nonBlank(spec.tier) ?? rec.tier ?? 'flash';
  if (!isKnownTier(tier, cfg)) {
    throw new HubRequestError(`unknown tier ${JSON.stringify(tier)}`, { status: 400, code: 'INVALID_TIER' });
  }
  const bound = resolveTierBinding(tier, cfg);
  const provider = nonBlank(spec.provider) ?? bound.provider;
  const model = nonBlank(spec.model) ?? bound.model;
  // Issue #1, before `rec` is mutated or any runtime is touched.
  assertBindingAllowed({ provider, model }, cfg);
  const effort = resolveDefaultEffort(spec.effort, cfg, rec.selectionRef?.current?.reasoningEffort);
  const perm = resolveWorkerPermission({
    permission: nonBlank(spec.permission) ?? rec.permission,
    allowConcurrentCwd: Boolean(spec.allowConcurrentCwd ?? spec.allow_concurrent_cwd),
    maxPermission: spec.maxPermission ?? spec.max_permission,
  });
  const task = typeof spec.task === 'string' ? spec.task : '';
  if (task.trim() === '') throw new HubRequestError('task is required', { status: 400, code: 'INVALID_PERSISTENT_ARGS' });
  const source = nonBlank(spec.source) ?? 'api';

  rec.selectionRef.current = {
    provider,
    model,
    ...(effort === undefined ? {} : { reasoningEffort: effort }),
  };
  rec.selectionRef.assembled = undefined;
  rec.tier = tier;
  rec.model = model;
  rec.provider = provider;
  rec.permission = perm.permission;
  rec.turns += 1;
  rec.lastActiveAt = Date.now();
  rec.turnEpoch += 1;
  const turnEpoch = rec.turnEpoch;

  const resolvedStallTimeoutSec = resolveStallTimeoutSec([
    { value: spec.stall_timeout_sec },
    { value: spec.stallTimeoutSec },
    { value: rec.stallTimeoutSec },
    { value: cfg.stall_timeout_sec },
    { value: registry.stallTimeoutSec },
  ]);
  const resolvedOnApproval = resolveOnApproval([
    { value: spec.on_approval },
    { value: spec.onApproval },
    { value: cfg.on_approval },
  ]);
  // Explicit (including `null` = unlimited) wins over the config cap.
  const resolvedMaxSteps = (spec.max_steps !== undefined || spec.maxSteps !== undefined)
    ? resolveOptionalCount([{ value: spec.max_steps }, { value: spec.maxSteps }])
    : resolveOptionalCount([{ value: cfg.max_steps }]);
  const resolvedMaxOutputTokens = (spec.max_output_tokens !== undefined || spec.maxOutputTokens !== undefined)
    ? resolveOptionalCount([{ value: spec.max_output_tokens }, { value: spec.maxOutputTokens }])
    : resolveOptionalCount([{ value: cfg.max_output_tokens }]);

  /** @type {JobRecord} */
  const job = {
    id: `hub-${registry.nextId++}-${Date.now().toString(36)}`,
    sessionId: rec.sessionId, persistent: true, turnIndex: rec.turns,
    turnEpoch,
    tier, model, provider, effort, task, source, cwd: rec.cwd,
    permission: perm.permission,
    effective_sandbox_mode: perm.effective_sandbox_mode,
    preset: rec.preset ?? null,
    ...(perm.permission_warning ? { permission_warning: perm.permission_warning } : {}),
    worktree_path: rec.worktreePath ?? null,
    isolation: rec.isolation ?? null,
    degraded_from: rec.degradedFrom ?? null,
    status: 'running', turn: 0, step: 0, currentTool: null, toolCalls: 0, aclDetected: false,
    _allowAutoDegrade: false,
    _aclDegrading: false,
    tokens: { input: 0, output: 0, reasoning: 0 },
    startedAt: new Date().toISOString(), endedAt: null,
    result: null, error: null, stopReason: null, handle: rec.handle, waiters: [], texts: [],
    watchdogTimer: null,
    settled: false,
    _aborting: false,
    dispose_timed_out: false,
    dispose_warning: null,
    lastEventAt: null,
    lastEventMs: Date.now(),
    lastTool: null,
    blockedAction: null,
    modifiedFiles: [],
    _modifiedFilesSet: new Set(),
    _pendingWriteCalls: new Map(),
    stallTimer: null,
    stallTimeoutSec: resolvedStallTimeoutSec,
    onApproval: resolvedOnApproval,
    maxSteps: resolvedMaxSteps,
    maxOutputTokens: resolvedMaxOutputTokens,
    report_dir: nonBlank(spec.report_dir),
    inline_max_chars: resolveOffloadInlineMaxChars(spec.inline_max_chars, spec.inlineMaxChars),
    inline_limit: resolveOffloadInlineLimit(spec.inline_limit, spec.inlineLimit),
    _disposers: [],
  };
  registry.jobs.set(job.id, job);
  rec.activeJob = job;
  registry.armTurnWatchdog(rec, job, spec);
  registry.armStallWatchdog(job, rec);

  const worktreeFn = spec.createWorktree ?? registry.createWorktree ?? createTempWorktree;

  const run = async () => {
    const first = await registry.runPersistentAttempt(rec, job, {
      attemptCwd: rec.effectiveCwd,
      attemptSessionId: rec.dshSessionId,
      presetId: rec.preset ?? undefined,
      perm,
      allowDegrade: perm.permission === 'auto' && rec.isolation !== 'git-worktree',
      reuseHandle: rec.handle !== null,
      task,
    });
    if (!first.aclFailed || job.settled || job._aborting || job.status === 'cancelled' || rec.isolation === 'git-worktree') return;

    const firstAclError = job.error;
    if (!rec.worktreePath) {
      let wt;
      try {
        wt = await worktreeFn({ cwd: rec.cwd, jobId: rec.sessionId });
      } catch (wtErr) {
        job.status = 'failed';
        job.error = firstAclError ? `${firstAclError}; ${wtErr?.message ?? wtErr}` : (wtErr?.message ?? String(wtErr));
        return;
      }
      const worktreeCwd = wt?.cwd ?? wt?.worktreePath;
      if (!worktreeCwd) {
        job.status = 'failed';
        job.error = 'auto worktree fallback failed: missing worktree cwd';
        return;
      }
      rec.worktreePath = wt.worktreePath;
      rec.effectiveCwd = worktreeCwd;
    }
    rec.isolation = 'git-worktree';
    rec.degradedFrom = perm.effective_sandbox_mode;
    rec.dshSessionId = `${rec.sessionId}-wt`;
    writeWorktreeMarker({
      worktreePath: rec.worktreePath,
      facts: {
        sessionId: rec.sessionId,
        dshSessionId: rec.dshSessionId,
        worktreePath: rec.worktreePath,
        effectiveCwd: rec.effectiveCwd,
        cwd: rec.cwd,
        isolation: rec.isolation,
        degradedFrom: rec.degradedFrom,
      },
    });
    if (rec.handle !== null) {
      const staleHandle = rec.handle;
      rec.handle = null;
      await registry.disposeJobHandle(job, staleHandle);
    }
    if (job.settled || job._aborting || job.status === 'cancelled') return;
    job.worktree_path = rec.worktreePath;
    job.isolation = rec.isolation;
    job.degraded_from = rec.degradedFrom;
    job.status = 'running';
    job.turn = 0;
    job.step = 0;
    job.toolCalls = 0;
    job.tokens = { input: 0, output: 0, reasoning: 0 };
    job.error = null;
    job.result = null;
    job.stopReason = null;
    job.reasonDetail = undefined;
    job.currentTool = null;
    job.lastTool = null;
    job.blockedAction = null;
    job.aclDetected = false;
    job._aclDegrading = false;
    job._allowAutoDegrade = false;
    job._pendingWriteCalls.clear();
    job.texts = [];
    registry.armStallWatchdog(job, rec);
    registry.publish();
    await registry.runPersistentAttempt(rec, job, {
      attemptCwd: rec.effectiveCwd,
      attemptSessionId: rec.dshSessionId,
      presetId: rec.preset ?? undefined,
      perm,
      allowDegrade: false,
      reuseHandle: false,
      task,
    });
  };

  job.promise = run()
    .catch((err) => {
      if (job.settled || job._aborting) return;
      if (registry.stillOwnsTurn(rec, job) && job.status === 'running') job.status = 'failed';
      job.error = job.error ?? (err?.message ?? String(err));
    })
    .finally(() => {
      registry.clearTurnWatchdog(job);
      registry.clearStallWatchdog(job);
      if (job._aborting) return;
      settleJob(registry, job, {
        status: job.status === 'running' ? 'failed' : job.status,
        error: job.error ?? undefined,
        result: job.status === 'needs_input' ? job.result : (job.texts.at(-1) ?? ''),
        rec,
      });
    });
  return job;
}

/**
 * Open a NEW persistent session and run its first turn.
 *
 * @param {any} registry
 * @param {DispatchSpec} [spec]
 * @returns {Promise<JobRecord>}
 */
export async function spawnPersistentSession(registry, spec = {}) {
  const cfg = registry.getConfig?.() ?? {};
  if (spec.tier !== undefined && nonBlank(spec.tier) === null) {
    throw new HubRequestError(`tier must be a non-empty string (got ${JSON.stringify(spec.tier)})`, { status: 400, code: 'INVALID_TIER' });
  }
  const tier = nonBlank(spec.tier) ?? 'flash';
  if (!isKnownTier(tier, cfg)) {
    throw new HubRequestError(`unknown tier ${JSON.stringify(tier)}`, { status: 400, code: 'INVALID_TIER' });
  }
  const effort = resolveDefaultEffort(spec.effort, cfg);
  const perm = resolveWorkerPermission({
    permission: spec.permission,
    allowConcurrentCwd: Boolean(spec.allowConcurrentCwd ?? spec.allow_concurrent_cwd),
    maxPermission: spec.maxPermission ?? spec.max_permission,
  });
  if (!isAbsoluteCwd(spec.cwd)) throw new Error('cwd must be an absolute path');
  const cwdPath = canonicalCwd(spec.cwd);
  const bound = resolveTierBinding(tier, cfg);
  const provider = nonBlank(spec.provider) ?? bound.provider;
  const model = nonBlank(spec.model) ?? bound.model;
  assertBindingAllowed({ provider, model }, cfg);
  await registry.ctx.get('loader')?.await();
  const presets = registry.ctx.get('agentPresets');
  const wanted = resolveEffectivePreset({ preset: spec.preset, tier, config: cfg });
  const presetId = presets === undefined
    ? undefined
    : (await presets.resolve(!wanted || wanted === 'default' ? undefined : wanted)).id;
  const effectivePreset = presetId ?? wanted;
  const sessionId = `session-${randomUUID()}`;
  const rec = createPersistentSessionRecord({
    sessionId,
    cwd: cwdPath,
    preset: effectivePreset,
    tier,
    model,
    provider,
    selection: { provider, model, reasoningEffort: effort },
  });
  rec.permission = perm.permission;
  registry.persistentSessions.set(sessionId, rec);
  rec.status = 'running';
  try {
    return await registry.startPersistentTurn(rec, { ...spec, tier, effort, provider, model, permission: perm.permission });
  } catch (err) {
    if (rec.activeJob === null) registry.persistentSessions.delete(sessionId);
    if (rec.status === 'running' && rec.activeJob === null) rec.status = 'idle';
    throw err;
  }
}

/** Canonicalize a caller's preset name against the host's preset service. */
export async function canonicalPresetId(registry, value) {
  const wanted = nonBlank(value);
  if (wanted === null) return null;
  const presets = registry.ctx.get('agentPresets');
  if (presets === undefined || typeof presets.resolve !== 'function') return wanted;
  try {
    const resolved = await presets.resolve(wanted === 'default' ? undefined : wanted);
    return nonBlank(resolved?.id) ?? wanted;
  } catch (err) {
    registry.ctx.logger?.warn?.(`dsh-crew: preset ${JSON.stringify(wanted)} could not be resolved: ${err?.message ?? err}`);
    return wanted;
  }
}

/**
 * Append one turn to an existing persistent session.
 *
 * @param {any} registry
 * @param {DispatchSpec} [spec]
 * @returns {Promise<JobRecord>}
 */
export async function spawnPersistentTurn(registry, spec = {}) {
  registry.notifyActivity();
  const sessionId = nonBlank(spec.sessionId);
  if (sessionId === null) {
    throw new HubRequestError('session_id is required', { status: 400, code: 'INVALID_PERSISTENT_ARGS' });
  }
  const rec = registry.persistentSessions.get(sessionId) ?? await registry.recoverPersistentSession(sessionId, spec);
  if (rec.status === 'running') {
    throw new HubRequestError('session is busy', { status: 409, code: 'SESSION_BUSY' });
  }
  if (rec.status === 'closed') {
    throw new HubRequestError('session is closed', { status: 409, code: 'SESSION_CLOSED' });
  }
  // A settled turn leaves its job in `activeJob`; this record is admitted as
  // idle, so that pointer is stale. Drop it with the lock so the `activeJob ===
  // null` rollback test below means "no job has taken this claim over yet".
  if (rec.activeJob !== null && rec.activeJob !== undefined) rec.activeJob = null;
  // Take the busy lock SYNCHRONOUSLY, before the first await: a second turn
  // arriving while the preset service resolves must see `running`, not queue
  // up and start a concurrent turn on the same runtime.
  rec.status = 'running';
  try {
    if (spec.cwd !== undefined && !isAbsoluteCwd(spec.cwd)) {
      throw new HubRequestError('cwd must be an absolute path', { status: 400, code: 'INVALID_CWD' });
    }
    const explicitPreset = await registry.canonicalPresetId(spec.preset);
    if (rec.status === 'closed' || registry.closedSessions.has(sessionId)) {
      throw new HubRequestError('session is closed', { status: 409, code: 'SESSION_CLOSED' });
    }
    validateSessionTurnBinding({
      expectedCwd: rec.cwd,
      actualCwd: spec.cwd,
      expectedPreset: rec.preset,
      explicitPreset,
    });
    return await registry.startPersistentTurn(rec, spec);
  } catch (err) {
    // Only release OUR lock. A concurrent closePersistentSession sets the
    // record to 'closed' while we were awaiting; rolling that back to 'idle'
    // would let the dead session be revived/admitted.
    if (rec.status === 'running' && rec.activeJob === null) rec.status = 'idle';
    throw err;
  }
}

/**
 * Resume one persisted session after a Hub restart, or fail with SESSION_RESUME_FAILED.
 *
 * @param {any} registry
 * @param {string} sessionId
 * @param {DispatchSpec} [spec]
 * @returns {Promise<PersistentSessionRecord>}
 */
export async function recoverPersistentSession(registry, sessionId, spec = {}) {
  if (registry.closedSessions.has(sessionId)) {
    throw new HubRequestError('session is closed', { status: 409, code: 'SESSION_CLOSED' });
  }
  const inFlight = registry.resumeInFlight.get(sessionId);
  if (inFlight !== undefined) return inFlight;
  const resume = registry.recoverPersistentSessionOnce(sessionId, spec)
    .finally(() => {
      if (registry.resumeInFlight.get(sessionId) === resume) registry.resumeInFlight.delete(sessionId);
    });
  registry.resumeInFlight.set(sessionId, resume);
  return resume;
}

/**
 * @param {any} registry
 * @param {string} sessionId
 * @param {DispatchSpec} [spec]
 * @returns {Promise<PersistentSessionRecord>}
 */
export async function recoverPersistentSessionOnce(registry, sessionId, spec = {}) {
  const fail = (detail) => new HubRequestError(
    `cannot resume persistent session ${sessionId}: ${detail}`,
    { status: 409, code: 'SESSION_RESUME_FAILED' },
  );
  if (typeof registry.ctx?.agents?.resume !== 'function') throw fail('this hub has no agent resume support');
  if (!isAbsoluteCwd(spec.cwd)) throw fail('cwd must be an absolute path to resume a session');
  const cwdPath = canonicalCwd(spec.cwd);
  const cfg = registry.getConfig?.() ?? {};
  if (spec.tier !== undefined && nonBlank(spec.tier) === null) {
    throw new HubRequestError(`tier must be a non-empty string (got ${JSON.stringify(spec.tier)})`, { status: 400, code: 'INVALID_TIER' });
  }
  const tier = nonBlank(spec.tier) ?? nonBlank(cfg.default_tier) ?? 'flash';
  if (!isKnownTier(tier, cfg)) {
    throw new HubRequestError(`unknown tier ${JSON.stringify(tier)}`, { status: 400, code: 'INVALID_TIER' });
  }
  const effort = resolveDefaultEffort(spec.effort, cfg);
  const bound = resolveTierBinding(tier, cfg);
  const provider = nonBlank(spec.provider) ?? bound.provider;
  const model = nonBlank(spec.model) ?? bound.model;
  assertBindingAllowed({ provider, model }, cfg);
  const rec = createPersistentSessionRecord({
    sessionId,
    cwd: cwdPath,
    preset: nonBlank(spec.preset),
    tier,
    model,
    provider,
    selection: { provider, model, reasoningEffort: effort },
  });
  rec.permission = resolveWorkerPermission({
    permission: spec.permission,
    allowConcurrentCwd: Boolean(spec.allowConcurrentCwd ?? spec.allow_concurrent_cwd),
    maxPermission: spec.maxPermission ?? spec.max_permission,
  }).permission;

  const persistedWorktree = detectPersistedWorktree({
    sessionId,
    baseDir: spec.worktreeBaseDir ?? registry.worktreeBaseDir,
  });
  if (persistedWorktree !== null) {
    rec.worktreePath = persistedWorktree.worktreePath;
    rec.effectiveCwd = persistedWorktree.cwd;
    rec.isolation = nonBlank(persistedWorktree.facts?.isolation) ?? 'git-worktree';
    rec.degradedFrom = nonBlank(persistedWorktree.facts?.degradedFrom) ?? 'workspace-write';
    rec.dshSessionId = `${sessionId}-wt`;
    const lockedCwd = nonBlank(persistedWorktree.facts?.cwd);
    if (lockedCwd !== null) {
      try {
        validateSessionTurnBinding({ expectedCwd: lockedCwd, actualCwd: cwdPath });
      } catch (err) {
        throw fail(err?.message ?? String(err));
      }
      rec.cwd = canonicalCwd(lockedCwd) ?? lockedCwd;
    }
    registry.ctx.logger?.info?.(
      `dsh-crew: resuming degraded persistent session ${sessionId} on its worktree ${persistedWorktree.worktreePath}`,
    );
  }
  const resumeCwd = persistedWorktree === null ? cwdPath : canonicalCwd(persistedWorktree.cwd) ?? cwdPath;

  let handle;
  try {
    handle = await registry.ctx.agents.resume({
      resumeSessionId: rec.dshSessionId,
      agentOptions: registry.agentOptionsFor(rec),
      setup: async (agentCtx, agent) => {
        // DSH 0.3 passes `(agent.ctx, agent)` where `agentCtx` is a strict Cordis
        // Context Proxy that throws if `.agent` is read directly without inject.
        // Prefer the explicit `agent` arg, then Cordis `agentCtx.get('agent')`,
        // falling back to `.agent` only on legacy plain mocks without `.get()`.
        const session = agent?.session
          ?? (typeof agentCtx?.get === 'function' ? agentCtx.get('agent')?.session : agentCtx?.agent?.session);
        try {
          validateSessionTurnBinding({
            expectedCwd: session?.header?.cwd,
            actualCwd: resumeCwd,
            expectedPreset: resolvePersistedSessionPreset(session),
            explicitPreset: await registry.canonicalPresetId(spec.preset),
          });
        } catch (err) {
          throw fail(err?.message ?? String(err));
        }
        installModelSelection(agentCtx, rec.selectionRef);
        const presets = registry.ctx.get('agentPresets');
        const persistedPreset = resolvePersistedSessionPreset(session) ?? rec.preset ?? undefined;
        if (persistedPreset !== undefined && persistedPreset !== null) rec.preset = persistedPreset;
        if (presets !== undefined && persistedPreset !== undefined && persistedPreset !== null) {
          await presets.mount(agentCtx, persistedPreset);
        }
        const jobOrGetter = () => rec.activeJob;
        installWorkerQuestionHandoff(agentCtx, jobOrGetter, () => registry.publish());
        registry.installRecordEventListeners(rec, agentCtx);
      },
    });
  } catch (err) {
    if (err instanceof HubRequestError && err.code === 'SESSION_RESUME_FAILED') throw err;
    throw fail(err?.message ?? String(err));
  }
  if (registry.closedSessions.has(sessionId)) {
    await registry.disposeJobHandle(null, handle);
    registry.publish();
    throw new HubRequestError('session is closed', { status: 409, code: 'SESSION_CLOSED' });
  }
  rec.handle = handle;
  rec.turns = countSettledTurns(handle?.agent?.session);
  rec.preset = resolvePersistedSessionPreset(handle?.agent?.session) ?? rec.preset ?? null;
  rec.lastActiveAt = Date.now();
  if (persistedWorktree !== null) rec.recoveredDegradation = true;
  registry.persistentSessions.set(sessionId, rec);
  return rec;
}

/** Remember a closed id so no later turn (or restart recovery) revives it. */
export function rememberClosedSession(registry, sessionId, reason) {
  registry.closedSessions.set(sessionId, { closedAt: Date.now(), reason: reason ?? null });
  while (registry.closedSessions.size > CLOSED_SESSIONS_LIMIT) {
    const oldest = registry.closedSessions.keys().next();
    if (oldest.done) break;
    registry.closedSessions.delete(oldest.value);
  }
}

/**
 * Destroy one persistent session. The map mutation and the tombstone happen
 * synchronously (so `reapIdleSessions` can be driven from a test); only the
 * runtime teardown is awaited.
 *
 * @param {any} registry
 * @param {string} sessionId
 * @param {{ reason?: string }} [options]
 */
export async function closePersistentSession(registry, sessionId, { reason } = {}) {
  const rec = registry.persistentSessions.get(sessionId);
  let handle = null;
  if (rec !== undefined) {
    rec.status = 'closed';
    rec.lastActiveAt = Date.now();
    handle = rec.handle;
    rec.handle = null;
    const active = rec.activeJob;
    rec.activeJob = null;
    if (active !== null && active !== undefined) {
      registry.clearTurnWatchdog(active);
      registry.clearStallWatchdog(active);
      if (!active.settled && (active.status === 'running' || active.status === 'needs_input')) {
        if (!active._aborting) {
          try { active.handle?.agent?.cancel?.({ kind: 'user' }); } catch {}
        }
        settleJob(registry, active, { status: 'cancelled', stopReason: 'cancelled', error: 'session closed', rec });
      } else if (!active.settled) {
        settleJob(registry, active, { status: active.status, rec });
      }
    }
    registry.persistentSessions.delete(sessionId);
  }
  registry.rememberClosedSession(sessionId, reason);
  if (handle !== null) await registry.disposeJobHandle(null, handle);
  registry.publish();
  return { session_id: sessionId, closed: true };
}

export function listPersistentSessions(registry) {
  return [...registry.persistentSessions.values()].map((rec) => summarizePersistentSession(rec));
}

/**
 * Close sessions idle past the configured timeout. Never touches a running
 * session, and an explicit `false` in the panel disables reaping entirely.
 */
export function reapIdleSessions(registry, now = Date.now()) {
  const cfg = registry.getConfig?.() ?? {};
  if (cfg?.persistent_session_idle_timeout_enabled === false) return [];
  const minutes = clampIdleMinutes(cfg?.persistent_session_idle_timeout_minutes);
  const timeoutMs = minutes * 60_000;
  const closed = [];
  for (const rec of [...registry.persistentSessions.values()]) {
    if (rec.status === 'running') continue;
    const idleSince = typeof rec.lastActiveAt === 'number' ? rec.lastActiveAt : now;
    if (now - idleSince < timeoutMs) continue;
    closed.push(rec.sessionId);
    registry.closePersistentSession(rec.sessionId, { reason: 'idle-timeout' }).catch((err) => {
      registry.ctx?.logger?.warn?.(`dsh-crew: idle session close failed: ${err?.message ?? err}`);
    });
  }
  return closed;
}
