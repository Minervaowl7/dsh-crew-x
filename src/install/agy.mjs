// @ts-check
// Antigravity (agy) installer and permission rules (Realm-isolated).

import { existsSync, mkdirSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { migrateLegacyConfigDir, readJson } from '../config-store.mjs';
import { backup, LEGACY_MCP_TOOLS, ROOT } from './shared.mjs';

// ---------- agy (Antigravity CLI) ----------
export const AGY_MCP_TIMEOUT_SECONDS = 7200;
// Global MCP config: ~/.gemini/config/mcp_config.json
//   { "mcpServers": { "<name>": { "command", "args", "disabled", "env"? } } }
// Global agents: ~/.gemini/config/agents/<name>.md (frontmatter: name,
//   description required; model, subagent, tools, ... optional).
// Global skills: ~/.gemini/config/skills/<name>/SKILL.md.
// CLI permissions: ~/.gemini/antigravity-cli/settings.json
//   { "permissions": { "allow": ["mcp(dsh-crew/<tool_name>)"] } }
// After a server runs once, agy keeps tool-schema caches under
// ~/.gemini/{antigravity,antigravity-cli,antigravity-ide}/mcp/<name>/ —
// uninstall removes those too.

export const AGY_SAFE_MCP_TOOLS = Object.freeze([
  'dsh_worker_status',
  'dsh_worker_result',
  'dsh_worker_config',
  'dsh_worker_probe',
]);

export const AGY_DISPATCH_MCP_TOOLS = Object.freeze([
  'dsh_swarm_worker',
  'dsh_worker_cancel',
  'dsh_session_close',
]);

export const AGY_ALL_MCP_TOOLS = Object.freeze([
  ...AGY_SAFE_MCP_TOOLS,
  ...AGY_DISPATCH_MCP_TOOLS,
]);

export function agyMcpPermissionRule(toolName) {
  return `mcp(dsh-crew/${toolName})`;
}

export const AGY_SAFE_PERMISSION_RULES = Object.freeze(AGY_SAFE_MCP_TOOLS.map(agyMcpPermissionRule));
export const AGY_DISPATCH_PERMISSION_RULES = Object.freeze(AGY_DISPATCH_MCP_TOOLS.map(agyMcpPermissionRule));
export const AGY_ALL_PERMISSION_RULES = Object.freeze(AGY_ALL_MCP_TOOLS.map(agyMcpPermissionRule));

export function isDshCrewAgyPermissionRule(rule) {
  if (typeof rule !== 'string') return false;
  const trimmed = rule.trim();
  return trimmed.startsWith('mcp(dsh-crew/') && trimmed.endsWith(')');
}

/**
 * A `mcp(dsh-crew/<tool>)` rule naming a tool this version no longer exposes.
 *
 * Only the two merged dispatch tools qualify: everything else named after this
 * server stays a legitimate (if unmatched) grant. These are the rules a
 * pre-v0.3.0 install wrote, so they must be swept on reinstall instead of
 * accumulating next to the new `dsh_swarm_worker` entry.
 */
export function isLegacyDshCrewAgyPermissionRule(rule) {
  if (!isDshCrewAgyPermissionRule(rule)) return false;
  const tool = rule.trim().slice('mcp(dsh-crew/'.length, -1).trim();
  return LEGACY_MCP_TOOLS.includes(tool);
}

/**
 * Resolve tiered Antigravity MCP permission selection.
 * Default when omitted: 'safe' (allow the 4 low-risk query/config tools while
 * keeping run/spawn/cancel on Ask unless explicitly opted in).
 */
export function resolveAgyPermissionSelection(opts = {}) {
  const {
    agyPermissions,
    permissions,
    allowSafePermissions,
    allowDispatchPermissions,
  } = opts ?? {};

  let allowSafe;
  let allowDispatch;

  if (allowSafePermissions !== undefined || allowDispatchPermissions !== undefined) {
    allowSafe = allowSafePermissions === undefined ? false : Boolean(allowSafePermissions);
    allowDispatch = allowDispatchPermissions === undefined ? false : Boolean(allowDispatchPermissions);
  } else {
    const raw = agyPermissions !== undefined ? agyPermissions : permissions;
    if (raw === undefined || raw === true || raw === 'safe') {
      allowSafe = true;
      allowDispatch = false;
    } else if (raw === false || raw === 'none') {
      allowSafe = false;
      allowDispatch = false;
    } else if (raw === 'all') {
      allowSafe = true;
      allowDispatch = true;
    } else if (raw === 'dispatch') {
      allowSafe = false;
      allowDispatch = true;
    } else {
      throw new Error(`unknown agy permissions preset ${JSON.stringify(raw)} (expected 'none' | false | 'safe' | 'all' | 'dispatch')`);
    }
  }

  const rules = [
    ...(allowSafe ? AGY_SAFE_PERMISSION_RULES : []),
    ...(allowDispatch ? AGY_DISPATCH_PERMISSION_RULES : []),
  ];
  const mode = allowSafe && allowDispatch
    ? 'all'
    : allowSafe
      ? 'safe'
      : allowDispatch
        ? 'dispatch'
        : 'none';

  return { mode, allowSafe, allowDispatch, rules };
}

export function describeAgyPermissions(opts = {}) {
  const sel = resolveAgyPermissionSelection(opts);
  const safeText = AGY_SAFE_PERMISSION_RULES.join('\n');
  const dispatchText = AGY_DISPATCH_PERMISSION_RULES.join('\n');
  const allText = AGY_ALL_PERMISSION_RULES.join('\n');
  const text = sel.rules.join('\n');
  return {
    ...sel,
    text,
    safeRules: [...AGY_SAFE_PERMISSION_RULES],
    dispatchRules: [...AGY_DISPATCH_PERMISSION_RULES],
    allRules: [...AGY_ALL_PERMISSION_RULES],
    safeText,
    dispatchText,
    allText,
  };
}

export function formatAgyDesktopPermissionsText(opts = {}) {
  return describeAgyPermissions(opts).text;
}

export function agyStatus({ home = homedir() } = {}) {
  const agyMcp = readJson(join(home, '.gemini', 'config', 'mcp_config.json'), {});
  const agyInstalled = !!(agyMcp.mcpServers && agyMcp.mcpServers['dsh-crew'])
    || existsSync(join(home, '.gemini', 'config', 'agents', 'ds-flash.md'));
  const agySettings = readJson(join(home, '.gemini', 'antigravity-cli', 'settings.json'), {});
  const agyAllow = Array.isArray(agySettings.permissions?.allow) ? agySettings.permissions.allow : [];
  const agySafeAllowed = AGY_SAFE_PERMISSION_RULES.every((r) => agyAllow.includes(r));
  const agyDispatchAllowed = AGY_DISPATCH_PERMISSION_RULES.every((r) => agyAllow.includes(r));
  const agyDshRules = agyAllow.filter(isDshCrewAgyPermissionRule);
  // A pre-v0.3.0 install left rules for tools that no longer exist. Report them
  // so the panel can offer the migration instead of silently showing "custom".
  const agyLegacyRules = agyAllow.filter(isLegacyDshCrewAgyPermissionRule);
  const agyPermMode = agySafeAllowed && agyDispatchAllowed ? 'all'
    : agySafeAllowed ? 'safe'
    : agyDispatchAllowed ? 'dispatch'
    : agyDshRules.length > 0 ? 'custom'
    : 'none';
  return {
    installed: agyInstalled,
    permissions: {
      mode: agyPermMode,
      allowSafe: agySafeAllowed,
      allowDispatch: agyDispatchAllowed,
      rules: agyDshRules,
      legacyRules: agyLegacyRules,
      migrationPending: agyLegacyRules.length > 0,
    },
  };
}

/** @param {Record<string, any>} [opts] */
export function installAgy(opts = {}) {
  const { home = homedir() } = opts ?? {};
  migrateLegacyConfigDir({ home });
  const permInfo = describeAgyPermissions(opts);
  const actions = [];
  const serverPath = join(ROOT, 'lib', 'server.mjs');
  if (!existsSync(serverPath)) {
    actions.push(`warning: ${serverPath} missing — run pnpm build:mcp so the registered server can start`);
  }

  // 1. MCP server entry (idempotent; existing entry is replaced).
  const mcpFile = join(home, '.gemini', 'config', 'mcp_config.json');
  mkdirSync(dirname(mcpFile), { recursive: true });
  const bak = backup(mcpFile);
  if (bak) actions.push(`backup: ${bak}`);
  const cfg = readJson(mcpFile, {});
  cfg.mcpServers = cfg.mcpServers ?? {};
  const requestedTimeout = opts?.timeoutSeconds;
  const existingTimeout = cfg.mcpServers['dsh-crew']?.timeoutSeconds;
  const validTimeout = (value) => Number.isInteger(value) && value !== 0;
  const timeoutSeconds = validTimeout(requestedTimeout)
    ? requestedTimeout
    : validTimeout(existingTimeout)
      ? existingTimeout
      : AGY_MCP_TIMEOUT_SECONDS;
  cfg.mcpServers['dsh-crew'] = { command: 'node', args: [serverPath], disabled: false, timeoutSeconds };
  writeFileSync(mcpFile, JSON.stringify(cfg, null, 2) + '\n');
  actions.push(`mcp: registered dsh-crew (node ${serverPath}) in ${mcpFile}`);

  // 2. Agent definitions (no path rendering needed — agy reads the global MCP
  //    config itself, so the roles never embed a server path).
  const agentsDir = join(home, '.gemini', 'config', 'agents');
  mkdirSync(agentsDir, { recursive: true });
  for (const f of ['ds-flash.md', 'ds-pro.md']) {
    const dest = join(agentsDir, f);
    const b = backup(dest);
    if (b) actions.push(`backup: ${b}`);
    writeFileSync(dest, readFileSync(join(ROOT, 'agy', 'agents', f), 'utf8'));
    actions.push(`agent: ${dest}`);
  }

  // 3. Skills (agy's command/prompt packaging — /skills in the CLI).
  for (const s of ['dsh-config', 'dsh-status', 'dsh-playbook']) {
    const dest = join(home, '.gemini', 'config', 'skills', s, 'SKILL.md');
    mkdirSync(dirname(dest), { recursive: true });
    const b = backup(dest);
    if (b) actions.push(`backup: ${b}`);
    let skill = readFileSync(join(ROOT, 'agy', 'skills', s, 'SKILL.md'), 'utf8');
    if (s === 'dsh-playbook') {
      const watchPath = join(ROOT, 'scripts', 'dsh-watch.mjs');
      const renderedWatchPath = watchPath.includes(' ') ? `"${watchPath}"` : watchPath;
      skill = skill.replaceAll('<repo>/scripts/dsh-watch.mjs', () => renderedWatchPath);
    }
    writeFileSync(dest, skill);
    actions.push(`skill: ${dest}`);
  }

  // 4. Antigravity CLI permissions allowlist (~/.gemini/antigravity-cli/settings.json).
  const agySettingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  const agySettingsExisted = existsSync(agySettingsFile);
  const rawAgySettings = agySettingsExisted ? readJson(agySettingsFile, null) : {};
  const existingAllow = Array.isArray(rawAgySettings?.permissions?.allow) ? rawAgySettings.permissions.allow : [];
  const hadDshCrewRules = existingAllow.some(isDshCrewAgyPermissionRule);
  // v0.3.0 smooth upgrade: report how many dead pre-merge rules are being swept
  // so the user (and the panel's action log) can see the migration happened.
  const staleAgyRules = existingAllow.filter(isLegacyDshCrewAgyPermissionRule);
  const staleNote = staleAgyRules.length
    ? `; migrated ${staleAgyRules.length} pre-v0.3.0 rule(s): ${staleAgyRules.map((r) => String(r).trim()).join(', ')}`
    : '';

  if (permInfo.rules.length === 0) {
    if (agySettingsExisted && rawAgySettings && hadDshCrewRules) {
      const b = backup(agySettingsFile);
      if (b) actions.push(`backup: ${b}`);
      const kept = existingAllow.filter((r) => !isDshCrewAgyPermissionRule(r));
      rawAgySettings.permissions = { ...rawAgySettings.permissions, allow: kept };
      writeFileSync(agySettingsFile, JSON.stringify(rawAgySettings, null, 2) + '\n');
      actions.push(`permissions: removed dsh-crew rules from ${agySettingsFile}${staleNote}`);
    } else {
      actions.push(`permissions: skipped (${permInfo.mode}; ${agySettingsFile} unchanged)`);
    }
  } else {
    mkdirSync(dirname(agySettingsFile), { recursive: true });
    const b = backup(agySettingsFile);
    if (b) actions.push(`backup: ${b}`);
    const nextSettings = (rawAgySettings && typeof rawAgySettings === 'object' && !Array.isArray(rawAgySettings))
      ? rawAgySettings
      : {};
    const nextPerms = (nextSettings.permissions && typeof nextSettings.permissions === 'object' && !Array.isArray(nextSettings.permissions))
      ? { ...nextSettings.permissions }
      : {};
    const preserved = Array.isArray(nextPerms.allow)
      ? nextPerms.allow.filter((r) => !isDshCrewAgyPermissionRule(r))
      : [];
    nextPerms.allow = [...preserved, ...permInfo.rules];
    nextSettings.permissions = nextPerms;
    writeFileSync(agySettingsFile, JSON.stringify(nextSettings, null, 2) + '\n');
    actions.push(`permissions: ${permInfo.mode} (${permInfo.rules.length} dsh-crew rules) in ${agySettingsFile}${staleNote}`);
  }

  return {
    ok: true,
    actions,
    permissions: permInfo,
    desktopPermissionsText: permInfo.text,
  };
}

/** @param {Record<string, any>} [options] */
export function uninstallAgy({ home = homedir() } = {}) {
  const actions = [];

  const mcpFile = join(home, '.gemini', 'config', 'mcp_config.json');
  const cfg = readJson(mcpFile, null);
  if (cfg && cfg.mcpServers && cfg.mcpServers['dsh-crew']) {
    backup(mcpFile);
    delete cfg.mcpServers['dsh-crew'];
    writeFileSync(mcpFile, JSON.stringify(cfg, null, 2) + '\n');
    actions.push(`mcp: removed dsh-crew from ${mcpFile} (backup kept)`);
  }

  const agySettingsFile = join(home, '.gemini', 'antigravity-cli', 'settings.json');
  const agySettings = readJson(agySettingsFile, null);
  if (agySettings && Array.isArray(agySettings.permissions?.allow)) {
    const filtered = agySettings.permissions.allow.filter((r) => !isDshCrewAgyPermissionRule(r));
    if (filtered.length !== agySettings.permissions.allow.length) {
      backup(agySettingsFile);
      agySettings.permissions.allow = filtered;
      writeFileSync(agySettingsFile, JSON.stringify(agySettings, null, 2) + '\n');
      actions.push(`permissions: removed dsh-crew rules from ${agySettingsFile} (backup kept)`);
    }
  }

  for (const f of ['ds-flash.md', 'ds-pro.md']) {
    const p = join(home, '.gemini', 'config', 'agents', f);
    if (existsSync(p)) {
      backup(p);
      rmSync(p);
      actions.push(`removed: ${p} (backup kept)`);
    }
  }

  for (const s of ['dsh-config', 'dsh-status', 'dsh-playbook']) {
    const dir = join(home, '.gemini', 'config', 'skills', s);
    const sk = join(dir, 'SKILL.md');
    if (existsSync(sk)) {
      rmSync(sk);
      try { rmdirSync(dir); } catch {}
      actions.push(`removed skill: ${dir}`);
    }
  }

  // Tool-schema caches (regenerable — agy re-creates them on next server use).
  for (const flavour of ['antigravity', 'antigravity-cli', 'antigravity-ide']) {
    const p = join(home, '.gemini', flavour, 'mcp', 'dsh-crew');
    if (existsSync(p)) {
      rmSync(p, { recursive: true, force: true });
      actions.push(`removed mcp cache: ${p}`);
    }
  }

  return { ok: true, actions: actions.length ? actions : ['nothing to remove'] };
}
