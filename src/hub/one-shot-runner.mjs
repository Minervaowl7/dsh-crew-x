// @ts-check
// One-shot job runner, batch enqueue, and shared dispatch/agent-session
// helpers for the dsh-crew hub (Hub realm).
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules. Importing @deepseek-ai/* or any npm package here would
// create duplicate module realms (symbol identity mismatches in the tool
// runtime). Everything agent-related is either plain data or inlined logic that
// only touches ctx APIs.

import { randomUUID } from 'node:crypto';
import { isAbsoluteCwd, canonicalCwd } from '../paths.mjs';
import { installWorkerQuestionHandoff } from '../worker-question.mjs';
import {
  resolveWorkerPermission,
  resolveEffectivePreset,
  detectWindowsAclFailure,
  createTempWorktree,
  removeTempWorktree,
} from '../permission-policy.mjs';
import {
  formatAllowedBindings,
  isBindingAllowed,
  isKnownTier,
  resolveTierBinding,
} from '../tier-binding.mjs';
import {
  isJobLive,
  resetJobForAclDegrade,
  resolveMaxApprovalDenials,
  resolveOnApproval,
  resolveOptionalCount,
  resolveStallTimeoutSec,
  settleJob,
} from './job-guards.mjs';
import { HubRequestError, syncApprovalPolicy } from './persistent-sessions.mjs';
import { installAgentEventListeners } from './watchdogs.mjs';

/** @typedef {import('../types.d.ts').DispatchSpec} DispatchSpec */
/** @typedef {import('../types.d.ts').JobRecord} JobRecord */
/** @typedef {import('../types.d.ts').TierBinding} TierBinding */

/** True when `value` is a non-blank string; returns trimmed string or `null`. */
export function nonBlank(value) {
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
export function assertBindingAllowed(binding, cfg) {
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
export function resolveOffloadInlineMaxChars(camel, snake) {
  for (const value of [camel, snake]) {
    if (value === undefined || value === null) continue;
    if (!Number.isInteger(value) || value < -1) continue;
    return value;
  }
  return undefined;
}

/** Same contract for the legacy token/char `inline_limit`. */
export function resolveOffloadInlineLimit(camel, snake) {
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
 * Rules, in order:
 *   1. An EXPLICIT `specEffort` (present, non-null, non-blank) must be a valid
 *      effort — an unknown one is a 400 INVALID_EFFORT, never a silent default.
 *   2. Otherwise the first VALID value wins: `specEffort` -> `fallbackEffort`
 *      -> `cfg.default_effort` -> 'high'.
 *
 * @param {unknown} specEffort
 * @param {Record<string, any>} [cfg]
 * @param {unknown} [fallbackEffort]
 * @returns {import('../types.d.ts').EffortLevel}
 */
export function resolveDefaultEffort(specEffort, cfg, fallbackEffort = null) {
  const explicit = specEffort !== undefined
    && specEffort !== null
    && !(typeof specEffort === 'string' && specEffort.trim() === '');
  if (explicit && validEffort(specEffort) === null) {
    throw new HubRequestError(`unknown effort ${JSON.stringify(specEffort)}`, { status: 400, code: 'INVALID_EFFORT' });
  }
  return /** @type {import('../types.d.ts').EffortLevel} */ (validEffort(specEffort) ?? validEffort(fallbackEffort) ?? validEffort(cfg?.default_effort) ?? 'high');
}

/**
 * Prompt-side half of model selection, inlined from @deepseek-ai/dsh-agent
 * model-selection.ts. It only rewrites the assembled system prompt's
 * `provider`/`model` template variables.
 *
 * `agent.model.select()` now sets the active selection before `followup()`
 * (see the call site in `runAttempt`), so there is no `agent/request` hook:
 * `agent/request` must no longer rewrite `provider`/`model`/`reasoningEffort`,
 * because `dsh-agent-loop` 0.2.2+ fixes the request from
 * `agent.model.current()` in the pre-step and rejects a hook that changes it
 * (pre-step invariant error).
 */
export function installModelSelection(agentCtx, selection) {
  agentCtx.on('system-prompt/assemble', async (_assembly, _cause, next) => {
    const selected = selection.current;
    const assembled = await next();
    selection.assembled = selected;
    if (selected === undefined) return assembled;
    return { ...assembled, variables: { ...assembled.variables, provider: selected.provider, model: selected.model } };
  });
}

export const READONLY_DENY_GUIDANCE_SECTION = 'dsh-crew:readonly-deny-guidance';
export const STEP_BUDGET_FINAL_SECTION = 'dsh-crew:step-budget-final';

/**
 * Inject turn-scoped worker guidance into DSH's `system-prompt/assemble` hook:
 * 1. Under `permission === 'read-only'` + `onApproval === 'deny'`, explain that
 *    escalated shell commands (such as inline `python -c` / `node -e` / heredocs)
 *    auto-reject under `approval/policy: never`, so the worker pivots immediately
 *    to read-only file/search tools instead of probing syntax variants.
 * 2. When a caller sets `max_steps`, warn the model on its final allowed step
 *    (`job.step + 1 >= job.maxSteps`) before the LLM call runs so it can stop
 *    calling tools and emit its full final summary rather than losing all work
 *    to a hard `budget_exceeded` abort on step `maxSteps + 1`.
 *
 * Emitted sections are explicitly retired (`retire: true`) if a later turn on
 * the same persistent session no longer matches the condition.
 */
export function installWorkerPromptGuidance(agentCtx, getJob) {
  const emitted = new Set();
  agentCtx.on('system-prompt/assemble', async (_assembly, _cause, next) => {
    const assembled = await next();
    if (!assembled || typeof assembled !== 'object' || !Array.isArray(assembled.sections)) {
      return assembled;
    }
    const job = typeof getJob === 'function' ? getJob() : getJob;
    if (!job || job.settled || job._aborting || job._aclDegrading) {
      return assembled;
    }

    const wantReadOnlyDeny = job.permission === 'read-only' && job.onApproval === 'deny';
    const wantFinalStep = Number.isInteger(job.maxSteps)
      && job.maxSteps > 0
      && ((job.step ?? 0) + 1) >= job.maxSteps;

    const updates = [];
    if (wantReadOnlyDeny) {
      emitted.add(READONLY_DENY_GUIDANCE_SECTION);
      updates.push({
        name: READONLY_DENY_GUIDANCE_SECTION,
        order: 950,
        interpolate: false,
        text: 'Read-only auto-deny policy: this session runs with sandbox/mode=read-only and approval/policy=never. Shell commands that require approval (including inline interpreter invocations such as python -c, node -e, or heredocs, writes, and out-of-sandbox commands) are automatically rejected without review. Do not retry rejected commands with alternate flags or syntax; switch immediately to read-only file and search tools (read, grep, glob, or safe read-only commands). Repeated consecutive approval denials will abort the job.',
      });
    } else if (emitted.has(READONLY_DENY_GUIDANCE_SECTION)) {
      emitted.delete(READONLY_DENY_GUIDANCE_SECTION);
      updates.push({
        name: READONLY_DENY_GUIDANCE_SECTION,
        order: 950,
        retire: true,
        interpolate: false,
        text: 'The earlier read-only auto-deny policy guidance no longer applies for this turn.',
      });
    }

    if (wantFinalStep) {
      const currentStep = Math.min((job.step ?? 0) + 1, job.maxSteps);
      emitted.add(STEP_BUDGET_FINAL_SECTION);
      updates.push({
        name: STEP_BUDGET_FINAL_SECTION,
        order: 951,
        interpolate: false,
        text: `Final step budget notice: this is step ${currentStep} of ${job.maxSteps}, the final allowed step for this task. Do not call any more tools. Immediately write your complete final response based on what you have already inspected, including the required summary block (VERDICT/FINDINGS or CHANGED/VERIFIED/UNVERIFIED), and list any uninspected gaps under NEEDS_INFO or UNVERIFIED.`,
      });
    } else if (emitted.has(STEP_BUDGET_FINAL_SECTION)) {
      emitted.delete(STEP_BUDGET_FINAL_SECTION);
      updates.push({
        name: STEP_BUDGET_FINAL_SECTION,
        order: 951,
        retire: true,
        interpolate: false,
        text: 'The earlier final-step budget limit no longer applies for this turn; normal tool use is allowed.',
      });
    }

    if (updates.length === 0) return assembled;
    const updateNames = new Set(updates.map((section) => section.name));
    const sections = assembled.sections.filter((section) => !updateNames.has(section?.name));
    sections.push(...updates);
    return { ...assembled, sections };
  });
}

/** Inlined shape of createUserMessage (role + fresh id, frozen). */
export function userMessage(text) {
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

/**
 * Isolate worker sessions from DSH 0.4's `agent-team.defaultEnabled` during
 * `agents.create` setup. No-op on DSH 0.3 where `agentTeams` is absent.
 *
 * @param {any} registry
 * @param {any} agentCtx
 * @param {any} agent
 */
export async function disableAgentTeamInSetup(registry, agentCtx, agent) {
  if (registry.ctx.get('agentTeams') === undefined) return;
  try {
    const session = agent?.session
      ?? (typeof agentCtx?.get === 'function' ? agentCtx.get('agent')?.session : agentCtx?.agent?.session);
    if (typeof session?.append === 'function') {
      await session.append('team/mode', { enabled: false });
    }
  } catch (err) {
    registry.ctx?.logger?.warn?.(
      `dsh-crew: failed to append team/mode disabled in setup (agentTeams): ${err?.message ?? err}`,
    );
  }
}

/**
 * Post-create fallback guard for `agent-team.defaultEnabled` when `setup` did
 * not already disable team mode on the created agent. No-op on DSH 0.3.
 *
 * @param {any} registry
 * @param {any} agent
 */
export async function disableAgentTeamAfterCreate(registry, agent) {
  const agentTeams = registry.ctx.get('agentTeams');
  if (agentTeams === undefined || agentTeams === null || !agent) return;
  try {
    if (typeof agentTeams.isEnabled !== 'function' || agentTeams.isEnabled(agent) === true) {
      await agentTeams.setEnabled?.(agent, false);
    }
  } catch (err) {
    registry.ctx?.logger?.warn?.(
      `dsh-crew: failed to disable agentTeams after create: ${err?.message ?? err}`,
    );
  }
}

/**
 * Attach a worker session to a DSH Workspace v3 entry, honoring an optional
 * explicit `workspaceId` via `wsRegistry.get` with warn+fallback to
 * `resolveByPath(cwd)` (and `create(cwd)` if still missing).
 *
 * @param {any} registry
 * @param {{ cwd: string, sessionId: string, workspaceId?: string | null, isLive?: () => boolean }} opts
 */
export async function attachWorkspaceSession(registry, { cwd, sessionId, workspaceId, isLive = () => true }) {
  try {
    if (!isLive()) return;
    const wsRegistry = registry.ctx.get('workspaceRegistry');
    if (wsRegistry === undefined) return;
    const requestedId = nonBlank(workspaceId);
    let ws = null;
    if (requestedId !== null && typeof wsRegistry.get === 'function') {
      let getFailed = false;
      try {
        ws = await wsRegistry.get(requestedId);
      } catch (getErr) {
        getFailed = true;
        ws = null;
        registry.ctx.logger?.warn?.(
          `dsh-crew: workspace_id ${requestedId} lookup failed (${getErr?.message ?? getErr}); falling back to resolveByPath(${cwd})`,
        );
      }
      if (!ws && !getFailed) {
        registry.ctx.logger?.warn?.(
          `dsh-crew: workspace_id ${requestedId} not found in workspaceRegistry; falling back to resolveByPath(${cwd})`,
        );
      }
      if (ws && isLive()) {
        try {
          await ws.attachSession(sessionId);
          return;
        } catch (attachErr) {
          registry.ctx.logger?.warn?.(
            `dsh-crew: workspace_id ${requestedId} attachSession failed (${attachErr?.message ?? attachErr}); falling back to resolveByPath(${cwd})`,
          );
          ws = null;
        }
      }
    }
    if (!ws && isLive()) {
      ws = await wsRegistry.resolveByPath(cwd);
      if (!ws && isLive()) ws = await wsRegistry.create(cwd);
    }
    if (isLive() && ws) await ws.attachSession(sessionId);
  } catch (err) {
    registry.ctx.logger?.warn?.(`dsh-crew: workspace attach failed for ${cwd}: ${err?.message ?? err}`);
  }
}

/**
 * Dispatch one ephemeral (one-shot) worker job.
 *
 * @param {any} registry
 * @param {DispatchSpec} [spec]
 * @returns {Promise<JobRecord>}
 */
export async function spawnOneShot(registry, {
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
  removeWorktree,
  stall_timeout_sec,
  stallTimeoutSec,
  on_approval,
  onApproval,
  max_steps,
  maxSteps,
  max_output_tokens,
  maxOutputTokens,
  max_approval_denials,
  maxApprovalDenials,
  report_dir,
  inline_max_chars,
  inlineMaxChars,
  inline_limit,
  inlineLimit,
  workspace_id,
  workspaceId,
} = {}) {
  // Validate task up front before registering in registry.jobs or calling
  // publish()/clipTask(), preventing anonymous DoS crashes (H-06).
  if (typeof task !== 'string' || task.trim() === '') {
    throw new HubRequestError('task must be a non-empty string', { status: 400, code: 'INVALID_TASK' });
  }
  // An explicit {provider, model} from the caller wins (the MCP process owns
  // session-level overrides, exactly as it does for presets); otherwise the
  // hub's own stored config decides, and failing that the tier default.
  const cfg = registry.getConfig?.() ?? {};
  if (!isKnownTier(tier, cfg)) {
    throw new HubRequestError(`unknown tier ${JSON.stringify(tier)}`, { status: 400, code: 'INVALID_TIER' });
  }
  const bound = resolveTierBinding(tier, cfg);
  const resolvedProvider = typeof provider === 'string' && provider.trim() !== '' ? provider.trim() : bound.provider;
  const resolvedModel = typeof model === 'string' && model.trim() !== '' ? model.trim() : bound.model;
  // Issue #1 defence in depth: a caller that reaches this loopback API
  // directly (skipping the MCP layer's own gate) still may not route a worker
  // onto a model this plugin was never configured for. Checked BEFORE any
  // runtime, session, job or lock is created, so a refusal costs nothing.
  assertBindingAllowed({ provider: resolvedProvider, model: resolvedModel }, cfg);
  // Effort: one shared resolver. An explicit but invalid effort is a 400,
  // otherwise spec -> cfg.default_effort -> 'high' (see resolveDefaultEffort).
  const resolvedEffort = resolveDefaultEffort(effort, cfg);
  // Validate permission & ceiling before touching cwd, loader, or sessions.
  const perm = resolveWorkerPermission({
    permission,
    allowConcurrentCwd: Boolean(allowConcurrentCwd ?? allow_concurrent_cwd),
    maxPermission: maxPermission ?? max_permission,
  });
  // Accept POSIX, Windows drive (D:\x, C:/x) and UNC (\\srv\share) roots.
  if (!isAbsoluteCwd(cwd)) {
    throw new HubRequestError('cwd must be an absolute path', { status: 400, code: 'INVALID_CWD' });
  }
  // One canonical form for the job, the advisory lock and the workspace
  // lookup: D:/x and D:\x must map to the same workspace on Windows.
  const cwdPath = canonicalCwd(cwd);
  const resolvedWorkspaceId = nonBlank(workspaceId) ?? nonBlank(workspace_id);
  await registry.ctx.get('loader')?.await();

  const id = `hub-${registry.nextId++}-${Date.now().toString(36)}`;
  const sessionId = `session-${randomUUID()}`;
  const selection = { provider: resolvedProvider, model: resolvedModel, reasoningEffort: resolvedEffort };
  const presets = registry.ctx.get('agentPresets');
  const wanted = resolveEffectivePreset({ preset, tier, permission: perm.permission, config: cfg });
  const presetId = presets === undefined
    ? undefined
    : (await presets.resolve(!wanted || wanted === 'default' ? undefined : wanted)).id;
  const effectivePreset = presetId ?? wanted;

  const resolvedStallTimeoutSec = resolveStallTimeoutSec([
    { value: stall_timeout_sec },
    { value: stallTimeoutSec },
    { value: cfg.stall_timeout_sec },
    { value: registry.stallTimeoutSec },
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
  const resolvedMaxApprovalDenials = resolveMaxApprovalDenials([
    { value: max_approval_denials },
    { value: maxApprovalDenials },
    { value: cfg.max_approval_denials },
    { value: registry.maxApprovalDenials },
  ]);

  /** @type {JobRecord} */
  const job = {
    id, sessionId, _sessionIds: new Set([sessionId]), tier, model: resolvedModel, provider: resolvedProvider, effort: resolvedEffort, task, source, cwd: cwdPath,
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
    settled: false,
    _aborting: false,
    dispose_timed_out: false,
    dispose_warning: null,
    lastEventAt: null,
    lastEventMs: Date.now(),
    lastTool: null,
    streamState: 'idle',
    blockedAction: null,
    approvalDenials: 0,
    consecutiveApprovalDenials: 0,
    deniedApprovals: [],
    _hadApprovalDenialInStep: false,
    _inStep: false,
    _lastDeniedCallId: null,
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
    maxApprovalDenials: resolvedMaxApprovalDenials,
    report_dir: nonBlank(report_dir),
    inline_max_chars: resolveOffloadInlineMaxChars(inline_max_chars, inlineMaxChars),
    inline_limit: resolveOffloadInlineLimit(inline_limit, inlineLimit),
    _disposers: [],
  };
  registry.jobs.set(id, job);
  // Armed BEFORE `agents.create()`: a create that never returns is exactly the
  // stall this watchdog exists for, so it must not wait for a handle.
  registry.armStallWatchdog(job);

  const runAttempt = async (attemptCwd, attemptSessionId, allowAutoDegrade) => {
    let attemptActive = true;
    let aclDetected = false;
    let handle = null;
    // Reset the attempt-scoped ACL state.
    job.aclDetected = /** @type {boolean} */ (false);
    job._allowAutoDegrade = Boolean(allowAutoDegrade && perm.permission === 'auto');
    job._aclDegrading = /** @type {boolean} */ (false);

    const bailIfAborted = async () => {
      if (isJobLive(job)) return false;
      attemptActive = false;
      if (job.handle === handle) {
        job.handle = null;
        await registry.disposeJobHandle(job, handle);
      }
      return true;
    };
    try {
      handle = await registry.ctx.agents.create({
        sessionId: attemptSessionId,
        meta: { cwd: attemptCwd, ...(presetId === undefined ? {} : { agentPreset: presetId }) },
        agentOptions: {
          provider: selection.provider,
          model: selection.model,
          ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
        },
        setup: async (agentCtx, agent) => {
          installModelSelection(agentCtx, { current: selection, assembled: undefined });
          installWorkerPromptGuidance(agentCtx, () => (attemptActive ? job : null));
          if (presets !== undefined) await presets.mount(agentCtx, presetId);
          if (registry.ctx.get('agentTeams') !== undefined) {
            await disableAgentTeamInSetup(registry, agentCtx, agent);
          }
          installWorkerQuestionHandoff(agentCtx, job, () => registry.publish());
          installAgentEventListeners(registry, agentCtx, {
            getJob: () => (attemptActive ? job : null),
            onAclDetected: () => { aclDetected = true; },
          });
        },
      });
      job.handle = handle;
      if (await bailIfAborted()) return { aclFailed: false };
      if (registry.ctx.get('agentTeams') !== undefined) {
        await disableAgentTeamAfterCreate(registry, handle?.agent);
      }
      try {
        if (registry.ctx.get('workspaceRegistry') !== undefined) {
          await attachWorkspaceSession(registry, {
            cwd: attemptCwd,
            sessionId: attemptSessionId,
            workspaceId: resolvedWorkspaceId,
            isLive: () => isJobLive(job),
          });
        }
      } catch (err) {
        registry.ctx.logger?.warn?.(`dsh-crew: workspace attach failed for ${attemptCwd}: ${err?.message ?? err}`);
      }
      if (await bailIfAborted()) return { aclFailed: false };
      await handle.agent.whenIdle();
      if (await bailIfAborted()) return { aclFailed: false };
      if (typeof handle?.agent?.session?.append !== 'function') {
        throw new Error('agent session does not support sandbox/mode append');
      }
      const agentModel = handle?.agent?.model;
      if (typeof agentModel?.select === 'function' && selection?.provider && selection?.model) {
        const current = typeof agentModel.current === 'function' ? agentModel.current() : undefined;
        const matchesCurrent = current !== undefined
          && current.provider === selection.provider
          && current.model === selection.model
          && current.reasoningEffort === selection.reasoningEffort;
        if (!matchesCurrent) {
          await agentModel.select({
            provider: selection.provider,
            model: selection.model,
            ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
          });
          if (await bailIfAborted()) return { aclFailed: false };
        }
      }
      await handle.agent.session.append('sandbox/mode', { mode: perm.effective_sandbox_mode });
      if (await bailIfAborted()) return { aclFailed: false };
      await syncApprovalPolicy(handle.agent.session, job.onApproval);
      if (await bailIfAborted()) return { aclFailed: false };
      handle.agent.followup(userMessage(task));
      await handle.agent.whenIdle();
      if (job.settled || job._aborting) return { aclFailed: false };
      if (
        isJobLive(job)
        && job._aclDegrading === true && allowAutoDegrade && perm.permission === 'auto'
      ) {
        attemptActive = false;
        resetJobForAclDegrade(job);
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
      attemptActive = false;
      if (detectWindowsAclFailure(err)) { aclDetected = true; job.aclDetected = true; }
      const isAcl = job._aclDegrading === true
        || aclDetected
        || job.aclDetected === true
        || detectWindowsAclFailure([job.error, job.reasonDetail, err]);
      if (!job.settled && !job._aborting) {
        job.handle = null;
        await registry.disposeJobHandle(job, handle);
      }
      if (!isJobLive(job)) return { aclFailed: false };
      if (allowAutoDegrade && perm.permission === 'auto' && isAcl) {
        resetJobForAclDegrade(job);
        return { aclFailed: true };
      }
      throw err;
    }

    attemptActive = false;
    const isAcl = job._aclDegrading === true
      || aclDetected
      || job.aclDetected === true
      || detectWindowsAclFailure([job.error, job.reasonDetail]);
    if (
      isJobLive(job)
      && (job._aclDegrading === true || job.status === 'failed')
      && allowAutoDegrade && perm.permission === 'auto' && isAcl
    ) {
      resetJobForAclDegrade(job);
      job.handle = null;
      await registry.disposeJobHandle(job, handle);
      return { aclFailed: true };
    }
    return { aclFailed: false };
  };

  const run = async () => {
    const first = await runAttempt(cwdPath, sessionId, true);
    if (!first.aclFailed || !isJobLive(job)) return;
    const firstAclError = job.error;
    const worktreeFn = createWorktree ?? registry.createWorktree ?? createTempWorktree;
    const removeWorktreeFn = removeWorktree ?? registry.removeWorktree ?? removeTempWorktree;
    let adopted = false;
    let createdWt = null;
    try {
      try {
        createdWt = await worktreeFn({ cwd: cwdPath, jobId: id }) ?? null;
      } catch (wtErr) {
        if (!isJobLive(job)) return;
        job.status = 'failed';
        job.error = firstAclError ? `${firstAclError}; ${wtErr?.message ?? wtErr}` : (wtErr?.message ?? String(wtErr));
        return;
      }
      if (!isJobLive(job)) return;
      const attemptCwd = createdWt?.cwd ?? createdWt?.worktreePath;
      if (!attemptCwd) {
        job.status = 'failed';
        job.error = 'auto worktree fallback failed: missing worktree cwd';
        return;
      }
      const retrySessionId = `session-${randomUUID()}`;
      job.sessionId = retrySessionId;
      job._sessionIds?.add(retrySessionId);
      job.worktree_path = createdWt.worktreePath;
      job.isolation = 'git-worktree';
      job.degraded_from = perm.effective_sandbox_mode;
      adopted = true;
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
      job.streamState = 'idle';
      job.blockedAction = null;
      job.approvalDenials = 0;
      job.consecutiveApprovalDenials = 0;
      job.deniedApprovals = [];
      job._hadApprovalDenialInStep = false;
      job._inStep = false;
      job._lastDeniedCallId = null;
      job.aclDetected = false;
      job._aclDegrading = false;
      job._allowAutoDegrade = false;
      job.modifiedFiles = [];
      job._modifiedFilesSet.clear();
      job._pendingWriteCalls.clear();
      job._activeTools?.clear?.();
      job.texts = [];
      registry.armStallWatchdog(job);
      registry.publish();
      await runAttempt(attemptCwd, retrySessionId, false);
    } finally {
      if (!adopted && createdWt !== null) {
        try { await removeWorktreeFn(createdWt); } catch {}
      }
    }
  };

  job.promise = run()
    .catch((err) => {
      if (job.settled || job._aborting) return;
      if (job.status === 'running') job.status = 'failed';
      job.error = job.error ?? (err?.message ?? String(err));
    })
    .finally(async () => {
      registry.clearStallWatchdog(job);
      if (job._aborting) return;
      // M-20: finish bounded handle disposal BEFORE settleJob() wakes waiters
      // and releases callers (keeping settleJob itself synchronous).
      if (job.persistent !== true) {
        const handle = job.handle;
        job.handle = null;
        if (handle !== null) await registry.disposeJobHandle(job, handle, { publish: false });
      }
      if (job._aborting) return;
      settleJob(registry, job, {
        status: job.status === 'running' ? 'failed' : job.status,
        error: job.error ?? undefined,
        result: job.status === 'needs_input' ? job.result : (job.texts.at(-1) ?? ''),
      });
    });

  registry.publish();
  return job;
}

/**
 * Enqueue a whole batch — all or nothing.
 *
 * Phase one validates every item before starting anything; phase two
 * suppresses intermediate shard publishes and flushes once at the end.
 *
 * @param {any} registry
 * @param {DispatchSpec[]} [specs]
 * @returns {Promise<JobRecord[]>}
 */
export async function spawnBatch(registry, specs = []) {
  registry.notifyActivity();
  if (!Array.isArray(specs) || specs.length === 0) {
    throw new HubRequestError(
      'jobs must be a non-empty array',
      { status: 400, code: 'INVALID_BATCH_ARGS' },
    );
  }

  const cfg = registry.getConfig?.() ?? {};
  const presets = registry.ctx.get('agentPresets');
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
    if (spec.persistent === true || nonBlank(spec.sessionId) !== null || nonBlank(spec.session_id) !== null) {
      throw new HubRequestError(
        `jobs[${index}]: persistent sessions cannot be batched (a session turn is serial); dispatch it separately`,
        { status: 400, code: 'PERSISTENT_BATCH_UNSUPPORTED' },
      );
    }

    if (typeof spec.task !== 'string' || spec.task.trim() === '') {
      throw fail('task must be a non-empty string');
    }

    if (spec.tier !== undefined && nonBlank(spec.tier) === null) {
      throw fail(`tier must be a non-empty string (got ${JSON.stringify(spec.tier)})`, 'INVALID_TIER');
    }
    const tier = nonBlank(spec.tier) ?? 'flash';
    if (!isKnownTier(tier, cfg)) throw fail(`unknown tier ${JSON.stringify(tier)}`, 'INVALID_TIER');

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

    try {
      resolveDefaultEffort(spec.effort, cfg);
    } catch (err) {
      throw new HubRequestError(
        `jobs[${index}]: ${err?.message ?? String(err)}`,
        { status: err?.status ?? 400, code: err?.code ?? 'INVALID_EFFORT' },
      );
    }

    let perm;
    try {
      perm = resolveWorkerPermission({
        permission: spec.permission,
        allowConcurrentCwd: Boolean(spec.allowConcurrentCwd ?? spec.allow_concurrent_cwd),
        maxPermission: spec.maxPermission ?? spec.max_permission,
      });
    } catch (err) {
      throw fail(err?.message ?? String(err), err?.code ?? 'INVALID_PERMISSION');
    }
    if (!isAbsoluteCwd(spec.cwd)) throw fail('cwd must be an absolute path', 'INVALID_CWD');

    if (presets !== undefined) {
      const wanted = resolveEffectivePreset({ preset: spec.preset, tier, permission: perm.permission, config: cfg });
      await presets.resolve(!wanted || wanted === 'default' ? undefined : wanted);
    }

    prepared.push({ ...spec, tier });
  }

  // ---- PHASE 2: nothing above threw, so every item may start ----
  registry._suppressPublish = (registry._suppressPublish ?? 0) + 1;
  const spawned = [];
  try {
    for (const spec of prepared) spawned.push(await registry.spawnOneShot(spec));
  } finally {
    registry._suppressPublish -= 1;
    registry.publish();
  }
  return spawned;
}
