// @ts-check
// Hub routing, URL pinning, draining-retry coordination, and conservative
// cwd-lock reconciliation across all MCP hub paths.

import {
  hub,
  getActiveHubUrl,
  redactHubUrl,
  resolveHubTarget,
  withDrainingRetry,
} from '../hub-client.mjs';
import {
  releaseCwdLockByJobId,
  updateCwdLockHolder,
  getCwdLocks,
} from '../cwd-lock.mjs';
import { getJob } from '../jobs.mjs';
import { procAlive } from '../proc-kill.mjs';

/** @typedef {import('../types.d.ts').HubRouteInfo} HubRouteInfo */
/** @typedef {import('../types.d.ts').JobView} JobView */
/** @typedef {import('../types.d.ts').SessionConfig} SessionConfig */

export const MAX_ROUTE_ENTRIES = 2000;

export { redactHubUrl };

/**
 * The `resolveHubTarget` options a session's config implies.
 *
 * `allowAutoStart` is a per-CALL decision, never a config one: only a dispatch
 * or explicit probe that genuinely needs a hub may spawn one. Read-only /
 * control tools pass `false`, so inspecting configuration can never cold-start
 * a hub.
 */
export function resolveHubOptions(config, allowAutoStart) {
  return {
    target: config.hub_target,
    autoStart: config.hub_auto_start,
    profile: config.hub_profile,
    bootTimeoutSec: config.hub_boot_timeout_sec,
    idleShutdownSec: config.hub_idle_shutdown_sec,
    allowAutoStart,
  };
}

export function isHubBusinessError(err) {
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
 */
export function isHubJobNotFound(err) {
  if (Number(err?.status) === 404) return true;
  return /no such job/i.test(String(err?.message ?? err));
}

export function hubBusinessRefusal(err) {
  return { error: err?.message ?? String(err), ...(err?.code ? { code: err.code } : {}) };
}

/**
 * The "hub is gone" answer.
 *
 * `hubUrl` names the hub that was actually asked, which for a pinned job is the
 * hub that STARTED it — not whatever discovery happens to prefer right now.
 */
export function hubUnreachable(err, hubUrl) {
  return {
    error: 'hub not reachable',
    retryable: true,
    cause: err?.message ?? String(err),
    hub_url: redactHubUrl(hubUrl ?? getActiveHubUrl()),
  };
}

/**
 * Create a per-MCP-server hub router holding bounded job/session route maps,
 * hub metadata maps, draining retry coordination, and lock reconciliation.
 */
export function createHubRouter({ getConfig }) {
  // A job (or persistent session) belongs to the hub that ACCEPTED it.
  // Bounded at MAX_ROUTE_ENTRIES so a long-lived MCP server cannot leak memory.
  const hubJobRoutes = new Map();     // jobId -> { url, kind }
  const hubSessionRoutes = new Map(); // sessionId -> { url, kind }

  // Hub jobs run inside the DSH host and have no settle callback on this side,
  // so spawn-time origin and permission metadata are kept here and re-attached
  // to every hub view this session returns.
  const hubOrigins = new Map();
  const hubDispatchMeta = new Map();

  function recordJobRoute(jobId, hubInfo) {
    if (typeof jobId !== 'string' || jobId === '') return;
    if (!hubInfo || typeof hubInfo.url !== 'string' || hubInfo.url === '') return;
    if (hubJobRoutes.size >= MAX_ROUTE_ENTRIES && !hubJobRoutes.has(jobId)) {
      const oldest = hubJobRoutes.keys().next().value;
      if (oldest !== undefined) hubJobRoutes.delete(oldest);
    }
    hubJobRoutes.set(jobId, { url: hubInfo.url, kind: hubInfo.kind ?? null });
  }

  function recordSessionRoute(sessionId, hubInfo) {
    if (typeof sessionId !== 'string' || sessionId === '') return;
    if (!hubInfo || typeof hubInfo.url !== 'string' || hubInfo.url === '') return;
    if (hubSessionRoutes.size >= MAX_ROUTE_ENTRIES && !hubSessionRoutes.has(sessionId)) {
      const oldest = hubSessionRoutes.keys().next().value;
      if (oldest !== undefined) hubSessionRoutes.delete(oldest);
    }
    hubSessionRoutes.set(sessionId, { url: hubInfo.url, kind: hubInfo.kind ?? null });
  }

  function getJobRouteUrl(jobId) {
    return hubJobRoutes.get(jobId)?.url ?? null;
  }

  function hasSessionRoute(sessionId) {
    return hubSessionRoutes.has(sessionId);
  }

  function getSessionRoute(sessionId) {
    return hubSessionRoutes.get(sessionId) ?? null;
  }

  function deleteSessionRoute(sessionId) {
    hubSessionRoutes.delete(sessionId);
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

  function registerHubJob(item, view, hubInfo) {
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
  }

  function resolveOptions(allowAutoStart) {
    return resolveHubOptions(getConfig(), allowAutoStart);
  }

  async function resolveTarget(allowAutoStart) {
    return resolveHubTarget(resolveOptions(allowAutoStart));
  }

  /**
   * The client for a job's OWN hub, falling back to a freshly resolved one.
   *
   * Used by the read/control tools, which must NEVER auto-start anything: an
   * unresolvable hub falls back to the dynamic client (`hub`) exactly as before,
   * so those tools keep their documented "hub not reachable" answers.
   */
  async function pinnedJobClient(jobId) {
    const pinnedUrl = getJobRouteUrl(jobId);
    if (pinnedUrl) return { client: hub.forBase(pinnedUrl), url: pinnedUrl, resolved: null };
    const resolved = await resolveTarget(false);
    if (resolved) return { client: hub.forBase(resolved.url), url: resolved.url, resolved };
    return { client: hub, url: null, resolved: null };
  }

  /**
   * Choose the hub (if any) a dispatch runs on, honouring `hub_target` /
   * `hub_auto_start` / the session's `mode`.
   */
  async function resolveDispatchHub(persistentSessionId, sessionPinned) {
    const config = getConfig();
    if (config.mode === 'standalone') return null;
    if (sessionPinned) return getSessionRoute(persistentSessionId);
    const resolved = await resolveTarget(true);
    if (config.mode === 'hub' && !resolved) {
      throw new Error('session mode is "hub" but no DSH hub is reachable');
    }
    return resolved;
  }

  /**
   * @param {{ initialHub?: HubRouteInfo | null, onRebind?: (hubInfo: HubRouteInfo) => void }} options
   * @param {(client: any, hubInfo: HubRouteInfo) => Promise<any>} fn
   */
  async function runWithDrainingRetry({ initialHub = null, onRebind } = {}, fn) {
    // The first resolveTarget() answers with the hub already picked; the
    // SECOND one (only reached after a draining 503) MUST re-discover so it
    // does not hand back the same draining hub.
    let reused = false;
    let currentHub = initialHub;
    return withDrainingRetry(
      async () => {
        if (currentHub && !reused) {
          reused = true;
          return { client: hub.forBase(currentHub.url), hub: currentHub };
        }
        const fresh = await resolveTarget(true);
        if (!fresh) return null;
        currentHub = fresh;
        onRebind?.(fresh);
        return { client: hub.forBase(fresh.url), hub: fresh };
      },
      async (target) => {
        if (!target) throw new Error('no DSH hub is reachable');
        return fn(target.client, target.hub);
      },
    );
  }

  // ---------- 5 lock reconciliation / release paths ----------

  /**
   * Lock release path 1 (`DISPATCH_NO_JOB_ID`): release reserved cwd lock(s)
   * when the hub accepted a dispatch without returning a job id.
   */
  function releaseLocksForNoJobId(itemOrItems) {
    if (Array.isArray(itemOrItems)) {
      for (const item of itemOrItems) item?.lock?.release();
      return;
    }
    itemOrItems?.lock?.release();
  }

  /**
   * Is the job holding this cwd demonstrably dead?
   * Only positive evidence (non-running status or 404/`no such job`) returns true.
   * Transport errors / 5xx conservatively return false so a live writer's lock
   * is never evicted out from under it.
   */
  async function holderIsStale(holder) {
    if (!holder || typeof holder !== 'object') return false;

    if (holder.mode === 'hub') {
      if (!holder.jobId) return false;
      try {
        const pinnedUrl = getJobRouteUrl(holder.jobId);
        let client = hub;
        if (pinnedUrl) {
          client = hub.forBase(pinnedUrl);
        } else {
          const resolved = await resolveTarget(false);
          if (resolved) client = hub.forBase(resolved.url);
        }
        if ((await client.get(holder.jobId, 0)).status !== 'running') return true;
        return false;
      } catch (err) {
        if (isHubJobNotFound(err)) return true;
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

    return false;
  }

  /**
   * Lock release path 2 (`allHub` wait reconciliation):
   * Probe each job id on its pinned hub; 404/`no such job` drops it from
   * `latest` so `releaseSettled()` unlocks its cwd, while 5xx/network preserves
   * a running placeholder so the lock stays held.
   */
  async function reconcileAllHubWait({ ids, latest, activeHub, releaseSettled }) {
    const probeClient = activeHub ? hub.forBase(activeHub.url) : hub;
    const probed = await Promise.all(ids.map(async (id) => {
      try {
        return await probeClient.get(id, 0);
      } catch (probeErr) {
        if (isHubJobNotFound(probeErr)) {
          latest.delete(id);
          return null;
        }
        return latest.get(id) ?? { id, status: 'running' };
      }
    }));
    for (const view of probed) if (view?.id) latest.set(view.id, attachOrigin(view, view.id));
    releaseSettled();
  }

  /**
   * Lock release path 3 (mixed batch wait `releaseIfSettled`):
   * Release one item's lock only on positive evidence of settlement or 404/`no such job`.
   */
  async function releaseIfSettled(item, jobId, err) {
    if (item.backend === 'hub') {
      if (isHubJobNotFound(err)) {
        item.lock?.release();
        return;
      }
      try {
        const pinnedUrl = getJobRouteUrl(jobId);
        let probeClient = hub;
        if (pinnedUrl) {
          probeClient = hub.forBase(pinnedUrl);
        } else {
          const resolved = await resolveTarget(false);
          if (resolved) probeClient = hub.forBase(resolved.url);
        }
        const probed = await probeClient.get(jobId, 0);
        if (!probed || probed.status !== 'running') item.lock?.release();
      } catch (probeErr) {
        if (isHubJobNotFound(probeErr)) item.lock?.release();
      }
      return;
    }
    const job = getJob(jobId);
    if (!job || job.status !== 'running' || (job.pid && !procAlive(job.pid))) item.lock?.release();
  }

  /**
   * Lock release path 4 (`dsh_worker_result` for `hub-*` jobs):
   * Reads `wait = 0` from the job's pinned hub. Releases lock on non-running
   * view or 404/`no such job`; keeps lock on 5xx/network errors.
   */
  async function getHubJobResult(jobId) {
    let view;
    const { client: jobClient, url: jobUrl } = await pinnedJobClient(jobId);
    try {
      view = await jobClient.get(jobId, 0);
    } catch (err) {
      if (isHubJobNotFound(err)) releaseCwdLockByJobId(jobId);
      return { errorPayload: isHubBusinessError(err) ? hubBusinessRefusal(err) : hubUnreachable(err, jobUrl) };
    }
    attachOrigin(view, view.id);
    if (view.status !== 'running') releaseCwdLockByJobId(jobId);
    return { view };
  }

  /**
   * Lock release path 5 (`dsh_worker_cancel` for `hub-*` jobs):
   * Cancels on the job's pinned hub. Releases lock on cancel success or
   * 404/`no such job`; keeps lock on 5xx/network errors.
   */
  async function cancelHubJob(jobId) {
    let view;
    const { client: jobClient, url: jobUrl } = await pinnedJobClient(jobId);
    try {
      view = await jobClient.cancel(jobId);
    } catch (err) {
      if (isHubJobNotFound(err)) releaseCwdLockByJobId(jobId);
      return { errorPayload: isHubBusinessError(err) ? hubBusinessRefusal(err) : hubUnreachable(err, jobUrl) };
    }
    attachOrigin(view, view.id);
    releaseCwdLockByJobId(jobId);
    return { view };
  }

  /**
   * Query every known hub (resolved + pinned job routes) and reconcile stale
   * hub & local cwd locks using positive settlement evidence.
   */
  async function listAndReconcileStatus() {
    const resolved = await resolveTarget(false);
    const urlsToQuery = [];
    if (resolved?.url) urlsToQuery.push(resolved.url);
    for (const entry of hubJobRoutes.values()) {
      if (entry?.url && !urlsToQuery.includes(entry.url)) urlsToQuery.push(entry.url);
    }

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

    for (const l of getCwdLocks()) {
      if (l.holder.mode !== 'hub') continue;
      const ownerUrl = getJobRouteUrl(l.holder.jobId) ?? resolved?.url ?? null;
      if (ownerUrl === null) continue;
      const answered = respondedByUrl.get(ownerUrl);
      if (answered === null || answered === undefined) continue;
      const j = remoteJobsById.get(l.holder.jobId);
      if (j === undefined || j.status !== 'running') releaseCwdLockByJobId(l.holder.jobId);
    }

    for (const j of remoteJobs) attachOrigin(j, j.id);
    for (const l of getCwdLocks()) {
      if (l.holder.mode !== 'standalone' && l.holder.mode !== 'cli') continue;
      const j = getJob(l.holder.jobId);
      if (!j || j.status !== 'running' || (j.pid && !procAlive(j.pid))) releaseCwdLockByJobId(l.holder.jobId);
    }
    return remoteJobs;
  }

  /**
   * Close a persistent session on its pinned hub (or resolved hub without
   * auto-start) and evict its session route on close or 404/SESSION_CLOSED.
   */
  async function closePinnedSession(sessionId, standaloneMessage) {
    const pinnedUrl = getSessionRoute(sessionId)?.url ?? null;
    let targetUrl = pinnedUrl;
    if (!targetUrl) {
      const resolved = await resolveTarget(false);
      if (!resolved) {
        return { refusal: { error: standaloneMessage, code: 'PERSISTENT_STANDALONE_UNSUPPORTED' } };
      }
      targetUrl = resolved.url;
    }
    try {
      const result = await hub.forBase(targetUrl).closeSession(sessionId);
      deleteSessionRoute(sessionId);
      return { payload: { ...result, session_id: result?.session_id ?? sessionId } };
    } catch (err) {
      if (isHubJobNotFound(err) || err?.code === 'SESSION_CLOSED') deleteSessionRoute(sessionId);
      return {
        payload: {
          error: err?.message ?? String(err),
          ...(err?.code ? { code: err.code } : {}),
          session_id: sessionId,
          closed: false,
        },
      };
    }
  }

  return {
    recordJobRoute,
    recordSessionRoute,
    getJobRouteUrl,
    hasSessionRoute,
    getSessionRoute,
    deleteSessionRoute,
    attachOrigin,
    registerHubJob,
    resolveOptions,
    resolveTarget,
    pinnedJobClient,
    resolveDispatchHub,
    runWithDrainingRetry,
    releaseLocksForNoJobId,
    holderIsStale,
    reconcileAllHubWait,
    releaseIfSettled,
    getHubJobResult,
    cancelHubJob,
    listAndReconcileStatus,
    closePinnedSession,
  };
}
