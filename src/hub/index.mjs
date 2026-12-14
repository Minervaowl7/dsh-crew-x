// DSH host plugin: workers-hub.
// Runs DeepSeek workers as first-class in-host agent sessions (visible in the
// Web UI session list), exposes a loopback jobs API for the CC/Codex MCP shim,
// and serves the one-click installer endpoints for the settings page.

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { isAbsoluteCwd, canonicalCwd } from '../paths.mjs';
import { readGlobalConfig, writeGlobalConfig } from '../config-store.mjs';
import { createShardWriter, readMergedStatus } from '../status-shard.mjs';
import { procAlive, killWorkerProcess, parsePid, ProcKillRefused } from '../proc-kill.mjs';
import { installWorkerQuestionHandoff } from '../worker-question.mjs';
import { probeProvider } from '../provider-probe.mjs';
import { listProviderCatalog } from '../provider-catalog.mjs';
import {
  normalizeLoopbackHubUrl,
  writeHubDiscovery,
  writeManagedHubDiscovery,
  removeHubDiscoveryIfOwned,
  removeManagedHubDiscoveryIfOwned,
  extractWebServerUrl,
  extractRequestLoopbackUrl,
} from '../hub-discovery.mjs';
import {
  createManagedHubLifecycle,
  isManagedHubEnv,
  readManagedIdleShutdownSec,
} from './managed-lifecycle.mjs';
import {
  resolveWorkerPermission,
  resolveEffectivePreset,
  detectWindowsAclFailure,
  createTempWorktree,
  detectPersistedWorktree,
  writeWorktreeMarker,
} from '../permission-policy.mjs';
import {
  HubRequestError,
  createPersistentSessionRecord,
  resolvePersistedSessionPreset,
  summarizePersistentSession,
  validateSessionTurnBinding,
} from './persistent-sessions.mjs';
import {
  DEFAULT_DISPOSE_TIMEOUT_MS,
  DEFAULT_STALL_TIMEOUT_SEC,
  DISPOSE_TIMEOUT_WARNING,
  WRITE_TOOLS,
  disposeHandleBounded,
  extractToolResultInfo,
  pendingWritePath,
  recordModifiedPaths,
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
} from './job-guards.mjs';
import { formatAllowedBindings, isBindingAllowed } from '../tier-binding.mjs';
import { parseWorkerSummary } from '../summary-parser.mjs';
import {
  buildReportIndex,
  formatReportMarkdown,
  writeReportWithFallback,
} from '../result-offload.mjs';

// The lifecycle guards are pure and single-purpose, so they live beside the hub
// and are re-exported here: callers (and tests) keep one entry point.
export {
  DEFAULT_DISPOSE_TIMEOUT_MS,
  DEFAULT_STALL_TIMEOUT_SEC,
  DISPOSE_TIMEOUT_WARNING,
  WRITE_TOOLS,
  disposeHandleBounded,
  pendingWritePath,
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
};

// The managed lifecycle helpers, re-exported for the same reason: the env
// readers are useful to any caller that has to make the same decision
// ("is this process a managed hub?") without importing the module twice (the
// realm rule makes a second instance a symbol-identity hazard).
export {
  createManagedHubLifecycle,
  isManagedHubEnv,
  readManagedIdleShutdownSec,
};

// Persistent-session pool limits. The tombstone table is bounded so a
// long-lived hub cannot grow without limit, while still remembering every
// recently closed id (a closed session must never be revived, not even by the
// Hub-restart resume path).
const CLOSED_SESSIONS_LIMIT = 1000;
const DEFAULT_REAPER_INTERVAL_MS = 30_000;
const DEFAULT_IDLE_TIMEOUT_MINUTES = 30;
const MAX_IDLE_TIMEOUT_MINUTES = 1440;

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
const MAX_CALLER_TURN_BUDGET_MS = 7_200_000;
const DEFAULT_PERSISTENT_TURN_TIMEOUT_MS = MAX_CALLER_TURN_BUDGET_MS + Math.max(120_000, MAX_CALLER_TURN_BUDGET_MS / 10);

// Ceiling for a caller-supplied watchdog budget. `setTimeout` stores its delay
// in a 32-bit signed int: anything above 2^31-1 ms OVERFLOWS and fires
// IMMEDIATELY, which would fail a healthy turn instead of waiting for it. 24 h
// is far beyond any real turn and safely inside that range, so a garbage value
// is clamped here rather than detonating the watchdog.
const MAX_PERSISTENT_TURN_TIMEOUT_MS = 86_400_000;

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
function resolveTurnTimeoutMs(candidates) {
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

/** True when `value` is a non-blank string. */
function nonBlank(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/**
 * Refuse a route this plugin was never configured to use (issue #1).
 *
 * The MCP layer checks the same thing, and that is the user-facing gate. This is
 * the hub-side one: `/jobs`, `/sessions/:id/turns` and `/worker-probe` are
 * loopback HTTP routes, so anything that can reach the port can name a provider
 * and model directly. A host DSH instance usually has far more models
 * configured than this plugin does, and dispatching a worker onto one of them is
 * a real (billable, permission-relevant) action nobody asked for.
 *
 * Matching is on the exact `(provider, model)` PAIR: see isBindingAllowed.
 * `status: 403 / MODEL_NOT_ALLOWED` is what the routes surface verbatim.
 */
function assertBindingAllowed(binding, cfg) {
  if (isBindingAllowed(binding, cfg)) return;
  const allowed = formatAllowedBindings(cfg);
  throw new HubRequestError(
    `model route ${JSON.stringify(`${binding?.provider ?? ''}/${binding?.model ?? ''}`)} is not configured in dsh-crew-x `
    + `(allowed: ${allowed.length > 0 ? allowed.join(', ') : 'none configured'}). `
    + 'Bind it in the dsh-crew-x settings panel (flash/pro provider + model) before dispatching workers onto it.',
    { status: 403, code: 'MODEL_NOT_ALLOWED' },
  );
}

/**
 * The caller's `inline_max_chars` policy as stored on the job, or `undefined`.
 *
 * Validated rather than coerced: an out-of-contract value (`-2`, a fraction, a
 * string) must not silently become some other policy. An invalid value is
 * ignored (the hub simply applies its default) because this arrives alongside a
 * dispatch that was already accepted — refusing the whole dispatch over an
 * offload preference would be the wrong trade.
 */
function resolveOffloadInlineMaxChars(camel, snake) {
  for (const value of [camel, snake]) {
    if (value === undefined || value === null) continue;
    if (!Number.isInteger(value) || value < -1) continue;
    return value;
  }
  return undefined;
}

/** Same contract for the legacy token/char `inline_limit`. */
function resolveOffloadInlineLimit(camel, snake) {
  for (const value of [camel, snake]) {
    if (value === undefined || value === null) continue;
    if (!Number.isInteger(value) || value <= 0) continue;
    return value;
  }
  return undefined;
}

// ---------- reasoning effort: ONE resolver for every entry point ----------

/** The reasoning efforts DSH accepts. Anything else is a request error. */
const VALID_EFFORTS = new Set(['off', 'high', 'max']);

/** A valid effort string, or `null` when the value names none. */
function validEffort(value) {
  const trimmed = typeof value === 'string' ? value.trim() : null;
  return trimmed !== null && VALID_EFFORTS.has(trimmed) ? trimmed : null;
}

/**
 * Resolve the reasoning effort for one dispatch, in ONE place.
 *
 * Four entry points used to answer this question separately (one-shot spawn,
 * new persistent session, follow-up turn, post-restart recovery) and they had
 * drifted: two read `cfg.default_effort` and two hard-coded 'max'. This
 * function is the single authority, and it is EXPORTED so the MCP layer and the
 * tests can reason about the same rule instead of re-deriving it.
 *
 * Rules, in order:
 *   1. An EXPLICIT `specEffort` (present, non-null, non-blank) must be a valid
 *      effort — an unknown one is a 400 INVALID_EFFORT, never a silent default.
 *      Fail loud: a typo'd effort that quietly ran at 'max' burned the caller's
 *      budget under a setting it never chose.
 *   2. Otherwise the first VALID value wins: `specEffort` -> `fallbackEffort`
 *      (e.g. a persistent session's currently selected effort) ->
 *      `cfg.default_effort` -> 'max'. Only valid values participate, so a blank
 *      or bogus config cannot break the chain.
 *
 * `HubRequestError` is the error type because it carries a stable `code` and
 * extends Error, so it works on both the one-shot and the persistent paths.
 */
export function resolveDefaultEffort(specEffort, cfg, fallbackEffort = null) {
  const explicit = specEffort !== undefined
    && specEffort !== null
    && !(typeof specEffort === 'string' && specEffort.trim() === '');
  if (explicit && validEffort(specEffort) === null) {
    throw new HubRequestError(`unknown effort ${JSON.stringify(specEffort)}`, { status: 400, code: 'INVALID_EFFORT' });
  }
  return validEffort(specEffort) ?? validEffort(fallbackEffort) ?? validEffort(cfg?.default_effort) ?? 'max';
}

/** The number of settled turns a persisted session log recorded. */
function countSettledTurns(session) {
  const events = Array.isArray(session?.events) ? session.events : [];
  let turns = 0;
  for (const event of events) if (event?.type === 'turn/end') turns += 1;
  return turns;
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
function applyJobEvent(job, event, markAcl) {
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
function describeBlockedAction(job, event) {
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


// No @deepseek-ai imports here on purpose: this plugin is loaded into the
// profile realm, and importing our own package copies would create duplicate
// module realms (symbol identity mismatches in the tool runtime). Everything
// below is either plain data or inlined logic that only touches ctx APIs.

/** Inlined from @deepseek-ai/dsh-agent model-selection.ts (same semantics). */
function installModelSelection(agentCtx, selection) {
  agentCtx.on('system-prompt/assemble', async (_assembly, _cause, next) => {
    const selected = selection.current;
    const assembled = await next();
    selection.assembled = selected;
    if (selected === undefined) return assembled;
    return { ...assembled, variables: { ...assembled.variables, provider: selected.provider, model: selected.model } };
  });
  agentCtx.on('agent/request', async (_payload, next) => {
    const resolved = await next();
    const selected = selection.assembled;
    if (selected === undefined) return resolved;
    const { reasoningEffort: _inherited, ...rest } = resolved;
    return {
      ...rest, provider: selected.provider, model: selected.model,
      ...(selected.reasoningEffort === undefined ? {} : { reasoningEffort: selected.reasoningEffort }),
    };
  });
}

/** Inlined shape of createUserMessage (role + fresh id, frozen). */
function userMessage(text) {
  return Object.freeze({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'user' },
  });
}

/**
 * The rejection a worker's ask_user_question receives. Shaped like the host's
 * UserQuestionError (name + code) so the seam restores it as one and the
 * model sees the message, the same way the host answers a question from a
 * child agent that has no human either (DELEGATED_CALLER).
 */
export function unattendedQuestion() {
  const error = new Error(
    'no one is attending this dsh-crew worker session, so a question cannot be answered and must not be waited on. '
    + 'Stop and put the unresolved question in your final message so the orchestrator can obtain the required answer or approval. '
    + 'An unanswered question grants no permission; never select an option automatically.',
  );
  error.name = 'UserQuestionError';
  error.code = 'UNATTENDED_WORKER';
  return error;
}

export const name = 'dsh-crew';
export const inject = ['agents', 'sessions', 'agentDefaultModel', 'tools', 'llm', 'attachments'];

// Optional: the host's durable locale preference seeds server-side strings
// before the panel is ever opened. Absent preference means "browser decides".
function seedLangFromHost(ctx) {
  try {
    const pref = ctx.settings?.get?.('locale')?.preference;
    if (pref) setLang(pref);
  } catch { /* settings service absent or shaped differently — keep the default */ }
}

import { setLang } from '../i18n.mjs';

const ROUTE_BASE = '/_dsh/dsh-crew';
// Tier -> {provider, model}. The defaults live in tier-binding.mjs; the
// caller may override per dispatch, and the hub's own config is the fallback
// when it does not (the same shape the preset lookup below uses).
import { describeBindings, resolveTierBinding, TIERS } from '../tier-binding.mjs';

// ---------- job registry ----------

/** Bounded task preview with a visible truncation marker (PATTERN-AUDIT D3:
// a silently truncated task reads like the whole brief in status views). */
function clipTask(task, cap = 300) {
  return task.length > cap ? task.slice(0, cap) + '…' : task;
}

export class WorkerRegistry {
  constructor(ctx, shard = createShardWriter('hub'), options = {}) {
    this.ctx = ctx;
    this.jobs = new Map();
    this.nextId = 1;
    this.shard = shard;
    // Budget for ONE `handle.dispose()`. A hung dispose must never block a
    // cancel, a hub shutdown, or a caller waiting on a job, so every teardown
    // races the dispose against this. Injectable so a test can use a few
    // milliseconds instead of waiting out the production budget.
    const configuredDisposeMs = options.disposeTimeoutMs ?? this.disposeTimeoutMs;
    this.disposeTimeoutMs = Number.isFinite(Number(configuredDisposeMs)) && Number(configuredDisposeMs) >= 0
      ? Number(configuredDisposeMs)
      : DEFAULT_DISPOSE_TIMEOUT_MS;
    // Persistent session pool (opt-in). `closedSessions` is a tombstone table:
    // a closed id must stay closed, so a later turn cannot silently revive it
    // through the Hub-restart resume path.
    this.persistentSessions = new Map();
    this.closedSessions = new Map();
    // Single-flight registry for Hub-restart recovery: two turns arriving for
    // the same unknown id must share ONE resume, not race two.
    this.resumeInFlight = new Map();
    // The interval is a live knob: setting `registry.reaperIntervalMs = 0`
    // disables reaping even when the timer was armed (tests drive
    // reapIdleSessions(now) themselves). It can also be pre-set on the
    // prototype/subclass, or injected as a constructor option.
    const configuredReaper = options.reaperIntervalMs ?? this.reaperIntervalMs;
    this.reaperIntervalMs = configuredReaper === undefined ? DEFAULT_REAPER_INTERVAL_MS : Number(configuredReaper);
    this.reaperTimer = null;
    // Settlement bookkeeping for "offload at the moment of settlement".
    // `settleSeq` is a monotonic counter handed out in settlement order, so a
    // watcher can tell which of several settled jobs is the newest without
    // parsing timestamps that share a millisecond.
    this.settleSeq = 0;
    // Setting this to `false` disables the hub-side report write entirely
    // (a test, or an operator who only wants the MCP-layer offload).
    this.offloadReports = options.offloadReports ?? true;
    // Managed-lifecycle activity hook. A managed web hub retires itself after a
    // period with NOTHING happening, so every entry point that starts or ends
    // real work resets its idle clock through this. Optional and contained: the
    // hook is observational, so a hook that throws must never cost a dispatch
    // or a settlement. `null` on a manual Desktop / manual `dsh web` hub, where
    // there is no lifecycle to feed.
    this.onActivity = typeof options.onActivity === 'function' ? options.onActivity : null;
    if (Number.isFinite(this.reaperIntervalMs) && this.reaperIntervalMs > 0) {
      this.reaperTimer = setInterval(() => {
        if (!(this.reaperIntervalMs > 0)) return;
        try { this.reapIdleSessions(); } catch (err) {
          this.ctx?.logger?.warn?.(`dsh-crew: idle session reaper failed: ${err?.message ?? err}`);
        }
      }, this.reaperIntervalMs);
      // Never hold the process open for a reaper.
      this.reaperTimer.unref?.();
    }
  }

  view(job, withResult = false) {
    // Duration is derived from the job's OWN timestamps rather than a timer, so
    // it survives a serialized round-trip through the status shard: a finished
    // job reports its final span, a live one keeps growing.
    const startedMs = Date.parse(job.startedAt);
    const endedMs = job.endedAt ? Date.parse(job.endedAt) : Date.now();
    const durationMs = Number.isFinite(startedMs) && Number.isFinite(endedMs) ? endedMs - startedMs : 0;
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
      // Observability: the last thing the worker did, when it last said
      // anything, and what it touched — the three questions an operator asks
      // about a job that is quiet but not finished.
      lastTool: job.lastTool ?? null,
      lastEventAt: job.lastEventAt ?? null,
      dispose_timed_out: Boolean(job.dispose_timed_out),
      durationMs,
      modifiedFiles: Array.isArray(job.modifiedFiles) ? [...job.modifiedFiles] : [],
      reasoning_tokens: job.tokens?.reasoning ?? 0,
      ...(job.blockedAction ? { blockedAction: job.blockedAction } : {}),
      ...(job.dispose_warning ? { dispose_warning: job.dispose_warning } : {}),
      // Settlement-indexed facts. Present on a settled job and on a live one
      // whose summary was already extracted; `undefined` never reaches the
      // wire because a spread of `{}` adds nothing.
      ...(job.settleSeq === undefined ? {} : { settleSeq: job.settleSeq }),
      ...(job.report_path === undefined ? {} : { report_path: job.report_path }),
      ...(job.summary === undefined ? {} : { summary: job.summary }),
      ...(job.summary_missing === undefined ? {} : { summary_missing: job.summary_missing }),
      ...(job.tail_summary === undefined ? {} : { tail_summary: job.tail_summary }),
    };
    if (withResult) {
      v.result = job.result; v.error = job.error; v.stopReason = job.stopReason;
      v.reasonDetail = job.reasonDetail;
      // The navigation index is potentially large (up to 60 headings), so it
      // rides only on the full view: a list endpoint must stay cheap.
      if (job.report_index !== undefined) v.report_index = job.report_index;
    }
    return v;
  }

  publish() {
    // A batch enqueue suppresses the individual publishes and fires one at the
    // end: `spawnBatch` sets this depth while it starts its items.
    if ((this._suppressPublish ?? 0) > 0) {
      this._publishDeferred = true;
      return;
    }
    this._publishDeferred = false;
    this.shard.publish([...this.jobs.values()].map((j) => this.view(j)));
  }

  // ---------- settlement-time offload ("write it down as it ends") ----------
  //
  // The MCP layer used to be the only place a report was written, which meant a
  // caller that never got that far (the MCP process died, the orchestrator moved
  // on, the result was read twice) lost the body. Writing at settlement — the one
  // moment every terminal path funnels through — makes the report a property of
  // the JOB rather than of whoever happens to read it later.
  //
  // This runs inside `settleJob` BEFORE the waiters are woken, so a caller
  // released by the settle already sees `summary` / `report_path`. It must
  // therefore never throw and never block: the guard in job-guards.mjs contains
  // a throw, and everything here is synchronous I/O on a bounded payload.
  //
  // `job.result` is NEVER deleted or truncated. Truncating it would defeat the
  // whole point: `dsh_worker_result({ full_reply: true })` has to be able to
  // read the body back. Only the DISK copy carries the whole thing too.

  /**
   * Is `dir` a real, writable workspace we may write a report into?
   *
   * The virtual paths the unit tests use (`/fixture`, `/w/a`) must never make
   * the hub create `/fixture/.dsh-reports` on the disk root, so existence is
   * required, not assumed. A `report_dir` the caller named explicitly skips the
   * existence check: it is their workspace to name, and the write itself falls
   * back to the per-workspace report root when it is not writable.
   *
   * The combination that matters is a nonexistent `cwd` PLUS a real
   * `report_dir`. The report writer resolves a relative `report_dir` against
   * `cwd`, so handing it the virtual path would make it create
   * `D:\fixture\.dsh-reports` or `/.dsh-reports` — a stray directory at the
   * filesystem root, which is exactly what a dispatch with
   * `cwd: "/fixture"` must not be able to do. The explicit directory is the
   * only real path in that case, so it becomes BOTH the workspace and the
   * target: everything lands inside the directory the caller named.
   */
  reportWorkspaceFor(job) {
    const explicit = typeof job?.report_dir === 'string' ? job.report_dir.trim() : '';
    const cwd = typeof job?.cwd === 'string' ? job.cwd : '';
    if (explicit !== '') {
      if (cwd !== '' && existsSync(cwd)) return { cwd, reportDir: explicit };
      // No real workspace to fall back to: only the explicit directory exists.
      // It is used as the workspace too, so no relative path can be resolved
      // against a cwd that does not exist on this disk. A RELATIVE `report_dir`
      // cannot be honoured here (its base is the workspace we just proved is
      // virtual), so the report is skipped rather than guessed into some
      // process-relative directory.
      if (isAbsoluteCwd(explicit) && existsSync(explicit)) return { cwd: explicit, reportDir: explicit };
      return null;
    }
    if (cwd === '' || !existsSync(cwd)) return null;
    return { cwd, reportDir: undefined };
  }

  /**
   * Extract the summary contract and (when there is a workspace) write the full
   * report to disk, recording both on the job.
   *
   * Called by `settleJob` through `registry.onJobSettled`. Returns the job.
   */
  onJobSettled(job) {
    // A settlement is the other half of "work happened": a long turn that ends
    // must restart the idle clock, or the managed hub could retire at the very
    // moment its last result became readable.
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
      // A malformed transcript must not cost the caller the report: the summary
      // is an enhancement, the body is the product.
      job.summary = null;
      job.summary_missing = true;
    }

    // `dsh_worker_result({ full_reply: true })` and `inline_max_chars: -1`
    // still have to be able to read the body back, so the in-memory result is
    // never dropped here — only mirrored to disk.
    if (this.offloadReports === false) return job;
    if (job.report_path !== undefined) return job; // already written; never write twice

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
      // A read-only workspace, a vanished directory, a full disk: the job is
      // already settled and its body is still in memory. Losing the disk copy
      // must never turn into a failed settlement.
    }
    return job;
  }

  /**
   * Tell the managed lifecycle that real work just happened.
   *
   * Contained on purpose: this is an OBSERVATION, so a lifecycle that is absent
   * (a manual Desktop hub), that throws, or that is mid-shutdown must never
   * change what a dispatch or a settlement does. An idle clock that misses one
   * tick is harmless; a job that fails to start because telemetry threw is not.
   */
  notifyActivity() {
    if (this.onActivity === null) return;
    try { this.onActivity(); } catch { /* activity reporting must never break work */ }
  }

  /**
   * Dispatch one unit of work.
   *
   * `sessionId` resumes a persistent session (a later turn); `persistent: true`
   * opens a new persistent session and runs its first turn; anything else is
   * the original one-shot job, unchanged.
   */
  async spawn(spec = {}) {
    this.notifyActivity();
    const sessionId = nonBlank(spec?.sessionId);
    if (sessionId !== null) return this.spawnPersistentTurn({ ...spec, sessionId });
    if (spec?.persistent === true) return this.spawnPersistentSession(spec);
    return this.spawnOneShot(spec);
  }

  async spawnOneShot({
    task,
    tier = 'flash',
    effort,
    cwd,
    source = 'api',
    provider,
    model,
    preset,
    permission,
    allowConcurrentCwd,
    allow_concurrent_cwd,
    maxPermission,
    max_permission,
    createWorktree,
    stall_timeout_sec,
    stallTimeoutSec,
    on_approval,
    onApproval,
    max_steps,
    maxSteps,
    max_output_tokens,
    maxOutputTokens,
    report_dir,
    inline_max_chars,
    inlineMaxChars,
    inline_limit,
    inlineLimit,
  }) {
    if (!TIERS.includes(tier)) throw new Error(`unknown tier "${tier}"`);
    // An explicit {provider, model} from the caller wins (the MCP process owns
    // session-level overrides, exactly as it does for presets); otherwise the
    // hub's own stored config decides, and failing that the tier default.
    const cfg = this.getConfig?.() ?? {};
    const bound = resolveTierBinding(tier, cfg);
    const resolvedProvider = typeof provider === 'string' && provider.trim() !== '' ? provider.trim() : bound.provider;
    const resolvedModel = typeof model === 'string' && model.trim() !== '' ? model.trim() : bound.model;
    // Issue #1 defence in depth: a caller that reaches this loopback API
    // directly (skipping the MCP layer's own gate) still may not route a worker
    // onto a model this plugin was never configured for. Checked BEFORE any
    // runtime, session, job or lock is created, so a refusal costs nothing.
    assertBindingAllowed({ provider: resolvedProvider, model: resolvedModel }, cfg);
    // Effort: one shared resolver. An explicit but invalid effort is a 400,
    // otherwise spec -> cfg.default_effort -> 'max' (see resolveDefaultEffort).
    const resolvedEffort = resolveDefaultEffort(effort, cfg);
    // Validate permission & ceiling before touching cwd, loader, or sessions.
    const perm = resolveWorkerPermission({
      permission,
      allowConcurrentCwd: Boolean(allowConcurrentCwd ?? allow_concurrent_cwd),
      maxPermission: maxPermission ?? max_permission,
    });
    // Accept POSIX, Windows drive (D:\x, C:/x) and UNC (\\srv\share) roots.
    if (!isAbsoluteCwd(cwd)) throw new Error('cwd must be an absolute path');
    // One canonical form for the job, the advisory lock and the workspace
    // lookup: D:/x and D:\x must map to the same workspace on Windows.
    const cwdPath = canonicalCwd(cwd);
    await this.ctx.get('loader')?.await();

    const id = `hub-${this.nextId++}-${Date.now().toString(36)}`;
    const sessionId = `session-${randomUUID()}`;
    const selection = { provider: resolvedProvider, model: resolvedModel, reasoningEffort: resolvedEffort };
    const presets = this.ctx.get('agentPresets');
    const wanted = resolveEffectivePreset({ preset, tier, config: cfg });
    const presetId = presets === undefined
      ? undefined
      : (await presets.resolve(!wanted || wanted === 'default' ? undefined : wanted)).id;
    const effectivePreset = presetId ?? wanted;

    // Lifecycle knobs. Every one of them has a safe default, so a caller that
    // names none still gets a bounded, fail-closed job: no silent stall, and an
    // unattended escalation aborts instead of waiting for a human forever.
    // Each falls back to the hub's own config (the settings panel / global
    // config), then to the module default, so a panel edit takes effect on the
    // next dispatch without a restart.
    const resolvedStallTimeoutSec = resolveStallTimeoutSec([
      { value: stall_timeout_sec },
      { value: stallTimeoutSec },
      { value: cfg.stall_timeout_sec },
      { value: this.stallTimeoutSec },
    ]);
    const resolvedOnApproval = resolveOnApproval([
      { value: on_approval },
      { value: onApproval },
      { value: cfg.on_approval },
    ]);
    // Hard budgets: an EXPLICIT value (including `null` = "unlimited") wins
    // outright, so a dispatch can switch off a config cap. Only a caller that
    // names neither falls back to the config.
    const resolvedMaxSteps = (max_steps !== undefined || maxSteps !== undefined)
      ? resolveOptionalCount([{ value: max_steps }, { value: maxSteps }])
      : resolveOptionalCount([{ value: cfg.max_steps }]);
    const resolvedMaxOutputTokens = (max_output_tokens !== undefined || maxOutputTokens !== undefined)
      ? resolveOptionalCount([{ value: max_output_tokens }, { value: maxOutputTokens }])
      : resolveOptionalCount([{ value: cfg.max_output_tokens }]);

    const job = {
      id, sessionId, tier, model: resolvedModel, provider: resolvedProvider, effort: resolvedEffort, task, source, cwd: cwdPath,
      permission: perm.permission,
      effective_sandbox_mode: perm.effective_sandbox_mode,
      preset: effectivePreset,
      ...(perm.permission_warning ? { permission_warning: perm.permission_warning } : {}),
      worktree_path: null, isolation: null, degraded_from: null,
      status: 'running', turn: 0, step: 0, currentTool: null, toolCalls: 0,
      tokens: { input: 0, output: 0, reasoning: 0 },
      startedAt: new Date().toISOString(), endedAt: null,
      result: null, error: null, stopReason: null, handle: null, waiters: [],
      texts: [],
      // Terminal-state gate + teardown bookkeeping (see settleJob): `settled` is
      // the ONE authority on whether this job may still change, `_aborting`
      // marks a takeover in progress so no second path starts a teardown.
      settled: false,
      _aborting: false,
      dispose_timed_out: false,
      dispose_warning: null,
      lastEventAt: null,
      lastEventMs: Date.now(),
      lastTool: null,
      blockedAction: null,
      // Windows ACL auto-degradation state, one set per JOB (the persistent turn
      // keeps the same three fields on its own job object). Under
      // `permission: 'auto'` a worker that hits `SetNamedSecurityInfoW failed
      // (Win32 5)` typically asks for escalation right afterwards; treating that
      // request as an unanswerable escalation killed the very worktree fallback
      // `auto` exists for. These flags are what let the approval fast path tell
      // that case apart from a genuine one:
      //   `aclDetected`       the sandbox really failed on ACLs,
      //   `_allowAutoDegrade` this attempt may still be relocated to a worktree,
      //   `_aclDegrading`     an escalation is being converted into exactly that.
      aclDetected: false,
      _allowAutoDegrade: false,
      _aclDegrading: false,
      modifiedFiles: [],
      _modifiedFilesSet: new Set(),
      _pendingWriteCalls: new Map(),
      stallTimer: null,
      stallTimeoutSec: resolvedStallTimeoutSec,
      onApproval: resolvedOnApproval,
      maxSteps: resolvedMaxSteps,
      maxOutputTokens: resolvedMaxOutputTokens,
      // Settlement-time offload knobs. `inline_*` travel so the hub can honour
      // the caller's inline policy when it decides what the report holds;
      // `report_dir` names a workspace-relative (or absolute) location.
      report_dir: nonBlank(report_dir),
      inline_max_chars: resolveOffloadInlineMaxChars(inline_max_chars, inlineMaxChars),
      inline_limit: resolveOffloadInlineLimit(inline_limit, inlineLimit),
      _disposers: [],
    };
    this.jobs.set(id, job);
    // Armed BEFORE `agents.create()`: a create that never returns is exactly the
    // stall this watchdog exists for, so it must not wait for a handle.
    this.armStallWatchdog(job);

    const runAttempt = async (attemptCwd, attemptSessionId, allowAutoDegrade) => {
      let attemptActive = true;
      let aclDetected = false;
      let handle = null;
      // Reset the attempt-scoped ACL state. `_aclDegrading` in particular MUST
      // start false: it is the flag that says "this attempt is being relocated,
      // do not settle it", and a stale `true` would make the runner swallow an
      // ordinary failure.
      job.aclDetected = false;
      job._allowAutoDegrade = Boolean(allowAutoDegrade && perm.permission === 'auto');
      job._aclDegrading = false;

      const onEvent = (session, event) => {
        if (!attemptActive) return;
        // A settled or aborting job ignores late events: the transcript is
        // already reported and a takeover is deciding the terminal state. A
        // DEGRADING job ignores them too — its runtime is being cancelled so the
        // attempt can be relocated, and the events that cancellation produces
        // must not repaint the transcript the retry will replace.
        if (job.settled || job._aborting || job._aclDegrading) return;
        applyJobEvent(job, event, () => { aclDetected = true; job.aclDetected = true; });
        this.touchStallWatchdog(job);
        // HARD BUDGETS are checked on the counters this event just moved.
        // Only a live, non-aborting job can trip them, and exactly one takeover
        // wins because `abortForBudget` re-checks the same gate.
        if (!job.settled && !job._aborting) {
          if (job.maxSteps !== null && job.step > job.maxSteps) {
            this.abortForBudget(job, null, `max_steps exceeded (${job.step} > ${job.maxSteps})`).catch((err) => {
              this.ctx?.logger?.warn?.(`dsh-crew: budget abort failed for ${job.id}: ${err?.message ?? err}`);
            });
          } else if (job.maxOutputTokens !== null && job.tokens.output >= job.maxOutputTokens) {
            this.abortForBudget(job, null, `max_output_tokens exceeded (${job.tokens.output} >= ${job.maxOutputTokens})`).catch((err) => {
              this.ctx?.logger?.warn?.(`dsh-crew: budget abort failed for ${job.id}: ${err?.message ?? err}`);
            });
          } else if (event?.type === 'approval/asked') {
            // Fire-and-forget ON PURPOSE: a session-event listener must return
            // synchronously. Rejections are contained here so a failing takeover
            // never becomes an unhandled rejection inside an event emitter.
            this.handleApprovalAsked(job, event, null).catch((err) => {
              this.ctx?.logger?.warn?.(`dsh-crew: approval abort failed for ${job.id}: ${err?.message ?? err}`);
            });
          }
        }
        this.publish();
      };

      try {
        handle = await this.ctx.agents.create({
          sessionId: attemptSessionId,
          meta: { cwd: attemptCwd, ...(presetId === undefined ? {} : { agentPreset: presetId }) },
          agentOptions: {
            provider: selection.provider,
            model: selection.model,
            ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
          },
          setup: async (agentCtx) => {
            installModelSelection(agentCtx, { current: selection, assembled: undefined });
            if (presets !== undefined) await presets.mount(agentCtx, presetId);
            // Nobody attends a worker session, so a question would wait forever
            // (#13). Claim this agent's requests ahead of the Web answerer.
            installWorkerQuestionHandoff(agentCtx, job, () => this.publish());
            agentCtx.on('session/event', onEvent);
            agentCtx.on('agent/error', (payload) => {
              if (!attemptActive) return;
              // Fix #1 (one-shot): an error arriving after the job settled must
              // not rewrite a terminal state that a cancel/stall/abort wrote.
              // A degrading job is likewise off limits: the error it just
              // produced is what triggered the relocation, not a new failure.
              if (job.settled || job._aborting || job._aclDegrading) return;
              const err = payload?.error;
              if (detectWindowsAclFailure(err)) { aclDetected = true; job.aclDetected = true; }
              if (job.status !== 'needs_input') job.error = err?.message ?? String(err);
            });
          },
        });
        job.handle = handle;
        // A cancel that landed while `agents.create()` was still in flight has
        // already settled the job: this handle is then an orphan nobody will
        // release for us, so it is torn down here under the same bounded
        // teardown every other path uses (a hung dispose must not wedge the
        // attempt forever).
        // `_aborting` is included for the same reason: a takeover (stall /
        // approval abort / cancel) that happened while the create was in flight
        // has already claimed the handle for its own teardown.
        if (job.settled || job._aborting || job.status === 'needs_input' || job.status === 'cancelled') {
          job.handle = null;
          await this.disposeJobHandle(job, handle);
          return { aclFailed: false };
        }
        try {
          // Group the worker session under the workspace of its cwd; create the
          // workspace when none exists yet (resolveByPath is exact-match, so a
          // job cwd never inherits a parent directory's workspace).
          const registry = this.ctx.get('workspaceRegistry');
          if (registry !== undefined) {
            const ws = (await registry.resolveByPath(attemptCwd)) ?? (await registry.create(attemptCwd));
            await ws.attachSession(attemptSessionId);
          }
        } catch (err) {
          this.ctx.logger?.warn?.(`dsh-crew: workspace attach failed for ${attemptCwd}: ${err?.message ?? err}`);
        }
        await handle.agent.whenIdle();
        if (typeof handle?.agent?.session?.append !== 'function') {
          throw new Error('agent session does not support sandbox/mode append');
        }
        await handle.agent.session.append('sandbox/mode', { mode: perm.effective_sandbox_mode });
        handle.agent.followup(userMessage(task));
        await handle.agent.whenIdle();
        // A settled or ABORTING job (cancelled, stalled, approval abort) already
        // reported its terminal state; writing another one here would overwrite
        // it. `_aborting` covers the window between the takeover's decision and
        // its `settleJob`, in which `whenIdle()` above may already have woken.
        if (job.settled || job._aborting) return { aclFailed: false };
        // A DEGRADING job is the third case: the worker hit a Windows ACL failure
        // under `permission: 'auto'` and then asked for escalation, so the
        // approval fast path cancelled this runtime instead of failing the job.
        // That cancellation wakes `whenIdle()` right here. Writing a status now
        // would report the discarded attempt, so the attempt is handed back to
        // `run()`, which relocates it to a temporary git worktree. The flag is
        // CLEARED first: the retry must be able to fail normally.
        if (
          !job.settled && !job._aborting && job.status !== 'cancelled'
          && job._aclDegrading === true && allowAutoDegrade && perm.permission === 'auto'
        ) {
          attemptActive = false;
          job._aclDegrading = false;
          job._allowAutoDegrade = false;
          job.blockedAction = null;
          job.handle = null;
          await this.disposeJobHandle(job, handle);
          return { aclFailed: true };
        }
        if (job.status !== 'needs_input' && job.status !== 'cancelled') {
          job.result = job.texts.at(-1) ?? '';
          job.status = job.stopReason === 'completed' ? 'done' : 'failed';
        }
        if (job.status === 'failed' && !job.error) job.error = `turn ended: ${job.stopReason ?? 'unknown'}`;
        await this.ctx.sessions.flush(handle.agent.session);
      } catch (err) {
        attemptActive = false;
        if (detectWindowsAclFailure(err)) { aclDetected = true; job.aclDetected = true; }
        // `_aclDegrading` is included on its own: the cancellation the approval
        // fast path issued surfaces HERE as an ordinary throw (a cancelled turn
        // is a failed turn), and the failure that made us degrade is the one that
        // must decide the outcome, not the shape of this error.
        const isAcl = job._aclDegrading === true
          || aclDetected
          || job.aclDetected === true
          || detectWindowsAclFailure([job.error, job.reasonDetail, err]);
        // A settled OR aborting job's handle was already claimed by whichever
        // path took it down (cancel / stall / approval abort): disposing it here
        // would be a second teardown of the same runtime.
        if (!job.settled && !job._aborting) {
          job.handle = null;
          await this.disposeJobHandle(job, handle);
        }
        if (job.settled || job._aborting || job.status === 'cancelled') return { aclFailed: false };
        if (allowAutoDegrade && perm.permission === 'auto' && isAcl) {
          job._aclDegrading = false;
          job._allowAutoDegrade = false;
          job.blockedAction = null;
          return { aclFailed: true };
        }
        throw err;
      }

      attemptActive = false;
      const isAcl = job._aclDegrading === true
        || aclDetected
        || job.aclDetected === true
        || detectWindowsAclFailure([job.error, job.reasonDetail]);
      // Same rule as the persistent runner: only a FAILED turn may be retried on
      // a worktree. A completed turn already delivered its result in the
      // caller's workspace, and relocating it would discard that.
      // An aborting job is on its way to a terminal state owned by a takeover:
      // relocating it would revive a job nobody owns any more.
      // `_aclDegrading` counts as "failed" for the same reason as in the catch
      // above: an ACL-triggered escalation IS a failed attempt even when the
      // cancelled turn managed to report a status of its own.
      if (
        !job.settled && !job._aborting && job.status !== 'cancelled'
        && (job._aclDegrading === true || job.status === 'failed')
        && allowAutoDegrade && perm.permission === 'auto' && isAcl
      ) {
        job._aclDegrading = false;
        job._allowAutoDegrade = false;
        job.blockedAction = null;
        job.handle = null;
        await this.disposeJobHandle(job, handle);
        return { aclFailed: true };
      }
      return { aclFailed: false };
    };

    const run = async () => {
      const first = await runAttempt(cwdPath, sessionId, true);
      // A job that already reached its terminal state (cancel during create, a
      // stall, an approval abort) must not be retried on a worktree.
      if (first.aclFailed && !job.settled && !job._aborting && job.status !== 'cancelled') {
        const firstAclError = job.error;
        const worktreeFn = createWorktree ?? this.createWorktree ?? createTempWorktree;
        let wt;
        try {
          wt = await worktreeFn({ cwd: cwdPath, jobId: id });
        } catch (wtErr) {
          job.status = 'failed';
          job.error = firstAclError ? `${firstAclError}; ${wtErr?.message ?? wtErr}` : (wtErr?.message ?? String(wtErr));
          return;
        }
        if (job.settled || job._aborting || job.status === 'cancelled') return;
        const attemptCwd = wt?.cwd ?? wt?.worktreePath;
        if (!attemptCwd) {
          job.status = 'failed';
          job.error = 'auto worktree fallback failed: missing worktree cwd';
          return;
        }
        const retrySessionId = `session-${randomUUID()}`;
        job.sessionId = retrySessionId;
        job.worktree_path = wt.worktreePath;
        job.isolation = 'git-worktree';
        job.degraded_from = perm.effective_sandbox_mode;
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
        // The retry is a FRESH attempt on a worktree: any ACL state the failed
        // attempt left behind is cleared, and degradation is NOT available again
        // (the third argument to runAttempt below). A second degrade would loop.
        job.aclDetected = false;
        job._aclDegrading = false;
        job._allowAutoDegrade = false;
        // The retry is a FRESH attempt: its write bookkeeping starts empty and
        // recorded files stay (they were really written before the retry).
        job._pendingWriteCalls.clear();
        job.texts = [];
        // A retry runs in a new session, which may take a while to speak: the
        // stall budget is re-armed here instead of counting against the attempt
        // that just failed.
        this.armStallWatchdog(job);
        this.publish();
        await runAttempt(attemptCwd, retrySessionId, false);
      }
    };

    job.promise = run()
      .catch((err) => {
        // A settled/aborting job already has a terminal state written (or being
        // written) by a takeover; a late throw must not rewrite it.
        if (job.settled || job._aborting) return;
        if (job.status === 'running') job.status = 'failed';
        job.error = job.error ?? (err?.message ?? String(err));
      })
      .finally(async () => {
        // Strict teardown: no stall timer may outlive the attempt, and a job
        // that reached `finally` without a terminal transition still gets the
        // terminal bookkeeping (result, timestamps, waiters) exactly once.
        this.clearStallWatchdog(job);
        // A takeover (stall / approval abort / cancel) sets `_aborting` BEFORE
        // its asynchronous handle teardown, and `agent.cancel()` can wake the
        // `whenIdle()` this attempt is parked on, so this `finally` may run
        // while that teardown is still in flight. The takeover owns BOTH the
        // terminal state and the handle then: settling here would overwrite its
        // 'stalled'/'approval_required' state, and disposing here would tear down
        // the same runtime a second time.
        if (job._aborting) return;
        // Idempotent: a job that already settled (cancel, stall, approval abort)
        // is left exactly as that path wrote it.
        settleJob(this, job, {
          status: job.status === 'running' ? 'failed' : job.status,
          error: job.error ?? undefined,
          result: job.status === 'needs_input' ? job.result : (job.texts.at(-1) ?? ''),
        });
        // One-shot jobs own their runtime for exactly one turn: the session has
        // been flushed above, so the handle must not outlive the job (it used to
        // leak one live agent per dispatch). Persistent turns keep theirs.
        if (job.persistent !== true) {
          const handle = job.handle;
          job.handle = null;
          await this.disposeJobHandle(job, handle);
        }
      });

    this.publish();
    return job;
  }

  async wait(id, timeoutMs) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (job.status !== 'running') return job;
    // The waiter is REMOVED again when it times out: a long-lived hub
    // accumulates one entry per abandoned `?wait=` poll otherwise, and every
    // later publish would wake dead waiters. The timer is unref'd so a pending
    // wait never holds the process (or `node --test`) open.
    let timer = null;
    let waiter = null;
    const timeoutPromise = timeoutMs > 0
      ? new Promise((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
        timer.unref?.();
      })
      : Promise.resolve();
    try {
      await Promise.race([
        new Promise((res) => {
          waiter = () => { if (timer !== null) clearTimeout(timer); res(); };
          job.waiters.push(waiter);
        }),
        timeoutPromise,
      ]);
    } finally {
      const index = job.waiters.indexOf(waiter);
      if (index !== -1) job.waiters.splice(index, 1);
      if (timer !== null) clearTimeout(timer);
    }
    return job;
  }

  // ---------- event-driven multi-job wait (`GET /jobs/wait`) ----------

  /**
   * Wait until a condition holds across SEVERAL jobs, or the window closes.
   *
   * ONE request fans a single wake-up callback onto every live job's `waiters`
   * array, so the answer arrives the moment the hub SETTLES a job — not on a
   * poll interval. That is the whole point of the route: a watcher used to fork
   * once per job and re-ask every few seconds, paying a full HTTP round trip for
   * every empty answer.
   *
   * Contract (pinned by tests/hub-v030-foundation.test.mjs):
   *
   *   { ok: true, settled: View[], running: string[], missing: string[],
   *     maxSettleSeq: number }
   *
   * - `running` holds FULL job id strings, never objects and never truncated:
   *   the caller hands them straight back as `?ids=` for the next round, and a
   *   reshaped or shortened id is how a watcher loses a task.
   * - `settled` carries what a watcher needs to finish WITHOUT a second fetch:
   *   id / status / stopReason / summary / summary_missing / report_path /
   *   report_index / tail_summary / error / startedAt / endedAt.
   * - `missing` is every id this hub does not know.
   *
   * `mode: 'all'` finishes when nothing is still running; `mode: 'any'` finishes
   * on the first settlement (or first unknown id). With `coalesceMs > 0` an
   * `any` wait that already has something to report but still has jobs running
   * keeps collecting for a FIXED window, so a burst of near-simultaneous
   * settlements comes back together. The window never slides: a job settling
   * inside it does not extend it, so a steady trickle cannot hold the caller.
   *
   * Every callback this method installs is removed again in `finally`, so a
   * normal return, a timeout and an abort all leave `job.waiters` exactly as it
   * was found. Without that, each abandoned wait would leak one entry per job
   * and every later `settleJob` would wake dead callbacks.
   */
  async waitMany({ ids, mode = 'all', timeoutMs = 0, coalesceMs = 0, signal } = {}) {
    const wanted = [];
    const seen = new Set();
    for (const id of Array.isArray(ids) ? ids : []) {
      if (typeof id !== 'string' || id === '' || seen.has(id)) continue;
      seen.add(id);
      wanted.push(id);
    }

    /**
     * One settled job, shaped for a zero-fetch consumer.
     *
     * `result` is dropped: a multi-job wait is a short slice and the body can be
     * megabytes. Everything actionable about the ending — status, stop reason,
     * summary, report path/index — stays. A caller that needs the body asks
     * `dsh_worker_result`, which reads the in-memory job.
     */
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

    /**
     * Decide whether the wait is over.
     *
     * `woken` is what keeps the coalescing window honest. The window exists to
     * group settlements that arrive WHILE the caller waits; before the first
     * wait there is nothing to group, so an `any` wait that ALREADY has a
     * settled job must answer immediately rather than park for a window that no
     * settlement opened. Getting this wrong cost every such caller a full
     * `coalesce_ms` of dead time on a condition that was already true.
     *
     * Side effect on purpose: the FIRST wake-up that sees something to report
     * while jobs are still running opens the fixed window (once).
     */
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

    // Any initial condition that already holds returns at once — including an
    // `any` wait that starts with a settled job, which must not park for its
    // coalescing window.
    const opening = evaluate(false);
    if (opening.done || !(timeoutMs > 0) || signal?.aborted) {
      return { ok: true, ...opening.snap };
    }

    /**
     * THE one wake-up callback this whole wait ever mounts on a job.
     *
     * `waitOnce` runs in a LOOP (a coalescing window closes, a job settles but
     * others are still running, the budget is re-armed…), and the obvious
     * implementation — build a fresh `finish` per round and use it as the
     * waiter — leaks one function per completed round. Every round's closure
     * stays on the still-running jobs' `waiters` arrays, and `detach()` only
     * ever knows about the newest one, so an abandoned wait left the earlier
     * rounds behind for the rest of the process's life: each of them woken by
     * every later `settleJob`, each retaining its own promise and timer.
     *
     * So the callback identity is FIXED for the lifetime of this call. It
     * forwards to whichever round is currently parked (`currentFinish`), which
     * is what lets one identity survive a re-armed budget. `includes` in
     * `attach` then makes re-attaching a no-op, and `detach` removes every
     * occurrence — so `finally` really does return `job.waiters` to the state
     * it was found in.
     */
    let currentFinish = null;
    const wake = () => { if (currentFinish !== null) currentFinish(); };

    let aborted = false;
    const onAbort = () => {
      aborted = true;
      wake();
    };
    if (signal !== undefined) signal.addEventListener('abort', onAbort, { once: true });

    /**
     * Mount `wake` on every currently-running job. An id that comes BACK to
     * running (a retry, a new turn) is picked up by the next round's attach.
     */
    const attach = () => {
      for (const id of snapshot().running) {
        const job = this.jobs.get(id);
        if (job === undefined || !Array.isArray(job.waiters)) continue;
        if (!job.waiters.includes(wake)) job.waiters.push(wake);
      }
    };

    /** Remove this wait's callback from every id it could possibly be on. */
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
      // Close the attach/check race synchronously: the executor runs before any
      // timer or settle can interleave, so a state that already satisfies the
      // condition cannot be missed and then waited out for the full budget.
      // This round was entered because the condition did NOT hold, so opening a
      // coalescing window here is correct — `woken` is what the caller saw.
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

  // ---------- batch enqueue (`POST /jobs/batch`) ----------

  /**
   * Enqueue a whole batch — all or nothing.
   *
   * TWO PHASES, and the order is the whole design. Phase one runs every
   * synchronous/pre-flight check the single-dispatch paths share (`tier`,
   * `effort`, permission + ceiling, cwd, the issue-#1 model route, preset
   * resolution) and starts NOTHING. One invalid item refuses the batch while
   * zero workers exist to clean up. Phase two creates and starts them.
   *
   * The alternative — validating and starting item by item — leaves an
   * orchestrator holding running workers it never received ids for when item 3
   * turns out to be invalid, which is strictly worse than a clean refusal.
   *
   * `persistent` / `sessionId` are refused before anything else: a persisted
   * session accepts one turn at a time by design, so batching them is
   * meaningless (and PERSISTENT_BATCH_UNSUPPORTED is the documented answer).
   *
   * Publishing is suppressed across phase two and fired ONCE afterwards: the
   * status mirror is a debounced write, and a fan-out of ten must not queue ten
   * separate ones.
   */
  async spawnBatch(specs = []) {
    this.notifyActivity();
    if (!Array.isArray(specs) || specs.length === 0) {
      throw new HubRequestError(
        'jobs must be a non-empty array',
        { status: 400, code: 'INVALID_BATCH_ARGS' },
      );
    }

    const cfg = this.getConfig?.() ?? {};
    const presets = this.ctx.get('agentPresets');
    // The normalised specs phase one vouched for. Phase two runs THESE, never
    // the caller's raw objects: anything phase one accepted must reach
    // `spawnOneShot` in exactly the shape it validated.
    const prepared = [];

    // ---- PHASE 1: validate everything, start nothing ----
    for (const [index, spec] of specs.entries()) {
      const fail = (message, code = 'INVALID_BATCH_ARGS') => new HubRequestError(
        `jobs[${index}]: ${message}`,
        { status: 400, code },
      );

      if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) {
        throw fail('must be an object');
      }
      // A session turn is serial by contract; there is no valid batched form.
      if (spec.persistent === true || nonBlank(spec.sessionId) !== null || nonBlank(spec.session_id) !== null) {
        throw new HubRequestError(
          `jobs[${index}]: persistent sessions cannot be batched (a session turn is serial); dispatch it separately`,
          { status: 400, code: 'PERSISTENT_BATCH_UNSUPPORTED' },
        );
      }

      // The brief is the one field a dispatch cannot work without, and it is
      // also the field `view()` clips: a missing or non-string task used to pass
      // pre-flight and then blow up in phase two (after the earlier items had
      // started) on `clipTask(undefined)`. Refuse it here with everything else.
      if (typeof spec.task !== 'string' || spec.task.trim() === '') {
        throw fail('task must be a non-empty string');
      }

      const tier = nonBlank(spec.tier) ?? 'flash';
      if (!TIERS.includes(tier)) throw fail(`unknown tier ${JSON.stringify(tier)}`, 'INVALID_TIER');
      // An EXPLICIT tier that is present but blank (`''`, `null`, '   ') is a
      // caller mistake, not "use the default": silently reinterpreting it would
      // mean the batch validated one route and dispatched another. Absent
      // (`undefined`) still means the default, as everywhere else.
      if (spec.tier !== undefined && nonBlank(spec.tier) === null) {
        throw fail(`tier must be a non-empty string (got ${JSON.stringify(spec.tier)})`, 'INVALID_TIER');
      }

      // Issue #1, phase 1: an unconfigured route must refuse the WHOLE batch
      // before a single runtime exists.
      const bound = resolveTierBinding(tier, cfg);
      const resolvedProvider = nonBlank(spec.provider) ?? bound.provider;
      const resolvedModel = nonBlank(spec.model) ?? bound.model;
      if (!isBindingAllowed({ provider: resolvedProvider, model: resolvedModel }, cfg)) {
        const allowed = formatAllowedBindings(cfg);
        throw new HubRequestError(
          `jobs[${index}]: model route ${JSON.stringify(`${resolvedProvider}/${resolvedModel}`)} is not configured in dsh-crew-x `
          + `(allowed: ${allowed.length > 0 ? allowed.join(', ') : 'none configured'})`,
          { status: 403, code: 'MODEL_NOT_ALLOWED' },
        );
      }

      // Same effort resolver every dispatch path uses; an explicit invalid
      // value is a 400, not a silent default. Re-thrown with the item index so a
      // batch refusal always says WHICH brief was bad.
      try {
        resolveDefaultEffort(spec.effort, cfg);
      } catch (err) {
        throw new HubRequestError(
          `jobs[${index}]: ${err?.message ?? String(err)}`,
          { status: err?.status ?? 400, code: err?.code ?? 'INVALID_EFFORT' },
        );
      }

      try {
        resolveWorkerPermission({
          permission: spec.permission,
          allowConcurrentCwd: Boolean(spec.allowConcurrentCwd ?? spec.allow_concurrent_cwd),
          maxPermission: spec.maxPermission ?? spec.max_permission,
        });
      } catch (err) {
        throw fail(err?.message ?? String(err), err?.code ?? 'INVALID_PERMISSION');
      }
      if (!isAbsoluteCwd(spec.cwd)) throw fail('cwd must be an absolute path', 'INVALID_CWD');

      // Preset resolution is async and reaches the host service, so it belongs
      // to the pre-flight pass: a bad preset must refuse the batch, not strand
      // the items ahead of it.
      if (presets !== undefined) {
        const wanted = resolveEffectivePreset({ preset: spec.preset, tier, config: cfg });
        await presets.resolve(!wanted || wanted === 'default' ? undefined : wanted);
      }

      // Phase two gets the NORMALISED tier: the value phase one resolved and
      // validated. A `null` tier would otherwise reach `spawnOneShot`, whose
      // destructuring default only covers `undefined`; the brief itself is
      // passed through verbatim (only its non-emptiness was checked).
      prepared.push({ ...spec, tier });
    }

    // ---- PHASE 2: nothing above threw, so every item may start ----
    this._suppressPublish = (this._suppressPublish ?? 0) + 1;
    const spawned = [];
    try {
      for (const spec of prepared) spawned.push(await this.spawnOneShot(spec));
    } finally {
      this._suppressPublish -= 1;
      // Publishing happens HERE, not after the block, so a phase-2 failure is
      // covered too: the items already started had their `publish()` swallowed
      // by the suppression depth, and nothing else would ever flush them. The
      // panel and every shard reader would then show a batch that does not
      // exist. One write on success, one write on a partial failure — never
      // one per item. `publish()` re-checks the depth, so a nested batch still
      // defers correctly.
      this.publish();
    }
    return spawned;
  }

  // ---------- bounded teardown ----------

  /**
   * Dispose one handle under the registry's time budget and RECORD an overrun.
   *
   * Every teardown in this file funnels through here so the outcome is
   * observable: a dispose that overran does not mean the child process is gone,
   * and a caller that saw a clean `cancelled` would have no way to know. The
   * flag is written onto the job (when there is one) and published, then
   * returned so the caller can react without re-reading the job.
   */
  async disposeJobHandle(job, handle, { publish = true } = {}) {
    const { timedOut } = await disposeHandleBounded(handle, this.disposeTimeoutMs);
    if (timedOut && job !== null && job !== undefined) {
      job.dispose_timed_out = true;
      job.dispose_warning = DISPOSE_TIMEOUT_WARNING;
      if (publish) this.publish();
    }
    return timedOut;
  }

  // ---------- no-event stall watchdog ----------
  //
  // ORTHOGONAL to armTurnWatchdog on purpose. The turn watchdog bounds a whole
  // persistent turn by WALL CLOCK and fires exactly once at its budget; this one
  // asks a different question — "has the worker gone silent?" — and fires after
  // `stallTimeoutSec` with NO session activity, no matter how long the turn has
  // been running. A healthy three-hour turn that keeps emitting events never
  // trips it, and a worker that goes quiet for two minutes trips it even though
  // its wall-clock budget is hours away. Neither timer cancels nor replaces the
  // other: they answer different failures and both may be armed.

  /**
   * (Re)arm the no-event watchdog. A disabled budget, or a job that is already
   * settled, arms nothing — an armed timer on a dead job would fire a second
   * terminal transition.
   */
  armStallWatchdog(job, rec = null) {
    if (!job) return;
    if (!Number.isFinite(job.stallTimeoutSec) || job.stallTimeoutSec <= 0 || job.settled) return;
    if (job.stallTimer != null) {
      try { clearTimeout(job.stallTimer); } catch {}
      job.stallTimer = null;
    }
    job.stallTimer = setTimeout(() => {
      // A rejected `fireStallWatchdog` must never surface as an unhandled
      // rejection from a timer callback.
      this.fireStallWatchdog(job, rec).catch((err) => {
        this.ctx?.logger?.warn?.(`dsh-crew: stall watchdog failed for ${job.id}: ${err?.message ?? err}`);
      });
    }, job.stallTimeoutSec * 1000);
    // Never hold the process (or `node --test`) open for a watchdog.
    job.stallTimer.unref?.();
  }

  /** Record session activity and restart the no-event budget from now. */
  touchStallWatchdog(job, rec = null) {
    if (!job) return;
    const now = Date.now();
    job.lastEventMs = now;
    job.lastEventAt = new Date(now).toISOString();
    // A job whose ACL degradation is in flight must not get a FRESH silence
    // budget: the runtime is being cancelled and the next attempt re-arms its
    // own. Re-arming here would count the relocation time against the worker.
    if (job._aclDegrading === true) return;
    if (!job.settled && !job._aborting && job.stallTimeoutSec > 0) this.armStallWatchdog(job, rec);
  }

  /** Cancel the no-event watchdog. Idempotent and safe on an already-fired timer. */
  clearStallWatchdog(job) {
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
  async fireStallWatchdog(job, rec = null) {
    if (!job || job.settled || job._aborting) return;
    job._aborting = true;
    this.clearStallWatchdog(job);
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
      timedOut = await this.disposeJobHandle(job, handle, { publish: false });
    } finally {
      settleJob(this, job, {
        status: 'failed',
        stopReason: 'stalled',
        error: `worker stalled: no session events for ${job.stallTimeoutSec}s (lastTool=${job.lastTool ?? 'none'})`,
        result: job.texts.at(-1) ?? '',
        rec,
      });
      // The handle teardown happened BEFORE the terminal state existed; publish
      // once more so the shard carries `dispose_timed_out` WITH the settled job.
      if (timedOut) this.publish();
    }
  }

  // ---------- hard execution budgets (max_steps / max_output_tokens) ----------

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
  async abortForBudget(job, rec = null, reason = 'budget exceeded') {
    if (!job || job.settled || job._aborting) return;
    job._aborting = true;
    this.clearStallWatchdog(job);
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
      timedOut = await this.disposeJobHandle(job, handle, { publish: false });
    } finally {
      settleJob(this, job, {
        status: 'failed',
        stopReason: 'budget_exceeded',
        error: reason,
        result: job.texts.at(-1) ?? '',
        rec,
      });
      // The teardown happened BEFORE the terminal state existed; publish once
      // more so the shard carries `dispose_timed_out` WITH the settled job.
      if (timedOut) this.publish();
    }
  }

  // ---------- approval/asked (fail-closed fast path) ----------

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
  async handleApprovalAsked(job, event, rec = null) {
    if (!job) return;
    job.blockedAction = describeBlockedAction(job, event);
    if (job.onApproval === 'wait') {
      this.publish();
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
    this.clearStallWatchdog(job);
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
      timedOut = await this.disposeJobHandle(job, handle, { publish: false });
    } finally {
      settleJob(this, job, {
        status: 'failed',
        stopReason: 'approval_required',
        error: `approval required for ${blocked.toolName ?? 'action'}: ${blocked.reason ?? 'escalation requested'}`,
        result: job.texts.at(-1) ?? '',
        rec,
      });
      if (timedOut) this.publish();
    }
  }

  // ---------- persistent sessions (opt-in) ----------
  //
  // A persistent session is ONE reusable DSH agent/session that several turns
  // run on, so a forwarded subagent keeps its conversation and tool context
  // instead of paying for a cold context every dispatch. The record keeps the
  // caller-facing identity (sessionId + the cwd it was created in) apart from
  // the runtime it currently runs on (dshSessionId + effectiveCwd), which is
  // what lets an `auto` Windows ACL failure move the runtime onto a temporary
  // git worktree while later turns keep passing the original session_id/cwd.

  /** The {provider, model, reasoningEffort} agent options for one record. */
  agentOptionsFor(rec) {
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
  installRecordEventListeners(rec, agentCtx) {
    agentCtx.on('session/event', (_session, event) => {
      const job = rec.activeJob;
      if (job === null || job === undefined || job.status !== 'running') return;
      // A settled or aborting job takes no further events: the terminal state is
      // already written and a takeover is in progress. A DEGRADING job takes
      // none either: its runtime is being cancelled so the turn can be relocated
      // onto a worktree, and what the cancellation emits is not this turn's
      // transcript.
      if (job.settled || job._aborting || job._aclDegrading) return;
      applyJobEvent(job, event, () => { job.aclDetected = true; });
      this.touchStallWatchdog(job, rec);
      // Hard budgets, on the counters the event just moved. `rec` travels so a
      // budget stop also releases the persistent record's handle.
      if (!job.settled && !job._aborting) {
        if (job.maxSteps !== null && job.step > job.maxSteps) {
          this.abortForBudget(job, rec, `max_steps exceeded (${job.step} > ${job.maxSteps})`).catch((err) => {
            this.ctx?.logger?.warn?.(`dsh-crew: budget abort failed for ${job.id}: ${err?.message ?? err}`);
          });
        } else if (job.maxOutputTokens !== null && job.tokens.output >= job.maxOutputTokens) {
          this.abortForBudget(job, rec, `max_output_tokens exceeded (${job.tokens.output} >= ${job.maxOutputTokens})`).catch((err) => {
            this.ctx?.logger?.warn?.(`dsh-crew: budget abort failed for ${job.id}: ${err?.message ?? err}`);
          });
        } else if (event?.type === 'approval/asked') {
          this.handleApprovalAsked(job, event, rec).catch((err) => {
            this.ctx?.logger?.warn?.(`dsh-crew: approval abort failed for ${job.id}: ${err?.message ?? err}`);
          });
        }
      }
      this.publish();
    });
    agentCtx.on('agent/error', (payload) => {
      const job = rec.activeJob;
      if (job === null || job === undefined || job.status !== 'running') return;
      // A settled/aborting turn keeps the terminal state it already wrote, and a
      // degrading one is on its way to a worktree: its error is the evidence that
      // caused the relocation, not a new failure to record.
      if (job.settled || job._aborting || job._aclDegrading) return;
      const err = payload?.error;
      if (detectWindowsAclFailure(err)) job.aclDetected = true;
      if (job.status !== 'needs_input') job.error = err?.message ?? String(err);
    });
  }

  /** Open a fresh runtime for a record (first turn, recovery, or re-created after degradation). */
  async openAgentHandle(rec, { attemptCwd, attemptSessionId, presetId, turnJob }) {
    const handle = await this.ctx.agents.create({
      sessionId: attemptSessionId,
      meta: { cwd: attemptCwd, ...(presetId === undefined ? {} : { agentPreset: presetId }) },
      agentOptions: this.agentOptionsFor(rec),
      setup: async (agentCtx) => {
        installModelSelection(agentCtx, rec.selectionRef);
        const presets = this.ctx.get('agentPresets');
        if (presets !== undefined) await presets.mount(agentCtx, presetId);
        // Nobody attends a worker session, so a question would wait forever
        // (#13). A persistent session outlives one turn, so the handoff follows
        // the record's currently active job instead of this turn's job object.
        const job = () => rec.activeJob;
        installWorkerQuestionHandoff(agentCtx, job, () => this.publish());
        this.installRecordEventListeners(rec, agentCtx);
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
  async runPersistentAttempt(rec, job, {
    attemptCwd, attemptSessionId, presetId, perm, allowDegrade, reuseHandle, task,
  }) {
    let handle = reuseHandle ? rec.handle : null;
    // Attempt-scoped ACL state (see the one-shot `runAttempt`): `_aclDegrading`
    // must start false or an ordinary failure on this turn would be mistaken for
    // a relocation in progress.
    job.aclDetected = false;
    job._allowAutoDegrade = Boolean(allowDegrade && perm.permission === 'auto');
    job._aclDegrading = false;
    try {
      if (handle === null) {
        handle = await this.openAgentHandle(rec, { attemptCwd, attemptSessionId, presetId, turnJob: job });
      } else {
        job.handle = handle;
      }
      // `_aborting` also stands aside: a takeover opened its teardown while the
      // handle was being created, and that path owns the runtime now.
      if (job.settled || job._aborting || job.status === 'needs_input' || job.status === 'cancelled') return { aclFailed: false };
      try {
        // Group the worker session under the workspace of its cwd, exactly as
        // the one-shot path does, so a persistent worker stays visible there.
        const registry = this.ctx.get('workspaceRegistry');
        if (registry !== undefined) {
          const ws = (await registry.resolveByPath(attemptCwd)) ?? (await registry.create(attemptCwd));
          await ws.attachSession(attemptSessionId);
        }
      } catch (err) {
        this.ctx.logger?.warn?.(`dsh-crew: workspace attach failed for ${attemptCwd}: ${err?.message ?? err}`);
      }
      await handle.agent.whenIdle();
      if (typeof handle?.agent?.session?.append !== 'function') {
        throw new Error('agent session does not support sandbox/mode append');
      }
      // Newer DSH agent runtimes fix the step's {provider, model, reasoningEffort}
      // during step preparation and reject an `agent/request` override that differs
      // from it. Sync `agent.model.select()` before `followup()` so cross-turn tier,
      // model, or effort switches take effect cleanly on both live and resumed handles.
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
      // Sandbox level is a per-turn choice on a persistent session: append the
      // new mode before the followup so this turn runs under it.
      await handle.agent.session.append('sandbox/mode', { mode: perm.effective_sandbox_mode });
      job.permission = perm.permission;
      job.effective_sandbox_mode = perm.effective_sandbox_mode;
      handle.agent.followup(userMessage(task));
      await handle.agent.whenIdle();
      // Fix #1 shared by both runners: a turn that was cancelled, stalled or
      // aborted while `whenIdle()` was pending must NOT write a terminal state
      // of its own. Without this guard the late write-back clobbered the
      // `cancelled` status, and on a persistent session it could do so after a
      // SUCCESSOR turn had already claimed the record.
      if (!this.stillOwnsTurn(rec, job) || job.settled || job._aborting) return { aclFailed: false };
      // A DEGRADING turn is the third case: the Windows ACL failure came first
      // and the worker then asked for escalation, so the approval fast path
      // cancelled this runtime instead of failing the turn. That cancellation
      // wakes `whenIdle()` here; the turn is handed back to `run()`, which
      // relocates it onto a temporary git worktree. Clear the flag FIRST so the
      // retried attempt can fail normally.
      if (
        !job.settled && !job._aborting && job.status !== 'cancelled' && this.stillOwnsTurn(rec, job)
        && job._aclDegrading === true && allowDegrade && perm.permission === 'auto'
      ) {
        job._aclDegrading = false;
        job._allowAutoDegrade = false;
        job.blockedAction = null;
        if (rec.handle === handle) rec.handle = null;
        job.handle = null;
        await this.disposeJobHandle(job, handle);
        return { aclFailed: true };
      }
      if (job.status !== 'needs_input' && job.status !== 'cancelled') {
        job.result = job.texts.at(-1) ?? '';
        job.status = job.stopReason === 'completed' ? 'done' : 'failed';
      }
      if (job.status === 'failed' && !job.error) job.error = `turn ended: ${job.stopReason ?? 'unknown'}`;
      await this.ctx.sessions.flush(handle.agent.session);
    } catch (err) {
      if (detectWindowsAclFailure(err)) job.aclDetected = true;
      // `_aclDegrading` decides on its own: the cancellation the approval fast
      // path issued arrives HERE as a plain throw, and the ACL failure that made
      // us degrade is what must decide the outcome.
      const isAcl = job._aclDegrading === true
        || job.aclDetected === true
        || detectWindowsAclFailure([job.error, job.reasonDetail, err]);
      if (job.settled || job._aborting || job.status === 'cancelled') return { aclFailed: false };
      if (this.stillOwnsTurn(rec, job) && allowDegrade && perm.permission === 'auto' && isAcl) {
        // The caller rebuilds this turn on a worktree, so this runtime is done.
        job._aclDegrading = false;
        job._allowAutoDegrade = false;
        job.blockedAction = null;
        if (rec.handle === handle) rec.handle = null;
        job.handle = null;
        await this.disposeJobHandle(job, handle);
        return { aclFailed: true };
      }
      if (!reuseHandle) {
        if (rec.handle === handle) rec.handle = null;
        job.handle = null;
        await this.disposeJobHandle(job, handle);
      }
      throw err;
    }

    const isAcl = job._aclDegrading === true
      || job.aclDetected === true
      || detectWindowsAclFailure([job.error, job.reasonDetail]);
    // A turn that COMPLETED successfully must NEVER be degraded into a worktree:
    // degradation discards the runtime and throws away everything the turn just
    // produced in the caller's workspace. Only a FAILED turn may be retried
    // elsewhere. (Before this guard, an `auto` turn that merely read a file
    // containing ACL source text and then completed was relocated.)
    // `_aclDegrading` counts as failed for the same reason as in the catch above.
    if (
      !job.settled && !job._aborting && job.status !== 'cancelled' && this.stillOwnsTurn(rec, job)
      && (job._aclDegrading === true || job.status === 'failed')
      && allowDegrade && perm.permission === 'auto' && isAcl
    ) {
      job._aclDegrading = false;
      job._allowAutoDegrade = false;
      job.blockedAction = null;
      if (rec.handle === handle) rec.handle = null;
      job.handle = null;
      await this.disposeJobHandle(job, handle);
      return { aclFailed: true };
    }
    return { aclFailed: false };
  }

  /**
   * Create a turn job on a record and start running it.
   *
   * Dynamic switching happens here, before the turn runs: tier/effort move the
   * record's `selectionRef.current` (the model-selection hooks read it per
   * request) and the sandbox mode is re-appended by the attempt itself.
   */
  startPersistentTurn(rec, spec) {
    const cfg = this.getConfig?.() ?? {};
    const tier = nonBlank(spec.tier) ?? rec.tier ?? 'flash';
    if (!TIERS.includes(tier)) {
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
    // Claim this record for the new turn. The epoch is monotonic, so a zombie
    // callback from an earlier turn can always tell it no longer owns the
    // record — object identity alone cannot, because a settled job's late
    // `finally` still holds a reference to the job it ran.
    rec.turnEpoch += 1;
    const turnEpoch = rec.turnEpoch;

    const resolvedStallTimeoutSec = resolveStallTimeoutSec([
      { value: spec.stall_timeout_sec },
      { value: spec.stallTimeoutSec },
      { value: rec.stallTimeoutSec },
      { value: cfg.stall_timeout_sec },
      { value: this.stallTimeoutSec },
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

    const job = {
      id: `hub-${this.nextId++}-${Date.now().toString(36)}`,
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
      // Same three ACL flags the one-shot job carries (see spawnOneShot): both
      // runners and the approval fast path read them off the job, so the two
      // dispatch paths must expose the SAME shape or one of them would treat
      // `undefined` as "degradation allowed".
      _allowAutoDegrade: false,
      _aclDegrading: false,
      tokens: { input: 0, output: 0, reasoning: 0 },
      startedAt: new Date().toISOString(), endedAt: null,
      result: null, error: null, stopReason: null, handle: rec.handle, waiters: [], texts: [],
      watchdogTimer: null,
      // Terminal-state gate + teardown bookkeeping (see settleJob).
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
      // Same settlement-time offload knobs as a one-shot job.
      report_dir: nonBlank(spec.report_dir),
      inline_max_chars: resolveOffloadInlineMaxChars(spec.inline_max_chars, spec.inlineMaxChars),
      inline_limit: resolveOffloadInlineLimit(spec.inline_limit, spec.inlineLimit),
      _disposers: [],
    };
    this.jobs.set(job.id, job);
    rec.activeJob = job;
    this.armTurnWatchdog(rec, job, spec);
    // ORTHOGONAL to the wall-clock watchdog above: this one bounds SILENCE, not
    // elapsed time, and both stay armed for the whole turn.
    this.armStallWatchdog(job, rec);

    const worktreeFn = spec.createWorktree ?? this.createWorktree ?? createTempWorktree;

    const run = async () => {
      const first = await this.runPersistentAttempt(rec, job, {
        attemptCwd: rec.effectiveCwd,
        attemptSessionId: rec.dshSessionId,
        presetId: rec.preset ?? undefined,
        perm,
        allowDegrade: perm.permission === 'auto' && rec.isolation !== 'git-worktree',
        reuseHandle: rec.handle !== null,
        task,
      });
      if (!first.aclFailed || job.settled || job._aborting || job.status === 'cancelled' || rec.isolation === 'git-worktree') return;

      // Windows ACL failure under `permission: "auto"`: keep serving the same
      // visible session_id from a temporary git worktree. rec.sessionId and
      // rec.cwd stay put — they are the caller's identity and comparison base.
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
      // Record the degradation BESIDE the worktree, so a hub restart can
      // re-attach to it instead of silently resuming the original cwd and
      // hiding every uncommitted file the worker produced here. Best effort:
      // a marker that cannot be written must never fail a live turn.
      writeWorktreeMarker({
        worktreePath: rec.worktreePath,
        facts: {
          sessionId: rec.sessionId,
          dshSessionId: rec.dshSessionId,
          worktreePath: rec.worktreePath,
          effectiveCwd: rec.effectiveCwd,
          // The CALLER-FACING cwd the session is locked to. Without it a restart
          // could not re-validate the caller's workspace and would silently
          // unlock the session (a resume with any other cwd would succeed).
          cwd: rec.cwd,
          isolation: rec.isolation,
          degradedFrom: rec.degradedFrom,
        },
      });
      if (rec.handle !== null) {
        const staleHandle = rec.handle;
        rec.handle = null;
        await this.disposeJobHandle(job, staleHandle);
      }
      // A settled or cancelled turn — or one whose takeover already started
      // (`_aborting`) — must not be revived into `running` for a retry: the
      // terminal state written by cancel/stall/abort stands.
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
      // The retry is a FRESH attempt on a worktree: whatever ACL state the
      // failed attempt left behind is cleared, and degradation is NOT offered
      // again (`allowDegrade: false` below). A second degrade would loop.
      job.aclDetected = false;
      job._aclDegrading = false;
      job._allowAutoDegrade = false;
      job._pendingWriteCalls.clear();
      job.texts = [];
      // The retry is a fresh runtime: its no-event budget restarts here.
      this.armStallWatchdog(job, rec);
      this.publish();
      await this.runPersistentAttempt(rec, job, {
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
        // A settled job already wrote its terminal state; a late throw must not
        // rewrite it (the job's own `finally` still runs and finishes cleanly).
        // An aborting job is being taken down by a takeover that owns that
        // state — this catch must not touch it either.
        if (job.settled || job._aborting) return;
        if (this.stillOwnsTurn(rec, job) && job.status === 'running') job.status = 'failed';
        job.error = job.error ?? (err?.message ?? String(err));
      })
      .finally(() => {
        // A0/A1: a zombie turn (one that timed out and settled later) must not
        // touch the record at all — a successor may own it by now. The job's own
        // bookkeeping still finishes, so a caller waiting on it is released.
        // `settleJob` re-checks ownership itself, so a stale turn cannot reclaim
        // a record that was handed on.
        // Both timers are disarmed unconditionally: no watchdog may outlive the
        // turn, even one whose terminal state a takeover already wrote.
        this.clearTurnWatchdog(job);
        this.clearStallWatchdog(job);
        // The takeover (stall / approval abort / cancel) sets `_aborting` before
        // its asynchronous teardown and `agent.cancel()` may resolve the pending
        // `whenIdle()`, so this `finally` can run while that teardown is still in
        // flight. The takeover owns the terminal state then; settling here would
        // overwrite its 'stalled'/'approval_required' stopReason and error.
        if (job._aborting) return;
        settleJob(this, job, {
          status: job.status === 'running' ? 'failed' : job.status,
          error: job.error ?? undefined,
          result: job.status === 'needs_input' ? job.result : (job.texts.at(-1) ?? ''),
          rec,
        });
      });
    return job;
  }

  /** Cancel one turn's watchdog timer (idempotent, safe on a fired timer). */
  clearTurnWatchdog(job) {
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
  stillOwnsTurn(rec, job) {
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
   *
   * WAIT IS RESOLVED IN THIS ORDER and recorded on the job as `watchdogMs`/
   * `watchdogSource`, so an operator (and a test) can see WHICH budget actually
   * armed it instead of inferring it from a wall clock:
   *
   *   1. `spec.turnTimeoutMs` — the per-turn budget the caller computed from its
   *      own `timeout_seconds` (see src/server.mjs). This is the fix for the
   *      hard 30-minute cap: a caller allowed 2 h must not be killed at 30 min.
   *   2. `this.persistentTurnTimeoutMs` — the hub's own configured default.
   *   3. `DEFAULT_PERSISTENT_TURN_TIMEOUT_MS` — the fallback for a caller that
   *      names no budget at all.
   *
   * `0`/negative disables it; an unusable value at one level falls through to
   * the next (see resolveTurnTimeoutMs) rather than disabling the watchdog by
   * accident.
   */
  armTurnWatchdog(rec, job, spec = {}) {
    const { ms, source } = resolveTurnTimeoutMs([
      { value: spec.turnTimeoutMs, source: 'turn' },
      { value: this.persistentTurnTimeoutMs, source: 'config' },
    ]);
    // Always record the resolved budget, including a disabled one, so the value
    // a caller asked for is observable without waiting for the timer.
    job.watchdogMs = ms;
    job.watchdogSource = source;
    if (!Number.isFinite(ms) || ms <= 0) return;
    job.watchdogTimer = setTimeout(() => this.fireTurnWatchdog(rec, job, ms), ms);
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
  fireTurnWatchdog(rec, job, ms) {
    // A newer turn may already own the record (the hung turn was superseded).
    // Then this timer is a stale no-op — it must not touch anything.
    // A job whose takeover is already in progress (`_aborting`) is likewise
    // skipped: whoever set that flag owns the terminal state and the handle.
    if (!this.stillOwnsTurn(rec, job) || job.settled || job._aborting) {
      this.clearTurnWatchdog(job);
      return;
    }
    this.clearTurnWatchdog(job);
    const minutes = Math.round((ms / 60_000) * 10) / 10;
    try { job.handle?.agent?.cancel?.({ kind: 'timeout', reason: 'persistent-turn-timeout' }); } catch {}
    // The terminal state goes through the same idempotent gate as every other
    // path: this also disarms the no-event watchdog, so a turn reclaimed here
    // can never be taken down a SECOND time by the stall guard (which would
    // dispose the handle this path deliberately keeps). Semantics are unchanged:
    // the same status/stopReason/error are written, the record is released, and
    // the waiters are woken.
    settleJob(this, job, {
      status: 'failed',
      stopReason: 'timeout',
      error: `persistent turn timed out after ${ms} ms (${minutes} min): the worker never settled, so the hub reclaimed the session. The session itself is intact and returned to idle — the next turn on this session_id is accepted; retry the task, or close the session with dsh_session_close if it should be abandoned.`,
      rec,
    });
  }

  /** Open a NEW persistent session and run its first turn. */
  async spawnPersistentSession(spec = {}) {
    const tier = nonBlank(spec.tier) ?? 'flash';
    if (!TIERS.includes(tier)) throw new Error(`unknown tier "${tier}"`);
    const cfg = this.getConfig?.() ?? {};
    // Same single resolver every other entry point uses: spec -> cfg -> 'max'.
    const effort = resolveDefaultEffort(spec.effort, cfg);
    // Validate the permission, ceiling and cwd before touching any runtime.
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
    // Issue #1: checked BEFORE the session record is inserted below, so a
    // refused route leaves no half-created session behind.
    assertBindingAllowed({ provider, model }, cfg);
    await this.ctx.get('loader')?.await();
    const presets = this.ctx.get('agentPresets');
    const wanted = resolveEffectivePreset({ preset: spec.preset, tier, config: cfg });
    const presetId = presets === undefined
      ? undefined
      : (await presets.resolve(!wanted || wanted === 'default' ? undefined : wanted)).id;
    const effectivePreset = presetId ?? wanted;
    // The external identity IS the first underlying session id, so a Hub
    // restart can map session_id -> persisted log without extra bookkeeping.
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
    this.persistentSessions.set(sessionId, rec);
    rec.status = 'running';
    try {
      return await this.startPersistentTurn(rec, { ...spec, tier, effort, provider, model, permission: perm.permission });
    } catch (err) {
      if (rec.activeJob === null) this.persistentSessions.delete(sessionId);
      rec.status = 'idle';
      throw err;
    }
  }

  /**
   * The canonical preset id a caller's `preset` names.
   *
   * `"default"` is the documented way to name the host's DEFAULT preset, but the
   * host resolves it to a real id (`standard`, `fast-coder`, …). A session whose
   * first turn named `"default"` is therefore locked to THAT id, and a later turn
   * that names `"default"` again is naming the very same composition — comparing
   * the two as literal strings reported SESSION_PRESET_MISMATCH for a perfectly
   * valid continuation.
   *
   * Both sides are canonicalised here, at the hub layer, because
   * `persistent-sessions.mjs` deliberately has no service access (it is a pure,
   * dependency-free module). The LOCKED side is already canonical: creation
   * stores the id the service resolved, and `'default'` maps to "whatever the
   * service says the default is" — that is the same id. So canonicalising the
   * caller's name is enough, and `validateSessionTurnBinding` keeps comparing
   * literal strings so it cannot be weakened by accident: a genuinely DIFFERENT
   * real preset still resolves to a different id and still throws.
   *
   * Returns the trimmed literal when the hub has no preset service (then nothing
   * could have been resolved at creation either, so the literal IS the locked
   * value), and `null` for a blank/absent name (tolerant inheritance).
   */
  async canonicalPresetId(value) {
    const wanted = nonBlank(value);
    if (wanted === null) return null;
    const presets = this.ctx.get('agentPresets');
    if (presets === undefined || typeof presets.resolve !== 'function') return wanted;
    try {
      // `'default'` is resolved the same way creation resolves it: "the default",
      // i.e. no explicit id at all.
      const resolved = await presets.resolve(wanted === 'default' ? undefined : wanted);
      return nonBlank(resolved?.id) ?? wanted;
    } catch (err) {
      // Resolution failing must not turn a valid continuation into a mismatch
      // silently: fall back to the literal, which then fails closed (and loud)
      // exactly as it did before this canonicalisation existed.
      this.ctx.logger?.warn?.(`dsh-crew: preset ${JSON.stringify(wanted)} could not be resolved: ${err?.message ?? err}`);
      return wanted;
    }
  }

  /** Append one turn to an existing persistent session. */
  async spawnPersistentTurn(spec = {}) {
    this.notifyActivity();
    const sessionId = nonBlank(spec.sessionId);
    if (sessionId === null) {
      throw new HubRequestError('session_id is required', { status: 400, code: 'INVALID_PERSISTENT_ARGS' });
    }
    const rec = this.persistentSessions.get(sessionId) ?? await this.recoverPersistentSession(sessionId, spec);
    if (rec.status === 'running') {
      throw new HubRequestError('session is busy', { status: 409, code: 'SESSION_BUSY' });
    }
    // A follow-up turn takes its cwd from the caller, so it needs the same
    // absolute-path guard the creating turn and the resume path already have:
    // a relative cwd would resolve against whatever process the hub happens to
    // be, i.e. a different workspace than the caller meant, and the locked-cwd
    // comparison below would then be made against a path that never named one.
    if (spec.cwd !== undefined && !isAbsoluteCwd(spec.cwd)) {
      throw new HubRequestError('cwd must be an absolute path', { status: 400, code: 'INVALID_CWD' });
    }
    // cwd is locked; preset is inherited unless the caller names one explicitly.
    // The explicit name is canonicalised through the preset service first, so
    // `"default"` compares equal to the real id it resolved to at creation while
    // a genuinely different preset still compares unequal.
    validateSessionTurnBinding({
      expectedCwd: rec.cwd,
      actualCwd: spec.cwd,
      expectedPreset: rec.preset,
      explicitPreset: await this.canonicalPresetId(spec.preset),
    });
    // Reservation is synchronous: a concurrent turn cannot slip in between the
    // busy check above and this write.
    rec.status = 'running';
    try {
      return await this.startPersistentTurn(rec, spec);
    } catch (err) {
      rec.status = 'idle';
      throw err;
    }
  }

  /** Resume one persisted session after a Hub restart, or fail with SESSION_RESUME_FAILED. */
  async recoverPersistentSession(sessionId, spec = {}) {
    if (this.closedSessions.has(sessionId)) {
      throw new HubRequestError('session is closed', { status: 409, code: 'SESSION_CLOSED' });
    }
    const inFlight = this.resumeInFlight.get(sessionId);
    if (inFlight !== undefined) return inFlight;
    const resume = this.recoverPersistentSessionOnce(sessionId, spec)
      .finally(() => {
        if (this.resumeInFlight.get(sessionId) === resume) this.resumeInFlight.delete(sessionId);
      });
    this.resumeInFlight.set(sessionId, resume);
    return resume;
  }

  async recoverPersistentSessionOnce(sessionId, spec = {}) {
    const fail = (detail) => new HubRequestError(
      `cannot resume persistent session ${sessionId}: ${detail}`,
      { status: 409, code: 'SESSION_RESUME_FAILED' },
    );
    if (typeof this.ctx?.agents?.resume !== 'function') throw fail('this hub has no agent resume support');
    if (!isAbsoluteCwd(spec.cwd)) throw fail('cwd must be an absolute path to resume a session');
    const cwdPath = canonicalCwd(spec.cwd);
    const cfg = this.getConfig?.() ?? {};
    const tier = nonBlank(spec.tier) ?? nonBlank(cfg.default_tier) ?? 'flash';
    const effort = resolveDefaultEffort(spec.effort, cfg);
    const bound = resolveTierBinding(tier, cfg);
    const provider = nonBlank(spec.provider) ?? bound.provider;
    const model = nonBlank(spec.model) ?? bound.model;
    // Issue #1: the resume path is reachable straight from HTTP, and resuming a
    // persisted log onto a route this plugin never configured is exactly the
    // bypass the guard exists for. Runs before `agents.resume()`.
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

    // An `auto` degradation is DURABLE. The worktree path is deterministic
    // (`%TEMP%\dsh-crew-worktrees\<session_id>`), so a worktree that still exists
    // after the restart is proof that this session was degraded — and resuming
    // the ORIGINAL id on the ORIGINAL cwd would silently hide every uncommitted
    // file the worker produced in it. Re-attach to `<id>-wt` on the recorded
    // worktree cwd instead. See permission-policy.mjs for the marker contract.
    const persistedWorktree = detectPersistedWorktree({
      sessionId,
      baseDir: spec.worktreeBaseDir ?? this.worktreeBaseDir,
    });
    if (persistedWorktree !== null) {
      rec.worktreePath = persistedWorktree.worktreePath;
      rec.effectiveCwd = persistedWorktree.cwd;
      rec.isolation = nonBlank(persistedWorktree.facts?.isolation) ?? 'git-worktree';
      // `degradedFrom` is the sandbox mode the degradation moved AWAY from. The
      // marker records it; a marker that predates the field cannot invent it, and
      // `auto` always maps to `workspace-write`, so that is the honest fallback.
      rec.degradedFrom = nonBlank(persistedWorktree.facts?.degradedFrom) ?? 'workspace-write';
      // The degraded runtime has its OWN underlying session id, so the log that
      // must be resumed is the worktree one, not the caller-facing id.
      rec.dshSessionId = `${sessionId}-wt`;
      // THE LOCKED WORKSPACE STILL APPLIES. On a degraded session the persisted
      // log's header records the WORKTREE cwd, so the header check below cannot
      // speak for the original workspace — the marker's `cwd` is the only record
      // of it. Without this check a hub restart silently unlocked the session:
      // resuming the same session_id with ANY other cwd succeeded and overwrote
      // `rec.cwd`, where a live (non-restarted) hub correctly refused with
      // SESSION_CWD_MISMATCH. Validated here, before any runtime is built, so a
      // refusal costs nothing and leaves no handle behind.
      const lockedCwd = nonBlank(persistedWorktree.facts?.cwd);
      if (lockedCwd !== null) {
        try {
          validateSessionTurnBinding({ expectedCwd: lockedCwd, actualCwd: cwdPath });
        } catch (err) {
          throw fail(err?.message ?? String(err));
        }
        // Keep the record's comparison baseline on the LOCKED workspace, never on
        // whatever cwd this particular resume request happened to carry.
        rec.cwd = canonicalCwd(lockedCwd) ?? lockedCwd;
      }
      this.ctx.logger?.info?.(
        `dsh-crew: resuming degraded persistent session ${sessionId} on its worktree ${persistedWorktree.worktreePath}`,
      );
    }
    // The cwd the persisted log must agree with: the worktree's when degraded,
    // the caller's original baseline otherwise.
    const resumeCwd = persistedWorktree === null ? cwdPath : canonicalCwd(persistedWorktree.cwd) ?? cwdPath;

    let handle;
    try {
      handle = await this.ctx.agents.resume({
        resumeSessionId: rec.dshSessionId,
        agentOptions: this.agentOptionsFor(rec),
        setup: async (agentCtx) => {
          // The persisted log is the authority on where and under what preset
          // this session ran; a mismatch means resuming would silently run the
          // caller's task in the wrong workspace or composition. The caller's
          // name is canonicalised first, for the same reason as on a live turn:
          // `"default"` names the preset the log's real id resolved from.
          try {
            const session = agentCtx?.agent?.session;
            validateSessionTurnBinding({
              expectedCwd: session?.header?.cwd,
              actualCwd: resumeCwd,
              expectedPreset: resolvePersistedSessionPreset(session),
              explicitPreset: await this.canonicalPresetId(spec.preset),
            });
          } catch (err) {
            throw fail(err?.message ?? String(err));
          }
          installModelSelection(agentCtx, rec.selectionRef);
          const presets = this.ctx.get('agentPresets');
          const persistedPreset = resolvePersistedSessionPreset(agentCtx?.agent?.session) ?? rec.preset ?? undefined;
          if (persistedPreset !== undefined && persistedPreset !== null) rec.preset = persistedPreset;
          if (presets !== undefined && persistedPreset !== undefined && persistedPreset !== null) {
            await presets.mount(agentCtx, persistedPreset);
          }
          const jobOrGetter = () => rec.activeJob;
          installWorkerQuestionHandoff(agentCtx, jobOrGetter, () => this.publish());
          this.installRecordEventListeners(rec, agentCtx);
        },
      });
    } catch (err) {
      if (err instanceof HubRequestError && err.code === 'SESSION_RESUME_FAILED') throw err;
      throw fail(err?.message ?? String(err));
    }
    // A close can land while `agents.resume()` is in flight, and inserting the
    // record unconditionally here would REVIVE a session the caller just
    // destroyed — resurrecting a closed id is the one thing the tombstone exists
    // to prevent. Re-check after the await: dispose the runtime we just built and
    // refuse, instead of leaking a hidden live agent for a closed session.
    if (this.closedSessions.has(sessionId)) {
      await this.disposeJobHandle(null, handle);
      this.publish();
      throw new HubRequestError('session is closed', { status: 409, code: 'SESSION_CLOSED' });
    }
    rec.handle = handle;
    // Continue the turn counter from the persisted log instead of restarting at 1.
    rec.turns = countSettledTurns(handle?.agent?.session);
    rec.preset = resolvePersistedSessionPreset(handle?.agent?.session) ?? rec.preset ?? null;
    rec.lastActiveAt = Date.now();
    // Report the recovered degradation instead of reverting silently: a caller
    // that resumes a degraded session must be able to SEE that it is running on
    // a worktree (the same facts the live degradation reports on the job view).
    if (persistedWorktree !== null) rec.recoveredDegradation = true;
    this.persistentSessions.set(sessionId, rec);
    return rec;
  }

  /** Remember a closed id so no later turn (or restart recovery) revives it. */
  rememberClosedSession(sessionId, reason) {
    this.closedSessions.set(sessionId, { closedAt: Date.now(), reason: reason ?? null });
    while (this.closedSessions.size > CLOSED_SESSIONS_LIMIT) {
      const oldest = this.closedSessions.keys().next();
      if (oldest.done) break;
      this.closedSessions.delete(oldest.value);
    }
  }

  /**
   * Destroy one persistent session. The map mutation and the tombstone happen
   * synchronously (so `reapIdleSessions` can be driven from a test); only the
   * runtime teardown is awaited.
   */
  async closePersistentSession(sessionId, { reason } = {}) {
    const rec = this.persistentSessions.get(sessionId);
    let handle = null;
    if (rec !== undefined) {
      rec.status = 'closed';
      rec.lastActiveAt = Date.now();
      handle = rec.handle;
      rec.handle = null;
      const active = rec.activeJob;
      rec.activeJob = null;
      if (active !== null && active !== undefined) {
        // Nothing may fire for a closed session — neither watchdog may outlive
        // it. `settleJob` also releases every caller blocked on `?wait=`: a
        // closed session's turn would otherwise leave them waiting forever.
        this.clearTurnWatchdog(active);
        this.clearStallWatchdog(active);
        // Only a genuinely unfinished turn is rewritten: a turn that already
        // settled (or already failed on its own terms) keeps its own record.
        if (!active.settled && (active.status === 'running' || active.status === 'needs_input')) {
          if (!active._aborting) {
            try { active.handle?.agent?.cancel?.({ kind: 'user' }); } catch {}
          }
          settleJob(this, active, { status: 'cancelled', stopReason: 'cancelled', error: 'session closed', rec });
        } else if (!active.settled) {
          // Still released, but without inventing a cancellation: the job's own
          // terminal state stands. `settleJob` is what wakes `?wait=` callers.
          settleJob(this, active, { status: active.status, rec });
        }
      }
      this.persistentSessions.delete(sessionId);
    }
    this.rememberClosedSession(sessionId, reason);
    if (handle !== null) await this.disposeJobHandle(null, handle);
    this.publish();
    return { session_id: sessionId, closed: true };
  }

  listPersistentSessions() {
    return [...this.persistentSessions.values()].map((rec) => summarizePersistentSession(rec));
  }

  /**
   * Close sessions idle past the configured timeout. Never touches a running
   * session, and an explicit `false` in the panel disables reaping entirely.
   */
  reapIdleSessions(now = Date.now()) {
    const cfg = this.getConfig?.() ?? {};
    if (cfg?.persistent_session_idle_timeout_enabled === false) return [];
    const minutes = clampIdleMinutes(cfg?.persistent_session_idle_timeout_minutes);
    const timeoutMs = minutes * 60_000;
    const closed = [];
    for (const rec of [...this.persistentSessions.values()]) {
      if (rec.status === 'running') continue;
      const idleSince = typeof rec.lastActiveAt === 'number' ? rec.lastActiveAt : now;
      if (now - idleSince < timeoutMs) continue;
      closed.push(rec.sessionId);
      this.closePersistentSession(rec.sessionId, { reason: 'idle-timeout' }).catch((err) => {
        this.ctx?.logger?.warn?.(`dsh-crew: idle session close failed: ${err?.message ?? err}`);
      });
    }
    return closed;
  }

  /**
   * Cancel one job by request.
   *
   * `needs_input` is cancellable exactly like `running`: a job parked on a
   * question nobody will answer would otherwise be un-cancellable, i.e. it
   * would hold its handle until the hub died.
   *
   * The terminal state is written through `settleJob`, which is what makes a
   * cancel win the race against a turn that settles a moment later (and what
   * releases a caller blocked in `?wait=`). Only then is the runtime torn down,
   * under the registry's dispose budget: a dispose that hangs must not keep the
   * cancel response hostage.
   */
  async cancel(id) {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    if (job.settled) return job;
    if (job.status !== 'running' && job.status !== 'needs_input') return job;
    const rec = job.persistent === true ? this.persistentSessions.get(job.sessionId) : undefined;
    if (!job._aborting) {
      // Signal cancellation to both persistent and one-shot runtimes so an
      // active tool/command aborts immediately rather than waiting out dispose().
      try { job.handle?.agent?.cancel?.({ kind: 'user' }); } catch {}
    }
    job._aborting = true;
    settleJob(this, job, { status: 'cancelled', stopReason: 'cancelled', error: 'cancelled by request', rec });
    if (rec === undefined) {
      const handle = job.handle;
      job.handle = null;
      await this.disposeJobHandle(job, handle);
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
      // EVERY unfinished job is settled here, not just the `running` ones: a
      // job parked in `needs_input` never settles on its own, and leaving it
      // live means `GET /jobs/:id?wait=` blocks until the caller gives up. The
      // handles are torn down under the same bounded budget so one hung runtime
      // cannot hang the whole shutdown.
      if (job.settled) continue;
      // Only a job that is still LIVE needs settling here. A job that already
      // reached a terminal status (a timed-out turn, a failed attempt whose
      // `finally` has not run yet) keeps the state it honestly reported.
      if (job.status !== 'running' && job.status !== 'needs_input') continue;
      job._aborting = true;
      settleJob(this, job, { status: 'cancelled', stopReason: 'hub_disposed', error: 'hub disposed' });
      const handle = job.handle;
      job.handle = null;
      await this.disposeJobHandle(job, handle);
    }
    this.publish();
  }
}

/** Minutes for the idle reaper, clamped to the documented 1..1440 range. */
function clampIdleMinutes(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_IDLE_TIMEOUT_MINUTES;
  return Math.min(MAX_IDLE_TIMEOUT_MINUTES, Math.max(1, Math.round(n)));
}

// ---------- loopback route helpers (pattern from dsh-noema) ----------

function isIpv4Loopback(a) { return /^127(\.\d{1,3}){3}$/.test(a); }
function isLoopbackAddress(address) {
  if (!address) return false;
  const n = address.toLowerCase().split('%', 1)[0];
  if (n === '::1' || isIpv4Loopback(n)) return true;
  if (!n.startsWith('::ffff:')) return false;
  return isIpv4Loopback(n.slice(7));
}
/**
 * True when the request declares a JSON body.
 *
 * A `; charset=utf-8` suffix is accepted (that is still application/json); a
 * `text/plain` body is not. This is the ONE check every state-mutating POST
 * route uses, so a body cannot arrive through a browser "simple request" that
 * skips a CORS preflight: a cross-origin `text/plain` POST is delivered without
 * any preflight, and without this guard a hostile page could drive this hub.
 * `application/x-www-form-urlencoded` and `multipart/form-data` are simple
 * requests too, so they are refused the same way.
 */
function hasJsonContentType(req) {
  const raw = req?.headers?.['content-type'];
  if (typeof raw !== 'string') return false;
  const mediaType = raw.split(';', 1)[0].trim().toLowerCase();
  return mediaType === 'application/json';
}

/** The uniform 415 refusal for a mutating POST without a JSON body. */
function requireJsonContentType(res, req) {
  if (hasJsonContentType(req)) return false;
  sendJson(res, 415, {
    ok: false,
    error: 'application/json required: state-mutating requests must declare content-type: application/json',
    code: 'UNSUPPORTED_MEDIA_TYPE',
  });
  return true;
}

/**
 * The uniform refusal for a WRITE dispatch that arrives while a managed hub is
 * draining.
 *
 * 503 rather than 4xx on purpose: the request is well-formed and the caller did
 * nothing wrong — this hub is retiring, so the honest answer is "not right now,
 * ask someone else". `HUB_SHUTTING_DOWN` is the stable code the MCP layer
 * branches on to re-discover a hub instead of surfacing a generic error.
 *
 * Only reachable on a managed hub: a manual Desktop or manual `dsh web` instance
 * never drains, so this refusal cannot appear there.
 */
function sendShuttingDown(res) {
  sendJson(res, 503, {
    ok: false,
    error: 'managed hub is shutting down',
    code: 'HUB_SHUTTING_DOWN',
  });
}

/**
 * Does this request come from loopback AND claim a loopback Host?
 *
 * Two independent checks, both required:
 *
 *   1. the peer socket address really is loopback (`isLoopbackAddress`), and
 *   2. the `Host` header names a loopback authority.
 *
 * (2) is a DNS-rebinding defence: a hostile page can resolve `evil.com` to
 * 127.0.0.1 and then talk to this hub with a loopback peer address, but its
 * request still carries `Host: evil.com`. Parsing the header naively used to
 * break this in three ways that all granted access:
 *
 *   - `[::1]:3080` — splitting on ':' yielded `'['`, and the IPv6 literal is
 *     what a browser sends for http://[::1]:port;
 *   - `evil.com@127.0.0.1` — the userinfo form, which `new URL` reads as
 *     hostname `127.0.0.1` while the authority is plainly not loopback;
 *   - `127.0.0.1/x`, `127.0.0.1#@evil` — a path/query/fragment smuggled into
 *     the field, again parsing to loopback once the junk is stripped.
 *
 * So the header is parsed with the WHATWG URL parser (the same parser Node's
 * HTTP stack and every browser agree on) and required to be a BARE AUTHORITY:
 * no userinfo, no path, no query, no fragment. A header containing any of
 * `/ @ \ ? #` or whitespace is rejected outright before parsing, because those
 * characters make the "authority only" intent unprovable.
 *
 * Exported so the rule can be unit-tested directly instead of only through a
 * live HTTP route.
 */
export function isLoopbackRequest(req) {
  if (!isLoopbackAddress(req?.socket?.remoteAddress)) return false;
  const rawHost = typeof req?.headers?.host === 'string' ? req.headers.host.trim() : '';
  // Empty Host (HTTP/1.0) or one carrying userinfo/path/query/fragment/whitespace:
  // the authority cannot be trusted, so the request is not loopback.
  if (rawHost === '' || /[\s/@\\?#]/.test(rawHost)) return false;
  let url;
  try {
    url = new URL(`http://${rawHost}`);
  } catch {
    // Unparseable authority (`[::1]:bad`, garbage) is not loopback.
    return false;
  }
  // Defence in depth: the URL parser must have consumed the WHOLE header.
  if (url.username !== '' || url.password !== '') return false;
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') return false;
  // `new URL` keeps the brackets on an IPv6 literal: `[::1]:3080` -> hostname
  // `'[::1]'`, so both spellings have to be accepted.
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || isIpv4Loopback(host);
}
function sendJson(res, status, value, headers = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin',
    ...headers,
  });
  res.end(body);
}
/**
 * The panel is the authority on the active locale (DSH's setting may be unset,
 * leaving it to the browser), so it tags requests with ?lang= / body.lang and
 * the hub adopts it. Conversation-side paths with no request behind them —
 * pasted-image transcription — then follow the same language.
 */
function adoptLang(value) {
  if (value === 'zh' || value === 'en') setLang(value);
}

/**
 * `?wait` as a non-negative integer second count. Absent/empty means 0;
 * anything non-numeric, fractional or negative is null (HTTP 400) — a
 * garbage wait must be an error, never a silent no-wait (PATTERN-AUDIT D2:
 * `?wait=abc` used to return immediately with 200 OK because
 * Math.min(NaN, 600) is NaN and the wait promise resolved instantly).
 */
export function parseWaitSeconds(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (!/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n)) return null;
  return n;
}

/** A `0..max` integer millisecond/second knob; absent means 0, garbage is null. */
function parseBoundedInt(value, max) {
  if (value === undefined || value === null || value === '') return 0;
  if (!/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n)) return null;
  return Math.min(n, max);
}

/** Longest a single `/jobs/wait` slice may block (undici drops late headers). */
const MAX_JOBS_WAIT_SECONDS = 60;
/** Longest coalescing window an `any` wait may collect for. */
const MAX_JOBS_WAIT_COALESCE_MS = 30_000;

async function readBody(req, limit = 64 * 1024) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new Error('payload too large');
  }
  return body.trim() === '' ? {} : JSON.parse(body);
}

/**
 * `readBody` for a route whose failures carry a status: a malformed or
 * oversized body is the caller's mistake (400), not a server fault (500).
 */
async function readJsonBody(req, { limit } = {}) {
  try {
    return await readBody(req, limit);
  } catch (err) {
    throw new HubRequestError(err?.message ?? 'invalid request body', { status: 400, code: 'INVALID_JSON' });
  }
}

// ---------- plugin entry ----------

export async function apply(ctx) {
  seedLangFromHost(ctx);

  const hub = new WorkerRegistry(ctx);
  hub.getConfig = () => readGlobalConfig();

  const disposers = [];
  // The `inject(['webServer'])` scope owns its own route disposers. `webTeardown`
  // is how the managed shutdown hook reaches them.
  let webTeardown = null;
  let teardownRan = false;

  /**
   * Tear this plugin down exactly once.
   *
   * BOTH the Cordis disposer (the function `apply` returns) and the managed
   * shutdown hook call this, and on a retiring hub both really do run. Running
   * the effects twice would drop each route twice and — worse — re-run
   * `cleanupDiscovery` against a discovery record a successor hub may already
   * own. `disposers.reverse()` is destructive too, so a second pass would walk
   * an array the first pass already emptied.
   */
  const runTeardown = () => {
    if (teardownRan) return;
    teardownRan = true;
    try { webTeardown?.(); } catch { /* a route that cannot detach must not block the rest */ }
    for (const d of disposers.reverse()) { try { d(); } catch {} }
  };

  // ---------- managed hub lifecycle (opt-in, launcher-controlled) ----------
  //
  // Everything below is INERT unless THIS process was cold-started by the
  // managed launcher (DSHPLUGIN_CREW_MANAGED_HUB=1). A DSH Desktop profile or a
  // manually started `dsh web` therefore keeps every pre-v0.4.0 behaviour
  // exactly: it never retires itself, and it always publishes `hub.json`.
  const lifecycle = createManagedHubLifecycle({
    enabled: isManagedHubEnv(process.env),
    profile: process.env.DSHPLUGIN_CREW_HUB_PROFILE?.trim() || 'web',
    idleShutdownSec: readManagedIdleShutdownSec(
      process.env,
      readGlobalConfig().hub_idle_shutdown_sec ?? 300,
    ),
    // What counts as "the hub is in use": a live one-shot/persistent turn, or a
    // live persistent session pool member. A parked HTTP waiter is tracked by the
    // lifecycle itself (enterWaiter / leaveWaiter).
    getActivityCounts: () => ({
      runningJobs: [...hub.jobs.values()].filter((j) => j.status === 'running').length,
      activePersistentSessions: hub.persistentSessions.size,
    }),
    onShutdown: async () => {
      // Stop serving first (routes, discovery, tools), then tear down runtimes:
      // no client may observe a hub that answers without its discovery record,
      // and no job may outlive the process that owns it.
      runTeardown();
      await hub.dispose();
    },
    logger: ctx.logger,
  });
  hub.onActivity = () => lifecycle.touchActivity();

  // The singleton fence runs BEFORE any discovery write, any tool registration
  // and any route mount: a duplicate must leave the incumbent's records and
  // effects untouched. `hub.dispose()` releases the reaper timer the constructor
  // already armed, so a refused duplicate leaks nothing.
  if (lifecycle.isManaged()) {
    let fence;
    try {
      fence = await lifecycle.checkSingletonFence();
    } catch (err) {
      // An inconclusive fence is NOT permission to boot a second hub — but it is
      // also no reason to refuse to serve. The on-disk records still decide, and
      // the launcher's own boot lock already serialised cold starts.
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

  // Multimodal bridge: register describe_image / generate_image for the DS
  // model. Config is read per call so settings-page edits apply live.
  try {
    const { createMultimodalTools } = await import('../multimodal.mjs');
    for (const tool of createMultimodalTools(() => readGlobalConfig())) {
      disposers.push(ctx.effect(() => ctx.tools.register(tool), `dsh-crew: ${tool.name} tool`));
    }
  } catch (err) {
    ctx.logger?.warn?.(`dsh-crew: multimodal tools unavailable: ${err?.message ?? err}`);
  }

  // Vision route: image paste on the text-only DS models (admission adapter +
  // pre-step transcription).
  try {
    const { installVisionRoute } = await import('../vision-route.mjs');
    disposers.push(installVisionRoute(ctx, () => readGlobalConfig()));
  } catch (err) {
    ctx.logger?.warn?.(`dsh-crew: vision route unavailable: ${err?.message ?? err}`);
  }

  ctx.inject(['webServer'], (webCtx) => {
    const webServer = webCtx.webServer;
    const disposers = [];
    let publishedHubUrl = null;
    const hubStartedAt = new Date().toISOString();

    const publishHubUrl = (candidate) => {
      const normalized = normalizeLoopbackHubUrl(candidate);
      if (!normalized || normalized === publishedHubUrl) return;
      // A draining hub must not advertise itself again. The route handlers stay
      // mounted until the process exits, so a request could otherwise re-publish
      // a record AFTER `beginShutdown()` already removed it, and a client would
      // be routed to a port that is closing.
      if (lifecycle.isDraining()) return;
      try {
        if (lifecycle.isManaged()) {
          // A managed hub publishes ONLY its own record. `hub.json` belongs to
          // whatever DSH Desktop instance the user is running beside it, and
          // overwriting that would hijack the Desktop instance's endpoint.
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

    const PING_ROUTE = `${ROUTE_BASE}/ping`;

    const register = (spec) => webServer.register({
      ...spec,
      handler: async (...args) => {
        captureRequestUrl(args[0]);
        // Any real request means the hub is being used, so the idle clock
        // restarts. `/ping` is excluded on purpose: the launcher and every
        // reconnect probe it, so counting probes as activity would keep an
        // otherwise idle hub alive forever and defeat the idle shutdown.
        if (spec.path !== PING_ROUTE) lifecycle.touchActivity();
        return spec.handler(...args);
      },
    });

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
      // Owner-safe in BOTH modes: a record another PID published is left alone,
      // so a retiring hub can never delete a successor's endpoint.
      if (lifecycle.isManaged()) {
        removeManagedHubDiscoveryIfOwned({ pid: process.pid, url: publishedHubUrl });
        // A managed hub only ever publishes the managed record, but an EARLIER
        // release published the legacy one — clean it up when this pid still
        // owns it, or a client would keep being routed to a dead port.
        removeHubDiscoveryIfOwned({ pid: process.pid, url: publishedHubUrl });
        return;
      }
      removeHubDiscoveryIfOwned({ pid: process.pid, url: publishedHubUrl });
    };
    process.once('exit', cleanupDiscovery);
    disposers.push(() => {
      clearTimeout(probeTimer);
      if (listeningTarget && typeof listeningTarget.removeListener === 'function') {
        try { listeningTarget.removeListener('listening', onListening); } catch {}
      }
      process.removeListener('exit', cleanupDiscovery);
      cleanupDiscovery();
    });

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/worker-probe`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' }, { allow: 'POST' });
        if (lifecycle.isDraining()) return sendShuttingDown(res);
        if (requireJsonContentType(res, req)) return;
        try {
          const body = await readBody(req);
          if (typeof body.provider !== 'string' || body.provider.trim() === '' || typeof body.model !== 'string' || body.model.trim() === '') return sendJson(res, 400, { ok: false, error: 'provider and model required' });
          // Issue #1, hub side: probing is a REAL model call. A client naming a
          // route this plugin was never configured for must be refused HERE,
          // before `probeProvider` reaches the host's llm at all — otherwise the
          // loopback API is a way to spend tokens and touch models the user
          // never opted into.
          const probeTarget = { provider: body.provider.trim(), model: body.model.trim() };
          const probeCfg = hub.getConfig?.() ?? {};
          if (!isBindingAllowed(probeTarget, probeCfg)) {
            const allowed = formatAllowedBindings(probeCfg);
            return sendJson(res, 403, {
              ok: false,
              error: `model route ${JSON.stringify(`${probeTarget.provider}/${probeTarget.model}`)} is not configured in dsh-crew-x `
                + `(allowed: ${allowed.length > 0 ? allowed.join(', ') : 'none configured'})`,
              code: 'MODEL_NOT_ALLOWED',
            });
          }
          const result = await probeProvider(ctx.llm, probeTarget);
          return sendJson(res, 200, { ok: true, result });
        } catch { return sendJson(res, 400, { ok: false, error: 'invalid probe request' }); }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/ping`,
      // `/ping` stays a 200 even while draining: it is the liveness/identity
      // probe, and a hub that is closing is still a hub (the launcher uses
      // `draining` to decide whether to reuse or cold-start). A 503 here would
      // make a draining hub look DEAD and start a competing one.
      handler: (req, res) => sendJson(res, 200, {
        ok: true,
        service: 'dsh-crew-hub',
        managed: lifecycle.isManaged(),
        draining: lifecycle.isDraining(),
        ...(lifecycle.isManaged() ? { kind: 'web-managed', profile: lifecycle.profile } : {}),
      }),
    }));

    // WPC14: liveness probe for a ghost job's recorded pid. The panel probes
    // orphaned tombstones that carry a pid so it can offer the "process still
    // alive" badge and a kill button; same process.kill(pid, 0) probe the
    // status shard uses for writer liveness (status-shard.mjs writerProcessAlive).
    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/proc-alive`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'GET only' }, { allow: 'GET' });
        try {
          const url = new URL(req.url, 'http://localhost');
          const pid = parsePid(url.searchParams.get('pid'));
          if (pid === null) return sendJson(res, 400, { ok: false, error: 'pid must be a positive integer' });
          return sendJson(res, 200, { ok: true, alive: procAlive(pid) });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    // WPC14: verified kill of a ghost job's recorded pid. The pid may have
    // been recycled since the job died, so the command line is read (ps) and
    // must match a process shape this plugin spawns (DSH runtime / agy /
    // grok) before anything is signalled; then SIGTERM (whole group when a
    // pgid is given) and SIGKILL after a ~3s grace. Refusals are readable,
    // in the origin-guard style.
    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/proc-kill`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' }, { allow: 'POST' });
        if (requireJsonContentType(res, req)) return;
        try {
          const body = await readBody(req);
          adoptLang(body?.lang);
          const pid = parsePid(body?.pid);
          if (pid === null) return sendJson(res, 400, { ok: false, error: 'pid must be a positive integer' });
          let pgid = null;
          if (body.pgid !== undefined && body.pgid !== null) {
            pgid = parsePid(body.pgid);
            if (pgid === null) return sendJson(res, 400, { ok: false, error: 'pgid must be a positive integer' });
          }
          const result = await killWorkerProcess({ pid, pgid });
          return sendJson(res, 200, { ok: true, ...result });
        } catch (err) {
          if (err instanceof ProcKillRefused) {
            return sendJson(res, 403, { ok: false, error: err.message, code: err.code, pid: err.pid ?? null, command: err.command ?? null });
          }
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'prefix', path: `${ROUTE_BASE}/jobs`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        try {
          const url = new URL(req.url, 'http://localhost');
          const parts = url.pathname.slice(`${ROUTE_BASE}/jobs`.length).split('/').filter(Boolean);
          if (req.method === 'GET' && parts.length === 0) {
            // Machine-wide view: this hub's live jobs plus fresh shards from
            // other writers (standalone MCP sessions, other hub instances).
            const own = [...hub.jobs.values()].map((j) => ({ ...hub.view(j), origin: hub.shard.writer }));
            const foreign = readMergedStatus({ excludeWriter: hub.shard.writer });
            return sendJson(res, 200, { ok: true, jobs: [...own, ...foreign] });
          }
          // `/jobs/wait` MUST be matched before the `:id` wildcard below, or a
          // request for the multi-job wait would be answered as "job id 'wait'".
          if (req.method === 'GET' && parts.length === 1 && parts[0] === 'wait') {
            const idsParam = url.searchParams.get('ids');
            const ids = typeof idsParam === 'string'
              ? idsParam.split(',').map((id) => id.trim()).filter((id) => id !== '' && id !== 'undefined' && id !== 'null')
              : [];
            if (ids.length === 0) {
              return sendJson(res, 400, { ok: false, error: 'ids must be a non-empty comma-separated list of job ids' });
            }
            const modeParam = url.searchParams.get('mode');
            const mode = modeParam === null || modeParam === '' ? 'all' : modeParam;
            if (mode !== 'any' && mode !== 'all') {
              return sendJson(res, 400, { ok: false, error: 'mode must be "any" or "all"' });
            }
            // `wait` is CLAMPED to the ceiling (a caller asking for 600 s gets
            // the largest slice the transport survives); only a non-integer is
            // a 400.
            const waitRaw = url.searchParams.get('wait');
            if (waitRaw !== null && waitRaw !== '' && !/^\d+$/.test(waitRaw)) {
              return sendJson(res, 400, { ok: false, error: 'wait must be a non-negative integer number of seconds' });
            }
            const wait = Math.min(parseWaitSeconds(waitRaw) ?? 0, MAX_JOBS_WAIT_SECONDS);
            const coalesceMs = parseBoundedInt(url.searchParams.get('coalesce_ms'), MAX_JOBS_WAIT_COALESCE_MS);
            if (coalesceMs === null) {
              return sendJson(res, 400, { ok: false, error: 'coalesce_ms must be a non-negative integer number of milliseconds' });
            }
            // A client that hangs up mid-wait must release its waiters NOW. The
            // signal alone is not enough: without a listener on the response,
            // an abandoned wait holds one callback per running job until its
            // timer expires (60 s of leaked wake-ups, per abandoned watcher).
            const ac = new AbortController();
            const onClose = () => {
              if (!res.writableEnded) ac.abort();
            };
            res.on('close', onClose);
            // A parked waiter is USE, not idleness. WITHOUT this a managed hub
            // whose last job settled would count as idle and retire while a
            // caller is still blocked in this very request.
            lifecycle.enterWaiter();
            try {
              const result = await hub.waitMany({
                ids,
                mode,
                timeoutMs: wait * 1000,
                coalesceMs,
                signal: ac.signal,
              });
              if (ac.signal.aborted && !res.writableEnded) return undefined;
              return sendJson(res, 200, result);
            } finally {
              lifecycle.leaveWaiter();
              try { res.removeListener('close', onClose); } catch {}
            }
          }
          if (req.method === 'GET' && parts.length === 1) {
            const wait = parseWaitSeconds(url.searchParams.get('wait'));
            if (wait === null) return sendJson(res, 400, { ok: false, error: 'wait must be a non-negative integer number of seconds' });
            // Only a REAL wait (`wait > 0`) parks this request, so only that form
            // counts as use. A plain GET stays instant and never touches the
            // waiter count (that path must not shift the idle clock either).
            let job;
            if (wait > 0) {
              lifecycle.enterWaiter();
              try {
                job = await hub.wait(parts[0], Math.min(wait, 600) * 1000);
              } finally {
                lifecycle.leaveWaiter();
              }
            } else {
              job = await hub.wait(parts[0], 0);
            }
            if (!job) return sendJson(res, 404, { ok: false, error: 'no such job' });
            return sendJson(res, 200, { ok: true, job: hub.view(job, true) });
          }
          if (req.method === 'POST' && parts.length === 1 && parts[0] === 'batch') {
            if (lifecycle.isDraining()) return sendShuttingDown(res);
            if (requireJsonContentType(res, req)) return undefined;
            // 1 MB rather than the 64 KB default: a fan-out of 8–10 self-contained
            // briefs routinely exceeds 64 KB, and the route must not fail on
            // exactly the workload it exists for.
            const payload = await readBody(req, 1024 * 1024);
            adoptLang(payload?.lang);
            const jobs = payload?.jobs;
            const spawned = await hub.spawnBatch(Array.isArray(jobs) ? jobs : []);
            return sendJson(res, 200, { ok: true, jobs: spawned.map((j) => hub.view(j)) });
          }
          if (req.method === 'POST' && parts.length === 0) {
            if (lifecycle.isDraining()) return sendShuttingDown(res);
            if (requireJsonContentType(res, req)) return undefined;
            const payload = await readBody(req);
            const job = await hub.spawn(payload);
            return sendJson(res, 200, { ok: true, job: hub.view(job) });
          }
          if (req.method === 'POST' && parts.length === 2 && parts[1] === 'cancel') {
            // A cancel carries no parameters, so a BODY-LESS POST is the normal
            // shape and must not be refused with 415. A declared JSON body is
            // still read (and ignored), so clients that send `{}` keep working;
            // a non-empty body must declare application/json, which is what
            // keeps a cross-origin "simple request" (text/plain, form-encoded)
            // from driving this hub.
            const declaredLength = Number(req.headers?.['content-length'] ?? 0);
            const hasBody = declaredLength > 0 || req.headers?.['transfer-encoding'] !== undefined;
            if (hasBody) {
              if (requireJsonContentType(res, req)) return undefined;
              try { await readBody(req); } catch { /* the body is advisory here */ }
            }
            const job = await hub.cancel(parts[0]);
            if (!job) return sendJson(res, 404, { ok: false, error: 'no such job' });
            return sendJson(res, 200, { ok: true, job: hub.view(job, true) });
          }
          return sendJson(res, 404, { ok: false, error: 'unknown jobs endpoint' });
        } catch (err) {
          // A refusal carries its own status and stable code
          // (MODEL_NOT_ALLOWED 403 / PERSISTENT_BATCH_UNSUPPORTED 400 /
          // INVALID_CWD / INVALID_TIER / INVALID_EFFORT ...), so the caller can
          // branch on the reason instead of matching English. Same rule the
          // sessions route already follows.
          if (err instanceof HubRequestError) {
            return sendJson(res, err.status, {
              ok: false,
              error: err.message,
              ...(err.code ? { code: err.code } : {}),
            });
          }
          if (err?.name === 'PermissionError') {
            return sendJson(res, 400, { ok: false, error: err.message, code: err.code ?? 'INVALID_PERMISSION' });
          }
          return sendJson(res, 400, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'prefix', path: `${ROUTE_BASE}/sessions`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.slice(`${ROUTE_BASE}/sessions`.length).split('/').filter(Boolean);
        try {
          if (req.method === 'GET' && parts.length === 0) {
            return sendJson(res, 200, { ok: true, sessions: hub.listPersistentSessions() });
          }
          if (req.method === 'POST' && parts.length === 2 && parts[1] === 'turns') {
            // A turn is a WRITE dispatch: a draining hub refuses it outright
            // rather than accepting work it will not be alive to finish.
            if (lifecycle.isDraining()) return sendShuttingDown(res);
            if (requireJsonContentType(res, req)) return undefined;
            const sessionId = decodeURIComponent(parts[0]);
            const body = await readJsonBody(req);
            adoptLang(body?.lang);
            const job = await hub.spawnPersistentTurn({ ...body, sessionId });
            return sendJson(res, 200, { ok: true, session_id: job.sessionId, turn_index: job.turnIndex, job: hub.view(job, true) });
          }
          if (req.method === 'POST' && parts.length === 2 && parts[1] === 'close') {
            if (requireJsonContentType(res, req)) return undefined;
            const sessionId = decodeURIComponent(parts[0]);
            const body = await readJsonBody(req).catch((err) => {
              // A close request may legitimately have no body at all; still
              // refuse genuinely malformed JSON rather than closing silently.
              if (err instanceof HubRequestError && err.code === 'INVALID_JSON') throw err;
              return {};
            });
            adoptLang(body?.lang);
            const result = await hub.closePersistentSession(sessionId, { reason: body?.reason });
            return sendJson(res, 200, { ok: true, ...result });
          }
          return sendJson(res, 404, { ok: false, error: 'unknown sessions endpoint' });
        } catch (err) {
          // A session-level refusal carries its own status and stable code
          // (SESSION_BUSY / SESSION_CLOSED / SESSION_CWD_MISMATCH / ...), so the
          // MCP layer can surface it verbatim instead of a generic 500.
          if (err instanceof HubRequestError) {
            return sendJson(res, err.status, { ok: false, error: err.message, code: err.code });
          }
          // A bad permission/ceiling is the request's fault, not the hub's.
          if (err?.name === 'PermissionError') {
            return sendJson(res, 400, { ok: false, error: err.message, code: err.code ?? 'INVALID_PERMISSION' });
          }
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/config`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        try {
          if (req.method === 'GET') {
            adoptLang(new URL(req.url, 'http://localhost').searchParams.get('lang'));
            return sendJson(res, 200, { ok: true, config: readGlobalConfig(), hubUrl: publishedHubUrl ?? null });
          }
          if (req.method === 'POST') {
            if (requireJsonContentType(res, req)) return undefined;
            return sendJson(res, 200, { ok: true, config: writeGlobalConfig(await readBody(req)) });
          }
          return sendJson(res, 405, { ok: false, error: 'GET or POST' }, { allow: 'GET, POST' });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/presets`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        try {
          const presets = ctx.get('agentPresets');
          if (presets === undefined) return sendJson(res, 200, { ok: true, presets: [] });
          const list = await presets.list();
          return sendJson(res, 200, {
            ok: true,
            defaultId: presets.defaultId,
            presets: list.map((p) => ({ id: p.id, name: p.name ?? p.id, trust: p.trust })),
          });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    // The MCP server runs as its own process and cannot reach ctx.llm, so the
    // routes the HOST has configured are published here. This is the whole
    // point of issue #10: a local model is configured once in DSH, and the
    // worker config names it instead of redefining it.
    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/providers`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'GET only' }, { allow: 'GET' });
        try {
          const providers = await listProviderCatalog(ctx.llm);
          return sendJson(res, 200, {
            ok: true,
            providers,
            bindings: describeBindings(readGlobalConfig()),
          });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/vision-models`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        try {
          const url = new URL(req.url, 'http://localhost');
          const provider = url.searchParams.get('provider');
          const force = url.searchParams.get('refresh') === '1';
          const lang = url.searchParams.get('lang');
          adoptLang(lang);
          const { listVisionModels } = await import('../multimodal.mjs');
          return sendJson(res, 200, { ok: true, models: await listVisionModels(provider, force, () => readGlobalConfig(), lang) });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/provider-test`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' });
        if (requireJsonContentType(res, req)) return;
        try {
          // The entry comes from the panel form so unsaved edits can be probed.
          const entry = await readBody(req);
          adoptLang(entry?.lang);
          const { testProvider } = await import('../multimodal.mjs');
          const result = await testProvider(entry, entry?.lang);
          return sendJson(res, 200, { ok: true, result });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/install/status`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        try {
          const { installStatus } = await import(`../install/install.mjs?t=${Date.now()}`);
          return sendJson(res, 200, { ok: true, status: installStatus() });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    disposers.push(register({
      kind: 'exact', path: `${ROUTE_BASE}/install`,
      handler: async (req, res) => {
        if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' }, { allow: 'POST' });
        if (requireJsonContentType(res, req)) return;
        try {
          const {
            target,
            statusline,
            agyPermissions,
            permissions,
            allowSafePermissions,
            allowDispatchPermissions,
          } = await readBody(req);
          // Cache-busted import: the installer must always run the code
          // currently on disk, not whatever this process first loaded —
          // a stale cached copy once re-broke user settings after a fix.
          const {
            installClaudeCode, installCodex, installHudSegment, uninstallClaudeCode, uninstallCodex,
            installAgy, installGrok, uninstallAgy, uninstallGrok,
          } = await import(`../install/install.mjs?t=${Date.now()}`);
          if (target === 'claude') {
            const base = await installClaudeCode({ statusline: !!statusline });
            const hud = installHudSegment({});
            return sendJson(res, 200, {
              ok: base.ok,
              actions: [...base.actions, ...hud.actions.map((a) => `hud: ${a}`)],
            });
          }
          if (target === 'codex') return sendJson(res, 200, installCodex({}));
          if (target === 'agy') {
            return sendJson(res, 200, installAgy({
              ...(agyPermissions !== undefined ? { agyPermissions } : {}),
              ...(permissions !== undefined ? { permissions } : {}),
              ...(allowSafePermissions !== undefined ? { allowSafePermissions } : {}),
              ...(allowDispatchPermissions !== undefined ? { allowDispatchPermissions } : {}),
            }));
          }
          if (target === 'grok') return sendJson(res, 200, installGrok({}));
          if (target === 'claude-uninstall') return sendJson(res, 200, await uninstallClaudeCode({}));
          if (target === 'codex-uninstall') return sendJson(res, 200, uninstallCodex({}));
          if (target === 'agy-uninstall') return sendJson(res, 200, uninstallAgy({}));
          if (target === 'grok-uninstall') return sendJson(res, 200, uninstallGrok({}));
          return sendJson(res, 400, { ok: false, error: 'target must be claude | codex | agy | grok | claude-uninstall | codex-uninstall | agy-uninstall | grok-uninstall' });
        } catch (err) {
          return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
        }
      },
    }));

    // The managed shutdown hook and the plugin disposer BOTH need this teardown,
    // and the host may also drop the `webServer` scope on its own. Run it once:
    // a second pass would call every route disposer again (and re-run the
    // discovery cleanup) against state the first pass already released.
    let routesTornDown = false;
    webTeardown = () => {
      if (routesTornDown) return;
      routesTornDown = true;
      for (const d of disposers.reverse()) { try { d(); } catch {} }
    };
    // Cordis may inject `webServer` AFTER the plugin was already disposed (a
    // host that is shutting down while the service graph settles). Then there is
    // nobody left to call this teardown, and the routes would keep answering on
    // a hub that is gone — so a late mount is torn down immediately.
    if (teardownRan) webTeardown();
    return webTeardown;
  });

  // A managed hub arms its idle self-shutdown only after the routes are mounted
  // (a hub that retires before it can serve is not a hub). `0` disables it
  // entirely, and a manual hub never arms it at all.
  if (lifecycle.isManaged() && lifecycle.getStatus().idleShutdownSec > 0) lifecycle.start();

  ctx.logger?.info?.(
    lifecycle.isManaged()
      ? `dsh-crew hub mounted (managed profile "${lifecycle.profile}", idle shutdown ${lifecycle.getStatus().idleShutdownSec}s)`
      : 'dsh-crew hub mounted (jobs API + installer endpoints + multimodal tools)',
  );
  return async () => {
    // Stop the idle timer FIRST: a shutdown that is already running owns the
    // teardown now, and a second pass must not clear its grace timer.
    lifecycle.stop();
    runTeardown();
    await hub.dispose();
  };
}
