import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { resolveExecutable, unwrapCmdShim, prepareSpawnSpec, findUsableBash } from '../src/win-spawn.mjs';

test('resolveExecutable respects PATHEXT order and ignores matching directories', () => {
  const work = mkdtempSync(join(tmpdir(), 'win-spawn-pathext-'));
  try {
    const dir = join(work, 'bin');
    mkdirSync(dir, { recursive: true });
    // Directory named like the command must be skipped.
    mkdirSync(join(dir, 'mytool.exe'), { recursive: true });
    writeFileSync(join(dir, 'mytool.cmd'), '@echo off\r\n');
    writeFileSync(join(dir, 'prefer.exe'), 'MZ');
    writeFileSync(join(dir, 'prefer.cmd'), '@echo off\r\n');

    const env = { PATH: dir, PATHEXT: '.COM;.EXE;.BAT;.CMD' };
    assert.equal(resolveExecutable('mytool', { env, platform: 'win32' }), join(dir, 'mytool.cmd'));
    assert.equal(resolveExecutable('prefer', { env, platform: 'win32' }), join(dir, 'prefer.exe'));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('unwrapCmdShim extracts node script from npm/pnpm .cmd shims and resolves %~dp0 / %dp0%', () => {
  const work = mkdtempSync(join(tmpdir(), 'win-spawn-shim-'));
  try {
    const binDir = join(work, 'node_modules', '.bin');
    const pkgDir = join(work, 'node_modules', 'demo-pkg', 'lib');
    mkdirSync(binDir, { recursive: true });
    mkdirSync(pkgDir, { recursive: true });
    const targetScript = join(pkgDir, 'cli.mjs');
    writeFileSync(targetScript, 'console.log("ok");\n');

    const npmShim = join(binDir, 'demo-npm.cmd');
    writeFileSync(
      npmShim,
      '@ECHO off\r\n"%~dp0\\node.exe" "%~dp0\\..\\demo-pkg\\lib\\cli.mjs" %*\r\n',
    );
    const r1 = unwrapCmdShim(npmShim);
    assert.ok(r1);
    assert.equal(r1.script, targetScript);
    assert.deepEqual(r1.extraArgs, []);

    const pnpmShim = join(binDir, 'demo-pnpm.cmd');
    writeFileSync(
      pnpmShim,
      '@SETLOCAL\r\n"%dp0%\\..\\demo-pkg\\lib\\cli.mjs" %*\r\n',
    );
    const r2 = unwrapCmdShim(pnpmShim);
    assert.ok(r2);
    assert.equal(r2.script, targetScript);

    const missingShim = join(binDir, 'missing.cmd');
    writeFileSync(missingShim, '"%~dp0\\..\\demo-pkg\\lib\\nope.js" %*\r\n');
    assert.equal(unwrapCmdShim(missingShim), null);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('prepareSpawnSpec unwraps .cmd shims to node and safely quotes custom .cmd/.bat fallback', () => {
  const work = mkdtempSync(join(tmpdir(), 'win-spawn-spec-'));
  try {
    const dir = join(work, 'space dir');
    mkdirSync(dir, { recursive: true });
    const js = join(dir, 'real.js');
    writeFileSync(js, 'console.log("hi");\n');
    const shim = join(dir, 'shim.cmd');
    writeFileSync(shim, '"%~dp0\\real.js" %*\r\n');

    const unwrapped = prepareSpawnSpec(shim, ['a b', 'x&calc'], {}, { platform: 'win32', env: { PATH: dir } });
    assert.equal(unwrapped.command, process.execPath);
    assert.deepEqual(unwrapped.args, [js, 'a b', 'x&calc']);
    assert.equal(unwrapped.options.windowsHide, true);

    const customBat = join(dir, 'custom.bat');
    writeFileSync(customBat, '@echo off\r\necho %1\r\n');
    const fallback = prepareSpawnSpec(
      customBat,
      ['hello world', 'a&b|c<d>e^f%VAR%!BANG!\nline2'],
      { windowsHide: false },
      { platform: 'win32', env: { PATH: dir, ComSpec: 'C:\\Windows\\System32\\cmd.exe' } },
    );
    assert.equal(fallback.command, 'C:\\Windows\\System32\\cmd.exe');
    assert.equal(fallback.options.windowsVerbatimArguments, true);
    assert.equal(fallback.options.windowsHide, false);
    assert.equal(fallback.args[0], '/d');
    assert.equal(fallback.args[1], '/s');
    assert.equal(fallback.args[2], '/c');
    const cmdLine = fallback.args[3];
    // Caret-escaped metacharacters and stripped newlines prevent command injection.
    assert.ok(cmdLine.includes('^&'));
    assert.ok(cmdLine.includes('^|'));
    assert.ok(cmdLine.includes('^<'));
    assert.ok(cmdLine.includes('^>'));
    assert.ok(cmdLine.includes('^^'));
    assert.ok(cmdLine.includes('^%VAR^%'));
    assert.ok(cmdLine.includes('^!BANG^!'));
    assert.ok(!/[\r\n]/.test(cmdLine));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('findUsableBash excludes System32/SysWOW64 WSL bash.exe placeholders on Windows', () => {
  const work = mkdtempSync(join(tmpdir(), 'win-spawn-bash-'));
  try {
    const sys32 = join(work, 'Windows', 'System32');
    const syswow = join(work, 'Windows', 'SysWOW64');
    const gitBin = join(work, 'Git', 'bin');
    mkdirSync(sys32, { recursive: true });
    mkdirSync(syswow, { recursive: true });
    mkdirSync(gitBin, { recursive: true });
    writeFileSync(join(sys32, 'bash.exe'), 'wsl-stub');
    writeFileSync(join(syswow, 'bash.exe'), 'wsl-stub');
    const realBash = join(gitBin, 'bash.exe');
    writeFileSync(realBash, 'real-bash');

    const onlyWsl = findUsableBash({
      platform: 'win32',
      env: { PATH: `${sys32}${delimiter}${syswow}`, DSH_CREW_BASH: join(sys32, 'bash.exe'), SystemDrive: '' },
    });
    assert.equal(onlyWsl, null);

    const withReal = findUsableBash({
      platform: 'win32',
      env: { PATH: `${sys32}${delimiter}${gitBin}`, SystemDrive: '' },
    });
    assert.equal(withReal, realBash);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
