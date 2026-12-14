// Shared inline style tokens, localStorage collapse/ghost persistence helpers,
// and small formatting helpers for the DSH Crew X panel.

import { useCallback, useState } from 'react';
import type { GhostEntry } from './jobs-view';

export const API = '/_dsh/dsh-crew';
export const DEFAULT_HUB_URL = 'http://127.0.0.1:3080';

export const S = {
  // Margins are tuned against the page container's 8px flex gap: the gap alone
  // sits below each heading, the margin only adds separation above it.
  section: { margin: '8px 0 -2px', fontSize: 13, fontWeight: 600 as const, opacity: 0.9 },
  // Small muted group label, matching the host's Agent-preset page (内置 / 自定义).
  group: { margin: '4px 0 -3px', fontSize: 12, opacity: 0.55 },
  // Card with a title + description header above its fields.
  block: { border: '1px solid rgba(128,128,128,0.22)', borderRadius: 10, padding: '11px 14px 13px', display: 'flex', flexDirection: 'column' as const, gap: 10 },
  blockGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px 14px', alignItems: 'end' as const },
  settingTitle: { fontWeight: 600 as const, fontSize: 13 },
  settingDesc: { fontSize: 11.5, opacity: 0.6, marginTop: 2, lineHeight: 1.5 },
  card: { border: '1px solid rgba(128,128,128,0.22)', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const },
  grid: {
    border: '1px solid rgba(128,128,128,0.22)', borderRadius: 8, padding: '12px 14px',
    display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px 14px', alignItems: 'end' as const,
  },
  btn: { padding: '4px 12px', borderRadius: 6, border: '1px solid rgba(128,128,128,0.35)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12.5 },
  chip: (on: boolean) => ({ fontSize: 11.5, padding: '1px 8px', borderRadius: 99, border: '1px solid', borderColor: on ? 'rgba(63,185,80,0.5)' : 'rgba(128,128,128,0.35)', color: on ? '#3fb950' : 'inherit', opacity: on ? 1 : 0.55 }),
  field: { display: 'flex', flexDirection: 'column' as const, gap: 3 },
  fieldLabel: { fontSize: 11, opacity: 0.6 },
  input: { padding: '3px 8px', borderRadius: 5, border: '1px solid rgba(128,128,128,0.35)', background: 'transparent', color: 'inherit', fontSize: 12.5 },
  cell: { padding: '5px 10px 5px 0', borderBottom: '1px solid rgba(128,128,128,0.16)', textAlign: 'left' as const, verticalAlign: 'top' as const },
  tight: {
    padding: '5px 8px 5px 0', borderBottom: '1px solid rgba(128,128,128,0.16)', textAlign: 'left' as const,
    verticalAlign: 'top' as const, whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis',
  },
  mono: { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, fontVariantNumeric: 'tabular-nums' as const },
  hintBox: { fontSize: 11.5, opacity: 0.72, padding: '7px 10px', borderRadius: 6, border: '1px dashed rgba(128,128,128,0.28)', lineHeight: 1.5 },
};

// ---------------------------------------------------------------------------
// Collapsible-state helpers. Integrations / global config are one-time setup
// (dsh-crew.settings.collapse.<section>); per-workspace job groups and their
// finished-job folds use dsh-crew.jobs.collapse.<workspace-hash> and
// dsh-crew.settings.collapse.finished-jobs.<workspace-hash> (WPC13). When
// localStorage is unavailable (privacy mode, sandboxed iframe, …) we degrade
// to session-only memory. First visit defaults to expanded.
const COLLAPSE_PREFIX = 'dsh-crew.settings.collapse.';
const WS_COLLAPSE_PREFIX = 'dsh-crew.jobs.collapse.';
const collapseSessionMemory: Record<string, boolean> = {};

function readCollapsed(key: string, defaultCollapsed = false): boolean {
  let stored: string | null = null;
  try { stored = window.localStorage.getItem(key); } catch { /* storage unavailable */ }
  if (stored === '1') return true;
  if (stored === '0') return false;
  return collapseSessionMemory[key] ?? defaultCollapsed;
}
function persistCollapsed(key: string, collapsed: boolean): void {
  try { window.localStorage.setItem(key, collapsed ? '1' : '0'); }
  catch { collapseSessionMemory[key] = collapsed; }
}

/** Section open state + toggle, persisted under dsh-crew.settings.collapse.<section>. */
export function useCollapseSection(section: string, defaultCollapsed = false): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsed(COLLAPSE_PREFIX + section, defaultCollapsed));
  const toggle = useCallback(() => {
    const next = !collapsed;
    setCollapsed(next);
    persistCollapsed(COLLAPSE_PREFIX + section, next);
  }, [section, collapsed]);
  return [collapsed, toggle];
}

/** Per-workspace job-group collapse, persisted under dsh-crew.jobs.collapse.<workspaceKey> (WPC13). */
export function useWorkspaceCollapse(wsKey: string): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsed(WS_COLLAPSE_PREFIX + wsKey));
  const toggle = useCallback(() => {
    const next = !collapsed;
    setCollapsed(next);
    persistCollapsed(WS_COLLAPSE_PREFIX + wsKey, next);
  }, [wsKey, collapsed]);
  return [collapsed, toggle];
}

// Orphan ghosts (WPC10): running jobs the panel saw that later vanished from
// an OK /jobs response without reaching a terminal state. Persisted under
// dsh-crew.jobs.ghosts so a page reload does not erase the trace of a job
// that died while nobody was looking (the WPC10 incident). Same try/catch
// degradation as the collapse keys.
const GHOST_STORE_KEY = 'dsh-crew.jobs.ghosts';
const ghostSessionMemory: Record<string, GhostEntry> = {};
export function readGhosts(): Record<string, GhostEntry> {
  try {
    const raw = window.localStorage.getItem(GHOST_STORE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, GhostEntry>)
      : {};
  } catch { return ghostSessionMemory; }
}
export function writeGhosts(ghosts: Record<string, GhostEntry>): void {
  try { window.localStorage.setItem(GHOST_STORE_KEY, JSON.stringify(ghosts)); }
  catch { Object.assign(ghostSessionMemory, ghosts); }
}

export function sourceLabel(source?: string): string {
  if (source === 'claude-code') return 'CC';
  if (source === 'codex') return 'Codex';
  if (source === 'api' || source === undefined) return 'API';
  return source;
}

export function elapsed(startedAt: string | number | undefined, endedAt?: string | number | null): string {
  const s = startedAt !== undefined
    ? Math.max(0, Math.round(((endedAt ? +new Date(endedAt) : Date.now()) - +new Date(startedAt)) / 1000))
    : 0;
  return s >= 60 ? `${Math.floor(s / 60)}m${s % 60}s` : `${s}s`;
}

export function ktok(n: number): string {
  return n >= 1000 ? `${Math.round(n / 100) / 10}k` : `${n}`;
}
