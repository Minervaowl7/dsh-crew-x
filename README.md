<p align="center">
  <img src="docs/assets/hero-banner.jpg" alt="DSH Crew X — DeepSeek Harness Multi-Agent Orchestrator" width="100%" />
</p>

<p align="center">
  Delegate parallel audits, builds, and multi-turn debugging from <strong>Claude Code</strong>, <strong>Codex</strong>, <strong>Antigravity</strong>, or <strong>Grok</strong><br />
  to <a href="https://github.com/deepseek-ai/deepseek-harness"><strong>DeepSeek Harness</strong></a> workers — with custom named model tiers, managed headless Web Hub, zero-polling fan-out, persistent sessions, and 5 resilience guards.
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> &nbsp;·&nbsp;
  <a href="README.zh.md">简体中文</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-crew-x"><img src="https://img.shields.io/npm/v/dsh-crew-x?style=flat&color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/releases"><img src="https://img.shields.io/github/v/release/xiaobaijiadepugongyingpai-coder/dsh-crew-x?include_prereleases&style=flat&color=2563eb&label=release" alt="GitHub Release" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/actions/workflows/ci.yml"><img src="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%5E24.22.3_%7C%7C_%3E%3D26.13.1-1e1b4b?style=flat" alt="Node.js ^24.22.3 || >=26.13.1" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.3_~_0.3.x-0ea5e9?style=flat" alt="DSH 0.3.0-rc.3 ~ 0.3.x" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-059669?style=flat" alt="License: MIT" /></a>
  <a href="https://github.com/ZSeven-W/dsh-crew"><img src="https://img.shields.io/badge/Fork-ZSeven--W%2Fdsh--crew-475569?style=flat" alt="Forked from ZSeven-W/dsh-crew" /></a>
</p>

<p align="center">
  <a href="#whats-new-in-v061">What's New</a> &nbsp;·&nbsp;
  <a href="#meet-the-crew">Meet the Crew</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#live-control-plane--demos">Demos &amp; UI</a> &nbsp;·&nbsp;
  <a href="#core-capabilities">Capabilities</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#production-workflows">Workflows</a> &nbsp;·&nbsp;
  <a href="#reference">MCP Reference</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

---

## What's New in v0.6.1

> [!IMPORTANT]
> **`v0.6.1` is a security & runtime stability hardening patch on top of `v0.6.0`** (Issues `#2`, `#3`, `#4`; still requires DSH `>=0.3.0-rc.3 <0.4.0-0`, React `^19.3.1`, and Node `^24.22.3 || >=26.13.1` — users staying on DSH `0.2.x` should pin `dsh-crew-x@0.5.0`).
> - **Hub HTTP security boundaries (Issue #3)**: tightened `auth: 'anonymous'` to only the 5 MCP/watcher routes (`/ping`, `/jobs*`, `/sessions*`, `/providers`, `/worker-probe`) while returning all 8 Web Settings admin routes to DSH `0.3.x` host auth (`credentials: 'same-origin'` on panel fetches); enforced unconditional `application/json` + loopback `Origin` checks on `POST /jobs/:id/cancel`; added `writeGlobalConfig()` validation + atomic writes, HTTP `400` path/body guards, and `mtimeMs`-keyed installer imports.
> - **Managed `web` Hub leak prevention & diagnostics (Issue #2)**: guaranteed zero-orphan child cleanup (`taskkill /T /F` on Windows, process-group kill on POSIX) with static `package.json` precheck + dynamic `404` early-stop; redacted `?token=` and `Bearer` secrets from all log tails; preserved `401`/`403`/`404` status codes via redacted `hub_diagnostics` in `dsh_worker_config`, `dsh_worker_probe`, and `HUB_UNAVAILABLE`.
> - **Concurrency, persistent sessions & CLI output fixes (Issue #4)**: hydrated full `result` bodies in pure-Hub `wait: true` batches; closed `SESSION_BUSY` race & mid-close handle leaks in persistent sessions; retained `cwd` locks conservatively on transient errors and pinned exact per-dispatch `hubInfo`; fixed UTF-8 chunk splitting, trailing NDJSON flush, and Grok `_msgText` fallback in `src/cli-workers.mjs`, plus residual `v0.6.0` default-value docs.
> - **Carried forward from `v0.6.0`**: DSH `0.3.x` / React 19.3 / Node 24.22.3+ support, Standalone & `ds-flash`/`ds-pro` retirement (direct MCP dispatch across all 4 hosts), Custom Tiers (`custom_tiers`), and Managed Headless Web Hub (`v0.4.0`).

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
        <strong>Subagent A (DeepSeek Worker)</strong> — Specialized <code>flash</code> / <code>pro</code> and opt-in <code>custom_tiers</code> workers running inside DeepSeek Harness. Fans out parallel read-only audits, holds multi-turn persistent sessions, boots a managed headless Web Hub on demand, degrades safely into isolated Windows Git Worktrees, and hands back a clean <code>VERDICT: PASS</code> while offloading bulky reports to <code>.dsh-reports/</code>.
      </p>
      <details>
        <summary>Original Comic Poster ("Stop everything and applaud Subagent A!")</summary>
        <p align="center"><img src="docs/assets/mascot-comic.jpg" alt="DSH Crew X Comic — Main Agent applauding Subagent A" width="85%" /></p>
      </details>
    </td>
  </tr>
</table>

---

## Quick Start

### 1. Install into DeepSeek Harness

```bash
dsh plugin --profile web add dsh-crew-x
```

*(With `v0.4.0+` Managed Headless Web Hub enabled by default, you don't even have to leave `dsh web` running manually — dispatches cold-start it on demand and shut it down when idle. Run `dsh web` whenever you want to open the Settings Control Plane UI.)*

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
<summary>Alternative: Build from source or run locally</summary>

**Local development build:**

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
dsh plugin --profile web add link:/path/to/dsh-crew-x
dsh web
```

**Managed `web` profile with WorkBuddy:** If routing to the managed `web` profile with WorkBuddy providers, ensure the provider plugin is added once to the `web` profile:

```bash
dsh plugin --profile web add dsh-connect-workbuddy
```

**No standalone fallback (since v0.6.0):** DSH model-route dispatches require a reachable DSH Hub (`hub_target: "auto"` and `hub_auto_start: true` boot a managed headless Web Hub on demand). When no Hub is reachable and `hub_auto_start` is off, dispatches fail closed with `HUB_UNAVAILABLE`. External CLI workers (`worker: "agy"` / `"grok"`) need no Hub at all. `DEEPSEEK_API_KEY` in `~/.config/dsh-crew/.env` is only used by the multimodal / custom-provider integrations (see `.env.example`), never by Hub dispatch.

</details>

> [!IMPORTANT]
> **Compatibility & Upgrade Notes:**
> - **Supported DSH Host Versions:** Tested and verified against **DSH `0.3.0-rc.3` ~ `0.3.x`** (`engines.dsh`: `>=0.3.0-rc.3 <0.4.0-0`), **React 19.3** (`^19.3.1`), and **Node.js `^24.22.3 || >=26.13.1`**. The DSH `0.1.x`–`0.2.x` line is no longer supported by this release.
> - **Breaking (v0.6.0):** Standalone execution was retired — `mode: "standalone"` is no longer accepted (`auto | hub` only) and `config.json` entries still carrying it are normalized to `auto`. A DSH model-route dispatch with no reachable Hub and `hub_auto_start: false` fails closed with `HUB_UNAVAILABLE` instead of degrading to a child process. External CLI workers (`worker: "agy"` / `"grok"`) are unaffected.
> - **Do not mix with upstream:** Never enable `@zseven-w/dsh-crew` and `dsh-crew-x` in the same host simultaneously (MCP tool names collide).
> - **v0.2.2 defaults (updated in v0.3.1+):** `stall_timeout_sec` defaults to `180` and `on_approval` defaults to `'abort'` (pass `'wait'` to hold for approvals).
> - **Upgrading to v0.6.0 (from v0.5.x / DSH 0.2.x):** Upgrade DSH to `0.3.0-rc.3+`, update `dsh-crew-x`, and **re-run the installer** (`node src/install/cli.mjs all`, or the Settings panel's Update button) so legacy `ds-flash` / `ds-pro` agent files are automatically backed up and removed and all 4 host playbooks are synced to direct MCP dispatch (`mode: "standalone"` in `config.json` is auto-normalized to `"auto"`). Users who still need DSH `0.2.x` should pin `dsh-crew-x@0.5.0`.
> - **Upgrading from pre-v0.3.0:** `dsh_run_worker` and `dsh_spawn_worker` were unified into `dsh_swarm_worker` (`task` vs `tasks[]`, `wait: false|true`), and `dsh_worker_result` no longer takes a wait argument. **Re-run the installer** (`node src/install/cli.mjs all`, or the panel's Update button) so your host allowlists drop the two dead rules and pick up `dsh_swarm_worker`.

---

## Live Control Plane & Demos

`dsh-crew-x` mounts natively inside the **DSH Settings Panel** as a live configuration center, route probe deck, and multi-workspace jobs board (captured directly from `dsh web`):

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/demo-custom-tiers.gif" alt="Live Demo — Custom Tiers Probe and Managed Hub Routing in dsh web" width="100%" />
      <p align="center"><sub><strong>Custom Tiers &amp; Hub Routing Walkthrough</strong> — Browse <code>flash</code> / <code>pro</code> bindings and named <code>custom_tiers</code>, run a live tool-call route probe (<code>✓ verified</code>), and inspect orthogonal <code>hub_target</code> routing.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/demo-live-dispatch.gif" alt="Live Demo — Parallel Batch Dispatch in Worker Jobs Board" width="100%" />
      <p align="center"><sub><strong>Parallel Fan-Out in Live Jobs Board</strong> — Dispatch concurrent read-only workers (including custom tiers like <code>minimax-m4</code>) and watch live steps, token counters, and settlement status in real time.</sub></p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="docs/assets/hero-dispatch.png" alt="DSH Crew X Model Bindings and Custom Tiers" width="100%" />
      <p align="center"><sub><strong>Model Bindings &amp; Custom Tiers</strong> — <code>flash</code> / <code>pro</code> + up to 64 named routes with live tool-call probe verification.</sub></p>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/assets/hero-hub-routing.png" alt="DSH Crew X Execution Mode and Managed Hub Routing" width="100%" />
      <p align="center"><sub><strong>Execution &amp; Hub Routing</strong> — Orthogonal <code>hub_target</code> (<code>auto</code> / <code>desktop</code> / <code>web</code>), idle shutdown, boot timeout, and live discovery URL.</sub></p>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/assets/hero-sessions.png" alt="DSH Crew X Active Persistent Sessions and Jobs Board" width="100%" />
      <p align="center"><sub><strong>Sessions &amp; Jobs Board</strong> — Live persistent session pool, <code>↻ session #turn</code> badges, and per-workspace job grouping.</sub></p>
    </td>
  </tr>
</table>

---

## Core Capabilities

`dsh-crew-x` is a production-hardened hard fork of [**ZSeven-W/dsh-crew**](https://github.com/ZSeven-W/dsh-crew) (`0.1.0-rc.15`), built for multi-turn engineering, concurrent fan-out, multi-provider routing, and Windows desktop environments.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Custom Named Tiers (<code>custom_tiers</code>)</strong><br />
      Define up to 64 named <code>{ id, provider, model, preset }</code> routes with case-insensitive uniqueness, per-row tool-call probing, Issue #1 strict pair allow-listing, Phase 0 <code>INVALID_TIER</code> fail-closed checks, and zero-restart hot reload (<code>explicit_opt_in: true</code>).
    </td>
    <td width="50%" valign="top">
      <strong>Managed Headless Web Hub &amp; Orthogonal Routing</strong><br />
      Route seamlessly via <code>hub_target</code> (<code>auto</code> / <code>desktop</code> / <code>web</code>). Single-machine <code>hub-boot.lock</code> serialises cold starts, idle reaper shuts down after <code>hub_idle_shutdown_sec</code> (<code>300s</code>), and <code>503 HUB_SHUTTING_DOWN</code> triggers transparent draining retries.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Unified Dispatch &amp; Zero-Polling Fan-Out</strong><br />
      One orthogonal <code>dsh_swarm_worker</code> handles single or atomic batch dispatch (<code>task</code> vs <code>tasks[]</code>). Pair <code>wait: false</code> with <code>scripts/dsh-watch.mjs</code> consuming <code>GET /jobs/wait</code> long-polls to wake on settlement with one <code>&lt; 150</code>-char JSON line.
    </td>
    <td width="50%" valign="top">
      <strong>Opt-In Persistent Sessions</strong><br />
      Bind a subagent 1:1 to a DSH Hub session (<code>persistent: true</code>) across turns with a monotonic <code>turnEpoch</code> watchdog, idle reaper (<code>1–1440m</code>), pinned Hub URLs, and explicit tombstone teardown via <code>dsh_session_close</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5 Orthogonal Resilience Guards</strong><br />
      Combine <code>stall_timeout_sec</code> (<code>180s</code>), <code>on_approval</code> (<code>abort</code>), <code>max_steps</code>, <code>max_output_tokens</code>, and <code>inline_max_chars</code> per dispatch. Stalls and approvals fast-abort with partial state preserved instead of hanging indefinitely.
    </td>
    <td width="50%" valign="top">
      <strong>Indexed Char Offload</strong><br />
      Outputs over <code>inline_max_chars</code> (default <code>50000</code>; <code>0</code> forces offload) automatically save to <code>&lt;cwd&gt;/.dsh-reports/</code>, returning a compact summary, 1-based <code>report_index</code> heading ranges, and <code>tail_summary</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>4-Tier Sandbox &amp; Windows Hardening</strong><br />
      Enforce per-task least privilege (<code>read-only</code>, <code>workspace-write</code>, <code>auto</code>, <code>full-access</code>) under <code>DSH_CREW_MAX_PERMISSION</code>. On Windows <code>Win32 5</code> ACL denial (even followed by <code>approval/asked</code>), <code>auto</code> degrades cleanly into an isolated <code>%TEMP%</code> Git Worktree alongside CVE-2024-27980-safe spawning.
    </td>
    <td width="50%" valign="top">
      <strong>Strict-TS Modular Guardrails &amp; Cross-OS CI</strong><br />
      Strict TypeScript frontend (<code>0</code> <code>any</code>), 44 <code>// @ts-check</code> backend modules, SSOT template sync across all 12 host docs, and Ubuntu + Windows CI gates running <code>492</code> unit tests plus live tarball pack smoke tests.
    </td>
  </tr>
</table>

<details>
<summary><strong>Full comparison: Upstream <code>ZSeven-W/dsh-crew</code> vs. <code>dsh-crew-x</code></strong></summary>

| Capability | Upstream `ZSeven-W/dsh-crew` | Enhanced `dsh-crew-x` |
|---|---|---|
| **Model Tiers & Allow-List** | Fixed `flash` / `pro` only | `flash` / `pro` + up to 64 `custom_tiers`, Issue #1 exact-pair allow-list, hot reload |
| **Hub Lifecycle & Routing** | Static Desktop loopback (`3080`) | Atomic `hub.json` + Managed Headless Web Hub (`hub-boot.lock`, idle shutdown, `503` drain retry) |
| **Session Lifecycle** | Strictly stateless (one-shot) | Opt-in persistent sessions (`persistent: true`), 1:1 binding, idle reaper, `turnEpoch` watchdog |
| **Dispatch & Waiting** | Split tools + manual `status` polling | Unified `dsh_swarm_worker` + event-driven `/jobs/wait` & `dsh-watch.mjs` (`< 150`-char wake) |
| **Model Routing & Probe** | Manual `config.json` edits | Visual provider/model dropdowns, custom IDs, per-row one-click tool-call route probe |
| **Sandbox & Windows ACL** | Global mode; fails on `Win32 5` | 4-tier per-task permissions + ceiling + `%TEMP%\dsh-crew-worktrees` fallback + `win-spawn.mjs` |
| **Output Management** | Full raw output inlined to host | Char-threshold offload (`inline_max_chars: 50000`) + 1-based `report_index` + `tail_summary` |
| **Workspace Concurrency** | Strict single worker per CWD | Self-healing exclusive write lock (5 leak paths closed) + `allow_concurrent_cwd` parallel reads |
| **Stall & Budget Guards** | Unbounded hangs on stalls/loops | `stall_timeout_sec` (`180s`), `on_approval`, `max_steps`, `max_output_tokens`, bounded 5s `dispose()` |

</details>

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

### 2. Explicit Opt-In Custom Tiers (`custom_tiers`)

Keep routine work on `flash`/`pro`, and explicitly route specialized tasks to a named custom tier configured in DSH Settings:

```jsonc
// 1. Inspect available custom tiers via dsh_worker_config({})
// -> custom_tiers: [{ id: "minimax-m4", provider: "workbuddy", model: "minimax-m4", preset: "default", explicit_opt_in: true }]

// 2. Dispatch explicitly naming the custom tier (validated fail-closed at Phase 0)
{
  "task": "Review src/mcp/swarm-dispatch.mjs edge cases and return VERDICT",
  "tier": "minimax-m4",
  "effort": "high",
  "permission": "read-only",
  "wait": true
}
```

### 3. Multi-Turn Persistent Debugging

Available in **DSH Hub + Antigravity** (opt-in via DSH Settings or `dsh_worker_config({ persistent_sessions: true })`). Full conversation history and tool outputs stay warm across turns until explicitly torn down:

```jsonc
// Turn 1 — dsh_swarm_worker: open persistent session & diagnose (wait defaults to true here)
{ "task": "Diagnose intermittent timeout in src/hub/persistent-runner.mjs", "tier": "pro", "persistent": true }
// -> returns { session_id: "session-9b1c4f8a-...", turnIndex: 1 }

// Turn 2 — dsh_swarm_worker: apply fix on the same session (zero repo re-read)
{ "session_id": "session-9b1c4f8a-...", "task": "Apply the turnEpoch guard and run tests" }

// Turn 3 — dsh_session_close: destroy handle & record tombstone (future reuse -> SESSION_CLOSED)
{ "session_id": "session-9b1c4f8a-..." }
```

### 4. Managed Headless Web Hub & Windows Desktop Resilience

- **On-Demand Managed Hub:** With `hub_target: "auto"` and `hub_auto_start: true`, dispatches discover DSH Desktop (`hub.json`) first or boot a singleton headless `dsh --profile web --no-open --port 0` (`managed-hub.json`), then shut it down automatically after `hub_idle_shutdown_sec` (`300s`).
- **Zero-Config Port Hot-Reconnect:** DSH Hub updates `~/.config/dsh-crew/hub.json` atomically; MCP clients fail over via CAS with zero manual port config across DSH Desktop restarts, while pinning already-started jobs and persistent sessions to their owning Hub URL.
- **Automatic ACL Worktree Degradation:** When `permission: "auto"` hits Windows directory ACL denial (`SetNamedSecurityInfoW` / `Win32 5`), even if immediately followed by `approval/asked`, the Hub provisions an isolated Git Worktree under `%TEMP%\dsh-crew-worktrees\<id>` with `.degradation.json` metadata and returns `worktree_path`, `isolation: "git-worktree"`, and `degraded_from`.

---

## Reference

### 7 MCP Tools

| Tool | Purpose | Key Arguments |
|---|---|---|
| `dsh_swarm_worker` | Unified dispatch: one task or a batch, blocking or async | `task` \| `tasks[]`, `wait`, `tier`, `effort`, `worker`, `cwd`, `timeout_seconds`, `allow_concurrent_cwd`, `permission`, `preset`, `inline_limit`, `inline_max_chars`, `full_reply`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `persistent`, `session_id` |
| `dsh_worker_status` | Live Hub / CLI jobs & self-healing CWD locks | *(none)* |
| `dsh_worker_result` | Instantaneous read of a settled job with `report_index` — never waits or polls | `job_id`, `inline_limit`, `inline_max_chars`, `full_reply` |
| `dsh_worker_cancel` | Soft-cancel + bounded 5s dispose + release CWD lock | `job_id` |
| `dsh_worker_config` | Inspect defaults & read-only `custom_tiers`, or override session settings | `persistent_sessions`, `default_tier`, `default_effort`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `reset` |
| `dsh_worker_probe` | Zero-side-effect tool-call connectivity probe | `tier`, `provider`, `model` |
| `dsh_session_close` | Explicitly destroy a persistent session (tombstone) | `session_id` |

`dsh_swarm_worker` is one tool with orthogonal axes rather than several overlapping ones:

| Axis | Values | Behaviour |
|---|---|---|
| `task` / `tasks[]` | one string / one array | Mutually exclusive. Batch items may override the shared dispatch defaults. |
| `wait` | `false` (default) / `true` | `false` returns `{ ok, jobs, job_ids, watch_cmd }`; `true` waits in ≤60 s slices and returns results. |
| `tier` | `flash` / `pro` / `<custom_id>` | Validated fail-closed at Phase 0 (`INVALID_TIER`). Custom tiers require explicit opt-in; `tier_policy` clamps `flash-only` / `pro-only`; `escalate_on_failure` applies only to single blocking `flash` runs. |
| `persistent` / `session_id` | single task only | Reusable hub session across turns. Always blocking; refused on `tasks[]` (`PERSISTENT_BATCH_UNSUPPORTED`) and with explicit `wait: false` (`PERSISTENT_ASYNC_UNSUPPORTED`). |

### Zero-Polling Watcher (`scripts/dsh-watch.mjs`)

```bash
node scripts/dsh-watch.mjs --job <id1[,id2...]> [--mode all|any] [--coalesce <sec>] [--deadline <sec>] [--poll <sec>] [--hub-url <url>]
```

Event-driven: consumes the hub's multi-job long-poll `GET /jobs/wait` in ≤60 s slices and wakes on settlement, falling back to per-job polling only against a hub too old to serve that route. Nothing is printed while watching; on exit, one single-line JSON with complete job ids, `settled` details (`summary`, `report_path`, `report_index`), the still-`run` list and a ready-to-run `next_watch_cmd`.

`--hub-url <url>` pins the watch to one loopback hub base URL. The returned `watch_cmd` / `next_watch_cmd` already carry it when the dispatch was routed to a non-default hub, so a re-arm never drifts to another instance.

`--deadline 0` (the default) means no wall-clock deadline — a stuck worker is the hub's `stall_timeout_sec` business. A positive `--deadline` bounds the wait and exits `2` with a snapshot plus `next_watch_cmd`, so a timeout is a re-arm rather than a lost round.

Exit codes: `0` settled · `1` bad arguments or unreachable Hub · `2` deadline reached.

<details>
<summary><strong>Configuration (<code>config.json</code>), Environment Variables &amp; Verification Gates</strong></summary>

#### `~/.config/dsh-crew/config.json`

```jsonc
{
  "mode": "auto",                                    // auto | hub
  "default_tier": "flash",                           // flash | pro
  "default_effort": "high",                          // off | high | max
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
  "inline_max_chars": 50000,                         // >0 threshold | 0 force offload | -1 never offload
  "hub_target": "auto",                              // auto | desktop | web (where a dispatch looks for a hub)
  "hub_auto_start": true,                            // Allow cold-starting a managed web hub
  "hub_idle_shutdown_sec": 300,                      // Idle self-shutdown for a managed hub (0 disables)
  "hub_profile": "web",                              // dsh --profile <name> --no-open --port 0
  "hub_boot_timeout_sec": 60                         // Seconds to wait for a managed hub to boot (1–120)
}
```

> **Tip (unattended long-running tasks):** When dispatching deliberately long-running unattended tasks to DSH, relax all limit parameters (`default_timeout_seconds` / `timeout_seconds` up to `7200`, `stall_timeout_sec: 0` or a large window, `max_steps: null`, `max_output_tokens: null`, etc.) so legitimate long-running work is not aborted early.

#### Hub Routing (`hub_target` & the managed web hub)

| Key | Default | Behaviour |
|---|---|---|
| `hub_target` | `auto` | `auto` follows the DSH Desktop discovery record (`hub.json` / `hub_url`) first, then a managed web hub; `desktop` pins the Desktop / manual record and never auto-starts; `web` uses the managed headless Web Hub (`managed-hub.json` / on-demand cold start) or `DSHPLUGIN_CREW_HUB` only — never routes to a Desktop hub (`hub.json`) or `hub_url`. |
| `hub_auto_start` | `true` | Permission bit: may a dispatch cold-start a managed `dsh --profile <profile> --no-open --port 0`? While `false`, only an already-running hub is used, and dispatches fail closed with `HUB_UNAVAILABLE` when no hub is reachable (standalone fallback was retired in v0.6.0). |
| `hub_idle_shutdown_sec` | `300` | Idle seconds before an auto-started managed hub exits, counted only while it has no active waiters, no running jobs and no active persistent sessions. `0` disables idle shutdown. |
| `hub_profile` | `web` | DSH profile passed to `dsh --profile <name> --no-open --port 0`. Non-empty. |
| `hub_boot_timeout_sec` | `60` | Seconds to wait for a managed hub to become ready before reporting it unreachable (`retryable`). |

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
node scripts/sync-host-docs.mjs --check
npx tsc -p tsconfig.client.json --noEmit
npx tsc -p tsconfig.check.json --noEmit
npm run build && git diff --exit-code lib/
npm test   # on Windows: node --test --test-isolation=none tests/*.test.mjs
npm run smoke:cwd
node scripts/verify-wpc9-guardrails.mjs
node scripts/verify-wpc10-client.mjs
node scripts/verify-wpc14-proc-endpoints.mjs
npm run smoke:mcp
npm run smoke:pack
```

</details>

---

## Credits & License

Licensed under the **[MIT License](LICENSE)**.

- **Upstream Protocol & Foundation:** Copyright (c) 2026 [ZSeven-W/dsh-crew](https://github.com/ZSeven-W/dsh-crew) (`0.1.0-rc.15`) — full credit for designing the clean `Host ↔ MCP ↔ DSH Hub` three-surface protocol.
- **Hard Fork & Production Hardening:** Copyright (c) 2026 [xiaobaijiadepugongyingpai-coder](https://github.com/xiaobaijiadepugongyingpai-coder).
