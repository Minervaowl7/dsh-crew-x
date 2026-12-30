<p align="center">
  <img src="docs/assets/hero-banner.jpg" alt="DSH Crew X — DeepSeek Harness Multi-Agent Orchestrator" width="100%" />
</p>

<h3 align="center">Fan out coding tasks, parallel audits, and multi-turn debugging from Claude Code, Codex, Antigravity or Grok to DeepSeek Harness workers</h3>

<p align="center">
  Your main agent keeps the architecture and verdict while workers run concrete read/write tasks (parallel across Git worktrees you create), audits, and multi-turn debugging.
  Binds model routes registered in <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness (DSH)</a>, runs a managed headless Web Hub, and fails fast with 5 guards and Windows worktree isolation.
</p>

<p align="center">
  <sub><strong>v0.8.0</strong> — DSH <code>0.3.x / 0.4.x</code> dual compatibility, Cordis 4.3 &amp; Workspace v3 fixes, WorkBuddy / <code>opencode-go</code> dual probe, 50%+ static context slimming (<strong>14,196 chars</strong>) &amp; <code>available_providers_summary</code> · <a href="CHANGELOG.md">Changelog</a></sub>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> &nbsp;·&nbsp;
  <a href="README.zh.md"><strong>简体中文文档（Chinese README）</strong></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-crew-x"><img src="https://img.shields.io/npm/v/dsh-crew-x?style=flat&color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/dsh-crew-x"><img src="https://img.shields.io/npm/dm/dsh-crew-x?style=flat&color=7c3aed&label=downloads" alt="npm monthly downloads" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/stargazers"><img src="https://img.shields.io/github/stars/xiaobaijiadepugongyingpai-coder/dsh-crew-x?style=flat&color=f59e0b&label=stars" alt="GitHub stars" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/releases"><img src="https://img.shields.io/github/v/release/xiaobaijiadepugongyingpai-coder/dsh-crew-x?include_prereleases&style=flat&color=2563eb&label=release" alt="GitHub Release" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/actions/workflows/ci.yml"><img src="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-059669?style=flat" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="#30-second-setup">Setup</a> &nbsp;·&nbsp;
  <a href="#what-it-saves-you">Why</a> &nbsp;·&nbsp;
  <a href="#see-it-running">Demos</a> &nbsp;·&nbsp;
  <a href="#core-capabilities">Capabilities</a> &nbsp;·&nbsp;
  <a href="#is-it-for-you">Comparison</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#production-workflows">Workflows</a> &nbsp;·&nbsp;
  <a href="#faq--troubleshooting">FAQ</a> &nbsp;·&nbsp;
  <a href="#reference">MCP Reference</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

---

## 30-Second Setup

> **Requires:** DSH `0.3.0-rc.3 ~ 0.4.x`, Node.js `^24.22.3 || >=26.13.1`, and React `^19.3.1`.

> [!NOTE]
> Staying on DSH `0.2.x`? Pin `dsh-crew-x@0.5.0`. Never enable alongside `@zseven-w/dsh-crew` in the same host (MCP tool names collide).

### 1. Install the plugin into DeepSeek Harness

```bash
dsh plugin --profile web add dsh-crew-x
```

### 2. Connect Claude Code, Codex, Antigravity or Grok

- **Recommended (one-click UI):** Run `dsh web` once, open **Settings → DSH Crew X → Integrations**, click **Install** (or **Update** when upgrading) next to your AI hosts, then close `dsh web`.
- **Source / headless CLI:** From a cloned repo checkout, run:
  ```bash
  node src/install/cli.mjs all
  # Or connect a single host:
  node src/install/cli.mjs agy --agy-permissions=safe  # Antigravity (4 safe tools auto-allowed, timeoutSeconds: 7200)
  node src/install/cli.mjs claude --statusline        # Claude Code (installs statusline.sh; use `hud` for claude-hud)
  node src/install/cli.mjs codex                      # OpenAI Codex CLI (tool_timeout_sec = 7200)
  node src/install/cli.mjs grok                       # Grok Build CLI
  ```

That's it. With **Managed Headless Web Hub** enabled by default, dispatches cold-start `dsh --profile web` on demand and shut it down automatically after `300s` idle — you never need to keep `dsh web` running.

<details>
<summary><strong>Source build, extra DSH provider plugins &amp; upgrade notes</strong></summary>

**Local development build:**

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
dsh plugin --profile web add link:/path/to/dsh-crew-x
dsh web
```

**Using extra DSH provider plugins with Managed Web Hub:** Any provider plugin installed in your `web` profile is discovered automatically in Settings and can be bound to `flash`/`pro` or `custom_tiers`. If you rely on another DSH provider plugin in headless Web Hub mode, add it to the `web` profile once (for example, `dsh plugin --profile web add <provider-plugin>`), then click **Probe** to verify tool calling.

**No standalone fallback (since v0.6.0):** DSH model-route dispatches require a reachable DSH Hub (`hub_target: "auto"` and `hub_auto_start: true` boot a managed headless Web Hub on demand). When no Hub is reachable and `hub_auto_start` is off, dispatches fail closed with `HUB_UNAVAILABLE`. External CLI workers (`worker: "agy"` / `"grok"`) need no Hub at all. `DEEPSEEK_API_KEY` in `~/.config/dsh-crew/.env` is only read by the built-in native DeepSeek VL vision bridge (custom OpenAI-compatible API providers use their own `api_key` in `config.json`, and Hub dispatch never needs it; see `.env.example`).

**Compatibility & Upgrade Notes:**
- **Supported DSH Host Versions:** Tested and verified against **DSH `0.3.0-rc.3` ~ `0.4.x`** (`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`), **React 19.3** (`^19.3.1`), and **Node.js `^24.22.3 || >=26.13.1`**. The DSH `0.1.x`–`0.2.x` line is no longer supported by this release.
- **Breaking (v0.6.0):** Standalone execution was retired — `mode: "standalone"` is no longer accepted (`auto | hub` only) and `config.json` entries still carrying it are normalized to `auto`.
- **v0.2.2 defaults (updated in v0.3.1+):** `stall_timeout_sec` defaults to `180` and `on_approval` defaults to `'abort'` (pass `'deny'` for unattended `read-only` tasks to auto-reject escalations in-band, or `'wait'` to hold for approvals).
- **Upgrading from v0.5.x / DSH 0.2.x:** Upgrade DSH to `0.3.0-rc.3+`, update `dsh-crew-x`, and **re-run the installer** (Settings panel's **Update** button, or `node src/install/cli.mjs all` from a checkout) so legacy `ds-flash` / `ds-pro` agent files are backed up and removed and all 4 host playbooks are synced to direct MCP dispatch. Users staying on DSH `0.2.x` should pin `dsh-crew-x@0.5.0`.
- **Upgrading from pre-v0.3.0:** `dsh_run_worker` and `dsh_spawn_worker` were unified into `dsh_swarm_worker` (`task` vs `tasks[]`, `wait: false|true`), and `dsh_worker_result` no longer takes a wait argument. Re-run the installer so host allowlists pick up `dsh_swarm_worker`.

</details>

---

## What It Saves You

| Your pain | What `dsh-crew-x` does |
|---|---|
| Reports either flooding context or forcing a re-read | Two selectable return modes: **summary + 1-based `report_index` offload** (any positive `inline_max_chars`, default `50000`, or `0` to force, saves to `<cwd>/.dsh-reports/`) **or full inline return** (`full_reply: true` returns the body inline; pass `inline_max_chars: -1` to skip disk offload on `done` jobs too — non-`done` jobs still write a diagnostic report) |
| Wanting parallel audits or concurrent edits | Single `tasks[]` batch call, atomic CWD locking, and zero-polling wake via `dsh-watch.mjs` — fan out concurrent read-only audits in one repo, or dispatch concrete read/write coding tasks in parallel across Git worktrees/branches |
| Wanting to route tasks to models already registered in DSH | Binds built-in routes and routes added by other DSH provider plugins to `flash`/`pro` or up to 64 named `custom_tiers`; a per-row tool-call **Probe** confirms a route can actually run a worker before you rely on it |
| Multi-turn debugging re-reading the repo | Opt-in persistent sessions (`persistent: true`) keep conversation & tool history warm across turns |
| Windows `Win32 5` ACL errors killing runs | `permission: "auto"` degrades cleanly into an isolated `%TEMP%\dsh-crew-worktrees\<id>` Git Worktree |
| Workers hanging on stalls or approvals | 5 orthogonal guards (`stall_timeout_sec` / `on_approval` / `max_steps` / `max_output_tokens` / `inline_max_chars`) fail fast with partial state kept |

---

## See It Running

<p align="center">
  <img src="docs/assets/demo-live-dispatch.gif" alt="Parallel fan-out in the live Jobs Board" width="82%" />
  <br />
  <sub><strong>Parallel Fan-Out in Live Jobs Board</strong> — Dispatch concurrent read-only audits or concrete read/write coding tasks (including Git-worktree parallel edits) and monitor steps, tokens, and settlement live.</sub>
</p>

<p align="center">
  <sub>If this saves your context window, consider a <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/stargazers">⭐ Star</a> · Questions? Ask in <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/discussions">Discussions</a> · Found a bug? Open an <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/issues">Issue</a></sub>
</p>

<details>
<summary><strong>More demos &amp; screenshots — Custom Tiers probe, Hub Routing, Persistent Sessions</strong></summary>

<p align="center">
  <img src="docs/assets/demo-custom-tiers.gif" alt="Live Demo — Custom Tiers Probe and Managed Hub Routing in dsh web" width="82%" />
  <br />
  <sub><strong>Custom Tiers &amp; Hub Routing Walkthrough</strong> — Browse <code>flash</code> / <code>pro</code> bindings and named <code>custom_tiers</code>, run a live tool-call route probe (<code>✓ verified</code>), and inspect orthogonal <code>hub_target</code> routing.</sub>
</p>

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

</details>

<details>
<summary><strong>What's New in v0.8.0 (and v0.7.1 / v0.7.0 / v0.6.1) — DSH 0.3–0.4 dual compat, Cordis 4.3 &amp; Workspace v3 fixes, dual provider-probe &amp; 50%+ static context slimming</strong></summary>

> [!IMPORTANT]
> **`v0.8.0` (DSH `0.3.x / 0.4.x` dual compatibility &amp; context slimming):** Widens `engines.dsh` to `>=0.3.0-rc.3 <0.5.0-0` and adds `exports["./icon"]`. Fixes Cordis 4.3 `{ prepend: true }` question handoff (`worker-question.mjs`), `fireTurnWatchdog` `kind: 'hook'`, non-empty `imageRequestTarget` + native multimodal skip, `workspace/session-stop` graceful teardown (including `-wt` `dshSessionId`, `resumeInFlight`, and running one-shot jobs), redacted current-boot `version-mismatch` exit diagnosis, and `provider-probe` dual compat (omitting `sessionId` first for `dsh-connect-workbuddy@5.43.6+`, falling back once with a unique `sessionId` for `opencode-go` / Issue `#11`). Delivers all 5 P2 improvements (`agentTeams` isolation, optional `workspace_id` for Workspace v3, async `readEvents()` with sync fallback exports, built-in preset localization without `trust`, and `./icon`), slims the 7 MCP schemas (`7,403` chars) + `templates/playbook.core.md` (`6,793` chars) to **14,196 chars** (~3.5k tokens, >50% smaller) with `SESSION_BUSY` concurrency guidance, and folds `available_providers` into `available_providers_summary` by default (`include_providers: true` to expand). See [CHANGELOG.md](CHANGELOG.md) for details.

> [!IMPORTANT]
> **`v0.7.1` (protocol hardening, summary parser resilience &amp; docs alignment):** Closed a top-level MCP Zod schema stripping bypass of `M-03` (`z.object(swarmWorkerShape).passthrough()`), hardened `summary-parser.mjs` to tolerate short leading preambles (`<= 8` lines / `<= 600` chars) and fenced summaries while tightening line-start `KEY:` idempotency, added fallback summary re-parsing in `finalizeWorkerResult` for older Hubs that falsely set `summary_missing: true`, and aligned all 4 host docs, bilingual UI copy, templates, and 6 SVG diagrams. See [CHANGELOG.md](CHANGELOG.md) for details.

> [!IMPORTANT]
> **`v0.7.0` (comprehensive security, concurrency &amp; UX release):** Integrates community PRs `#7`/`#8`/`#10` (`@Minervaowl7`) plus 108 audit fixes across security, Hub concurrency, Windows spawning, host installers (restoring Codex `[mcp_servers.dsh-crew]` registration), and React 19 UI. Highlights: `on_approval: "deny"` + `preset_readonly`, streaming-activity stall watchdog (`agent/assistant-stream`), exact `Origin` host+port matching, `dsh_worker_probe` forced `allowAutoStart: false`, `dsh_swarm_worker` rejecting direct `provider`/`model` overrides (`M-03`), `report_dir` relative-path guard (`M-04`), and Windows `smoke:pack` CI. See [CHANGELOG.md](CHANGELOG.md) for the full list.

> [!IMPORTANT]
> **`v0.6.2` (maintenance patch on `v0.6.1`):** Removed unused `ajv` (`new Function`) from the bundled MCP server `lib/server.mjs` (shrinking it by ~282 KB and eliminating `dshmarket`'s false-positive `dynamic-code` scan flag), fixed `windows-latest` CI test isolation in `findUsableBash()`, refreshed `README` / `dshmarket` showcase assets, and added 8 community health files. Zero runtime behavior changes.

> [!IMPORTANT]
> **`v0.6.1` is a security & runtime stability hardening patch on top of `v0.6.0`** (Issues `#2`, `#3`, `#4`; still requires DSH `>=0.3.0-rc.3 <0.4.0-0`, React `^19.3.1`, and Node `^24.22.3 || >=26.13.1` — users staying on DSH `0.2.x` should pin `dsh-crew-x@0.5.0`).
> - **Hub HTTP security boundaries (Issue #3)**: tightened `auth: 'anonymous'` to only the 5 MCP/watcher routes (`/ping`, `/jobs*`, `/sessions*`, `/providers`, `/worker-probe`) while returning all 8 Web Settings admin routes to DSH `0.3.x` host auth (`credentials: 'same-origin'` on panel fetches); enforced unconditional `application/json` + loopback `Origin` checks on `POST /jobs/:id/cancel`; added `writeGlobalConfig()` validation + atomic writes, HTTP `400` path/body guards, and `mtimeMs`-keyed installer imports.
> - **Managed `web` Hub leak prevention & diagnostics (Issue #2)**: guaranteed zero-orphan child cleanup (`taskkill /T /F` on Windows, process-group kill on POSIX) with static `package.json` precheck + dynamic `404` early-stop; redacted `?token=` and `Bearer` secrets from all log tails; preserved `401`/`403`/`404` status codes via redacted `hub_diagnostics` in `dsh_worker_config`, `dsh_worker_probe`, and `HUB_UNAVAILABLE`.
> - **Concurrency, persistent sessions & CLI output fixes (Issue #4)**: hydrated full `result` bodies in pure-Hub `wait: true` batches; closed `SESSION_BUSY` race & mid-close handle leaks in persistent sessions; retained `cwd` locks conservatively on transient errors and pinned exact per-dispatch `hubInfo`; fixed UTF-8 chunk splitting, trailing NDJSON flush, and Grok `_msgText` fallback in `src/cli-workers.mjs`, plus residual `v0.6.0` default-value docs.
> - **Carried forward from `v0.6.0`**: DSH `0.3.x` / React 19.3 / Node 24.22.3+ support, Standalone & `ds-flash`/`ds-pro` retirement (direct MCP dispatch across all 4 hosts), Custom Tiers (`custom_tiers`), and Managed Headless Web Hub (`v0.4.0`).

</details>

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
        <strong>Subagent A (DeepSeek Worker)</strong> — Specialized <code>flash</code> / <code>pro</code> and opt-in <code>custom_tiers</code> workers running inside DeepSeek Harness. Executes concrete read/write coding tasks (including parallel edits across Git worktrees/branches), fans out parallel read-only audits, holds multi-turn persistent sessions, boots a managed headless Web Hub on demand, degrades safely into isolated Windows Git Worktrees on ACL denials, and lets you choose between summary offload to <code>.dsh-reports/</code> and full inline return.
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

- **Read/write & parallel fan-out**: Dispatch edits, audits, or Git-worktree parallel writes; choose summary offload or full inline return.
- **Models already registered in DSH**: Bind built-in or provider-plugin routes to flash/pro and up to 64 custom_tiers with live probes.
- **Managed headless Web Hub**: Cold-starts on demand and shuts down when idle (300s) — no need to keep dsh web open manually.
- **Opt-in persistent sessions**: Keep multi-turn repo context warm across turns with idle reaping and explicit teardown.
- **Fail-fast guards & Windows safety**: 5 limits prevent hangs; auto falls back to a Git Worktree on Windows ACL denials.

<details>
<summary><strong>Deep-dive capability breakdown (all 8 engineering pillars)</strong></summary>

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
      One orthogonal <code>dsh_swarm_worker</code> handles single or atomic batch dispatch (<code>task</code> vs <code>tasks[]</code>). Pair <code>wait: false</code> with <code>scripts/dsh-watch.mjs</code> consuming <code>GET /jobs/wait</code> long-polls to wake on settlement with one compact JSON line (adaptive budget <code>max(8192, jobs * 512)</code> chars; <code>MIN_LINE_CHARS = 8192</code>).
    </td>
    <td width="50%" valign="top">
      <strong>Opt-In Persistent Sessions</strong><br />
      Bind a subagent 1:1 to a DSH Hub session (<code>persistent: true</code>) across turns with a monotonic <code>turnEpoch</code> watchdog, idle reaper (<code>1–1440m</code>), pinned Hub URLs, and explicit tombstone teardown via <code>dsh_session_close</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5 Orthogonal Resilience Guards</strong><br />
      Combine <code>stall_timeout_sec</code> (<code>180s</code>), <code>on_approval</code> (<code>abort</code> / <code>deny</code> / <code>wait</code>), <code>max_steps</code>, <code>max_output_tokens</code>, and <code>inline_max_chars</code> per dispatch. Stalls and approvals fast-abort (or auto-reject in-band under <code>deny</code> via DSH <code>approval/policy: "never"</code>) with partial state kept instead of hanging indefinitely.
    </td>
    <td width="50%" valign="top">
      <strong>Flexible Report Return (Summary vs Full)</strong><br />
      Choose the mode that fits the task: offload to <code>&lt;cwd&gt;/.dsh-reports/</code> with a compact summary, 1-based <code>report_index</code>, and <code>tail_summary</code> (any positive <code>inline_max_chars</code>, default <code>50000</code>, or <code>0</code> to force), or return the full report inline (<code>full_reply: true</code> keeps the body inline; pass <code>inline_max_chars: -1</code> to skip disk offload on <code>done</code> jobs too — non-<code>done</code> jobs still write a diagnostic report).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>4-Tier Sandbox &amp; Windows Hardening</strong><br />
      Enforce per-task least privilege (<code>read-only</code>, <code>workspace-write</code>, <code>auto</code>, <code>full-access</code>) under <code>DSH_CREW_MAX_PERMISSION</code>. On Windows <code>Win32 5</code> ACL denial (even followed by <code>approval/asked</code>), <code>auto</code> degrades cleanly into an isolated <code>%TEMP%</code> Git Worktree alongside CVE-2024-27980-safe spawning (no unsafe shell expansion).
    </td>
    <td width="50%" valign="top">
      <strong>Strict-TS Modular Guardrails &amp; Cross-OS CI</strong><br />
      Strict TypeScript frontend (<code>0</code> <code>any</code>), <code>// @ts-check</code> backend modules, SSOT template sync across all 4 host playbooks, and Ubuntu + Windows CI gates running <code>794</code> unit tests (61 test files) plus live tarball pack smoke tests on both OSes.
    </td>
  </tr>
</table>

</details>

---

## Is It For You?

**Use `dsh-crew-x` if you…**
- run Claude Code, Codex, Antigravity, or Grok as your main agent and want parallel worker capacity inside DeepSeek Harness for concrete read/write coding tasks (including Git-worktree parallel read/write), audits, and debugging
- want to route tasks across built-in or extension provider-plugin models already registered in DSH with live tool-call verification
- want to choose between compact summary offload (saving context) and full inline return (avoiding a second file read when you need the whole report)
- work on Windows and need ACL permission denials to degrade cleanly instead of aborting the run

**Skip it if you…**
- do not run DeepSeek Harness (this is a DSH plugin, not a standalone agent framework)
- only ever run one short task at a time — host-native subagents are simpler
- must stay outside Node `^24.22.3 || >=26.13.1` (e.g. `< 24.22.3`, `25.x`, or `26.0–26.13.0`) or on DSH `0.2.x` (unless pinning `dsh-crew-x@0.5.0`)

<details>
<summary><strong>3-Way Comparison: Host-Native Subagents vs. Upstream <code>ZSeven-W/dsh-crew</code> vs. <code>dsh-crew-x</code></strong></summary>

| Capability | Host-Native Subagents | Upstream `ZSeven-W/dsh-crew` | Enhanced `dsh-crew-x` |
|---|---|---|---|
| **Model Routing** | Locked to host provider/models | Fixed `flash` / `pro` only | DSH-registered routes (built-in or other provider plugins), `flash` / `pro` + up to 64 `custom_tiers` with live probe |
| **Hub Lifecycle** | N/A (in-host) | Static Desktop loopback (`3080`) | Atomic `hub.json` + Managed Headless Web Hub (`hub-boot.lock`, `300s` idle shutdown, `503` drain retry) |
| **Multi-Turn Sessions** | Varies by host | Strictly stateless (one-shot) | Opt-in persistent sessions (`persistent: true`), 1:1 binding, idle reaper, `turnEpoch` watchdog |
| **Dispatch & Waiting** | Host-defined | Split tools + manual polling | Unified `dsh_swarm_worker` + event-driven `/jobs/wait` & `dsh-watch.mjs` (single-line JSON wake, `MIN_LINE_CHARS = 8192`) |
| **Sandbox & Windows ACL** | Host sandbox only | Global mode; fails on `Win32 5` | 4-tier per-task permissions + ceiling + `%TEMP%\dsh-crew-worktrees` fallback + `win-spawn.mjs` |
| **Output Management** | Host context / truncation | Full raw output inlined | Two selectable modes: summary + 1-based `report_index` offload (`inline_max_chars: 50000` default / `0`) **or** full inline return (`-1` / `full_reply: true`) |
| **Workspace Concurrency** | Varies | Strict single worker per CWD | Self-healing exclusive write lock per CWD + `allow_concurrent_cwd` parallel reads + parallel read/write across Git worktrees |
| **Stall & Budget Guards** | Limited / host-dependent | Unbounded hangs | `stall_timeout_sec` (`180s`), `on_approval`, `max_steps`, `max_output_tokens`, bounded 5s `dispose()` |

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

### 1. Parallel Auditing, Read/Write Tasks & Dual Return Modes

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/report-offload-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/report-offload-light.svg" />
    <img src="docs/assets/report-offload-light.svg" alt="Unbounded Inline vs Indexed Char Offload" width="100%" />
  </picture>
</p>

Fan out concurrent `read-only` auditors against the same workspace and wait without polling. For concrete read/write coding tasks, pass `permission: "workspace-write"` (or `"auto"`) — and to run multiple writers concurrently on the same repository, pair with separate Git worktrees/branches (passing each worktree's path as `cwd`):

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
// -> custom_tiers: [{ id: "my-tier", provider: "<provider>", model: "<model>", preset: "default", explicit_opt_in: true }]

// 2. Dispatch explicitly naming the custom tier (validated fail-closed at Phase 0)
{
  "task": "Review src/mcp/swarm-dispatch.mjs edge cases and return VERDICT",
  "tier": "my-tier",
  "effort": "high",
  "permission": "read-only",
  "wait": true
}
```

### 3. Multi-Turn Persistent Debugging

Available on any MCP host in **DSH Hub** mode (opt-in via DSH Settings or `dsh_worker_config({ persistent_sessions: true })`; unsupported for external CLIs `agy`/`grok`). Full conversation history and tool outputs stay warm across turns until explicitly torn down:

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

## FAQ & Troubleshooting

<details>
<summary><strong>Expand 8 common setup &amp; runtime questions</strong></summary>

1. **`HUB_UNAVAILABLE` error on dispatch**
   Check `hub_diagnostics` in `dsh_worker_config({})` or `dsh_worker_probe`. This happens when no DSH Desktop / Web Hub is reachable and `hub_auto_start` is `false` (or the target `hub_profile` does not have `dsh-crew-x` installed). Enable `hub_auto_start: true`, start `dsh web`, or use `worker: "agy"` / `"grok"` (which need no Hub).
2. **Version mismatch (DSH `0.2.x` / unsupported Node / React)**
   `v0.8.0` supports DSH `0.3.0-rc.3 ~ 0.4.x` (`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`), Node.js `^24.22.3 || >=26.13.1` (Node `< 24.22.3`, `25.x`, and `26.0–26.13.0` are unsupported), and React `^19.3.1`. If you need to stay on DSH `0.2.x`, pin `dsh-crew-x@0.5.0`.
3. **Do not enable alongside `@zseven-w/dsh-crew`**
   Both packages expose the same MCP tool names (`dsh_swarm_worker`, etc.) and will collide inside the host. Disable or uninstall the upstream plugin before enabling `dsh-crew-x`.
4. **Using extra DSH provider plugins in Managed Headless Web Hub**
   Any provider plugin installed in your `web` profile is discovered automatically in **Settings → DSH Crew X**. Install it into the `web` profile once (`dsh plugin --profile web add <provider-plugin>`), then bind it to `flash`/`pro` or a `custom_tiers` row and click **Probe** to verify tool calling.
5. **Windows `Win32 5` ACL denial → automatic Git Worktree fallback**
   Pass `permission: "auto"` (exclusive writes default to `"workspace-write"`, which fails closed on ACL denial; `"auto"` is recommended for Windows write workflows). When `SetNamedSecurityInfoW` fails, the result includes `isolation: "git-worktree"`, `worktree_path` under `%TEMP%\dsh-crew-worktrees\<id>`, and `degraded_from`.
6. **Always update host integrations after upgrading**
   After upgrading `dsh-crew-x`, open `dsh web` → **Settings → DSH Crew X → Integrations → Update** (or run `node src/install/cli.mjs all` from a repo checkout) so old agent files and playbooks are refreshed.
7. **Summary offload vs full inline return — where are offloaded reports stored?**
   Pick whichever fits your workflow: outputs exceeding any positive `inline_max_chars` (default `50000`, or `0` to force offload) are saved under `<cwd>/.dsh-reports/` (auto-added to `.gitignore` in Git repos except on `read-only` tasks, falling back to `~/.config/dsh-crew/reports/<workspace-slug>/` if needed) and return a summary + 1-based `report_index` line ranges. When you need the complete output immediately without reading a file again, pass `full_reply: true` (returns the body inline; the Hub may still write the report file) or `inline_max_chars: -1` (keeps the body inline and skips disk write for `done` jobs; non-`done` jobs still write a diagnostic report).
8. **Long-running unattended tasks aborting early**
   For that dispatch, set `timeout_seconds: 7200`, `stall_timeout_sec: 0` (or a large window), and leave `max_steps: null` / `max_output_tokens: null`.

   For unattended read-only audits, `on_approval: "deny"` automatically rejects escalations. Five consecutive denials stop the job with `approval_denied_loop`. Each request counts, even within one `run_code` call. A step without denials resets the streak. No fixed step cap is required.

   Direct Hub clients can set `max_approval_denials` per job, batch item or persistent turn (`0` disables the breaker). MCP and global settings use the default. If you set `max_steps`, the Hub asks the worker to finish on its last allowed step. A complete system prompt can suppress the hint. Exceeding the cap still stops the job with `budget_exceeded` and may leave only partial output.

</details>

---

## Reference

### 7 MCP Tools

| Tool | Purpose | Key Arguments |
|---|---|---|
| `dsh_swarm_worker` | Unified dispatch: one task or a batch, blocking or async | `task` \| `tasks[]`, `wait`, `tier`, `effort`, `worker`, `cwd`, `workspace_id`, `timeout_seconds`, `allow_concurrent_cwd`, `permission`, `preset`, `inline_limit`, `inline_max_chars`, `full_reply`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `persistent`, `session_id` |
| `dsh_worker_status` | Live Hub / CLI jobs & self-healing CWD locks | *(none)* |
| `dsh_worker_result` | Instantaneous read of a settled job with `report_index` — never waits or polls | `job_id`, `inline_limit`, `inline_max_chars`, `full_reply` |
| `dsh_worker_cancel` | Soft-cancel + bounded 5s dispose + release CWD lock | `job_id` |
| `dsh_worker_config` | Inspect defaults (compact `available_providers_summary` by default) & read-only `custom_tiers`, or override session settings | `enabled`, `mode`, `default_tier`, `default_effort`, `default_timeout_seconds`, `tier_policy`, `escalate_on_failure`, `origin_depth_limit`, `preset_flash`, `preset_pro`, `preset_readonly`, `report_dir`, `flash_provider`, `flash_model`, `pro_provider`, `pro_model`, `persistent_sessions`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `include_providers`, `reset` |
| `dsh_worker_probe` | Zero-side-effect tool-call connectivity probe (omits `sessionId` first for WorkBuddy, retries once with unique `sessionId` for `opencode-go`) | `tier`, `provider`, `model` |
| `dsh_session_close` | Explicitly destroy a persistent session (tombstone) | `session_id` |

`dsh_swarm_worker` is one tool with orthogonal axes rather than several overlapping ones:

| Axis | Values | Behaviour |
|---|---|---|
| `task` / `tasks[]` | one string / one array | Mutually exclusive. Batch items may override the shared dispatch defaults. |
| `wait` | `false` (default) / `true` | `false` returns `{ ok, jobs, job_ids }` plus `watch_cmd` for Hub jobs (pure external CLI jobs omit `watch_cmd`); `true` waits in ≤60 s slices and returns results. |
| `tier` | `flash` / `pro` / `<custom_id>` | Validated fail-closed at Phase 0 (`INVALID_TIER`). Custom tiers require explicit opt-in; direct `provider`/`model` overrides on `dsh_swarm_worker` are rejected; `tier_policy` clamps `flash-only` / `pro-only`; `escalate_on_failure` applies only to single blocking `flash` runs. |
| `persistent` / `session_id` | single task only | Reusable DSH Hub session across turns (any MCP host). Always blocking; concurrent turns on the same `session_id` fail with `SESSION_BUSY` (run parallel persistent sessions via parallel subagents with distinct `session_id`s on serial MCP hosts). Refused when disabled (`PERSISTENT_SESSIONS_DISABLED`), on `tasks[]` (`PERSISTENT_BATCH_UNSUPPORTED`), with explicit `wait: false` (`PERSISTENT_ASYNC_UNSUPPORTED`), with external CLIs (`PERSISTENT_CLI_UNSUPPORTED`), or without a reachable Hub (`PERSISTENT_STANDALONE_UNSUPPORTED`). |
| `workspace_id` | optional non-blank string | DSH 0.4 Workspace v3 selector when multiple workspaces share the same `cwd` (keeps `cwd` validation intact; warns and falls back to `resolveByPath(cwd)` if lookup or attach fails). |

### Zero-Polling Watcher (`scripts/dsh-watch.mjs`)

```bash
node scripts/dsh-watch.mjs --job <id1[,id2...]> [--mode all|any] [--coalesce <sec>] [--deadline <sec>] [--poll <sec>] [--hub-url <url>]
```

Event-driven: consumes the hub's multi-job long-poll `GET /jobs/wait` in ≤60 s slices and wakes on settlement, falling back to per-job polling only against a hub too old to serve that route. Nothing is printed while watching; on exit, one single-line JSON with complete job ids, `settled` details (`summary`, `report_path`, `report_index`), the still-`run` list and a ready-to-run `next_watch_cmd`. Under large-batch output line budgets, the watcher degrades gracefully from full `settled` objects to lean entries (omitting `summary`/`report_index`/`err`) and then to `done`/`fail` ID buckets — call `dsh_worker_result` for any job whose full details were elided.

`--hub-url <url>` pins the watch to one loopback hub base URL. The returned `watch_cmd` / `next_watch_cmd` already carry it when the dispatch was routed to a non-default hub, so a re-arm never drifts to another instance.

`--deadline 0` (the default) means no wall-clock deadline — a stuck worker is the hub's `stall_timeout_sec` business. A positive `--deadline` bounds the wait and exits `2` with a snapshot plus `next_watch_cmd`, so a timeout is a re-arm rather than a lost round.

Exit codes: `0` settled · `1` bad arguments, unreachable Hub, or all requested job IDs missing · `2` deadline reached.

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
  "preset_readonly": "",                             // Optional preset override for permission="read-only" ("" = inherit tier preset)
  "custom_tiers": [],                                // Custom named tiers [{ id, provider, model, preset }] (explicit opt-in)
  "report_dir": "",                                  // Empty = <cwd>/.dsh-reports/
  "stall_timeout_sec": 180,                          // Silence watchdog in seconds on session/event + meaningful assistant-stream chunks (0 disables; MCP/config max 7200, internal hub clamp 86400)
  "on_approval": "abort",                            // abort | deny | wait (avoid a global deny for Windows auto writes)
  "max_steps": null,                                 // Hard step cap (null = unlimited)
  "max_output_tokens": null,                         // Hard output token cap (null = unlimited)
  "inline_max_chars": 50000,                         // >0 threshold | 0 force offload | -1 inline full body (skips disk write for done; non-done still writes report)
  "hub_target": "auto",                              // auto | desktop | web (where a dispatch looks for a hub)
  "hub_auto_start": true,                            // Allow cold-starting a managed web hub
  "hub_idle_shutdown_sec": 300,                      // Idle self-shutdown for a managed hub (0 disables)
  "hub_profile": "web",                              // dsh --profile <name> --no-open --port 0
  "hub_boot_timeout_sec": 60                         // Seconds to wait for a managed hub to boot (1–120)
}
```

#### Hub Routing (`hub_target` & the managed web hub)

| Key | Default | Behaviour |
|---|---|---|
| `hub_target` | `auto` | `auto` follows the DSH Desktop discovery record (`hub.json` / `hub_url`) first, then a managed web hub; `desktop` pins the Desktop / manual record and never auto-starts; `web` uses the managed headless Web Hub (`managed-hub.json` / on-demand cold start) or `DSHPLUGIN_CREW_HUB` only — never routes to a Desktop hub (`hub.json`) or `hub_url`. |
| `hub_auto_start` | `true` | Permission bit: may a dispatch cold-start a managed `dsh --profile <profile> --no-open --port 0`? While `false`, only an already-running hub is used, and dispatches fail closed with `HUB_UNAVAILABLE` when no hub is reachable. |
| `hub_idle_shutdown_sec` | `300` | Idle seconds before an auto-started managed hub exits, counted only while it has no active waiters, no running jobs, no in-flight HTTP requests and no active persistent sessions. `0` disables idle shutdown. |
| `hub_profile` | `web` | DSH profile passed to `dsh --profile <name> --no-open --port 0`. 1..64 chars matching `^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$` and must not contain `..`. |
| `hub_boot_timeout_sec` | `60` | Seconds to wait for a managed hub to become ready before failing with `HUB_UNAVAILABLE` (with `hub_diagnostics`). |

- **At most one managed hub per machine**: `hub-boot.lock` serialises concurrent cold-starts and `managed-hub.json` records the live `{ pid, url, profile, startedAt }`.
- **Pinned routes**: once resolved, a job and its persistent-session follow-up turns stay on that hub URL.
- **Draining guard**: a hub that has begun shutting down answers `503` with `code: "HUB_SHUTTING_DOWN"`; the client retries and re-resolves once the hub exits.
- **Read-only means read-only**: `dsh_worker_status` / `dsh_worker_result` / `dsh_worker_config` / `dsh_worker_probe` always resolve with `allowAutoStart: false`. `dsh_worker_config({})` folds `available_providers` into compact `available_providers_summary` (≤16 IDs + count) while still validating `/providers` silently for `providers_warning`; pass `include_providers: true` to expand the full model list (not persisted in session overrides). Combined static context for the 7 MCP schemas (`7,403` chars) + `templates/playbook.core.md` (`6,793` chars) is **14,196 chars** (~3.5k tokens).

#### Environment Variables

- `DSH_CREW_MAX_PERMISSION` — Non-escalating permission ceiling (`read-only` | `workspace-write` | `auto` | `full-access`). Export in the MCP host / shell environment (never in `.env`, as DSH rejects `DSH_*` keys in `.env`).
- `DSHPLUGIN_CREW_HUB` — Override `hub.json` / `hub_url` discovery with a fixed loopback Hub URL (and the only explicit URL honored by `hub_target: "web"`).
- `DSH_CREW_ORIGIN_CHAIN` / `DSH_CREW_DEPTH` — Cross-process dispatch cycle guard & recursion depth tracking (`DSH_CREW_ORIGIN_CHAIN` is authoritative for loop detection and depth capped by session `origin_depth_limit`, default `3`; `DSH_CREW_DEPTH` is emitted for observability only).

#### Local Verification Gates

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full contributor guide and local verification gates.

</details>

---

## Credits & License

Licensed under the **[MIT License](LICENSE)**.

- **Upstream Protocol & Foundation:** Copyright (c) 2026 [ZSeven-W/dsh-crew](https://github.com/ZSeven-W/dsh-crew) (`0.1.0-rc.15`) — full credit for designing the clean `Host ↔ MCP ↔ DSH Hub` three-surface protocol.
- **Hard Fork & Production Hardening:** Copyright (c) 2026 [xiaobaijiadepugongyingpai-coder](https://github.com/xiaobaijiadepugongyingpai-coder).
