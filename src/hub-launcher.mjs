// @ts-check
// Managed web-hub launcher: cold-starts a `dsh --profile <profile> --no-open --port 0` child
// when no live hub is reachable, and hands back its discovered endpoint.
//
// Everything here is best-effort and side-effect-bounded:
//
//  - Reuse beats spawning. A live discovery record that also answers the ping
//    endpoint short-circuits the whole boot path.
//  - Exactly one boot at a time, both inside this process (a module-level
//    single-flight map) and across processes (the file boot lock from
//    hub-discovery). Losers of the cross-process race wait for the winner's
//    discovery record instead of spawning a second hub.
//  - The child is detached with its stdio pointed at a log file, so the hub
//    outlives the caller and a boot failure is diagnosable from the log tail.
//
// Realm discipline: node:* builtins and sibling relative modules only. Nothing
// here may import @deepseek-ai/* or any third-party package.

import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, truncateSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { resolveDshHome } from './plugin-env.mjs';
import { prepareSpawnSpec } from './win-spawn.mjs';
import {
  DEFAULT_HUB_BOOT_LOCK_FILE,
  DEFAULT_MANAGED_DISCOVERY_FILE,
  DEFAULT_MANAGED_HUB_LOG_FILE,
  acquireBootLock,
  isPidAlive,
  normalizeLoopbackHubUrl,
  readManagedHubDiscovery,
} from './hub-discovery.mjs';

/** How often the boot path re-polls discovery / re-tries the boot lock. */
const POLL_MS = 120;

/** Ping endpoint every hub exposes; duplicated here to stay dependency-free. */
const PING_PATH = '/_dsh/dsh-crew/ping';

/** In-process single-flight: one boot Promise per (lock file, profile) pair. */
const inFlightBoots = new Map();

/** Log files above this size are truncated before a new boot writes to them. */
const MAX_LOG_BYTES = 256 * 1024;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Scrub secrets from log tail text before it is returned or embedded in an
 * error. Only the secret value is replaced; parameter and header names stay
 * readable for diagnostics.
 *
 * @param {unknown} text
 * @returns {string}
 */
export function redactLogText(text) {
  if (typeof text !== 'string' || text === '') return '';
  return text
    .replace(/([?&](?:token|access_token|api_key|key|secret|auth)=)[^\s"'<>`&]+/gi, '$1<redacted>')
    .replace(/(\bAuthorization\s*:\s*Bearer\s+)[^\s"'<>`]+/gi, '$1<redacted>');
}

/**
 * Read the last `maxBytes` of `logFile` as UTF-8, for boot-failure diagnostics.
 * Missing, empty, or unreadable files (and a non-positive `maxBytes`) yield ''.
 * Any secret in the returned tail is redacted.
 *
 * @param {string} [logFile]
 * @param {number} [maxBytes]
 * @returns {string}
 */
export function readLogTail(logFile = DEFAULT_MANAGED_HUB_LOG_FILE, maxBytes = 2048) {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return '';
  const limit = Math.floor(maxBytes);
  try {
    if (!existsSync(logFile)) return '';
    const size = statSync(logFile).size;
    if (!Number.isFinite(size) || size <= 0) return '';
    const readLen = Math.min(limit, size);
    const start = size - readLen;
    const fd = openSync(logFile, 'r');
    try {
      const buffer = Buffer.alloc(readLen);
      const bytesRead = readSync(fd, buffer, 0, readLen, start);
      if (!bytesRead) return '';
      return redactLogText(buffer.subarray(0, bytesRead).toString('utf8'));
    } finally {
      try { closeSync(fd); } catch {}
    }
  } catch {
    return '';
  }
}

/**
 * Extract the loopback hub origin from a managed hub's stdout/log text.
 *
 * `dsh web` prints its listen URL as `dsh web: http://127.0.0.1:<port>/?token=...`
 * (possibly wrapped in ANSI colour codes and surrounded by other log lines).
 * The token belongs to the printed URL only and must never be carried into a
 * discovery record or a ping request, so the answer is the bare normalized
 * origin. Prefer a `dsh web:` line; otherwise fall back to any http(s) URL.
 * The last valid candidate wins; invalid or non-loopback candidates yield null.
 *
 * @param {string} output
 * @returns {string|null} clean origin (`http://127.0.0.1:<port>`, `[::1]`, or `localhost`)
 */
export function extractHubUrlFromStdout(output) {
  if (typeof output !== 'string' || output === '') return null;
  // ANSI colour sequences split `dsh web:` and its URL into unparseable pieces.
  const plain = output.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  const candidates = [];
  for (const line of plain.split(/\r?\n/)) {
    const onDshWebLine = line.includes('dsh web:');
    for (const match of line.matchAll(/https?:\/\/[^\s"'<>`]+/gi)) {
      const origin = normalizeLoopbackHubUrl(match[0]);
      if (origin !== null) candidates.push({ origin, dshWeb: onDshWebLine });
    }
  }
  if (candidates.length === 0) return null;
  const preferred = candidates.filter((c) => c.dshWeb);
  const list = preferred.length > 0 ? preferred : candidates;
  return list.at(-1).origin;
}

/**
 * Default liveness probe: GET `<url>/_dsh/dsh-crew/ping` (2s timeout).
 * Never throws; any network, status, or parse failure returns `null`.
 */
async function defaultPingUrl(url) {
  try {
    // Normalize to the bare origin FIRST: a URL carrying `/?token=...` would
    // otherwise leak the token into the ping request path.
    const base = normalizeLoopbackHubUrl(url);
    if (!base) return null;
    const res = await fetch(`${base}${PING_PATH}`, {
      method: 'GET',
      signal: AbortSignal.timeout(2000),
    });
    if (!res?.ok) return null;
    const body = await res.json();
    if (body?.ok !== true) return null;
    return {
      ok: true,
      draining: Boolean(body?.draining),
      managed: Boolean(body?.managed),
      kind: body?.kind,
      profile: body?.profile,
    };
  } catch {
    return null;
  }
}

/**
 * Default status probe for the dynamic early-stop check: GET the ping endpoint
 * on a normalized loopback origin and return the HTTP status. Never throws;
 * network, normalization, or timeout failures return `null`.
 */
async function defaultProbePingStatus(origin, timeoutMs = 2000) {
  try {
    // Same normalization as defaultPingUrl: never carry `?token=...` into the
    // request path.
    const base = normalizeLoopbackHubUrl(origin);
    if (!base) return null;
    const res = await fetch(`${base}${PING_PATH}`, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.status;
  } catch {
    return null;
  }
}

/**
 * Terminate a spawned child that was never handed off, so a failed boot does
 * not leak an orphaned hub process. Never signals our own process.
 */
function defaultTerminateChild(child) {
  const pid = child?.pid;
  if (pid === process.pid) return;
  if (!Number.isInteger(pid) || pid <= 0) {
    try { child?.kill?.(); } catch {}
    return;
  }
  if (process.platform === 'win32') {
    let res = null;
    try {
      res = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } catch {
      res = null;
    }
    if (!res || res.error || res.status !== 0) {
      try { child?.kill?.(); } catch {}
    }
    return;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try { child?.kill?.('SIGTERM'); } catch {}
  }
}

/**
 * True for JSON-style plain objects (non-null, object, not an array).
 * @param {any} value
 * @returns {value is Record<string, any>}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** True when a profile package.json declares `dsh-crew-x` anywhere we honor. */
function profileIncludesCrewBundle(pkg) {
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    const deps = pkg[field];
    if (isPlainObject(deps) && Object.prototype.hasOwnProperty.call(deps, 'dsh-crew-x')) return true;
  }
  for (const field of ['bundleDependencies', 'bundledDependencies']) {
    const bundled = pkg[field];
    if (Array.isArray(bundled) && bundled.includes('dsh-crew-x')) return true;
    if (isPlainObject(bundled) && Object.prototype.hasOwnProperty.call(bundled, 'dsh-crew-x')) return true;
  }
  const dsh = pkg.dsh;
  const bundles = isPlainObject(dsh) && isPlainObject(dsh.profile) ? dsh.profile.bundles : undefined;
  if (bundles === undefined || bundles === null) return false;
  if (typeof bundles === 'string') {
    return bundles === 'dsh-crew-x' || bundles.startsWith('dsh-crew-x@');
  }
  if (Array.isArray(bundles)) {
    return bundles.some((item) => {
      if (typeof item === 'string') return item === 'dsh-crew-x' || item.startsWith('dsh-crew-x@');
      if (isPlainObject(item)) {
        return item.name === 'dsh-crew-x'
          || item.id === 'dsh-crew-x'
          || item.spec === 'dsh-crew-x'
          || item.package === 'dsh-crew-x';
      }
      return false;
    });
  }
  if (isPlainObject(bundles)) return Object.prototype.hasOwnProperty.call(bundles, 'dsh-crew-x');
  // Unrecognized non-null `dsh.profile.bundles` shape: avoid false-positive static
  // rejection and let the dynamic boot path decide.
  return true;
}

/**
 * Read a profile package.json as a plain object. Missing, unreadable, invalid
 * JSON, or non-plain-object files yield `null` (the caller then lets the
 * dynamic boot path decide instead of failing statically).
 */
function readProfilePackage(pkgPath) {
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8'));
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Append the managed-hub log tail to a failure message (no trailing newline). */
function withLogTail(message, logFile) {
  const tail = readLogTail(logFile);
  return tail.trim() === '' ? message : `${message}\n${tail}`.trim();
}

/**
 * Shape a healthy-hub result. `reused` says whether we spawned it.
 *
 * @param {any} entry
 * @param {any} info
 * @param {string} profile
 * @param {boolean} reused
 * @returns {{url: string, pid: number|null, kind: string, profile: string, managed: true, reused: boolean}}
 */
function hubResult(entry, info, profile, reused) {
  return {
    url: normalizeLoopbackHubUrl(entry?.url) ?? entry.url,
    pid: entry.pid,
    kind: info.kind ?? entry.kind ?? 'web-managed',
    profile: info.profile ?? entry.profile ?? profile,
    managed: true,
    reused,
  };
}

/**
 * True when a discovery `entry` still belongs to the hub we are waiting for.
 * When the child PID is known the record must match it (or the child must still
 * be presumed alive), so a stale record from a previous hub cannot be mistaken
 * for the one we just started.
 */
function entryMatchesBoot(entry, child, exitInfo) {
  if (!entry) return false;
  // A child that already exited cleanly may have handed off/re-exec'd; trust
  // the recorded PID then.
  if (exitInfo !== null && exitInfo.code === 0) return isPidAlive(entry.pid) !== false;
  const childPid = Number.isInteger(child?.pid) && child.pid > 0 ? child.pid : null;
  if (childPid !== null) {
    return entry.pid === childPid || (exitInfo === null && isPidAlive(entry.pid) === true);
  }
  return isPidAlive(entry.pid) !== false;
}

/**
 * Ensure a managed web hub is running for `profile`, reusing a live one when
 * possible and cold-starting it otherwise.
 *
 * @param {object} [options]
 * @param {string} [options.profile]              DSH profile to boot (`dsh --profile <name> --no-open --port 0`)
 * @param {number} [options.bootTimeoutSec]       Overall boot deadline
 * @param {number} [options.idleShutdownSec]      Idle self-shutdown hint for the child
 * @param {string} [options.dshBin]               dsh executable name/path
 * @param {Record<string, string | undefined>} [options.env]                  Base environment for the child
 * @param {string} [options.discoveryFile]        Managed discovery record path
 * @param {string} [options.lockFile]             Cross-process boot lock path
 * @param {string} [options.logFile]              Child stdio log path
 * @param {(url: string) => Promise<object|null>} [options.pingUrl]
 * @param {(origin: string) => Promise<number | { status?: number } | null>} [options.probePingStatus]
 * @param {(child: any) => (void | Promise<void>)} [options.terminateChild]
 * @param {string} [options.dshHome]
 * @param {Function} [options.spawnImpl]
 * @param {() => number} [options.now]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @returns {Promise<{url: string, pid: number|null, kind: string, profile: string, managed: true, reused: boolean}>}
 */
export function ensureManagedWebHub(options = {}) {
  const {
    profile = 'web',
    bootTimeoutSec = 60,
    idleShutdownSec = 300,
    dshBin = 'dsh',
    env = process.env,
    discoveryFile = DEFAULT_MANAGED_DISCOVERY_FILE,
    lockFile = DEFAULT_HUB_BOOT_LOCK_FILE,
    logFile = DEFAULT_MANAGED_HUB_LOG_FILE,
    pingUrl,
    probePingStatus,
    terminateChild,
    dshHome,
    spawnImpl = spawn,
    now = Date.now,
    sleep,
  } = options;

  const effectivePing = typeof pingUrl === 'function' ? pingUrl : defaultPingUrl;
  const effectiveTerminateChild = typeof terminateChild === 'function' ? terminateChild : defaultTerminateChild;
  const effectiveDshHome = typeof dshHome === 'string' && dshHome.trim() !== ''
    ? dshHome.trim()
    : resolveDshHome({ env });
  const effectiveSleep = typeof sleep === 'function' ? sleep : defaultSleep;

  // Step 1: in-process single-flight. Concurrent callers share one boot.
  const flightKey = `${lockFile}\0${profile}`;
  const existingFlight = inFlightBoots.get(flightKey);
  if (existingFlight) return existingFlight;

  const flight = (async () => {
    /** Read + ping the managed record; resolves to the entry/info pair. */
    const probeManaged = async () => {
      const entry = readManagedHubDiscovery({ file: discoveryFile });
      if (!entry) return { entry: null, info: null };
      if (isPidAlive(entry.pid) === false) return { entry, info: null };
      const info = await effectivePing(entry.url);
      return { entry, info };
    };

    const reusable = ({ entry, info }) => Boolean(entry && info && info.ok && !info.draining);

    // Step 2: fast reuse check, before touching the boot lock.
    const fast = await probeManaged();
    if (reusable(fast)) return hubResult(fast.entry, fast.info, profile, true);

    // Step 3: cross-process boot lock, waiting out a live holder.
    const deadlineMs = now() + bootTimeoutSec * 1000;
    let lock = null;
    for (;;) {
      lock = acquireBootLock({ file: lockFile, staleMs: 30_000, now });
      if (lock.acquired) break;

      const peer = await probeManaged();
      if (reusable(peer)) return hubResult(peer.entry, peer.info, profile, true);

      if (now() >= deadlineMs) {
        throw new Error(withLogTail(`Timed out waiting for managed web hub boot lock (${bootTimeoutSec}s)`, logFile));
      }
      await effectiveSleep(POLL_MS);
    }

    let child = null;
    let handedOff = false;
    let logFd = null;
    /** @type {any} */
    let spawnError = null;
    /** @type {{ code: number | null, signal: string | null } | null} */
    let exitInfo = null;
    const onError = (err) => { spawnError = spawnError ?? err; };
    const onExit = (code, signal) => { exitInfo = exitInfo ?? { code, signal }; };

    try {
      // Step 4: double-check under the lock — a peer may have finished between
      // our step-2 probe and our lock acquisition.
      const doubleCheck = await probeManaged();
      if (reusable(doubleCheck)) return hubResult(doubleCheck.entry, doubleCheck.info, profile, true);

      // Step 4b: gentle static precheck. Only when the target profile's
      // package.json is readable and clearly declares its dependencies/bundles
      // without dsh-crew-x do we fail fast before creating logs or spawning.
      const pkgPath = join(effectiveDshHome, 'profiles', String(profile), 'package.json');
      const profilePkg = readProfilePackage(pkgPath);
      if (profilePkg !== null && !profileIncludesCrewBundle(profilePkg)) {
        throw new Error(`Managed web hub profile "${profile}" (${pkgPath}) does not include dsh-crew-x`);
      }

      // Step 5: prepare the log file and the child environment.
      mkdirSync(dirname(logFile), { recursive: true, mode: 0o700 });
      try {
        if (existsSync(logFile) && statSync(logFile).size > MAX_LOG_BYTES) truncateSync(logFile, 0);
      } catch {}
      logFd = openSync(logFile, 'a', 0o600);

      // Every variable this launcher adds is DSHPLUGIN_-prefixed: the host's
      // DSH_* namespace is reserved and must never be touched here.
      const childEnv = {
        ...env,
        DSHPLUGIN_CREW_MANAGED_HUB: '1',
        DSHPLUGIN_CREW_HUB_PROFILE: String(profile),
        DSHPLUGIN_CREW_IDLE_SHUTDOWN_SEC: String(idleShutdownSec),
      };

      // Step 6: spawn detached (no shell, no console window) behind the log fd.
      const spec = prepareSpawnSpec(
        dshBin || 'dsh',
        ['--profile', String(profile), '--no-open', '--port', '0'],
        { detached: true, windowsHide: true, stdio: ['ignore', logFd, logFd], env: childEnv },
        { env },
      );
      try {
        child = spawnImpl(spec.command, spec.args, spec.options);
        child?.unref?.();
      } catch (err) {
        throw new Error(
          withLogTail(`Failed to spawn managed web hub: ${err?.message ?? err}`, logFile),
          { cause: err },
        );
      } finally {
        try { closeSync(logFd); } catch {}
        logFd = null;
      }

      // Step 7: wait for readiness, an early failure, or the deadline.
      if (typeof child?.on === 'function') {
        child.on('error', onError);
        child.on('exit', onExit);
      }

      for (;;) {
        if (spawnError) {
          throw new Error(
            withLogTail(`Failed to spawn managed web hub: ${spawnError.message ?? spawnError}`, logFile),
          );
        }
        if (exitInfo !== null && (exitInfo.code !== 0 || exitInfo.signal != null)) {
          const how = exitInfo.signal != null
            ? `signal ${exitInfo.signal}`
            : `exit code ${exitInfo.code}`;
          throw new Error(withLogTail(`Managed web hub exited before becoming ready (${how})`, logFile));
        }

        const entry = readManagedHubDiscovery({ file: discoveryFile });
        if (entry) {
          if (entryMatchesBoot(entry, child, exitInfo)) {
            const info = await effectivePing(entry.url);
            if (info && info.ok && !info.draining) {
              handedOff = true;
              return hubResult(entry, info, profile, false);
            }
          }
          if (exitInfo !== null && exitInfo.code === 0) {
            throw new Error(withLogTail('Managed web hub exited with code 0 before becoming ready', logFile));
          }
        } else if (exitInfo !== null && exitInfo.code === 0) {
          throw new Error(withLogTail('Managed web hub exited with code 0 before becoming ready', logFile));
        }

        // Step 7b: dynamic early stop. A hub that is already listening but
        // answers 404 on the ping endpoint cannot serve this plugin, so stop
        // waiting (and let `finally` terminate the child) immediately.
        const logOrigin = extractHubUrlFromStdout(readLogTail(logFile));
        if (logOrigin) {
          let notFound = false;
          if (typeof probePingStatus === 'function') {
            const probed = await probePingStatus(logOrigin);
            const status = isPlainObject(probed) ? probed.status : probed;
            notFound = status === 404;
          } else if (typeof pingUrl !== 'function') {
            const probeTimeoutMs = Math.min(2000, Math.max(250, deadlineMs - now()));
            notFound = (await defaultProbePingStatus(logOrigin, probeTimeoutMs)) === 404;
          } else {
            const info = await effectivePing(logOrigin);
            notFound = isPlainObject(info) && info.status === 404;
          }
          if (notFound) {
            throw new Error(
              withLogTail(
                `Managed web hub at ${logOrigin} returned HTTP 404 on ${PING_PATH}; profile "${profile}" does not appear to include dsh-crew-x`,
                logFile,
              ),
            );
          }
        }

        if (now() >= deadlineMs) {
          throw new Error(
            withLogTail(`Timed out after ${bootTimeoutSec}s waiting for the managed web hub to become ready`, logFile),
          );
        }
        await effectiveSleep(POLL_MS);
      }
    } finally {
      // Step 8: always drop the boot lock, even on a failed boot.
      if (typeof child?.removeListener === 'function') {
        try { child.removeListener('error', onError); } catch {}
        try { child.removeListener('exit', onExit); } catch {}
      }
      if (logFd !== null) {
        try { closeSync(logFd); } catch {}
      }
      if (child && !handedOff && exitInfo === null) {
        try { await effectiveTerminateChild(child); } catch {}
      }
      try { lock?.release?.(); } catch {}
    }
  })().finally(() => {
    // Comparing identity keeps a slow flight from deleting a newer one's slot.
    if (inFlightBoots.get(flightKey) === flight) inFlightBoots.delete(flightKey);
  });

  inFlightBoots.set(flightKey, flight);
  return flight;
}
