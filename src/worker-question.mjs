// @ts-check
import { disposeHandleBounded } from './hub/job-guards.mjs';

const UNATTENDED_MSG = 'Worker stopped for an unresolved question; no option was selected automatically.';

function unattendedError(message = UNATTENDED_MSG) {
  const error = new Error(message + ' Return the unresolved question to the orchestrator.');
  error.name = 'UserQuestionError';
  error.code = 'UNATTENDED_WORKER';
  return error;
}

/** Stop an unattended worker and hand its unresolved request back to its caller.
 *
 * @param {any} agentCtx
 * @param {any} jobOrGetter
 * @param {() => void} publish
 */
export function installWorkerQuestionHandoff(agentCtx, jobOrGetter, publish) {
  // A persistent session outlives one turn, so the caller passes a getter that
  // resolves the currently active job; one-shot callers still pass the object.
  const resolveJob = typeof jobOrGetter === 'function' ? jobOrGetter : () => jobOrGetter;
  agentCtx.on('user-questions/request', (request) => {
    const job = resolveJob();
    // Guard idle persistent sessions (null activeJob), draining prior turns,
    // and terminal/aborting jobs so late questions never throw TypeError or
    // overwrite done/cancelled/successor turns (H-08/H-10).
    if (!job || job.settled || job._aborting || job._drainingPriorTurn === true || job.status !== 'running') {
      return Promise.reject(unattendedError());
    }
    const questions = Array.isArray(request?.questions)
      ? request.questions
        .slice(0, 16)
        .filter((q) => q !== null && typeof q === 'object')
        .map((q) => ({
          id: String(q?.id ?? '').slice(0, 200),
          question: String(q?.question ?? '').slice(0, 4000),
          ...(typeof q?.detail === 'string' ? { detail: q.detail.slice(0, 12000) } : {}),
          ...(Array.isArray(q?.options)
            ? {
              options: q.options
                .slice(0, 32)
                .filter((o) => o !== null && typeof o === 'object')
                .map((o) => ({ label: String(o?.label ?? '').slice(0, 500) })),
            }
            : {}),
        }))
      : [];
    job.status = 'needs_input';
    job.questions = questions;
    job.result = JSON.stringify({ needs_input: true, questions, instruction: 'Obtain the required answer or approval from the user, then dispatch a new task with that answer. An unanswered question grants no permission.' });
    job.error = UNATTENDED_MSG;
    publish();
    // Dispose the runtime, not merely tell the model to stop: it must not run
    // another step after an unanswered overwrite/permission question. A
    // persistent session keeps its handle — cancel only the in-flight turn so
    // a follow-up turn can still reuse the same DSH session.
    if (job.persistent === true) {
      try { Promise.resolve(job.handle?.agent?.cancel?.({ kind: 'hook', reason: 'unattended-worker' })).catch(() => {}); } catch {}
    } else if (job.handle) {
      const handle = job.handle;
      job.handle = null;
      disposeHandleBounded(handle).catch(() => {});
    }
    return Promise.reject(unattendedError(job.error));
  }, { prepend: true });
}
