// The TOML the installers write must parse (#12).
//
// A Windows install path placed raw between double quotes is not TOML:
// `C:\Users\...` opens a `\U` unicode escape and `\node_modules` a `\n`, so
// grok refused to start ("too few unicode value digits"). The check parses
// with a real TOML parser (Python's tomllib) rather than comparing strings,
// since a string comparison would only restate the quoting rule under test.
//
// Two Windows traps this file deliberately avoids:
//
//  - `python3` is often only the Microsoft Store alias stub, which fails to
//    run while `python` works. Hardcoding `python3` therefore turned the whole
//    suite into a silent `skip`: green output that asserted nothing. The
//    interpreter is probed once instead, and every parse below reuses it.
//  - The installer migrates ~/.config at import time, and os.homedir() reads
//    USERPROFILE on Windows and HOME elsewhere. Redirecting only HOME left the
//    real Windows profile exposed to that migration, so both are redirected
//    and afterwards restored verbatim (undefined-ness included).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PY_PARSE = 'import sys, json, tomllib; print(json.dumps(tomllib.loads(sys.stdin.read())))';

// First interpreter that actually has tomllib (Python 3.11+): `python3` first
// to keep the POSIX/macOS preference, `python` as the Windows fallback.
const PYTHON_CMD = ['python3', 'python'].find((cmd) => {
  const probe = spawnSync(cmd, ['-c', 'import tomllib'], { encoding: 'utf8' });
  return !probe.error && probe.status === 0;
}) ?? null;

// Not a silent skip: the reason names what was tried, so a red-less run still
// says why nothing was parsed.
const NO_TOML_PARSER = PYTHON_CMD
  ? false
  : 'no python interpreter with tomllib on PATH (tried python3, python)';

function parseToml(text) {
  if (!PYTHON_CMD) return { ok: false, error: 'no python interpreter with tomllib' };
  // The probed interpreter, never a hardcoded 'python3'.
  const r = spawnSync(PYTHON_CMD, ['-c', PY_PARSE], { input: text, encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    return { ok: false, error: (r.stderr || String(r.error)).trim() };
  }
  return { ok: true, value: JSON.parse(r.stdout) };
}

// The installer migrates ~/.config at import time; keep that off the real home.
let home;
let install;
let savedEnv = { HOME: undefined, USERPROFILE: undefined };

before(async () => {
  savedEnv = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  home = mkdtempSync(join(tmpdir(), 'dsh-crew-toml-'));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  install = await import('../src/install/install.mjs');
});

function restoreEnv(name, value) {
  // An unset variable must go back to unset, not to the string "undefined".
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

after(() => {
  restoreEnv('HOME', savedEnv.HOME);
  restoreEnv('USERPROFILE', savedEnv.USERPROFILE);
  if (home) rmSync(home, { recursive: true, force: true });
});

test('a Windows path survives the round trip', { skip: NO_TOML_PARSER }, () => {
  const path = 'C:\\Users\\kk\\.dsh\\profiles\\web\\node_modules\\@zseven-w\\dsh-crew\\lib\\server.mjs';

  // The shape that shipped: rejected by the parser.
  assert.equal(parseToml(`args = ["${path}"]\n`).ok, false);

  const parsed = parseToml(`args = [${install.tomlString(path)}]\n`);
  assert.ok(parsed.ok, parsed.error);
  assert.deepEqual(parsed.value.args, [path]);
});

test('quotes and control characters survive the round trip', { skip: NO_TOML_PARSER }, () => {
  for (const path of [`C:\\Users\\O'Brien\\x`, '/home/a "b"/x', 'C:\\tab\there', 'del\x7fchar']) {
    const parsed = parseToml(`v = ${install.tomlString(path)}\n`);
    assert.ok(parsed.ok, `${JSON.stringify(path)}: ${parsed.error}`);
    assert.equal(parsed.value.v, path);
  }
});

test('installGrok writes a config.toml that parses', { skip: NO_TOML_PARSER }, () => {
  const result = install.installGrok({ home });
  assert.ok(result.ok);
  const parsed = parseToml(readFileSync(join(home, '.grok', 'config.toml'), 'utf8'));
  assert.ok(parsed.ok, parsed.error);
  const server = parsed.value.mcp_servers['dsh-crew'];
  assert.equal(server.command, 'node');
  assert.match(server.args[0], /server\.mjs$/);
});

test('installCodex writes prompts only and cleans up legacy ds-flash/ds-pro roles', () => {
  const legacyDir = join(home, '.codex', 'agents');
  mkdirSync(legacyDir, { recursive: true });
  writeFileSync(join(legacyDir, 'ds-flash.toml'), 'name = "ds-flash"\n');
  writeFileSync(join(legacyDir, 'ds-pro.toml'), 'name = "ds-pro"\n');
  writeFileSync(join(legacyDir, 'custom-user-agent.toml'), 'name = "custom"\n');

  const result = install.installCodex({ home });
  assert.equal(result.ok, true);
  assert.equal(existsSync(join(home, '.codex', 'prompts', 'dsh-playbook.md')), true);
  assert.equal(existsSync(join(legacyDir, 'ds-flash.toml')), false);
  assert.equal(existsSync(join(legacyDir, 'ds-pro.toml')), false);
  assert.equal(existsSync(join(legacyDir, 'custom-user-agent.toml')), true);
  assert.equal(install.installStatus({ home }).codex.installed, true);

  const unres = install.uninstallCodex({ home });
  assert.equal(unres.ok, true);
  assert.equal(existsSync(join(home, '.codex', 'prompts', 'dsh-playbook.md')), false);
  assert.equal(install.installStatus({ home }).codex.installed, false);
});
