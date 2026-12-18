// @ts-check
// Loopback HTTP guards, body readers, query parsers, and JSON response helpers
// for the dsh-crew hub (Hub realm).
//
// REALM RULE (absolute): this file is loaded into the profile realm together
// with ./index.mjs, so it imports NOTHING but Node built-ins and sibling
// relative modules.

import { setLang } from '../i18n.mjs';
import { HubRequestError } from './persistent-sessions.mjs';

export const ROUTE_BASE = '/_dsh/dsh-crew';

/** Longest a single `/jobs/wait` slice may block (undici drops late headers). */
export const MAX_JOBS_WAIT_SECONDS = 60;
/** Longest coalescing window an `any` wait may collect for. */
export const MAX_JOBS_WAIT_COALESCE_MS = 30_000;

function isIpv4Loopback(a) { return /^127(\.\d{1,3}){3}$/.test(a); }

function isLoopbackAddress(address) {
  if (!address) return false;
  const n = address.toLowerCase().split('%', 1)[0];
  if (n === '::1' || isIpv4Loopback(n)) return true;
  if (!n.startsWith('::ffff:')) return false;
  return isIpv4Loopback(n.slice(7));
}

/**
 * True when the request declares a JSON body.
 *
 * A `; charset=utf-8` suffix is accepted (that is still application/json); a
 * `text/plain` body is not. This is the ONE check every state-mutating POST
 * route uses, so a body cannot arrive through a browser "simple request" that
 * skips a CORS preflight: a cross-origin `text/plain` POST is delivered without
 * any preflight, and without this guard a hostile page could drive this hub.
 * `application/x-www-form-urlencoded` and `multipart/form-data` are simple
 * requests too, so they are refused the same way.
 */
export function hasJsonContentType(req) {
  const raw = req?.headers?.['content-type'];
  if (typeof raw !== 'string') return false;
  const mediaType = raw.split(';', 1)[0].trim().toLowerCase();
  return mediaType === 'application/json';
}

/** The uniform 415 refusal for a mutating POST without a JSON body. */
export function requireJsonContentType(res, req) {
  if (hasJsonContentType(req)) return false;
  sendJson(res, 415, {
    ok: false,
    error: 'application/json required: state-mutating requests must declare content-type: application/json',
    code: 'UNSUPPORTED_MEDIA_TYPE',
  });
  return true;
}

/**
 * The uniform refusal for a WRITE dispatch that arrives while a managed hub is
 * draining.
 *
 * 503 rather than 4xx on purpose: the request is well-formed and the caller did
 * nothing wrong — this hub is retiring, so the honest answer is "not right now,
 * ask someone else". `HUB_SHUTTING_DOWN` is the stable code the MCP layer
 * branches on to re-discover a hub instead of surfacing a generic error.
 *
 * Only reachable on a managed hub: a manual Desktop or manual `dsh web` instance
 * never drains, so this refusal cannot appear there.
 */
export function sendShuttingDown(res) {
  sendJson(res, 503, {
    ok: false,
    error: 'managed hub is shutting down',
    code: 'HUB_SHUTTING_DOWN',
  });
}

/**
 * Does this request come from loopback AND claim a loopback Host?
 *
 * Two independent checks, both required:
 *
 *   1. the peer socket address really is loopback (`isLoopbackAddress`), and
 *   2. the `Host` header names a loopback authority.
 *
 * (2) is a DNS-rebinding defence: a hostile page can resolve `evil.com` to
 * 127.0.0.1 and then talk to this hub with a loopback peer address, but its
 * request still carries `Host: evil.com`. Parsing the header naively used to
 * break this in three ways that all granted access:
 *
 *   - `[::1]:3080` — splitting on ':' yielded `'['`, and the IPv6 literal is
 *     what a browser sends for http://[::1]:port;
 *   - `evil.com@127.0.0.1` — the userinfo form, which `new URL` reads as
 *     hostname `127.0.0.1` while the authority is plainly not loopback;
 *   - `127.0.0.1/x`, `127.0.0.1#@evil` — a path/query/fragment smuggled into
 *     the field, again parsing to loopback once the junk is stripped.
 *
 * So the header is parsed with the WHATWG URL parser (the same parser Node's
 * HTTP stack and every browser agree on) and required to be a BARE AUTHORITY:
 * no userinfo, no path, no query, no fragment. A header containing any of
 * `/ @ \ ? #` or whitespace is rejected outright before parsing, because those
 * characters make the "authority only" intent unprovable.
 *
 * Exported so the rule can be unit-tested directly instead of only through a
 * live HTTP route.
 */
export function isLoopbackRequest(req) {
  if (!isLoopbackAddress(req?.socket?.remoteAddress)) return false;
  const rawHost = typeof req?.headers?.host === 'string' ? req.headers.host.trim() : '';
  // Empty Host (HTTP/1.0) or one carrying userinfo/path/query/fragment/whitespace:
  // the authority cannot be trusted, so the request is not loopback.
  if (rawHost === '' || /[\s/@\\?#]/.test(rawHost)) return false;
  let url;
  try {
    url = new URL(`http://${rawHost}`);
  } catch {
    // Unparseable authority (`[::1]:bad`, garbage) is not loopback.
    return false;
  }
  // Defence in depth: the URL parser must have consumed the WHOLE header.
  if (url.username !== '' || url.password !== '') return false;
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') return false;
  // `new URL` keeps the brackets on an IPv6 literal: `[::1]:3080` -> hostname
  // `'[::1]'`, so both spellings have to be accepted.
  const host = url.hostname.toLowerCase();
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]' && !isIpv4Loopback(host)) return false;

  // A browser-supplied Origin must itself be a bare loopback authority. When
  // the header is absent (non-browser callers: MCP, dsh-watch, tests) the
  // existing peer/Host checks above remain the whole guard.
  const origin = req?.headers?.origin;
  if (origin !== undefined && !isLoopbackOrigin(origin)) return false;
  return true;
}

/**
 * Is an `Origin` header value a bare loopback `http:`/`https:` origin?
 *
 * Rejects the `null` opaque origin, non-strings, empty strings, whitespace
 * and control characters, userinfo (`@`), query/fragment junk, backslashes,
 * any path (including a trailing `/`), and hostnames outside loopback.
 * Exported for direct unit tests.
 */
export function isLoopbackOrigin(origin) {
  if (typeof origin !== 'string' || origin === '') return false;
  if (origin.toLowerCase() === 'null') return false;
  if (/[\s\\@?#\u0000-\u001F\u007F-\u009F]/.test(origin)) return false;
  const schemeSep = origin.indexOf('://');
  if (schemeSep <= 0) return false;
  const authority = origin.slice(schemeSep + 3);
  if (authority === '' || authority.includes('/')) return false;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username !== '' || url.password !== '') return false;
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') return false;
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || isIpv4Loopback(host);
}

export function sendJson(res, status, value, headers = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin',
    ...headers,
  });
  res.end(body);
}

/**
 * The panel is the authority on the active locale (DSH's setting may be unset,
 * leaving it to the browser), so it tags requests with ?lang= / body.lang and
 * the hub adopts it. Conversation-side paths with no request behind them —
 * pasted-image transcription — then follow the same language.
 */
export function adoptLang(value) {
  if (value === 'zh' || value === 'en') setLang(value);
}

// Optional: the host's durable locale preference seeds server-side strings
// before the panel is ever opened. Absent preference means "browser decides".
export function seedLangFromHost(ctx) {
  try {
    const pref = ctx.settings?.get?.('locale')?.preference;
    if (pref) setLang(pref);
  } catch { /* settings service absent or shaped differently — keep the default */ }
}

/**
 * `?wait` as a non-negative integer second count. Absent/empty means 0;
 * anything non-numeric, fractional or negative is null (HTTP 400) — a
 * garbage wait must be an error, never a silent no-wait (PATTERN-AUDIT D2:
 * `?wait=abc` used to return immediately with 200 OK because
 * Math.min(NaN, 600) is NaN and the wait promise resolved instantly).
 */
export function parseWaitSeconds(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (!/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n)) return null;
  return n;
}

/** A `0..max` integer millisecond/second knob; absent means 0, garbage is null. */
export function parseBoundedInt(value, max) {
  if (value === undefined || value === null || value === '') return 0;
  if (!/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n)) return null;
  return Math.min(n, max);
}

export async function readBody(req, limit = 64 * 1024) {
  /** @type {Buffer[]} */
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > limit) throw new Error('payload too large');
    chunks.push(buf);
  }
  const body = Buffer.concat(chunks).toString('utf8');
  return body.trim() === '' ? {} : JSON.parse(body);
}

/**
 * `readBody` for a route whose failures carry a status: a malformed or
 * oversized body is the caller's mistake (400), not a server fault (500).
 *
 * @param {any} req
 * @param {{ limit?: number }} [options]
 */
export async function readJsonBody(req, { limit } = {}) {
  try {
    return await readBody(req, limit);
  } catch (err) {
    throw new HubRequestError(err?.message ?? 'invalid request body', { status: 400, code: 'INVALID_JSON' });
  }
}

/**
 * Decode one URL path segment, turning malformed percent-encoding into a
 * caller-facing 400 instead of an unhandled URIError / 500.
 * @param {string} segment
 */
export function decodePathSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new HubRequestError('invalid path segment encoding', { status: 400, code: 'INVALID_PATH' });
  }
}

/**
 * `readJsonBody` for routes whose top-level value must be a JSON object.
 * `null`, arrays and primitive JSON values are refused with 400 INVALID_JSON.
 * @param {any} req
 * @param {{ limit?: number }} [options]
 */
export async function readJsonObjectBody(req, options) {
  const body = await readJsonBody(req, options);
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HubRequestError('request body must be a JSON object', { status: 400, code: 'INVALID_JSON' });
  }
  return body;
}
