import { useEffect, useState } from 'react';
import type { Copy } from '../copy';
import {
  HUB_BOOT_MAX,
  HUB_BOOT_MIN,
  HUB_IDLE_MAX,
  HUB_IDLE_MIN,
  type CrewConfigState,
} from '../hooks/useCrewConfig';
import { DEFAULT_HUB_URL, S } from '../styles';
import type { ExecutionMode, HubTarget } from '../types';
import { CustomSelect } from './CustomSelect';
import { CardBlock } from './SettingsPrimitives';

export function RuntimeHubCard({ copy, cfg }: { copy: Copy; cfg: CrewConfigState }) {
  const {
    config,
    hubUrl,
    field,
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
  } = cfg;

  const normalizedHubUrl = hubUrlSaved.trim().replace(/\/+$/, '');
  const hasCustomHubUrl = normalizedHubUrl !== '' && normalizedHubUrl !== DEFAULT_HUB_URL;
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(() => hasCustomHubUrl);

  // Auto-expand the advanced disclosure whenever a non-empty / non-default
  // hub_url is loaded or saved, so pinned addresses never stay hidden.
  useEffect(() => {
    if (hasCustomHubUrl) setAdvancedOpen(true);
  }, [hasCustomHubUrl]);

  if (!config) return null;

  const isStandalone = config.mode === 'standalone';
  const hubTarget: HubTarget = config.hub_target ?? 'auto';
  const hubAutoStart = config.hub_auto_start !== false;
  const managedBootActive = !isStandalone && hubTarget !== 'desktop' && hubAutoStart;

  return (
    <CardBlock
      text={copy.cardRuntimeHub}
      gridded={false}
      fields={(
        <>
          <div style={S.blockGrid}>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.mode}</span>
              <CustomSelect<ExecutionMode>
                value={config.mode}
                onChange={(v) => field('mode', v)}
                options={(['auto', 'hub', 'standalone'] as const).map((m) => ({ value: m, label: copy.modeDesc[m] }))}
              />
            </label>
            {!isStandalone && (
              <label style={S.field} title={copy.hubTargetHint}>
                <span style={S.fieldLabel}>{copy.hubTarget}</span>
                <CustomSelect<HubTarget>
                  value={hubTarget}
                  onChange={(v) => field('hub_target', v)}
                  options={(['auto', 'desktop', 'web'] as const).map((t) => ({ value: t, label: copy.hubTargetDesc[t] }))}
                />
              </label>
            )}
          </div>

          {isStandalone ? (
            <div style={S.hintBox}>{copy.runtimeStandaloneHint}</div>
          ) : (
            <>
              <label
                style={{
                  ...S.field,
                  flexDirection: 'row' as const,
                  alignItems: 'center',
                  gap: 6,
                  opacity: hubTarget === 'desktop' ? 0.5 : 1,
                  cursor: hubTarget === 'desktop' ? 'not-allowed' : 'pointer',
                }}
                title={copy.hubAutoStartHint}
              >
                <input
                  type="checkbox"
                  disabled={hubTarget === 'desktop'}
                  checked={config.hub_auto_start !== false}
                  onChange={(e) => field('hub_auto_start', e.target.checked)}
                />
                <span style={{ fontSize: 12 }}>{copy.hubAutoStart}</span>
              </label>

              {managedBootActive ? (
                <>
                  <div style={S.blockGrid}>
                    <label style={S.field} title={copy.hubIdleShutdownHint}>
                      <span style={S.fieldLabel}>{copy.hubIdleShutdown}</span>
                      <input
                        style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                        type="number"
                        min={HUB_IDLE_MIN}
                        max={HUB_IDLE_MAX}
                        step={1}
                        value={hubIdleDraft ?? String(hubIdleSaved)}
                        onChange={(e) => { setHubIdleDraft(e.target.value); setHubIdleError(''); }}
                        onBlur={commitHubIdle}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                          if (e.key === 'Escape') { e.preventDefault(); setHubIdleDraft(null); setHubIdleError(''); }
                        }}
                      />
                      {hubIdleError !== '' && (
                        <span style={{ fontSize: 11.5, color: '#f85149' }}>{hubIdleError}</span>
                      )}
                    </label>
                    <label style={S.field} title={copy.hubBootTimeoutHint}>
                      <span style={S.fieldLabel}>{copy.hubBootTimeout}</span>
                      <input
                        style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                        type="number"
                        min={HUB_BOOT_MIN}
                        max={HUB_BOOT_MAX}
                        step={1}
                        value={hubBootDraft ?? String(hubBootSaved)}
                        onChange={(e) => { setHubBootDraft(e.target.value); setHubBootError(''); }}
                        onBlur={commitHubBoot}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                          if (e.key === 'Escape') { e.preventDefault(); setHubBootDraft(null); setHubBootError(''); }
                        }}
                      />
                      {hubBootError !== '' && (
                        <span style={{ fontSize: 11.5, color: '#f85149' }}>{hubBootError}</span>
                      )}
                    </label>
                  </div>
                  <label style={S.field} title={copy.hubProfileHint}>
                    <span style={S.fieldLabel}>{copy.hubProfile}</span>
                    <input
                      style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                      value={hubProfileDraft ?? hubProfileSaved}
                      placeholder="web"
                      onChange={(e) => { setHubProfileDraft(e.target.value); setHubProfileError(''); }}
                      onBlur={commitHubProfile}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                        if (e.key === 'Escape') { e.preventDefault(); setHubProfileDraft(null); setHubProfileError(''); }
                      }}
                    />
                    {hubProfileError !== '' && (
                      <span style={{ fontSize: 11.5, color: '#f85149' }}>{hubProfileError}</span>
                    )}
                  </label>
                </>
              ) : (
                <div style={S.hintBox}>
                  {hubTarget === 'desktop' ? copy.hubDesktopNoBootHint : copy.hubAutoStartOffHint}
                </div>
              )}

              <div style={{ fontSize: 11.5, opacity: 0.6 }}>{copy.hubDiscoveryHint(hubUrl)}</div>
              <div style={{ fontSize: 11.5, opacity: 0.55 }}>{copy.hubPinningHint}</div>

              <div style={{ borderTop: '1px solid rgba(128,128,128,0.16)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen((v) => !v)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAdvancedOpen((v) => !v); } }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' as const, fontSize: 12, fontWeight: 500, opacity: 0.85 }}
                >
                  <span aria-hidden="true" style={{ fontSize: 10.5, width: 12, textAlign: 'center' as const }}>{advancedOpen ? '▾' : '▸'}</span>
                  <span>{copy.hubAdvancedTitle}</span>
                  {hasCustomHubUrl && (
                    <span style={{ fontSize: 11, padding: '0 6px', borderRadius: 99, border: '1px solid rgba(210,153,34,0.5)', color: '#d29922' }}>
                      {normalizedHubUrl}
                    </span>
                  )}
                </div>
                {advancedOpen && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 18 }}>
                    {hasCustomHubUrl && (
                      <div style={{ fontSize: 11.5, color: '#d29922', padding: '6px 9px', borderRadius: 6, border: '1px solid rgba(210,153,34,0.4)', lineHeight: 1.5 }}>
                        {copy.hubAdvancedCustomReminder}
                      </div>
                    )}
                    <label style={S.field}>
                      <span style={S.fieldLabel}>{copy.hubUrl}</span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                          value={hubUrlDraft ?? hubUrlSaved}
                          placeholder={DEFAULT_HUB_URL}
                          onChange={(e) => setHubUrlDraft(e.target.value)}
                          onBlur={commitHubUrl}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                            if (e.key === 'Escape') { e.preventDefault(); setHubUrlDraft(null); }
                          }}
                        />
                        {hasCustomHubUrl && (
                          <button
                            type="button"
                            style={{ ...S.btn, padding: '3px 9px', fontSize: 11.5, flexShrink: 0 }}
                            onClick={() => { setHubUrlDraft(null); field('hub_url', DEFAULT_HUB_URL); }}
                          >
                            {copy.hubUrlReset}
                          </button>
                        )}
                      </div>
                    </label>
                    <div style={{ fontSize: 11.5, opacity: 0.55 }}>{copy.hubAdvancedHint}</div>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    />
  );
}
