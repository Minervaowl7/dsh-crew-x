import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
