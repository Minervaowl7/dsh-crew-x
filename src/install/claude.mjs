// @ts-check
// Claude Code plugin + statusline HUD installer (Realm-isolated).

import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { migrateLegacyConfigDir, readJson } from '../config-store.mjs';
import { findUsableBash } from '../win-spawn.mjs';
import { agyMcpPermissionRule } from './agy.mjs';
import { backup, cleanupLegacyAgents, LEGACY_MCP_TOOLS, ROOT } from './shared.mjs';

const PLUGIN_NAME = 'dsh-crew-x';
const MARKETPLACE_NAME = 'dsh-crew-x';
const PLUGIN_KEY = `${PLUGIN_NAME}@${MARKETPLACE_NAME}`;
const MCP_SERVER_NAME = 'dsh-crew'; // matches .mcp.json mcpServers key
const CLAUDE_PERM_PREFIX = `mcp__plugin_${PLUGIN_NAME}_`;
const LEGACY_CLAUDE_PERM_PREFIXES = ['mcp__plugin_dsh-workers_', 'mcp__plugin_dsh-crew_'];
const LEGACY_MARKETPLACE_NAME = 'dsh-crew';
const LEGACY_PLUGIN_KEY = 'dsh-crew@dsh-crew';
// v0.3.0 unified surface: the former single-task dispatch tools were merged
// into `dsh_swarm_worker` (task / tasks[] × wait), so the roster is 7 tools.
const MCP_TOOLS = [
  'dsh_swarm_worker',
  'dsh_worker_status',
  'dsh_worker_result',
  'dsh_worker_cancel',
  'dsh_worker_config',
  'dsh_worker_probe',
  'dsh_session_close',
];

/**
 * True only when a marketplace entry points at this repository's ROOT.
 * Used to migrate legacy `dsh-crew` entries safely: a same-named marketplace
 * that points somewhere else is a third-party entry and must be left alone.
 */
function marketplaceEntryPointsToRoot(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const p = entry.path ?? entry.source?.path;
  return typeof p === 'string' && resolve(p) === ROOT;
}

/**
 * Array-form extraKnownMarketplaces entries are keyed objects shaped like
 * { "dsh-crew-x": { source: { source: 'directory', path } } } — never arrays
 * of paths. Match any element that names this or a pre-rename marketplace, or
 * whose directory (source.path, or a top-level path for safety) resolves to
 * the repo ROOT this installer registers — that last check covers legacy
 * entries such as { "dsh-crew": { source: { path: ROOT } } }.
 */
function isDshMarketplaceEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (Object.prototype.hasOwnProperty.call(entry, MARKETPLACE_NAME)) return true;
  // Pre-rename name: ours by definition, safe to match by key alone.
  if (Object.prototype.hasOwnProperty.call(entry, 'dsh-workers')) return true;
  // Legacy `dsh-crew` by key ONLY when it points at this repo — a same-named
  // third-party marketplace must not be filtered out here.
  if (marketplaceEntryPointsToRoot(entry)) return true;
  const candidates = [entry, ...Object.values(entry).filter((v) => v && typeof v === 'object')];
  return candidates.some((v) => {
    const p = v.path ?? v.source?.path;
    return typeof p === 'string' && resolve(p) === ROOT;
  });
}

/** An array-form element that names the legacy marketplace from another path. */
function isForeignLegacyMarketplaceEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (!Object.prototype.hasOwnProperty.call(entry, LEGACY_MARKETPLACE_NAME)) return false;
  return !marketplaceEntryPointsToRoot(entry[LEGACY_MARKETPLACE_NAME]);
}

export function claudeStatus({ home = homedir() } = {}) {
  const settings = readJson(join(home, '.claude', 'settings.json'), {});
  const enabled = settings.enabledPlugins;
  const claudeInstalled = !!(enabled && !Array.isArray(enabled) && enabled[PLUGIN_KEY]);
  const hudWired = typeof settings.statusLine?.command === 'string'
    && settings.statusLine.command.includes('worker-segment.sh');
  return { installed: claudeInstalled, hud: hudWired };
}

/** @param {Record<string, any>} [options] */
export async function installClaudeCode({ home = homedir(), statusline = false, _findBash = findUsableBash, _platform = process.platform } = {}) {
  migrateLegacyConfigDir({ home });
  const actions = [];

  // The repo is its own marketplace: .claude-plugin/marketplace.json lists the
  // plugin with source './'. Pointing at the parent directory instead would
  // need a manifest written into whatever directory the user cloned into.
  const mpDir = ROOT;
  actions.push(`marketplace: ${mpDir} (self-marketplace, source ./)`);

  // Clean up any legacy ds-flash / ds-pro user agent files left by older versions.
  cleanupLegacyAgents(join(home, '.claude', 'agents'), ['ds-flash.md', 'ds-pro.md'], actions);

  // 2. settings.json: marketplace + enabledPlugins + permissions allowlist.
  const settingsFile = join(home, '.claude', 'settings.json');
  mkdirSync(dirname(settingsFile), { recursive: true });
  const bak = backup(settingsFile);
  if (bak) actions.push(`backup: ${bak}`);
  const settings = readJson(settingsFile, {});

  // Both fields are records (see json.schemastore.org/claude-code-settings.json).
  // Older versions of this installer wrote arrays, which Claude Code ignores
  // with a warning — migrate those in place.
  const markets = (settings.extraKnownMarketplaces && !Array.isArray(settings.extraKnownMarketplaces)
    && typeof settings.extraKnownMarketplaces === 'object') ? settings.extraKnownMarketplaces : {};
  if (Array.isArray(settings.extraKnownMarketplaces)) actions.push('migrated legacy extraKnownMarketplaces array');
  markets[MARKETPLACE_NAME] = { source: { source: 'directory', path: mpDir } };
  if (markets['dsh-workers']) {
    delete markets['dsh-workers'];
    actions.push('removed pre-rename dsh-workers marketplace entry');
  }
  // Legacy `dsh-crew` marketplace: migrate only when it points at this repo.
  // A same-named marketplace registered from another path is someone else's
  // and must survive untouched.
  let migratedLegacyDshCrew = false;
  if (markets[LEGACY_MARKETPLACE_NAME] && marketplaceEntryPointsToRoot(markets[LEGACY_MARKETPLACE_NAME])) {
    delete markets[LEGACY_MARKETPLACE_NAME];
    migratedLegacyDshCrew = true;
    actions.push(`migrated legacy ${LEGACY_MARKETPLACE_NAME} marketplace entry to ${MARKETPLACE_NAME}`);
  }
  settings.extraKnownMarketplaces = markets;

  const enabled = (settings.enabledPlugins && !Array.isArray(settings.enabledPlugins)
    && typeof settings.enabledPlugins === 'object') ? settings.enabledPlugins : {};
  if (Array.isArray(settings.enabledPlugins)) {
    for (const key of settings.enabledPlugins) if (typeof key === 'string') enabled[key] = true;
    actions.push('migrated legacy enabledPlugins array');
  }
  enabled[PLUGIN_KEY] = true;
  if (enabled['dsh-workers@dsh-workers']) {
    delete enabled['dsh-workers@dsh-workers'];
    actions.push('removed pre-rename dsh-workers plugin entry');
  }
  if (migratedLegacyDshCrew && enabled[LEGACY_PLUGIN_KEY]) {
    delete enabled[LEGACY_PLUGIN_KEY];
    actions.push(`removed legacy ${LEGACY_PLUGIN_KEY} plugin entry`);
  }
  settings.enabledPlugins = enabled;

  settings.permissions = settings.permissions ?? {};
  let allow = Array.isArray(settings.permissions.allow) ? settings.permissions.allow : [];
  const [PRE_RENAME_PERM_PREFIX, LEGACY_DSH_CREW_PERM_PREFIX] = LEGACY_CLAUDE_PERM_PREFIXES;
  const preRename = allow.filter((r) => typeof r === 'string' && r.startsWith(PRE_RENAME_PERM_PREFIX));
  if (preRename.length) {
    allow = allow.filter((r) => !preRename.includes(r));
    actions.push(`removed ${preRename.length} pre-rename permission rules`);
  }
  // Legacy `dsh-crew` rules: drop them once the legacy plugin is gone (either
  // just migrated away from, or already absent). Rules belonging to a
  // third-party `dsh-crew` marketplace that is still enabled are kept.
  if (migratedLegacyDshCrew || !enabled[LEGACY_PLUGIN_KEY]) {
    const legacyDshCrew = allow.filter((r) => typeof r === 'string' && r.startsWith(LEGACY_DSH_CREW_PERM_PREFIX));
    if (legacyDshCrew.length) {
      allow = allow.filter((r) => !(typeof r === 'string' && r.startsWith(LEGACY_DSH_CREW_PERM_PREFIX)));
      actions.push(`removed ${legacyDshCrew.length} legacy dsh-crew permission rules`);
    }
  }
  // v0.3.0 smooth upgrade: the merged dispatch tools no longer exist, so their
  // rules are dead weight — purge them from OUR prefix and from either legacy
  // prefix (a foreign marketplace's rules for its own tools are untouched,
  // because the tool name has to match).
  const legacyToolSuffixes = LEGACY_MCP_TOOLS.map((tool) => `__${tool}`);
  const staleDispatchRules = allow.filter((r) => typeof r === 'string'
    && legacyToolSuffixes.some((s) => r.endsWith(s))
    && (r.startsWith(CLAUDE_PERM_PREFIX) || LEGACY_CLAUDE_PERM_PREFIXES.some((p) => r.startsWith(p))));
  if (staleDispatchRules.length) {
    allow = allow.filter((r) => !staleDispatchRules.includes(r));
    actions.push(`removed ${staleDispatchRules.length} stale pre-v0.3.0 dispatch permission rules (${LEGACY_MCP_TOOLS.join(' / ')})`);
  }
  // Same sweep for the AgY-style `mcp(dsh-crew/<tool>)` form, which a user may
  // have copied into Global Permissions by hand.
  const staleAgyRules = allow.filter((r) => typeof r === 'string'
    && LEGACY_MCP_TOOLS.some((tool) => r.trim() === agyMcpPermissionRule(tool)));
  if (staleAgyRules.length) {
    allow = allow.filter((r) => !staleAgyRules.includes(r));
    actions.push(`removed ${staleAgyRules.length} stale pre-v0.3.0 mcp(dsh-crew/...) dispatch rules`);
  }
  for (const tool of MCP_TOOLS) {
    const rule = `mcp__plugin_${PLUGIN_NAME}_${MCP_SERVER_NAME}__${tool}`;
    if (!allow.includes(rule)) allow.push(rule);
  }
  settings.permissions.allow = allow;

  if (statusline && !settings.statusLine) {
    const usableBash = _platform === 'win32' ? _findBash() : '/bin/bash';
    if (_platform === 'win32' && !usableBash) {
      actions.push('statusline: skipped on Windows (no usable POSIX bash found; install Git Bash to enable)');
    } else {
      const scriptPath = join(ROOT, 'statusline', 'statusline.sh').replace(/\\/g, '/');
      settings.statusLine = { type: 'command', command: `bash ${scriptPath}` };
      actions.push('statusline: installed');
    }
  } else if (statusline) {
    actions.push('statusline: skipped (one already configured)');
  }

  writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
  actions.push(`settings: registered ${PLUGIN_KEY} + ${MCP_TOOLS.length} permission rules`);

  // Materialize the install through the claude CLI: registers the marketplace
  // in the plugin cache (settings alone leave a stale/absent cache entry) and
  // pulls the plugin so the next session loads it. Best-effort: settings are
  // already correct, so a missing CLI just means one manual `plugin install`.
  if (home !== homedir()) {
    actions.push('cli: skipped (non-default home; test mode)');
    return { ok: true, actions };
  }
  try {
    const { execSync } = await import('node:child_process');
    const run = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, windowsHide: true });
    try { run(`claude plugin marketplace add ${JSON.stringify(mpDir)}`); actions.push('cli: marketplace registered'); }
    catch (err) {
      // Re-adding an existing marketplace is the expected no-op; anything else
      // is a real failure (a missing or invalid manifest, say) and must be said
      // out loud — reporting it as "already registered" hides the cause of the
      // `plugin install` error that follows.
      const msg = String(err?.stdout ?? '') + String(err?.stderr ?? '') + String(err?.message ?? err);
      if (/already/i.test(msg)) actions.push('cli: marketplace add skipped (already registered)');
      else actions.push(`cli: marketplace add failed — ${msg.replace(/\s+/g, ' ').trim().slice(0, 160)}`);
    }
    // `plugin install` on an already-installed plugin is a no-op and leaves a
    // stale snapshot in ~/.claude/plugins/cache — uninstall first so an update
    // always re-copies the current code.
    try { run(`claude plugin uninstall ${PLUGIN_KEY}`); } catch {}
    run(`claude plugin install ${PLUGIN_KEY} --scope user -y`);
    actions.push(`cli: plugin snapshot refreshed (${PLUGIN_KEY})`);
  } catch (err) {
    actions.push(`cli: plugin install failed — run manually: claude plugin install ${PLUGIN_KEY} -y (${String(err?.message ?? err).slice(0, 120)})`);
  }
  return { ok: true, actions };
}

/**
 * Wire the DSH worker segment into an existing claude-hud statusline via its
 * --extra-cmd hook (requires CLAUDE_HUD_ALLOW_EXTRA_CMD=1). Idempotent.
 */
/** @param {Record<string, any>} [options] */
export function installHudSegment({ home = homedir(), _findBash = findUsableBash, _platform = process.platform } = {}) {
  const settingsFile = join(home, '.claude', 'settings.json');
  const settings = readJson(settingsFile, null);
  if (!settings) return { ok: false, actions: ['settings.json not found'] };
  const cmd = settings.statusLine?.command;
  if (typeof cmd !== 'string' || !cmd.includes('claude-hud')) {
    return { ok: false, actions: ['statusLine is not claude-hud; use statusline/statusline.sh directly instead'] };
  }
  if (_platform === 'win32' && !_findBash()) {
    return { ok: false, actions: ['statusLine: Windows requires a POSIX bash (e.g. Git Bash) for worker-segment.sh; skipped'] };
  }
  const rawSegment = join(ROOT, 'statusline', 'worker-segment.sh');
  const segment = rawSegment.replace(/\\/g, '/');
  if (cmd.includes(segment) || cmd.includes(rawSegment)) return { ok: true, actions: ['already wired'] };
  if (cmd.includes('worker-segment.sh')) {
    // Wired to a stale copy (e.g. pre-rename path) — repoint the --extra-cmd at the current segment.
    const next = cmd.replace(/--extra-cmd "bash [^"]*worker-segment\.sh"/, `--extra-cmd "bash ${segment}"`);
    if (next === cmd) return { ok: false, actions: ['worker-segment.sh present but path not replaceable; rewire manually'] };
    const bak = backup(settingsFile);
    settings.statusLine.command = next;
    writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
    return { ok: true, actions: [...(bak ? [`backup: ${bak}`] : []), `statusLine: repointed worker-segment.sh to ${segment}`] };
  }
  let next = cmd;
  if (!next.includes('CLAUDE_HUD_ALLOW_EXTRA_CMD')) {
    next = next.replace(/exec\s+/, 'exec env CLAUDE_HUD_ALLOW_EXTRA_CMD=1 ');
    if (!next.includes('CLAUDE_HUD_ALLOW_EXTRA_CMD')) return { ok: false, actions: ['could not find exec in statusLine command; wire manually'] };
  }
  const extra = ` --extra-cmd "bash ${segment}"`;
  if (next.endsWith("'")) next = next.slice(0, -1) + extra + "'";
  else next += extra;
  const bak = backup(settingsFile);
  settings.statusLine.command = next;
  writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
  return { ok: true, actions: [...(bak ? [`backup: ${bak}`] : []), 'statusLine: claude-hud now runs worker-segment.sh via --extra-cmd'] };
}

/** @param {Record<string, any>} [options] */
export async function uninstallClaudeCode({ home = homedir() } = {}) {
  const actions = [];
  cleanupLegacyAgents(join(home, '.claude', 'agents'), ['ds-flash.md', 'ds-pro.md'], actions);
  const settingsFile = join(home, '.claude', 'settings.json');
  const settings = readJson(settingsFile, null);
  if (!settings) return { ok: true, actions: actions.length ? actions : ['settings.json not found'] };
  backup(settingsFile);
  // A legacy `dsh-crew` marketplace pointing somewhere other than this repo
  // belongs to a third party: keep it, and keep its plugin entry and rules.
  let keptForeignLegacyMarketplace = false;
  if (Array.isArray(settings.extraKnownMarketplaces)) {
    keptForeignLegacyMarketplace = settings.extraKnownMarketplaces.some(isForeignLegacyMarketplaceEntry);
    settings.extraKnownMarketplaces = settings.extraKnownMarketplaces.filter((m) => !isDshMarketplaceEntry(m));
  } else if (settings.extraKnownMarketplaces) {
    delete settings.extraKnownMarketplaces[MARKETPLACE_NAME];
    delete settings.extraKnownMarketplaces['dsh-workers'];
    if (Object.prototype.hasOwnProperty.call(settings.extraKnownMarketplaces, LEGACY_MARKETPLACE_NAME)) {
      if (marketplaceEntryPointsToRoot(settings.extraKnownMarketplaces[LEGACY_MARKETPLACE_NAME])) {
        delete settings.extraKnownMarketplaces[LEGACY_MARKETPLACE_NAME];
        actions.push(`removed legacy ${LEGACY_MARKETPLACE_NAME} marketplace entry`);
      } else {
        keptForeignLegacyMarketplace = true;
        actions.push(`kept foreign ${LEGACY_MARKETPLACE_NAME} marketplace entry (points outside this repo)`);
      }
    }
  }
  const dropLegacyPlugin = !keptForeignLegacyMarketplace;
  if (Array.isArray(settings.enabledPlugins)) {
    settings.enabledPlugins = settings.enabledPlugins.filter((p) => p !== PLUGIN_KEY
      && p !== 'dsh-workers@dsh-workers'
      && !(dropLegacyPlugin && p === LEGACY_PLUGIN_KEY));
  } else if (settings.enabledPlugins) {
    delete settings.enabledPlugins[PLUGIN_KEY];
    delete settings.enabledPlugins['dsh-workers@dsh-workers'];
    if (dropLegacyPlugin) delete settings.enabledPlugins[LEGACY_PLUGIN_KEY];
  }
  if (settings.permissions?.allow) {
    settings.permissions.allow = settings.permissions.allow.filter((r) => {
      if (typeof r !== 'string') return true;
      if (r.startsWith(CLAUDE_PERM_PREFIX)) return false;
      if (r.startsWith('mcp__plugin_dsh-workers_')) return false;
      if (dropLegacyPlugin && r.startsWith('mcp__plugin_dsh-crew_')) return false;
      return true;
    });
  }
  writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');
  actions.push('settings: unregistered from settings.json (backup kept)');

  // Mirror install: the CLI keeps its own plugin state — known_marketplaces
  // and the cache snapshot in ~/.claude/plugins/ — that rewriting settings
  // alone never removes, so `claude plugin list` would still show the plugin
  // as disabled. Best-effort, exactly like install: settings are already
  // clean, so a missing CLI just leaves the two commands below manual.
  if (home !== homedir()) {
    actions.push('cli: skipped (non-default home; test mode)');
    actions.push('unregistered from settings.json (backup kept)');
    return { ok: true, actions };
  }
  const cliErrors = [];
  try {
    const { execSync } = await import('node:child_process');
    const run = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, windowsHide: true });
    for (const cmd of ['claude plugin uninstall ' + PLUGIN_KEY, 'claude plugin marketplace remove ' + MARKETPLACE_NAME]) {
      try { run(cmd); } catch (err) {
        const msg = String(err?.stdout ?? '') + String(err?.stderr ?? '') + String(err?.message ?? err);
        cliErrors.push(msg.replace(/\s+/g, ' ').trim().slice(0, 160));
      }
    }
  } catch (err) {
    cliErrors.push(String(err?.message ?? err).slice(0, 120));
  }
  if (cliErrors.length) {
    actions.push('cli: cleanup failed — run manually: claude plugin uninstall ' + PLUGIN_KEY + '; claude plugin marketplace remove ' + MARKETPLACE_NAME + ' (' + cliErrors.join(' | ') + ')');
    actions.push('settings.json was cleaned (backup kept) but the Claude Code CLI cleanup failed — run the commands above manually');
    return { ok: true, actions };
  }
  actions.push('cli: uninstalled ' + PLUGIN_KEY + ' and removed marketplace ' + MARKETPLACE_NAME);
  actions.push('uninstalled from Claude Code CLI and unregistered from settings.json (backup kept)');
  return { ok: true, actions };
}
