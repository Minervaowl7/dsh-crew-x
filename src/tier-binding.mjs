// @ts-check
// Which LLM route a worker tier dispatches to.
//
// Historically each tier was two constants: provider "deepseek-official" plus
// deepseek-v4-flash / deepseek-v4-pro. A user who had already configured
// another route in DSH — a local Ollama server is the motivating case
// (issue #10) — had no way to send workers to it, even though the dispatch
// path already hands {provider, model} to the host and the host resolves the
// provider id itself.
//
// This module is the one place that answers "tier -> route". It deliberately
// does NOT define providers: a provider is configured once, in DSH, and named
// here. That keeps one configuration surface instead of three (DSH's own
// provider settings, this plugin's custom-provider list for the vision route,
// and a third one for workers).

/** @typedef {import('./types.d.ts').CustomTierConfig} CustomTierConfig */
/** @typedef {import('./types.d.ts').TierBinding} TierBinding */
/** @typedef {import('./types.d.ts').TierName} TierName */
/** @typedef {import('./types.d.ts').GlobalConfig} GlobalConfig */

export const MAX_CUSTOM_TIERS = 64;
export const MAX_CUSTOM_TIER_ID_LENGTH = 128;

const CUSTOM_TIER_ID_RE = /^[^\s\u0000-\u001F\u007F-\u009F]+$/u;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/u;

/** Structured config validation failure. */
export class ConfigValidationError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string }} [options]
   */
  constructor(message, { code = 'INVALID_CONFIG' } = {}) {
    super(message);
    this.name = 'ConfigValidationError';
    this.code = code;
  }
}

/** The built-in DeepSeek route for each tier — the behaviour before #10. */
export const DEFAULT_TIER_BINDING = Object.freeze({
  flash: Object.freeze({ provider: 'deepseek-official', model: 'deepseek-v4-flash' }),
  pro: Object.freeze({ provider: 'deepseek-official', model: 'deepseek-v4-pro' }),
});

export const TIERS = Object.freeze(['flash', 'pro']);

/** A configured value counts only when it is a non-blank string. */
function configured(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/**
 * Validate and normalize one `custom_tiers` entry without mutating input.
 * @param {unknown} entry
 * @param {number} index
 * @returns {{ ok: true, value: CustomTierConfig } | { ok: false, reason: string }}
 */
function parseCustomTierEntry(entry, index) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    return { ok: false, reason: `custom_tiers[${index}] must be an object` };
  }
  const obj = /** @type {Record<string, unknown>} */ (entry);

  if (typeof obj.id !== 'string') {
    return { ok: false, reason: `custom_tiers[${index}].id must be a string` };
  }
  const id = obj.id.trim();
  if (id.length < 1 || id.length > MAX_CUSTOM_TIER_ID_LENGTH) {
    return { ok: false, reason: `custom_tiers[${index}].id must be 1..${MAX_CUSTOM_TIER_ID_LENGTH} characters` };
  }
  if (!CUSTOM_TIER_ID_RE.test(id)) {
    return { ok: false, reason: `custom_tiers[${index}].id contains forbidden whitespace or control characters` };
  }
  const lowerId = id.toLowerCase();
  if (lowerId === 'flash' || lowerId === 'pro') {
    return { ok: false, reason: `custom_tiers[${index}].id ${JSON.stringify(id)} is reserved (cannot be "flash" or "pro")` };
  }

  if (typeof obj.provider !== 'string') {
    return { ok: false, reason: `custom_tiers[${index}].provider must be a string` };
  }
  const provider = obj.provider.trim();
  if (provider === '') {
    return { ok: false, reason: `custom_tiers[${index}].provider must be non-empty` };
  }
  if (CONTROL_CHARS_RE.test(provider)) {
    return { ok: false, reason: `custom_tiers[${index}].provider contains forbidden control characters` };
  }

  if (typeof obj.model !== 'string') {
    return { ok: false, reason: `custom_tiers[${index}].model must be a string` };
  }
  const model = obj.model.trim();
  if (model === '') {
    return { ok: false, reason: `custom_tiers[${index}].model must be non-empty` };
  }
  if (CONTROL_CHARS_RE.test(model)) {
    return { ok: false, reason: `custom_tiers[${index}].model contains forbidden control characters` };
  }

  let preset = 'default';
  if (obj.preset !== undefined && obj.preset !== null) {
    if (typeof obj.preset !== 'string') {
      return { ok: false, reason: `custom_tiers[${index}].preset must be a string` };
    }
    const trimmedPreset = obj.preset.trim();
    if (trimmedPreset !== '') {
      if (CONTROL_CHARS_RE.test(trimmedPreset)) {
        return { ok: false, reason: `custom_tiers[${index}].preset contains forbidden control characters` };
      }
      preset = trimmedPreset;
    }
  }

  return { ok: true, value: { id, provider, model, preset } };
}

/**
 * Strictly validate and normalize `custom_tiers` for config writes.
 * Throws `ConfigValidationError` (`code: 'INVALID_CONFIG'`) on invalid input.
 * @param {unknown} raw
 * @returns {CustomTierConfig[]}
 */
export function validateCustomTiers(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new ConfigValidationError('custom_tiers must be an array');
  }
  if (raw.length > MAX_CUSTOM_TIERS) {
    throw new ConfigValidationError(`custom_tiers must have at most ${MAX_CUSTOM_TIERS} entries (got ${raw.length})`);
  }
  /** @type {CustomTierConfig[]} */
  const out = [];
  const seenIds = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    const parsed = parseCustomTierEntry(raw[i], i);
    if (!parsed.ok) {
      throw new ConfigValidationError(/** @type {{ ok: false, reason: string }} */ (parsed).reason);
    }
    const lowerId = parsed.value.id.toLowerCase();
    if (seenIds.has(lowerId)) {
      throw new ConfigValidationError(
        `custom_tiers[${i}].id ${JSON.stringify(parsed.value.id)} duplicates an earlier custom tier (case-insensitive)`,
      );
    }
    seenIds.add(lowerId);
    out.push(parsed.value);
  }
  return out;
}

/**
 * Leniently normalize `custom_tiers` for disk reads: skips non-object, invalid,
 * reserved-name, control-char, or case-insensitive duplicate entries (keeping
 * the first valid entry) and caps at 64 entries without throwing.
 * @param {unknown} raw
 * @returns {CustomTierConfig[]}
 */
export function normalizeCustomTiers(raw) {
  if (!Array.isArray(raw)) return [];
  /** @type {CustomTierConfig[]} */
  const out = [];
  const seenIds = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    if (out.length >= MAX_CUSTOM_TIERS) break;
    const parsed = parseCustomTierEntry(raw[i], i);
    if (!parsed.ok) continue;
    const lowerId = parsed.value.id.toLowerCase();
    if (seenIds.has(lowerId)) continue;
    seenIds.add(lowerId);
    out.push(parsed.value);
  }
  return out;
}

/**
 * Find a configured custom tier entry by exact tier id.
 * @param {string} tier
 * @param {Partial<GlobalConfig>} [config]
 * @returns {CustomTierConfig | undefined}
 */
export function findCustomTier(tier, config = {}) {
  if (typeof tier !== 'string' || tier === '') return undefined;
  return normalizeCustomTiers(config?.custom_tiers).find((entry) => entry.id === tier);
}

/**
 * True when `tier` is either a built-in tier ('flash' | 'pro') or a configured custom tier id.
 * @param {unknown} tier
 * @param {Partial<GlobalConfig>} [config]
 * @returns {boolean}
 */
export function isKnownTier(tier, config = {}) {
  return typeof tier === 'string' && (TIERS.includes(tier) || Boolean(findCustomTier(tier, config)));
}

/**
 * List all known tier ids (`TIERS` followed by normalized custom tier ids).
 * @param {Partial<GlobalConfig>} [config]
 * @returns {string[]}
 */
export function listKnownTiers(config = {}) {
  return [...TIERS, ...normalizeCustomTiers(config?.custom_tiers).map((entry) => entry.id)];
}

/**
 * Describe configured custom tiers with `explicit_opt_in: true`.
 * @param {Partial<GlobalConfig>} [config]
 * @returns {Array<CustomTierConfig & { explicit_opt_in: true }>}
 */
export function describeCustomTiers(config = {}) {
  return normalizeCustomTiers(config?.custom_tiers).map((entry) => ({
    id: entry.id,
    provider: entry.provider,
    model: entry.model,
    preset: entry.preset,
    explicit_opt_in: true,
  }));
}

/**
 * Resolve one tier against a config object.
 *
 * Provider and model are resolved INDEPENDENTLY for built-in tiers, so naming
 * only a model keeps the default provider (the common "same endpoint, different
 * model" case) and naming only a provider keeps the tier's model id (an
 * OpenAI-compatible gateway that serves the same model name). A blank value is
 * not a configuration — it falls back rather than dispatching to "".
 * Custom tiers resolve from `config.custom_tiers` via `findCustomTier`.
 * @param {TierName|string} tier
 * @param {Partial<GlobalConfig>} [config]
 * @returns {TierBinding}
 */
export function resolveTierBinding(tier, config = {}) {
  if (typeof tier === 'string' && Object.hasOwn(DEFAULT_TIER_BINDING, tier)) {
    const fallback = DEFAULT_TIER_BINDING[tier];
    return {
      provider: configured(config[`${tier}_provider`]) ?? fallback.provider,
      model: configured(config[`${tier}_model`]) ?? fallback.model,
    };
  }
  const custom = typeof tier === 'string' ? findCustomTier(tier, config) : undefined;
  if (custom !== undefined) {
    return {
      provider: custom.provider,
      model: custom.model,
    };
  }
  throw new Error(`unknown tier "${tier}" (expected: ${listKnownTiers(config).join(', ')})`);
}

/** True when this tier dispatches somewhere other than the shipped default. */
export function isCustomBinding(tier, config = {}) {
  const resolved = resolveTierBinding(tier, config);
  if (typeof tier === 'string' && Object.hasOwn(DEFAULT_TIER_BINDING, tier)) {
    const fallback = DEFAULT_TIER_BINDING[tier];
    return resolved.provider !== fallback.provider || resolved.model !== fallback.model;
  }
  return true;
}

/** Both built-in tiers at once, for config views. */
export function describeBindings(config = {}) {
  const out = {};
  for (const tier of TIERS) {
    out[tier] = { ...resolveTierBinding(tier, config), custom: isCustomBinding(tier, config) };
  }
  return out;
}

// ---------- the configured-binding allow list (issue #1) ----------
//
// The ONLY routes a worker may dispatch to are the ones this plugin's own
// config resolves: `<tier>_provider` / `<tier>_model` for flash and pro, plus
// configured `custom_tiers`. A host may expose dozens of other models (it is a
// general-purpose DSH instance), and an MCP client must not be able to route a
// worker onto one of them by passing an explicit `provider`/`model`, by probing
// it, or by rewriting the binding.
//
// These three helpers are the whole policy. They are pure, they never mutate
// `config`, and they deliberately sit BESIDE resolveTierBinding — that resolver
// is a CRITICAL, heavily-depended-on symbol and its contract is unchanged.

/** `provider\0model` — one exact pair, the unit of the allow list. */
function bindingKey(binding) {
  return `${binding.provider}\u0000${binding.model}`;
}

/**
 * Every `{provider, model}` this config configures, deduplicated.
 *
 * Both tiers that resolve to the same route collapse into ONE entry (the
 * common "flash and pro both point at deepseek-v4.1-flash" setup), so an error
 * message lists one allowed route rather than two identical ones.
 */
export function configuredBindings(config = {}) {
  const seen = new Set();
  const out = [];
  for (const tier of TIERS) {
    const binding = resolveTierBinding(tier, config);
    const key = bindingKey(binding);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ provider: binding.provider, model: binding.model });
  }
  for (const entry of normalizeCustomTiers(config?.custom_tiers)) {
    const key = bindingKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ provider: entry.provider, model: entry.model });
  }
  return out;
}

/**
 * True only for an EXACT `(provider, model)` pair this config configures.
 *
 * The pair is matched as a pair on purpose: checking "provider is configured"
 * and "model is configured" separately would accept the cross-product, i.e. it
 * would let a caller staple flash's provider onto pro's model and dispatch to a
 * route nobody ever configured. Blank/whitespace values are not a request.
 */
export function isBindingAllowed(binding, config = {}) {
  const provider = typeof binding?.provider === 'string' ? binding.provider.trim() : '';
  const model = typeof binding?.model === 'string' ? binding.model.trim() : '';
  if (provider === '' || model === '') return false;
  const wanted = bindingKey({ provider, model });
  return configuredBindings(config).some((allowed) => bindingKey(allowed) === wanted);
}

/** `["provider/model", ...]` for an operator-facing refusal message. */
export function formatAllowedBindings(config = {}) {
  return configuredBindings(config).map((binding) => `${binding.provider}/${binding.model}`);
}
