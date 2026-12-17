// @ts-check
// Shared Realm-isolated helpers for host installers (node:* builtins only).

import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Tools that existed before v0.3.0 and no longer do. Their allowlist entries
// must be purged on install/reinstall: a stale rule allows nothing (the tool
// is gone) while still reading as "granted" to a user looking at the config.
export const LEGACY_MCP_TOOLS = ['dsh_run_worker', 'dsh_spawn_worker'];

let backupSeq = 0;

export function backup(file) {
  if (existsSync(file)) {
    const stamp = Date.now();
    let bak = `${file}.dsh-crew-backup-${stamp}`;
    while (existsSync(bak)) {
      backupSeq += 1;
      bak = `${file}.dsh-crew-backup-${stamp}-${backupSeq}`;
    }
    copyFileSync(file, bak);
    return bak;
  }
  return null;
}

/**
 * Remove the [header] section (plus any trailing blank lines) from TOML text.
 * Leaves every other section byte-for-byte intact. Returns input unchanged
 * when the section is absent.
 */
export function removeTomlSection(toml, header) {
  const lines = toml.split('\n');
  const start = lines.findIndex((l) => l.trim() === '[' + header + ']');
  if (start === -1) return toml;
  let end = start + 1;
  while (end < lines.length && !/^\s*\[/.test(lines[end])) end++;
  while (end < lines.length && lines[end].trim() === '') end++;
  lines.splice(start, end - start);
  return lines.join('\n');
}

/**
 * Quote a string as a TOML basic string. A raw Windows path between double
 * quotes is not valid TOML: `\U` and `\n` in `C:\Users\...\node_modules`
 * are escape sequences, so the config fails to parse (#12). JSON's escapes
 * are a subset of TOML's, and unlike a '...' literal this survives a quote
 * in the path (a user named O'Brien).
 */
export function tomlString(s) {
  // DEL is the one control character JSON leaves raw and TOML rejects.
  return JSON.stringify(String(s)).replace(/\x7f/g, '\\u007f');
}

/**
 * Remove legacy ds-flash / ds-pro agent files left over from older versions,
 * preserving a timestamped backup of each removed file without touching
 * other user agents in the same directory.
 *
 * @param {string} agentsDir
 * @param {readonly string[]} filenames
 * @param {string[]} actions
 */
export function cleanupLegacyAgents(agentsDir, filenames, actions) {
  for (const f of filenames) {
    const p = join(agentsDir, f);
    if (existsSync(p)) {
      backup(p);
      rmSync(p);
      actions.push(`removed legacy agent: ${p} (backup kept)`);
    }
  }
}
