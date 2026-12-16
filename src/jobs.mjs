// @ts-check
// Local CLI job registry: tracks jobs created by cli-workers.mjs (agy/grok),
// provides view/status/wait/cancel. DSH worker jobs live inside a Hub and are
// never registered here. Status is mirrored to a JSON shard so the Claude Code
// statusline (and anything else) can render it.
//
// Realm discipline: ONLY node:* builtins and sibling relative modules may be
// imported here. ZERO @deepseek-ai/* or third-party npm imports.

import { createShardWriter } from './status-shard.mjs';

/** @typedef {import('./types.d.ts').JobRecord} JobRecord */
/** @typedef {import('./types.d.ts').JobView} JobView */

const jobs = new Map();
const shard = createShardWriter('mcp');

// Job shapes carry an execution backend: 'cli' (external coding CLI via
// cli-workers.mjs — backend/profile name it), and hub jobs (hub/index.mjs view)
// keep their own mode: 'hub' and are never in this registry. Additive only.
function backendOf(j) { return j.backend ?? 'cli'; }
function profileOf(j) { return j.profile ?? null; }
function modeOf(j) { return j.mode ?? 'cli'; }

/** Bounded task preview with a visible truncation marker (PATTERN-AUDIT D3). */
function clipTask(task, cap = 300) {
  return task.length > cap ? task.slice(0, cap) + '…' : task;
}

export function publishStatus() {
  shard.publish([...jobs.values()].map((j) => ({
    id: j.id, tier: j.tier, model: j.model, provider: j.provider, effort: j.effort, status: j.status, source: j.source,
    task: clipTask(j.task), cwd: j.cwd, turn: j.turn, step: j.step, toolCalls: j.toolCalls,
    currentTool: j.currentTool, tokens: j.tokens,
    backend: backendOf(j), profile: profileOf(j), mode: modeOf(j),
    permission: j.permission ?? null,
    effective_sandbox_mode: j.effective_sandbox_mode ?? null,
    preset: j.preset ?? null,
    ...(j.permission_warning ? { permission_warning: j.permission_warning } : {}),
    ...(j.worktree_path ? { worktree_path: j.worktree_path } : {}),
    ...(j.isolation ? { isolation: j.isolation } : {}),
    ...(j.degraded_from ? { degraded_from: j.degraded_from } : {}),
    liveness: j.liveness ?? null,
    // WPC10: last CLI stream event, so the panel can say how long a stalled
    // job has been quiet (mirrors v.activity.lastEventAt used by the MCP tools).
    activityLastEventAt: j.activity?.lastEventAt ?? null,
    // WPC14: the OS process behind the job (CLI workers: detached process
    // group). Hub jobs publish through hub/index.mjs and carry no pid. Ghost
    // tombstones snapshot this mirror, so the pid rides into the board's ghost
    // registry.
    pid: j.pid ?? null, pgid: j.pgid ?? null,
    origin_depth: j.origin_depth ?? null, origin_chain: j.origin_chain ?? null,
    startedAt: j.startedAt, endedAt: j.endedAt,
  })));
}

/**
 * @param {JobRecord} j
 * @param {{ withResult?: boolean }} [options]
 * @returns {JobView}
 */
export function jobView(j, { withResult = false } = {}) {
  /** @type {JobView} */
  const v = {
    id: j.id, tier: j.tier, model: j.model, provider: j.provider, effort: j.effort, status: j.status, source: j.source,
    task: clipTask(j.task), turn: j.turn, step: j.step, currentTool: j.currentTool,
    tokens: j.tokens, toolCalls: j.toolCalls,
    backend: backendOf(j), profile: profileOf(j), mode: modeOf(j),
    cwd: j.cwd,
    permission: j.permission ?? null,
    effective_sandbox_mode: j.effective_sandbox_mode ?? null,
    preset: j.preset ?? null,
    ...(j.permission_warning ? { permission_warning: j.permission_warning } : {}),
    ...(j.worktree_path ? { worktree_path: j.worktree_path } : {}),
    ...(j.isolation ? { isolation: j.isolation } : {}),
    ...(j.degraded_from ? { degraded_from: j.degraded_from } : {}),
    // WPC14: pid (+ pgid when the worker leads its own process group) so the
    // panel can probe and kill the OS process of an orphaned ghost job.
    pid: j.pid ?? null, pgid: j.pgid ?? null,
    origin_depth: j.origin_depth ?? null, origin_chain: j.origin_chain ?? null,
    startedAt: j.startedAt, endedAt: j.endedAt,
  };
  // CLI jobs: live activity + liveness ("在动" vs "卡死") for dsh_worker_status.
  if (j.activity) {
    v.activity = {
      events: j.activity.events,
      lastEventAt: j.activity.lastEventAt,
      staleSeconds: j.activity.lastEventAt
        ? Math.round((Date.now() - Date.parse(j.activity.lastEventAt)) / 1000)
        : null,
    };
    v.liveness = j.liveness ?? null;
  }
  if (withResult) { v.result = j.result; v.error = j.error; v.stopReason = j.stopReason; }
  return v;
}

export function listJobs() { return [...jobs.values()]; }
export function getJob(id) { return jobs.get(id); }

/** Register a job created elsewhere (cli-workers.mjs) in the shared registry. */
export function registerJob(job) {
  jobs.set(job.id, job);
  publishStatus();
  return job;
}

export async function waitJob(id, timeoutMs) {
  const job = jobs.get(id);
  if (!job) throw new Error(`no such job: ${id}`);
  if (job.status !== 'running') return job;
  let timer;
  await Promise.race([
    new Promise((res) => job.waiters.push(res)),
    timeoutMs ? new Promise((res) => { timer = setTimeout(res, timeoutMs); }) : new Promise(() => {}),
  ]);
  // The losing branch's timer would otherwise pin the event loop for its full
  // remaining duration and delay server exit after a job settles.
  if (timer) clearTimeout(timer);
  return job;
}

export async function cancelJob(id) {
  const job = jobs.get(id);
  if (!job) throw new Error(`no such job: ${id}`);
  if (job.status !== 'running') return job;
  job.status = 'cancelled';
  job.error = 'cancelled by request';
  try { await job.harness?.close(); } catch {}
  publishStatus();
  return job;
}
