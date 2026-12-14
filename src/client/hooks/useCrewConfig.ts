// Configuration state hook for DSH Crew X: owns the config snapshot, the
// backend-reported active hubUrl, the serialized configSaveChainRef write queue,
// and validated draft state with Escape rollback semantics.

import { useCallback, useRef, useState } from 'react';
import type { Copy } from '../copy';
import type { ClientPostFn, CrewConfig } from '../types';

export const TIMEOUT_MIN = 60;
export const TIMEOUT_MAX = 7200;
export const IDLE_MINUTES_MIN = 1;
export const IDLE_MINUTES_MAX = 1440;
export const HUB_IDLE_MIN = 0;
export const HUB_IDLE_MAX = 86400;
export const HUB_BOOT_MIN = 1;
export const HUB_BOOT_MAX = 120;

export interface UseCrewConfigArgs {
  copy: Copy;
  post: ClientPostFn;
  setNotice: (msg: string) => void;
}

export function useCrewConfig({ copy, post, setNotice }: UseCrewConfigArgs) {
  const [config, setConfig] = useState<CrewConfig | null>(null);
  const [hubUrl, setHubUrl] = useState<string | null>(null);

  // Issue #1: every /config write is tracked here as a serialized tail Promise.
  // A save is fire-and-forget for the UI (the field already shows the new
  // value), but the probe CANNOT start before the write lands: the hub checks
  // the requested provider/model against the config on disk, so a probe that
  // overtakes its own save is refused with 403 MODEL_NOT_ALLOWED while the
  // dropdown visibly says the route is fine.
  const configSaveChainRef = useRef<Promise<void>>(Promise.resolve());

  // Draft-validated fields: null = follow the saved config value. An invalid
  // draft shows an inline error and is never written to disk; Escape reverts it.
  const [timeoutDraft, setTimeoutDraft] = useState<string | null>(null);
  const [timeoutError, setTimeoutError] = useState('');

  const [idleMinutesDraft, setIdleMinutesDraft] = useState<string | null>(null);
  const [idleMinutesError, setIdleMinutesError] = useState('');

  const [hubIdleDraft, setHubIdleDraft] = useState<string | null>(null);
  const [hubIdleError, setHubIdleError] = useState('');

  const [hubProfileDraft, setHubProfileDraft] = useState<string | null>(null);
  const [hubProfileError, setHubProfileError] = useState('');

  const [hubBootDraft, setHubBootDraft] = useState<string | null>(null);
  const [hubBootError, setHubBootError] = useState('');

  const [hubUrlDraft, setHubUrlDraft] = useState<string | null>(null);

  const applyPatch = useCallback((patch: Partial<CrewConfig>) => {
    // Chain every write so saves land in the order the user made them (two
    // quick dropdown changes must not race each other either), and expose the
    // chain's tail so the connectivity probe can wait for it.
    const run = configSaveChainRef.current.then(async () => {
      const r = await post<{ ok?: boolean; config?: CrewConfig }>('/config', patch);
      if (r.ok && r.config) {
        setConfig(r.config);
        setNotice(copy.saved);
        setTimeout(() => setNotice(''), 1500);
      }
    }).catch(() => {});
    configSaveChainRef.current = run;
    return run;
  }, [post, copy, setNotice]);

  /** Selects & checkboxes: apply immediately. */
  const field = useCallback(<K extends keyof CrewConfig>(key: K, value: CrewConfig[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
    void applyPatch({ [key]: value } as Partial<CrewConfig>);
  }, [applyPatch]);

  /** Text/number inputs: track locally, apply on blur. */
  const fieldLocal = useCallback(<K extends keyof CrewConfig>(key: K, value: CrewConfig[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  }, []);

  /** Default per-job timeout (seconds, 60..7200). */
  const timeoutSaved = (() => {
    const n = Number(config?.default_timeout_seconds);
    return Number.isFinite(n) ? n : 1800;
  })();
  const commitTimeout = () => {
    if (timeoutDraft === null) return;
    const raw = timeoutDraft.trim();
    setTimeoutDraft(null);
    if (raw === '') { setTimeoutError(''); return; }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < TIMEOUT_MIN || n > TIMEOUT_MAX) {
      setTimeoutError(copy.timeoutInvalid(TIMEOUT_MIN, TIMEOUT_MAX));
      return;
    }
    setTimeoutError('');
    if (n === timeoutSaved) return;
    setConfig((c) => (c ? { ...c, default_timeout_seconds: n } : c));
    void applyPatch({ default_timeout_seconds: n });
  };

  /** Persistent-session idle timeout (minutes, 1..1440). */
  const idleMinutesSaved = (() => {
    const n = Number(config?.persistent_session_idle_timeout_minutes);
    return Number.isFinite(n) ? n : 30;
  })();
  const commitIdleMinutes = () => {
    if (idleMinutesDraft === null) return;
    const raw = idleMinutesDraft.trim();
    setIdleMinutesDraft(null);
    if (raw === '') { setIdleMinutesError(''); return; } // empty draft = revert
    const n = Number(raw);
    if (!Number.isInteger(n) || n < IDLE_MINUTES_MIN || n > IDLE_MINUTES_MAX) {
      setIdleMinutesError(copy.persistentIdleInvalid(IDLE_MINUTES_MIN, IDLE_MINUTES_MAX));
      return;
    }
    setIdleMinutesError('');
    if (n === idleMinutesSaved) return;
    setConfig((c) => (c ? { ...c, persistent_session_idle_timeout_minutes: n } : c));
    void applyPatch({ persistent_session_idle_timeout_minutes: n });
  };

  /** `hub_idle_shutdown_sec` bounds the hub clamps to (0..86400; 0 disables). */
  const hubIdleSaved = (() => {
    const raw = config?.hub_idle_shutdown_sec;
    if (raw === null || raw === undefined || String(raw).trim() === '') return 300;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 300;
  })();
  const commitHubIdle = () => {
    if (hubIdleDraft === null) return;
    const raw = hubIdleDraft.trim();
    setHubIdleDraft(null);
    if (raw === '') { setHubIdleError(''); return; } // empty draft = revert
    const n = Number(raw);
    if (!Number.isInteger(n) || n < HUB_IDLE_MIN || n > HUB_IDLE_MAX) {
      setHubIdleError(copy.hubIdleInvalid(HUB_IDLE_MIN, HUB_IDLE_MAX));
      return;
    }
    setHubIdleError('');
    if (n === hubIdleSaved) return;
    setConfig((c) => (c ? { ...c, hub_idle_shutdown_sec: n } : c));
    void applyPatch({ hub_idle_shutdown_sec: n });
  };

  /** `hub_boot_timeout_sec` window (the schema's 1..120); refused here when outside it. */
  const hubBootSaved = (() => {
    const raw = config?.hub_boot_timeout_sec;
    if (raw === null || raw === undefined || String(raw).trim() === '') return 25;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 25;
  })();
  const commitHubBoot = () => {
    if (hubBootDraft === null) return;
    const raw = hubBootDraft.trim();
    setHubBootDraft(null);
    if (raw === '') { setHubBootError(''); return; }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < HUB_BOOT_MIN || n > HUB_BOOT_MAX) {
      setHubBootError(copy.hubBootInvalid(HUB_BOOT_MIN, HUB_BOOT_MAX));
      return;
    }
    setHubBootError('');
    if (n === hubBootSaved) return;
    setConfig((c) => (c ? { ...c, hub_boot_timeout_sec: n } : c));
    void applyPatch({ hub_boot_timeout_sec: n });
  };

  /** `hub_profile` is a `dsh --profile <name>` argument: empty is not a legal value. */
  const hubProfileSaved = typeof config?.hub_profile === 'string' && config.hub_profile.trim() !== ''
    ? config.hub_profile
    : 'web';
  const commitHubProfile = () => {
    if (hubProfileDraft === null) return;
    const trimmed = hubProfileDraft.trim();
    setHubProfileDraft(null);
    if (trimmed === '') {
      setHubProfileError(copy.hubProfileEmpty);
      return;
    }
    setHubProfileError('');
    if (trimmed === hubProfileSaved) return;
    setConfig((c) => (c ? { ...c, hub_profile: trimmed } : c));
    void applyPatch({ hub_profile: trimmed });
  };

  /** Optional pinned `hub_url` in the Advanced disclosure section. */
  const hubUrlSaved = typeof config?.hub_url === 'string' ? config.hub_url : '';
  const commitHubUrl = () => {
    if (hubUrlDraft === null) return;
    const trimmed = hubUrlDraft.trim();
    setHubUrlDraft(null);
    if (trimmed === hubUrlSaved.trim()) return;
    setConfig((c) => (c ? { ...c, hub_url: trimmed } : c));
    void applyPatch({ hub_url: trimmed });
  };

  return {
    config,
    setConfig,
    hubUrl,
    setHubUrl,
    configSaveChainRef,
    applyPatch,
    field,
    fieldLocal,
    timeoutDraft,
    setTimeoutDraft,
    timeoutError,
    setTimeoutError,
    timeoutSaved,
    commitTimeout,
    idleMinutesDraft,
    setIdleMinutesDraft,
    idleMinutesError,
    setIdleMinutesError,
    idleMinutesSaved,
    commitIdleMinutes,
    hubIdleDraft,
    setHubIdleDraft,
    hubIdleError,
    setHubIdleError,
    hubIdleSaved,
    commitHubIdle,
    hubProfileDraft,
    setHubProfileDraft,
    hubProfileError,
    setHubProfileError,
    hubProfileSaved,
    commitHubProfile,
    hubBootDraft,
    setHubBootDraft,
    hubBootError,
    setHubBootError,
    hubBootSaved,
    commitHubBoot,
    hubUrlDraft,
    setHubUrlDraft,
    hubUrlSaved,
    commitHubUrl,
  };
}

export type CrewConfigState = ReturnType<typeof useCrewConfig>;
