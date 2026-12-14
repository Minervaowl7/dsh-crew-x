import type { Copy } from '../copy';
import { abbrevPath, shortSessionId, timeAgo } from '../jobs-view';
import { S } from '../styles';
import type { PersistentSession } from '../types';

export function ActiveSessionsPanel({
  copy,
  sessions,
  sessionsLoaded,
  sessionsError,
  sessionCloseError,
  setSessionCloseError,
  closingSessions,
  refreshSessions,
  closeSession,
}: {
  copy: Copy;
  sessions: PersistentSession[];
  sessionsLoaded: boolean;
  sessionsError: string;
  sessionCloseError: string;
  setSessionCloseError: (msg: string) => void;
  closingSessions: Record<string, boolean>;
  refreshSessions: () => Promise<void>;
  closeSession: (sessionId: string) => Promise<void>;
}) {
  return (
    <>
      <div style={{ ...S.card, padding: '9px 12px', gap: 8 }}>
        <span style={{ fontWeight: 600, fontSize: 13 }}>{copy.sessionsTitle}</span>
        <span style={{ ...S.chip(sessions.length > 0) }}>{sessions.length}</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={{ ...S.btn, padding: '2px 9px', fontSize: 11.5 }} title={copy.sessionsRefresh}
          onClick={() => { void refreshSessions(); }}>↻</button>
      </div>
      {sessionsError !== '' && (
        <div style={{ fontSize: 11.5, color: '#f85149' }}>{copy.sessionsLoadFailed(sessionsError)}</div>
      )}
      {sessionCloseError !== '' && (
        <div role="alert" style={{ fontSize: 11.5, color: '#f85149', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const }}>
          <span>{sessionCloseError}</span>
          <button type="button" style={{ ...S.btn, padding: '1px 8px', fontSize: 11, opacity: 0.75 }}
            title={copy.sessionCloseErrorDismiss}
            onClick={() => setSessionCloseError('')}>{copy.sessionCloseErrorDismiss}</button>
        </div>
      )}
      {sessions.length === 0 ? (
        <div style={{ fontSize: 12, opacity: 0.55 }}>{sessionsLoaded ? copy.sessionsEmpty : copy.working}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed', minWidth: 720 }}>
            <thead>
              <tr>
                {[copy.sessionCol.id, copy.sessionCol.cwd, copy.sessionCol.tier, copy.sessionCol.turns,
                  copy.sessionCol.status, copy.sessionCol.lastActive, copy.sessionCol.actions].map((h, i) => (
                  <th key={i} style={{ ...S.tight, fontSize: 11, opacity: 0.55, fontWeight: 500 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sessions.map((sn) => {
                const sid = String(sn?.session_id ?? '');
                const worktree = sn?.isolation === 'git-worktree';
                const stLabel = copy.sessionStatus[String(sn?.status ?? '')] ?? String(sn?.status ?? '?');
                const turns = Number(sn?.turns);
                const lastActive = timeAgo(sn?.last_active_iso);
                const tierLabel = `${sn?.tier ?? '?'}${sn?.model ? ` / ${sn.model}` : ''}`;
                const tierTitle = [tierLabel, sn?.provider, sn?.preset].filter(Boolean).join(' · ');
                return (
                  <tr key={sid || String(sn?.cwd ?? '')}>
                    <td style={{ ...S.tight, ...S.mono }} title={sid}>{shortSessionId(sid)}</td>
                    <td style={{ ...S.tight, ...S.mono }} title={String(sn?.cwd ?? '')}>{abbrevPath(sn?.cwd)}</td>
                    <td style={{ ...S.tight, ...S.mono, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tierTitle}>
                      {tierLabel}
                    </td>
                    <td style={{ ...S.tight, ...S.mono }}>{Number.isFinite(turns) ? copy.sessionTurns(turns) : '-'}</td>
                    <td style={S.tight}>
                      <span style={{ color: sn?.status === 'running' ? '#4a9eff' : sn?.status === 'closed' ? '#f85149' : '#3fb950', fontSize: 11 }}>
                        ● {stLabel}
                      </span>
                    </td>
                    <td style={{ ...S.tight, ...S.mono }} title={String(sn?.last_active_iso ?? '')}>
                      {lastActive || '-'}
                    </td>
                    <td style={{ ...S.tight, whiteSpace: 'normal' as const }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' as const }}>
                        {worktree && (
                          <span title={copy.sessionWorktreeTip(String(sn?.worktree_path ?? ''), sn?.degraded_from)}
                            style={{ fontSize: 11, padding: '0 7px', borderRadius: 99, border: '1px solid rgba(210,153,34,0.5)', color: '#d29922', whiteSpace: 'nowrap' }}>
                            {copy.sessionWorktreeBadge}
                          </span>
                        )}
                        <button type="button" disabled={!!closingSessions[sid]}
                          title={copy.sessionCloseConfirm(sid)} style={{ ...S.btn, padding: '1px 8px', fontSize: 11.5, opacity: closingSessions[sid] ? 0.5 : 0.9 }}
                          onClick={() => { void closeSession(sid); }}>
                          {closingSessions[sid] ? copy.sessionClosing : copy.sessionClose}
                        </button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
