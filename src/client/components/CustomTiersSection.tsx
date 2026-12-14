import { useEffect, useMemo, useRef, useState } from 'react';
import type { Copy } from '../copy';
import { S } from '../styles';
import {
  buildCustomTiersSavePayload,
  createDraftsFromConfig,
  createNewCustomTierDraft,
  customTierModelSelectOptions,
  customTierProviderSelectOptions,
  DEFAULT_CUSTOM_TIER_PRESET,
  deleteCustomTierDraft,
  formatProbeOutcome,
  isCustomTierDraftDirty,
  markCustomTierDraftSaved,
  MAX_CUSTOM_TIERS,
  revertCustomTierDraft,
  syncCustomTierDraftsWithConfig,
  unlockCustomTierDraftId,
  updateCustomTierDraftId,
  updateCustomTierDraftModel,
  updateCustomTierDraftPreset,
  updateCustomTierDraftProvider,
  validateCustomTierDrafts,
  type CustomTierRowDraft,
  type ProviderCatalogEntry,
  type TierProbeState,
} from '../tier-binding-view';
import type { CrewConfig, CustomTierConfig } from '../types';
import { CustomSelect, type SelectOption } from './CustomSelect';

export interface CustomTiersSectionProps {
  copy: Copy;
  customTiers: CustomTierConfig[];
  presetOptions: SelectOption[];
  providerCatalog: ProviderCatalogEntry[];
  tierProbe: Record<string, TierProbeState>;
  saveCustomTiers: (
    nextCustomTiers: CustomTierConfig[],
  ) => Promise<{ ok: true; config?: CrewConfig } | { ok: false; error: string }>;
  runCustomTierProbe: (rowKey: string, binding: { provider: string; model: string }) => void;
  clearCustomTierProbe: (rowKey: string) => void;
}

export function CustomTiersSection({
  copy,
  customTiers,
  presetOptions,
  providerCatalog,
  tierProbe,
  saveCustomTiers,
  runCustomTierProbe,
  clearCustomTierProbe,
}: CustomTiersSectionProps) {
  const [drafts, setDrafts] = useState<CustomTierRowDraft[]>(() => createDraftsFromConfig(customTiers));
  const [modelEdit, setModelEdit] = useState<{ editId: number; rowKey: string; value: string } | null>(null);
  const modelEditIdRef = useRef(0);
  const cancelledEditIdRef = useRef<number | null>(null);
  const [savingRows, setSavingRows] = useState<Record<string, boolean>>({});
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setDrafts((cur) => syncCustomTierDraftsWithConfig(cur, customTiers));
  }, [customTiers]);

  const validation = useMemo(() => validateCustomTierDrafts(drafts, copy), [drafts, copy]);

  const clearSaveError = (rowKey: string) => {
    setSaveErrors((prev) => {
      if (!(rowKey in prev)) return prev;
      const next = { ...prev };
      delete next[rowKey];
      return next;
    });
  };

  const cancelModelEdit = (editId?: number) => {
    const targetId = editId ?? modelEdit?.editId ?? null;
    if (targetId !== null) cancelledEditIdRef.current = targetId;
    setModelEdit((cur) => (cur && (targetId === null || cur.editId === targetId) ? null : cur));
  };

  const commitModelEdit = (expectedEditId?: number) => {
    if (!modelEdit) return;
    const { editId, rowKey, value } = modelEdit;
    if (expectedEditId !== undefined && editId !== expectedEditId) return;
    if (cancelledEditIdRef.current === editId) return;
    cancelledEditIdRef.current = editId;
    setModelEdit((cur) => (cur?.editId === editId ? null : cur));
    const trimmed = value.trim();
    const currentModel = drafts.find((r) => r.rowKey === rowKey)?.model.trim() ?? '';
    if (trimmed !== currentModel) {
      clearSaveError(rowKey);
      clearCustomTierProbe(rowKey);
      setDrafts((cur) => updateCustomTierDraftModel(cur, rowKey, trimmed));
    }
  };

  const handleRevertRow = (rowKey: string) => {
    if (modelEdit?.rowKey === rowKey) cancelModelEdit(modelEdit.editId);
    clearSaveError(rowKey);
    clearCustomTierProbe(rowKey);
    setDrafts((cur) => revertCustomTierDraft(cur, rowKey));
  };

  const handleSaveRow = async (rowKey: string) => {
    const row = drafts.find((r) => r.rowKey === rowKey);
    if (!row) return;
    const rowIndex = drafts.findIndex((r) => r.rowKey === rowKey);
    const errors = validation.rowErrors[rowKey];
    const hasFieldErr = !!(errors?.id || errors?.provider || errors?.model || errors?.preset);
    if (validation.listError || hasFieldErr) return;

    const normalized = validation.normalized[rowIndex];
    if (!normalized) return;

    const payload = buildCustomTiersSavePayload(drafts, rowKey);
    const payloadLowerSet = new Set<string>();
    for (const entry of payload) {
      const lower = entry.id.toLowerCase();
      if (payloadLowerSet.has(lower)) {
        setSaveErrors((prev) => ({ ...prev, [rowKey]: copy.customTierIdDuplicate(normalized.id) }));
        return;
      }
      payloadLowerSet.add(lower);
    }

    clearSaveError(rowKey);
    setSavingRows((prev) => ({ ...prev, [rowKey]: true }));
    try {
      const res = await saveCustomTiers(payload);
      if (res.ok) {
        setDrafts((cur) => markCustomTierDraftSaved(cur, rowKey, normalized));
      } else {
        setSaveErrors((prev) => ({ ...prev, [rowKey]: res.error }));
      }
    } finally {
      setSavingRows((prev) => ({ ...prev, [rowKey]: false }));
    }
  };

  const handleDeleteRow = async (row: CustomTierRowDraft) => {
    if (modelEdit?.rowKey === row.rowKey) cancelModelEdit(modelEdit.editId);
    clearSaveError(row.rowKey);
    clearCustomTierProbe(row.rowKey);

    if (row.isNew || row.savedSnapshot === null) {
      setDrafts((cur) => deleteCustomTierDraft(cur, row.rowKey));
      return;
    }

    const displayId = row.savedSnapshot.id || row.id;
    if (!window.confirm(copy.customTierConfirmDelete(displayId))) return;

    const remainingPayload: CustomTierConfig[] = [];
    for (const d of drafts) {
      if (d.rowKey === row.rowKey) continue;
      if (!d.isNew && d.savedSnapshot !== null) {
        remainingPayload.push(d.savedSnapshot);
      }
    }

    setSavingRows((prev) => ({ ...prev, [row.rowKey]: true }));
    try {
      const res = await saveCustomTiers(remainingPayload);
      if (res.ok) {
        setDrafts((cur) => deleteCustomTierDraft(cur, row.rowKey));
      } else {
        setSaveErrors((prev) => ({ ...prev, [row.rowKey]: res.error }));
      }
    } finally {
      setSavingRows((prev) => ({ ...prev, [row.rowKey]: false }));
    }
  };

  const atLimit = drafts.length >= MAX_CUSTOM_TIERS;

  return (
    <div style={{ borderTop: '1px solid rgba(128,128,128,0.16)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{copy.customTiersTitle}</div>
          <div style={{ fontSize: 11.5, opacity: 0.6 }}>{copy.customTiersHint}</div>
        </div>
        <span style={{ ...S.mono, fontSize: 11, opacity: 0.55 }}>{drafts.length}/{MAX_CUSTOM_TIERS}</span>
      </div>

      {validation.listError && (
        <div style={{ fontSize: 11.5, color: '#f85149' }}>{validation.listError}</div>
      )}

      {drafts.length === 0 && (
        <div style={{ fontSize: 12, opacity: 0.5 }}>{copy.customTiersEmpty}</div>
      )}

      {drafts.map((row, rowIndex) => {
        const errors = validation.rowErrors[row.rowKey] ?? {};
        const normalized = validation.normalized[rowIndex];
        const rowInvalid = !!(errors.id || errors.provider || errors.model || errors.preset || validation.listError);
        const dirty = isCustomTierDraftDirty(row);
        const isSaving = !!savingRows[row.rowKey];
        const saveErr = saveErrors[row.rowKey] ?? '';
        const provOpts = customTierProviderSelectOptions(providerCatalog, row.provider, copy);
        const modelOpts = customTierModelSelectOptions(providerCatalog, row.provider, row.model);
        const matchedProv = providerCatalog.find((p) => p.id.trim() === row.provider.trim());
        const editingModel = modelEdit?.rowKey === row.rowKey;
        const rowPreset = row.preset.trim() || DEFAULT_CUSTOM_TIER_PRESET;
        const rowPresetOpts = presetOptions.some((o) => o.value === rowPreset)
          ? presetOptions
          : [...presetOptions, { value: rowPreset, label: rowPreset }];
        const probeState = tierProbe[row.rowKey];
        const outcome = formatProbeOutcome(probeState, copy);
        const probeBlocked = row.isNew || dirty || rowInvalid || isSaving;

        return (
          <div
            key={row.rowKey}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && (row.isNew || dirty) && !editingModel) {
                e.preventDefault();
                e.stopPropagation();
                handleRevertRow(row.rowKey);
              }
            }}
            style={{
              border: '1px solid rgba(128,128,128,0.16)',
              borderRadius: 8,
              padding: '9px 11px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const }}>
              <span
                style={{
                  ...S.mono,
                  fontWeight: 600,
                  fontSize: 12.5,
                  maxWidth: 220,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={row.id.trim() || copy.customTierIdPlaceholder}
              >
                {row.id.trim() || copy.customTierUnsavedBadge}
              </span>
              {row.isNew ? (
                <span style={S.chip(false)}>{copy.customTierUnsavedBadge}</span>
              ) : dirty ? (
                <span style={S.chip(false)}>{copy.customTierDirtyBadge}</span>
              ) : (
                <span style={S.chip(true)}>{copy.saved}</span>
              )}
              <span
                style={{ ...S.mono, fontSize: 11.5, opacity: 0.7, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={`${row.provider || '-'} / ${row.model || '-'}`}
              >
                {row.provider || '-'} / {row.model || '-'}
              </span>
              <span style={{ flex: 1 }} />
              {(row.isNew || dirty) && (
                <>
                  <button
                    type="button"
                    disabled={rowInvalid || isSaving}
                    style={{ ...S.btn, padding: '2px 10px', opacity: rowInvalid || isSaving ? 0.5 : 1 }}
                    onClick={() => { void handleSaveRow(row.rowKey); }}
                  >
                    {isSaving ? copy.customTierSaving : copy.customTierSave}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    title={copy.customTierEscapeHint}
                    style={{ ...S.btn, padding: '2px 8px', opacity: 0.75 }}
                    onClick={() => handleRevertRow(row.rowKey)}
                  >
                    {row.isNew ? copy.customTierDiscard : copy.customTierCancel}
                  </button>
                </>
              )}
              <button
                type="button"
                title={probeBlocked ? copy.customTierProbeDisabledHint : copy.probeTip}
                disabled={probeBlocked || !!probeState?.busy}
                style={{ ...S.btn, padding: '2px 10px', opacity: probeBlocked || probeState?.busy ? 0.5 : 1 }}
                onClick={() => {
                  if (!probeBlocked && normalized) {
                    runCustomTierProbe(row.rowKey, { provider: normalized.provider, model: normalized.model });
                  }
                }}
              >
                {probeState?.busy ? copy.probing : copy.customTierProbe}
              </button>
              {!row.isNew && (
                <button
                  type="button"
                  disabled={isSaving}
                  style={{ ...S.btn, padding: '2px 8px', opacity: 0.75 }}
                  onClick={() => { void handleDeleteRow(row); }}
                >
                  {copy.customTierDelete}
                </button>
              )}
            </div>

            <div style={S.blockGrid}>
              <label style={S.field}>
                <span style={{ ...S.fieldLabel, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>{copy.customTierIdLabel}</span>
                  <span
                    style={{ fontSize: 10.5, opacity: 0.7 }}
                    title={row.idLocked ? copy.customTierLockTip : copy.customTierUnlockTip}
                  >
                    {row.idLocked ? `🔒 ${copy.customTierLockedChip}` : copy.customTierAutoChip}
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                    value={row.id}
                    placeholder={copy.customTierIdPlaceholder}
                    disabled={isSaving}
                    onChange={(e) => {
                      clearSaveError(row.rowKey);
                      clearCustomTierProbe(row.rowKey);
                      setDrafts((cur) => updateCustomTierDraftId(cur, row.rowKey, e.target.value));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (row.isNew || dirty) && !rowInvalid && !isSaving) {
                        e.preventDefault();
                        void handleSaveRow(row.rowKey);
                      }
                      if (e.key === 'Escape' && (row.isNew || dirty)) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleRevertRow(row.rowKey);
                      }
                    }}
                  />
                  {row.idLocked && (
                    <button
                      type="button"
                      disabled={isSaving}
                      title={copy.customTierLockTip}
                      style={{ ...S.btn, padding: '3px 8px', flexShrink: 0, fontSize: 11.5 }}
                      onClick={() => {
                        clearSaveError(row.rowKey);
                        clearCustomTierProbe(row.rowKey);
                        setDrafts((cur) => unlockCustomTierDraftId(cur, row.rowKey));
                      }}
                    >
                      {copy.customTierResetIdToModel}
                    </button>
                  )}
                </div>
                {errors.id && <span style={{ fontSize: 11.5, color: '#f85149' }}>{errors.id}</span>}
              </label>

              <label style={S.field}>
                <span style={S.fieldLabel}>{copy.customTierPresetLabel}</span>
                <CustomSelect
                  value={rowPreset}
                  options={rowPresetOpts}
                  onChange={(v) => {
                    clearSaveError(row.rowKey);
                    setDrafts((cur) => updateCustomTierDraftPreset(cur, row.rowKey, v));
                  }}
                />
                {errors.preset && <span style={{ fontSize: 11.5, color: '#f85149' }}>{errors.preset}</span>}
              </label>

              <label style={S.field}>
                <span style={S.fieldLabel}>{copy.providerLabel}</span>
                {provOpts.length === 0 ? (
                  <div style={{ ...S.input, opacity: 0.55 }}>{copy.customTierNoProviders}</div>
                ) : (
                  <CustomSelect
                    value={row.provider}
                    options={provOpts}
                    onChange={(v) => {
                      if (modelEdit?.rowKey === row.rowKey) cancelModelEdit(modelEdit.editId);
                      clearSaveError(row.rowKey);
                      clearCustomTierProbe(row.rowKey);
                      setDrafts((cur) => updateCustomTierDraftProvider(cur, row.rowKey, v, providerCatalog));
                    }}
                  />
                )}
                {errors.provider && <span style={{ fontSize: 11.5, color: '#f85149' }}>{errors.provider}</span>}
              </label>

              <label style={S.field}>
                <span style={S.fieldLabel}>{copy.modelLabel}</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {editingModel && modelEdit ? (
                    <>
                      <input
                        autoFocus
                        style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                        value={modelEdit.value}
                        placeholder={copy.customModelPlaceholder}
                        onChange={(e) => setModelEdit((cur) => (cur && cur.editId === modelEdit.editId ? { ...cur, value: e.target.value } : cur))}
                        onBlur={() => commitModelEdit(modelEdit.editId)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitModelEdit(modelEdit.editId);
                          }
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            cancelModelEdit(modelEdit.editId);
                          }
                        }}
                      />
                      <button
                        type="button"
                        title={copy.confirmModelTip}
                        style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => commitModelEdit(modelEdit.editId)}
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        title={copy.cancelModelTip}
                        style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => cancelModelEdit(modelEdit.editId)}
                      >
                        ×
                      </button>
                    </>
                  ) : (
                    <CustomSelect
                      value={row.model}
                      options={modelOpts}
                      onChange={(v) => {
                        clearSaveError(row.rowKey);
                        clearCustomTierProbe(row.rowKey);
                        setDrafts((cur) => updateCustomTierDraftModel(cur, row.rowKey, v));
                      }}
                    />
                  )}
                  {!editingModel && (
                    <button
                      type="button"
                      disabled={isSaving}
                      title={copy.customModelTip}
                      style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                      onClick={() => {
                        const nextId = ++modelEditIdRef.current;
                        cancelledEditIdRef.current = null;
                        setModelEdit({ editId: nextId, rowKey: row.rowKey, value: row.model });
                      }}
                    >
                      ✎
                    </button>
                  )}
                </div>
                {errors.model && <span style={{ fontSize: 11.5, color: '#f85149' }}>{errors.model}</span>}
              </label>
            </div>

            {matchedProv && (!matchedProv.models || matchedProv.models.length === 0) && (
              <div style={{ fontSize: 11.5, opacity: 0.55 }}>
                {copy.noModelsListed}{matchedProv.models_error ? ` (${matchedProv.models_error})` : ''}
              </div>
            )}

            {(row.isNew || dirty) && (
              <div style={{ fontSize: 11, opacity: 0.55 }}>{copy.customTierEscapeHint}</div>
            )}

            {saveErr !== '' && (
              <div style={{ fontSize: 11.5, color: '#f85149' }}>{saveErr}</div>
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

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button
          type="button"
          disabled={atLimit}
          style={{ ...S.btn, opacity: atLimit ? 0.5 : 1 }}
          onClick={() => {
            const next = createNewCustomTierDraft(drafts, providerCatalog);
            setDrafts((cur) => [...cur, next]);
          }}
        >
          {copy.addCustomTier}
        </button>
        {atLimit && (
          <span style={{ fontSize: 11.5, opacity: 0.6 }}>{copy.customTiersLimitHint(MAX_CUSTOM_TIERS)}</span>
        )}
      </div>
    </div>
  );
}
