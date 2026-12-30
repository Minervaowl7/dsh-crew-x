window.__ModuleLoader__.load({ id: "dsh-crew-x", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
let react_dom = require("react-dom");
//#region src/client/agy-permissions-view.ts
const AGY_SAFE_PERMISSION_RULES = [
	"mcp(dsh-crew/dsh_worker_status)",
	"mcp(dsh-crew/dsh_worker_result)",
	"mcp(dsh-crew/dsh_worker_config)",
	"mcp(dsh-crew/dsh_worker_probe)"
];
const AGY_DISPATCH_PERMISSION_RULES = [
	"mcp(dsh-crew/dsh_swarm_worker)",
	"mcp(dsh-crew/dsh_worker_cancel)",
	"mcp(dsh-crew/dsh_session_close)"
];
const AGY_ALL_PERMISSION_RULES = [...AGY_SAFE_PERMISSION_RULES, ...AGY_DISPATCH_PERMISSION_RULES];
function agyPermissionRulesFor(allowSafe, allowDispatch) {
	return [...allowSafe ? AGY_SAFE_PERMISSION_RULES : [], ...allowDispatch ? AGY_DISPATCH_PERMISSION_RULES : []];
}
function agyDesktopPermissionsText(allowSafe, allowDispatch) {
	return agyPermissionRulesFor(allowSafe, allowDispatch).join("\n");
}
function agyInitialPermissionSelection(agyStatus) {
	if (agyStatus?.installed && agyStatus?.permissions) return {
		allowSafe: Boolean(agyStatus.permissions.allowSafe),
		allowDispatch: Boolean(agyStatus.permissions.allowDispatch)
	};
	return {
		allowSafe: true,
		allowDispatch: false
	};
}
//#endregion
//#region src/client/client-helpers.ts
/**
* Error thrown when an HTTP request returns a non-2xx response or an invalid
* body, always preserving `status`, `ok`, and any parsed JSON payload.
*/
var HttpResponseError = class extends Error {
	status;
	ok;
	body;
	constructor(message, status, body = null, ok = false) {
		super(message);
		this.name = "HttpResponseError";
		this.status = status;
		this.ok = ok;
		this.body = body;
	}
};
function isAuthStatus(status) {
	return status === 401 || status === 403;
}
function extractErrorStatus(err) {
	if (err instanceof HttpResponseError) return err.status;
	if (typeof err === "object" && err !== null && "status" in err) {
		const s = err.status;
		if (typeof s === "number" && Number.isInteger(s)) return s;
	}
}
/**
* Parse a fetch `Response` while preserving HTTP `status` and `ok`.
* Non-2xx responses always throw `HttpResponseError` even when the body is a
* valid JSON envelope (e.g. HTTP 401 `{ message: "Unauthorized" }`).
*/
async function readJsonResponse(res, path, copy) {
	const status = res.status;
	const text = await res.text();
	if (text === "") throw new HttpResponseError(status === 404 || status === 405 ? `${copy.staleHub} (${path} -> HTTP ${status})` : copy.emptyResponse(path, status), status, null, res.ok);
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		throw new HttpResponseError(copy.badJson(path, text.slice(0, 160)), status, text, res.ok);
	}
	if (!res.ok) {
		const detail = parsed && typeof parsed === "object" ? "error" in parsed && typeof parsed.error === "string" && parsed.error.trim() !== "" ? parsed.error : "message" in parsed && typeof parsed.message === "string" && parsed.message.trim() !== "" ? parsed.message : "" : "";
		throw new HttpResponseError(detail ? `HTTP ${status}: ${detail}` : `HTTP ${status}`, status, parsed, false);
	}
	return {
		ok: true,
		status,
		data: parsed
	};
}
function isStrictLoopbackIpv4(host) {
	const m = /^127\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(host);
	if (!m) return false;
	return Number(m[1]) <= 255 && Number(m[2]) <= 255 && Number(m[3]) <= 255;
}
const CONTROL_CHARS_RE$1 = /[\u0000-\u001F\u007F-\u009F]/u;
/**
* Validate `hub_url` for the client panel (matching backend M-26 rules):
* empty string clears the pinned URL; otherwise requires credential-free
* `http:`/`https:` loopback (`localhost`, strict `127.x.x.x`, or `[::1]`)
* with no control characters, no wildcard hosts (`0.0.0.0`, `::`, `[::]`),
* no port `:0`, and no query string, fragment, or backslash.
*/
function isValidClientHubUrl(value) {
	if (typeof value !== "string") return false;
	if (value === "") return true;
	if (CONTROL_CHARS_RE$1.test(value)) return false;
	if (value !== value.trim()) return false;
	if (/[\\?#]/.test(value)) return false;
	const protoMatch = /^https?:\/\//i.exec(value);
	if (!protoMatch) return false;
	const authority = value.slice(protoMatch[0].length).split("/", 1)[0];
	if (!authority || /[\s@\\]/.test(authority)) return false;
	let rawHost;
	let explicitPort = null;
	if (authority.startsWith("[")) {
		const closeIdx = authority.indexOf("]");
		if (closeIdx === -1) return false;
		rawHost = authority.slice(0, closeIdx + 1).toLowerCase();
		const afterBracket = authority.slice(closeIdx + 1);
		if (afterBracket !== "") {
			const pm = /^:(\d+)$/.exec(afterBracket);
			if (!pm) return false;
			explicitPort = Number(pm[1]);
		}
	} else {
		const hostPortMatch = /^([^:]+)(?::(\d+))?$/.exec(authority);
		if (!hostPortMatch) return false;
		rawHost = hostPortMatch[1].toLowerCase();
		if (hostPortMatch[2] !== void 0) explicitPort = Number(hostPortMatch[2]);
	}
	if (explicitPort !== null && (!Number.isInteger(explicitPort) || explicitPort < 1 || explicitPort > 65535)) return false;
	if (rawHost !== "localhost" && rawHost !== "[::1]" && !isStrictLoopbackIpv4(rawHost)) return false;
	let parsed;
	try {
		parsed = new URL(value);
	} catch {
		return false;
	}
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
	if (parsed.username !== "" || parsed.password !== "") return false;
	if (parsed.search !== "" || parsed.hash !== "") return false;
	const host = parsed.hostname.toLowerCase();
	return host === "localhost" || host === "[::1]" || isStrictLoopbackIpv4(host);
}
/** True if a custom CLI command (`string` or `argv[]`) is non-empty. */
function hasCommand(cmd) {
	if (typeof cmd === "string") return cmd.trim() !== "";
	if (Array.isArray(cmd)) return cmd.length > 0 && cmd.every((part) => typeof part === "string") && cmd[0].trim() !== "";
	return false;
}
/** Format a `string` or `argv[]` command for editing in a text input without corrupting `argv[]`. */
function formatCommandForInput(cmd) {
	if (typeof cmd === "string") return cmd;
	if (Array.isArray(cmd)) return JSON.stringify(cmd);
	return "";
}
/**
* Parse a text-input command value into `string` or `argv[]` (`string[]`).
* Inputs starting with `[` are parsed strictly as JSON string arrays so argv
* boundaries are preserved accurately.
*/
function parseCommandFromInput(raw) {
	const trimmed = raw.trim();
	if (trimmed === "") return {
		ok: true,
		value: void 0
	};
	if (trimmed.startsWith("[")) {
		let parsed;
		try {
			parsed = JSON.parse(trimmed);
		} catch {
			return {
				ok: false,
				error: "invalid JSON argv[] array"
			};
		}
		if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every((part) => typeof part === "string") || parsed[0].trim() === "") return {
			ok: false,
			error: "argv[] must be a non-empty array of strings"
		};
		if (parsed.some((part) => CONTROL_CHARS_RE$1.test(part))) return {
			ok: false,
			error: "argv[] must not contain control characters"
		};
		return {
			ok: true,
			value: parsed
		};
	}
	if (CONTROL_CHARS_RE$1.test(trimmed)) return {
		ok: false,
		error: "command must not contain control characters"
	};
	return {
		ok: true,
		value: trimmed
	};
}
/** "3m4s ago"-style readable age for a timestamp (ISO string or epoch ms). */
function timeAgo(ts) {
	if (typeof ts !== "string" && typeof ts !== "number" && !(ts instanceof Date)) return "";
	if (ts === "") return "";
	const at = +new Date(ts);
	if (!Number.isFinite(at)) return "";
	const s = Math.max(0, Math.round((Date.now() - at) / 1e3));
	if (s < 60) return `${s}s`;
	if (s < 3600) return `${Math.floor(s / 60)}m`;
	return `${Math.floor(s / 3600)}h${Math.floor(s % 3600 / 60)}m`;
}
/** Ordering rank: running → orphaned → everything else (finished). */
function rankOf(j) {
	return j?.status === "running" || j?.status === "needs_input" ? 0 : j?.status === "orphaned" ? 1 : 2;
}
/**
* Fold a fresh OK /jobs snapshot into the ghost registry. Running jobs are
* (re-)registered with a fresh snapshot; a previously-running job missing
* from ORPHAN_MISSES consecutive OK snapshots becomes an orphaned ghost —
* rendered on the board instead of silently disappearing (WPC10 incident:
* a hub restart killed a running job and erased every trace of it).
* A non-OK fetch must never reach this function.
*/
function reconcileGhosts(live, ghosts, now) {
	const prev = ghosts ?? {};
	const next = {};
	const terminal = /* @__PURE__ */ new Set();
	for (const j of live ?? []) {
		if (!j || !j.id) continue;
		if (j.status === "running") next[j.id] = {
			job: j,
			lastSeenAt: now,
			misses: 0
		};
		else terminal.add(j.id);
	}
	for (const [id, g] of Object.entries(prev)) {
		if (!g || !g.job) continue;
		if (next[id] || terminal.has(id)) continue;
		const lastSeenAt = Number.isFinite(g.lastSeenAt) ? g.lastSeenAt : now;
		const prevMisses = Number.isFinite(g.misses) ? g.misses : 0;
		const misses = prevMisses + 1;
		if (prevMisses >= 2 && g.job.status === "orphaned" && g.job.orphan?.lastSeenAt === lastSeenAt) {
			next[id] = g;
			continue;
		}
		next[id] = {
			job: misses >= 2 ? {
				...g.job,
				status: "orphaned",
				orphan: {
					kind: g.job.originWriterAlive === false ? "writer-gone" : "vanished",
					origin: g.job.origin ?? null,
					lastSeenAt
				}
			} : g.job,
			lastSeenAt,
			misses
		};
	}
	const ids = Object.keys(next).sort((a, b) => next[b].lastSeenAt - next[a].lastSeenAt);
	for (const id of ids.slice(40)) delete next[id];
	const prevKeys = Object.keys(prev);
	const nextKeys = Object.keys(next);
	if (prevKeys.length === nextKeys.length) {
		let identical = true;
		for (const k of nextKeys) if (!(k in prev) || prev[k] !== next[k]) {
			identical = false;
			break;
		}
		if (identical) return prev;
	}
	return next;
}
/**
* The rows the board renders: the live snapshot plus any ghost rows (jobs the
* feed no longer lists), with running jobs whose writer process is gone
* re-labeled as orphaned — sorted running-first (running → orphaned →
* finished, newest startedAt first within each group).
*/
function displayJobs(live, ghosts) {
	const rows = [...live ?? []];
	const seen = new Set(rows.map((j) => j?.id));
	for (const [id, g] of Object.entries(ghosts ?? {})) {
		if (seen.has(id) || !g?.job) continue;
		rows.push(g.job);
	}
	return rows.map((j) => {
		if (j?.status === "running" && j.originWriterAlive === false) return {
			...j,
			status: "orphaned",
			orphan: {
				kind: "writer-gone",
				origin: j.origin ?? null
			}
		};
		return j;
	}).sort((a, b) => {
		const d = rankOf(a) - rankOf(b);
		if (d !== 0) return d;
		return +new Date(b?.startedAt ?? 0) - +new Date(a?.startedAt ?? 0);
	});
}
/** Dot color + label + tooltip for a job's status cell. */
function statusInfoOf(job, copy) {
	const st = job?.status;
	if (st === "orphaned") {
		if (job.orphan?.kind === "writer-gone") return {
			color: "#f0883e",
			label: copy.statusOrphaned,
			title: copy.orphanWriterGone(job.orphan?.origin ?? job.origin ?? "?")
		};
		return {
			color: "#f0883e",
			label: copy.statusOrphaned,
			title: copy.orphanVanished(timeAgo(job.orphan?.lastSeenAt) || "…")
		};
	}
	if (st === "running") {
		if (job.liveness === "stalled") {
			const last = job.activityLastEventAt ? timeAgo(job.activityLastEventAt) : "";
			return {
				color: "#d29922",
				label: copy.statusStalled,
				title: copy.stalledTip(last)
			};
		}
		if (job.originShardUpdatedAt) {
			const mins = Math.floor((Date.now() - +new Date(job.originShardUpdatedAt)) / 6e4);
			if (mins >= 5) return {
				color: mins >= 10 ? "#d29922" : "#4a9eff",
				label: copy.statusRunning,
				title: copy.shardStale(mins)
			};
		}
		return {
			color: "#4a9eff",
			label: copy.statusRunning,
			title: copy.statusTitle(st)
		};
	}
	if (st === "done") return {
		color: "#3fb950",
		label: copy.statusDone,
		title: copy.statusTitle(st)
	};
	if (st === "needs_input") return {
		color: "#d29922",
		label: copy.statusNeedsInput,
		title: copy.statusNeedsInput
	};
	if (st === "cancelled") return {
		color: "#f85149",
		label: copy.statusCancelled,
		title: copy.statusTitle(st)
	};
	return {
		color: "#f85149",
		label: copy.statusFailed,
		title: copy.statusTitle(st ?? "?")
	};
}
/**
* Stable localStorage key for a workspace path (FNV-1a 32-bit → hex): the
* panel keys per-workspace collapse state by this, so paths never leak into
* storage keys and survive path reordering.
*/
function workspaceKey(cwd) {
	let h = 2166136261;
	const s = cwd == null || cwd === "" ? "\0" : String(cwd);
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 16777619) >>> 0;
	}
	return "w" + h.toString(16).padStart(8, "0");
}
/** Directory basename for the group header ("/a/b/c/" → "c", "/" → "/", "D:\\" → "D:\\", null → ''). */
function basenameOf(cwd) {
	if (cwd == null || cwd === "") return "";
	const s = String(cwd);
	if (/^\/+$/.test(s)) return "/";
	const driveRoot = /^([a-zA-Z]:)[\\/]*$/.exec(s);
	if (driveRoot) return `${driveRoot[1]}\\`;
	const trimmed = s.replace(/[/\\]+$/, "");
	const i = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
	return i < 0 ? trimmed : trimmed.slice(i + 1);
}
/**
* Abbreviated full path for the group header: $HOME collapses to ~, and a
* still-too-long result is middle-ellipsized with both head and tail kept.
* `home` is optional — browsers cannot read $HOME, so the panel calls this
* without it and gets the middle-ellipsis behavior alone.
*/
function abbrevPath(p, home) {
	let s = String(p ?? "");
	if (home) {
		let hRaw = String(home);
		if (!/^([a-zA-Z]:)?[\\/]+$/.test(hRaw)) hRaw = hRaw.replace(/[/\\]+$/, "");
		const normCmp = (v) => {
			const n = v.replace(/\\/g, "/");
			return /^[a-zA-Z]:/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
		};
		const sCmp = normCmp(s);
		const hCmp = normCmp(hRaw);
		if (sCmp === hCmp) return "~";
		if (hCmp && !hCmp.endsWith("/") && sCmp.startsWith(hCmp + "/")) s = "~" + s.slice(hRaw.length);
	}
	if (s.length <= 44) return s;
	return s.slice(0, 16) + "…" + s.slice(-26);
}
/**
* WPC13 workspace grouping: every job row under its cwd; rows without a cwd
* collect in the trailing null-cwd group. Groups are sorted by path, and
* within a group running rows come first (running → orphaned → finished,
* newest startedAt first) — the finished ones feed the "已结束 (n)" fold.
* Non-job feed entries (kind: "cwd-lock" status rows) are skipped.
*/
function groupJobs(rows) {
	const byCwd = /* @__PURE__ */ new Map();
	const none = [];
	for (const j of rows ?? []) {
		if (!j || j.kind === "cwd-lock") continue;
		const cwd = j.cwd ? String(j.cwd) : null;
		const list = cwd === null ? none : byCwd.get(cwd) ?? [];
		if (cwd !== null) byCwd.set(cwd, list);
		list.push(j);
	}
	const sortJobs = (jobs) => jobs.sort((a, b) => {
		const d = rankOf(a) - rankOf(b);
		if (d !== 0) return d;
		return +new Date(b.startedAt ?? 0) - +new Date(a.startedAt ?? 0);
	});
	const groups = [...byCwd.entries()].map(([cwd, jobs]) => ({
		cwd,
		jobs: sortJobs(jobs)
	})).sort((a, b) => a.cwd.localeCompare(b.cwd));
	if (none.length > 0) groups.push({
		cwd: null,
		jobs: sortJobs(none)
	});
	return groups;
}
/**
* WPC13 lock view: which cwd is held by whom, feeding the group-header badge.
* Primary source: kind:"cwd-lock" status entries (holder = jobId / backend /
* mode / startedAt, as dsh_worker_status lists them). The panel's /jobs feed
* does not carry those rows yet, so a running job row is the fallback
* derivation — a running job occupying a cwd is exactly what the advisory
* lock refuses a second dispatch for (the same view the deleted
* held-workspaces card used).
*/
function workspaceLocks(rows) {
	const locks = [];
	const seen = /* @__PURE__ */ new Set();
	for (const j of rows ?? []) {
		if (!j || !j.cwd) continue;
		if (j.kind === "cwd-lock") {
			if (!j.holder) continue;
			const key = `lock:${j.cwd}:${j.holder.jobId ?? ""}`;
			if (seen.has(key)) continue;
			seen.add(key);
			locks.push({
				cwd: String(j.cwd),
				holder: j.holder
			});
			continue;
		}
		if (j.status === "running") {
			const key = `job:${j.cwd}:${j.id ?? ""}`;
			if (seen.has(key)) continue;
			seen.add(key);
			locks.push({
				cwd: String(j.cwd),
				holder: {
					jobId: j.id,
					backend: j.backend ?? j.mode,
					mode: j.mode,
					startedAt: j.startedAt,
					cwd: String(j.cwd)
				}
			});
		}
	}
	return locks;
}
/** "7m42s"-style running age since startedAt (epoch ms or ISO), computed against `now`. */
function lockAge(startedAt, now) {
	if (typeof startedAt !== "string" && typeof startedAt !== "number" && !(startedAt instanceof Date)) return "";
	if (startedAt === "") return "";
	const at = +new Date(startedAt);
	if (!Number.isFinite(at)) return "";
	const s = Math.max(0, Math.round(((now ?? Date.now()) - at) / 1e3));
	return s >= 60 ? `${Math.floor(s / 60)}m${s % 60}s` : `${s}s`;
}
/**
* Compact lock badge for a workspace group header: "🔒 backend · 7m42s" with
* the old held-workspaces explanation moved into the title. Returns null when
* the workspace is free (or has no path). The age is derived from the
* holder's startedAt, so it ticks on every panel refresh.
*/
function lockBadgeOf(locks, cwd, copy, now) {
	if (cwd === null) return null;
	const lock = (locks ?? []).find((l) => l.cwd === cwd);
	if (!lock) return null;
	const { holder } = lock;
	return {
		text: `🔒 ${holder?.backend ?? "?"} · ${lockAge(holder?.startedAt, now)}`,
		title: copy?.lockBadgeTip?.(holder) ?? ""
	};
}
/**
* The pid/pgid pair recorded on a job snapshot, or null when absent or
* invalid. pid must be a positive integer; a present pgid must be one too.
* Hub jobs never carry a pid, so their tombstones derive nothing here.
*/
function ghostPidOf(job) {
	if (!job || typeof job !== "object") return null;
	const pid = job.pid;
	if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) return null;
	const pgid = job.pgid;
	if (pgid === void 0 || pgid === null) return {
		pid,
		pgid: null
	};
	if (typeof pgid !== "number" || !Number.isInteger(pgid) || pgid <= 0) return null;
	return {
		pid,
		pgid
	};
}
/**
* Badge/button derivation for an orphaned ghost row: only an affirmative
* proc-alive probe shows the "process still alive" badge and the kill
* button. No pid, no probe yet, a failed probe (alive: null = probe error /
* hub unreachable / stale hub) or a dead-process probe all hide it, so the
* row stays a plain tombstone. A probe failure must never look like a dead
* process, and a dead process never gets a kill button.
*/
function procBadgeOf(job, probe) {
	if (!job || job.status !== "orphaned") return null;
	const p = ghostPidOf(job);
	if (!p) return null;
	if (!probe || typeof probe.alive !== "boolean" || !probe.alive) return null;
	return p;
}
/**
* Which orphaned ghosts are due for a fresh proc-alive probe: pid-carrying
* tombstones whose last probe attempt (probedAt, keyed by job id) is older
* than PROC_PROBE_INTERVAL_MS. Keeps the per-refresh probe storm down to at
* most one request per ghost per interval, batched by the caller.
*/
function dueProcProbes(ghosts, probedAt, now) {
	const out = [];
	for (const [id, g] of Object.entries(ghosts ?? {})) {
		if (!g?.job || g.job.status !== "orphaned") continue;
		const p = ghostPidOf(g.job);
		if (!p) continue;
		const at = probedAt?.[id];
		if (Number.isFinite(at) && now - at < 1e4) continue;
		out.push({
			id,
			...p
		});
	}
	return out;
}
/** Prefix the hub puts in front of the session UUID ("session-<uuid>"). */
const SESSION_ID_PREFIX = "session-";
/** How many characters of the session body survive into the compact display id. */
const SESSION_SHORT_LEN = 8;
/**
* Compact display id for a persistent session: the `session-` prefix is
* dropped and the first 8 characters of what remains are kept
* ("session-9f3c1a7e-…" → "9f3c1a7e"). Anything else (another id shape, an
* empty value, null/undefined) degrades to the first 8 characters of the raw
* string, and an empty input is just ''. Callers must keep the FULL id in a
* tooltip/title: this value is for display only and is not an address.
*/
function shortSessionId(id) {
	const raw = id === null || id === void 0 ? "" : String(id);
	if (raw === "") return "";
	return (raw.startsWith(SESSION_ID_PREFIX) ? raw.slice(8) : raw).slice(0, SESSION_SHORT_LEN);
}
/**
* Per-turn badge for a persistent session row: "↻ <shortSessionId> #<turn>".
* Empty string for everything else, so one-shot rows render exactly as before:
* a non-persistent job, a persistent job whose turn index is null/undefined
* (the record exists but no turn ran yet) or a job without a session id.
* `turnIndex` is tested with `!= null`, never for truthiness — turn 0 is a
* legitimate value in the persisted record even though turns start at 1.
*/
function sessionTagOf(job) {
	if (!job || job.persistent !== true) return "";
	const turn = job.turnIndex;
	if (turn === null || turn === void 0) return "";
	const short = shortSessionId(job.sessionId);
	if (short === "") return "";
	return `↻ ${short} #${turn}`;
}
/**
* Outcome of one `POST /sessions/:id/close`, as the panel must report it.
*
* A close either closes or fails VISIBLY, so the refusal message is returned
* for every non-success shape that can reach here:
*   - a thrown/rejected request (no body at all) → `fallback`,
*   - `{ ok: false, error }` (the hub's uniform refusal envelope) → its `error`,
*   - `{ ok: true, closed: false }` → treated as a REFUSAL, not a success: the
*     route answered but the session was not closed, which must never be
*     reported as done.
* Only `ok` truthy AND `closed` not literally false counts as closed.
*/
function closeOutcomeOf(body, fallback) {
	if (!body || typeof body !== "object") return {
		closed: false,
		error: fallback
	};
	const b = body;
	if (b.closed === false) return {
		closed: false,
		error: String(b.error ?? "closed: false")
	};
	if (b.ok === false) return {
		closed: false,
		error: String(b.error ?? fallback)
	};
	if (b.ok !== true) return {
		closed: false,
		error: fallback
	};
	return {
		closed: true,
		error: ""
	};
}
/**
* Session-grouped view of the jobs board (opt-in persistent sessions). The
* board keeps its WPC13 workspace grouping: this runs per workspace group, over
* the same rank-ordered slice the panel already splits into running / finished
* rows, and it does NOT re-sort that input — the panel's existing ordering
* semantics are the input contract.
*
* Returned shape (deterministic, no timestamps of its own):
*   {
*     sessions: SessionJobGroup[],            // first-appearance order
*     loose:    JobRecord[],                  // one-shot rows + persistent rows
*                                             //   without a sessionId, input order
*     order:    SessionGroupedEntry[],        // one pass over `jobs`: every
*                                             //   loose row in place, and each
*                                             //   session block once, at the
*                                             //   position of its first turn
*   }
* Insertion order is stable across polls for the same live set: a session block
* is anchored to its first-appearing turn and a session's own turns are ordered
* by turn index, so a re-poll that merely refreshes fields cannot churn either
* the block order or the row order inside a block. React keys must be the
* `sessionId` (and the job id inside a block), never the array index.
*
* Non-job feed entries (kind: "cwd-lock" status rows) are skipped, exactly as
* groupJobs skips them.
*/
function groupJobsBySession(jobs) {
	const bySession = /* @__PURE__ */ new Map();
	const loose = [];
	const anchor = [];
	const seenAnchor = /* @__PURE__ */ new Set();
	for (const j of jobs ?? []) {
		if (!j || j.kind === "cwd-lock") continue;
		const sid = j.persistent === true && j.sessionId != null && j.sessionId !== "" ? String(j.sessionId) : "";
		if (sid === "") {
			loose.push(j);
			anchor.push({ job: j });
			continue;
		}
		const list = bySession.get(sid) ?? [];
		list.push(j);
		bySession.set(sid, list);
		if (!seenAnchor.has(sid)) {
			seenAnchor.add(sid);
			anchor.push({ sessionId: sid });
		}
	}
	const turnOf = (j) => typeof j?.turnIndex === "number" && Number.isFinite(j.turnIndex) ? j.turnIndex : null;
	const sessions = [];
	const byId = /* @__PURE__ */ new Map();
	const order = [];
	for (const a of anchor) {
		if ("job" in a) {
			order.push({
				kind: "loose",
				job: a.job
			});
			continue;
		}
		const turns = [...bySession.get(a.sessionId) ?? []];
		turns.sort((x, y) => {
			const tx = turnOf(x);
			const ty = turnOf(y);
			if (tx === null && ty === null) return 0;
			if (tx === null) return 1;
			if (ty === null) return -1;
			return tx - ty;
		});
		const numeric = turns.map(turnOf).filter((n) => n !== null);
		const group = {
			sessionId: a.sessionId,
			short: shortSessionId(a.sessionId),
			turns,
			lastTurnIndex: numeric.length > 0 ? numeric[numeric.length - 1] : null,
			active: turns.some((t) => t?.status === "running" || t?.status === "needs_input")
		};
		sessions.push(group);
		byId.set(a.sessionId, group);
		order.push({
			kind: "session",
			session: group
		});
	}
	return {
		sessions,
		loose,
		order
	};
}
//#endregion
//#region src/client/styles.ts
const API = "/_dsh/dsh-crew";
const S = {
	section: {
		margin: "8px 0 -2px",
		fontSize: 13,
		fontWeight: 600,
		opacity: .9
	},
	group: {
		margin: "4px 0 -3px",
		fontSize: 12,
		opacity: .55
	},
	block: {
		border: "1px solid rgba(128,128,128,0.22)",
		borderRadius: 10,
		padding: "11px 14px 13px",
		display: "flex",
		flexDirection: "column",
		gap: 10
	},
	blockGrid: {
		display: "grid",
		gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
		gap: "12px 14px",
		alignItems: "end"
	},
	settingTitle: {
		fontWeight: 600,
		fontSize: 13
	},
	settingDesc: {
		fontSize: 11.5,
		opacity: .6,
		marginTop: 2,
		lineHeight: 1.5
	},
	card: {
		border: "1px solid rgba(128,128,128,0.22)",
		borderRadius: 8,
		padding: "10px 14px",
		display: "flex",
		alignItems: "center",
		gap: 10,
		flexWrap: "wrap"
	},
	grid: {
		border: "1px solid rgba(128,128,128,0.22)",
		borderRadius: 8,
		padding: "12px 14px",
		display: "grid",
		gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
		gap: "12px 14px",
		alignItems: "end"
	},
	btn: {
		padding: "4px 12px",
		borderRadius: 6,
		border: "1px solid rgba(128,128,128,0.35)",
		background: "transparent",
		color: "inherit",
		cursor: "pointer",
		fontSize: 12.5
	},
	chip: (on) => ({
		fontSize: 11.5,
		padding: "1px 8px",
		borderRadius: 99,
		border: "1px solid",
		borderColor: on ? "rgba(63,185,80,0.5)" : "rgba(128,128,128,0.35)",
		color: on ? "#3fb950" : "inherit",
		opacity: on ? 1 : .55
	}),
	field: {
		display: "flex",
		flexDirection: "column",
		gap: 3
	},
	fieldLabel: {
		fontSize: 11,
		opacity: .6
	},
	input: {
		padding: "3px 8px",
		borderRadius: 5,
		border: "1px solid rgba(128,128,128,0.35)",
		background: "transparent",
		color: "inherit",
		fontSize: 12.5
	},
	cell: {
		padding: "5px 10px 5px 0",
		borderBottom: "1px solid rgba(128,128,128,0.16)",
		textAlign: "left",
		verticalAlign: "top"
	},
	tight: {
		padding: "5px 8px 5px 0",
		borderBottom: "1px solid rgba(128,128,128,0.16)",
		textAlign: "left",
		verticalAlign: "top",
		whiteSpace: "nowrap",
		overflow: "hidden",
		textOverflow: "ellipsis"
	},
	mono: {
		fontFamily: "ui-monospace, Menlo, monospace",
		fontSize: 12,
		fontVariantNumeric: "tabular-nums"
	},
	hintBox: {
		fontSize: 11.5,
		opacity: .72,
		padding: "7px 10px",
		borderRadius: 6,
		border: "1px dashed rgba(128,128,128,0.28)",
		lineHeight: 1.5
	}
};
const COLLAPSE_PREFIX = "dsh-crew.settings.collapse.";
const WS_COLLAPSE_PREFIX = "dsh-crew.jobs.collapse.";
const collapseSessionMemory = {};
const failedCollapseStorageByKey = {};
function safeLocalStorage() {
	try {
		return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
	} catch {
		return null;
	}
}
function readCollapsed(key, defaultCollapsed = false) {
	const storage = safeLocalStorage();
	if (!storage || failedCollapseStorageByKey[key] === storage) return collapseSessionMemory[key] ?? defaultCollapsed;
	let stored = null;
	try {
		stored = storage.getItem(key);
	} catch {}
	if (stored === "1") return true;
	if (stored === "0") return false;
	return collapseSessionMemory[key] ?? defaultCollapsed;
}
function persistCollapsed(key, collapsed) {
	const storage = safeLocalStorage();
	collapseSessionMemory[key] = collapsed;
	if (!storage) return;
	try {
		storage.setItem(key, collapsed ? "1" : "0");
		delete failedCollapseStorageByKey[key];
	} catch {
		failedCollapseStorageByKey[key] = storage;
	}
}
/** Section open state + toggle, persisted under dsh-crew.settings.collapse.<section>. */
function useCollapseSection(section, defaultCollapsed = false) {
	const [collapsed, setCollapsed] = (0, react.useState)(() => readCollapsed(COLLAPSE_PREFIX + section, defaultCollapsed));
	return [collapsed, (0, react.useCallback)(() => {
		const next = !collapsed;
		setCollapsed(next);
		persistCollapsed(COLLAPSE_PREFIX + section, next);
	}, [section, collapsed])];
}
/** Per-workspace job-group collapse, persisted under dsh-crew.jobs.collapse.<workspaceKey> (WPC13). */
function useWorkspaceCollapse(wsKey) {
	const [collapsed, setCollapsed] = (0, react.useState)(() => readCollapsed(WS_COLLAPSE_PREFIX + wsKey));
	return [collapsed, (0, react.useCallback)(() => {
		const next = !collapsed;
		setCollapsed(next);
		persistCollapsed(WS_COLLAPSE_PREFIX + wsKey, next);
	}, [wsKey, collapsed])];
}
const GHOST_STORE_KEY = "dsh-crew.jobs.ghosts";
const FORBIDDEN_OBJECT_KEYS = /* @__PURE__ */ new Set([
	"__proto__",
	"constructor",
	"prototype"
]);
let ghostSessionMemory = {};
let failedGhostStorageRef = null;
function isValidGhostEntry(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const entry = value;
	if (!entry.job || typeof entry.job !== "object" || Array.isArray(entry.job)) return false;
	const job = entry.job;
	if (typeof job.id !== "string" || job.id === "") return false;
	if (typeof job.status !== "string" || job.status === "") return false;
	if (typeof entry.lastSeenAt !== "number" || !Number.isFinite(entry.lastSeenAt)) return false;
	if (typeof entry.misses !== "number" || !Number.isFinite(entry.misses) || entry.misses < 0) return false;
	return true;
}
function cloneJobRecord(job) {
	return {
		...job,
		...job.orphan ? { orphan: { ...job.orphan } } : {},
		...job.tokens ? { tokens: { ...job.tokens } } : {},
		...Array.isArray(job.questions) ? { questions: job.questions.map((q) => ({ ...q })) } : {},
		...job.holder ? { holder: { ...job.holder } } : {}
	};
}
function sanitizeGhosts(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const out = {};
	for (const [k, v] of Object.entries(raw)) {
		if (k === "" || FORBIDDEN_OBJECT_KEYS.has(k) || !isValidGhostEntry(v)) continue;
		out[k] = {
			job: cloneJobRecord(v.job),
			lastSeenAt: v.lastSeenAt,
			misses: v.misses
		};
	}
	return out;
}
function readGhosts() {
	const storage = safeLocalStorage();
	if (!storage || storage === failedGhostStorageRef) return sanitizeGhosts(ghostSessionMemory);
	try {
		const raw = storage.getItem(GHOST_STORE_KEY);
		if (!raw) return {};
		return sanitizeGhosts(JSON.parse(raw));
	} catch {
		return sanitizeGhosts(ghostSessionMemory);
	}
}
function writeGhosts(ghosts) {
	const clean = sanitizeGhosts(ghosts);
	const storage = safeLocalStorage();
	if (!storage) {
		ghostSessionMemory = clean;
		return;
	}
	try {
		storage.setItem(GHOST_STORE_KEY, JSON.stringify(clean));
		failedGhostStorageRef = null;
		ghostSessionMemory = clean;
	} catch {
		failedGhostStorageRef = storage;
		ghostSessionMemory = clean;
	}
}
function sourceLabel(source) {
	if (source === "claude-code") return "CC";
	if (source === "codex") return "Codex";
	if (source === "api" || source === void 0) return "API";
	return source;
}
function elapsed(startedAt, endedAt) {
	if (startedAt === void 0 || startedAt === null || startedAt === "") return "-";
	const startMs = +new Date(startedAt);
	if (!Number.isFinite(startMs)) return "-";
	const endMs = endedAt !== void 0 && endedAt !== null && endedAt !== "" ? +new Date(endedAt) : Date.now();
	if (!Number.isFinite(endMs)) return "-";
	const s = Math.max(0, Math.round((endMs - startMs) / 1e3));
	return s >= 60 ? `${Math.floor(s / 60)}m${s % 60}s` : `${s}s`;
}
function ktok(n) {
	return n >= 1e3 ? `${Math.round(n / 100) / 10}k` : `${n}`;
}
//#endregion
//#region src/client/components/ActiveSessionsPanel.tsx
function ActiveSessionsPanel({ copy, sessions, sessionsLoaded, sessionsLoading = false, sessionsError, sessionCloseError, setSessionCloseError, closingSessions, refreshSessions, closeSession }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: {
				...S.card,
				padding: "9px 12px",
				gap: 8
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						fontWeight: 600,
						fontSize: 13
					},
					children: copy.sessionsTitle
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { ...S.chip(sessions.length > 0) },
					children: sessions.length
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					disabled: sessionsLoading,
					style: {
						...S.btn,
						padding: "2px 9px",
						fontSize: 11.5,
						opacity: sessionsLoading ? .5 : 1,
						cursor: sessionsLoading ? "not-allowed" : "pointer"
					},
					title: copy.sessionsRefresh,
					onClick: () => {
						refreshSessions();
					},
					children: "↻"
				})
			]
		}),
		sessionsError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: {
				fontSize: 11.5,
				color: "#f85149"
			},
			children: copy.sessionsLoadFailed(sessionsError)
		}),
		sessionCloseError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "alert",
			style: {
				fontSize: 11.5,
				color: "#f85149",
				display: "flex",
				alignItems: "center",
				gap: 8,
				flexWrap: "wrap"
			},
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: sessionCloseError }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				style: {
					...S.btn,
					padding: "1px 8px",
					fontSize: 11,
					opacity: .75
				},
				title: copy.sessionCloseErrorDismiss,
				onClick: () => setSessionCloseError(""),
				children: copy.sessionCloseErrorDismiss
			})]
		}),
		sessions.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: {
				fontSize: 12,
				opacity: .55
			},
			children: sessionsLoaded ? copy.sessionsEmpty : copy.working
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: { overflowX: "auto" },
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
				style: {
					borderCollapse: "collapse",
					width: "100%",
					tableLayout: "fixed",
					minWidth: 720
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("colgroup", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 92 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 190 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 170 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 64 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 82 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 76 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 126 } })
					] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: [
						copy.sessionCol.id,
						copy.sessionCol.cwd,
						copy.sessionCol.tier,
						copy.sessionCol.turns,
						copy.sessionCol.status,
						copy.sessionCol.lastActive,
						copy.sessionCol.actions
					].map((h, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
						style: {
							...S.tight,
							fontSize: 11,
							opacity: .55,
							fontWeight: 500
						},
						children: h
					}, i)) }) }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: sessions.map((sn) => {
						const sid = String(sn?.session_id ?? "");
						const worktree = sn?.isolation === "git-worktree";
						const stLabel = copy.sessionStatus[String(sn?.status ?? "")] ?? String(sn?.status ?? "?");
						const turns = Number(sn?.turns);
						const lastActive = timeAgo(sn?.last_active_iso);
						const tierLabel = `${sn?.tier ?? "?"}${sn?.model ? ` / ${sn.model}` : ""}`;
						const tierTitle = [
							tierLabel,
							sn?.provider,
							sn?.preset
						].filter(Boolean).join(" · ");
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: {
									...S.tight,
									...S.mono
								},
								title: sid,
								children: shortSessionId(sid)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: {
									...S.tight,
									...S.mono
								},
								title: String(sn?.cwd ?? ""),
								children: abbrevPath(sn?.cwd)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: {
									...S.tight,
									...S.mono,
									maxWidth: 180,
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap"
								},
								title: tierTitle,
								children: tierLabel
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: {
									...S.tight,
									...S.mono
								},
								children: Number.isFinite(turns) ? copy.sessionTurns(turns) : "-"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: S.tight,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									style: {
										color: sn?.status === "running" ? "#4a9eff" : sn?.status === "closed" ? "#f85149" : "#3fb950",
										fontSize: 11
									},
									children: ["● ", stLabel]
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: {
									...S.tight,
									...S.mono
								},
								title: String(sn?.last_active_iso ?? ""),
								children: lastActive || "-"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
								style: {
									...S.tight,
									whiteSpace: "normal"
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									style: {
										display: "inline-flex",
										alignItems: "center",
										gap: 6,
										flexWrap: "wrap"
									},
									children: [worktree && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										title: copy.sessionWorktreeTip(String(sn?.worktree_path ?? ""), sn?.degraded_from),
										style: {
											fontSize: 11,
											padding: "0 7px",
											borderRadius: 99,
											border: "1px solid rgba(210,153,34,0.5)",
											color: "#d29922",
											whiteSpace: "nowrap"
										},
										children: copy.sessionWorktreeBadge
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: !!closingSessions[sid],
										title: copy.sessionCloseConfirm(sid),
										style: {
											...S.btn,
											padding: "1px 8px",
											fontSize: 11.5,
											opacity: closingSessions[sid] ? .5 : .9
										},
										onClick: () => {
											closeSession(sid);
										},
										children: closingSessions[sid] ? copy.sessionClosing : copy.sessionClose
									})]
								})
							})
						] }, sid || String(sn?.cwd ?? ""));
					}) })
				]
			})
		})
	] });
}
//#endregion
//#region src/hub-profile.mjs
const HUB_PROFILE_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/;
/**
* @param {unknown} value
* @returns {value is string}
*/
function isValidHubProfile(value) {
	return typeof value === "string" && HUB_PROFILE_RE.test(value) && !value.includes("..");
}
//#endregion
//#region src/client/types.ts
function errorMessage(e) {
	if (e instanceof Error) return e.message;
	if (typeof e === "object" && e !== null && "message" in e) return String(e.message);
	return String(e);
}
const TIMEOUT_MAX = 7200;
const IDLE_MINUTES_MAX = 1440;
const HUB_IDLE_MAX = 86400;
function mergeServerWithPending(serverConfig, currentConfig, fieldSeq, settledSeq) {
	if (!currentConfig) return serverConfig;
	const merged = { ...serverConfig };
	const currentRec = currentConfig;
	for (const key of Object.keys(fieldSeq)) {
		const kSeq = fieldSeq[key];
		if (kSeq !== void 0 && kSeq > settledSeq) merged[key] = currentRec[key];
	}
	return merged;
}
function rollbackFailedFields(currentConfig, committedConfig, patch, fieldSeq, failedSeq) {
	if (!currentConfig || !committedConfig) return currentConfig;
	let changed = false;
	const next = { ...currentConfig };
	const committedRec = committedConfig;
	for (const key of Object.keys(patch)) {
		if (fieldSeq[key] !== failedSeq) continue;
		changed = true;
		if (key in committedRec) next[key] = committedRec[key];
		else delete next[key];
	}
	return changed ? next : currentConfig;
}
function useCrewConfig({ copy, post, setNotice, showNotice }) {
	const [config, setConfigState] = (0, react.useState)(null);
	const [hubUrl, setHubUrl] = (0, react.useState)(null);
	const configRef = (0, react.useRef)(null);
	const committedConfigRef = (0, react.useRef)(null);
	const patchSeqRef = (0, react.useRef)(0);
	const fieldSeqRef = (0, react.useRef)({});
	const inFlightSeqsRef = (0, react.useRef)(/* @__PURE__ */ new Set());
	const failedFieldErrorsRef = (0, react.useRef)({});
	const noticeTimerRef = (0, react.useRef)(null);
	(0, react.useEffect)(() => {
		configRef.current = config;
	}, [config]);
	(0, react.useEffect)(() => () => {
		if (noticeTimerRef.current !== null) {
			clearTimeout(noticeTimerRef.current);
			noticeTimerRef.current = null;
		}
	}, []);
	const notifyTimed = (0, react.useCallback)((msg, autoClearMs) => {
		if (showNotice) {
			showNotice(msg, autoClearMs);
			return;
		}
		if (noticeTimerRef.current !== null) {
			clearTimeout(noticeTimerRef.current);
			noticeTimerRef.current = null;
		}
		setNotice(msg);
		if (autoClearMs && autoClearMs > 0) noticeTimerRef.current = setTimeout(() => {
			noticeTimerRef.current = null;
			setNotice("");
		}, autoClearMs);
	}, [setNotice, showNotice]);
	const setConfig = (0, react.useCallback)((updater) => {
		setConfigState((prev) => {
			const next = typeof updater === "function" ? updater(prev) : updater;
			configRef.current = next;
			return next;
		});
	}, []);
	/** Record the authoritative config returned by the hub (GET/POST /config). */
	const setCommittedConfig = (0, react.useCallback)((serverConfig, settledSeq) => {
		committedConfigRef.current = serverConfig;
		setConfigState((prev) => {
			const next = settledSeq !== void 0 ? mergeServerWithPending(serverConfig, prev, fieldSeqRef.current, settledSeq) : serverConfig;
			configRef.current = next;
			return next;
		});
	}, []);
	const configSaveChainRef = (0, react.useRef)(Promise.resolve());
	const [timeoutDraft, setTimeoutDraft] = (0, react.useState)(null);
	const [timeoutError, setTimeoutError] = (0, react.useState)("");
	const [idleMinutesDraft, setIdleMinutesDraft] = (0, react.useState)(null);
	const [idleMinutesError, setIdleMinutesError] = (0, react.useState)("");
	const [hubIdleDraft, setHubIdleDraft] = (0, react.useState)(null);
	const [hubIdleError, setHubIdleError] = (0, react.useState)("");
	const [hubProfileDraft, setHubProfileDraft] = (0, react.useState)(null);
	const [hubProfileError, setHubProfileError] = (0, react.useState)("");
	const [hubBootDraft, setHubBootDraft] = (0, react.useState)(null);
	const [hubBootError, setHubBootError] = (0, react.useState)("");
	const [hubUrlDraft, setHubUrlDraft] = (0, react.useState)(null);
	const [hubUrlError, setHubUrlError] = (0, react.useState)("");
	const getFieldSaveError = (0, react.useCallback)((keys) => {
		for (const k of keys) {
			const rec = failedFieldErrorsRef.current[k];
			if (rec?.error) return rec.error;
		}
		return null;
	}, []);
	const getPendingFieldSeqs = (0, react.useCallback)((keys) => {
		const out = {};
		for (const k of keys) {
			const seq = fieldSeqRef.current[k];
			if (seq !== void 0 && inFlightSeqsRef.current.has(seq)) out[k] = seq;
		}
		return out;
	}, []);
	const getFailedFieldErrorForSeqs = (0, react.useCallback)((seqs) => {
		for (const key of Object.keys(seqs)) {
			const targetSeq = seqs[key];
			const rec = failedFieldErrorsRef.current[key];
			if (targetSeq !== void 0 && rec && rec.seq === targetSeq) return rec.error;
		}
		return null;
	}, []);
	const rollbackFields = (0, react.useCallback)((patch, failedSeq) => {
		setConfig((prev) => rollbackFailedFields(prev, committedConfigRef.current, patch, fieldSeqRef.current, failedSeq));
	}, [setConfig]);
	const applyPatch = (0, react.useCallback)((patch) => {
		const seq = ++patchSeqRef.current;
		const keys = Object.keys(patch);
		for (const key of keys) fieldSeqRef.current[key] = seq;
		inFlightSeqsRef.current.add(seq);
		let outcome = {
			ok: false,
			error: "save failed"
		};
		const run = configSaveChainRef.current.then(async () => {
			try {
				const r = await post("/config", patch);
				if (r.ok && r.config) {
					for (const key of keys) if (fieldSeqRef.current[key] === seq) delete failedFieldErrorsRef.current[key];
					setCommittedConfig(r.config, seq);
					notifyTimed(copy.saved, 1500);
					outcome = {
						ok: true,
						config: r.config
					};
				} else {
					const msg = String(r.error ?? "save failed");
					for (const key of keys) if (fieldSeqRef.current[key] === seq) failedFieldErrorsRef.current[key] = {
						seq,
						error: msg
					};
					rollbackFields(patch, seq);
					notifyTimed(copy.saveFailed(msg));
					outcome = {
						ok: false,
						error: msg
					};
				}
			} catch (e) {
				const msg = errorMessage(e);
				for (const key of keys) if (fieldSeqRef.current[key] === seq) failedFieldErrorsRef.current[key] = {
					seq,
					error: msg
				};
				rollbackFields(patch, seq);
				notifyTimed(copy.saveFailed(msg));
				outcome = {
					ok: false,
					error: msg
				};
			} finally {
				inFlightSeqsRef.current.delete(seq);
			}
		});
		configSaveChainRef.current = run;
		return run.then(() => outcome);
	}, [
		post,
		copy,
		notifyTimed,
		setCommittedConfig,
		rollbackFields
	]);
	/** Selects & checkboxes: apply immediately with rollback on save error. */
	const field = (0, react.useCallback)((key, value) => {
		setConfig((c) => c ? {
			...c,
			[key]: value
		} : c);
		applyPatch({ [key]: value });
	}, [applyPatch, setConfig]);
	/** Default per-job timeout (seconds, 60..7200). */
	const timeoutSaved = (() => {
		const n = Number(config?.default_timeout_seconds);
		return Number.isFinite(n) ? n : 1800;
	})();
	const commitTimeout = () => {
		if (timeoutDraft === null) return;
		const raw = timeoutDraft.trim();
		if (raw === "") {
			setTimeoutDraft(null);
			setTimeoutError("");
			return;
		}
		const n = Number(raw);
		if (!Number.isInteger(n) || n < 60 || n > 7200) {
			setTimeoutError(copy.timeoutInvalid(60, TIMEOUT_MAX));
			return;
		}
		setTimeoutError("");
		setTimeoutDraft(null);
		if (n === timeoutSaved) return;
		setConfig((c) => c ? {
			...c,
			default_timeout_seconds: n
		} : c);
		applyPatch({ default_timeout_seconds: n });
	};
	/** Persistent-session idle timeout (minutes, 1..1440). */
	const idleMinutesSaved = (() => {
		const n = Number(config?.persistent_session_idle_timeout_minutes);
		return Number.isFinite(n) ? n : 30;
	})();
	const commitIdleMinutes = () => {
		if (idleMinutesDraft === null) return;
		const raw = idleMinutesDraft.trim();
		if (raw === "") {
			setIdleMinutesDraft(null);
			setIdleMinutesError("");
			return;
		}
		const n = Number(raw);
		if (!Number.isInteger(n) || n < 1 || n > 1440) {
			setIdleMinutesError(copy.persistentIdleInvalid(1, IDLE_MINUTES_MAX));
			return;
		}
		setIdleMinutesError("");
		setIdleMinutesDraft(null);
		if (n === idleMinutesSaved) return;
		setConfig((c) => c ? {
			...c,
			persistent_session_idle_timeout_minutes: n
		} : c);
		applyPatch({ persistent_session_idle_timeout_minutes: n });
	};
	/** `hub_idle_shutdown_sec` bounds the hub clamps to (0..86400; 0 disables). */
	const hubIdleSaved = (() => {
		const raw = config?.hub_idle_shutdown_sec;
		if (raw === null || raw === void 0 || String(raw).trim() === "") return 300;
		const n = Number(raw);
		return Number.isFinite(n) ? n : 300;
	})();
	const commitHubIdle = () => {
		if (hubIdleDraft === null) return;
		const raw = hubIdleDraft.trim();
		if (raw === "") {
			setHubIdleDraft(null);
			setHubIdleError("");
			return;
		}
		const n = Number(raw);
		if (!Number.isInteger(n) || n < 0 || n > 86400) {
			setHubIdleError(copy.hubIdleInvalid(0, HUB_IDLE_MAX));
			return;
		}
		setHubIdleError("");
		setHubIdleDraft(null);
		if (n === hubIdleSaved) return;
		setConfig((c) => c ? {
			...c,
			hub_idle_shutdown_sec: n
		} : c);
		applyPatch({ hub_idle_shutdown_sec: n });
	};
	/** `hub_boot_timeout_sec` window (the schema's 1..120); refused here when outside it. */
	const hubBootSaved = (() => {
		const raw = config?.hub_boot_timeout_sec;
		if (raw === null || raw === void 0 || String(raw).trim() === "") return 60;
		const n = Number(raw);
		return Number.isFinite(n) ? n : 60;
	})();
	const commitHubBoot = () => {
		if (hubBootDraft === null) return;
		const raw = hubBootDraft.trim();
		if (raw === "") {
			setHubBootDraft(null);
			setHubBootError("");
			return;
		}
		const n = Number(raw);
		if (!Number.isInteger(n) || n < 1 || n > 120) {
			setHubBootError(copy.hubBootInvalid(1, 120));
			return;
		}
		setHubBootError("");
		setHubBootDraft(null);
		if (n === hubBootSaved) return;
		setConfig((c) => c ? {
			...c,
			hub_boot_timeout_sec: n
		} : c);
		applyPatch({ hub_boot_timeout_sec: n });
	};
	/** `hub_profile` is a `dsh --profile <name>` argument: validate before clearing draft (L-30). */
	const hubProfileSaved = typeof config?.hub_profile === "string" && config.hub_profile.trim() !== "" ? config.hub_profile : "web";
	const commitHubProfile = () => {
		if (hubProfileDraft === null) return;
		const trimmed = hubProfileDraft.trim();
		if (trimmed === "") {
			setHubProfileError(copy.hubProfileEmpty);
			return;
		}
		if (!isValidHubProfile(trimmed)) {
			setHubProfileError(copy.hubProfileInvalid);
			return;
		}
		setHubProfileError("");
		setHubProfileDraft(null);
		if (trimmed === hubProfileSaved) return;
		setConfig((c) => c ? {
			...c,
			hub_profile: trimmed
		} : c);
		applyPatch({ hub_profile: trimmed });
	};
	/** Optional pinned `hub_url` validated against M-26 loopback-only rules (H-17, L-30). */
	const hubUrlSaved = typeof config?.hub_url === "string" ? config.hub_url : "";
	const commitHubUrl = () => {
		if (hubUrlDraft === null) return;
		const trimmed = hubUrlDraft.trim();
		if (!isValidClientHubUrl(trimmed)) {
			setHubUrlError(copy.hubUrlInvalid);
			return;
		}
		setHubUrlError("");
		setHubUrlDraft(null);
		if (trimmed === hubUrlSaved.trim()) return;
		setConfig((c) => c ? {
			...c,
			hub_url: trimmed
		} : c);
		applyPatch({ hub_url: trimmed });
	};
	return {
		config,
		setConfig,
		setCommittedConfig,
		committedConfigRef,
		patchSeqRef,
		fieldSeqRef,
		inFlightSeqsRef,
		failedFieldErrorsRef,
		getFieldSaveError,
		getPendingFieldSeqs,
		getFailedFieldErrorForSeqs,
		rollbackFields,
		hubUrl,
		setHubUrl,
		configSaveChainRef,
		applyPatch,
		field,
		timeoutDraft,
		setTimeoutDraft,
		timeoutError,
		setTimeoutError,
		timeoutSaved,
		commitTimeout,
		idleMinutesDraft,
		setIdleMinutesDraft,
		idleMinutesError,
		setIdleMinutesError,
		idleMinutesSaved,
		commitIdleMinutes,
		hubIdleDraft,
		setHubIdleDraft,
		hubIdleError,
		setHubIdleError,
		hubIdleSaved,
		commitHubIdle,
		hubProfileDraft,
		setHubProfileDraft,
		hubProfileError,
		setHubProfileError,
		hubProfileSaved,
		commitHubProfile,
		hubBootDraft,
		setHubBootDraft,
		hubBootError,
		setHubBootError,
		hubBootSaved,
		commitHubBoot,
		hubUrlDraft,
		setHubUrlDraft,
		hubUrlError,
		setHubUrlError,
		hubUrlSaved,
		commitHubUrl
	};
}
const DEFAULT_CUSTOM_TIER_PRESET = "default";
const CUSTOM_TIER_ID_RE = /^[^\s\u0000-\u001F\u007F-\u009F]+$/u;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/u;
const RESERVED_CUSTOM_TIER_IDS = /* @__PURE__ */ new Set(["flash", "pro"]);
const DEFAULT_TIER_BINDING = {
	flash: {
		provider: "deepseek-official",
		model: "deepseek-v4-flash"
	},
	pro: {
		provider: "deepseek-official",
		model: "deepseek-v4-pro"
	}
};
function clean(value) {
	return typeof value === "string" ? value.trim() : "";
}
function resolveEffectiveBinding(tier, config = {}) {
	const fallback = DEFAULT_TIER_BINDING[tier];
	const rawProvider = clean(config?.[`${tier}_provider`]);
	const rawModel = clean(config?.[`${tier}_model`]);
	const provider = rawProvider || fallback.provider;
	const model = rawModel || fallback.model;
	return {
		provider,
		model,
		custom: provider !== fallback.provider || model !== fallback.model
	};
}
function providerSelectOptions(catalog, currentProvider, copy) {
	const options = [{
		value: "",
		label: copy.tierProviderDefault
	}];
	const seen = /* @__PURE__ */ new Set([""]);
	for (const p of catalog ?? []) {
		const id = clean(p?.id);
		if (id === "" || p?.worker_unsupported || seen.has(id)) continue;
		seen.add(id);
		const name = clean(p?.name);
		options.push({
			value: id,
			label: name !== "" && name !== id ? `${name} (${id})` : id
		});
	}
	const saved = clean(currentProvider);
	if (saved !== "" && !seen.has(saved)) {
		const suffix = (catalog ?? []).find((p) => clean(p?.id) === saved)?.worker_unsupported ? copy.providerUnsupported : copy.providerUnknown;
		options.push({
			value: saved,
			label: `${saved} (${suffix})`
		});
	}
	return options;
}
function modelSelectOptions(tier, catalog, config = {}, copy) {
	const fallback = DEFAULT_TIER_BINDING[tier];
	const rawProvider = clean(config?.[`${tier}_provider`]);
	const rawModel = clean(config?.[`${tier}_model`]);
	const effectiveProvider = rawProvider || fallback.provider;
	const prov = (catalog ?? []).find((p) => clean(p?.id) === effectiveProvider);
	const models = Array.isArray(prov?.models) ? prov.models : [];
	const options = [];
	const seen = /* @__PURE__ */ new Set();
	if (rawProvider === "" || effectiveProvider === fallback.provider || models.length === 0 || rawModel === "") {
		options.push({
			value: "",
			label: copy.tierModelDefault(fallback.model)
		});
		seen.add("");
	}
	for (const m of models) {
		const id = clean(m?.id);
		if (id === "" || seen.has(id)) continue;
		seen.add(id);
		const name = clean(m?.name);
		options.push({
			value: id,
			label: name !== "" && name !== id ? `${name} (${id})` : id
		});
	}
	if (rawModel !== "" && !seen.has(rawModel)) options.push({
		value: rawModel,
		label: rawModel
	});
	return options;
}
function patchForProviderChange(tier, nextProvider, catalog, config = {}) {
	const provider = clean(nextProvider);
	if (provider === "") return {
		[`${tier}_provider`]: "",
		[`${tier}_model`]: ""
	};
	const fallback = DEFAULT_TIER_BINDING[tier];
	const prov = (catalog ?? []).find((p) => clean(p?.id) === provider);
	const models = Array.isArray(prov?.models) ? prov.models : [];
	const curModel = clean(config?.[`${tier}_model`]);
	let nextModel = "";
	if (models.length > 0) {
		if (curModel !== "" && models.some((m) => clean(m?.id) === curModel)) nextModel = curModel;
		else if (provider === fallback.provider && models.some((m) => clean(m?.id) === fallback.model)) nextModel = "";
		else nextModel = clean(models[0]?.id);
	}
	return {
		[`${tier}_provider`]: provider,
		[`${tier}_model`]: nextModel
	};
}
function patchForModelChange(tier, nextModel) {
	return { [`${tier}_model`]: clean(nextModel) };
}
function formatProbeOutcome(state, copy) {
	if (!state || state.busy) return null;
	if (state.error) return {
		color: "#f85149",
		icon: "✗",
		text: copy.probeFailed(state.error)
	};
	let status = clean(state.result?.status);
	if (status === "" && state.result && typeof state.result === "object") {
		if (state.result.route_callable === false) status = "route_error";
		else if (state.result.tool_call_verified === true) status = "verified";
		else if (state.result.route_callable === true && state.result.tool_call_verified === false) status = "no_tool_call";
	}
	if (status === "verified") return {
		color: "#3fb950",
		icon: "✓",
		text: copy.probeVerified
	};
	if (status === "no_tool_call") return {
		color: "#d29922",
		icon: "⚠",
		text: copy.probeNoToolCall
	};
	if (status === "timeout") return {
		color: "#f85149",
		icon: "✗",
		text: copy.probeTimeout
	};
	if (status === "route_error") return {
		color: "#f85149",
		icon: "✗",
		text: copy.probeRouteError
	};
	return {
		color: "#f85149",
		icon: "✗",
		text: copy.probeFailed(status || "unknown")
	};
}
const DEFAULT_VALIDATION_COPY = {
	customTierIdRequired: "Tier ID is required",
	customTierIdTooLong: (max) => `Tier ID must be at most ${max} characters`,
	customTierIdInvalidChars: "Tier ID cannot contain whitespace or control characters",
	customTierIdReserved: "Reserved tier names \"flash\" and \"pro\" are not allowed (case-insensitive)",
	customTierIdDuplicate: (id) => `Tier ID "${id}" already exists (case-insensitive)`,
	customTierProviderRequired: "Provider is required",
	customTierProviderInvalid: "Provider contains forbidden control characters",
	customTierModelRequired: "Model ID is required",
	customTierModelInvalid: "Model ID contains forbidden control characters",
	customTierPresetInvalid: "Preset contains forbidden control characters",
	customTierMaxExceeded: (max) => `At most ${max} custom tiers are allowed`
};
let customTierRowCounter = 0;
function createCustomTierRowKey() {
	customTierRowCounter += 1;
	return `custom-tier-${customTierRowCounter}`;
}
function sanitizeBaseTierId(baseModelId) {
	const sanitized = clean(baseModelId).replace(/[\s\u0000-\u001F\u007F-\u009F]+/gu, "-").replace(/^-+|-+$/g, "");
	return (sanitized !== "" ? sanitized : "custom-tier").slice(0, 128);
}
/**
* D3 case-insensitive collision auto-suffix generator.
* Reserves `flash` and `pro` plus every existing tier id (case-insensitively),
* appending `-2`, `-3`, ... while keeping the result within 128 characters.
*/
function generateUniqueCustomTierId(baseModelId, existingIds) {
	const base = sanitizeBaseTierId(baseModelId);
	const taken = new Set(RESERVED_CUSTOM_TIER_IDS);
	for (const raw of existingIds) {
		const normalized = clean(raw).toLowerCase();
		if (normalized !== "") taken.add(normalized);
	}
	if (!taken.has(base.toLowerCase())) return base;
	let suffixNum = 2;
	while (true) {
		const suffix = `-${suffixNum}`;
		const prefixMax = Math.max(1, 128 - suffix.length);
		const candidate = `${base.slice(0, prefixMax)}${suffix}`;
		if (!taken.has(candidate.toLowerCase())) return candidate;
		suffixNum += 1;
	}
}
/**
* Provider dropdown options for custom tiers: excludes `worker_unsupported`
* and omits any empty-default entry (custom tiers require an explicit provider).
*/
function customTierProviderSelectOptions(catalog, currentProvider, copy) {
	const options = [];
	const seen = /* @__PURE__ */ new Set();
	for (const p of catalog ?? []) {
		const id = clean(p?.id);
		if (id === "" || p?.worker_unsupported || seen.has(id)) continue;
		seen.add(id);
		const name = clean(p?.name);
		options.push({
			value: id,
			label: name !== "" && name !== id ? `${name} (${id})` : id
		});
	}
	const saved = clean(currentProvider);
	if (saved !== "" && !seen.has(saved)) {
		const suffix = (catalog ?? []).find((p) => clean(p?.id) === saved)?.worker_unsupported ? copy.providerUnsupported : copy.providerUnknown;
		options.push({
			value: saved,
			label: `${saved} (${suffix})`
		});
	}
	return options;
}
/**
* Model dropdown options for custom tiers: omits any empty-default entry
* because every custom tier requires an explicit non-empty model id.
*/
function customTierModelSelectOptions(catalog, provider, currentModel) {
	const provId = clean(provider);
	const prov = (catalog ?? []).find((p) => clean(p?.id) === provId);
	const models = Array.isArray(prov?.models) ? prov.models : [];
	const options = [];
	const seen = /* @__PURE__ */ new Set();
	for (const m of models) {
		const id = clean(m?.id);
		if (id === "" || seen.has(id)) continue;
		seen.add(id);
		const name = clean(m?.name);
		options.push({
			value: id,
			label: name !== "" && name !== id ? `${name} (${id})` : id
		});
	}
	const savedModel = clean(currentModel);
	if (savedModel !== "" && !seen.has(savedModel)) options.push({
		value: savedModel,
		label: savedModel
	});
	return options;
}
function validateCustomTierRow(row, allRows, copy = DEFAULT_VALIDATION_COPY, rowIndex) {
	const errors = {};
	const id = clean(row.id);
	const provider = clean(row.provider);
	const model = clean(row.model);
	const rawPreset = clean(row.preset);
	const preset = rawPreset !== "" ? rawPreset : DEFAULT_CUSTOM_TIER_PRESET;
	if (id === "") errors.id = copy.customTierIdRequired;
	else if (id.length > 128) errors.id = copy.customTierIdTooLong(128);
	else if (!CUSTOM_TIER_ID_RE.test(id)) errors.id = copy.customTierIdInvalidChars;
	else {
		const lowerId = id.toLowerCase();
		if (RESERVED_CUSTOM_TIER_IDS.has(lowerId)) errors.id = copy.customTierIdReserved;
		else if (allRows.some((other, idx) => {
			if (row.rowKey !== void 0 && other.rowKey !== void 0) {
				if (other.rowKey === row.rowKey) return false;
			} else if (rowIndex !== void 0 && idx === rowIndex) return false;
			else if (other === row) return false;
			return clean(other.id).toLowerCase() === lowerId;
		})) errors.id = copy.customTierIdDuplicate(id);
	}
	if (provider === "") errors.provider = copy.customTierProviderRequired;
	else if (CONTROL_CHARS_RE.test(provider)) errors.provider = copy.customTierProviderInvalid;
	if (model === "") errors.model = copy.customTierModelRequired;
	else if (CONTROL_CHARS_RE.test(model)) errors.model = copy.customTierModelInvalid;
	if (rawPreset !== "" && CONTROL_CHARS_RE.test(rawPreset)) errors.preset = copy.customTierPresetInvalid;
	return {
		valid: !errors.id && !errors.provider && !errors.model && !errors.preset,
		errors,
		normalized: {
			id,
			provider,
			model,
			preset
		}
	};
}
function validateCustomTierDrafts(rows, copy = DEFAULT_VALIDATION_COPY) {
	const rowErrors = {};
	const normalized = [];
	let valid = true;
	let listError;
	if (rows.length > 64) {
		valid = false;
		listError = copy.customTierMaxExceeded(64);
	}
	for (let i = 0; i < rows.length; i += 1) {
		const row = rows[i];
		const res = validateCustomTierRow(row, rows, copy, i);
		rowErrors[row.rowKey] = res.errors;
		if (!res.valid) valid = false;
		normalized.push(res.normalized);
	}
	return {
		valid,
		...listError ? { listError } : {},
		rowErrors,
		normalized
	};
}
function normalizeCustomTierSnapshot(entry) {
	return {
		id: clean(entry.id),
		provider: clean(entry.provider),
		model: clean(entry.model),
		preset: clean(entry.preset) || "default"
	};
}
function createDraftsFromConfig(customTiers, makeRowKey = createCustomTierRowKey) {
	return (customTiers ?? []).map((entry) => {
		const snap = normalizeCustomTierSnapshot(entry);
		return {
			rowKey: makeRowKey(),
			id: snap.id,
			provider: snap.provider,
			model: snap.model,
			preset: snap.preset,
			idLocked: true,
			isNew: false,
			savedSnapshot: snap
		};
	});
}
function firstAvailableProviderAndModel(catalog) {
	const eligible = (catalog ?? []).filter((p) => clean(p?.id) !== "" && !p?.worker_unsupported);
	if (eligible.length === 0) return {
		provider: "",
		model: ""
	};
	const firstProv = eligible[0];
	return {
		provider: clean(firstProv.id),
		model: (Array.isArray(firstProv.models) ? firstProv.models : []).map((m) => clean(m?.id)).find((id) => id !== "") ?? ""
	};
}
function createNewCustomTierDraft(existingRows, catalog, makeRowKey = createCustomTierRowKey) {
	const { provider, model } = firstAvailableProviderAndModel(catalog);
	const id = model !== "" ? generateUniqueCustomTierId(model, existingRows.map((r) => r.id)) : "";
	return {
		rowKey: makeRowKey(),
		id,
		provider,
		model,
		preset: DEFAULT_CUSTOM_TIER_PRESET,
		idLocked: false,
		isNew: true,
		savedSnapshot: null
	};
}
function isCustomTierDraftDirty(row) {
	if (row.isNew || row.savedSnapshot === null) return true;
	const snap = row.savedSnapshot;
	return clean(row.id) !== snap.id || clean(row.provider) !== snap.provider || clean(row.model) !== snap.model || (clean(row.preset) || "default") !== (snap.preset || "default");
}
function updateCustomTierDraftProvider(rows, rowKey, nextProvider, catalog) {
	const provider = clean(nextProvider);
	const prov = (catalog ?? []).find((p) => clean(p?.id) === provider);
	const models = (Array.isArray(prov?.models) ? prov.models : []).map((m) => clean(m?.id)).filter((id) => id !== "");
	const otherIds = rows.filter((r) => r.rowKey !== rowKey).map((r) => r.id);
	return rows.map((row) => {
		if (row.rowKey !== rowKey) return row;
		const curModel = clean(row.model);
		const nextModel = models.length > 0 ? curModel !== "" && models.includes(curModel) ? curModel : models[0] : "";
		const nextId = row.idLocked ? row.id : nextModel !== "" ? generateUniqueCustomTierId(nextModel, otherIds) : "";
		return {
			...row,
			provider,
			model: nextModel,
			id: nextId
		};
	});
}
function updateCustomTierDraftModel(rows, rowKey, nextModel) {
	const model = clean(nextModel);
	const otherIds = rows.filter((r) => r.rowKey !== rowKey).map((r) => r.id);
	return rows.map((row) => {
		if (row.rowKey !== rowKey) return row;
		const nextId = row.idLocked ? row.id : model !== "" ? generateUniqueCustomTierId(model, otherIds) : "";
		return {
			...row,
			model,
			id: nextId
		};
	});
}
function updateCustomTierDraftId(rows, rowKey, nextId) {
	return rows.map((row) => row.rowKey === rowKey ? {
		...row,
		id: nextId,
		idLocked: true
	} : row);
}
function unlockCustomTierDraftId(rows, rowKey) {
	const otherIds = rows.filter((r) => r.rowKey !== rowKey).map((r) => r.id);
	return rows.map((row) => {
		if (row.rowKey !== rowKey) return row;
		const model = clean(row.model);
		return {
			...row,
			idLocked: false,
			id: model !== "" ? generateUniqueCustomTierId(model, otherIds) : ""
		};
	});
}
function updateCustomTierDraftPreset(rows, rowKey, nextPreset) {
	const preset = clean(nextPreset) || "default";
	return rows.map((row) => row.rowKey === rowKey ? {
		...row,
		preset
	} : row);
}
function revertCustomTierDraft(rows, rowKey) {
	const out = [];
	for (const row of rows) {
		if (row.rowKey !== rowKey) {
			out.push(row);
			continue;
		}
		if (row.isNew || row.savedSnapshot === null) continue;
		out.push({
			...row,
			id: row.savedSnapshot.id,
			provider: row.savedSnapshot.provider,
			model: row.savedSnapshot.model,
			preset: row.savedSnapshot.preset,
			idLocked: true
		});
	}
	return out;
}
function deleteCustomTierDraft(rows, rowKey) {
	return rows.filter((row) => row.rowKey !== rowKey);
}
/**
* Build the `custom_tiers` array to persist when saving one row: commits the
* target row's normalized values while keeping every other saved row at its
* persisted snapshot (uncommitted edits or other unsaved drafts stay local).
*/
/**
* Merge a single row save onto the latest committed `custom_tiers[]` snapshot.
* Used inside the serialized save chain (H-19) so concurrent row saves never
* overwrite or resurrect each other from stale render-time draft snapshots.
*/
function applyCustomTierUpsert(committed, entry, previousId, copy = DEFAULT_VALIDATION_COPY) {
	const norm = normalizeCustomTierSnapshot(entry);
	const normLower = norm.id.toLowerCase();
	const prevId = previousId ? clean(previousId) : null;
	const list = (committed ?? []).map(normalizeCustomTierSnapshot);
	const next = [];
	let replaced = false;
	for (const existing of list) {
		if (prevId !== null && existing.id === prevId) {
			next.push(norm);
			replaced = true;
			continue;
		}
		if (existing.id.toLowerCase() === normLower) return {
			ok: false,
			error: copy.customTierIdDuplicate(norm.id)
		};
		next.push(existing);
	}
	if (!replaced) next.push(norm);
	if (next.length > 64) return {
		ok: false,
		error: copy.customTierMaxExceeded(64)
	};
	return {
		ok: true,
		payload: next
	};
}
/**
* Remove a single saved tier by id from the latest committed `custom_tiers[]`
* snapshot inside the serialized save chain (H-19).
*/
function applyCustomTierDelete(committed, targetId) {
	const id = clean(targetId);
	return (committed ?? []).map(normalizeCustomTierSnapshot).filter((entry) => entry.id !== id);
}
function markCustomTierDraftSaved(rows, rowKey, savedEntry) {
	const snap = normalizeCustomTierSnapshot(savedEntry);
	const snapLower = snap.id.toLowerCase();
	const out = [];
	for (const row of rows) {
		if (row.rowKey === rowKey) {
			out.push({
				...row,
				id: snap.id,
				provider: snap.provider,
				model: snap.model,
				preset: snap.preset,
				idLocked: true,
				isNew: false,
				savedSnapshot: snap
			});
			continue;
		}
		if (!row.isNew && row.savedSnapshot !== null && row.savedSnapshot.id.toLowerCase() === snapLower) continue;
		out.push(row);
	}
	return out;
}
function syncCustomTierDraftsWithConfig(currentDrafts, savedCustomTiers, makeRowKey = createCustomTierRowKey, pendingSavedByRowKey) {
	const saved = (savedCustomTiers ?? []).map(normalizeCustomTierSnapshot);
	const savedById = /* @__PURE__ */ new Map();
	for (const entry of saved) savedById.set(entry.id, entry);
	const matchedSavedIds = /* @__PURE__ */ new Set();
	const keptSavedDrafts = [];
	const unsavedNewDrafts = [];
	for (const draft of currentDrafts) {
		const pendingTargetId = pendingSavedByRowKey?.get(draft.rowKey);
		if (pendingTargetId !== void 0) {
			const pendingMatch = savedById.get(pendingTargetId);
			if (pendingMatch && !matchedSavedIds.has(pendingMatch.id)) {
				matchedSavedIds.add(pendingMatch.id);
				keptSavedDrafts.push({
					...draft,
					id: pendingMatch.id,
					provider: pendingMatch.provider,
					model: pendingMatch.model,
					preset: pendingMatch.preset,
					idLocked: true,
					isNew: false,
					savedSnapshot: pendingMatch
				});
				continue;
			}
		}
		if (draft.isNew || draft.savedSnapshot === null) {
			unsavedNewDrafts.push(draft);
			continue;
		}
		const match = savedById.get(draft.savedSnapshot.id);
		if (!match) {
			if (isCustomTierDraftDirty(draft)) unsavedNewDrafts.push({
				...draft,
				isNew: true,
				savedSnapshot: null
			});
			continue;
		}
		matchedSavedIds.add(match.id);
		if (isCustomTierDraftDirty(draft)) keptSavedDrafts.push({
			...draft,
			savedSnapshot: match
		});
		else keptSavedDrafts.push({
			...draft,
			id: match.id,
			provider: match.provider,
			model: match.model,
			preset: match.preset,
			savedSnapshot: match
		});
	}
	for (const entry of saved) {
		if (matchedSavedIds.has(entry.id)) continue;
		keptSavedDrafts.push({
			rowKey: makeRowKey(),
			id: entry.id,
			provider: entry.provider,
			model: entry.model,
			preset: entry.preset,
			idLocked: true,
			isNew: false,
			savedSnapshot: entry
		});
	}
	const merged = [...keptSavedDrafts, ...unsavedNewDrafts];
	if (merged.length === currentDrafts.length) {
		let same = true;
		for (let i = 0; i < merged.length; i += 1) {
			const a = merged[i];
			const b = currentDrafts[i];
			const snapSame = a.savedSnapshot === null && b.savedSnapshot === null || a.savedSnapshot !== null && b.savedSnapshot !== null && a.savedSnapshot.id === b.savedSnapshot.id && a.savedSnapshot.provider === b.savedSnapshot.provider && a.savedSnapshot.model === b.savedSnapshot.model && a.savedSnapshot.preset === b.savedSnapshot.preset;
			if (a.rowKey !== b.rowKey || a.id !== b.id || a.provider !== b.provider || a.model !== b.model || a.preset !== b.preset || a.idLocked !== b.idLocked || a.isNew !== b.isNew || !snapSame) {
				same = false;
				break;
			}
		}
		if (same) return currentDrafts;
	}
	return merged;
}
//#endregion
//#region src/client/components/CustomSelect.tsx
function CustomSelect({ value, options, onChange, minWidth, disabled = false, id }) {
	const [open, setOpen] = (0, react.useState)(null);
	const [activeIndex, setActiveIndex] = (0, react.useState)(-1);
	const triggerRef = (0, react.useRef)(null);
	const menuRef = (0, react.useRef)(null);
	const listboxId = (0, react.useId)();
	const computeCoords = (0, react.useCallback)(() => {
		const el = triggerRef.current;
		if (!el) return null;
		const r = el.getBoundingClientRect();
		const width = Math.max(r.width, 130);
		const maxLeft = Math.max(8, window.innerWidth - width - 8);
		const left = Math.max(8, Math.min(r.left, maxLeft));
		const spaceBelow = window.innerHeight - r.bottom;
		const up = spaceBelow < 240 && r.top > spaceBelow;
		return {
			left,
			top: r.bottom + 4,
			bottom: window.innerHeight - r.top + 4,
			width,
			up
		};
	}, []);
	const openMenu = (0, react.useCallback)(() => {
		if (disabled) return;
		const coords = computeCoords();
		if (!coords) return;
		const selectedIdx = options.findIndex((o) => o.value === value);
		setActiveIndex(selectedIdx >= 0 ? selectedIdx : options.length > 0 ? 0 : -1);
		setOpen(coords);
	}, [
		disabled,
		computeCoords,
		options,
		value
	]);
	const closeMenu = (0, react.useCallback)(() => {
		setOpen(null);
		setActiveIndex(-1);
	}, []);
	(0, react.useEffect)(() => {
		if (disabled && open) closeMenu();
	}, [
		disabled,
		open,
		closeMenu
	]);
	(0, react.useEffect)(() => {
		if (!open) return;
		const onMouseDown = (e) => {
			const target = e.target;
			const trigger = triggerRef.current;
			if (target) {
				if (trigger?.contains(target) || menuRef.current?.contains(target)) return;
				if ((trigger?.closest?.("label"))?.contains(target)) return;
				const labels = trigger?.labels;
				if (labels) {
					for (let i = 0; i < labels.length; i += 1) if (labels[i]?.contains(target)) return;
				}
			}
			closeMenu();
		};
		const onKeyDown = (e) => {
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				closeMenu();
				triggerRef.current?.focus();
			}
		};
		const onScroll = (e) => {
			const target = e.target;
			if (target && menuRef.current?.contains(target)) return;
			closeMenu();
		};
		const onResize = () => closeMenu();
		document.addEventListener("mousedown", onMouseDown);
		window.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("scroll", onScroll, true);
		window.addEventListener("resize", onResize);
		return () => {
			document.removeEventListener("mousedown", onMouseDown);
			window.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("scroll", onScroll, true);
			window.removeEventListener("resize", onResize);
		};
	}, [open, closeMenu]);
	const safeActiveIndex = activeIndex >= 0 && activeIndex < options.length ? activeIndex : -1;
	const handleTriggerKeyDown = (e) => {
		if (disabled) return;
		if (!open) {
			if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				openMenu();
			}
			return;
		}
		if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			closeMenu();
			return;
		}
		if (options.length === 0) return;
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setActiveIndex((idx) => idx >= 0 && idx < options.length - 1 ? idx + 1 : 0);
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setActiveIndex((idx) => idx > 0 && idx < options.length ? idx - 1 : options.length - 1);
		} else if (e.key === "Home") {
			e.preventDefault();
			setActiveIndex(0);
		} else if (e.key === "End") {
			e.preventDefault();
			setActiveIndex(options.length - 1);
		} else if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			const chosen = safeActiveIndex >= 0 ? options[safeActiveIndex] : void 0;
			if (chosen) onChange(chosen.value);
			closeMenu();
		} else if (e.key === "Tab") closeMenu();
	};
	const current = options.find((o) => o.value === value);
	const activeOptionId = open && safeActiveIndex >= 0 ? `${listboxId}-opt-${safeActiveIndex}` : void 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
		ref: triggerRef,
		id,
		type: "button",
		role: "combobox",
		"aria-expanded": !!open,
		"aria-haspopup": "listbox",
		"aria-controls": open ? listboxId : void 0,
		"aria-disabled": disabled || void 0,
		"aria-activedescendant": activeOptionId,
		disabled,
		style: {
			...S.input,
			display: "flex",
			alignItems: "center",
			gap: 6,
			cursor: disabled ? "not-allowed" : "pointer",
			opacity: disabled ? .55 : 1,
			minWidth: minWidth ?? 92,
			width: "100%",
			boxSizing: "border-box",
			justifyContent: "space-between"
		},
		onClick: () => {
			if (disabled) return;
			if (open) closeMenu();
			else openMenu();
		},
		onKeyDown: handleTriggerKeyDown,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			style: {
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap"
			},
			children: current?.label ?? value
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			style: {
				opacity: .5,
				fontSize: 10
			},
			children: "▾"
		})]
	}), open && !disabled && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		ref: menuRef,
		id: listboxId,
		role: "listbox",
		style: {
			position: "fixed",
			left: open.left,
			...open.up ? { bottom: open.bottom } : { top: open.top },
			minWidth: open.width,
			zIndex: 9999,
			background: "Canvas",
			color: "CanvasText",
			border: "1px solid rgba(128,128,128,0.3)",
			borderRadius: 8,
			boxShadow: "0 8px 28px rgba(0,0,0,0.22)",
			padding: 4,
			maxHeight: 240,
			overflowY: "auto"
		},
		onMouseDown: (e) => e.stopPropagation(),
		children: options.map((o, idx) => {
			const isSelected = o.value === value;
			const isActive = idx === safeActiveIndex;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				id: `${listboxId}-opt-${idx}`,
				role: "option",
				"aria-selected": isSelected,
				onMouseDown: (e) => {
					e.preventDefault();
					e.stopPropagation();
				},
				onClick: (e) => {
					e.stopPropagation();
					onChange(o.value);
					closeMenu();
					triggerRef.current?.focus();
				},
				style: {
					padding: "5px 10px",
					borderRadius: 5,
					cursor: "pointer",
					fontSize: 12.5,
					whiteSpace: "nowrap",
					background: isActive ? "rgba(128,128,128,0.24)" : isSelected ? "rgba(128,128,128,0.16)" : "transparent",
					display: "flex",
					justifyContent: "space-between",
					gap: 12,
					alignItems: "center"
				},
				onMouseEnter: () => setActiveIndex(idx),
				onMouseLeave: () => setActiveIndex(options.findIndex((item) => item.value === value)),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: o.label ?? o.value }), isSelected && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					style: {
						opacity: .6,
						fontSize: 11
					},
					children: "✓"
				})]
			}, o.value);
		})
	}), document.body)] });
}
//#endregion
//#region src/client/components/CustomTiersSection.tsx
function CustomTiersSection({ copy, customTiers, presetOptions, providerCatalog, tierProbe, saveCustomTiers, runCustomTierProbe, clearCustomTierProbe }) {
	const [drafts, setDrafts] = (0, react.useState)(() => createDraftsFromConfig(customTiers));
	const [modelEdit, setModelEdit] = (0, react.useState)(null);
	const modelEditIdRef = (0, react.useRef)(0);
	const cancelledEditIdRef = (0, react.useRef)(null);
	const [savingRows, setSavingRows] = (0, react.useState)({});
	const [saveErrors, setSaveErrors] = (0, react.useState)({});
	const savingLockRef = (0, react.useRef)(false);
	const pendingSavesRef = (0, react.useRef)(/* @__PURE__ */ new Map());
	const anySaving = Object.values(savingRows).some(Boolean);
	(0, react.useEffect)(() => {
		setDrafts((cur) => syncCustomTierDraftsWithConfig(cur, customTiers, void 0, pendingSavesRef.current));
	}, [customTiers]);
	const validation = (0, react.useMemo)(() => validateCustomTierDrafts(drafts, copy), [drafts, copy]);
	const clearSaveError = (rowKey) => {
		setSaveErrors((prev) => {
			if (!(rowKey in prev)) return prev;
			const next = { ...prev };
			delete next[rowKey];
			return next;
		});
	};
	const cancelModelEdit = (editId) => {
		const targetId = editId ?? modelEdit?.editId ?? null;
		if (targetId !== null) cancelledEditIdRef.current = targetId;
		setModelEdit((cur) => cur && (targetId === null || cur.editId === targetId) ? null : cur);
	};
	const commitModelEdit = (expectedEditId) => {
		if (!modelEdit) return;
		const { editId, rowKey, value } = modelEdit;
		if (expectedEditId !== void 0 && editId !== expectedEditId) return;
		if (cancelledEditIdRef.current === editId) return;
		cancelledEditIdRef.current = editId;
		setModelEdit((cur) => cur?.editId === editId ? null : cur);
		const trimmed = value.trim();
		if (trimmed !== (drafts.find((r) => r.rowKey === rowKey)?.model.trim() ?? "")) {
			clearSaveError(rowKey);
			clearCustomTierProbe(rowKey);
			setDrafts((cur) => updateCustomTierDraftModel(cur, rowKey, trimmed));
		}
	};
	const handleRevertRow = (rowKey) => {
		if (modelEdit?.rowKey === rowKey) cancelModelEdit(modelEdit.editId);
		clearSaveError(rowKey);
		clearCustomTierProbe(rowKey);
		setDrafts((cur) => revertCustomTierDraft(cur, rowKey));
	};
	const handleSaveRow = async (rowKey) => {
		if (anySaving || savingLockRef.current) return;
		const row = drafts.find((r) => r.rowKey === rowKey);
		if (!row) return;
		const rowIndex = drafts.findIndex((r) => r.rowKey === rowKey);
		const errors = validation.rowErrors[rowKey];
		const hasFieldErr = !!(errors?.id || errors?.provider || errors?.model || errors?.preset);
		if (validation.listError || hasFieldErr) return;
		const normalized = validation.normalized[rowIndex];
		if (!normalized) return;
		const previousId = !row.isNew && row.savedSnapshot ? row.savedSnapshot.id : null;
		clearSaveError(rowKey);
		savingLockRef.current = true;
		pendingSavesRef.current.set(rowKey, normalized.id);
		setSavingRows((prev) => ({
			...prev,
			[rowKey]: true
		}));
		try {
			const res = await saveCustomTiers((committed) => applyCustomTierUpsert(committed, normalized, previousId, copy));
			if (res.ok) setDrafts((cur) => markCustomTierDraftSaved(cur, rowKey, normalized));
			else setSaveErrors((prev) => ({
				...prev,
				[rowKey]: res.error
			}));
		} finally {
			pendingSavesRef.current.delete(rowKey);
			savingLockRef.current = false;
			setSavingRows((prev) => ({
				...prev,
				[rowKey]: false
			}));
		}
	};
	const handleDeleteRow = async (row) => {
		if (anySaving || savingLockRef.current) return;
		if (row.isNew || row.savedSnapshot === null) {
			if (modelEdit?.rowKey === row.rowKey) cancelModelEdit(modelEdit.editId);
			clearSaveError(row.rowKey);
			clearCustomTierProbe(row.rowKey);
			setDrafts((cur) => deleteCustomTierDraft(cur, row.rowKey));
			return;
		}
		const displayId = row.savedSnapshot.id || row.id;
		if (!window.confirm(copy.customTierConfirmDelete(displayId))) return;
		if (modelEdit?.rowKey === row.rowKey) cancelModelEdit(modelEdit.editId);
		clearSaveError(row.rowKey);
		clearCustomTierProbe(row.rowKey);
		const targetId = row.savedSnapshot.id;
		savingLockRef.current = true;
		setSavingRows((prev) => ({
			...prev,
			[row.rowKey]: true
		}));
		try {
			const res = await saveCustomTiers((committed) => ({
				ok: true,
				payload: applyCustomTierDelete(committed, targetId)
			}));
			if (res.ok) setDrafts((cur) => deleteCustomTierDraft(cur, row.rowKey));
			else setSaveErrors((prev) => ({
				...prev,
				[row.rowKey]: res.error
			}));
		} finally {
			savingLockRef.current = false;
			setSavingRows((prev) => ({
				...prev,
				[row.rowKey]: false
			}));
		}
	};
	const atLimit = drafts.length >= 64;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			borderTop: "1px solid rgba(128,128,128,0.16)",
			paddingTop: 10,
			display: "flex",
			flexDirection: "column",
			gap: 10
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 8
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: { flex: 1 },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							fontWeight: 600,
							fontSize: 12.5
						},
						children: copy.customTiersTitle
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							fontSize: 11.5,
							opacity: .6
						},
						children: copy.customTiersHint
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: {
						...S.mono,
						fontSize: 11,
						opacity: .55
					},
					children: [
						drafts.length,
						"/",
						64
					]
				})]
			}),
			validation.listError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 11.5,
					color: "#f85149"
				},
				children: validation.listError
			}),
			drafts.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 12,
					opacity: .5
				},
				children: copy.customTiersEmpty
			}),
			drafts.map((row, rowIndex) => {
				const errors = validation.rowErrors[row.rowKey] ?? {};
				const normalized = validation.normalized[rowIndex];
				const rowInvalid = !!(errors.id || errors.provider || errors.model || errors.preset || validation.listError);
				const dirty = isCustomTierDraftDirty(row);
				const isSaving = !!savingRows[row.rowKey];
				const rowLocked = isSaving || anySaving;
				const saveErr = saveErrors[row.rowKey] ?? "";
				const provOpts = customTierProviderSelectOptions(providerCatalog, row.provider, copy);
				const modelOpts = customTierModelSelectOptions(providerCatalog, row.provider, row.model);
				const matchedProv = providerCatalog.find((p) => p.id.trim() === row.provider.trim());
				const editingModel = modelEdit?.rowKey === row.rowKey;
				const rowPreset = row.preset.trim() || "default";
				const rowPresetOpts = presetOptions.some((o) => o.value === rowPreset) ? presetOptions : [...presetOptions, {
					value: rowPreset,
					label: rowPreset
				}];
				const probeState = tierProbe[row.rowKey];
				const outcome = formatProbeOutcome(probeState, copy);
				const probeBlocked = row.isNew || dirty || rowInvalid || rowLocked;
				const idInputId = `custom-tier-id-${row.rowKey}`;
				const modelInputId = `custom-tier-model-${row.rowKey}`;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					onKeyDown: (e) => {
						if (e.key === "Escape" && (row.isNew || dirty) && !editingModel && !rowLocked) {
							e.preventDefault();
							e.stopPropagation();
							handleRevertRow(row.rowKey);
						}
					},
					style: {
						border: "1px solid rgba(128,128,128,0.16)",
						borderRadius: 8,
						padding: "9px 11px",
						display: "flex",
						flexDirection: "column",
						gap: 8
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 8,
								flexWrap: "wrap"
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										...S.mono,
										fontWeight: 600,
										fontSize: 12.5,
										maxWidth: 220,
										overflow: "hidden",
										textOverflow: "ellipsis",
										whiteSpace: "nowrap"
									},
									title: row.id.trim() || copy.customTierIdPlaceholder,
									children: row.id.trim() || copy.customTierUnsavedBadge
								}),
								row.isNew ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.chip(false),
									children: copy.customTierUnsavedBadge
								}) : dirty ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.chip(false),
									children: copy.customTierDirtyBadge
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.chip(true),
									children: copy.saved
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									style: {
										...S.mono,
										fontSize: 11.5,
										opacity: .7,
										maxWidth: 260,
										overflow: "hidden",
										textOverflow: "ellipsis",
										whiteSpace: "nowrap"
									},
									title: `${row.provider || "-"} / ${row.model || "-"}`,
									children: [
										row.provider || "-",
										" / ",
										row.model || "-"
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
								(row.isNew || dirty) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: rowInvalid || rowLocked,
									style: {
										...S.btn,
										padding: "2px 10px",
										opacity: rowInvalid || rowLocked ? .5 : 1
									},
									onClick: () => {
										handleSaveRow(row.rowKey);
									},
									children: isSaving ? copy.customTierSaving : copy.customTierSave
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: rowLocked,
									title: copy.customTierEscapeHint,
									style: {
										...S.btn,
										padding: "2px 8px",
										opacity: rowLocked ? .5 : .75
									},
									onClick: () => handleRevertRow(row.rowKey),
									children: row.isNew ? copy.customTierDiscard : copy.customTierCancel
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									title: probeBlocked ? copy.customTierProbeDisabledHint : copy.probeTip,
									disabled: probeBlocked || !!probeState?.busy,
									style: {
										...S.btn,
										padding: "2px 10px",
										opacity: probeBlocked || probeState?.busy ? .5 : 1
									},
									onClick: () => {
										if (!probeBlocked && normalized) runCustomTierProbe(row.rowKey, {
											provider: normalized.provider,
											model: normalized.model
										});
									},
									children: probeState?.busy ? copy.probing : copy.customTierProbe
								}),
								!row.isNew && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: rowLocked,
									style: {
										...S.btn,
										padding: "2px 8px",
										opacity: rowLocked ? .5 : .75
									},
									onClick: () => {
										handleDeleteRow(row);
									},
									children: copy.customTierDelete
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: S.blockGrid,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: S.field,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											htmlFor: idInputId,
											style: {
												...S.fieldLabel,
												display: "flex",
												alignItems: "center",
												gap: 6
											},
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: copy.customTierIdLabel }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												style: {
													fontSize: 10.5,
													opacity: .7
												},
												title: row.idLocked ? copy.customTierLockTip : copy.customTierUnlockTip,
												children: row.idLocked ? `🔒 ${copy.customTierLockedChip}` : copy.customTierAutoChip
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											style: {
												display: "flex",
												gap: 6,
												alignItems: "center"
											},
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												id: idInputId,
												style: {
													...S.input,
													width: "100%",
													boxSizing: "border-box",
													...S.mono
												},
												value: row.id,
												placeholder: copy.customTierIdPlaceholder,
												disabled: rowLocked,
												onChange: (e) => {
													clearSaveError(row.rowKey);
													clearCustomTierProbe(row.rowKey);
													setDrafts((cur) => updateCustomTierDraftId(cur, row.rowKey, e.target.value));
												},
												onKeyDown: (e) => {
													if (e.key === "Enter" && (row.isNew || dirty) && !rowInvalid && !rowLocked) {
														e.preventDefault();
														handleSaveRow(row.rowKey);
													}
													if (e.key === "Escape" && (row.isNew || dirty) && !rowLocked) {
														e.preventDefault();
														e.stopPropagation();
														handleRevertRow(row.rowKey);
													}
												}
											}), row.idLocked && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: rowLocked,
												title: copy.customTierLockTip,
												style: {
													...S.btn,
													padding: "3px 8px",
													flexShrink: 0,
													fontSize: 11.5
												},
												onClick: () => {
													clearSaveError(row.rowKey);
													clearCustomTierProbe(row.rowKey);
													setDrafts((cur) => unlockCustomTierDraftId(cur, row.rowKey));
												},
												children: copy.customTierResetIdToModel
											})]
										}),
										errors.id && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 11.5,
												color: "#f85149"
											},
											children: errors.id
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: S.field,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: S.fieldLabel,
											children: copy.customTierPresetLabel
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
											disabled: rowLocked,
											value: rowPreset,
											options: rowPresetOpts,
											onChange: (v) => {
												clearSaveError(row.rowKey);
												setDrafts((cur) => updateCustomTierDraftPreset(cur, row.rowKey, v));
											}
										}),
										errors.preset && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 11.5,
												color: "#f85149"
											},
											children: errors.preset
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									style: S.field,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: S.fieldLabel,
											children: copy.providerLabel
										}),
										provOpts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											style: {
												...S.input,
												opacity: .55
											},
											children: copy.customTierNoProviders
										}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
											disabled: rowLocked,
											value: row.provider,
											options: provOpts,
											onChange: (v) => {
												if (modelEdit?.rowKey === row.rowKey) cancelModelEdit(modelEdit.editId);
												clearSaveError(row.rowKey);
												clearCustomTierProbe(row.rowKey);
												setDrafts((cur) => updateCustomTierDraftProvider(cur, row.rowKey, v, providerCatalog));
											}
										}),
										errors.provider && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 11.5,
												color: "#f85149"
											},
											children: errors.provider
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: S.field,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
											htmlFor: modelInputId,
											style: S.fieldLabel,
											children: copy.modelLabel
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											style: {
												display: "flex",
												gap: 6,
												alignItems: "center"
											},
											children: [editingModel && modelEdit ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													id: modelInputId,
													autoFocus: true,
													disabled: rowLocked,
													style: {
														...S.input,
														width: "100%",
														boxSizing: "border-box",
														...S.mono
													},
													value: modelEdit.value,
													placeholder: copy.customModelPlaceholder,
													onChange: (e) => setModelEdit((cur) => cur && cur.editId === modelEdit.editId ? {
														...cur,
														value: e.target.value
													} : cur),
													onBlur: () => commitModelEdit(modelEdit.editId),
													onKeyDown: (e) => {
														if (e.key === "Enter") {
															e.preventDefault();
															commitModelEdit(modelEdit.editId);
														}
														if (e.key === "Escape") {
															e.preventDefault();
															e.stopPropagation();
															cancelModelEdit(modelEdit.editId);
														}
													}
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: rowLocked,
													title: copy.confirmModelTip,
													style: {
														...S.btn,
														padding: "3px 8px",
														flexShrink: 0
													},
													onMouseDown: (e) => e.preventDefault(),
													onClick: () => commitModelEdit(modelEdit.editId),
													children: "✓"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: rowLocked,
													title: copy.cancelModelTip,
													style: {
														...S.btn,
														padding: "3px 8px",
														flexShrink: 0
													},
													onMouseDown: (e) => e.preventDefault(),
													onClick: () => cancelModelEdit(modelEdit.editId),
													children: "×"
												})
											] }) : modelOpts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
												style: {
													...S.input,
													flex: 1,
													opacity: .55
												},
												children: copy.noModelsOption
											}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
												id: modelInputId,
												disabled: rowLocked,
												value: row.model,
												options: modelOpts,
												onChange: (v) => {
													clearSaveError(row.rowKey);
													clearCustomTierProbe(row.rowKey);
													setDrafts((cur) => updateCustomTierDraftModel(cur, row.rowKey, v));
												}
											}), !editingModel && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: rowLocked,
												title: copy.customModelTip,
												style: {
													...S.btn,
													padding: "3px 8px",
													flexShrink: 0
												},
												onClick: () => {
													const nextId = ++modelEditIdRef.current;
													cancelledEditIdRef.current = null;
													setModelEdit({
														editId: nextId,
														rowKey: row.rowKey,
														value: row.model
													});
												},
												children: "✎"
											})]
										}),
										errors.model && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 11.5,
												color: "#f85149"
											},
											children: errors.model
										})
									]
								})
							]
						}),
						matchedProv && (!matchedProv.models || matchedProv.models.length === 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								fontSize: 11.5,
								opacity: .55
							},
							children: [copy.noModelsListed, matchedProv.models_error ? ` (${matchedProv.models_error})` : ""]
						}),
						(row.isNew || dirty) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								fontSize: 11,
								opacity: .55
							},
							children: copy.customTierEscapeHint
						}),
						saveErr !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								fontSize: 11.5,
								color: "#f85149"
							},
							children: saveErr
						}),
						probeState?.busy && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								fontSize: 11.5,
								opacity: .65
							},
							children: [
								copy.probing,
								" (",
								probeState.provider,
								" / ",
								probeState.model,
								")"
							]
						}),
						outcome && probeState && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								fontSize: 11.5,
								display: "flex",
								flexWrap: "wrap",
								gap: 6,
								alignItems: "center"
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									style: { color: outcome.color },
									children: [
										outcome.icon,
										" ",
										outcome.text
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									style: {
										...S.mono,
										fontSize: 11,
										opacity: .6
									},
									children: [
										probeState.provider,
										" / ",
										probeState.model
									]
								}),
								probeState.result?.checked_at && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										fontSize: 11,
										opacity: .5
									},
									children: new Date(probeState.result.checked_at).toLocaleTimeString()
								})
							]
						})
					]
				}, row.rowKey);
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 10
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					disabled: atLimit || anySaving,
					style: {
						...S.btn,
						opacity: atLimit || anySaving ? .5 : 1
					},
					onClick: () => {
						const next = createNewCustomTierDraft(drafts, providerCatalog);
						setDrafts((cur) => [...cur, next]);
					},
					children: copy.addCustomTier
				}), atLimit && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						fontSize: 11.5,
						opacity: .6
					},
					children: copy.customTiersLimitHint(64)
				})]
			})
		]
	});
}
//#endregion
//#region src/client/components/SettingsPrimitives.tsx
/** Card: title + one-line description header, then its fields. */
function CardBlock({ text, fields, gridded = true }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: S.block,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: S.settingTitle,
			children: text.t
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: S.settingDesc,
			children: text.d
		})] }), gridded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: S.blockGrid,
			children: fields
		}) : fields]
	});
}
/** Clickable section header that toggles its section's collapsed state. */
function SectionHeader({ text, collapsed, toggle, copy }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		role: "button",
		tabIndex: 0,
		"aria-expanded": !collapsed,
		title: collapsed ? copy.expand : copy.collapse,
		onClick: toggle,
		onKeyDown: (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				toggle();
			}
		},
		style: {
			...S.section,
			display: "flex",
			alignItems: "center",
			gap: 6,
			cursor: "pointer",
			userSelect: "none"
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			"aria-hidden": "true",
			style: {
				fontSize: 11,
				width: 12,
				flexShrink: 0,
				textAlign: "center",
				opacity: .85
			},
			children: collapsed ? "▸" : "▾"
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: text })]
	});
}
//#endregion
//#region src/client/components/DispatchCard.tsx
const EMPTY_CUSTOM_TIERS = [];
function DispatchCard({ copy, cfg, presetOptions, providerCatalog, providersLoading, providersError, refreshProviders, tierModelInput, setTierModelInput, tierModelEditIdRef, cancelledEditIdRef, tierProbe, onTierProviderChange, onTierModelChange, commitTierCustomModel, cancelTierCustomModel, runTierProbe, saveCustomTiers, runCustomTierProbe, clearCustomTierProbe }) {
	const { config, field, timeoutDraft, setTimeoutDraft, timeoutError, setTimeoutError, timeoutSaved, commitTimeout } = cfg;
	if (!config) return null;
	const savedReadonlyPreset = typeof config.preset_readonly === "string" ? config.preset_readonly.trim() : "";
	const readonlyPresetOptions = [
		{
			value: "",
			label: copy.presetReadonlyFollowTier
		},
		...presetOptions,
		...savedReadonlyPreset !== "" && !presetOptions.some((o) => o.value === savedReadonlyPreset) ? [{
			value: savedReadonlyPreset,
			label: savedReadonlyPreset
		}] : []
	];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBlock, {
		text: copy.cardDispatch,
		gridded: false,
		fields: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: S.blockGrid,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.tier
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: config.default_tier,
							onChange: (v) => field("default_tier", v),
							options: [{ value: "flash" }, { value: "pro" }]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.effort
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: config.default_effort,
							onChange: (v) => field("default_effort", v),
							options: [
								{ value: "off" },
								{ value: "high" },
								{ value: "max" }
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.tierPolicy
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: config.tier_policy,
							onChange: (v) => field("tier_policy", v),
							options: [
								"auto",
								"flash-only",
								"pro-only"
							].map((p) => ({
								value: p,
								label: copy.tierPolicyDesc[p]
							}))
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: {
							...S.field,
							flexDirection: "row",
							alignItems: "center",
							gap: 6,
							paddingBottom: 5
						},
						title: copy.escalateHint,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: !!config.escalate_on_failure,
							onChange: (e) => field("escalate_on_failure", e.target.checked)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: { fontSize: 12 },
							children: copy.escalate
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.presetFlash
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: config.preset_flash ?? "default",
							onChange: (v) => field("preset_flash", v),
							options: presetOptions
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.presetPro
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: config.preset_pro ?? "default",
							onChange: (v) => field("preset_pro", v),
							options: presetOptions
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.presetReadonly
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: savedReadonlyPreset,
							onChange: (v) => field("preset_readonly", v),
							options: readonlyPresetOptions
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						title: copy.onApprovalHint,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.onApproval
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							value: config.on_approval ?? "abort",
							onChange: (v) => field("on_approval", v),
							options: [
								"abort",
								"deny",
								"wait"
							].map((mode) => ({
								value: mode,
								label: copy.onApprovalDesc[mode]
							}))
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: S.field,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.fieldLabel,
								children: copy.timeout
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								style: {
									...S.input,
									width: "100%",
									boxSizing: "border-box",
									...S.mono
								},
								type: "number",
								min: 60,
								max: TIMEOUT_MAX,
								step: 1,
								value: timeoutDraft ?? String(timeoutSaved),
								onChange: (e) => {
									setTimeoutDraft(e.target.value);
									setTimeoutError("");
								},
								onBlur: commitTimeout,
								onKeyDown: (e) => {
									if (e.key === "Enter") {
										e.preventDefault();
										e.currentTarget.blur();
									}
									if (e.key === "Escape") {
										e.preventDefault();
										setTimeoutDraft(null);
										setTimeoutError("");
									}
								}
							}),
							timeoutError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontSize: 11.5,
									color: "#f85149"
								},
								children: timeoutError
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					borderTop: "1px solid rgba(128,128,128,0.16)",
					paddingTop: 10,
					display: "flex",
					flexDirection: "column",
					gap: 10
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 8
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: { flex: 1 },
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									fontWeight: 600,
									fontSize: 12.5
								},
								children: copy.tierModels
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									fontSize: 11.5,
									opacity: .6
								},
								children: copy.tierModelsHint
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							title: copy.refreshProviders,
							disabled: providersLoading,
							style: {
								...S.btn,
								padding: "3px 8px",
								flexShrink: 0,
								opacity: providersLoading ? .5 : 1
							},
							onClick: () => {
								refreshProviders();
							},
							children: "↻"
						})]
					}),
					providersError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							fontSize: 11.5,
							color: "#f85149"
						},
						children: copy.providersLoadFailed(providersError)
					}),
					["flash", "pro"].map((tier) => {
						const rawProvider = typeof config[`${tier}_provider`] === "string" ? config[`${tier}_provider`].trim() : "";
						const rawModel = typeof config[`${tier}_model`] === "string" ? config[`${tier}_model`].trim() : "";
						const effective = resolveEffectiveBinding(tier, config);
						const provOpts = providerSelectOptions(providerCatalog, rawProvider, copy);
						const modelOpts = modelSelectOptions(tier, providerCatalog, config, copy);
						const matchedProv = providerCatalog.find((p) => p.id === effective.provider);
						const probeState = tierProbe[tier];
						const outcome = formatProbeOutcome(probeState, copy);
						const editingModel = tierModelInput?.tier === tier;
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								border: "1px solid rgba(128,128,128,0.16)",
								borderRadius: 8,
								padding: "9px 11px",
								display: "flex",
								flexDirection: "column",
								gap: 8
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										display: "flex",
										alignItems: "center",
										gap: 8,
										flexWrap: "wrap"
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontWeight: 600,
												fontSize: 12.5
											},
											children: tier
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: S.chip(effective.custom),
											children: effective.custom ? copy.tierCustomChip : copy.tierDefaultChip
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											style: {
												...S.mono,
												fontSize: 11.5,
												opacity: .7
											},
											children: [
												effective.provider,
												" / ",
												effective.model
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
										effective.custom && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											style: {
												...S.btn,
												padding: "2px 8px",
												opacity: .75
											},
											onClick: () => onTierProviderChange(tier, ""),
											children: copy.resetTierBinding
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											title: copy.probeTip,
											disabled: !!probeState?.busy,
											style: {
												...S.btn,
												padding: "2px 10px"
											},
											onClick: () => runTierProbe(tier),
											children: probeState?.busy ? copy.probing : copy.probeTier
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: S.blockGrid,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
										style: S.field,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: S.fieldLabel,
											children: copy.providerLabel
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
											value: rawProvider,
											onChange: (v) => onTierProviderChange(tier, v),
											options: provOpts
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: S.field,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
											htmlFor: `tier-model-${tier}`,
											style: S.fieldLabel,
											children: copy.modelLabel
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											style: {
												display: "flex",
												gap: 6,
												alignItems: "center"
											},
											children: [editingModel && tierModelInput ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													id: `tier-model-${tier}`,
													autoFocus: true,
													style: {
														...S.input,
														width: "100%",
														boxSizing: "border-box",
														...S.mono
													},
													value: tierModelInput.value,
													placeholder: copy.customModelPlaceholder,
													onChange: (e) => setTierModelInput((cur) => cur && cur.id === tierModelInput.id ? {
														...cur,
														value: e.target.value
													} : cur),
													onBlur: () => commitTierCustomModel(tierModelInput.id),
													onKeyDown: (e) => {
														if (e.key === "Enter") {
															e.preventDefault();
															commitTierCustomModel(tierModelInput.id);
														}
														if (e.key === "Escape") {
															e.preventDefault();
															cancelTierCustomModel(tierModelInput.id);
														}
													}
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													title: copy.confirmModelTip,
													style: {
														...S.btn,
														padding: "3px 8px",
														flexShrink: 0
													},
													onMouseDown: (e) => e.preventDefault(),
													onClick: () => commitTierCustomModel(tierModelInput.id),
													children: "✓"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													title: copy.cancelModelTip,
													style: {
														...S.btn,
														padding: "3px 8px",
														flexShrink: 0
													},
													onMouseDown: (e) => e.preventDefault(),
													onClick: () => cancelTierCustomModel(tierModelInput.id),
													children: "×"
												})
											] }) : modelOpts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
												style: {
													...S.input,
													flex: 1,
													opacity: .55
												},
												children: copy.noModelsOption
											}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
												id: `tier-model-${tier}`,
												value: rawModel,
												onChange: (v) => onTierModelChange(tier, v),
												options: modelOpts
											}), !editingModel && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												title: copy.customModelTip,
												style: {
													...S.btn,
													padding: "3px 8px",
													flexShrink: 0
												},
												onClick: () => {
													const nextId = ++tierModelEditIdRef.current;
													cancelledEditIdRef.current = null;
													setTierModelInput({
														id: nextId,
														tier,
														value: rawModel
													});
												},
												children: "✎"
											})]
										})]
									})]
								}),
								matchedProv && (!matchedProv.models || matchedProv.models.length === 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										fontSize: 11.5,
										opacity: .55
									},
									children: [copy.noModelsListed, matchedProv.models_error ? ` (${matchedProv.models_error})` : ""]
								}),
								probeState?.busy && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										fontSize: 11.5,
										opacity: .65
									},
									children: [
										copy.probing,
										" (",
										probeState.provider,
										" / ",
										probeState.model,
										")"
									]
								}),
								outcome && probeState && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										fontSize: 11.5,
										display: "flex",
										flexWrap: "wrap",
										gap: 6,
										alignItems: "center"
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											style: { color: outcome.color },
											children: [
												outcome.icon,
												" ",
												outcome.text
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											style: {
												...S.mono,
												fontSize: 11,
												opacity: .6
											},
											children: [
												probeState.provider,
												" / ",
												probeState.model
											]
										}),
										probeState.result?.checked_at && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: {
												fontSize: 11,
												opacity: .5
											},
											children: new Date(probeState.result.checked_at).toLocaleTimeString()
										})
									]
								})
							]
						}, tier);
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomTiersSection, {
				copy,
				customTiers: config.custom_tiers ?? EMPTY_CUSTOM_TIERS,
				presetOptions,
				providerCatalog,
				tierProbe,
				saveCustomTiers,
				runCustomTierProbe,
				clearCustomTierProbe
			})
		] })
	});
}
//#endregion
//#region src/client/components/IntegrationsSection.tsx
function IntegrationsSection({ copy, status, busy, act, agyAllowSafe, setAgyAllowSafe, agyAllowDispatch, setAgyAllowDispatch, agyCopyState, copyAgyRules }) {
	const statusLoaded = status !== null;
	const integrationRow = (name, installed, extra, installTarget, uninstallTarget, tips) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: S.card,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					fontWeight: 600,
					fontSize: 13,
					minWidth: 92
				},
				children: name
			}),
			statusLoaded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: S.chip(installed),
				children: installed ? `● ${copy.installed}` : `○ ${copy.notInstalled}`
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					...S.chip(false),
					opacity: .65
				},
				children: "…"
			}),
			extra,
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
			statusLoaded && !installed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				style: S.btn,
				title: tips.install,
				disabled: busy,
				onClick: () => {
					act(installTarget);
				},
				children: copy.install
			}),
			statusLoaded && installed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				style: S.btn,
				title: tips.update,
				disabled: busy,
				onClick: () => {
					act(installTarget);
				},
				children: copy.update
			}),
			statusLoaded && installed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				style: {
					...S.btn,
					opacity: .75
				},
				title: tips.restore,
				disabled: busy,
				onClick: () => {
					act(uninstallTarget, name);
				},
				children: copy.restore
			})
		]
	});
	const agyInstalled = !!status?.agy?.installed;
	const agyPerms = status?.agy?.permissions;
	const agyMode = agyPerms?.mode;
	const agyModeLabel = agyMode ? copy.agyPermChips[agyMode] ?? agyMode : null;
	const agyLegacyRules = Array.isArray(agyPerms?.legacyRules) ? agyPerms.legacyRules : [];
	const agyMigrationPending = Boolean(agyPerms?.migrationPending || agyLegacyRules.length > 0);
	const agyPayload = {
		allowSafePermissions: agyAllowSafe,
		allowDispatchPermissions: agyAllowDispatch
	};
	const selectedRulesText = agyDesktopPermissionsText(agyAllowSafe, agyAllowDispatch);
	const safeRulesText = AGY_SAFE_PERMISSION_RULES.join("\n");
	const allRulesText = AGY_ALL_PERMISSION_RULES.join("\n");
	const agyTips = copy.tips.agy;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			gap: 8
		},
		children: [
			integrationRow("Claude Code", !!status?.claude?.installed, statusLoaded && status?.claude?.installed ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: S.chip(!!status?.claude?.hud),
				children: copy.hud
			}) : null, "claude", "claude-uninstall", copy.tips.claude),
			integrationRow("Codex", !!status?.codex?.installed, null, "codex", "codex-uninstall", copy.tips.codex),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					...S.card,
					flexDirection: "column",
					alignItems: "stretch",
					gap: 10
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 10,
							flexWrap: "wrap"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontWeight: 600,
									fontSize: 13,
									minWidth: 92
								},
								children: "Antigravity"
							}),
							statusLoaded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.chip(agyInstalled),
								children: agyInstalled ? `● ${copy.installed}` : `○ ${copy.notInstalled}`
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									...S.chip(false),
									opacity: .65
								},
								children: "…"
							}),
							statusLoaded && agyInstalled && agyModeLabel && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.chip(agyMode !== "none"),
								children: agyModeLabel
							}),
							statusLoaded && agyMigrationPending && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontSize: 11.5,
									padding: "1px 8px",
									borderRadius: 99,
									border: "1px solid rgba(210,153,34,0.55)",
									color: "#d29922"
								},
								children: copy.agyMigrationBadge(agyLegacyRules.length)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
							statusLoaded && !agyInstalled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: S.btn,
								title: agyTips.install,
								disabled: busy,
								onClick: () => {
									act("agy", void 0, agyPayload);
								},
								children: copy.install
							}),
							statusLoaded && agyInstalled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: S.btn,
								title: agyTips.update,
								disabled: busy,
								onClick: () => {
									act("agy", void 0, agyPayload);
								},
								children: copy.update
							}),
							statusLoaded && agyInstalled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...S.btn,
									opacity: .75
								},
								title: agyTips.restore,
								disabled: busy,
								onClick: () => {
									act("agy-uninstall", "Antigravity");
								},
								children: copy.restore
							})
						]
					}),
					statusLoaded && agyMigrationPending && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						role: "status",
						style: {
							fontSize: 11.5,
							color: "#d29922",
							padding: "6px 9px",
							borderRadius: 6,
							border: "1px solid rgba(210,153,34,0.45)",
							lineHeight: 1.5
						},
						children: copy.agyMigrationHint(agyLegacyRules)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							borderTop: "1px solid rgba(128,128,128,0.16)",
							paddingTop: 9,
							display: "flex",
							flexDirection: "column",
							gap: 8
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									fontSize: 11.5,
									fontWeight: 600,
									opacity: .8
								},
								children: copy.agyPermsTitle
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: {
									display: "flex",
									alignItems: "flex-start",
									gap: 7,
									cursor: busy ? "not-allowed" : "pointer",
									opacity: busy ? .55 : 1,
									fontSize: 12
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "checkbox",
									style: { marginTop: 3 },
									disabled: busy,
									checked: agyAllowSafe,
									onChange: (e) => setAgyAllowSafe(e.target.checked)
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: copy.agyPermsSafe }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										...S.mono,
										fontSize: 11,
										opacity: .6
									},
									children: copy.agyPermsSafeDesc
								})] })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: {
									display: "flex",
									alignItems: "flex-start",
									gap: 7,
									cursor: busy ? "not-allowed" : "pointer",
									opacity: busy ? .55 : 1,
									fontSize: 12
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "checkbox",
									style: { marginTop: 3 },
									disabled: busy,
									checked: agyAllowDispatch,
									onChange: (e) => setAgyAllowDispatch(e.target.checked)
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: copy.agyPermsDispatch }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										...S.mono,
										fontSize: 11,
										opacity: .6
									},
									children: copy.agyPermsDispatchDesc
								})] })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: {
									borderTop: "1px dashed rgba(128,128,128,0.2)",
									paddingTop: 8,
									display: "flex",
									flexDirection: "column",
									gap: 6
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: {
											display: "flex",
											alignItems: "center",
											gap: 8,
											flexWrap: "wrap"
										},
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												style: {
													fontSize: 11.5,
													fontWeight: 600,
													opacity: .8
												},
												children: copy.agyDesktopTitle
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												style: {
													...S.btn,
													padding: "2px 9px",
													fontSize: 11.5
												},
												disabled: !selectedRulesText,
												onClick: () => {
													copyAgyRules("selected", selectedRulesText);
												},
												children: agyCopyState === "selected" ? `✓ ${copy.copied}` : copy.copyBtn
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												style: {
													...S.btn,
													padding: "2px 9px",
													fontSize: 11.5,
													opacity: .85
												},
												onClick: () => {
													copyAgyRules("safe", safeRulesText);
												},
												children: agyCopyState === "safe" ? `✓ ${copy.copied}` : copy.copySafeBtn
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												style: {
													...S.btn,
													padding: "2px 9px",
													fontSize: 11.5,
													opacity: .85
												},
												onClick: () => {
													copyAgyRules("all", allRulesText);
												},
												children: agyCopyState === "all" ? `✓ ${copy.copied}` : copy.copyAllBtn
											})
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										style: {
											fontSize: 11,
											opacity: .6
										},
										children: copy.agyDesktopHint
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										readOnly: true,
										rows: selectedRulesText ? Math.min(8, selectedRulesText.split("\n").length) : 2,
										value: selectedRulesText,
										placeholder: copy.agyDesktopEmpty,
										style: {
											...S.input,
											...S.mono,
											width: "100%",
											boxSizing: "border-box",
											fontSize: 11.5,
											resize: "none",
											opacity: selectedRulesText ? .9 : .65
										}
									})
								]
							})
						]
					})
				]
			}),
			integrationRow("Grok", !!status?.grok?.installed, null, "grok", "grok-uninstall", copy.tips.grok)
		]
	});
}
//#endregion
//#region src/client/components/WorkspaceGroup.tsx
/**
* Re-order one slice of a workspace group so the turns of a persistent session
* sit together (lowest turn index first) while every non-persistent row keeps
* exactly its current position. `groupJobs` (and its per-status ordering) stays
* untouched: `groupJobsBySession` only anchors each session block to the
* position of its first turn and never re-sorts loose rows, so a board without
* persistent turns is byte-for-byte the previous rendering.
*/
function sessionContiguous(list) {
	return groupJobsBySession(list).order.flatMap((e) => e.kind === "loose" ? [e.job] : e.session.turns);
}
/**
* One workspace group on the jobs board (WPC13): a header row — directory
* basename (bold), abbreviated full path, job count and an optional lock
* badge (🔒 backend · 7m42s) whose tooltip carries the old held-workspaces
* explanation — followed by that workspace's rows, with settled jobs tucked
* behind a per-group "Finished (n)" fold. Group and fold collapse states are
* remembered per workspace in localStorage.
*
* Batch 4: turns of one persistent session are pulled next to each other and a
* sub-header (↻ <short id> · N turns) is emitted above the block. Session ids
* are the React keys of those sub-headers, never the row index, so a re-poll
* that only refreshes fields cannot remount a block.
*/
function WorkspaceGroup({ group, locks, copy, renderRow }) {
	const wsKey = workspaceKey(group.cwd);
	const [collapsed, toggle] = useWorkspaceCollapse(wsKey);
	const [finishedCollapsed, toggleFinished] = useCollapseSection(`finished-jobs.${wsKey}`, true);
	const active = sessionContiguous(group.jobs.filter((j) => j.status === "running" || j.status === "orphaned" || j.status === "needs_input"));
	const finished = sessionContiguous(group.jobs.filter((j) => j.status !== "running" && j.status !== "orphaned" && j.status !== "needs_input"));
	/** Rows for one slice, with a sub-header above each persistent session block. */
	const renderSlice = (list, sliceKey) => {
		const bySession = groupJobsBySession(list);
		const sessionById = new Map(bySession.sessions.map((s) => [s.sessionId, s]));
		const emitted = /* @__PURE__ */ new Set();
		return list.flatMap((job) => {
			const sid = job?.persistent === true && job?.sessionId != null && job?.sessionId !== "" ? String(job.sessionId) : "";
			if (sid === "") return [renderRow(job)];
			const block = sessionById.get(sid);
			if (!block || emitted.has(sid)) return [];
			emitted.add(sid);
			return [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", {
				colSpan: 7,
				style: {
					...S.tight,
					fontSize: 11.5,
					padding: "5px 10px 5px 0",
					color: "#4a9eff"
				},
				title: sid,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: {
						...S.mono,
						whiteSpace: "nowrap"
					},
					children: [
						"↻ ",
						block.short,
						" · ",
						copy.sessionGroupTurns(block.turns.length)
					]
				}), block.active && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						marginLeft: 8,
						color: "#d29922"
					},
					children: copy.statusRunning
				})]
			}) }, `session-head:${sliceKey}:${sid}`), ...block.turns.map(renderRow)];
		});
	};
	const badge = lockBadgeOf(locks, group.cwd, copy);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
		colSpan: 7,
		role: "button",
		tabIndex: 0,
		"aria-expanded": !collapsed,
		title: collapsed ? copy.expand : copy.collapse,
		onClick: toggle,
		onKeyDown: (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				toggle();
			}
		},
		style: {
			...S.tight,
			cursor: "pointer",
			userSelect: "none",
			padding: "7px 10px 7px 0"
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				minWidth: 0
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					style: {
						fontSize: 11,
						width: 12,
						flexShrink: 0,
						textAlign: "center",
						opacity: .85
					},
					children: collapsed ? "▸" : "▾"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						fontWeight: 600,
						whiteSpace: "nowrap"
					},
					children: group.cwd === null ? copy.noCwdGroup : basenameOf(group.cwd)
				}),
				group.cwd !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					title: group.cwd,
					style: {
						...S.mono,
						fontSize: 11,
						opacity: .6,
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
						flexShrink: 1
					},
					children: abbrevPath(group.cwd)
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						fontSize: 11,
						opacity: .65
					},
					children: copy.countParens(group.jobs.length)
				}),
				group.jobs.some((j) => j.status === "needs_input") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						color: "#d29922",
						fontSize: 11
					},
					children: copy.statusNeedsInput
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
				badge && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					title: badge.title,
					onClick: (e) => e.stopPropagation(),
					style: {
						display: "inline-flex",
						alignItems: "center",
						gap: 4,
						fontSize: 11.5,
						padding: "1px 8px",
						borderRadius: 99,
						border: "1px solid rgba(210,153,34,0.5)",
						color: "#d29922",
						whiteSpace: "nowrap",
						cursor: "default"
					},
					children: badge.text
				})
			]
		})
	}) }), !collapsed && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		renderSlice(active, "active"),
		finished.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", {
			colSpan: 7,
			role: "button",
			tabIndex: 0,
			"aria-expanded": !finishedCollapsed,
			title: finishedCollapsed ? copy.expand : copy.collapse,
			onClick: toggleFinished,
			onKeyDown: (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					toggleFinished();
				}
			},
			style: {
				...S.tight,
				fontSize: 11.5,
				opacity: .75,
				cursor: "pointer",
				padding: "7px 10px 7px 0",
				userSelect: "none"
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					style: {
						fontSize: 11,
						width: 12,
						display: "inline-block",
						textAlign: "center"
					},
					children: finishedCollapsed ? "▸" : "▾"
				}),
				copy.finishedJobs,
				copy.countParens(finished.length)
			]
		}) }),
		finished.length > 0 && !finishedCollapsed && renderSlice(finished, "finished")
	] })] });
}
//#endregion
//#region src/client/components/JobsBoard.tsx
function JobsBoard({ copy, jobs, jobsLoaded, ghosts, procProbe, killing, dismissGhost, killGhostProc }) {
	const [hoverTask, setHoverTask] = (0, react.useState)(null);
	const hoverCloseTimerRef = (0, react.useRef)(null);
	const cancelHoverClose = (0, react.useCallback)(() => {
		if (hoverCloseTimerRef.current !== null) {
			clearTimeout(hoverCloseTimerRef.current);
			hoverCloseTimerRef.current = null;
		}
	}, []);
	const scheduleHoverClose = (0, react.useCallback)(() => {
		cancelHoverClose();
		hoverCloseTimerRef.current = setTimeout(() => {
			hoverCloseTimerRef.current = null;
			setHoverTask(null);
		}, 120);
	}, [cancelHoverClose]);
	(0, react.useEffect)(() => () => {
		cancelHoverClose();
	}, [cancelHoverClose]);
	const rows = jobsLoaded ? displayJobs(jobs, ghosts) : [];
	const groups = groupJobs(rows);
	const locks = workspaceLocks(rows);
	(0, react.useEffect)(() => {
		if (hoverTask && !rows.some((r) => r.id === hoverTask.id)) {
			cancelHoverClose();
			setHoverTask(null);
		}
	}, [
		hoverTask,
		rows,
		cancelHoverClose
	]);
	/** One job row: status (with orphan/stall labeling), progress, tokens and a
	* single-line task cell (WPC13). A persistent turn also carries its
	* "↻ <session> #<turn>" badge; one-shot rows are unchanged. */
	const renderJobRow = (job) => {
		const ghostRow = !!ghosts[job.id] && !jobs.some((l) => l?.id === job.id);
		const info = statusInfoOf(job, copy);
		const pb = procBadgeOf(job, procProbe[job.id]);
		const sessionTag = sessionTagOf(job);
		const tierText = `${job.tier ?? ""}/${job.effort ?? ""}`;
		const tierTitle = job.profile ? `${tierText} · profile: ${job.profile} · backend: ${job.backend}` : tierText;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", {
			style: job.status === "orphaned" ? { background: "rgba(240,136,62,0.05)" } : void 0,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					style: {
						...S.tight,
						...S.mono
					},
					title: job.origin ? `${job.id} · ${job.origin}` : job.id,
					children: String(job.id).replace(/-[a-z0-9]+$/, "")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					style: S.tight,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: S.chip(job.source === "claude-code" || job.source === "codex"),
						children: sourceLabel(job.source)
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					style: {
						...S.tight,
						maxWidth: 72,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap"
					},
					title: tierTitle,
					children: tierText
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					style: {
						...S.tight,
						minWidth: 82
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 4
						},
						title: job.currentTool ? `${info.title} · ${job.currentTool}` : info.title,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									color: info.color,
									cursor: "default"
								},
								children: "●"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontSize: 11,
									color: info.color,
									whiteSpace: "nowrap"
								},
								children: info.label
							}),
							ghostRow && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								title: copy.orphanDismiss,
								"aria-label": copy.orphanDismiss,
								style: {
									border: "none",
									background: "transparent",
									color: "inherit",
									cursor: "pointer",
									fontSize: 12,
									padding: 0,
									opacity: .55,
									lineHeight: 1
								},
								onClick: () => dismissGhost(job.id),
								children: "×"
							})
						]
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", {
					style: {
						...S.tight,
						...S.mono
					},
					title: copy.progressTip(elapsed(job.startedAt, job.endedAt), job.turn ?? "-", job.step ?? "-", job.toolCalls ?? "-"),
					children: [
						elapsed(job.startedAt, job.endedAt),
						" ",
						job.turn ?? "-",
						".",
						job.step ?? "-",
						" ",
						job.toolCalls ?? "-",
						"t"
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					style: {
						...S.tight,
						...S.mono
					},
					children: job.tokens ? `${ktok(job.tokens.input)}/${ktok(job.tokens.output)}` : "-"
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					style: {
						...S.cell,
						position: "relative"
					},
					onMouseEnter: (e) => {
						cancelHoverClose();
						const text = job.task ?? "";
						if (text.trim() === "") {
							setHoverTask(null);
							return;
						}
						const rect = e.currentTarget.getBoundingClientRect();
						setHoverTask({
							id: job.id,
							text,
							right: Math.max(8, window.innerWidth - rect.right),
							top: rect.bottom + 4,
							bottom: window.innerHeight - rect.top + 4,
							flip: rect.top < 240
						});
					},
					onMouseLeave: scheduleHoverClose,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 6,
							minWidth: 0
						},
						children: [
							sessionTag !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								title: copy.sessionTagTip(job.sessionId ?? "", job.turnIndex),
								style: {
									flexShrink: 0,
									...S.mono,
									fontSize: 11,
									color: "#4a9eff",
									whiteSpace: "nowrap",
									padding: "0 6px",
									borderRadius: 99,
									border: "1px solid rgba(74,158,255,0.5)"
								},
								children: sessionTag
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: {
									flex: 1,
									minWidth: 0,
									whiteSpace: "nowrap",
									overflow: "hidden",
									textOverflow: "ellipsis",
									lineHeight: 1.45,
									fontSize: 12.5
								},
								children: [job.task, job.status === "needs_input" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										whiteSpace: "normal",
										color: "#d29922",
										marginTop: 4
									},
									children: (job.questions ?? []).map((q) => q.question).join(" · ")
								})]
							}),
							pb && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								title: copy.procAliveBadgeTip(pb.pid),
								style: {
									flexShrink: 0,
									fontSize: 11,
									color: "#f0883e",
									whiteSpace: "nowrap",
									padding: "0 7px",
									borderRadius: 99,
									border: "1px solid rgba(240,136,62,0.55)"
								},
								children: copy.procAliveBadge
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: !!killing[job.id],
								title: copy.procKillTip(pb.pid),
								style: {
									flexShrink: 0,
									fontSize: 11,
									padding: "0 8px",
									borderRadius: 99,
									border: "1px solid rgba(240,136,62,0.65)",
									background: "transparent",
									color: "#f0883e",
									cursor: "pointer",
									whiteSpace: "nowrap"
								},
								onClick: (e) => {
									e.stopPropagation();
									killGhostProc(job.id);
								},
								children: killing[job.id] ? copy.procKilling : copy.procKill
							})] })
						]
					})
				})
			]
		}, job.id);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: S.section,
			children: copy.jobs
		}),
		!jobsLoaded || groups.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: { opacity: .55 },
			children: copy.empty
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			style: { overflowX: "auto" },
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
				style: {
					borderCollapse: "collapse",
					width: "100%",
					tableLayout: "fixed",
					minWidth: 800
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("colgroup", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 64 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 58 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 72 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 84 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 100 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 84 } }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("col", { style: { width: 338 } })
					] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: [
						copy.col.id,
						copy.col.source,
						copy.col.tier,
						copy.col.status,
						copy.col.progress,
						copy.col.tokens,
						copy.col.task
					].map((h) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
						style: {
							...S.tight,
							fontSize: 11,
							opacity: .55,
							fontWeight: 500
						},
						children: h
					}, h)) }) }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: groups.map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkspaceGroup, {
						group,
						locks,
						copy,
						renderRow: renderJobRow
					}, workspaceKey(group.cwd))) })
				]
			})
		}),
		hoverTask && (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			onMouseEnter: cancelHoverClose,
			onMouseLeave: scheduleHoverClose,
			style: {
				position: "fixed",
				right: hoverTask.right,
				zIndex: 9999,
				...hoverTask.flip ? { top: hoverTask.top } : { bottom: hoverTask.bottom },
				minWidth: 260,
				maxWidth: "min(420px, calc(100vw - 16px))",
				maxHeight: 180,
				overflowY: "auto",
				overflowWrap: "anywhere",
				padding: "8px 12px",
				borderRadius: 8,
				border: "1px solid rgba(128,128,128,0.35)",
				background: "Canvas",
				color: "CanvasText",
				boxShadow: "0 8px 28px rgba(0,0,0,0.22)",
				whiteSpace: "pre-wrap",
				fontSize: 12,
				lineHeight: 1.5
			},
			children: hoverTask.text
		}), document.body)
	] });
}
//#endregion
//#region src/client/copy.ts
const VISION_MODELS = {
	"claude-code": [
		"haiku",
		"sonnet",
		"opus"
	],
	codex: [
		"default",
		"gpt-5.4-mini",
		"gpt-5.6"
	],
	grok: ["default"],
	agy: ["default"]
};
const COPY = {
	zh: {
		label: "DSH Crew X",
		title: "DSH Crew X",
		intro: "把 Claude Code / Codex / Antigravity / Grok 的子任务通过标准 MCP 协议直调派给本实例的 DSH agent，实时在任务看板中跟踪进度。配置派发默认值、执行模式与 Hub 路由，以及接入视觉与生图能力，一键装进宿主。",
		integrations: "集成",
		collapse: "折叠",
		expand: "展开",
		installed: "已安装",
		notInstalled: "未安装",
		hud: "HUD 段",
		install: "安装",
		update: "更新",
		restore: "还原",
		confirmRestore: (name) => `确定从 ${name} 移除 dsh-crew-x 集成？（settings 会先备份）`,
		globalConfig: "全局配置",
		globalHint: "修改即时保存到 ~/.config/dsh-crew/config.json；Claude Code / Codex / Antigravity / Grok 的新会话自动读取为默认值（会话内可用 /dsh-config 或 dsh_worker_config 临时覆盖）。",
		tier: "默认档位",
		effort: "默认推理",
		mode: "执行模式",
		timeout: "默认超时(秒，60..7200)",
		hubUrl: "Hub 地址",
		timeoutInvalid: (min, max) => `请输入 ${min}..${max} 之间的整数秒数`,
		tierPolicy: "档位策略",
		escalate: "失败升档",
		tierPolicyDesc: {
			auto: "auto · orchestrator 自选",
			"flash-only": "只用 flash",
			"pro-only": "只用 pro"
		},
		escalateHint: "flash 失败自动用 pro 重试一次",
		presetFlash: "flash 模式",
		presetPro: "pro 模式",
		presetReadonly: "只读模式预设",
		presetReadonlyFollowTier: "跟随档位预设（默认）",
		onApproval: "审批策略",
		onApprovalDesc: {
			abort: "abort · 触发即快断",
			deny: "deny · 自动拒绝并续跑",
			wait: "wait · 保持等待审批"
		},
		onApprovalHint: "触发 DSH 审批提权请求时的行为：abort 立即以 approval_required 中止；deny 下发 approval/policy=never 自动拒绝并让模型改用允许的工具继续（主要适用于无人值守 read-only 审计，内置连续 5 次拒绝自动熔断 approval_denied_loop，无需人为绑定固定 max_steps；不建议设为 Windows permission=\"auto\" 写任务的全局默认，以免影响 ACL 自动 worktree 降级）；wait 保持等待人工审批。",
		builtInPresetNames: {
			standard: "标准模式",
			ptc: "PTC 模式",
			minimal: "极简模式",
			cordis: "创造模式"
		},
		visionProvider: "视觉 provider",
		visionModel: "视觉模型",
		imagegenProvider: "生图 provider",
		customProviders: "自定义 Provider",
		addProvider: "＋ 添加 Provider",
		noCustomProviders: "暂无。添加后会出现在上方的视觉 / 生图 provider 选择里。",
		providerName: "名称",
		modelsField: "模型列表（逗号分隔）",
		providerType: "接入方式",
		typeApi: "API · 兼容 OpenAI 接口",
		typeCli: "CLI · 本地命令",
		baseUrl: "Base URL",
		apiKey: "API Key",
		imagegenModel: "生图模型（留空=不提供生图）",
		visionCmd: "视觉命令（可选）",
		imagegenCmd: "生图命令（可选）",
		apiFormHint: "走 OpenAI 兼容接口：视觉调 {base}/chat/completions（图片以 base64 内联），生图调 {base}/images/generations。Key 保存在本机 ~/.config/dsh-crew/config.json，不会外发到第三方。",
		cliFormHint: "命令支持字符串模板（POSIX/Git Bash 下经 bash 执行；无 bash 的 Windows 下经 PowerShell 执行）或 JSON argv[] 字符串数组（如 [\"mycli\",\"see\",\"{image}\"]，直接派生进程不经 shell）。视觉: {image} {question} {model}，stdout 即答案；生图: {prompt} {output} {size}，命令须把图片写到 {output}。两条命令至少填一条。",
		saveProvider: "保存",
		cancel: "取消",
		edit: "编辑",
		del: "删除",
		testProvider: "连通测试",
		testing: "测试中…",
		testTip: "按当前填写的内容实测：API 会检查可达性与鉴权并真发一次视觉请求；CLI 会检查可执行文件并真跑一次视觉命令。生图只校验配置，不实际出图。",
		testPass: "连通正常",
		testFail: "连通失败",
		testTimeout: "连通测试超时（60s）",
		staleHub: "本 DSH 实例还在跑旧版插件，缺少该接口 —— 重启 DSH 后再试",
		loadAuthError: "鉴权失败（HTTP 401/403），请确认已在 DSH 宿主中登录或重新打开面板后重试。",
		loadPartialError: (names) => `部分数据加载失败：${names}`,
		retryBtn: "重试",
		saveFailed: (msg) => `保存失败：${msg}`,
		probeSaveFailed: (msg) => `配置保存失败，已取消探测：${msg}`,
		cmdInvalidJson: (field, msg) => `⚠ ${field} 格式无效：${msg}`,
		noModelsOption: "无可用模型",
		countParens: (n) => `（${n}）`,
		actionJoiner: "；",
		emptyResponse: (path, status) => `${path} → HTTP ${status}，响应为空`,
		badJson: (path, body) => `${path} → 非 JSON 响应: ${body}`,
		refreshModels: "重新从 CLI 获取模型列表",
		presetDefault: (id) => `default · 跟随 DSH${id ? ` (${id})` : ""}`,
		progressTip: (t, turn, step, calls) => `耗时 ${t} · 第${turn}轮第${step}步 · ${calls} 次工具调用`,
		confirmDeleteProvider: (n) => `删除自定义 provider「${n}」？`,
		needName: "⚠ 名称必填",
		needCmd: "⚠ 视觉/生图命令至少填一条",
		needBaseUrl: "⚠ Base URL 必填",
		needModels: "⚠ 模型列表至少填一个",
		keySet: "已配置",
		keyPlaceholder: "sk-…（留空则不发送 Authorization）",
		addModelTip: "添加模型到列表",
		removeModelTip: "从列表移除当前模型",
		modelPlaceholder: "模型 id，回车确认",
		capVision: "视觉",
		capImagegen: "生图",
		groupDispatch: "派发",
		groupRuntime: "运行",
		groupMultimodal: "多模态",
		cardDispatch: {
			t: "派发默认值",
			d: "orchestrator 未指定时的默认档位、推理强度与单任务超时上限，档位约束、失败升档、Agent 预设，以及 flash / pro 各自绑定的 DSH 模型路由。"
		},
		tierModels: "模型绑定",
		tierModelsHint: "从 DSH 已接入的 Provider 与模型目录中选择（留空恢复默认 deepseek-official）；点击右侧测试按钮可一键验证工具调用连通性。",
		providerLabel: "Provider",
		modelLabel: "模型",
		tierProviderDefault: "默认 · deepseek-official",
		tierModelDefault: (id) => `默认 · ${id}`,
		providerUnknown: "未在当前列表",
		providerUnsupported: "不支持 worker",
		refreshProviders: "刷新 DSH 模型目录",
		providersLoadFailed: (msg) => `无法获取 DSH 模型目录：${msg}`,
		customModelTip: "手动输入模型 ID",
		confirmModelTip: "确认模型 ID",
		cancelModelTip: "取消编辑",
		customModelPlaceholder: "输入模型 ID，回车确认",
		resetTierBinding: "恢复默认",
		tierDefaultChip: "默认",
		tierCustomChip: "自定义",
		noModelsListed: "该 Provider 未枚举模型，可点击右侧 ✎ 手动输入模型 ID",
		probeTier: "测试连通性",
		probing: "测试中…",
		probeTip: "调用 /_dsh/dsh-crew/worker-probe 发送一次无副作用的 noop 工具调用，验证该路线能否真正驱动 worker 工具执行",
		probeVerified: "连通正常 · 工具调用已验证",
		probeNoToolCall: "模型有响应但未完成工具调用（可能不支持 tool calling）",
		probeTimeout: "请求超时（25s）",
		probeRouteError: "路线错误（请检查 Provider 鉴权、模型名或适配器支持）",
		probeFailed: (msg) => `探测失败：${msg}`,
		customTiersTitle: "自定义档位",
		customTiersHint: "新增自定义档位（共享全局默认推理强度），每个档位独立绑定 Provider、模型与 Agent 预设；保存后可用于派发与探测。",
		customTiersEmpty: "暂无自定义档位。添加后可在派发时通过自定义档位名调度指定模型路线。",
		addCustomTier: "＋ 添加自定义档位",
		customTiersLimitHint: (max) => `已达上限（最多 ${max} 个自定义档位）`,
		customTierIdLabel: "档位 ID",
		customTierIdPlaceholder: "例如 glm-5.3-flash",
		customTierPresetLabel: "Agent 预设",
		customTierLockTip: "ID 已锁定（手动编辑或已保存）；点击解锁并跟随当前模型名",
		customTierUnlockTip: "ID 自动跟随当前模型名；手动编辑 ID 后将自动锁定",
		customTierResetIdToModel: "跟随模型",
		customTierLockedChip: "已锁定",
		customTierAutoChip: "自动",
		customTierSave: "保存",
		customTierSaving: "保存中…",
		customTierCancel: "取消",
		customTierDiscard: "放弃",
		customTierDelete: "删除",
		customTierConfirmDelete: (id) => `删除自定义档位「${id}」？`,
		customTierProbe: "探测",
		customTierProbeDisabledHint: "请先保存并修正当前行校验错误后再探测",
		customTierEscapeHint: "按 Esc 撤销未保存更改",
		customTierUnsavedBadge: "未保存",
		customTierDirtyBadge: "已修改",
		customTierNoProviders: "暂无可用 DSH Provider",
		customTierIdRequired: "档位 ID 不能为空",
		customTierIdTooLong: (max) => `档位 ID 不能超过 ${max} 个字符`,
		customTierIdInvalidChars: "档位 ID 不能包含空白或控制字符",
		customTierIdReserved: "不能使用保留名 flash 或 pro（不区分大小写）",
		customTierIdDuplicate: (id) => `档位 ID「${id}」已存在（不区分大小写）`,
		customTierProviderRequired: "必须选择 Provider",
		customTierProviderInvalid: "Provider 包含非法控制字符",
		customTierModelRequired: "必须选择或填写模型 ID",
		customTierModelInvalid: "模型 ID 包含非法控制字符",
		customTierPresetInvalid: "预设包含非法控制字符",
		customTierMaxExceeded: (max) => `自定义档位数量不能超过 ${max} 个`,
		hubDiscoveryHint: (hubUrl) => hubUrl ? `当前 Hub 实例地址：${hubUrl}（由后端回环服务发布并同步到 ~/.config/dsh-crew/hub.json，供 Claude Code / Codex / Antigravity / Grok 动态发现）。` : "当前 Hub 实例回环地址尚未发布（将在首次回环请求后同步到 ~/.config/dsh-crew/hub.json，供 Claude Code / Codex / Antigravity / Grok 动态发现）。",
		cardMM: {
			t: "视觉与生图",
			d: "给纯文本的 DSH 模型借来眼睛和画笔：describe_image、会话贴图转写与 generate_image 都用这里的设置。"
		},
		cardCustomProv: {
			t: "自定义 Provider",
			d: "接入自己的 API 或本地命令；保存后会出现在上面的视觉 / 生图 provider 选择里。"
		},
		modeDesc: {
			auto: "auto · 优先 hub",
			hub: "hub · 必须 hub"
		},
		save: "保存",
		saved: "已保存",
		jobs: "Worker 任务",
		empty: "当前没有 worker 任务。",
		statusRunning: "运行中",
		statusStalled: "疑似卡住",
		statusNeedsInput: "需输入",
		statusDone: "完成",
		statusFailed: "失败",
		statusCancelled: "已取消",
		statusOrphaned: "失联",
		statusTitle: (s) => `状态：${s}`,
		orphanWriterGone: (origin) => `所属实例已消失：写入该状态的进程（${origin}）已不存在，任务随它一起终止（最后状态 running）`,
		orphanVanished: (ago) => `任务从状态源消失（最后状态 running，${ago} 前最后一次见到）。很可能随所属实例退出而死亡；如果它其实在两次刷新间正常结束了，可点 × 清除`,
		orphanDismiss: "清除这条失联记录",
		procAliveBadge: "进程仍在",
		procKill: "杀死",
		procKilling: "终止中…",
		procKillDone: "已向失联进程发送终止信号",
		procKillAlreadyGone: "进程已不存在（可能已自行退出）",
		procAliveBadgeTip: (pid) => `任务已失联，但其工作进程仍在运行（pid ${pid}）：很可能是派活宿主崩溃后留下的孤儿进程`,
		procKillTip: (pid) => `杀死 pid ${pid}：先读取命令行校验确为 dsh-crew-x 外部 CLI 工作进程（agy / grok），再优雅终止（POSIX SIGTERM / Windows taskkill /T），约 3 秒后仍存活则强制结束（SIGKILL / taskkill /T /F）`,
		finishedJobs: "已结束",
		noCwdGroup: "（未指定工作区）",
		lockBadgeTip: (h) => `「${h?.cwd ?? "此工作区"}」正被运行中任务持锁（job ${h?.jobId} · backend ${h?.backend} · 开始于 ${h?.startedAt}）：对该 cwd 的再次派发会被拒绝，除非传 allow_concurrent_cwd: true。`,
		shardStale: (min) => `状态源已 ${min} 分钟没有写入（任务可能已无输出地卡住，或所属进程已死但状态源尚未清理）`,
		stalledTip: (last) => last ? `超过 120 秒无输出（上次输出 ${last} 前），进程仍存活；长时间工具调用可能误报` : "超过 120 秒无输出，进程仍存活；长时间工具调用可能误报",
		col: {
			id: "任务",
			source: "来源",
			tier: "档位",
			status: "状态",
			progress: "进度",
			tokens: "tokens ⇅",
			task: "内容"
		},
		working: "处理中…",
		tips: {
			claude: {
				install: "一键装进 Claude Code：注册本地 marketplace、claude plugin install、写入工具权限白名单、接线 claude-hud worker 段；修改 settings.json 前自动备份",
				update: "重跑安装流程：刷新注册与权限、迁移旧格式配置、更新 HUD 接线；幂等，可放心点",
				restore: "从 Claude Code 移除集成：清除 marketplace 注册、插件启用项与权限规则（settings 先备份）；不删除插件源码与已跑任务"
			},
			codex: {
				install: "把 dsh-crew MCP server 段（[mcp_servers.dsh-crew]，tool_timeout_sec = 7200）写入 ~/.codex/config.toml，把 /dsh-config、/dsh-status、/dsh-playbook 命令复制到 ~/.codex/prompts/，并清理旧版遗留的 ds-flash / ds-pro 角色文件（修改前自动备份）",
				update: "重新覆盖 ~/.codex/config.toml 的 MCP 段与命令文件，并清理旧版遗留角色文件；原文件先备份",
				restore: "从 ~/.codex/config.toml 移除 [mcp_servers.dsh-crew] 段，删除 ~/.codex/prompts/ 下的 dsh 命令文件，并清理遗留的 ds-flash / ds-pro 角色文件（修改前先备份）"
			},
			agy: {
				install: "把 dsh-crew MCP server 注册进 ~/.gemini/config/mcp_config.json，复制 skills（含 dsh-playbook），按下方勾选写入 ~/.gemini/antigravity-cli/settings.json 权限白名单，并清理旧版遗留的 ds-flash / ds-pro 代理（修改前自动备份）",
				update: "重新覆盖 MCP 配置、skills 与所选 CLI 权限白名单（取消勾选会同步清理对应 dsh-crew 规则），并清理旧版遗留代理；原文件先备份",
				restore: "从 ~/.gemini/config 移除 dsh-crew 的 mcp_config.json 条目、skills 与遗留代理，并从 ~/.gemini/antigravity-cli/settings.json 移除 mcp(dsh-crew/...) 规则（修改前备份）"
			},
			grok: {
				install: "把 dsh-crew MCP server 段写入 ~/.grok/config.toml，复制 dsh-config / dsh-status / dsh-playbook 命令到 ~/.grok/commands，并清理旧版遗留的 ds-flash / ds-pro 代理（修改前自动备份）。提示：grok 出于安全设计，在未信任的项目目录里不会启动仓库级 MCP server —— 全局安装不受影响，但在未信任目录里用 grok mcp doctor 检查时会看到 \"folder untrusted\"，换个目录或加 --trust 即可。",
				update: "重新覆盖 config.toml 的 MCP 段与命令，并清理旧版遗留代理（插件路径或配置变更后用）；原文件先备份",
				restore: "从 ~/.grok 移除 dsh-crew 的 config.toml 段、dsh 命令与遗留的 ds-flash / ds-pro 代理（修改前备份）"
			}
		},
		agyPermsTitle: "Antigravity CLI 权限白名单（~/.gemini/antigravity-cli/settings.json）",
		agyPermsSafe: "放行低风险查询与配置工具（推荐）",
		agyPermsSafeDesc: "dsh_worker_status · dsh_worker_result · dsh_worker_config · dsh_worker_probe",
		agyPermsDispatch: "放行执行与取消工具（默认保持询问 Ask，需明确勾选）",
		agyPermsDispatchDesc: "dsh_swarm_worker · dsh_worker_cancel · dsh_session_close",
		agyPermChips: {
			none: "全部询问 Ask",
			safe: "仅低风险放行 (4)",
			dispatch: "仅执行放行 (3)",
			all: "全部放行 (7)",
			custom: "自定义"
		},
		agyMigrationBadge: (n) => n > 0 ? `待迁移旧规则 (${n})` : "待迁移旧规则",
		agyMigrationHint: (rules) => rules.length > 0 ? `检测到 pre-v0.3.0 旧版权限规则（${rules.join(", ")}）。点击上方「更新」可自动迁移到 dsh_swarm_worker。` : "检测到 pre-v0.3.0 旧版权限规则。点击上方「更新」可自动迁移到 dsh_swarm_worker。",
		agyDesktopTitle: "Antigravity Desktop App UI 规则（Settings > General > Global Permissions）",
		agyDesktopHint: "桌面端独立读取 Global Permissions；可直接复制下方规则粘贴进去：",
		agyDesktopEmpty: "当前未勾选自动放行规则（全部工具保持询问 Ask）。可勾选上方推荐项，或使用右侧按钮快捷复制。",
		copyBtn: "复制规则",
		copySafeBtn: "复制低风险 (4)",
		copyAllBtn: "复制全部 (7)",
		copied: "已复制",
		copyFailed: "复制失败，请手动全选文本框复制",
		groupPersistent: "持久会话",
		cardPersistent: {
			t: "持久会话（可选）",
			d: "默认仍然是一次性任务：只有调用方显式传 persistent: true 或 session_id 才会复用同一个 DSH 会话。开启后空闲超时可自动回收，下面的卡片列出当前存活的会话。"
		},
		persistentSessions: "启用持久会话",
		persistentSessionsHint: "persistent_sessions：允许 dsh_swarm_worker 传 persistent / session_id，并启用 dsh_session_close。关闭时这些参数一律报 PERSISTENT_SESSIONS_DISABLED。",
		persistentIdleEnabled: "启用空闲超时自动回收",
		persistentIdleEnabledHint: "persistent_session_idle_timeout_enabled：Hub 定期关闭空闲超过阈值的持久会话（正在执行的轮次不会被回收）。",
		persistentIdleMinutes: "空闲超时（分钟，1..1440）",
		persistentIdleMinutesHint: "persistent_session_idle_timeout_minutes：超过该分钟数没有任何轮次的会话会被自动关闭。",
		persistentIdleInvalid: (min, max) => `请输入 ${min}..${max} 之间的整数分钟数`,
		sessionsTitle: "活跃持久会话",
		sessionsEmpty: "当前没有存活的持久会话。",
		sessionsLoadFailed: (msg) => `无法获取持久会话列表：${msg}`,
		sessionsRefresh: "刷新会话列表",
		sessionCol: {
			id: "会话",
			cwd: "工作区",
			tier: "档位 / 模型",
			turns: "轮数",
			status: "状态",
			lastActive: "最后活跃",
			actions: ""
		},
		sessionTurns: (n) => `${n} 轮`,
		sessionStatus: {
			running: "运行中",
			idle: "空闲",
			closed: "已关闭"
		},
		sessionWorktreeBadge: "worktree",
		sessionWorktreeTip: (path, from) => `工作区因 Windows ACL 失败降级到临时 Git Worktree：${path}${from ? `（降级自 ${from}）` : ""}`,
		sessionClose: "关闭",
		sessionClosing: "关闭中…",
		sessionCloseConfirm: (id) => `确定关闭持久会话 ${id}？其 DSH 上下文会一并销毁，之后无法再追加轮次。`,
		sessionCloseDone: (id) => `已关闭持久会话 ${id}`,
		sessionCloseFailed: (msg) => `关闭失败：${msg}`,
		sessionCloseErrorDismiss: "知道了",
		sessionTagTip: (id, turn) => `持久会话 ${id} 的第 ${turn} 轮`,
		sessionGroupTurns: (n) => `${n} 轮`,
		cardRuntimeHub: {
			t: "执行模式与 Hub 路由",
			d: "选择 worker 会话如何定位 DSH Hub（auto 或 hub），以及派发如何发现或按需冷启托管无头 Web Hub；独立进程（standalone）执行已在 v0.6.0 退役。Claude Code / Codex / Antigravity / Grok 共用同一套路由规则。"
		},
		hubTarget: "Hub 目标",
		hubTargetDesc: {
			auto: "auto · 先 Desktop，再托管 Web",
			desktop: "desktop · 仅 Desktop / 手动，永不自动启动",
			web: "web · 仅托管 Web Hub / DSHPLUGIN_CREW_HUB"
		},
		hubTargetHint: "只决定去哪里找 Hub：auto 先探 Desktop（hub.json / hub_url）再看或冷启托管 Web Hub；desktop 只连 Desktop/手动 Hub 永不冷启；web 仅使用托管无头 Web Hub（managed-hub.json / 按需冷启）或 DSHPLUGIN_CREW_HUB，绝不路由到 Desktop 或 hub_url。查询类工具永远传 allowAutoStart=false。",
		hubAutoStart: "允许按需自动启动托管 Hub",
		hubAutoStartHint: "hub_auto_start：派发时若没有可达 Hub，允许冷启一个托管的 `dsh --profile <hub_profile> --no-open --port 0`；关闭后只使用已运行的 Hub —— 此时若没有任何可达 Hub，派发以 HUB_UNAVAILABLE 失败关闭（standalone 执行已退役，绝不回退）。",
		hubDesktopNoBootHint: "hub_target = desktop 时只使用已运行的 Desktop / 手动 Hub，永不冷启托管 Web Hub，托管启动参数已禁用/收起。",
		hubAutoStartOffHint: "已关闭按需自动启动：仅使用已运行的 Hub —— 若没有任何可达 Hub，派发以 HUB_UNAVAILABLE 失败关闭（standalone 执行已退役，绝不回退），托管启动参数已收起。",
		hubIdleShutdown: "空闲自动关停（秒，0 = 关闭）",
		hubIdleShutdownHint: "hub_idle_shutdown_sec：被自动拉起的托管 Hub 在没有活跃等待者、运行中任务、在途 HTTP 请求与活跃持久会话时，空闲超过该秒数会自行退出；填 0 表示永不自动关停。",
		hubIdleInvalid: (min, max) => `请输入 ${min}..${max} 之间的整数秒数（0 = 关闭）`,
		hubProfile: "Hub Profile",
		hubProfileHint: "hub_profile：自动拉起托管 Hub 时传给 DSH 的 profile 名（`dsh --profile <name> --no-open --port 0`）。须为 1..64 位，以字母/数字/下划线开头，仅含字母、数字、._-，且不能包含 \"..\"。",
		hubProfileEmpty: "⚠ Profile 名不能为空",
		hubProfileInvalid: "⚠ Profile 名须为 1..64 位，以字母/数字/下划线开头，仅含字母、数字、._-，且不能包含 \"..\"",
		hubBootTimeout: "启动等待上限（秒，1..120）",
		hubBootTimeoutHint: "hub_boot_timeout_sec：等待托管 Hub 就绪的最长秒数，超时返回 HUB_UNAVAILABLE（附 hub_diagnostics）。",
		hubBootInvalid: (min, max) => `请输入 ${min}..${max} 之间的整数秒数`,
		hubPinningHint: "路由一旦确定，单个任务 / 持久会话会钉在同一个 Hub 上（后续轮次不会改路由）；自动拉起的 Hub 关停中会返回 503 HUB_SHUTTING_DOWN，客户端自动重试。",
		hubAdvancedTitle: "高级：手动固定 Hub 地址",
		hubAdvancedCustomReminder: "检测到自定义 hub_url，已自动展开。仅在 hub_target 为 auto 或 desktop 时优先尝试此地址（hub_target = web 会忽略 hub_url，仅走托管 Web Hub 或 DSHPLUGIN_CREW_HUB）。清空或恢复默认 http://127.0.0.1:3080 可交由自动发现。",
		hubAdvancedHint: "仅需固定非常驻地址时才需填写；日常使用 Desktop 动态发现（hub.json）或托管 Web Hub（managed-hub.json）即可。",
		hubUrlReset: "恢复默认",
		hubUrlInvalid: "⚠ Hub 地址必须留空，或为不含凭证/查询参数/锚点/反斜杠的回环 http(s) 地址（localhost、127.x.x.x 或 [::1]，禁止 0.0.0.0 / :: / 端口 0）"
	},
	en: {
		label: "DSH Crew X",
		title: "DSH Crew X",
		intro: "Dispatch Claude Code / Codex / Antigravity / Grok subtasks directly via MCP to DSH agents within this instance, with live progress on the worker board. Configure dispatch defaults, execution & Hub routing, and vision/image generation, then one-click install into the host.",
		integrations: "Integrations",
		collapse: "Collapse",
		expand: "Expand",
		installed: "installed",
		notInstalled: "not installed",
		hud: "HUD segment",
		install: "Install",
		update: "Update",
		restore: "Restore",
		confirmRestore: (name) => `Remove the dsh-crew-x integration from ${name}? (settings are backed up first)`,
		globalConfig: "Global configuration",
		globalHint: "Changes save instantly to ~/.config/dsh-crew/config.json; new Claude Code / Codex / Antigravity / Grok sessions pick them up as defaults (override per session with /dsh-config or dsh_worker_config).",
		tier: "Default tier",
		effort: "Default effort",
		mode: "Mode",
		timeout: "Timeout (s, 60..7200)",
		hubUrl: "Hub URL",
		timeoutInvalid: (min, max) => `Enter a whole number of seconds between ${min} and ${max}`,
		tierPolicy: "Tier policy",
		escalate: "Escalate on failure",
		tierPolicyDesc: {
			auto: "auto · orchestrator picks",
			"flash-only": "flash only",
			"pro-only": "pro only"
		},
		escalateHint: "retry a failed flash run once on pro",
		presetFlash: "flash preset",
		presetPro: "pro preset",
		presetReadonly: "read-only preset",
		presetReadonlyFollowTier: "Follow tier preset (default)",
		onApproval: "Approval policy",
		onApprovalDesc: {
			abort: "abort · fail fast",
			deny: "deny · auto-reject & continue",
			wait: "wait · hold for approval"
		},
		onApprovalHint: "What to do when DSH asks for approval: abort stops immediately with approval_required; deny sets approval/policy=never so escalations auto-reject in-band and the worker continues with allowed tools (aimed at unattended read-only tasks, with a built-in 5 consecutive denials circuit breaker approval_denied_loop so no fixed max_steps cap is required; avoid as a global default for Windows permission=\"auto\" write tasks because it can affect ACL auto-worktree degradation); wait holds for manual approval.",
		builtInPresetNames: {
			standard: "Standard mode",
			ptc: "PTC mode",
			minimal: "Minimal mode",
			cordis: "Creator mode"
		},
		visionProvider: "Vision provider",
		visionModel: "Vision model",
		imagegenProvider: "Image-gen provider",
		customProviders: "Custom providers",
		addProvider: "+ Add provider",
		noCustomProviders: "None yet. Added providers appear in the vision / image-gen selects above.",
		providerName: "Name",
		modelsField: "Models (comma-separated)",
		providerType: "Connection",
		typeApi: "API · OpenAI-compatible",
		typeCli: "CLI · local command",
		baseUrl: "Base URL",
		apiKey: "API key",
		imagegenModel: "Image-gen model (empty = no image generation)",
		visionCmd: "Vision command (optional)",
		imagegenCmd: "Image-gen command (optional)",
		apiFormHint: "OpenAI-compatible: vision calls {base}/chat/completions (image inlined as base64), image-gen calls {base}/images/generations. The key is stored locally in ~/.config/dsh-crew/config.json and never sent to third parties.",
		cliFormHint: "Commands accept a string template (run via bash on POSIX/Git Bash, or PowerShell on Windows when bash is unavailable) or a JSON argv[] string array (e.g. [\"mycli\",\"see\",\"{image}\"], spawned directly without a shell). Vision: {image} {question} {model}, stdout is the answer; image-gen: {prompt} {output} {size}, the command must write the image to {output}. Fill in at least one command.",
		saveProvider: "Save",
		cancel: "Cancel",
		edit: "Edit",
		del: "Delete",
		testProvider: "Test",
		testing: "Testing…",
		testTip: "Probes what is currently filled in: API checks reachability and auth then makes one real vision call; CLI checks the executable then runs the vision command once. Image generation is only validated, never actually run.",
		testPass: "Connection OK",
		testFail: "Connection failed",
		testTimeout: "Connection test timed out (60s)",
		staleHub: "This DSH instance is still running an older build of the plugin and lacks this route — restart DSH and retry",
		loadAuthError: "Authentication failed (HTTP 401/403). Sign in to the DSH host or reopen this panel and retry.",
		loadPartialError: (names) => `Some panel data failed to load: ${names}`,
		retryBtn: "Retry",
		saveFailed: (msg) => `Save failed: ${msg}`,
		probeSaveFailed: (msg) => `Config save failed; probe aborted: ${msg}`,
		cmdInvalidJson: (field, msg) => `⚠ Invalid ${field}: ${msg}`,
		noModelsOption: "No models available",
		countParens: (n) => ` (${n})`,
		actionJoiner: "; ",
		emptyResponse: (path, status) => `${path} → HTTP ${status}, empty response`,
		badJson: (path, body) => `${path} → non-JSON response: ${body}`,
		refreshModels: "Re-fetch the model list from the CLI",
		presetDefault: (id) => `default · follow DSH${id ? ` (${id})` : ""}`,
		progressTip: (t, turn, step, calls) => `${t} elapsed · turn ${turn}, step ${step} · ${calls} tool calls`,
		confirmDeleteProvider: (n) => `Delete custom provider "${n}"?`,
		needName: "⚠ Name is required",
		needCmd: "⚠ Fill in at least one command",
		needBaseUrl: "⚠ Base URL is required",
		needModels: "⚠ Add at least one model",
		keySet: "set",
		keyPlaceholder: "sk-… (leave empty to send no Authorization header)",
		addModelTip: "Add a model to the list",
		removeModelTip: "Remove the current model from the list",
		modelPlaceholder: "model id, Enter to confirm",
		capVision: "vision",
		capImagegen: "image-gen",
		groupDispatch: "Dispatch",
		groupRuntime: "Runtime",
		groupMultimodal: "Multimodal",
		cardDispatch: {
			t: "Dispatch defaults",
			d: "Default tier, reasoning effort, and per-job timeout used when the orchestrator names none, plus tier clamping, failure escalation, Agent presets, and the DSH model route bound to flash / pro."
		},
		tierModels: "Tier model bindings",
		tierModelsHint: "Select from providers and models registered in DSH (leave on default to use deepseek-official). Click Test route to verify worker tool calling.",
		providerLabel: "Provider",
		modelLabel: "Model",
		tierProviderDefault: "Default · deepseek-official",
		tierModelDefault: (id) => `Default · ${id}`,
		providerUnknown: "not in catalog",
		providerUnsupported: "unsupported for workers",
		refreshProviders: "Refresh DSH provider catalog",
		providersLoadFailed: (msg) => `Failed to load DSH provider catalog: ${msg}`,
		customModelTip: "Enter a model ID manually",
		confirmModelTip: "Confirm model ID",
		cancelModelTip: "Cancel editing",
		customModelPlaceholder: "model id, Enter to confirm",
		resetTierBinding: "Reset",
		tierDefaultChip: "default",
		tierCustomChip: "custom",
		noModelsListed: "No models enumerated for this provider — click ✎ to enter a model ID manually",
		probeTier: "Test route",
		probing: "Testing…",
		probeTip: "Calls /_dsh/dsh-crew/worker-probe with a no-op tool call to verify this route can drive worker tools",
		probeVerified: "Verified · tool calling works",
		probeNoToolCall: "Responded without calling the tool (tool calling may be unsupported)",
		probeTimeout: "Timed out (25s)",
		probeRouteError: "Route error (check provider credentials, model id, or adapter support)",
		probeFailed: (msg) => `Probe failed: ${msg}`,
		customTiersTitle: "Custom tiers",
		customTiersHint: "Add custom worker tiers (sharing the global default effort) with independent provider, model, and preset bindings; saved tiers can be dispatched and probed.",
		customTiersEmpty: "No custom tiers yet. Add one to dispatch workers to a dedicated provider/model/preset route by tier name.",
		addCustomTier: "+ Add custom tier",
		customTiersLimitHint: (max) => `Limit reached (max ${max} custom tiers)`,
		customTierIdLabel: "Tier ID",
		customTierIdPlaceholder: "e.g. glm-5.3-flash",
		customTierPresetLabel: "Agent preset",
		customTierLockTip: "ID is locked (manually edited or saved); click to unlock and follow the selected model",
		customTierUnlockTip: "ID follows the selected model automatically; editing ID locks it",
		customTierResetIdToModel: "Follow model",
		customTierLockedChip: "locked",
		customTierAutoChip: "auto",
		customTierSave: "Save",
		customTierSaving: "Saving…",
		customTierCancel: "Cancel",
		customTierDiscard: "Discard",
		customTierDelete: "Delete",
		customTierConfirmDelete: (id) => `Delete custom tier "${id}"?`,
		customTierProbe: "Probe",
		customTierProbeDisabledHint: "Save valid changes before probing this tier",
		customTierEscapeHint: "Press Esc to revert unsaved changes",
		customTierUnsavedBadge: "unsaved",
		customTierDirtyBadge: "modified",
		customTierNoProviders: "No eligible DSH providers available",
		customTierIdRequired: "Tier ID is required",
		customTierIdTooLong: (max) => `Tier ID must be at most ${max} characters`,
		customTierIdInvalidChars: "Tier ID cannot contain whitespace or control characters",
		customTierIdReserved: "Reserved tier names \"flash\" and \"pro\" are not allowed (case-insensitive)",
		customTierIdDuplicate: (id) => `Tier ID "${id}" already exists (case-insensitive)`,
		customTierProviderRequired: "Provider is required",
		customTierProviderInvalid: "Provider contains forbidden control characters",
		customTierModelRequired: "Model ID is required",
		customTierModelInvalid: "Model ID contains forbidden control characters",
		customTierPresetInvalid: "Preset contains forbidden control characters",
		customTierMaxExceeded: (max) => `At most ${max} custom tiers are allowed`,
		hubDiscoveryHint: (hubUrl) => hubUrl ? `Active Hub URL: ${hubUrl} (published by the backend loopback server to ~/.config/dsh-crew/hub.json for automatic discovery across Claude Code / Codex / Antigravity / Grok).` : "Active Hub loopback URL not yet published (auto-synced to ~/.config/dsh-crew/hub.json on first loopback request for Claude Code / Codex / Antigravity / Grok discovery).",
		cardMM: {
			t: "Vision & image generation",
			d: "Lends the harness's text-only models eyes and a brush: describe_image, pasted-image transcription and generate_image all use these settings."
		},
		cardCustomProv: {
			t: "Custom providers",
			d: "Bring your own API or local command; saved providers appear in the vision / image-gen selects above."
		},
		modeDesc: {
			auto: "auto · prefer hub",
			hub: "hub · require hub"
		},
		save: "Save",
		saved: "Saved",
		jobs: "Worker jobs",
		empty: "No worker jobs yet.",
		statusRunning: "running",
		statusStalled: "stalled",
		statusNeedsInput: "needs input",
		statusDone: "done",
		statusFailed: "failed",
		statusCancelled: "cancelled",
		statusOrphaned: "orphaned",
		statusTitle: (s) => `status: ${s}`,
		orphanWriterGone: (origin) => `Owning instance gone: the process that wrote this status (${origin}) no longer exists — the job died with it (last status: running)`,
		orphanVanished: (ago) => `Vanished from the status feed while running (last seen ${ago} ago). Likely died with its owning instance; if it actually finished between refreshes, dismiss it with ×`,
		orphanDismiss: "Dismiss this orphaned record",
		procAliveBadge: "process still alive",
		procKill: "Kill",
		procKilling: "killing…",
		procKillDone: "Termination signal sent to the orphaned process",
		procKillAlreadyGone: "The process is already gone (it may have exited on its own)",
		procAliveBadgeTip: (pid) => `The job lost contact with the board, but its worker process is still running (pid ${pid}) - most likely an orphan left behind after its dispatching host died`,
		procKillTip: (pid) => `Kill pid ${pid}: reads and verifies the command line as an external CLI worker (agy / grok), then terminates gracefully (SIGTERM on POSIX / taskkill /T on Windows), escalating to SIGKILL / taskkill /T /F if it survives ~3s`,
		finishedJobs: "Finished",
		noCwdGroup: "(no workspace)",
		lockBadgeTip: (h) => `"${h?.cwd ?? "this workspace"}" is held by a running job (job ${h?.jobId} · backend ${h?.backend} · started ${h?.startedAt}): a second dispatch to this cwd is refused unless allow_concurrent_cwd: true is passed.`,
		shardStale: (min) => `status feed has not been written for ${min} min (job may be stuck with no output, or its process died but the feed was not cleaned up yet)`,
		stalledTip: (last) => last ? `No output for 120s (last output ${last} ago); the process is still alive — long tool runs can false-positive` : "No output for 120s; the process is still alive — long tool runs can false-positive",
		col: {
			id: "job",
			source: "source",
			tier: "tier",
			status: "status",
			progress: "progress",
			tokens: "tokens ⇅",
			task: "task"
		},
		working: "Working…",
		tips: {
			claude: {
				install: "One-click install into Claude Code: register local marketplace, claude plugin install, permission allowlist, claude-hud segment wiring; settings.json backed up first",
				update: "Re-run the installer: refresh registration & permissions, migrate legacy config, update HUD wiring; idempotent",
				restore: "Remove the integration from Claude Code: marketplace registration, plugin enablement and permission rules (settings backed up); plugin source and past jobs untouched"
			},
			codex: {
				install: "Write the [mcp_servers.dsh-crew] entry (tool_timeout_sec = 7200) into ~/.codex/config.toml, copy /dsh-config, /dsh-status, /dsh-playbook prompts into ~/.codex/prompts/, and clean up any legacy ds-flash / ds-pro roles (backed up first)",
				update: "Re-write the config.toml MCP section and prompts, and clean up any legacy role files (after path/config changes); originals backed up",
				restore: "Remove [mcp_servers.dsh-crew] from ~/.codex/config.toml, delete dsh prompts from ~/.codex/prompts/, and clean up any legacy ds-flash / ds-pro roles (backed up first)"
			},
			agy: {
				install: "Register the dsh-crew MCP server in ~/.gemini/config/mcp_config.json, copy skills (including dsh-playbook), write the selected permission allowlist to ~/.gemini/antigravity-cli/settings.json, and clean up any legacy ds-flash / ds-pro agents (backed up first)",
				update: "Re-write the MCP entry, skills, and selected CLI permission allowlist (unchecking removes matching dsh-crew rules), and clean up any legacy agents; originals backed up",
				restore: "Remove the dsh-crew mcp_config.json entry, skills, legacy agents, and mcp(dsh-crew/...) rules from ~/.gemini/antigravity-cli/settings.json (backed up first)"
			},
			grok: {
				install: "Write the dsh-crew MCP server section into ~/.grok/config.toml, copy dsh-config / dsh-status / dsh-playbook commands into ~/.grok/commands, and clean up any legacy ds-flash / ds-pro agents (backed up first). Note: by security design grok does not start repo-level MCP servers in untrusted project directories — a global install is unaffected, but grok mcp doctor reports \"folder untrusted\" in an untrusted directory; change directory or pass --trust.",
				update: "Re-write the config.toml MCP section and commands, and clean up any legacy agents (after path/config changes); originals backed up",
				restore: "Remove the dsh-crew config.toml section, dsh commands, and any legacy ds-flash / ds-pro agents from ~/.grok (backed up first)"
			}
		},
		agyPermsTitle: "Antigravity CLI permission allowlist (~/.gemini/antigravity-cli/settings.json)",
		agyPermsSafe: "Allow low-risk query & config tools (recommended)",
		agyPermsSafeDesc: "dsh_worker_status · dsh_worker_result · dsh_worker_config · dsh_worker_probe",
		agyPermsDispatch: "Allow dispatch & cancel tools (default Ask — check explicitly)",
		agyPermsDispatchDesc: "dsh_swarm_worker · dsh_worker_cancel · dsh_session_close",
		agyPermChips: {
			none: "all Ask",
			safe: "safe only (4)",
			dispatch: "dispatch only (3)",
			all: "all allowed (7)",
			custom: "custom"
		},
		agyMigrationBadge: (n) => n > 0 ? `legacy rules (${n})` : "legacy rules",
		agyMigrationHint: (rules) => rules.length > 0 ? `Detected pre-v0.3.0 permission rules (${rules.join(", ")}). Click Update above to migrate them to dsh_swarm_worker.` : "Detected pre-v0.3.0 permission rules. Click Update above to migrate them to dsh_swarm_worker.",
		agyDesktopTitle: "Antigravity Desktop App UI rules (Settings > General > Global Permissions)",
		agyDesktopHint: "Desktop App reads Global Permissions separately; copy the rules below and paste them there:",
		agyDesktopEmpty: "No auto-allow rules selected (all tools stay on Ask). Check an option above or use the quick-copy buttons.",
		copyBtn: "Copy rules",
		copySafeBtn: "Copy safe (4)",
		copyAllBtn: "Copy all (7)",
		copied: "Copied",
		copyFailed: "Copy failed — select and copy the text box manually",
		groupPersistent: "Persistent sessions",
		cardPersistent: {
			t: "Persistent sessions (opt-in)",
			d: "Dispatch stays one-shot by default: only an explicit persistent: true or session_id reuses one DSH session. When enabled, idle sessions can be reaped automatically and the card below lists the live ones."
		},
		persistentSessions: "Enable persistent sessions",
		persistentSessionsHint: "persistent_sessions: allows dsh_swarm_worker to take persistent / session_id and enables dsh_session_close. While off, those arguments fail with PERSISTENT_SESSIONS_DISABLED.",
		persistentIdleEnabled: "Reap idle sessions automatically",
		persistentIdleEnabledHint: "persistent_session_idle_timeout_enabled: the hub periodically closes sessions idle past the threshold (a turn that is still running is never reaped).",
		persistentIdleMinutes: "Idle timeout (minutes, 1..1440)",
		persistentIdleMinutesHint: "persistent_session_idle_timeout_minutes: a session with no turn for this many minutes is closed automatically.",
		persistentIdleInvalid: (min, max) => `Enter a whole number of minutes between ${min} and ${max}`,
		sessionsTitle: "Active persistent sessions",
		sessionsEmpty: "No persistent sessions are alive right now.",
		sessionsLoadFailed: (msg) => `Failed to load the persistent session list: ${msg}`,
		sessionsRefresh: "Refresh the session list",
		sessionCol: {
			id: "session",
			cwd: "workspace",
			tier: "tier / model",
			turns: "turns",
			status: "status",
			lastActive: "last active",
			actions: ""
		},
		sessionTurns: (n) => `${n} turn${n === 1 ? "" : "s"}`,
		sessionStatus: {
			running: "running",
			idle: "idle",
			closed: "closed"
		},
		sessionWorktreeBadge: "worktree",
		sessionWorktreeTip: (path, from) => `Workspace degraded to a temporary git worktree after a Windows ACL failure: ${path}${from ? ` (degraded from ${from})` : ""}`,
		sessionClose: "Close",
		sessionClosing: "closing…",
		sessionCloseConfirm: (id) => `Close persistent session ${id}? Its DSH context is destroyed with it and no further turn can be appended.`,
		sessionCloseDone: (id) => `Closed persistent session ${id}`,
		sessionCloseFailed: (msg) => `Close failed: ${msg}`,
		sessionCloseErrorDismiss: "Dismiss",
		sessionTagTip: (id, turn) => `Turn ${turn} of persistent session ${id}`,
		sessionGroupTurns: (n) => `${n} turn${n === 1 ? "" : "s"}`,
		cardRuntimeHub: {
			t: "Execution & Hub Routing",
			d: "Choose how worker sessions locate a DSH Hub (auto or hub), and how dispatches discover or cold-start a managed headless Web Hub. Standalone child-process execution was retired in v0.6.0. Shared across Claude Code, Codex, Antigravity, and Grok."
		},
		hubTarget: "Hub target",
		hubTargetDesc: {
			auto: "auto · Desktop first, then managed web",
			desktop: "desktop · desktop / manual only, never auto-starts",
			web: "web · managed web hub / DSHPLUGIN_CREW_HUB only"
		},
		hubTargetHint: "Chooses where a dispatch looks for a Hub: auto probes Desktop/manual (hub.json / hub_url) then managed web hub; desktop uses Desktop/manual only and never auto-starts; web uses the managed headless Web Hub (managed-hub.json / cold start) or DSHPLUGIN_CREW_HUB only — never routes to Desktop or hub_url. Read-only tools always pass allowAutoStart=false.",
		hubAutoStart: "Allow on-demand managed hub start",
		hubAutoStartHint: "hub_auto_start: when a dispatch finds no reachable hub, allow cold-starting a managed `dsh --profile <hub_profile> --no-open --port 0`; while off, only an already-running hub is used — with no reachable hub the dispatch fails closed with HUB_UNAVAILABLE (standalone execution was retired and never falls back).",
		hubDesktopNoBootHint: "With hub_target = desktop, dispatches only connect to a running Desktop / manual Hub and never cold-start a managed Web Hub; managed boot parameters are disabled/collapsed.",
		hubAutoStartOffHint: "On-demand auto-start is disabled: only already-running Hubs are used — with no reachable hub the dispatch fails closed with HUB_UNAVAILABLE (standalone execution was retired and never falls back); managed boot parameters are collapsed.",
		hubIdleShutdown: "Idle shutdown (seconds, 0 = off)",
		hubIdleShutdownHint: "hub_idle_shutdown_sec: an auto-started managed hub shuts itself down after this many idle seconds, counted only while it has no active waiters, no running jobs, no in-flight HTTP requests and no active persistent sessions. 0 disables idle shutdown.",
		hubIdleInvalid: (min, max) => `Enter a whole number of seconds between ${min} and ${max} (0 = off)`,
		hubProfile: "Hub profile",
		hubProfileHint: "hub_profile: the DSH profile passed to `dsh --profile <name> --no-open --port 0` when auto-starting a managed hub. Must be 1..64 chars matching [A-Za-z0-9_][A-Za-z0-9._-]* and must not contain \"..\".",
		hubProfileEmpty: "⚠ Profile name must not be empty",
		hubProfileInvalid: "⚠ Profile must be 1..64 chars matching [A-Za-z0-9_][A-Za-z0-9._-]* and must not contain \"..\"",
		hubBootTimeout: "Boot timeout (seconds, 1..120)",
		hubBootTimeoutHint: "hub_boot_timeout_sec: how long to wait for an auto-started managed hub to become ready before failing with HUB_UNAVAILABLE (and hub_diagnostics).",
		hubBootInvalid: (min, max) => `Enter a whole number of seconds between ${min} and ${max}`,
		hubPinningHint: "Once resolved, a job / persistent session stays pinned to that hub (later turns never re-route); a managed hub that is draining answers 503 HUB_SHUTTING_DOWN and the client retries.",
		hubAdvancedTitle: "Advanced: Pin Hub URL",
		hubAdvancedCustomReminder: "Custom hub_url detected (auto-expanded). Only tried first when hub_target is auto or desktop (hub_target = web ignores hub_url and uses only the managed Web Hub or DSHPLUGIN_CREW_HUB). Clear or reset to http://127.0.0.1:3080 to rely on auto-discovery.",
		hubAdvancedHint: "Only edit to pin a fixed custom address; normal Desktop dynamic discovery (hub.json) and managed Web Hub (managed-hub.json) work automatically.",
		hubUrlReset: "Reset default",
		hubUrlInvalid: "⚠ Hub URL must be empty or a loopback http(s) URL (localhost, 127.x.x.x, or [::1]) without credentials, query, fragment, backslash, wildcard host (0.0.0.0 / ::), or port 0"
	}
};
//#endregion
//#region src/client/components/MultimodalCard.tsx
const RESERVED_IDS = [
	"claude-code",
	"codex",
	"grok",
	"agy",
	"off",
	"custom",
	"default"
];
const PROVIDER_TEST_TIMEOUT_MS = 6e4;
function MultimodalCard({ copy, cfg, setNotice, get, post }) {
	const { config, setConfig, applyPatch, field } = cfg;
	const [dynModels, setDynModels] = (0, react.useState)({});
	const [modelsRefreshing, setModelsRefreshing] = (0, react.useState)(false);
	const modelsRefreshAbortRef = (0, react.useRef)(null);
	const [provForm, setProvForm] = (0, react.useState)(null);
	const [modelAdd, setModelAdd] = (0, react.useState)(null);
	const [testResult, setTestResult] = (0, react.useState)(null);
	const testSeqRef = (0, react.useRef)(0);
	const testAbortRef = (0, react.useRef)(null);
	const mountedRef = (0, react.useRef)(true);
	const visionModelId = (0, react.useId)();
	(0, react.useEffect)(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			testSeqRef.current += 1;
			testAbortRef.current?.abort();
			testAbortRef.current = null;
			modelsRefreshAbortRef.current?.abort();
			modelsRefreshAbortRef.current = null;
		};
	}, []);
	const clearFormTest = () => {
		if (testResult?.key === "form") {
			testSeqRef.current += 1;
			testAbortRef.current?.abort();
			testAbortRef.current = null;
			setTestResult(null);
		}
	};
	const activeVisionProvider = config?.vision_provider ?? "";
	(0, react.useEffect)(() => {
		if (activeVisionProvider !== "grok" && activeVisionProvider !== "agy") return;
		if (dynModels[activeVisionProvider]) return;
		const controller = new AbortController();
		get(`/vision-models?provider=${activeVisionProvider}`, controller.signal).then((r) => {
			if (controller.signal.aborted || !mountedRef.current) return;
			if (r.ok && r.models) setDynModels((d) => ({
				...d,
				[activeVisionProvider]: r.models
			}));
		}).catch(() => {});
		return () => controller.abort();
	}, [
		activeVisionProvider,
		dynModels,
		get
	]);
	if (!config) return null;
	const customProviders = config.custom_providers ?? [];
	const extraModels = config.extra_models ?? {};
	const provType = (p) => p.type ?? (hasCommand(p.vision_command) || hasCommand(p.imagegen_command) ? "cli" : "api");
	const canSee = (p) => provType(p) === "cli" ? hasCommand(p.vision_command) : !!p.base_url && (p.models?.length ?? 0) > 0;
	const canDraw = (p) => provType(p) === "cli" ? hasCommand(p.imagegen_command) : !!p.base_url && !!String(p.imagegen_model ?? "").trim();
	const visionProviderOptions = [
		{ value: "claude-code" },
		{ value: "codex" },
		{ value: "grok" },
		{ value: "agy" },
		...customProviders.filter(canSee).map((p) => ({
			value: p.id,
			label: p.name || p.id
		})),
		{ value: "off" }
	];
	const imagegenProviderOptions = [
		{ value: "codex" },
		{
			value: "agy",
			label: "agy (nano banana)"
		},
		{
			value: "grok",
			label: "grok (imagine)"
		},
		...customProviders.filter(canDraw).map((p) => ({
			value: p.id,
			label: p.name || p.id
		})),
		{ value: "off" }
	];
	const visionModelOptions = (() => {
		const p = config.vision_provider;
		const custom = customProviders.find((c) => c.id === p);
		const base = custom ? [{ value: "default" }, ...(custom.models ?? []).map((m) => ({ value: m }))] : dynModels[p] ?? (VISION_MODELS[p] ?? ["default"]).map((m) => ({ value: m }));
		const extras = (extraModels[p] ?? []).filter((m) => !base.some((o) => o.value === m)).map((m) => ({ value: m }));
		return [...base, ...extras];
	})();
	const commitModelAdd = () => {
		const m = (modelAdd ?? "").trim();
		setModelAdd(null);
		if (m === "") return;
		const p = config.vision_provider;
		const cur = extraModels[p] ?? [];
		const nextExtra = {
			...extraModels,
			[p]: cur.includes(m) ? cur : [...cur, m]
		};
		setConfig((c) => c ? {
			...c,
			extra_models: nextExtra,
			vision_model: m
		} : c);
		applyPatch({
			extra_models: nextExtra,
			vision_model: m
		});
	};
	const removeCurrentModel = () => {
		const p = config.vision_provider;
		const m = config.vision_model;
		const nextExtra = {
			...extraModels,
			[p]: (extraModels[p] ?? []).filter((x) => x !== m)
		};
		const fallback = visionModelOptions.find((o) => o.value !== m)?.value ?? "default";
		setConfig((c) => c ? {
			...c,
			extra_models: nextExtra,
			vision_model: fallback
		} : c);
		applyPatch({
			extra_models: nextExtra,
			vision_model: fallback
		});
	};
	const saveProviderForm = () => {
		if (!provForm) return;
		const name = provForm.name.trim();
		if (name === "") {
			setNotice(copy.needName);
			return;
		}
		const models = provForm.models.split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean);
		let entry;
		let id = provForm.originalId;
		if (!id) {
			const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "provider";
			id = base;
			let n = 2;
			while (RESERVED_IDS.includes(id) || customProviders.some((p) => p.id === id)) id = `${base}-${n++}`;
		}
		if (provForm.type === "cli") {
			const parsedVision = parseCommandFromInput(provForm.vision_command);
			if (!parsedVision.ok) {
				setNotice(copy.cmdInvalidJson(copy.visionCmd, parsedVision.error));
				return;
			}
			const parsedImagegen = parseCommandFromInput(provForm.imagegen_command);
			if (!parsedImagegen.ok) {
				setNotice(copy.cmdInvalidJson(copy.imagegenCmd, parsedImagegen.error));
				return;
			}
			if (!hasCommand(parsedVision.value) && !hasCommand(parsedImagegen.value)) {
				setNotice(copy.needCmd);
				return;
			}
			entry = {
				id,
				name,
				type: "cli",
				models,
				...parsedVision.value !== void 0 ? { vision_command: parsedVision.value } : {},
				...parsedImagegen.value !== void 0 ? { imagegen_command: parsedImagegen.value } : {}
			};
		} else {
			if (provForm.base_url.trim() === "") {
				setNotice(copy.needBaseUrl);
				return;
			}
			if (models.length === 0) {
				setNotice(copy.needModels);
				return;
			}
			entry = {
				id,
				name,
				type: "api",
				models,
				base_url: provForm.base_url.trim(),
				api_key: provForm.api_key,
				imagegen_model: provForm.imagegen_model.trim()
			};
		}
		const patch = { custom_providers: provForm.originalId ? customProviders.map((p) => p.id === provForm.originalId ? entry : p) : [...customProviders, entry] };
		if (provForm.originalId) {
			if (config.vision_provider === provForm.originalId) {
				if (!canSee(entry)) {
					patch.vision_provider = "off";
					patch.vision_model = "";
				} else if (config.vision_model !== "" && config.vision_model !== "default" && !(entry.models ?? []).includes(config.vision_model) && !(extraModels[provForm.originalId] ?? []).includes(config.vision_model)) patch.vision_model = entry.models?.[0] ?? "default";
			}
			if (config.imagegen_provider === provForm.originalId && !canDraw(entry)) patch.imagegen_provider = "off";
		}
		setConfig((c) => c ? {
			...c,
			...patch
		} : c);
		applyPatch(patch);
		clearFormTest();
		setProvForm(null);
	};
	const runProviderTest = (key, label, entry) => {
		const seq = ++testSeqRef.current;
		testAbortRef.current?.abort();
		const controller = new AbortController();
		testAbortRef.current = controller;
		const timeoutId = setTimeout(() => controller.abort(), PROVIDER_TEST_TIMEOUT_MS);
		setTestResult({
			key,
			label,
			busy: true
		});
		post("/provider-test", entry, controller.signal).then((r) => {
			if (testSeqRef.current !== seq || !mountedRef.current) return;
			setTestResult(r.ok && r.result ? {
				key,
				label,
				busy: false,
				ok: r.result.ok,
				steps: r.result.steps
			} : {
				key,
				label,
				busy: false,
				ok: false,
				error: r.error
			});
		}).catch((e) => {
			if (testSeqRef.current !== seq || !mountedRef.current) return;
			setTestResult({
				key,
				label,
				busy: false,
				ok: false,
				error: controller.signal.aborted ? copy.testTimeout : errorMessage(e)
			});
		}).finally(() => {
			clearTimeout(timeoutId);
			if (testAbortRef.current === controller) testAbortRef.current = null;
		});
	};
	/** Shared renderer for a test outcome bound strictly to its originating row/form key (I-04). */
	const testReport = (key) => {
		if (!testResult || testResult.key !== key) return null;
		if (testResult.busy) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: {
				fontSize: 11.5,
				opacity: .6
			},
			children: [
				copy.testing,
				" (",
				testResult.label,
				")"
			]
		});
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: {
				fontSize: 11.5,
				display: "flex",
				flexDirection: "column",
				gap: 2,
				paddingLeft: 2
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: { color: testResult.ok ? "#3fb950" : "#f85149" },
					children: [
						testResult.ok ? `✓ ${copy.testPass}` : `✗ ${copy.testFail}`,
						" · ",
						testResult.label
					]
				}),
				testResult.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						opacity: .7,
						wordBreak: "break-all"
					},
					children: testResult.error
				}),
				(testResult.steps ?? []).map((st, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: {
						opacity: .7,
						wordBreak: "break-all"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: { color: st.ok ? "#3fb950" : "#f85149" },
							children: st.ok ? "✓" : "✗"
						}),
						" ",
						st.name,
						": ",
						st.detail
					]
				}, i))
			]
		});
	};
	const deleteProvider = (id) => {
		const patch = { custom_providers: customProviders.filter((p) => p.id !== id) };
		if (config.vision_provider === id) {
			patch.vision_provider = "off";
			patch.vision_model = "";
		}
		if (config.imagegen_provider === id) patch.imagegen_provider = "off";
		if (testResult?.key === `row:${id}`) {
			testSeqRef.current += 1;
			testAbortRef.current?.abort();
			setTestResult(null);
		}
		setConfig((c) => c ? {
			...c,
			...patch
		} : c);
		applyPatch(patch);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBlock, {
		text: copy.cardMM,
		fields: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: S.field,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: S.fieldLabel,
					children: copy.visionProvider
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
					value: config.vision_provider,
					onChange: (p) => {
						const custom = customProviders.find((c) => c.id === p);
						const m = custom ? custom.models?.[0] ?? "default" : (VISION_MODELS[p] ?? ["default"])[0];
						setModelAdd(null);
						setConfig((c) => c ? {
							...c,
							vision_provider: p,
							vision_model: m
						} : c);
						applyPatch({
							vision_provider: p,
							vision_model: m
						});
					},
					options: visionProviderOptions
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: S.field,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
					htmlFor: visionModelId,
					style: S.fieldLabel,
					children: copy.visionModel
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						gap: 6,
						alignItems: "center"
					},
					children: [
						modelAdd === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
							id: visionModelId,
							value: config.vision_model,
							onChange: (v) => field("vision_model", v),
							options: visionModelOptions
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							id: visionModelId,
							autoFocus: true,
							style: {
								...S.input,
								width: "100%",
								boxSizing: "border-box",
								...S.mono
							},
							value: modelAdd,
							placeholder: copy.modelPlaceholder,
							onChange: (e) => setModelAdd(e.target.value),
							onBlur: commitModelAdd,
							onKeyDown: (e) => {
								if (e.key === "Enter") e.currentTarget.blur();
								if (e.key === "Escape") setModelAdd(null);
							}
						}),
						modelAdd === null && (config.vision_provider === "grok" || config.vision_provider === "agy") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							title: copy.refreshModels,
							disabled: modelsRefreshing,
							style: {
								...S.btn,
								padding: "3px 8px",
								flexShrink: 0,
								opacity: modelsRefreshing ? .5 : 1
							},
							onClick: () => {
								const p = config.vision_provider;
								modelsRefreshAbortRef.current?.abort();
								const controller = new AbortController();
								modelsRefreshAbortRef.current = controller;
								setModelsRefreshing(true);
								get(`/vision-models?provider=${p}&refresh=1`, controller.signal).then((r) => {
									if (!controller.signal.aborted && r.ok && r.models && mountedRef.current) setDynModels((d) => ({
										...d,
										[p]: r.models
									}));
								}).catch((e) => {
									if (!controller.signal.aborted && mountedRef.current) setNotice(errorMessage(e));
								}).finally(() => {
									if (modelsRefreshAbortRef.current === controller) modelsRefreshAbortRef.current = null;
									if (mountedRef.current) setModelsRefreshing(false);
								});
							},
							children: "↻"
						}),
						modelAdd === null && config.vision_provider !== "off" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							title: copy.addModelTip,
							style: {
								...S.btn,
								padding: "3px 8px",
								flexShrink: 0
							},
							onClick: () => setModelAdd(""),
							children: "＋"
						}),
						modelAdd === null && (extraModels[config.vision_provider] ?? []).includes(config.vision_model) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							title: copy.removeModelTip,
							style: {
								...S.btn,
								padding: "3px 8px",
								flexShrink: 0
							},
							onClick: removeCurrentModel,
							children: "−"
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: S.field,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: S.fieldLabel,
					children: copy.imagegenProvider
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
					value: config.imagegen_provider,
					onChange: (v) => field("imagegen_provider", v),
					options: imagegenProviderOptions
				})]
			})
		] })
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBlock, {
		text: copy.cardCustomProv,
		gridded: false,
		fields: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			customProviders.length === 0 && provForm === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 12,
					opacity: .5
				},
				children: copy.noCustomProviders
			}),
			customProviders.map((p) => {
				const rowKey = `row:${p.id}`;
				const label = p.name || p.id;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						flexDirection: "column",
						gap: 4
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 8,
							fontSize: 12.5
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: { fontWeight: 500 },
								children: label
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									...S.chip(false),
									opacity: .7
								},
								children: provType(p) === "api" ? "API" : "CLI"
							}),
							canSee(p) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.chip(true),
								children: copy.capVision
							}),
							canDraw(p) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.chip(true),
								children: copy.capImagegen
							}),
							provType(p) === "api" && !!p.api_key && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								style: {
									fontSize: 11.5,
									opacity: .5
								},
								children: ["key ", copy.keySet]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...S.btn,
									padding: "2px 8px"
								},
								title: copy.testTip,
								disabled: !!testResult?.busy,
								onClick: () => runProviderTest(rowKey, label, p),
								children: testResult?.key === rowKey && testResult.busy ? copy.testing : copy.testProvider
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...S.btn,
									padding: "2px 8px"
								},
								onClick: () => {
									clearFormTest();
									setProvForm({
										originalId: p.id,
										name: p.name ?? p.id,
										type: provType(p),
										models: (p.models ?? []).join(", "),
										base_url: p.base_url ?? "",
										api_key: p.api_key ?? "",
										imagegen_model: p.imagegen_model ?? "",
										vision_command: formatCommandForInput(p.vision_command),
										imagegen_command: formatCommandForInput(p.imagegen_command)
									});
								},
								children: copy.edit
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...S.btn,
									padding: "2px 8px",
									opacity: .75
								},
								onClick: () => {
									if (window.confirm(copy.confirmDeleteProvider(label))) deleteProvider(p.id);
								},
								children: copy.del
							})
						]
					}), testReport(rowKey)]
				}, p.id);
			}),
			provForm === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				style: S.btn,
				onClick: () => {
					clearFormTest();
					setProvForm({
						name: "",
						type: "api",
						models: "",
						base_url: "",
						api_key: "",
						imagegen_model: "",
						vision_command: "",
						imagegen_command: ""
					});
				},
				children: copy.addProvider
			}) }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					borderTop: "1px solid rgba(128,128,128,0.16)",
					paddingTop: 10,
					display: "flex",
					flexDirection: "column",
					gap: 10
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: S.blockGrid,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							style: S.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.fieldLabel,
								children: copy.providerName
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								autoFocus: true,
								style: {
									...S.input,
									width: "100%",
									boxSizing: "border-box"
								},
								value: provForm.name,
								onChange: (e) => setProvForm({
									...provForm,
									name: e.target.value
								})
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							style: S.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.fieldLabel,
								children: copy.providerType
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
								value: provForm.type,
								onChange: (v) => setProvForm({
									...provForm,
									type: v
								}),
								options: [{
									value: "api",
									label: copy.typeApi
								}, {
									value: "cli",
									label: copy.typeCli
								}]
							})]
						})]
					}),
					provForm.type === "api" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: S.blockGrid,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: S.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.fieldLabel,
									children: copy.baseUrl
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									style: {
										...S.input,
										width: "100%",
										boxSizing: "border-box",
										...S.mono
									},
									value: provForm.base_url,
									placeholder: "https://api.example.com/v1",
									onChange: (e) => setProvForm({
										...provForm,
										base_url: e.target.value
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: S.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.fieldLabel,
									children: copy.apiKey
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "password",
									autoComplete: "off",
									style: {
										...S.input,
										width: "100%",
										boxSizing: "border-box",
										...S.mono
									},
									value: provForm.api_key,
									placeholder: copy.keyPlaceholder,
									onChange: (e) => setProvForm({
										...provForm,
										api_key: e.target.value
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: S.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.fieldLabel,
									children: copy.modelsField
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									style: {
										...S.input,
										width: "100%",
										boxSizing: "border-box",
										...S.mono
									},
									value: provForm.models,
									placeholder: "gpt-4o-mini, qwen-vl-max",
									onChange: (e) => setProvForm({
										...provForm,
										models: e.target.value
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: S.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: S.fieldLabel,
									children: copy.imagegenModel
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									style: {
										...S.input,
										width: "100%",
										boxSizing: "border-box",
										...S.mono
									},
									value: provForm.imagegen_model,
									placeholder: "dall-e-3",
									onChange: (e) => setProvForm({
										...provForm,
										imagegen_model: e.target.value
									})
								})]
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							fontSize: 11.5,
							opacity: .55
						},
						children: copy.apiFormHint
					})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							style: S.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.fieldLabel,
								children: copy.visionCmd
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								style: {
									...S.input,
									width: "100%",
									boxSizing: "border-box",
									...S.mono
								},
								value: provForm.vision_command,
								placeholder: "mycli see {image} --ask {question} or [\"mycli\",\"see\",\"{image}\"]",
								onChange: (e) => setProvForm({
									...provForm,
									vision_command: e.target.value
								})
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							style: S.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.fieldLabel,
								children: copy.imagegenCmd
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								style: {
									...S.input,
									width: "100%",
									boxSizing: "border-box",
									...S.mono
								},
								value: provForm.imagegen_command,
								placeholder: "mycli gen {prompt} -o {output} or [\"mycli\",\"gen\",\"{prompt}\"]",
								onChange: (e) => setProvForm({
									...provForm,
									imagegen_command: e.target.value
								})
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							style: S.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: S.fieldLabel,
								children: copy.modelsField
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								style: {
									...S.input,
									width: "100%",
									boxSizing: "border-box",
									...S.mono
								},
								value: provForm.models,
								placeholder: "model-a, model-b",
								onChange: (e) => setProvForm({
									...provForm,
									models: e.target.value
								})
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								fontSize: 11.5,
								opacity: .55
							},
							children: copy.cliFormHint
						})
					] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							gap: 8,
							alignItems: "center"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: S.btn,
								onClick: saveProviderForm,
								children: copy.saveProvider
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: S.btn,
								title: copy.testTip,
								disabled: !!testResult?.busy,
								onClick: () => {
									const models = provForm.models.split(/[,，\n]+/).map((x) => x.trim()).filter(Boolean);
									const label = provForm.name.trim() || "draft";
									if (provForm.type === "cli") {
										const pv = parseCommandFromInput(provForm.vision_command);
										if (!pv.ok) {
											setNotice(copy.cmdInvalidJson(copy.visionCmd, pv.error));
											return;
										}
										const pi = parseCommandFromInput(provForm.imagegen_command);
										if (!pi.ok) {
											setNotice(copy.cmdInvalidJson(copy.imagegenCmd, pi.error));
											return;
										}
										runProviderTest("form", label, {
											id: provForm.originalId ?? "draft",
											name: label,
											type: "cli",
											models,
											...pv.value !== void 0 ? { vision_command: pv.value } : {},
											...pi.value !== void 0 ? { imagegen_command: pi.value } : {}
										});
									} else runProviderTest("form", label, {
										id: provForm.originalId ?? "draft",
										name: label,
										type: "api",
										models,
										base_url: provForm.base_url.trim(),
										api_key: provForm.api_key,
										imagegen_model: provForm.imagegen_model.trim()
									});
								},
								children: testResult?.key === "form" && testResult.busy ? copy.testing : copy.testProvider
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...S.btn,
									opacity: .75
								},
								onClick: () => {
									clearFormTest();
									setProvForm(null);
								},
								children: copy.cancel
							})
						]
					}),
					testReport("form")
				]
			})
		] })
	})] });
}
//#endregion
//#region src/client/components/PersistentSessionsCard.tsx
function PersistentSessionsCard({ copy, cfg }) {
	const { config, field, idleMinutesDraft, setIdleMinutesDraft, idleMinutesError, setIdleMinutesError, idleMinutesSaved, commitIdleMinutes } = cfg;
	const persistentEnabled = !!config?.persistent_sessions;
	const idleEnabled = config?.persistent_session_idle_timeout_enabled !== false;
	const minutesDisabled = !persistentEnabled || !idleEnabled;
	(0, react.useEffect)(() => {
		if (minutesDisabled) {
			setIdleMinutesDraft(null);
			setIdleMinutesError("");
		}
	}, [
		minutesDisabled,
		setIdleMinutesDraft,
		setIdleMinutesError
	]);
	if (!config) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBlock, {
		text: copy.cardPersistent,
		gridded: false,
		fields: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: {
					...S.field,
					flexDirection: "row",
					alignItems: "center",
					gap: 6,
					cursor: "pointer"
				},
				title: copy.persistentSessionsHint,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "checkbox",
					checked: persistentEnabled,
					onChange: (e) => field("persistent_sessions", e.target.checked)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { fontSize: 12.5 },
					children: copy.persistentSessions
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: {
					...S.field,
					flexDirection: "row",
					alignItems: "center",
					gap: 6,
					opacity: persistentEnabled ? 1 : .5,
					cursor: persistentEnabled ? "pointer" : "not-allowed"
				},
				title: copy.persistentIdleEnabledHint,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "checkbox",
					disabled: !persistentEnabled,
					checked: idleEnabled,
					onChange: (e) => field("persistent_session_idle_timeout_enabled", e.target.checked)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { fontSize: 12.5 },
					children: copy.persistentIdleEnabled
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: {
					...S.field,
					opacity: minutesDisabled ? .5 : 1
				},
				title: copy.persistentIdleMinutesHint,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: S.fieldLabel,
						children: copy.persistentIdleMinutes
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						style: {
							...S.input,
							width: "100%",
							boxSizing: "border-box",
							...S.mono,
							cursor: minutesDisabled ? "not-allowed" : void 0
						},
						type: "number",
						disabled: minutesDisabled,
						min: 1,
						max: IDLE_MINUTES_MAX,
						step: 1,
						value: idleMinutesDraft ?? String(idleMinutesSaved),
						onChange: (e) => {
							setIdleMinutesDraft(e.target.value);
							setIdleMinutesError("");
						},
						onBlur: commitIdleMinutes,
						onKeyDown: (e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								e.currentTarget.blur();
							}
							if (e.key === "Escape") {
								e.preventDefault();
								setIdleMinutesDraft(null);
								setIdleMinutesError("");
							}
						}
					}),
					idleMinutesError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: {
							fontSize: 11.5,
							color: "#f85149"
						},
						children: idleMinutesError
					})
				]
			})
		] })
	});
}
//#endregion
//#region src/client/components/RuntimeHubCard.tsx
function RuntimeHubCard({ copy, cfg }) {
	const { config, hubUrl, field, hubIdleDraft, setHubIdleDraft, hubIdleError, setHubIdleError, hubIdleSaved, commitHubIdle, hubProfileDraft, setHubProfileDraft, hubProfileError, setHubProfileError, hubProfileSaved, commitHubProfile, hubBootDraft, setHubBootDraft, hubBootError, setHubBootError, hubBootSaved, commitHubBoot, hubUrlDraft, setHubUrlDraft, hubUrlError, setHubUrlError, hubUrlSaved, commitHubUrl } = cfg;
	const hubUrlInputId = (0, react.useId)();
	const normalizedHubUrl = hubUrlSaved.trim().replace(/\/+$/, "");
	const hasCustomHubUrl = normalizedHubUrl !== "" && normalizedHubUrl !== "http://127.0.0.1:3080";
	const [advancedOpen, setAdvancedOpen] = (0, react.useState)(() => hasCustomHubUrl);
	(0, react.useEffect)(() => {
		if (hasCustomHubUrl) setAdvancedOpen(true);
	}, [hasCustomHubUrl]);
	const hubTarget = config?.hub_target ?? "auto";
	const hubAutoStart = config?.hub_auto_start !== false;
	const managedBootActive = hubTarget !== "desktop" && hubAutoStart;
	(0, react.useEffect)(() => {
		if (!managedBootActive) {
			setHubIdleDraft(null);
			setHubIdleError("");
			setHubBootDraft(null);
			setHubBootError("");
			setHubProfileDraft(null);
			setHubProfileError("");
		}
	}, [
		managedBootActive,
		setHubIdleDraft,
		setHubIdleError,
		setHubBootDraft,
		setHubBootError,
		setHubProfileDraft,
		setHubProfileError
	]);
	if (!config) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardBlock, {
		text: copy.cardRuntimeHub,
		gridded: false,
		fields: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: S.blockGrid,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					style: S.field,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: S.fieldLabel,
						children: copy.mode
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
						value: config.mode,
						onChange: (v) => field("mode", v),
						options: ["auto", "hub"].map((m) => ({
							value: m,
							label: copy.modeDesc[m]
						}))
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					style: S.field,
					title: copy.hubTargetHint,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: S.fieldLabel,
						children: copy.hubTarget
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CustomSelect, {
						value: hubTarget,
						onChange: (v) => field("hub_target", v),
						options: [
							"auto",
							"desktop",
							"web"
						].map((t) => ({
							value: t,
							label: copy.hubTargetDesc[t]
						}))
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: {
					...S.field,
					flexDirection: "row",
					alignItems: "center",
					gap: 6,
					opacity: hubTarget === "desktop" ? .5 : 1,
					cursor: hubTarget === "desktop" ? "not-allowed" : "pointer"
				},
				title: copy.hubAutoStartHint,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "checkbox",
					disabled: hubTarget === "desktop",
					checked: config.hub_auto_start !== false,
					onChange: (e) => field("hub_auto_start", e.target.checked)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { fontSize: 12 },
					children: copy.hubAutoStart
				})]
			}),
			managedBootActive ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: S.blockGrid,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					style: S.field,
					title: copy.hubIdleShutdownHint,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.hubIdleShutdown
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							style: {
								...S.input,
								width: "100%",
								boxSizing: "border-box",
								...S.mono
							},
							type: "number",
							min: 0,
							max: HUB_IDLE_MAX,
							step: 1,
							value: hubIdleDraft ?? String(hubIdleSaved),
							onChange: (e) => {
								setHubIdleDraft(e.target.value);
								setHubIdleError("");
							},
							onBlur: commitHubIdle,
							onKeyDown: (e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									e.currentTarget.blur();
								}
								if (e.key === "Escape") {
									e.preventDefault();
									setHubIdleDraft(null);
									setHubIdleError("");
								}
							}
						}),
						hubIdleError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								fontSize: 11.5,
								color: "#f85149"
							},
							children: hubIdleError
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
					style: S.field,
					title: copy.hubBootTimeoutHint,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: S.fieldLabel,
							children: copy.hubBootTimeout
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							style: {
								...S.input,
								width: "100%",
								boxSizing: "border-box",
								...S.mono
							},
							type: "number",
							min: 1,
							max: 120,
							step: 1,
							value: hubBootDraft ?? String(hubBootSaved),
							onChange: (e) => {
								setHubBootDraft(e.target.value);
								setHubBootError("");
							},
							onBlur: commitHubBoot,
							onKeyDown: (e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									e.currentTarget.blur();
								}
								if (e.key === "Escape") {
									e.preventDefault();
									setHubBootDraft(null);
									setHubBootError("");
								}
							}
						}),
						hubBootError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								fontSize: 11.5,
								color: "#f85149"
							},
							children: hubBootError
						})
					]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: S.field,
				title: copy.hubProfileHint,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: S.fieldLabel,
						children: copy.hubProfile
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						style: {
							...S.input,
							width: "100%",
							boxSizing: "border-box",
							...S.mono
						},
						value: hubProfileDraft ?? hubProfileSaved,
						placeholder: "web",
						onChange: (e) => {
							setHubProfileDraft(e.target.value);
							setHubProfileError("");
						},
						onBlur: commitHubProfile,
						onKeyDown: (e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								e.currentTarget.blur();
							}
							if (e.key === "Escape") {
								e.preventDefault();
								setHubProfileDraft(null);
								setHubProfileError("");
							}
						}
					}),
					hubProfileError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: {
							fontSize: 11.5,
							color: "#f85149"
						},
						children: hubProfileError
					})
				]
			})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: S.hintBox,
				children: hubTarget === "desktop" ? copy.hubDesktopNoBootHint : copy.hubAutoStartOffHint
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 11.5,
					opacity: .6
				},
				children: copy.hubDiscoveryHint(hubUrl)
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 11.5,
					opacity: .55
				},
				children: copy.hubPinningHint
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					borderTop: "1px solid rgba(128,128,128,0.16)",
					paddingTop: 8,
					display: "flex",
					flexDirection: "column",
					gap: 8
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					role: "button",
					tabIndex: 0,
					"aria-expanded": advancedOpen,
					onClick: () => setAdvancedOpen((v) => !v),
					onKeyDown: (e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							setAdvancedOpen((v) => !v);
						}
					},
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						cursor: "pointer",
						userSelect: "none",
						fontSize: 12,
						fontWeight: 500,
						opacity: .85
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"aria-hidden": "true",
							style: {
								fontSize: 10.5,
								width: 12,
								textAlign: "center"
							},
							children: advancedOpen ? "▾" : "▸"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: copy.hubAdvancedTitle }),
						hasCustomHubUrl && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								fontSize: 11,
								padding: "0 6px",
								borderRadius: 99,
								border: "1px solid rgba(210,153,34,0.5)",
								color: "#d29922"
							},
							children: normalizedHubUrl
						})
					]
				}), advancedOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						flexDirection: "column",
						gap: 8,
						paddingLeft: 18
					},
					children: [
						hasCustomHubUrl && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								fontSize: 11.5,
								color: "#d29922",
								padding: "6px 9px",
								borderRadius: 6,
								border: "1px solid rgba(210,153,34,0.4)",
								lineHeight: 1.5
							},
							children: copy.hubAdvancedCustomReminder
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: S.field,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: hubUrlInputId,
									style: S.fieldLabel,
									children: copy.hubUrl
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										display: "flex",
										gap: 6,
										alignItems: "center"
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										id: hubUrlInputId,
										style: {
											...S.input,
											width: "100%",
											boxSizing: "border-box",
											...S.mono
										},
										value: hubUrlDraft ?? hubUrlSaved,
										placeholder: "http://127.0.0.1:3080",
										onChange: (e) => {
											setHubUrlDraft(e.target.value);
											setHubUrlError("");
										},
										onBlur: commitHubUrl,
										onKeyDown: (e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												e.currentTarget.blur();
											}
											if (e.key === "Escape") {
												e.preventDefault();
												setHubUrlDraft(null);
												setHubUrlError("");
											}
										}
									}), hasCustomHubUrl && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										style: {
											...S.btn,
											padding: "3px 9px",
											fontSize: 11.5,
											flexShrink: 0
										},
										onMouseDown: (e) => e.preventDefault(),
										onClick: () => {
											setHubUrlDraft(null);
											setHubUrlError("");
											field("hub_url", "http://127.0.0.1:3080");
										},
										children: copy.hubUrlReset
									})]
								}),
								hubUrlError !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										fontSize: 11.5,
										color: "#f85149"
									},
									children: hubUrlError
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: {
								fontSize: 11.5,
								opacity: .55
							},
							children: copy.hubAdvancedHint
						})
					]
				})]
			})
		] })
	});
}
//#endregion
//#region src/client/index.tsx
const inject = ["slots", "locale"];
function isBindingInCommittedConfig(probeKey, binding, committed) {
	if (!committed) return false;
	if (probeKey === "flash" || probeKey === "pro") {
		const eff = resolveEffectiveBinding(probeKey, committed);
		return eff.provider === binding.provider && eff.model === binding.model;
	}
	const targetProvider = binding.provider.trim();
	const targetModel = binding.model.trim();
	return (committed.custom_tiers ?? []).some((t) => t.provider.trim() === targetProvider && t.model.trim() === targetModel);
}
function resolvePresetLabel(preset, copy) {
	const trimmedName = preset.name?.trim() ?? "";
	const localized = Object.hasOwn(copy.builtInPresetNames, preset.id) ? copy.builtInPresetNames[preset.id] : void 0;
	if (localized) {
		const isSystem = preset.trust === "system";
		const isUnflaggedBuiltIn = preset.trust == null && (!trimmedName || trimmedName === preset.id || trimmedName === COPY.zh.builtInPresetNames[preset.id] || trimmedName === COPY.en.builtInPresetNames[preset.id]);
		if (isSystem || isUnflaggedBuiltIn) return localized;
	}
	return trimmedName || preset.id;
}
function WorkersPanel({ ctx, badgeBridge }) {
	const locale = (0, react.useSyncExternalStore)((notify) => ctx.on("locale/change", notify), () => ctx.locale.getLocale().active, () => ctx.locale.getLocale().active);
	const copy = COPY[locale === "zh" ? "zh" : "en"];
	const mountedRef = (0, react.useRef)(true);
	(0, react.useEffect)(() => {
		mountedRef.current = true;
		const detachBadge = badgeBridge?.onPanelMount();
		return () => {
			mountedRef.current = false;
			detachBadge?.();
		};
	}, [badgeBridge]);
	const [jobs, setJobs] = (0, react.useState)([]);
	const [ghosts, setGhosts] = (0, react.useState)(() => readGhosts());
	const ghostsRef = (0, react.useRef)(ghosts);
	const lastWrittenGhostsRef = (0, react.useRef)(ghosts);
	const [procProbe, setProcProbe] = (0, react.useState)({});
	const procProbeAt = (0, react.useRef)({});
	const [killing, setKilling] = (0, react.useState)({});
	const [sessions, setSessions] = (0, react.useState)([]);
	const [sessionsLoaded, setSessionsLoaded] = (0, react.useState)(false);
	const [sessionsLoading, setSessionsLoading] = (0, react.useState)(false);
	const [sessionsError, setSessionsError] = (0, react.useState)("");
	const [sessionCloseError, setSessionCloseError] = (0, react.useState)("");
	const sessionsSeqRef = (0, react.useRef)(0);
	const sessionsAbortRef = (0, react.useRef)(null);
	const [closingSessions, setClosingSessions] = (0, react.useState)({});
	const [jobsLoaded, setJobsLoaded] = (0, react.useState)(false);
	const jobsSeqRef = (0, react.useRef)(0);
	const jobsAbortRef = (0, react.useRef)(null);
	const [status, setStatus] = (0, react.useState)(null);
	const statusRef = (0, react.useRef)(null);
	const [presetsLoaded, setPresetsLoaded] = (0, react.useState)(false);
	const presetsLoadedRef = (0, react.useRef)(false);
	const [presetRoster, setPresetRoster] = (0, react.useState)({ presets: [] });
	const [loadAuthError, setLoadAuthError] = (0, react.useState)(false);
	const [loadErrors, setLoadErrors] = (0, react.useState)([]);
	const loadErrorMapRef = (0, react.useRef)({});
	const syncLoadErrors = (0, react.useCallback)(() => {
		if (!mountedRef.current) return;
		const entries = Object.entries(loadErrorMapRef.current);
		setLoadAuthError(entries.some(([, info]) => info.auth));
		setLoadErrors(entries.map(([name, info]) => `${name} (${info.message})`));
	}, []);
	(0, react.useEffect)(() => {
		statusRef.current = status;
	}, [status]);
	(0, react.useEffect)(() => {
		presetsLoadedRef.current = presetsLoaded;
	}, [presetsLoaded]);
	(0, react.useEffect)(() => {
		ghostsRef.current = ghosts;
	}, [ghosts]);
	const presetOptions = (0, react.useMemo)(() => [{
		value: "default",
		label: copy.presetDefault(presetRoster.defaultId)
	}, ...presetRoster.presets.map((x) => ({
		value: x.id,
		label: resolvePresetLabel(x, copy)
	}))], [presetRoster, copy]);
	const [notice, setNoticeRaw] = (0, react.useState)("");
	const noticeTimerRef = (0, react.useRef)(null);
	const clearNoticeTimer = (0, react.useCallback)(() => {
		if (noticeTimerRef.current !== null) {
			clearTimeout(noticeTimerRef.current);
			noticeTimerRef.current = null;
		}
	}, []);
	const setNotice = (0, react.useCallback)((msg) => {
		clearNoticeTimer();
		setNoticeRaw(msg);
	}, [clearNoticeTimer]);
	const showNotice = (0, react.useCallback)((msg, autoClearMs) => {
		clearNoticeTimer();
		setNoticeRaw(msg);
		if (autoClearMs && autoClearMs > 0) noticeTimerRef.current = setTimeout(() => {
			noticeTimerRef.current = null;
			setNoticeRaw("");
		}, autoClearMs);
	}, [clearNoticeTimer]);
	const [busy, setBusy] = (0, react.useState)(false);
	const [providerCatalog, setProviderCatalog] = (0, react.useState)([]);
	const [providersLoading, setProvidersLoading] = (0, react.useState)(false);
	const [providersError, setProvidersError] = (0, react.useState)("");
	const providersSeqRef = (0, react.useRef)(0);
	const providersAbortRef = (0, react.useRef)(null);
	const [tierModelInput, setTierModelInput] = (0, react.useState)(null);
	const tierModelEditIdRef = (0, react.useRef)(0);
	const cancelledEditIdRef = (0, react.useRef)(null);
	const [tierProbe, setTierProbe] = (0, react.useState)({});
	const tierProbeSeq = (0, react.useRef)({});
	const tierProbeAbortRef = (0, react.useRef)({});
	const [integrationsCollapsed, toggleIntegrations] = useCollapseSection("integrations");
	const [globalConfigCollapsed, toggleGlobalConfig] = useCollapseSection("global-config");
	const [agyAllowSafe, setAgyAllowSafe] = (0, react.useState)(true);
	const [agyAllowDispatch, setAgyAllowDispatch] = (0, react.useState)(false);
	const agyPermInitRef = (0, react.useRef)(false);
	const [agyCopyState, setAgyCopyState] = (0, react.useState)(null);
	const agyCopyTimerRef = (0, react.useRef)(null);
	/**
	* Security Contract (I-07): ALL browser requests MUST stay on relative
	* `/_dsh/dsh-crew/*` paths with `credentials: 'same-origin'` (never call
	* `hubUrl` directly). In DSH Desktop 0.3, the `dsh-app://app` protocol bridge
	* (`forwardWebRequest`) strips `Origin`/`Host`/`Cookie` and forwards to the
	* loopback host with the Desktop session cookie, so the hub's loopback guard
	* succeeds without whitelisting `dsh-app://app`.
	*/
	const readJson = (0, react.useCallback)(async (res, path) => (await readJsonResponse(res, path, copy)).data, [copy]);
	/** Every request carries the active locale: the panel is the authority on it
	* (DSH's setting may be unset), and the hub localizes its own strings from it. */
	const withLang = (0, react.useCallback)((path) => `${API}${path}${path.includes("?") ? "&" : "?"}lang=${locale === "zh" ? "zh" : "en"}`, [locale]);
	const get = (0, react.useCallback)(async (path, signal) => readJson(await fetch(withLang(path), {
		cache: "no-store",
		credentials: "same-origin",
		...signal ? { signal } : {}
	}), path), [readJson, withLang]);
	const post = (0, react.useCallback)(async (path, body, signal) => readJson(await fetch(withLang(path), {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			...body,
			lang: locale === "zh" ? "zh" : "en"
		}),
		credentials: "same-origin",
		...signal ? { signal } : {}
	}), path), [
		readJson,
		withLang,
		locale
	]);
	const cfg = useCrewConfig({
		copy,
		post,
		setNotice,
		showNotice
	});
	const { config, setConfig, setCommittedConfig, committedConfigRef, patchSeqRef, fieldSeqRef, inFlightSeqsRef, failedFieldErrorsRef, getFieldSaveError, getPendingFieldSeqs, getFailedFieldErrorForSeqs, rollbackFields, setHubUrl, configSaveChainRef, applyPatch } = cfg;
	const configRef = (0, react.useRef)(config);
	(0, react.useEffect)(() => {
		configRef.current = config;
	}, [config]);
	(0, react.useEffect)(() => {
		if (ghosts === lastWrittenGhostsRef.current) return;
		lastWrittenGhostsRef.current = ghosts;
		writeGhosts(ghosts);
	}, [ghosts]);
	const mergeJobs = (0, react.useCallback)((fresh) => {
		setJobs(fresh);
		setJobsLoaded(true);
		setGhosts((g) => reconcileGhosts(fresh, g, Date.now()));
		const running = fresh.filter((j) => j.status === "running" && j.originWriterAlive !== false).length;
		badgeBridge?.reportRunningCount(running);
	}, [badgeBridge]);
	const dismissGhost = (0, react.useCallback)((id) => {
		setGhosts((g) => {
			if (!(id in g)) return g;
			const n = { ...g };
			delete n[id];
			return n;
		});
		delete procProbeAt.current[id];
		setProcProbe((s) => {
			if (!(id in s)) return s;
			const n = { ...s };
			delete n[id];
			return n;
		});
		setKilling((s) => {
			if (!(id in s)) return s;
			const n = { ...s };
			delete n[id];
			return n;
		});
	}, []);
	const probeOne = (0, react.useCallback)(async (id, pid) => {
		let alive = null;
		try {
			const res = await fetch(withLang(`/proc-alive?pid=${pid}`), {
				cache: "no-store",
				credentials: "same-origin"
			});
			const body = await res.json().catch(() => null);
			alive = res.ok && body?.ok !== false && typeof body?.alive === "boolean" ? body.alive : null;
		} catch {
			alive = null;
		}
		if (!mountedRef.current || !(id in ghostsRef.current)) return;
		setProcProbe((s) => ({
			...s,
			[id]: {
				at: Date.now(),
				alive
			}
		}));
	}, [withLang]);
	(0, react.useEffect)(() => {
		const run = () => {
			const targets = dueProcProbes(ghostsRef.current, procProbeAt.current, Date.now());
			for (const t of targets) procProbeAt.current[t.id] = Date.now();
			if (targets.length > 0) Promise.all(targets.map((t) => probeOne(t.id, t.pid)));
		};
		run();
		const timer = setInterval(run, 5e3);
		return () => clearInterval(timer);
	}, [probeOne]);
	const killGhostProc = (0, react.useCallback)(async (id) => {
		const g = ghostsRef.current[id];
		const p = g?.job ? ghostPidOf(g.job) : null;
		if (!p) return;
		setKilling((s) => ({
			...s,
			[id]: true
		}));
		try {
			const res = await fetch(withLang("/proc-kill"), {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					pid: p.pid,
					...p.pgid === null ? {} : { pgid: p.pgid },
					lang: locale === "zh" ? "zh" : "en"
				}),
				credentials: "same-origin"
			});
			const body = await res.json().catch(() => null);
			if (!mountedRef.current) return;
			const stillTracked = id in ghostsRef.current;
			if (res.ok && body?.ok !== false && typeof body?.signal === "string") {
				showNotice(body.alreadyGone ? copy.procKillAlreadyGone : copy.procKillDone);
				if (stillTracked) {
					setProcProbe((s) => ({
						...s,
						[id]: {
							at: Date.now(),
							alive: false
						}
					}));
					probeOne(id, p.pid);
				}
			} else if (res.status === 403 && body?.code === "no-such-process") {
				showNotice(copy.procKillAlreadyGone);
				if (stillTracked) setProcProbe((s) => ({
					...s,
					[id]: {
						at: Date.now(),
						alive: false
					}
				}));
			} else {
				const detail = body?.error ?? body?.message ?? `HTTP ${res.status}`;
				showNotice(String(detail));
				if (stillTracked) setProcProbe((s) => ({
					...s,
					[id]: {
						at: Date.now(),
						alive: null
					}
				}));
			}
		} catch (e) {
			if (!mountedRef.current) return;
			showNotice(errorMessage(e));
			if (id in ghostsRef.current) setProcProbe((s) => ({
				...s,
				[id]: {
					at: Date.now(),
					alive: null
				}
			}));
		} finally {
			if (mountedRef.current) setKilling((s) => {
				if (!(id in ghostsRef.current)) {
					if (!(id in s)) return s;
					const n = { ...s };
					delete n[id];
					return n;
				}
				return {
					...s,
					[id]: false
				};
			});
		}
	}, [
		withLang,
		probeOne,
		copy,
		locale,
		showNotice
	]);
	const pollJobs = (0, react.useCallback)(async () => {
		const seq = ++jobsSeqRef.current;
		jobsAbortRef.current?.abort();
		const controller = new AbortController();
		jobsAbortRef.current = controller;
		try {
			const j = await get("/jobs", controller.signal);
			if (jobsSeqRef.current !== seq || controller.signal.aborted) return { ok: true };
			if (j.ok) {
				mergeJobs(j.jobs ?? []);
				if ("/jobs" in loadErrorMapRef.current) {
					delete loadErrorMapRef.current["/jobs"];
					syncLoadErrors();
				}
				return { ok: true };
			}
			return {
				ok: false,
				error: String(j.error ?? "jobs failed")
			};
		} catch (e) {
			if (jobsSeqRef.current !== seq || controller.signal.aborted) return { ok: true };
			return {
				ok: false,
				error: errorMessage(e),
				status: extractErrorStatus(e)
			};
		} finally {
			if (jobsAbortRef.current === controller) jobsAbortRef.current = null;
		}
	}, [
		get,
		mergeJobs,
		syncLoadErrors
	]);
	const refreshAll = (0, react.useCallback)(async (onlyMissing = false) => {
		const needStatus = !onlyMissing || statusRef.current === null;
		const needConfig = !onlyMissing || committedConfigRef.current === null;
		const needPresets = !onlyMissing || !presetsLoadedRef.current;
		const tasks = [];
		if (!onlyMissing) tasks.push({
			name: "/jobs",
			run: pollJobs().then((r) => {
				if (!r.ok) {
					const err = new Error(r.error);
					if ("status" in r && r.status !== void 0) throw Object.assign(err, { status: r.status });
					throw err;
				}
			})
		});
		if (needStatus) tasks.push({
			name: "/install/status",
			run: get("/install/status").then((s) => {
				if (s.ok && s.status) {
					setStatus(s.status);
					statusRef.current = s.status;
					if (!agyPermInitRef.current && s.status.agy) {
						agyPermInitRef.current = true;
						const init = agyInitialPermissionSelection(s.status.agy);
						setAgyAllowSafe(init.allowSafe);
						setAgyAllowDispatch(init.allowDispatch);
					}
				} else if (!s.ok) throw new Error(String(s.error ?? "status failed"));
			})
		});
		if (needConfig) tasks.push({
			name: "/config",
			run: get("/config").then((c) => {
				if (c.ok) {
					if (c.config && (!committedConfigRef.current || inFlightSeqsRef.current.size === 0)) setCommittedConfig(c.config);
					setHubUrl(typeof c.hubUrl === "string" && c.hubUrl.trim() !== "" ? c.hubUrl.trim() : null);
				} else throw new Error(String(c.error ?? "config failed"));
			})
		});
		if (needPresets) tasks.push({
			name: "/presets",
			run: get("/presets").then((pr) => {
				if (pr.ok) {
					setPresetRoster({
						defaultId: pr.defaultId,
						presets: pr.presets ?? []
					});
					setPresetsLoaded(true);
					presetsLoadedRef.current = true;
				} else throw new Error(String(pr.error ?? "presets failed"));
			})
		});
		if (tasks.length === 0) return;
		const results = await Promise.allSettled(tasks.map((t) => t.run));
		if (!mountedRef.current) return;
		results.forEach((res, i) => {
			const name = tasks[i].name;
			if (res.status === "rejected") {
				const st = extractErrorStatus(res.reason);
				loadErrorMapRef.current[name] = {
					message: errorMessage(res.reason),
					auth: isAuthStatus(st)
				};
			} else delete loadErrorMapRef.current[name];
		});
		syncLoadErrors();
	}, [
		get,
		pollJobs,
		committedConfigRef,
		inFlightSeqsRef,
		setCommittedConfig,
		setHubUrl,
		syncLoadErrors
	]);
	/**
	* Persistent-session pool (Batch 4). Never throws: an instance running an
	* older build (no /sessions route yet), a hub that is restarting or an
	* offline hub all just surface as an inline error and leave the list as is.
	*/
	const refreshSessions = (0, react.useCallback)(async () => {
		const seq = ++sessionsSeqRef.current;
		sessionsAbortRef.current?.abort();
		const controller = new AbortController();
		sessionsAbortRef.current = controller;
		setSessionsLoading(true);
		try {
			const r = await get("/sessions", controller.signal);
			if (sessionsSeqRef.current !== seq || controller.signal.aborted) return;
			if (r?.ok) {
				setSessions(Array.isArray(r.sessions) ? r.sessions : []);
				setSessionsError("");
			} else setSessionsError(String(r?.error ?? "unknown error"));
		} catch (e) {
			if (sessionsSeqRef.current !== seq || controller.signal.aborted) return;
			setSessionsError(errorMessage(e));
		} finally {
			if (sessionsAbortRef.current === controller) sessionsAbortRef.current = null;
			if (sessionsSeqRef.current === seq) {
				setSessionsLoaded(true);
				setSessionsLoading(false);
			}
		}
	}, [get]);
	/**
	* POST /sessions/:id/close — the hub requires a JSON content-type (415
	* otherwise). Refusals stay in sessionCloseError until dismissed or retried.
	*/
	const closeSession = (0, react.useCallback)(async (sessionId) => {
		if (!window.confirm(copy.sessionCloseConfirm(sessionId))) return;
		setSessionCloseError("");
		setClosingSessions((s) => ({
			...s,
			[sessionId]: true
		}));
		const fail = (msg) => setSessionCloseError(copy.sessionCloseFailed(msg));
		try {
			const outcome = closeOutcomeOf(await post(`/sessions/${encodeURIComponent(sessionId)}/close`, { reason: "panel-close" }), "unknown error");
			if (outcome.closed) {
				showNotice(copy.sessionCloseDone(sessionId), 1800);
				await refreshSessions();
			} else fail(outcome.error);
		} catch (e) {
			fail(errorMessage(e));
		} finally {
			setClosingSessions((s) => ({
				...s,
				[sessionId]: false
			}));
		}
	}, [
		post,
		refreshSessions,
		copy,
		showNotice
	]);
	const refreshProviders = (0, react.useCallback)(async () => {
		const seq = ++providersSeqRef.current;
		providersAbortRef.current?.abort();
		const controller = new AbortController();
		providersAbortRef.current = controller;
		setProvidersLoading(true);
		setProvidersError("");
		try {
			const r = await get("/providers", controller.signal);
			if (providersSeqRef.current !== seq || controller.signal.aborted) return;
			if (r.ok) setProviderCatalog(Array.isArray(r.providers) ? r.providers : []);
			else setProvidersError(String(r.error ?? "unknown error"));
		} catch (e) {
			if (providersSeqRef.current !== seq || controller.signal.aborted) return;
			setProvidersError(errorMessage(e));
		} finally {
			if (providersAbortRef.current === controller) providersAbortRef.current = null;
			if (providersSeqRef.current === seq) setProvidersLoading(false);
		}
	}, [get]);
	(0, react.useEffect)(() => {
		refreshAll(false);
		refreshProviders();
		refreshSessions();
		const tick = () => {
			if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
			pollJobs();
			refreshSessions();
			if (committedConfigRef.current === null || statusRef.current === null || !presetsLoadedRef.current) refreshAll(true);
		};
		const onVisibilityChange = () => {
			if (typeof document !== "undefined" && document.visibilityState === "visible") tick();
		};
		const timer = setInterval(tick, 3e3);
		if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			clearInterval(timer);
			if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [
		refreshAll,
		refreshProviders,
		refreshSessions,
		pollJobs,
		committedConfigRef
	]);
	(0, react.useEffect)(() => () => {
		jobsSeqRef.current += 1;
		jobsAbortRef.current?.abort();
		jobsAbortRef.current = null;
		sessionsSeqRef.current += 1;
		sessionsAbortRef.current?.abort();
		sessionsAbortRef.current = null;
		providersSeqRef.current += 1;
		providersAbortRef.current?.abort();
		providersAbortRef.current = null;
		for (const key of Object.keys(tierProbeAbortRef.current)) {
			tierProbeSeq.current[key] = (tierProbeSeq.current[key] ?? 0) + 1;
			tierProbeAbortRef.current[key]?.abort();
			tierProbeAbortRef.current[key] = null;
		}
		if (agyCopyTimerRef.current !== null) clearTimeout(agyCopyTimerRef.current);
		clearNoticeTimer();
	}, [clearNoticeTimer]);
	const copyAgyRules = (0, react.useCallback)(async (key, value) => {
		if (!value) return;
		let ok = false;
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(value);
				ok = true;
			}
		} catch {}
		if (!ok) try {
			const ta = document.createElement("textarea");
			ta.value = value;
			ta.setAttribute("readonly", "");
			ta.style.position = "fixed";
			ta.style.opacity = "0";
			document.body.appendChild(ta);
			ta.select();
			ok = document.execCommand("copy");
			document.body.removeChild(ta);
		} catch {}
		if (ok) {
			setAgyCopyState(key);
			if (agyCopyTimerRef.current !== null) clearTimeout(agyCopyTimerRef.current);
			agyCopyTimerRef.current = setTimeout(() => {
				agyCopyTimerRef.current = null;
				setAgyCopyState(null);
			}, 1800);
		} else showNotice(copy.copyFailed);
	}, [copy, showNotice]);
	const act = (0, react.useCallback)(async (target, confirmName, extraBody) => {
		if (confirmName && !window.confirm(copy.confirmRestore(confirmName))) return;
		setBusy(true);
		showNotice(copy.working);
		try {
			const r = await post("/install", {
				target,
				...extraBody ?? {}
			});
			if (r.ok !== true) throw new Error(r.error ?? r.message ?? "install failed");
			showNotice((r.actions ?? []).join(copy.actionJoiner));
			const s = await get("/install/status");
			if (s.ok && s.status) {
				setStatus(s.status);
				statusRef.current = s.status;
				if (target === "agy" || target === "agy-uninstall") {
					const nextSel = agyInitialPermissionSelection(s.status.agy);
					setAgyAllowSafe(nextSel.allowSafe);
					setAgyAllowDispatch(nextSel.allowDispatch);
				}
			}
		} catch (e) {
			showNotice(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}, [
		post,
		get,
		copy,
		showNotice
	]);
	const clearTierProbe = (0, react.useCallback)((probeKey) => {
		tierProbeSeq.current[probeKey] = (tierProbeSeq.current[probeKey] ?? 0) + 1;
		tierProbeAbortRef.current[probeKey]?.abort();
		delete tierProbeAbortRef.current[probeKey];
		setTierProbe((prev) => {
			if (!(probeKey in prev)) return prev;
			const next = { ...prev };
			delete next[probeKey];
			return next;
		});
	}, []);
	const cancelTierCustomModel = (id) => {
		const targetId = id ?? tierModelInput?.id ?? null;
		if (targetId !== null) cancelledEditIdRef.current = targetId;
		setTierModelInput((cur) => cur && (targetId === null || cur.id === targetId) ? null : cur);
	};
	const onTierProviderChange = (tier, nextProvider) => {
		if (!config) return;
		if (tierModelInput?.tier === tier) cancelTierCustomModel(tierModelInput.id);
		clearTierProbe(tier);
		const patch = patchForProviderChange(tier, nextProvider, providerCatalog, config);
		setConfig((c) => c ? {
			...c,
			...patch
		} : c);
		applyPatch(patch);
	};
	const onTierModelChange = (tier, nextModel) => {
		if (!config) return;
		clearTierProbe(tier);
		const patch = patchForModelChange(tier, nextModel);
		setConfig((c) => c ? {
			...c,
			...patch
		} : c);
		applyPatch(patch);
	};
	const commitTierCustomModel = (expectedId) => {
		if (!tierModelInput) return;
		const { id, tier, value } = tierModelInput;
		if (expectedId !== void 0 && id !== expectedId) return;
		if (cancelledEditIdRef.current === id) return;
		cancelledEditIdRef.current = id;
		setTierModelInput((cur) => cur?.id === id ? null : cur);
		const trimmed = value.trim();
		if (trimmed !== (typeof config?.[`${tier}_model`] === "string" ? config[`${tier}_model`].trim() : "")) onTierModelChange(tier, trimmed);
	};
	const probeBinding = (0, react.useCallback)((probeKey, binding, bindingKeys) => {
		const seq = (tierProbeSeq.current[probeKey] ?? 0) + 1;
		tierProbeSeq.current[probeKey] = seq;
		tierProbeAbortRef.current[probeKey]?.abort();
		const controller = new AbortController();
		tierProbeAbortRef.current[probeKey] = controller;
		setTierProbe((prev) => ({
			...prev,
			[probeKey]: {
				busy: true,
				provider: binding.provider,
				model: binding.model
			}
		}));
		const pendingSeqs = getPendingFieldSeqs(bindingKeys);
		const superseded = () => tierProbeSeq.current[probeKey] !== seq;
		(async () => {
			try {
				await configSaveChainRef.current;
			} catch {}
			if (superseded() || controller.signal.aborted) return;
			const pendingSaveErr = getFailedFieldErrorForSeqs(pendingSeqs);
			const committedMatch = isBindingInCommittedConfig(probeKey, binding, committedConfigRef.current);
			const saveErr = pendingSaveErr ?? (!committedMatch ? getFieldSaveError(bindingKeys) : null);
			if (saveErr) {
				setTierProbe((prev) => ({
					...prev,
					[probeKey]: {
						busy: false,
						provider: binding.provider,
						model: binding.model,
						error: copy.probeSaveFailed(saveErr)
					}
				}));
				if (tierProbeAbortRef.current[probeKey] === controller) tierProbeAbortRef.current[probeKey] = null;
				return;
			}
			const timeoutId = setTimeout(() => controller.abort(), 25e3);
			try {
				const r = await post("/worker-probe", {
					provider: binding.provider,
					model: binding.model
				}, controller.signal);
				if (superseded()) return;
				setTierProbe((prev) => ({
					...prev,
					[probeKey]: r.ok && r.result ? {
						busy: false,
						provider: binding.provider,
						model: binding.model,
						result: r.result
					} : {
						busy: false,
						provider: binding.provider,
						model: binding.model,
						error: String(r.error ?? "probe failed")
					}
				}));
			} catch (e) {
				if (superseded()) return;
				setTierProbe((prev) => ({
					...prev,
					[probeKey]: {
						busy: false,
						provider: binding.provider,
						model: binding.model,
						error: controller.signal.aborted ? copy.probeTimeout : errorMessage(e)
					}
				}));
			} finally {
				clearTimeout(timeoutId);
				if (tierProbeAbortRef.current[probeKey] === controller) tierProbeAbortRef.current[probeKey] = null;
			}
		})();
	}, [
		configSaveChainRef,
		committedConfigRef,
		getPendingFieldSeqs,
		getFailedFieldErrorForSeqs,
		getFieldSaveError,
		post,
		copy
	]);
	const runTierProbe = (tier) => {
		if (!config) return;
		const keys = tier === "flash" ? ["flash_provider", "flash_model"] : ["pro_provider", "pro_model"];
		probeBinding(tier, resolveEffectiveBinding(tier, config), keys);
	};
	const runCustomTierProbe = (0, react.useCallback)((rowKey, binding) => {
		if (!configRef.current) return;
		probeBinding(rowKey, binding, ["custom_tiers"]);
	}, [probeBinding]);
	const saveCustomTiers = (0, react.useCallback)(async (buildPayload) => {
		const seq = ++patchSeqRef.current;
		fieldSeqRef.current.custom_tiers = seq;
		inFlightSeqsRef.current.add(seq);
		let result = {
			ok: false,
			error: "save failed"
		};
		const run = configSaveChainRef.current.then(async () => {
			try {
				const built = buildPayload(committedConfigRef.current?.custom_tiers ?? []);
				if (!built.ok) {
					if (fieldSeqRef.current.custom_tiers === seq) failedFieldErrorsRef.current.custom_tiers = {
						seq,
						error: built.error
					};
					rollbackFields({ custom_tiers: [] }, seq);
					result = {
						ok: false,
						error: built.error
					};
					return;
				}
				const r = await post("/config", { custom_tiers: built.payload });
				if (r.ok && r.config) {
					if (fieldSeqRef.current.custom_tiers === seq) delete failedFieldErrorsRef.current.custom_tiers;
					setCommittedConfig(r.config, seq);
					showNotice(copy.saved, 1500);
					result = {
						ok: true,
						config: r.config
					};
				} else {
					const msg = String(r.error ?? "save failed");
					if (fieldSeqRef.current.custom_tiers === seq) failedFieldErrorsRef.current.custom_tiers = {
						seq,
						error: msg
					};
					rollbackFields({ custom_tiers: [] }, seq);
					showNotice(copy.saveFailed(msg));
					result = {
						ok: false,
						error: msg
					};
				}
			} catch (e) {
				const msg = errorMessage(e);
				if (fieldSeqRef.current.custom_tiers === seq) failedFieldErrorsRef.current.custom_tiers = {
					seq,
					error: msg
				};
				rollbackFields({ custom_tiers: [] }, seq);
				showNotice(copy.saveFailed(msg));
				result = {
					ok: false,
					error: msg
				};
			} finally {
				inFlightSeqsRef.current.delete(seq);
			}
		});
		configSaveChainRef.current = run;
		await run;
		return result;
	}, [
		configSaveChainRef,
		committedConfigRef,
		patchSeqRef,
		fieldSeqRef,
		inFlightSeqsRef,
		failedFieldErrorsRef,
		rollbackFields,
		post,
		setCommittedConfig,
		showNotice,
		copy
	]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			gap: 8,
			fontSize: 13,
			lineHeight: 1.55
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 19,
					fontWeight: 600,
					marginBottom: -2
				},
				children: copy.title
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: { opacity: .75 },
				children: copy.intro
			}),
			(loadAuthError || loadErrors.length > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				role: "alert",
				style: {
					display: "flex",
					alignItems: "center",
					gap: 10,
					flexWrap: "wrap",
					fontSize: 12,
					color: "#f85149",
					padding: "8px 12px",
					borderRadius: 8,
					border: "1px solid rgba(248,81,73,0.45)"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { flex: 1 },
					children: loadAuthError ? copy.loadAuthError : copy.loadPartialError(loadErrors.join("; "))
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					style: {
						...S.btn,
						padding: "2px 10px",
						fontSize: 11.5
					},
					onClick: () => {
						refreshAll(false);
						refreshProviders();
						refreshSessions();
					},
					children: copy.retryBtn
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SectionHeader, {
				text: copy.integrations,
				collapsed: integrationsCollapsed,
				toggle: toggleIntegrations,
				copy
			}),
			!integrationsCollapsed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IntegrationsSection, {
				copy,
				status,
				busy,
				act,
				agyAllowSafe,
				setAgyAllowSafe,
				agyAllowDispatch,
				setAgyAllowDispatch,
				agyCopyState,
				copyAgyRules
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SectionHeader, {
				text: copy.globalConfig,
				collapsed: globalConfigCollapsed,
				toggle: toggleGlobalConfig,
				copy
			}),
			!globalConfigCollapsed && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [config && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: S.group,
					children: copy.groupDispatch
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DispatchCard, {
					copy,
					cfg,
					presetOptions,
					providerCatalog,
					providersLoading,
					providersError,
					refreshProviders,
					tierModelInput,
					setTierModelInput,
					tierModelEditIdRef,
					cancelledEditIdRef,
					tierProbe,
					onTierProviderChange,
					onTierModelChange,
					commitTierCustomModel,
					cancelTierCustomModel,
					runTierProbe,
					saveCustomTiers,
					runCustomTierProbe,
					clearCustomTierProbe: clearTierProbe
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: S.group,
					children: copy.groupPersistent
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PersistentSessionsCard, {
					copy,
					cfg
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: S.group,
					children: copy.groupRuntime
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RuntimeHubCard, {
					copy,
					cfg
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: S.group,
					children: copy.groupMultimodal
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(MultimodalCard, {
					copy,
					cfg,
					setNotice: showNotice,
					get,
					post
				})
			] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 11.5,
					opacity: .55,
					marginTop: 2
				},
				children: copy.globalHint
			})] }),
			notice !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: {
					fontSize: 12,
					opacity: .85,
					whiteSpace: "pre-wrap"
				},
				children: notice
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActiveSessionsPanel, {
				copy,
				sessions,
				sessionsLoaded,
				sessionsLoading,
				sessionsError,
				sessionCloseError,
				setSessionCloseError,
				closingSessions,
				refreshSessions,
				closeSession
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(JobsBoard, {
				copy,
				jobs,
				jobsLoaded,
				ghosts,
				procProbe,
				killing,
				dismissGhost,
				killGhostProc
			})
		]
	});
}
function apply(ctx) {
	ctx.slots.inject("settings.section", () => {
		let runningCount = 0;
		let disposed = false;
		let panelMountCount = 0;
		let pendingBadgeSync = false;
		let pollController = null;
		const flushBadgeRegistration = () => {
			if (disposed || panelMountCount > 0 || !pendingBadgeSync) return;
			pendingBadgeSync = false;
			dispose();
			dispose = register();
		};
		const setRunningCount = (n) => {
			if (disposed || n === runningCount) return;
			runningCount = n;
			pendingBadgeSync = true;
			if (panelMountCount === 0) flushBadgeRegistration();
		};
		const badgeBridge = {
			onPanelMount: () => {
				panelMountCount += 1;
				return () => {
					panelMountCount = Math.max(0, panelMountCount - 1);
					if (panelMountCount === 0 && pendingBadgeSync && !disposed) queueMicrotask(flushBadgeRegistration);
				};
			},
			reportRunningCount: (n) => {
				if (disposed || n === runningCount) return;
				runningCount = n;
				pendingBadgeSync = true;
			}
		};
		const renderPanel = () => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkersPanel, {
			ctx,
			badgeBridge
		});
		let dispose = register();
		function register() {
			return ctx.slots.register({
				name: "settings.section",
				id: "dsh-crew",
				order: 65,
				label: () => {
					const base = COPY[ctx.locale.getLocale().active === "zh" ? "zh" : "en"].label;
					if (runningCount <= 0) return base;
					return `${base} ${[
						"❶",
						"❷",
						"❸",
						"❹",
						"❺",
						"❻",
						"❼",
						"❽",
						"❾",
						"❿"
					][runningCount - 1] ?? `(${runningCount})`}`;
				}
			}, renderPanel);
		}
		const poll = async () => {
			if (disposed) return;
			if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
			if (panelMountCount > 0) return;
			pollController?.abort();
			const controller = new AbortController();
			pollController = controller;
			try {
				const res = await fetch(`${API}/jobs`, {
					cache: "no-store",
					credentials: "same-origin",
					signal: controller.signal
				});
				if (disposed || controller.signal.aborted || !res.ok) return;
				const r = await res.json();
				if (disposed || controller.signal.aborted) return;
				const n = r.ok ? (r.jobs ?? []).filter((j) => j.status === "running" && j.originWriterAlive !== false).length : 0;
				setRunningCount(n);
			} catch {} finally {
				if (pollController === controller) pollController = null;
			}
		};
		poll();
		const timer = setInterval(() => {
			poll();
		}, 1e4);
		return () => {
			disposed = true;
			pendingBadgeSync = false;
			clearInterval(timer);
			pollController?.abort();
			pollController = null;
			dispose();
		};
	});
}
//#endregion
exports.apply = apply;
exports.inject = inject;

return module.exports; } });
