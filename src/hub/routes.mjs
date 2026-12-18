// @ts-check
// Loopback HTTP route registration for the dsh-crew hub (Hub realm).
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules.

import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readGlobalConfig, writeGlobalConfig } from '../config-store.mjs';
import { readMergedStatus } from '../status-shard.mjs';
import { procAlive, killWorkerProcess, parsePid, ProcKillRefused } from '../proc-kill.mjs';
import { probeProvider } from '../provider-probe.mjs';
import { listProviderCatalog } from '../provider-catalog.mjs';
import {
  ConfigValidationError,
  describeBindings,
  describeCustomTiers,
  formatAllowedBindings,
  isBindingAllowed,
} from '../tier-binding.mjs';
import { HubRequestError } from './persistent-sessions.mjs';
import {
  ROUTE_BASE,
  MAX_JOBS_WAIT_SECONDS,
  MAX_JOBS_WAIT_COALESCE_MS,
  isLoopbackRequest,
  requireJsonContentType,
  sendShuttingDown,
  sendJson,
  adoptLang,
  parseWaitSeconds,
  parseBoundedInt,
  readBody,
  readJsonObjectBody,
  decodePathSegment,
} from './http-helpers.mjs';

const INSTALL_MODULE_PATH = fileURLToPath(new URL('../install/install.mjs', import.meta.url));
let installModuleMtimeMs;
let installModuleQuery = '';

/**
 * Import the installer facade, cache-busting ONLY when `install.mjs`'s mtime
 * changes. A fresh timestamp query per request grew Node's ESM module cache
 * without bound. If `statSync` fails, fall back to the plain module URL.
 */
function loadInstallModule() {
  let mtimeMs;
  try {
    mtimeMs = statSync(INSTALL_MODULE_PATH).mtimeMs;
  } catch {
    return import('../install/install.mjs');
  }
  if (mtimeMs !== installModuleMtimeMs) {
    installModuleMtimeMs = mtimeMs;
    installModuleQuery = `?mtime=${mtimeMs}`;
  }
  return import(`../install/install.mjs${installModuleQuery}`);
}

/**
 * Mount all loopback hub HTTP routes onto `webServer` and return their disposers.
 *
 * Every handler goes through a thin wrapper that captures the loopback hub URL
 * and feeds the managed-lifecycle activity clock (except `/ping`, which is a
 * liveness/identity probe).
 */
export function mountHubRoutes({
  ctx,
  webServer,
  hub,
  lifecycle,
  getPublishedHubUrl,
  captureRequestUrl,
}) {
  const disposers = [];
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

  disposers.push(register({
    kind: 'exact', path: `${ROUTE_BASE}/worker-probe`, auth: 'anonymous',
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' }, { allow: 'POST' });
      if (lifecycle.isDraining()) return sendShuttingDown(res);
      if (requireJsonContentType(res, req)) return;
      try {
        const body = await readJsonObjectBody(req);
        if (typeof body.provider !== 'string' || body.provider.trim() === '' || typeof body.model !== 'string' || body.model.trim() === '') return sendJson(res, 400, { ok: false, error: 'provider and model required' });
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
      } catch (err) {
        if (err instanceof HubRequestError) {
          return sendJson(res, err.status, { ok: false, error: err.message, ...(err.code ? { code: err.code } : {}) });
        }
        return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
      }
    },
  }));

  disposers.push(register({
    kind: 'exact', path: `${ROUTE_BASE}/ping`, auth: 'anonymous',
    // `/ping` stays a 200 even while draining: it is the liveness/identity
    // probe, and a hub that is closing is still a hub.
    handler: (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      return sendJson(res, 200, {
        ok: true,
        service: 'dsh-crew-hub',
        managed: lifecycle.isManaged(),
        draining: lifecycle.isDraining(),
        ...(lifecycle.isManaged() ? { kind: 'web-managed', profile: lifecycle.profile } : {}),
      });
    },
  }));

  // WPC14: liveness probe for a ghost job's recorded pid.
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

  // WPC14: verified kill of a ghost job's recorded pid.
  disposers.push(register({
    kind: 'exact', path: `${ROUTE_BASE}/proc-kill`,
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' }, { allow: 'POST' });
      if (requireJsonContentType(res, req)) return;
      try {
        const body = await readJsonObjectBody(req);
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
        if (err instanceof HubRequestError) {
          return sendJson(res, err.status, { ok: false, error: err.message, ...(err.code ? { code: err.code } : {}) });
        }
        if (err instanceof ProcKillRefused) {
          return sendJson(res, 403, { ok: false, error: err.message, code: err.code, pid: err.pid ?? null, command: err.command ?? null });
        }
        return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
      }
    },
  }));

  disposers.push(register({
    kind: 'prefix', path: `${ROUTE_BASE}/jobs`, auth: 'anonymous',
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      try {
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.slice(`${ROUTE_BASE}/jobs`.length).split('/').filter(Boolean);
        if (req.method === 'GET' && parts.length === 0) {
          const own = [...hub.jobs.values()].map((j) => ({ ...hub.view(j), origin: hub.shard.writer }));
          const foreign = readMergedStatus({ excludeWriter: hub.shard.writer });
          return sendJson(res, 200, { ok: true, jobs: [...own, ...foreign] });
        }
        // `/jobs/wait` MUST be matched before the `:id` wildcard below.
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
          const waitRaw = url.searchParams.get('wait');
          if (waitRaw !== null && waitRaw !== '' && !/^\d+$/.test(waitRaw)) {
            return sendJson(res, 400, { ok: false, error: 'wait must be a non-negative integer number of seconds' });
          }
          const wait = Math.min(parseWaitSeconds(waitRaw) ?? 0, MAX_JOBS_WAIT_SECONDS);
          const coalesceMs = parseBoundedInt(url.searchParams.get('coalesce_ms'), MAX_JOBS_WAIT_COALESCE_MS);
          if (coalesceMs === null) {
            return sendJson(res, 400, { ok: false, error: 'coalesce_ms must be a non-negative integer number of milliseconds' });
          }
          const ac = new AbortController();
          const onClose = () => {
            if (!res.writableEnded) ac.abort();
          };
          res.on('close', onClose);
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
          const jobId = decodePathSegment(parts[0]);
          const wait = parseWaitSeconds(url.searchParams.get('wait'));
          if (wait === null) return sendJson(res, 400, { ok: false, error: 'wait must be a non-negative integer number of seconds' });
          let job;
          if (wait > 0) {
            lifecycle.enterWaiter();
            try {
              job = await hub.wait(jobId, Math.min(wait, 600) * 1000);
            } finally {
              lifecycle.leaveWaiter();
            }
          } else {
            job = await hub.wait(jobId, 0);
          }
          if (!job) return sendJson(res, 404, { ok: false, error: 'no such job' });
          return sendJson(res, 200, { ok: true, job: hub.view(job, true) });
        }
        if (req.method === 'POST' && parts.length === 1 && parts[0] === 'batch') {
          if (lifecycle.isDraining()) return sendShuttingDown(res);
          if (requireJsonContentType(res, req)) return undefined;
          const payload = await readJsonObjectBody(req, { limit: 1024 * 1024 });
          adoptLang(payload?.lang);
          const jobs = payload?.jobs;
          const spawned = await hub.spawnBatch(Array.isArray(jobs) ? jobs : []);
          return sendJson(res, 200, { ok: true, jobs: spawned.map((j) => hub.view(j)) });
        }
        if (req.method === 'POST' && parts.length === 0) {
          if (lifecycle.isDraining()) return sendShuttingDown(res);
          if (requireJsonContentType(res, req)) return undefined;
          const payload = await readJsonObjectBody(req);
          const job = await hub.spawn(payload);
          return sendJson(res, 200, { ok: true, job: hub.view(job) });
        }
        if (req.method === 'POST' && parts.length === 2 && parts[1] === 'cancel') {
          // Unconditional CSRF/content-type guard: a body-less POST cannot
          // skip the application/json requirement anymore.
          if (requireJsonContentType(res, req)) return undefined;
          try { await readBody(req); } catch { /* the body is advisory here */ }
          const job = await hub.cancel(decodePathSegment(parts[0]));
          if (!job) return sendJson(res, 404, { ok: false, error: 'no such job' });
          return sendJson(res, 200, { ok: true, job: hub.view(job, true) });
        }
        return sendJson(res, 404, { ok: false, error: 'unknown jobs endpoint' });
      } catch (err) {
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
    kind: 'prefix', path: `${ROUTE_BASE}/sessions`, auth: 'anonymous',
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      try {
        const url = new URL(req.url, 'http://localhost');
        const parts = url.pathname.slice(`${ROUTE_BASE}/sessions`.length).split('/').filter(Boolean);
        if (req.method === 'GET' && parts.length === 0) {
          return sendJson(res, 200, { ok: true, sessions: hub.listPersistentSessions() });
        }
        if (req.method === 'POST' && parts.length === 2 && parts[1] === 'turns') {
          if (lifecycle.isDraining()) return sendShuttingDown(res);
          if (requireJsonContentType(res, req)) return undefined;
          const sessionId = decodePathSegment(parts[0]);
          const body = await readJsonObjectBody(req);
          adoptLang(body?.lang);
          const job = await hub.spawnPersistentTurn({ ...body, sessionId });
          return sendJson(res, 200, { ok: true, session_id: job.sessionId, turn_index: job.turnIndex, job: hub.view(job, true) });
        }
        if (req.method === 'POST' && parts.length === 2 && parts[1] === 'close') {
          if (requireJsonContentType(res, req)) return undefined;
          const sessionId = decodePathSegment(parts[0]);
          const body = await readJsonObjectBody(req);
          adoptLang(body?.lang);
          const result = await hub.closePersistentSession(sessionId, { reason: body?.reason });
          return sendJson(res, 200, { ok: true, ...result });
        }
        return sendJson(res, 404, { ok: false, error: 'unknown sessions endpoint' });
      } catch (err) {
        if (err instanceof HubRequestError) {
          return sendJson(res, err.status, { ok: false, error: err.message, code: err.code });
        }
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
          return sendJson(res, 200, { ok: true, config: readGlobalConfig(), hubUrl: getPublishedHubUrl() ?? null });
        }
        if (req.method === 'POST') {
          if (requireJsonContentType(res, req)) return undefined;
          return sendJson(res, 200, { ok: true, config: writeGlobalConfig(await readJsonObjectBody(req)) });
        }
        return sendJson(res, 405, { ok: false, error: 'GET or POST' }, { allow: 'GET, POST' });
      } catch (err) {
        if (err instanceof HubRequestError) {
          return sendJson(res, err.status, { ok: false, error: err.message, ...(err.code ? { code: err.code } : {}) });
        }
        if (err instanceof ConfigValidationError || err?.code === 'INVALID_CONFIG') {
          return sendJson(res, 400, { ok: false, error: err?.message ?? String(err), code: 'INVALID_CONFIG' });
        }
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

  disposers.push(register({
    kind: 'exact', path: `${ROUTE_BASE}/providers`, auth: 'anonymous',
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'GET only' }, { allow: 'GET' });
      try {
        const providers = await listProviderCatalog(ctx.llm);
        const cfg = readGlobalConfig();
        return sendJson(res, 200, {
          ok: true,
          providers,
          bindings: describeBindings(cfg),
          custom_tiers: describeCustomTiers(cfg),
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
        const entry = await readJsonObjectBody(req);
        adoptLang(entry?.lang);
        const { testProvider } = await import('../multimodal.mjs');
        const result = await testProvider(entry, entry?.lang);
        return sendJson(res, 200, { ok: true, result });
      } catch (err) {
        if (err instanceof HubRequestError) {
          return sendJson(res, err.status, { ok: false, error: err.message, ...(err.code ? { code: err.code } : {}) });
        }
        return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
      }
    },
  }));

  disposers.push(register({
    kind: 'exact', path: `${ROUTE_BASE}/install/status`,
    handler: async (req, res) => {
      if (!isLoopbackRequest(req)) return sendJson(res, 403, { ok: false, error: 'loopback only' });
      try {
        const { installStatus } = await loadInstallModule();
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
        } = await readJsonObjectBody(req);
        // Cache-busted only when install.mjs's mtime changes: the installer
        // must run the code currently on disk without growing the ESM cache
        // on every request.
        const {
          installClaudeCode, installCodex, installHudSegment, uninstallClaudeCode, uninstallCodex,
          installAgy, installGrok, uninstallAgy, uninstallGrok,
        } = await loadInstallModule();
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
        if (err instanceof HubRequestError) {
          return sendJson(res, err.status, { ok: false, error: err.message, ...(err.code ? { code: err.code } : {}) });
        }
        return sendJson(res, 500, { ok: false, error: err?.message ?? String(err) });
      }
    },
  }));

  return disposers;
}
