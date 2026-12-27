---
name: dsh-config
description: Show or set this session's DSH worker defaults (tier / effort / mode / timeout / on-off)
---

Parse the arguments given after this command into key=value pairs: `enabled=true|false`, `tier=flash|pro`, `effort=off|high|max`, `mode=auto|hub`, `timeout=<seconds>`, `policy=auto|flash-only|pro-only`, `escalate=true|false`, `origin_depth_limit=<1-32>`, `preset_flash=<preset id|default>`, `preset_pro=<preset id|default>`, `preset_readonly=<preset id|"">`, `report_dir=<relative path|"">` (rejects absolute paths and `..` with `INVALID_REPORT_DIR`), `flash_provider=<provider id|"">`, `flash_model=<model|"">`, `pro_provider=<provider id|"">`, `pro_model=<model|"">`, `stall_timeout_sec=<seconds|0>` (default `180`; `0` disables), `on_approval=abort|deny|wait`, `max_steps=<int|null>`, `max_output_tokens=<int|null>`, `inline_max_chars=<int>` (`50000` default; `0` forces offload with `report_index`; `-1` keeps body inline and skips offload for `done` jobs), `persistent_sessions=true|false`, `hub_target=auto|desktop|web`, `hub_auto_start=true|false`, `hub_idle_shutdown_sec=<seconds|0>`, `hub_profile=<name>`, `hub_boot_timeout_sec=<1-120>`, `include_providers=true|false` (read-only query flag, not persisted in session overrides; default `false` folds `available_providers` into compact `available_providers_summary` while still validating `/providers` silently for `providers_warning`; `true` expands the full list), `reset`. Map them onto the `dsh_worker_config` tool arguments (tier→default_tier, effort→default_effort, timeout→default_timeout_seconds, policy→tier_policy, escalate→escalate_on_failure, origin_depth_limit, preset_flash/preset_pro/preset_readonly, persistent_sessions, include_providers, report_dir, flash_provider/flash_model/pro_provider/pro_model, stall_timeout_sec, on_approval, max_steps, max_output_tokens, inline_max_chars, and hub_target/hub_auto_start/hub_idle_shutdown_sec/hub_profile/hub_boot_timeout_sec pass through unchanged) and call it; with no arguments, call the tool with no arguments to read the current configuration. Then show the returned configuration (including `hub_reachable`) as one compact table and name the fields that changed. Reply in the language the user is writing in. Do nothing else.

## Hub routing — the five `hub_*` keys

`hub_target` names the KIND of hub a dispatch looks for; it never names an address and never starts anything on its own. Every read-only tool (`dsh_worker_status`, `dsh_worker_result`, `dsh_worker_config`, `dsh_worker_probe`) resolves with `allowAutoStart: false`, so inspecting configuration can never boot a `dsh web` process.

| Key | Default | Meaning |
|---|---|---|
| `hub_target` | `auto` | `auto` follows the DSH Desktop discovery record (`hub.json` / `hub_url`) first and falls back to a managed web hub; `desktop` uses the Desktop / manual record only and never auto-starts; `web` uses the managed headless Web Hub (`managed-hub.json` / on-demand cold start) or an explicit `DSHPLUGIN_CREW_HUB` override only — never routes to a Desktop hub (`hub.json`) or `hub_url`. |
| `hub_auto_start` | `true` | Permission bit for a dispatch to cold-start a managed web hub when nothing is reachable. While `false`, only an already-running hub is used and dispatches fail closed with `HUB_UNAVAILABLE` when no hub is reachable. |
| `hub_idle_shutdown_sec` | `300` | Idle seconds before an auto-started managed hub shuts itself down, counted only while it has no active waiters, no running jobs, no in-flight HTTP requests and no active persistent sessions. `0` disables idle shutdown. |
| `hub_profile` | `web` | DSH profile passed as `dsh --profile <name> --no-open --port 0` when auto-starting a managed hub. 1..64 chars matching `^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$` and must not contain `..`. |
| `hub_boot_timeout_sec` | `60` | Seconds to wait for an auto-started managed hub to become ready; on expiry the dispatch fails with `HUB_UNAVAILABLE` (with `hub_diagnostics`). `1..120`. |

- A managed hub is created **at most once per machine**: `hub-boot.lock` serialises concurrent cold-starts (a loser waits on the winner) and `managed-hub.json` records the live `{ pid, url, profile, startedAt }`.
- Once a dispatch resolves a hub, the job — and any follow-up turn of its persistent session — stays **pinned** to that URL. Re-resolution is deliberately skipped so a session can never migrate between hubs mid-life.
- A hub that has begun draining answers `503` with `code: "HUB_SHUTTING_DOWN"`; the client retries through that code and re-resolves once the hub exits.
- `dsh-watch.mjs` accepts `--hub-url <url>` to pin a follow-up watch to the hub that owns the job; `watch_cmd` / `next_watch_cmd` already carry the flag when the dispatch went to a non-default hub.
- These five keys are **session overrides** of the globals in `~/.config/dsh-crew/config.json`, which the DSH settings panel's "Execution & Hub Routing" card writes.

## Opt-in persistent sessions — the config keys

Three keys govern persistent sessions. `persistent_sessions` is the one this command can change; the two reaper keys are **global** settings that the hub reads from `~/.config/dsh-crew/config.json` (they are not `dsh_worker_config` arguments — edit them in the DSH settings panel, or write the config file).

| Key | Default | Meaning |
|---|---|---|
| `persistent_sessions` | `false` | Allows `dsh_swarm_worker` to take `persistent` / `session_id` and enables `dsh_session_close`. While `false`, a persistent argument fails with `PERSISTENT_SESSIONS_DISABLED`. |
| `persistent_session_idle_timeout_enabled` | `true` | Lets the hub's background reaper close sessions that have been idle past the timeout. A turn that is still running is never reaped. Set `false` to disable reaping while `persistent_sessions` is enabled (if `persistent_sessions` itself is `false`, idle sessions are still reaped as a cleanup guard). |
| `persistent_session_idle_timeout_minutes` | `30` | Idle minutes before the reaper closes a session. Clamped to `1..1440`; a non-numeric value falls back to `30`. |

- `dsh_worker_config({ persistent_sessions: true })` sets it for **this MCP session only** (the MCP server reads the global config at startup and this call overrides it). The DSH settings panel's matching checkbox writes the same key to `~/.config/dsh-crew/config.json` for future sessions. Turning it on does not change existing dispatches: only calls that actually pass `persistent` or `session_id` use a persistent session, so one-shot dispatches behave exactly as before.
- Turning it **off** does not destroy live sessions; it stops new persistent work and makes `dsh_session_close` itself fail with `PERSISTENT_SESSIONS_DISABLED`. Close sessions before flipping the flag.
- Persistent sessions need the DSH Hub. When the DSH Hub is unreachable, a persistent dispatch fails with `PERSISTENT_STANDALONE_UNSUPPORTED`; external CLI profiles (`worker="agy"` / `"grok"`) fail with `PERSISTENT_CLI_UNSUPPORTED`.
- The DSH settings panel exposes the same three knobs — an "enable persistent sessions" checkbox, an "enable idle-timeout reaping" checkbox, and an idle-minutes number field (validated to `1..1440`) — plus an **active persistent sessions** card listing each live session's id (abbreviated), cwd, tier / model, turn count, status, and last-active time, with a **Close** button per row. That card reads the hub directly; it is the quickest way to see what is still alive and to reap a session the reaper has not reached yet.

## DSH 0.3.x / 0.4.x compatibility & optional `workspace_id`

- Compatible with DSH `0.3.0-rc.3 ~ 0.4.x` (`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`).
- On DSH 0.4 Workspace v3 hosts with multiple workspaces sharing the same `cwd`, `dsh_swarm_worker` accepts optional `workspace_id` (non-blank string; keeps `cwd` validation intact and falls back to path resolution if lookup/attach fails).
