// @ts-check
// Sharded worker-status publishing: every writer (hub process, per-session
// standalone MCP server) owns one file under ~/.config/dsh-crew/status.d/
// and readers merge all fresh shards. Kills the last-writer-wins race that a
// single shared status.json had with multiple concurrent writers.
//
// REALM RULE: this file is loaded into the profile realm, so it imports ONLY
// Node built-ins — never @deepseek-ai/* and never an npm package.

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

const CONFIG_DIR_NAME = join('.config', 'dsh-crew');

// Resolved per call, NOT at module load. The MCP server, the hub and a test
// harness may each run under a different HOME/USERPROFILE in the same process
// (node --test --test-isolation=none imports every file into one process), and
// a module-scope constant would pin the FIRST home seen — silently writing
// another workspace's shard. A getter keeps every call on the home that is
// actually in effect.
function configDir() {
  return join(homedir(), CONFIG_DIR_NAME);
}
function shardDir() {
  return join(configDir(), 'status.d');
}

export const SHARD_FRESH_MS = 30 * 60 * 1000;

/**
 * How long `publish()` coalesces writes.
 *
 * `onEvent` fires per session event, and a chatty worker emits dozens per
 * second across several concurrent jobs. Writing the whole shard synchronously
 * on each one blocks the hub's event loop — which is the very loop that has to
 * deliver the next event. So a burst of publishes collapses into ONE write a
 * quarter second later, and the caller never awaits it.
 */
export const DEFAULT_PUBLISH_DEBOUNCE_MS = 250;

/** Terminal-status values; everything else counts as live. */
const SETTLED_STATUSES = new Set(['done', 'failed', 'cancelled', 'needs_input', 'cancelled_by_user']);

/**
 * How many SETTLED history rows a shard keeps.
 *
 * The hub's in-memory `this.jobs` map stays complete (that is what `?wait=` and
 * `dsh_worker_result` read); only the SERIALIZED mirror is bounded, so a shard
 * file cannot grow into a megabyte-scale JSON.stringify on every publish.
 */
export const SHARD_HISTORY_LIMIT = 50;

/** Milliseconds a shard entry ended (or started) at, for newest-first sorting. */
function timestampOf(job) {
  const ended = Date.parse(job?.endedAt ?? '');
  if (Number.isFinite(ended)) return ended;
  const started = Date.parse(job?.startedAt ?? '');
  return Number.isFinite(started) ? started : 0;
}

/**
 * Bound one serialized shard to every live job plus the newest
 * SHARD_HISTORY_LIMIT settled ones.
 *
 * Live jobs are NEVER dropped: a `running` row is what the panel and the ghost
 * registry read. Settled rows are a history convenience, so only those are
 * capped. Order is preserved for the live rows (they are the actionable ones);
 * the retained history keeps newest-first.
 */
export function clampShardJobs(jobs, limit = SHARD_HISTORY_LIMIT) {
  if (!Array.isArray(jobs)) return [];
  const live = [];
  const settled = [];
  for (const job of jobs) {
    if (SETTLED_STATUSES.has(job?.status)) settled.push(job);
    else live.push(job);
  }
  // Nothing to trim: hand the caller's own order back untouched, so a small
  // shard keeps whatever ordering its publisher chose.
  if (settled.length <= limit) return [...jobs];
  settled.sort((a, b) => timestampOf(b) - timestampOf(a));
  return [...live, ...settled.slice(0, limit)];
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Windows rename back-off ladder: 3 retries, fixed and short. */
const RENAME_RETRY_DELAYS_MS = [20, 60, 120];

function isRenameContention(err) {
  const code = err?.code;
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES';
}

/**
 * Atomically replace `file` with `json`, tolerating Windows lock contention.
 *
 * POSIX lets `rename()` replace a file another process has open; Windows
 * refuses with EPERM/EBUSY while a reader (`readMergedStatus`) holds it open.
 * A short back-off covers the read window, and a persistent failure degrades to
 * a direct (non-atomic) write rather than leaving the shard stale forever.
 * Returns true when the shard content actually landed.
 *
 * `fsOps` is injectable so the contention ladder can be exercised without
 * provoking a real (and platform-dependent, timing-dependent) file lock.
 */
export async function writeShardAtomically(file, tmpFile, json, fsOps = {}) {
  const renameOp = fsOps.rename ?? rename;
  const writeOp = fsOps.writeFile ?? writeFile;
  const unlinkOp = fsOps.unlink ?? unlink;
  const sleepOp = fsOps.sleep ?? sleep;
  const delays = fsOps.retryDelaysMs ?? RENAME_RETRY_DELAYS_MS;

  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      await renameOp(tmpFile, file);
      return true;
    } catch (err) {
      if (!isRenameContention(err)) break;
      if (attempt === delays.length) break;
      await sleepOp(delays[attempt]);
    }
  }
  // Last resort: write the real file in place (not atomic, but the shard keeps
  // updating) and make a best effort at clearing the stray temp file.
  try {
    await writeOp(file, json);
  } catch {
    try { await unlinkOp(tmpFile); } catch {}
    return false;
  }
  try { await unlinkOp(tmpFile); } catch {}
  return true;
}

/**
 * @param {string} kind
 * @param {{ debounceMs?: number }} [options]
 */
export function createShardWriter(kind, { debounceMs } = {}) {
  const writer = `${kind}-${process.pid}`;
  // Per-writer debounce. The HUB publishes on every session event, so it wants
  // the coalescing window (`DEFAULT_PUBLISH_DEBOUNCE_MS`). The MCP/standalone
  // writer (`kind === 'mcp'`, fed by `src/jobs.mjs#publishStatus`) is a CRITICAL
  // symbol whose long-standing contract is "the shard file EXISTS and holds the
  // CURRENT state when this returns": the install/status tooling and
  // `tests/worker-permission.test.mjs` read it on the very next line, and
  // `publishStatus()` runs several times per job lifecycle with the LAST call
  // carrying the state they assert on. So that writer defaults to 0 — i.e. a
  // synchronous write on every publish. Expressing that here keeps `jobs.mjs` at
  // a literal 0 diff instead of teaching it about two publish flavours.
  const resolvedDebounce = debounceMs === undefined
    ? (kind === 'mcp' ? 0 : DEFAULT_PUBLISH_DEBOUNCE_MS)
    : Math.max(0, Number(debounceMs) || 0);
  // `.json.tmp` (NOT `.tmp.json`): readMergedStatus only consumes `.endsWith('.json')`,
  // so a temp file can never be mistaken for a shard by a concurrent reader.
  // Both paths are derived from the CURRENT home on every use (see configDir) —
  // a writer created before an environment change must not keep writing to the
  // old home.
  const filePath = () => join(shardDir(), `${writer}.json`);
  const tmpPath = () => `${filePath()}.tmp`;

  // One write at a time. `writing` marks an in-flight write; `pendingJson` holds
  // the newest payload that arrived while it ran, so a burst collapses onto the
  // LATEST state instead of writing every intermediate one.
  let debounceTimer = null;
  let pendingJson = null;
  let writing = null;
  let disposed = false;
  let lastWrite = Promise.resolve();

  const cleanup = () => {
    if (debounceTimer !== null) {
      try { clearTimeout(debounceTimer); } catch {}
      debounceTimer = null;
    }
    pendingJson = null;
    try { rmSync(filePath(), { force: true }); } catch {}
    try { rmSync(tmpPath(), { force: true }); } catch {}
  };

  const flushNow = () => {
    const json = pendingJson;
    if (json === null) return lastWrite;
    pendingJson = null;
    writing = (async () => {
      try {
        await mkdir(shardDir(), { recursive: true });
        await writeFile(tmpPath(), json);
        await writeShardAtomically(filePath(), tmpPath(), json);
      } catch {
        // A status mirror must never break the caller: the next publish retries.
      } finally {
        writing = null;
      }
    })();
    lastWrite = writing.then(() => {
      // A payload that arrived mid-write is written immediately after it, so
      // the file always converges on the latest state without another timer.
      if (pendingJson !== null && !disposed) return flushNow();
      return undefined;
    });
    return lastWrite;
  };

  process.once('exit', cleanup);
  process.once('SIGINT', () => { cleanup(); process.exit(130); });
  process.once('SIGTERM', () => { cleanup(); process.exit(143); });

  return {
    writer,
    // Live views of the paths, so a caller (and a test) sees the current home.
    get file() { return filePath(); },
    get tmpFile() { return tmpPath(); },
    /**
     * Mirror the current state into the shard file.
     *
     * With `debounceMs > 0` (the hub) this only records the payload and arms
     * one coalescing timer, so a burst of `onEvent` publishes costs ONE write
     * and never blocks the event loop that has to deliver the next event.
     *
     * With `debounceMs === 0` (the MCP/standalone writer, see createShardWriter)
     * it writes synchronously through `publishNow()`, because that caller's
     * contract is "the file holds this state when I return" — every call, not
     * just the first one. `publishNow` drops any queued async state so a
     * synchronous write always wins over an older debounced one.
     */
    publish(jobs) {
      if (disposed) return;
      if (resolvedDebounce <= 0) {
        this.publishNow(jobs);
        return;
      }
      const snapshot = clampShardJobs(jobs);
      pendingJson = JSON.stringify({ updatedAt: new Date().toISOString(), writer, jobs: snapshot });
      if (debounceTimer !== null) return; // a timer is already armed: it will carry this state
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        flushNow();
      }, resolvedDebounce);
      // Never hold the process (or `node --test`) open just to publish status.
      debounceTimer.unref?.();
    },
    /**
     * Publish by blocking the caller until the shard is on disk.
     *
     * Used directly by the synchronous (`debounceMs <= 0`) mode of `publish()`
     * above. The debounced path is the right default for a chatty caller, but
     * `src/jobs.mjs#publishStatus` has always meant "the file now exists", and
     * its callers — including the install/status tooling and the tests — read
     * it immediately afterwards. That path is a handful of calls per job
     * lifecycle, never per event, so blocking there costs nothing and keeps the
     * observable behaviour byte-for-byte what it was.
     *
     * Synchronous on purpose and deliberately NOT atomic-renamed: it mirrors the
     * original single `writeFileSync` exactly, so nothing downstream can observe
     * a changed write discipline on that path.
     */
    publishNow(jobs) {
      if (disposed) return;
      const snapshot = clampShardJobs(jobs);
      const json = JSON.stringify({ updatedAt: new Date().toISOString(), writer, jobs: snapshot });
      // Drop any queued async state: this write supersedes it.
      if (debounceTimer !== null) {
        try { clearTimeout(debounceTimer); } catch {}
        debounceTimer = null;
      }
      pendingJson = null;
      try {
        mkdirSync(shardDir(), { recursive: true });
        writeFileSync(filePath(), json);
      } catch {
        // A status mirror must never break the caller.
      }
    },
    /** Resolve once everything published so far has landed on disk. */
    async flush() {
      // Drain the debounce window first so a just-published state is included.
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      flushNow();
      // `flushNow` may chain, so follow the chain to its end.
      for (let i = 0; i < 100; i += 1) {
        const active = writing ?? lastWrite;
        await active.catch(() => {});
        if (writing === null && pendingJson === null) return;
        flushNow();
        if (writing === null && pendingJson === null) return;
      }
    },
    dispose: () => {
      disposed = true;
      cleanup();
    },
  };
}

/**
 * Whether the process that wrote a shard still exists. Writers are named
 * "<kind>-<pid>"; process.kill(pid, 0) answers existence without signalling
 * (ESRCH = gone, EPERM = exists but owned elsewhere). Returns null when the
 * writer is not a parseable "<kind>-<pid>" (e.g. the legacy status.json).
 */
export function writerProcessAlive(writer) {
  if (typeof writer !== 'string') return null;
  const m = /-(\d+)$/.exec(writer);
  if (!m) return null;
  const pid = Number(m[1]);
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try { process.kill(pid, 0); return true; }
  catch (err) {
    if (err?.code === 'ESRCH') return false;
    if (err?.code === 'EPERM') return true;
    return null;
  }
}

/**
 * Merge fresh shards (plus the legacy status.json during transition).
 *
 * @param {{ excludeWriter?: string }} [options]
 */
export function readMergedStatus({ excludeWriter } = {}) {
  const jobs = [];
  const now = Date.now();
  const consume = (raw, file) => {
    try {
      const shard = JSON.parse(raw);
      if (shard.writer === excludeWriter) return;
      if (now - +new Date(shard.updatedAt) > SHARD_FRESH_MS) {
        // A writer killed hard (SIGKILL, crash) never ran its exit cleanup, so
        // its shard file lingers and every reader re-reads it forever. Once the
        // shard is stale AND its writer is provably gone, drop the file. Unknown
        // liveness (null) is left alone — never delete on a guess.
        if (file && writerProcessAlive(shard.writer) === false) {
          try { rmSync(file, { force: true }); } catch {}
        }
        return;
      }
      // WPC10: expose the owning writer's liveness and last-write time so the
      // panel can flag running jobs whose instance died (orphans) instead of
      // showing them as running forever or dropping them silently.
      const writerAlive = writerProcessAlive(shard.writer);
      for (const job of shard.jobs ?? []) {
        jobs.push({
          ...job,
          origin: shard.writer ?? 'legacy',
          originWriterAlive: writerAlive,
          originShardUpdatedAt: typeof shard.updatedAt === 'string' ? shard.updatedAt : null,
        });
      }
    } catch {}
  };
  try {
    for (const f of readdirSync(shardDir())) {
      // `.endsWith('.json')` is what keeps `${writer}.json.tmp` invisible here.
      if (f.endsWith('.json')) {
        const p = join(shardDir(), f);
        try { consume(readFileSync(p, 'utf8'), p); } catch {}
      }
    }
  } catch {}
  try { consume(readFileSync(join(configDir(), 'status.json'), 'utf8')); } catch {}
  return jobs;
}
