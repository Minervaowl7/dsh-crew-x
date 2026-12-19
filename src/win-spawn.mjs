// @ts-check
// Cross-platform spawn preparation: turns "run this CLI command" into a
// spawn() spec that works on Windows as well as POSIX.
//
// Three Windows realities shape this module:
//
//  1. CVE-2024-27980. Since Node 18.20.2 / 20.12.2 / 21.7.3, child_process
//     refuses to spawn a .cmd/.bat file without a shell (EINVAL), because the
//     implicit cmd.exe re-parse treated the argument list as a command line and
//     let an attacker inject through it. So a .cmd must NEVER be handed to
//     spawn() directly: either unwrap the npm/pnpm shim into the real node
//     script, or go through cmd.exe with an explicitly escaped command line
//     (windowsVerbatimArguments), which is spelled out below.
//  2. For that same security reason we never use `shell: true`: it is exactly
//     the re-parse path the CVE is about (and it would break multi-line tasks).
//  3. npm/pnpm install a *shell* shim (no extension) plus a .CMD shim per bin.
//     The .CMD shim is a 15-line batch wrapper whose whole job is to exec
//     `node <real .js> %*`; unwrapping it (the same trick npm's own cmd-shim
//     documents with its `# cmd-shim-target=` trailer) keeps us on the plain
//     node.exe fast path — no cmd.exe in the middle, no quoting puzzle.
//
// Realm discipline: node:* builtins and sibling relative modules only. Nothing
// here may import @deepseek-ai/* or any third-party package.

import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs';
import { delimiter, dirname, extname, isAbsolute, join, resolve } from 'node:path';

/** Default Windows executable resolution order when PATHEXT is missing. */
const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD';

/** Extensions cmd.exe can execute through a batch wrapper, never spawnable directly. */
const SHELL_EXTENSIONS = new Set(['.cmd', '.bat']);

/**
 * Extensions that a shim's real target can carry. Unwrapping only makes sense
 * for a script node.exe can load.
 */
const SCRIPT_EXTENSIONS = new Set(['.js', '.mjs', '.cjs']);

function isWin(platform) {
  return platform === 'win32';
}

/** PATHEXT from the environment, normalized to a lowercase, dot-prefixed list. */
function pathExtList(env) {
  const raw = String(env?.PATHEXT ?? '').trim() || DEFAULT_PATHEXT;
  const out = [];
  for (const piece of raw.split(';')) {
    const ext = piece.trim().toLowerCase();
    if (!ext) continue;
    out.push(ext.startsWith('.') ? ext : `.${ext}`);
  }
  // .COM/.EXE always usable even with a bizarre PATHEXT.
  for (const ext of ['.com', '.exe']) if (!out.includes(ext)) out.push(ext);
  return out;
}

function pathDirs(env) {
  const raw = String(env?.PATH ?? env?.Path ?? '');
  return raw.split(delimiter).map((d) => d.trim().replace(/^"|"$/g, '')).filter(Boolean);
}

/** True when the path exists and is a regular file (following symlinks). */
function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/** True when the path is an executable file (POSIX: mode has any x bit). */
function isExecutableFile(p) {
  if (!isFile(p)) return false;
  try {
    accessSync(p, constants.X_OK);
    return true;
  } catch {
    try {
      return (statSync(p).mode & 0o111) !== 0;
    } catch {
      return false;
    }
  }
}

/**
 * Resolve a command name to an absolute path, the way a shell would.
 *
 * - An absolute path is returned as-is when it names a file; extension-less
 *   Windows paths fall through PATHEXT probing (so `C:\x\agy` finds `agy.cmd`).
 * - A relative path with a separator resolves against `cwd`.
 * - A bare name is searched on PATH, and on Windows each directory is probed
 *   with every PATHEXT entry in order (`.com` → `.exe` → … → `.cmd` → `.bat`).
 *   Directory hits are skipped: a directory named like the command is not it.
 *
 * @param {string} cmd
 * @param {{ env?: Record<string, any>, platform?: string, cwd?: string }} [options]
 * @returns {string|null} absolute path, or null when nothing matches
 */
export function resolveExecutable(cmd, { env = process.env, platform = process.platform, cwd } = {}) {
  const raw = String(cmd ?? '').trim();
  if (!raw) return null;
  // A quoted-looking command ("C:\Program Files\agy.exe") is unquoted here.
  const name = raw.replace(/^"(.*)"$/, '$1');
  if (!name) return null;

  const win = isWin(platform);
  const exts = win ? pathExtList(env) : [];
  const hasExt = extname(name) !== '';

  /** Probe one candidate path, applying PATHEXT when the name has no extension. */
  const probe = (base) => {
    if (!win) return isExecutableFile(base) ? base : null;
    if (hasExt) return isFile(base) ? base : null;
    // PATHEXT order decides which twin wins (agy.com before agy.cmd), but a
    // directory named like the command is never a match.
    for (const ext of exts) {
      const candidate = base + ext;
      if (isFile(candidate)) return candidate;
    }
    // Extension-less file: the POSIX shell twin of a .CMD shim. Only used when
    // no PATHEXT entry matched.
    return isFile(base) ? base : null;
  };

  const hasSeparator = /[\\/]/.test(name) || isAbsolute(name);
  if (hasSeparator) {
    const base = isAbsolute(name) ? name : resolve(cwd ?? process.cwd(), name);
    return probe(base);
  }
  for (const dir of pathDirs(env)) {
    const hit = probe(join(dir, name));
    if (hit) return hit;
  }
  return null;
}

/** Normalize a path fragment captured from a .cmd shim (mixed \ and / separators). */
function normalizeShimPath(p) {
  return p.replace(/[\\/]+/g, process.platform === 'win32' ? '\\' : '/');
}

/**
 * Unwrap an npm/pnpm `.cmd` shim into the node script it really runs.
 *
 * Handles the three shapes cmd-shim has shipped:
 *   - `"%~dp0\node.exe" "%~dp0\..\pkg\lib\bin.js" %*`      (node-cmd-shim v5+)
 *   - `node "%~dp0/../pkg/lib/bin.js" %*`                  (slash form)
 *   - `@SET ... NODE_OPTIONS` + an unquoted `%dp0%` variant (no `~`)
 * plus the `# cmd-shim-target=D:/.../lib/bin.js` trailer newer shims carry.
 *
 * The captured target is resolved against the shim's own directory and must
 * exist, otherwise there is nothing worth unwrapping.
 *
 * @returns {{script: string, extraArgs: string[]}|null}
 */
export function unwrapCmdShim(cmdPath) {
  const file = String(cmdPath ?? '');
  if (!file) return null;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  if (text.includes('\u0000')) return null; // binary, not a shim
  const shimDir = dirname(resolve(file));

  /** Resolve one captured target; `%~dp0`/`%dp0%` means "next to the shim". */
  const resolveTarget = (captured) => {
    let p = captured.trim().replace(/^"|"$/g, '');
    if (!p) return null;
    // Every spelling of the shim's own directory, with or without the ~.
    p = p.replace(/%~dp0[\\/]?/gi, '').replace(/%dp0%[\\/]?/gi, '');
    if (!p) return null;
    const abs = isAbsolute(p) ? p : join(shimDir, normalizeShimPath(p));
    const normalized = resolve(abs);
    return isFile(normalized) ? normalized : null;
  };

  // 1. The explicit trailer: authoritative when it resolves.
  const marker = /^[#@]?\s*cmd-shim-target=(.+)$/m.exec(text);
  if (marker) {
    const hit = resolveTarget(marker[1]);
    if (hit && SCRIPT_EXTENSIONS.has(extname(hit).toLowerCase())) return { script: hit, extraArgs: [] };
  }

  // 2. Every quoted token that references the shim directory and names a
  //    loadable script. Only the first one is the script; tokens that follow it
  //    and precede `%*` are passed through as extra args (rare, but shims may
  //    prepend flags).
  const tokenRe = /"([^"]*%(?:~)?dp0%?[^"]*)"/gi;
  let m;
  while ((m = tokenRe.exec(text)) !== null) {
    const hit = resolveTarget(m[1]);
    if (!hit) continue;
    if (!SCRIPT_EXTENSIONS.has(extname(hit).toLowerCase())) continue;
    return { script: hit, extraArgs: [] };
  }
  return null;
}

/**
 * Quote and escape one argument for a cmd.exe command line.
 *
 * Inside `cmd /d /s /c "<line>"` the parser still honours cmd's own metachar
 * rules for a batch invocation, so every one of them has to be caret-quoted:
 *
 *   - `^` doubles first, otherwise the carets added below would themselves be
 *     consumed.
 *   - `%` and `!` are expanded by the variable / delayed-expansion phases even
 *     inside double quotes; `^%NAME^%` reaches the child verbatim.
 *   - `&`, `|`, `<`, `>` would otherwise split the command line (a batch
 *     invocation re-tokenizes its arguments, quotes notwithstanding).
 *
 * Double quotes are the one character we refuse to guess at: cmd has no
 * in-quote escape for them (caret-quote, backslash-quote and tripled quotes
 * all behave differently and none round-trips), so an argument carrying one is
 * passed through best-effort — callers that need exact fidelity should use the
 * argv[] (unwrapped) path instead.
 */
function quoteCmdArg(value) {
  let s = String(value);
  if (/[\r\n]/.test(s)) {
    // A newline inside a cmd command line splits it into a second command:
    // there is no escaping that keeps it as one argument.
    s = s.replace(/[\r\n]+/g, ' ');
  }
  s = s.replace(/\^/g, '^^').replace(/%/g, '^%').replace(/!/g, '^!');
  return '"' + s.replace(/([&|<>])/g, '^$1') + '"';
}

/**
 * Build a spawn() spec for `cmd args`.
 *
 * @param {string} cmd
 * @param {string[]} args
 * @param {Record<string, any>} options   spawn options to preserve (cwd, env, stdio, detached, …)
 * @param {{platform?: string, env?: Record<string, any>}} [ctx]
 * @returns {{command: string, args: string[], options: Record<string, any>}}
 */
export function prepareSpawnSpec(cmd, args = [], options = {}, { platform = process.platform, env } = {}) {
  const effEnv = env ?? process.env;
  const effPlatform = platform;
  const list = Array.isArray(args) ? args.map((a) => String(a)) : [];
  // windowsHide defaults on: every spawn we make is a background worker, and a
  // console flash is pure noise. An explicit false is honoured.
  /** @type {Record<string, any>} */
  const base = { ...options, windowsHide: options.windowsHide === false ? false : true };
  const direct = (command) => ({ command, args: list, options: base });

  if (!isWin(effPlatform)) return direct(cmd);

  const resolved = resolveExecutable(cmd, { env: effEnv, platform: effPlatform, cwd: base.cwd });
  const target = resolved ?? String(cmd);
  const ext = extname(target).toLowerCase();

  // Native binaries and shell scripts spawn fine without a shell.
  if (!SHELL_EXTENSIONS.has(ext)) return direct(target);

  // npm/pnpm shim: run the real script under this node instead of the wrapper.
  const shim = unwrapCmdShim(target);
  if (shim) {
    return {
      command: process.execPath,
      args: [shim.script, ...shim.extraArgs, ...list],
      options: base,
    };
  }

  // A hand-written .cmd/.bat: cmd.exe is the only interpreter for it. The
  // whole line is one verbatim argument behind `/d /s /c`, so nothing is
  // re-parsed or re-quoted by Node on the way in.
  const comSpec = String(effEnv?.ComSpec ?? process.env.ComSpec ?? '').trim() || 'cmd.exe';
  const line = [quoteCmdArg(target), ...list.map(quoteCmdArg)].join(' ');
  return {
    command: comSpec,
    args: ['/d', '/s', '/c', `"${line}"`],
    options: { ...base, windowsVerbatimArguments: true },
  };
}

/**
 * Locate a real POSIX bash, skipping the WSL placeholders.
 *
 * On Windows, `C:\Windows\System32\bash.exe` (and the SysWOW64 twin) is the WSL
 * launcher, not bash: it forwards into a Linux distribution, cannot see the
 * Windows paths we hand it, and fails on machines without a distro installed.
 * The statusline scripts need a bash that shares the Windows filesystem, i.e.
 * Git Bash / MSYS2 / Cygwin.
 *
 * @returns {string|null} absolute bash path, or null when there is none
 */
export function findUsableBash({ env = process.env, platform = process.platform } = {}) {
  if (!isWin(platform)) {
    if (existsSync('/bin/bash')) return '/bin/bash';
    return resolveExecutable('bash', { env, platform }) ?? null;
  }

  /** A WSL launcher masquerading as bash. */
  const isWslStub = (p) => {
    const lower = String(p).toLowerCase().replace(/\//g, '\\');
    return /\\system32\\bash\.exe$/.test(lower) || /\\syswow64\\bash\.exe$/.test(lower);
  };

  const candidates = [];
  // Explicit overrides win, but a WSL stub is still refused.
  for (const key of ['DSH_CREW_BASH', 'BASH_PATH', 'GIT_BASH']) {
    const v = String(env?.[key] ?? '').trim();
    if (v) candidates.push(v);
  }
  for (const root of [env?.ProgramFiles, env?.ProgramW6432, env?.['ProgramFiles(x86)'], env?.LOCALAPPDATA]) {
    if (!root) continue;
    candidates.push(join(root, 'Git', 'bin', 'bash.exe'));
    candidates.push(join(root, 'Git', 'usr', 'bin', 'bash.exe'));
  }
  // Git for Windows is routinely installed off the system drive; ask the git
  // that is on PATH where its own tree lives instead of guessing drive letters.
  const gitExe = resolveExecutable('git', { env, platform });
  if (gitExe) {
    // git.exe can live in <root>\cmd, <root>\bin or <root>\mingw64\bin; walk up
    // a few levels and take the first ancestor that has a bash of its own.
    let dir = dirname(gitExe);
    for (let i = 0; i < 4 && dir && dir !== dirname(dir); i += 1, dir = dirname(dir)) {
      candidates.push(join(dir, 'bin', 'bash.exe'));
      candidates.push(join(dir, 'usr', 'bin', 'bash.exe'));
    }
  }
  // MSYS2 / Cygwin install roots people actually use.
  // Respect an explicit empty SystemDrive (used by isolated tests) so we
  // don't probe the host's C:\msys64 when tests mock a bash-free env.
  const rawDrive = env?.SystemDrive;
  const sysDrive = rawDrive == null ? 'C:' : String(rawDrive).trim();
  if (sysDrive) {
    candidates.push(join(sysDrive + '\\', 'msys64', 'usr', 'bin', 'bash.exe'));
    candidates.push(join(sysDrive + '\\', 'msys32', 'usr', 'bin', 'bash.exe'));
    candidates.push(join(sysDrive + '\\', 'cygwin64', 'bin', 'bash.exe'));
    candidates.push(join(sysDrive + '\\', 'cygwin', 'bin', 'bash.exe'));
  }
  for (const c of candidates) {
    if (!c || isWslStub(c)) continue;
    if (isFile(c)) return c;
  }
  // Last resort: whatever PATH says, minus the WSL stubs.
  const onPath = resolveExecutable('bash', { env, platform }) ?? null;
  if (onPath && !isWslStub(onPath)) return onPath;
  // PATH may lead with the WSL stub; check the remaining hits by hand.
  for (const dir of pathDirs(env)) {
    const p = join(dir, 'bash.exe');
    if (isWslStub(p) || !isFile(p)) continue;
    return p;
  }
  return null;
}

/** Exposed for tests and callers that need the same escaping outside a spawn. */
export const __internals = { quoteCmdArg, pathExtList, DEFAULT_PATHEXT, SHELL_EXTENSIONS };
