// v0.8.0 T1 black-box tests:
// - 1.1 worker-question.mjs Cordis 4.3 `{ prepend: true }`
// - 2.1 watchdogs.mjs `fireTurnWatchdog` `kind: 'hook'`
// - 2.2 vision-route.mjs `imageRequestTarget` non-null contract + native vision skip
// - 2.4 hub-launcher.mjs `version-mismatch` exit diagnosis + redaction
// - 2.5 provider-probe.mjs WorkBuddy (no sessionId first) + opencode-go fallback retry

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { installWorkerQuestionHandoff } from '../src/worker-question.mjs';
import { fireTurnWatchdog } from '../src/hub/watchdogs.mjs';
import { installVisionRoute } from '../src/vision-route.mjs';
import { ensureManagedWebHub } from '../src/hub-launcher.mjs';
import { probeProvider } from '../src/provider-probe.mjs';

// ---------- 1.1 Cordis 4.3 `{ prepend: true }` ----------

function makeCordis43Ctx() {
  const listeners = new Map();
  const recordedOptions = [];
  return {
    recordedOptions,
    on(event, fn, options) {
      recordedOptions.push({ event, options });
      const list = listeners.get(event) ?? [];
      // Cordis 4.3 ONLY prepends when options is an object with `{ prepend: true }`.
      // A bare boolean `true` is silently ignored and appended to the tail.
      const shouldPrepend = options !== null && typeof options === 'object' && options.prepend === true;
      if (shouldPrepend) list.unshift(fn);
      else list.push(fn);
      listeners.set(event, list);
      return () => {
        const cur = listeners.get(event) ?? [];
        const idx = cur.indexOf(fn);
        if (idx >= 0) cur.splice(idx, 1);
      };
    },
    async waterfall(event, payload) {
      const list = listeners.get(event) ?? [];
      assert.ok(list.length > 0, `no listener registered for ${event}`);
      return list[0](payload);
    },
  };
}

test('T1/1.1: installWorkerQuestionHandoff uses Cordis 4.3 { prepend: true } and intercepts ahead of api-remotes', async () => {
  const ctx = makeCordis43Ctx();
  let remoteCalled = 0;
  // Simulate DSH api-remotes forwarding listener registered first.
  ctx.on('user-questions/request', async () => {
    remoteCalled += 1;
    return { answers: { q1: 'remote-stall-or-answer' } };
  });

  let disposed = 0;
  let published = 0;
  const job = {
    status: 'running',
    settled: false,
    _aborting: false,
    handle: { dispose: async () => { disposed += 1; } },
  };
  installWorkerQuestionHandoff(ctx, job, () => { published += 1; });

  const workerReg = ctx.recordedOptions.at(-1);
  assert.equal(workerReg.event, 'user-questions/request');
  assert.deepEqual(workerReg.options, { prepend: true }, 'Cordis 4.3 requires { prepend: true } object');

  await assert.rejects(
    () => ctx.waterfall('user-questions/request', {
      questions: [{ id: 'q1', question: 'Allow write?', options: [{ label: 'Yes' }] }],
    }),
    (err) => err?.code === 'UNATTENDED_WORKER',
  );

  assert.equal(remoteCalled, 0, 'worker interceptor must execute before api-remotes forwarder');
  assert.equal(job.status, 'needs_input');
  assert.equal(published, 1);
  assert.equal(job.handle, null);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(disposed, 1);
});

// ---------- 2.1 fireTurnWatchdog valid cancel kind ----------

test('T1/2.1: fireTurnWatchdog cancels with kind="hook" (never illegal kind="timeout")', () => {
  const ALLOWED_CANCEL_KINDS = new Set(['user', 'parent', 'disposed', 'hook']);
  const cancels = [];
  let disposed = 0;

  const rec = {
    sessionId: 'session-t1-wd',
    status: 'running',
    turnEpoch: 3,
    activeJob: null,
    lastActiveAt: 0,
  };
  const job = {
    id: 'hub-t1-wd',
    sessionId: rec.sessionId,
    persistent: true,
    turnEpoch: 3,
    status: 'running',
    settled: false,
    _aborting: false,
    waiters: [],
    handle: {
      dispose() { disposed += 1; },
      agent: {
        cancel(cause) {
          if (!ALLOWED_CANCEL_KINDS.has(cause?.kind)) {
            throw new Error(`assertNever: unexpected cancel kind ${JSON.stringify(cause?.kind)}`);
          }
          cancels.push(cause);
        },
      },
    },
  };
  rec.activeJob = job;

  const registry = {
    stillOwnsTurn: (r, j) => r.turnEpoch === j.turnEpoch && r.activeJob === j,
    clearTurnWatchdog: () => {},
    clearStallWatchdog: () => {},
    onJobSettled: () => {},
    publish: () => {},
  };

  fireTurnWatchdog(registry, rec, job, 60_000);

  assert.deepEqual(cancels, [{ kind: 'hook', reason: 'persistent-turn-timeout' }]);
  assert.equal(disposed, 0, 'turn watchdog must keep persistent handle intact');
  assert.equal(job.settled, true);
  assert.equal(job.status, 'failed');
  assert.equal(job.stopReason, 'timeout');
  assert.equal(rec.status, 'idle');
});

// ---------- 2.2 vision-route imageRequestTarget & native vision skip ----------

function makeVisionCtx({ modelInfoByKey = new Map(), throwResolve = false, onReadImage } = {}) {
  let adapter = null;
  let preStepHandler = null;
  let readImageCalls = 0;

  const ctx = {
    llm: {
      registerAdapter(_providers, a) {
        adapter = a;
        return () => {};
      },
      async listModels() {
        return [{ id: 'deepseek-chat', provider: 'deepseek-official', name: 'DeepSeek Chat', inputModalities: ['text'] }];
      },
      async resolveModelInfo(provider, model) {
        if (throwResolve) throw new Error('resolveModelInfo unavailable');
        const key = `${provider}/${model}`;
        if (modelInfoByKey.has(key)) return modelInfoByKey.get(key);
        return { id: model, provider, name: model, inputModalities: ['text'] };
      },
      async *stream() {
        yield { type: 'text-delta', text: 'ok' };
      },
    },
    attachments: {
      async readImage(attachment, signal) {
        readImageCalls += 1;
        if (onReadImage) return onReadImage(attachment, signal);
        throw new Error('stub-read-invoked');
      },
    },
    on(event, fn) {
      if (event === 'agent/pre-step') preStepHandler = fn;
      return () => {};
    },
    logger: { info() {}, warn() {} },
  };

  const dispose = installVisionRoute(ctx, () => ({ vision_provider: 'claude-code', vision_model: 'haiku' }));
  return {
    adapter,
    preStepHandler,
    getReadImageCalls: () => readImageCalls,
    dispose,
  };
}

test('T1/2.2: vision adapter imageRequestTarget returns a valid ImageRequestTarget (never undefined)', () => {
  const { adapter, dispose } = makeVisionCtx();
  try {
    const exact = adapter.imageRequestTarget('deepseek-vision', 'deepseek-chat', {
      mediaType: 'image/png',
      width: 1280,
      height: 720,
      bytes: 45678,
    });
    assert.deepEqual(exact, {
      width: 1280,
      height: 720,
      maxImageBytes: 45678,
      imageTargetBytes: 45678,
    });

    for (const edge of [
      undefined,
      { mediaType: 'image/png' },
      { width: 0, height: -10, bytes: Number.NaN },
      { width: 100.7, height: 200.2, bytes: 999.9 },
      { width: Number.MAX_VALUE, height: Number.POSITIVE_INFINITY, bytes: Number.MAX_SAFE_INTEGER + 10 },
    ]) {
      const target = adapter.imageRequestTarget('deepseek-vision', 'deepseek-chat', edge);
      assert.ok(target && typeof target === 'object', `must return object for ${JSON.stringify(edge)}`);
      for (const field of ['width', 'height', 'maxImageBytes', 'imageTargetBytes']) {
        assert.equal(
          Number.isSafeInteger(target[field]) && target[field] >= 1,
          true,
          `${field} must be a positive safe integer, got ${target[field]}`,
        );
      }
    }
  } finally {
    dispose();
  }
});

test('T1/2.2: agent/pre-step skips transcription for native multimodal models, but transcribes for deepseek-vision, text-only, and resolve failures', async () => {
  const modelInfoByKey = new Map([
    ['deepseek-account/deepseek-flash', { id: 'deepseek-flash', provider: 'deepseek-account', inputModalities: ['text', 'image'] }],
    ['deepseek-vision/deepseek-chat', { id: 'deepseek-chat', provider: 'deepseek-vision', inputModalities: ['text', 'image'] }],
    ['deepseek-official/deepseek-chat', { id: 'deepseek-chat', provider: 'deepseek-official', inputModalities: ['text'] }],
  ]);

  const makeDecision = () => ({
    kind: 'enter',
    messages: [{
      role: 'user',
      content: [{ type: 'image', attachment: { name: 'screen.png', mediaType: 'image/png' } }],
    }],
  });

  // 1. Native multimodal via payload.modelSelection -> skip
  {
    const env = makeVisionCtx({ modelInfoByKey });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { modelSelection: { provider: 'deepseek-account', model: 'deepseek-flash' } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 0, 'must skip transcription when modelSelection is native multimodal');
      assert.equal(out.messages[0].content.length, 1);
    } finally {
      env.dispose();
    }
  }

  // 2. Native multimodal via payload.agent.model.current() -> skip
  {
    const env = makeVisionCtx({ modelInfoByKey });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { agent: { model: { current: () => ({ provider: 'deepseek-account', model: 'deepseek-flash' }) } } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 0, 'must skip transcription when agent.model.current() is native multimodal');
      assert.equal(out.messages[0].content.length, 1);
    } finally {
      env.dispose();
    }
  }

  // 3. Native multimodal via payload.agent.options -> skip
  {
    const env = makeVisionCtx({ modelInfoByKey });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { agent: { options: { provider: 'deepseek-account', model: 'deepseek-flash' } } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 0, 'must skip transcription when agent.options is native multimodal');
      assert.equal(out.messages[0].content.length, 1);
    } finally {
      env.dispose();
    }
  }

  // 4. deepseek-vision itself MUST NOT skip transcription
  {
    const env = makeVisionCtx({ modelInfoByKey });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { modelSelection: { provider: 'deepseek-vision', model: 'deepseek-chat' } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 1, 'deepseek-vision must still transcribe images');
      assert.equal(out.messages[0].content.length, 2);
    } finally {
      env.dispose();
    }
  }

  // 5. Text-only model MUST transcribe
  {
    const env = makeVisionCtx({ modelInfoByKey });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { modelSelection: { provider: 'deepseek-official', model: 'deepseek-chat' } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 1, 'text-only model must still transcribe');
      assert.equal(out.messages[0].content.length, 2);
    } finally {
      env.dispose();
    }
  }

  // 6. resolveModelInfo failure conservatively falls back to transcribing
  {
    const env = makeVisionCtx({ modelInfoByKey, throwResolve: true });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { modelSelection: { provider: 'deepseek-account', model: 'deepseek-flash' } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 1, 'resolveModelInfo failure must fall back to transcribing');
      assert.equal(out.messages[0].content.length, 2);
    } finally {
      env.dispose();
    }
  }

  // 7. Partial/empty modelSelection falls through to agent.model.current()
  {
    const env = makeVisionCtx({ modelInfoByKey });
    try {
      const decision = makeDecision();
      const out = await env.preStepHandler(
        {
          modelSelection: {},
          agent: { model: { current: () => ({ provider: 'deepseek-account', model: 'deepseek-flash' }) } },
        },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 0, 'empty modelSelection must fall through to agent.model.current()');
      assert.equal(out.messages[0].content.length, 1);
    } finally {
      env.dispose();
    }
  }

  // 8. Aborted signal skips transcription instead of calling readImage/writing failure transcript
  {
    const env = makeVisionCtx({ modelInfoByKey, throwResolve: true });
    try {
      const ac = new AbortController();
      ac.abort();
      const decision = makeDecision();
      const out = await env.preStepHandler(
        { signal: ac.signal, modelSelection: { provider: 'deepseek-account', model: 'deepseek-flash' } },
        async () => decision,
      );
      assert.equal(env.getReadImageCalls(), 0, 'aborted signal must skip image transcription');
      assert.equal(out.messages[0].content.length, 1);
    } finally {
      env.dispose();
    }
  }
});

// ---------- 2.4 hub-launcher version-mismatch diagnosis ----------

function makeFakeChild(pid = process.pid) {
  const listeners = new Map();
  return {
    pid,
    unref() {},
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return this;
    },
    removeListener(event, handler) {
      listeners.get(event)?.delete(handler);
      return this;
    },
    emitExit(code = 1, signal = null) {
      for (const h of listeners.get('exit') ?? []) h(code, signal);
    },
  };
}

test('T1/2.4: ensureManagedWebHub detects version-mismatch in child log, adds clear upgrade guidance, and keeps secrets redacted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-t1-vermis-'));
  const discoveryFile = join(dir, 'managed-hub.json');
  const lockFile = join(dir, 'hub-boot.lock');
  const logFile = join(dir, 'managed-hub.log');
  const dshHome = join(dir, 'dsh-home');
  const child = makeFakeChild();

  try {
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile,
        lockFile,
        logFile,
        dshHome,
        bootTimeoutSec: 5,
        sleep: () => Promise.resolve(),
        spawnImpl: () => {
          writeFileSync(
            logFile,
            'booting http://127.0.0.1:41234/?token=SUPERSECRET999\n'
              + 'StorageError: version-mismatch: storages/workspace.json is v3 (expected <= v2)\n',
          );
          queueMicrotask(() => child.emitExit(1, null));
          return child;
        },
        pingUrl: async () => null,
      }),
      (err) => {
        const msg = err?.message ?? '';
        assert.match(msg, /version-mismatch/i, 'original version-mismatch log detail must stay visible');
        assert.match(msg, /@deepseek-ai\/dsh|upgrade.*dsh|CLI.*Desktop/i, 'must provide clear CLI upgrade guidance');
        assert.equal(msg.includes('SUPERSECRET999'), false, 'secrets in log tail must remain redacted');
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('T1/2.4: ensureManagedWebHub does not emit version-mismatch guidance on unrelated exits', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-t1-other-'));
  const child = makeFakeChild();
  try {
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile: join(dir, 'managed-hub.json'),
        lockFile: join(dir, 'hub-boot.lock'),
        logFile: join(dir, 'managed-hub.log'),
        dshHome: join(dir, 'dsh-home'),
        bootTimeoutSec: 5,
        sleep: () => Promise.resolve(),
        spawnImpl: () => {
          writeFileSync(join(dir, 'managed-hub.log'), 'Error: EADDRINUSE port already bound\n');
          queueMicrotask(() => child.emitExit(1, null));
          return child;
        },
        pingUrl: async () => null,
      }),
      (err) => {
        const msg = err?.message ?? '';
        assert.match(msg, /EADDRINUSE/);
        assert.equal(/version-mismatch/i.test(msg), false, 'unrelated error must not claim version-mismatch');
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- 2.5 provider-probe WorkBuddy + opencode-go dual compat ----------

test('T1/2.5: probeProvider omits sessionId on first attempt so WorkBuddy 5.43.6+ verifies in 1 call', async () => {
  const seen = [];
  const llm = {
    async *stream(options) {
      seen.push(options);
      if (options.sessionId !== undefined) {
        throw new Error('HTTP 403 Forbidden: unknown session account route');
      }
      const nonce = /nonce ([a-f0-9]+)/.exec(options.messages[0].content[0].text)[1];
      yield { type: 'block-end', block: { type: 'tool-call', name: 'dsh_crew_probe_noop', arguments: JSON.stringify({ nonce }) } };
      yield { type: 'finish', reason: { kind: 'tool-calls' } };
    },
  };

  const res = await probeProvider(llm, { provider: 'workbuddy', model: 'kimi-k3.2-flash' });
  assert.equal(res.status, 'verified');
  assert.equal(res.route_callable, true);
  assert.equal(res.tool_call_verified, true);
  assert.equal(seen.length, 1, 'must succeed in 1 call without retrying');
  assert.equal(seen[0].sessionId, undefined, 'first attempt must omit sessionId');
});

test('T1/2.5: probeProvider does NOT retry when first attempt returns no_tool_call', async () => {
  let calls = 0;
  const llm = {
    async *stream(options) {
      calls += 1;
      assert.equal(options.sessionId, undefined);
      yield { type: 'text-delta', text: 'I cannot call tools.' };
      yield { type: 'finish', reason: { kind: 'completed' } };
    },
  };

  const res = await probeProvider(llm, { provider: 'workbuddy', model: 'text-only' });
  assert.equal(res.status, 'no_tool_call');
  assert.equal(res.route_callable, true);
  assert.equal(res.tool_call_verified, false);
  assert.equal(calls, 1, 'must never send a second request after no_tool_call');
});

test('T1/2.5: probeProvider falls back once with unique sessionId on thrown error or finish=error (opencode-go / Issue #11)', async () => {
  // Case A: throws on missing sessionId
  const seenSessionIds = [];
  const throwingLlm = {
    async *stream(options) {
      if (!options.sessionId) throw new Error('400 MissingSessionID');
      seenSessionIds.push(options.sessionId);
      const nonce = /nonce ([a-f0-9]+)/.exec(options.messages[0].content[0].text)[1];
      assert.equal(options.sessionId, `dsh-crew-probe-${nonce}`);
      yield { type: 'block-end', block: { type: 'tool-call', name: 'dsh_crew_probe_noop', arguments: JSON.stringify({ nonce }) } };
      yield { type: 'finish', reason: { kind: 'tool-calls' } };
    },
  };
  const r1 = await probeProvider(throwingLlm, { provider: 'opencode-go', model: 'deepseek-v4.1-flash' });
  const r2 = await probeProvider(throwingLlm, { provider: 'opencode-go', model: 'deepseek-v4.1-flash' });
  assert.equal(r1.status, 'verified');
  assert.equal(r2.status, 'verified');
  assert.equal(seenSessionIds.length, 2);
  assert.notEqual(seenSessionIds[0], seenSessionIds[1]);

  // Case B: returns finish.reason.kind === 'error' on first attempt without sessionId
  let errorFinishCalls = 0;
  const errorFinishLlm = {
    async *stream(options) {
      errorFinishCalls += 1;
      if (!options.sessionId) {
        yield { type: 'finish', reason: { kind: 'error' } };
        return;
      }
      const nonce = /nonce ([a-f0-9]+)/.exec(options.messages[0].content[0].text)[1];
      yield { type: 'block-end', block: { type: 'tool-call', name: 'dsh_crew_probe_noop', arguments: JSON.stringify({ nonce }) } };
      yield { type: 'finish', reason: { kind: 'tool-calls' } };
    },
  };
  const r3 = await probeProvider(errorFinishLlm, { provider: 'opencode-go', model: 'deepseek-v4.1-flash' });
  assert.equal(r3.status, 'verified');
  assert.equal(errorFinishCalls, 2);
});

test('T1/2.5: probeProvider never leaks credentials when both attempts fail and never retries after timeout', async () => {
  let failCalls = 0;
  const failingLlm = {
    async *stream() {
      failCalls += 1;
      throw new Error('401 Unauthorized Authorization: Bearer TOP_SECRET_CRED');
    },
  };
  const resFail = await probeProvider(failingLlm, { provider: 'broken', model: 'm' });
  assert.equal(resFail.status, 'route_error');
  assert.equal(resFail.route_callable, false);
  assert.equal(resFail.tool_call_verified, false);
  assert.equal(failCalls, 2, 'retries once with sessionId then stops');
  assert.equal(JSON.stringify(resFail).includes('TOP_SECRET_CRED'), false);

  let hangCalls = 0;
  const hungLlm = {
    async *stream(options) {
      hangCalls += 1;
      await new Promise((resolve) => {
        options.signal?.addEventListener('abort', resolve, { once: true });
      });
      throw new Error('aborted');
    },
  };
  const resTimeout = await probeProvider(hungLlm, { provider: 'hung', model: 'm' }, { timeoutMs: 120 });
  assert.equal(resTimeout.status, 'timeout');
  assert.equal(hangCalls, 1, 'must NOT retry once timeout has aborted the window');
});

test('T1/2.4-audit: stale pre-boot version-mismatch log does not falsely diagnose an unrelated new boot failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-t1-stale-'));
  const logFile = join(dir, 'managed-hub.log');
  const child = makeFakeChild();
  // Pre-populate log with an older boot's version-mismatch error.
  writeFileSync(logFile, 'StorageError: version-mismatch: storages/workspace.json is v3 (expected <= v2)\n');

  try {
    await assert.rejects(
      () => ensureManagedWebHub({
        discoveryFile: join(dir, 'managed-hub.json'),
        lockFile: join(dir, 'hub-boot.lock'),
        logFile,
        dshHome: join(dir, 'dsh-home'),
        bootTimeoutSec: 5,
        sleep: () => Promise.resolve(),
        spawnImpl: () => {
          // New boot writes zero fresh bytes and exits with code 1.
          queueMicrotask(() => child.emitExit(1, null));
          return child;
        },
        pingUrl: async () => null,
      }),
      (err) => {
        const msg = err?.message ?? '';
        assert.equal(
          msg.includes('Diagnosis: local DSH data storage appears to have been upgraded'),
          false,
          'must NOT emit version-mismatch diagnosis from stale pre-minOffset log tail',
        );
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
