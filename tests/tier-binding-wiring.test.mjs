// The tier binding has to REACH a dispatch, in both backends.
//
// tier-binding.test.mjs proves the resolver is correct; it proves nothing
// about whether anything calls it. These checks read the dispatch sites
// themselves, so a new call site added later without the binding — which
// would silently pin that path back to DeepSeek while the config claims
// otherwise — fails here instead of in production. Issue #10.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeGlobalConfig } from '../src/config-store.mjs';
import { startJob } from '../src/jobs.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (p) => readFileSync(join(root, p), 'utf8');
const server = [
  read('src/server.mjs'),
  read('src/mcp/swarm-dispatch.mjs'),
  read('src/mcp/hub-router.mjs'),
].join('\n');
const hub = [
  read('src/hub/index.mjs'),
  read('src/hub/one-shot-runner.mjs'),
  read('src/hub/persistent-runner.mjs'),
  read('src/hub/routes.mjs'),
  read('src/hub/watchdogs.mjs'),
  read('src/hub/http-helpers.mjs'),
].join('\n');
const jobs = read('src/jobs.mjs');

test('the shared hub and batch payload carries the validated tier binding', () => {
  assert.ok(server.includes('binding = bindingForTier(tier'));
  assert.ok(server.includes('isBindingAllowed(binding, globalConfig)'));
  assert.ok(server.includes('...item.binding,'));
  // v0.4.0 routes every dispatch through the hub this call resolved, so the
  // spawn sites take the PINNED client rather than the dynamic singleton — but
  // the payload builder is still the one shared shape (`hubPayload(item)`).
  assert.ok(server.includes('client.spawnBatch(prepared.map((item) => hubPayload(item)))'));
  assert.ok(server.includes('client.spawn(hubPayload(item))'));
  assert.ok(server.includes('const hubPayload = (item'));
});

test('standalone dispatch carries the same validated binding', () => {
  assert.ok(server.includes('startJob({'));
  assert.ok(server.includes('...item.binding'));
  assert.ok(server.includes('binding = bindingForTier(tier'));
});

test('the hub no longer keeps its own tier -> model table', () => {
  assert.equal(hub.includes('TIER_MODELS'), false);
  assert.ok(hub.includes('resolveTierBinding'));
});

test('the hub hands the resolved route to the model selection and to agents.create', () => {
  assert.ok(/provider:\s*resolvedProvider,\s*model:\s*resolvedModel,\s*reasoningEffort:\s*(?:effort|resolvedEffort)/.test(hub));
  assert.ok(hub.includes('provider: selection.provider,'));
  assert.ok(hub.includes('model: selection.model,'));
  assert.ok(hub.includes('reasoningEffort: selection.reasoningEffort'));
});

test('the standalone harness gets the resolved route, not a hardcoded provider', () => {
  assert.ok(jobs.includes('provider: dispatchProvider'));
  assert.ok(jobs.includes('model: dispatchModel'));
  assert.equal(jobs.includes("provider: 'deepseek-official',"), false);
});

test('the config tool can enumerate what the host has, and says so when it cannot', () => {
  // available_providers must be null (not []) in standalone mode: "we cannot
  // see them" is not "there are none".
  assert.ok(server.includes('available_providers: available'));
  assert.ok(server.includes('const available = reachable ?'));
  assert.ok(server.includes(': null;'));
});

test('a tier bound to a custom route carries the unverified-route caveat', () => {
  // Being listed by listProviders() means an adapter is registered, not that
  // it can serve an agent call: dispatching to the vision re-routing adapter
  // fails with "registration.adapter.prepareCall is not a function" (measured
  // on a live host). Neither does DSH report tool-calling support anywhere.
  // The caveat stands until a real probe exists (#10).
  assert.ok(server.includes('route_caveat'));
  assert.ok(server.includes('prepareCall'));
});

test('hub runners and routes wire custom_tiers validation, metadata, and realm isolation', () => {
  const routes = read('src/hub/routes.mjs');
  const oneShot = read('src/hub/one-shot-runner.mjs');
  const persistent = read('src/hub/persistent-runner.mjs');

  assert.ok(routes.includes('ConfigValidationError'));
  assert.ok(routes.includes('describeCustomTiers'));
  assert.ok(oneShot.includes('isKnownTier'));
  assert.equal(oneShot.includes('TIERS.includes'), false);
  assert.ok(persistent.includes('isKnownTier'));
  assert.equal(persistent.includes('TIERS.includes'), false);

  // Static imports in src/jobs.mjs must remain strictly relative or node:* builtins.
  const staticImports = [...jobs.matchAll(/^\s*import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  for (const spec of staticImports) {
    assert.equal(spec.startsWith('@deepseek-ai/'), false, `src/jobs.mjs must not statically import ${spec}`);
    assert.ok(spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../'),
      `src/jobs.mjs has non-builtin, non-relative static import: ${spec}`);
  }
});

test('standalone startJob resolves custom_tiers from config and fails closed on unknown tier, unconfigured route, or partial override', async () => {
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-crew-jobs-custom-tier-'));
  const tempCwd = mkdtempSync(join(tmpdir(), 'dsh-crew-jobs-custom-cwd-'));
  process.env.HOME = tempHome;
  process.env.USERPROFILE = tempHome;

  const launches = [];
  class FakeHarness {
    constructor(opts) {
      launches.push(opts);
    }
    async run() {
      return {
        finalResponse: 'ok',
        events: [{ type: 'turn/end', data: { reason: { kind: 'completed' } } }],
      };
    }
    async close() {}
  }

  try {
    writeGlobalConfig({
      flash_provider: 'deepseek-official',
      flash_model: 'deepseek-v4-flash',
      custom_tiers: [
        { id: 'local-qwen', provider: 'ollama', model: 'qwen3:32b', preset: 'coder' },
        { id: 'alt-qwen', provider: 'lmstudio', model: 'qwen2.5-coder', preset: 'default' },
      ],
    });

    // 1. Custom tier resolves provider, model, and preset from config.json.
    const customJob = await startJob({
      task: 'custom tier task',
      tier: 'local-qwen',
      cwd: tempCwd,
      allowConcurrentCwd: true,
      _deps: { DeepSeekHarness: FakeHarness, env: {}, dotEnv: {} },
    });
    await customJob.promise;
    assert.equal(customJob.status, 'done');
    assert.equal(customJob.tier, 'local-qwen');
    assert.equal(customJob.provider, 'ollama');
    assert.equal(customJob.model, 'qwen3:32b');
    assert.equal(customJob.preset, 'coder');
    assert.equal(launches[0].provider, 'ollama');
    assert.equal(launches[0].model, 'qwen3:32b');

    // 2. Explicit non-empty provider + model override works when the pair is configured/allowed.
    const explicitJob = await startJob({
      task: 'explicit allowed route task',
      tier: 'local-qwen',
      provider: 'lmstudio',
      model: 'qwen2.5-coder',
      cwd: tempCwd,
      allowConcurrentCwd: true,
      _deps: { DeepSeekHarness: FakeHarness, env: {}, dotEnv: {} },
    });
    await explicitJob.promise;
    assert.equal(explicitJob.provider, 'lmstudio');
    assert.equal(explicitJob.model, 'qwen2.5-coder');
    assert.equal(launches[1].provider, 'lmstudio');
    assert.equal(launches[1].model, 'qwen2.5-coder');

    // 3. Unconfigured (provider, model) pair and cross-slot mixing fail closed (Issue #1).
    for (const badRoute of [
      { provider: 'unconfigured-gw', model: 'gpt-6.2-astra' },
      { provider: 'ollama', model: 'qwen2.5-coder' },
      { provider: 'ollama', model: '' },
      { provider: '', model: 'qwen3:32b' },
      { provider: 'ollama' },
      { model: 'qwen3:32b' },
    ]) {
      await assert.rejects(
        () => startJob({
          task: 'disallowed route',
          tier: 'local-qwen',
          ...badRoute,
          cwd: tempCwd,
          allowConcurrentCwd: true,
          _deps: { DeepSeekHarness: FakeHarness, env: {}, dotEnv: {} },
        }),
        (err) => err?.code === 'MODEL_NOT_ALLOWED',
        `expected MODEL_NOT_ALLOWED for ${JSON.stringify(badRoute)}`,
      );
    }
    assert.equal(launches.length, 2, 'refused routes must never launch a harness');

    // 4. Unknown or blank tier fails closed before launching.
    for (const badTier of ['unconfigured-tier', '', null]) {
      await assert.rejects(
        () => startJob({
          task: 'bad tier',
          tier: badTier,
          cwd: tempCwd,
          allowConcurrentCwd: true,
          _deps: { DeepSeekHarness: FakeHarness, env: {}, dotEnv: {} },
        }),
        /unknown tier/i,
      );
    }

    // 5. Revoked custom tier fails closed once removed from config.
    writeGlobalConfig({ custom_tiers: [] });
    await assert.rejects(
      () => startJob({
        task: 'revoked custom tier',
        tier: 'local-qwen',
        cwd: tempCwd,
        allowConcurrentCwd: true,
        _deps: { DeepSeekHarness: FakeHarness, env: {}, dotEnv: {} },
      }),
      /unknown tier/i,
    );
  } finally {
    if (prevHome === undefined) delete process.env.HOME;
    else process.env.HOME = prevHome;
    if (prevUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = prevUserProfile;
    rmSync(tempHome, { recursive: true, force: true });
    rmSync(tempCwd, { recursive: true, force: true });
  }
});
