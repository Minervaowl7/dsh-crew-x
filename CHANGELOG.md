# Changelog

All notable changes to **`dsh-crew-x`** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [0.6.2] - 2026-12-19

> **Storefront, Static-Scan & CI Maintenance Release:** eliminates the false-positive `dynamic-code` static-scan alert in `dshmarket`, fixes the `windows-latest` CI test isolation failure, and refreshes documentation, visual assets, and community health files. Drop-in patch on top of `v0.6.1` with zero runtime behavior changes.

### Fixed

- **Removed unused `ajv` compiler from `lib/server.mjs`** (`scripts/build-mcp.mjs`, `scripts/smoke-bundle.mjs`): `@modelcontextprotocol/sdk`'s `Server` constructor pulled in `ajv` (`new Function(...)`) solely for `elicitInput()`, which `dsh-crew-x` never calls (all tool schemas are validated with `zod`). Replaced `validation/ajv-provider.js` via an esbuild plugin with a fail-closed stub and added a `smoke:mcp` regression assertion checking zero `eval(` / `new Function(` / `vm` occurrences, eliminating the `dsh-trust-check` `dynamic-code` alert and shrinking the bundled MCP server.
- **Windows CI test isolation for `findUsableBash()`** (`src/win-spawn.mjs`, `tests/win-spawn.test.mjs`, `tests/multimodal-win.test.mjs`): respect explicit empty `SystemDrive: ''` in isolated tests so `windows-latest` runners with preinstalled `C:\msys64\usr\bin\bash.exe` no longer leak into mocked bash-free environments.

### Changed

- **Documentation, `dshmarket` catalog metadata & community health**: overhauled bilingual `README.md` / `README.zh.md` for 30-second onboarding and `dshmarket` `PluginIntro` auto-digest compatibility, clarified selectable report return modes (summary + `report_index` offload vs full inline return) and concrete read/write + Git-worktree parallel workflows, added diplomatic wording for DSH-registered built-in and provider-plugin models, added `Is It For You?`, 3-way comparison, and 8-item FAQ sections, fixed stale counts (`4 host playbooks`, `578 unit tests`, `50,000` default `inline_max_chars` in offload SVGs), added 3:2 showcase cards excluded from the npm tarball (`!docs/assets/market-*.png`), removed 6 unreferenced legacy SVGs, and added 8 community health files (`CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, Issue/PR templates).
- **Playbook guidance for event-driven `dsh-watch.mjs`** (`templates/playbook.core.md`, 4 synced host playbooks): added guidance advising agents to omit host notification timeouts (e.g., `NotificationTimeoutSeconds` in Antigravity) when running `dsh-watch.mjs` in the background, since `dsh-watch.mjs` is event-driven and the Hub's `stall_timeout_sec` already guards stalls.

---

## [0.6.1] - 2026-12-18

> **🛡️ Security & Runtime Stability Hardening Release (Issues #2, #3, #4):** `v0.6.1` is a drop-in patch on top of `v0.6.0` (DSH `0.3.0-rc.3+`) that closes Hub HTTP security boundaries, prevents managed `web` Hub orphan leaks & token exposure, and fixes runtime concurrency and CLI output bugs.

### 🔒 Hub HTTP Security & Input Validation (Issue #3)

- **Tightened `auth: 'anonymous'` surface** (`src/hub/routes.mjs`, `src/client/index.tsx`): removed blanket `auth: 'anonymous'` from all 13 Hub routes. Only the 5 routes required by external MCP clients and `scripts/dsh-watch.mjs` (`/ping`, `/jobs*`, `/sessions*`, `/providers`, `/worker-probe`) remain anonymous; the 8 Web Settings admin routes (`/provider-test`, `/config`, `/install/status`, `/install`, `/proc-alive`, `/proc-kill`, `/vision-models`, `/presets`) are returned to DSH `0.3.x` default host authentication (`auth: 'required'`). All 5 panel `fetch` calls in `src/client/index.tsx` now pass `credentials: 'same-origin'`.
- **Closed `/jobs/:id/cancel` simple-request CSRF & cross-origin access** (`src/hub/routes.mjs`, `src/hub/http-helpers.mjs`): `POST /jobs/:id/cancel` now unconditionally enforces `requireJsonContentType` (no empty-body bypass), and `isLoopbackRequest()` validates `Origin` whenever present (allowing only valid `http:`/`https:` loopback origins and rejecting `"null"`, malformed, or non-loopback origins with `403`).
- **Config validation, atomic writes & HTTP 400 boundaries** (`src/config-store.mjs`, `src/hub/http-helpers.mjs`, `src/hub/routes.mjs`): `writeGlobalConfig()` validates scalar types, enums, numeric bounds, and `hub_profile` characters (throwing `ConfigValidationError` with `code: 'INVALID_CONFIG'` → HTTP `400`), and writes atomically via same-directory temp file + `renameSync` (with Windows lock-backoff and `finally` cleanup). Added `decodePathSegment()` (`URIError` → `400`) and `readJsonObjectBody()` (rejecting `null`/array/non-plain-object bodies → `400`).
- **Eliminated unbounded ESM query-string cache growth** (`src/hub/routes.mjs`): `/install/status` and `/install` now key dynamic `install.mjs` imports on file `mtimeMs` instead of `?t=${Date.now()}`.

### 🧯 Managed Web Hub Leak Prevention, Redaction & Probe Diagnostics (Issue #2)

- **Log tail secret redaction** (`src/hub-launcher.mjs`): added exported `redactLogText()` invoked inside `readLogTail()`, masking `?token=` / `access_token` / `api_key` / `key` / `secret` / `auth` query params and `Authorization: Bearer ...` headers across all error paths including lock timeouts.
- **Zero-orphan cold-start cleanup & dual fast-fail** (`src/hub-launcher.mjs`, `src/plugin-env.mjs`): added `handedOff` tracking and `terminateChild` cleanup in `finally` (Windows `taskkill /PID <pid> /T /F`, POSIX process-group kill — never signaling `process.pid`). Cold-starts now run a gentle static `package.json` precheck on the target profile and a dynamic `404` early-stop probe on `/_dsh/dsh-crew/ping`, failing fast in seconds with zero orphan `dsh` processes when the target profile does not have `dsh-crew-x` installed.
- **Preserved `401`/`403`/`404` probe diagnostics** (`src/hub-client.mjs`, `src/server.mjs`, `src/mcp/swarm-dispatch.mjs`): `pingOnce()` safely parses non-JSON responses while preserving HTTP status codes; `createHubClient` tracks redacted `lastProbeDiagnostics` (`getLastProbeDiagnostics()`) and surfaces `hub_diagnostics` in `dsh_worker_config`, `dsh_worker_probe`, and `HUB_UNAVAILABLE` payloads when unreachable.

### ⚙️ Runtime Concurrency, Persistent Sessions & CLI Worker Fixes (Issue #4)

- **Pure-Hub batch `wait: true` body hydration** (`src/mcp/swarm-dispatch.mjs`): settled tasks in the `allHub` `wait: true` batch branch missing `result` now concurrently fetch `waitClient.get(id, 0)` (preserving `attachOrigin`) before `finalizeWorkerResult()`.
- **Persistent session `SESSION_BUSY` race & handle leak fix** (`src/hub/persistent-runner.mjs`, `src/hub/persistent-sessions.mjs`): `spawnPersistentTurn()` synchronously reserves `rec.status = 'running'` before any `await` (with safe rollback that never overwrites `'closed'`); `runPersistentAttempt()` disposes newly opened handles immediately if the session closed or lost turn ownership mid-open. `resolvePersistedSessionPreset()` now stops on the latest `agent-preset/selected` event even when its payload is empty.
- **Conservative `runOnce` lock retention & per-dispatch Hub binding** (`src/mcp/swarm-dispatch.mjs`): `runOnce` only releases the `cwd` lock on confirmed `404` (`isHubJobNotFound`), retaining the lock on transient 5xx/timeout/network errors; all dispatch paths now bind the exact `hubInfo` returned by `runWithDrainingRetry` instead of reading shared mutable `activeHub`.
- **CLI worker output integrity & default-value cleanup** (`src/cli-workers.mjs`, `src/client/hooks/useCrewConfig.ts`, 4-host `dsh-config` docs): set UTF-8 encoding on `stdout`/`stderr` (preventing split multi-byte UTF-8 corruption), switched settlement to `close` with final buffer flush (preserving trailing NDJSON without `\n`), and changed `job._text ?? job._msgText` to `job._text || job._msgText` so Grok fallback text is not swallowed by `""`. Updated remaining `v0.6.0` default references (`hubBootSaved` `25` → `60`, 4-host `dsh-config` docs `20000` → `50000` and `25` → `60`).

---

## [0.6.0] - 2026-12-16

> **⚠️ Breaking Update (No Backwards Compatibility):** `v0.6.0` is a breaking release that is **no longer backwards-compatible** with DSH `0.1.x`–`0.2.x`, Standalone execution mode, or `ds-flash` / `ds-pro` forwarding agents. Users who need to stay on DSH `0.2.x` should pin `dsh-crew-x@0.5.0`.

### ⚠️ DSH Host Compatibility — DSH 0.3.x, React 19.3, Node 24.22.3+

- **DSH 0.3.x support**: `engines.dsh` is now `>=0.3.0-rc.3 <0.4.0-0` (the `0.1.x`–`0.2.x` line is no longer supported). Tested against the DSH `0.3.0-rc.3` host boundary.
- **React 19.3**: `react` / `react-dom` `peerDependencies` and `devDependencies` upgraded to `^19.3.1`, with `@types/react` at `~19.3`. `src/client/components/DispatchCard.tsx` switches its ref props from the deprecated `MutableRefObject` alias to React 19's `RefObject<T>`; the client stays strict-TS with zero `any`.
- **Node engine floor**: `engines.node` tightened to `^24.22.3 || >=26.13.1`; CI and release workflows (`node-version: '24.22.3'`) match it.

### 🧩 Hub 0.3 Boundary Fixes

- **`auth: 'anonymous'` + `/ping` loopback guard** (`src/hub/routes.mjs`): every mounted hub route (all 13) now registers `auth: 'anonymous'`, matching the 0.3 `dsh-host-webserver` route-spec contract. `/ping` enforces a loopback-only guard on both `remoteAddress` and the `Host` authority (WHATWG `URL` parsing, IPv6 `[::1]` accepted, userinfo/path/query smuggling rejected), so a non-loopback caller gets `403 { ok: false, error: 'loopback only' }`.
- **`snapshotEvents()` helper** (`src/hub/persistent-sessions.mjs`, `src/hub/persistent-runner.mjs`): DSH 0.3 sessions expose `snapshotEvents()` instead of a public `.events` field; preset resolution and settled-turn counting now read through the helper (falling back to `.events` when no accessor exists).
- **Vision adapter 0.3 contract** (`src/vision-route.mjs`): the `deepseek-vision` adapter implements `prepareCall(provider, model, signal)`, `imageRequestPricing()` and `imageRequestTarget()`, so 0.3 LLM host calls resolve the model and stream while stripping image blocks to the delegate provider.
- **Managed hub URL normalization** (`src/hub-launcher.mjs`): `dsh web` prints its listen URL as `http://127.0.0.1:<port>/?token=...`; `extractHubUrlFromStdout` and `defaultPingUrl` now normalize through `normalizeLoopbackHubUrl`, so the token is never persisted to `managed-hub.json` nor sent on a ping request.
- **Model selection migration off `agent/request`** (`src/hub/one-shot-runner.mjs`): model routing now calls `agent.model.select()` before `followup()`. The `agent/request` hook no longer rewrites `provider`/`model`/`reasoningEffort` (DSH `dsh-agent-loop` 0.2.2+ fixes the request from `agent.model.current()` in the pre-step and rejects a hook that changes it); only the prompt-side `system-prompt/assemble` variables are rewritten.

### 🪦 Standalone Execution Retired (v0.6.0 Breaking Change)

- **Standalone DSH dispatch is gone**: removed `worker.cordis.yml`, the standalone `startJob` runtime, the 20 `@deepseek-ai/*` `devDependencies`, and the `dshHostRuntime` field from `package.json`; `pnpm-workspace.yaml` drops the `@deepseek-ai/dsh-subprocess-local` build allow. `src/jobs.mjs` is now a pure local CLI job registry. The bundled `lib/server.mjs` references no `@deepseek-ai/*` specifier at all.
- **Execution mode is `auto | hub` only**: `ExecutionMode` (client types and the `dsh_worker_config` schema) drops `'standalone'`, the settings `RuntimeHubCard` exposes only `auto` / `hub`, and legacy `mode: "standalone"` in `config.json` is normalized to `auto` on read and write. External CLI workers (`worker: "agy"` / `"grok"`) still need no Hub.
- **Managed Headless Web Hub fails closed**: `mode: "auto"` no longer degrades to standalone. When no DSH Hub is reachable and `hub_auto_start` is off, DSH model-route dispatches fail closed with `HUB_UNAVAILABLE` (persistent dispatches report `PERSISTENT_STANDALONE_UNSUPPORTED` when the Hub is unreachable). Host config docs, playbooks, `.env.example`, `README.md`, and `README.zh.md` were updated accordingly.

### 🧹 Direct-MCP Dispatch & Updated Factory Defaults

- **Updated `GLOBAL_CONFIG_DEFAULTS`** (`src/config-store.mjs`): `default_effort` defaults to `'high'` (was `'max'`), `inline_max_chars` to `50000` (was `20000`), `hub_boot_timeout_sec` to `60` (was `25`), `vision_provider` to `'off'` (was `'claude-code'`), `vision_model` to `''` (was `'haiku'`), and `imagegen_provider` to `'off'` (was `'codex'`), with matching fallbacks across `src/server.mjs`, `src/result-offload.mjs`, `src/hub/one-shot-runner.mjs`, `src/hub-client.mjs`, `src/hub-launcher.mjs`, `src/multimodal.mjs`, and `src/client/components/MultimodalCard.tsx`.
- **Retired `ds-flash` / `ds-pro` forwarding agents**: removed `templates/agent.core.md` and the 8 generated forwarding agent files across Claude Code, Antigravity, Codex, and Grok. `scripts/sync-host-docs.mjs` now generates and `--check`s only the 4 host playbooks (`templates/playbook.core.md` + `templates/hosts.json`), which document direct MCP calling for both main agents and subagents and require calling `dsh_worker_cancel` on unsettled `job_id`s before abandoning, re-dispatching, or deleting a worktree.
- **Installer cleanup & status detection** (`src/install/*.mjs`): installers no longer write `ds-flash` / `ds-pro` agent files, detect installed state via MCP config / Playbook, and automatically back up and remove legacy `ds-flash` / `ds-pro` files on both reinstall and uninstall across all 4 hosts.

### 🔄 Upgrade & Usage Notes

- **Existing users**: Upgrade DSH to `0.3.0-rc.3+`, update `dsh-crew-x`, and re-run `node src/install/cli.mjs all` (or the Settings panel's Update action) to auto-backup & remove legacy `ds-flash` / `ds-pro` files and sync the 4-host direct-MCP playbooks (`mode: "standalone"` in `config.json` is auto-normalized to `"auto"`). If staying on DSH `0.2.x`, pin `dsh-crew-x@0.5.0`.
- **New users**: Install via `dsh plugin --profile web add dsh-crew-x` and connect your hosts with `node src/install/cli.mjs all` (requires Node `^24.22.3 || >=26.13.1` and DSH `>=0.3.0-rc.3 <0.4.0-0`).
- **Unattended long-running tasks**: When dispatching deliberately long-running unattended tasks to DSH, relax all limit parameters (`default_timeout_seconds` / `timeout_seconds`, `stall_timeout_sec`, `max_steps`, `max_output_tokens`) so legitimate work is not aborted early.

---

## [0.5.0] - 2026-12-14

### ⚠️ DSH Host Compatibility

- **Highest verified DSH host version**: `v0.2.2-rc.5` (`engines.dsh` tightened from `>=0.1.0-rc.6 <1.0.0-0` to `>=0.1.0-rc.6 <0.3.0-0` across the `0.1.x`–`0.2.x` line).
- **DSH `v0.3.0-rc.2` (2026-12-14) not yet supported**: The `0.3.0` release line introduces React 19 and upstream Cordis/harness changes not yet adapted in `dsh-crew-x@0.5.0`.

### 🧩 Custom Tiers (`custom_tiers`) — Explicit Opt-In Named Model Routes

- **Core validation, allow-list & preset resolution** (`src/tier-binding.mjs`, `src/config-store.mjs`, `src/permission-policy.mjs`, `src/types.d.ts`): added `CustomTierConfig` (`{ id, provider, model, preset }`, max `64` entries, `1..128` char IDs forbidding whitespace and control characters, rejecting reserved `flash`/`pro` and duplicate IDs case-insensitively). `writeGlobalConfig` strictly validates via `validateCustomTiers` (`ConfigValidationError`, `code: 'INVALID_CONFIG'`), while `readGlobalConfig` leniently skips invalid/duplicate entries via `normalizeCustomTiers`. Added `findCustomTier`, `isKnownTier`, `listKnownTiers`, and `describeCustomTiers` (`explicit_opt_in: true`), merged exact `(provider, model)` pairs into `configuredBindings` / `isBindingAllowed` (Issue #1 strict pair allow-list, no cross-slot mixing), and updated `resolveEffectivePreset` precedence (`explicit preset > preset_flash/preset_pro > custom_tiers[].preset > 'default'`).
- **Hub defense-in-depth & standalone validation** (`src/hub/routes.mjs`, `src/hub/one-shot-runner.mjs`, `src/hub/persistent-runner.mjs`, `src/jobs.mjs`): validates `tier` and `isBindingAllowed` across Hub `/jobs`, `/jobs/batch`, `/persistent-sessions`, `/worker-probe`, and standalone `startJob`, rejecting unknown/revoked tiers, partial `provider`/`model` half-overrides, and unconfigured route mixes fail-closed before locks or execution.
- **MCP Phase 0 gate, read-only exposure & zero-restart hot reload** (`src/mcp/swarm-dispatch.mjs`, `src/server.mjs`): enforces Phase 0 `INVALID_TIER` fail-closed rejection on `dsh_swarm_worker` (`task` and `tasks[]`) and `dsh_worker_probe` before any `cwd` lock or Hub cold-start; exposes read-only `custom_tiers` (`explicit_opt_in: true`) and `custom_tiers_note` from `dsh_worker_config` while stripping any session-side `custom_tiers` overrides; re-reads `config.json` on each dispatch for zero-restart hot reload.
- **Settings UI & 4-host docs sync** (`src/client/components/CustomTiersSection.tsx`, `src/client/tier-binding-view.ts`, `templates/playbook.core.md`, `README.md`, `README.zh.md`): added bilingual `CustomTiersSection` CRUD management with inline validation, per-row route probing, and synced all 12 host docs via `scripts/sync-host-docs.mjs`.

### 🏗️ v0.4.1 Engineering Guardrails — Modular Refactor, Strict Typing & CI Gates

- **Modular backend & frontend decomposition**: extracted `src/mcp/swarm-dispatch.mjs` and `src/mcp/hub-router.mjs` from `src/server.mjs`; decomposed `src/hub/index.mjs` into `src/hub/routes.mjs`, `src/hub/one-shot-runner.mjs`, `src/hub/persistent-runner.mjs`, `src/hub/watchdogs.mjs`, and `src/hub/http-helpers.mjs`; extracted `src/config-store.mjs` (with UTF-8 BOM tolerance), split per-host installers (`src/install/{agy,claude,codex,grok,shared}.mjs`), and decomposed `src/client/` into focused strict-TS components and `useCrewConfig` hook with merged `RuntimeHubCard` (`hubUrl` reporting).
- **Static typechecking, SSOT host docs & cross-OS CI**: enabled strict `tsconfig.client.json` and backend `tsconfig.check.json` (`// @ts-check` + `src/types.d.ts`), introduced `scripts/sync-host-docs.mjs` + `templates/` SSOT generation for all 12 host docs, and wired cross-OS CI/release verification gates (`.github/workflows/ci.yml`, `.github/workflows/release.yml`).

---

## [0.4.0] - 2026-12-09

### 🌐 Managed Headless Web Hub & Orthogonal Routing

- **Five routing settings in `GLOBAL_CONFIG_DEFAULTS`**: `hub_target` (`"auto" | "desktop" | "web"`), `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile` and `hub_boot_timeout_sec` are read from `~/.config/dsh-crew/config.json` and overridable per session through `dsh_worker_config`. `hub_target` names the KIND of hub wanted — `auto` follows the DSH Desktop discovery record first and then a managed web hub, `desktop` pins the Desktop / manual record and never auto-starts anything, `web` uses a managed or manual web hub only.
- **Global singleton fence + on-disk leases**: a managed hub is created at most once per machine. A `hub-boot.lock` boot lease serialises concurrent cold-starts (a loser waits on the winner instead of racing it into a second `dsh web`), and `managed-hub.json` records the live `{ pid, url, profile, started_at }` so any later caller — including another MCP server process — discovers the running hub instead of spawning a rival.
- **Deterministic idle shutdown**: an auto-started managed hub shuts itself down after `hub_idle_shutdown_sec` idle seconds (default `300`, `0` disables), counted only while `activeWaiters`, `runningJobs` and `activePersistentSessions` are all empty. A hub is therefore never reaped mid-dispatch, mid-long-poll, or while a persistent session still holds context.
- **`503 HUB_SHUTTING_DOWN` draining guard**: a hub that has begun shutting down answers `503` with `code: "HUB_SHUTTING_DOWN"` instead of dropping connections. The client recognises that code (`isHubShuttingDownError`) and retries through `withDrainingRetry`, re-resolving the route after the hub exits, so a draining hub is a re-arm rather than a lost round.
- **Per-job / per-session URL pinning**: once a dispatch resolves a hub, the job and its follow-up turns are pinned to that hub's URL. Re-resolution is deliberately skipped for a pinned session — a persistent session can never migrate between hubs mid-life, and a jump to a hub that never heard of the session would fail with `unknown session`.
- **Read-only zero-auto-start guarantee**: `hub_target` / `hub_profile` / `hub_boot_timeout_sec` only describe where a hub is looked for. Every read-only tool (`dsh_worker_status`, `dsh_worker_result`, `dsh_worker_config`, `dsh_worker_probe`) resolves with `allowAutoStart: false`, so inspecting configuration can never boot a `dsh web` process. Only the dispatch path may cold-start one, and only while `hub_auto_start` is `true`.
- **`dsh-watch.mjs --hub-url`**: the watcher accepts `--hub-url <url>` to pin a follow-up watch to the hub that owns the job (loopback-validated). `watch_cmd` and `next_watch_cmd` carry the flag automatically when the dispatch was routed to a non-default hub, so a re-arm never drifts to another instance.

### 🪟 Windows `auto` Permission ACL + `approval/asked` Fallback Fix

- **`approval/asked` no longer aborts the ACL degradation** (`src/hub/index.mjs`): previously, on Windows with `permission: "auto"`, a tool failing with `SetNamedSecurityInfoW failed (Win32 5)` recorded the ACL failure but the model's very next move — an `approval/asked` escalation to `danger-full-access` — hit the `on_approval: "abort"` fast path, settled the job as `approval_required` and set `_aborting`. `runAttempt` / `runPersistentAttempt` then saw `job.settled || job._aborting` and returned `{ aclFailed: false }`, so `createTempWorktree` degradation never ran and the task died for good. One narrow exception now applies: when the attempt may still degrade AND an ACL failure is on record, an `approval/asked` cancels only THIS attempt (`_aclDegrading`) so the runner can move the work onto a temporary git worktree. Every other shape keeps the exact fail-closed `approval_required` behaviour, including the second attempt after a degrade (no retry loop).

### ⚙️ Settings UI — Managed Headless Web Hub & Routing

- **New runtime configuration card** (`src/client/index.tsx`): a bilingual (zh / en) "Headless Web Hub & Routing" / "无头 Web Hub 托管与路由" card under the runtime group exposes all five settings — `hub_target` as a select with the three behaviours spelled out, `hub_auto_start` as a checkbox (checked unless explicitly `false`, matching the `true` default), `hub_idle_shutdown_sec` as a numeric field validated to `0..86400` with an explicit "0 disables idle shutdown" hint, `hub_profile` as a non-empty trimmed text field, and `hub_boot_timeout_sec` validated to `1..120`. Each numeric / text draft is validated on blur or Enter with an inline error, Escape reverts, and every save goes through `applyPatch` / `field` so the existing `configSaveChainRef` serialisation (save/probe race protection) is preserved.

---

## [0.3.1] - 2026-12-06

### 🪟 Windows Compatibility & Spawn Safety

- **CVE-2024-27980-safe `.cmd`/`.bat` & `PATHEXT` spawn unwrapping**: Added `src/win-spawn.mjs` (`resolveExecutable` with `PATHEXT` order + directory-hit skipping, `unwrapCmdShim` for npm/pnpm `.cmd` shims, `prepareSpawnSpec` routing hand-written `.cmd`/`.bat` files via `cmd.exe /d /s /c` with `windowsVerbatimArguments: true` and caret-escaped arguments without `shell: true`, and `findUsableBash` excluding WSL `System32`/`SysWOW64` placeholders).
- **Standalone runtime launch resolution**: `resolveRuntimeLaunch` in `src/jobs.mjs` resolves `dsh-jsonrpc-agent` directly to its JS entry or unwrapped `.cmd`/`.CMD` shim on Windows.
- **CLI & multimodal cross-platform execution**: `src/cli-workers.mjs` and `src/multimodal.mjs` now dispatch through `prepareSpawnSpec` with `windowsHide: true`. Custom CLI providers in `src/multimodal.mjs` support shell-free `argv[]` templates, fall back to `powershell.exe -NoProfile -NonInteractive -Command` with single-quote escaping when no POSIX bash is available on Windows, and probe executables via `resolveExecutable`.
- **Installer & UI Windows polish**: `src/install/install.mjs` skips Windows statusline installation cleanly when no usable POSIX bash is present, normalizes script paths to forward slashes when bash exists, and sets `windowsHide: true` on `claude` CLI calls; `src/client/jobs-view.ts` (`basenameOf`, `abbrevPath`) handles Windows backslashes, drive roots (`D:\`), and case-insensitive home prefixes.

### 🔒 Hub & MCP Lock / Resilience Fixes

- **Closed all 5 `cwd-lock` leak paths in `src/server.mjs`**: Unified `isHubJobNotFound` (404 / `"no such job"` releases the lock; 5xx/timeouts/socket failures preserve it) across mixed-batch spawn without a job id (`DISPATCH_NO_JOB_ID`), `allHub` batch wait reconciliation, mixed-batch wait failures (`releaseIfSettled`), `dsh_worker_result`, and `dsh_worker_cancel`.
- **IPv6 loopback `Host` validation**: Hardened `isLoopbackRequest` in `src/hub/index.mjs` using WHATWG `URL` parsing to accept `[::1]` IPv6 loopback authorities while rejecting userinfo (`evil.com@127.0.0.1`), path/query/fragment smuggling, and whitespace.
- **`settleJob` fault isolation**: Kept `settleJob` (`src/hub/job-guards.mjs`) synchronous while isolating async disposer rejections and `persistentSessions` teardown errors so `onJobSettled`, `publish()`, and `job.waiters` wakeups are never stranded.

### 📖 Four-Host Playbook & Default Guard Alignment

- **Unified 4-host playbooks & advisory dispatch strategy**: Aligned playbooks, config commands, and agent templates across Claude Code, Codex, Antigravity, and Grok with advisory dispatch guidance (choosing single vs. batch fan-out, `wait: true` vs. `wait: false` + `dsh-watch.mjs`, and tier selection).
- **Default `stall_timeout_sec` raised to `180`s**: Raised the silence watchdog default from `120`s to `180`s across `src/hub/job-guards.mjs`, `src/server.mjs`, `lib/server.mjs`, `README.md`, and `README.zh.md` to reduce false-positive stall aborts on slower reasoning models.

---

## [0.3.0] - 2026-12-04

### 🔀 Unified Dispatch Surface — one tool, orthogonal axes

- **`dsh_swarm_worker` replaces `dsh_run_worker` + `dsh_spawn_worker`**: One dispatch tool combining `task` (single) vs `tasks[]` (batch) with `wait: false|true`, giving one approval and one enqueue for a whole fan-out via the new `POST /_dsh/dsh-crew/jobs/batch` route. `wait: false` returns `{ ok, jobs, job_ids, watch_cmd }` with a ready-to-run watcher command; `wait: true` waits in bounded ≤60 s slices (`MAX_POLL_SLICE_SECONDS` preserved). This is a **breaking change**: re-run the installer so host allowlists drop the two dead rules and pick up `dsh_swarm_worker`.
- **Batch atomicity and protocol invariants**: Every item is validated and its cwd lock reserved before anything starts, so one bad item or a same-cwd double-write refuses the entire batch instead of half-dispatching it. `task`/`tasks` are mutually exclusive (`INVALID_SWARM_ARGS`); `persistent`/`session_id` are single-task, hub-only and blocking (`PERSISTENT_BATCH_UNSUPPORTED`, `PERSISTENT_ASYNC_UNSUPPORTED`). Persistent turns never auto-escalate; a batch never auto-escalates individual flash failures; a single failed blocking flash task may retry once on pro only when that route is allowed.

### ⚡ Zero-Polling Completion Pipeline

- **Hub settles and archives in one step**: `settleJob` now runs `parseWorkerSummary` + `offloadWorkerResult` at settlement (via `registry.onJobSettled`), pinning `summary`, `summary_missing`, `report_path`, `report_index`, `tail_summary` and a monotonic `settleSeq` onto the job, and wakes `job.waiters` with zero delay. The MCP layer reuses that report instead of writing a second one, and the full in-memory `result` is retained for `full_reply: true`.
- **Event-driven `/jobs/wait` multi-job long-poll**: New `GET /_dsh/dsh-crew/jobs/wait` mounts a single waker on every running job's `waiters` instead of polling, with a fixed (non-sliding) `coalesce_ms` merge window for `mode: any`, early return when everything settles, and `res.on('close')` teardown so a disconnected client leaves no waiter or timer behind.
- **`dsh-watch.mjs` never truncates an id**: The watcher consumes `/jobs/wait` in ≤60 s slices, so it wakes on settlement instead of on a cadence. Output is one single-line JSON carrying `settled` (`id`, `st`, `sr`, `s`, `summary`, `report_path`, `report_index`), the still-running `run` list in full, and `next_watch_cmd` for re-arming. `--deadline 0` (the new default) means no wall-clock deadline — a stuck worker is the hub's `stall_timeout_sec` business. A positive `--deadline` exits `2` with a snapshot plus `next_watch_cmd`, so a timeout is a re-arm, not a lost round. A hub too old to serve `/jobs/wait` answers 404 and the watcher latches the legacy per-job fallback.
- **`dsh_worker_result` is a purely instantaneous read**: the blocking wait parameter is gone entirely, removing the last entry point for manual blocking polling from the main conversation. It stays as the fallback for Standalone/CLI jobs (which have no hub route to watch), for environments without a shell to run the watcher, and for `full_reply: true` re-reads.
- **Transport hardening**: `status-shard.mjs` writes through an async debounce with atomic rename (Windows `EPERM`/`EBUSY` retry + degrade), and `hub-client.mjs` retries idempotent GETs with bounded backoff while failing `ECONNREFUSED` fast so `mode: "auto"` still falls back to standalone quickly.

### 🔐 Issue #1 — Model Allow-List as a Hard Ceiling

- **Exact `(provider, model)` allow-list**: `configuredBindings` / `isBindingAllowed` / `formatAllowedBindings` derive the only legal routes from the two configured tier bindings. `dsh_worker_probe`, `dsh_worker_config` and `dsh_swarm_worker` all refuse any pair outside that set with `MODEL_NOT_ALLOWED` before a request is sent, and the hub re-checks it as defence in depth (`403`). A host route that happens to be mounted is no longer usable just because it exists; `available_providers` describes the host, it is not permission.
- **Atomic `dsh_worker_config` validation**: binding overrides are validated on a draft copy and committed only when every affected tier still resolves to a configured pair, so a refused call leaves the previous session bindings untouched (including `reset: true` combined with new overrides).
- **UI save/probe race fixed**: `src/client/index.tsx` chains every `/config` write (`configSaveChainRef`) and `runTierProbe` awaits that chain before calling `/worker-probe`. Switching the model dropdown and immediately clicking "Test route" no longer produces a spurious `403 MODEL_NOT_ALLOWED` caused by the probe overtaking its own save; a superseded or aborted probe still discards its result via `tierProbeSeq`.

### 🧩 Installer, UI & Four-Host Docs

- **7-tool roster everywhere**: `MCP_TOOLS`, `AGY_SAFE_MCP_TOOLS` / `AGY_DISPATCH_MCP_TOOLS` (4 + 3 = 7), the settings panel copy/chips/copy buttons and `EXPECTED_TOOLS` in `smoke:pack` all agree on `dsh_swarm_worker`.
- **Automatic legacy permission migration**: Reinstalling now sweeps dead pre-v0.3.0 rules on both hosts — `mcp__plugin_dsh-crew-x_dsh-crew__dsh_run_worker` / `...__dsh_spawn_worker` in Claude Code's `settings.json`, and `mcp(dsh-crew/dsh_run_worker)` / `mcp(dsh-crew/dsh_spawn_worker)` in Antigravity's CLI settings and Desktop UI text — then writes `dsh_swarm_worker` per the selected tier. `installStatus` reports `legacyRules` / `migrationPending` so the panel can surface the migration, and the action log names each rule it removed.
- **Four-host agents and playbooks synced**: all 8 agent templates (`agents/`, `agy/agents/`, `codex/agents/`, `grok/agents/`) call `dsh_swarm_worker` with `task` + `wait: true` and drop every reference to the removed tools and to the old wait parameter. All 4 playbooks document the 7 tools, the `task`/`tasks` × `wait` axes, the `watch_cmd` → `next_watch_cmd` re-arm loop, the purely instantaneous `dsh_worker_result`, and the model allow-list boundary — describing only signatures, returned fields and physical invariants, with no hard-coded scheduling policy (no per-task timeouts, batch ceilings or mandatory serial drains).

**Upgrade note:** Existing users must run the installer once more (`node src/install/cli.mjs all`, or the panel's Update button) to migrate allowlists on all four hosts. Dispatch is refused where `dsh_swarm_worker` is not allowed.

---

## [0.2.3] - 2026-12-01

### 🎨 Landing Page & Brand Redesign

- **Mascot Hero Banner & Crew Spotlight**: Added custom widescreen illustrated hero banner (`docs/assets/hero-banner.jpg`) and original mascot emblem/comic showcase (`docs/assets/mascot-emblem.jpg`, `docs/assets/mascot-comic.jpg`) across both `README.md` and `README.zh.md`.
- **Dual-Theme v0.2.2 Diagrams**: Redesigned light/dark adaptive architecture and indexed char-offload SVGs (`architecture-{en,zh}-{light,dark}.svg`, `report-offload-{light,dark}.svg`) harmonized to the Starlight Violet + DeepSeek Cobalt + Emerald palette and updated to reflect `inline_max_chars: 20000`, `report_index`, `5 Orthogonal Guards`, and `scripts/dsh-watch.mjs`.
- **Inverted-Pyramid README Layout**: Promoted Quick Start above the fold, converted core capabilities into a scannable 2×3 grid, placed Control Plane screenshots side-by-side, and tucked reference details into collapsible sections.

---

## [0.2.2] - 2026-12-01

### 🛡️ Hub Resilience & Lifecycle Guards

- **Stall Watchdog & Approval Fast-Abort**: Added orthogonal silence-based `armStallWatchdog` (`stall_timeout_sec`, default `120`, `0` disables) alongside persistent turn wall-clock watchdogs, plus fast-abort handling on DSH `approval/asked` events (`on_approval: 'abort'` by default; `'wait'` opts into waiting), preserving `modifiedFiles`, `lastTool`, and partial `texts`.
- **Bounded Handle Cleanup & Idempotent Settlement**: Extracted `src/hub/job-guards.mjs` (`disposeHandleBounded` with 5s timeout, `dispose_timed_out` / `dispose_warning` telemetry, and `settleJob` single-settlement guard). One-shot cancellation (`WorkerRegistry.cancel`) now sends `agent.cancel({ kind: 'user' })` before bounded disposal.
- **Real `tool/result` File Tracking**: Added `extractToolResultInfo` and `recordModifiedPaths` to parse `@deepseek-ai/dsh-session` `tool/result` events (including `ToolResultBlock` `toolCallId` / `isError` and `operation: "create"` `meta.path` with empty `diffs`) and deduplicate relative vs. canonical absolute paths.
- **CWD Lock Self-Heal & Windows Process Cleanup**: Added `acquireCwdLockWithSelfHeal` (`src/cwd-lock.mjs`) with live Hub/PID holder verification and `dsh_worker_status` dead-lock cleanup; fixed `dsh_worker_status` (`src/server.mjs`) falling back to `[]` instead of `null` when the Hub is unreachable, preventing premature release of live Hub `cwd-lock` entries during transient Hub downtime. Hardened `src/proc-kill.mjs` and `src/cli-workers.mjs` for Windows `dsh-jsonrpc-agent` PowerShell shims and `taskkill /PID /T /F` fallback. Also made `POST /jobs/:id/cancel` tolerate empty-body JSON requests.

### ⚙️ 5 Orthogonal Primitives & Structured Report Indexing

- **5 Orthogonal Execution Primitives**: Exposed `stall_timeout_sec` (default `120`), `on_approval` (default `'abort'`), `max_steps` (default `null`), `max_output_tokens` (default `null`), and `inline_max_chars` (default `20000`) across `GLOBAL_CONFIG_DEFAULTS` and `dsh_run_worker` / `dsh_spawn_worker` / `dsh_worker_config` / `dsh_worker_result`, with `budget_exceeded` clean stop and unified `resolveDefaultEffort` (`INVALID_EFFORT` on bad values). Preserved `needs_input` JSON results in `.finally` settlement.
- **Character-Based Result Offloading & `report_index`**: `shouldOffloadResult` now defaults to character count (`inline_max_chars: 20000`, `0` forces offload, `-1` forces inline, backward-compatible with `inline_limit`), and `buildReportIndex` returns 1-based `start_line` / `end_line` heading ranges plus `tail_summary`.

### 🔭 Zero-Polling Watcher, Installer Convergence & Release Sync

- **Zero-Polling Watcher (`scripts/dsh-watch.mjs`)**: Added dependency-free watcher (`--job <id1[,id2...]>`, `--mode all|any`, `--deadline 900`, `--poll 4`) that stays silent while polling and exits with a single `< 150`-char JSON line (preserving full `job_id` via `noSr` degradation before truncating).
- **Installer & Naming Convergence**: Unified installer identifiers to `dsh-crew-x@dsh-crew-x` and the 8-tool `MCP_TOOLS` roster with safe same-repo legacy migration, updated Codex agent `tool_timeout_sec = 7200`, and updated client `/dsh-crew-x:config` hints.
- **Antigravity Integration**: `installAgy` now writes MCP `timeoutSeconds: 7200` by default (preserving existing valid non-zero integers on reinstall and accepting an explicit `timeoutSeconds` override); installed `dsh-playbook/SKILL.md` renders the machine-specific absolute `scripts/dsh-watch.mjs` path while keeping the portable `<repo>` placeholder in source; updated `agy/skills/dsh-playbook/SKILL.md` with multi-job `dsh-watch.mjs` syntax and Windows `node --test --test-isolation=none` notes without hardcoding scheduling rules.
- **Release Docs, Banner & Sanitization**: Updated `README.md`, `README.zh.md`, `package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `src/server.mjs` (plus rebuilt `lib/server.mjs` / `lib/client.js`), and redesigned `docs/assets/banner.svg` for `0.2.2`; sanitized machine-specific paths in `scripts/capture-ui.mjs` and expanded `.gitignore` credential/local patterns.

**Upgrade note:** Existing Antigravity users must run the integration once more (reinstall from the DSH panel or run `node src/install/cli.mjs agy`) to synchronize `timeoutSeconds: 7200` and the updated `dsh-playbook/SKILL.md`.

---

## [0.2.1] - 2026-11-27

### 📦 Marketplace Readiness & Manifest Metadata

- **DSH Plugin Market Metadata**:
  - Declared `engines.dsh` (`>=0.1.0-rc.6 <1.0.0-0`), `dsh.manifestVersion: 1`, `dsh.catalog` (bilingual summary, `workflow` category, capabilities), and `dsh-plugin` npm keyword for compatibility with `@deepseek-ai/dsh-plugin-market-index`, `dsh-plugin-shop`, and `awesome-dsh-plugin`.
  - Added 180×180 PNG storefront icon (`docs/assets/icon-180.png`, < 32 KiB) and `screenshots.json` referencing real DSH Desktop light-theme UI screenshots.
  - Bumped package, `.claude-plugin/plugin.json`, and MCP server version to `0.2.1`.

---

## [0.2.0] - 2026-11-23

Initial Hard Fork release from upstream `ZSeven-W/dsh-crew` (`0.1.0-rc.15` at commit `b00cc6d`).

### 🚀 Major Enhancements & New Features

- **Opt-In Persistent DSH Sessions (`persistent: true`)**:
  - Added 1:1 binding between forwarding subagents and DSH Hub sessions, carrying full conversation history, tool calls, and workspace context across multiple turns.
  - Added new 8th MCP tool: `dsh_session_close({ session_id })` for explicit teardown with persistent tombstone tracking.
  - Implemented background idle session reaper with configurable timeout (`persistent_session_idle_timeout_minutes`, default 30m).
  - Added turn-level watchdog with monotonic `turnEpoch` protection and dynamic budgets calculated from caller `timeout_seconds`.
  - Added active persistent sessions monitor table and per-session job grouping badges (`↻ <shortId> #<turn>`) in the DSH Web UI.

- **Dynamic Hub Port Discovery & Hot Reconnection**:
  - Implemented atomic `~/.config/dsh-crew/hub.json` file-based discovery for randomized loopback ports assigned by DSH Desktop.
  - Added CAS-governed dynamic failover and `ECONNREFUSED` auto-reconnection in `hub-client.mjs`, making DSH Desktop restarts completely seamless.

- **Visual Tier Binding & Route Probe**:
  - Added dynamic Provider/Model selector in DSH settings panel querying `ctx.llm.listProviders()` and `listModels()` (5s timeout isolation, credential redaction).
  - Added inline custom model ID editing (`✎`/`✓`/`×`) and default reset buttons.
  - Added one-click "Test route" probe button for each tier executing a zero-side-effect no-op tool call to verify live routing capability.

- **Per-Task Granular Permissions & Windows Worktree Fallback**:
  - Supported 4 per-task sandbox modes: `read-only`, `workspace-write`, `auto`, and `full-access`.
  - Implemented Windows ACL failure auto-fallback: tasks under `permission: "auto"` encountering `SetNamedSecurityInfoW` or `Win32 5 Access Denied` gracefully migrate to an isolated temporary Git Worktree at `%TEMP%\dsh-crew-worktrees\<id>`, keeping external session identity unchanged.
  - Added `.degradation.json` sidecar metadata ensuring degraded worktrees survive across DSH Hub process restarts.
  - Added `DSH_CREW_MAX_PERMISSION` environment ceiling ensuring non-escalating permission delegation.

- **Structured Summary Contract & Result Offloading**:
  - Automatically appends standardized summary contracts: read-only tasks return `VERDICT` + `FINDINGS`; modification tasks return `CHANGED` + `VERIFIED` + `UNVERIFIED`.
  - Added automatic result offloading: settled outputs exceeding `inline_limit` (default 1500 tokens / 4000 characters) or failed tasks are automatically written to `<cwd>/.dsh-reports/` with `.gitignore` managed idempotently, saving 85%+ host context window.

- **Antigravity Fine-Grained Permissions**:
  - Split MCP tools into Safe (4 low-risk query tools auto-allowed) and Sensitive (4 dispatch/cancel/session tools asking by default).
  - Added CLI flag `--agy-permissions=safe|all|dispatch|none` and one-click rule copier for Antigravity Desktop App `Global Permissions`.

- **Concurrent Read-Only Execution**:
  - Supported `allow_concurrent_cwd: true` on read-only tasks, unlocking concurrent multi-worker code exploration without workspace write-lock contention.

---

### 🐛 Bug Fixes & Deep Hardening (14 Confirmed Defects Resolved)

1. **Job Cancel 415 Blocking (`0115753`)**: Fixed missing `content-type: application/json` in `dsh_worker_cancel` calls that caused requests to be rejected by P0 JSON guards.
2. **Async Spawn Silent Downgrade (`272bb69`)**: Replaced default Zod parameter stripping with `.passthrough()` and explicit rejection (`PERSISTENT_ASYNC_UNSUPPORTED`) when `persistent` parameters are passed to `dsh_spawn_worker`.
3. **Two-Way ACL False-Positive & Detection Fixes (`cadd24d`, `c8cb5a9`)**: Fixed Win32 ACL error detection to detect stripped stack traces while preventing false positives caused by code comments or string mentions of ACL APIs.
4. **Worktree Degradation Survival (`4d36d24`)**: Guaranteed degraded worktree paths and cwd locks persist and resume properly across Hub restarts.
5. **Caller Watchdog Timeout (`e8e2df6`)**: Replaced hardcoded 30-minute watchdog with dynamic budget derived from caller `timeout_seconds`.
6. **Lenient Preset Inheritance (`7e6aae7`)**: Normalized explicit `preset: "default"` on follow-up turns to prevent false `SESSION_PRESET_MISMATCH` errors.
7. **CWD Advisory Lock Holding on Timeout (`fa097df`)**: Prevented premature release of workspace locks when a timed-out turn is still executing in the Hub runtime.
8. **Session Close Revival Race (`1d8f726`)**: Fixed race condition between `closePersistentSession` and late `agents.resume` events via monotonic `turnEpoch` validation.
9. **Empty Session ID Exploit (`a5eda58`)**: Fixed `session_id: ""` falsy fallback that previously dispatched a silent one-shot job instead of validating existence.
10. **Client Session Close Feedback (`99f1798`)**: Isolated session close failure state so errors are not masked by the 3-second polling cycle.
11. **JSON Content-Type Guards (`1d8f726`)**: Enforced strict `application/json` content-type verification across all 9 Hub mutating routes.
12. **CWD Path Canonicalization (`1d8f726`)**: Normalized casing and directory separators across all session validation paths.
13. **Undici Long-Polling Protection**: Maintained `MAX_POLL_SLICE_SECONDS = 60` to eliminate 300-second Node HTTP header timeout disconnections.
14. **Strict Host Realm Isolation**: Enforced zero `@deepseek-ai/*` imports across all Hub and MCP modules, communicating exclusively via DSH runtime-injected contexts.

---

### ⚠️ Breaking Changes & Migration Notes

- `dsh_spawn_worker` now explicitly rejects `persistent` and `session_id` arguments with error code `PERSISTENT_ASYNC_UNSUPPORTED`.
- When an `auto` task degrades to a Git Worktree on Windows, the returned payload includes `worktree_path`, `isolation: "git-worktree"`, and `degraded_from`.
- Upstream `@zseven-w/dsh-crew` and `dsh-crew-x` should not be enabled simultaneously in the same host configuration to avoid tool name collisions.
