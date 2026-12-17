import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let tmpRoot;
let homeA;
let homeB;
let store;
let savedEnv = { HOME: undefined, USERPROFILE: undefined };

function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function setHome(dir) {
  process.env.HOME = dir;
  process.env.USERPROFILE = dir;
}

before(async () => {
  savedEnv = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  tmpRoot = mkdtempSync(join(tmpdir(), 'dsh-crew-cfg-store-'));
  homeA = mkdtempSync(join(tmpRoot, 'home-a-'));
  homeB = mkdtempSync(join(tmpRoot, 'home-b-'));
  setHome(homeA);
  store = await import('../src/config-store.mjs');
});

after(() => {
  restoreEnv('HOME', savedEnv.HOME);
  restoreEnv('USERPROFILE', savedEnv.USERPROFILE);
  if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
});

test('src/config-store.mjs, src/tier-binding.mjs, src/permission-policy.mjs, and src/install/*.mjs maintain strict Realm isolation (node:* + relative only)', () => {
  const files = [
    join(ROOT, 'src', 'config-store.mjs'),
    join(ROOT, 'src', 'tier-binding.mjs'),
    join(ROOT, 'src', 'permission-policy.mjs'),
    join(ROOT, 'src', 'install', 'shared.mjs'),
    join(ROOT, 'src', 'install', 'claude.mjs'),
    join(ROOT, 'src', 'install', 'codex.mjs'),
    join(ROOT, 'src', 'install', 'agy.mjs'),
    join(ROOT, 'src', 'install', 'grok.mjs'),
    join(ROOT, 'src', 'install', 'install.mjs'),
  ];
  const importSpecRe = /^\s*(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;
  const dynImportRe = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const specs = [
      ...[...src.matchAll(importSpecRe)].map((m) => m[1]),
      ...[...src.matchAll(dynImportRe)].map((m) => m[1]),
    ];
    for (const spec of specs) {
      assert.equal(spec.startsWith('@deepseek-ai/'), false, `${file} must never import ${spec}`);
      const ok = spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../');
      assert.equal(ok, true, `${file} has forbidden non-node/non-relative import: ${spec}`);
    }
  }
});

test('readJson and readGlobalConfig strip leading UTF-8 BOM (\\uFEFF)', () => {
  const bomFile = join(tmpRoot, 'bom.json');
  writeFileSync(bomFile, '\uFEFF{"hello":"world","n":42}\n', 'utf8');
  assert.deepEqual(store.readJson(bomFile, null), { hello: 'world', n: 42 });

  setHome(homeA);
  const cfgDir = store.getConfigDir();
  mkdirSync(cfgDir, { recursive: true });
  writeFileSync(store.getGlobalConfigFile(), '\uFEFF' + JSON.stringify({ default_tier: 'pro', mode: 'hub' }), 'utf8');
  const cfg = store.readGlobalConfig();
  assert.equal(cfg.default_tier, 'pro');
  assert.equal(cfg.mode, 'hub');
  assert.equal(cfg.hub_target, store.GLOBAL_CONFIG_DEFAULTS.hub_target);
});

test('legacy mode: standalone on disk is normalized to auto on read and write', () => {
  const legacyHome = mkdtempSync(join(tmpRoot, 'legacy-standalone-'));
  setHome(legacyHome);
  mkdirSync(store.getConfigDir(), { recursive: true });

  // Legacy config.json with mode: 'standalone' (no BOM) -> read normalizes.
  writeFileSync(store.getGlobalConfigFile(), JSON.stringify({ default_tier: 'pro', mode: 'standalone' }), 'utf8');
  const readPlain = store.readGlobalConfig();
  assert.equal(readPlain.mode, 'auto');
  assert.equal(readPlain.default_tier, 'pro');

  // Same with a UTF-8 BOM prefix -> BOM stripping + normalization both apply.
  writeFileSync(store.getGlobalConfigFile(), '\uFEFF' + JSON.stringify({ default_tier: 'pro', mode: 'standalone' }), 'utf8');
  const readBom = store.readGlobalConfig();
  assert.equal(readBom.mode, 'auto');
  assert.equal(readBom.default_tier, 'pro');

  // Writing mode: 'standalone' normalizes before persisting.
  const written = store.writeGlobalConfig({ mode: 'standalone' });
  assert.equal(written.mode, 'auto');
  const onDisk = JSON.parse(readFileSync(store.getGlobalConfigFile(), 'utf8'));
  assert.equal(onDisk.mode, 'auto');
  // A valid mode still round-trips unchanged.
  const hubWritten = store.writeGlobalConfig({ mode: 'hub' });
  assert.equal(hubWritten.mode, 'hub');
  assert.equal(store.readGlobalConfig().mode, 'hub');
});

test('GLOBAL_CONFIG_DEFAULTS, readGlobalConfig, and writeGlobalConfig round-trip and whitelist keys', () => {
  const freshHome = mkdtempSync(join(tmpRoot, 'roundtrip-'));
  setHome(freshHome);

  const initial = store.readGlobalConfig();
  assert.deepEqual(initial, store.GLOBAL_CONFIG_DEFAULTS);

  const updated = store.writeGlobalConfig({
    default_tier: 'pro',
    hub_target: 'desktop',
    hub_auto_start: false,
    unknown_key_ignored: 'nope',
    default_effort: undefined,
  });
  assert.equal(updated.default_tier, 'pro');
  assert.equal(updated.hub_target, 'desktop');
  assert.equal(updated.hub_auto_start, false);
  assert.equal('unknown_key_ignored' in updated, false);
  assert.equal(updated.default_effort, store.GLOBAL_CONFIG_DEFAULTS.default_effort);

  const reread = store.readGlobalConfig();
  assert.deepEqual(reread, updated);

  // Non-object JSON falls back cleanly to defaults.
  writeFileSync(store.getGlobalConfigFile(), '[1, 2, 3]', 'utf8');
  assert.deepEqual(store.readGlobalConfig(), store.GLOBAL_CONFIG_DEFAULTS);
});

test('homedir() is resolved dynamically after module import when env changes', () => {
  const h1 = mkdtempSync(join(tmpRoot, 'dyn-1-'));
  const h2 = mkdtempSync(join(tmpRoot, 'dyn-2-'));

  setHome(h1);
  store.writeGlobalConfig({ default_tier: 'pro', hub_profile: 'alpha' });
  assert.equal(store.getConfigDir(), join(h1, '.config', 'dsh-crew'));
  assert.equal(store.readGlobalConfig().default_tier, 'pro');
  assert.equal(store.readGlobalConfig().hub_profile, 'alpha');

  // Switch HOME/USERPROFILE after import without reloading the module.
  setHome(h2);
  assert.equal(store.getConfigDir(), join(h2, '.config', 'dsh-crew'));
  assert.equal(store.readGlobalConfig().default_tier, store.GLOBAL_CONFIG_DEFAULTS.default_tier);
  assert.equal(store.readGlobalConfig().hub_profile, store.GLOBAL_CONFIG_DEFAULTS.hub_profile);

  store.writeGlobalConfig({ hub_profile: 'beta' });
  assert.equal(store.readGlobalConfig().hub_profile, 'beta');

  setHome(h1);
  assert.equal(store.readGlobalConfig().hub_profile, 'alpha');
});

test('migrateLegacyConfigDir has no import side effect and migrates only when called', () => {
  const migHome = mkdtempSync(join(tmpRoot, 'migrate-'));
  const oldDir = join(migHome, '.config', 'dsh-workers');
  const newDir = join(migHome, '.config', 'dsh-crew');
  mkdirSync(oldDir, { recursive: true });
  writeFileSync(join(oldDir, 'config.json'), JSON.stringify({ default_tier: 'pro' }), 'utf8');

  // Importing both config-store.mjs and install/install.mjs in a fresh process
  // must NOT touch ~/.config/dsh-workers.
  const script = `
    import assert from 'node:assert/strict';
    import { existsSync } from 'node:fs';
    const store = await import(${JSON.stringify(pathToFileURL(join(ROOT, 'src', 'config-store.mjs')).href)});
    await import(${JSON.stringify(pathToFileURL(join(ROOT, 'src', 'install', 'install.mjs')).href)});
    assert.equal(existsSync(${JSON.stringify(oldDir)}), true, 'import must not migrate dsh-workers');
    assert.equal(existsSync(${JSON.stringify(newDir)}), false, 'import must not create dsh-crew');
    assert.equal(store.migrateLegacyConfigDir(), true, 'explicit call migrates');
    assert.equal(existsSync(${JSON.stringify(oldDir)}), false, 'old dir moved');
    assert.equal(existsSync(${JSON.stringify(newDir)}), true, 'new dir created');
    assert.equal(store.readGlobalConfig().default_tier, 'pro');
    // Second call is a safe no-op.
    assert.equal(store.migrateLegacyConfigDir(), false);
  `;
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    env: { ...process.env, HOME: migHome, USERPROFILE: migHome },
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, `migration subprocess failed:\nstdout: ${res.stdout}\nstderr: ${res.stderr}`);
});

test('install.mjs facade re-exports config-store and host installer symbols', async () => {
  const facade = await import('../src/install/install.mjs');
  for (const name of [
    'GLOBAL_CONFIG_DEFAULTS',
    'readGlobalConfig',
    'writeGlobalConfig',
    'migrateLegacyConfigDir',
    'tomlString',
    'installStatus',
    'installClaudeCode',
    'uninstallClaudeCode',
    'installHudSegment',
    'installCodex',
    'uninstallCodex',
    'installAgy',
    'uninstallAgy',
    'AGY_MCP_TIMEOUT_SECONDS',
    'installGrok',
    'uninstallGrok',
  ]) {
    assert.notEqual(facade[name], undefined, `install.mjs facade must export ${name}`);
  }
  assert.equal(facade.GLOBAL_CONFIG_DEFAULTS, store.GLOBAL_CONFIG_DEFAULTS);
  assert.equal(facade.readGlobalConfig, store.readGlobalConfig);
  assert.equal(facade.writeGlobalConfig, store.writeGlobalConfig);
  assert.equal(facade.migrateLegacyConfigDir, store.migrateLegacyConfigDir);
});

test('hub GET /_dsh/dsh-crew/config uses config-store and exposes read-only hubUrl', () => {
  const hubHome = mkdtempSync(join(tmpRoot, 'hub-cfg-'));
  const script = `
    import assert from 'node:assert/strict';
    import { EventEmitter } from 'node:events';
    import { apply } from ${JSON.stringify(pathToFileURL(join(ROOT, 'src', 'hub', 'index.mjs')).href)};

    const routes = new Map();
    const webServer = {
      url: 'http://127.0.0.1:43210',
      register(spec) {
        routes.set(spec.path, spec.handler);
        return () => routes.delete(spec.path);
      },
    };
    const ctx = {
      agents: {}, sessions: {}, agentDefaultModel: {}, tools: { register: () => () => {} },
      llm: {}, attachments: {},
      get: () => undefined,
      inject(_deps, cb) { return cb({ webServer }); },
      effect: (fn) => fn(),
      logger: { info: () => {}, warn: () => {} },
    };

    const dispose = await apply(ctx);
    const handler = routes.get('/_dsh/dsh-crew/config');
    assert.ok(handler, 'config route registered');

    const req = Object.assign(new EventEmitter(), {
      method: 'GET',
      url: '/_dsh/dsh-crew/config',
      headers: { host: '127.0.0.1:43210' },
      socket: { remoteAddress: '127.0.0.1' },
    });
    let status = 0;
    let raw = '';
    const res = {
      writeHead(s) { status = s; },
      end(chunk) { raw = String(chunk ?? ''); },
    };
    await handler(req, res);
    assert.equal(status, 200);
    const payload = JSON.parse(raw);
    assert.equal(payload.ok, true);
    assert.equal(payload.hubUrl, 'http://127.0.0.1:43210');
    assert.equal(payload.config.default_tier, 'flash');

    await dispose();
  `;
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    env: { ...process.env, HOME: hubHome, USERPROFILE: hubHome },
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, `hub /config test failed:\nstdout: ${res.stdout}\nstderr: ${res.stderr}`);
});

test('writeGlobalConfig strictly validates custom_tiers with ConfigValidationError and preserves prior disk config on failure', () => {
  const ctHome = mkdtempSync(join(tmpRoot, 'custom-tiers-strict-'));
  setHome(ctHome);

  assert.deepEqual(store.GLOBAL_CONFIG_DEFAULTS.custom_tiers, []);

  const valid = store.writeGlobalConfig({
    custom_tiers: [
      { id: '  Qwen3.5:local/8b-fast  ', provider: '  ollama  ', model: '  qwen3:8b  ', preset: '' },
      { id: 'coder-pro', provider: 'openrouter', model: 'deepseek/r1', preset: '  deep-coder  ' },
    ],
  });
  assert.deepEqual(valid.custom_tiers, [
    { id: 'Qwen3.5:local/8b-fast', provider: 'ollama', model: 'qwen3:8b', preset: 'default' },
    { id: 'coder-pro', provider: 'openrouter', model: 'deepseek/r1', preset: 'deep-coder' },
  ]);
  assert.deepEqual(store.readGlobalConfig().custom_tiers, valid.custom_tiers);

  const invalidPatches = [
    null,
    'not-an-array',
    { id: 'x' },
    Array.from({ length: 65 }, (_, i) => ({ id: `t-${i}`, provider: 'p', model: 'm', preset: 'default' })),
    [{ id: 'Flash', provider: 'p', model: 'm', preset: 'default' }],
    [{ id: 'PRO', provider: 'p', model: 'm', preset: 'default' }],
    [
      { id: 'Qwen3', provider: 'p1', model: 'm1', preset: 'default' },
      { id: 'qwen3', provider: 'p2', model: 'm2', preset: 'default' },
    ],
    [{ id: 'bad id', provider: 'p', model: 'm', preset: 'default' }],
    [{ id: 'bad\u0000id', provider: 'p', model: 'm', preset: 'default' }],
    [{ id: 'x'.repeat(129), provider: 'p', model: 'm', preset: 'default' }],
    [{ id: 'ok', provider: 'p\u0000x', model: 'm', preset: 'default' }],
    [{ id: 'ok', provider: 'p', model: '   ', preset: 'default' }],
    [{ id: 'ok', provider: 'p', model: 'm', preset: 'bad\u0007preset' }],
  ];

  for (const bad of invalidPatches) {
    assert.throws(
      () => store.writeGlobalConfig({ custom_tiers: bad }),
      (err) => err instanceof store.ConfigValidationError && err.code === 'INVALID_CONFIG',
      `expected ConfigValidationError for ${JSON.stringify(bad)?.slice(0, 80)}`,
    );
  }

  // Failed writes must not clobber the last valid config on disk.
  assert.deepEqual(store.readGlobalConfig().custom_tiers, valid.custom_tiers);
});

test('readGlobalConfig leniently normalizes corrupted, reserved, duplicate, and >64 custom_tiers from disk', () => {
  const ctReadHome = mkdtempSync(join(tmpRoot, 'custom-tiers-lenient-'));
  setHome(ctReadHome);
  mkdirSync(store.getConfigDir(), { recursive: true });

  // Non-array custom_tiers falls back to []
  writeFileSync(store.getGlobalConfigFile(), JSON.stringify({ custom_tiers: { broken: true } }), 'utf8');
  assert.deepEqual(store.readGlobalConfig().custom_tiers, []);

  // Mixed valid + invalid + reserved + control-char + case-insensitive duplicate entries
  const dirty = [
    null,
    42,
    { id: 'flash', provider: 'evil', model: 'evil', preset: 'default' },
    { id: 'PRO', provider: 'evil', model: 'evil', preset: 'default' },
    { id: 'bad\u0000', provider: 'p', model: 'm', preset: 'default' },
    { id: 'has space', provider: 'p', model: 'm', preset: 'default' },
    { id: 'x'.repeat(129), provider: 'p', model: 'm', preset: 'default' },
    { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b' },
    { id: 'qwen3', provider: 'other', model: 'other-m', preset: 'custom' },
    { id: 'ok-2', provider: 'p2', model: 'm2', preset: '  fast  ' },
  ];
  writeFileSync(store.getGlobalConfigFile(), JSON.stringify({ custom_tiers: dirty }), 'utf8');
  assert.deepEqual(store.readGlobalConfig().custom_tiers, [
    { id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: 'default' },
    { id: 'ok-2', provider: 'p2', model: 'm2', preset: 'fast' },
  ]);

  // >64 valid entries are capped at 64 without throwing
  const seventy = Array.from({ length: 70 }, (_, i) => ({
    id: `tier-${i}`,
    provider: 'p',
    model: `m-${i}`,
    preset: 'default',
  }));
  writeFileSync(store.getGlobalConfigFile(), JSON.stringify({ custom_tiers: seventy }), 'utf8');
  const readCapped = store.readGlobalConfig().custom_tiers;
  assert.equal(readCapped.length, 64);
  assert.equal(readCapped[0].id, 'tier-0');
  assert.equal(readCapped[63].id, 'tier-63');
});

test('writeGlobalConfig rejects non-object patches with ConfigValidationError INVALID_CONFIG and preserves disk', () => {
  const home = mkdtempSync(join(tmpRoot, 'patch-shape-'));
  setHome(home);
  const seeded = store.writeGlobalConfig({ default_tier: 'pro', hub_profile: 'alpha' });
  const onDisk = readFileSync(store.getGlobalConfigFile(), 'utf8');

  for (const bad of [null, [], [1, 2], 'str', 42, true]) {
    assert.throws(
      () => store.writeGlobalConfig(bad),
      (err) => err instanceof store.ConfigValidationError
        && err.code === 'INVALID_CONFIG'
        && err.message === 'config patch must be an object',
      `expected non-object patch rejection for ${JSON.stringify(bad)}`,
    );
  }

  assert.equal(readFileSync(store.getGlobalConfigFile(), 'utf8'), onDisk, 'failed patches never touch disk');
  assert.deepEqual(store.readGlobalConfig(), seeded);
});

test('writeGlobalConfig strictly validates enums, scalar types and numeric bounds', () => {
  const home = mkdtempSync(join(tmpRoot, 'scalar-validation-'));
  setHome(home);
  const seeded = store.writeGlobalConfig({ default_tier: 'pro', default_effort: 'max', hub_profile: 'alpha' });
  const before = readFileSync(store.getGlobalConfigFile(), 'utf8');

  const invalidPatches = [
    // enums
    { default_tier: 'ultra' },
    { default_tier: null },
    { default_tier: 1 },
    { default_effort: 'medium' },
    { default_effort: '' },
    { mode: 'standalone-plus' },
    { mode: 'desktop' },
    { mode: null },
    { tier_policy: 'flash' },
    { tier_policy: 'both' },
    { on_approval: 'ask' },
    { on_approval: true },
    { hub_target: 'cloud' },
    { hub_target: 'managed' },
    // integer bounds and non-integers
    { default_timeout_seconds: 0 },
    { default_timeout_seconds: 7201 },
    { default_timeout_seconds: 12.5 },
    { default_timeout_seconds: '60' },
    { default_timeout_seconds: NaN },
    { default_timeout_seconds: Infinity },
    { persistent_session_idle_timeout_minutes: 0 },
    { persistent_session_idle_timeout_minutes: 1441 },
    { persistent_session_idle_timeout_minutes: 1.5 },
    { stall_timeout_sec: -1 },
    { stall_timeout_sec: 7201 },
    { stall_timeout_sec: 0.5 },
    { stall_timeout_sec: '0' },
    { hub_idle_shutdown_sec: -1 },
    { hub_idle_shutdown_sec: 86401 },
    { hub_idle_shutdown_sec: 1.5 },
    { hub_boot_timeout_sec: 0 },
    { hub_boot_timeout_sec: 121 },
    { hub_boot_timeout_sec: 1.5 },
    { max_steps: 0 },
    { max_steps: -1 },
    { max_steps: 1.5 },
    { max_steps: '5' },
    { max_steps: NaN },
    { max_output_tokens: 0 },
    { max_output_tokens: -3 },
    { max_output_tokens: 2.5 },
    { max_output_tokens: '5' },
    { inline_max_chars: -2 },
    { inline_max_chars: 1.5 },
    { inline_max_chars: '5' },
    { inline_max_chars: null },
    // booleans
    { escalate_on_failure: 1 },
    { escalate_on_failure: 'true' },
    { escalate_on_failure: null },
    { persistent_sessions: 0 },
    { persistent_sessions: 'yes' },
    { persistent_session_idle_timeout_enabled: 1 },
    { persistent_session_idle_timeout_enabled: null },
    { hub_auto_start: 'true' },
    { hub_auto_start: null },
    // strings without control characters
    ...['vision_provider', 'vision_model', 'imagegen_provider', 'flash_provider', 'flash_model',
      'pro_provider', 'pro_model', 'preset_flash', 'preset_pro', 'report_dir'].flatMap((key) => [
      { [key]: 42 },
      { [key]: null },
      { [key]: ['x'] },
      { [key]: 'bad\u0000value' },
      { [key]: 'bad\u0007value' },
      { [key]: 'bad\u009fvalue' },
    ]),
    // hub_url: only '' or a valid http(s) URL without control characters
    { hub_url: 'javascript:alert(1)' },
    { hub_url: 'ftp://localhost:3080' },
    { hub_url: 'file:///etc/passwd' },
    { hub_url: 'not a url' },
    { hub_url: '   ' },
    { hub_url: 'http://localhost\n' },
    { hub_url: 42 },
    { hub_url: null },
    // collections
    { custom_providers: 'x' },
    { custom_providers: {} },
    { custom_providers: null },
    { custom_providers: [null] },
    { custom_providers: [[]] },
    { custom_providers: ['x'] },
    { custom_providers: [{}, 1] },
    { extra_models: [] },
    { extra_models: 'x' },
    { extra_models: null },
    { extra_models: { ollama: 'not-an-array' } },
    { extra_models: { ollama: [1] } },
    { extra_models: { ollama: ['ok', null] } },
    { extra_models: { ollama: {} } },
    { custom_tiers: 'not-an-array' },
    { custom_tiers: [{ id: 'bad id', provider: 'p', model: 'm' }] },
  ];

  for (const bad of invalidPatches) {
    const label = JSON.stringify(bad)?.slice(0, 100);
    assert.throws(
      () => store.writeGlobalConfig(bad),
      (err) => err instanceof store.ConfigValidationError && err.code === 'INVALID_CONFIG',
      `expected ConfigValidationError for ${label}`,
    );
    assert.equal(readFileSync(store.getGlobalConfigFile(), 'utf8'), before, `failed patch ${label} must not touch disk`);
  }

  assert.deepEqual(store.readGlobalConfig(), seeded);
});

test('writeGlobalConfig accepts valid scalar boundaries and the supported standalone compatibility mode', () => {
  const home = mkdtempSync(join(tmpRoot, 'scalar-valid-'));
  setHome(home);

  const written = store.writeGlobalConfig({
    default_tier: 'pro',
    default_effort: 'off',
    mode: 'standalone',
    default_timeout_seconds: 7200,
    hub_url: 'https://localhost:8443',
    tier_policy: 'pro-only',
    escalate_on_failure: true,
    vision_provider: 'off',
    vision_model: 'deepseek-vl',
    imagegen_provider: 'codex',
    custom_providers: [{ id: 'p', name: 'P', type: 'api' }, {}],
    extra_models: { ollama: ['llama3'], empty: [] },
    custom_tiers: [{ id: 'Qwen3', provider: 'ollama', model: 'qwen3:8b', preset: 'coder' }],
    flash_provider: 'ollama',
    flash_model: 'qwen3:8b',
    pro_provider: '',
    pro_model: '',
    preset_flash: 'default',
    preset_pro: 'deep-coder',
    report_dir: '/tmp/reports',
    persistent_sessions: true,
    persistent_session_idle_timeout_enabled: false,
    persistent_session_idle_timeout_minutes: 1440,
    stall_timeout_sec: 7200,
    on_approval: 'wait',
    max_steps: 1,
    max_output_tokens: null,
    inline_max_chars: -1,
    hub_target: 'web',
    hub_auto_start: false,
    hub_idle_shutdown_sec: 86400,
    hub_profile: 'team-profile_1.0',
    hub_boot_timeout_sec: 120,
  });
  assert.equal(written.mode, 'auto', 'standalone is normalized to auto');
  assert.equal(written.default_timeout_seconds, 7200);
  assert.equal(written.stall_timeout_sec, 7200);
  assert.equal(written.persistent_session_idle_timeout_minutes, 1440);
  assert.equal(written.hub_idle_shutdown_sec, 86400);
  assert.equal(written.hub_boot_timeout_sec, 120);
  assert.equal(written.max_steps, 1);
  assert.equal(written.max_output_tokens, null);
  assert.equal(written.inline_max_chars, -1);
  assert.deepEqual(store.readGlobalConfig(), written);

  const lowBounds = store.writeGlobalConfig({
    mode: 'auto',
    default_timeout_seconds: 1,
    persistent_session_idle_timeout_minutes: 1,
    stall_timeout_sec: 0,
    max_steps: null,
    max_output_tokens: 1,
    inline_max_chars: 0,
    hub_idle_shutdown_sec: 0,
    hub_boot_timeout_sec: 1,
    hub_url: '',
    hub_profile: 'web',
  });
  assert.equal(lowBounds.mode, 'auto');
  assert.equal(lowBounds.default_timeout_seconds, 1);
  assert.equal(lowBounds.persistent_session_idle_timeout_minutes, 1);
  assert.equal(lowBounds.stall_timeout_sec, 0);
  assert.equal(lowBounds.inline_max_chars, 0);
  assert.deepEqual(store.readGlobalConfig(), lowBounds);
});

test('writeGlobalConfig enforces the strict hub_profile whitelist', () => {
  const home = mkdtempSync(join(tmpRoot, 'hub-profile-'));
  setHome(home);
  store.writeGlobalConfig({ hub_profile: 'alpha' });
  const before = readFileSync(store.getGlobalConfigFile(), 'utf8');

  const invalidProfiles = [
    '', ' ', 'web ', ' web', 'web\n', 'bad\u0000profile', 'bad\u0007profile', 'bad\u009fprofile',
    '-web', '-', '.web', '.', '..', 'a..b', 'team..profile', 'has space', 'a/b', 'a\\b',
    'profile?x', 'profile#x', 'a@b', 'x'.repeat(65), 'Ünicode', 'prof:ile',
    42, null, ['web'], { id: 'web' },
  ];
  for (const bad of invalidProfiles) {
    assert.throws(
      () => store.writeGlobalConfig({ hub_profile: bad }),
      (err) => err instanceof store.ConfigValidationError && err.code === 'INVALID_CONFIG',
      `expected ConfigValidationError for hub_profile ${JSON.stringify(bad)}`,
    );
    assert.equal(readFileSync(store.getGlobalConfigFile(), 'utf8'), before, 'invalid hub_profile must not rewrite disk');
  }

  const validProfiles = ['web', 'alpha', 'A_1.b-c', '0', 'a'.repeat(64)];
  for (const profile of validProfiles) {
    const written = store.writeGlobalConfig({ hub_profile: profile });
    assert.equal(written.hub_profile, profile);
    assert.equal(store.readGlobalConfig().hub_profile, profile);
  }
});

test('writeGlobalConfig writes atomically and a failed replace preserves the previous config file', () => {
  const home = mkdtempSync(join(tmpRoot, 'atomic-write-'));
  setHome(home);
  store.writeGlobalConfig({ default_tier: 'pro', hub_profile: 'alpha' });
  const file = store.getGlobalConfigFile();
  const dir = store.getConfigDir();
  assert.deepEqual(readdirSync(dir), ['config.json'], 'initial write leaves only config.json');

  for (let i = 0; i < 3; i += 1) {
    const next = store.writeGlobalConfig({ inline_max_chars: 100 + i });
    assert.equal(next.inline_max_chars, 100 + i);
    assert.deepEqual(readdirSync(dir), ['config.json'], 'successful atomic writes clean up their temp file');
  }
  const latest = readFileSync(file, 'utf8');

  const restorePermissions = () => {
    try { chmodSync(dir, 0o755); } catch {}
    try { chmodSync(file, 0o666); } catch {}
  };
  try {
    // Windows refuses to replace a read-only destination; POSIX refuses to
    // create the sibling temp file in a read-only directory. Either way the
    // rename cannot complete and the previous config must survive intact.
    if (process.platform === 'win32') chmodSync(file, 0o444);
    else chmodSync(dir, 0o555);
    assert.throws(
      () => store.writeGlobalConfig({ default_tier: 'flash', hub_profile: 'should-not-land' }),
      (err) => err instanceof Error && typeof err.code === 'string',
      'the failed atomic replace must surface an error',
    );
  } finally {
    restorePermissions();
  }

  assert.equal(readFileSync(file, 'utf8'), latest, 'a failed atomic write must not damage the previous config');
  assert.deepEqual(readdirSync(dir), ['config.json'], 'the temp file is cleaned up after a failed replace');
  assert.equal(store.readGlobalConfig().hub_profile, 'alpha');
  assert.equal(store.readGlobalConfig().default_tier, 'pro');

  const recovered = store.writeGlobalConfig({ default_tier: 'flash' });
  assert.equal(recovered.default_tier, 'flash');
  assert.deepEqual(readdirSync(dir), ['config.json']);
});

test('writeGlobalConfig covers every GLOBAL_CONFIG_DEFAULTS key and drops Object.prototype keys', () => {
  const home = mkdtempSync(join(tmpRoot, 'proto-and-coverage-'));
  setHome(home);
  store.writeGlobalConfig({ default_tier: 'pro' });

  // Every key in GLOBAL_CONFIG_DEFAULTS must have an explicit validation branch:
  // passing a Symbol cannot silently fall through to `default: return value`.
  const sentinel = Symbol('bad');
  for (const key of Object.keys(store.GLOBAL_CONFIG_DEFAULTS)) {
    assert.throws(
      () => store.writeGlobalConfig({ [key]: sentinel }),
      (err) => err instanceof store.ConfigValidationError && err.code === 'INVALID_CONFIG',
      `key ${key} must be explicitly validated by writeGlobalConfig`,
    );
  }

  // Prototype keys (`constructor`, `toString`, `hasOwnProperty`, parsed `__proto__`)
  // must never pass `k in GLOBAL_CONFIG_DEFAULTS` or pollute disk config.
  const malicious = JSON.parse('{"default_tier":"flash","constructor":{"polluted":true},"toString":"evil","__proto__":{"admin":true}}');
  const saved = store.writeGlobalConfig(malicious);
  assert.equal(saved.default_tier, 'flash');
  assert.equal(Object.hasOwn(saved, 'constructor'), false);
  assert.equal(Object.hasOwn(saved, 'toString'), false);
  assert.equal(({}).admin, undefined);

  const rawText = readFileSync(store.getGlobalConfigFile(), 'utf8');
  assert.equal(rawText.includes('"constructor"'), false);
  assert.equal(rawText.includes('"toString"'), false);
  assert.equal(rawText.includes('"__proto__"'), false);
});
