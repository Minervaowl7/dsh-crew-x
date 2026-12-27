// v0.8.0 T4 black-box tests:
// - 1.2 package.json engines.dsh widened to ">=0.3.0-rc.3 <0.5.0-0"
// - 3.5 package.json exports adds "./icon": "./docs/assets/icon-180.png"
// - 3.4 src/client/index.tsx built-in Preset English/Chinese localization when `trust` is absent
//       while preserving user custom renames and non-system user presets
// - 4.2 + Decision 1 templates/playbook.core.md slimmed to <= 7,200 chars, includes SESSION_BUSY
//       concurrent persistent session guidance, and stays synced across all 4 host Playbooks (LF)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- 1.2 & 3.5 package.json ----------

test('T4/1.2 & 3.5: package.json widens engines.dsh for 0.3/0.4 dual compat and exports ./icon', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.engines?.dsh, '>=0.3.0-rc.3 <0.5.0-0');
  assert.equal(pkg.exports?.['./icon'], './docs/assets/icon-180.png');
  assert.equal(existsSync(join(ROOT, 'docs', 'assets', 'icon-180.png')), true, 'exported icon file must exist');
});

// ---------- 3.4 src/client/index.tsx preset localization without `trust` ----------

function createFullHookHarness(renderFn) {
  const states = [];
  const refs = [];
  const callbacks = [];
  const memos = [];
  const effects = [];
  let sIdx = 0;
  let rIdx = 0;
  let cIdx = 0;
  let mIdx = 0;
  let eIdx = 0;

  const fakeReact = {
    useState(init) {
      const i = sIdx++;
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init;
      const setState = (updater) => {
        states[i] = typeof updater === 'function' ? updater(states[i]) : updater;
      };
      return [states[i], setState];
    },
    useRef(init) {
      const i = rIdx++;
      if (!(i in refs)) refs[i] = { current: init };
      return refs[i];
    },
    useCallback(fn, deps) {
      const i = cIdx++;
      const prev = callbacks[i];
      if (!prev || !deps || deps.some((d, idx) => !Object.is(d, prev.deps[idx]))) {
        callbacks[i] = { fn, deps };
      }
      return callbacks[i].fn;
    },
    useMemo(factory, deps) {
      const i = mIdx++;
      const prev = memos[i];
      if (!prev || !deps || deps.some((d, idx) => !Object.is(d, prev.deps[idx]))) {
        memos[i] = { value: factory(), deps };
      }
      return memos[i].value;
    },
    useEffect(fn, deps) {
      const i = eIdx++;
      const prev = effects[i];
      const changed = !prev || !deps || deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        if (prev?.cleanup) prev.cleanup();
        const cleanup = fn();
        effects[i] = { deps, cleanup: typeof cleanup === 'function' ? cleanup : null };
      }
    },
    useSyncExternalStore(_sub, getSnap) {
      return getSnap();
    },
    useId() {
      return ':t4-id:';
    },
  };

  function render() {
    sIdx = 0; rIdx = 0; cIdx = 0; mIdx = 0; eIdx = 0;
    return renderFn();
  }

  function unmount() {
    for (const ef of effects) {
      if (ef?.cleanup) {
        try { ef.cleanup(); } catch {}
      }
    }
  }

  return { fakeReact, render, unmount };
}

function findElementWithProp(node, propName) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElementWithProp(child, propName);
      if (found) return found;
    }
    return null;
  }
  if (node.props && Object.hasOwn(node.props, propName)) return node;
  if (node.props?.children) return findElementWithProp(node.props.children, propName);
  return null;
}

test('T4/3.4: WorkersPanel localizes built-in presets in English/Chinese when trust is absent, while preserving custom renames and non-system user presets', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-t4-client-'));
  const outfile = join(tmp, 'index.bundle.mjs');
  const mockReactPlugin = {
    name: 'mock-react-t4',
    setup(b) {
      b.onResolve({ filter: /^react$/ }, () => ({ path: 'mock-react-t4', namespace: 'mock-react-t4' }));
      b.onLoad({ filter: /.*/, namespace: 'mock-react-t4' }, () => ({
        contents: `
          export const useState = (...a) => globalThis.__t4Harness.fakeReact.useState(...a);
          export const useRef = (...a) => globalThis.__t4Harness.fakeReact.useRef(...a);
          export const useCallback = (...a) => globalThis.__t4Harness.fakeReact.useCallback(...a);
          export const useMemo = (...a) => globalThis.__t4Harness.fakeReact.useMemo(...a);
          export const useEffect = (...a) => globalThis.__t4Harness.fakeReact.useEffect(...a);
          export const useSyncExternalStore = (...a) => globalThis.__t4Harness.fakeReact.useSyncExternalStore(...a);
          export const useId = (...a) => globalThis.__t4Harness.fakeReact.useId(...a);
        `,
        loader: 'js',
      }));
      b.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: 'mock-jsx-t4', namespace: 'mock-jsx-t4' }));
      b.onLoad({ filter: /.*/, namespace: 'mock-jsx-t4' }, () => ({
        contents: `
          export const Fragment = Symbol('Fragment');
          export const jsx = (type, props, key) => ({ type, props, key });
          export const jsxs = (type, props, key) => ({ type, props, key });
        `,
        loader: 'js',
      }));
      b.onResolve({ filter: /^react-dom$/ }, () => ({ path: 'mock-react-dom-t4', namespace: 'mock-react-dom-t4' }));
      b.onLoad({ filter: /.*/, namespace: 'mock-react-dom-t4' }, () => ({
        contents: 'export const createPortal = (node) => node;',
        loader: 'js',
      }));
    },
  };

  await build({
    entryPoints: [join(ROOT, 'src', 'client', 'index.tsx')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'silent',
    jsx: 'automatic',
    plugins: [mockReactPlugin],
  });

  const origFetch = globalThis.fetch;
  const origWindow = globalThis.window;
  let activeLocale = 'en';
  let disposeSlot = null;
  let harness = null;

  try {
    const store = new Map();
    globalThis.window = {
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: (k) => { store.delete(k); },
      },
    };

    // Simulate realistic DSH 0.3/0.4 /presets response where `trust` is omitted
    // plus explicit custom rename, non-system trust, and explicit system trust.
    const presetFixture = {
      ok: true,
      defaultId: 'standard',
      presets: [
        { id: 'standard', name: '标准模式' }, // trust missing, Chinese built-in name
        { id: 'ptc', name: 'My Custom PTC' }, // trust missing, user renamed -> preserve!
        { id: 'minimal', name: 'minimal' }, // trust missing, id fallback -> localize!
        { id: 'cordis', name: '' }, // trust missing, empty name -> localize!
        { id: 'standard', name: 'User Standard Override', trust: 'user' }, // explicit non-system -> preserve!
        { id: 'standard', name: '  标准模式  ' }, // trust missing, padded built-in name -> localize!
        { id: 'minimal', name: '   ' }, // trust missing, whitespace-only name -> localize!
        { id: 'toString', name: '' }, // prototype key -> safe fallback to id!
      ],
    };

    const jsonRes = (body) => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
      json: async () => body,
    });

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/presets')) return jsonRes(presetFixture);
      if (u.includes('/config')) return jsonRes({ ok: true, config: { default_tier: 'flash', default_effort: 'high', mode: 'auto', custom_tiers: [] }, hubUrl: 'http://127.0.0.1:3080' });
      if (u.includes('/install/status')) return jsonRes({ ok: true, status: {} });
      if (u.includes('/providers')) return jsonRes({ ok: true, providers: [] });
      if (u.includes('/sessions')) return jsonRes({ ok: true, sessions: [] });
      if (u.includes('/jobs')) return jsonRes({ ok: true, jobs: [] });
      return jsonRes({ ok: true });
    };

    const mod = await import(pathToFileURL(outfile).href + `?t=${Date.now()}`);
    let panelRender = null;
    const ctx = {
      locale: { getLocale: () => ({ active: activeLocale }) },
      on: () => () => {},
      slots: {
        inject(_slot, cb) { disposeSlot = cb(); },
        register(_meta, renderFn) {
          panelRender = renderFn;
          return () => {};
        },
      },
    };

    mod.apply(ctx);
    assert.equal(typeof panelRender, 'function');

    const rootEl = panelRender();
    const WorkersPanelComponent = rootEl.type;
    const panelProps = rootEl.props;
    harness = createFullHookHarness(() => WorkersPanelComponent(panelProps));
    globalThis.__t4Harness = harness;

    // Initial render kicks off fetch effects; wait for microtasks & re-render
    harness.render();
    await new Promise((r) => setTimeout(r, 30));
    const treeEn = harness.render();

    const dispatchElEn = findElementWithProp(treeEn, 'presetOptions');
    assert.ok(dispatchElEn, 'WorkersPanel must render DispatchCard with presetOptions');
    const optsEn = dispatchElEn.props.presetOptions;
    // index 0 is 'default', followed by our 5 fixture entries
    assert.equal(optsEn[1].label, 'Standard mode', 'missing trust + built-in Chinese name must localize to English');
    assert.equal(optsEn[2].label, 'My Custom PTC', 'missing trust + user custom rename must NOT be overwritten');
    assert.equal(optsEn[3].label, 'Minimal mode', 'missing trust + id-matching name must localize to English');
    assert.equal(optsEn[4].label, 'Creator mode', 'missing trust + empty name must localize to English');
    assert.equal(optsEn[5].label, 'User Standard Override', 'explicit trust="user" must preserve user name');
    assert.equal(optsEn[6].label, 'Standard mode', 'missing trust + padded built-in name must localize');
    assert.equal(optsEn[7].label, 'Minimal mode', 'missing trust + whitespace-only name must localize');
    assert.equal(optsEn[8].label, 'toString', 'prototype key id must safely fall back to id');

    // Switch locale to zh -> built-in presets localize to Chinese while custom names stay intact
    activeLocale = 'zh';
    const treeZh = harness.render();
    const dispatchElZh = findElementWithProp(treeZh, 'presetOptions');
    const optsZh = dispatchElZh.props.presetOptions;
    assert.equal(optsZh[1].label, '标准模式');
    assert.equal(optsZh[2].label, 'My Custom PTC');
    assert.equal(optsZh[3].label, '极简模式');
    assert.equal(optsZh[4].label, '创造模式');
    assert.equal(optsZh[5].label, 'User Standard Override');
    assert.equal(optsZh[6].label, '标准模式');
    assert.equal(optsZh[7].label, '极简模式');
    assert.equal(optsZh[8].label, 'toString');
  } finally {
    try { harness?.unmount(); } catch {}
    try { disposeSlot?.(); } catch {}
    delete globalThis.__t4Harness;
    globalThis.fetch = origFetch;
    if (origWindow === undefined) delete globalThis.window; else globalThis.window = origWindow;
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------- 4.2 + Decision 1 Playbook slimming & 4-host sync ----------

test('T4/4.2 + Decision 1: templates/playbook.core.md is <= 7,200 chars, includes persistent concurrency guidance, and matches all 4 LF host playbooks', () => {
  const corePath = join(ROOT, 'templates', 'playbook.core.md');
  const core = readFileSync(corePath, 'utf8');
  assert.equal(core.includes('\r\n'), false, 'templates/playbook.core.md must use LF endings');
  assert.ok(
    core.length <= 7200,
    `templates/playbook.core.md must be <= 7,200 chars (~1.7k tokens), got ${core.length} chars`,
  );

  // Decision 1: concurrent persistent session note (SESSION_BUSY + serial MCP host guidance)
  assert.match(core, /SESSION_BUSY/, 'playbook must document SESSION_BUSY for concurrent turns on the same session_id');
  assert.match(core, /subagent|parallel/i, 'playbook must note delegating parallel persistent sessions to subagents on serial MCP hosts');

  // Must remain synced across all 4 hosts via SSOT script
  const syncCheck = spawnSync(process.execPath, [join(ROOT, 'scripts', 'sync-host-docs.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(
    syncCheck.status,
    0,
    `sync-host-docs.mjs --check failed:\nstdout: ${syncCheck.stdout}\nstderr: ${syncCheck.stderr}`,
  );

  const playbooks = [
    join(ROOT, 'commands', 'playbook.md'),
    join(ROOT, 'agy', 'skills', 'dsh-playbook', 'SKILL.md'),
    join(ROOT, 'codex', 'prompts', 'dsh-playbook.md'),
    join(ROOT, 'grok', 'commands', 'dsh-playbook.md'),
  ];
  for (const file of playbooks) {
    const text = readFileSync(file, 'utf8');
    assert.equal(text.includes('\r\n'), false, `${file} must use LF line endings`);
    assert.ok(text.includes('SESSION_BUSY'), `${file} must include Decision 1 SESSION_BUSY note`);
    for (const marker of ['dsh_swarm_worker', 'dsh_worker_cancel', 'dsh-watch.mjs', '--hub-url', 'VERDICT:', 'CHANGED:']) {
      assert.ok(text.includes(marker), `${file} must preserve ${marker}`);
    }
  }
});
