// Behavioral tests for unattended worker question handoff (Issue #13 + H-10).
//
// A hub worker is a runtime root in DSH, so the host lets it ask the human,
// and the Web answerer holds the question until someone answers it in that
// session. Nobody watches a worker session, so installWorkerQuestionHandoff
// prepends a listener on the worker's own agentCtx that rejects the question,
// transitions active jobs to needs_input, and guards idle/terminal turns.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { unattendedQuestion } from '../src/hub/index.mjs';
import { installWorkerQuestionHandoff } from '../src/worker-question.mjs';

function makeFakeAgentCtx() {
  const listeners = new Map();
  return {
    listeners,
    on(event, fn, prepend = false) {
      const list = listeners.get(event) ?? [];
      list.push({ fn, prepend });
      listeners.set(event, list);
      return () => {
        const cur = listeners.get(event) ?? [];
        const idx = cur.findIndex((item) => item.fn === fn);
        if (idx >= 0) cur.splice(idx, 1);
      };
    },
    async emit(event, payload) {
      const list = listeners.get(event) ?? [];
      assert.ok(list.length > 0, `expected listener for ${event}`);
      return list[0].fn(payload);
    },
  };
}

test('the rejection is one the host restores as a UserQuestionError', () => {
  const error = unattendedQuestion();
  assert.equal(error.name, 'UserQuestionError');
  assert.equal(typeof error.message, 'string');
  assert.equal(typeof error.code, 'string');
  assert.match(error.message, /final message/);
});

test('installWorkerQuestionHandoff prepends listener, marks one-shot job needs_input, and disposes handle', async () => {
  const agentCtx = makeFakeAgentCtx();
  let published = 0;
  let disposed = 0;
  const handle = { dispose: async () => { disposed += 1; } };
  const job = { status: 'running', settled: false, _aborting: false, handle };

  installWorkerQuestionHandoff(agentCtx, job, () => { published += 1; });
  const registered = agentCtx.listeners.get('user-questions/request');
  assert.equal(registered?.length, 1);
  assert.deepEqual(registered[0].prepend, { prepend: true }, 'must prepend ahead of the Web answerer (Cordis 4.3 object form)');

  await assert.rejects(
    () => agentCtx.emit('user-questions/request', {
      questions: [
        null,
        { id: 'q1', question: 'Overwrite file?', detail: 'a.txt', options: [null, { label: 'Yes' }, { label: 'No' }] },
      ],
    }),
    (err) => err?.name === 'UserQuestionError' && err?.code === 'UNATTENDED_WORKER',
  );

  assert.equal(job.status, 'needs_input');
  assert.equal(published, 1);
  assert.equal(job.handle, null, 'one-shot handle must be nulled before async dispose');
  assert.deepEqual(job.questions, [
    { id: 'q1', question: 'Overwrite file?', detail: 'a.txt', options: [{ label: 'Yes' }, { label: 'No' }] },
  ]);
  const parsed = JSON.parse(job.result);
  assert.equal(parsed.needs_input, true);
  assert.equal(parsed.questions.length, 1);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(disposed, 1, 'one-shot handle must be disposed after unanswered question');
});

test('persistent session question cancels only the in-flight turn and preserves handle', async () => {
  const agentCtx = makeFakeAgentCtx();
  const cancelCalls = [];
  let disposed = 0;
  const handle = {
    agent: { cancel: async (opts) => { cancelCalls.push(opts); } },
    dispose: async () => { disposed += 1; },
  };
  let activeJob = { status: 'running', persistent: true, settled: false, _aborting: false, handle };
  let published = 0;

  installWorkerQuestionHandoff(agentCtx, () => activeJob, () => { published += 1; });

  await assert.rejects(
    () => agentCtx.emit('user-questions/request', { questions: [{ id: 'p1', question: 'Proceed?' }] }),
    (err) => err?.name === 'UserQuestionError' && err?.code === 'UNATTENDED_WORKER',
  );

  assert.equal(activeJob.status, 'needs_input');
  assert.equal(published, 1);
  assert.equal(activeJob.handle, handle, 'persistent handle must be preserved');
  assert.equal(disposed, 0, 'persistent handle must not be disposed');
  assert.deepEqual(cancelCalls, [{ kind: 'hook', reason: 'unattended-worker' }]);
});

test('idle (null) and terminal/aborting/draining jobs reject cleanly without TypeError or mutation (H-10)', async () => {
  const agentCtx = makeFakeAgentCtx();
  let published = 0;
  let current = null;

  installWorkerQuestionHandoff(agentCtx, () => current, () => { published += 1; });

  // Idle persistent session (activeJob === null).
  await assert.rejects(
    () => agentCtx.emit('user-questions/request', { questions: [{ id: 'idle' }] }),
    (err) => err?.name === 'UserQuestionError' && err?.code === 'UNATTENDED_WORKER',
  );
  assert.equal(published, 0);

  // Terminal / aborting / draining jobs must never be overwritten.
  for (const state of [
    { status: 'done', settled: true, result: 'ok', error: null },
    { status: 'cancelled', settled: true, result: 'stopped', error: 'cancelled' },
    { status: 'running', settled: false, _aborting: true, result: 'partial', error: null },
    { status: 'running', settled: false, _drainingPriorTurn: true, result: 'draining', error: null },
  ]) {
    current = { ...state };
    const snap = { ...current };
    await assert.rejects(
      () => agentCtx.emit('user-questions/request', { questions: [{ id: 'late' }] }),
      (err) => err?.name === 'UserQuestionError' && err?.code === 'UNATTENDED_WORKER',
    );
    assert.deepEqual(current, snap, 'terminal/aborting/draining job must not be mutated');
    assert.equal(published, 0);
  }
});
