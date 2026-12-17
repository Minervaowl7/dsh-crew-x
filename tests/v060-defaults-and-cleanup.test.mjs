import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLOBAL_CONFIG_DEFAULTS } from '../src/config-store.mjs';
import { buildExpectedFiles } from '../scripts/sync-host-docs.mjs';
import {
  installAgy,
  installClaudeCode,
  installCodex,
  installGrok,
  installStatus,
  uninstallAgy,
  uninstallClaudeCode,
  uninstallCodex,
  uninstallGrok,
} from '../src/install/install.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function readRepoFile(relPath) {
  return readFileSync(join(repoRoot, relPath), 'utf8');
}

function makeTempHome(tag) {
  return mkdtempSync(join(tmpdir(), `dsh-crew-v060-${tag}-`));
}

function seedLegacyAgents(dir, files) {
  mkdirSync(dir, { recursive: true });
  for (const f of files) {
    writeFileSync(join(dir, f), `legacy ${f}\n`);
  }
  writeFileSync(join(dir, 'user-custom-agent.md'), 'keep me\n');
}

function assertLegacyCleanedWithBackup(dir, files) {
  const entries = readdirSync(dir);
  for (const f of files) {
    assert.equal(existsSync(join(dir, f)), false, `${f} must be removed from ${dir}`);
    assert.equal(
      entries.some((e) => e.startsWith(`${f}.dsh-crew-backup-`)),
      true,
      `backup must exist for removed ${f} in ${dir}`,
    );
  }
  assert.equal(readFileSync(join(dir, 'user-custom-agent.md'), 'utf8'), 'keep me\n');
}

test('GLOBAL_CONFIG_DEFAULTS reflects v0.6.0 factory defaults', () => {
  assert.equal(GLOBAL_CONFIG_DEFAULTS.default_effort, 'high');
  assert.equal(GLOBAL_CONFIG_DEFAULTS.inline_max_chars, 50000);
  assert.equal(GLOBAL_CONFIG_DEFAULTS.hub_boot_timeout_sec, 60);
  assert.equal(GLOBAL_CONFIG_DEFAULTS.vision_provider, 'off');
  assert.equal(GLOBAL_CONFIG_DEFAULTS.vision_model, '');
  assert.equal(GLOBAL_CONFIG_DEFAULTS.imagegen_provider, 'off');
});

test('useCrewConfig hubBootSaved falls back to 60 seconds for missing or invalid values', () => {
  const source = readRepoFile('src/client/hooks/useCrewConfig.ts');
  const initializer = source.match(/const hubBootSaved = \(\(\) => \{[\s\S]*?\}\)\(\);/);
  assert.ok(initializer, 'hubBootSaved initializer must exist');
  const body = initializer[0];
  assert.equal(
    body.includes("if (raw === null || raw === undefined || String(raw).trim() === '') return 60;"),
    true,
    'hubBootSaved must fall back to 60 seconds for a missing or blank value',
  );
  assert.equal(
    body.includes('return Number.isFinite(n) ? n : 60;'),
    true,
    'hubBootSaved must fall back to 60 seconds for a non-finite value',
  );
  assert.equal(body.includes('return 25;'), false, 'hubBootSaved must not retain the old 25-second missing-value fallback');
  assert.equal(body.includes(': 25;'), false, 'hubBootSaved must not retain the old 25-second non-finite fallback');
});

test('all 4 dsh-config docs use the v0.6.0 inline and hub boot defaults with LF line endings', () => {
  const docs = [
    'agy/skills/dsh-config/SKILL.md',
    'codex/prompts/dsh-config.md',
    'commands/config.md',
    'grok/commands/dsh-config.md',
  ];
  for (const relPath of docs) {
    const content = readRepoFile(relPath);
    assert.equal(
      content.includes('`inline_max_chars=<int>` (`50000` default;'),
      true,
      `${relPath} must document inline_max_chars default 50000`,
    );
    assert.equal(content.includes('20000'), false, `${relPath} must not retain the old inline_max_chars default 20000`);
    assert.equal(
      content.includes('| `hub_boot_timeout_sec` | `60` |'),
      true,
      `${relPath} must document hub_boot_timeout_sec default 60`,
    );
    assert.doesNotMatch(
      content,
      /hub_boot_timeout_sec[^\n]*\b25\b/,
      `${relPath} must not retain the old hub_boot_timeout_sec default 25`,
    );
    if (relPath.startsWith('grok/')) {
      assert.equal(content.includes('dsh-crew__dsh_worker_config'), true, `${relPath} must use namespaced dsh-crew__dsh_worker_config`);
    } else {
      assert.equal(content.includes('dsh-crew__'), false, `${relPath} must not use grok-only dsh-crew__ prefix`);
    }
    assert.equal(content.includes('\r\n'), false, `${relPath} must use LF line endings`);
  }
});

test('templates and READMEs contain no legacy inline_max_chars 20000 or hub_boot_timeout_sec 25 defaults', () => {
  const files = [
    ...readdirSync(join(repoRoot, 'templates')).map((name) => `templates/${name}`),
    'README.md',
    'README.zh.md',
  ];
  for (const relPath of files) {
    const content = readRepoFile(relPath);
    assert.doesNotMatch(
      content,
      /inline_max_chars[^\n]*\b20000\b/,
      `${relPath} must not retain the old inline_max_chars default 20000`,
    );
    assert.doesNotMatch(
      content,
      /hub_boot_timeout_sec[^\n]*\b25\b/,
      `${relPath} must not retain the old hub_boot_timeout_sec default 25`,
    );
  }
});

test('sync-host-docs buildExpectedFiles emits only the 4 host playbooks with LF line endings', () => {
  const files = buildExpectedFiles();
  assert.deepEqual(
    files.map((f) => f.relPath),
    [
      'commands/playbook.md',
      'agy/skills/dsh-playbook/SKILL.md',
      'codex/prompts/dsh-playbook.md',
      'grok/commands/dsh-playbook.md',
    ],
  );
  for (const f of files) {
    assert.equal(f.content.includes('\r\n'), false, `${f.relPath} must use LF line endings`);
  }
});

test('status detection uses MCP config / Playbook rather than legacy ds-flash agent files', () => {
  const home = makeTempHome('status');
  try {
    // Seed only legacy ds-flash files without MCP config or Playbook.
    mkdirSync(join(home, '.gemini', 'config', 'agents'), { recursive: true });
    writeFileSync(join(home, '.gemini', 'config', 'agents', 'ds-flash.md'), 'legacy\n');
    mkdirSync(join(home, '.codex', 'agents'), { recursive: true });
    writeFileSync(join(home, '.codex', 'agents', 'ds-flash.toml'), 'legacy\n');
    mkdirSync(join(home, '.grok', 'agents'), { recursive: true });
    writeFileSync(join(home, '.grok', 'agents', 'ds-flash.md'), 'legacy\n');

    assert.equal(installStatus({ home }).agy.installed, false);
    assert.equal(installStatus({ home }).codex.installed, false);
    assert.equal(installStatus({ home }).grok.installed, false);

    // Playbook / MCP presence reports installed = true.
    mkdirSync(join(home, '.gemini', 'config', 'skills', 'dsh-playbook'), { recursive: true });
    writeFileSync(join(home, '.gemini', 'config', 'skills', 'dsh-playbook', 'SKILL.md'), '# pb\n');
    mkdirSync(join(home, '.codex', 'prompts'), { recursive: true });
    writeFileSync(join(home, '.codex', 'prompts', 'dsh-playbook.md'), '# pb\n');
    mkdirSync(join(home, '.grok', 'commands'), { recursive: true });
    writeFileSync(join(home, '.grok', 'commands', 'dsh-playbook.md'), '# pb\n');

    assert.equal(installStatus({ home }).agy.installed, true);
    assert.equal(installStatus({ home }).codex.installed, true);
    assert.equal(installStatus({ home }).grok.installed, true);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('all 4 host installers clean up legacy ds-flash/ds-pro on BOTH reinstall and uninstall without disturbing other agents or third-party marketplaces', async () => {
  const home = makeTempHome('cleanup');
  try {
    // Seed a third-party dsh-crew marketplace in Claude settings.json.
    mkdirSync(join(home, '.claude'), { recursive: true });
    writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({
      extraKnownMarketplaces: {
        'dsh-crew': { source: { source: 'directory', path: '/third-party/dsh-crew' } },
      },
      enabledPlugins: {
        'dsh-crew@dsh-crew': true,
      },
    }, null, 2));

    // 1. Reinstall cleans up legacy agents across all 4 hosts.
    const claudeDir = join(home, '.claude', 'agents');
    const agyDir = join(home, '.gemini', 'config', 'agents');
    const codexDir = join(home, '.codex', 'agents');
    const grokDir = join(home, '.grok', 'agents');

    seedLegacyAgents(claudeDir, ['ds-flash.md', 'ds-pro.md']);
    seedLegacyAgents(agyDir, ['ds-flash.md', 'ds-pro.md']);
    seedLegacyAgents(codexDir, ['ds-flash.toml', 'ds-pro.toml']);
    seedLegacyAgents(grokDir, ['ds-flash.md', 'ds-pro.md']);

    await installClaudeCode({ home });
    installAgy({ home });
    installCodex({ home });
    installGrok({ home });

    assertLegacyCleanedWithBackup(claudeDir, ['ds-flash.md', 'ds-pro.md']);
    assertLegacyCleanedWithBackup(agyDir, ['ds-flash.md', 'ds-pro.md']);
    assertLegacyCleanedWithBackup(codexDir, ['ds-flash.toml', 'ds-pro.toml']);
    assertLegacyCleanedWithBackup(grokDir, ['ds-flash.md', 'ds-pro.md']);

    // Third-party dsh-crew marketplace survives Claude reinstall.
    const afterInstall = JSON.parse(readFileSync(join(home, '.claude', 'settings.json'), 'utf8'));
    assert.ok(afterInstall.extraKnownMarketplaces['dsh-crew']);
    assert.equal(afterInstall.enabledPlugins['dsh-crew@dsh-crew'], true);

    // 2. Uninstall also cleans up legacy agents across all 4 hosts.
    seedLegacyAgents(claudeDir, ['ds-flash.md', 'ds-pro.md']);
    seedLegacyAgents(agyDir, ['ds-flash.md', 'ds-pro.md']);
    seedLegacyAgents(codexDir, ['ds-flash.toml', 'ds-pro.toml']);
    seedLegacyAgents(grokDir, ['ds-flash.md', 'ds-pro.md']);

    await uninstallClaudeCode({ home });
    uninstallAgy({ home });
    uninstallCodex({ home });
    uninstallGrok({ home });

    assertLegacyCleanedWithBackup(claudeDir, ['ds-flash.md', 'ds-pro.md']);
    assertLegacyCleanedWithBackup(agyDir, ['ds-flash.md', 'ds-pro.md']);
    assertLegacyCleanedWithBackup(codexDir, ['ds-flash.toml', 'ds-pro.toml']);
    assertLegacyCleanedWithBackup(grokDir, ['ds-flash.md', 'ds-pro.md']);

    const afterUninstall = JSON.parse(readFileSync(join(home, '.claude', 'settings.json'), 'utf8'));
    assert.ok(afterUninstall.extraKnownMarketplaces['dsh-crew']);
    assert.equal(afterUninstall.enabledPlugins['dsh-crew@dsh-crew'], true);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
