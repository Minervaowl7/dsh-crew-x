// @ts-check
// Persistent global config store (~/.config/dsh-crew/config.json) and JSON
// helpers shared across the MCP server, hub plugin, and installers.
//
// Realm discipline: ONLY node:* builtins and sibling relative modules may be
// imported here. ZERO @deepseek-ai/* or third-party npm imports.
//
// Path discipline: resolve homedir() dynamically inside functions (NEVER freeze
// HOME_DIR or config file paths at module import time) so runtime env changes
// and isolated test homes take effect immediately without module reloading.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { ConfigValidationError, normalizeCustomTiers, validateCustomTiers } from './tier-binding.mjs';

export { ConfigValidationError };

/** @typedef {import('./types.d.ts').GlobalConfig} GlobalConfig */

export function getConfigDir(home = homedir()) {
  return join(home, '.config', 'dsh-crew');
}

export function getGlobalConfigFile(home = homedir()) {
  return join(getConfigDir(home), 'config.json');
}

export function readJson(file, fallback) {
  try {
    // Strip a leading UTF-8 BOM (\uFEFF) that Windows editors/PowerShell may emit.
    const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

export function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/**
 * One-time migration from the pre-rename config dir (dsh-workers → dsh-crew).
 * Must be called explicitly from install/CLI entrypoints — never on import.
 */
export function migrateLegacyConfigDir({ home = homedir() } = {}) {
  try {
    const oldDir = join(home, '.config', 'dsh-workers');
    const newDir = getConfigDir(home);
    if (existsSync(oldDir) && !existsSync(newDir)) {
      renameSync(oldDir, newDir);
      return true;
    }
  } catch {}
  return false;
}

/** @type {GlobalConfig} */
export const GLOBAL_CONFIG_DEFAULTS = {
  default_tier: 'flash',
  default_effort: 'max',
  mode: 'auto',
  default_timeout_seconds: 1800,
  hub_url: 'http://127.0.0.1:3080',
  // auto = orchestrator picks the tier; flash-only / pro-only clamp every
  // dispatch to one tier at the tool layer regardless of what was requested.
  tier_policy: 'auto',
  // When a blocking flash run fails, retry the same task once on pro.
  escalate_on_failure: false,
  // Multimodal bridge: which subscription CLI lends the text-only DS model
  // eyes (describe_image) and a brush (generate_image).
  vision_provider: 'claude-code', // claude-code | codex | grok | agy | <custom id> | off
  vision_model: 'haiku', // model passed to the vision CLI; free-form
  imagegen_provider: 'codex', // codex | agy | grok | <custom id> | off
  // User-defined providers, each either an OpenAI-compatible HTTP endpoint or a
  // local command. Entry shape:
  //   { id, name, type: 'api' | 'cli', models: [],
  //     api: base_url, api_key, imagegen_model
  //     cli: vision_command, imagegen_command }
  // CLI commands run via bash with shell-quoted placeholders: vision
  // {image} {question} {model} (stdout is the answer), imagegen
  // {prompt} {output} {size} (must write the file to {output}).
  custom_providers: [],
  // User-added model ids per provider, merged into the panel's model list.
  extra_models: {},
  // Opt-in custom worker tiers: [{ id, provider, model, preset }].
  custom_tiers: [],
  // Which LLM route each worker tier dispatches to. A provider id names a
  // route the HOST already has configured (ctx.llm.listProviders()) — this
  // plugin deliberately does NOT define providers of its own, so a local
  // model (Ollama and friends) is configured once, in DSH, and merely named
  // here. Empty string = the built-in DeepSeek default for that tier.
  flash_provider: '',
  flash_model: '',
  pro_provider: '',
  pro_model: '',
  // Hub-mode agent preset per tier: 'default' follows the DSH roster default.
  preset_flash: 'default',
  preset_pro: 'default',
  // Directory for offloaded large/failed worker reports ('' = <cwd>/.dsh-reports).
  report_dir: '',
  // Opt-in persistent DSH sessions (hub mode + Antigravity only). Off by
  // default: a call passing persistent/session_id errors with
  // PERSISTENT_SESSIONS_DISABLED until this is turned on.
  persistent_sessions: false,
  // Hub reaper for idle persistent sessions, tunable from the settings panel.
  persistent_session_idle_timeout_enabled: true,
  persistent_session_idle_timeout_minutes: 30,
  // Seconds without a session/event before a stalled worker is aborted
  // (0 disables the stall watchdog).
  stall_timeout_sec: 180,
  // What to do when DSH emits approval/asked: 'abort' fails fast with
  // stopReason="approval_required", 'wait' keeps waiting.
  on_approval: 'abort',        // 'abort' | 'wait'
  // Hard execution budgets: null = unlimited.
  max_steps: null,             // positive int | null (unlimited)
  max_output_tokens: null,     // positive int | null (unlimited)
  // Inline result size threshold: >0 = char threshold, 0 = always offload
  // with a heading index, -1 = never offload.
  inline_max_chars: 20000,     // >0 threshold | 0 force offload | -1 force inline
  // Hub discovery / managed-launcher defaults (v0.4.0 Batch 1). These only
  // describe where a caller should look for a hub; nothing here starts one.
  //   hub_target: 'auto' follows the DSH Desktop discovery record first and
  //   falls back to a managed web hub, 'desktop' pins the Desktop record, and
  //   'web' always uses the managed web hub.
  hub_target: 'auto',          // 'auto' | 'desktop' | 'web'
  // Whether a plugin caller may cold-start a managed web hub on its own.
  hub_auto_start: true,
  // Seconds an idle managed hub waits before shutting itself down.
  hub_idle_shutdown_sec: 300,
  // DSH profile a managed hub boots with (`dsh --profile <hub_profile> web`).
  hub_profile: 'web',
  // Seconds a managed-hub boot may take before it is reported as timed out.
  hub_boot_timeout_sec: 25,
};

/** @returns {GlobalConfig} */
export function readGlobalConfig() {
  const raw = readJson(getGlobalConfigFile(), {});
  const parsed = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const merged = { ...GLOBAL_CONFIG_DEFAULTS, ...parsed };
  // v0.6.0 retired standalone execution: a legacy config.json still on disk
  // with mode: 'standalone' is normalized to 'auto' so old installs keep working.
  if (String(merged.mode) === 'standalone') merged.mode = 'auto';
  merged.custom_tiers = normalizeCustomTiers(merged.custom_tiers);
  return merged;
}

/**
 * @param {Partial<GlobalConfig>} [patch]
 * @returns {GlobalConfig}
 */
export function writeGlobalConfig(patch) {
  const validatedCustomTiers = patch && Object.hasOwn(patch, 'custom_tiers') && patch.custom_tiers !== undefined
    ? validateCustomTiers(patch.custom_tiers)
    : undefined;
  mkdirSync(getConfigDir(), { recursive: true });
  const next = { ...readGlobalConfig() };
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (v !== undefined && k in GLOBAL_CONFIG_DEFAULTS) next[k] = v;
  }
  if (validatedCustomTiers !== undefined) {
    next.custom_tiers = validatedCustomTiers;
  }
  // v0.6.0 retired standalone execution: never persist the retired mode.
  if (String(next.mode) === 'standalone') next.mode = 'auto';
  writeFileSync(getGlobalConfigFile(), JSON.stringify(next, null, 2) + '\n');
  return next;
}
