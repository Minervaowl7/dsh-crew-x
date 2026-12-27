// Browser half of dsh-crew: integrations (install/update/restore),
// global worker configuration, and the live jobs table.
// Talks only to the plugin's own loopback routes via relative API paths.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { agyInitialPermissionSelection } from './agy-permissions-view';
import { extractErrorStatus, isAuthStatus, readJsonResponse } from './client-helpers';
import { ActiveSessionsPanel } from './components/ActiveSessionsPanel';
import type { CustomTiersPayloadBuilder } from './components/CustomTiersSection';
import { DispatchCard } from './components/DispatchCard';
import { IntegrationsSection } from './components/IntegrationsSection';
import { JobsBoard } from './components/JobsBoard';
import { MultimodalCard } from './components/MultimodalCard';
import { PersistentSessionsCard } from './components/PersistentSessionsCard';
import { RuntimeHubCard } from './components/RuntimeHubCard';
import { SectionHeader } from './components/SettingsPrimitives';
import { COPY, type Copy } from './copy';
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
  type DshClientContext,
  type InstallStatus,
  type JobRecord,
  type PersistentSession,
} from './types';

export const inject = ['slots', 'locale'];

interface BadgeBridge {
  onPanelMount: () => () => void;
  reportRunningCount: (n: number) => void;
}

function isBindingInCommittedConfig(
  probeKey: string,
  binding: { provider: string; model: string },
  committed: CrewConfig | null,
): boolean {
  if (!committed) return false;
  if (probeKey === 'flash' || probeKey === 'pro') {
    const eff = resolveEffectiveBinding(probeKey, committed);
    return eff.provider === binding.provider && eff.model === binding.model;
  }
  const targetProvider = binding.provider.trim();
  const targetModel = binding.model.trim();
  return (committed.custom_tiers ?? []).some(
    (t) => t.provider.trim() === targetProvider && t.model.trim() === targetModel,
  );
}

function resolvePresetLabel(
  preset: { id: string; name?: string; trust?: string },
  copy: Copy,
): string {
  const trimmedName = preset.name?.trim() ?? '';
  const localized = Object.hasOwn(copy.builtInPresetNames, preset.id)
    ? copy.builtInPresetNames[preset.id]
    : undefined;
  if (localized) {
    const isSystem = preset.trust === 'system';
    const isUnflaggedBuiltIn = preset.trust == null && (
      !trimmedName
      || trimmedName === preset.id
      || trimmedName === COPY.zh.builtInPresetNames[preset.id]
      || trimmedName === COPY.en.builtInPresetNames[preset.id]
    );
    if (isSystem || isUnflaggedBuiltIn) return localized;
  }
  return trimmedName || preset.id;
}

function WorkersPanel({ ctx, badgeBridge }: { ctx: DshClientContext; badgeBridge?: BadgeBridge }) {
  const locale = useSyncExternalStore(
    (notify: () => void) => ctx.on('locale/change', notify),
    () => ctx.locale.getLocale().active,
    () => ctx.locale.getLocale().active,
  );
  const copy = COPY[locale === 'zh' ? 'zh' : 'en'];

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    const detachBadge = badgeBridge?.onPanelMount();
    return () => {
      mountedRef.current = false;
      detachBadge?.();
    };
  }, [badgeBridge]);

  const [jobs, setJobs] = useState<JobRecord[]>([]); // live snapshot from /jobs
  const [ghosts, setGhosts] = useState<Record<string, GhostEntry>>(() => readGhosts());
  const ghostsRef = useRef<Record<string, GhostEntry>>(ghosts);
  const lastWrittenGhostsRef = useRef<Record<string, GhostEntry>>(ghosts);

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
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  // Close failures live apart from sessionsError: the 3s poll clears that one on
  // every OK snapshot, which would silently erase a refused close.
  const [sessionCloseError, setSessionCloseError] = useState('');
  const sessionsSeqRef = useRef(0); // monotonic guard against out-of-order GETs
  const sessionsAbortRef = useRef<AbortController | null>(null);
  const [closingSessions, setClosingSessions] = useState<Record<string, boolean>>({});

  const [jobsLoaded, setJobsLoaded] = useState(false); // first OK snapshot arrived
  const jobsSeqRef = useRef(0);
  const jobsAbortRef = useRef<AbortController | null>(null);

  const [status, setStatus] = useState<InstallStatus | null>(null);
  const statusRef = useRef<InstallStatus | null>(null);
  const [presetsLoaded, setPresetsLoaded] = useState(false);
  const presetsLoadedRef = useRef(false);
  const [presetRoster, setPresetRoster] = useState<{ defaultId?: string; presets: Array<{ id: string; name?: string; trust?: string }> }>({ presets: [] });
  const [loadAuthError, setLoadAuthError] = useState(false);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const loadErrorMapRef = useRef<Record<string, { message: string; auth: boolean }>>({});

  const syncLoadErrors = useCallback(() => {
    if (!mountedRef.current) return;
    const entries = Object.entries(loadErrorMapRef.current);
    setLoadAuthError(entries.some(([, info]) => info.auth));
    setLoadErrors(entries.map(([name, info]) => `${name} (${info.message})`));
  }, []);

  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => { presetsLoadedRef.current = presetsLoaded; }, [presetsLoaded]);
  useEffect(() => { ghostsRef.current = ghosts; }, [ghosts]);

  // Labels are built at render, not at fetch, so they follow a locale switch.
  // DSH 0.3/0.4 omit `trust` from agentPresets.list(), so localize built-in IDs
  // when trust is "system", or when trust is absent and the name is empty, equals
  // the ID, or matches a shipped built-in name — preserving user custom renames
  // and explicit non-system presets.
  const presetOptions = useMemo(() => [
    { value: 'default', label: copy.presetDefault(presetRoster.defaultId) },
    ...presetRoster.presets.map((x) => ({
      value: x.id,
      label: resolvePresetLabel(x, copy),
    })),
  ], [presetRoster, copy]);

  const [notice, setNoticeRaw] = useState('');
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearNoticeTimer = useCallback(() => {
    if (noticeTimerRef.current !== null) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, []);
  const setNotice = useCallback((msg: string) => {
    clearNoticeTimer();
    setNoticeRaw(msg);
  }, [clearNoticeTimer]);
  const showNotice = useCallback((msg: string, autoClearMs?: number) => {
    clearNoticeTimer();
    setNoticeRaw(msg);
    if (autoClearMs && autoClearMs > 0) {
      noticeTimerRef.current = setTimeout(() => {
        noticeTimerRef.current = null;
        setNoticeRaw('');
      }, autoClearMs);
    }
  }, [clearNoticeTimer]);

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

  /**
   * Security Contract (I-07): ALL browser requests MUST stay on relative
   * `/_dsh/dsh-crew/*` paths with `credentials: 'same-origin'` (never call
   * `hubUrl` directly). In DSH Desktop 0.3, the `dsh-app://app` protocol bridge
   * (`forwardWebRequest`) strips `Origin`/`Host`/`Cookie` and forwards to the
   * loopback host with the Desktop session cookie, so the hub's loopback guard
   * succeeds without whitelisting `dsh-app://app`.
   */
  const readJson = useCallback(
    async <T,>(res: Response, path: string): Promise<T> => (await readJsonResponse<T>(res, path, copy)).data,
    [copy],
  );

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

  const cfg = useCrewConfig({ copy, post, setNotice, showNotice });
  const {
    config,
    setConfig,
    setCommittedConfig,
    committedConfigRef,
    patchSeqRef,
    fieldSeqRef,
    inFlightSeqsRef,
    failedFieldErrorsRef,
    getFieldSaveError,
    getPendingFieldSeqs,
    getFailedFieldErrorForSeqs,
    rollbackFields,
    setHubUrl,
    configSaveChainRef,
    applyPatch,
  } = cfg;
  const configRef = useRef<CrewConfig | null>(config);
  useEffect(() => { configRef.current = config; }, [config]);

  // Orphan-ghost lifecycle (WPC10): persist only when ghosts actually changed.
  useEffect(() => {
    if (ghosts === lastWrittenGhostsRef.current) return;
    lastWrittenGhostsRef.current = ghosts;
    writeGhosts(ghosts);
  }, [ghosts]);

  const mergeJobs = useCallback((fresh: JobRecord[]) => {
    setJobs(fresh);
    setJobsLoaded(true);
    setGhosts((g) => reconcileGhosts(fresh, g, Date.now()));
    const running = fresh.filter((j) => j.status === 'running' && j.originWriterAlive !== false).length;
    badgeBridge?.reportRunningCount(running);
  }, [badgeBridge]);

  const dismissGhost = useCallback((id: string) => {
    setGhosts((g) => {
      if (!(id in g)) return g;
      const n = { ...g };
      delete n[id];
      return n;
    });
    // L-29: clean up stale probe and throttle entries when dismissing a ghost.
    delete procProbeAt.current[id];
    setProcProbe((s) => {
      if (!(id in s)) return s;
      const n = { ...s };
      delete n[id];
      return n;
    });
    setKilling((s) => {
      if (!(id in s)) return s;
      const n = { ...s };
      delete n[id];
      return n;
    });
  }, []);

  const probeOne = useCallback(async (id: string, pid: number) => {
    let alive: boolean | null = null;
    try {
      const res = await fetch(withLang(`/proc-alive?pid=${pid}`), { cache: 'no-store', credentials: 'same-origin' });
      const body = await res.json().catch(() => null) as { ok?: boolean; alive?: boolean } | null;
      alive = res.ok && body?.ok !== false && typeof body?.alive === 'boolean' ? body.alive : null;
    } catch { alive = null; } // hub unreachable / restarting: hide the badge
    if (!mountedRef.current || !(id in ghostsRef.current)) return;
    setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive } }));
  }, [withLang]);

  // Batch probe of pid-carrying ghost tombstones, throttled per ghost id
  // (dueProcProbes). Reads ghostsRef so the 5s interval is not reset every 3s (M-42).
  useEffect(() => {
    const run = () => {
      const targets = dueProcProbes(ghostsRef.current, procProbeAt.current, Date.now());
      for (const t of targets) procProbeAt.current[t.id] = Date.now();
      if (targets.length > 0) void Promise.all(targets.map((t) => probeOne(t.id, t.pid)));
    };
    run();
    const timer = setInterval(run, 5000);
    return () => clearInterval(timer);
  }, [probeOne]);

  const killGhostProc = useCallback(async (id: string) => {
    const g = ghostsRef.current[id];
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
      const body = await res.json().catch(() => null) as {
        ok?: boolean;
        signal?: string;
        alreadyGone?: boolean;
        code?: string;
        error?: string;
        message?: string;
      } | null;
      if (!mountedRef.current) return;
      const stillTracked = id in ghostsRef.current;
      if (res.ok && body?.ok !== false && typeof body?.signal === 'string') {
        showNotice(body.alreadyGone ? copy.procKillAlreadyGone : copy.procKillDone);
        if (stillTracked) {
          setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive: false } }));
          void probeOne(id, p.pid);
        }
      } else if (res.status === 403 && body?.code === 'no-such-process') {
        // L-29: target already exited before kill verification.
        showNotice(copy.procKillAlreadyGone);
        if (stillTracked) {
          setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive: false } }));
        }
      } else {
        // L-29: on 401/500/other errors, report error instead of falsely asserting alive: true.
        const detail = body?.error ?? body?.message ?? `HTTP ${res.status}`;
        showNotice(String(detail));
        if (stillTracked) {
          setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive: null } }));
        }
      }
    } catch (e) {
      if (!mountedRef.current) return;
      showNotice(errorMessage(e));
      if (id in ghostsRef.current) {
        setProcProbe((s) => ({ ...s, [id]: { at: Date.now(), alive: null } }));
      }
    } finally {
      if (mountedRef.current) {
        setKilling((s) => {
          if (!(id in ghostsRef.current)) {
            if (!(id in s)) return s;
            const n = { ...s };
            delete n[id];
            return n;
          }
          return { ...s, [id]: false };
        });
      }
    }
  }, [withLang, probeOne, copy, locale, showNotice]);

  // M-42: monotonic sequence + AbortController for /jobs polling.
  const pollJobs = useCallback(async () => {
    const seq = ++jobsSeqRef.current;
    jobsAbortRef.current?.abort();
    const controller = new AbortController();
    jobsAbortRef.current = controller;
    try {
      const j = await get<{ ok?: boolean; jobs?: JobRecord[]; error?: string }>('/jobs', controller.signal);
      if (jobsSeqRef.current !== seq || controller.signal.aborted) return { ok: true as const };
      if (j.ok) {
        mergeJobs(j.jobs ?? []);
        if ('/jobs' in loadErrorMapRef.current) {
          delete loadErrorMapRef.current['/jobs'];
          syncLoadErrors();
        }
        return { ok: true as const };
      }
      return { ok: false as const, error: String(j.error ?? 'jobs failed') };
    } catch (e) {
      if (jobsSeqRef.current !== seq || controller.signal.aborted) return { ok: true as const };
      return { ok: false as const, error: errorMessage(e), status: extractErrorStatus(e) };
    } finally {
      if (jobsAbortRef.current === controller) {
        jobsAbortRef.current = null;
      }
    }
  }, [get, mergeJobs, syncLoadErrors]);

  // H-18: independent per-endpoint fetches via Promise.allSettled with explicit
  // error/auth reporting and automatic retry on subsequent polls when null.
  const refreshAll = useCallback(async (onlyMissing = false) => {
    const needStatus = !onlyMissing || statusRef.current === null;
    const needConfig = !onlyMissing || committedConfigRef.current === null;
    const needPresets = !onlyMissing || !presetsLoadedRef.current;

    const tasks: Array<{ name: string; run: Promise<void> }> = [];
    if (!onlyMissing) {
      tasks.push({
        name: '/jobs',
        run: pollJobs().then((r) => {
          if (!r.ok) {
            const err = new Error(r.error);
            if ('status' in r && r.status !== undefined) {
              throw Object.assign(err, { status: r.status });
            }
            throw err;
          }
        }),
      });
    }
    if (needStatus) {
      tasks.push({
        name: '/install/status',
        run: get<{ ok?: boolean; status?: InstallStatus; error?: string }>('/install/status').then((s) => {
          if (s.ok && s.status) {
            setStatus(s.status);
            statusRef.current = s.status;
            if (!agyPermInitRef.current && s.status.agy) {
              agyPermInitRef.current = true;
              const init = agyInitialPermissionSelection(s.status.agy);
              setAgyAllowSafe(init.allowSafe);
              setAgyAllowDispatch(init.allowDispatch);
            }
          } else if (!s.ok) {
            throw new Error(String(s.error ?? 'status failed'));
          }
        }),
      });
    }
    if (needConfig) {
      tasks.push({
        name: '/config',
        run: get<{ ok?: boolean; config?: CrewConfig; hubUrl?: string; error?: string }>('/config').then((c) => {
          if (c.ok) {
            if (c.config && (!committedConfigRef.current || inFlightSeqsRef.current.size === 0)) {
              setCommittedConfig(c.config);
            }
            // Hub GET /config returns { ok, config, hubUrl }; use it instead of
            // the browser origin so DSH Desktop never shows dsh-app://app.
            setHubUrl(typeof c.hubUrl === 'string' && c.hubUrl.trim() !== '' ? c.hubUrl.trim() : null);
          } else {
            throw new Error(String(c.error ?? 'config failed'));
          }
        }),
      });
    }
    if (needPresets) {
      tasks.push({
        name: '/presets',
        run: get<{ ok?: boolean; defaultId?: string; presets?: Array<{ id: string; name?: string; trust?: string }>; error?: string }>('/presets').then((pr) => {
          if (pr.ok) {
            setPresetRoster({ defaultId: pr.defaultId, presets: pr.presets ?? [] });
            setPresetsLoaded(true);
            presetsLoadedRef.current = true;
          } else {
            throw new Error(String(pr.error ?? 'presets failed'));
          }
        }),
      });
    }
    if (tasks.length === 0) return;

    const results = await Promise.allSettled(tasks.map((t) => t.run));
    if (!mountedRef.current) return;
    results.forEach((res, i) => {
      const name = tasks[i].name;
      if (res.status === 'rejected') {
        const st = extractErrorStatus(res.reason);
        loadErrorMapRef.current[name] = {
          message: errorMessage(res.reason),
          auth: isAuthStatus(st),
        };
      } else {
        delete loadErrorMapRef.current[name];
      }
    });
    syncLoadErrors();
  }, [get, pollJobs, committedConfigRef, inFlightSeqsRef, setCommittedConfig, setHubUrl, syncLoadErrors]);

  /**
   * Persistent-session pool (Batch 4). Never throws: an instance running an
   * older build (no /sessions route yet), a hub that is restarting or an
   * offline hub all just surface as an inline error and leave the list as is.
   */
  const refreshSessions = useCallback(async () => {
    const seq = ++sessionsSeqRef.current;
    sessionsAbortRef.current?.abort();
    const controller = new AbortController();
    sessionsAbortRef.current = controller;
    setSessionsLoading(true);
    try {
      const r = await get<{ ok?: boolean; sessions?: PersistentSession[]; error?: string }>('/sessions', controller.signal);
      if (sessionsSeqRef.current !== seq || controller.signal.aborted) return;
      if (r?.ok) {
        setSessions(Array.isArray(r.sessions) ? r.sessions : []);
        setSessionsError('');
      } else {
        setSessionsError(String(r?.error ?? 'unknown error'));
      }
    } catch (e) {
      if (sessionsSeqRef.current !== seq || controller.signal.aborted) return;
      setSessionsError(errorMessage(e));
    } finally {
      if (sessionsAbortRef.current === controller) {
        sessionsAbortRef.current = null;
      }
      if (sessionsSeqRef.current === seq) {
        setSessionsLoaded(true);
        setSessionsLoading(false);
      }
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
        showNotice(copy.sessionCloseDone(sessionId), 1800);
        await refreshSessions();
      } else {
        fail(outcome.error);
      }
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      setClosingSessions((s) => ({ ...s, [sessionId]: false }));
    }
  }, [post, refreshSessions, copy, showNotice]);

  const refreshProviders = useCallback(async () => {
    const seq = ++providersSeqRef.current;
    providersAbortRef.current?.abort();
    const controller = new AbortController();
    providersAbortRef.current = controller;
    setProvidersLoading(true);
    setProvidersError('');
    try {
      const r = await get<{ ok?: boolean; providers?: ProviderCatalogEntry[]; error?: string }>('/providers', controller.signal);
      if (providersSeqRef.current !== seq || controller.signal.aborted) return;
      if (r.ok) {
        setProviderCatalog(Array.isArray(r.providers) ? r.providers : []);
      } else {
        setProvidersError(String(r.error ?? 'unknown error'));
      }
    } catch (e) {
      if (providersSeqRef.current !== seq || controller.signal.aborted) return;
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
    void refreshAll(false);
    void refreshProviders();
    void refreshSessions();
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void pollJobs();
      void refreshSessions();
      if (committedConfigRef.current === null || statusRef.current === null || !presetsLoadedRef.current) {
        void refreshAll(true);
      }
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        tick();
      }
    };
    // One shared tick: jobs + sessions refresh together, and if config/status/
    // presets failed on initial load (H-18) retry them automatically.
    const timer = setInterval(tick, 3000);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    return () => {
      clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [refreshAll, refreshProviders, refreshSessions, pollJobs, committedConfigRef]);

  useEffect(() => () => {
    jobsSeqRef.current += 1;
    jobsAbortRef.current?.abort();
    jobsAbortRef.current = null;
    sessionsSeqRef.current += 1;
    sessionsAbortRef.current?.abort();
    sessionsAbortRef.current = null;
    providersSeqRef.current += 1;
    providersAbortRef.current?.abort();
    providersAbortRef.current = null;
    for (const key of Object.keys(tierProbeAbortRef.current)) {
      tierProbeSeq.current[key] = (tierProbeSeq.current[key] ?? 0) + 1;
      tierProbeAbortRef.current[key]?.abort();
      tierProbeAbortRef.current[key] = null;
    }
    if (agyCopyTimerRef.current !== null) clearTimeout(agyCopyTimerRef.current);
    clearNoticeTimer();
  }, [clearNoticeTimer]);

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
      agyCopyTimerRef.current = setTimeout(() => {
        agyCopyTimerRef.current = null;
        setAgyCopyState(null);
      }, 1800);
    } else {
      showNotice(copy.copyFailed);
    }
  }, [copy, showNotice]);

  const act = useCallback(async (target: string, confirmName?: string, extraBody?: Record<string, unknown>) => {
    if (confirmName && !window.confirm(copy.confirmRestore(confirmName))) return;
    setBusy(true);
    showNotice(copy.working);
    try {
      const r = await post<{ ok?: boolean; actions?: string[]; error?: string; message?: string }>('/install', { target, ...(extraBody ?? {}) });
      if (r.ok !== true) throw new Error(r.error ?? r.message ?? 'install failed');
      showNotice((r.actions ?? []).join(copy.actionJoiner));
      const s = await get<{ ok?: boolean; status?: InstallStatus }>('/install/status');
      if (s.ok && s.status) {
        setStatus(s.status);
        statusRef.current = s.status;
        if (target === 'agy' || target === 'agy-uninstall') {
          const nextSel = agyInitialPermissionSelection(s.status.agy);
          setAgyAllowSafe(nextSel.allowSafe);
          setAgyAllowDispatch(nextSel.allowDispatch);
        }
      }
    } catch (e) {
      showNotice(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [post, get, copy, showNotice]);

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
  const probeBinding = useCallback((
    probeKey: string,
    binding: { provider: string; model: string },
    bindingKeys: ReadonlyArray<keyof CrewConfig>,
  ) => {
    const seq = (tierProbeSeq.current[probeKey] ?? 0) + 1;
    tierProbeSeq.current[probeKey] = seq;
    tierProbeAbortRef.current[probeKey]?.abort();
    const controller = new AbortController();
    tierProbeAbortRef.current[probeKey] = controller;
    setTierProbe((prev) => ({
      ...prev,
      [probeKey]: { busy: true, provider: binding.provider, model: binding.model },
    }));
    const pendingSeqs = getPendingFieldSeqs(bindingKeys);
    const superseded = () => tierProbeSeq.current[probeKey] !== seq;

    void (async () => {
      // Wait for every queued save before probing so /worker-probe checks the
      // newly persisted provider/model instead of an older on-disk binding.
      try { await configSaveChainRef.current; } catch { /* handled below */ }
      if (superseded() || controller.signal.aborted) return;

      // H-17: abort cleanly if an in-flight save for this binding failed, OR if
      // the requested binding is absent from committedConfig after a prior failure.
      // Never block probing a valid already-committed binding after an unrelated failure.
      const pendingSaveErr = getFailedFieldErrorForSeqs(pendingSeqs);
      const committedMatch = isBindingInCommittedConfig(probeKey, binding, committedConfigRef.current);
      const saveErr = pendingSaveErr ?? (!committedMatch ? getFieldSaveError(bindingKeys) : null);
      if (saveErr) {
        setTierProbe((prev) => ({
          ...prev,
          [probeKey]: {
            busy: false,
            provider: binding.provider,
            model: binding.model,
            error: copy.probeSaveFailed(saveErr),
          },
        }));
        if (tierProbeAbortRef.current[probeKey] === controller) {
          tierProbeAbortRef.current[probeKey] = null;
        }
        return;
      }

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
  }, [configSaveChainRef, committedConfigRef, getPendingFieldSeqs, getFailedFieldErrorForSeqs, getFieldSaveError, post, copy]);

  const runTierProbe = (tier: TierName) => {
    if (!config) return;
    const keys: ReadonlyArray<keyof CrewConfig> = tier === 'flash'
      ? ['flash_provider', 'flash_model']
      : ['pro_provider', 'pro_model'];
    probeBinding(tier, resolveEffectiveBinding(tier, config), keys);
  };
  const runCustomTierProbe = useCallback((rowKey: string, binding: { provider: string; model: string }) => {
    if (!configRef.current) return;
    probeBinding(rowKey, binding, ['custom_tiers']);
  }, [probeBinding]);

  // H-19: build custom_tiers[] inside the serialized save chain from the latest
  // committed server snapshot so concurrent saves/deletes never overwrite each other.
  const saveCustomTiers = useCallback(async (
    buildPayload: CustomTiersPayloadBuilder,
  ): Promise<{ ok: true; config?: CrewConfig } | { ok: false; error: string }> => {
    const seq = ++patchSeqRef.current;
    fieldSeqRef.current.custom_tiers = seq;
    inFlightSeqsRef.current.add(seq);
    let result: { ok: true; config?: CrewConfig } | { ok: false; error: string } = { ok: false, error: 'save failed' };
    const run = configSaveChainRef.current.then(async () => {
      try {
        const latestCommitted = committedConfigRef.current?.custom_tiers ?? [];
        const built = buildPayload(latestCommitted);
        if (!built.ok) {
          if (fieldSeqRef.current.custom_tiers === seq) {
            failedFieldErrorsRef.current.custom_tiers = { seq, error: built.error };
          }
          rollbackFields({ custom_tiers: [] }, seq);
          result = { ok: false, error: built.error };
          return;
        }
        const r = await post<{ ok?: boolean; config?: CrewConfig; error?: string }>('/config', { custom_tiers: built.payload });
        if (r.ok && r.config) {
          if (fieldSeqRef.current.custom_tiers === seq) {
            delete failedFieldErrorsRef.current.custom_tiers;
          }
          setCommittedConfig(r.config, seq);
          showNotice(copy.saved, 1500);
          result = { ok: true, config: r.config };
        } else {
          const msg = String(r.error ?? 'save failed');
          if (fieldSeqRef.current.custom_tiers === seq) {
            failedFieldErrorsRef.current.custom_tiers = { seq, error: msg };
          }
          rollbackFields({ custom_tiers: [] }, seq);
          showNotice(copy.saveFailed(msg));
          result = { ok: false, error: msg };
        }
      } catch (e) {
        const msg = errorMessage(e);
        if (fieldSeqRef.current.custom_tiers === seq) {
          failedFieldErrorsRef.current.custom_tiers = { seq, error: msg };
        }
        rollbackFields({ custom_tiers: [] }, seq);
        showNotice(copy.saveFailed(msg));
        result = { ok: false, error: msg };
      } finally {
        inFlightSeqsRef.current.delete(seq);
      }
    });
    configSaveChainRef.current = run;
    await run;
    return result;
  }, [configSaveChainRef, committedConfigRef, patchSeqRef, fieldSeqRef, inFlightSeqsRef, failedFieldErrorsRef, rollbackFields, post, setCommittedConfig, showNotice, copy]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.55 }}>
      <div style={{ fontSize: 19, fontWeight: 600, marginBottom: -2 }}>{copy.title}</div>
      <div style={{ opacity: 0.75 }}>{copy.intro}</div>

      {(loadAuthError || loadErrors.length > 0) && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap' as const,
            fontSize: 12,
            color: '#f85149',
            padding: '8px 12px',
            borderRadius: 8,
            border: '1px solid rgba(248,81,73,0.45)',
          }}
        >
          <span style={{ flex: 1 }}>
            {loadAuthError ? copy.loadAuthError : copy.loadPartialError(loadErrors.join('; '))}
          </span>
          <button
            type="button"
            style={{ ...S.btn, padding: '2px 10px', fontSize: 11.5 }}
            onClick={() => { void refreshAll(false); void refreshProviders(); void refreshSessions(); }}
          >
            {copy.retryBtn}
          </button>
        </div>
      )}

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
                setNotice={showNotice}
                get={get}
                post={post}
              />
            </>
          )}
          <div style={{ fontSize: 11.5, opacity: 0.55, marginTop: 2 }}>{copy.globalHint}</div>
        </>
      )}

      {notice !== '' && <div style={{ fontSize: 12, opacity: 0.85, whiteSpace: 'pre-wrap' }}>{notice}</div>}

      <ActiveSessionsPanel
        copy={copy}
        sessions={sessions}
        sessionsLoaded={sessionsLoaded}
        sessionsLoading={sessionsLoading}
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
  ctx.slots.inject('settings.section', () => {
    let runningCount = 0;
    let disposed = false;
    let panelMountCount = 0;
    let pendingBadgeSync = false;
    let pollController: AbortController | null = null;

    const flushBadgeRegistration = () => {
      if (disposed || panelMountCount > 0 || !pendingBadgeSync) return;
      pendingBadgeSync = false;
      dispose();
      dispose = register(); // slots/changed → nav re-renders the label safely when panel is not mounted
    };

    const setRunningCount = (n: number) => {
      if (disposed || n === runningCount) return;
      runningCount = n;
      pendingBadgeSync = true;
      // M-43: never dispose()+register() while WorkersPanel is mounted, so a
      // runningCount change can never unmount active forms or unsaved drafts.
      if (panelMountCount === 0) {
        flushBadgeRegistration();
      }
    };

    const badgeBridge: BadgeBridge = {
      onPanelMount: () => {
        panelMountCount += 1;
        return () => {
          panelMountCount = Math.max(0, panelMountCount - 1);
          if (panelMountCount === 0 && pendingBadgeSync && !disposed) {
            queueMicrotask(flushBadgeRegistration);
          }
        };
      },
      reportRunningCount: (n: number) => {
        if (disposed || n === runningCount) return;
        runningCount = n;
        pendingBadgeSync = true;
      },
    };

    const renderPanel = () => <WorkersPanel ctx={ctx} badgeBridge={badgeBridge} />;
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
        renderPanel,
      );
    }
    const poll = async () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      // While the panel is mounted, its own 3s poll keeps runningCount fresh via
      // badgeBridge.reportRunningCount without redundant /jobs requests or re-registration.
      if (panelMountCount > 0) return;
      // M-43: abort any prior in-flight badge poll and guard post-dispose completion
      // so a late response never calls register() and leaks a zombie slot.
      pollController?.abort();
      const controller = new AbortController();
      pollController = controller;
      try {
        const res = await fetch(`${API}/jobs`, {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        });
        if (disposed || controller.signal.aborted || !res.ok) return;
        const r = await res.json() as { ok?: boolean; jobs?: JobRecord[] };
        if (disposed || controller.signal.aborted) return;
        // WPC10: jobs whose writer process is already gone are orphans, not
        // live work — do not let them inflate the badge.
        const n = r.ok ? (r.jobs ?? []).filter((j) => j.status === 'running' && j.originWriterAlive !== false).length : 0;
        setRunningCount(n);
      } catch { /* hub restarting or aborted */ }
      finally {
        if (pollController === controller) pollController = null;
      }
    };
    void poll();
    const timer = setInterval(() => { void poll(); }, 10_000);
    return () => {
      disposed = true;
      pendingBadgeSync = false;
      clearInterval(timer);
      pollController?.abort();
      pollController = null;
      dispose();
    };
  });
}
