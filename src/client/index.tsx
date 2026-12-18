// Browser half of dsh-crew: integrations (install/update/restore),
// global worker configuration, and the live jobs table.
// Talks only to the plugin's own loopback routes.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { agyInitialPermissionSelection } from './agy-permissions-view';
import { ActiveSessionsPanel } from './components/ActiveSessionsPanel';
import { DispatchCard } from './components/DispatchCard';
import { IntegrationsSection } from './components/IntegrationsSection';
import { JobsBoard } from './components/JobsBoard';
import { MultimodalCard } from './components/MultimodalCard';
import { PersistentSessionsCard } from './components/PersistentSessionsCard';
import { RuntimeHubCard } from './components/RuntimeHubCard';
import { SectionHeader } from './components/SettingsPrimitives';
import { COPY } from './copy';
import { useCrewConfig } from './hooks/useCrewConfig';
import {
  closeOutcomeOf,
  dueProcProbes,
  ghostPidOf,
  reconcileGhosts,
  type GhostEntry,
} from './jobs-view';
import { API, readGhosts, S, useCollapseSection, writeGhosts } from './styles';
import {
  patchForModelChange,
  patchForProviderChange,
  resolveEffectiveBinding,
  type ProbeResult,
  type ProviderCatalogEntry,
  type TierName,
  type TierProbeState,
} from './tier-binding-view';
import {
  errorMessage,
  type CrewConfig,
  type CustomTierConfig,
  type DshClientContext,
  type InstallStatus,
  type JobRecord,
  type PersistentSession,
} from './types';

export const inject = ['slots', 'locale'];

function WorkersPanel({ ctx }: { ctx: DshClientContext }) {
  const locale = useSyncExternalStore(
    (notify: () => void) => ctx.on('locale/change', notify),
    () => ctx.locale.getLocale().active,
    () => ctx.locale.getLocale().active,
  );
  const copy = COPY[locale === 'zh' ? 'zh' : 'en'];

  const [jobs, setJobs] = useState<JobRecord[]>([]); // live snapshot from /jobs
  const [ghosts, setGhosts] = useState<Record<string, GhostEntry>>(() => readGhosts());

  // WPC14: proc-alive probe results for pid-carrying ghost tombstones, keyed
  // by job id. alive: null = probe failed / hub unreachable - it must never
  // render as a dead process, so only an affirmative probe shows the badge.
  const [procProbe, setProcProbe] = useState<Record<string, { at: number; alive: boolean | null }>>({});
  const procProbeAt = useRef<Record<string, number>>({}); // throttle: last attempt per ghost id
  const [killing, setKilling] = useState<Record<string, boolean>>({});

  // Opt-in persistent sessions (Batch 4): the hub's live session pool
  // (GET /sessions) rides the existing 3s jobs tick instead of a second timer.
  const [sessions, setSessions] = useState<PersistentSession[]>([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  // Close failures live apart from sessionsError: the 3s poll clears that one on
  // every OK snapshot, which would silently erase a refused close.
  const [sessionCloseError, setSessionCloseError] = useState('');
  const sessionsSeqRef = useRef(0); // monotonic guard against out-of-order GETs
  const [closingSessions, setClosingSessions] = useState<Record<string, boolean>>({});

  const [jobsLoaded, setJobsLoaded] = useState(false); // first OK snapshot arrived
  const [status, setStatus] = useState<InstallStatus | null>(null);
  const [presetRoster, setPresetRoster] = useState<{ defaultId?: string; presets: Array<{ id: string; name?: string; trust?: string }> }>({ presets: [] });
  // Labels are built at render, not at fetch, so they follow a locale switch.
  // A shipped preset's file carries its Chinese name only; the host localizes
  // it by id, and only for trust "system" so a user preset that happens to
  // reuse an id keeps its own name. Same rule here (#11).
  const presetOptions = useMemo(() => [
    { value: 'default', label: copy.presetDefault(presetRoster.defaultId) },
    ...presetRoster.presets.map((x) => ({
      value: x.id,
      label: (x.trust === 'system' && copy.builtInPresetNames[x.id]) || x.name || x.id,
    })),
  ], [presetRoster, copy]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [providerCatalog, setProviderCatalog] = useState<ProviderCatalogEntry[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [providersError, setProvidersError] = useState('');
  const providersSeqRef = useRef(0);
  const providersAbortRef = useRef<AbortController | null>(null);
  const [tierModelInput, setTierModelInput] = useState<{ id: number; tier: TierName; value: string } | null>(null);
  const tierModelEditIdRef = useRef(0);
  const cancelledEditIdRef = useRef<number | null>(null);
  const [tierProbe, setTierProbe] = useState<Record<string, TierProbeState>>({});
  const tierProbeSeq = useRef<Record<string, number>>({});
  const tierProbeAbortRef = useRef<Record<string, AbortController | null>>({});

  const [integrationsCollapsed, toggleIntegrations] = useCollapseSection('integrations');
  const [globalConfigCollapsed, toggleGlobalConfig] = useCollapseSection('global-config');
  const [agyAllowSafe, setAgyAllowSafe] = useState(true);
  const [agyAllowDispatch, setAgyAllowDispatch] = useState(false);
  const agyPermInitRef = useRef(false);
  const [agyCopyState, setAgyCopyState] = useState<string | null>(null);
  const agyCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Deliberately no default dispatch-target select here: CLI backends stay
  // opt-in per call via the worker argument. Re-adding a default would
  // silently re-route every unqualified dispatch to a CLI backend.

  /**
   * The panel is served from disk on every load, but the hub's routes are
   * registered at instance boot — after an upgrade the new UI can call a route
   * the running instance does not have yet, which answers 404/405 with an empty
   * body. Report that as "restart DSH" instead of a JSON parse error.
   */
  const readJson = useCallback(async <T,>(res: Response, path: string): Promise<T> => {
    const text = await res.text();
    if (text === '') {
      throw new Error(res.status === 404 || res.status === 405
        ? `${copy.staleHub}（${path} → HTTP ${res.status}）`
        : copy.emptyResponse(path, res.status));
    }
    try { return JSON.parse(text) as T; } catch { throw new Error(copy.badJson(path, text.slice(0, 160))); }
  }, [copy]);

  /** Every request carries the active locale: the panel is the authority on it
   * (DSH's setting may be unset), and the hub localizes its own strings from it. */
  const withLang = useCallback(
    (path: string) => `${API}${path}${path.includes('?') ? '&' : '?'}lang=${locale === 'zh' ? 'zh' : 'en'}`,
    [locale],
  );
  const get = useCallback(async <T,>(path: string, signal?: AbortSignal): Promise<T> => readJson<T>(await fetch(withLang(path), {
    cache: 'no-store',
    credentials: 'same-origin',
    ...(signal ? { signal } : {}),
  }), path), [readJson, withLang]);
  const post = useCallback(async <T,>(path: string, body: object, signal?: AbortSignal): Promise<T> => readJson<T>(await fetch(withLang(path), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, lang: locale === 'zh' ? 'zh' : 'en' }),
    credentials: 'same-origin',
    ...(signal ? { signal } : {}),
  }), path), [readJson, withLang, locale]);

  const cfg = useCrewConfig({ copy, post, setNotice });
  const { config, setConfig, setHubUrl, configSaveChainRef, applyPatch } = cfg;

  // Orphan-ghost lifecycle (WPC10): every OK /jobs snapshot reconciles with
  // the persistent ghost registry, so a running job that disappears without
  // reaching a terminal state is rendered as orphaned instead of vanishing.
  useEffect(() => { writeGhosts(ghosts); }, [ghosts]);
  const mergeJobs = useCallback((fresh: JobRecord[]) => {
    setJobs(fresh);
    setJobsLoaded(true);
    setGhosts((g) => reconcileGhosts(fresh, g, Date.now()));
  }, []);
  const dismissGhost = useCallback((id: string) => {
    setGhosts((g) => { const n = { ...g }; delete n[id]; return n; });
  }, []);
  const probeOne = useCallback(async (id: string, pid: number) => {
    let alive: boolean | null = null;
    try {
      const res = await fetch(withLang(`/proc-alive?pid=${pid}`), { cache: 'no-store', credentials: 'same-origin' });
      const body = await res.json().catch(() => null) as { ok?: boolean; alive?: boolean } | null;
      alive = res.ok && body?.ok !== false && typeof body?.alive === 'boolean' ? body.alive : null;
    } catch { alive = null; } // hub unreachable / restarting: hide the badge
    setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive } }));
  }, [withLang]);

  // Batch probe of pid-carrying ghost tombstones, throttled per ghost id
  // (dueProcProbes) so the 3s refresh loop never turns into a probe storm.
  useEffect(() => {
    const run = () => {
      const targets = dueProcProbes(ghosts, procProbeAt.current, Date.now());
      for (const t of targets) procProbeAt.current[t.id] = Date.now();
      if (targets.length > 0) void Promise.all(targets.map((t) => probeOne(t.id, t.pid)));
    };
    run();
    const timer = setInterval(run, 5000);
    return () => clearInterval(timer);
  }, [ghosts, probeOne]);

  const killGhostProc = useCallback(async (id: string) => {
    const g = ghosts[id];
    const p = g?.job ? ghostPidOf(g.job) : null;
    if (!p) return;
    setKilling((s) => ({ ...s, [id]: true }));
    try {
      const res = await fetch(withLang('/proc-kill'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pid: p.pid, ...(p.pgid === null ? {} : { pgid: p.pgid }), lang: locale === 'zh' ? 'zh' : 'en' }),
        credentials: 'same-origin',
      });
      const body = await res.json().catch(() => null) as { ok?: boolean; signal?: string; alreadyGone?: boolean; error?: string } | null;
      if (res.ok && body?.ok !== false && typeof body?.signal === 'string') {
        setNotice(body.alreadyGone ? copy.procKillAlreadyGone : copy.procKillDone);
        // Server confirmed the kill: drop the badge immediately, then re-probe
        // so the row shows the real state (refusal paths keep the badge).
        setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive: false } }));
        void probeOne(id, p.pid);
      } else {
        setNotice(String(body?.error ?? `HTTP ${res.status}`));
        setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive: true } }));
      }
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setKilling((s) => ({ ...s, [id]: false }));
    }
  }, [ghosts, withLang, probeOne, copy, locale]);

  const refreshAll = useCallback(async () => {
    try {
      const [j, s, c, pr] = await Promise.all([
        get<{ ok?: boolean; jobs?: JobRecord[] }>('/jobs'),
        get<{ ok?: boolean; status?: InstallStatus }>('/install/status'),
        get<{ ok?: boolean; config?: CrewConfig; hubUrl?: string }>('/config'),
        get<{ ok?: boolean; defaultId?: string; presets?: Array<{ id: string; name?: string; trust?: string }> }>('/presets'),
      ]);
      if (j.ok) mergeJobs(j.jobs ?? []);
      if (s.ok && s.status) {
        setStatus(s.status);
        if (!agyPermInitRef.current && s.status.agy) {
          agyPermInitRef.current = true;
          const init = agyInitialPermissionSelection(s.status.agy);
          setAgyAllowSafe(init.allowSafe);
          setAgyAllowDispatch(init.allowDispatch);
        }
      }
      if (c.ok) {
        const loadedConfig = c.config;
        if (loadedConfig) setConfig((prev) => prev ?? loadedConfig);
        // Hub GET /config returns { ok, config, hubUrl }; use it instead of
        // the browser origin so DSH Desktop never shows dsh-app://app.
        setHubUrl(typeof c.hubUrl === 'string' && c.hubUrl.trim() !== '' ? c.hubUrl.trim() : null);
      }
      if (pr.ok) setPresetRoster({ defaultId: pr.defaultId, presets: pr.presets ?? [] });
    } catch { /* instance restarting */ }
  }, [get, mergeJobs, setConfig, setHubUrl]);

  /**
   * Persistent-session pool (Batch 4). Never throws: an instance running an
   * older build (no /sessions route yet), a hub that is restarting or an
   * offline hub all just surface as an inline error and leave the list as is.
   */
  const refreshSessions = useCallback(async () => {
    const seq = ++sessionsSeqRef.current;
    try {
      const r = await get<{ ok?: boolean; sessions?: PersistentSession[]; error?: string }>('/sessions');
      if (sessionsSeqRef.current !== seq) return; // a newer request already won
      if (r?.ok) {
        setSessions(Array.isArray(r.sessions) ? r.sessions : []);
        setSessionsError('');
      } else {
        setSessionsError(String(r?.error ?? 'unknown error'));
      }
    } catch (e) {
      if (sessionsSeqRef.current !== seq) return;
      setSessionsError(errorMessage(e));
    } finally {
      if (sessionsSeqRef.current === seq) setSessionsLoaded(true);
    }
  }, [get]);

  /**
   * POST /sessions/:id/close — the hub requires a JSON content-type (415
   * otherwise). Refusals stay in sessionCloseError until dismissed or retried.
   */
  const closeSession = useCallback(async (sessionId: string) => {
    if (!window.confirm(copy.sessionCloseConfirm(sessionId))) return;
    setSessionCloseError('');
    setClosingSessions((s) => ({ ...s, [sessionId]: true }));
    const fail = (msg: string) => setSessionCloseError(copy.sessionCloseFailed(msg));
    try {
      const r = await post<{ ok?: boolean; closed?: boolean; error?: string }>(`/sessions/${encodeURIComponent(sessionId)}/close`, { reason: 'panel-close' });
      const outcome = closeOutcomeOf(r, 'unknown error');
      if (outcome.closed) {
        setNotice(copy.sessionCloseDone(sessionId));
        setTimeout(() => setNotice(''), 1800);
        await refreshSessions();
      } else {
        fail(outcome.error);
      }
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      setClosingSessions((s) => ({ ...s, [sessionId]: false }));
    }
  }, [post, refreshSessions, copy]);

  const refreshProviders = useCallback(async () => {
    const seq = ++providersSeqRef.current;
    providersAbortRef.current?.abort();
    const controller = new AbortController();
    providersAbortRef.current = controller;
    setProvidersLoading(true);
    setProvidersError('');
    try {
      const r = await get<{ ok?: boolean; providers?: ProviderCatalogEntry[]; error?: string }>('/providers', controller.signal);
      if (providersSeqRef.current !== seq) return;
      if (r.ok) {
        setProviderCatalog(Array.isArray(r.providers) ? r.providers : []);
      } else {
        setProvidersError(String(r.error ?? 'unknown error'));
      }
    } catch (e) {
      if (providersSeqRef.current !== seq) return;
      setProvidersError(errorMessage(e));
    } finally {
      if (providersAbortRef.current === controller) {
        providersAbortRef.current = null;
      }
      if (providersSeqRef.current === seq) {
        setProvidersLoading(false);
      }
    }
  }, [get]);

  useEffect(() => {
    void refreshAll();
    void refreshProviders();
    void refreshSessions();
    // One shared tick: the jobs feed and the persistent-session pool refresh
    // together, so the panel never runs two independent polling timers.
    const timer = setInterval(() => {
      void get<{ ok?: boolean; jobs?: JobRecord[] }>('/jobs').then((j) => { if (j.ok) mergeJobs(j.jobs ?? []); }).catch(() => {});
      void refreshSessions();
    }, 3000);
    return () => {
      clearInterval(timer);
    };
  }, [refreshAll, refreshProviders, refreshSessions, get, mergeJobs]);

  useEffect(() => () => {
    providersSeqRef.current += 1;
    providersAbortRef.current?.abort();
    providersAbortRef.current = null;
    for (const key of Object.keys(tierProbeAbortRef.current)) {
      tierProbeSeq.current[key] = (tierProbeSeq.current[key] ?? 0) + 1;
      tierProbeAbortRef.current[key]?.abort();
      tierProbeAbortRef.current[key] = null;
    }
    if (agyCopyTimerRef.current !== null) clearTimeout(agyCopyTimerRef.current);
  }, []);

  const copyAgyRules = useCallback(async (key: string, value: string) => {
    if (!value) return;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        ok = true;
      }
    } catch {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {}
    }
    if (ok) {
      setAgyCopyState(key);
      if (agyCopyTimerRef.current !== null) clearTimeout(agyCopyTimerRef.current);
      agyCopyTimerRef.current = setTimeout(() => setAgyCopyState(null), 1800);
    } else {
      setNotice(copy.copyFailed);
    }
  }, [copy]);

  const act = useCallback(async (target: string, confirmName?: string, extraBody?: Record<string, unknown>) => {
    if (confirmName && !window.confirm(copy.confirmRestore(confirmName))) return;
    setBusy(true); setNotice(copy.working);
    try {
      const r = await post<{ ok?: boolean; actions?: string[]; error?: string }>('/install', { target, ...(extraBody ?? {}) });
      if (r.ok === false) throw new Error(r.error);
      setNotice((r.actions ?? []).join('；'));
      const s = await get<{ ok?: boolean; status?: InstallStatus }>('/install/status');
      if (s.ok && s.status) {
        setStatus(s.status);
        if (target === 'agy' || target === 'agy-uninstall') {
          const nextSel = agyInitialPermissionSelection(s.status.agy);
          setAgyAllowSafe(nextSel.allowSafe);
          setAgyAllowDispatch(nextSel.allowDispatch);
        }
      }
    } catch (e) { setNotice(errorMessage(e)); } finally { setBusy(false); }
  }, [post, get, copy]);

  const clearTierProbe = useCallback((probeKey: string) => {
    tierProbeSeq.current[probeKey] = (tierProbeSeq.current[probeKey] ?? 0) + 1;
    tierProbeAbortRef.current[probeKey]?.abort();
    delete tierProbeAbortRef.current[probeKey];
    setTierProbe((prev) => {
      if (!(probeKey in prev)) return prev;
      const next = { ...prev };
      delete next[probeKey];
      return next;
    });
  }, []);
  const cancelTierCustomModel = (id?: number) => {
    const targetId = id ?? tierModelInput?.id ?? null;
    if (targetId !== null) cancelledEditIdRef.current = targetId;
    setTierModelInput((cur) => (cur && (targetId === null || cur.id === targetId) ? null : cur));
  };
  const onTierProviderChange = (tier: TierName, nextProvider: string) => {
    if (!config) return;
    if (tierModelInput?.tier === tier) {
      cancelTierCustomModel(tierModelInput.id);
    }
    clearTierProbe(tier);
    const patch = patchForProviderChange(tier, nextProvider, providerCatalog, config);
    setConfig((c) => (c ? { ...c, ...patch } : c));
    void applyPatch(patch);
  };
  const onTierModelChange = (tier: TierName, nextModel: string) => {
    if (!config) return;
    clearTierProbe(tier);
    const patch = patchForModelChange(tier, nextModel);
    setConfig((c) => (c ? { ...c, ...patch } : c));
    void applyPatch(patch);
  };
  const commitTierCustomModel = (expectedId?: number) => {
    if (!tierModelInput) return;
    const { id, tier, value } = tierModelInput;
    if (expectedId !== undefined && id !== expectedId) return;
    if (cancelledEditIdRef.current === id) return;
    cancelledEditIdRef.current = id;
    setTierModelInput((cur) => (cur?.id === id ? null : cur));
    const trimmed = value.trim();
    const currentRaw = typeof config?.[`${tier}_model`] === 'string' ? config[`${tier}_model`].trim() : '';
    if (trimmed !== currentRaw) {
      onTierModelChange(tier, trimmed);
    }
  };
  const probeBinding = useCallback((probeKey: string, binding: { provider: string; model: string }) => {
    const seq = (tierProbeSeq.current[probeKey] ?? 0) + 1;
    tierProbeSeq.current[probeKey] = seq;
    tierProbeAbortRef.current[probeKey]?.abort();
    const controller = new AbortController();
    tierProbeAbortRef.current[probeKey] = controller;
    setTierProbe((prev) => ({
      ...prev,
      [probeKey]: { busy: true, provider: binding.provider, model: binding.model },
    }));
    const superseded = () => tierProbeSeq.current[probeKey] !== seq;

    void (async () => {
      // Wait for every queued save before probing so /worker-probe checks the
      // newly persisted provider/model instead of an older on-disk binding.
      try { await configSaveChainRef.current; } catch { /* keep probing */ }
      if (superseded() || controller.signal.aborted) return;

      const timeoutId = setTimeout(() => controller.abort(), 25_000);
      try {
        const r = await post<{ ok?: boolean; result?: ProbeResult; error?: string }>('/worker-probe', { provider: binding.provider, model: binding.model }, controller.signal);
        if (superseded()) return;
        setTierProbe((prev) => ({
          ...prev,
          [probeKey]: r.ok && r.result
            ? { busy: false, provider: binding.provider, model: binding.model, result: r.result }
            : { busy: false, provider: binding.provider, model: binding.model, error: String(r.error ?? 'probe failed') },
        }));
      } catch (e) {
        if (superseded()) return;
        setTierProbe((prev) => ({
          ...prev,
          [probeKey]: {
            busy: false,
            provider: binding.provider,
            model: binding.model,
            error: controller.signal.aborted ? copy.probeTimeout : errorMessage(e),
          },
        }));
      } finally {
        clearTimeout(timeoutId);
        if (tierProbeAbortRef.current[probeKey] === controller) {
          tierProbeAbortRef.current[probeKey] = null;
        }
      }
    })();
  }, [configSaveChainRef, post, copy.probeTimeout]);
  const runTierProbe = (tier: TierName) => {
    if (!config) return;
    probeBinding(tier, resolveEffectiveBinding(tier, config));
  };
  const runCustomTierProbe = useCallback((rowKey: string, binding: { provider: string; model: string }) => {
    if (!config) return;
    probeBinding(rowKey, binding);
  }, [config, probeBinding]);
  const saveCustomTiers = useCallback(async (
    nextCustomTiers: CustomTierConfig[],
  ): Promise<{ ok: true; config?: CrewConfig } | { ok: false; error: string }> => {
    let result: { ok: true; config?: CrewConfig } | { ok: false; error: string } = { ok: false, error: 'save failed' };
    const run = configSaveChainRef.current.then(async () => {
      const r = await post<{ ok?: boolean; config?: CrewConfig; error?: string }>('/config', { custom_tiers: nextCustomTiers });
      if (r.ok && r.config) {
        setConfig(r.config);
        setNotice(copy.saved);
        setTimeout(() => setNotice(''), 1500);
        result = { ok: true, config: r.config };
      } else {
        result = { ok: false, error: String(r.error ?? 'save failed') };
      }
    }).catch((e) => {
      result = { ok: false, error: errorMessage(e) };
    });
    configSaveChainRef.current = run;
    await run;
    return result;
  }, [configSaveChainRef, post, setConfig, setNotice, copy.saved]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.55 }}>
      <div style={{ fontSize: 19, fontWeight: 600, marginBottom: -2 }}>{copy.title}</div>
      <div style={{ opacity: 0.75 }}>{copy.intro}</div>

      <SectionHeader text={copy.integrations} collapsed={integrationsCollapsed} toggle={toggleIntegrations} copy={copy} />
      {!integrationsCollapsed && (
        <IntegrationsSection
          copy={copy}
          status={status}
          busy={busy}
          act={act}
          agyAllowSafe={agyAllowSafe}
          setAgyAllowSafe={setAgyAllowSafe}
          agyAllowDispatch={agyAllowDispatch}
          setAgyAllowDispatch={setAgyAllowDispatch}
          agyCopyState={agyCopyState}
          copyAgyRules={copyAgyRules}
        />
      )}

      <SectionHeader text={copy.globalConfig} collapsed={globalConfigCollapsed} toggle={toggleGlobalConfig} copy={copy} />
      {!globalConfigCollapsed && (
        <>
          {config && (
            <>
              <div style={S.group}>{copy.groupDispatch}</div>
              <DispatchCard
                copy={copy}
                cfg={cfg}
                presetOptions={presetOptions}
                providerCatalog={providerCatalog}
                providersLoading={providersLoading}
                providersError={providersError}
                refreshProviders={refreshProviders}
                tierModelInput={tierModelInput}
                setTierModelInput={setTierModelInput}
                tierModelEditIdRef={tierModelEditIdRef}
                cancelledEditIdRef={cancelledEditIdRef}
                tierProbe={tierProbe}
                onTierProviderChange={onTierProviderChange}
                onTierModelChange={onTierModelChange}
                commitTierCustomModel={commitTierCustomModel}
                cancelTierCustomModel={cancelTierCustomModel}
                runTierProbe={runTierProbe}
                saveCustomTiers={saveCustomTiers}
                runCustomTierProbe={runCustomTierProbe}
                clearCustomTierProbe={clearTierProbe}
              />

              <div style={S.group}>{copy.groupPersistent}</div>
              <PersistentSessionsCard copy={copy} cfg={cfg} />

              <div style={S.group}>{copy.groupRuntime}</div>
              <RuntimeHubCard copy={copy} cfg={cfg} />

              <div style={S.group}>{copy.groupMultimodal}</div>
              <MultimodalCard
                copy={copy}
                cfg={cfg}
                busy={busy}
                setBusy={setBusy}
                setNotice={setNotice}
                get={get}
                post={post}
              />
            </>
          )}
          <div style={{ fontSize: 11.5, opacity: 0.55, marginTop: 2 }}>{copy.globalHint}</div>
        </>
      )}

      {notice !== '' && <div style={{ fontSize: 12, opacity: 0.8, whiteSpace: 'pre-wrap' }}>{notice}</div>}

      <ActiveSessionsPanel
        copy={copy}
        sessions={sessions}
        sessionsLoaded={sessionsLoaded}
        sessionsError={sessionsError}
        sessionCloseError={sessionCloseError}
        setSessionCloseError={setSessionCloseError}
        closingSessions={closingSessions}
        refreshSessions={refreshSessions}
        closeSession={closeSession}
      />

      <JobsBoard
        copy={copy}
        jobs={jobs}
        jobsLoaded={jobsLoaded}
        ghosts={ghosts}
        procProbe={procProbe}
        killing={killing}
        dismissGhost={dismissGhost}
        killGhostProc={killGhostProc}
      />
    </div>
  );
}

export function apply(ctx: DshClientContext): void {
  let runningCount = 0;
  ctx.slots.inject('settings.section', () => {
    let dispose = register();
    function register() {
      return ctx.slots.register(
        {
          name: 'settings.section',
          id: 'dsh-crew',
          order: 65,
          label: () => {
            const base = COPY[ctx.locale.getLocale().active === 'zh' ? 'zh' : 'en'].label;
            if (runningCount <= 0) return base;
            // String-only slot labels: filled circled digits are the closest
            // thing to a badge the contract allows.
            const CIRCLED = ['❶', '❷', '❸', '❹', '❺', '❻', '❼', '❽', '❾', '❿'];
            return `${base} ${CIRCLED[runningCount - 1] ?? `(${runningCount})`}`;
          },
        },
        () => <WorkersPanel ctx={ctx} />,
      );
    }
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await (await fetch(`${API}/jobs`, { cache: 'no-store', credentials: 'same-origin' })).json() as { ok?: boolean; jobs?: JobRecord[] };
        // WPC10: jobs whose writer process is already gone are orphans, not
        // live work — do not let them inflate the badge.
        const n = r.ok ? (r.jobs ?? []).filter((j) => j.status === 'running' && j.originWriterAlive !== false).length : 0;
        if (n !== runningCount) {
          runningCount = n;
          dispose(); dispose = register(); // slots/changed → nav re-renders the label
        }
      } catch { /* hub restarting */ }
    };
    void poll();
    const timer = setInterval(() => { void poll(); }, 10_000);
    return () => { clearInterval(timer); dispose(); };
  });
}
