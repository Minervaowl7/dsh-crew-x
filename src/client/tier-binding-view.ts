// Pure view helpers for per-tier LLM provider/model binding and route probing
// in the DSH Crew settings panel. No React or window globals so unit tests
// can bundle and exercise every edge case directly.

import type { CrewConfig, CustomTierConfig } from './types';

export type TierName = 'flash' | 'pro';

export const MAX_CUSTOM_TIERS = 64;
export const MAX_CUSTOM_TIER_ID_LENGTH = 128;
export const DEFAULT_CUSTOM_TIER_PRESET = 'default';

const CUSTOM_TIER_ID_RE = /^[^\s\u0000-\u001F\u007F-\u009F]+$/u;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/u;
const RESERVED_CUSTOM_TIER_IDS = new Set<string>(['flash', 'pro']);

export type TierConfigLike = Partial<Pick<CrewConfig, 'flash_provider' | 'flash_model' | 'pro_provider' | 'pro_model'>>;

export interface TierBindingCopy {
  tierProviderDefault: string;
  tierModelDefault: (id: string) => string;
  providerUnknown: string;
  providerUnsupported: string;
  probeVerified: string;
  probeNoToolCall: string;
  probeTimeout: string;
  probeRouteError: string;
  probeFailed: (msg: string) => string;
}

export interface ModelEntry {
  id: string;
  name?: string;
}

export interface ProviderCatalogEntry {
  id: string;
  name?: string;
  models?: ModelEntry[];
  models_error?: string;
  worker_unsupported?: boolean;
}

export interface ProbeResult {
  provider?: string;
  model?: string;
  checked_at?: string;
  route_callable?: boolean;
  tool_call_verified?: boolean;
  status?: string;
}

export interface TierProbeState {
  busy: boolean;
  provider: string;
  model: string;
  result?: ProbeResult;
  error?: string;
}

export const DEFAULT_TIER_BINDING: Record<TierName, { provider: string; model: string }> = {
  flash: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
  pro: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
};

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveEffectiveBinding(
  tier: TierName,
  config: TierConfigLike = {},
): { provider: string; model: string; custom: boolean } {
  const fallback = DEFAULT_TIER_BINDING[tier];
  const rawProvider = clean(config?.[`${tier}_provider`]);
  const rawModel = clean(config?.[`${tier}_model`]);
  const provider = rawProvider || fallback.provider;
  const model = rawModel || fallback.model;
  return {
    provider,
    model,
    custom: provider !== fallback.provider || model !== fallback.model,
  };
}

export function providerSelectOptions(
  catalog: ProviderCatalogEntry[] | null | undefined,
  currentProvider: string | undefined,
  copy: TierBindingCopy,
): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [
    { value: '', label: copy.tierProviderDefault },
  ];
  const seen = new Set<string>(['']);

  for (const p of catalog ?? []) {
    const id = clean(p?.id);
    if (id === '' || p?.worker_unsupported || seen.has(id)) continue;
    seen.add(id);
    const name = clean(p?.name);
    options.push({
      value: id,
      label: name !== '' && name !== id ? `${name} (${id})` : id,
    });
  }

  const saved = clean(currentProvider);
  if (saved !== '' && !seen.has(saved)) {
    const matched = (catalog ?? []).find((p) => clean(p?.id) === saved);
    const suffix = matched?.worker_unsupported ? copy.providerUnsupported : copy.providerUnknown;
    options.push({
      value: saved,
      label: `${saved} (${suffix})`,
    });
  }

  return options;
}

export function modelSelectOptions(
  tier: TierName,
  catalog: ProviderCatalogEntry[] | null | undefined,
  config: TierConfigLike = {},
  copy: TierBindingCopy,
): Array<{ value: string; label: string }> {
  const fallback = DEFAULT_TIER_BINDING[tier];
  const rawProvider = clean(config?.[`${tier}_provider`]);
  const rawModel = clean(config?.[`${tier}_model`]);
  const effectiveProvider = rawProvider || fallback.provider;
  const prov = (catalog ?? []).find((p) => clean(p?.id) === effectiveProvider);
  const models = Array.isArray(prov?.models) ? prov.models : [];

  const options: Array<{ value: string; label: string }> = [];
  const seen = new Set<string>();

  if (rawProvider === '' || effectiveProvider === fallback.provider || models.length === 0 || rawModel === '') {
    options.push({ value: '', label: copy.tierModelDefault(fallback.model) });
    seen.add('');
  }

  for (const m of models) {
    const id = clean(m?.id);
    if (id === '' || seen.has(id)) continue;
    seen.add(id);
    const name = clean(m?.name);
    options.push({
      value: id,
      label: name !== '' && name !== id ? `${name} (${id})` : id,
    });
  }

  if (rawModel !== '' && !seen.has(rawModel)) {
    options.push({ value: rawModel, label: rawModel });
  }

  return options;
}

export function patchForProviderChange(
  tier: TierName,
  nextProvider: string,
  catalog: ProviderCatalogEntry[] | null | undefined,
  config: TierConfigLike = {},
): Partial<CrewConfig> {
  const provider = clean(nextProvider);
  if (provider === '') {
    return { [`${tier}_provider`]: '', [`${tier}_model`]: '' };
  }

  const fallback = DEFAULT_TIER_BINDING[tier];
  const prov = (catalog ?? []).find((p) => clean(p?.id) === provider);
  const models = Array.isArray(prov?.models) ? prov.models : [];
  const curModel = clean(config?.[`${tier}_model`]);

  let nextModel = '';
  if (models.length > 0) {
    if (curModel !== '' && models.some((m) => clean(m?.id) === curModel)) {
      nextModel = curModel;
    } else if (provider === fallback.provider && models.some((m) => clean(m?.id) === fallback.model)) {
      nextModel = '';
    } else {
      nextModel = clean(models[0]?.id);
    }
  }

  return {
    [`${tier}_provider`]: provider,
    [`${tier}_model`]: nextModel,
  };
}

export function patchForModelChange(tier: TierName, nextModel: string): Partial<CrewConfig> {
  return { [`${tier}_model`]: clean(nextModel) };
}

export function formatProbeOutcome(
  state: TierProbeState | null | undefined,
  copy: TierBindingCopy,
): { color: string; icon: string; text: string } | null {
  if (!state || state.busy) return null;
  if (state.error) {
    return { color: '#f85149', icon: '✗', text: copy.probeFailed(state.error) };
  }
  let status = clean(state.result?.status);
  if (status === '' && state.result && typeof state.result === 'object') {
    if (state.result.route_callable === false) {
      status = 'route_error';
    } else if (state.result.tool_call_verified === true) {
      status = 'verified';
    } else if (state.result.route_callable === true && state.result.tool_call_verified === false) {
      status = 'no_tool_call';
    }
  }
  if (status === 'verified') {
    return { color: '#3fb950', icon: '✓', text: copy.probeVerified };
  }
  if (status === 'no_tool_call') {
    return { color: '#d29922', icon: '⚠', text: copy.probeNoToolCall };
  }
  if (status === 'timeout') {
    return { color: '#f85149', icon: '✗', text: copy.probeTimeout };
  }
  if (status === 'route_error') {
    return { color: '#f85149', icon: '✗', text: copy.probeRouteError };
  }
  return { color: '#f85149', icon: '✗', text: copy.probeFailed(status || 'unknown') };
}

// ---------------------------------------------------------------------------
// Custom worker tiers (v0.5.0): validation, D3 collision auto-suffixing,
// non-empty provider/model option generation, and draft/idLocked lifecycle.
// ---------------------------------------------------------------------------

export interface CustomTierValidationCopy {
  customTierIdRequired: string;
  customTierIdTooLong: (max: number) => string;
  customTierIdInvalidChars: string;
  customTierIdReserved: string;
  customTierIdDuplicate: (id: string) => string;
  customTierProviderRequired: string;
  customTierProviderInvalid: string;
  customTierModelRequired: string;
  customTierModelInvalid: string;
  customTierPresetInvalid: string;
  customTierMaxExceeded: (max: number) => string;
}

const DEFAULT_VALIDATION_COPY: CustomTierValidationCopy = {
  customTierIdRequired: 'Tier ID is required',
  customTierIdTooLong: (max: number) => `Tier ID must be at most ${max} characters`,
  customTierIdInvalidChars: 'Tier ID cannot contain whitespace or control characters',
  customTierIdReserved: 'Reserved tier names "flash" and "pro" are not allowed (case-insensitive)',
  customTierIdDuplicate: (id: string) => `Tier ID "${id}" already exists (case-insensitive)`,
  customTierProviderRequired: 'Provider is required',
  customTierProviderInvalid: 'Provider contains forbidden control characters',
  customTierModelRequired: 'Model ID is required',
  customTierModelInvalid: 'Model ID contains forbidden control characters',
  customTierPresetInvalid: 'Preset contains forbidden control characters',
  customTierMaxExceeded: (max: number) => `At most ${max} custom tiers are allowed`,
};

export interface CustomTierFieldErrors {
  id?: string;
  provider?: string;
  model?: string;
  preset?: string;
}

export interface CustomTierRowValidation {
  valid: boolean;
  errors: CustomTierFieldErrors;
  normalized: CustomTierConfig;
}

export interface CustomTierDraftValidationResult {
  valid: boolean;
  listError?: string;
  rowErrors: Record<string, CustomTierFieldErrors>;
  normalized: CustomTierConfig[];
}

export interface CustomTierRowDraft {
  rowKey: string;
  id: string;
  provider: string;
  model: string;
  preset: string;
  idLocked: boolean;
  isNew: boolean;
  savedSnapshot: CustomTierConfig | null;
}

let customTierRowCounter = 0;

export function createCustomTierRowKey(): string {
  customTierRowCounter += 1;
  return `custom-tier-${customTierRowCounter}`;
}

function sanitizeBaseTierId(baseModelId: string): string {
  const sanitized = clean(baseModelId)
    .replace(/[\s\u0000-\u001F\u007F-\u009F]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const base = sanitized !== '' ? sanitized : 'custom-tier';
  return base.slice(0, MAX_CUSTOM_TIER_ID_LENGTH);
}

/**
 * D3 case-insensitive collision auto-suffix generator.
 * Reserves `flash` and `pro` plus every existing tier id (case-insensitively),
 * appending `-2`, `-3`, ... while keeping the result within 128 characters.
 */
export function generateUniqueCustomTierId(
  baseModelId: string,
  existingIds: readonly string[],
): string {
  const base = sanitizeBaseTierId(baseModelId);
  const taken = new Set<string>(RESERVED_CUSTOM_TIER_IDS);
  for (const raw of existingIds) {
    const normalized = clean(raw).toLowerCase();
    if (normalized !== '') taken.add(normalized);
  }
  if (!taken.has(base.toLowerCase())) {
    return base;
  }
  let suffixNum = 2;
  while (true) {
    const suffix = `-${suffixNum}`;
    const prefixMax = Math.max(1, MAX_CUSTOM_TIER_ID_LENGTH - suffix.length);
    const candidate = `${base.slice(0, prefixMax)}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
    suffixNum += 1;
  }
}

/**
 * Provider dropdown options for custom tiers: excludes `worker_unsupported`
 * and omits any empty-default entry (custom tiers require an explicit provider).
 */
export function customTierProviderSelectOptions(
  catalog: readonly ProviderCatalogEntry[] | null | undefined,
  currentProvider: string | undefined,
  copy: Pick<TierBindingCopy, 'providerUnknown' | 'providerUnsupported'>,
): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];
  const seen = new Set<string>();

  for (const p of catalog ?? []) {
    const id = clean(p?.id);
    if (id === '' || p?.worker_unsupported || seen.has(id)) continue;
    seen.add(id);
    const name = clean(p?.name);
    options.push({
      value: id,
      label: name !== '' && name !== id ? `${name} (${id})` : id,
    });
  }

  const saved = clean(currentProvider);
  if (saved !== '' && !seen.has(saved)) {
    const matched = (catalog ?? []).find((p) => clean(p?.id) === saved);
    const suffix = matched?.worker_unsupported ? copy.providerUnsupported : copy.providerUnknown;
    options.push({
      value: saved,
      label: `${saved} (${suffix})`,
    });
  }

  return options;
}

/**
 * Model dropdown options for custom tiers: omits any empty-default entry
 * because every custom tier requires an explicit non-empty model id.
 */
export function customTierModelSelectOptions(
  catalog: readonly ProviderCatalogEntry[] | null | undefined,
  provider: string | undefined,
  currentModel: string | undefined,
): Array<{ value: string; label: string }> {
  const provId = clean(provider);
  const prov = (catalog ?? []).find((p) => clean(p?.id) === provId);
  const models = Array.isArray(prov?.models) ? prov.models : [];

  const options: Array<{ value: string; label: string }> = [];
  const seen = new Set<string>();

  for (const m of models) {
    const id = clean(m?.id);
    if (id === '' || seen.has(id)) continue;
    seen.add(id);
    const name = clean(m?.name);
    options.push({
      value: id,
      label: name !== '' && name !== id ? `${name} (${id})` : id,
    });
  }

  const savedModel = clean(currentModel);
  if (savedModel !== '' && !seen.has(savedModel)) {
    options.push({ value: savedModel, label: savedModel });
  }

  return options;
}

export function validateCustomTierRow(
  row: Pick<CustomTierRowDraft, 'id' | 'provider' | 'model' | 'preset'> & { rowKey?: string },
  allRows: ReadonlyArray<Pick<CustomTierRowDraft, 'id'> & { rowKey?: string }>,
  copy: CustomTierValidationCopy = DEFAULT_VALIDATION_COPY,
  rowIndex?: number,
): CustomTierRowValidation {
  const errors: CustomTierFieldErrors = {};
  const id = clean(row.id);
  const provider = clean(row.provider);
  const model = clean(row.model);
  const rawPreset = clean(row.preset);
  const preset = rawPreset !== '' ? rawPreset : DEFAULT_CUSTOM_TIER_PRESET;

  if (id === '') {
    errors.id = copy.customTierIdRequired;
  } else if (id.length > MAX_CUSTOM_TIER_ID_LENGTH) {
    errors.id = copy.customTierIdTooLong(MAX_CUSTOM_TIER_ID_LENGTH);
  } else if (!CUSTOM_TIER_ID_RE.test(id)) {
    errors.id = copy.customTierIdInvalidChars;
  } else {
    const lowerId = id.toLowerCase();
    if (RESERVED_CUSTOM_TIER_IDS.has(lowerId)) {
      errors.id = copy.customTierIdReserved;
    } else {
      const hasDup = allRows.some((other, idx) => {
        if (row.rowKey !== undefined && other.rowKey !== undefined) {
          if (other.rowKey === row.rowKey) return false;
        } else if (rowIndex !== undefined && idx === rowIndex) {
          return false;
        } else if (other === row) {
          return false;
        }
        return clean(other.id).toLowerCase() === lowerId;
      });
      if (hasDup) {
        errors.id = copy.customTierIdDuplicate(id);
      }
    }
  }

  if (provider === '') {
    errors.provider = copy.customTierProviderRequired;
  } else if (CONTROL_CHARS_RE.test(provider)) {
    errors.provider = copy.customTierProviderInvalid;
  }

  if (model === '') {
    errors.model = copy.customTierModelRequired;
  } else if (CONTROL_CHARS_RE.test(model)) {
    errors.model = copy.customTierModelInvalid;
  }

  if (rawPreset !== '' && CONTROL_CHARS_RE.test(rawPreset)) {
    errors.preset = copy.customTierPresetInvalid;
  }

  const valid = !errors.id && !errors.provider && !errors.model && !errors.preset;
  return {
    valid,
    errors,
    normalized: { id, provider, model, preset },
  };
}

export function validateCustomTierDrafts(
  rows: readonly CustomTierRowDraft[],
  copy: CustomTierValidationCopy = DEFAULT_VALIDATION_COPY,
): CustomTierDraftValidationResult {
  const rowErrors: Record<string, CustomTierFieldErrors> = {};
  const normalized: CustomTierConfig[] = [];
  let valid = true;
  let listError: string | undefined;

  if (rows.length > MAX_CUSTOM_TIERS) {
    valid = false;
    listError = copy.customTierMaxExceeded(MAX_CUSTOM_TIERS);
  }

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const res = validateCustomTierRow(row, rows, copy, i);
    rowErrors[row.rowKey] = res.errors;
    if (!res.valid) valid = false;
    normalized.push(res.normalized);
  }

  return { valid, ...(listError ? { listError } : {}), rowErrors, normalized };
}

function normalizeCustomTierSnapshot(entry: CustomTierConfig): CustomTierConfig {
  return {
    id: clean(entry.id),
    provider: clean(entry.provider),
    model: clean(entry.model),
    preset: clean(entry.preset) || DEFAULT_CUSTOM_TIER_PRESET,
  };
}

export function createDraftsFromConfig(
  customTiers: readonly CustomTierConfig[] | null | undefined,
  makeRowKey: () => string = createCustomTierRowKey,
): CustomTierRowDraft[] {
  return (customTiers ?? []).map((entry) => {
    const snap = normalizeCustomTierSnapshot(entry);
    return {
      rowKey: makeRowKey(),
      id: snap.id,
      provider: snap.provider,
      model: snap.model,
      preset: snap.preset,
      idLocked: true,
      isNew: false,
      savedSnapshot: snap,
    };
  });
}

function firstAvailableProviderAndModel(
  catalog: readonly ProviderCatalogEntry[] | null | undefined,
): { provider: string; model: string } {
  const eligible = (catalog ?? []).filter((p) => clean(p?.id) !== '' && !p?.worker_unsupported);
  if (eligible.length === 0) return { provider: '', model: '' };
  const firstProv = eligible[0];
  const provider = clean(firstProv.id);
  const models = Array.isArray(firstProv.models) ? firstProv.models : [];
  const firstModel = models.map((m) => clean(m?.id)).find((id) => id !== '') ?? '';
  return { provider, model: firstModel };
}

export function createNewCustomTierDraft(
  existingRows: readonly CustomTierRowDraft[],
  catalog: readonly ProviderCatalogEntry[] | null | undefined,
  makeRowKey: () => string = createCustomTierRowKey,
): CustomTierRowDraft {
  const { provider, model } = firstAvailableProviderAndModel(catalog);
  const id = model !== ''
    ? generateUniqueCustomTierId(model, existingRows.map((r) => r.id))
    : '';
  return {
    rowKey: makeRowKey(),
    id,
    provider,
    model,
    preset: DEFAULT_CUSTOM_TIER_PRESET,
    idLocked: false,
    isNew: true,
    savedSnapshot: null,
  };
}

export function isCustomTierDraftDirty(row: CustomTierRowDraft): boolean {
  if (row.isNew || row.savedSnapshot === null) return true;
  const snap = row.savedSnapshot;
  return (
    clean(row.id) !== snap.id
    || clean(row.provider) !== snap.provider
    || clean(row.model) !== snap.model
    || (clean(row.preset) || DEFAULT_CUSTOM_TIER_PRESET) !== (snap.preset || DEFAULT_CUSTOM_TIER_PRESET)
  );
}

export function updateCustomTierDraftProvider(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
  nextProvider: string,
  catalog: readonly ProviderCatalogEntry[] | null | undefined,
): CustomTierRowDraft[] {
  const provider = clean(nextProvider);
  const prov = (catalog ?? []).find((p) => clean(p?.id) === provider);
  const models = (Array.isArray(prov?.models) ? prov.models : [])
    .map((m) => clean(m?.id))
    .filter((id) => id !== '');
  const otherIds = rows.filter((r) => r.rowKey !== rowKey).map((r) => r.id);

  return rows.map((row) => {
    if (row.rowKey !== rowKey) return row;
    const curModel = clean(row.model);
    const nextModel = models.length > 0
      ? (curModel !== '' && models.includes(curModel) ? curModel : models[0])
      : '';
    const nextId = row.idLocked
      ? row.id
      : (nextModel !== '' ? generateUniqueCustomTierId(nextModel, otherIds) : '');
    return {
      ...row,
      provider,
      model: nextModel,
      id: nextId,
    };
  });
}

export function updateCustomTierDraftModel(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
  nextModel: string,
): CustomTierRowDraft[] {
  const model = clean(nextModel);
  const otherIds = rows.filter((r) => r.rowKey !== rowKey).map((r) => r.id);

  return rows.map((row) => {
    if (row.rowKey !== rowKey) return row;
    const nextId = row.idLocked
      ? row.id
      : (model !== '' ? generateUniqueCustomTierId(model, otherIds) : '');
    return {
      ...row,
      model,
      id: nextId,
    };
  });
}

export function updateCustomTierDraftId(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
  nextId: string,
): CustomTierRowDraft[] {
  return rows.map((row) => (
    row.rowKey === rowKey
      ? { ...row, id: nextId, idLocked: true }
      : row
  ));
}

export function unlockCustomTierDraftId(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
): CustomTierRowDraft[] {
  const otherIds = rows.filter((r) => r.rowKey !== rowKey).map((r) => r.id);
  return rows.map((row) => {
    if (row.rowKey !== rowKey) return row;
    const model = clean(row.model);
    return {
      ...row,
      idLocked: false,
      id: model !== '' ? generateUniqueCustomTierId(model, otherIds) : '',
    };
  });
}

export function updateCustomTierDraftPreset(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
  nextPreset: string,
): CustomTierRowDraft[] {
  const preset = clean(nextPreset) || DEFAULT_CUSTOM_TIER_PRESET;
  return rows.map((row) => (
    row.rowKey === rowKey ? { ...row, preset } : row
  ));
}

export function revertCustomTierDraft(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
): CustomTierRowDraft[] {
  const out: CustomTierRowDraft[] = [];
  for (const row of rows) {
    if (row.rowKey !== rowKey) {
      out.push(row);
      continue;
    }
    if (row.isNew || row.savedSnapshot === null) {
      continue;
    }
    out.push({
      ...row,
      id: row.savedSnapshot.id,
      provider: row.savedSnapshot.provider,
      model: row.savedSnapshot.model,
      preset: row.savedSnapshot.preset,
      idLocked: true,
    });
  }
  return out;
}

export function deleteCustomTierDraft(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
): CustomTierRowDraft[] {
  return rows.filter((row) => row.rowKey !== rowKey);
}

/**
 * Build the `custom_tiers` array to persist when saving one row: commits the
 * target row's normalized values while keeping every other saved row at its
 * persisted snapshot (uncommitted edits or other unsaved drafts stay local).
 */
export function buildCustomTiersSavePayload(
  rows: readonly CustomTierRowDraft[],
  targetRowKey: string,
): CustomTierConfig[] {
  const out: CustomTierConfig[] = [];
  for (const row of rows) {
    if (row.rowKey === targetRowKey) {
      out.push({
        id: clean(row.id),
        provider: clean(row.provider),
        model: clean(row.model),
        preset: clean(row.preset) || DEFAULT_CUSTOM_TIER_PRESET,
      });
    } else if (!row.isNew && row.savedSnapshot !== null) {
      out.push(normalizeCustomTierSnapshot(row.savedSnapshot));
    }
  }
  return out;
}

export function markCustomTierDraftSaved(
  rows: readonly CustomTierRowDraft[],
  rowKey: string,
  savedEntry: CustomTierConfig,
): CustomTierRowDraft[] {
  const snap = normalizeCustomTierSnapshot(savedEntry);
  return rows.map((row) => (
    row.rowKey === rowKey
      ? {
          ...row,
          id: snap.id,
          provider: snap.provider,
          model: snap.model,
          preset: snap.preset,
          idLocked: true,
          isNew: false,
          savedSnapshot: snap,
        }
      : row
  ));
}

export function syncCustomTierDraftsWithConfig(
  currentDrafts: readonly CustomTierRowDraft[],
  savedCustomTiers: readonly CustomTierConfig[] | null | undefined,
  makeRowKey: () => string = createCustomTierRowKey,
): CustomTierRowDraft[] {
  const saved = (savedCustomTiers ?? []).map(normalizeCustomTierSnapshot);
  const savedById = new Map<string, CustomTierConfig>();
  for (const entry of saved) {
    savedById.set(entry.id, entry);
  }
  const matchedSavedIds = new Set<string>();
  const keptSavedDrafts: CustomTierRowDraft[] = [];
  const unsavedNewDrafts: CustomTierRowDraft[] = [];

  for (const draft of currentDrafts) {
    if (draft.isNew || draft.savedSnapshot === null) {
      unsavedNewDrafts.push(draft);
      continue;
    }
    const match = savedById.get(draft.savedSnapshot.id);
    if (!match) {
      if (isCustomTierDraftDirty(draft)) {
        unsavedNewDrafts.push({ ...draft, isNew: true, savedSnapshot: null });
      }
      continue;
    }
    matchedSavedIds.add(match.id);
    if (isCustomTierDraftDirty(draft)) {
      keptSavedDrafts.push({ ...draft, savedSnapshot: match });
    } else {
      keptSavedDrafts.push({
        ...draft,
        id: match.id,
        provider: match.provider,
        model: match.model,
        preset: match.preset,
        savedSnapshot: match,
      });
    }
  }

  for (const entry of saved) {
    if (matchedSavedIds.has(entry.id)) continue;
    keptSavedDrafts.push({
      rowKey: makeRowKey(),
      id: entry.id,
      provider: entry.provider,
      model: entry.model,
      preset: entry.preset,
      idLocked: true,
      isNew: false,
      savedSnapshot: entry,
    });
  }

  return [...keptSavedDrafts, ...unsavedNewDrafts];
}
