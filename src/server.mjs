// @ts-check
// MCP stdio server exposing the DSH worker pool to Claude Code / Codex.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import { cancelJob, listJobs, getJob, jobView } from './jobs.mjs';
import { hub, redactHubUrl, getLastProbeDiagnostics } from './hub-client.mjs';
import { WORKER_PROFILES, listProfiles } from './worker-profiles.mjs';
import { DEFAULT_ORIGIN_DEPTH_LIMIT } from './origin-guard.mjs';
import { getCwdLocks } from './cwd-lock.mjs';
import { PERMISSIONS, readMaxPermission } from './permission-policy.mjs';
import { HUB_PROFILE_ERROR, HUB_PROFILE_RE, isValidHubProfile, readGlobalConfig } from './config-store.mjs';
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
  errorText,
  finalizeWorkerResult,
  modelNotAllowedRefusal,
  sessionIdArgOf,
  text,
} from './mcp/swarm-dispatch.mjs';
import { isValidHubJobId, validateReportDir } from './mcp/dispatch-helpers.mjs';

/** @typedef {import('./types.d.ts').GlobalConfig} GlobalConfig */
/** @typedef {import('./types.d.ts').SessionConfig} SessionConfig */

const server = new McpServer({ name: 'dsh-crew-x', version: '0.8.0' });

const tierSchema = z.string().min(1).optional().describe('flash|pro|custom (opt-in)');
const effortSchema = z.enum(['off', 'high', 'max']).optional().describe('off|high|max (agy:low/med/high)');
const workerSchema = z.string().optional().describe('opt-in CLI agy|grok (bypass perm; no perm arg)');
const allowConcurrentCwdSchema = z.boolean().optional().describe('def:false; ro only');
const permissionSchema = z.enum(PERMISSIONS).optional().describe('def:workspace-write; full-access=opt-in');
const presetSchema = z.string().optional().describe('Hub preset');
const inlineLimitSchema = z.number().int().positive().optional().describe('def:1500 tok');
const fullReplySchema = z.boolean().optional().describe('Full body');

// ---------- execution primitives shared by the dispatch tools ----------
const stallTimeoutSecSchema = z.number().int().min(0).max(7200).optional().describe('def:180; 0=off');
const onApprovalSchema = z.enum(['abort', 'wait', 'deny']).optional().describe('def:abort');
const maxStepsSchema = z.number().int().positive().nullable().optional();
const maxOutputTokensSchema = z.number().int().positive().nullable().optional();
const inlineMaxCharsSchema = z.number().int().min(-1).optional().describe('0=offload,-1=full');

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
    preset_readonly: base.preset_readonly ?? '',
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
  cwd: z.string().optional(),
  workspace_id: z.string().min(1).refine((v) => v.trim() !== '', 'workspace_id must not be blank').optional().describe('Hub Workspace v3 id (keeps cwd)'),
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

// Keep .passthrough() so persistent/session_id reach Phase 0 and are refused
// by presence rather than stripped by Zod. Undocumented provider/model overrides
// are explicitly rejected in Phase 0 (M-03).
const swarmTaskItemSchema = z.object({
  task: z.string().min(1),
  ...swarmSharedShape,
}).passthrough();

const swarmWorkerShape = {
  task: z.string().min(1).optional(),
  wait: z.boolean().optional().describe('def:false; persist=true'),
  // Shared fields precede tasks so JSON Schema anchors reusable definitions at
  // the top level; task items reference them instead of making top-level $refs.
  ...swarmSharedShape,
  tasks: z.array(swarmTaskItemSchema).optional(),
  persistent: z.boolean().optional().describe('Create session'),
  session_id: z.string().optional().describe('Resume session'),
};

const swarmWorkerSchema = z.object(swarmWorkerShape).passthrough();

const dispatchSwarmWorker = createSwarmDispatcher({
  getSessionConfig: () => sessionConfig,
  syncSessionConfig,
  hubRouter,
  sharedKeys: Object.keys(swarmSharedShape),
  watchScript: WATCH_SCRIPT,
});

server.registerTool('dsh_swarm_worker', {
  title: 'Dispatch worker(s)',
  description: 'Dispatch task or tasks[] (atomic cwd-lock). wait:false->job_ids/watch_cmd; wait:true waits. worker="agy"|"grok" (opt-in, bypass perm) skips Hub/tiers, rejects permission=. No provider/model overrides. persistent/session_id: single hub-only blocking turn (needs persistent_sessions). Close via dsh_session_close.',
  inputSchema: swarmWorkerSchema,
}, dispatchSwarmWorker);

server.registerTool('dsh_worker_probe', {
  title: 'Probe route',
  description: 'No-op probe for an allowed route via Hub (never auto-starts).',
  inputSchema: { tier: z.string().min(1).optional(), provider: z.string().optional(), model: z.string().optional() },
}, async ({ tier, provider, model }) => {
  try {
    syncSessionConfig();
    const globalConfig = readGlobalConfig();
    const requestedTier = tier ?? sessionConfig.default_tier;
    if (!isKnownTier(requestedTier, globalConfig)) {
      return codedRefusal(
        `unknown tier ${JSON.stringify(requestedTier)} (expected: ${listKnownTiers(globalConfig).join(', ')})`,
        'INVALID_TIER',
        {
          requested_tier: requestedTier,
          available_tiers: listKnownTiers(globalConfig),
          custom_tiers: describeCustomTiers(globalConfig),
          tool_call_verified: false,
        },
      );
    }
    const bound = resolveTierBinding(requestedTier, sessionConfig);
    const target = { provider: provider?.trim() || bound.provider, model: model?.trim() || bound.model };
    // Gate precedes any hub resolution or network request.
    if (!isBindingAllowed(target, globalConfig)) {
      return errorText(modelNotAllowedRefusal(target, globalConfig, { tool_call_verified: false }));
    }
    // H-02: dsh_worker_probe is a read-only safe tool — NEVER trigger managed Hub cold boot!
    let activeHub = await hubRouter.resolveTarget(false);
    if (!activeHub) {
      const diagnostics = getLastProbeDiagnostics();
      return text({
        status: 'hub_unavailable',
        tool_call_verified: false,
        ...(diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {}),
      });
    }
    const result = await hubRouter.runWithDrainingRetry(
      { initialHub: activeHub, onRebind: (fresh) => { activeHub = fresh; }, allowAutoStart: false },
      (client) => client.probe(target),
    );
    return text({ ...result, hub_target: activeHub?.kind ?? null, hub_url: activeHub ? redactHubUrl(activeHub.url) : null });
  } catch (err) {
    // L-06: wrap dsh_worker_probe so unexpected errors return a clean MCP error payload.
    return codedRefusal(err?.message ?? String(err), err?.code ?? 'PROBE_FAILED', { tool_call_verified: false });
  }
});

const BINDING_OVERRIDE_KEYS = ['flash_provider', 'flash_model', 'pro_provider', 'pro_model'];

server.registerTool('dsh_worker_config', {
  title: 'Worker config',
  description: 'Read/set session-only config (reset:true restores globals). provider/model must match allowed_bindings ("" clears). Folds available_providers unless include_providers:true. Never auto-starts.',
  inputSchema: {
    enabled: z.boolean().optional(),
    default_tier: z.enum(['flash', 'pro']).optional(),
    default_effort: z.enum(['off', 'high', 'max']).optional(),
    mode: z.enum(['auto', 'hub']).optional().describe('def:auto (hub)'),
    default_timeout_seconds: z.number().int().positive().max(7200).optional(),
    tier_policy: z.enum(['auto', 'flash-only', 'pro-only']).optional(),
    escalate_on_failure: z.boolean().optional().describe('flash->pro once'),
    preset_flash: z.string().optional(),
    preset_pro: z.string().optional(),
    preset_readonly: z.string().optional().describe('""=tier preset'),
    report_dir: z.string().optional().describe('rel dir; no ".."'),
    flash_provider: z.string().optional(),
    flash_model: z.string().optional(),
    pro_provider: z.string().optional(),
    pro_model: z.string().optional(),
    origin_depth_limit: z.number().int().min(1).max(32).optional().describe('def:3'),
    stall_timeout_sec: stallTimeoutSecSchema,
    on_approval: onApprovalSchema,
    max_steps: maxStepsSchema,
    max_output_tokens: maxOutputTokensSchema,
    inline_max_chars: inlineMaxCharsSchema,
    persistent_sessions: z.boolean().optional().describe('def:false'),
    // ---------- hub routing (v0.4.0) ----------
    hub_target: z.enum(['auto', 'desktop', 'web']).optional().describe('web=managed/env'),
    hub_auto_start: z.boolean().optional().describe('def:true'),
    hub_idle_shutdown_sec: z.number().int().min(0).max(86400).optional().describe('def:300; 0=off'),
    hub_profile: z.string().min(1).max(64).regex(HUB_PROFILE_RE, HUB_PROFILE_ERROR).refine(isValidHubProfile, HUB_PROFILE_ERROR).optional().describe('def:web; no ".."'),
    hub_boot_timeout_sec: z.number().int().min(1).max(120).optional().describe('def:60'),
    include_providers: z.boolean().optional().describe('def:false; full list'),
    reset: z.boolean().optional().describe('Restore globals'),
  },
}, async ({ reset, include_providers, ...patch }) => {
  syncSessionConfig();
  const draftOverrides = reset ? {} : { ...sessionOverrides };
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'custom_tiers') continue;
    if (value !== undefined) draftOverrides[key] = value;
  }
  // M-04: validate report_dir before committing session overrides.
  if (Object.hasOwn(patch, 'report_dir') && patch.report_dir !== undefined) {
    const checked = validateReportDir(patch.report_dir);
    if (!checked.ok) {
      return codedRefusal(checked.error, 'INVALID_REPORT_DIR');
    }
    draftOverrides.report_dir = checked.value;
  }
  const globalConfig = readGlobalConfig();
  const candidateConfig = buildSessionConfig(globalConfig, draftOverrides);
  const touchesBindings = reset === true || BINDING_OVERRIDE_KEYS.some((key) => Object.hasOwn(patch, key));
  if (touchesBindings) {
    // M-03: prevent binding an explicit_opt_in custom tier's model to default flash/pro.
    const defaultTierConfig = { ...globalConfig, custom_tiers: [] };
    const rejectedBindings = TIERS.map((tier) => ({ tier, ...resolveTierBinding(tier, candidateConfig) }))
      .filter((binding) => !isBindingAllowed(binding, defaultTierConfig));
    if (rejectedBindings.length > 0) {
      return errorText(modelNotAllowedRefusal(rejectedBindings[0], defaultTierConfig, {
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
  // L-06: distinguish transient /providers failure from an empty provider list.
  const providersRes = reachable ? await hub.forBase(resolved.url).providers() : null;
  const available = providersRes && !providersRes.unavailable ? providersRes.providers : null;
  const providersUnavailable = Boolean(reachable && providersRes?.unavailable);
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
  // L-06: handle invalid DSH_CREW_MAX_PERMISSION gracefully in read-only config inspection.
  let maxPermission = null;
  let maxPermissionError = null;
  try {
    maxPermission = readMaxPermission() ?? null;
  } catch (err) {
    maxPermissionError = err?.message ?? String(err);
  }
  return {
    content: [{
      type: 'text',
      text: JSON.stringify({
        ...sessionConfig,
        custom_tiers: customTiers,
        ...(customTiers.length > 0
          ? { custom_tiers_note: 'Default dispatches use flash/pro; custom_tiers require explicit_opt_in naming the tier id.' }
          : {}),
        hub_reachable: reachable,
        hub_url: activeHubUrl,
        active_hub_kind: resolved?.kind ?? null,
        ...(hubDiagnostics.length > 0 ? { hub_diagnostics: hubDiagnostics } : {}),
        bindings,
        allowed_bindings: configuredBindings(globalConfig),
        ...(include_providers === true
          ? { available_providers: available }
          : {
              available_providers_summary: available === null
                ? null
                : {
                    count: available.length,
                    ids: available.slice(0, 16).map((p) => p.id),
                    ...(available.length > 16 ? { truncated: true } : {}),
                    hint: 'Pass include_providers: true for full model list.',
                  },
            }),
        ...(providersUnavailable
          ? { providers_note: 'Hub /providers failed transiently; configured provider ids unverified.' }
          : (available === null && customRoutes.length > 0
            ? { providers_note: 'The hub is not reachable, so configured providers could not be checked; unknown routes fail at dispatch.' }
            : {})),
        ...(unknown.length > 0
          ? { providers_warning: `Missing DSH provider ${unknownProviders.join(', ')} (bound: ${unknownTiers.join(', ')}).` }
          : {}),
        ...(customRoutes.length > 0
          ? { route_caveat: 'Registered provider != runnable; verify with dsh_worker_probe.' }
          : {}),
        worker_profiles: listProfiles().map(({ name, backend, model, effort, cli, permission }) => ({
          name,
          backend,
          model,
          effort,
          cli,
          permission: WORKER_PROFILES[name]?.bypassesPermissions ? 'bypass' : (permission ?? null),
        })),
        max_permission: maxPermission,
        ...(maxPermissionError ? { max_permission_warning: maxPermissionError } : {}),
        origin: { chain: INHERITED_ORIGIN.chain, depth: INHERITED_ORIGIN.depth, depth_limit: depthLimitNow() },
      }),
    }],
  };
});

server.registerTool('dsh_worker_status', {
  title: 'Worker status',
  description: 'List jobs and cwd-lock entries (never auto-starts).',
  inputSchema: {},
}, async () => {
  const remoteJobs = await hubRouter.listAndReconcileStatus();
  const local = listJobs().map((j) => jobView(j));
  // M-10: deduplicate local CLI jobs that also appear in merged hub/shard results
  // (preferring the authoritative in-process local job view).
  const localIds = new Set(local.map((j) => j.id));
  const dedupedRemote = remoteJobs.filter((j) => !localIds.has(j?.id));
  const locks = getCwdLocks().map((l, i) => ({
    kind: 'cwd-lock',
    id: `cwd-lock-${i + 1}`,
    cwd: l.cwd,
    holder: l.holder,
    note: 'advisory workspace lock: a running worker holds this cwd, so a new dispatch to it is refused (unless allow_concurrent_cwd is set)',
  }));
  return text([...dedupedRemote, ...local, ...locks]);
});

server.registerTool('dsh_worker_result', {
  title: 'Worker result',
  description: 'Read result now (no poll; use watch_cmd). Reuses Hub report.',
  inputSchema: {
    job_id: z.string(),
    inline_limit: inlineLimitSchema,
    inline_max_chars: inlineMaxCharsSchema,
    full_reply: fullReplySchema,
  },
}, async ({ job_id, inline_limit, inline_max_chars, full_reply }) => {
  syncSessionConfig();
  if (job_id.startsWith('hub-')) {
    // H-01: strictly validate hub job_id at MCP boundary before any HTTP call.
    if (!isValidHubJobId(job_id)) {
      return codedRefusal(`invalid hub job_id ${JSON.stringify(job_id)}`, 'INVALID_JOB_ID');
    }
    const res = await hubRouter.getHubJobResult(job_id);
    if (res.errorPayload) return text(res.errorPayload);
    const { view } = res;
    if (view.status === 'running') return text(view);
    if (!Object.hasOwn(view, 'result')) return text(view);
    return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig }));
  }
  const job = getJob(job_id);
  if (!job) return errorText({ error: `no such job: ${job_id}` });
  const view = jobView(job, { withResult: true });
  if (view.status === 'running') return text(view);
  return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig }));
});

server.registerTool('dsh_worker_cancel', {
  title: 'Cancel worker',
  description: 'Cancel running job and release cwd lock.',
  inputSchema: { job_id: z.string() },
}, async ({ job_id }) => {
  if (job_id.startsWith('hub-')) {
    // H-01: strictly validate hub job_id at MCP boundary before any HTTP call.
    if (!isValidHubJobId(job_id)) {
      return codedRefusal(`invalid hub job_id ${JSON.stringify(job_id)}`, 'INVALID_JOB_ID');
    }
    const res = await hubRouter.cancelHubJob(job_id);
    if (res.errorPayload) return text(res.errorPayload);
    return text(res.view);
  }
  if (!getJob(job_id)) return errorText({ error: `no such job: ${job_id}` });
  return text(jobView(await cancelJob(job_id), { withResult: true }));
});

server.registerTool('dsh_session_close', {
  title: 'Close session',
  description: 'Close/tombstone persistent session (needs persistent_sessions).',
  inputSchema: {
    session_id: z.string(),
  },
}, async ({ session_id }) => {
  syncSessionConfig();
  if (!sessionConfig.persistent_sessions) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, 'PERSISTENT_SESSIONS_DISABLED');
  const sessionId = sessionIdArgOf(session_id);
  if (sessionId === null) return codedRefusal('session_id is required', 'INVALID_PERSISTENT_ARGS');
  const res = await hubRouter.closePinnedSession(sessionId, PERSISTENT_STANDALONE_UNSUPPORTED);
  if (res.refusal) return errorText(res.refusal);
  return res.payload?.closed === false && res.payload?.error ? errorText(res.payload) : text(res.payload);
});

await server.connect(new StdioServerTransport());
