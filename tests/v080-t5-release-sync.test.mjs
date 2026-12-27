// v0.8.0 T5 black-box release-sync, anti-drift & combined context budget tests:
// - 4-anchor 0.8.0 version alignment (package.json, plugin.json, marketplace.json, src/server.mjs) + screenshots.json
// - Combined static context gate: MCP tools/list compact JSON + templates/playbook.core.md <= 14,500 chars
// - 4-host config/status/playbook docs parity (include_providers, available_providers_summary, workspace_id, LF, grok prefix)
// - Bilingual CHANGELOG.md [0.8.0] section completeness
// - Anti-drift across README.md, README.zh.md, SECURITY.md, CONTRIBUTING.md, .env.example,
//   .github/ISSUE_TEMPLATE/*.yml, docs/PATTERN-AUDIT.md, src/client/copy.ts, and 6 docs/assets/*.svg

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8');

const TARGET_VERSION = '0.8.0';

async function fetchToolsListOverStdio() {
  const homeDir = mkdtempSync(join(tmpdir(), 'dsh-t5-mcp-'));
  const cfgDir = join(homeDir, '.config', 'dsh-crew');
  mkdirSync(cfgDir, { recursive: true });
  writeFileSync(join(cfgDir, 'config.json'), JSON.stringify({
    mode: 'auto',
    hub_url: 'http://127.0.0.1:1',
    hub_auto_start: false,
  }));

  const childEnv = {
    ...process.env,
    HOME: homeDir,
    USERPROFILE: homeDir,
    DSH_CREW_MAX_PERMISSION: '',
  };
  delete childEnv.DSHPLUGIN_CREW_HUB;
  delete childEnv.DSH_CREW_HUB;

  const child = spawn(process.execPath, [join(ROOT, 'src', 'server.mjs')], {
    cwd: ROOT,
    env: childEnv,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const pending = new Map();
  let buf = '';
  let nextId = 1;
  child.stdout.on('data', (chunk) => {
    buf += chunk.toString();
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        const w = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(w.timer);
        w.resolve(msg);
      }
    }
  });
  child.stderr.on('data', () => {});

  const request = (method, params) => new Promise((resolveReq, rejectReq) => {
    const id = nextId++;
    const timer = setTimeout(() => rejectReq(new Error(`timeout waiting for ${method}`)), 20_000);
    pending.set(id, { resolve: resolveReq, reject: rejectReq, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  try {
    const init = await request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'v080-t5-test', version: '0.0.0' },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const listed = await request('tools/list', {});
    return {
      serverInfo: init.result?.serverInfo,
      tools: listed.result?.tools ?? [],
    };
  } finally {
    child.kill();
    await new Promise((r) => child.once('exit', r));
    rmSync(homeDir, { recursive: true, force: true });
  }
}

test('T5/1: 4 version anchors (package.json, plugin.json, marketplace.json, server.mjs) and manifests align on 0.8.0', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, TARGET_VERSION);
  assert.equal(pkg.engines?.dsh, '>=0.3.0-rc.3 <0.5.0-0');
  assert.equal(pkg.exports?.['./icon'], './docs/assets/icon-180.png');
  assert.ok(pkg.description.length > 0 && pkg.description.length <= 220, `description length ${pkg.description.length} > 220`);
  assert.equal(pkg.dsh?.catalog?.summary?.en?.includes('<0.4.0-0'), false);
  assert.equal(pkg.dsh?.catalog?.summary?.zh?.includes('<0.4.0-0'), false);

  const plugin = JSON.parse(read('.claude-plugin', 'plugin.json'));
  assert.equal(plugin.version, TARGET_VERSION);
  assert.equal(plugin.description, pkg.description);

  const marketplace = JSON.parse(read('.claude-plugin', 'marketplace.json'));
  const entry = marketplace.plugins?.find((p) => p?.name === 'dsh-crew-x');
  assert.ok(entry);
  assert.equal(entry.version, TARGET_VERSION);
  assert.equal(marketplace.description, pkg.description);
  assert.equal(entry.description, pkg.description);

  const serverSrc = read('src', 'server.mjs');
  assert.match(serverSrc, /new McpServer\(\{\s*name:\s*'dsh-crew-x',\s*version:\s*'0\.8\.0'\s*\}\)/);

  const screenshots = JSON.parse(read('screenshots.json'));
  assert.ok(Array.isArray(screenshots) && screenshots.length > 0);
  for (const rel of screenshots) {
    assert.equal(existsSync(join(ROOT, rel)), true, `missing screenshot asset: ${rel}`);
  }
});

test('T5/2: combined static context (MCP tools/list + playbook.core.md) is <= 14,500 chars and serverInfo advertises 0.8.0', async () => {
  const { serverInfo, tools } = await fetchToolsListOverStdio();
  assert.equal(serverInfo?.version, TARGET_VERSION, 'MCP initialize serverInfo must advertise 0.8.0');
  assert.equal(tools.length, 7);

  const schemaChars = JSON.stringify(tools).length;
  const playbook = read('templates', 'playbook.core.md');
  const playbookChars = playbook.length;
  const combined = schemaChars + playbookChars;

  assert.ok(schemaChars <= 7600, `MCP tools/list compact JSON ${schemaChars} exceeds 7,600 chars`);
  assert.ok(playbookChars <= 7200, `templates/playbook.core.md ${playbookChars} exceeds 7,200 chars`);
  assert.ok(combined <= 14500, `Combined static context ${combined} (schema ${schemaChars} + playbook ${playbookChars}) exceeds 14,500 chars`);

  const syncCheck = spawnSync(process.execPath, [join(ROOT, 'scripts', 'sync-host-docs.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(syncCheck.status, 0, `sync-host-docs --check failed:\n${syncCheck.stderr || syncCheck.stdout}`);
});

test('T5/3: all 4 host config docs document include_providers, available_providers_summary, workspace_id, preserve LF, and enforce grok dsh-crew__ prefix', () => {
  const configDocs = [
    ['commands', 'config.md'],
    ['agy', 'skills', 'dsh-config', 'SKILL.md'],
    ['codex', 'prompts', 'dsh-config.md'],
    ['grok', 'commands', 'dsh-config.md'],
  ];

  for (const parts of configDocs) {
    const label = parts.join('/');
    const text = read(...parts);
    assert.equal(text.includes('\r\n'), false, `${label} must use LF line endings`);
    assert.ok(text.includes('include_providers'), `${label} must document include_providers`);
    assert.ok(text.includes('available_providers_summary'), `${label} must document available_providers_summary`);
    assert.ok(text.includes('workspace_id'), `${label} must mention optional workspace_id`);
  }

  // All 3 grok docs must prefix every MCP tool with dsh-crew__ and use LF
  for (const grokFile of [
    ['grok', 'commands', 'dsh-config.md'],
    ['grok', 'commands', 'dsh-status.md'],
    ['grok', 'commands', 'dsh-playbook.md'],
  ]) {
    const label = grokFile.join('/');
    const text = read(...grokFile);
    assert.equal(text.includes('\r\n'), false, `${label} must use LF line endings`);
    assert.equal(
      /(^|[^_a-z-])dsh_(swarm_worker|worker_status|worker_result|worker_cancel|worker_config|worker_probe|session_close)/.test(text),
      false,
      `${label} must prefix every MCP tool with dsh-crew__`,
    );
  }
});

test('T5/4: CHANGELOG.md carries a complete bilingual [0.8.0] section between [Unreleased] and [0.7.1]', () => {
  const changelog = read('CHANGELOG.md');
  const unreleasedAt = changelog.indexOf('## [Unreleased]');
  const v080At = changelog.indexOf('## [0.8.0]');
  const v071At = changelog.indexOf('## [0.7.1]');

  assert.ok(unreleasedAt >= 0, 'CHANGELOG.md must have [Unreleased]');
  assert.ok(v080At > unreleasedAt, '## [0.8.0] must appear after [Unreleased]');
  assert.ok(v071At > v080At, '## [0.8.0] must precede ## [0.7.1]');

  const section = changelog.slice(v080At, v071At);
  for (const required of [
    '<0.5.0-0',
    'prepend: true',
    'fireTurnWatchdog',
    'imageRequestTarget',
    'workspace/session-stop',
    'version-mismatch',
    'provider-probe',
    'agentTeams',
    'workspace_id',
    'readEvents',
    './icon',
    'include_providers',
    'available_providers_summary',
    'SESSION_BUSY',
  ]) {
    assert.ok(section.includes(required), `CHANGELOG.md [0.8.0] section must mention ${required}`);
  }
  assert.match(section, /[\u4e00-\u9fff]/, 'CHANGELOG.md [0.8.0] section must include Chinese bilingual summary');
});

test('T5/5: README.md and README.zh.md reflect v0.8.0, DSH 0.3–0.4 dual compat, new knobs, and have no stale active-version drift', () => {
  for (const file of ['README.md', 'README.zh.md']) {
    const text = read(file);
    assert.match(text, /v0\.8\.0/, `${file} must highlight v0.8.0`);
    assert.ok(text.includes('>=0.3.0-rc.3 <0.5.0-0'), `${file} must document engines.dsh >=0.3.0-rc.3 <0.5.0-0`);
    assert.match(text, /0\.3\.0-rc\.3\s*~\s*0\.4\.x/, `${file} must document DSH 0.3.0-rc.3 ~ 0.4.x support`);
    assert.ok(text.includes('include_providers'), `${file} must document include_providers`);
    assert.ok(text.includes('available_providers_summary'), `${file} must document available_providers_summary`);
    assert.ok(text.includes('workspace_id'), `${file} must document workspace_id`);
    assert.match(text, /workbuddy/i, `${file} must document WorkBuddy / opencode-go provider-probe dual compat`);

    // Top 120 lines (hero / requirements / compatibility) must not claim old 0.7.1 headline or 0.3-only range
    const topSection = text.split(/\r?\n/).slice(0, 120).join('\n');
    assert.equal(topSection.includes('v0.7.1'), false, `${file} top section must not advertise stale v0.7.1`);
    assert.equal(topSection.includes('<0.4.0-0'), false, `${file} top section must not carry stale <0.4.0-0`);
    assert.equal(/0\.3\.0-rc\.3\s*~\s*0\.3\.x/.test(topSection), false, `${file} top section must not restrict DSH to 0.3.x only`);
  }
});

test('T5/6: SECURITY.md, CONTRIBUTING.md, issue templates, PATTERN-AUDIT.md, copy.ts, and all 6 SVGs are drift-free', () => {
  const security = read('SECURITY.md');
  assert.ok(security.includes('`0.8.x`'), 'SECURITY.md must cover 0.8.x');
  assert.ok(security.includes('>=0.3.0-rc.3 <0.5.0-0'), 'SECURITY.md must list >=0.3.0-rc.3 <0.5.0-0 for 0.8.x');
  assert.equal(/use DSH `0\.3\.x` default host authentication/.test(security), false, 'SECURITY.md must cover DSH 0.3.x / 0.4.x host auth');

  const contributing = read('CONTRIBUTING.md');
  assert.match(contributing, /0\.3\.0-rc\.3\s*~\s*0\.4\.x/, 'CONTRIBUTING.md must update DSH integration requirement to 0.3.0-rc.3 ~ 0.4.x');
  assert.equal(/0\.3\.0-rc\.3\s*~\s*0\.3\.x/.test(contributing), false, 'CONTRIBUTING.md must not keep stale 0.3.x-only range');

  for (const tpl of ['bug_report.yml', 'compat_report.yml']) {
    const content = read('.github', 'ISSUE_TEMPLATE', tpl);
    assert.match(content, /0\.8\.0/, `${tpl} placeholder must reference 0.8.0`);
    assert.match(content, /0\.4\.0/, `${tpl} placeholder must mention DSH 0.4.x`);
    assert.equal(content.includes('"e.g. 0.7.0"'), false, `${tpl} must not keep stale 0.7.0 placeholder`);
  }

  const testFileCount = readdirSync(join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs')).length;
  const patternAuditTop = read('docs', 'PATTERN-AUDIT.md').split(/\r?\n/).slice(0, 12).join('\n');
  assert.ok(
    patternAuditTop.includes(`${testFileCount} test files`),
    `docs/PATTERN-AUDIT.md top note must reflect current test file count (${testFileCount} test files)`,
  );

  const copyTs = read('src', 'client', 'copy.ts');
  assert.equal(copyTs.includes('<0.4.0-0'), false, 'src/client/copy.ts must not contain stale <0.4.0-0');
  assert.equal(copyTs.split('builtInPresetNames:').length - 1, 2, 'copy.ts must keep bilingual builtInPresetNames');

  const svgs = [
    'architecture-en-dark.svg',
    'architecture-en-light.svg',
    'architecture-zh-dark.svg',
    'architecture-zh-light.svg',
    'report-offload-dark.svg',
    'report-offload-light.svg',
  ];
  for (const name of svgs) {
    const svg = read('docs', 'assets', name);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `${name} must be valid SVG`);
    assert.equal(svg.includes('<0.4.0-0'), false, `${name} must not contain stale <0.4.0-0`);
    assert.equal(svg.includes('0.7.1'), false, `${name} must not contain stale 0.7.1`);
    assert.equal(/0\.3\.x only/i.test(svg), false, `${name} must not contain stale 0.3.x only`);
  }
});
