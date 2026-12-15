import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Copy } from '../copy';
import {
  displayJobs,
  groupJobs,
  procBadgeOf,
  sessionTagOf,
  statusInfoOf,
  workspaceKey,
  workspaceLocks,
  type GhostEntry,
} from '../jobs-view';
import { elapsed, ktok, S, sourceLabel } from '../styles';
import type { JobRecord } from '../types';
import { WorkspaceGroup } from './WorkspaceGroup';

export function JobsBoard({
  copy,
  jobs,
  jobsLoaded,
  ghosts,
  procProbe,
  killing,
  dismissGhost,
  killGhostProc,
}: {
  copy: Copy;
  jobs: JobRecord[];
  jobsLoaded: boolean;
  ghosts: Record<string, GhostEntry>;
  procProbe: Record<string, { at: number; alive: boolean | null }>;
  killing: Record<string, boolean>;
  dismissGhost: (id: string) => void;
  killGhostProc: (id: string) => Promise<void>;
}) {
  const [hoverTask, setHoverTask] = useState<{ id: string; text: string; right: number; top: number; bottom: number; flip: boolean } | null>(null);

  const rows = jobsLoaded ? displayJobs(jobs, ghosts) : [];
  const groups = groupJobs(rows);
  const locks = workspaceLocks(rows);

  /** One job row: status (with orphan/stall labeling), progress, tokens and a
   * single-line task cell (WPC13). A persistent turn also carries its
   * "↻ <session> #<turn>" badge; one-shot rows are unchanged. */
  const renderJobRow = (job: JobRecord) => {
    const ghostRow = !!ghosts[job.id] && !jobs.some((l) => l?.id === job.id);
    const info = statusInfoOf(job, copy);
    const pb = procBadgeOf(job, procProbe[job.id]);
    const sessionTag = sessionTagOf(job);
    const tierText = `${job.tier ?? ''}/${job.effort ?? ''}`;
    const tierTitle = job.profile ? `${tierText} · profile: ${job.profile} · backend: ${job.backend}` : tierText;
    return (
      <tr key={job.id} style={job.status === 'orphaned' ? { background: 'rgba(240,136,62,0.05)' } : undefined}>
        <td style={{ ...S.tight, ...S.mono }} title={job.origin ? `${job.id} · ${job.origin}` : job.id}>{String(job.id).replace(/-[a-z0-9]+$/, '')}</td>
        <td style={S.tight}><span style={S.chip(job.source === 'claude-code' || job.source === 'codex')}>{sourceLabel(job.source)}</span></td>
        <td style={{ ...S.tight, maxWidth: 72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tierTitle}>{tierText}</td>
        <td style={{ ...S.tight, minWidth: 82 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}
            title={job.currentTool ? `${info.title} · ${job.currentTool}` : info.title}>
            <span style={{ color: info.color, cursor: 'default' }}>●</span>
            <span style={{ fontSize: 11, color: info.color, whiteSpace: 'nowrap' }}>{info.label}</span>
            {ghostRow && (
              <button type="button" title={copy.orphanDismiss} aria-label={copy.orphanDismiss}
                style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12, padding: 0, opacity: 0.55, lineHeight: 1 }}
                onClick={() => dismissGhost(job.id)}>×</button>
            )}
          </div>
        </td>
        <td style={{ ...S.tight, ...S.mono }} title={copy.progressTip(elapsed(job.startedAt, job.endedAt), job.turn, job.step, job.toolCalls ?? '-')}>{elapsed(job.startedAt, job.endedAt)} {job.turn}.{job.step} {job.toolCalls ?? '-'}t</td>
        <td style={{ ...S.tight, ...S.mono }}>{job.tokens ? `${ktok(job.tokens.input)}/${ktok(job.tokens.output)}` : '-'}</td>
        <td
          style={{ ...S.cell, position: 'relative' }}
          onMouseEnter={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setHoverTask({
              id: job.id,
              text: job.task ?? '',
              right: Math.max(8, window.innerWidth - rect.right),
              top: rect.bottom + 4,
              bottom: window.innerHeight - rect.top + 4,
              flip: rect.top < 240,
            });
          }}
          onMouseLeave={() => setHoverTask(null)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            {sessionTag !== '' && (
              <span title={copy.sessionTagTip(job.sessionId ?? '', job.turnIndex)}
                style={{ flexShrink: 0, ...S.mono, fontSize: 11, color: '#4a9eff', whiteSpace: 'nowrap', padding: '0 6px', borderRadius: 99, border: '1px solid rgba(74,158,255,0.5)' }}>
                {sessionTag}
              </span>
            )}
            <div style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.45, fontSize: 12.5 }}>
              {job.task}
              {job.status === 'needs_input' && <div style={{ whiteSpace: 'normal', color: '#d29922', marginTop: 4 }}>{(job.questions ?? []).map((q) => q.question).join(' · ')}</div>}
            </div>
            {pb && (
              <>
                <span title={copy.procAliveBadgeTip(pb.pid)}
                  style={{ flexShrink: 0, fontSize: 11, color: '#f0883e', whiteSpace: 'nowrap', padding: '0 7px', borderRadius: 99, border: '1px solid rgba(240,136,62,0.55)' }}>
                  {copy.procAliveBadge}
                </span>
                <button type="button" disabled={!!killing[job.id]} title={copy.procKillTip(pb.pid)}
                  style={{ flexShrink: 0, fontSize: 11, padding: '0 8px', borderRadius: 99, border: '1px solid rgba(240,136,62,0.65)', background: 'transparent', color: '#f0883e', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  onClick={(e) => { e.stopPropagation(); void killGhostProc(job.id); }}>
                  {killing[job.id] ? copy.procKilling : copy.procKill}
                </button>
              </>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <>
      <div style={S.section}>{copy.jobs}</div>
      {!jobsLoaded || groups.length === 0 ? (
        <div style={{ opacity: 0.55 }}>{copy.empty}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed', minWidth: 800 }}>
            <colgroup>
              <col style={{ width: 64 }} /><col style={{ width: 58 }} /><col style={{ width: 72 }} />
              <col style={{ width: 84 }} /><col style={{ width: 100 }} /><col style={{ width: 84 }} />
              <col style={{ width: 338 }} />
            </colgroup>
            <thead>
              <tr>
                {[copy.col.id, copy.col.source, copy.col.tier, copy.col.status, copy.col.progress, copy.col.tokens, copy.col.task].map((h) => (
                  <th key={h} style={{ ...S.tight, fontSize: 11, opacity: 0.55, fontWeight: 500 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <WorkspaceGroup key={workspaceKey(group.cwd)} group={group} locks={locks} copy={copy} renderRow={renderJobRow} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hoverTask && createPortal(
        <div style={{
          position: 'fixed', right: hoverTask.right, zIndex: 9999,
          ...(hoverTask.flip ? { top: hoverTask.top } : { bottom: hoverTask.bottom }),
          minWidth: 260, maxWidth: 420, maxHeight: 180, overflowY: 'auto',
          padding: '8px 12px', borderRadius: 8,
          border: '1px solid rgba(128,128,128,0.35)',
          background: 'Canvas', color: 'CanvasText',
          boxShadow: '0 8px 28px rgba(0,0,0,0.22)',
          whiteSpace: 'pre-wrap', fontSize: 12, lineHeight: 1.5,
        }}>{hoverTask.text}</div>,
        document.body,
      )}
    </>
  );
}
