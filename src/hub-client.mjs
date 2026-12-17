// @ts-check
// Client for the in-host workers-hub jobs API. When a DSH web instance with the
// dsh-crew bundle is running, jobs run inside it (sessions visible in the
// Web UI); otherwise DSH model-route dispatches fail closed with HUB_UNAVAILABLE.

import { GLOBAL_CONFIG_DEFAULTS, readGlobalConfig } from './config-store.mjs';
import { pluginEnv } from './plugin-env.mjs';
import { isPidAlive, normalizeLoopbackHubUrl, readHubDiscovery, readManagedHubDiscovery } from './hub-discovery.mjs';
import { ensureManagedWebHub, redactLogText } from './hub-launcher.mjs';

/** @typedef {import('./types.d.ts').GlobalConfig} GlobalConfig */
/** @typedef {import('./types.d.ts').HubDiscoveryEntry} HubDiscoveryEntry */
/** @typedef {import('./types.d.ts').HubRouteInfo} HubRouteInfo */
/** @typedef {import('./types.d.ts').HubProbeDiagnostic} HubProbeDiagnostic */
/** @typedef {import('./types.d.ts').DispatchSpec} DispatchSpec */
/** @typedef {import('./types.d.ts').JobView} JobView */

const POSITIVE_PROBE_TTL_MS = 10_000;
// A negative probe is only trusted for a moment. The hub can appear at any time
// (Desktop opens, the user installs the plugin, a restart moves the port), and a
// long negative cache turns "the hub is up now" into a dispatch that silently
// fails closed for the rest of the TTL window.
const NEGATIVE_PROBE_TTL_MS = 1_000;

// `ping` budget. 800ms was shorter than a Windows loopback SYN round trip under
// load, which produced phantom "hub unavailable" verdicts; 2s covers it without
// making a genuinely absent hub feel slow (a closed port answers at once).
const PING_TIMEOUT_MS = 2_000;
const PING_RETRY_DELAY_MS = 250;

// Diagnostics are a side channel for the LAST probe round. They are bounded so
// a long-lived MCP server cannot accumulate unbounded error text, and every
// target/detail is redacted before it can be surfaced to a caller.
const MAX_PROBE_DIAGNOSTICS = 20;

// Bounded backoff for an IDEMPOTENT GET that hit a transient transport error.
const GET_RETRY_DELAYS_MS = [250, 750, 1_500];

const HUB_PING_PATH = '/_dsh/dsh-crew/ping';

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function stripTrailingSlash(url) {
  return typeof url === 'string' ? url.trim().replace(/\/+$/, '') : '';
}

const DEFAULT_HUB_URL = stripTrailingSlash(GLOBAL_CONFIG_DEFAULTS?.hub_url ?? '') || 'http://127.0.0.1:3080';

/**
 * Strip credentials, query string, and hash fragment before surfacing a hub URL.
 */
export function redactHubUrl(url) {
  if (typeof url !== 'string' || url.trim() === '') return null;
  try {
    const parsed = new URL(url.trim());
    parsed.username = '';
    parsed.password = '';
    parsed.search = '';
    parsed.hash = '';
    const formatted = parsed.pathname === '/' ? parsed.origin : `${parsed.origin}${parsed.pathname}`;
    return stripTrailingSlash(formatted) || null;
  } catch {
    return null;
  }
}

/**
 * Normalize a PINNED hub URL (`hub.forBase(...)`), refusing anything that is not
 * a usable http(s) endpoint.
 *
 * A pinned client sends every request to exactly one base, so a typo here would
 * otherwise turn into an endlessly failing client with no way to tell "the hub
 * is down" from "the caller passed garbage". Empty and non-http(s) values
 * therefore throw instead of silently degrading to the dynamic client.
 */
function normalizePinnedUrl(raw) {
  const cleaned = stripTrailingSlash(raw);
  if (cleaned === '') {
    throw new Error('hub.forBase requires a non-empty hub URL');
  }
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(`hub.forBase requires a valid http(s) URL, got ${JSON.stringify(String(raw))}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`hub.forBase requires an http(s) URL, got ${JSON.stringify(cleaned)}`);
  }
  return cleaned;
}

function isConnRefused(err) {
  if (!err) return false;
  if (err.code === 'ECONNREFUSED' || err.cause?.code === 'ECONNREFUSED') return true;
  const agg = err.cause?.errors;
  return Array.isArray(agg) && agg.length > 0 && agg.every((e) => e?.code === 'ECONNREFUSED');
}

/** Stable reason labels for non-200 `/ping` answers. */
function httpProbeErrorReason(status) {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  return 'http_error';
}

/**
 * Redact a diagnostic detail: the launcher's token redaction first, then the
 * bare `Bearer <token>` and URL-userinfo forms that redactLogText does not
 * cover. Nothing returned by `getLastProbeDiagnostics()` may carry a secret.
 *
 * @param {unknown} value
 * @returns {string}
 */
function redactProbeText(value) {
  return redactLogText(String(value ?? ''))
    .replace(/\b(Bearer)\s+[^\s"'<>`]+/gi, '$1 <redacted>')
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1<redacted>@')
    .replace(/([?&](?:token|access_token|api_key|key|secret|auth)=)[^\s"'<>`&]+/gi, '$1<redacted>');
}

/**
 * Build a diagnostic URL. A parseable URL is stripped of credentials/query by
 * `redactHubUrl`; an unparseable one still goes through the text redactor so
 * embeds such as `?token=` or `Bearer` never escape.
 *
 * @param {unknown} url
 * @returns {string|null}
 */
function redactProbeUrl(url) {
  const redacted = redactHubUrl(url);
  if (redacted !== null) return redacted;
  if (typeof url === 'string' && url.trim() !== '') return redactProbeText(url.trim());
  return null;
}

/**
 * Pick human-readable failure text. Error/message from a JSON body wins over
 * the raw body prefix; `fallback` covers an empty response.
 *
 * @param {any} body
 * @param {string} raw
 * @param {unknown} [fallback]
 * @returns {string}
 */
function probeErrorDetail(body, raw, fallback = '') {
  if (body && typeof body === 'object') {
    if (body.error !== undefined && body.error !== null) return String(body.error);
    if (body.message !== undefined && body.message !== null) return String(body.message);
  }
  if (typeof raw === 'string' && raw.slice(0, 200) !== '') return raw.slice(0, 200);
  return String(fallback ?? '');
}

/**
 * True for an error that says "the connection blipped", not "the hub is gone".
 *
 * These are the errors a busy or momentarily-restarted hub produces: a timeout
 * (undici's TimeoutError), a reset socket, a closed stream mid-response. They
 * are worth retrying because the SAME base is very likely to answer a moment
 * later. `ECONNREFUSED` is deliberately NOT transient in the same sense — the
 * port is closed, so retrying the same base only burns the caller's deadline —
 * and is handled by the re-discovery path instead.
 */
function isTransientTransportError(err) {
  if (!err) return false;
  const codes = new Set();
  if (typeof err.code === 'string') codes.add(err.code);
  if (typeof err.cause?.code === 'string') codes.add(err.cause.code);
  if (err.cause?.name === 'TimeoutError' || err.name === 'TimeoutError') codes.add('TimeoutError');
  if (Array.isArray(err.cause?.errors)) {
    for (const inner of err.cause.errors) {
      if (typeof inner?.code === 'string') codes.add(inner.code);
      if (inner?.name === 'TimeoutError') codes.add('TimeoutError');
    }
  }
  return codes.has('TimeoutError')
    || codes.has('ECONNRESET')
    || codes.has('UND_ERR_SOCKET')
    || codes.has('EPIPE');
}

/**
 * True when an aborted request was aborted by our OWN `AbortSignal.timeout`
 * rather than by the caller's signal.
 *
 * The distinction matters: a per-request timeout is retryable (the hub may
 * simply be slow this once), while a caller that aborted wants out NOW and must
 * not be held for another backoff ladder.
 */
function isOwnTimeoutAbort(err, callerSignal) {
  if (!err) return false;
  if (callerSignal?.aborted) return false;
  if (err.name === 'AbortError' || err.code === 'ABORT_ERR') return true;
  if (err.cause?.name === 'AbortError' || err.cause?.code === 'ABORT_ERR') return true;
  // undici wraps a timeout abort in its own TimeoutError type.
  return err.name === 'TimeoutError' || err.cause?.name === 'TimeoutError';
}

/** Idempotent verbs may be retried; a POST may not (it may already have landed). */
function isIdempotentMethod(method) {
  if (method === undefined || method === null) return true; // fetch defaults to GET
  return String(method).toUpperCase() === 'GET';
}

/**
 * Resolve ordered candidate hub base URLs for the current lookup.
 * - Explicit `DSHPLUGIN_CREW_HUB` (or legacy `DSH_CREW_HUB`) wins exclusively.
 * - Custom `config.hub_url` (anything other than default `:3080`) is tried
 *   before a live discovery file, with the discovery file as fallback.
 * - Default `:3080` prefers a live `~/.config/dsh-crew/hub.json` entry first so
 *   ephemeral Desktop ports connect immediately without waiting for `:3080` to
 *   timeout. Users running multiple instances who need to pin one specific hub
 *   can set a custom `hub_url` or `DSHPLUGIN_CREW_HUB`.
 * @param {{ env?: Record<string, any>, config?: Partial<GlobalConfig> | null, discovery?: HubDiscoveryEntry | null }} [options]
 * @returns {string[]}
 */
export function resolveHubCandidates({ env, config, discovery } = {}) {
  const envRaw = pluginEnv('CREW_HUB', env ? { env } : undefined);
  if (typeof envRaw === 'string' && envRaw.trim() !== '') {
    const cleaned = stripTrailingSlash(envRaw);
    return cleaned ? [cleaned] : [];
  }

  let cfg = config;
  if (cfg === undefined) {
    try { cfg = readGlobalConfig(); } catch { cfg = null; }
  }
  const configUrl = stripTrailingSlash(cfg?.hub_url ?? '');

  let disc = discovery;
  if (disc === undefined) {
    try { disc = readHubDiscovery(); } catch { disc = null; }
  }
  let pidAlive = false;
  if (disc) {
    try { pidAlive = isPidAlive(disc.pid) !== false; } catch { pidAlive = false; }
  }
  const discUrl = pidAlive ? stripTrailingSlash(normalizeLoopbackHubUrl(disc.url) ?? '') : null;

  const rawList = configUrl !== '' && configUrl !== DEFAULT_HUB_URL
    ? [configUrl, discUrl]
    : [discUrl, configUrl || DEFAULT_HUB_URL];

  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/**
 * Did a hub refuse this request because it is SHUTTING DOWN?
 *
 * An idle managed hub drains before it exits: `/ping` keeps answering (so it is
 * still identifiable) while every write dispatch is refused with
 * `503` + `HUB_SHUTTING_DOWN`. That is the one hub failure where "ask a
 * different hub and try again" is the correct response — the old endpoint is
 * about to disappear, and the work never started.
 */
export function isHubShuttingDownError(err) {
  return Number(err?.status) === 503 && err?.code === 'HUB_SHUTTING_DOWN';
}

/**
 * Run `fn(target)` against a resolved hub, and RETRY IT ONCE if the hub was
 * draining.
 *
 * `resolveTarget()` is called before every attempt: the first call answers with
 * the target the caller already had, and the retry call is expected to
 * re-resolve the world (`reset` drops the client's cached base first, so a
 * draining managed hub's now-deleted discovery record cannot be re-selected).
 *
 * A second `HUB_SHUTTING_DOWN`, a different failure, or a re-resolution that
 * finds nothing rethrows the ORIGINAL error — the caller keeps the real reason
 * instead of a synthesized "no hub" that hides it.
 */
async function withDrainingRetryUsing(reset, resolveTarget, fn) {
  const first = await resolveTarget();
  try {
    return await fn(first);
  } catch (err) {
    if (!isHubShuttingDownError(err)) throw err;
    try { reset(); } catch { /* a failed reset must not mask the real error */ }
    const next = await resolveTarget();
    if (!next) throw err;
    return fn(next);
  }
}

/**
 * Module-level `withDrainingRetry`: resets the DEFAULT singleton's cached base.
 */
export async function withDrainingRetry(resolveTarget, fn) {
  return withDrainingRetryUsing(resetHubClientState, resolveTarget, fn);
}

/**
 * Create a dynamic hub client (used as a singleton in production and directly
 * instantiated with injected readers in tests).
 *
 * v0.4.0 adds three things on top of the dynamic client:
 *   - `probeBaseInfo(base)`: WHO a `/ping` answers as (managed? draining? kind?),
 *     which is what lets routing tell a Desktop hub from a managed web one.
 *   - `forBase(url)`: a client PINNED to one base. A dispatched job belongs to
 *     the hub that accepted it; a later request must never wander to whichever
 *     hub discovery happens to name now.
 *   - `resolveHubTarget(...)`: pick a hub for `hub_target` auto/desktop/web, and
 *     cold-start a managed web hub only where the caller allows it.
 */
/**
 * @param {{
 *   readConfig?: () => any,
 *   readDiscovery?: () => any,
 *   readManagedDiscovery?: () => any,
 *   env?: Record<string, any>,
 *   fetchImpl?: (input: any, init?: any) => Promise<any>,
 * }} [options]
 */
export function createHubClient({
  readConfig = readGlobalConfig,
  readDiscovery = readHubDiscovery,
  readManagedDiscovery = readManagedHubDiscovery,
  env,
  fetchImpl = fetch,
} = {}) {
  let activeBase = null;
  let lastProbe = { at: 0, ok: false, base: null, candidatesKey: null };
  let inFlightProbe = null;
  let stateEpoch = 0;
  let probeSeq = 0;
  /** @type {HubProbeDiagnostic[]} */
  let lastProbeDiagnostics = [];

  const safeRead = (fn) => {
    try { return fn(); } catch { return null; }
  };

  /** @param {HubProbeDiagnostic} diagnostic */
  const recordProbeDiagnostic = (diagnostic) => {
    const rawStatus = diagnostic.status;
    const status = rawStatus === null || rawStatus === undefined
      ? null
      : (Number.isFinite(Number(rawStatus)) ? Number(rawStatus) : null);
    lastProbeDiagnostics.push({
      url: redactProbeUrl(diagnostic.url),
      status,
      reason: String(diagnostic.reason),
      detail: redactProbeText(diagnostic.detail),
    });
    if (lastProbeDiagnostics.length > MAX_PROBE_DIAGNOSTICS) {
      lastProbeDiagnostics = lastProbeDiagnostics.slice(-MAX_PROBE_DIAGNOSTICS);
    }
  };
  const clearProbeDiagnostics = () => { lastProbeDiagnostics = []; };
  const getLastProbeDiagnostics = () => lastProbeDiagnostics.map((d) => ({ ...d }));

  const getCandidates = () => resolveHubCandidates({
    env,
    config: safeRead(readConfig),
    discovery: safeRead(readDiscovery),
  });

  /** One `/ping` round trip. Never retried — the policy lives in the caller. */
  const pingOnce = async (base) => {
    const res = await fetchImpl(`${base}${HUB_PING_PATH}`, { signal: AbortSignal.timeout(PING_TIMEOUT_MS) });
    // A non-JSON 401/403/404/5xx is a REAL hub answer: it must keep its HTTP
    // status instead of surfacing as a SyntaxError with the status thrown away.
    let raw = '';
    let body = null;
    let parseError = null;
    let haveRaw = false;
    if (typeof res?.text === 'function') {
      try {
        const text = await res.text();
        raw = typeof text === 'string' ? text : String(text ?? '');
        haveRaw = true;
      } catch (err) {
        parseError = err;
      }
    } else if (typeof res?.json === 'function') {
      try {
        body = await res.json();
        raw = body === undefined || body === null ? '' : JSON.stringify(body);
        haveRaw = true;
      } catch (err) {
        parseError = err;
      }
    }
    if (haveRaw && parseError === null) {
      if (raw.trim() === '') {
        body = null;
      } else {
        try {
          body = JSON.parse(raw);
        } catch (err) {
          parseError = err;
          body = null;
        }
      }
    }
    return { res, body, raw, parseError };
  };

  /**
   * One `/ping`, with a SINGLE retry and only for a transient failure.
   *
   * A refused connection means the port is closed and answers instantly (or, on
   * Windows, after the TCP SYN retry) — retrying it would double the cost of
   * every offline probe and push `mode: "auto"` users past their patience
   * before the unavailable-hub refusal or managed auto-start even starts.
   *
   * On final failure the answer still carries the transport `error` so
   * `probeBaseInfo` can record a diagnostic instead of losing the reason.
   *
   * @returns {Promise<{res: Response|null, body: any, raw: string,
   *   parseError: any, error?: any}>}
   */
  const pingWithRetry = async (base) => {
    const failed = (error) => ({ res: null, body: null, raw: '', parseError: null, error });
    try {
      return await pingOnce(base);
    } catch (err) {
      if (isConnRefused(err) || !isTransientTransportError(err)) return failed(err);
      await sleep(PING_RETRY_DELAY_MS);
      try {
        return await pingOnce(base);
      } catch (retryErr) {
        return failed(retryErr);
      }
    }
  };

  /**
   * Identify the hub at `base`, or `null` when nothing answers there.
   *
   * This is the routing primitive: `pingBase` only needs liveness, but a
   * dispatcher has to know whether a candidate is a Desktop hub or a managed
   * web hub (and whether it is already draining) before choosing it.
   *
   * @returns {Promise<{ok: true, url: string, managed: boolean, draining: boolean,
   *   kind: string|null, profile: string|null}|null>}
   */
  async function probeBaseInfo(base) {
    const baseUrl = stripTrailingSlash(base);
    if (baseUrl === '') return null;
    const answer = await pingWithRetry(baseUrl);
    if (!answer.res) {
      const err = answer.error ?? new Error('hub probe failed');
      recordProbeDiagnostic({
        url: baseUrl,
        status: null,
        reason: isConnRefused(err) ? 'connection_refused' : 'transport_error',
        detail: err?.message ?? String(err),
      });
      return null;
    }
    const { res, body, raw, parseError } = answer;
    const rawStatus = Number(res.status);
    const hasStatus = Number.isFinite(rawStatus) && rawStatus > 0;
    const status = hasStatus ? rawStatus : 200;
    if (!res?.ok || (hasStatus && rawStatus !== 200)) {
      recordProbeDiagnostic({
        url: baseUrl,
        status,
        reason: httpProbeErrorReason(status),
        detail: probeErrorDetail(body, raw ?? ''),
      });
      return null;
    }
    if (parseError || body?.service !== 'dsh-crew-hub') {
      recordProbeDiagnostic({
        url: baseUrl,
        status,
        reason: parseError ? 'invalid_json' : 'non_hub_service',
        detail: probeErrorDetail(body, raw ?? '', parseError?.message ?? ''),
      });
      return null;
    }
    if (body?.draining) {
      recordProbeDiagnostic({
        url: baseUrl,
        status,
        reason: 'draining',
        detail: 'hub is draining (shutting down)',
      });
    } else {
      // A healthy non-draining answer is positive evidence: discard whatever
      // earlier candidates/rounds failed before it.
      clearProbeDiagnostics();
    }
    return {
      ok: true,
      url: baseUrl,
      managed: Boolean(body?.managed),
      draining: Boolean(body?.draining),
      kind: body?.kind ?? (body?.managed ? 'web-managed' : null),
      profile: body?.profile ?? null,
    };
  }

  /**
   * Is a usable hub answering at `base`?
   *
   * A DRAINING hub is not: it is still identifiable (and `probeBaseInfo` still
   * reports it) but every dispatch would be refused, so callers must treat it
   * as unavailable and route elsewhere.
   */
  async function pingBase(base) {
    const info = await probeBaseInfo(base);
    return Boolean(info && info.ok && !info.draining);
  }

  async function hubAvailable({ force = false } = {}) {
    const now = Date.now();
    const candidates = getCandidates();
    const candidatesKey = candidates.join('|');

    if (!force) {
      if (
        lastProbe.ok &&
        activeBase &&
        lastProbe.base === activeBase &&
        candidatesKey === lastProbe.candidatesKey &&
        now - lastProbe.at < POSITIVE_PROBE_TTL_MS
      ) {
        return true;
      }
      if (
        !lastProbe.ok &&
        candidatesKey === lastProbe.candidatesKey &&
        now - lastProbe.at < NEGATIVE_PROBE_TTL_MS
      ) {
        return false;
      }
    }

    if (
      inFlightProbe &&
      inFlightProbe.candidatesKey === candidatesKey &&
      inFlightProbe.startedEpoch === stateEpoch
    ) {
      return inFlightProbe.promise;
    }

    const epochAtStart = stateEpoch;
    const seqAtStart = ++probeSeq;
    const entry = { candidatesKey, startedEpoch: epochAtStart, promise: null };

    const runProbe = async () => {
      clearProbeDiagnostics();
      for (const candidate of candidates) {
        if (await pingBase(candidate)) {
          if (stateEpoch === epochAtStart && probeSeq === seqAtStart) {
            activeBase = candidate;
            lastProbe = { at: Date.now(), ok: true, base: candidate, candidatesKey };
          }
          clearProbeDiagnostics();
          return true;
        }
      }
      if (stateEpoch === epochAtStart && probeSeq === seqAtStart) {
        activeBase = null;
        lastProbe = { at: Date.now(), ok: false, base: null, candidatesKey };
      }
      return false;
    };

    entry.promise = runProbe().finally(() => {
      if (inFlightProbe === entry) inFlightProbe = null;
    });
    inFlightProbe = entry;
    return entry.promise;
  }

  /**
   * One long-poll may never outlive the runtime's request timeouts. Node's
   * fetch (undici) aborts a request whose response headers have not arrived
   * within 300 s, and the hub sends nothing until the job settles — so a
   * `?wait=2700` poll dies at five minutes with a bare "fetch failed" while the
   * job keeps running server-side. Measured on 2026-08-19: dispatches of 2 s and
   * 4 m 03 s returned normally; 14 m, 22 m, 35 m and 41 m all failed that way.
   * Slicing the wait keeps every individual request short enough that no
   * runtime, proxy or load balancer can cut it.
   */
  const MAX_POLL_SLICE_SECONDS = 60;

  /**
   * Fetch ONE request against `targetBase`, retrying transient blips on that
   * SAME base.
   *
   * Two error families are treated differently, because they mean different
   * things:
   *
   * - A transient failure (`TimeoutError`, `ECONNRESET`, `UND_ERR_SOCKET`,
   *   an internal timeout abort) says the hub was busy or the socket blipped.
   *   The first retries stay on `base`: a single slow response from a healthy
   *   hub must not be read as "the hub moved". Doing that used to bump
   *   `stateEpoch`, drop `activeBase` and force a full re-discovery — turning
   *   a one-off timeout into a multi-second detour and, with several callers
   *   in flight, into a probe storm.
   * - `ECONNREFUSED` says the PORT is closed: the hub restarted on a new port
   *   or died. Retrying the same dead port only burns the caller's deadline,
   *   so it propagates at once and the caller re-discovers (which is exactly
   *   the switch the situation needs, and what keeps `mode: "auto"` offline
   *   fallback fast).
   */
  const attemptAgainst = async (targetBase, { path, restInit, timeoutMs, retryable, callerSignal }) => {
    const makeFetchInit = () => {
      const timeoutSignal = Number.isFinite(timeoutMs) && timeoutMs > 0
        ? AbortSignal.timeout(timeoutMs)
        : null;
      const signal = restInit.signal && timeoutSignal && typeof AbortSignal.any === 'function'
        ? AbortSignal.any([restInit.signal, timeoutSignal])
        : (restInit.signal ?? timeoutSignal ?? undefined);
      return signal ? { ...restInit, signal } : { ...restInit };
    };

    let lastErr = null;
    for (let attempt = 0; attempt <= GET_RETRY_DELAYS_MS.length; attempt += 1) {
      if (callerSignal?.aborted) throw lastErr ?? new Error('request aborted by caller');
      try {
        return await fetchImpl(`${targetBase}/_dsh/dsh-crew${path}`, makeFetchInit());
      } catch (err) {
        lastErr = err;
        const transient = !isConnRefused(err)
          && (isTransientTransportError(err) || isOwnTimeoutAbort(err, callerSignal));
        // POSTs are never retried (the request may already have landed); a
        // caller-initiated abort is final; a closed port is final here.
        if (!retryable || !transient) throw err;
        if (attempt === GET_RETRY_DELAYS_MS.length) throw err;
        await sleep(GET_RETRY_DELAYS_MS[attempt]);
      }
    }
    throw lastErr ?? new Error('hub request failed');
  };

  /** Parse one hub answer into its body, or throw a status/code-carrying Error. */
  const interpretResponse = async (res) => {
    const raw = await res.text();
    let body = null;
    if (raw !== '') {
      try {
        body = JSON.parse(raw);
      } catch (parseErr) {
        const err = new Error(`hub returned non-JSON response (${res.status})`, { cause: parseErr });
        err.status = res.status;
        throw err;
      }
    }
    if (!res.ok || !body || typeof body !== 'object' || body.ok === false) {
      const err = new Error(body?.error ?? `hub request failed (${res.status})`);
      err.status = res.status;
      // A refusal carries a stable machine-readable code next to its prose
      // (SESSION_BUSY / SESSION_CLOSED / SESSION_CWD_MISMATCH /
      // SESSION_PRESET_MISMATCH / SESSION_RESUME_FAILED / INVALID_PERSISTENT_ARGS
      // / PERSISTENT_SESSIONS_DISABLED / HUB_SHUTTING_DOWN ...), so callers can
      // branch on the reason instead of matching English. Only attached when the
      // hub actually sent one: `err.code` is otherwise undefined, never a
      // stale/guessed value.
      const code = body && typeof body === 'object' ? body.code : undefined;
      if (code !== undefined) err.code = code;
      throw err;
    }
    return body;
  };

  /**
   * The DYNAMIC request path: probes candidates, follows a moved hub, and
   * re-discovers on a refused port. Backs `hub`.
   */
  async function call(path, init) {
    const { timeoutMs = 30_000, ...restInit } = init ?? {};

    const candidates = getCandidates();
    if (!activeBase || candidates.join('|') !== lastProbe.candidatesKey) {
      await hubAvailable();
    }
    let base = activeBase ?? candidates[0];
    if (!base) throw new Error('DSH hub URL is not configured');

    const callerSignal = restInit.signal;
    const retryable = isIdempotentMethod(restInit.method);
    const request = (targetBase) => attemptAgainst(targetBase, {
      path, restInit, timeoutMs, retryable, callerSignal,
    });

    const attempted = base;
    let res;
    try {
      res = await request(base);
    } catch (err) {
      // Re-discovery is the LAST resort, not the first response to a hiccup:
      // only an exhausted same-base ladder (or an outright refusal) gets here.
      // A CAS check keeps a stale caller from clobbering a base another request
      // already moved on to.
      if (activeBase === attempted) {
        stateEpoch += 1;
        activeBase = null;
        lastProbe = { at: 0, ok: false, base: null, candidatesKey: null };
      }
      const callerAborted = Boolean(callerSignal?.aborted);
      // A refused TCP port means the request never reached any server, so even
      // a non-idempotent POST can safely re-discover a restarted hub port.
      const safeToRetry = retryable || isConnRefused(err);
      if (!callerAborted && safeToRetry && (await hubAvailable({ force: true })) && activeBase) {
        base = activeBase;
        res = await request(base);
      } else {
        throw err;
      }
    }

    return interpretResponse(res);
  }

  /**
   * The PINNED request path: every request goes to `pinnedBase`, forever.
   *
   * No candidate lookup, no re-discovery, and — deliberately — no writes to
   * `activeBase` / `lastProbe` / `stateEpoch`: reading a job on hub A must not
   * move this process's notion of "the" hub, and a refused port must surface as
   * an error the caller can report rather than a silent switch to a hub that
   * never knew the job.
   */
  function pinnedCall(pinnedBase) {
    return async (path, init) => {
      const { timeoutMs = 30_000, ...restInit } = init ?? {};
      const res = await attemptAgainst(pinnedBase, {
        path,
        restInit,
        timeoutMs,
        retryable: isIdempotentMethod(restInit.method),
        callerSignal: restInit.signal,
      });
      return interpretResponse(res);
    };
  }

  /**
   * Build the full jobs/sessions API over one request function, so `hub` and a
   * pinned client share the exact same surface and error handling.
   */
  const buildApi = (request) => ({
    probe: (binding) => request('/worker-probe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(binding) }).then(b => b.result),
    spawn: (spec) => {
      const payload = {
        ...spec,
        ...(spec?.permission !== undefined ? { permission: spec.permission } : {}),
        ...(spec?.preset !== undefined ? { preset: spec.preset } : {}),
      };
      return request('/jobs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((b) => b.job);
    },
    list: () => request('/jobs').then((b) => b.jobs),
    /**
     * Event-driven multi-job wait (`GET /jobs/wait`).
     *
     * ONE request covers every job the caller is tracking: the hub parks it on
     * the jobs' own `waiters` and answers the moment the requested condition
     * holds. That is the whole point of the route — the alternative (one poll
     * per job, every few seconds) is what used to cost a fork per watcher.
     *
     * `timeoutMs` is derived from the requested window plus a margin so a
     * slow-but-live hub is not mistaken for a dead one; client-side slicing is
     * the route's business now, not the caller's.
     *
     * @param {{ ids?: string[], mode?: string, wait?: number, coalesceMs?: number, signal?: any }} [options]
     */
    waitJobs: ({ ids, mode = 'all', wait = 0, coalesceMs = 0, signal } = {}) => {
      const params = new URLSearchParams();
      const list = Array.isArray(ids) ? ids : [];
      params.set('ids', list.join(','));
      params.set('mode', mode);
      params.set('wait', String(wait));
      params.set('coalesce_ms', String(coalesceMs));
      return request(`/jobs/wait?${params.toString()}`, {
        timeoutMs: Math.max(30_000, wait * 1000 + 15_000),
        ...(signal === undefined ? {} : { signal }),
      });
    },
    /**
     * Enqueue a whole batch in ONE request (`POST /jobs/batch`).
     *
     * The hub validates every item before starting any, so a bad item refuses
     * the batch with nothing left running — which is what makes a fan-out of
     * 8–10 workers safe to hand over at once.
     */
    spawnBatch: (jobs) => request('/jobs/batch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jobs }),
      timeoutMs: 60_000,
    }).then((b) => b.jobs),
    // The LLM routes the HOST has configured. Only the hub can answer this: the
    // MCP server is a separate process with no ctx.llm. Returns [] rather than
    // throwing when the hub is too old to serve the route, so a stale hub
    // degrades to "cannot enumerate" instead of breaking the config tool.
    providers: () => request('/providers').then((b) => ({
      providers: b.providers ?? [],
      bindings: b.bindings ?? null,
    })).catch(() => ({ providers: [], bindings: null })),
    // `waitSeconds = 0` keeps the plain "read it now" semantics; anything longer
    // is served by repeated short waits until the job settles or the budget ends.
    get: async (id, waitSeconds = 0) => {
      const deadline = Date.now() + waitSeconds * 1000;
      for (;;) {
        const remaining = Math.ceil((deadline - Date.now()) / 1000);
        const slice = waitSeconds <= 0 ? 0 : Math.max(1, Math.min(MAX_POLL_SLICE_SECONDS, remaining));
        const job = await request(`/jobs/${id}?wait=${slice}`, { timeoutMs: (slice + 30) * 1000 }).then((b) => b.job);
        if (job.status !== 'running' || waitSeconds <= 0 || Date.now() >= deadline) return job;
      }
    },
    // The hub's state-mutating POST guard (src/hub/index.mjs,
    // requireJsonContentType) refuses any POST that does not declare
    // `content-type: application/json` with a 415 UNSUPPORTED_MEDIA_TYPE. That
    // guard is the cross-origin-simple-request defence and is CORRECT, so this
    // call must declare the type and carry a body like every sibling here
    // (spawn / sessionTurn / closeSession / probe). Sending neither made every
    // MCP `dsh_worker_cancel` fail with 415 — a client-side regression, not a
    // guard bug.
    cancel: (id) => request(`/jobs/${id}/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }).then((b) => b.job),
    // ---------- persistent sessions (opt-in) ----------
    // The hub owns the session pool; these three calls are the whole MCP-side
    // surface. `sessionTurn` starts ONE more turn on an existing session and
    // returns immediately with the job view (the turn itself runs in the hub),
    // so the caller waits through the ordinary `get(id, waitSeconds)` path.
    // The session id is path-encoded: it is opaque hub data, not a slug.
    sessionTurn: (sessionId, spec) => request(`/sessions/${encodeURIComponent(sessionId)}/turns`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(spec ?? {}),
    }).then((b) => b.job),
    listSessions: () => request('/sessions').then((b) => b.sessions ?? []),
    closeSession: (sessionId) => request(`/sessions/${encodeURIComponent(sessionId)}/close`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }).then(({ ok, ...rest }) => rest),
  });

  const hub = buildApi(call);

  /**
   * A client pinned to ONE base URL.
   *
   * Dispatched work belongs to the hub that accepted it. Discovery keeps
   * moving (a Desktop instance opens, publishes its ephemeral port, a managed
   * hub drains), so a follow-up `get` / `waitJobs` / `sessionTurn` must talk to
   * the ORIGINAL hub — otherwise it reads someone else's job list and reports
   * "no such job" for a job that is running perfectly well one port over.
   *
   * @param {string} pinnedUrl absolute http(s) hub base URL
   */
  function forBase(pinnedUrl) {
    const base = normalizePinnedUrl(pinnedUrl);
    const api = buildApi(pinnedCall(base));
    return {
      ...api,
      /** The normalized base this client is pinned to. */
      url: base,
      /** Liveness of THIS base (a draining hub is not "available"). */
      ping: () => pingBase(base),
      /** Full identity of THIS base (`managed` / `draining` / `kind` / `profile`). */
      probeInfo: () => probeBaseInfo(base),
    };
  }

  hub.forBase = forBase;

  /**
   * Pick the hub a dispatch should use.
   *
   * `target` answers "which KIND of hub does the caller want":
   *   - `desktop`: a non-managed (DSH Desktop / manual) hub only. NEVER starts
   *     anything: a Desktop user who has not opened Desktop gets `null`, which
   *     is the whole point of the option.
   *   - `web`:    managed/manual web hubs only, and the ONLY target that may
   *     cold-start a managed `dsh web`.
   *   - `auto`:   Desktop first, then an alive managed hub, then (when the
   *     caller allows it) a cold start.
   *
   * `allowAutoStart` is the per-call permission. Read-only / control tools pass
   * `false` so inspecting configuration can never spawn a hub.
   *
   * @param {Record<string, any>} [options]
   * @returns {Promise<HubRouteInfo | null>}
   */
  async function resolveHubTarget(options = {}) {
    const {
      target = 'auto',
      autoStart = true,
      profile = 'web',
      bootTimeoutSec = 60,
      idleShutdownSec = 300,
      allowAutoStart = false,
      env: envOverride,
      config,
      discovery,
      managedDiscovery,
      ensureManaged = ensureManagedWebHub,
    } = options && typeof options === 'object' ? options : {};

    // `!== undefined` on purpose: an explicit `{}` means "no variables", which
    // is a legitimate caller request; only an absent override inherits this
    // client's env.
    const effectiveEnv = envOverride !== undefined ? envOverride : env;
    const cfg = config !== undefined ? config : safeRead(readConfig);
    const disc = discovery !== undefined ? discovery : safeRead(readDiscovery);
    const managedDisc = managedDiscovery !== undefined ? managedDiscovery : safeRead(readManagedDiscovery);

    const envRaw = pluginEnv('CREW_HUB', effectiveEnv ? { env: effectiveEnv } : undefined);
    const explicitEnvUrl = typeof envRaw === 'string' && stripTrailingSlash(envRaw) !== ''
      ? stripTrailingSlash(envRaw)
      : null;

    const candidates = resolveHubCandidates({ env: effectiveEnv, config: cfg, discovery: disc });
    // Diagnostics describe THIS resolution round only. Old failures from a
    // previous caller must never be mixed into the next refusal/answer.
    clearProbeDiagnostics();

    /** The managed hub's own record, but only while its owner is alive. */
    const managedRecordUrl = () => {
      if (!managedDisc) return null;
      if (isPidAlive(managedDisc.pid) === false) return null;
      return stripTrailingSlash(normalizeLoopbackHubUrl(managedDisc.url) ?? '') || null;
    };

    /**
     * Cold-start a managed web hub. A failed boot is reported as "no hub"
     * rather than as a thrown error: every caller of this function is a tool
     * that already has a documented "hub unavailable" answer, and turning a
     * missing `dsh` binary into an exception would replace that answer with a
     * crash (and, in `mode: "hub"`, with the wrong refusal code).
     */
    const launch = async () => {
      if (!(allowAutoStart && autoStart)) {
        if (lastProbeDiagnostics.length === 0) {
          recordProbeDiagnostic({
            url: null,
            status: null,
            reason: autoStart ? 'no_managed_hub_record' : 'auto_start_disabled',
            detail: autoStart
              ? 'no live managed web hub record found and auto-start is not permitted for this call'
              : 'hub_auto_start is disabled and no reachable hub was found',
          });
        }
        return null;
      }
      try {
        const launched = await ensureManaged({ profile, bootTimeoutSec, idleShutdownSec, env: effectiveEnv });
        const url = stripTrailingSlash(launched?.url);
        if (url === '') {
          recordProbeDiagnostic({
            url: null,
            status: null,
            reason: 'auto_start_failed',
            detail: 'managed hub launch returned no URL',
          });
          return null;
        }
        clearProbeDiagnostics();
        return {
          url,
          kind: launched.kind ?? 'web-managed',
          managed: true,
          reused: Boolean(launched.reused),
        };
      } catch (err) {
        recordProbeDiagnostic({
          url: null,
          status: Number.isFinite(Number(err?.status)) ? Number(err.status) : null,
          reason: 'auto_start_failed',
          detail: err?.message ?? String(err),
        });
        return null;
      }
    };

    if (target === 'desktop') {
      // Non-managed only, and never a cold start: a managed web hub is NOT what
      // `hub_target: 'desktop'` asked for.
      for (const candidate of candidates) {
        const info = await probeBaseInfo(candidate);
        if (info?.ok && info.managed) {
          recordProbeDiagnostic({
            url: candidate,
            status: 200,
            reason: 'managed_hub_rejected',
            detail: 'desktop target requires a non-managed hub',
          });
          continue;
        }
        if (info?.ok && !info.draining) {
          clearProbeDiagnostics();
          return { url: candidate, kind: info.kind ?? 'desktop', managed: false };
        }
      }
      return null;
    }

    if (target === 'web') {
      // An explicit DSHPLUGIN_CREW_HUB is a complete answer: probing anything
      // else would silently ignore what the user pinned.
      if (explicitEnvUrl) {
        const info = await probeBaseInfo(explicitEnvUrl);
        if (info?.ok && !info.draining) {
          clearProbeDiagnostics();
          return {
            url: explicitEnvUrl,
            kind: info.managed ? 'web-managed' : 'web-manual',
            managed: Boolean(info.managed),
          };
        }
        return null;
      }
      const discUrl = managedRecordUrl();
      if (discUrl) {
        const info = await probeBaseInfo(discUrl);
        if (info?.ok && !info.draining) {
          clearProbeDiagnostics();
          return { url: discUrl, kind: 'web-managed', managed: true };
        }
      }
      return launch();
    }

    // ---------- auto ----------
    const probedUrls = new Set();
    for (const candidate of candidates) {
      probedUrls.add(candidate);
      const info = await probeBaseInfo(candidate);
      if (info?.ok && !info.draining) {
        clearProbeDiagnostics();
        return {
          url: candidate,
          kind: info.kind ?? (info.managed ? 'web-managed' : 'desktop'),
          managed: Boolean(info.managed),
        };
      }
    }
    // An explicit override that did not answer must NOT be replaced by a
    // cold-started hub: `DSHPLUGIN_CREW_HUB` names ONE hub, and a caller that
    // pointed it at a dead port (a test, a script, a mistaken export) gets
    // "unavailable" — never an unrelated real `dsh web` boot.
    if (explicitEnvUrl) return null;

    const discUrl = managedRecordUrl();
    if (discUrl && !probedUrls.has(discUrl)) {
      const info = await probeBaseInfo(discUrl);
      if (info?.ok && !info.draining) {
        clearProbeDiagnostics();
        return { url: discUrl, kind: 'web-managed', managed: true };
      }
    }

    return launch();
  }

  const getActiveHubUrl = () => activeBase;
  const resetHubClientState = () => {
    stateEpoch += 1;
    probeSeq += 1;
    activeBase = null;
    lastProbe = { at: 0, ok: false, base: null, candidatesKey: null };
    inFlightProbe = null;
    clearProbeDiagnostics();
  };

  return {
    hubAvailable,
    hub,
    getActiveHubUrl,
    resetHubClientState,
    forBase,
    probeBaseInfo,
    pingBase,
    resolveHubTarget,
    getLastProbeDiagnostics,
    /** Instance-bound draining retry: resets THIS client's cached base. */
    withDrainingRetry: (resolveTarget, fn) => withDrainingRetryUsing(resetHubClientState, resolveTarget, fn),
  };
}

const defaultClient = createHubClient();
export const {
  hubAvailable,
  hub,
  getActiveHubUrl,
  resetHubClientState,
  forBase,
  probeBaseInfo,
  pingBase,
  resolveHubTarget,
  getLastProbeDiagnostics,
} = defaultClient;
