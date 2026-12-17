// v0.4.0 Batch 4 release sync: version alignment, the five `hub_*` config
// defaults, the settings-panel wiring for them, and four-host doc parity.
//
// Scope discipline: this file only READS shipped artifacts (manifests, the MCP
// server entry, the client panel source, GLOBAL_CONFIG_DEFAULTS, and the
// host docs/playbooks). It imports nothing that writes and mutates no HOME:
// src/config-store.mjs resolves ~/.config/dsh-crew dynamically on call and has
// zero import-time side effects, so GLOBAL_CONFIG_DEFAULTS is imported directly.
//
// What it protects:
//   - a release where package.json / plugin.json / marketplace.json / server.mjs
//     disagree about the version (the host displays plugin.json while smoke:pack
//     compares package.json + server.mjs, so drift ships a lying build);
//   - `GLOBAL_CONFIG_DEFAULTS` silently losing one of the five v0.4.0 routing
//     keys — `writeGlobalConfig` drops any key outside that whitelist, so a
//     missing key turns the settings panel's save into a silent no-op;
//   - the panel exposing fewer than all five keys, or saving one outside the
//     `applyPatch` / `field` chain (which would let a probe overtake its own save
//     again — the Issue #1 race);
//   - any of the four host config docs / playbooks forgetting a key or a guard,
//     which leaves that host unable to set — or misinformed about — the option.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLOBAL_CONFIG_DEFAULTS } from '../src/config-store.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8');

const EXPECTED_VERSION = '0.6.0';

const HUB_CONFIG_KEYS = [
  'hub_target',
  'hub_auto_start',
  'hub_idle_shutdown_sec',
  'hub_profile',
  'hub_boot_timeout_sec',
];

const CONFIG_DOCS = [
  ['commands', 'config.md'],
  ['agy', 'skills', 'dsh-config', 'SKILL.md'],
  ['codex', 'prompts', 'dsh-config.md'],
  ['grok', 'commands', 'dsh-config.md'],
];

// Anti-dogma list mirrored from tests/agy-permissions.test.mjs: a playbook may
// describe signatures and invariants, never a scheduling policy.
const DOGMAS = [
  /wait_seconds/,
  /batch (?:of )?(?:at most|max(?:imum)?) \d+/i,
  /最多\s*\d+\s*个/,
  /must (?:always )?pass \d+\s*(?:s|seconds?)/i,
];

// (GLOBAL_CONFIG_DEFAULTS is imported directly from ../src/config-store.mjs.)

// ---------------------------------------------------------------------------
// 1. version alignment
// ---------------------------------------------------------------------------

test('package.json, plugin.json, marketplace.json and server.mjs all report 0.6.0', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, EXPECTED_VERSION, 'package.json version');

  const plugin = JSON.parse(read('.claude-plugin', 'plugin.json'));
  assert.equal(plugin.name, 'dsh-crew-x', 'plugin.json name');
  assert.equal(plugin.version, EXPECTED_VERSION, '.claude-plugin/plugin.json version');

  const marketplace = JSON.parse(read('.claude-plugin', 'marketplace.json'));
  assert.ok(Array.isArray(marketplace.plugins), 'marketplace.plugins is an array');
  const entry = marketplace.plugins.find((p) => p?.name === 'dsh-crew-x');
  assert.ok(entry, 'marketplace.json carries a dsh-crew-x plugin entry');
  assert.equal(entry.version, EXPECTED_VERSION, 'marketplace plugin version');

  // The MCP server's advertised version is a literal in the source; lib/server.mjs
  // is bundled from it, so only the source is pinned here.
  const server = read('src', 'server.mjs');
  assert.match(
    server,
    /new McpServer\(\{\s*name:\s*'dsh-crew-x',\s*version:\s*'0\.6\.0'\s*\}\)/,
    "src/server.mjs must declare new McpServer({ name: 'dsh-crew-x', version: '0.6.0' })",
  );
  assert.equal(
    /new McpServer\([^)]*version:\s*'0\.3\.\d'/.test(server),
    false,
    'src/server.mjs still advertises a 0.3.x version',
  );
});

test('CHANGELOG.md documents a 0.4.0 section between [Unreleased] and [0.3.1]', () => {
  const changelog = read('CHANGELOG.md');
  const unreleasedAt = changelog.indexOf('## [Unreleased]');
  assert.ok(unreleasedAt >= 0, 'CHANGELOG.md has an [Unreleased] heading');

  const heading = '## [0.4.0] - 2026-12-09';
  const at = changelog.indexOf(heading);
  assert.ok(at > unreleasedAt, `${heading} must sit under [Unreleased]`);

  const nextSection = changelog.indexOf('## [0.3.1]');
  assert.ok(nextSection > at, 'the 0.4.0 section must precede [0.3.1]');
  const section = changelog.slice(at, nextSection);

  for (const key of HUB_CONFIG_KEYS) {
    assert.ok(section.includes(key), `the 0.4.0 changelog section must name ${key}`);
  }
  for (const required of [
    'hub-boot.lock',
    'managed-hub.json',
    'HUB_SHUTTING_DOWN',
    'activeWaiters',
    'dsh-watch.mjs --hub-url',
    'src/client/index.tsx',
    'createTempWorktree',
  ]) {
    assert.ok(section.includes(required), `the 0.4.0 changelog section must mention ${required}`);
  }
});

// ---------------------------------------------------------------------------
// 2. GLOBAL_CONFIG_DEFAULTS whitelist + schema agreement
// ---------------------------------------------------------------------------

test('GLOBAL_CONFIG_DEFAULTS carries all five hub_* keys with their documented defaults', () => {
  for (const key of HUB_CONFIG_KEYS) {
    assert.notEqual(
      GLOBAL_CONFIG_DEFAULTS[key],
      undefined,
      `GLOBAL_CONFIG_DEFAULTS must define ${key} — writeGlobalConfig drops any key outside that whitelist`,
    );
  }
  assert.equal(GLOBAL_CONFIG_DEFAULTS.hub_target, 'auto');
  assert.equal(GLOBAL_CONFIG_DEFAULTS.hub_auto_start, true);
  assert.equal(GLOBAL_CONFIG_DEFAULTS.hub_idle_shutdown_sec, 300);
  assert.equal(GLOBAL_CONFIG_DEFAULTS.hub_profile, 'web');
  assert.equal(GLOBAL_CONFIG_DEFAULTS.hub_boot_timeout_sec, 60);
});

test('the hub_* defaults agree with the dsh_worker_config schema bounds in src/server.mjs', () => {
  const server = read('src', 'server.mjs');
  assert.match(
    server,
    /hub_target:\s*z\.enum\(\['auto',\s*'desktop',\s*'web'\]\)/,
    'hub_target schema must be the auto/desktop/web enum',
  );
  assert.match(
    server,
    /hub_idle_shutdown_sec:\s*z\.number\(\)\.int\(\)\.min\(0\)\.max\(86400\)/,
    'hub_idle_shutdown_sec schema must accept 0..86400 integers',
  );
  assert.match(
    server,
    /hub_boot_timeout_sec:\s*z\.number\(\)\.int\(\)\.min\(1\)\.max\(120\)/,
    'hub_boot_timeout_sec schema must accept 1..120 integers',
  );
  assert.match(server, /hub_profile:\s*z\.string\(\)\.min\(1\)/, 'hub_profile schema must reject an empty string');
  assert.match(server, /hub_auto_start:\s*z\.boolean\(\)/, 'hub_auto_start schema must be a boolean');
});

// ---------------------------------------------------------------------------
// 3. settings panel wiring
// ---------------------------------------------------------------------------

test('split src/client/** modules expose and save all five hub_* keys, merged Runtime/Hub card, and hubUrl wiring', () => {
  const indexSrc = read('src', 'client', 'index.tsx');
  const copySrc = read('src', 'client', 'copy.ts');
  const hookSrc = read('src', 'client', 'hooks', 'useCrewConfig.ts');
  const dispatchSrc = read('src', 'client', 'components', 'DispatchCard.tsx');
  const runtimeHubSrc = read('src', 'client', 'components', 'RuntimeHubCard.tsx');
  const stylesSrc = read('src', 'client', 'styles.ts');
  const customSelectSrc = read('src', 'client', 'components', 'CustomSelect.tsx');
  const wsGroupSrc = read('src', 'client', 'components', 'WorkspaceGroup.tsx');
  const clientBundle = [indexSrc, copySrc, hookSrc, dispatchSrc, runtimeHubSrc, stylesSrc, customSelectSrc, wsGroupSrc].join('\n');

  // Decomposition sanity: extracted modules are imported by the orchestrator.
  assert.match(indexSrc, /from '\.\/copy'/, 'index.tsx must import ./copy');
  assert.match(indexSrc, /from '\.\/hooks\/useCrewConfig'/, 'index.tsx must import ./hooks/useCrewConfig');
  assert.match(indexSrc, /from '\.\/components\/RuntimeHubCard'/, 'index.tsx must import ./components/RuntimeHubCard');
  assert.match(indexSrc, /from '\.\/components\/DispatchCard'/, 'index.tsx must import ./components/DispatchCard');

  // Every hub_* key is referenced and saved through the serialized save chain.
  for (const key of HUB_CONFIG_KEYS) {
    assert.ok(clientBundle.includes(key), `src/client/** must reference ${key}`);
    const viaField = new RegExp(`field\\('${key}',`).test(clientBundle);
    const viaPatch = new RegExp(`applyPatch\\(\\{\\s*${key}:`).test(clientBundle);
    assert.ok(
      viaField || viaPatch,
      `src/client/** must save ${key} through field() or applyPatch() so configSaveChainRef serialises it`,
    );
  }

  // Serial save chain lives in useCrewConfig.ts.
  assert.ok(hookSrc.includes('configSaveChainRef'), 'useCrewConfig.ts must own configSaveChainRef');
  for (const key of ['hub_idle_shutdown_sec', 'hub_profile', 'hub_boot_timeout_sec', 'default_timeout_seconds', 'hub_url']) {
    assert.match(
      hookSrc,
      new RegExp(`applyPatch\\(\\{\\s*${key}:`),
      `${key} must be committed through applyPatch({ ${key}: ... }) in useCrewConfig.ts`,
    );
  }

  // Immediate controls in merged RuntimeHubCard.tsx.
  assert.match(runtimeHubSrc, /field\('hub_target',\s*v\)/, "hub_target must be saved with field('hub_target', v)");
  assert.match(
    runtimeHubSrc,
    /field\('hub_auto_start',\s*e\.target\.checked\)/,
    "hub_auto_start must be saved with field('hub_auto_start', e.target.checked)",
  );
  assert.match(runtimeHubSrc, /checked=\{config\.hub_auto_start !== false\}/, 'hub_auto_start must read as checked when unset');

  // Drafts + inline errors exist for each validated field, and Escape reverts.
  for (const state of ['hubIdleDraft', 'hubProfileDraft', 'hubBootDraft', 'timeoutDraft']) {
    assert.ok(hookSrc.includes(state), `useCrewConfig.ts must track ${state} so an invalid value is never saved`);
  }
  for (const state of ['hubIdleError', 'hubProfileError', 'hubBootError', 'timeoutError']) {
    assert.ok(clientBundle.includes(state), `src/client/** must render an inline ${state}`);
  }
  // Bounds mirror the schema: 0..86400 for idle shutdown, 1..120 for boot timeout, 60..7200 for job timeout.
  assert.match(hookSrc, /HUB_IDLE_MIN\s*=\s*0\b/);
  assert.match(hookSrc, /HUB_IDLE_MAX\s*=\s*86400\b/);
  assert.match(hookSrc, /HUB_BOOT_MIN\s*=\s*1\b/);
  assert.match(hookSrc, /HUB_BOOT_MAX\s*=\s*120\b/);
  assert.match(hookSrc, /TIMEOUT_MIN\s*=\s*60\b/);
  assert.match(hookSrc, /TIMEOUT_MAX\s*=\s*7200\b/);

  // Escape reverts every draft: commit path in useCrewConfig.ts + Escape handler in the card.
  for (const setter of ['setHubIdleDraft(null)', 'setHubBootDraft(null)', 'setHubProfileDraft(null)', 'setTimeoutDraft(null)']) {
    assert.ok(
      (clientBundle.split(setter).length - 1) >= 2,
      `${setter} must be reachable from both the commit path and an Escape revert`,
    );
  }

  // P1.2b layout & semantics:
  // 1) default_timeout_seconds moved to DispatchCard;
  assert.ok(dispatchSrc.includes('commitTimeout'), 'DispatchCard.tsx must host default_timeout_seconds');
  assert.equal(runtimeHubSrc.includes('default_timeout_seconds'), false, 'RuntimeHubCard.tsx must not host default_timeout_seconds');
  // 2) Merged Runtime + Hub card exposes auto/hub only (standalone retired in v0.6.0);
  //    boot params collapse when desktop or !hub_auto_start.
  assert.ok(runtimeHubSrc.includes('copy.cardRuntimeHub'), 'RuntimeHubCard.tsx must render the merged cardRuntimeHub');
  assert.ok(runtimeHubSrc.includes("'auto', 'hub'"), 'RuntimeHubCard.tsx must offer only auto and hub execution modes');
  assert.equal(runtimeHubSrc.includes('standalone'), false, 'RuntimeHubCard.tsx must not expose the retired standalone mode');
  assert.equal(copySrc.includes('runtimeStandaloneHint'), false, 'copy.ts must not carry the retired runtimeStandaloneHint');
  assert.match(runtimeHubSrc, /hubTarget\s*!==\s*'desktop'\s*&&\s*hubAutoStart/, 'RuntimeHubCard.tsx must disable/collapse boot params for desktop or !hub_auto_start');
  // 3) hub_url lives inside default-collapsed Advanced disclosure with auto-expand on custom value;
  assert.ok(runtimeHubSrc.includes('copy.hubAdvancedTitle'), 'RuntimeHubCard.tsx must expose the Advanced: Pin Hub URL disclosure');
  assert.ok(runtimeHubSrc.includes('hasCustomHubUrl'), 'RuntimeHubCard.tsx must auto-expand when hub_url has a non-empty / non-default value');
  // 4) Uses backend-reported hubUrl instead of window.location.origin;
  assert.match(indexSrc, /setHubUrl\(/, 'index.tsx must store hubUrl from GET /config');
  assert.ok(runtimeHubSrc.includes('copy.hubDiscoveryHint(hubUrl)'), 'RuntimeHubCard.tsx must render hubDiscoveryHint(hubUrl)');
  assert.equal(clientBundle.includes('window.location.origin'), false, 'src/client/** must never use window.location.origin (breaks DSH Desktop dsh-app://app)');

  // Bilingual copy: every new string must exist in BOTH COPY.zh and COPY.en.
  for (const marker of [
    'cardDispatch:', 'cardRuntimeHub:', 'hubTargetDesc:',
    'hubAutoStartHint:', 'hubIdleShutdownHint:', 'hubIdleInvalid:', 'hubProfileHint:',
    'hubProfileEmpty:', 'hubBootTimeoutHint:', 'hubBootInvalid:', 'hubPinningHint:',
    'hubAdvancedTitle:', 'hubAdvancedCustomReminder:',
  ]) {
    const occurrences = copySrc.split(marker).length - 1;
    assert.equal(occurrences, 2, `${marker} must exist in both COPY.zh and COPY.en (found ${occurrences})`);
  }
  // modeDesc carries only the two surviving execution modes, in both languages.
  assert.equal(copySrc.includes('standalone:'), false, 'copy.ts modeDesc must not carry the retired standalone mode');
  assert.equal(copySrc.split('modeDesc:').length - 1, 2, 'modeDesc must exist in both COPY.zh and COPY.en');
  // Option A alignment in copy.ts: hub_target="web" never mentions "manual web hub" routing.
  assert.equal(/managed \/ manual web hub|托管 \/ 手动起的 Web Hub/.test(copySrc), false, 'copy.ts must align hub_target="web" to Option A');

  // Merged card is mounted in the runtime group in index.tsx.
  const runtimeGroupAt = indexSrc.indexOf('{copy.groupRuntime}');
  const runtimeCardAt = indexSrc.indexOf('<RuntimeHubCard');
  assert.ok(runtimeGroupAt >= 0, 'the runtime group header must exist in index.tsx');
  assert.ok(runtimeCardAt > runtimeGroupAt, 'RuntimeHubCard must be mounted under the runtime group header');
});

// ---------------------------------------------------------------------------
// 4. four-host config-doc & playbook parity
// ---------------------------------------------------------------------------

test('all four host config docs document every hub_* key and the routing guards', () => {
  for (const parts of CONFIG_DOCS) {
    const label = parts.join('/');
    const text = read(...parts);

    for (const key of HUB_CONFIG_KEYS) {
      assert.ok(text.includes(key), `${label} must document ${key}`);
    }
    // The three hub_target values must each be spelled out.
    for (const value of ['auto', 'desktop', 'web']) {
      assert.ok(text.includes(value), `${label} must document the hub_target value ${value}`);
    }
    // The singleton fence, the drain code, and the watcher pin flag.
    for (const required of ['hub-boot.lock', 'managed-hub.json', 'HUB_SHUTTING_DOWN', '--hub-url']) {
      assert.ok(text.includes(required), `${label} must mention ${required}`);
    }
    // The read-only guarantee: asking where a hub is never starts one.
    assert.match(text, /allowAutoStart:\s*false/, `${label} must state that read-only tools never auto-start a hub`);
    // The model-facing tool must still be named (grok uses a namespaced dialect).
    assert.ok(text.includes('dsh_worker_config'), `${label} must name the dsh_worker_config tool`);
  }

  // grok's namespaced dialect: the tool keeps its dsh-crew__ prefix.
  const grok = read('grok', 'commands', 'dsh-config.md');
  assert.ok(grok.includes('dsh-crew__dsh_worker_config'), 'grok config doc must use dsh-crew__dsh_worker_config');
  // Strip every correctly prefixed mention, then no bare one may remain.
  const grokStripped = grok.split('dsh-crew__dsh_worker_config').join('');
  assert.equal(
    grokStripped.includes('dsh_worker_config'),
    false,
    'grok config doc must prefix every dsh_worker_config mention with dsh-crew__',
  );
});

test('all four playbooks list the hub_* parameters and the --hub-url watcher flag without doctrine', () => {
  const playbooks = [
    ['commands', 'playbook.md'],
    ['agy', 'skills', 'dsh-playbook', 'SKILL.md'],
    ['codex', 'prompts', 'dsh-playbook.md'],
    ['grok', 'commands', 'dsh-playbook.md'],
  ];

  for (const parts of playbooks) {
    const label = parts.join('/');
    const text = read(...parts);

    for (const key of HUB_CONFIG_KEYS) {
      assert.ok(text.includes(key), `${label} must list ${key} in the dsh_worker_config parameter set`);
    }
    for (const required of ['--hub-url', 'hub-boot.lock', 'HUB_SHUTTING_DOWN']) {
      assert.ok(text.includes(required), `${label} must document ${required}`);
    }
    // No scheduling policy may ride along with the routing note.
    for (const dogma of DOGMAS) {
      assert.equal(dogma.test(text), false, `${label} hard-codes a scheduling rule: ${dogma}`);
    }
  }

  // grok's namespaced playbook: no bare tool name may appear.
  const grokPlaybook = read('grok', 'commands', 'dsh-playbook.md');
  assert.equal(
    /(^|[^_a-z-])dsh_(swarm_worker|worker_status|worker_result|worker_cancel|worker_config|worker_probe|session_close)/.test(grokPlaybook),
    false,
    'grok/commands/dsh-playbook.md must prefix every MCP tool with dsh-crew__',
  );
});

test('README.md and README.zh.md document the hub_* settings, --hub-url and the drain guard', () => {
  for (const file of ['README.md', 'README.zh.md']) {
    const text = read(file);
    for (const key of HUB_CONFIG_KEYS) {
      assert.ok(text.includes(key), `${file} must document ${key}`);
    }
    assert.ok(text.includes('--hub-url'), `${file} must document the watcher's --hub-url flag`);
    assert.ok(text.includes('HUB_SHUTTING_DOWN'), `${file} must document the draining guard`);
    assert.ok(text.includes('hub-boot.lock'), `${file} must document the singleton boot fence`);
  }

  // The historical v0.3.1 note documents a default change, not the current
  // version — it must survive the bump.
  const readme = read('README.md');
  assert.ok(readme.includes('updated in v0.3.1+'), 'README.md must keep its historical v0.3.1 default-change note');
  assert.ok(
    !/dsh-crew-x", version: "0\.3\.1/.test(readme),
    'README.md must not still advertise 0.3.1 as the shipped version',
  );
});
