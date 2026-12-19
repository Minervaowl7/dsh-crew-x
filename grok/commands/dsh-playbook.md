---
description: How to dispatch well — choosing flash vs pro, writing self-contained briefs, parallelism, verifying results, and guardrails
---

When the user asks how to dispatch work to DSH workers — tier choice, writing a brief, parallelism, verifying results, guardrails — answer from the playbook below. Point to the relevant section rather than reciting it whole.

In this host the dsh-crew MCP tools are namespaced with `dsh-crew__` (for example `dsh-crew__dsh_swarm_worker`).

# DSH Crew — Dispatch Playbook

Decision layer only — the mechanics live in the tool schemas. Every default below is a starting point the main session may override in flight.

## 1. The seven tools and orthogonal primitives

| Tool | Signature |
|---|---|
| `dsh-crew__dsh_swarm_worker` | Dispatch one task (`task`) or a batch (`tasks[]`); `wait: false` (default) returns `{ ok, jobs, job_ids, watch_cmd }`, `wait: true` blocks in ≤60 s slices and returns results. |
| `dsh-crew__dsh_worker_status` | Live jobs plus the cwd advisory locks (`kind: "cwd-lock"` rows name the holder). |
| `dsh-crew__dsh_worker_result` | Purely instantaneous read: `job_id`, `inline_limit`, `inline_max_chars`, `full_reply`. Never waits, never polls. |
| `dsh-crew__dsh_worker_cancel` | Terminate a running job or in-flight turn and release its cwd lock. |
| `dsh-crew__dsh_worker_config` | Read/set session defaults (`enabled`, `default_tier`, `default_effort`, `mode`, `default_timeout_seconds`, `tier_policy`, `escalate_on_failure`, `preset_flash`, `preset_pro`, `report_dir`, `flash_provider`, `flash_model`, `pro_provider`, `pro_model`, `origin_depth_limit`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `persistent_sessions`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `reset`) and list `bindings` / `custom_tiers` / `allowed_bindings` / `available_providers` / `worker_profiles` / `max_permission`. |
| `dsh-crew__dsh_worker_probe` | No-op tool-call probe of a `provider`/`model` pair already configured in `dsh-crew-x`, or of a `tier` (requires hub). |
| `dsh-crew__dsh_session_close` | Destroy an opt-in persistent session (`session_id`); the id is tombstoned (`SESSION_CLOSED`). |

`dsh-crew__dsh_swarm_worker` is one tool with orthogonal axes — combine them freely:

| Axis | Default | Behaviour |
|---|---|---|
| `task` / `tasks[]` | — | Mutually exclusive. `task` is a single string; `tasks[]` is an atomic fan-out where each item may override shared defaults (tier, effort, cwd, permission, preset, budgets, inline settings). |
| `wait` | `false` | `false` enqueues and returns `job_ids` + a ready `watch_cmd`; `true` blocks for settlement in ≤60 s slices. |
| `persistent` / `session_id` | — | Single-task reusable hub session (Antigravity + Hub opt-in). Always blocking; refused on `tasks[]` (`PERSISTENT_BATCH_UNSUPPORTED`) and explicit `wait: false` (`PERSISTENT_ASYNC_UNSUPPORTED`). |
| `stall_timeout_sec` | `180` | Seconds without session/event progress before aborting with a fast `stalled` snapshot instead of hanging (`0` disables). |
| `on_approval` | `'abort'` | `'abort'` returns `approval_required` + `blockedAction` immediately; `'wait'` keeps waiting for approval. |
| `max_steps` / `max_output_tokens` | `null` | Hard caps (`null` = unlimited). On trip → `budget_exceeded`, workspace left intact for triage. |
| `inline_max_chars` | `50000` | Plain in-band pass-through threshold; `0` forces offload with exact 1-based line numbers in `report_index`; `-1` forbids offload. |
| `allow_concurrent_cwd` | `false` | Read-only concurrency only: defaults `permission` to `"read-only"` and rejects anything higher. |
| `permission` / `preset` / `worker` / `cwd` | per dispatch | Exclusive dispatches default to `"workspace-write"`; `worker=` names an explicit external CLI and bypasses model tiers. |

## 2. Dispatch strategy & recipes (advisory)

These are decision heuristics, not rigid rules — override them when the task warrants it.

- **Task-shape suitability (advisory)**:
  - Prefer dispatching tasks that can be decomposed into relatively independent submodules or parallel branches.
  - Avoid using `dsh-crew-x` for tightly serial workflows where every step depends on the complete details of the previous step (keep those in the main session).
- **Direct MCP calling (main agent & subagents)**:
  - Always call `dsh-crew__dsh_swarm_worker` directly via MCP (both for async fan-out `tasks[]` + `wait: false` + `dsh-watch.mjs` and single async or blocking dispatches).
  - Subagents and the main agent have equal rights to call `dsh-crew__dsh_*` tools directly — no forwarding-agent wrapper is needed.
- **Tier selection (`flash` vs `pro` & `custom_tiers`) & external CLI**:
  - **flash** — mechanical, well-scoped work: rename a symbol across one or two files, read config values, or add a unit test following existing style.
  - **pro** — multi-file refactoring, diagnosing flaky tests or race conditions, or API/layout design with tradeoffs.
  - When in doubt, start on `flash`: `escalate_on_failure` retries a failed blocking single-task run once on an allowed `pro` route. `tasks[]` batches never auto-escalate — inspect `settled` details and re-dispatch what needs `pro`.
  - **Custom tiers (`custom_tiers`)**: routine dispatches continue using built-in `flash`/`pro` only (`default_tier`, `tier_policy`, and `escalate_on_failure` remain `flash`/`pro` only). Only when the user explicitly asks to use a custom or named model: inspect `dsh-crew__dsh_worker_config({})` -> `custom_tiers` (`explicit_opt_in: true`) first, then pass `tier: "<custom_id>"`. Unknown `tier` fails closed immediately at entry (`INVALID_TIER`, zero `cwd` lock / zero Hub cold-start).
  - **`worker="agy"` / `worker="grok"`** is explicit opt-in only when the user explicitly requests that CLI, never as a default. Caveats to relay: `grok` refuses repo-local MCP servers in untrusted folders (global installs are unaffected; change directory or pass `--trust`), and `agy` runs with full approval because it has no workspace-scoped permission mode.
- **Common scenario recipes (suggested combinations)**:
  - *Read-only / heterogeneous audit*: `allow_concurrent_cwd: true`, `permission: "read-only"`, always one-shot. Pass `inline_max_chars: 0` for large reports so you read only cited `report_index` line slices; if Windows ACL restricts tool reads, inline the diff directly in the brief and forbid tool writes.
  - *Windows write tasks*: prefer `permission: "auto"` (uses `workspace-write`, degrading cleanly to a temp git worktree on Windows ACL failure, never `"full-access"`). Under the DSH Windows sandbox, `node --test` can hit `spawn EPERM` with default multi-process isolation — run `node --test --test-isolation=none` instead.
  - *Unattended / bounded runs*: combine `stall_timeout_sec` (default `180`), `on_approval: "abort"`, `max_steps`, and `max_output_tokens` to prevent silent hangs or runaway loops.
  - *Unattended long-running tasks*: when dispatching deliberately long-running unattended tasks to DSH, relax all limit parameters (`default_timeout_seconds` / `timeout_seconds` up to `7200`, `stall_timeout_sec: 0` or a large window, `max_steps: null`, `max_output_tokens: null`, etc.) so legitimate long-running work is not cut short prematurely.

## 3. Writing the brief & summary block templates

The worker has zero conversation context. Every brief must be self-contained:

- Absolute paths for every file and directory involved.
- Exact acceptance criteria: what must be true when done, and the exact verification command.
- What NOT to touch (generated files, unrelated modules, lockfiles).
- Never commit, push, or publish unless the user explicitly authorized it — write that into the brief.
- Set `effort` and `permission` (`"read-only"`, `"workspace-write"`, `"auto"`, `"full-access"`) explicitly when needed; optional `preset` as appropriate.
- The server automatically appends the summary-block contract based on `permission` (unless already present) and parses `{ summary, summary_missing }` on completion.

**Read-only task (`permission: "read-only"`):**
```text
Review <abs/path/to/file_or_dir> for <scope/criteria>. Do not modify any files or commit.
Begin your final response with:
VERDICT: PASS | FAIL | NEEDS_INFO
FINDINGS:
- [severity] file:line | <trigger condition> | <minimal fix>
(Write `- none` under FINDINGS if there are no findings.)
```

**Implementation task (`permission: "workspace-write" | "auto" | "full-access"`):**
```text
In <abs/path/to/file>, <exact change and constraints>. Verify by running `<exact command>`. Do not touch unrelated files or commit.
Begin your final response with:
CHANGED:
- <changed file path, or `- none`>
VERIFIED:
- <command/check and observed result, or `- none`>
UNVERIFIED:
- <unverified items/risks honestly listed, or `- none`>
```

## 4. Concurrency & physical invariants

These are enforced by the tool, not preferences:

- **One writer per `cwd`**: `cwd-lock` enforces exclusive writes per workspace. A second writer into a held `cwd` is refused (never queued) and the error names the live `holder` (job id, backend, start time); locks self-heal by reverse lookup. Parallel writes require distinct `cwd`s (e.g., separate worktrees or repositories). Same-`cwd` concurrency is strictly for read-only tasks via `allow_concurrent_cwd: true` + `permission: "read-only"`.
- **Origin-chain depth cap (`3`) & cycle guard**: worker→worker nesting deeper than 3 hops or repeating `(backend, cwd)` in the origin chain is refused before spawning. Fix by waiting or re-scoping so workers do not nest — never bypass.
- **Permission ceiling (`DSH_CREW_MAX_PERMISSION`)**: dispatches requesting higher permission than the inherited ceiling are refused before spawning.
- **Model allow-list & `INVALID_TIER` guard**: `provider`/`model` may only name a `(provider, model)` pair already bound in `dsh-crew-x` (`flash`, `pro`, or configured `custom_tiers`); anything else is refused with `MODEL_NOT_ALLOWED` before a request is sent. `available_providers` lists host routes, not permission to use them. Unknown `tier` values fail closed immediately at entry with `INVALID_TIER` (zero `cwd` lock / zero Hub cold-start), and MCP sessions cannot create or modify `custom_tiers`.
- **Batch atomicity (all-or-nothing)**: every item in `tasks[]` is validated and its `cwd` lock reserved before anything starts, so one bad item or a same-`cwd` double-write refuses the whole batch.
- **Mandatory cancellation before abandonment**: before giving up waiting, re-dispatching, or deleting a worktree, you MUST call `dsh-crew__dsh_worker_cancel` on all unsettled `job_id`s to avoid orphan jobs and stale `cwd` locks.
- **Hub routing (`hub_target` / `hub_auto_start`)**: `auto` follows the DSH Desktop discovery record (`hub.json` / `hub_url`) first and falls back to a managed web hub, `desktop` uses the Desktop / manual record only and never auto-starts, `web` uses the managed headless Web Hub (`managed-hub.json` / cold start) or `DSHPLUGIN_CREW_HUB` only (never routes to a Desktop hub or `hub_url`). A managed hub is created at most once per machine (`hub-boot.lock` + `managed-hub.json`) and shuts itself down after `hub_idle_shutdown_sec` idle seconds while it has no active waiters, running jobs or active persistent sessions. A hub that has begun draining answers `503` with `code: "HUB_SHUTTING_DOWN"` and the client retries through it. Once resolved, a job and its session stay pinned to that hub URL — never re-route mid-life. Inspecting configuration never starts a hub (read-only tools resolve with `allowAutoStart: false`). Set these through `dsh-crew__dsh_worker_config`.
- **Complete job IDs**: no output path ever truncates a job id.

## 5. Zero-polling follow mode (`dsh-watch.mjs`) & result reading

`dsh-crew__dsh_swarm_worker` with `wait: false` (the default) returns `{ ok, jobs, job_ids, watch_cmd }`. Hand the ids to the watcher in a native background shell:

```bash
node <path-to-dsh-crew-x>/scripts/dsh-watch.mjs --job <id1[,id2...]> --mode any|all --coalesce <sec> --deadline 0 [--hub-url <url>]
```

`<path-to-dsh-crew-x>` is the directory the registered dsh-crew MCP server entry points at (see `args` in the `[mcp_servers.dsh-crew]` block of `~/.grok/config.toml`). Use the absolute path.

The watcher exits with ONE single-line JSON and complete IDs on stdout:

```json
{ "ok": true, "r": "settled", "settled": [{ "id": "hub-17-mx32ehgk", "st": "done", "sr": "completed", "s": 12, "summary": "...", "report_path": "...", "report_index": {} }], "run": ["hub-18-abcdefgh"], "next_watch_cmd": "node ... --job hub-18-abcdefgh --mode any --coalesce 0 --deadline 0" }
```

- Event-driven: consumes the hub's multi-job long-poll `/jobs/wait` in ≤60 s slices, waking on settlement rather than a fixed cadence (falls back to per-job polling only against hubs too old to serve that route).
- `run` non-empty means some jobs are still live: re-arm exactly the returned `next_watch_cmd`.
- `--deadline 0` (default) means no wall-clock deadline — a stuck worker is the hub's `stall_timeout_sec` business. A positive `--deadline` exits `2` with a snapshot and ready `next_watch_cmd`, so a timeout is a re-arm, not a lost round.
- **Do not set a host notification timeout (or avoid short ones)** when running `dsh-watch.mjs` in a background shell (for example, omit `NotificationTimeoutSeconds` in Antigravity's `run_command`): `dsh-watch.mjs` is event-driven and exits automatically on settlement, while stalled workers are already guarded by the Hub's `stall_timeout_sec`. Adding a short host reminder timer only wakes the main agent early for an unnecessary status check.
- Exit codes: `0` settled · `1` bad arguments or unreachable hub · `2` deadline reached.
- `--hub-url <url>` pins the watch to one hub base URL (loopback-validated). Run the exact returned `watch_cmd`: it already carries `--hub-url` when the dispatch was routed to a non-default hub, so a re-arm never drifts to another instance.
- `dsh-crew__dsh_worker_result` is purely instantaneous — it has no waiting parameter and never waits or polls. Use it for external CLI jobs (`worker="agy"` / `"grok"`, which have no hub route to watch), environments without a shell to run the watcher, or `full_reply: true` to re-read an offloaded body.

## 6. Verification decoupling, abnormal terminal states & failure circuit-breaker

- **Verification decoupling**: trust artifacts, not claims. Separate a worker's self-reported `VERIFIED` block from independent verification: inspect `git status` / `git diff`, run the verification commands locally, or dispatch a fresh one-shot read-only review. Treat `summary_missing: true` as incomplete / non-compliant and require honest `UNVERIFIED` reporting. If a hub restart orphans a job, verify the working tree and re-check `dsh-crew__dsh_worker_status` before trusting the summary.
- **Large-result offloading**: default threshold `inline_max_chars: 50000` (`0` forces offload with 1-based `report_index` line ranges; `-1` disables offload; `inline_limit` remains as token-based fallback). Offloaded/non-`done` outputs write to `report_path` (default `<cwd>/.dsh-reports/<YYYYMMDD-HHmmss>-<jobId>.md`, auto-adding `.dsh-reports/` to `.gitignore`, falling back to `~/.config/dsh-crew/reports/<workspace-slug>/`, or overridden via `dsh-crew__dsh_worker_config` `report_dir`).
- **Abnormal terminal snapshots (`stalled` / `approval_required` / `budget_exceeded` / `dispose_timed_out: true`)**: you hold a workspace snapshot, not a verdict. Inspect modified files first, then choose: accept what was already changed, re-brief and continue, or hand back to the human. Never blindly retry into the same lock.
- **Consecutive failure circuit-breaker (advisory)**: when the same task repeatedly fails or an audit repeatedly rejects it, stop mechanical retries. Re-examine the task assumptions, workspace state, sandbox/environment constraints, or specification before deciding whether to decompose further, escalate to `pro`, or ask the user for clarification.
