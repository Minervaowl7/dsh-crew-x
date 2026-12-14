// @ts-check
// One-click installers facade: re-exports host installers and config-store
// helpers for backward compatibility. Called from the CLI entry or the DSH
// settings page. All edits are backed up and idempotent.

import { homedir } from 'node:os';
import { claudeStatus } from './claude.mjs';
import { codexStatus } from './codex.mjs';
import { agyStatus } from './agy.mjs';
import { grokStatus } from './grok.mjs';

export {
  GLOBAL_CONFIG_DEFAULTS,
  readGlobalConfig,
  writeGlobalConfig,
  migrateLegacyConfigDir,
} from '../config-store.mjs';

export { tomlString } from './shared.mjs';

export {
  installClaudeCode,
  uninstallClaudeCode,
  installHudSegment,
} from './claude.mjs';

export {
  installCodex,
  uninstallCodex,
} from './codex.mjs';

export {
  AGY_MCP_TIMEOUT_SECONDS,
  AGY_SAFE_MCP_TOOLS,
  AGY_DISPATCH_MCP_TOOLS,
  AGY_ALL_MCP_TOOLS,
  agyMcpPermissionRule,
  AGY_SAFE_PERMISSION_RULES,
  AGY_DISPATCH_PERMISSION_RULES,
  AGY_ALL_PERMISSION_RULES,
  isDshCrewAgyPermissionRule,
  isLegacyDshCrewAgyPermissionRule,
  resolveAgyPermissionSelection,
  describeAgyPermissions,
  formatAgyDesktopPermissionsText,
  installAgy,
  uninstallAgy,
} from './agy.mjs';

export {
  installGrok,
  uninstallGrok,
} from './grok.mjs';

/** What is currently installed where — drives the settings-page buttons. */
export function installStatus({ home = homedir() } = {}) {
  return {
    claude: claudeStatus({ home }),
    codex: codexStatus({ home }),
    agy: agyStatus({ home }),
    grok: grokStatus({ home }),
  };
}
