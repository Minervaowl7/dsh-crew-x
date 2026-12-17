import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const EXPECTED_SAFE_RULES = [
  'mcp(dsh-crew/dsh_worker_status)',
  'mcp(dsh-crew/dsh_worker_result)',
  'mcp(dsh-crew/dsh_worker_config)',
  'mcp(dsh-crew/dsh_worker_probe)',
];

const EXPECTED_DISPATCH_RULES = [
  'mcp(dsh-crew/dsh_swarm_worker)',
  'mcp(dsh-crew/dsh_worker_cancel)',
  'mcp(dsh-crew/dsh_session_close)',
];

const EXPECTED_ALL_RULES = [...EXPECTED_SAFE_RULES, ...EXPECTED_DISPATCH_RULES];

let isolatedHome;
let installMod;

before(async () => {
  isolatedHome = mkdtempSync(join(tmpdir(), 'dsh-crew-agy-perm-'));
  process.env.HOME = isolatedHome;
  process.env.USERPROFILE = isolatedHome;
  installMod = await import('../src/install/install.mjs');
});

after(() => {
  if (isolatedHome) rmSync(isolatedHome, { recursive: true, force: true });
});

function makeTempHome(tag) {
  return mkdtempSync(join(isolatedHome, `${tag}-`));
}

function listBackups(filePath) {
  const dir = dirname(filePath);
  const base = filePath.slice(dir.length + 1);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.startsWith(`${base}.dsh-crew-backup-`));
}

test('installAgy with permissions="none" / false leaves settings.json untouched on clean home', () => {
  for (const flag of ['none', false]) {
    const home = makeTempHome('none');
    const res = installMod.installAgy({ home, agyPermissions: flag });
    assert.equal(res.ok, true);
    assert.equal(res.permissions.mode, 'none');
    assert.deepEqual(res.permissions.rules, []);
    assert.equal(res.desktopPermissionsText, '');
    assert.equal(res.permissions.safeText, EXPECTED_SAFE_RULES.join('\n'));
    assert.equal(res.permissions.allText, EXPECTED_ALL_RULES.join('\n'));

    const settingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
    assert.equal(existsSync(settingsFile), false);
    assert.equal(existsSync(join(home, '.gemini', 'config', 'mcp_config.json')), true);
    assert.equal(existsSync(join(home, '.gemini', 'config', 'agents', 'ds-flash.md')), false);
    assert.equal(existsSync(join(home, '.gemini', 'config', 'agents', 'ds-pro.md')), false);
    assert.equal(existsSync(join(home, '.gemini', 'config', 'skills', 'dsh-playbook', 'SKILL.md')), true);

    const status = installMod.installStatus({ home });
    assert.equal(status.agy.installed, true);
    assert.equal(status.agy.permissions.mode, 'none');
  }
});

test('installAgy defaults to "safe" and writes only the 4 low-risk rules', () => {
  const home = makeTempHome('safe-default');
  const res = installMod.installAgy({ home });
  assert.equal(res.ok, true);
  assert.equal(res.permissions.mode, 'safe');
  assert.deepEqual(res.permissions.rules, EXPECTED_SAFE_RULES);
  assert.equal(res.desktopPermissionsText, EXPECTED_SAFE_RULES.join('\n'));

  const settingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  assert.equal(existsSync(settingsFile), true);
  const parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.deepEqual(parsed.permissions.allow, EXPECTED_SAFE_RULES);
  for (const r of EXPECTED_DISPATCH_RULES) {
    assert.equal(parsed.permissions.allow.includes(r), false);
  }

  const status = installMod.installStatus({ home });
  assert.equal(status.agy.permissions.mode, 'safe');
  assert.equal(status.agy.permissions.allowSafe, true);
  assert.equal(status.agy.permissions.allowDispatch, false);
});

test('installAgy writes the default MCP timeoutSeconds on a fresh install', () => {
  const home = makeTempHome('mcp-timeout-default');
  assert.equal(installMod.AGY_MCP_TIMEOUT_SECONDS, 7200);

  installMod.installAgy({ home });

  const mcpFile = join(home, '.gemini', 'config', 'mcp_config.json');
  const cfg = JSON.parse(readFileSync(mcpFile, 'utf8'));
  assert.equal(cfg.mcpServers['dsh-crew'].timeoutSeconds, 7200);
});

test('installAgy preserves valid custom MCP timeouts and honors explicit overrides', () => {
  for (const existingTimeout of [1800, -1]) {
    const home = makeTempHome('mcp-timeout-reinstall');
    const mcpFile = join(home, '.gemini', 'config', 'mcp_config.json');
    mkdirSync(dirname(mcpFile), { recursive: true });
    writeFileSync(mcpFile, JSON.stringify({
      mcpServers: { 'dsh-crew': { timeoutSeconds: existingTimeout } },
    }));

    installMod.installAgy({ home });
    let cfg = JSON.parse(readFileSync(mcpFile, 'utf8'));
    assert.equal(cfg.mcpServers['dsh-crew'].timeoutSeconds, existingTimeout);

    installMod.installAgy({ home, timeoutSeconds: 0 });
    cfg = JSON.parse(readFileSync(mcpFile, 'utf8'));
    assert.equal(cfg.mcpServers['dsh-crew'].timeoutSeconds, existingTimeout);

    installMod.installAgy({ home, timeoutSeconds: 900 });
    cfg = JSON.parse(readFileSync(mcpFile, 'utf8'));
    assert.equal(cfg.mcpServers['dsh-crew'].timeoutSeconds, 900);
  }
});

test('installAgy renders only the installed dsh-watch path, not the source template', () => {
  const home = makeTempHome('playbook-render');
  installMod.installAgy({ home });

  const watchPath = join(ROOT, 'scripts', 'dsh-watch.mjs');
  const renderedWatchPath = watchPath.includes(' ') ? `"${watchPath}"` : watchPath;
  const installed = readFileSync(join(home, '.gemini', 'config', 'skills', 'dsh-playbook', 'SKILL.md'), 'utf8');
  assert.equal(existsSync(watchPath), true);
  assert.ok(installed.includes(`node ${renderedWatchPath} --job <id1[,id2...]>`));
  assert.equal(installed.includes('<repo>'), false);

  const source = readFileSync(join(ROOT, 'agy', 'skills', 'dsh-playbook', 'SKILL.md'), 'utf8');
  assert.ok(source.includes('<repo>/scripts/dsh-watch.mjs'));
});

test('installAgy auto-migrates pre-v0.3.0 dispatch rules to dsh_swarm_worker', () => {
  const home = makeTempHome('legacy-migrate');
  const settingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  mkdirSync(dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, JSON.stringify({
    theme: 'dark',
    permissions: {
      allow: [
        'mcp(other-server/ping)',
        'mcp(dsh-crew/dsh_run_worker)',
        'mcp(dsh-crew/dsh_spawn_worker)',
        ...EXPECTED_SAFE_RULES,
      ],
      deny: ['shell(rm -rf /)'],
    },
  }, null, 2) + '\n');

  // installStatus reports the pending migration before the installer runs.
  let status = installMod.installStatus({ home });
  assert.deepEqual(status.agy.permissions.legacyRules, [
    'mcp(dsh-crew/dsh_run_worker)',
    'mcp(dsh-crew/dsh_spawn_worker)',
  ]);
  assert.equal(status.agy.permissions.migrationPending, true);

  const res = installMod.installAgy({ home, agyPermissions: 'all' });
  assert.equal(res.permissions.mode, 'all');
  assert.ok(res.actions.some((a) => a.includes('pre-v0.3.0')), `migration not reported: ${JSON.stringify(res.actions)}`);

  const parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.equal(parsed.theme, 'dark');
  assert.deepEqual(parsed.permissions.deny, ['shell(rm -rf /)']);
  assert.deepEqual(parsed.permissions.allow, ['mcp(other-server/ping)', ...EXPECTED_ALL_RULES]);
  for (const tool of ['dsh_run_worker', 'dsh_spawn_worker']) {
    assert.equal(parsed.permissions.allow.includes(`mcp(dsh-crew/${tool})`), false, `${tool} rule survived`);
  }
  assert.ok(parsed.permissions.allow.includes('mcp(dsh-crew/dsh_swarm_worker)'));

  status = installMod.installStatus({ home });
  assert.equal(status.agy.permissions.migrationPending, false);
  assert.deepEqual(status.agy.permissions.legacyRules, []);
  assert.equal(status.agy.permissions.mode, 'all');
});

test('installAgy preserves non-dsh-crew rules/fields, creates backup, and supports tier switching + idempotence', () => {  const home = makeTempHome('switch');
  const settingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  mkdirSync(dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, JSON.stringify({
    theme: 'dark',
    customFlag: 42,
    permissions: {
      allow: ['mcp(other-server/ping)', 'shell(git status)'],
      deny: ['shell(rm -rf /)'],
    },
  }, null, 2) + '\n');

  // 1. Upgrade to 'all' via boolean flags
  const resAll = installMod.installAgy({
    home,
    allowSafePermissions: true,
    allowDispatchPermissions: true,
  });
  assert.equal(resAll.permissions.mode, 'all');
  assert.deepEqual(resAll.permissions.rules, EXPECTED_ALL_RULES);
  assert.equal(listBackups(settingsFile).length >= 1, true);

  let parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.equal(parsed.theme, 'dark');
  assert.equal(parsed.customFlag, 42);
  assert.deepEqual(parsed.permissions.deny, ['shell(rm -rf /)']);
  assert.deepEqual(parsed.permissions.allow, [
    'mcp(other-server/ping)',
    'shell(git status)',
    ...EXPECTED_ALL_RULES,
  ]);

  // 2. Idempotent re-run on 'all'
  installMod.installAgy({ home, permissions: 'all' });
  parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.deepEqual(parsed.permissions.allow, [
    'mcp(other-server/ping)',
    'shell(git status)',
    ...EXPECTED_ALL_RULES,
  ]);

  // 3. Downgrade from 'all' to 'safe' -> removes dispatch rules, keeps safe + user rules
  const resSafe = installMod.installAgy({ home, agyPermissions: 'safe' });
  assert.equal(resSafe.permissions.mode, 'safe');
  parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.deepEqual(parsed.permissions.allow, [
    'mcp(other-server/ping)',
    'shell(git status)',
    ...EXPECTED_SAFE_RULES,
  ]);

  // 4. Switch from 'safe' to 'none' -> removes all dsh-crew rules, keeps user rules & fields
  const resNone = installMod.installAgy({ home, agyPermissions: 'none' });
  assert.equal(resNone.permissions.mode, 'none');
  parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.equal(parsed.theme, 'dark');
  assert.deepEqual(parsed.permissions.deny, ['shell(rm -rf /)']);
  assert.deepEqual(parsed.permissions.allow, [
    'mcp(other-server/ping)',
    'shell(git status)',
  ]);
});

test('uninstallAgy backs up settings.json and removes only mcp(dsh-crew/...) rules', () => {
  const home = makeTempHome('uninstall');
  const settingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  mkdirSync(dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, JSON.stringify({
    keepMe: true,
    permissions: {
      allow: ['mcp(other/tool)'],
      deny: ['shell(sudo)'],
    },
  }, null, 2) + '\n');

  installMod.installAgy({ home, agyPermissions: 'all' });
  const beforeBackups = listBackups(settingsFile).length;

  const unres = installMod.uninstallAgy({ home });
  assert.equal(unres.ok, true);
  assert.equal(listBackups(settingsFile).length > beforeBackups, true);

  const parsed = JSON.parse(readFileSync(settingsFile, 'utf8'));
  assert.equal(parsed.keepMe, true);
  assert.deepEqual(parsed.permissions.deny, ['shell(sudo)']);
  assert.deepEqual(parsed.permissions.allow, ['mcp(other/tool)']);
  assert.equal(installMod.installStatus({ home }).agy.installed, false);
  assert.equal(installMod.installStatus({ home }).agy.permissions.mode, 'none');
});

test('Desktop UI rules helpers in install.mjs and client agy-permissions-view.ts agree', async () => {
  const tmpBuild = makeTempHome('view-build');
  await build({
    entryPoints: [join(ROOT, 'src', 'client', 'agy-permissions-view.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: join(tmpBuild, 'agy-permissions-view.mjs'),
    logLevel: 'silent',
  });
  const view = await import(pathToFileURL(join(tmpBuild, 'agy-permissions-view.mjs')).href);

  assert.deepEqual([...view.AGY_SAFE_PERMISSION_RULES], installMod.AGY_SAFE_PERMISSION_RULES);
  assert.deepEqual([...view.AGY_DISPATCH_PERMISSION_RULES], installMod.AGY_DISPATCH_PERMISSION_RULES);
  assert.equal(
    view.agyDesktopPermissionsText(true, false),
    installMod.formatAgyDesktopPermissionsText({ agyPermissions: 'safe' }),
  );
  assert.equal(
    view.agyDesktopPermissionsText(true, true),
    installMod.formatAgyDesktopPermissionsText({ agyPermissions: 'all' }),
  );
  assert.equal(
    view.agyDesktopPermissionsText(false, false),
    installMod.formatAgyDesktopPermissionsText({ agyPermissions: 'none' }),
  );
  assert.deepEqual(view.agyInitialPermissionSelection(null), { allowSafe: true, allowDispatch: false });
  assert.deepEqual(
    view.agyInitialPermissionSelection({ installed: true, permissions: { allowSafe: true, allowDispatch: true } }),
    { allowSafe: true, allowDispatch: true },
  );
});

test('the 4 retired forwarding-agent directories and templates/agent.core.md are removed', () => {
  const retired = [
    join(ROOT, 'templates', 'agent.core.md'),
    join(ROOT, 'agents', 'ds-flash.md'),
    join(ROOT, 'agents', 'ds-pro.md'),
    join(ROOT, 'agy', 'agents', 'ds-flash.md'),
    join(ROOT, 'agy', 'agents', 'ds-pro.md'),
    join(ROOT, 'codex', 'agents', 'ds-flash.toml'),
    join(ROOT, 'codex', 'agents', 'ds-pro.toml'),
    join(ROOT, 'grok', 'agents', 'ds-flash.md'),
    join(ROOT, 'grok', 'agents', 'ds-pro.md'),
  ];
  for (const file of retired) {
    assert.equal(existsSync(file), false, `${file} must be retired/deleted`);
  }
});

test('the four playbooks enforce direct MCP calling for main & subagents, mandatory cancel before abandonment, and no forwarding-agent or AGY persistent strategy', () => {
  const playbooks = [
    join(ROOT, 'agy', 'skills', 'dsh-playbook', 'SKILL.md'),
    join(ROOT, 'commands', 'playbook.md'),
    join(ROOT, 'codex', 'prompts', 'dsh-playbook.md'),
    join(ROOT, 'grok', 'commands', 'dsh-playbook.md'),
  ];
  for (const file of playbooks) {
    const text = readFileSync(file, 'utf8');
    assert.equal(/ds-flash|ds-pro/i.test(text), false, `${file} must not reference retired ds-flash/ds-pro`);
    assert.match(text, /equal rights/i, `${file} must note subagents and main agent have equal rights`);
    assert.match(text, /dsh_worker_cancel[\s\S]*unsettled/i, `${file} must require dsh_worker_cancel on unsettled job_ids`);
    assert.match(text, /inline_max_chars[^\n]*50000/, `${file} must reflect inline_max_chars: 50000`);
    assert.equal(/Persistent session bounds/i.test(text), false, `${file} must not carry the AGY persistent session strategy section`);
  }
});

test('the four playbooks describe the 7-tool surface and impose no hard-coded scheduling rules', () => {
  const playbooks = [
    join(ROOT, 'agy', 'skills', 'dsh-playbook', 'SKILL.md'),
    join(ROOT, 'commands', 'playbook.md'),
    join(ROOT, 'codex', 'prompts', 'dsh-playbook.md'),
    join(ROOT, 'grok', 'commands', 'dsh-playbook.md'),
  ];
  // Scheduling dogmas that must never be written into a playbook: a fixed
  // timeout per task class, a hard batch ceiling, or a mandatory serial drain.
  const dogmas = [
    /wait_seconds/,
    /batch (?:of )?(?:at most|max(?:imum)?) \d+/i,
    /最多\s*\d+\s*个/,
    /must (?:always )?pass \d+\s*(?:s|seconds?)/i,
  ];
  for (const file of playbooks) {
    const text = readFileSync(file, 'utf8');
    assert.match(text, /dsh_swarm_worker/, `${file} must document dsh_swarm_worker`);
    assert.equal(/dsh_run_worker|dsh_spawn_worker/.test(text), false, `${file} still documents a removed tool`);
    // dsh_worker_result is documented as a purely instantaneous read.
    assert.match(text, /instantaneous|never waits/i, `${file} must state dsh_worker_result never waits`);
    // The watcher contract: full ids, run, next_watch_cmd, deadline 0.
    assert.match(text, /next_watch_cmd/, `${file} must document next_watch_cmd`);
    assert.match(text, /--deadline 0/, `${file} must document --deadline 0`);
    assert.match(text, /--mode any\|all/, `${file} must document --mode any|all`);
    assert.match(text, /--coalesce/, `${file} must document --coalesce`);
    for (const dogma of dogmas) {
      assert.equal(dogma.test(text), false, `${file} hard-codes a scheduling rule: ${dogma}`);
    }
    for (const required of ['VERDICT:', 'CHANGED:', 'stalled', 'approval_required', 'budget_exceeded']) {
      assert.ok(text.includes(required), `${file} must document ${required}`);
    }
    assert.match(text, /stall_timeout_sec[^\n]*180/, `${file} must show stall_timeout_sec default 180`);
    assert.equal(/disjoint file territories/i.test(text), false, `${file} must not contradict cwd-lock with disjoint file territories`);
  }
  const grokPlaybook = readFileSync(join(ROOT, 'grok', 'commands', 'dsh-playbook.md'), 'utf8');
  assert.equal(/(?<!dsh-crew__)dsh_(?:swarm_worker|worker_(?:status|result|cancel|config|probe)|session_close)/.test(grokPlaybook), false, 'grok/commands/dsh-playbook.md must prefix every MCP tool with dsh-crew__');
});

test('all four config docs document execution guards, inline_max_chars, and persistent_sessions', () => {
  const configs = [
    join(ROOT, 'commands', 'config.md'),
    join(ROOT, 'agy', 'skills', 'dsh-config', 'SKILL.md'),
    join(ROOT, 'codex', 'prompts', 'dsh-config.md'),
    join(ROOT, 'grok', 'commands', 'dsh-config.md'),
  ];
  for (const file of configs) {
    const text = readFileSync(file, 'utf8');
    for (const key of ['stall_timeout_sec', 'on_approval', 'max_steps', 'max_output_tokens', 'inline_max_chars', 'persistent_sessions']) {
      assert.ok(text.includes(key), `${file} must document ${key}`);
    }
  }
});

test('hub POST /_dsh/dsh-crew/install forwards Antigravity permission options in isolated home', () => {
  const childHome = makeTempHome('hub-child');
  const script = `
    import assert from 'node:assert/strict';
    import { EventEmitter } from 'node:events';
    import { readFileSync } from 'node:fs';
    import { join } from 'node:path';
    import { apply } from ${JSON.stringify(pathToFileURL(join(ROOT, 'src', 'hub', 'index.mjs')).href)};

    const routes = new Map();
    const webServer = {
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

    async function callRoute(path, method, body) {
      const handler = routes.get(path);
      assert.ok(handler, 'missing route ' + path);
      const req = Object.assign(new EventEmitter(), {
        method,
        url: path,
        headers: { host: '127.0.0.1:3080', 'content-type': 'application/json' },
        socket: { remoteAddress: '127.0.0.1' },
        async *[Symbol.asyncIterator]() {
          if (body !== undefined) yield Buffer.from(JSON.stringify(body));
        },
      });
      let status = 0;
      let raw = '';
      const res = {
        writeHead(s) { status = s; },
        end(chunk) { raw = String(chunk ?? ''); },
      };
      await handler(req, res);
      return { status, json: JSON.parse(raw) };
    }

    const rAll = await callRoute('/_dsh/dsh-crew/install', 'POST', {
      target: 'agy',
      allowSafePermissions: true,
      allowDispatchPermissions: true,
    });
    assert.equal(rAll.status, 200);
    assert.equal(rAll.json.ok, true);
    assert.equal(rAll.json.permissions.mode, 'all');
    assert.equal(rAll.json.desktopPermissionsText.split('\\n').length, 7);

    const settingsFile = join(${JSON.stringify(childHome)}, '.gemini', 'antigravity-cli', 'settings.json');
    let saved = JSON.parse(readFileSync(settingsFile, 'utf8'));
    assert.equal(saved.permissions.allow.length, 7);

    const rStatus = await callRoute('/_dsh/dsh-crew/install/status', 'GET');
    assert.equal(rStatus.status, 200);
    assert.equal(rStatus.json.status.agy.installed, true);
    assert.equal(rStatus.json.status.agy.permissions.mode, 'all');

    const rSafe = await callRoute('/_dsh/dsh-crew/install', 'POST', {
      target: 'agy',
      agyPermissions: 'safe',
    });
    assert.equal(rSafe.status, 200);
    assert.equal(rSafe.json.permissions.mode, 'safe');
    saved = JSON.parse(readFileSync(settingsFile, 'utf8'));
    assert.equal(saved.permissions.allow.length, 4);

    const rUn = await callRoute('/_dsh/dsh-crew/install', 'POST', { target: 'agy-uninstall' });
    assert.equal(rUn.status, 200);
    assert.equal(rUn.json.ok, true);
    saved = JSON.parse(readFileSync(settingsFile, 'utf8'));
    assert.equal(saved.permissions.allow.length, 0);

    await dispose();
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    env: { ...process.env, HOME: childHome, USERPROFILE: childHome },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, `isolated hub /install test failed:\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
});
