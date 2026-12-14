// @ts-check
// Codex CLI agent/prompt installer (Realm-isolated).

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { migrateLegacyConfigDir } from '../config-store.mjs';
import { backup, ROOT, tomlString } from './shared.mjs';

export function codexStatus({ home = homedir() } = {}) {
  return { installed: existsSync(join(home, '.codex', 'agents', 'ds-flash.toml')) };
}

/** @param {Record<string, any>} [options] */
export function installCodex({ home = homedir(), scope } = {}) {
  migrateLegacyConfigDir({ home });
  const actions = [];
  const agentsDir = scope === 'project' ? join(process.cwd(), '.codex', 'agents') : join(home, '.codex', 'agents');
  mkdirSync(agentsDir, { recursive: true });
  const srcDir = join(ROOT, 'codex', 'agents');
  for (const f of readdirSync(srcDir).filter((f) => f.endsWith('.toml'))) {
    const dest = join(agentsDir, f);
    const bak = backup(dest);
    if (bak) actions.push(`backup: ${bak}`);
    const template = readFileSync(join(srcDir, f), 'utf8');
    const argsPattern = /args\s*=\s*\[[^\n]*server\.mjs"\]/;
    if (!argsPattern.test(template)) {
      throw new Error(`Codex agent template ${f} is missing a replaceable server.mjs args entry`);
    }
    const rendered = template.replace(argsPattern, () => `args = [${tomlString(join(ROOT, 'src', 'server.mjs'))}]`);
    writeFileSync(dest, rendered);
    actions.push(`role: ${dest}`);
  }
  const promptsDir = scope === 'project' ? join(process.cwd(), '.codex', 'prompts') : join(home, '.codex', 'prompts');
  mkdirSync(promptsDir, { recursive: true });
  const promptsSrc = join(ROOT, 'codex', 'prompts');
  for (const f of readdirSync(promptsSrc).filter((f) => f.endsWith('.md'))) {
    writeFileSync(join(promptsDir, f), readFileSync(join(promptsSrc, f), 'utf8'));
    actions.push(`prompt: ${join(promptsDir, f)}`);
  }
  return { ok: true, actions };
}

/** @param {Record<string, any>} [options] */
export function uninstallCodex({ home = homedir() } = {}) {
  const actions = [];
  for (const f of ['ds-flash.toml', 'ds-pro.toml']) {
    const p = join(home, '.codex', 'agents', f);
    if (existsSync(p)) { backup(p); rmSync(p); actions.push(`removed: ${p} (backup kept)`); }
  }
  for (const f of ['dsh-config.md', 'dsh-status.md', 'dsh-playbook.md']) {
    const p = join(home, '.codex', 'prompts', f);
    if (existsSync(p)) { rmSync(p); actions.push(`removed: ${p}`); }
  }
  return { ok: true, actions: actions.length ? actions : ['nothing to remove'] };
}
