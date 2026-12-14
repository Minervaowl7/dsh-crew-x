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

/** @typedef {import('./types.d.ts').TierBinding} TierBinding */
/** @typedef {import('./types.d.ts').TierName} TierName */
/** @typedef {import('./types.d.ts').GlobalConfig} GlobalConfig */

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
 * Resolve one tier against a config object.
 *
 * Provider and model are resolved INDEPENDENTLY, so naming only a model keeps
 * the default provider (the common "same endpoint, different model" case) and
 * naming only a provider keeps the tier's model id (an OpenAI-compatible
 * gateway that serves the same model name). A blank value is not a
 * configuration — it falls back rather than dispatching to "".
 * @param {TierName|string} tier
 * @param {Partial<GlobalConfig>} [config]
 * @returns {TierBinding}
 */
export function resolveTierBinding(tier, config = {}) {
  const fallback = DEFAULT_TIER_BINDING[tier];
  if (fallback === undefined) {
    throw new Error(`unknown tier "${tier}" (expected: ${TIERS.join(', ')})`);
  }
  return {
    provider: configured(config[`${tier}_provider`]) ?? fallback.provider,
    model: configured(config[`${tier}_model`]) ?? fallback.model,
  };
}

/** True when this tier dispatches somewhere other than the shipped default. */
export function isCustomBinding(tier, config = {}) {
  const resolved = resolveTierBinding(tier, config);
  const fallback = DEFAULT_TIER_BINDING[tier];
  return resolved.provider !== fallback.provider || resolved.model !== fallback.model;
}

/** Both tiers at once, for config views. */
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
// config resolves: `<tier>_provider` / `<tier>_model` for flash and pro. A host
// may expose dozens of other models (it is a general-purpose DSH instance), and
// an MCP client must not be able to route a worker onto one of them by passing
// an explicit `provider`/`model`, by probing it, or by rewriting the binding.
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
