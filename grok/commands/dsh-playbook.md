---
description: How to dispatch well — choosing flash vs pro, writing self-contained briefs, parallelism, verifying results, and guardrails
---

When the user asks how to dispatch work to DSH workers — tier choice, writing a brief, parallelism, verifying results, guardrails — answer from the playbook below. Point to the relevant section rather than reciting it whole.

In this host the dsh-crew MCP tools are namespaced with `dsh-crew__` (for example `dsh-crew__dsh_swarm_worker`).

# DSH Crew — Dispatch Playbook

Decision layer only — schemas live in MCP tool definitions. Override defaults per dispatch as needed.

## 1. Tools

| Tool | Role |
|---|---|
| `dsh-crew__dsh_swarm_worker` | Run `task` or atomic `tasks[]`; `wait: false` (default) returns `job_ids` (+ `watch_cmd`), `wait: true` blocks in ≤60 s slices. |
| `dsh-crew__dsh_worker_status` | Live jobs & `cwd-lock` holders. |
| `dsh-crew__dsh_worker_result` | Instantaneous read (`job_id`, `inline_limit`, `inline_max_chars`, `full_reply`). Never waits or polls. |
| `dsh-crew__dsh_worker_cancel` | Cancel a job/turn and release its `cwd` lock. |
| `dsh-crew__dsh_worker_config` | Get/set defaults (`default_tier`/`default_effort`/`mode`/`default_timeout_seconds`/presets/`report_dir`/bindings/guards/`inline_max_chars`/`persistent_sessions`/`hub_*`/`reset`); inspect `custom_tiers`, `allowed_bindings`, `max_permission`. |
| `dsh-crew__dsh_worker_probe` | No-op tool-call probe of a bound `provider`/`model` or `tier` (Hub only). |
| `dsh-crew__dsh_session_close` | Destroy persistent `session_id` (`SESSION_CLOSED`). |

## 2. Strategy & recipes (advisory)

- **Scope & direct MCP**: dispatch independent/parallel modules; keep serial chains in the main session. Main agent and subagents have equal rights to call `dsh-crew__dsh_*` directly.
- **Tiers**: `flash` for scoped edits/reads/tests; `pro` for multi-file refactors, races, flaky tests, or design tradeoffs. When unsure, start on `flash` (`escalate_on_failure` retries a failed blocking single task once on `pro`; `tasks[]` never escalates). Use `custom_tiers` only on explicit request: check `dsh-crew__dsh_worker_config({})`, then pass `tier: "<id>"` (unknown → `INVALID_TIER`).
- **External CLIs (`worker="agy"|"grok"`)**: explicit opt-in only. Both bypass permissions (`agy`: `--dangerously-skip-permissions --mode accept-edits`; `grok`: `--permission-mode bypassPermissions`), count as `"full-access"` vs `DSH_CREW_MAX_PERMISSION`, and reject explicit `permission` (omit it). `grok` skips repo-local MCP servers in untrusted dirs (use `cd` or `--trust`).
- **Persistent sessions**: single-task, opt-in (`persistent_sessions: true`), blocking only (no `tasks[]`, `wait: false`, CLIs, or offline Hub). Concurrent turns on the same `session_id` fail with `SESSION_BUSY`. On serial MCP hosts, run parallel persistent sessions via parallel subagents with distinct `session_id`s; use `tasks[]` + `wait: false` + `dsh-watch.mjs` for stateless parallelism.
- **Recipes**:
  - *Read-only audit*: `allow_concurrent_cwd: true`, `permission: "read-only"`, `on_approval: "deny"` (optional `preset_readonly`; built-in 5-denial loop breaker, leave `max_steps: null`), `inline_max_chars: 0` (read `report_index` slices).
  - *Windows write*: `permission: "auto"` (`workspace-write`, temp git worktree on ACL failure). Run `node --test --test-isolation=none` in sandbox to avoid `spawn EPERM`.
  - *Unattended bounded*: `stall_timeout_sec` (default `180`, `0` disables), `on_approval: "abort"|"deny"` (`deny` auto-breaks after 5 consecutive denials without needing `max_steps`; avoid as global default for Windows `auto` writes).
  - *Unattended long*: `timeout_seconds` ≤ `7200`, `stall_timeout_sec: 0`, `max_steps: null`, `max_output_tokens: null`.

## 3. Brief & summary templates

Workers have zero context: give absolute paths, acceptance criteria + verify command, exclusions, and "do not commit/push/publish unless authorized" (omit `permission` for `worker="agy"|"grok"`). Summary contracts auto-append if missing.

**Read-only (`permission: "read-only"`):**
```text
Review <abs/path> for <criteria>. Do not modify files or commit.
Begin your final response with:
VERDICT: PASS | FAIL | NEEDS_INFO
FINDINGS:
- [severity] file:line | <trigger> | <minimal fix>
(`- none` if empty.)
```

**Write (`workspace-write` | `auto` | `full-access`):**
```text
In <abs/path>, <change>. Verify: `<cmd>`. Do not touch unrelated files or commit.
Begin your final response with:
CHANGED:
- <path or `- none`>
VERIFIED:
- <cmd & result or `- none`>
UNVERIFIED:
- <risks or `- none`>
```

## 4. Physical invariants

- **`cwd-lock`**: one writer per `cwd` (conflicts report holder); parallel writes need distinct `cwd`s. Same-`cwd` concurrency requires `allow_concurrent_cwd: true` + `permission: "read-only"`.
- **Guards**: depth cap `3` + cycle check; `DSH_CREW_MAX_PERMISSION`; no `provider`/`model` override on `dsh-crew__dsh_swarm_worker` (`MODEL_NOT_ALLOWED`); unknown `tier` → `INVALID_TIER` before locking; MCP cannot mutate `custom_tiers`; `report_dir` must be relative in `cwd` (`INVALID_REPORT_DIR`).
- **Atomicity & cancel**: `tasks[]` locks all before starting any. Always call `dsh-crew__dsh_worker_cancel` on unsettled `job_id`s before abandoning, re-dispatching, or deleting a worktree.
- **Hub routing**: `auto` (Desktop → managed web), `desktop` (no auto-start), `web` (managed web / `DSHPLUGIN_CREW_HUB`). Managed hubs are singletons (`hub-boot.lock` + `managed-hub.json`), idle-stop (`hub_idle_shutdown_sec`), return `503 HUB_SHUTTING_DOWN` while draining, stay pinned per job/session, and use `allowAutoStart: false` on read-only tools. Set these through `dsh-crew__dsh_worker_config`. Job IDs are never truncated.

## 5. Watcher (`dsh-watch.mjs`)

`dsh-crew__dsh_swarm_worker` with `wait: false` (the default) returns `{ ok, jobs, job_ids, watch_cmd }`. Hand the ids to the watcher in a native background shell:

```bash
node <path-to-dsh-crew-x>/scripts/dsh-watch.mjs --job <id1[,id2...]> --mode any|all --coalesce <sec> --deadline 0 [--hub-url <url>]
```

`<path-to-dsh-crew-x>` is the directory the registered dsh-crew MCP server entry points at (see `args` in the `[mcp_servers.dsh-crew]` block of `~/.grok/config.toml`). Use the absolute path.

The watcher exits with ONE single-line JSON and complete IDs on stdout (under large-batch line budgets it may degrade `settled` entries to a lean form without `summary`/`report_index`, or to `done`/`fail` ID buckets):

```json
{ "ok": true, "r": "settled", "settled": [{ "id": "hub-17-mx32ehgk", "st": "done", "sr": "completed", "s": 12, "summary": { "type": "read-only", "verdict": "PASS", "findings": [] }, "report_path": "...", "report_index": { "path": "...", "total_chars": 1234, "total_lines": 40, "headings": [] } }], "run": ["hub-18-abcdefgh"], "next_watch_cmd": "node ... --job hub-18-abcdefgh --mode any --coalesce 0 --deadline 0" }
```

- Event-driven `/jobs/wait` (≤60 s slices). If `run` is non-empty, re-arm the exact `next_watch_cmd` (keeps `--hub-url <url>`). Flags: `--mode any|all`, `--coalesce <sec>`, `--deadline 0` (positive exits `2` with snapshot + `next_watch_cmd`). Omit short host notification timeouts (`NotificationTimeoutSeconds`); `stall_timeout_sec` guards hangs.
- Exit: `0` settled · `1` error/unreachable/all-missing · `2` deadline. Large batches may degrade to lean or `done`/`fail` buckets; read details via `dsh-crew__dsh_worker_result` (instantaneous, never waits; also for CLIs, shell-less hosts, or `full_reply: true`).

## 6. Verification, offload & recovery

- **Verify**: trust artifacts, not claims — check `git status`/`git diff` and re-run checks (or fresh read-only review). `summary_missing: true` = incomplete.
- **Offload**: `inline_max_chars: 50000` (`0` forces offload + 1-based `report_index`; `-1` keeps inline and skips disk write for `done`, non-`done` still writes diagnostics). `report_path`: `<cwd>/.dsh-reports/<ts>-<jobId>.md` (gitignored except `read-only`), fallback `~/.config/dsh-crew/reports/<slug>/`, or `dsh-crew__dsh_worker_config` `report_dir`.
- **Abnormal snapshots** (`stalled` / `approval_required` / `approval_denied_loop` / `budget_exceeded` / `dispose_timed_out: true`): inspect modified files first — accept, re-brief, or escalate; never blindly retry the same lock.
- **Circuit-breaker**: after repeated failures/rejections, stop mechanical retries; re-check assumptions, sandbox limits, or spec before decomposing, escalating to `pro`, or asking the user.
