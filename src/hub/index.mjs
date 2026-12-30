// @ts-check
// DSH host plugin: workers-hub (thin facade & state coordinator).
// Runs DeepSeek workers as first-class in-host agent sessions (visible in the
// Web UI session list), exposes a loopback jobs API for the CC/Codex MCP shim,
// and serves the one-click installer endpoints for the settings page.
//
// REALM RULE (absolute): no static imports of @deepseek-ai/* or any third-party
// npm package anywhere in src/hub/**. Only Node built-ins and sibling relative
// modules are imported here.

import { existsSync } from 'node:fs';
import { isAbsoluteCwd } from '../paths.mjs';
import { readGlobalConfig } from '../config-store.mjs';
import { createShardWriter } from '../status-shard.mjs';
import {
  normalizeLoopbackHubUrl,
  writeHubDiscovery,
  writeManagedHubDiscovery,
  removeHubDiscoveryIfOwned,
  removeManagedHubDiscoveryIfOwned,
  extractWebServerUrl,
  extractRequestLoopbackUrl,
} from '../hub-discovery.mjs';
import { parseWorkerSummary } from '../summary-parser.mjs';
import {
  buildReportIndex,
  formatReportMarkdown,
  writeReportWithFallback,
} from '../result-offload.mjs';
import {
  DEFAULT_DISPOSE_TIMEOUT_MS,
  DEFAULT_MAX_CONSECUTIVE_APPROVAL_DENIALS,
  DEFAULT_STALL_TIMEOUT_SEC,
  DISPOSE_TIMEOUT_WARNING,
  MAX_DENIED_APPROVALS,
  MAX_STALL_TIMEOUT_SEC,
  WRITE_TOOLS,
  disposeHandleBounded,
  dshApprovalPolicyFor,
  isJobLive,
  isTurnLive,
  pendingWritePath,
  resetJobForAclDegrade,
  resolveMaxApprovalDenials,
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
} from './job-guards.mjs';
import {
  createManagedHubLifecycle,
  isManagedHubEnv,
  readManagedIdleShutdownSec,
} from './managed-lifecycle.mjs';
import {
  isLoopbackRequest,
  parseWaitSeconds,
  seedLangFromHost,
} from './http-helpers.mjs';
import {
  disposeJobHandle as disposeJobHandleImpl,
  armStallWatchdog as armStallWatchdogImpl,
  touchStallWatchdog as touchStallWatchdogImpl,
  clearStallWatchdog as clearStallWatchdogImpl,
  fireStallWatchdog as fireStallWatchdogImpl,
  abortForBudget as abortForBudgetImpl,
  abortForApprovalDenialLoop as abortForApprovalDenialLoopImpl,
  handleApprovalAsked as handleApprovalAskedImpl,
  clearTurnWatchdog as clearTurnWatchdogImpl,
  stillOwnsTurn as stillOwnsTurnImpl,
  armTurnWatchdog as armTurnWatchdogImpl,
  fireTurnWatchdog as fireTurnWatchdogImpl,
} from './watchdogs.mjs';
import {
  READONLY_DENY_GUIDANCE_SECTION,
  STEP_BUDGET_FINAL_SECTION,
  installWorkerPromptGuidance,
  nonBlank,
  resolveDefaultEffort,
  unattendedQuestion,
  spawnOneShot as spawnOneShotImpl,
  spawnBatch as spawnBatchImpl,
} from './one-shot-runner.mjs';
import {
  DEFAULT_REAPER_INTERVAL_MS,
  agentOptionsFor as agentOptionsForImpl,
  defaultClosedSessionsFile,
  installRecordEventListeners as installRecordEventListenersImpl,
  loadClosedSessions,
  openAgentHandle as openAgentHandleImpl,
  runPersistentAttempt as runPersistentAttemptImpl,
  startPersistentTurn as startPersistentTurnImpl,
  spawnPersistentSession as spawnPersistentSessionImpl,
  canonicalPresetId as canonicalPresetIdImpl,
  spawnPersistentTurn as spawnPersistentTurnImpl,
  recoverPersistentSession as recoverPersistentSessionImpl,
  recoverPersistentSessionOnce as recoverPersistentSessionOnceImpl,
  rememberClosedSession as rememberClosedSessionImpl,
  closePersistentSession as closePersistentSessionImpl,
  listPersistentSessions as listPersistentSessionsImpl,
  reapIdleSessions as reapIdleSessionsImpl,
} from './persistent-runner.mjs';
import { mountHubRoutes } from './routes.mjs';

// Re-export lifecycle guards so callers (and tests) keep one entry point.
export {
  DEFAULT_DISPOSE_TIMEOUT_MS,
  DEFAULT_MAX_CONSECUTIVE_APPROVAL_DENIALS,
  DEFAULT_STALL_TIMEOUT_SEC,
  DISPOSE_TIMEOUT_WARNING,
  MAX_DENIED_APPROVALS,
  MAX_STALL_TIMEOUT_SEC,
  READONLY_DENY_GUIDANCE_SECTION,
  STEP_BUDGET_FINAL_SECTION,
  WRITE_TOOLS,
  disposeHandleBounded,
  dshApprovalPolicyFor,
  installWorkerPromptGuidance,
  isJobLive,
  isTurnLive,
  pendingWritePath,
  resetJobForAclDegrade,
  resolveMaxApprovalDenials,
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
};

// Re-export managed lifecycle helpers (same realm rule: single instance).
export {
  createManagedHubLifecycle,
  isManagedHubEnv,
  readManagedIdleShutdownSec,
};

// Re-export HTTP and dispatch helpers preserved on the hub facade.
export {
  isLoopbackRequest,
  parseWaitSeconds,
  resolveDefaultEffort,
  unattendedQuestion,
};

export const name = 'dsh-crew';
export const inject = ['agents', 'sessions', 'agentDefaultModel', 'tools', 'llm', 'attachments'];

/** Maximum jobs retained in `WorkerRegistry.jobs` (oldest settled evicted first; M-24). */
export const DEFAULT_MAX_JOBS = 500;

/** Bounded task preview with a visible truncation marker (defensive against non-strings). */
function clipTask(task, cap = 300) {
  const text = typeof task === 'string' ? task : '';
  return text.length > cap ? text.slice(0, cap) + '…' : text;
}

export class WorkerRegistry {
  /**
   * @param {any} ctx
   * @param {any} [shard]
   * @param {Record<string, any>} [options]
   */
  constructor(ctx, shard = createShardWriter('hub'), options = {}) {
    this.ctx = ctx;
    /** @type {Map<string, import('../types.d.ts').JobRecord>} */
    this.jobs = new Map();
    this.nextId = 1;
    this.maxApprovalDenials = resolveMaxApprovalDenials([{ value: options.maxApprovalDenials }]);
    this.shard = shard;
    const configuredDisposeMs = options.disposeTimeoutMs ?? this.disposeTimeoutMs;
    this.disposeTimeoutMs = Number.isFinite(Number(configuredDisposeMs)) && Number(configuredDisposeMs) >= 0
      ? Number(configuredDisposeMs)
      : DEFAULT_DISPOSE_TIMEOUT_MS;
    this.persistentSessions = new Map();
    this.closedSessionsFile = options.closedSessionsFile === undefined
      ? defaultClosedSessionsFile()
      : options.closedSessionsFile;
    this.closedSessions = loadClosedSessions(this.closedSessionsFile);
    this.maxJobs = Number.isInteger(options.maxJobs) && options.maxJobs > 0
      ? options.maxJobs
      : DEFAULT_MAX_JOBS;
    this.resumeInFlight = new Map();
    const configuredReaper = options.reaperIntervalMs ?? this.reaperIntervalMs;
    this.reaperIntervalMs = configuredReaper === undefined ? DEFAULT_REAPER_INTERVAL_MS : Number(configuredReaper);
    this.reaperTimer = null;
    this.settleSeq = 0;
    this.offloadReports = options.offloadReports ?? true;
    this.onActivity = typeof options.onActivity === 'function' ? options.onActivity : null;
    this._suppressPublish = 0;
    this._publishDeferred = false;
    /** @type {string | undefined} */
    this.reportsFallbackRoot = undefined;
    /** @type {(() => import('../types.d.ts').GlobalConfig) | undefined} */
    this.getConfig = undefined;
    if (Number.isFinite(this.reaperIntervalMs) && this.reaperIntervalMs > 0) {
      this.reaperTimer = setInterval(() => {
        if (!(this.reaperIntervalMs > 0)) return;
        try { this.reapIdleSessions(); } catch (err) {
          this.ctx?.logger?.warn?.(`dsh-crew: idle session reaper failed: ${err?.message ?? err}`);
        }
      }, this.reaperIntervalMs);
      this.reaperTimer.unref?.();
    }
  }

  /**
   * @param {import('../types.d.ts').JobRecord} job
   * @param {boolean} [withResult]
   * @returns {import('../types.d.ts').JobView}
   */
  view(job, withResult = false) {
    const startedMs = Date.parse(job.startedAt);
    const endedMs = job.endedAt ? Date.parse(job.endedAt) : Date.now();
    const durationMs = Number.isFinite(startedMs) && Number.isFinite(endedMs) ? endedMs - startedMs : 0;
    /** @type {import('../types.d.ts').JobView} */
    const v = {
      id: job.id, sessionId: job.sessionId, tier: job.tier, model: job.model, provider: job.provider,
      effort: job.effort, status: job.status, source: job.source, task: clipTask(job.task),
      cwd: job.cwd, turn: job.turn, step: job.step, currentTool: job.currentTool,
      toolCalls: job.toolCalls, tokens: job.tokens, mode: 'hub',
      permission: job.permission ?? null,
      effective_sandbox_mode: job.effective_sandbox_mode ?? null,
      preset: job.preset ?? null,
      ...(job.permission_warning ? { permission_warning: job.permission_warning } : {}),
      ...(job.worktree_path ? { worktree_path: job.worktree_path } : {}),
      ...(job.isolation ? { isolation: job.isolation } : {}),
      ...(job.degraded_from ? { degraded_from: job.degraded_from } : {}),
      startedAt: job.startedAt, endedAt: job.endedAt,
      ...(job.questions === undefined ? {} : { questions: job.questions }),
      persistent: Boolean(job.persistent),
      turnIndex: job.turnIndex ?? null,
      lastTool: job.lastTool ?? null,
      lastEventAt: job.lastEventAt ?? null,
      dispose_timed_out: Boolean(job.dispose_timed_out),
      durationMs,
      modifiedFiles: Array.isArray(job.modifiedFiles) ? [...job.modifiedFiles] : [],
      reasoning_tokens: job.tokens?.reasoning ?? 0,
      ...(job.blockedAction ? { blockedAction: job.blockedAction } : {}),
      ...((job.approvalDenials ?? 0) > 0 ? {
        approvalDenials: job.approvalDenials,
        consecutiveApprovalDenials: job.consecutiveApprovalDenials,
        maxApprovalDenials: job.maxApprovalDenials,
        deniedApprovals: Array.isArray(job.deniedApprovals) ? [...job.deniedApprovals] : [],
      } : {}),
      ...(job.dispose_warning ? { dispose_warning: job.dispose_warning } : {}),
      ...(job.settleSeq === undefined ? {} : { settleSeq: job.settleSeq }),
      ...(job.report_path === undefined ? {} : { report_path: job.report_path }),
      ...(job.summary === undefined ? {} : { summary: job.summary }),
      ...(job.summary_missing === undefined ? {} : { summary_missing: job.summary_missing }),
      ...(job.tail_summary === undefined ? {} : { tail_summary: job.tail_summary }),
    };
    if (withResult) {
      v.result = job.result; v.error = job.error; v.stopReason = job.stopReason;
      v.reasonDetail = job.reasonDetail;
      if (job.report_index !== undefined) v.report_index = job.report_index;
    }
    return v;
  }

  publish() {
    if ((this._suppressPublish ?? 0) > 0) {
      this._publishDeferred = true;
      return;
    }
    this._publishDeferred = false;
    this.shard.publish([...this.jobs.values()].map((j) => this.view(j)));
  }

  reportWorkspaceFor(job) {
    const explicit = typeof job?.report_dir === 'string' ? job.report_dir.trim() : '';
    const cwd = typeof job?.cwd === 'string' ? job.cwd : '';
    if (explicit !== '') {
      if (cwd !== '' && existsSync(cwd)) return { cwd, reportDir: explicit };
      if (isAbsoluteCwd(explicit) && existsSync(explicit)) return { cwd: explicit, reportDir: explicit };
      return null;
    }
    if (cwd === '' || !existsSync(cwd)) return null;
    return { cwd, reportDir: undefined };
  }

  /** Evict oldest settled job records once `this.jobs` exceeds `this.maxJobs` (M-24). */
  pruneSettledJobs() {
    if (this.jobs.size <= this.maxJobs) return;
    for (const [id, job] of this.jobs) {
      if (this.jobs.size <= this.maxJobs) break;
      if (job?.settled === true || (job?.status !== 'running' && job?.status !== 'needs_input')) {
        this.jobs.delete(id);
      }
    }
  }

  onJobSettled(job) {
    this.notifyActivity();
    if (job === null || job === undefined) return job;
    job.settleSeq = ++this.settleSeq;

    const text = typeof job.result === 'string'
      ? job.result
      : (job.result == null ? '' : String(job.result));
    try {
      const { summary, summary_missing } = parseWorkerSummary(text, { permission: job.permission });
      job.summary = summary;
      job.summary_missing = summary_missing;
    } catch {
      job.summary = null;
      job.summary_missing = true;
    }

    this.pruneSettledJobs();

    if (this.offloadReports === false) return job;
    // L-18: inline_max_chars === -1 explicitly disables report offload to disk.
    if (job.inline_max_chars === -1) return job;
    if (job.report_path !== undefined) return job;

    const workspace = this.reportWorkspaceFor(job);
    if (workspace === null) return job;

    try {
      const markdown = formatReportMarkdown(
        { ...job, cwd: workspace.cwd, result: text },
        { summaryMissing: Boolean(job.summary_missing) },
      );
      const { reportPath } = writeReportWithFallback({
        job: { ...job, cwd: workspace.cwd },
        markdown,
        reportDir: workspace.reportDir,
        fallbackRoot: this.reportsFallbackRoot,
      });
      const reportIndex = buildReportIndex(markdown, reportPath);
      job.report_path = reportPath;
      job.report_index = reportIndex;
      job.tail_summary = reportIndex.tail_summary;
    } catch {
      // Losing the disk copy must never turn into a failed settlement.
    }
    return job;
  }

  notifyActivity() {
    if (this.onActivity === null) return;
    try { this.onActivity(); } catch { /* activity reporting must never break work */ }
  }

  async spawn(spec = {}) {
    this.notifyActivity();
    const sessionId = nonBlank(spec?.sessionId);
    if (sessionId !== null) return this.spawnPersistentTurn({ ...spec, sessionId });
    if (spec?.persistent === true) return this.spawnPersistentSession(spec);
    return this.spawnOneShot(spec);
  }

  spawnOneShot(spec = {}) {
    return spawnOneShotImpl(this, spec);
  }

  /**
   * @param {string} id
   * @param {number} timeoutMs
   * @param {{ signal?: AbortSignal }} [options]
   */
  async wait(id, timeoutMs, { signal } = {}) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (job.status !== 'running' || !(timeoutMs > 0) || signal?.aborted) return job;
    let timer = null;
    let waiter = null;
    let onAbort = null;
    const timeoutPromise = new Promise((resolve) => {
      timer = setTimeout(resolve, timeoutMs);
      timer.unref?.();
    });
    try {
      await Promise.race([
        new Promise((res) => {
          waiter = () => { if (timer !== null) clearTimeout(timer); res(); };
          job.waiters.push(waiter);
          if (signal !== undefined) {
            onAbort = () => { if (timer !== null) clearTimeout(timer); res(); };
            signal.addEventListener('abort', onAbort, { once: true });
          }
        }),
        timeoutPromise,
      ]);
    } finally {
      if (signal !== undefined && onAbort !== null) {
        try { signal.removeEventListener('abort', onAbort); } catch {}
      }
      const index = job.waiters.indexOf(waiter);
      if (index !== -1) job.waiters.splice(index, 1);
      if (timer !== null) clearTimeout(timer);
    }
    return job;
  }

  /**
   * @param {{ ids?: string[], mode?: string, timeoutMs?: number, coalesceMs?: number, signal?: any }} [options]
   */
  async waitMany({ ids, mode = 'all', timeoutMs = 0, coalesceMs = 0, signal } = {}) {
    const wanted = [];
    const seen = new Set();
    for (const id of Array.isArray(ids) ? ids : []) {
      if (typeof id !== 'string' || id === '' || seen.has(id)) continue;
      seen.add(id);
      wanted.push(id);
    }

    const settledView = (job) => {
      const view = this.view(job, true);
      delete view.result;
      return view;
    };

    const snapshot = () => {
      const settled = [];
      const running = [];
      const missing = [];
      for (const id of wanted) {
        const job = this.jobs.get(id);
        if (job === undefined) {
          missing.push(id);
          continue;
        }
        if (job.status === 'running') running.push(id);
        else settled.push(settledView(job));
      }
      const maxSettleSeq = settled.reduce(
        (max, view) => (typeof view.settleSeq === 'number' && view.settleSeq > max ? view.settleSeq : max),
        0,
      );
      return { settled, running, missing, maxSettleSeq };
    };

    const coalesceUntil = { at: null };
    const deadline = Date.now() + Math.max(0, timeoutMs);

    const evaluate = (woken) => {
      const snap = snapshot();
      const now = Date.now();
      if (snap.running.length === 0) return { done: true, snap };
      if (mode === 'any' && (snap.settled.length > 0 || snap.missing.length > 0)) {
        if (!woken || coalesceMs <= 0) return { done: true, snap };
        if (coalesceUntil.at === null) coalesceUntil.at = now + coalesceMs;
      }
      const windowEnd = coalesceUntil.at === null ? deadline : Math.min(deadline, coalesceUntil.at);
      if (now >= windowEnd) return { done: true, snap };
      return { done: false, snap, budgetMs: windowEnd - now };
    };

    const opening = evaluate(false);
    if (opening.done || !(timeoutMs > 0) || signal?.aborted) {
      return { ok: true, ...opening.snap };
    }

    let currentFinish = null;
    const wake = () => { if (currentFinish !== null) currentFinish(); };

    let aborted = false;
    const onAbort = () => {
      aborted = true;
      wake();
    };
    if (signal !== undefined) signal.addEventListener('abort', onAbort, { once: true });

    const attach = () => {
      for (const id of snapshot().running) {
        const job = this.jobs.get(id);
        if (job === undefined || !Array.isArray(job.waiters)) continue;
        if (!job.waiters.includes(wake)) job.waiters.push(wake);
      }
    };

    const detach = () => {
      for (const id of wanted) {
        const job = this.jobs.get(id);
        if (job === undefined || !Array.isArray(job.waiters)) continue;
        for (let at = job.waiters.indexOf(wake); at !== -1; at = job.waiters.indexOf(wake)) {
          job.waiters.splice(at, 1);
        }
      }
    };

    const waitOnce = (budgetMs) => new Promise((resolve) => {
      let done = false;
      let timer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        resolve();
      };
      currentFinish = finish;
      timer = setTimeout(finish, Math.max(0, budgetMs));
      timer.unref?.();
      attach();
      if (evaluate(true).done) finish();
    });

    try {
      for (;;) {
        if (aborted) return { ok: true, ...snapshot() };
        const verdict = evaluate(true);
        if (verdict.done) return { ok: true, ...verdict.snap };
        await waitOnce(verdict.budgetMs);
      }
    } finally {
      if (signal !== undefined) {
        try { signal.removeEventListener('abort', onAbort); } catch {}
      }
      detach();
      currentFinish = null;
    }
  }

  spawnBatch(specs = []) {
    return spawnBatchImpl(this, specs);
  }

  disposeJobHandle(job, handle, options) {
    return disposeJobHandleImpl(this, job, handle, options);
  }

  armStallWatchdog(job, rec = null) {
    return armStallWatchdogImpl(this, job, rec);
  }

  touchStallWatchdog(job, rec = null) {
    return touchStallWatchdogImpl(this, job, rec);
  }

  clearStallWatchdog(job) {
    return clearStallWatchdogImpl(job);
  }

  fireStallWatchdog(job, rec = null) {
    return fireStallWatchdogImpl(this, job, rec);
  }

  abortForBudget(job, rec = null, reason = 'budget exceeded') {
    return abortForBudgetImpl(this, job, rec, reason);
  }

  abortForApprovalDenialLoop(job, rec = null, reason = 'approval denial loop') {
    return abortForApprovalDenialLoopImpl(this, job, rec, reason);
  }

  handleApprovalAsked(job, event, rec = null) {
    return handleApprovalAskedImpl(this, job, event, rec);
  }

  agentOptionsFor(rec) {
    return agentOptionsForImpl(rec);
  }

  installRecordEventListeners(rec, agentCtx, isOwner) {
    return installRecordEventListenersImpl(this, rec, agentCtx, isOwner);
  }

  openAgentHandle(rec, opts) {
    return openAgentHandleImpl(this, rec, opts);
  }

  runPersistentAttempt(rec, job, opts) {
    return runPersistentAttemptImpl(this, rec, job, opts);
  }

  startPersistentTurn(rec, spec) {
    return startPersistentTurnImpl(this, rec, spec);
  }

  clearTurnWatchdog(job) {
    return clearTurnWatchdogImpl(job);
  }

  stillOwnsTurn(rec, job) {
    return stillOwnsTurnImpl(rec, job);
  }

  armTurnWatchdog(rec, job, spec = {}) {
    return armTurnWatchdogImpl(this, rec, job, spec);
  }

  fireTurnWatchdog(rec, job, ms) {
    return fireTurnWatchdogImpl(this, rec, job, ms);
  }

  spawnPersistentSession(spec = {}) {
    return spawnPersistentSessionImpl(this, spec);
  }

  canonicalPresetId(value) {
    return canonicalPresetIdImpl(this, value);
  }

  spawnPersistentTurn(spec = {}) {
    return spawnPersistentTurnImpl(this, spec);
  }

  recoverPersistentSession(sessionId, spec = {}) {
    return recoverPersistentSessionImpl(this, sessionId, spec);
  }

  recoverPersistentSessionOnce(sessionId, spec = {}) {
    return recoverPersistentSessionOnceImpl(this, sessionId, spec);
  }

  rememberClosedSession(sessionId, reason) {
    return rememberClosedSessionImpl(this, sessionId, reason);
  }

  closePersistentSession(sessionId, opts = {}) {
    return closePersistentSessionImpl(this, sessionId, opts);
  }

  listPersistentSessions() {
    return listPersistentSessionsImpl(this);
  }

  reapIdleSessions(now = Date.now()) {
    return reapIdleSessionsImpl(this, now);
  }

  async handleWorkspaceSessionStop(payloadOrIds) {
    const rawIds = [];
    if (Array.isArray(payloadOrIds)) {
      rawIds.push(...payloadOrIds);
    } else if (typeof payloadOrIds === 'string') {
      rawIds.push(payloadOrIds);
    } else if (payloadOrIds !== null && typeof payloadOrIds === 'object') {
      if (payloadOrIds.sessionId !== undefined) rawIds.push(payloadOrIds.sessionId);
      if (Array.isArray(payloadOrIds.sessionIds)) rawIds.push(...payloadOrIds.sessionIds);
    }
    if (rawIds.length === 0) return;

    const idSet = new Set();
    for (const raw of rawIds) {
      const id = nonBlank(raw);
      if (id !== null) idSet.add(id);
    }
    if (idSet.size === 0) return;

    // Kick off every matching teardown synchronously before the first await so
    // persistent closes do not delay cancelling running one-shot jobs (avoiding
    // races with sibling workspace/session-stop listeners and keeping bounded
    // total latency under DSH's deleteReleaseTimeoutMs).
    const tasks = [];
    const closedIds = new Set();
    for (const rec of [...this.persistentSessions.values()]) {
      if (rec.status === 'closing' || rec.status === 'closed') continue;
      const dshSessionId = nonBlank(rec.dshSessionId);
      if (!idSet.has(rec.sessionId) && (dshSessionId === null || !idSet.has(dshSessionId))) continue;
      closedIds.add(rec.sessionId);
      tasks.push(
        this.closePersistentSession(rec.sessionId, { reason: 'workspace-session-stop' }).catch((err) => {
          this.ctx?.logger?.warn?.(
            `dsh-crew: workspace/session-stop failed to close persistent session ${rec.sessionId}: ${err?.message ?? err}`,
          );
        }),
      );
    }

    for (const resumingId of [...this.resumeInFlight.keys()]) {
      if (closedIds.has(resumingId)) continue;
      if (!idSet.has(resumingId) && !idSet.has(`${resumingId}-wt`)) continue;
      tasks.push(
        this.closePersistentSession(resumingId, { reason: 'workspace-session-stop' }).catch((err) => {
          this.ctx?.logger?.warn?.(
            `dsh-crew: workspace/session-stop failed to tombstone resuming session ${resumingId}: ${err?.message ?? err}`,
          );
        }),
      );
    }

    for (const job of [...this.jobs.values()]) {
      if (job.persistent || job.settled) continue;
      const jobSessionId = nonBlank(job.sessionId);
      let matched = jobSessionId !== null && idSet.has(jobSessionId);
      if (!matched && job._sessionIds instanceof Set) {
        for (const sid of job._sessionIds) {
          if (idSet.has(sid)) { matched = true; break; }
        }
      }
      if (!matched) continue;
      if (job.status === 'running' || job.status === 'needs_input') {
        tasks.push(
          this.cancel(job.id).catch((err) => {
            this.ctx?.logger?.warn?.(
              `dsh-crew: workspace/session-stop failed to cancel job ${job.id}: ${err?.message ?? err}`,
            );
          }),
        );
      } else if (job.promise && typeof job.promise.then === 'function') {
        // Belt-and-braces: a sibling listener already ended the turn while
        // one-shot-runner is still flushing/disposing its handle. Wait bounded
        // by disposeTimeoutMs so the session write handle is closed before returning.
        tasks.push(
          new Promise((resolve) => {
            const timer = setTimeout(resolve, this.disposeTimeoutMs);
            timer.unref?.();
            Promise.resolve(job.promise).finally(() => {
              clearTimeout(timer);
              resolve();
            });
          }),
        );
      }
    }

    if (tasks.length > 0) await Promise.allSettled(tasks);
  }

  async cancel(id) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (job._guardAbort) await job._guardAbort;
    if (job.settled) return job;
    if (job.status !== 'running' && job.status !== 'needs_input') return job;
    const rec = job.persistent === true ? this.persistentSessions.get(job.sessionId) : undefined;
    if (!job._aborting) {
      job._aborting = true;
      try { job.handle?.agent?.cancel?.({ kind: 'user' }); } catch {}
    }
    this.clearTurnWatchdog(job);
    this.clearStallWatchdog(job);
    if (rec === undefined) {
      const handle = job.handle;
      job.handle = null;
      // M-20: await bounded handle disposal BEFORE settleJob() wakes waiters.
      try {
        await this.disposeJobHandle(job, handle, { publish: false });
      } finally {
        settleJob(this, job, { status: 'cancelled', stopReason: 'cancelled', error: 'cancelled by request', rec });
      }
    } else {
      settleJob(this, job, { status: 'cancelled', stopReason: 'cancelled', error: 'cancelled by request', rec });
    }
    this.publish();
    return job;
  }

  async dispose() {
    if (this.reaperTimer !== null) {
      clearInterval(this.reaperTimer);
      this.reaperTimer = null;
    }
    for (const rec of [...this.persistentSessions.values()]) {
      try { await this.closePersistentSession(rec.sessionId, { reason: 'hub-dispose' }); } catch {}
    }
    for (const job of this.jobs.values()) {
      if (job._guardAbort) await job._guardAbort;
      if (job.settled) continue;
      if (job.status !== 'running' && job.status !== 'needs_input') continue;
      job._aborting = true;
      this.clearTurnWatchdog(job);
      this.clearStallWatchdog(job);
      const handle = job.handle;
      job.handle = null;
      try {
        await this.disposeJobHandle(job, handle, { publish: false });
      } finally {
        settleJob(this, job, { status: 'cancelled', stopReason: 'hub_disposed', error: 'hub disposed' });
      }
    }
    this.publish();
  }
}

// ---------- plugin entry ----------

export async function apply(ctx) {
  seedLangFromHost(ctx);

  const hub = new WorkerRegistry(ctx);
  hub.getConfig = () => readGlobalConfig();

  const disposers = [];
  let webTeardown = null;
  let teardownRan = false;

  const runTeardown = () => {
    if (teardownRan) return;
    teardownRan = true;
    try { webTeardown?.(); } catch { /* a route that cannot detach must not block the rest */ }
    for (const d of disposers.reverse()) { try { d(); } catch {} }
  };

  const lifecycle = createManagedHubLifecycle({
    enabled: isManagedHubEnv(process.env),
    profile: process.env.DSHPLUGIN_CREW_HUB_PROFILE?.trim() || 'web',
    idleShutdownSec: readManagedIdleShutdownSec(
      process.env,
      readGlobalConfig().hub_idle_shutdown_sec ?? 300,
    ),
    getActivityCounts: () => {
      const runningJobs = [...hub.jobs.values()].filter((j) => j.status === 'running').length;
      // Seam A (M-21): when persistent_sessions is disabled, idle lingering
      // sessions must not pin a headless managed Hub alive forever.
      const cfg = readGlobalConfig();
      const activePersistentSessions = cfg?.persistent_sessions === false
        ? [...hub.persistentSessions.values()].filter((rec) => rec.status === 'running').length
        : hub.persistentSessions.size;
      return { runningJobs, activePersistentSessions };
    },
    onShutdown: async () => {
      runTeardown();
      await hub.dispose();
    },
    logger: ctx.logger,
  });
  hub.onActivity = () => lifecycle.touchActivity();

  if (lifecycle.isManaged()) {
    let fence;
    try {
      fence = await lifecycle.checkSingletonFence();
    } catch (err) {
      ctx.logger?.warn?.(`dsh-crew: managed hub singleton check failed: ${err?.message ?? err}`);
      fence = { duplicate: false };
    }
    if (fence.duplicate) {
      ctx.logger?.info?.(
        `dsh-crew: managed hub ${process.pid} standing down; `
        + `${fence.existing?.pid} already serves ${fence.existing?.url}`,
      );
      hub.onActivity = null;
      await hub.dispose();
      return () => {};
    }
  }

  if (typeof ctx.on === 'function') {
    const offSessionStop = ctx.on('workspace/session-stop', async (payload) => {
      try {
        await hub.handleWorkspaceSessionStop(payload);
      } catch (err) {
        ctx.logger?.warn?.(`dsh-crew: workspace/session-stop handler failed: ${err?.message ?? err}`);
      }
    }, { prepend: true });
    if (typeof offSessionStop === 'function') disposers.push(offSessionStop);
  }

  // Multimodal bridge: register describe_image / generate_image for the DS model.
  try {
    const { createMultimodalTools } = await import('../multimodal.mjs');
    for (const tool of createMultimodalTools(() => readGlobalConfig())) {
      disposers.push(ctx.effect(() => ctx.tools.register(tool), `dsh-crew: ${tool.name} tool`));
    }
  } catch (err) {
    ctx.logger?.warn?.(`dsh-crew: multimodal tools unavailable: ${err?.message ?? err}`);
  }

  // Vision route: image paste on the text-only DS models.
  try {
    const { installVisionRoute } = await import('../vision-route.mjs');
    disposers.push(installVisionRoute(ctx, () => readGlobalConfig()));
  } catch (err) {
    ctx.logger?.warn?.(`dsh-crew: vision route unavailable: ${err?.message ?? err}`);
  }

  ctx.inject(['webServer'], (webCtx) => {
    const webServer = webCtx.webServer;
    const webDisposers = [];
    let publishedHubUrl = null;
    const hubStartedAt = new Date().toISOString();

    const publishHubUrl = (candidate) => {
      const normalized = normalizeLoopbackHubUrl(candidate);
      if (!normalized || normalized === publishedHubUrl) return;
      if (lifecycle.isDraining()) return;
      try {
        if (lifecycle.isManaged()) {
          writeManagedHubDiscovery({
            url: normalized,
            pid: process.pid,
            startedAt: hubStartedAt,
            profile: lifecycle.profile,
          });
        } else {
          writeHubDiscovery({ url: normalized, pid: process.pid, startedAt: hubStartedAt });
        }
        publishedHubUrl = normalized;
        lifecycle.setPublishedUrl(normalized);
      } catch (err) {
        ctx.logger?.warn?.(`dsh-crew: failed to write hub discovery file: ${err?.message ?? err}`);
      }
    };

    const captureRequestUrl = (req) => {
      if (publishedHubUrl) return;
      if (!isLoopbackRequest(req)) return;
      publishHubUrl(extractRequestLoopbackUrl(req));
    };

    publishHubUrl(extractWebServerUrl(webServer));
    const listeningTarget = webServer?.server ?? webServer?.httpServer;
    const onListening = () => publishHubUrl(extractWebServerUrl(webServer));
    if (listeningTarget && typeof listeningTarget.once === 'function') {
      listeningTarget.once('listening', onListening);
    }
    const probeTimer = setTimeout(() => publishHubUrl(extractWebServerUrl(webServer)), 500);
    probeTimer.unref?.();

    const cleanupDiscovery = () => {
      if (!publishedHubUrl) return;
      if (lifecycle.isManaged()) {
        removeManagedHubDiscoveryIfOwned({ pid: process.pid, url: publishedHubUrl });
        removeHubDiscoveryIfOwned({ pid: process.pid, url: publishedHubUrl });
        return;
      }
      removeHubDiscoveryIfOwned({ pid: process.pid, url: publishedHubUrl });
    };
    process.once('exit', cleanupDiscovery);
    webDisposers.push(() => {
      clearTimeout(probeTimer);
      if (listeningTarget && typeof listeningTarget.removeListener === 'function') {
        try { listeningTarget.removeListener('listening', onListening); } catch {}
      }
      process.removeListener('exit', cleanupDiscovery);
      cleanupDiscovery();
    });

    webDisposers.push(...mountHubRoutes({
      ctx,
      webServer,
      hub,
      lifecycle,
      getPublishedHubUrl: () => publishedHubUrl,
      captureRequestUrl,
    }));

    let routesTornDown = false;
    webTeardown = () => {
      if (routesTornDown) return;
      routesTornDown = true;
      for (const d of webDisposers.reverse()) { try { d(); } catch {} }
    };
    if (teardownRan) webTeardown();
    return webTeardown;
  });

  if (lifecycle.isManaged() && lifecycle.getStatus().idleShutdownSec > 0) lifecycle.start();

  ctx.logger?.info?.(
    lifecycle.isManaged()
      ? `dsh-crew hub mounted (managed profile "${lifecycle.profile}", idle shutdown ${lifecycle.getStatus().idleShutdownSec}s)`
      : 'dsh-crew hub mounted (jobs API + installer endpoints + multimodal tools)',
  );
  return async () => {
    lifecycle.stop();
    runTeardown();
    await hub.dispose();
  };
}
