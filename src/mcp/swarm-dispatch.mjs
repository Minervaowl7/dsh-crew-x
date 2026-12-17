// @ts-check
// Dispatch validation, atomic cwd-lock reservation, persistent turn orchestration,
// single/escalation execution, and batch dispatch/wait coordination for dsh_swarm_worker.

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hub, getLastProbeDiagnostics } from '../hub-client.mjs';
import { waitJob, getJob, jobView } from '../jobs.mjs';
import { startCliJob } from '../cli-workers.mjs';
import { resolveProfile } from '../worker-profiles.mjs';
import { readInheritedOrigin, extendOrigin, DEFAULT_ORIGIN_DEPTH_LIMIT } from '../origin-guard.mjs';
import { acquireCwdLockWithSelfHeal, CwdLockError } from '../cwd-lock.mjs';
import { resolveWorkerCwd } from '../paths.mjs';
import { detectOrchestrator } from '../process-info.mjs';
import { resolveWorkerPermission, resolveEffectivePreset } from '../permission-policy.mjs';
import { appendSummaryContract } from '../summary-parser.mjs';
import {
  DEFAULT_INLINE_MAX_CHARS,
  PARTIAL_RESULT_PREVIEW_LIMIT,
  offloadWorkerResult,
  resolveOffloadLimits,
  shouldOffloadResult,
} from '../result-offload.mjs';
import { readGlobalConfig } from '../config-store.mjs';
import {
  configuredBindings,
  describeCustomTiers,
  formatAllowedBindings,
  isBindingAllowed,
  isKnownTier,
  listKnownTiers,
  resolveTierBinding,
} from '../tier-binding.mjs';
import { redactHubUrl, isHubJobNotFound } from './hub-router.mjs';

/** @typedef {import('../types.d.ts').DispatchSpec} DispatchSpec */
/** @typedef {import('../types.d.ts').GlobalConfig} GlobalConfig */
/** @typedef {import('../types.d.ts').HubRouteInfo} HubRouteInfo */
/** @typedef {import('../types.d.ts').JobView} JobView */
/** @typedef {import('../types.d.ts').SessionConfig} SessionConfig */

export const MAX_POLL_SLICE_SECONDS = 60;

// Resolve scripts/dsh-watch.mjs cleanly whether running unbundled from src/mcp/
// or bundled into lib/server.mjs.
function defaultWatchScript() {
  const bundledCandidate = fileURLToPath(new URL('../scripts/dsh-watch.mjs', import.meta.url));
  if (existsSync(bundledCandidate)) return bundledCandidate;
  return fileURLToPath(new URL('../../scripts/dsh-watch.mjs', import.meta.url));
}

// Which orchestrator spawned this MCP server — stamped on every job.
export const ORCHESTRATOR = detectOrchestrator();

// Origin chain inherited from whoever spawned this crew instance (WPC9).
export const INHERITED_ORIGIN = readInheritedOrigin(process.env);

// Stable refusal prose & codes for opt-in persistent sessions.
export const PERSISTENT_SESSIONS_DISABLED = 'persistent sessions are disabled: turn them on with dsh_worker_config({ persistent_sessions: true }) (or the DSH settings panel) and retry. Persistent sessions require the DSH hub.';
export const INVALID_PERSISTENT_ARGS = 'invalid persistent arguments: pass EITHER persistent: true for the first turn (which creates the session) OR a non-empty session_id for later turns, never both, and never an empty session_id — an empty id is a resumption request with nothing to resume, so it is refused instead of quietly running a cold one-shot task.';
export const PERSISTENT_CLI_UNSUPPORTED = 'persistent sessions are not supported for external CLI workers (worker=...): those run a one-shot CLI process with no DSH session to reuse. Omit worker= or leave persistent/session_id unset.';
export const PERSISTENT_STANDALONE_UNSUPPORTED = 'persistent sessions need the DSH hub, which is not reachable. Start DSH Desktop / a DSH Web Hub (or enable hub_auto_start: true with hub_target: "auto" or "web" via dsh_worker_config), or use a one-shot dispatch.';
// Async fan-out cannot host a reusable session. Presence, not truthiness, is
// checked so persistent:false / session_id:"" can never be silently discarded.
export const PERSISTENT_ASYNC_UNSUPPORTED = 'persistent sessions are not supported with wait:false: async fan-out always runs one-shot tasks, so a requested session would be unusable. Omit persistent/session_id, or use dsh_swarm_worker with wait:true and persistent:true for a reusable session.';

/**
 * @param {unknown} obj
 * @returns {{ content: Array<{ type: 'text', text: string }> }}
 */
export function text(obj) {
  return { content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] };
}

/** A refusal that carries its machine-readable code next to the prose. */
export function codedRefusal(message, code, extra = {}) {
  return text({ error: message, code, ...extra });
}

export function hasSessionIdArg(value) {
  return value !== undefined && value !== null;
}

export function sessionIdArgOf(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function persistentRequested({ persistent, sessionIdArg }) {
  return persistent === true || hasSessionIdArg(sessionIdArg);
}

export function checkPersistentArgs({ persistent, sessionIdArg, sessionId, persistentSessionsEnabled }) {
  if (!persistentSessionsEnabled) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, 'PERSISTENT_SESSIONS_DISABLED');
  if ((typeof persistent === 'boolean' && hasSessionIdArg(sessionIdArg)) || (hasSessionIdArg(sessionIdArg) && sessionId === null)) {
    return codedRefusal(INVALID_PERSISTENT_ARGS, 'INVALID_PERSISTENT_ARGS');
  }
  return null;
}

export function modelNotAllowedRefusal(binding, globalConfig, extra = {}) {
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
 * Hub-side watchdog budget for ONE persistent turn, derived from the caller's
 * own `timeout_seconds` with a max(120s, 10%) margin so it never fires early.
 */
export function persistentTurnWatchdogMs(timeoutSeconds) {
  const seconds = Number(timeoutSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  const marginMs = Math.max(120_000, Math.round(seconds * 0.1) * 1000);
  return Math.round(seconds * 1000) + marginMs;
}

function originRefusal(res) {
  return text({ error: `dispatch refused by origin guard: ${res.error.reason}`, ...res.error });
}

function prepareCliDispatch({ worker, task, permission, allowConcurrentCwd }) {
  if (permission !== undefined) {
    throw new Error(`worker=${JSON.stringify(worker)} CLI profile cannot enforce DSH sandbox permission=${JSON.stringify(permission)}; omit permission or omit worker=`);
  }
  return appendSummaryContract(task, { permission: allowConcurrentCwd ? 'read-only' : 'workspace-write' });
}

function dispatchDisabled() {
  return text({
    error: 'worker dispatch is disabled for this session (set via dsh_worker_config). Report this to the user instead of doing the task yourself.',
  });
}

const settledReportTimestamps = new Map();

/**
 * @param {JobView} view
 * @param {{ inline_limit?: number, inline_max_chars?: number, full_reply?: boolean, sessionConfig?: Partial<SessionConfig> }} [options]
 */
export function finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig } = {}) {
  if (!view || typeof view !== 'object' || view.status === 'running' || !view.id) return view;
  const effectiveInlineMaxChars = inline_max_chars !== undefined
    ? inline_max_chars
    : (inline_limit !== undefined ? undefined : sessionConfig?.inline_max_chars);
  const reportDir = sessionConfig?.report_dir ?? '';
  const dirKey = `${view.id}\0${reportDir}`;
  let now = settledReportTimestamps.get(dirKey);
  if (!now) {
    if (settledReportTimestamps.size >= 500) {
      settledReportTimestamps.delete(settledReportTimestamps.keys().next().value);
    }
    now = new Date();
    settledReportTimestamps.set(dirKey, now);
  }
  // Hub settlement already parsed the summary and wrote the report. Reuse those
  // exact artifacts rather than writing a duplicate report file.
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
    reportDir,
    now,
  });
}

function buildWatchCommand(watchScript, ids, pinnedUrl) {
  const script = /[\s"]/u.test(watchScript) ? `"${watchScript.replaceAll('"', '\\"')}"` : watchScript;
  const pin = typeof pinnedUrl === 'string' && pinnedUrl !== '' ? ` --hub-url ${pinnedUrl}` : '';
  return `node ${script} --job ${ids.join(',')} --mode any --coalesce 0 --deadline 0${pin}`;
}

/**
 * Create the `dsh_swarm_worker` dispatch handler bound to session config and
 * the MCP server's hub router.
 *
 * @param {{
 *   getSessionConfig: () => SessionConfig,
 *   syncSessionConfig: () => SessionConfig,
 *   hubRouter: any,
 *   sharedKeys: string[],
 *   watchScript?: string,
 *   allowedBindingsHelper?: (binding: any, globalConfig: GlobalConfig, extra?: Record<string, any>) => any,
 * }} options
 * @returns {(args: Record<string, any>) => Promise<{ content: Array<{ type: 'text', text: string }> }>}
 */
export function createSwarmDispatcher({
  getSessionConfig,
  syncSessionConfig,
  hubRouter,
  sharedKeys,
  watchScript = defaultWatchScript(),
  allowedBindingsHelper,
}) {
  const bindingRefusal = (binding, globalConfig, extra = {}) => (
    allowedBindingsHelper
      ? allowedBindingsHelper(binding, globalConfig, extra)
      : modelNotAllowedRefusal(binding, globalConfig, extra)
  );

  const bindingForTier = (tier, cfg) => resolveTierBinding(tier, cfg);
  const presetForTier = (tier, explicitPreset, cfg) => resolveEffectivePreset({ preset: explicitPreset, tier, config: cfg });
  const applyTierPolicy = (tier, cfg) => {
    if (cfg.tier_policy === 'flash-only') return 'flash';
    if (cfg.tier_policy === 'pro-only') return 'pro';
    return tier ?? cfg.default_tier;
  };

  async function acquireDispatchLock({ cwd, backend, mode, allowConcurrent }) {
    return acquireCwdLockWithSelfHeal({
      cwd,
      jobId: null,
      backend,
      mode,
      startedAt: new Date().toISOString(),
      allowConcurrent,
      isHolderStale: hubRouter.holderIsStale,
    });
  }

  return async function dispatchSwarmWorker(args) {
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

    let sessionConfig = syncSessionConfig();
    if (!sessionConfig.enabled) return dispatchDisabled();

    const wait = args.wait ?? (args.persistent === true || hasSessionIdArg(args.session_id));
    const sessionIdArg = batch ? undefined : args.session_id;
    const sessionId = sessionIdArgOf(sessionIdArg);
    const hasWorker = (value) => typeof value === 'string' && value.trim() !== '';
    const persistentMode = !batch && persistentRequested({ persistent: args.persistent, sessionIdArg });
    if (persistentMode) {
      const refused = checkPersistentArgs({
        persistent: args.persistent,
        sessionIdArg,
        sessionId,
        persistentSessionsEnabled: sessionConfig.persistent_sessions,
      });
      if (refused) return refused;
      if (hasWorker(args.worker)) return codedRefusal(PERSISTENT_CLI_UNSUPPORTED, 'PERSISTENT_CLI_UNSUPPORTED');
    }

    const globalConfig = readGlobalConfig();
    sessionConfig = syncSessionConfig();
    const rawItems = batch ? args.tasks : [{ ...args, tasks: undefined, wait: undefined, persistent: undefined, session_id: undefined }];

    // Phase 0: pure in-memory validation for the whole batch BEFORE any hub
    // resolution/cold-start or cwd-lock reservation.
    const validatedItems = [];
    for (let index = 0; index < rawItems.length; index += 1) {
      const source = rawItems[index];
      if (batch && hasPersistentFields(source)) {
        return codedRefusal('persistent and session_id are not supported on task items', 'PERSISTENT_BATCH_UNSUPPORTED');
      }
      const merged = Object.fromEntries(sharedKeys
        .filter((key) => (source[key] !== undefined || args[key] !== undefined))
        .map((key) => [key, source[key] !== undefined ? source[key] : args[key]]));
      const task = source.task ?? args.task;
      if (typeof task !== 'string' || task.trim() === '') {
        return codedRefusal('every task item requires a non-empty task string', 'INVALID_SWARM_ARGS');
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
      if (worker) {
        profile = resolveProfile(worker);
        taskWithContract = prepareCliDispatch({ worker, task, permission: merged.permission, allowConcurrentCwd: allowConcurrent });
      } else {
        const rawTier = merged.tier;
        if (rawTier !== undefined && !isKnownTier(rawTier, globalConfig)) {
          return codedRefusal(
            `unknown tier ${JSON.stringify(rawTier)} (expected: ${listKnownTiers(globalConfig).join(', ')})`,
            'INVALID_TIER',
            {
              requested_tier: rawTier,
              available_tiers: listKnownTiers(globalConfig),
              custom_tiers: describeCustomTiers(globalConfig),
            },
          );
        }
        tier = applyTierPolicy(rawTier, sessionConfig);
        if (!isKnownTier(tier, globalConfig)) {
          return codedRefusal(
            `unknown tier ${JSON.stringify(tier)} (expected: ${listKnownTiers(globalConfig).join(', ')})`,
            'INVALID_TIER',
            {
              requested_tier: tier,
              available_tiers: listKnownTiers(globalConfig),
              custom_tiers: describeCustomTiers(globalConfig),
            },
          );
        }
        const rawProvider = source.provider !== undefined ? source.provider : args.provider;
        const rawModel = source.model !== undefined ? source.model : args.model;
        const bound = bindingForTier(tier, sessionConfig);
        binding = {
          provider: rawProvider !== undefined ? (typeof rawProvider === 'string' ? rawProvider.trim() : '') : bound.provider,
          model: rawModel !== undefined ? (typeof rawModel === 'string' ? rawModel.trim() : '') : bound.model,
        };
        if (!isBindingAllowed(binding, globalConfig)) {
          return text(bindingRefusal(binding, globalConfig, { tier }));
        }
        perm = resolveWorkerPermission({ permission: merged.permission, allowConcurrentCwd: allowConcurrent });
        taskWithContract = appendSummaryContract(task, { permission: perm.permission });
      }
      const effectivePreset = worker ? null : presetForTier(tier, merged.preset, sessionConfig);
      const presetExplicit = typeof merged.preset === 'string' && merged.preset.trim() !== '' ? merged.preset.trim() : null;
      validatedItems.push({
        index, task, taskWithContract, workDir, allowConcurrent, effort, timeout,
        worker, profile, perm, tier, binding, effectivePreset, presetExplicit, merged,
      });
    }

    const needsDshMode = validatedItems.some((item) => !item.worker);
    const sessionPinned = persistentMode && sessionId !== null && hubRouter.hasSessionRoute(sessionId);
    let activeHub = null;
    let dispatchMode = 'cli';
    if (needsDshMode) {
      activeHub = await hubRouter.resolveDispatchHub(sessionId, sessionPinned);
      if (!activeHub) {
        // v0.6.0: standalone DSH execution is retired. Fail closed with
        // structured guidance instead of silently falling back to a local
        // runtime. External CLI workers (worker: "agy" | "grok") take the
        // cli path above and never reach here.
        const diagnostics = getLastProbeDiagnostics();
        if (persistentMode) {
          return codedRefusal(
            PERSISTENT_STANDALONE_UNSUPPORTED,
            'PERSISTENT_STANDALONE_UNSUPPORTED',
            diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {},
          );
        }
        const guidanceMsg = 'DSH worker dispatch needs a Hub, but no DSH hub is reachable. Start DSH Desktop or a DSH Web Hub and retry; OR enable hub_auto_start: true (with hub_target: "auto" or "web") via dsh_worker_config so the next dispatch may auto-start a Managed Web Hub; OR dispatch a CLI worker with worker: "agy" or "grok", which needs no Hub.';
        return {
          ...codedRefusal(guidanceMsg, 'HUB_UNAVAILABLE', {
            mode: sessionConfig.mode,
            hub_target: sessionConfig.hub_target,
            hub_auto_start: sessionConfig.hub_auto_start,
            ...(diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {}),
          }),
          isError: true,
        };
      }
      dispatchMode = 'hub';
    }

    let targetClient = activeHub ? hub.forBase(activeHub.url) : null;
    const bindHub = (hubInfo) => {
      activeHub = hubInfo;
      targetClient = hubInfo ? hub.forBase(hubInfo.url) : null;
      return hubInfo;
    };

    const runWithFreshTarget = (fn) => hubRouter.runWithDrainingRetry(
      { initialHub: activeHub, onRebind: bindHub },
      fn,
    );

    const depthLimit = sessionConfig.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT;
    const prepared = [];
    const acquiredLocks = [];
    try {
      for (const validated of validatedItems) {
        const backend = validated.worker ? validated.profile.backend : dispatchMode;
        const mode = validated.worker ? 'cli' : dispatchMode;
        const origin = extendOrigin({ inherited: INHERITED_ORIGIN, backend, cwd: validated.workDir, source: ORCHESTRATOR, depthLimit });
        if (!origin.ok) throw Object.assign(new Error('origin guard refused dispatch'), { response: originRefusal(origin) });
        const item = {
          ...validated,
          origin: origin.origin,
          backend,
          mode,
          lock: null,
        };
        // Every writer is reserved before any item starts. The lock table itself
        // catches two writers in this batch that name the same canonical cwd.
        item.lock = await acquireDispatchLock({ cwd: item.workDir, backend, mode, allowConcurrent: item.allowConcurrent });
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
    const releaseAllLocks = () => hubRouter.releaseLocksForNoJobId(prepared);

    const hubPayload = (item, { persistent = false } = {}) => {
      const { perm, merged } = item;
      const cfg = getSessionConfig();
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
        report_dir: cfg.report_dir,
        inline_max_chars: merged.inline_max_chars !== undefined ? merged.inline_max_chars : cfg.inline_max_chars,
        ...(merged.inline_limit === undefined ? {} : { inline_limit: merged.inline_limit }),
        ...(merged.full_reply === undefined ? {} : { full_reply: merged.full_reply }),
        stall_timeout_sec: merged.stall_timeout_sec ?? cfg.stall_timeout_sec,
        on_approval: merged.on_approval ?? cfg.on_approval,
        max_steps: merged.max_steps !== undefined ? merged.max_steps : cfg.max_steps,
        max_output_tokens: merged.max_output_tokens !== undefined ? merged.max_output_tokens : cfg.max_output_tokens,
        origin_chain: item.origin.chain,
        origin_depth: item.origin.depth,
      };
    };

    const hubFields = (hubInfo) => (hubInfo
      ? { hub_target: hubInfo.kind ?? null, hub_url: redactHubUrl(hubInfo.url) }
      : {});

    const resultOptions = (item) => ({
      inline_limit: item.merged.inline_limit,
      inline_max_chars: item.merged.inline_max_chars,
      full_reply: item.merged.full_reply,
      sessionConfig: getSessionConfig(),
    });

    const runPersistent = async (item) => {
      let spawned;
      let turnSessionId = sessionId;
      let keepLockUntilSettled = false;
      let usedClient = targetClient;
      let usedHub = activeHub;
      const turnTimeoutMs = persistentTurnWatchdogMs(item.timeout);
      try {
        const base = hubPayload(item, { persistent: sessionId === null });
        const dispatch = {
          ...base,
          ...(item.presetExplicit !== null ? { preset: item.presetExplicit } : (sessionId === null ? {} : { preset: undefined })),
          ...(turnTimeoutMs === undefined ? {} : { turnTimeoutMs }),
        };
        if (sessionId !== null && item.presetExplicit === null) delete dispatch.preset;
        if (sessionId !== null) {
          spawned = await targetClient.sessionTurn(sessionId, dispatch);
        } else {
          const accepted = await runWithFreshTarget(async (client, hubInfo) => ({
            spawned: await client.spawn(dispatch),
            client,
            hubInfo,
          }));
          spawned = accepted.spawned;
          usedClient = accepted.client;
          usedHub = accepted.hubInfo;
        }
        turnSessionId = spawned?.sessionId ?? spawned?.session_id ?? turnSessionId;
        if (turnSessionId) hubRouter.recordSessionRoute(turnSessionId, usedHub);
        if (!spawned?.id) {
          return { refusal: text({ error: 'the hub accepted the persistent dispatch but returned no job id', code: 'SESSION_RESUME_FAILED', session_id: turnSessionId }) };
        }
        hubRouter.registerHubJob(item, spawned, usedHub);
        const got = await usedClient.get(spawned.id, item.timeout);
        hubRouter.attachOrigin(got, spawned.id);
        if (!Object.hasOwn(got, 'result') && Object.hasOwn(spawned, 'result')) got.result = spawned.result;
        if (got.status === 'running') keepLockUntilSettled = true;
        return { view: got, sessionId: turnSessionId, hubInfo: usedHub };
      } catch (err) {
        if (spawned?.id) {
          try {
            if ((await usedClient.get(spawned.id, 0)).status === 'running') keepLockUntilSettled = true;
          } catch (probeErr) {
            if (!isHubJobNotFound(probeErr)) keepLockUntilSettled = true;
          }
        }
        const code = typeof err?.code === 'string' && /^(SESSION_|INVALID_PERSISTENT|MODEL_NOT_ALLOWED)/.test(err.code) ? err.code : null;
        if (code !== null) return { refusal: text({ error: err.message, code, session_id: turnSessionId }) };
        throw err;
      } finally {
        if (!keepLockUntilSettled) releaseItemLock(item);
      }
    };

    const startLocalJob = async (item) => {
      if (!item.worker) {
        throw new Error('no local DSH worker runtime is available: DSH model routes dispatch only to a Hub (start DSH Desktop / a DSH Web Hub, or enable hub_auto_start), or use worker: "agy" / "grok"');
      }
      releaseItemLock(item);
      return startCliJob({ worker: item.worker, task: item.taskWithContract, cwd: item.workDir, timeoutMs: item.timeout * 1000, source: ORCHESTRATOR, effort: item.effort, origin: item.origin, allowConcurrentCwd: item.allowConcurrent });
    };

    const runOnce = async (item) => {
      let keepLockUntilSettled = false;
      if (item.backend === 'hub') {
        let spawned;
        let usedClient;
        let usedHub;
        try {
          const accepted = await runWithFreshTarget(async (client, hubInfo) => ({
            spawned: await client.spawn(hubPayload(item)),
            client,
            hubInfo,
          }));
          spawned = accepted.spawned;
          usedClient = accepted.client;
          usedHub = accepted.hubInfo;
          if (!spawned?.id) return { refusal: text({ error: 'the hub accepted the dispatch but returned no job id', code: 'DISPATCH_NO_JOB_ID' }) };
          hubRouter.registerHubJob(item, spawned, usedHub);
          const got = await usedClient.get(spawned.id, item.timeout);
          if (!Object.hasOwn(got, 'result') && Object.hasOwn(spawned, 'result')) got.result = spawned.result;
          hubRouter.attachOrigin(got, spawned.id);
          if (got.status === 'running') keepLockUntilSettled = true;
          return { view: got, hubInfo: usedHub };
        } catch (err) {
          if (spawned?.id) {
            try {
              if ((await usedClient.get(spawned.id, 0)).status === 'running') keepLockUntilSettled = true;
            } catch (probeErr) {
              // Only a positive "this job does not exist" proves there is no
              // live holder left. A 5xx, timeout or cut socket proves nothing:
              // keep the cwd locked so no second writer can enter the repo.
              if (!isHubJobNotFound(probeErr)) keepLockUntilSettled = true;
            }
          }
          if (err?.code === 'MODEL_NOT_ALLOWED') return { refusal: text(bindingRefusal(item.binding, readGlobalConfig(), { tier: item.tier })) };
          throw err;
        } finally {
          if (!keepLockUntilSettled) releaseItemLock(item);
        }
      }

      try {
        const job = await startLocalJob(item);
        const view = jobView(job);
        hubRouter.attachOrigin(view, job.id);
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
          ...hubFields(res.hubInfo),
          note: `still running after ${prepared[0].timeout}s; fetch dsh_worker_result, then continue this session with session_id`,
        });
      }
      return text({ ...finalizeWorkerResult(withSession, resultOptions(prepared[0])), ...hubFields(res.hubInfo) });
    }

    const enqueueSingle = async (item) => {
      if (item.backend !== 'hub') {
        const job = await startLocalJob(item);
        return { view: jobView(job), hubInfo: null };
      }
      const accepted = await runWithFreshTarget(async (client, hubInfo) => ({
        spawned: await client.spawn(hubPayload(item)),
        hubInfo,
      }));
      const spawned = accepted.spawned;
      const hubInfo = accepted.hubInfo;
      if (!spawned?.id) {
        hubRouter.releaseLocksForNoJobId(item);
        throw Object.assign(new Error('the hub accepted the dispatch but returned no job id'), { code: 'DISPATCH_NO_JOB_ID' });
      }
      return { view: hubRouter.registerHubJob(item, spawned, hubInfo), hubInfo };
    };

    if (!batch && !wait) {
      let queued;
      try {
        queued = await enqueueSingle(prepared[0]);
      } catch (err) {
        releaseItemLock(prepared[0]);
        if (err instanceof CwdLockError) return text({ error: err.message, rejected_by: 'cwd-lock', holder: err.holder });
        return text({ error: err?.message ?? String(err), ...(err?.code ? { code: err.code } : {}) });
      }
      const view = queued.view;
      const ids = [view.id];
      const payload = {
        ok: true,
        jobs: [view],
        job_ids: ids,
        watch_cmd: buildWatchCommand(watchScript, ids, prepared[0].backend === 'hub' ? queued.hubInfo?.url : undefined),
        id: view.id,
        job: view,
      };
      return text(prepared[0].backend === 'hub' ? { ...payload, ...hubFields(queued.hubInfo) } : payload);
    }

    if (!batch) {
      const item = prepared[0];
      let res = await runOnce(item);
      if (res.refusal) return res.refusal;
      let job = res.view;
      if (job.status === 'running') {
        const payload = { ...job, note: `still running after ${item.timeout}s; fetch dsh_worker_result` };
        return text(item.backend === 'hub' ? { ...payload, ...hubFields(res.hubInfo) } : payload);
      }
      sessionConfig = getSessionConfig();
      if (job.status === 'failed' && sessionConfig.escalate_on_failure && !item.worker
          && item.tier === 'flash' && sessionConfig.tier_policy !== 'flash-only') {
        sessionConfig = syncSessionConfig();
        const latestGlobal = readGlobalConfig();
        const proBinding = bindingForTier('pro', sessionConfig);
        if (!isBindingAllowed(proBinding, latestGlobal)) {
          return text(bindingRefusal(proBinding, latestGlobal, {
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
          effectivePreset: presetForTier('pro', item.merged.preset, sessionConfig),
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
          return text(item.backend === 'hub' ? { ...payload, ...hubFields(res.hubInfo) } : payload);
        }
        const escalated = finalizeWorkerResult({ ...job, escalated: true, flash_failure: String(firstError).slice(0, 200) }, resultOptions(proItem));
        return text(item.backend === 'hub' ? { ...escalated, ...hubFields(res.hubInfo) } : escalated);
      }
      const done = finalizeWorkerResult(job, resultOptions(item));
      return text(item.backend === 'hub' ? { ...done, ...hubFields(res.hubInfo) } : done);
    }

    const allHub = prepared.every((item) => item.backend === 'hub');
    let started;
    /** @type {any} */
    let batchClient = null;
    /** @type {any} */
    let batchHub = null;
    if (allHub) {
      try {
        const accepted = await runWithFreshTarget(async (client, hubInfo) => {
          const views = prepared.length === 1
            ? [await client.spawn(hubPayload(prepared[0]))]
            : await client.spawnBatch(prepared.map((item) => hubPayload(item)));
          return { views, client, hubInfo };
        });
        started = accepted.views;
        batchClient = accepted.client;
        batchHub = accepted.hubInfo;
        if (!Array.isArray(started) || started.length !== prepared.length || started.some((view) => !view?.id)) {
          releaseAllLocks();
          return text({ error: 'the hub accepted the batch but returned an incomplete job list', code: 'DISPATCH_NO_JOB_ID' });
        }
      } catch (err) {
        releaseAllLocks();
        if (err?.code) return text({ error: err.message, code: err.code });
        throw err;
      }
      started = started.map((view, index) => hubRouter.registerHubJob(prepared[index], view, batchHub));
    } else {
      started = await Promise.all(prepared.map(async (item) => {
        try {
          if (item.backend === 'hub') {
            const { spawned, itemHub } = await runWithFreshTarget(async (client, hubInfo) => ({
              spawned: await client.spawn(hubPayload(item)),
              itemHub: hubInfo,
            }));
            if (!spawned?.id) {
              hubRouter.releaseLocksForNoJobId(item);
              return {
                error: 'the hub accepted the dispatch but returned no job id',
                code: 'DISPATCH_NO_JOB_ID',
                cwd: item.workDir,
              };
            }
            return hubRouter.registerHubJob(item, spawned, itemHub);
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

    const ids = started.map((view) => view?.id).filter((id) => typeof id === 'string' && id !== '');
    const sharedHubUrl = allHub && batchHub ? batchHub.url : null;
    if (!wait) {
      const payload = {
        ok: true,
        jobs: started,
        job_ids: ids,
        watch_cmd: buildWatchCommand(watchScript, ids, sharedHubUrl),
        ...(started.length === 1 ? { id: started[0]?.id, job: started[0] } : {}),
      };
      return text(allHub && batchHub ? { ...payload, ...hubFields(batchHub) } : payload);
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
      // Bind the waiter to the hub that ACTUALLY accepted this batch (the last
      // target handed to the retry callback), never to whichever hub the shared
      // `activeHub` happens to name after another concurrent dispatch rebinds.
      const waitClient = batchClient ?? (batchHub ? hub.forBase(batchHub.url) : hub);
      try {
        while ([...latest.values()].some((view) => view.status === 'running') && Date.now() < deadline) {
          const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          const sliceSec = Math.max(1, Math.min(MAX_POLL_SLICE_SECONDS, remaining));
          const waited = await waitClient.waitJobs({ ids, mode: 'all', wait: sliceSec });
          for (const view of waited?.settled ?? []) {
            if (view?.id) latest.set(view.id, hubRouter.attachOrigin(view, view.id));
          }
          for (const id of waited?.running ?? []) {
            latest.set(id, latest.get(id) ?? { id, status: 'running' });
          }
          for (const id of waited?.missing ?? []) latest.delete(id);
          releaseSettled();
        }
      } catch (err) {
        await hubRouter.reconcileAllHubWait({ ids, latest, activeHub: batchHub, releaseSettled });
        throw err;
      }
      releaseSettled();
      // /jobs/wait is allowed to send settled job views WITHOUT their result
      // body. Backfill those missing bodies from the SAME hub that settled
      // them, concurrently. A failed single backfill (404/5xx/network) must
      // not fail the whole batch: keep the already-settled view as-is.
      const missingResult = [...latest.entries()].filter(([, view]) => (
        view && view.status !== 'running' && !Object.hasOwn(view, 'result')
      ));
      if (missingResult.length > 0) {
        await Promise.all(missingResult.map(async ([id]) => {
          try {
            const refetched = await waitClient.get(id, 0);
            if (refetched && refetched.status !== 'running') {
              latest.set(id, hubRouter.attachOrigin(refetched, id));
            }
          } catch {
            // Keep the original settled view; another item's backfill is independent.
          }
        }));
      }
      const results = prepared.map((item, index) => {
        const view = latest.get(started[index].id) ?? { id: started[index].id, status: 'failed', error: 'job is no longer known to the hub' };
        return view.status === 'running'
          ? { ...view, note: `still running after the batch deadline; fetch dsh_worker_result` }
          : finalizeWorkerResult(view, resultOptions(item));
      });
      return text({ ok: true, results, job_ids: ids, ...hubFields(batchHub) });
    }

    const results = await Promise.all(prepared.map(async (item, index) => {
      const view = started[index];
      if (!view?.id) {
        releaseItemLock(item);
        return view;
      }
      try {
        const jobPinnedUrl = item.backend === 'hub'
          ? (hubRouter.getJobRouteUrl(view.id) ?? null)
          : null;
        const jobClient = jobPinnedUrl ? hub.forBase(jobPinnedUrl) : hub;
        const current = item.backend === 'hub'
          ? await jobClient.get(view.id, item.timeout)
          : (await waitJob(view.id, item.timeout * 1000), jobView(getJob(view.id), { withResult: true }));
        if (current.status !== 'running') releaseItemLock(item);
        return current.status === 'running'
          ? { ...hubRouter.attachOrigin(current, view.id), note: `still running after ${item.timeout}s; fetch dsh_worker_result` }
          : finalizeWorkerResult(hubRouter.attachOrigin(current, view.id), resultOptions(item));
      } catch (err) {
        await hubRouter.releaseIfSettled(item, view.id, err);
        return { ...view, error: err?.message ?? String(err), retryable: true };
      }
    }));
    return text({ ok: true, results, job_ids: ids });
  };
}
