// Tier -> LLM route binding (src/tier-binding.mjs), issue #10.
//
// The contract these tests pin down is "a blank value is not a configuration".
// Every field here reaches a real dispatch: a tier that resolved to provider
// "" or model "" would not fall back, it would ask the host to route to
// nothing, and the failure would surface deep inside the agent runtime rather
// than at the config call that caused it.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ConfigValidationError,
  DEFAULT_TIER_BINDING,
  MAX_CUSTOM_TIER_ID_LENGTH,
  MAX_CUSTOM_TIERS,
  TIERS,
  configuredBindings,
  describeBindings,
  describeCustomTiers,
  findCustomTier,
  formatAllowedBindings,
  isBindingAllowed,
  isCustomBinding,
  isKnownTier,
  listKnownTiers,
  normalizeCustomTiers,
  resolveTierBinding,
  validateCustomTiers,
} from '../src/tier-binding.mjs';

test('an empty config keeps the shipped DeepSeek routes', () => {
  assert.deepEqual(resolveTierBinding('flash', {}), { provider: 'deepseek-official', model: 'deepseek-v4-flash' });
  assert.deepEqual(resolveTierBinding('pro', {}), { provider: 'deepseek-official', model: 'deepseek-v4-pro' });
  assert.deepEqual(resolveTierBinding('flash'), { ...DEFAULT_TIER_BINDING.flash });
});

test('a bound tier dispatches to the named route', () => {
  const cfg = { flash_provider: 'ollama', flash_model: 'qwen3:8b' };
  assert.deepEqual(resolveTierBinding('flash', cfg), { provider: 'ollama', model: 'qwen3:8b' });
  // Binding one tier must not move the other.
  assert.deepEqual(resolveTierBinding('pro', cfg), { ...DEFAULT_TIER_BINDING.pro });
});

test('provider and model are independent', () => {
  // Same endpoint, different model: naming only the model keeps the provider.
  assert.deepEqual(
    resolveTierBinding('flash', { flash_model: 'deepseek-v4-pro' }),
    { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
  );
  // A gateway serving the same model id: naming only the provider keeps the model.
  assert.deepEqual(
    resolveTierBinding('pro', { pro_provider: 'my-gateway' }),
    { provider: 'my-gateway', model: 'deepseek-v4-pro' },
  );
});

test('blank and whitespace are not configurations — they fall back, never dispatch to ""', () => {
  for (const blank of ['', '   ', '\t', '\n']) {
    const resolved = resolveTierBinding('flash', { flash_provider: blank, flash_model: blank });
    assert.deepEqual(resolved, { ...DEFAULT_TIER_BINDING.flash }, `blank ${JSON.stringify(blank)}`);
    assert.notEqual(resolved.provider, '');
    assert.notEqual(resolved.model, '');
  }
});

test('a configured value is trimmed, so a stray space cannot invent a route', () => {
  assert.deepEqual(
    resolveTierBinding('flash', { flash_provider: '  ollama  ', flash_model: ' qwen3:8b ' }),
    { provider: 'ollama', model: 'qwen3:8b' },
  );
});

test('non-string config values are ignored rather than coerced', () => {
  // A settings surface that writes null/0/false must not produce provider "null".
  for (const junk of [null, undefined, 0, false, 42, {}, []]) {
    assert.deepEqual(
      resolveTierBinding('pro', { pro_provider: junk, pro_model: junk }),
      { ...DEFAULT_TIER_BINDING.pro },
      `junk ${JSON.stringify(junk)}`,
    );
  }
});

test('an unknown tier is refused, not silently defaulted', () => {
  assert.throws(() => resolveTierBinding('turbo', {}), /unknown tier "turbo"/);
  assert.throws(() => resolveTierBinding(undefined, {}), /unknown tier/);
});

test('isCustomBinding reports only a real departure from the default', () => {
  assert.equal(isCustomBinding('flash', {}), false);
  assert.equal(isCustomBinding('flash', { flash_provider: '' }), false);
  assert.equal(isCustomBinding('flash', { flash_provider: 'ollama' }), true);
  assert.equal(isCustomBinding('flash', { flash_model: 'qwen3:8b' }), true);
  // Spelling the default out explicitly is still the default.
  assert.equal(
    isCustomBinding('pro', { pro_provider: 'deepseek-official', pro_model: 'deepseek-v4-pro' }),
    false,
  );
});

test('describeBindings covers every tier and flags the custom ones', () => {
  const view = describeBindings({ flash_provider: 'ollama', flash_model: 'qwen3:8b' });
  assert.deepEqual(Object.keys(view).sort(), [...TIERS].sort());
  assert.equal(view.flash.custom, true);
  assert.equal(view.pro.custom, false);
  assert.equal(view.pro.provider, 'deepseek-official');
});

// ---------- the configured-binding allow list (issue #1) ----------
//
// These helpers turn the user's flash/pro bindings into the ONE set of routes a
// worker may dispatch to. The negative cases are the point: a host DSH instance
// usually has many more models configured than this plugin does, and each of
// these is a way a caller could reach one of them.

test('configuredBindings lists both tiers, deduplicated onto exact pairs', () => {
  // Two distinct routes: both appear, in TIERS order.
  assert.deepEqual(
    configuredBindings({}),
    [
      { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
      { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    ],
  );
  assert.deepEqual(
    configuredBindings({ flash_provider: 'ollama', flash_model: 'qwen3:8b', pro_provider: 'gw', pro_model: 'big' }),
    [{ provider: 'ollama', model: 'qwen3:8b' }, { provider: 'gw', model: 'big' }],
  );
  // The common setup: flash and pro both point at the SAME route. Deduplicated
  // to one entry, so an error message names one allowed route, not two copies.
  const collapsed = configuredBindings({
    flash_provider: 'workbuddy', flash_model: 'deepseek-v4.1-flash',
    pro_provider: 'workbuddy', pro_model: 'deepseek-v4.1-flash',
  });
  assert.equal(collapsed.length, 1, 'identical routes collapse into one entry');
  assert.deepEqual(collapsed[0], { provider: 'workbuddy', model: 'deepseek-v4.1-flash' });
});

test('isBindingAllowed matches the exact pair, never a cross-tier mixture', () => {
  const cfg = {
    flash_provider: 'alpha', flash_model: 'small',
    pro_provider: 'beta', pro_model: 'large',
  };
  // Both configured pairs are allowed.
  assert.equal(isBindingAllowed({ provider: 'alpha', model: 'small' }, cfg), true);
  assert.equal(isBindingAllowed({ provider: 'beta', model: 'large' }, cfg), true);

  // THE cross-product attack: flash's provider stapled onto pro's model.
  // Checking "provider is configured" and "model is configured" separately would
  // accept both of these; the pair check must not.
  assert.equal(isBindingAllowed({ provider: 'alpha', model: 'large' }, cfg), false);
  assert.equal(isBindingAllowed({ provider: 'beta', model: 'small' }, cfg), false);

  // A route nobody configured is refused even when BOTH halves are configured
  // pieces of other pairs.
  assert.equal(isBindingAllowed({ provider: 'alpha', model: 'medium' }, cfg), false);
  assert.equal(isBindingAllowed({ provider: 'gamma', model: 'small' }, cfg), false);

  // The shipped defaults are the allow list when nothing is configured.
  assert.equal(isBindingAllowed({ provider: 'deepseek-official', model: 'deepseek-v4-flash' }, {}), true);
  assert.equal(isBindingAllowed({ provider: 'deepseek-official', model: 'deepseek-v4-pro' }, {}), true);
  assert.equal(isBindingAllowed({ provider: 'codex', model: 'gpt-6.2-astra' }, {}), false);
});

test('isBindingAllowed trims and refuses blank / partial / malformed bindings', () => {
  const cfg = { flash_provider: 'ollama', flash_model: 'qwen3:8b' };
  // Whitespace around a configured value is not a different route.
  assert.equal(isBindingAllowed({ provider: '  ollama  ', model: ' qwen3:8b ' }, cfg), true);

  // Blank or missing halves are never a request (and never "allowed by default").
  for (const binding of [
    { provider: '', model: 'qwen3:8b' },
    { provider: 'ollama', model: '' },
    { provider: '   ', model: '   ' },
    { provider: 'ollama' },
    { model: 'qwen3:8b' },
    {},
    null,
    undefined,
  ]) {
    assert.equal(isBindingAllowed(binding, cfg), false, `blank/partial ${JSON.stringify(binding)}`);
  }
  // Non-string halves are not silently coerced into a route.
  for (const junk of [42, true, {}, [], () => {}]) {
    assert.equal(isBindingAllowed({ provider: junk, model: 'qwen3:8b' }, cfg), false, `junk provider ${typeof junk}`);
    assert.equal(isBindingAllowed({ provider: 'ollama', model: junk }, cfg), false, `junk model ${typeof junk}`);
  }
  // A config with no readable bindings still allows the shipped defaults.
  assert.equal(isBindingAllowed({ provider: 'deepseek-official', model: 'deepseek-v4-flash' }, { flash_provider: '', flash_model: '' }), true);
});

test('formatAllowedBindings renders provider/model pairs for a refusal message', () => {
  assert.deepEqual(formatAllowedBindings({}), [
    'deepseek-official/deepseek-v4-flash',
    'deepseek-official/deepseek-v4-pro',
  ]);
  assert.deepEqual(formatAllowedBindings({ flash_provider: 'ollama', flash_model: 'qwen3:8b' }), [
    'ollama/qwen3:8b',
    'deepseek-official/deepseek-v4-pro',
  ]);
  // Deduplicated exactly like configuredBindings, since it IS that list rendered.
  assert.deepEqual(
    formatAllowedBindings({ flash_provider: 'w', flash_model: 'm', pro_provider: 'w', pro_model: 'm' }),
    ['w/m'],
  );
});

// ---------- custom_tiers (v0.5.0 Wave 1) ----------

test('validateCustomTiers enforces schema, reserved names, control chars, length bounds, and D1 case-insensitive uniqueness', () => {
  assert.equal(MAX_CUSTOM_TIERS, 64);
  assert.equal(MAX_CUSTOM_TIER_ID_LENGTH, 128);
  assert.deepEqual(validateCustomTiers(undefined), []);
  assert.deepEqual(validateCustomTiers([]), []);

  // Allows `.`, `:`, `/`, `-`, trims fields, preserves original casing, defaults empty/missing preset
  const valid = validateCustomTiers([
    { id: '  ollama/Qwen3:8b-v1.5  ', provider: '  ollama  ', model: '  qwen3:8b  ' },
    { id: 'a'.repeat(128), provider: 'gw', model: 'm', preset: '   ' },
    { id: 'team-alpha', provider: 'p', model: 'm2', preset: '  reviewer  ' },
  ]);
  assert.deepEqual(valid, [
    { id: 'ollama/Qwen3:8b-v1.5', provider: 'ollama', model: 'qwen3:8b', preset: 'default' },
    { id: 'a'.repeat(128), provider: 'gw', model: 'm', preset: 'default' },
    { id: 'team-alpha', provider: 'p', model: 'm2', preset: 'reviewer' },
  ]);

  // Max 64 entries allowed; 65 rejected
  const exactly64 = Array.from({ length: 64 }, (_, i) => ({ id: `t-${i}`, provider: 'p', model: `m-${i}`, preset: 'default' }));
  assert.equal(validateCustomTiers(exactly64).length, 64);
  assert.throws(
    () => validateCustomTiers([...exactly64, { id: 't-64', provider: 'p', model: 'm-64', preset: 'default' }]),
    (err) => err instanceof ConfigValidationError && err.code === 'INVALID_CONFIG',
  );

  // Reserved names (case-insensitive)
  for (const reserved of ['flash', 'Flash', 'FLASH', 'pro', 'Pro', 'PRO']) {
    assert.throws(
      () => validateCustomTiers([{ id: reserved, provider: 'p', model: 'm', preset: 'default' }]),
      (err) => err instanceof ConfigValidationError && err.code === 'INVALID_CONFIG' && /reserved/i.test(err.message),
      `reserved ${reserved}`,
    );
  }

  // D1 case-insensitive duplicate rejection
  assert.throws(
    () => validateCustomTiers([
      { id: 'Qwen3', provider: 'p1', model: 'm1', preset: 'default' },
      { id: 'qwen3', provider: 'p2', model: 'm2', preset: 'default' },
    ]),
    (err) => err instanceof ConfigValidationError && err.code === 'INVALID_CONFIG' && /duplicates/i.test(err.message),
  );

  // Whitespace, control chars (\u0000, C0/DEL/C1), length >128, non-array, non-object
  for (const bad of [
    null,
    'str',
    {},
    [null],
    [[]],
    [{ id: '', provider: 'p', model: 'm' }],
    [{ id: '   ', provider: 'p', model: 'm' }],
    [{ id: 'a b', provider: 'p', model: 'm' }],
    [{ id: 'a\tb', provider: 'p', model: 'm' }],
    [{ id: 'a\nb', provider: 'p', model: 'm' }],
    [{ id: 'a\u0000b', provider: 'p', model: 'm' }],
    [{ id: '\u007F', provider: 'p', model: 'm' }],
    [{ id: '\u009F', provider: 'p', model: 'm' }],
    [{ id: 'a'.repeat(129), provider: 'p', model: 'm' }],
    [{ id: 'ok', provider: '', model: 'm' }],
    [{ id: 'ok', provider: 'p\u0000', model: 'm' }],
    [{ id: 'ok', provider: 'p', model: '' }],
    [{ id: 'ok', provider: 'p', model: 'm\u001F' }],
    [{ id: 'ok', provider: 'p', model: 'm', preset: 123 }],
    [{ id: 'ok', provider: 'p', model: 'm', preset: 'bad\u0000' }],
  ]) {
    assert.throws(
      () => validateCustomTiers(bad),
      (err) => err instanceof ConfigValidationError && err.code === 'INVALID_CONFIG',
      `expected rejection for ${JSON.stringify(bad)}`,
    );
  }
});

test('normalizeCustomTiers skips invalid/reserved/control-char/case-dupe entries and caps at 64 without throwing', () => {
  assert.deepEqual(normalizeCustomTiers(undefined), []);
  assert.deepEqual(normalizeCustomTiers(null), []);
  assert.deepEqual(normalizeCustomTiers('bad'), []);

  const normalized = normalizeCustomTiers([
    'not-an-object',
    null,
    { id: 'Flash', provider: 'p', model: 'm' },
    { id: 'PRO', provider: 'p', model: 'm' },
    { id: 'bad\u0000', provider: 'p', model: 'm' },
    { id: 'bad space', provider: 'p', model: 'm' },
    { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: null },
    { id: 'qwen3', provider: 'other', model: 'other', preset: 'ignored' },
    { id: 'good.2', provider: 'gw', model: 'm2', preset: '  fast  ' },
  ]);
  assert.deepEqual(normalized, [
    { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: 'default' },
    { id: 'good.2', provider: 'gw', model: 'm2', preset: 'fast' },
  ]);

  const overLimit = Array.from({ length: 70 }, (_, i) => ({ id: `t-${i}`, provider: 'p', model: `m-${i}` }));
  assert.equal(normalizeCustomTiers(overLimit).length, 64);
});

test('findCustomTier, isKnownTier, listKnownTiers, resolveTierBinding, isCustomBinding, describeBindings, describeCustomTiers', () => {
  const cfg = {
    flash_provider: 'deepseek-official',
    flash_model: 'deepseek-v4-flash',
    custom_tiers: [
      { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: 'local' },
      { id: 'flash', provider: 'evil', model: 'evil', preset: 'evil' }, // skipped by normalization
    ],
  };

  assert.deepEqual([...TIERS], ['flash', 'pro']);
  assert.deepEqual(findCustomTier('Qwen3', cfg), { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: 'local' });
  assert.equal(findCustomTier('qwen3', cfg), undefined);
  assert.equal(findCustomTier('flash', cfg), undefined);
  assert.equal(findCustomTier('', cfg), undefined);

  assert.equal(isKnownTier('flash', cfg), true);
  assert.equal(isKnownTier('pro', cfg), true);
  assert.equal(isKnownTier('Qwen3', cfg), true);
  assert.equal(isKnownTier('qwen3', cfg), false);
  assert.equal(isKnownTier('unknown', cfg), false);
  assert.equal(isKnownTier(null, cfg), false);

  assert.deepEqual(listKnownTiers(cfg), ['flash', 'pro', 'Qwen3']);

  assert.deepEqual(resolveTierBinding('Qwen3', cfg), { provider: 'ollama', model: 'qwen3:8b' });
  assert.equal(isCustomBinding('Qwen3', cfg), true);
  assert.throws(() => resolveTierBinding('qwen3', cfg), /unknown tier "qwen3"/);

  // Backward-compat: describeBindings returns ONLY { flash, pro }.
  const builtInView = describeBindings(cfg);
  assert.deepEqual(Object.keys(builtInView).sort(), ['flash', 'pro']);

  // describeCustomTiers returns explicit_opt_in: true metadata.
  assert.deepEqual(describeCustomTiers(cfg), [
    { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: 'local', explicit_opt_in: true },
  ]);
});

test('configuredBindings & isBindingAllowed include custom_tiers exact pairs and block cross-slot mixing', () => {
  const cfg = {
    flash_provider: 'alpha',
    flash_model: 'small',
    pro_provider: 'beta',
    pro_model: 'large',
    custom_tiers: [
      { id: 'local-qwen', provider: 'ollama', model: 'qwen3:8b', preset: 'default' },
      { id: 'dup-of-flash', provider: 'alpha', model: 'small', preset: 'custom' },
      { id: 'cloud-sonnet', provider: 'anthropic', model: 'sonnet', preset: 'default' },
    ],
  };

  assert.deepEqual(configuredBindings(cfg), [
    { provider: 'alpha', model: 'small' },
    { provider: 'beta', model: 'large' },
    { provider: 'ollama', model: 'qwen3:8b' },
    { provider: 'anthropic', model: 'sonnet' },
  ]);
  assert.deepEqual(formatAllowedBindings(cfg), [
    'alpha/small',
    'beta/large',
    'ollama/qwen3:8b',
    'anthropic/sonnet',
  ]);

  assert.equal(isBindingAllowed({ provider: 'ollama', model: 'qwen3:8b' }, cfg), true);
  assert.equal(isBindingAllowed({ provider: 'anthropic', model: 'sonnet' }, cfg), true);

  // Cross-slot mixing between built-in and custom tiers, or across custom tiers, must be refused.
  assert.equal(isBindingAllowed({ provider: 'alpha', model: 'qwen3:8b' }, cfg), false);
  assert.equal(isBindingAllowed({ provider: 'ollama', model: 'large' }, cfg), false);
  assert.equal(isBindingAllowed({ provider: 'ollama', model: 'sonnet' }, cfg), false);
  assert.equal(isBindingAllowed({ provider: 'anthropic', model: 'qwen3:8b' }, cfg), false);
});
