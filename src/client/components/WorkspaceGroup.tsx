import type { ReactNode } from 'react';
import type { Copy } from '../copy';
import {
  abbrevPath,
  basenameOf,
  groupJobsBySession,
  lockBadgeOf,
  workspaceKey,
} from '../jobs-view';
import { S, useCollapseSection, useWorkspaceCollapse } from '../styles';
import type { JobRecord, WorkspaceLockHolder } from '../types';

/**
 * Re-order one slice of a workspace group so the turns of a persistent session
 * sit together (lowest turn index first) while every non-persistent row keeps
 * exactly its current position. `groupJobs` (and its per-status ordering) stays
 * untouched: `groupJobsBySession` only anchors each session block to the
 * position of its first turn and never re-sorts loose rows, so a board without
 * persistent turns is byte-for-byte the previous rendering.
 */
function sessionContiguous(list: JobRecord[]): JobRecord[] {
  return groupJobsBySession(list).order.flatMap((e) => (e.kind === 'loose' ? [e.job] : e.session.turns));
}

/**
 * One workspace group on the jobs board (WPC13): a header row — directory
 * basename (bold), abbreviated full path, job count and an optional lock
 * badge (🔒 backend · 7m42s) whose tooltip carries the old held-workspaces
 * explanation — followed by that workspace's rows, with settled jobs tucked
 * behind a per-group "Finished (n)" fold. Group and fold collapse states are
 * remembered per workspace in localStorage.
 *
 * Batch 4: turns of one persistent session are pulled next to each other and a
 * sub-header (↻ <short id> · N turns) is emitted above the block. Session ids
 * are the React keys of those sub-headers, never the row index, so a re-poll
 * that only refreshes fields cannot remount a block.
 */
export function WorkspaceGroup({ group, locks, copy, renderRow }: {
  group: { cwd: string | null; jobs: JobRecord[] };
  locks: Array<{ cwd: string; holder: WorkspaceLockHolder }>;
  copy: Copy;
  renderRow: (job: JobRecord) => ReactNode;
}) {
  const wsKey = workspaceKey(group.cwd);
  const [collapsed, toggle] = useWorkspaceCollapse(wsKey);
  // Settled rows start folded away; the choice is remembered per workspace.
  const [finishedCollapsed, toggleFinished] = useCollapseSection(`finished-jobs.${wsKey}`, true);
  const active = sessionContiguous(group.jobs.filter((j) => j.status === 'running' || j.status === 'orphaned' || j.status === 'needs_input'));
  const finished = sessionContiguous(group.jobs.filter((j) => j.status !== 'running' && j.status !== 'orphaned' && j.status !== 'needs_input'));

  /** Rows for one slice, with a sub-header above each persistent session block. */
  const renderSlice = (list: JobRecord[]) => {
    const bySession = groupJobsBySession(list);
    const sessionById = new Map(bySession.sessions.map((s) => [s.sessionId, s]));
    const emitted = new Set<string>();
    return list.flatMap((job) => {
      // Same predicate groupJobsBySession uses, so the sub-header and the block
      // it annotates can never disagree about what counts as a session row.
      const sid = job?.persistent === true && job?.sessionId != null && job?.sessionId !== ''
        ? String(job.sessionId)
        : '';
      if (sid === '') return [renderRow(job)];
      const block = sessionById.get(sid);
      if (!block || emitted.has(sid)) return [];
      emitted.add(sid);
      return [
        <tr key={`session-head:${sid}`}>
          <td colSpan={7} style={{ ...S.tight, fontSize: 11.5, padding: '5px 10px 5px 0', color: '#4a9eff' }}
            title={sid}>
            <span style={{ ...S.mono, whiteSpace: 'nowrap' }}>
              ↻ {block.short} · {copy.sessionGroupTurns(block.turns.length)}
            </span>
            {block.active && <span style={{ marginLeft: 8, color: '#d29922' }}>{copy.statusRunning}</span>}
          </td>
        </tr>,
        ...block.turns.map(renderRow),
      ];
    });
  };

  const badge = lockBadgeOf(locks, group.cwd, copy);
  return (
    <>
      <tr>
        <td
          colSpan={7}
          role="button"
          tabIndex={0}
          aria-expanded={!collapsed}
          title={collapsed ? copy.expand : copy.collapse}
          onClick={toggle}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
          style={{ ...S.tight, cursor: 'pointer', userSelect: 'none' as const, padding: '7px 10px 7px 0' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span aria-hidden="true" style={{ fontSize: 11, width: 12, flexShrink: 0, textAlign: 'center' as const, opacity: 0.85 }}>{collapsed ? '▸' : '▾'}</span>
            <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{group.cwd === null ? copy.noCwdGroup : basenameOf(group.cwd)}</span>
            {group.cwd !== null && (
              <span title={group.cwd} style={{ ...S.mono, fontSize: 11, opacity: 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 1 }}>{abbrevPath(group.cwd)}</span>
            )}
            <span style={{ fontSize: 11, opacity: 0.65 }}>（{group.jobs.length}）</span>
            {group.jobs.some((j) => j.status === 'needs_input') && <span style={{ color: '#d29922', fontSize: 11 }}>{copy.statusNeedsInput}</span>}
            <span style={{ flex: 1 }} />
            {badge && (
              <span
                title={badge.title}
                onClick={(e) => e.stopPropagation()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, padding: '1px 8px', borderRadius: 99, border: '1px solid rgba(210,153,34,0.5)', color: '#d29922', whiteSpace: 'nowrap', cursor: 'default' }}
              >
                {badge.text}
              </span>
            )}
          </div>
        </td>
      </tr>
      {!collapsed && (
        <>
          {renderSlice(active)}
          {finished.length > 0 && (
            <tr>
              <td
                colSpan={7}
                role="button"
                tabIndex={0}
                aria-expanded={!finishedCollapsed}
                title={finishedCollapsed ? copy.expand : copy.collapse}
                onClick={toggleFinished}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFinished(); } }}
                style={{ ...S.tight, fontSize: 11.5, opacity: 0.75, cursor: 'pointer', padding: '7px 10px 7px 0', userSelect: 'none' as const }}
              >
                <span aria-hidden="true" style={{ fontSize: 11, width: 12, display: 'inline-block', textAlign: 'center' as const }}>{finishedCollapsed ? '▸' : '▾'}</span>
                {copy.finishedJobs}（{finished.length}）
              </td>
            </tr>
          )}
          {finished.length > 0 && !finishedCollapsed && renderSlice(finished)}
        </>
      )}
    </>
  );
}
