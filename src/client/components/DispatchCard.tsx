import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Copy } from '../copy';
import { TIMEOUT_MAX, TIMEOUT_MIN, type CrewConfigState } from '../hooks/useCrewConfig';
import { S } from '../styles';
import type { CrewConfig, CustomTierConfig, DefaultEffort, DefaultTier, TierPolicy } from '../types';
import {
  formatProbeOutcome,
  modelSelectOptions,
  providerSelectOptions,
  resolveEffectiveBinding,
  type ProviderCatalogEntry,
  type TierName,
  type TierProbeState,
} from '../tier-binding-view';
import { CustomSelect, type SelectOption } from './CustomSelect';
import { CustomTiersSection } from './CustomTiersSection';
import { CardBlock } from './SettingsPrimitives';

export function DispatchCard({
  copy,
  cfg,
  presetOptions,
  providerCatalog,
  providersLoading,
  providersError,
  refreshProviders,
  tierModelInput,
  setTierModelInput,
  tierModelEditIdRef,
  cancelledEditIdRef,
  tierProbe,
  onTierProviderChange,
  onTierModelChange,
  commitTierCustomModel,
  cancelTierCustomModel,
  runTierProbe,
  saveCustomTiers,
  runCustomTierProbe,
  clearCustomTierProbe,
}: {
  copy: Copy;
  cfg: CrewConfigState;
  presetOptions: SelectOption[];
  providerCatalog: ProviderCatalogEntry[];
  providersLoading: boolean;
  providersError: string;
  refreshProviders: () => Promise<void>;
  tierModelInput: { id: number; tier: TierName; value: string } | null;
  setTierModelInput: Dispatch<SetStateAction<{ id: number; tier: TierName; value: string } | null>>;
  tierModelEditIdRef: MutableRefObject<number>;
  cancelledEditIdRef: MutableRefObject<number | null>;
  tierProbe: Record<string, TierProbeState>;
  onTierProviderChange: (tier: TierName, nextProvider: string) => void;
  onTierModelChange: (tier: TierName, nextModel: string) => void;
  commitTierCustomModel: (expectedId?: number) => void;
  cancelTierCustomModel: (id?: number) => void;
  runTierProbe: (tier: TierName) => void;
  saveCustomTiers: (
    nextCustomTiers: CustomTierConfig[],
  ) => Promise<{ ok: true; config?: CrewConfig } | { ok: false; error: string }>;
  runCustomTierProbe: (rowKey: string, binding: { provider: string; model: string }) => void;
  clearCustomTierProbe: (rowKey: string) => void;
}) {
  const {
    config,
    field,
    timeoutDraft,
    setTimeoutDraft,
    timeoutError,
    setTimeoutError,
    timeoutSaved,
    commitTimeout,
  } = cfg;
  if (!config) return null;

  return (
    <CardBlock
      text={copy.cardDispatch}
      gridded={false}
      fields={(
        <>
          <div style={S.blockGrid}>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.tier}</span>
              <CustomSelect<DefaultTier> value={config.default_tier} onChange={(v) => field('default_tier', v)}
                options={[{ value: 'flash' }, { value: 'pro' }] as const} />
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.effort}</span>
              <CustomSelect<DefaultEffort> value={config.default_effort} onChange={(v) => field('default_effort', v)}
                options={[{ value: 'off' }, { value: 'high' }, { value: 'max' }] as const} />
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.tierPolicy}</span>
              <CustomSelect<TierPolicy> value={config.tier_policy} onChange={(v) => field('tier_policy', v)}
                options={(['auto', 'flash-only', 'pro-only'] as const).map((p) => ({ value: p, label: copy.tierPolicyDesc[p] }))} />
            </label>
            <label style={{ ...S.field, flexDirection: 'row' as const, alignItems: 'center', gap: 6, paddingBottom: 5 }} title={copy.escalateHint}>
              <input type="checkbox" checked={!!config.escalate_on_failure} onChange={(e) => field('escalate_on_failure', e.target.checked)} />
              <span style={{ fontSize: 12 }}>{copy.escalate}</span>
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.presetFlash}</span>
              <CustomSelect value={config.preset_flash ?? 'default'} onChange={(v) => field('preset_flash', v)} options={presetOptions} />
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.presetPro}</span>
              <CustomSelect value={config.preset_pro ?? 'default'} onChange={(v) => field('preset_pro', v)} options={presetOptions} />
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.timeout}</span>
              <input
                style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                type="number"
                min={TIMEOUT_MIN}
                max={TIMEOUT_MAX}
                step={1}
                value={timeoutDraft ?? String(timeoutSaved)}
                onChange={(e) => { setTimeoutDraft(e.target.value); setTimeoutError(''); }}
                onBlur={commitTimeout}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                  if (e.key === 'Escape') { e.preventDefault(); setTimeoutDraft(null); setTimeoutError(''); }
                }}
              />
              {timeoutError !== '' && (
                <span style={{ fontSize: 11.5, color: '#f85149' }}>{timeoutError}</span>
              )}
            </label>
          </div>
          <div style={{ borderTop: '1px solid rgba(128,128,128,0.16)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>{copy.tierModels}</div>
                <div style={{ fontSize: 11.5, opacity: 0.6 }}>{copy.tierModelsHint}</div>
              </div>
              <button type="button" title={copy.refreshProviders} disabled={providersLoading}
                style={{ ...S.btn, padding: '3px 8px', flexShrink: 0, opacity: providersLoading ? 0.5 : 1 }}
                onClick={() => { void refreshProviders(); }}>↻</button>
            </div>
            {providersError !== '' && (
              <div style={{ fontSize: 11.5, color: '#f85149' }}>{copy.providersLoadFailed(providersError)}</div>
            )}
            {(['flash', 'pro'] as const).map((tier) => {
              const rawProvider = typeof config[`${tier}_provider`] === 'string' ? config[`${tier}_provider`].trim() : '';
              const rawModel = typeof config[`${tier}_model`] === 'string' ? config[`${tier}_model`].trim() : '';
              const effective = resolveEffectiveBinding(tier, config);
              const provOpts = providerSelectOptions(providerCatalog, rawProvider, copy);
              const modelOpts = modelSelectOptions(tier, providerCatalog, config, copy);
              const matchedProv = providerCatalog.find((p) => p.id === effective.provider);
              const probeState = tierProbe[tier];
              const outcome = formatProbeOutcome(probeState, copy);
              const editingModel = tierModelInput?.tier === tier;
              return (
                <div key={tier} style={{ border: '1px solid rgba(128,128,128,0.16)', borderRadius: 8, padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const }}>
                    <span style={{ fontWeight: 600, fontSize: 12.5 }}>{tier}</span>
                    <span style={S.chip(effective.custom)}>{effective.custom ? copy.tierCustomChip : copy.tierDefaultChip}</span>
                    <span style={{ ...S.mono, fontSize: 11.5, opacity: 0.7 }}>{effective.provider} / {effective.model}</span>
                    <span style={{ flex: 1 }} />
                    {effective.custom && (
                      <button type="button" style={{ ...S.btn, padding: '2px 8px', opacity: 0.75 }}
                        onClick={() => onTierProviderChange(tier, '')}>{copy.resetTierBinding}</button>
                    )}
                    <button type="button" title={copy.probeTip} disabled={!!probeState?.busy}
                      style={{ ...S.btn, padding: '2px 10px' }}
                      onClick={() => runTierProbe(tier)}>
                      {probeState?.busy ? copy.probing : copy.probeTier}</button>
                  </div>
                  <div style={S.blockGrid}>
                    <label style={S.field}>
                      <span style={S.fieldLabel}>{copy.providerLabel}</span>
                      <CustomSelect value={rawProvider} onChange={(v) => onTierProviderChange(tier, v)} options={provOpts} />
                    </label>
                    <label style={S.field}>
                      <span style={S.fieldLabel}>{copy.modelLabel}</span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {editingModel && tierModelInput ? (
                          <>
                            <input
                              autoFocus
                              style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                              value={tierModelInput.value}
                              placeholder={copy.customModelPlaceholder}
                              onChange={(e) => setTierModelInput((cur) => (cur && cur.id === tierModelInput.id ? { ...cur, value: e.target.value } : cur))}
                              onBlur={() => commitTierCustomModel(tierModelInput.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.preventDefault(); commitTierCustomModel(tierModelInput.id); }
                                if (e.key === 'Escape') { e.preventDefault(); cancelTierCustomModel(tierModelInput.id); }
                              }}
                            />
                            <button type="button" title={copy.confirmModelTip}
                              style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => commitTierCustomModel(tierModelInput.id)}>✓</button>
                            <button type="button" title={copy.cancelModelTip}
                              style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => cancelTierCustomModel(tierModelInput.id)}>×</button>
                          </>
                        ) : (
                          <CustomSelect value={rawModel} onChange={(v) => onTierModelChange(tier, v)} options={modelOpts} />
                        )}
                        {!editingModel && (
                          <button type="button" title={copy.customModelTip}
                            style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                            onClick={() => {
                              const nextId = ++tierModelEditIdRef.current;
                              cancelledEditIdRef.current = null;
                              setTierModelInput({ id: nextId, tier, value: rawModel });
                            }}>✎</button>
                        )}
                      </div>
                    </label>
                  </div>
                  {matchedProv && (!matchedProv.models || matchedProv.models.length === 0) && (
                    <div style={{ fontSize: 11.5, opacity: 0.55 }}>
                      {copy.noModelsListed}{matchedProv.models_error ? ` (${matchedProv.models_error})` : ''}
                    </div>
                  )}
                  {probeState?.busy && (
                    <div style={{ fontSize: 11.5, opacity: 0.65 }}>
                      {copy.probing} ({probeState.provider} / {probeState.model})
                    </div>
                  )}
                  {outcome && probeState && (
                    <div style={{ fontSize: 11.5, display: 'flex', flexWrap: 'wrap' as const, gap: 6, alignItems: 'center' }}>
                      <span style={{ color: outcome.color }}>{outcome.icon} {outcome.text}</span>
                      <span style={{ ...S.mono, fontSize: 11, opacity: 0.6 }}>{probeState.provider} / {probeState.model}</span>
                      {probeState.result?.checked_at && (
                        <span style={{ fontSize: 11, opacity: 0.5 }}>{new Date(probeState.result.checked_at).toLocaleTimeString()}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <CustomTiersSection
            copy={copy}
            customTiers={config.custom_tiers ?? []}
            presetOptions={presetOptions}
            providerCatalog={providerCatalog}
            tierProbe={tierProbe}
            saveCustomTiers={saveCustomTiers}
            runCustomTierProbe={runCustomTierProbe}
            clearCustomTierProbe={clearCustomTierProbe}
          />
        </>
      )}
    />
  );
}
