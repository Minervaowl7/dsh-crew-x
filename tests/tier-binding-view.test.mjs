import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const COPY = {
  tierProviderDefault: '默认 · deepseek-official',
  tierModelDefault: (id) => `默认 · ${id}`,
  providerUnknown: '未在当前列表',
  providerUnsupported: '不支持 worker',
  probeVerified: '连通正常',
  probeNoToolCall: '未调用工具',
  probeTimeout: '超时',
  probeRouteError: '路线错误',
  probeFailed: (m) => `失败: ${m}`,
};

const CATALOG = [
  {
    id: 'deepseek-official',
    name: 'DeepSeek',
    models: [
      { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash' },
      { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
    ],
  },
  {
    id: 'workbuddy',
    name: 'WorkBuddy',
    models: [
      { id: 'deepseek-v4.1-flash', name: 'deepseek-v4.1-flash' },
      { id: 'glm-5.3-flash', name: 'glm-5.3-flash' },
    ],
  },
  {
    id: 'deepseek-vision',
    name: 'DeepSeek (Vision)',
    worker_unsupported: true,
    models: [{ id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash ◉' }],
  },
  {
    id: 'empty-prov',
    name: 'Empty',
    models: [],
  },
];

async function loadHelperModule() {
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-tier-view-'));
  const outfile = join(tmp, 'tier-binding-view.mjs');
  await build({
    entryPoints: [join(ROOT, 'src', 'client', 'tier-binding-view.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'silent',
  });
  const mod = await import(pathToFileURL(outfile).href);
  return { mod, cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

test('tier-binding-view selects, patches, fallbacks, and probe formatting', async () => {
  const { mod, cleanup } = await loadHelperModule();
  try {
    const {
      resolveEffectiveBinding,
      providerSelectOptions,
      modelSelectOptions,
      patchForProviderChange,
      patchForModelChange,
      formatProbeOutcome,
    } = mod;

    // 1. Provider options exclude worker_unsupported and preserve unknown saved value.
    const opts = providerSelectOptions(CATALOG, '', COPY);
    assert.deepEqual(opts.map((o) => o.value), ['', 'deepseek-official', 'workbuddy', 'empty-prov']);
    assert.equal(opts.some((o) => o.value === 'deepseek-vision'), false);
    assert.equal(opts[2].label, 'WorkBuddy (workbuddy)');

    const optsWithSaved = providerSelectOptions(CATALOG, 'ollama-local', COPY);
    assert.deepEqual(optsWithSaved.at(-1), { value: 'ollama-local', label: 'ollama-local (未在当前列表)' });

    const optsWithUnsupported = providerSelectOptions(CATALOG, 'deepseek-vision', COPY);
    assert.deepEqual(optsWithUnsupported.at(-1), { value: 'deepseek-vision', label: 'deepseek-vision (不支持 worker)' });

    // 2. Model options list provider's models and preserve custom/unknown saved model.
    const wbModels = modelSelectOptions('flash', CATALOG, { flash_provider: 'workbuddy', flash_model: 'deepseek-v4.1-flash' }, COPY);
    assert.deepEqual(wbModels.map((o) => o.value), ['deepseek-v4.1-flash', 'glm-5.3-flash']);

    const wbEmptyModel = modelSelectOptions('pro', CATALOG, { pro_provider: 'workbuddy', pro_model: '' }, COPY);
    assert.deepEqual(wbEmptyModel.map((o) => o.value), ['', 'deepseek-v4.1-flash', 'glm-5.3-flash']);

    const customSavedModels = modelSelectOptions('pro', CATALOG, { pro_provider: 'workbuddy', pro_model: 'custom-model-x' }, COPY);
    assert.deepEqual(customSavedModels.map((o) => o.value), ['deepseek-v4.1-flash', 'glm-5.3-flash', 'custom-model-x']);

    const emptyProvModels = modelSelectOptions('flash', CATALOG, { flash_provider: 'empty-prov', flash_model: '' }, COPY);
    assert.deepEqual(emptyProvModels, [{ value: '', label: '默认 · deepseek-v4-flash' }]);

    // 3. Provider switch updates model cleanly and clearing restores both fields to ''.
    assert.deepEqual(
      patchForProviderChange('flash', 'workbuddy', CATALOG, { flash_provider: '', flash_model: '' }),
      { flash_provider: 'workbuddy', flash_model: 'deepseek-v4.1-flash' },
    );
    assert.deepEqual(
      patchForProviderChange('pro', 'workbuddy', CATALOG, { pro_provider: 'workbuddy', pro_model: 'glm-5.3-flash' }),
      { pro_provider: 'workbuddy', pro_model: 'glm-5.3-flash' },
    );
    assert.deepEqual(
      patchForProviderChange('flash', '', CATALOG, { flash_provider: 'workbuddy', flash_model: 'deepseek-v4.1-flash' }),
      { flash_provider: '', flash_model: '' },
    );
    assert.deepEqual(
      patchForProviderChange('flash', 'empty-prov', CATALOG, { flash_provider: 'workbuddy', flash_model: 'deepseek-v4.1-flash' }),
      { flash_provider: 'empty-prov', flash_model: '' },
    );
    assert.deepEqual(patchForModelChange('pro', '  glm-5.3-flash  '), { pro_model: 'glm-5.3-flash' });
    assert.deepEqual(patchForModelChange('pro', '   '), { pro_model: '' });

    // 4. Effective binding matches tier-binding semantics.
    assert.deepEqual(resolveEffectiveBinding('flash', {}), { provider: 'deepseek-official', model: 'deepseek-v4-flash', custom: false });
    assert.deepEqual(resolveEffectiveBinding('pro', { pro_provider: 'workbuddy', pro_model: 'glm-5.3-flash' }), {
      provider: 'workbuddy', model: 'glm-5.3-flash', custom: true,
    });

    // 5. Probe outcomes format all statuses clearly, including boolean fallback when status is absent.
    assert.equal(formatProbeOutcome(null, COPY), null);
    assert.equal(formatProbeOutcome({ busy: true, provider: 'workbuddy', model: 'glm-5.3-flash' }, COPY), null);
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { status: 'verified' } }, COPY)?.color, '#3fb950');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { status: 'no_tool_call' } }, COPY)?.color, '#d29922');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { status: 'timeout' } }, COPY)?.text, '超时');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { status: 'route_error' } }, COPY)?.text, '路线错误');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { route_callable: true, tool_call_verified: true } }, COPY)?.color, '#3fb950');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { route_callable: true, tool_call_verified: false } }, COPY)?.color, '#d29922');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', result: { route_callable: false } }, COPY)?.text, '路线错误');
    assert.equal(formatProbeOutcome({ busy: false, provider: 'w', model: 'm', error: 'ECONNREFUSED' }, COPY)?.text, '失败: ECONNREFUSED');
  } finally {
    cleanup();
  }
});

test('custom tiers: D1/D3 validation, collision auto-suffixing, non-empty options, and idLocked/draft lifecycle', async () => {
  const { mod, cleanup } = await loadHelperModule();
  try {
    const {
      MAX_CUSTOM_TIERS,
      MAX_CUSTOM_TIER_ID_LENGTH,
      generateUniqueCustomTierId,
      customTierProviderSelectOptions,
      customTierModelSelectOptions,
      validateCustomTierRow,
      validateCustomTierDrafts,
      createDraftsFromConfig,
      createNewCustomTierDraft,
      isCustomTierDraftDirty,
      updateCustomTierDraftProvider,
      updateCustomTierDraftModel,
      updateCustomTierDraftId,
      unlockCustomTierDraftId,
      updateCustomTierDraftPreset,
      revertCustomTierDraft,
      deleteCustomTierDraft,
      buildCustomTiersSavePayload,
      markCustomTierDraftSaved,
      syncCustomTierDraftsWithConfig,
    } = mod;

    // 1. D3 case-insensitive collision auto-suffixing (including flash/pro & 128-char boundary).
    assert.equal(generateUniqueCustomTierId('glm-5.3-flash', []), 'glm-5.3-flash');
    assert.equal(generateUniqueCustomTierId('glm-5.3-flash', ['GLM-5.3-FLASH']), 'glm-5.3-flash-2');
    assert.equal(
      generateUniqueCustomTierId('glm-5.3-flash', ['glm-5.3-flash', 'GLM-5.3-FLASH-2', 'glm-5.3-flash-3']),
      'glm-5.3-flash-4',
    );
    assert.equal(generateUniqueCustomTierId('Flash', []), 'Flash-2');
    assert.equal(generateUniqueCustomTierId('pro', ['PRO-2']), 'pro-3');

    const long128 = 'a'.repeat(MAX_CUSTOM_TIER_ID_LENGTH);
    const suffixedLong = generateUniqueCustomTierId(long128, [long128.toUpperCase()]);
    assert.equal(suffixedLong.length, MAX_CUSTOM_TIER_ID_LENGTH);
    assert.equal(suffixedLong.endsWith('-2'), true);

    assert.equal(generateUniqueCustomTierId('  my model\tname ', []), 'my-model-name');
    assert.equal(generateUniqueCustomTierId('   ', []), 'custom-tier');

    // 2. Provider/model options omit empty default items.
    const ctProvOpts = customTierProviderSelectOptions(CATALOG, '', COPY);
    assert.deepEqual(ctProvOpts.map((o) => o.value), ['deepseek-official', 'workbuddy', 'empty-prov']);
    assert.equal(ctProvOpts.some((o) => o.value === ''), false);

    const ctProvSaved = customTierProviderSelectOptions(CATALOG, 'ollama-local', COPY);
    assert.deepEqual(ctProvSaved.at(-1), { value: 'ollama-local', label: 'ollama-local (未在当前列表)' });

    const ctModelOpts = customTierModelSelectOptions(CATALOG, 'workbuddy', '');
    assert.deepEqual(ctModelOpts.map((o) => o.value), ['deepseek-v4.1-flash', 'glm-5.3-flash']);
    assert.equal(ctModelOpts.some((o) => o.value === ''), false);

    const ctModelWithUnknown = customTierModelSelectOptions(CATALOG, 'empty-prov', 'llama3.2:latest');
    assert.deepEqual(ctModelWithUnknown, [{ value: 'llama3.2:latest', label: 'llama3.2:latest' }]);

    // 3. D1/D3 row & list validation.
    const validRow = validateCustomTierRow(
      { rowKey: 'r1', id: '  glm-fast  ', provider: ' workbuddy ', model: ' glm-5.3-flash ', preset: '  ' },
      [],
    );
    assert.equal(validRow.valid, true);
    assert.deepEqual(validRow.normalized, {
      id: 'glm-fast',
      provider: 'workbuddy',
      model: 'glm-5.3-flash',
      preset: 'default',
    });

    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: '', provider: 'p', model: 'm', preset: '' }, []).errors.id);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'a'.repeat(129), provider: 'p', model: 'm', preset: '' }, []).errors.id);
    assert.equal(validateCustomTierRow({ rowKey: 'r1', id: 'a'.repeat(128), provider: 'p', model: 'm', preset: '' }, []).valid, true);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'bad id', provider: 'p', model: 'm', preset: '' }, []).errors.id);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'bad\tid', provider: 'p', model: 'm', preset: '' }, []).errors.id);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'FLASH', provider: 'p', model: 'm', preset: '' }, []).errors.id);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'Pro', provider: 'p', model: 'm', preset: '' }, []).errors.id);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'ok', provider: '', model: 'm', preset: '' }, []).errors.provider);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'ok', provider: 'p\n1', model: 'm', preset: '' }, []).errors.provider);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'ok', provider: 'p', model: '', preset: '' }, []).errors.model);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'ok', provider: 'p', model: 'm\u0007', preset: '' }, []).errors.model);
    assert.ok(validateCustomTierRow({ rowKey: 'r1', id: 'ok', provider: 'p', model: 'm', preset: 'pre\u0000' }, []).errors.preset);

    const dupCheck = validateCustomTierDrafts([
      { rowKey: 'k1', id: 'Alpha', provider: 'p', model: 'm', preset: 'default', idLocked: true, isNew: false, savedSnapshot: null },
      { rowKey: 'k2', id: 'alpha', provider: 'p', model: 'm', preset: 'default', idLocked: true, isNew: true, savedSnapshot: null },
    ]);
    assert.equal(dupCheck.valid, false);
    assert.ok(dupCheck.rowErrors.k1.id);
    assert.ok(dupCheck.rowErrors.k2.id);

    const tooMany = Array.from({ length: MAX_CUSTOM_TIERS + 1 }, (_, i) => ({
      rowKey: `k-${i}`,
      id: `tier-${i}`,
      provider: 'p',
      model: 'm',
      preset: 'default',
      idLocked: true,
      isNew: false,
      savedSnapshot: null,
    }));
    const tooManyRes = validateCustomTierDrafts(tooMany);
    assert.equal(tooManyRes.valid, false);
    assert.ok(tooManyRes.listError);

    // 4. Draft lifecycle & idLocked state transitions.
    let seq = 0;
    const nextKey = () => `rk-${++seq}`;
    const saved = createDraftsFromConfig(
      [{ id: 'deepseek-v4-flash', provider: 'deepseek-official', model: 'deepseek-v4-flash', preset: 'standard' }],
      nextKey,
    );
    assert.equal(saved.length, 1);
    assert.equal(saved[0].idLocked, true);
    assert.equal(saved[0].isNew, false);
    assert.equal(isCustomTierDraftDirty(saved[0]), false);

    // New row starts unlocked, picks first available provider + models[0].id, and auto-suffixes on collision.
    const newDraft = createNewCustomTierDraft(saved, CATALOG, nextKey);
    assert.equal(newDraft.idLocked, false);
    assert.equal(newDraft.isNew, true);
    assert.equal(newDraft.provider, 'deepseek-official');
    assert.equal(newDraft.model, 'deepseek-v4-flash');
    assert.equal(newDraft.id, 'deepseek-v4-flash-2');
    assert.equal(newDraft.preset, 'default');

    // Empty catalog produces blank provider/model/id with idLocked: false.
    const emptyDraft = createNewCustomTierDraft([], [], nextKey);
    assert.equal(emptyDraft.idLocked, false);
    assert.equal(emptyDraft.provider, '');
    assert.equal(emptyDraft.model, '');
    assert.equal(emptyDraft.id, '');

    let rows = [...saved, newDraft];
    const rk2 = newDraft.rowKey;

    // Switching provider while unlocked updates model & auto-follows id.
    rows = updateCustomTierDraftProvider(rows, rk2, 'workbuddy', CATALOG);
    assert.equal(rows[1].provider, 'workbuddy');
    assert.equal(rows[1].model, 'deepseek-v4.1-flash');
    assert.equal(rows[1].id, 'deepseek-v4.1-flash');
    assert.equal(rows[1].idLocked, false);

    // Switching model while unlocked updates id.
    rows = updateCustomTierDraftModel(rows, rk2, 'glm-5.3-flash');
    assert.equal(rows[1].model, 'glm-5.3-flash');
    assert.equal(rows[1].id, 'glm-5.3-flash');

    // Manual ID edit locks idLocked = true; subsequent model/provider changes preserve id.
    rows = updateCustomTierDraftId(rows, rk2, 'my-custom-glm');
    assert.equal(rows[1].idLocked, true);
    assert.equal(rows[1].id, 'my-custom-glm');
    rows = updateCustomTierDraftModel(rows, rk2, 'deepseek-v4.1-flash');
    assert.equal(rows[1].model, 'deepseek-v4.1-flash');
    assert.equal(rows[1].id, 'my-custom-glm');

    // Unlock / reset-to-model-name sets idLocked = false and re-syncs id from current model.
    rows = unlockCustomTierDraftId(rows, rk2);
    assert.equal(rows[1].idLocked, false);
    assert.equal(rows[1].id, 'deepseek-v4.1-flash');

    // Save payload & mark saved.
    rows = updateCustomTierDraftPreset(rows, rk2, 'ptc');
    const payload = buildCustomTiersSavePayload(rows, rk2);
    assert.deepEqual(payload, [
      { id: 'deepseek-v4-flash', provider: 'deepseek-official', model: 'deepseek-v4-flash', preset: 'standard' },
      { id: 'deepseek-v4.1-flash', provider: 'workbuddy', model: 'deepseek-v4.1-flash', preset: 'ptc' },
    ]);
    rows = markCustomTierDraftSaved(rows, rk2, payload[1]);
    assert.equal(rows[1].isNew, false);
    assert.equal(rows[1].idLocked, true);
    assert.equal(isCustomTierDraftDirty(rows[1]), false);

    // Escape rollback on edited saved row restores snapshot and idLocked: true.
    rows = updateCustomTierDraftModel(rows, rk2, 'glm-5.3-flash');
    assert.equal(isCustomTierDraftDirty(rows[1]), true);
    rows = revertCustomTierDraft(rows, rk2);
    assert.equal(rows[1].model, 'deepseek-v4.1-flash');
    assert.equal(rows[1].idLocked, true);
    assert.equal(isCustomTierDraftDirty(rows[1]), false);

    // Escape rollback on new unsaved draft removes it.
    const extraNew = createNewCustomTierDraft(rows, CATALOG, nextKey);
    rows = [...rows, extraNew];
    assert.equal(rows.length, 3);
    rows = revertCustomTierDraft(rows, extraNew.rowKey);
    assert.equal(rows.length, 2);

    // Delete & syncCustomTierDraftsWithConfig preserve stable rowKeys and dirty drafts.
    rows = updateCustomTierDraftPreset(rows, rk2, 'minimal');
    const synced = syncCustomTierDraftsWithConfig(rows, [
      { id: 'deepseek-v4-flash', provider: 'deepseek-official', model: 'deepseek-v4-flash', preset: 'cordis' },
      { id: 'deepseek-v4.1-flash', provider: 'workbuddy', model: 'deepseek-v4.1-flash', preset: 'ptc' },
    ], nextKey);
    assert.equal(synced[0].rowKey, saved[0].rowKey);
    assert.equal(synced[0].preset, 'cordis');
    assert.equal(synced[1].rowKey, rk2);
    assert.equal(synced[1].preset, 'minimal'); // dirty edit preserved

    rows = deleteCustomTierDraft(rows, rk2);
    assert.equal(rows.length, 1);
  } finally {
    cleanup();
  }
});
