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
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, statSync, truncateSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { HUB_PROFILE_ERROR, isValidHubProfile } from './config-store.mjs';
import { resolveDshHome } from './plugin-env.mjs';
import { prepareSpawnSpec } from './win-spawn.mjs';
import {
  defaultHubBootLockFile,
  defaultManagedDiscoveryFile,
  defaultManagedHubLogFile,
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
const SCAN_OVERLAP_BYTES = 256;
const REDACT_LOOKBACK_BYTES = 4096;

export const AUTH_REJECT_GRACE_MS = 2000;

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
    .replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s"'<>`/@]+:)[^\s"'<>`/@]+@/gi, '$1<redacted>@')
    .replace(/([?&](?:token|access_token|api_key|key|secret|auth)=)[^\s"'<>`&]+/gi, '$1<redacted>')
    .replace(/(\bAuthorization\s*:\s*Bearer\s+)[^\s"'<>`]+/gi, '$1<redacted>')
    .replace(/(\bBearer\s+)[^\s"'<>`]+/gi, '$1<redacted>');
}

/**
 * @param {string} logFile
 * @param {number} size
 * @returns {{ dev: number, ino: number, head: Buffer, tailOffset: number, tail: Buffer | null } | null}
 */
function captureLogAnchor(logFile, size) {
  let fd = null;
  try {
    fd = openSync(logFile, 'r');
    const st = fstatSync(fd);
    const actualSize = Math.min(st.size, Math.max(0, size));
    const headLen = Math.min(SCAN_OVERLAP_BYTES, actualSize);
    const head = Buffer.alloc(headLen);
    const headRead = headLen > 0 ? readSync(fd, head, 0, headLen, 0) : 0;
    let tailOffset = 0;
    /** @type {Buffer | null} */
    let tail = null;
    if (actualSize > SCAN_OVERLAP_BYTES) {
      tailOffset = actualSize - SCAN_OVERLAP_BYTES;
      const tailBuf = Buffer.alloc(SCAN_OVERLAP_BYTES);
      const tailRead = readSync(fd, tailBuf, 0, SCAN_OVERLAP_BYTES, tailOffset);
      tail = tailBuf.subarray(0, tailRead);
    }
    return {
      dev: Number(st.dev ?? 0),
      ino: Number(st.ino ?? 0),
      head: head.subarray(0, headRead),
      tailOffset,
      tail,
    };
  } catch {
    return null;
  } finally {
    if (fd !== null) try { closeSync(fd); } catch {}
  }
}

/**
 * @param {string} logFile
 * @param {{ dev: number, ino: number, head: Buffer, tailOffset: number, tail: Buffer | null } | null} anchor
 * @returns {boolean}
 */
function logAnchorMatches(logFile, anchor) {
  if (!anchor) return true;
  let fd = null;
  try {
    fd = openSync(logFile, 'r');
    const st = fstatSync(fd);
    if (anchor.ino !== 0 && Number(st.ino ?? 0) !== 0) {
      if (Number(st.ino) !== anchor.ino || Number(st.dev ?? 0) !== anchor.dev) return false;
    }
    if (anchor.head.length > 0) {
      if (st.size < anchor.head.length) return false;
      const buf = Buffer.alloc(anchor.head.length);
      const n = readSync(fd, buf, 0, anchor.head.length, 0);
      if (n !== anchor.head.length || !buf.equals(anchor.head)) return false;
    }
    if (anchor.tail !== null && anchor.tail.length > 0) {
      if (st.size < anchor.tailOffset + anchor.tail.length) return false;
      const buf = Buffer.alloc(anchor.tail.length);
      const n = readSync(fd, buf, 0, anchor.tail.length, anchor.tailOffset);
      if (n !== anchor.tail.length || !buf.equals(anchor.tail)) return false;
    }
    return true;
  } catch {
    return true;
  } finally {
    if (fd !== null) try { closeSync(fd); } catch {}
  }
}

/**
 * @param {string} logFile
 * @param {number} start
 * @param {number} maxBytes
 * @param {boolean} [fromEnd]
 * @returns {{ text: string, bytes: Buffer, size: number, bytesRead: number } | null}
 */
function readLogSlice(logFile, start, maxBytes, fromEnd = false) {
  let fd = null;
  try {
    fd = openSync(logFile, 'r');
    const size = fstatSync(fd).size;
    if (!Number.isFinite(size) || size <= 0) return { text: '', bytes: Buffer.alloc(0), size: 0, bytesRead: 0 };
    const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : 0;
    const floor = fromEnd ? (start > 0 && size >= start ? Math.floor(start) : 0) : Math.max(0, Math.floor(start));
    const pos = fromEnd ? Math.max(floor, size - limit) : floor;
    const readLen = Math.min(limit, Math.max(0, size - pos));
    if (readLen <= 0) return { text: '', bytes: Buffer.alloc(0), size, bytesRead: 0 };
    const buffer = Buffer.alloc(readLen);
    const bytesRead = readSync(fd, buffer, 0, readLen, pos);
    const bytes = bytesRead > 0 ? buffer.subarray(0, bytesRead) : Buffer.alloc(0);
    return { text: bytesRead > 0 ? bytes.toString('utf8') : '', bytes, size, bytesRead };
  } catch {
    return null;
  } finally {
    if (fd !== null) try { closeSync(fd); } catch {}
  }
}

function readLogTailSince(logFile, minOffset = 0, maxBytes = 2048) {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return '';
  const limit = Math.floor(maxBytes);
  let fd = null;
  try {
    fd = openSync(logFile, 'r');
    const size = fstatSync(fd).size;
    if (!Number.isFinite(size) || size <= 0) return '';
    const floor = minOffset > 0 && size >= minOffset ? Math.floor(minOffset) : 0;
    const tailStart = Math.max(floor, size - limit);
    // When tail slicing would start mid-file, expand backward to the previous
    // newline (bounded by REDACT_LOOKBACK_BYTES) so redactLogText sees complete
    // `?token=<secret>`, `Bearer <secret>`, and `scheme://user:pass@host` spans
    // instead of leaking a truncated suffix like `oken=SUPERSECRET`.
    let scanStart = tailStart;
    if (tailStart > floor) {
      const lookbackStart = Math.max(floor, tailStart - REDACT_LOOKBACK_BYTES);
      const lookbackLen = tailStart - lookbackStart;
      if (lookbackLen > 0) {
        const prefixBuf = Buffer.alloc(lookbackLen);
        const prefixRead = readSync(fd, prefixBuf, 0, lookbackLen, lookbackStart);
        const prevNl = prefixBuf.subarray(0, prefixRead).lastIndexOf(0x0a);
        scanStart = prevNl >= 0 ? lookbackStart + prevNl + 1 : lookbackStart;
      }
    }
    const readLen = size - scanStart;
    if (readLen <= 0) return '';
    const buf = Buffer.alloc(readLen);
    const bytesRead = readSync(fd, buf, 0, readLen, scanStart);
    if (bytesRead <= 0) return '';
    const raw = buf.subarray(0, bytesRead).toString('utf8');
    const redacted = redactLogText(raw);
    if (redacted.length <= limit) return redacted;
    // Slice back down to at most `limit` chars without leaving a partial
    // unredacted secret prefix: prefer starting after the first newline inside
    // the trailing window; otherwise take the safe redacted suffix.
    const cut = redacted.length - limit;
    const nextNl = redacted.indexOf('\n', cut);
    if (nextNl >= 0 && nextNl + 1 < redacted.length) {
      return redacted.slice(nextNl + 1);
    }
    return redacted.slice(cut);
  } catch {
    return '';
  } finally {
    if (fd !== null) try { closeSync(fd); } catch {}
  }
}

/**
 * Read the last `maxBytes` of `logFile` as UTF-8, for boot-failure diagnostics.
 * Missing, empty, or unreadable files (and a non-positive `maxBytes`) yield ''.
 * Any secret in the returned tail is redacted without splitting tokens mid-key.
 *
 * @param {string} [logFile]
 * @param {number} [maxBytes]
 * @returns {string}
 */
export function readLogTail(logFile = defaultManagedHubLogFile(), maxBytes = 2048) {
  return readLogTailSince(logFile, 0, maxBytes);
}

function extractLogOrigin(output) {
  if (typeof output !== 'string' || output === '') return null;
  // ANSI colour sequences split `dsh web:` and its URL into unparseable pieces.
  const plain = output.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  /** @type {Array<{ origin: string, fromDshWebLine: boolean }>} */
  const candidates = [];
  for (const line of plain.split(/\r?\n/)) {
    const fromDshWebLine = line.includes('dsh web:');
    for (const match of line.matchAll(/https?:\/\/[^\s"'<>`]+/gi)) {
      const origin = normalizeLoopbackHubUrl(match[0]);
      if (origin !== null) candidates.push({ origin, fromDshWebLine });
    }
  }
  const preferred = candidates.filter((c) => c.fromDshWebLine);
  const list = preferred.length > 0 ? preferred : candidates;
  return list.at(-1) ?? null;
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
  return extractLogOrigin(output)?.origin ?? null;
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

const VERSION_MISMATCH_RE = /version-mismatch/i;
// Keep the diagnostic free of literal `@deepseek-ai/*` package specifiers so
// the bundled `lib/server.mjs` passes the host-runtime-free smoke gate.
const VERSION_MISMATCH_HINT = 'Diagnosis: local DSH data storage appears to have been upgraded by a newer DSH Desktop version while the global `dsh` CLI is too old (version-mismatch). Upgrade the global `dsh` CLI to match your DSH Desktop version (or install the `next` channel CLI) and retry.';

/** Append the managed-hub log tail to a failure message (no trailing newline). */
function withLogTail(message, logFile, minOffset = 0, { diagnose = true } = {}) {
  const currentTail = minOffset > 0 ? readLogTailSince(logFile, minOffset) : '';
  const tail = currentTail.trim() !== '' ? currentTail : readLogTail(logFile);
  if (tail.trim() === '') return message;
  const combined = `${message}\n${tail}`.trim();
  const diagnosticTail = minOffset > 0 ? currentTail : tail;
  return diagnose && VERSION_MISMATCH_RE.test(diagnosticTail)
    ? `${combined}\n${VERSION_MISMATCH_HINT}`
    : combined;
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
function entryMatchesBoot(entry, child, exitInfo, bootStartedAtMs = null, expectedProfile = undefined) {
  if (!entry) return false;
  if (expectedProfile !== undefined && entry.profile !== undefined && entry.profile !== expectedProfile) {
    return false;
  }
  const childPid = Number.isInteger(child?.pid) && child.pid > 0 ? child.pid : null;
  const pidMatchesChild = childPid !== null && entry.pid === childPid;
  // Require pre-boot stale entries to be rejected so a slow legacy hub cannot
  // satisfy readiness and orphan the newly spawned child (M-18).
  if (!pidMatchesChild && Number.isFinite(bootStartedAtMs)) {
    const updatedMs = typeof entry.updatedAt === 'string' ? Date.parse(entry.updatedAt) : Number.NaN;
    if (!Number.isFinite(updatedMs) || updatedMs < bootStartedAtMs - 1000) return false;
  }
  // A child that already exited cleanly may have handed off/re-exec'd; trust
  // the recorded PID then (subject to the updatedAt check above).
  if (exitInfo !== null && exitInfo.code === 0) return isPidAlive(entry.pid) !== false;
  if (childPid !== null) {
    return pidMatchesChild || (exitInfo === null && isPidAlive(entry.pid) === true);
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
    discoveryFile = defaultManagedDiscoveryFile(),
    lockFile = defaultHubBootLockFile(),
    logFile = defaultManagedHubLogFile(),
    pingUrl,
    probePingStatus,
    terminateChild,
    dshHome,
    spawnImpl = spawn,
    now = Date.now,
    sleep,
  } = options;

  if (!isValidHubProfile(profile)) {
    return Promise.reject(
      new Error(`Invalid managed web hub profile ${JSON.stringify(profile)}: ${HUB_PROFILE_ERROR}`),
    );
  }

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

    const reusable = ({ entry, info }) => {
      if (!entry || !info || !info.ok || info.draining) return false;
      const advertisedProfile = info.profile ?? entry.profile;
      if (advertisedProfile !== undefined && advertisedProfile !== profile) return false;
      return true;
    };

    // Step 2: fast reuse check, before touching the boot lock.
    const fast = await probeManaged();
    if (reusable(fast)) return hubResult(fast.entry, fast.info, profile, true);

    // Step 3: cross-process boot lock, waiting out a live holder.
    // Keep boot-lock staleMs strictly longer than bootTimeoutSec (min 135s)
    // so slow cold starts never split-brain into two managed Hubs (M-17).
    const bootLockStaleMs = Math.max(bootTimeoutSec * 1000 + 15_000, 135_000);
    const deadlineMs = now() + bootTimeoutSec * 1000;
    let lock = null;
    for (;;) {
      lock = acquireBootLock({ file: lockFile, staleMs: bootLockStaleMs, now });
      if (lock.acquired) break;

      const peer = await probeManaged();
      if (reusable(peer)) return hubResult(peer.entry, peer.info, profile, true);

      if (now() >= deadlineMs) {
        throw new Error(
          withLogTail(`Timed out waiting for managed web hub boot lock (${bootTimeoutSec}s)`, logFile, 0, { diagnose: false }),
        );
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
      let logStartOffset = fstatSync(logFd).size;
      let logAnchor = logStartOffset > 0 ? captureLogAnchor(logFile, logStartOffset) : null;

      // Every variable this launcher adds is DSHPLUGIN_-prefixed: the host's
      // DSH_* namespace is reserved and must never be touched here.
      const childEnv = {
        ...env,
        DSHPLUGIN_CREW_MANAGED_HUB: '1',
        DSHPLUGIN_CREW_HUB_PROFILE: String(profile),
        DSHPLUGIN_CREW_IDLE_SHUTDOWN_SEC: String(idleShutdownSec),
      };

      // Step 6: spawn detached (no shell, no console window) behind the log fd.
      const bootStartedAtMs = now();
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
          withLogTail(`Failed to spawn managed web hub: ${err?.message ?? err}`, logFile, logStartOffset),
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

      let logCursor = logStartOffset;
      /** @type {{ origin: string, fromDshWebLine: boolean } | null} */
      let latchedOrigin = null;
      /** @type {{ origin: string, streak: number, sinceMs: number } | null} */
      let authReject = null;

      for (;;) {
        if (spawnError) {
          throw new Error(
            withLogTail(`Failed to spawn managed web hub: ${spawnError.message ?? spawnError}`, logFile, logStartOffset),
          );
        }
        if (exitInfo !== null && (exitInfo.code !== 0 || exitInfo.signal != null)) {
          const how = exitInfo.signal != null
            ? `signal ${exitInfo.signal}`
            : `exit code ${exitInfo.code}`;
          throw new Error(withLogTail(`Managed web hub exited before becoming ready (${how})`, logFile, logStartOffset));
        }

        const entry = readManagedHubDiscovery({ file: discoveryFile });
        if (entry) {
          if (entryMatchesBoot(entry, child, exitInfo, bootStartedAtMs, profile)) {
            const info = await effectivePing(entry.url);
            if (info && info.ok && !info.draining && (info.profile === undefined || info.profile === profile)) {
              handedOff = true;
              return hubResult(entry, info, profile, false);
            }
          }
          if (exitInfo !== null && exitInfo.code === 0) {
            throw new Error(withLogTail('Managed web hub exited with code 0 before becoming ready', logFile, logStartOffset));
          }
        } else if (exitInfo !== null && exitInfo.code === 0) {
          throw new Error(withLogTail('Managed web hub exited with code 0 before becoming ready', logFile, logStartOffset));
        }

        if (!latchedOrigin?.fromDshWebLine) {
          let start = logCursor;
          let slice = readLogSlice(logFile, start, MAX_LOG_BYTES);
          const rotated = Boolean(slice) && (slice.size < logCursor || (logAnchor !== null && !logAnchorMatches(logFile, logAnchor)));
          if (rotated && slice) {
            logStartOffset = 0;
            logCursor = 0;
            latchedOrigin = null;
            authReject = null;
            logAnchor = null;
            start = 0;
            slice = slice.size > 0 ? readLogSlice(logFile, 0, MAX_LOG_BYTES) : slice;
          }
          if (slice && slice.size > logCursor && slice.bytesRead > 0) {
            if (slice.size > 0 && (logAnchor === null || (logAnchor.tail === null && slice.size > SCAN_OVERLAP_BYTES))) {
              logAnchor = captureLogAnchor(logFile, slice.size);
            }
            const lastNewline = slice.bytes.lastIndexOf(0x0a);
            if (lastNewline >= 0) {
              const completeBytes = slice.bytes.subarray(0, lastNewline + 1);
              logCursor = Math.min(slice.size, start + lastNewline + 1);
              const candidate = extractLogOrigin(completeBytes.toString('utf8'));
              if (candidate && (candidate.fromDshWebLine || !latchedOrigin?.fromDshWebLine)) {
                latchedOrigin = candidate;
              }
            } else if (slice.bytesRead === MAX_LOG_BYTES) {
              // Single oversized line without a newline in the entire window:
              // advance past it while retaining a small tail overlap so a
              // trailing `dsh web:` URL is still caught once its newline lands.
              logCursor = Math.min(slice.size, start + Math.max(1, slice.bytesRead - SCAN_OVERLAP_BYTES));
            }
          }
        }
        if (latchedOrigin) {
          const { origin: logOrigin, fromDshWebLine } = latchedOrigin;
          let status = null;
          if (typeof probePingStatus === 'function') {
            const probed = await probePingStatus(logOrigin);
            status = isPlainObject(probed) ? probed.status : probed;
          } else if (typeof pingUrl !== 'function') {
            const probeTimeoutMs = Math.min(2000, Math.max(250, deadlineMs - now()));
            status = await defaultProbePingStatus(logOrigin, probeTimeoutMs);
          } else {
            const info = await effectivePing(logOrigin);
            status = isPlainObject(info) ? info.status : null;
          }
          if (status === 404 && fromDshWebLine) {
            throw new Error(
              withLogTail(
                `Managed web hub at ${logOrigin} returned HTTP 404 on ${PING_PATH}; profile "${profile}" does not appear to include dsh-crew-x`,
                logFile,
                logStartOffset,
              ),
            );
          }
          if ((status === 401 || status === 403) && fromDshWebLine) {
            const sampleMs = now();
            authReject = authReject?.origin === logOrigin
              ? { origin: logOrigin, streak: authReject.streak + 1, sinceMs: authReject.sinceMs }
              : { origin: logOrigin, streak: 1, sinceMs: sampleMs };
            if (authReject.streak >= 2 && (sampleMs - authReject.sinceMs) >= AUTH_REJECT_GRACE_MS) {
              throw new Error(
                withLogTail(
                  `Managed web hub at ${logOrigin} returned HTTP ${status} on ${PING_PATH}; profile "${profile}" rejected auth or appears to run an older or incompatible dsh-crew-x (upgrade dsh-crew-x in that profile)`,
                  logFile,
                  logStartOffset,
                ),
              );
            }
          } else {
            authReject = null;
          }
        } else {
          authReject = null;
        }

        if (now() >= deadlineMs) {
          throw new Error(
            withLogTail(`Timed out after ${bootTimeoutSec}s waiting for the managed web hub to become ready`, logFile, logStartOffset),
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
