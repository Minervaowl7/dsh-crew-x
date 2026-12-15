<p align="center">
  <img src="docs/assets/hero-banner.jpg" alt="DSH Crew X — DeepSeek Harness Multi-Agent Orchestrator" width="100%" />
</p>

<p align="center">
  Delegate parallel audits, builds, and multi-turn debugging from <strong>Claude Code</strong>, <strong>Codex</strong>, <strong>Antigravity</strong>, or <strong>Grok</strong><br />
  to <a href="https://github.com/deepseek-ai/deepseek-harness"><strong>DeepSeek Harness</strong></a> workers — with persistent sessions, resilience guards, and zero context bloat.
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> &nbsp;·&nbsp;
  <a href="README.zh.md">简体中文</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-crew-x"><img src="https://img.shields.io/npm/v/dsh-crew-x?style=flat&color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/releases"><img src="https://img.shields.io/github/v/release/xiaobaijiadepugongyingpai-coder/dsh-crew-x?include_prereleases&style=flat&color=2563eb&label=release" alt="GitHub Release" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%E2%89%A518-1e1b4b?style=flat" alt="Node.js >= 18" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-059669?style=flat" alt="License: MIT" /></a>
  <a href="https://github.com/ZSeven-W/dsh-crew"><img src="https://img.shields.io/badge/Fork-ZSeven--W%2Fdsh--crew-475569?style=flat" alt="Forked from ZSeven-W/dsh-crew" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#meet-the-crew">Meet the Crew</a> &nbsp;·&nbsp;
  <a href="#core-capabilities">Capabilities</a> &nbsp;·&nbsp;
  <a href="#control-plane-ui">Control Plane</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#production-workflows">Workflows</a> &nbsp;·&nbsp;
  <a href="#reference">MCP Reference</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

---

## Quick Start

### 1. Install into DeepSeek Harness

```bash
dsh plugin --profile web add dsh-crew-x
dsh web
```

### 2. Connect Your AI Coding Host

```bash
# Connect all 4 supported hosts (Claude Code, Codex, Antigravity, Grok)
node src/install/cli.mjs all

# Or connect a single host:
node src/install/cli.mjs agy --agy-permissions=safe  # Antigravity (4 safe tools auto-allowed, timeoutSeconds: 7200)
node src/install/cli.mjs claude --statusline        # Claude Code (installs statusline.sh; use `hud` for claude-hud)
node src/install/cli.mjs codex                      # OpenAI Codex CLI (tool_timeout_sec = 7200)
node src/install/cli.mjs grok                       # Grok Build CLI
```

<details>
<summary>Alternative: Build from source or run in Standalone fallback mode</summary>

**Local development build:**

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
dsh plugin --profile web add link:/path/to/dsh-crew-x
dsh web
```

**Standalone fallback:** When no DSH Hub is running, workers can fall back to standalone SDK execution if `DEEPSEEK_API_KEY` is configured in `~/.config/dsh-crew/.env` (see `.env.example`).

</details>

> [!IMPORTANT]
> **Compatibility & Upgrade Notes:**
> - **Do not mix with upstream:** Never enable `@zseven-w/dsh-crew` and `dsh-crew-x` in the same host simultaneously (MCP tool names collide).
> - **v0.2.2 defaults (updated in v0.3.1+):** `stall_timeout_sec` defaults to `180` and `on_approval` defaults to `'abort'` (pass `'wait'` to hold for approvals).
> - **v0.3.0 breaking change — one dispatch tool:** `dsh_run_worker` and `dsh_spawn_worker` are merged into `dsh_swarm_worker` (`task` vs `tasks[]`, `wait: false|true`), and `dsh_worker_result` no longer takes a wait argument. **Re-run the installer** (`node src/install/cli.mjs all`, or the panel's Update button) so your host allowlists drop the two dead rules and pick up `dsh_swarm_worker`; dispatch is refused without it.

---

## Meet the Crew

<table>
  <tr>
    <td width="38%" align="center" valign="middle">
      <img src="docs/assets/mascot-emblem.jpg" alt="DSH Crew X Mascot Crest — Main Agent & Subagent A" width="100%" />
    </td>
    <td width="62%" valign="middle">
      <h3>Main Agent &times; DeepSeek Whale Worker</h3>
      <p>
        <strong>Main Agent (The Commander)</strong> — Your primary AI coding host (<code>Claude Code</code>, <code>Codex</code>, <code>Antigravity</code>, or <code>Grok</code>). Stays focused on architecture, task decomposition, and final review without drowning in raw tool logs.
      </p>
      <p>
        <strong>Subagent A (DeepSeek Worker)</strong> — Specialized <code>flash</code> / <code>pro</code> workers running inside DeepSeek Harness. Fans out parallel read-only audits, holds multi-turn persistent sessions, degrades safely into isolated Windows Git Worktrees, and hands back a clean <code>VERDICT: PASS</code> while offloading bulky reports to <code>.dsh-reports/</code>.
      </p>
      <details>
        <summary>Original Comic Poster ("Stop everything and applaud Subagent A!")</summary>
        <p align="center"><img src="docs/assets/mascot-comic.jpg" alt="DSH Crew X Comic — Main Agent applauding Subagent A" width="85%" /></p>
      </details>
    </td>
  </tr>
</table>

---

## Core Capabilities

`dsh-crew-x` is a production-hardened hard fork of [**ZSeven-W/dsh-crew**](https://github.com/ZSeven-W/dsh-crew) (`0.1.0-rc.15`), built for multi-turn engineering, concurrent fan-out, and Windows desktop environments.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Opt-In Persistent Sessions</strong><br />
      Bind a subagent 1:1 to a DSH Hub session (<code>persistent: true</code>) across turns with a monotonic <code>turnEpoch</code> watchdog, idle reaper (<code>1–1440m</code>), and explicit tombstone teardown via <code>dsh_session_close</code>.
    </td>
    <td width="50%" valign="top">
      <strong>5 Orthogonal Resilience Guards</strong><br />
      Combine <code>stall_timeout_sec</code>, <code>on_approval</code>, <code>max_steps</code>, <code>max_output_tokens</code>, and <code>inline_max_chars</code> per dispatch. Stalls and approvals fast-abort with partial state preserved instead of hanging indefinitely.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Zero-Polling Background Fan-Out</strong><br />
      Run parallel read-only workers on the same repo (<code>allow_concurrent_cwd: true</code>) while self-healing write locks protect edits. Pair with <code>scripts/dsh-watch.mjs</code> to wait silently and wake the host with one <code>&lt; 150</code>-char JSON line.
    </td>
    <td width="50%" valign="top">
      <strong>Indexed Char Offload</strong><br />
      Outputs over <code>inline_max_chars</code> (default <code>20000</code>; <code>0</code> forces offload) automatically save to <code>&lt;cwd&gt;/.dsh-reports/</code>, returning a compact summary, 1-based <code>report_index</code> heading ranges, and <code>tail_summary</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Dynamic Hub Discovery &amp; Route Probe</strong><br />
      DSH Hub atomically broadcasts its live loopback port to <code>~/.config/dsh-crew/hub.json</code>. The MCP client hot-reconnects via CAS across DSH Desktop restarts, with live provider dropdowns and a no-op tool-call probe in the UI.
    </td>
    <td width="50%" valign="top">
      <strong>4-Tier Sandbox &amp; Windows Worktree Fallback</strong><br />
      Enforce per-task least privilege (<code>read-only</code>, <code>workspace-write</code>, <code>auto</code>, <code>full-access</code>) under <code>DSH_CREW_MAX_PERMISSION</code>. On Windows ACL denial (<code>Win32 5</code>), <code>auto</code> seamlessly degrades to an isolated <code>%TEMP%</code> Git Worktree.
    </td>
  </tr>
</table>

<details>
<summary><strong>Full comparison: Upstream <code>ZSeven-W/dsh-crew</code> vs. <code>dsh-crew-x</code></strong></summary>

| Capability | Upstream `ZSeven-W/dsh-crew` | Enhanced `dsh-crew-x` |
|---|---|---|
| **Session Lifecycle** | Strictly stateless (one-shot) | Opt-in persistent sessions (`persistent: true`), 1:1 binding, idle reaper, `turnEpoch` watchdog |
| **Hub Discovery** | Static loopback port (`3080`) | Atomic `hub.json` discovery + CAS hot reconnect across randomized Desktop ports |
| **Model Routing** | Manual `config.json` edits | Visual provider/model catalog dropdowns, inline custom IDs, one-click tool-call route probe |
| **Sandbox & Windows ACL** | Global mode; fails on `Win32 5` | 4-tier per-task permissions + ceiling + automatic `%TEMP%\dsh-crew-worktrees` fallback |
| **Output Management** | Full raw output inlined to host | Char-threshold offload (`inline_max_chars: 20000`) + 1-based `report_index` + `tail_summary` |
| **Workspace Concurrency** | Strict single worker per CWD | Self-healing exclusive write lock + `allow_concurrent_cwd` for parallel read-only workers |
| **Stall & Budget Guards** | Unbounded hangs on stalls/loops | `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, bounded 5s `dispose()` |
| **Background Waiting** | Manual `dsh_worker_status` polling | Zero-dependency `scripts/dsh-watch.mjs` (`--mode all\|any`, single `< 150`-char wake line) |

</details>

---

## Control Plane UI

`dsh-crew-x` mounts natively inside the **DSH Settings Panel** as a live configuration center and multi-workspace jobs board:

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/hero-dispatch.png" alt="DSH Crew X Dispatch Policy and Model Bindings" width="100%" />
      <p align="center"><sub><strong>Dispatch Policy &amp; Route Probe</strong> — Live <code>flash</code> / <code>pro</code> provider &amp; model bindings, presets, one-click tool-call probe, and persistent session toggle.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/hero-sessions.png" alt="DSH Crew X Active Sessions and Worker Jobs Board" width="100%" />
      <p align="center"><sub><strong>Sessions &amp; Multi-Workspace Jobs Board</strong> — Live persistent session pool, per-workspace job grouping, <code>↻ session #turn</code> badges, and parallel read-only tracking.</sub></p>
    </td>
  </tr>
</table>

The runtime group carries the merged **Execution & Hub Routing** card exposing `mode`, `hub_target` (`auto` / `desktop` / `web`), `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, and a collapsed-by-default **Advanced: Pin Hub URL** disclosure (`hub_url`) — bilingual copy, inline validation (`0..86400` seconds, non-empty profile, `1..120` boot timeout) and every save serialised through the same `/config` write chain as the rest of the panel (`default_timeout_seconds` lives in **Dispatch defaults**).

**Custom Tiers (`custom_tiers`)** in the Dispatch card let you define named `{ id, provider, model, preset }` routes (up to 64 entries, case-insensitive unique IDs, per-row route probe) alongside `flash` and `pro`:
- **Explicit opt-in only:** Routine dispatches stay on `flash`/`pro` (`default_tier`, `tier_policy`, `escalate_on_failure` remain `flash`/`pro` only). Only when explicitly requested should a caller inspect `dsh_worker_config({})` -> `custom_tiers` (`explicit_opt_in: true`) and pass `tier: "<custom_id>"`.
- **Issue #1 strict pair allow-list & zero-restart hot reload:** Configured `custom_tiers` merge into `allowed_bindings` as exact `(provider, model)` pairs (no cross-slot mixing) and reload dynamically from `~/.config/dsh-crew/config.json` without restarting the MCP server. Unknown `tier` values fail closed immediately at entry with `INVALID_TIER` before any `cwd` lock or Hub cold-start.

---

## Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-en-light.svg" />
    <img src="docs/assets/architecture-en-light.svg" alt="DSH Crew X Three-Surface Architecture" width="100%" />
  </picture>
</p>

---

## Production Workflows

### 1. Parallel Read-Only Auditing & Indexed Offload

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/report-offload-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/report-offload-light.svg" />
    <img src="docs/assets/report-offload-light.svg" alt="Unbounded Inline vs Indexed Char Offload" width="100%" />
  </picture>
</p>

Fan out concurrent `read-only` auditors against the same workspace and wait without polling:

```jsonc
// 1. Dispatch the batch in ONE call via dsh_swarm_worker (single approval, one enqueue)
{
  "tasks": [
    { "task": "Audit src/auth for JWT refresh replay risks", "tier": "flash", "permission": "read-only", "allow_concurrent_cwd": true },
    { "task": "Audit src/db for SQL injection & missing indexes", "tier": "flash", "permission": "read-only", "allow_concurrent_cwd": true }
  ],
  "wait": false
}
// -> { ok: true, jobs, job_ids: ["hub-17-...", "hub-18-..."], watch_cmd: "node .../dsh-watch.mjs --job hub-17-...,hub-18-... --mode any --coalesce 0 --deadline 0" }
```

```bash
# 2. Run the returned watch_cmd in a background shell. It consumes the hub's
#    event-driven long-poll and prints ONE line on settlement, ids intact.
node scripts/dsh-watch.mjs --job <id1[,id2...]> --mode any|all --coalesce <sec> --deadline 0
# -> { ok, r, settled: [{ id, st, sr, s, summary, report_path, report_index }], run: [...], next_watch_cmd }
```

Re-arm exactly the returned `next_watch_cmd` while `run` is non-empty. Every id is printed in full — no output path truncates a job id.

### 2. Multi-Turn Persistent Debugging

Available in **DSH Hub + Antigravity** (opt-in via DSH Settings or `dsh_worker_config({ persistent_sessions: true })`). Full conversation history and tool outputs stay warm across turns until explicitly torn down:

```jsonc
// Turn 1 — dsh_swarm_worker: open persistent session & diagnose (wait defaults to true here)
{ "task": "Diagnose intermittent timeout in src/hub/index.mjs", "tier": "pro", "persistent": true }
// -> returns { session_id: "session-9b1c4f8a-...", turnIndex: 1 }

// Turn 2 — dsh_swarm_worker: apply fix on the same session (zero repo re-read)
{ "session_id": "session-9b1c4f8a-...", "task": "Apply the turnEpoch guard and run tests" }

// Turn 3 — dsh_session_close: destroy handle & record tombstone (future reuse -> SESSION_CLOSED)
{ "session_id": "session-9b1c4f8a-..." }
```

### 3. Windows Desktop Resilience

- **Zero-Config Port Hot-Reconnect:** DSH Hub updates `~/.config/dsh-crew/hub.json` atomically; MCP clients fail over via CAS with zero manual port config across DSH Desktop restarts.
- **Automatic ACL Worktree Degradation:** When `permission: "auto"` hits Windows directory ACL denial (`SetNamedSecurityInfoW` / `Win32 5`), the Hub provisions an isolated Git Worktree under `%TEMP%\dsh-crew-worktrees\<id>` with `.degradation.json` metadata and returns `worktree_path`, `isolation: "git-worktree"`, and `degraded_from`.

---

## Reference

### 7 MCP Tools

| Tool | Purpose | Key Arguments |
|---|---|---|
| `dsh_swarm_worker` | Unified dispatch: one task or a batch, blocking or async | `task` \| `tasks[]`, `wait`, `tier`, `effort`, `worker`, `cwd`, `timeout_seconds`, `allow_concurrent_cwd`, `permission`, `preset`, `inline_limit`, `inline_max_chars`, `full_reply`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `persistent`, `session_id` |
| `dsh_worker_status` | Live Hub / Standalone / CLI jobs & self-healing CWD locks | *(none)* |
| `dsh_worker_result` | Instantaneous read of a settled job with `report_index` — never waits or polls | `job_id`, `inline_limit`, `inline_max_chars`, `full_reply` |
| `dsh_worker_cancel` | Soft-cancel + bounded 5s dispose + release CWD lock | `job_id` |
| `dsh_worker_config` | Inspect or override runtime defaults | `persistent_sessions`, `default_tier`, `default_effort`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `reset` |
| `dsh_worker_probe` | Zero-side-effect tool-call connectivity probe | `tier`, `provider`, `model` |
| `dsh_session_close` | Explicitly destroy a persistent session (tombstone) | `session_id` |

`dsh_swarm_worker` is one tool with orthogonal axes rather than several overlapping ones:

| Axis | Values | Behaviour |
|---|---|---|
| `task` / `tasks[]` | one string / one array | Mutually exclusive. Batch items may override the shared dispatch defaults. |
| `wait` | `false` (default) / `true` | `false` returns `{ ok, jobs, job_ids, watch_cmd }`; `true` waits in ≤60 s slices and returns results. |
| `persistent` / `session_id` | single task only | Reusable hub session across turns. Always blocking; refused on `tasks[]` (`PERSISTENT_BATCH_UNSUPPORTED`) and with explicit `wait: false` (`PERSISTENT_ASYNC_UNSUPPORTED`). |

### Zero-Polling Watcher (`scripts/dsh-watch.mjs`)

```bash
node scripts/dsh-watch.mjs --job <id1[,id2...]> [--mode all|any] [--coalesce <sec>] [--deadline <sec>] [--poll <sec>] [--hub-url <url>]
```

Event-driven: it consumes the hub's multi-job long-poll `GET /jobs/wait` in ≤60 s slices and wakes on settlement, falling back to per-job polling only against a hub too old to serve that route. Nothing is printed while watching; on exit, one single-line JSON with complete job ids, `settled` details (`summary`, `report_path`, `report_index`), the still-`run` list and a ready-to-run `next_watch_cmd`.

`--hub-url <url>` pins the watch to one loopback hub base URL. The returned `watch_cmd` / `next_watch_cmd` already carry it when the dispatch was routed to a non-default hub, so a re-arm never drifts to another instance.

`--deadline 0` (the default) means no wall-clock deadline — a stuck worker is the hub's `stall_timeout_sec` business. A positive `--deadline` bounds the wait and exits `2` with a snapshot plus `next_watch_cmd`, so a timeout is a re-arm rather than a lost round.

Exit codes: `0` settled · `1` bad arguments or unreachable Hub · `2` deadline reached.

<details>
<summary><strong>Configuration (<code>config.json</code>), Environment Variables &amp; Verification Gates</strong></summary>

#### `~/.config/dsh-crew/config.json`

```jsonc
{
  "mode": "auto",                                    // auto | hub | standalone
  "default_tier": "flash",                           // flash | pro
  "default_effort": "max",                           // off | high | max
  "persistent_sessions": false,                      // Global opt-in toggle
  "persistent_session_idle_timeout_enabled": true,   // Auto-reap idle sessions
  "persistent_session_idle_timeout_minutes": 30,     // Idle TTL (1–1440 min)
  "preset_flash": "default",                         // DSH agent preset for flash
  "preset_pro": "default",                           // DSH agent preset for pro
  "custom_tiers": [],                                // Custom named tiers [{ id, provider, model, preset }] (explicit opt-in)
  "report_dir": "",                                  // Empty = <cwd>/.dsh-reports/
  "stall_timeout_sec": 180,                          // Silence watchdog in seconds (0 disables)
  "on_approval": "abort",                            // abort | wait on approval/asked
  "max_steps": null,                                 // Hard step cap (null = unlimited)
  "max_output_tokens": null,                         // Hard output token cap (null = unlimited)
  "inline_max_chars": 20000,                         // >0 threshold | 0 force offload | -1 never offload
  "hub_target": "auto",                              // auto | desktop | web (where a dispatch looks for a hub)
  "hub_auto_start": true,                            // Allow cold-starting a managed web hub
  "hub_idle_shutdown_sec": 300,                      // Idle self-shutdown for a managed hub (0 disables)
  "hub_profile": "web",                              // dsh --profile <name> --no-open --port 0
  "hub_boot_timeout_sec": 25                         // Seconds to wait for a managed hub to boot (1–120)
}
```

#### Hub Routing (`hub_target` & the managed web hub)

| Key | Default | Behaviour |
|---|---|---|
| `hub_target` | `auto` | `auto` follows the DSH Desktop discovery record (`hub.json` / `hub_url`) first, then a managed web hub; `desktop` pins the Desktop / manual record and never auto-starts; `web` uses the managed headless Web Hub (`managed-hub.json` / on-demand cold start) or `DSHPLUGIN_CREW_HUB` only — never routes to a Desktop hub (`hub.json`) or `hub_url`. |
| `hub_auto_start` | `true` | Permission bit: may a dispatch cold-start a managed `dsh --profile <profile> --no-open --port 0`? While `false`, only an already-running hub is used and `auto` degrades to standalone. |
| `hub_idle_shutdown_sec` | `300` | Idle seconds before an auto-started managed hub exits, counted only while it has no active waiters, no running jobs and no active persistent sessions. `0` disables idle shutdown. |
| `hub_profile` | `web` | DSH profile passed to `dsh --profile <name> --no-open --port 0`. Non-empty. |
| `hub_boot_timeout_sec` | `25` | Seconds to wait for a managed hub to become ready before reporting it unreachable (`retryable`). |

- **At most one managed hub per machine**: `hub-boot.lock` serialises concurrent cold-starts (a loser waits on the winner) and `managed-hub.json` records the live `{ pid, url, profile, started_at }`, so a second MCP server discovers it instead of spawning a rival.
- **Pinned routes**: once resolved, a job and its persistent-session follow-up turns stay on that hub URL. Re-resolution is deliberately skipped — a session never migrates mid-life.
- **Draining guard**: a hub that has begun shutting down answers `503` with `code: "HUB_SHUTTING_DOWN"`; the client retries through that code and re-resolves once the hub exits.
- **Read-only means read-only**: `dsh_worker_status` / `dsh_worker_result` / `dsh_worker_config` / `dsh_worker_probe` always resolve with `allowAutoStart: false`, so inspecting configuration can never boot a `dsh web` process.

#### Environment Variables

- `DSH_CREW_MAX_PERMISSION` — Non-escalating permission ceiling (`read-only` | `workspace-write` | `auto` | `full-access`).
- `DSHPLUGIN_CREW_HUB` — Override `hub.json` / `hub_url` discovery with a fixed loopback Hub URL (and the only explicit URL honored by `hub_target: "web"`).
- `DSH_CREW_ORIGIN_CHAIN` / `DSH_CREW_DEPTH` — Cross-process dispatch cycle guard & recursion depth cap (default `3`).

#### Local Verification Gates

```bash
npx tsc -p tsconfig.client.json --noEmit
npm run build
npm test
node scripts/verify-wpc10-client.mjs
npm run smoke:cwd
npm run smoke:mcp
```

</details>

---

## Credits & License

Licensed under the **[MIT License](LICENSE)**.

- **Upstream Protocol & Foundation:** Copyright (c) 2026 [ZSeven-W/dsh-crew](https://github.com/ZSeven-W/dsh-crew) (`0.1.0-rc.15`) — full credit for designing the clean `Host ↔ MCP ↔ DSH Hub` three-surface protocol.
- **Hard Fork & Production Hardening:** Copyright (c) 2026 [xiaobaijiadepugongyingpai-coder](https://github.com/xiaobaijiadepugongyingpai-coder).
