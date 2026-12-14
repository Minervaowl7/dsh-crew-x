// @ts-check
// Grok Build CLI installer (Realm-isolated).

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { migrateLegacyConfigDir, readText } from '../config-store.mjs';
import { backup, removeTomlSection, ROOT, tomlString } from './shared.mjs';

// ---------- grok (Grok Build CLI) ----------
// User MCP config: ~/.grok/config.toml
//   [mcp_servers.<name>]
//   command = "..."   args = [...]   enabled = true
// User agents: ~/.grok/agents/<name>.md (frontmatter: name, description,
//   prompt_mode, model, permission_mode, tools, mcpInheritance, ...).
// User slash commands: ~/.grok/commands/<name>.md (flat files, CC legacy
//   layout — filename stem becomes the command, $ARGUMENTS is substituted).

export function grokStatus({ home = homedir() } = {}) {
  const grokTxt = readText(join(home, '.grok', 'config.toml'));
  const grokInstalled = grokTxt.includes('[mcp_servers.dsh-crew]')
    || existsSync(join(home, '.grok', 'agents', 'ds-flash.md'));
  return { installed: grokInstalled };
}

/** @param {Record<string, any>} [options] */
export function installGrok({ home = homedir() } = {}) {
  migrateLegacyConfigDir({ home });
  const actions = [];
  const serverPath = join(ROOT, 'lib', 'server.mjs');
  if (!existsSync(serverPath)) {
    actions.push(`warning: ${serverPath} missing — run pnpm build:mcp so the registered server can start`);
  }

  // 1. MCP server section in ~/.grok/config.toml (idempotent: replace the
  //    existing [mcp_servers.dsh-crew] block if present, keep the rest).
  const cfgFile = join(home, '.grok', 'config.toml');
  mkdirSync(dirname(cfgFile), { recursive: true });
  const bak = backup(cfgFile);
  if (bak) actions.push(`backup: ${bak}`);
  let toml = readText(cfgFile);
  toml = removeTomlSection(toml, 'mcp_servers.dsh-crew').replace(/\n+$/, '');
  toml += `\n\n[mcp_servers.dsh-crew]\ncommand = "node"\nargs = [${tomlString(serverPath)}]\nenabled = true\n`;
  writeFileSync(cfgFile, toml);
  actions.push(`mcp: registered dsh-crew (node ${serverPath}) in ${cfgFile}`);

  // 2. Agent definitions.
  const agentsDir = join(home, '.grok', 'agents');
  mkdirSync(agentsDir, { recursive: true });
  for (const f of ['ds-flash.md', 'ds-pro.md']) {
    const dest = join(agentsDir, f);
    const b = backup(dest);
    if (b) actions.push(`backup: ${b}`);
    writeFileSync(dest, readFileSync(join(ROOT, 'grok', 'agents', f), 'utf8'));
    actions.push(`agent: ${dest}`);
  }

  // 3. Slash commands (/dsh-config, /dsh-status, /dsh-playbook).
  const commandsDir = join(home, '.grok', 'commands');
  mkdirSync(commandsDir, { recursive: true });
  for (const f of ['dsh-config.md', 'dsh-status.md', 'dsh-playbook.md']) {
    const dest = join(commandsDir, f);
    const b = backup(dest);
    if (b) actions.push(`backup: ${b}`);
    writeFileSync(dest, readFileSync(join(ROOT, 'grok', 'commands', f), 'utf8'));
    actions.push(`command: ${dest}`);
  }
  return { ok: true, actions };
}

/** @param {Record<string, any>} [options] */
export function uninstallGrok({ home = homedir() } = {}) {
  const actions = [];

  const cfgFile = join(home, '.grok', 'config.toml');
  if (existsSync(cfgFile)) {
    const before = readText(cfgFile);
    let after = removeTomlSection(before, 'mcp_servers.dsh-crew');
    // Drop dsh-crew from any disabled_mcp_servers list grok may have written.
    after = after.split('\n').map((l) => (l.includes('disabled_mcp_servers') && l.includes('dsh-crew')
      ? l.replace(/"dsh-crew"\s*,?\s*/g, '').replace(/,\s*\]/g, ']')
      : l)).join('\n');
    if (after !== before) {
      backup(cfgFile);
      writeFileSync(cfgFile, after.replace(/\n{3,}$/, '\n'));
      actions.push(`mcp: removed dsh-crew from ${cfgFile} (backup kept)`);
    }
  }

  for (const f of ['ds-flash.md', 'ds-pro.md']) {
    const p = join(home, '.grok', 'agents', f);
    if (existsSync(p)) {
      backup(p);
      rmSync(p);
      actions.push(`removed: ${p} (backup kept)`);
    }
  }

  for (const f of ['dsh-config.md', 'dsh-status.md', 'dsh-playbook.md']) {
    const p = join(home, '.grok', 'commands', f);
    if (existsSync(p)) {
      rmSync(p);
      actions.push(`removed: ${p}`);
    }
  }

  return { ok: true, actions: actions.length ? actions : ['nothing to remove'] };
}
