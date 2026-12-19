// @ts-check
// MCP stdio server exposing the DSH worker pool to Claude Code / Codex.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import { cancelJob, listJobs, getJob, jobView } from './jobs.mjs';
import { hub, redactHubUrl, getLastProbeDiagnostics } from './hub-client.mjs';
import { listProfiles } from './worker-profiles.mjs';
import { DEFAULT_ORIGIN_DEPTH_LIMIT } from './origin-guard.mjs';
import { getCwdLocks } from './cwd-lock.mjs';
import { PERMISSIONS, readMaxPermission } from './permission-policy.mjs';
import { readGlobalConfig } from './config-store.mjs';
import {
  TIERS,
  configuredBindings,
  describeBindings,
  describeCustomTiers,
  isBindingAllowed,
  isKnownTier,
  listKnownTiers,
  normalizeCustomTiers,
  resolveTierBinding,
} from './tier-binding.mjs';
import { createHubRouter } from './mcp/hub-router.mjs';
import {
  INHERITED_ORIGIN,
  PERSISTENT_SESSIONS_DISABLED,
  PERSISTENT_STANDALONE_UNSUPPORTED,
  codedRefusal,
  createSwarmDispatcher,
  finalizeWorkerResult,
  modelNotAllowedRefusal,
  sessionIdArgOf,
  text,
} from './mcp/swarm-dispatch.mjs';

/** @typedef {import('./types.d.ts').GlobalConfig} GlobalConfig */
/** @typedef {import('./types.d.ts').SessionConfig} SessionConfig */

const server = new McpServer({ name: 'dsh-crew-x', version: '0.6.2' });

const tierSchema = z.string().min(1).optional().describe('Worker model tier ("flash", "pro", or a configured custom tier id; custom tiers require explicit opt-in from the user). flash = mechanical, well-scoped work (single-file edits, lookups, formatting); pro = multi-file changes, debugging, design judgment. Omit to use the session default. Ignored when worker= is set.');
const effortSchema = z.enum(['off', 'high', 'max']).optional().describe('Reasoning effort for the worker. Omit to use the session default. With worker= it only applies when passed explicitly and the profile supports it (agy maps to low/medium/high).');
const workerSchema = z.string().optional().describe('Named CLI worker profile (e.g. "agy" or "grok"). Explicit opt-in only: set it when the user explicitly asks for that external coding CLI, never as a default. When set, dispatch bypasses tier/mode and runs the task through that CLI; the profile pins backend×model×effort. See dsh_worker_config output, worker_profiles field, for the available profiles.');
const allowConcurrentCwdSchema = z.boolean().optional().describe('Allow this dispatch even though another running worker already holds the same cwd (workspace) lock. Default false: concurrent writers corrupt a shared repo, so the second dispatch is refused with the holder info instead of queueing. Set true only for read-only tasks (defaults permission to "read-only" and rejects non-read-only permissions).');
const permissionSchema = z.enum(PERMISSIONS).optional().describe('Per-task DSH sandbox permission: "read-only" (no writes, skips Windows ACL grants; default when allow_concurrent_cwd=true), "workspace-write" (default when allow_concurrent_cwd=false; read/write inside cwd), "auto" (workspace-write with temporary git worktree fallback on Windows ACL failure), "full-access" (explicit opt-in only -> danger-full-access).');
const presetSchema = z.string().optional().describe('Optional hub-mode agent preset id for this task (overrides session preset_flash / preset_pro).');
const inlineLimitSchema = z.number().int().positive().optional().describe('Override the inline output-token threshold (default 1500 tokens; char threshold scales proportionally as round(inline_limit * 4000 / 1500), default 4000 chars). Outputs exceeding the threshold are offloaded to report_path with only summary + stats returned unless full_reply=true.');
const fullReplySchema = z.boolean().optional().describe('When true, keep the full result text inline even when offloaded to report_path or when the job failed.');

// ---------- execution primitives shared by the dispatch tools ----------
const stallTimeoutSecSchema = z.number().int().min(0).max(7200).optional().describe('Seconds without session/event before aborting a stalled worker (default 180; 0 disables).');
const onApprovalSchema = z.enum(['abort', 'wait']).optional().describe('Policy when DSH emits approval/asked: "abort" (default) fails fast with stopReason="approval_required"; "wait" keeps waiting.');
const maxStepsSchema = z.number().int().positive().nullable().optional().describe('Hard cap on agent steps (null = unlimited, default null). Exceeding stops cleanly with stopReason="budget_exceeded".');
const maxOutputTokensSchema = z.number().int().positive().nullable().optional().describe('Hard cap on cumulative output tokens (null = unlimited, default null). Exceeding stops cleanly with stopReason="budget_exceeded".');
const inlineMaxCharsSchema = z.number().int().min(-1).optional().describe('Inline result char threshold (default 50000; 0 = always offload with heading index; -1 = never offload).');

// Session-level configuration: re-reads global config on each dispatch and
// layers explicit per-session overrides from `dsh_worker_config` on top.
const sessionOverrides = Object.create(null);

/**
 * @param {Partial<SessionConfig> & GlobalConfig} base
 * @param {Record<string, any>} overrides
 * @returns {SessionConfig}
 */
function buildSessionConfig(base, overrides) {
  const safeOverrides = { ...overrides };
  delete safeOverrides.custom_tiers;
  return {
    enabled: base.enabled ?? true,
    default_tier: base.default_tier,
    default_effort: base.default_effort,
    mode: base.mode,
    default_timeout_seconds: base.default_timeout_seconds,
    tier_policy: base.tier_policy,
    escalate_on_failure: base.escalate_on_failure,
    preset_flash: base.preset_flash ?? 'default',
    preset_pro: base.preset_pro ?? 'default',
    report_dir: base.report_dir ?? '',
    flash_provider: base.flash_provider ?? '',
    flash_model: base.flash_model ?? '',
    pro_provider: base.pro_provider ?? '',
    pro_model: base.pro_model ?? '',
    origin_depth_limit: base.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT,
    hub_target: base.hub_target ?? 'auto',
    hub_auto_start: base.hub_auto_start ?? true,
    hub_idle_shutdown_sec: base.hub_idle_shutdown_sec ?? 300,
    hub_profile: base.hub_profile ?? 'web',
    hub_boot_timeout_sec: base.hub_boot_timeout_sec ?? 60,
    persistent_sessions: base.persistent_sessions ?? false,
    stall_timeout_sec: base.stall_timeout_sec ?? 180,
    on_approval: base.on_approval ?? 'abort',
    max_steps: base.max_steps ?? null,
    max_output_tokens: base.max_output_tokens ?? null,
    inline_max_chars: base.inline_max_chars ?? 50000,
    ...safeOverrides,
    // MCP sessions cannot self-authorize or override custom_tiers.
    custom_tiers: normalizeCustomTiers(base.custom_tiers),
  };
}

const sessionConfig = buildSessionConfig(readGlobalConfig(), sessionOverrides);

function syncSessionConfig() {
  Object.assign(sessionConfig, buildSessionConfig(readGlobalConfig(), sessionOverrides));
  return sessionConfig;
}

const depthLimitNow = () => sessionConfig.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT;
const WATCH_SCRIPT = fileURLToPath(new URL('../scripts/dsh-watch.mjs', import.meta.url));
const hubRouter = createHubRouter({ getConfig: () => sessionConfig });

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

const dispatchSwarmWorker = createSwarmDispatcher({
  getSessionConfig: () => sessionConfig,
  syncSessionConfig,
  hubRouter,
  sharedKeys: Object.keys(swarmSharedShape),
  watchScript: WATCH_SCRIPT,
});

server.registerTool('dsh_swarm_worker', {
  title: 'Dispatch one DSH worker or a swarm',
  description: 'Dispatch one self-contained task with task, or a batch with tasks[]. Each batch item may override tier, effort, worker, cwd, permission, preset, execution budgets and inline-result defaults. wait:false (default) enqueues and returns jobs, job_ids and a ready-to-run watch_cmd; wait:true waits in bounded slices and returns results. All items are validated and their cwd locks reserved before anything starts, so a bad item or a same-cwd double-write refuses the whole batch. worker= names an explicitly requested external CLI and bypasses model tiers; every DSH route must be in the globally configured allow list. DSH model-route dispatches require a reachable DSH Hub (no standalone DSH fallback; start DSH Desktop / a DSH Web Hub or enable hub_auto_start, or use worker: "agy" | "grok" which needs no Hub). persistent:true or session_id is single-task, hub-only and blocking (wait:true by default); persistent arguments on a batch or with explicit wait:false are refused. Persistent sessions never auto-escalate. Batch waits never auto-escalate individual flash failures to pro. A single failed blocking flash task may retry once on pro only when that route is allowed. Close finished persistent sessions with dsh_session_close.',
  inputSchema: swarmWorkerShape,
}, dispatchSwarmWorker);

server.registerTool('dsh_worker_probe', {
  title: 'Probe a configured worker model route',
  description: 'Explicitly test one provider/model pair already configured in dsh-crew-x with a small no-op tool-call request. provider/model overrides are resolved together with the selected tier and must exactly match an allowed_bindings pair; unconfigured combinations are refused before any hub request. Requires the hub. Does not start a worker or change bindings; it may consume one model request.',
  inputSchema: { tier: z.string().min(1).optional(), provider: z.string().optional(), model: z.string().optional() },
}, async ({ tier, provider, model }) => {
  syncSessionConfig();
  const globalConfig = readGlobalConfig();
  const requestedTier = tier ?? sessionConfig.default_tier;
  if (!isKnownTier(requestedTier, globalConfig)) {
    return {
      ...text({
        error: `unknown tier ${JSON.stringify(requestedTier)} (expected: ${listKnownTiers(globalConfig).join(', ')})`,
        code: 'INVALID_TIER',
        requested_tier: requestedTier,
        available_tiers: listKnownTiers(globalConfig),
        custom_tiers: describeCustomTiers(globalConfig),
        tool_call_verified: false,
      }),
      isError: true,
    };
  }
  const bound = resolveTierBinding(requestedTier, sessionConfig);
  const target = { provider: provider?.trim() || bound.provider, model: model?.trim() || bound.model };
  // Gate precedes any hub resolution, cold start, or network request.
  if (!isBindingAllowed(target, globalConfig)) {
    return text(modelNotAllowedRefusal(target, globalConfig, { tool_call_verified: false }));
  }
  let activeHub = await hubRouter.resolveTarget(true);
  if (!activeHub) {
    const diagnostics = getLastProbeDiagnostics();
    return text({
      status: 'hub_unavailable',
      tool_call_verified: false,
      ...(diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {}),
    });
  }
  const result = await hubRouter.runWithDrainingRetry(
    { initialHub: activeHub, onRebind: (fresh) => { activeHub = fresh; } },
    (client) => client.probe(target),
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
    mode: z.enum(['auto', 'hub']).optional().describe('Where DSH worker sessions run: "auto" (default) picks a reachable DSH Hub, following hub_target/hub_auto_start, and fails closed when none is reachable; "hub" requires a DSH Hub. Standalone DSH execution was retired in v0.6.0. External CLI workers (worker: "agy" | "grok") bypass this setting and never need a Hub.'),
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
    hub_boot_timeout_sec: z.number().int().min(1).max(120).optional().describe('Boot timeout in seconds when waiting for an auto-started managed web hub (default 60).'),
    reset: z.boolean().optional().describe('true = restore all global defaults first; the draft is validated before committing'),
  },
}, async ({ reset, ...patch }) => {
  syncSessionConfig();
  const draftOverrides = reset ? {} : { ...sessionOverrides };
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'custom_tiers') continue;
    if (value !== undefined) draftOverrides[key] = value;
  }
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

  const resolved = await hubRouter.resolveTarget(false);
  const reachable = Boolean(resolved);
  const hubDiagnostics = reachable ? [] : getLastProbeDiagnostics();
  const activeHubUrl = reachable ? redactHubUrl(resolved.url) : null;
  const available = reachable ? (await hub.forBase(resolved.url).providers()).providers : null;
  const bindings = describeBindings(sessionConfig);
  const customTiers = describeCustomTiers(sessionConfig);
  const customRoutes = [
    ...Object.entries(bindings)
      .filter(([, binding]) => binding.custom)
      .map(([tier, binding]) => ({ tier, provider: binding.provider })),
    ...customTiers.map((entry) => ({ tier: entry.id, provider: entry.provider })),
  ];
  const unknown = available === null
    ? []
    : customRoutes.filter((route) => !available.some((p) => p.id === route.provider));
  const unknownProviders = [...new Set(unknown.map((route) => JSON.stringify(route.provider)))];
  const unknownTiers = unknown.map((route) => route.tier);
  return text({
    ...sessionConfig,
    custom_tiers: customTiers,
    ...(customTiers.length > 0
      ? { custom_tiers_note: 'Default dispatches use flash/pro only; custom_tiers require an explicit user request (explicit_opt_in: true) naming the custom tier id.' }
      : {}),
    hub_reachable: reachable,
    hub_url: activeHubUrl,
    active_hub_kind: resolved?.kind ?? null,
    ...(hubDiagnostics.length > 0 ? { hub_diagnostics: hubDiagnostics } : {}),
    bindings,
    allowed_bindings: configuredBindings(globalConfig),
    available_providers: available,
    ...(available === null && customRoutes.length > 0
      ? { providers_note: 'The hub is not reachable, so configured provider ids could not be checked against DSH. A route DSH does not know will fail at dispatch, not here.' }
      : {}),
    ...(unknown.length > 0
      ? { providers_warning: `DSH has no provider route named ${unknownProviders.join(', ')} (bound to: ${unknownTiers.join(', ')}). Configure it in DSH first, or these dispatches will fail.` }
      : {}),
    ...(customRoutes.length > 0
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
  const remoteJobs = await hubRouter.listAndReconcileStatus();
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
    const res = await hubRouter.getHubJobResult(job_id);
    if (res.errorPayload) return text(res.errorPayload);
    const { view } = res;
    if (view.status === 'running') return text(view);
    if (!Object.hasOwn(view, 'result')) return text(view);
    return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig }));
  }
  const job = getJob(job_id);
  if (!job) return text({ error: `no such job: ${job_id}` });
  const view = jobView(job, { withResult: true });
  if (view.status === 'running') return text(view);
  return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig }));
});

server.registerTool('dsh_worker_cancel', {
  title: 'Cancel DSH worker',
  description: 'Cancel a running worker job: terminates its runtime process and releases its cwd lock. Use it when a workspace lock is held by a job that is stuck or no longer needed, so a new dispatch to that cwd can proceed.',
  inputSchema: { job_id: z.string() },
}, async ({ job_id }) => {
  if (job_id.startsWith('hub-')) {
    const res = await hubRouter.cancelHubJob(job_id);
    if (res.errorPayload) return text(res.errorPayload);
    return text(res.view);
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
  if (!sessionConfig.persistent_sessions) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, 'PERSISTENT_SESSIONS_DISABLED');
  const sessionId = sessionIdArgOf(session_id);
  if (sessionId === null) return codedRefusal('session_id is required', 'INVALID_PERSISTENT_ARGS');
  const res = await hubRouter.closePinnedSession(sessionId, PERSISTENT_STANDALONE_UNSUPPORTED);
  if (res.refusal) return text(res.refusal);
  return text(res.payload);
});

await server.connect(new StdioServerTransport());
