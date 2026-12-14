import type { Copy } from '../copy';
import { IDLE_MINUTES_MAX, IDLE_MINUTES_MIN, type CrewConfigState } from '../hooks/useCrewConfig';
import { S } from '../styles';
import { CardBlock } from './SettingsPrimitives';

export function PersistentSessionsCard({ copy, cfg }: { copy: Copy; cfg: CrewConfigState }) {
  const {
    config,
    field,
    idleMinutesDraft,
    setIdleMinutesDraft,
    idleMinutesError,
    setIdleMinutesError,
    idleMinutesSaved,
    commitIdleMinutes,
  } = cfg;
  if (!config) return null;

  return (
    <CardBlock
      text={copy.cardPersistent}
      gridded={false}
      fields={(
        <>
          <label style={{ ...S.field, flexDirection: 'row' as const, alignItems: 'center', gap: 6 }} title={copy.persistentSessionsHint}>
            <input type="checkbox" checked={!!config.persistent_sessions}
              onChange={(e) => field('persistent_sessions', e.target.checked)} />
            <span style={{ fontSize: 12.5 }}>{copy.persistentSessions}</span>
          </label>
          <label style={{ ...S.field, flexDirection: 'row' as const, alignItems: 'center', gap: 6 }} title={copy.persistentIdleEnabledHint}>
            <input type="checkbox" checked={config.persistent_session_idle_timeout_enabled !== false}
              onChange={(e) => field('persistent_session_idle_timeout_enabled', e.target.checked)} />
            <span style={{ fontSize: 12.5 }}>{copy.persistentIdleEnabled}</span>
          </label>
          <label style={S.field} title={copy.persistentIdleMinutesHint}>
            <span style={S.fieldLabel}>{copy.persistentIdleMinutes}</span>
            <input
              style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
              type="number"
              min={IDLE_MINUTES_MIN}
              max={IDLE_MINUTES_MAX}
              step={1}
              value={idleMinutesDraft ?? String(idleMinutesSaved)}
              onChange={(e) => { setIdleMinutesDraft(e.target.value); setIdleMinutesError(''); }}
              onBlur={commitIdleMinutes}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                if (e.key === 'Escape') { e.preventDefault(); setIdleMinutesDraft(null); setIdleMinutesError(''); }
              }}
            />
            {idleMinutesError !== '' && (
              <span style={{ fontSize: 11.5, color: '#f85149' }}>{idleMinutesError}</span>
            )}
          </label>
        </>
      )}
    />
  );
}
