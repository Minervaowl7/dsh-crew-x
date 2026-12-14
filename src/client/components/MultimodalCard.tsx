import { useState } from 'react';
import { VISION_MODELS, type Copy } from '../copy';
import type { CrewConfigState } from '../hooks/useCrewConfig';
import { S } from '../styles';
import {
  errorMessage,
  type ClientGetFn,
  type ClientPostFn,
  type CrewConfig,
  type CustomProvider,
  type ProviderTestStep,
} from '../types';
import { CustomSelect } from './CustomSelect';
import { CardBlock } from './SettingsPrimitives';

interface ProviderFormState {
  originalId?: string;
  name: string;
  type: 'api' | 'cli';
  models: string;
  base_url: string;
  api_key: string;
  imagegen_model: string;
  vision_command: string;
  imagegen_command: string;
}

const RESERVED_IDS = ['claude-code', 'codex', 'grok', 'agy', 'off', 'custom', 'default'];

export function MultimodalCard({
  copy,
  cfg,
  busy,
  setBusy,
  setNotice,
  get,
  post,
}: {
  copy: Copy;
  cfg: CrewConfigState;
  busy: boolean;
  setBusy: (v: boolean) => void;
  setNotice: (msg: string) => void;
  get: ClientGetFn;
  post: ClientPostFn;
}) {
  const { config, setConfig, applyPatch, field } = cfg;
  const [dynModels, setDynModels] = useState<Record<string, Array<{ value: string; label?: string }>>>({});
  const [provForm, setProvForm] = useState<ProviderFormState | null>(null);
  const [modelAdd, setModelAdd] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ key: string; ok?: boolean; steps?: ProviderTestStep[]; error?: string; busy: boolean } | null>(null);

  if (!config) return null;

  const customProviders: CustomProvider[] = config.custom_providers ?? [];
  const extraModels: Record<string, string[]> = config.extra_models ?? {};
  const provType = (p: CustomProvider): 'api' | 'cli' => p.type ?? ((p.vision_command || p.imagegen_command) ? 'cli' : 'api');
  const canSee = (p: CustomProvider) => (provType(p) === 'cli' ? !!p.vision_command : !!p.base_url && (p.models?.length ?? 0) > 0);
  const canDraw = (p: CustomProvider) => (provType(p) === 'cli' ? !!p.imagegen_command : !!p.base_url && !!String(p.imagegen_model ?? '').trim());

  const visionProviderOptions = [
    { value: 'claude-code' }, { value: 'codex' }, { value: 'grok' }, { value: 'agy' },
    ...customProviders.filter(canSee).map((p) => ({ value: p.id, label: p.name || p.id })),
    { value: 'off' },
  ];
  const imagegenProviderOptions = [
    { value: 'codex' }, { value: 'agy', label: 'agy (nano banana)' }, { value: 'grok', label: 'grok (imagine)' },
    ...customProviders.filter(canDraw).map((p) => ({ value: p.id, label: p.name || p.id })),
    { value: 'off' },
  ];
  const visionModelOptions = (() => {
    if (!config) return [];
    const p = config.vision_provider;
    const custom = customProviders.find((c) => c.id === p);
    const base: Array<{ value: string; label?: string }> = custom
      ? [{ value: 'default' }, ...(custom.models ?? []).map((m: string) => ({ value: m }))]
      : dynModels[p] ?? (VISION_MODELS[p] ?? ['default']).map((m) => ({ value: m }));
    const extras = (extraModels[p] ?? []).filter((m) => !base.some((o) => o.value === m)).map((m) => ({ value: m }));
    return [...base, ...extras];
  })();

  const commitModelAdd = () => {
    const m = (modelAdd ?? '').trim();
    setModelAdd(null);
    if (m === '' || !config) return;
    const p = config.vision_provider;
    const cur = extraModels[p] ?? [];
    const nextExtra = { ...extraModels, [p]: cur.includes(m) ? cur : [...cur, m] };
    setConfig((c) => (c ? { ...c, extra_models: nextExtra, vision_model: m } : c));
    void applyPatch({ extra_models: nextExtra, vision_model: m });
  };

  const removeCurrentModel = () => {
    if (!config) return;
    const p = config.vision_provider;
    const m = config.vision_model;
    const nextExtra = { ...extraModels, [p]: (extraModels[p] ?? []).filter((x) => x !== m) };
    const fallback = visionModelOptions.find((o) => o.value !== m)?.value ?? 'default';
    setConfig((c) => (c ? { ...c, extra_models: nextExtra, vision_model: fallback } : c));
    void applyPatch({ extra_models: nextExtra, vision_model: fallback });
  };

  const saveProviderForm = () => {
    if (!provForm || !config) return;
    const name = provForm.name.trim();
    if (name === '') { setNotice(copy.needName); return; }
    const models = provForm.models.split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean);
    const vision_command = provForm.vision_command.trim();
    const imagegen_command = provForm.imagegen_command.trim();
    if (provForm.type === 'cli') {
      if (vision_command === '' && imagegen_command === '') { setNotice(copy.needCmd); return; }
    } else {
      if (provForm.base_url.trim() === '') { setNotice(copy.needBaseUrl); return; }
      if (models.length === 0) { setNotice(copy.needModels); return; }
    }
    let id = provForm.originalId;
    if (!id) {
      const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'provider';
      id = base;
      let n = 2;
      while (RESERVED_IDS.includes(id) || customProviders.some((p) => p.id === id)) id = `${base}-${n++}`;
    }
    const entry: CustomProvider = provForm.type === 'api'
      ? {
        id, name, type: 'api', models,
        base_url: provForm.base_url.trim(),
        api_key: provForm.api_key,
        imagegen_model: provForm.imagegen_model.trim(),
      }
      : { id, name, type: 'cli', models, vision_command, imagegen_command };
    const next = provForm.originalId
      ? customProviders.map((p) => (p.id === provForm.originalId ? entry : p))
      : [...customProviders, entry];
    field('custom_providers', next);
    setProvForm(null);
  };

  const runProviderTest = (key: string, entry: CustomProvider) => {
    setTestResult({ key, busy: true });
    void post<{ ok?: boolean; result?: { ok: boolean; steps?: ProviderTestStep[] }; error?: string }>('/provider-test', entry)
      .then((r) => setTestResult(r.ok && r.result
        ? { key, busy: false, ok: r.result.ok, steps: r.result.steps }
        : { key, busy: false, ok: false, error: r.error }))
      .catch((e) => setTestResult({ key, busy: false, ok: false, error: errorMessage(e) }));
  };

  /** Shared renderer for a test outcome under the button that triggered it. */
  const testReport = (key: string) => {
    if (!testResult || testResult.key !== key) return null;
    if (testResult.busy) return <div style={{ fontSize: 11.5, opacity: 0.6 }}>{copy.testing}</div>;
    return (
      <div style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ color: testResult.ok ? '#3fb950' : '#f85149' }}>
          {testResult.ok ? `✓ ${copy.testPass}` : `✗ ${copy.testFail}`}
        </span>
        {testResult.error && <span style={{ opacity: 0.7, wordBreak: 'break-all' as const }}>{testResult.error}</span>}
        {(testResult.steps ?? []).map((st, i) => (
          <span key={i} style={{ opacity: 0.7, wordBreak: 'break-all' as const }}>
            <span style={{ color: st.ok ? '#3fb950' : '#f85149' }}>{st.ok ? '✓' : '✗'}</span> {st.name}: {st.detail}
          </span>
        ))}
      </div>
    );
  };

  const deleteProvider = (id: string) => {
    if (!config) return;
    const patch: Partial<CrewConfig> = { custom_providers: customProviders.filter((p) => p.id !== id) };
    if (config.vision_provider === id) { patch.vision_provider = 'claude-code'; patch.vision_model = 'haiku'; }
    if (config.imagegen_provider === id) patch.imagegen_provider = 'codex';
    setConfig((c) => (c ? { ...c, ...patch } : c));
    void applyPatch(patch);
  };

  return (
    <>
      <CardBlock
        text={copy.cardMM}
        fields={(
          <>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.visionProvider}</span>
              <CustomSelect
                value={config.vision_provider}
                onChange={(p) => {
                  const custom = customProviders.find((c) => c.id === p);
                  const m = custom ? (custom.models?.[0] ?? 'default') : (VISION_MODELS[p] ?? ['default'])[0];
                  setModelAdd(null);
                  setConfig((c) => (c ? { ...c, vision_provider: p, vision_model: m } : c));
                  void applyPatch({ vision_provider: p, vision_model: m });
                  if ((p === 'grok' || p === 'agy') && !dynModels[p]) {
                    void get<{ ok?: boolean; models?: Array<{ value: string; label?: string }> }>(`/vision-models?provider=${p}`).then((r) => {
                      const models = r.models;
                      if (r.ok && models) setDynModels((d) => ({ ...d, [p]: models }));
                    }).catch(() => {});
                  }
                }}
                options={visionProviderOptions}
              />
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.visionModel}</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {modelAdd === null ? (
                  <CustomSelect value={config.vision_model} onChange={(v) => field('vision_model', v)}
                    options={visionModelOptions} />
                ) : (
                  <input
                    autoFocus
                    style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                    value={modelAdd}
                    placeholder={copy.modelPlaceholder}
                    onChange={(e) => setModelAdd(e.target.value)}
                    onBlur={commitModelAdd}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setModelAdd(null);
                    }}
                  />
                )}
                {modelAdd === null && (config.vision_provider === 'grok' || config.vision_provider === 'agy') && (
                  <button
                    type="button"
                    title={copy.refreshModels}
                    disabled={busy}
                    style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                    onClick={() => {
                      const p = config.vision_provider;
                      setBusy(true);
                      void get<{ ok?: boolean; models?: Array<{ value: string; label?: string }> }>(`/vision-models?provider=${p}&refresh=1`)
                        .then((r) => {
                          const models = r.models;
                          if (r.ok && models) setDynModels((d) => ({ ...d, [p]: models }));
                        })
                        .catch(() => {})
                        .finally(() => setBusy(false));
                    }}
                  >↻</button>
                )}
                {modelAdd === null && config.vision_provider !== 'off' && (
                  <button type="button" title={copy.addModelTip} style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                    onClick={() => setModelAdd('')}>＋</button>
                )}
                {modelAdd === null && (extraModels[config.vision_provider] ?? []).includes(config.vision_model) && (
                  <button type="button" title={copy.removeModelTip} style={{ ...S.btn, padding: '3px 8px', flexShrink: 0 }}
                    onClick={removeCurrentModel}>−</button>
                )}
              </div>
            </label>
            <label style={S.field}>
              <span style={S.fieldLabel}>{copy.imagegenProvider}</span>
              <CustomSelect value={config.imagegen_provider} onChange={(v) => field('imagegen_provider', v)}
                options={imagegenProviderOptions} />
            </label>
          </>
        )}
      />

      <CardBlock
        text={copy.cardCustomProv}
        gridded={false}
        fields={(
          <>
            {customProviders.length === 0 && provForm === null && (
              <div style={{ fontSize: 12, opacity: 0.5 }}>{copy.noCustomProviders}</div>
            )}
            {customProviders.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                <span style={{ fontWeight: 500 }}>{p.name || p.id}</span>
                <span style={{ ...S.chip(false), opacity: 0.7 }}>{provType(p) === 'api' ? 'API' : 'CLI'}</span>
                {canSee(p) && <span style={S.chip(true)}>{copy.capVision}</span>}
                {canDraw(p) && <span style={S.chip(true)}>{copy.capImagegen}</span>}
                {provType(p) === 'api' && !!p.api_key && <span style={{ fontSize: 11.5, opacity: 0.5 }}>key {copy.keySet}</span>}
                <span style={{ flex: 1 }} />
                <button style={{ ...S.btn, padding: '2px 8px' }} title={copy.testTip}
                  disabled={!!testResult?.busy}
                  onClick={() => runProviderTest(`row:${p.id}`, p)}>
                  {testResult?.key === `row:${p.id}` && testResult.busy ? copy.testing : copy.testProvider}</button>
                <button style={{ ...S.btn, padding: '2px 8px' }}
                  onClick={() => setProvForm({
                    originalId: p.id, name: p.name ?? p.id, type: provType(p),
                    models: (p.models ?? []).join(', '),
                    base_url: p.base_url ?? '', api_key: p.api_key ?? '', imagegen_model: p.imagegen_model ?? '',
                    vision_command: p.vision_command ?? '', imagegen_command: p.imagegen_command ?? '',
                  })}>{copy.edit}</button>
                <button style={{ ...S.btn, padding: '2px 8px', opacity: 0.75 }}
                  onClick={() => { if (confirm(copy.confirmDeleteProvider(p.name || p.id))) deleteProvider(p.id); }}>{copy.del}</button>
              </div>
            ))}
            {customProviders.some((p) => testResult?.key === `row:${p.id}`) && testResult && testReport(testResult.key)}
            {provForm === null ? (
              <div>
                <button style={S.btn} onClick={() => setProvForm({
                  name: '', type: 'api', models: '', base_url: '', api_key: '', imagegen_model: '',
                  vision_command: '', imagegen_command: '',
                })}>{copy.addProvider}</button>
              </div>
            ) : (
              <div style={{ borderTop: '1px solid rgba(128,128,128,0.16)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={S.blockGrid}>
                  <label style={S.field}>
                    <span style={S.fieldLabel}>{copy.providerName}</span>
                    <input autoFocus style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const }}
                      value={provForm.name} onChange={(e) => setProvForm({ ...provForm, name: e.target.value })} />
                  </label>
                  <label style={S.field}>
                    <span style={S.fieldLabel}>{copy.providerType}</span>
                    <CustomSelect value={provForm.type} onChange={(v) => setProvForm({ ...provForm, type: v as 'api' | 'cli' })}
                      options={[{ value: 'api', label: copy.typeApi }, { value: 'cli', label: copy.typeCli }]} />
                  </label>
                </div>
                {provForm.type === 'api' ? (
                  <>
                    <div style={S.blockGrid}>
                      <label style={S.field}>
                        <span style={S.fieldLabel}>{copy.baseUrl}</span>
                        <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                          value={provForm.base_url} placeholder="https://api.example.com/v1"
                          onChange={(e) => setProvForm({ ...provForm, base_url: e.target.value })} />
                      </label>
                      <label style={S.field}>
                        <span style={S.fieldLabel}>{copy.apiKey}</span>
                        <input type="password" autoComplete="off" style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                          value={provForm.api_key} placeholder={copy.keyPlaceholder}
                          onChange={(e) => setProvForm({ ...provForm, api_key: e.target.value })} />
                      </label>
                      <label style={S.field}>
                        <span style={S.fieldLabel}>{copy.modelsField}</span>
                        <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                          value={provForm.models} placeholder="gpt-4o-mini, qwen-vl-max"
                          onChange={(e) => setProvForm({ ...provForm, models: e.target.value })} />
                      </label>
                      <label style={S.field}>
                        <span style={S.fieldLabel}>{copy.imagegenModel}</span>
                        <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                          value={provForm.imagegen_model} placeholder="dall-e-3"
                          onChange={(e) => setProvForm({ ...provForm, imagegen_model: e.target.value })} />
                      </label>
                    </div>
                    <div style={{ fontSize: 11.5, opacity: 0.55 }}>{copy.apiFormHint}</div>
                  </>
                ) : (
                  <>
                    <label style={S.field}>
                      <span style={S.fieldLabel}>{copy.visionCmd}</span>
                      <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                        value={provForm.vision_command} placeholder="mycli see {image} --ask {question} --model {model}"
                        onChange={(e) => setProvForm({ ...provForm, vision_command: e.target.value })} />
                    </label>
                    <label style={S.field}>
                      <span style={S.fieldLabel}>{copy.imagegenCmd}</span>
                      <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                        value={provForm.imagegen_command} placeholder="mycli gen {prompt} -o {output}"
                        onChange={(e) => setProvForm({ ...provForm, imagegen_command: e.target.value })} />
                    </label>
                    <label style={S.field}>
                      <span style={S.fieldLabel}>{copy.modelsField}</span>
                      <input style={{ ...S.input, width: '100%', boxSizing: 'border-box' as const, ...S.mono }}
                        value={provForm.models} placeholder="model-a, model-b"
                        onChange={(e) => setProvForm({ ...provForm, models: e.target.value })} />
                    </label>
                    <div style={{ fontSize: 11.5, opacity: 0.55 }}>{copy.cliFormHint}</div>
                  </>
                )}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button style={S.btn} onClick={saveProviderForm}>{copy.saveProvider}</button>
                  <button style={S.btn} title={copy.testTip} disabled={!!testResult?.busy}
                    onClick={() => runProviderTest('form', {
                      id: provForm.originalId ?? 'draft', name: provForm.name || 'draft', type: provForm.type,
                      models: provForm.models.split(/[,，\n]+/).map((x) => x.trim()).filter(Boolean),
                      base_url: provForm.base_url.trim(), api_key: provForm.api_key,
                      imagegen_model: provForm.imagegen_model.trim(),
                      vision_command: provForm.vision_command.trim(), imagegen_command: provForm.imagegen_command.trim(),
                    })}>
                    {testResult?.key === 'form' && testResult.busy ? copy.testing : copy.testProvider}</button>
                  <button style={{ ...S.btn, opacity: 0.75 }} onClick={() => setProvForm(null)}>{copy.cancel}</button>
                </div>
                {testReport('form')}
              </div>
            )}
          </>
        )}
      />
    </>
  );
}
