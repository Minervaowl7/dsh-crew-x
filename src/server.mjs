// MCP stdio server exposing the DSH worker pool to Claude Code / Codex.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { startJob, waitJob, cancelJob, listJobs, getJob, jobView } from './jobs.mjs';
import {
  hub,
  getActiveHubUrl,
  redactHubUrl,
  resolveHubTarget,
  withDrainingRetry,
} from './hub-client.mjs';
import { startCliJob } from './cli-workers.mjs';
import { listProfiles, resolveProfile } from './worker-profiles.mjs';
import { readInheritedOrigin, extendOrigin, DEFAULT_ORIGIN_DEPTH_LIMIT } from './origin-guard.mjs';
import { acquireCwdLockWithSelfHeal, releaseCwdLockByJobId, updateCwdLockHolder, getCwdLocks, CwdLockError } from './cwd-lock.mjs';
import { resolveWorkerCwd } from './paths.mjs';
import { detectOrchestrator } from './process-info.mjs';
import { procAlive } from './proc-kill.mjs';
import { PERMISSIONS, resolveWorkerPermission, resolveEffectivePreset, readMaxPermission } from './permission-policy.mjs';
import { appendSummaryContract } from './summary-parser.mjs';
import {
  DEFAULT_INLINE_MAX_CHARS,
  PARTIAL_RESULT_PREVIEW_LIMIT,
  offloadWorkerResult,
  resolveOffloadLimits,
  shouldOffloadResult,
} from './result-offload.mjs';
import { fileURLToPath } from 'node:url';

const server = new McpServer({ name: 'dsh-crew-x', version: '0.4.0' });

const tierSchema = z.enum(['flash', 'pro']).optional().describe('Worker model tier. flash = mechanical, well-scoped work (single-file edits, lookups, formatting); pro = multi-file changes, debugging, design judgment. Omit to use the session default. Ignored when worker= is set.');
const effortSchema = z.enum(['off', 'high', 'max']).optional().describe('Reasoning effort for the worker. Omit to use the session default. With worker= it only applies when passed explicitly and the profile supports it (agy maps to low/medium/high).');
const workerSchema = z.string().optional().describe('Named CLI worker profile (e.g. "agy" or "grok"). Explicit opt-in only: set it when the user explicitly asks for that external coding CLI, never as a default. When set, dispatch bypasses tier/mode and runs the task through that CLI; the profile pins backend×model×effort. See dsh_worker_config output, worker_profiles field, for the available profiles.');
const allowConcurrentCwdSchema = z.boolean().optional().describe('Allow this dispatch even though another running worker already holds the same cwd (workspace) lock. Default false: concurrent writers corrupt a shared repo, so the second dispatch is refused with the holder info instead of queueing. Set true only for read-only tasks (defaults permission to "read-only" and rejects non-read-only permissions).');
const permissionSchema = z.enum(PERMISSIONS).optional().describe('Per-task DSH sandbox permission: "read-only" (no writes, skips Windows ACL grants; default when allow_concurrent_cwd=true), "workspace-write" (default when allow_concurrent_cwd=false; read/write inside cwd), "auto" (workspace-write with temporary git worktree fallback on Windows ACL failure), "full-access" (explicit opt-in only -> danger-full-access).');
const presetSchema = z.string().optional().describe('Optional hub-mode agent preset id for this task (overrides session preset_flash / preset_pro).');
const inlineLimitSchema = z.number().int().positive().optional().describe('Override the inline output-token threshold (default 1500 tokens; char threshold scales proportionally as round(inline_limit * 4000 / 1500), default 4000 chars). Outputs exceeding the threshold are offloaded to report_path with only summary + stats returned unless full_reply=true.');
const fullReplySchema = z.boolean().optional().describe('When true, keep the full result text inline even when offloaded to report_path or when the job failed.');

// ---------- execution primitives shared by the dispatch tools ----------
// Declared once and reused so the three tools cannot drift apart. They are
// ORTHOGONAL: a silence budget, an approval policy, a step cap, an output-token
// cap and an inline-size policy answer five different questions.
const stallTimeoutSecSchema = z.number().int().min(0).max(7200).optional().describe('Seconds without session/event before aborting a stalled worker (default 180; 0 disables).');
const onApprovalSchema = z.enum(['abort', 'wait']).optional().describe('Policy when DSH emits approval/asked: "abort" (default) fails fast with stopReason="approval_required"; "wait" keeps waiting.');
const maxStepsSchema = z.number().int().positive().nullable().optional().describe('Hard cap on agent steps (null = unlimited, default null). Exceeding stops cleanly with stopReason="budget_exceeded".');
const maxOutputTokensSchema = z.number().int().positive().nullable().optional().describe('Hard cap on cumulative output tokens (null = unlimited, default null). Exceeding stops cleanly with stopReason="budget_exceeded".');
const inlineMaxCharsSchema = z.number().int().min(-1).optional().describe('Inline result char threshold (default 20000; 0 = always offload with heading index; -1 = never offload).');

// Session-level configuration. This MCP server process lives as long as one
// Claude Code / Codex / Antigravity session, while users may edit global
// defaults (~/.config/dsh-crew/config.json) live in the DSH settings panel.
// `syncSessionConfig()` re-reads global config on each dispatch and layers
// explicit per-session overrides from `dsh_worker_config` on top, so panel
// edits take effect immediately without restarting the host IDE.
import { readGlobalConfig } from './config-store.mjs';
import {
  TIERS,
  configuredBindings,
  describeBindings,
  formatAllowedBindings,
  isBindingAllowed,
  resolveTierBinding,
} from './tier-binding.mjs';

const sessionOverrides = Object.create(null);

function buildSessionConfig(base, overrides) {
  return {
    enabled: base.enabled ?? true,
    default_tier: base.default_tier,
    default_effort: base.default_effort,
    mode: base.mode, // auto | hub | standalone
    default_timeout_seconds: base.default_timeout_seconds,
    tier_policy: base.tier_policy, // auto | flash-only | pro-only
    escalate_on_failure: base.escalate_on_failure,
    preset_flash: base.preset_flash ?? 'default',
    preset_pro: base.preset_pro ?? 'default',
    report_dir: base.report_dir ?? '',
    // Tier -> LLM route. A provider id names a route the HOST already has
    // configured; blank means the tier's built-in DeepSeek default (#10).
    flash_provider: base.flash_provider ?? '',
    flash_model: base.flash_model ?? '',
    pro_provider: base.pro_provider ?? '',
    pro_model: base.pro_model ?? '',
    // WPC9: max worker→worker nesting depth before a dispatch is refused.
    origin_depth_limit: base.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT,
    // ---------- hub routing (v0.4.0) ----------
    // WHERE a dispatch looks for a hub, and whether it may cold-start one.
    // `hub_target` names the KIND of hub wanted ('auto' = Desktop first, then a
    // managed web hub; 'desktop' = never a managed hub and never an auto-start;
    // 'web' = managed/manual web hubs only). `hub_auto_start` is the permission
    // bit: read-only tools always pass allowAutoStart:false regardless, so
    // inspecting configuration can never spawn a `dsh web` process.
    hub_target: base.hub_target ?? 'auto',
    hub_auto_start: base.hub_auto_start ?? true,
    hub_idle_shutdown_sec: base.hub_idle_shutdown_sec ?? 300,
    hub_profile: base.hub_profile ?? 'web',
    hub_boot_timeout_sec: base.hub_boot_timeout_sec ?? 25,
    // Opt-in persistent DSH sessions (hub mode only). Off unless the global
    // config turns it on, so an existing install keeps its one-shot behaviour.
    persistent_sessions: base.persistent_sessions ?? false,
    // ---------- execution primitives (orthogonal to each other) ----------
    // Silence budget: seconds without a session event before a stalled worker
    // is aborted (0 disables). Orthogonal to default_timeout_seconds, which
    // bounds a whole turn by wall clock.
    stall_timeout_sec: base.stall_timeout_sec ?? 180,
    // What an unattended `approval/asked` means: 'abort' fails fast,
    // 'wait' keeps waiting for a human/caller that may still answer.
    on_approval: base.on_approval ?? 'abort',
    // Hard budgets (null = unlimited). Deliberately placed BEFORE `...overrides`
    // so an explicit per-dispatch `null` can switch the hub's cap back off.
    max_steps: base.max_steps ?? null,
    max_output_tokens: base.max_output_tokens ?? null,
    // Inline-result size policy: >0 = char threshold, 0 = always offload,
    // -1 = never offload (see finalizeWorkerResult).
    inline_max_chars: base.inline_max_chars ?? 20000,
    ...overrides,
  };
}

const sessionConfig = buildSessionConfig(readGlobalConfig(), sessionOverrides);

function syncSessionConfig() {
  Object.assign(sessionConfig, buildSessionConfig(readGlobalConfig(), sessionOverrides));
  return sessionConfig;
}

/** The {provider, model} this session dispatches `tier` to. */
function bindingForTier(tier) {
  return resolveTierBinding(tier, sessionConfig);
}

function presetForTier(tier, explicitPreset) {
  return resolveEffectivePreset({ preset: explicitPreset, tier, config: sessionConfig });
}

/** Tool-layer tier enforcement: the policy overrides whatever was requested. */
function applyTierPolicy(tier) {
  if (sessionConfig.tier_policy === 'flash-only') return 'flash';
  if (sessionConfig.tier_policy === 'pro-only') return 'pro';
  return tier ?? sessionConfig.default_tier;
}

function text(obj) {
  return { content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] };
}

function prepareCliDispatch({ worker, task, permission, allowConcurrentCwd }) {
  if (permission !== undefined) {
    throw new Error(`worker=${JSON.stringify(worker)} CLI profile cannot enforce DSH sandbox permission=${JSON.stringify(permission)}; omit permission or omit worker=`);
  }
  return appendSummaryContract(task, { permission: allowConcurrentCwd ? 'read-only' : 'workspace-write' });
}

const settledReportTimestamps = new Map();

function finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply } = {}) {
  if (!view || typeof view !== 'object' || view.status === 'running' || !view.id) return view;
  // The char-threshold primitive is INDEPENDENT of the legacy token limit:
  // when the caller names `inline_max_chars` it wins outright; when it only
  // names `inline_limit` the token threshold keeps owning the decision (and
  // carries its own derived char limit), so the old contract is untouched.
  const effectiveInlineMaxChars = inline_max_chars !== undefined
    ? inline_max_chars
    : (inline_limit !== undefined ? undefined : sessionConfig.inline_max_chars);
  const dirKey = `${view.id}\0${sessionConfig.report_dir}`;
  let now = settledReportTimestamps.get(dirKey);
  if (!now) {
    if (settledReportTimestamps.size >= 500) {
      settledReportTimestamps.delete(settledReportTimestamps.keys().next().value);
    }
    now = new Date();
    settledReportTimestamps.set(dirKey, now);
  }
  // Hub settlement already parsed the summary and wrote the report. Reuse those
  // exact artifacts: a second offload here would mint a second timestamped file.
  if (typeof view.report_path === 'string' && view.report_path.trim() !== '') {
    const out = { ...view };
    const rawResult = typeof view.result === 'string' ? view.result : (view.result == null ? '' : String(view.result));
    if (full_reply === true || effectiveInlineMaxChars === -1) return out;
    if (view.status === 'done') {
      if (shouldOffloadResult({ result: rawResult, tokens: view.tokens, inlineLimit: inline_limit, inlineMaxChars: effectiveInlineMaxChars, fullReply: full_reply })) {
        delete out.result;
      }
      return out;
    }
    let positiveCharCap;
    if (effectiveInlineMaxChars > 0) positiveCharCap = effectiveInlineMaxChars;
    else if (effectiveInlineMaxChars === 0) positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
    else if (inline_limit !== undefined && inline_limit !== null) positiveCharCap = resolveOffloadLimits(inline_limit).charLimit;
    else positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
    const previewCap = Math.min(positiveCharCap, PARTIAL_RESULT_PREVIEW_LIMIT);
    if (typeof out.result === 'string' && out.result.length > previewCap) {
      out.result = `${out.result.slice(0, previewCap)}… [truncated; see report_path / report_index]`;
    }
    return out;
  }
  return offloadWorkerResult(view, {
    inlineLimit: inline_limit,
    inlineMaxChars: effectiveInlineMaxChars,
    fullReply: full_reply,
    reportDir: sessionConfig.report_dir,
    now,
  });
}

// Which orchestrator spawned this MCP server — stamped on every job so the
// panel can show where a dispatch came from.
const ORCHESTRATOR = detectOrchestrator();

// ---------- WPC9 guardrails ----------

// Origin chain this crew instance inherited from whoever spawned it (read at
// startup from the env written by the dispatching crew — origin-guard.mjs).
// Every dispatch appends its own hop and refuses loops / over-deep chains
// BEFORE anything is spawned, so recursion can never start burning quota.
const INHERITED_ORIGIN = readInheritedOrigin(process.env);
const depthLimitNow = () => sessionConfig.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT;

// Hub jobs run inside the DSH host and have no settle callback on this side,
// so the origin recorded at spawn time is kept here and re-attached to every
// hub view this session returns (the hub itself ignores the extra spawn
// fields until the hub side adopts them).
const hubOrigins = new Map();
const hubDispatchMeta = new Map();

// ---------- v0.4.0: hub route pinning ----------
//
// A job (or persistent session) belongs to the hub that ACCEPTED it. Discovery
// keeps moving while a session lives — DSH Desktop opens and publishes an
// ephemeral port, a managed web hub drains and a fresh one starts — so every
// later read has to be pinned to the original hub instead of following whichever
// base discovery names now. These two maps are that pin, and they are bounded:
// a long-lived MCP server can otherwise accumulate an entry per job forever.
const MAX_ROUTE_ENTRIES = 2000;
const hubJobRoutes = new Map();     // jobId -> { url, kind }
const hubSessionRoutes = new Map(); // sessionId -> { url, kind }

/** Record (or refresh) the hub a job came from. Oldest entry evicted at the cap. */
function recordJobRoute(jobId, hubInfo) {
  if (typeof jobId !== 'string' || jobId === '') return;
  if (!hubInfo || typeof hubInfo.url !== 'string' || hubInfo.url === '') return;
  if (hubJobRoutes.size >= MAX_ROUTE_ENTRIES && !hubJobRoutes.has(jobId)) {
    const oldest = hubJobRoutes.keys().next().value;
    if (oldest !== undefined) hubJobRoutes.delete(oldest);
  }
  hubJobRoutes.set(jobId, { url: hubInfo.url, kind: hubInfo.kind ?? null });
}

/** Record (or refresh) the hub a persistent session lives on. */
function recordSessionRoute(sessionId, hubInfo) {
  if (typeof sessionId !== 'string' || sessionId === '') return;
  if (!hubInfo || typeof hubInfo.url !== 'string' || hubInfo.url === '') return;
  if (hubSessionRoutes.size >= MAX_ROUTE_ENTRIES && !hubSessionRoutes.has(sessionId)) {
    const oldest = hubSessionRoutes.keys().next().value;
    if (oldest !== undefined) hubSessionRoutes.delete(oldest);
  }
  hubSessionRoutes.set(sessionId, { url: hubInfo.url, kind: hubInfo.kind ?? null });
}

/**
 * The `resolveHubTarget` options this session's config implies.
 *
 * `allowAutoStart` is a per-CALL decision, never a config one: only a dispatch
 * that genuinely needs a hub to run work may spawn one. Read-only / control
 * tools pass `false`, so asking for configuration can never cold-start a hub.
 */
function resolveHubOptions(allowAutoStart) {
  return {
    target: sessionConfig.hub_target,
    autoStart: sessionConfig.hub_auto_start,
    profile: sessionConfig.hub_profile,
    bootTimeoutSec: sessionConfig.hub_boot_timeout_sec,
    idleShutdownSec: sessionConfig.hub_idle_shutdown_sec,
    allowAutoStart,
  };
}

/**
 * The client for a job's OWN hub, falling back to a freshly resolved one.
 *
 * Used by the read/control tools, which must NEVER auto-start anything: an
 * unresolvable hub falls back to the dynamic client (`hub`) exactly as before,
 * so those tools keep their documented "hub not reachable" answers.
 *
 * @returns {Promise<{client: object, url: string|null, resolved: object|null}>}
 */
async function pinnedJobClient(jobId) {
  const pinnedUrl = hubJobRoutes.get(jobId)?.url ?? null;
  if (pinnedUrl) return { client: hub.forBase(pinnedUrl), url: pinnedUrl, resolved: null };
  const resolved = await resolveHubTarget(resolveHubOptions(false));
  if (resolved) return { client: hub.forBase(resolved.url), url: resolved.url, resolved };
  return { client: hub, url: null, resolved: null };
}

function attachOrigin(view, jobId) {
  if (!view || typeof view !== 'object') return view;
  const o = hubOrigins.get(jobId);
  if (o && view.origin_depth === undefined) {
    view.origin_depth = o.depth;
    view.origin_chain = o.chain;
  }
  const m = hubDispatchMeta.get(jobId);
  if (m) {
    if (view.permission === undefined) view.permission = m.permission;
    if (view.effective_sandbox_mode === undefined) view.effective_sandbox_mode = m.effective_sandbox_mode;
    if (view.preset === undefined) view.preset = m.preset;
    if (m.permission_warning && view.permission_warning === undefined) view.permission_warning = m.permission_warning;
  }
  return view;
}

/** Readable refusal payload for the two origin guard checks. */
function originRefusal(res) {
  return text({ error: `dispatch refused by origin guard: ${res.error.reason}`, ...res.error });
}

// ---------- persistent turn watchdog budget ----------

/**
 * The hub-side watchdog budget for ONE persistent turn, derived from the
 * caller's own `timeout_seconds`.
 *
 * The defect this exists for: the hub had a hard 30-minute default and the MCP
 * layer never sent a budget, so `timeout_seconds: 2700` (a legitimate 45-minute
 * turn the tool schema explicitly allows up to 7200) was killed at 30 minutes.
 *
 * The rule: the watchdog must fire AFTER the caller's own deadline, never
 * before. The caller's deadline bounds how long THIS call blocks; the watchdog
 * bounds how long the hub keeps the session claimed before reclaiming it from a
 * hung turn. Those are different questions, so the hub gets a margin:
 *
 *   margin = max(120 s, 10 % of the deadline)
 *
 * - the floor (2 min) covers the last hub poll slice (MAX_POLL_SLICE_SECONDS =
 *   60 s) plus flush/teardown, so a turn that settles at the caller's deadline
 *   is never reported as failed by the watchdog;
 * - the proportional part keeps the margin from swallowing the watchdog on a
 *   long turn (a 2 h turn gets a 12 min margin, not 2 min).
 *
 * Returns `undefined` when no budget can be derived (`timeout_seconds` <= 0, or
 * not a finite number): then the hub's own default applies, which is the
 * documented fallback — this never disables the watchdog by accident.
 */
function persistentTurnWatchdogMs(timeoutSeconds) {
  const seconds = Number(timeoutSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  const marginMs = Math.max(120_000, Math.round(seconds * 0.1) * 1000);
  return Math.round(seconds * 1000) + marginMs;
}

/**
 * Is the job holding this cwd demonstrably dead?
 *
 *   true  -> the holder settled or vanished, so its lock entry is garbage and
 *            may be evicted (acquireCwdLockWithSelfHeal does the eviction).
 *   false -> the holder is alive, OR its liveness cannot be established.
 *
 * The asymmetry is deliberate: "cannot tell" must read as alive. Evicting a
 * live writer's lock would admit a second writer to the same repo and corrupt
 * it (the incident cwd-lock.mjs was written for), while keeping a stale lock
 * for one more round only costs a refused dispatch.
 *
 * hub: a hub job settles without this side ever hearing about it, so ask the
 * hub. A job the hub no longer knows is settled by definition; a network or
 * timeout error proves nothing and must not evict.
 * standalone / cli: the local job registry plus, when the row carries a pid,
 * the OS process itself — a job row can outlive the process that ran it.
 */
async function holderIsStale(holder) {
  if (!holder || typeof holder !== 'object') return false;

  if (holder.mode === 'hub') {
    // No backfilled id yet (the spawn has not answered): the hub cannot be
    // asked about anything, and the spawn's own catch releases the lock.
    if (!holder.jobId) return false;
    try {
      // Ask the job's OWN hub when the route is known; otherwise resolve without
      // ever auto-starting (a staleness probe must not boot a new hub just to
      // find out whether an old lock is garbage).
      const pinnedUrl = hubJobRoutes.get(holder.jobId)?.url ?? null;
      let client = hub;
      if (pinnedUrl) {
        client = hub.forBase(pinnedUrl);
      } else {
        const resolved = await resolveHubTarget(resolveHubOptions(false));
        if (resolved) client = hub.forBase(resolved.url);
      }
      if ((await client.get(holder.jobId, 0)).status !== 'running') return true;
      return false;
    } catch (err) {
      // A 404 / "no such job" is the hub's explicit "this job does not exist"
      // (a restarted hub forgets its jobs) — the lock is provably stale.
      if (isHubJobNotFound(err)) return true;
      // Anything else (refused connection, timeout, 5xx, unparseable body) is
      // an unknown state: keep the lock.
      return false;
    }
  }

  if (holder.mode === 'standalone' || holder.mode === 'cli') {
    if (!holder.jobId) return false;
    const job = getJob(holder.jobId);
    if (!job || job.status !== 'running') return true;
    if (job.pid && !procAlive(job.pid)) return true;
    return false;
  }

  // Unknown mode: refuse to guess about a lock this version does not understand.
  return false;
}

/**
 * Acquire the cwd advisory lock for a dispatch (job id is unknown until the
 * hub answers, so it is backfilled by updateCwdLockHolder).
 *
 * Delegates to acquireCwdLockWithSelfHeal so a lock whose holder is provably
 * gone — a hub job that settled unobserved, a CLI job whose process died — is
 * evicted once and the acquire retried, instead of blocking that cwd forever.
 * The call shape and return value are unchanged: the lock object on success,
 * CwdLockError when a live holder owns the cwd.
 */
async function acquireDispatchLock({ cwd, backend, mode, allowConcurrent }) {
  return acquireCwdLockWithSelfHeal({
    cwd,
    jobId: null,
    backend,
    mode,
    startedAt: new Date().toISOString(),
    allowConcurrent,
    isHolderStale: holderIsStale,
  });
}

function dispatchDisabled() {
  return text({
    error: 'worker dispatch is disabled for this session (set via dsh_worker_config). Report this to the user instead of doing the task yourself.',
  });
}

// ---------- opt-in persistent sessions (hub mode only) ----------

// Stable refusal codes, mirrored from the Hub's own vocabulary so a caller can
// branch on `code` instead of matching English prose.
const PERSISTENT_SESSIONS_DISABLED = 'persistent sessions are disabled: turn them on with dsh_worker_config({ persistent_sessions: true }) (or the DSH settings panel) and retry. Persistent sessions require the DSH hub.';
const INVALID_PERSISTENT_ARGS = 'invalid persistent arguments: pass EITHER persistent: true for the first turn (which creates the session) OR a non-empty session_id for later turns, never both, and never an empty session_id — an empty id is a resumption request with nothing to resume, so it is refused instead of quietly running a cold one-shot task.';
const PERSISTENT_CLI_UNSUPPORTED = 'persistent sessions are not supported for external CLI workers (worker=...): those run a one-shot CLI process with no DSH session to reuse. Omit worker= or leave persistent/session_id unset.';
const PERSISTENT_STANDALONE_UNSUPPORTED = 'persistent sessions need the DSH hub, which is not reachable (this dispatch would fall back to standalone). Start DSH, set mode: "hub" via dsh_worker_config, or use a one-shot dispatch.';
// Async fan-out cannot host a reusable session. Presence, not truthiness, is
// checked so persistent:false / session_id:"" can never be silently discarded.
const PERSISTENT_ASYNC_UNSUPPORTED = 'persistent sessions are not supported with wait:false: async fan-out always runs one-shot tasks, so a requested session would be unusable. Omit persistent/session_id, or use dsh_swarm_worker with wait:true and persistent:true for a reusable session.';

/** A refusal that carries its machine-readable code next to the prose. */
function codedRefusal(message, code) {
  return text({ error: message, code });
}

/**
 * Was a `session_id` argument supplied at all?
 *
 * Presence, not content: `session_id: ""` is still a caller ASKING to resume a
 * session, and silently downgrading that to a cold one-shot dispatch would run
 * an unrelated task while the caller believes it continued its session. The
 * empty/blank value is therefore an argument error (INVALID_PERSISTENT_ARGS),
 * never a quiet fallback.
 */
function hasSessionIdArg(value) {
  return value !== undefined && value !== null;
}

/** `session_id` argument -> trimmed id, or null when it carries no usable id. */
function sessionIdArgOf(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/**
 * Is the caller asking for persistent mode at all?
 *
 * `persistent: true` and ANY supplied `session_id` (= arguments) are requests.
 * An explicit `persistent: false` names no persistent mode — it is the
 * documented way to say "one-shot, please" — so it must never fail the feature
 * flag.
 */
function persistentRequested({ persistent, sessionIdArg }) {
  return persistent === true || hasSessionIdArg(sessionIdArg);
}

/**
 * The first two persistent-mode refusals, in their fixed order.
 *
 * `sessionIdArg` is the RAW argument (presence matters) and `sessionId` its
 * normalized form (null when blank), so "supplied but unusable" and "supplied
 * alongside persistent: true" are both argument errors rather than silent
 * fallbacks.
 */
function checkPersistentArgs({ persistent, sessionIdArg, sessionId }) {
  if (!sessionConfig.persistent_sessions) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, 'PERSISTENT_SESSIONS_DISABLED');
  if ((typeof persistent === 'boolean' && hasSessionIdArg(sessionIdArg)) || (hasSessionIdArg(sessionIdArg) && sessionId === null)) {
    return codedRefusal(INVALID_PERSISTENT_ARGS, 'INVALID_PERSISTENT_ARGS');
  }
  return null;
}

const MAX_POLL_SLICE_SECONDS = 60;
const WATCH_SCRIPT = fileURLToPath(new URL('../scripts/dsh-watch.mjs', import.meta.url));

function modelNotAllowedRefusal(binding, globalConfig, extra = {}) {
  const allowed = configuredBindings(globalConfig);
  return {
    error: `model route ${binding?.provider ?? '(none)'}/${binding?.model ?? '(none)'} is not configured for dsh-crew-x workers; allowed routes: ${formatAllowedBindings(globalConfig).join(', ') || '(none)'}`,
    code: 'MODEL_NOT_ALLOWED',
    requested: binding,
    allowed_bindings: allowed,
    ...extra,
  };
}

/**
 * The ready-to-run watcher command.
 *
 * `pinnedUrl` stamps `--hub-url` so the watcher follows the SAME hub that
 * accepted the jobs. Without it a batch dispatched to a managed hub is watched
 * against whatever discovery prefers later — which, right after a Desktop
 * instance opens or a draining hub is replaced, is a different hub that has
 * never heard of these job ids and answers "missing" for every one of them.
 */
function watchCommand(ids, pinnedUrl) {
  const script = /[\s"]/u.test(WATCH_SCRIPT) ? `"${WATCH_SCRIPT.replaceAll('"', '\\"')}"` : WATCH_SCRIPT;
  const pin = typeof pinnedUrl === 'string' && pinnedUrl !== '' ? ` --hub-url ${pinnedUrl}` : '';
  return `node ${script} --job ${ids.join(',')} --mode any --coalesce 0 --deadline 0${pin}`;
}

function isHubBusinessError(err) {
  // Any HTTP response is the hub answering; only a transport failure means the
  // hub itself is unreachable. A socket-level code such as ECONNREFUSED is NOT
  // a business refusal even though it is an uppercase string.
  return Number.isFinite(Number(err?.status));
}

/**
 * Did the hub answer "this job does not exist"?
 *
 * This is the ONLY hub error that proves a job is gone, and therefore the only
 * one that may release its cwd lock. A restarted hub forgets every job it used
 * to know, so a `404` (or the hub's own `no such job` prose) means the holder
 * provably no longer exists.
 *
 * Every other failure — a 5xx, a timeout, a refused connection, an unparseable
 * body — proves nothing about the job: a live writer may still be running
 * behind a broken socket, and releasing its lock would admit a second writer to
 * the same repo. Those keep the lock (see `holderIsStale` for the same rule).
 *
 * Kept as one helper so the lock paths in this file cannot drift apart: the
 * self-heal probe, the batch wait reconciliation and the result/cancel tools
 * all have to answer this question identically.
 */
function isHubJobNotFound(err) {
  if (Number(err?.status) === 404) return true;
  return /no such job/i.test(String(err?.message ?? err));
}

function hubBusinessRefusal(err) {
  return { error: err?.message ?? String(err), ...(err?.code ? { code: err.code } : {}) };
}

/**
 * The "hub is gone" answer.
 *
 * `hubUrl` names the hub that was actually asked, which for a pinned job is the
 * hub that STARTED it — not whatever discovery happens to prefer right now.
 * Reporting the dynamic base there would send the caller looking at the wrong
 * process.
 */
function hubUnreachable(err, hubUrl) {
  return {
    error: 'hub not reachable',
    retryable: true,
    cause: err?.message ?? String(err),
    hub_url: redactHubUrl(hubUrl ?? getActiveHubUrl()),
  };
}

/**
 * Choose the hub (if any) this dispatch runs on, honouring `hub_target` /
 * `hub_auto_start` / the session's `mode`.
 *
 * Three cases, in order:
 *   1. `mode: "standalone"` never touches a hub.
 *   2. A follow-up turn on a session this process already routed is LOCKED to
 *      the hub that owns it. Re-resolving here would be a correctness bug: a
 *      session cannot move between hubs mid-life, and `resolveHubTarget` may now
 *      legitimately prefer a hub that has never heard of that session.
 *   3. Otherwise resolve normally and let the caller decide (`allowAutoStart`
 *      is `true` only on the dispatch path, so a read-only tool can never boot
 *      a hub as a side effect of asking where one is).
 *
 * @returns {Promise<{url: string, kind: string|null, managed: boolean}|null>}
 *   the resolved hub, or null when this dispatch must run standalone.
 */
async function resolveDispatchHub(persistentSessionId, sessionPinned) {
  if (sessionConfig.mode === 'standalone') return null;
  if (sessionPinned) return hubSessionRoutes.get(persistentSessionId) ?? null;
  const resolved = await resolveHubTarget(resolveHubOptions(true));
  if (sessionConfig.mode === 'hub' && !resolved) {
    throw new Error('session mode is "hub" but no DSH hub is reachable');
  }
  return resolved;
}

const swarmSharedShape = {
  tier: tierSchema,
  effort: effortSchema,
  worker: workerSchema,
  cwd: z.string().optional().describe('Workspace directory for the worker. Relative paths resolve against the caller workspace; omit for the current workspace.'),
  timeout_seconds: z.number().int().positive().max(7200).optional(),
  allow_concurrent_cwd: allowConcurrentCwdSchema,
  permission: permissionSchema,
  preset: presetSchema,
  inline_limit: inlineLimitSchema,
  inline_max_chars: inlineMaxCharsSchema,
  full_reply: fullReplySchema,
  stall_timeout_sec: stallTimeoutSecSchema,
  on_approval: onApprovalSchema,
  max_steps: maxStepsSchema,
  max_output_tokens: maxOutputTokensSchema,
};

// Passthrough is intentional: persistent/session_id on a child item must reach
// the handler so it can be refused by PRESENCE rather than stripped by zod.
const swarmTaskItemSchema = z.object({
  task: z.string().min(1).describe('Self-contained task for this worker'),
  ...swarmSharedShape,
}).passthrough();

const swarmWorkerShape = {
  task: z.string().min(1).optional().describe('One self-contained task; mutually exclusive with tasks'),
  wait: z.boolean().optional().describe('false = enqueue and return job ids (default); true = wait for settlement. Persistent turns default to true.'),
  // Shared fields precede tasks so JSON Schema anchors reusable definitions at
  // the top level; task items reference them instead of making top-level $refs.
  ...swarmSharedShape,
  tasks: z.array(swarmTaskItemSchema).optional().describe('Non-empty batch; each item may override the shared dispatch defaults'),
  persistent: z.boolean().optional().describe('Single-task hub mode only: create a reusable persistent session. Requires wait:true (the default for this mode).'),
  session_id: z.string().optional().describe('Single-task hub mode only: append the next turn to this persistent session. Requires wait:true (the default for this mode).'),
};

const swarmWorkerTool = server.registerTool('dsh_swarm_worker', {
  title: 'Dispatch one DSH worker or a swarm',
  description: 'Dispatch one self-contained task with task, or a batch with tasks[]. Each batch item may override tier, effort, worker, cwd, permission, preset, execution budgets and inline-result defaults. wait:false (default) enqueues and returns jobs, job_ids and a ready-to-run watch_cmd; wait:true waits in bounded slices and returns results. All items are validated and their cwd locks reserved before anything starts, so a bad item or a same-cwd double-write refuses the whole batch. worker= names an explicitly requested external CLI and bypasses model tiers; every DSH route must be in the globally configured allow list. persistent:true or session_id is single-task, hub-only and blocking (wait:true by default); persistent arguments on a batch or with explicit wait:false are refused. Persistent sessions never auto-escalate. Batch waits never auto-escalate individual flash failures to pro. A single failed blocking flash task may retry once on pro only when that route is allowed. Close finished persistent sessions with dsh_session_close.',
  inputSchema: swarmWorkerShape,
}, async (args) => {
  const hasTask = args.task !== undefined;
  const hasTasks = args.tasks !== undefined;
  if (hasTask === hasTasks || (hasTasks && args.tasks.length === 0)) {
    return codedRefusal('pass exactly one of task (a non-empty string) or tasks (a non-empty array)', 'INVALID_SWARM_ARGS');
  }

  const batch = hasTasks;
  const hasPersistentFields = (value) => Object.hasOwn(value ?? {}, 'persistent') || Object.hasOwn(value ?? {}, 'session_id');
  const topPersistentFields = hasPersistentFields(args);
  if (batch && (topPersistentFields || args.tasks.some(hasPersistentFields))) {
    return codedRefusal('persistent and session_id are only valid for one blocking task, never tasks[] or a task item', 'PERSISTENT_BATCH_UNSUPPORTED');
  }
  if (!batch && args.wait === false && topPersistentFields) {
    return codedRefusal(PERSISTENT_ASYNC_UNSUPPORTED, 'PERSISTENT_ASYNC_UNSUPPORTED');
  }

  syncSessionConfig();
  if (!sessionConfig.enabled) return dispatchDisabled();

  const wait = args.wait ?? (args.persistent === true || hasSessionIdArg(args.session_id));
  const sessionIdArg = batch ? undefined : args.session_id;
  const sessionId = sessionIdArgOf(sessionIdArg);
  const hasWorker = (value) => typeof value === 'string' && value.trim() !== '';
  const persistentMode = !batch && persistentRequested({ persistent: args.persistent, sessionIdArg });
  if (persistentMode) {
    const refused = checkPersistentArgs({ persistent: args.persistent, sessionIdArg, sessionId });
    if (refused) return refused;
    if (hasWorker(args.worker)) return codedRefusal(PERSISTENT_CLI_UNSUPPORTED, 'PERSISTENT_CLI_UNSUPPORTED');
  }

  const globalConfig = readGlobalConfig();
  syncSessionConfig();
  const rawItems = batch ? args.tasks : [{ ...args, tasks: undefined, wait: undefined, persistent: undefined, session_id: undefined }];
  const needsDshMode = rawItems.some((item) => !hasWorker(item.worker !== undefined ? item.worker : args.worker));

  // ---------- v0.4.0 hub routing ----------
  // `activeHub` is the hub this dispatch talks to (null = standalone), and
  // `targetClient` is the PINNED client for it. Everything below goes through
  // those two, so nothing in this handler can drift onto a different hub
  // halfway through a batch.
  //
  // A follow-up turn on an already-routed session NEVER re-resolves: a session
  // lives on one hub, and resolveHubTarget may now legitimately prefer a hub
  // that has never heard of it (a freshly opened Desktop instance).
  const sessionPinned = persistentMode && sessionId !== null && hubSessionRoutes.has(sessionId);
  let activeHub = null;
  let dispatchMode = 'cli';
  if (needsDshMode) {
    activeHub = await resolveDispatchHub(sessionId, sessionPinned);
    dispatchMode = activeHub ? 'hub' : 'standalone';
  }
  if (persistentMode && dispatchMode !== 'hub') {
    return codedRefusal(PERSISTENT_STANDALONE_UNSUPPORTED, 'PERSISTENT_STANDALONE_UNSUPPORTED');
  }
  // Mutable on purpose: a draining-hub retry re-resolves and REBINDS both the
  // hub and its pinned client, so every later read follows the new target.
  let targetClient = activeHub ? hub.forBase(activeHub.url) : null;
  const bindHub = (hubInfo) => {
    activeHub = hubInfo;
    targetClient = hubInfo ? hub.forBase(hubInfo.url) : null;
    return hubInfo;
  };

  /**
   * Run a NEW dispatch against the active hub, surviving a draining hub once.
   *
   * An idle managed hub drains before it exits: `/ping` still answers while
   * every write is refused with `503 HUB_SHUTTING_DOWN`. Re-resolving after a
   * reset finds the replacement managed hub, so the dispatch lands instead of
   * failing because the hub it picked was in the middle of leaving.
   *
   * Deliberately NOT used for a follow-up `sessionTurn`: a pinned session cannot
   * move to a different hub, so retrying elsewhere would run the turn on a hub
   * that does not have the session.
   */
  const runWithFreshTarget = (fn) => {
    // The first resolveTarget() answers with the hub this dispatch already
    // picked; the SECOND one (only reached after a draining 503) MUST
    // re-discover, otherwise it would hand back the same draining hub and the
    // retry would fail identically for no reason.
    let reused = false;
    return withDrainingRetry(
      async () => {
        if (activeHub && !reused) {
          reused = true;
          return { client: targetClient, hub: activeHub };
        }
        const fresh = await resolveHubTarget(resolveHubOptions(true));
        if (!fresh) return null;
        bindHub(fresh);
        return { client: targetClient, hub: fresh };
      },
      async (target) => {
        if (!target) throw new Error('no DSH hub is reachable');
        return fn(target.client, target.hub);
      },
    );
  };

  const depthLimit = depthLimitNow();
  const prepared = [];
  const acquiredLocks = [];
  try {
    for (let index = 0; index < rawItems.length; index += 1) {
      const source = rawItems[index];
      if (batch && hasPersistentFields(source)) {
        throw Object.assign(new Error('persistent batch'), { response: codedRefusal('persistent and session_id are not supported on task items', 'PERSISTENT_BATCH_UNSUPPORTED') });
      }
      const merged = Object.fromEntries(Object.keys(swarmSharedShape)
        .filter((key) => (source[key] !== undefined || args[key] !== undefined))
        .map((key) => [key, source[key] !== undefined ? source[key] : args[key]]));
      const task = source.task ?? args.task;
      if (typeof task !== 'string' || task.trim() === '') {
        throw Object.assign(new Error('every task item requires a non-empty task string'), { response: codedRefusal('every task item requires a non-empty task string', 'INVALID_SWARM_ARGS') });
      }
      const workDir = resolveWorkerCwd(merged.cwd);
      const allowConcurrent = !!merged.allow_concurrent_cwd;
      const effort = merged.effort ?? sessionConfig.default_effort;
      const timeout = merged.timeout_seconds ?? sessionConfig.default_timeout_seconds;
      const worker = hasWorker(merged.worker) ? merged.worker.trim() : undefined;
      let profile = null;
      let perm = null;
      let tier = null;
      let binding = null;
      let taskWithContract;
      let backend;
      let mode;
      if (worker) {
        profile = resolveProfile(worker);
        taskWithContract = prepareCliDispatch({ worker, task, permission: merged.permission, allowConcurrentCwd: allowConcurrent });
        backend = profile.backend;
        mode = 'cli';
      } else {
        tier = applyTierPolicy(merged.tier);
        perm = resolveWorkerPermission({ permission: merged.permission, allowConcurrentCwd: allowConcurrent });
        taskWithContract = appendSummaryContract(task, { permission: perm.permission });
        binding = bindingForTier(tier);
        if (!isBindingAllowed(binding, globalConfig)) {
          throw Object.assign(new Error('model route not allowed'), { response: text(modelNotAllowedRefusal(binding, globalConfig, { tier })) });
        }
        backend = dispatchMode;
        mode = dispatchMode;
      }
      const origin = extendOrigin({ inherited: INHERITED_ORIGIN, backend, cwd: workDir, source: ORCHESTRATOR, depthLimit });
      if (!origin.ok) throw Object.assign(new Error('origin guard refused dispatch'), { response: originRefusal(origin) });
      const effectivePreset = worker ? null : presetForTier(tier, merged.preset);
      const presetExplicit = typeof merged.preset === 'string' && merged.preset.trim() !== '' ? merged.preset.trim() : null;
      const item = {
        index, task, taskWithContract, workDir, allowConcurrent, effort, timeout,
        worker, profile, perm, tier, binding, origin: origin.origin, effectivePreset,
        presetExplicit, merged, backend, mode, lock: null,
      };
      // Every writer is reserved before any item starts. The lock table itself
      // catches two writers in this batch that name the same canonical cwd.
      item.lock = await acquireDispatchLock({ cwd: workDir, backend, mode, allowConcurrent });
      acquiredLocks.push(item.lock);
      prepared.push(item);
    }
  } catch (err) {
    for (const lock of acquiredLocks.reverse()) lock.release();
    if (err?.response) return err.response;
    if (err instanceof CwdLockError) return text({ error: err.message, rejected_by: 'cwd-lock', holder: err.holder });
    throw err;
  }

  const releaseItemLock = (item) => item.lock?.release();
  const releaseAllLocks = () => { for (const item of prepared) releaseItemLock(item); };

  const hubPayload = (item, { persistent = false } = {}) => {
    const { perm, merged } = item;
    return {
      task: item.taskWithContract,
      tier: item.tier,
      effort: item.effort,
      cwd: item.workDir,
      source: ORCHESTRATOR,
      preset: item.effectivePreset,
      permission: perm.permission,
      allow_concurrent_cwd: item.allowConcurrent,
      maxPermission: perm.childMaxPermission,
      ...item.binding,
      ...(persistent ? { persistent: true } : {}),
      report_dir: sessionConfig.report_dir,
      inline_max_chars: merged.inline_max_chars !== undefined ? merged.inline_max_chars : sessionConfig.inline_max_chars,
      ...(merged.inline_limit === undefined ? {} : { inline_limit: merged.inline_limit }),
      ...(merged.full_reply === undefined ? {} : { full_reply: merged.full_reply }),
      stall_timeout_sec: merged.stall_timeout_sec ?? sessionConfig.stall_timeout_sec,
      on_approval: merged.on_approval ?? sessionConfig.on_approval,
      max_steps: merged.max_steps !== undefined ? merged.max_steps : sessionConfig.max_steps,
      max_output_tokens: merged.max_output_tokens !== undefined ? merged.max_output_tokens : sessionConfig.max_output_tokens,
      origin_chain: item.origin.chain,
      origin_depth: item.origin.depth,
    };
  };

  /**
   * Register a job the hub just accepted, and PIN it to that hub.
   *
   * `hubInfo` is the hub that actually answered — after a draining-hub retry it
   * may differ from the one this dispatch started out with, and the job belongs
   * to whichever hub accepted it.
   */
  const registerHubJob = (item, view, hubInfo = activeHub) => {
    updateCwdLockHolder({ cwd: item.workDir, jobId: view.id });
    recordJobRoute(view.id, hubInfo);
    hubOrigins.set(view.id, item.origin);
    hubDispatchMeta.set(view.id, {
      permission: item.perm.permission,
      effective_sandbox_mode: item.perm.effective_sandbox_mode,
      preset: item.effectivePreset,
      ...(item.perm.permission_warning ? { permission_warning: item.perm.permission_warning } : {}),
    });
    return attachOrigin(view, view.id);
  };

  /**
   * The hub fields every `dsh_swarm_worker` answer carries when the work really
   * ran on a hub. Naming the target and the URL is what lets a caller tell
   * "the managed hub I cold-started" from "the Desktop hub I already had", and
   * `watch_cmd` can then pin the watcher to the right one.
   */
  const hubFields = (hubInfo = activeHub) => (hubInfo
    ? { hub_target: hubInfo.kind ?? null, hub_url: redactHubUrl(hubInfo.url) }
    : {});

  const resultOptions = (item) => ({
    inline_limit: item.merged.inline_limit,
    inline_max_chars: item.merged.inline_max_chars,
    full_reply: item.merged.full_reply,
  });

  const runPersistent = async (item) => {
    let spawned;
    let turnSessionId = sessionId;
    let keepLockUntilSettled = false;
    const turnTimeoutMs = persistentTurnWatchdogMs(item.timeout);
    try {
      const base = hubPayload(item, { persistent: sessionId === null });
      const dispatch = {
        ...base,
        ...(item.presetExplicit !== null ? { preset: item.presetExplicit } : (sessionId === null ? {} : { preset: undefined })),
        ...(turnTimeoutMs === undefined ? {} : { turnTimeoutMs }),
      };
      // A follow-up that omitted preset must not send even the resolved default.
      if (sessionId !== null && item.presetExplicit === null) delete dispatch.preset;
      // A follow-up turn is PINNED to the session's own hub — never retried
      // elsewhere, because the session cannot move between hubs.
      spawned = sessionId !== null
        ? await targetClient.sessionTurn(sessionId, dispatch)
        : await runWithFreshTarget((client) => client.spawn(dispatch));
      turnSessionId = spawned?.sessionId ?? spawned?.session_id ?? turnSessionId;
      // Pin the session the moment its id is known: every later turn and the
      // eventual dsh_session_close must find the hub that owns it.
      if (turnSessionId) recordSessionRoute(turnSessionId, activeHub);
      if (!spawned?.id) {
        return { refusal: text({ error: 'the hub accepted the persistent dispatch but returned no job id', code: 'SESSION_RESUME_FAILED', session_id: turnSessionId }) };
      }
      registerHubJob(item, spawned, activeHub);
      const got = await targetClient.get(spawned.id, item.timeout);
      attachOrigin(got, spawned.id);
      if (!Object.hasOwn(got, 'result') && Object.hasOwn(spawned, 'result')) got.result = spawned.result;
      if (got.status === 'running') keepLockUntilSettled = true;
      return { view: got, sessionId: turnSessionId };
    } catch (err) {
      // A transport failure is not proof that the turn stopped. Confirm its
      // state without waiting; only a non-running answer permits lock release.
      if (spawned?.id) {
        try {
          if ((await targetClient.get(spawned.id, 0)).status === 'running') keepLockUntilSettled = true;
        } catch { /* unknown state: conservatively keep this turn's lock */ keepLockUntilSettled = true; }
      }
      const code = typeof err?.code === 'string' && /^(SESSION_|INVALID_PERSISTENT|MODEL_NOT_ALLOWED)/.test(err.code) ? err.code : null;
      if (code !== null) return { refusal: text({ error: err.message, code, session_id: turnSessionId }) };
      throw err;
    } finally {
      if (!keepLockUntilSettled) releaseItemLock(item);
    }
  };

  const startLocalJob = async (item) => {
    const { perm } = item;
    // Hand the reservation to the adapter in the SAME synchronous turn. Both
    // adapters acquire before their first await, so no competing dispatch can
    // slip between this release and their own correctly-permissioned acquire.
    releaseItemLock(item);
    return item.worker
      ? startCliJob({ worker: item.worker, task: item.taskWithContract, cwd: item.workDir, timeoutMs: item.timeout * 1000, source: ORCHESTRATOR, effort: item.effort, origin: item.origin, allowConcurrentCwd: item.allowConcurrent })
      : startJob({ task: item.taskWithContract, tier: item.tier, effort: item.effort, cwd: item.workDir, timeoutMs: item.timeout * 1000, source: ORCHESTRATOR, origin: item.origin, allowConcurrentCwd: item.allowConcurrent, permission: perm.permission, maxPermission: perm.childMaxPermission, preset: item.effectivePreset, ...item.binding });
  };

  const runOnce = async (item) => {
    let keepLockUntilSettled = false;
    if (item.backend === 'hub') {
      let spawned;
      try {
        spawned = await runWithFreshTarget((client) => client.spawn(hubPayload(item)));
        if (!spawned?.id) return { refusal: text({ error: 'the hub accepted the dispatch but returned no job id', code: 'DISPATCH_NO_JOB_ID' }) };
        registerHubJob(item, spawned, activeHub);
        const got = await targetClient.get(spawned.id, item.timeout);
        if (!Object.hasOwn(got, 'result') && Object.hasOwn(spawned, 'result')) got.result = spawned.result;
        attachOrigin(got, spawned.id);
        if (got.status === 'running') keepLockUntilSettled = true;
        return { view: got };
      } catch (err) {
        if (spawned?.id) {
          try {
            if ((await targetClient.get(spawned.id, 0)).status === 'running') keepLockUntilSettled = true;
          } catch { /* no confirmed running holder: release below */ }
        }
        if (err?.code === 'MODEL_NOT_ALLOWED') return { refusal: text(modelNotAllowedRefusal(item.binding, readGlobalConfig(), { tier: item.tier })) };
        throw err;
      } finally {
        if (!keepLockUntilSettled) releaseItemLock(item);
      }
    }

    try {
      const job = await startLocalJob(item);
      const view = jobView(job);
      attachOrigin(view, job.id);
      await waitJob(job.id, item.timeout * 1000);
      const settled = jobView(job, { withResult: true });
      if (settled.status === 'running') keepLockUntilSettled = true;
      return { view: settled };
    } finally {
      if (!keepLockUntilSettled) releaseItemLock(item);
    }
  };

  if (persistentMode) {
    const res = await runPersistent(prepared[0]);
    if (res.refusal) return res.refusal;
    const withSession = { ...res.view, session_id: res.sessionId ?? null };
    if (withSession.status === 'running') {
      return text({
        ...withSession,
        ...hubFields(),
        note: `still running after ${prepared[0].timeout}s; fetch dsh_worker_result, then continue this session with session_id`,
      });
    }
    return text({ ...finalizeWorkerResult(withSession, resultOptions(prepared[0])), ...hubFields() });
  }

  /** Start one task WITHOUT waiting for it. The lock stays reserved for the job. */
  const enqueueSingle = async (item) => {
    if (item.backend !== 'hub') {
      const job = await startLocalJob(item);
      return jobView(job);
    }
    // A brand-new dispatch may survive a draining hub by re-resolving.
    const spawned = await runWithFreshTarget((client) => client.spawn(hubPayload(item)));
    if (!spawned?.id) {
      releaseItemLock(item);
      throw Object.assign(new Error('the hub accepted the dispatch but returned no job id'), { code: 'DISPATCH_NO_JOB_ID' });
    }
    return registerHubJob(item, spawned, activeHub);
  };

  if (!batch && !wait) {
    let view;
    try {
      view = await enqueueSingle(prepared[0]);
    } catch (err) {
      releaseItemLock(prepared[0]);
      if (err instanceof CwdLockError) return text({ error: err.message, rejected_by: 'cwd-lock', holder: err.holder });
      return text({ error: err?.message ?? String(err), ...(err?.code ? { code: err.code } : {}) });
    }
    const ids = [view.id];
    const payload = {
      ok: true,
      jobs: [view],
      job_ids: ids,
      // Pin the watcher to the hub that accepted the job.
      watch_cmd: watchCommand(ids, prepared[0].backend === 'hub' ? activeHub?.url : undefined),
      id: view.id,
      job: view,
    };
    return text(prepared[0].backend === 'hub' ? { ...payload, ...hubFields() } : payload);
  }

  if (!batch) {
    const item = prepared[0];
    let res = await runOnce(item);
    if (res.refusal) return res.refusal;
    let job = res.view;
    if (job.status === 'running') {
      const payload = { ...job, note: `still running after ${item.timeout}s; fetch dsh_worker_result` };
      return text(item.backend === 'hub' ? { ...payload, ...hubFields() } : payload);
    }
    if (job.status === 'failed' && sessionConfig.escalate_on_failure && !item.worker
        && item.tier === 'flash' && sessionConfig.tier_policy !== 'flash-only') {
      syncSessionConfig();
      const latestGlobal = readGlobalConfig();
      const proBinding = bindingForTier('pro');
      if (!isBindingAllowed(proBinding, latestGlobal)) {
        return text(modelNotAllowedRefusal(proBinding, latestGlobal, {
          tier: 'pro',
          escalation_suppressed: true,
          first_result: finalizeWorkerResult(job, resultOptions(item)),
        }));
      }
      const firstError = job.error ?? job.stopReason ?? 'unknown failure';
      const proItem = {
        ...item,
        tier: 'pro',
        binding: proBinding,
        effectivePreset: presetForTier('pro', item.merged.preset),
        lock: null,
      };
      try {
        proItem.lock = await acquireDispatchLock({ cwd: item.workDir, backend: item.backend, mode: item.mode, allowConcurrent: item.allowConcurrent });
      } catch (err) {
        if (err instanceof CwdLockError) return text({ error: err.message, rejected_by: 'cwd-lock', holder: err.holder });
        throw err;
      }
      res = await runOnce(proItem);
      if (res.refusal) return res.refusal;
      job = res.view;
      if (job.status === 'running') {
        const payload = { ...job, escalated: true, note: `escalated to pro, still running after ${item.timeout}s; fetch dsh_worker_result` };
        return text(item.backend === 'hub' ? { ...payload, ...hubFields() } : payload);
      }
      const escalated = finalizeWorkerResult({ ...job, escalated: true, flash_failure: String(firstError).slice(0, 200) }, resultOptions(proItem));
      return text(item.backend === 'hub' ? { ...escalated, ...hubFields() } : escalated);
    }
    const done = finalizeWorkerResult(job, resultOptions(item));
    return text(item.backend === 'hub' ? { ...done, ...hubFields() } : done);
  }

  const allHub = prepared.every((item) => item.backend === 'hub');
  let started;
  if (allHub) {
    try {
      // The whole batch lands on ONE hub, so it needs one draining-hub retry —
      // not one per item. `activeHub` is rebound to whichever hub accepted it.
      started = await runWithFreshTarget(async (client) => {
        const views = prepared.length === 1
          ? [await client.spawn(hubPayload(prepared[0]))]
          : await client.spawnBatch(prepared.map((item) => hubPayload(item)));
        return views;
      });
      if (!Array.isArray(started) || started.length !== prepared.length || started.some((view) => !view?.id)) {
        releaseAllLocks();
        return text({ error: 'the hub accepted the batch but returned an incomplete job list', code: 'DISPATCH_NO_JOB_ID' });
      }
    } catch (err) {
      releaseAllLocks();
      if (err?.code) return text({ error: err.message, code: err.code });
      throw err;
    }
    started = started.map((view, index) => registerHubJob(prepared[index], view, activeHub));
  } else {
    // Mixed CLI / standalone / hub batches start only after the WHOLE batch has
    // passed validation and lock reservation. Local adapters receive
    // allowConcurrentCwd:true because their pre-reserved lock is owned here.
    started = await Promise.all(prepared.map(async (item) => {
      try {
        if (item.backend === 'hub') {
          // Hold the answer before registering anything: a hub that accepted
          // the POST but answered without a job id would otherwise write
          // `jobId: undefined` into the lock table, and no later release path
          // (result/cancel/status) could ever match that entry — the cwd would
          // be pinned forever. Release the reservation now instead.
          const spawned = await runWithFreshTarget((client) => client.spawn(hubPayload(item)));
          if (!spawned?.id) {
            releaseItemLock(item);
            return {
              error: 'the hub accepted the dispatch but returned no job id',
              code: 'DISPATCH_NO_JOB_ID',
              cwd: item.workDir,
            };
          }
          return registerHubJob(item, spawned, activeHub);
        }
        const job = await startLocalJob(item);
        return jobView(job);
      } catch (err) {
        releaseItemLock(item);
        if (err instanceof CwdLockError) return { error: err.message, rejected_by: 'cwd-lock', holder: err.holder, cwd: item.workDir };
        return { error: err?.message ?? String(err), ...(err?.code ? { code: err.code } : {}), cwd: item.workDir };
      }
    }));
  }

  // Every job started here may sit on a DIFFERENT hub in a mixed batch, so the
  // watcher command is pinned only when the whole batch shares one hub.
  const ids = started.map((view) => view?.id).filter((id) => typeof id === 'string' && id !== '');
  const sharedHubUrl = prepared.every((item) => item.backend === 'hub') && activeHub ? activeHub.url : null;
  if (!wait) {
    const payload = {
      ok: true,
      jobs: started,
      job_ids: ids,
      watch_cmd: watchCommand(ids, sharedHubUrl),
      ...(started.length === 1 ? { id: started[0]?.id, job: started[0] } : {}),
    };
    return text(activeHub ? { ...payload, ...hubFields() } : payload);
  }

  if (allHub) {
    const latest = new Map(started.map((view) => [view.id, view]));
    const deadline = Date.now() + Math.max(...prepared.map((item) => item.timeout)) * 1000;
    const releaseSettled = () => {
      for (const item of prepared) {
        const view = latest.get(started[item.index]?.id);
        if (!view || view.status !== 'running') releaseItemLock(item);
      }
    };
    try {
      // Every job in this branch lives on the SAME hub: `activeHub` (possibly
      // rebound by the draining retry above). Reading through the pinned client
      // keeps the wait on that hub even if discovery moves meanwhile.
      const waitClient = activeHub ? hub.forBase(activeHub.url) : hub;
      while ([...latest.values()].some((view) => view.status === 'running') && Date.now() < deadline) {
        const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        const sliceSec = Math.max(1, Math.min(MAX_POLL_SLICE_SECONDS, remaining));
        const waited = await waitClient.waitJobs({ ids, mode: 'all', wait: sliceSec });
        for (const view of waited?.settled ?? []) {
          if (view?.id) latest.set(view.id, attachOrigin(view, view.id));
        }
        // /jobs/wait keeps running entries as full ID strings, not job views.
        for (const id of waited?.running ?? []) {
          latest.set(id, latest.get(id) ?? { id, status: 'running' });
        }
        for (const id of waited?.missing ?? []) latest.delete(id);
        releaseSettled();
      }
    } catch (err) {
      // Reconcile before releasing anything: network uncertainty must never
      // unlock a writer that is still running on the hub.
      const probeClient = activeHub ? hub.forBase(activeHub.url) : hub;
      const probed = await Promise.all(ids.map(async (id) => {
        try {
          return await probeClient.get(id, 0);
        } catch (probeErr) {
          // The hub answered "no such job": the job provably does not exist, so
          // drop it from the table. `releaseSettled()` below then finds no
          // running view for it and releases that cwd. Keeping a synthetic
          // `{ status: 'running' }` here would pin the cwd forever, which is
          // exactly the leak this reconciliation exists to close.
          if (isHubJobNotFound(probeErr)) {
            latest.delete(id);
            return null;
          }
          // Anything else (5xx, timeout, refused socket) proves nothing: hold
          // the last known view so the lock survives a hub blip.
          return latest.get(id) ?? { id, status: 'running' };
        }
      }));
      for (const view of probed) if (view?.id) latest.set(view.id, attachOrigin(view, view.id));
      releaseSettled();
      throw err;
    }
    releaseSettled();
    const results = prepared.map((item, index) => {
      const view = latest.get(started[index].id) ?? { id: started[index].id, status: 'failed', error: 'job is no longer known to the hub' };
      return view.status === 'running'
        ? { ...view, note: `still running after the batch deadline; fetch dsh_worker_result` }
        : finalizeWorkerResult(view, resultOptions(item));
    });
    return text(activeHub
      ? { ok: true, results, job_ids: ids, ...hubFields() }
      : { ok: true, results, job_ids: ids });
  }

  /**
   * The wait phase failed for ONE item. Decide whether its cwd may be unlocked.
   *
   * This is the leak the earlier code closed too eagerly and too rarely at
   * once: it released nothing (so a settled hub job pinned its cwd) while the
   * `allHub` branch released on any error at all (so a network blip could
   * unlock a live writer). The rule is the same everywhere — only POSITIVE
   * evidence of settlement releases a lock:
   *
   *   hub:  `no such job` / 404 → the hub does not know the job, it is gone.
   *         Otherwise ASK (`wait = 0`, a plain read): only a confirmed
   *         non-running status releases. A probe that itself fails — 5xx,
   *         timeout, reset socket — proves nothing and keeps the lock.
   *   local: the job registry is the authority (plus the pid, when the row
   *         carries one, because a row can outlive its OS process).
   */
  const releaseIfSettled = async (item, jobId, err) => {
    if (item.backend === 'hub') {
      if (isHubJobNotFound(err)) {
        releaseItemLock(item);
        return;
      }
      try {
        // Ask the job's own hub when the route is known (a mixed batch can span
        // hubs); with no route, resolve without ever auto-starting a new one.
        const pinnedUrl = hubJobRoutes.get(jobId)?.url ?? null;
        let probeClient = hub;
        if (pinnedUrl) {
          probeClient = hub.forBase(pinnedUrl);
        } else {
          const resolved = await resolveHubTarget(resolveHubOptions(false));
          if (resolved) probeClient = hub.forBase(resolved.url);
        }
        const probed = await probeClient.get(jobId, 0);
        if (!probed || probed.status !== 'running') releaseItemLock(item);
      } catch (probeErr) {
        // A 404 here is the same positive proof the outer error may have
        // lacked (a wrapped transport failure); anything else keeps the lock.
        if (isHubJobNotFound(probeErr)) releaseItemLock(item);
      }
      return;
    }
    const job = getJob(jobId);
    if (!job || job.status !== 'running' || (job.pid && !procAlive(job.pid))) releaseItemLock(item);
  };

  const results = await Promise.all(prepared.map(async (item, index) => {
    const view = started[index];
    if (!view?.id) {
      // A start that produced no job id (a hub that answered without one, or a
      // per-item failure above) never became a holder, so its reservation must
      // not be carried into the wait phase — nothing would ever release it.
      releaseItemLock(item);
      return view;
    }
    try {
      // Follow the JOB's hub, not this process's notion of "the" hub: a mixed
      // batch may have placed different items on different hubs. With no known
      // route at all, the dynamic client is the documented fallback.
      const jobPinnedUrl = item.backend === 'hub'
        ? (hubJobRoutes.get(view.id)?.url ?? activeHub?.url ?? null)
        : null;
      const jobClient = jobPinnedUrl ? hub.forBase(jobPinnedUrl) : hub;
      const current = item.backend === 'hub'
        ? await jobClient.get(view.id, item.timeout)
        : (await waitJob(view.id, item.timeout * 1000), jobView(getJob(view.id), { withResult: true }));
      if (current.status !== 'running') releaseItemLock(item);
      return current.status === 'running'
        ? { ...attachOrigin(current, view.id), note: `still running after ${item.timeout}s; fetch dsh_worker_result` }
        : finalizeWorkerResult(attachOrigin(current, view.id), resultOptions(item));
    } catch (err) {
      await releaseIfSettled(item, view.id, err);
      return { ...view, error: err?.message ?? String(err), retryable: true };
    }
  }));
  return text({ ok: true, results, job_ids: ids });
});

// Task items are passthrough for presence checks. The top-level schema stays a
// normal object so its advertised JSON Schema keeps direct, readable types.

server.registerTool('dsh_worker_probe', {
  title: 'Probe a configured worker model route',
  description: 'Explicitly test one provider/model pair already configured in dsh-crew-x with a small no-op tool-call request. provider/model overrides are resolved together with the selected tier and must exactly match an allowed_bindings pair; unconfigured combinations are refused before any hub request. Requires the hub. Does not start a worker or change bindings; it may consume one model request.',
  inputSchema: { tier: z.enum(['flash', 'pro']).optional(), provider: z.string().optional(), model: z.string().optional() },
}, async ({ tier, provider, model }) => {
  syncSessionConfig();
  const globalConfig = readGlobalConfig();
  const bound = bindingForTier(tier ?? sessionConfig.default_tier);
  const target = { provider: provider?.trim() || bound.provider, model: model?.trim() || bound.model };
  // This gate intentionally precedes ANY hub work — a resolution, a probe, or a
  // cold start: a denied route must cause zero hub traffic AND zero hub launch.
  if (!isBindingAllowed(target, globalConfig)) {
    return text(modelNotAllowedRefusal(target, globalConfig, { tool_call_verified: false }));
  }
  // A probe is a deliberate, user-requested action against a live model route,
  // so it IS allowed to cold-start a managed hub (allowAutoStart: true).
  let activeHub = await resolveHubTarget(resolveHubOptions(true));
  if (!activeHub) return text({ status: 'hub_unavailable', tool_call_verified: false });
  // The first attempt reuses the hub resolved above; only a draining 503 makes
  // the retry re-discover (and thus find a replacement managed hub).
  let reused = false;
  const result = await withDrainingRetry(
    async () => {
      if (activeHub && !reused) {
        reused = true;
        return activeHub;
      }
      activeHub = await resolveHubTarget(resolveHubOptions(true));
      return activeHub;
    },
    async (hubInfo) => {
      if (!hubInfo) throw new Error('no DSH hub is reachable');
      return hub.forBase(hubInfo.url).probe(target);
    },
  );
  return text({ ...result, hub_target: activeHub?.kind ?? null, hub_url: activeHub ? redactHubUrl(activeHub.url) : null });
});

const BINDING_OVERRIDE_KEYS = ['flash_provider', 'flash_model', 'pro_provider', 'pro_model'];

server.registerTool('dsh_worker_config', {
  title: 'Session worker configuration',
  description: 'Read or update session-level worker settings: enable/disable dispatch, defaults, mode, tier policy, escalation, presets, report_dir, execution budgets and persistent sessions. flash/pro provider/model overrides must resolve to exact provider/model pairs in the current global allowed_bindings; they are validated atomically before session state changes. available_providers describes host routes but is NOT permission to use them. Call with no arguments to read. reset:true restores global defaults. Session-only.',
  inputSchema: {
    enabled: z.boolean().optional().describe('false = refuse all worker dispatch this session'),
    default_tier: z.enum(['flash', 'pro']).optional(),
    default_effort: z.enum(['off', 'high', 'max']).optional(),
    mode: z.enum(['auto', 'hub', 'standalone']).optional(),
    default_timeout_seconds: z.number().int().positive().max(7200).optional(),
    tier_policy: z.enum(['auto', 'flash-only', 'pro-only']).optional().describe('flash-only / pro-only clamp every dispatch to one tier'),
    escalate_on_failure: z.boolean().optional().describe('retry a failed blocking single flash run once on an allowed pro route'),
    preset_flash: z.string().optional().describe('hub-mode agent preset for flash workers (preset id, or "default")'),
    preset_pro: z.string().optional().describe('hub-mode agent preset for pro workers (preset id, or "default")'),
    report_dir: z.string().optional().describe('Directory for offloaded worker reports (relative paths resolve against worker cwd; empty string restores <cwd>/.dsh-reports).'),
    flash_provider: z.string().optional().describe('Provider for flash. The final provider/model pair must match allowed_bindings; empty string clears this session override and is validated too.'),
    flash_model: z.string().optional().describe('Model for flash. The final provider/model pair must match allowed_bindings; empty string clears this session override and is validated too.'),
    pro_provider: z.string().optional().describe('Provider for pro. The final provider/model pair must match allowed_bindings; empty string clears this session override and is validated too.'),
    pro_model: z.string().optional().describe('Model for pro. The final provider/model pair must match allowed_bindings; empty string clears this session override and is validated too.'),
    origin_depth_limit: z.number().int().min(1).max(32).optional().describe('Max worker→worker origin-chain depth (default 3).'),
    stall_timeout_sec: stallTimeoutSecSchema,
    on_approval: onApprovalSchema,
    max_steps: maxStepsSchema,
    max_output_tokens: maxOutputTokensSchema,
    inline_max_chars: inlineMaxCharsSchema,
    persistent_sessions: z.boolean().optional().describe('Enable opt-in persistent DSH sessions (default false; global config value otherwise).'),
    // ---------- hub routing (v0.4.0) ----------
    hub_target: z.enum(['auto', 'desktop', 'web']).optional().describe('Preferred DSH hub target: "auto" (desktop first, then managed web), "desktop" (non-managed only, never auto-starts), or "web" (managed/manual web hub).'),
    hub_auto_start: z.boolean().optional().describe('Auto-start a managed headless web hub on demand when no hub is reachable (default true).'),
    hub_idle_shutdown_sec: z.number().int().min(0).max(86400).optional().describe('Idle self-shutdown timeout in seconds for an auto-started managed web hub (default 300; 0 disables).'),
    hub_profile: z.string().min(1).optional().describe('DSH profile passed to `dsh --profile <name> --no-open --port 0` when auto-starting a managed web hub (default "web").'),
    hub_boot_timeout_sec: z.number().int().min(1).max(120).optional().describe('Boot timeout in seconds when waiting for an auto-started managed web hub (default 25).'),
    reset: z.boolean().optional().describe('true = restore all global defaults first; the draft is validated before committing'),
  },
}, async ({ reset, ...patch }) => {
  syncSessionConfig();
  const draftOverrides = reset ? {} : { ...sessionOverrides };
  for (const [key, value] of Object.entries(patch)) if (value !== undefined) draftOverrides[key] = value;
  const globalConfig = readGlobalConfig();
  const candidateConfig = buildSessionConfig(globalConfig, draftOverrides);
  const touchesBindings = reset === true || BINDING_OVERRIDE_KEYS.some((key) => Object.hasOwn(patch, key));
  if (touchesBindings) {
    const rejectedBindings = TIERS.map((tier) => ({ tier, ...resolveTierBinding(tier, candidateConfig) }))
      .filter((binding) => !isBindingAllowed(binding, globalConfig));
    if (rejectedBindings.length > 0) {
      return text(modelNotAllowedRefusal(rejectedBindings[0], globalConfig, {
        rejected_bindings: rejectedBindings,
        bindings: describeBindings(sessionConfig),
      }));
    }
  }

  if (reset) for (const key of Object.keys(sessionOverrides)) delete sessionOverrides[key];
  Object.assign(sessionOverrides, draftOverrides);
  syncSessionConfig();
  // Read-only: inspects where the session WOULD dispatch, and must never start a
  // managed hub as a side effect of being asked about configuration.
  const resolved = await resolveHubTarget(resolveHubOptions(false));
  const reachable = Boolean(resolved);
  const activeHubUrl = reachable ? redactHubUrl(resolved.url) : null;
  // Null means the standalone process cannot enumerate host routes, not that
  // none exist. The allow list above, not this catalog, authorizes a route.
  const available = reachable ? (await hub.forBase(resolved.url).providers()).providers : null;
  const bindings = describeBindings(sessionConfig);
  const custom = Object.entries(bindings).filter(([, binding]) => binding.custom).map(([tier]) => tier);
  const unknown = available === null ? [] : custom.filter((tier) => !available.some((p) => p.id === bindings[tier].provider));
  return text({
    ...sessionConfig,
    hub_reachable: reachable,
    hub_url: activeHubUrl,
    // The KIND of hub that resolution landed on. Kept beside — never on top of —
    // config's `hub_target`, which is the REQUEST ("auto"/"desktop"/"web").
    active_hub_kind: resolved?.kind ?? null,
    bindings,
    allowed_bindings: configuredBindings(globalConfig),
    available_providers: available,
    ...(available === null && custom.length > 0
      ? { providers_note: 'The hub is not reachable, so configured provider ids could not be checked against DSH. A route DSH does not know will fail at dispatch, not here.' }
      : {}),
    ...(unknown.length > 0
      ? { providers_warning: `DSH has no provider route named ${unknown.map((t) => JSON.stringify(bindings[t].provider)).join(', ')} (bound to: ${unknown.join(', ')}). Configure it in DSH first, or these dispatches will fail.` }
      : {}),
    ...(custom.length > 0
      ? { route_caveat: 'Appearing in available_providers only means an adapter is registered, NOT that it can run a worker. Measured: a route registered purely to re-route another provider fails a dispatch with "registration.adapter.prepareCall is not a function". Probe the configured route with dsh_worker_probe; a successful probe is one observation, not a permanent capability guarantee.' }
      : {}),
    worker_profiles: listProfiles(),
    max_permission: readMaxPermission() ?? null,
    origin: { chain: INHERITED_ORIGIN.chain, depth: INHERITED_ORIGIN.depth, depth_limit: depthLimitNow() },
  });
});

server.registerTool('dsh_worker_status', {
  title: 'DSH worker status',
  description: 'List all DSH worker jobs in this session with live progress (turn/step, current tool, token usage) plus the cwd advisory locks (kind: "cwd-lock" entries show which workspace is held by which running job). Use it before dispatching into a busy workspace and to see whether spawned jobs are still running.',
  inputSchema: {},
}, async () => {
  // Read-only: NEVER auto-starts a managed hub (allowAutoStart: false), even
  // when hub_target says "web" — asking what is running must not start anything.
  const resolved = await resolveHubTarget(resolveHubOptions(false));

  // Jobs may live on several hubs: the one resolution picks now, plus every hub
  // this session has dispatched to (a route survives a Desktop instance opening
  // or a managed hub being replaced). One list per unique URL.
  const urlsToQuery = [];
  if (resolved?.url) urlsToQuery.push(resolved.url);
  for (const entry of hubJobRoutes.values()) {
    if (entry?.url && !urlsToQuery.includes(entry.url)) urlsToQuery.push(entry.url);
  }

  // `respondedByUrl` distinguishes "this hub answered with an empty/absent job"
  // from "this hub could not be asked at all" — only the former is evidence that
  // a hub-held cwd lock may be released.
  const respondedByUrl = new Map();
  const remoteJobsById = new Map();
  for (const url of urlsToQuery) {
    const list = await hub.forBase(url).list().catch(() => null);
    respondedByUrl.set(url, list);
    for (const job of Array.isArray(list) ? list : []) {
      if (job && typeof job.id === 'string') remoteJobsById.set(job.id, job);
    }
  }
  const remoteJobs = [...remoteJobsById.values()];

  // Hub-held locks release only on POSITIVE evidence from the job's OWN hub: a
  // different hub's job list says nothing about it, and a failed fetch says
  // nothing at all.
  for (const l of getCwdLocks()) {
    if (l.holder.mode !== 'hub') continue;
    const ownerUrl = hubJobRoutes.get(l.holder.jobId)?.url ?? resolved?.url ?? null;
    if (ownerUrl === null) continue;
    const answered = respondedByUrl.get(ownerUrl);
    if (answered === null || answered === undefined) continue;
    const j = remoteJobsById.get(l.holder.jobId);
    if (j === undefined || j.status !== 'running') releaseCwdLockByJobId(l.holder.jobId);
  }

  for (const j of remoteJobs) attachOrigin(j, j.id);
  // Local (standalone / cli) locks: their holders live in THIS process, so the
  // evidence is local and needs no hub — it is checked whether or not the hub
  // answered. A local settle path releases its own lock, but a job row can
  // outlive its OS process (killed runtime, crashed CLI child), and that ghost
  // row is exactly what pins a cwd until someone notices. Purge it here.
  for (const l of getCwdLocks()) {
    if (l.holder.mode !== 'standalone' && l.holder.mode !== 'cli') continue;
    const j = getJob(l.holder.jobId);
    if (!j || j.status !== 'running' || (j.pid && !procAlive(j.pid))) releaseCwdLockByJobId(l.holder.jobId);
  }
  const local = listJobs().map((j) => jobView(j));
  const locks = getCwdLocks().map((l, i) => ({
    kind: 'cwd-lock',
    id: `cwd-lock-${i + 1}`,
    cwd: l.cwd,
    holder: l.holder,
    note: 'advisory workspace lock: a running worker holds this cwd, so a new dispatch to it is refused (unless allow_concurrent_cwd is set)',
  }));
  return text([...remoteJobs, ...local, ...locks]);
});

server.registerTool('dsh_worker_result', {
  title: 'DSH worker result',
  description: 'Read the current result of a worker job immediately; this endpoint never waits or polls. Use dsh-watch.mjs (the watch_cmd returned by dsh_swarm_worker) for event-driven completion notification. Settled jobs reuse the Hub settlement summary and report without writing a second report. full_reply=true or inline_max_chars=-1 returns the complete in-memory body; otherwise large done results omit result and non-done results return a bounded preview. If a result seems missing or stale (for example after a hub restart orphaned the job), verify against the working tree and dsh_worker_status.',
  inputSchema: {
    job_id: z.string(),
    inline_limit: inlineLimitSchema,
    inline_max_chars: inlineMaxCharsSchema,
    full_reply: fullReplySchema,
  },
}, async ({ job_id, inline_limit, inline_max_chars, full_reply }) => {
  syncSessionConfig();
  if (job_id.startsWith('hub-')) {
    let view;
    // Read-only: resolve without ever auto-starting a managed hub.
    const { client: jobClient, url: jobUrl } = await pinnedJobClient(job_id);
    try {
      view = await jobClient.get(job_id, 0);
    } catch (err) {
      // Only a 404 / "no such job" proves the holder is gone (a restarted hub
      // forgets its jobs), so that — and only that — may free the cwd. A 5xx,
      // a timeout or a broken socket says nothing about the job: the worker may
      // still be writing, and unlocking here would admit a second writer.
      if (isHubJobNotFound(err)) releaseCwdLockByJobId(job_id);
      return text(isHubBusinessError(err) ? hubBusinessRefusal(err) : hubUnreachable(err, jobUrl));
    }
    attachOrigin(view, view.id);
    if (view.status === 'running') return text(view);
    releaseCwdLockByJobId(job_id);
    if (!Object.hasOwn(view, 'result')) return text(view);
    return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply }));
  }
  const job = getJob(job_id);
  if (!job) return text({ error: `no such job: ${job_id}` });
  const view = jobView(job, { withResult: true });
  if (view.status === 'running') return text(view);
  return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply }));
});

server.registerTool('dsh_worker_cancel', {
  title: 'Cancel DSH worker',
  description: 'Cancel a running worker job: terminates its runtime process and releases its cwd lock. Use it when a workspace lock is held by a job that is stuck or no longer needed, so a new dispatch to that cwd can proceed.',
  inputSchema: { job_id: z.string() },
}, async ({ job_id }) => {
  if (job_id.startsWith('hub-')) {
    let view;
    // Read-only/control: same pinned-then-resolved lookup, never an auto-start.
    const { client: jobClient, url: jobUrl } = await pinnedJobClient(job_id);
    try {
      view = await jobClient.cancel(job_id);
    } catch (err) {
      // As in dsh_worker_result: a job the hub no longer knows cannot be holding
      // its cwd, so its lock is garbage and is released. Every other failure
      // (5xx / timeout / disconnect) leaves the lock in place — the cancel may
      // never have reached the runtime, so the worker may still be running.
      if (isHubJobNotFound(err)) releaseCwdLockByJobId(job_id);
      return text(isHubBusinessError(err) ? hubBusinessRefusal(err) : hubUnreachable(err, jobUrl));
    }
    attachOrigin(view, view.id);
    releaseCwdLockByJobId(job_id); // cancelled = holder being disposed
    return text(view);
  }
  if (!getJob(job_id)) return text({ error: `no such job: ${job_id}` });
  return text(jobView(await cancelJob(job_id), { withResult: true }));
});

server.registerTool('dsh_session_close', {
  title: 'Close DSH persistent session',
  description: 'Destroy one opt-in persistent DSH session on the hub: its agent, its conversation context and any in-flight turn. Call it when a persistent worker is done for good (before the forwarded subagent ends its life). Only sessions created with persistent: true can be closed; a closed session_id is tombstoned, so a later turn with it fails with SESSION_CLOSED instead of silently starting fresh. Requires persistent_sessions enabled (else PERSISTENT_SESSIONS_DISABLED).',
  inputSchema: {
    session_id: z.string().describe('The session_id a persistent: true dispatch returned'),
  },
}, async ({ session_id }) => {
  syncSessionConfig();
  // Feature flag first: while persistent sessions are off, that is the reason
  // nothing can be closed, whatever the argument looks like.
  if (!sessionConfig.persistent_sessions) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, 'PERSISTENT_SESSIONS_DISABLED');
  const sessionId = sessionIdArgOf(session_id);
  if (sessionId === null) return codedRefusal('session_id is required', 'INVALID_PERSISTENT_ARGS');
  // Close on the hub that OWNS the session. A session created on a managed hub
  // stays there; falling back to discovery could target a hub that never heard
  // of it and answer 404 while the session keeps running (and keeps its agent).
  const pinnedUrl = hubSessionRoutes.get(sessionId)?.url ?? null;
  let targetUrl = pinnedUrl;
  if (!targetUrl) {
    // Read-only: no auto-start. A session needing a fresh hub is not a session
    // this server can close.
    const resolved = await resolveHubTarget(resolveHubOptions(false));
    if (!resolved) return codedRefusal(PERSISTENT_STANDALONE_UNSUPPORTED, 'PERSISTENT_STANDALONE_UNSUPPORTED');
    targetUrl = resolved.url;
  }
  try {
    const result = await hub.forBase(targetUrl).closeSession(sessionId);
    // The route is dead once the hub confirms the close: drop it, so the map
    // cannot grow without bound and a reuse of the id hits the hub's tombstone
    // instead of a stale route.
    hubSessionRoutes.delete(sessionId);
    return text({ ...result, session_id: result?.session_id ?? sessionId });
  } catch (err) {
    // A hub that answers 404 / SESSION_CLOSED has nothing left to close either,
    // so the route is dropped there too — the caller's view is the same.
    if (isHubJobNotFound(err) || err?.code === 'SESSION_CLOSED') hubSessionRoutes.delete(sessionId);
    // Closing is idempotent from the caller's point of view: an already-closed
    // (or never-seen) session leaves nothing behind, and the hub kept the
    // reason in its prose. Report it as an answer, not a crash.
    return text({ error: err?.message ?? String(err), ...(err?.code ? { code: err.code } : {}), session_id: sessionId, closed: false });
  }
});

await server.connect(new StdioServerTransport());
