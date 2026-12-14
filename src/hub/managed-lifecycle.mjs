// @ts-check
// Managed web-hub lifecycle: idle self-shutdown, single-instance fencing and
// the draining critical section for a hub the launcher cold-started.
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules. Importing @deepseek-ai/* or any npm package here would
// create duplicate module realms (symbol identity mismatches in the tool
// runtime).
//
// Why it is a separate module: ./index.mjs is the wiring, this is the policy.
// The three questions answered here — "did WE boot as the managed hub?", "is
// another managed hub already serving?", and "may this process retire now?" —
// are pure state machine over injected functions, so they can be unit-tested
// without a DSH runtime or a real network.
//
// BACKWARDS COMPATIBILITY BY CONSTRUCTION: a manually started Desktop profile
// or a manually run `dsh web` never has DSHPLUGIN_CREW_MANAGED_HUB=1, so
// `enabled` is false and every single method degrades to a no-op. Nothing here
// may ever exit, drain, or touch a discovery file on that path.

import {
  DEFAULT_DISCOVERY_FILE,
  DEFAULT_MANAGED_DISCOVERY_FILE,
  isPidAlive,
  readManagedHubDiscovery,
  removeHubDiscoveryIfOwned,
  removeManagedHubDiscoveryIfOwned,
} from '../hub-discovery.mjs';

/** The documented idle budget when neither the env nor the config names one. */
export const DEFAULT_IDLE_SHUTDOWN_SEC = 300;

/** How often the idle timer re-evaluates. Injected in tests. */
export const DEFAULT_IDLE_CHECK_INTERVAL_MS = 15_000;

/** How long `onShutdown()` may hang before the process is released anyway. */
export const DEFAULT_SHUTDOWN_GRACE_MS = 5_000;

/** Every hub exposes this path; duplicated here to stay dependency-free. */
const PING_PATH = '/_dsh/dsh-crew/ping';

/** A ping that has not answered by then is treated as unreachable. */
const PING_TIMEOUT_MS = 2_000;

/**
 * Was this process cold-started by the managed launcher?
 *
 * The prefix is `DSHPLUGIN_` on purpose: `DSH_*` is the host's own namespace and
 * must never be read or written by a plugin. Only the exact value `'1'` enables
 * the managed lifecycle, so a stale `'0'`/`''` copied around by a shell profile
 * can never turn a manual hub into a self-terminating one.
 */
export function isManagedHubEnv(env = process.env) {
  return env?.DSHPLUGIN_CREW_MANAGED_HUB === '1';
}

/**
 * Read the idle self-shutdown budget in SECONDS, or `fallback`.
 *
 * Contract: a non-negative finite INTEGER or a numeric string (`'120'`,
 * `' 120 '`) names a budget, and `0` means "never shut down for idleness".
 * Anything else — missing, blank, negative, fractional, a boolean, a non-numeric
 * string — is not a budget and returns `fallback`, so a typo can never switch
 * the timer on with a wild value or off by accident.
 */
export function readManagedIdleShutdownSec(env = process.env, fallback = DEFAULT_IDLE_SHUTDOWN_SEC) {
  const raw = env?.DSHPLUGIN_CREW_IDLE_SHUTDOWN_SEC;
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw >= 0 ? raw : fallback;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return fallback;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : fallback;
  }
  return fallback;
}

/**
 * Normalize an `idleShutdownSec` OPTION.
 *
 * Deliberately narrower than `readManagedIdleShutdownSec`: the option is the
 * already-parsed value, so only a finite non-negative number counts. Anything
 * else falls back to the documented default rather than inventing a budget.
 */
function normalizeIdleShutdownSec(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return DEFAULT_IDLE_SHUTDOWN_SEC;
  return Math.floor(value);
}

/** A positive millisecond budget, or `fallback` for anything unusable. */
function positiveMs(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return fallback;
  // `setTimeout` stores its delay in a 32-bit signed int: anything above
  // 2^31-1 ms overflows and fires IMMEDIATELY, which would shut the hub down at
  // once instead of after the configured idle time.
  return Math.min(Math.floor(value), 2_147_483_647);
}

/**
 * Default liveness probe: `GET <url>/_dsh/dsh-crew/ping` with a 2 s timeout.
 *
 * Never throws. A refused connection, a non-2xx answer, a timeout, or a body
 * that is not JSON all mean "cannot prove that hub is healthy", which is `null`.
 * `ok`/`draining` are coerced to booleans so a caller only ever branches on real
 * truthiness, and the rest of the payload rides along for diagnostics.
 */
async function defaultPingUrl(url) {
  try {
    const base = String(url ?? '').trim().replace(/\/+$/, '');
    if (base === '') return null;
    const res = await fetch(`${base}${PING_PATH}`, {
      method: 'GET',
      signal: AbortSignal.timeout(PING_TIMEOUT_MS),
    });
    if (res?.ok !== true) return null;
    const body = await res.json();
    const record = body !== null && typeof body === 'object' ? body : {};
    return { ...record, ok: Boolean(record.ok), draining: Boolean(record.draining) };
  } catch {
    return null;
  }
}

/**
 * Diagnostics seam for tests that drive `apply()`.
 *
 * `apply()` builds its own lifecycle inside a closure, so an integration test
 * that wants to assert on `activeWaiters` / trigger draining has no handle on
 * it. Production code never calls this: the hub owns its instance and only uses
 * the returned object.
 */
let lastCreatedLifecycle = null;

/** The most recently created lifecycle, or `null` (see `lastCreatedLifecycle`). */
export function getLastManagedHubLifecycle() {
  return lastCreatedLifecycle;
}

/**
 * Build the managed-hub lifecycle for one hub process.
 *
 * Everything it touches is injectable (`now`, `exitFn`, `pingUrl`,
 * `getActivityCounts`, `onShutdown`, the discovery paths, both timers) so the
 * whole state machine — including a hung shutdown — is testable without a
 * process exit, a real clock or a real network.
 *
 * State machine, all of it owner-safe:
 *
 *   idle timer  -> maybeShutdownIfIdle() -> beginShutdown()
 *   beginShutdown() is the ONLY place that: sets `draining`, deletes the
 *   discovery records, arms the grace timer, awaits `onShutdown()` and calls
 *   `exitFn(0)`. It is idempotent and its steps run in that order, because a
 *   retiring hub must stop ADVERTISING itself before it stops serving: a caller
 *   (or the launcher) that reads a discovery record after this point would be
 *   sent to a port that is about to close.
 */
export function createManagedHubLifecycle(options = {}) {
  const opts = options ?? {};
  const enabled = opts.enabled === true;
  const profile = typeof opts.profile === 'string' && opts.profile.trim() !== '' ? opts.profile.trim() : 'web';
  const idleShutdownSec = normalizeIdleShutdownSec(
    opts.idleShutdownSec === undefined ? DEFAULT_IDLE_SHUTDOWN_SEC : opts.idleShutdownSec,
  );
  const pid = Number.isInteger(opts.pid) && opts.pid > 0 ? opts.pid : process.pid;
  const discoveryFile = typeof opts.discoveryFile === 'string' && opts.discoveryFile !== ''
    ? opts.discoveryFile
    : DEFAULT_MANAGED_DISCOVERY_FILE;
  const legacyDiscoveryFile = typeof opts.legacyDiscoveryFile === 'string' && opts.legacyDiscoveryFile !== ''
    ? opts.legacyDiscoveryFile
    : DEFAULT_DISCOVERY_FILE;
  const effectivePing = typeof opts.pingUrl === 'function' ? opts.pingUrl : defaultPingUrl;
  const getActivityCounts = typeof opts.getActivityCounts === 'function'
    ? opts.getActivityCounts
    : () => ({ runningJobs: 0, activePersistentSessions: 0 });
  const onShutdown = typeof opts.onShutdown === 'function' ? opts.onShutdown : async () => {};
  const exitFn = typeof opts.exitFn === 'function' ? opts.exitFn : (code) => process.exit(code);
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const checkIntervalMs = positiveMs(opts.checkIntervalMs, DEFAULT_IDLE_CHECK_INTERVAL_MS);
  const shutdownGraceMs = positiveMs(opts.shutdownGraceMs, DEFAULT_SHUTDOWN_GRACE_MS);
  const logger = opts.logger;

  // ---- observable state ----
  let lastActivityAt = now();
  let activeWaiters = 0;
  let publishedUrl = null;
  let draining = false;

  // ---- timers / critical section ----
  let started = false;
  let idleTimer = null;
  let graceTimer = null;
  let shutdownPromise = null;
  let exitCalled = false;

  /**
   * Record that the hub just did something. The idle clock measures "no work has
   * happened", so EVERY dispatch, settlement and served request resets it.
   */
  function touchActivity() {
    lastActivityAt = now();
  }

  /** A caller is about to park on a job: the hub is not idle while it waits. */
  function enterWaiter() {
    activeWaiters += 1;
  }

  /**
   * A caller stopped waiting. When the last one leaves, the idle clock restarts
   * from now: otherwise the wait itself would look like idleness and the hub
   * could retire the instant its last watcher hung up.
   */
  function leaveWaiter() {
    activeWaiters = activeWaiters > 0 ? activeWaiters - 1 : 0;
    if (activeWaiters === 0) touchActivity();
  }

  /** Remember the URL this hub published, so removal can prove ownership. */
  function setPublishedUrl(url) {
    publishedUrl = typeof url === 'string' && url !== '' ? url : null;
  }

  function isManaged() {
    return Boolean(enabled);
  }

  function isDraining() {
    return Boolean(draining);
  }

  function getStatus() {
    return {
      managed: Boolean(enabled),
      draining: Boolean(draining),
      profile,
      idleShutdownSec,
      activeWaiters,
      lastActivityAt,
    };
  }

  // ---------- single-instance fence ----------

  /**
   * Refuse to become a SECOND managed hub.
   *
   * The launcher reuses a live hub, but two launchers (or a launcher racing a
   * manual boot) can still produce two. A duplicate must get out of the way
   * WITHOUT touching the incumbent's state: it must not write, overwrite or
   * delete any discovery file, because those records are what every client uses
   * to find the hub that is actually serving.
   *
   * "An incumbent exists" means all three of: a managed record, a PID that is
   * not ours, and a PID that is not provably dead. Only then is the recorded URL
   * pinged, and only a `ok: true, draining: false` answer counts — a hub that is
   * already draining has stopped accepting work, so the newcomer must NOT stand
   * down for it.
   *
   * @returns {Promise<{duplicate: boolean, existing?: object}>}
   */
  async function checkSingletonFence() {
    if (!enabled) return { duplicate: false };

    let entry = null;
    try {
      entry = readManagedHubDiscovery({ file: discoveryFile });
    } catch {
      entry = null;
    }
    if (!entry || entry.pid === pid) return { duplicate: false };
    // `!== false` rather than `=== true`: an inconclusive probe (EPERM, an odd
    // platform) must not be read as "dead", or two hubs would both start.
    if (isPidAlive(entry.pid) === false) return { duplicate: false };

    let info = null;
    try {
      info = await effectivePing(entry.url);
    } catch {
      info = null;
    }
    if (info?.ok === true && !info?.draining) {
      // The incumbent is healthy and still accepting work. Release whatever this
      // process already took (the caller owns the hub object and disposes it) and
      // leave the existing records exactly as they are.
      try { await onShutdown(); } catch { /* a refused duplicate must still exit */ }
      exitOnce(0);
      return { duplicate: true, existing: entry };
    }
    // Stale, dead, unreachable or draining: it is our turn to serve.
    return { duplicate: false };
  }

  // ---------- idle shutdown timer ----------

  /**
   * Arm the idle check. A no-op when the managed lifecycle is off, when `0`
   * disabled it, when it is already armed, or while draining (the critical
   * section owns the process then).
   */
  function start() {
    if (!enabled || idleShutdownSec <= 0) return;
    if (started || draining) return;
    started = true;
    idleTimer = setInterval(() => {
      try {
        maybeShutdownIfIdle();
      } catch (err) {
        logger?.warn?.(`dsh-crew: idle shutdown check failed: ${err?.message ?? err}`);
      }
    }, checkIntervalMs);
    // Never hold the process (or `node --test`) open just to watch for idleness.
    idleTimer.unref?.();
  }

  /** Cancel the idle timer (and a grace timer that has not fired yet). */
  function stop() {
    started = false;
    if (idleTimer !== null) {
      try { clearInterval(idleTimer); } catch {}
      idleTimer = null;
    }
    if (graceTimer !== null) {
      try { clearTimeout(graceTimer); } catch {}
      graceTimer = null;
    }
  }

  /**
   * Retire the hub if — and only if — nothing at all is happening.
   *
   * The three counters are ANDed on purpose. A hub with a running job, a caller
   * parked on a wait, or a live persistent session is in use: shutting down would
   * cut work the caller is entitled to receive. Only when all three are zero AND
   * the last activity is at least `idleShutdownSec` old does the critical section
   * begin.
   *
   * @returns {boolean} true when this call triggered `beginShutdown()`
   */
  function maybeShutdownIfIdle() {
    if (!enabled || draining || idleShutdownSec <= 0) return false;

    let counts = {};
    try {
      counts = getActivityCounts() ?? {};
    } catch (err) {
      // A counter that cannot answer is NOT evidence that the hub is idle.
      // Retiring on an unknown count could cut a running job, so this fails
      // CLOSED: the next tick tries again.
      logger?.warn?.(`dsh-crew: activity counter failed, keeping the hub alive: ${err?.message ?? err}`);
      return false;
    }
    // `Number(...)` rather than truthiness: a count reported as `'0'` or `-0` is
    // still "nothing running", while `NaN` must not silently read as idle.
    const runningJobs = Number(counts?.runningJobs ?? 0);
    const activePersistentSessions = Number(counts?.activePersistentSessions ?? 0);
    if (!(runningJobs === 0 && activeWaiters === 0 && activePersistentSessions === 0)) return false;

    const idleMs = now() - lastActivityAt;
    if (!(idleMs >= idleShutdownSec * 1000)) return false;

    const pending = beginShutdown();
    // The critical section is fire-and-forget from a timer; a rejection here
    // would otherwise become an unhandled rejection and take the host down.
    if (pending && typeof pending.then === 'function') pending.catch(() => {});
    return true;
  }

  // ---------- draining critical section ----------

  /** Call `exitFn(0)` at most once, whichever of the two paths gets there first. */
  function exitOnce(code) {
    if (exitCalled) return;
    exitCalled = true;
    try {
      exitFn(code);
    } catch (err) {
      logger?.warn?.(`dsh-crew: managed hub exit failed: ${err?.message ?? err}`);
    }
  }

  /**
   * Stop advertising this hub, then stop serving it.
   *
   * Idempotent: the first caller creates the promise, everyone after it gets the
   * same one, so two triggers (the idle timer and a plugin teardown) can never
   * run `onShutdown()` twice or delete a successor's discovery record.
   *
   * The ORDER is the contract, and a test pins it:
   *
   *   1. `draining = true` and the idle timer is cleared, so no second pass can
   *      start a parallel shutdown.
   *   2. Both discovery records disappear NOW — before the (possibly slow)
   *      `onShutdown()` — so no client is ever routed to a hub that has already
   *      begun to close. Removal is owner-safe: a record another PID published is
   *      left untouched.
   *   3. A single grace timer arms `exitFn(0)` in case `onShutdown()` hangs.
   *   4. `onShutdown()` runs; then the grace timer is cleared and `exitFn(0)`
   *      fires exactly once.
   *
   * @returns {Promise<void>}
   */
  function beginShutdown() {
    if (shutdownPromise !== null) return shutdownPromise;
    if (draining) return Promise.resolve();

    draining = true;
    if (idleTimer !== null) {
      try { clearInterval(idleTimer); } catch {}
      idleTimer = null;
    }

    // Step 2: stop advertising, owner-safely, BEFORE anything can block. Two
    // records exist because a managed hub may also have published the legacy one
    // in an earlier release.
    try {
      removeManagedHubDiscoveryIfOwned({ pid, url: publishedUrl, file: discoveryFile });
    } catch (err) {
      logger?.warn?.(`dsh-crew: failed to remove managed hub discovery file: ${err?.message ?? err}`);
    }
    try {
      removeHubDiscoveryIfOwned({ pid, url: publishedUrl, file: legacyDiscoveryFile });
    } catch (err) {
      logger?.warn?.(`dsh-crew: failed to remove legacy hub discovery file: ${err?.message ?? err}`);
    }

    // The promise is created in the SAME synchronous turn as the `draining`
    // flag, so a second trigger can only ever observe one or the other.
    shutdownPromise = (async () => {
      // Step 3: a hung `onShutdown()` must not keep a retiring hub alive.
      if (shutdownGraceMs > 0) {
        graceTimer = setTimeout(() => {
          graceTimer = null;
          exitOnce(0);
        }, shutdownGraceMs);
        graceTimer.unref?.();
      }

      // Step 4: give the caller its shutdown hook, then release the process.
      // `exitOnce` makes the release single-shot, so a grace timer that already
      // fired cannot produce a second exit call here.
      try {
        await onShutdown();
      } catch (err) {
        logger?.warn?.(`dsh-crew: managed hub shutdown hook failed: ${err?.message ?? err}`);
      }
      if (graceTimer !== null) {
        try { clearTimeout(graceTimer); } catch {}
        graceTimer = null;
      }
      exitOnce(0);
    })();

    return shutdownPromise;
  }

  const lifecycle = {
    profile,
    isManaged,
    isDraining,
    getStatus,
    touchActivity,
    enterWaiter,
    leaveWaiter,
    setPublishedUrl,
    checkSingletonFence,
    start,
    stop,
    maybeShutdownIfIdle,
    beginShutdown,
  };

  lastCreatedLifecycle = lifecycle;
  return lifecycle;
}
