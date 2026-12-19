import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const ISOLATED_HOME = mkdtempSync(join(tmpdir(), 'dsh-crew-mm-home-'));
const ORIG_HOME = process.env.HOME;
const ORIG_USERPROFILE = process.env.USERPROFILE;
process.env.HOME = ISOLATED_HOME;
process.env.USERPROFILE = ISOLATED_HOME;

const { createMultimodalTools, testProvider, __customCommandInternals } = await import('../src/multimodal.mjs');

after(() => {
  if (ORIG_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIG_HOME;
  if (ORIG_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIG_USERPROFILE;
  rmSync(ISOLATED_HOME, { recursive: true, force: true });
});

test('custom provider argv[] mode passes spaces and single quotes verbatim without shell quoting', async () => {
  const work = mkdtempSync(join(tmpdir(), 'mm-argv-'));
  try {
    const imgDir = join(work, "dir with 'quote' and space");
    mkdirSync(imgDir, { recursive: true });
    const imgPath = join(imgDir, 'sample.png');
    writeFileSync(imgPath, 'fake-png');

    const argvFile = join(work, 'argv.json');
    const script = join(work, 'echo-argv.mjs');
    writeFileSync(
      script,
      `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(argvFile)}, JSON.stringify(process.argv.slice(2)));\nconsole.log('seen-ok');\n`,
    );

    const cfg = () => ({
      vision_provider: 'my-custom',
      custom_providers: [
        {
          id: 'my-custom',
          type: 'cli',
          vision_command: [process.execPath, script, '--image', '{image}', '--q', '{question}', '--m', '{model}'],
        },
      ],
    });
    const [describeImage] = createMultimodalTools(cfg);
    const res = await describeImage.execute({
      image_path: imgPath,
      question: "what's in this & image?",
    });
    assert.ok(JSON.stringify(res).includes('seen-ok'));
    const captured = JSON.parse(readFileSync(argvFile, 'utf8'));
    assert.deepEqual(captured, [
      '--image',
      imgPath,
      '--q',
      "what's in this & image?",
      '--m',
      '',
    ]);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('testProvider uses resolveExecutable for both argv[] and string templates without bash', async () => {
  const work = mkdtempSync(join(tmpdir(), 'mm-testprov-'));
  const binDir = join(work, 'bin');
  mkdirSync(binDir, { recursive: true });
  const prevPath = process.env.PATH;
  try {
    const exeName = process.platform === 'win32' ? 'custom-vision.cmd' : 'custom-vision';
    const exePath = join(binDir, exeName);
    if (process.platform === 'win32') {
      writeFileSync(exePath, '@echo off\r\necho ok\r\n');
    } else {
      writeFileSync(exePath, '#!/bin/sh\necho ok\n');
      chmodSync(exePath, 0o755);
    }
    process.env.PATH = `${binDir}${delimiter}${prevPath ?? ''}`;

    const entry = {
      id: 'c1',
      type: 'cli',
      vision_command: ['custom-vision', '--image', '{image}', '--q', '{question}'],
      imagegen_command: 'custom-vision --prompt {prompt} --out {output}',
    };
    const r = await testProvider(entry, 'en');
    assert.equal(r.ok, true, `expected testProvider ok, got ${JSON.stringify(r)}`);
    const visionCheck = r.steps.find((s) => /Vision command found/i.test(s.name ?? ''));
    const genCheck = r.steps.find((s) => /Image-gen command found/i.test(s.name ?? ''));
    assert.equal(visionCheck?.ok, true, `expected Vision command found, got ${JSON.stringify(r.steps)}`);
    assert.equal(genCheck?.ok, true, `expected Image-gen command found, got ${JSON.stringify(r.steps)}`);
  } finally {
    if (prevPath === undefined) delete process.env.PATH;
    else process.env.PATH = prevPath;
    rmSync(work, { recursive: true, force: true });
  }
});

test('Windows PowerShell fallback doubles single quotes and shellRunner selects powershell when bash is absent', () => {
  const { psq, fillTemplate, shellRunner } = __customCommandInternals;
  assert.equal(psq("C:\\Users\\O'Brien\\a b.png"), "'C:\\Users\\O''Brien\\a b.png'");

  const work = mkdtempSync(join(tmpdir(), 'mm-ps-'));
  try {
    const sys32 = join(work, 'Windows', 'System32');
    mkdirSync(sys32, { recursive: true });
    writeFileSync(join(sys32, 'bash.exe'), 'wsl-stub');
    const runner = shellRunner({
      platform: 'win32',
      env: { PATH: sys32, SystemDrive: '' },
    });
    assert.equal(runner.kind, 'powershell');
    assert.equal(runner.command, 'powershell.exe');
    assert.deepEqual(runner.prefix, ['-NoProfile', '-NonInteractive', '-Command']);
    const filled = fillTemplate('tool --img {image}', { image: "D:\\O'Hara\\x.png" }, runner.quote);
    assert.equal(filled, "tool --img 'D:\\O''Hara\\x.png'");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
