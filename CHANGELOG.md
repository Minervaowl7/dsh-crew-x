# Changelog

All notable changes to **`dsh-crew-x`** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Fixed

- **Issue #12 — Consecutive denial-loop circuit breaker, read-only auto-deny guidance & final-step wrap-up hint** (`src/hub/job-guards.mjs`, `src/hub/watchdogs.mjs`, `src/hub/one-shot-runner.mjs`, `src/hub/persistent-runner.mjs`, `src/hub/index.mjs`, `templates/playbook.core.md`, `src/client/copy.ts`):
  - Added an independent consecutive denied-approval circuit breaker for `on_approval: "deny"` (`DEFAULT_MAX_CONSECUTIVE_APPROVAL_DENIALS = 5`, configurable via `max_approval_denials`, `0` disables) that settles stuck denial loops with `stopReason: "approval_denied_loop"` (including PTC `run_code` steps that catch rejected `fl_bash` calls) while resetting the streak on denial-free steps and cleanly releasing persistent sessions.
  - Added dynamic `system-prompt/assemble` guidance (`installWorkerPromptGuidance`) that informs `read-only` + `deny` workers not to retry rejected inline shell/interpreter commands and warns `max_steps`-bounded workers on their final allowed step (`step + 1 >= maxSteps`) to stop calling tools and emit their complete final summary (retiring sections cleanly when a persistent turn changes policy/budget).
  - Decoupled `templates/playbook.core.md` (all 4 synced host playbooks), `src/client/copy.ts`, and `README*.md` from pairing `on_approval: "deny"` with fixed `max_steps` caps.

- **Issue #12 — 独立审批拒绝熔断、只读自动拒绝引导与步数上限末步收口提示：** 为 `on_approval: "deny"` 新增独立连续拒绝熔断（默认连续 `5` 次拒绝以 `stopReason: "approval_denied_loop"` 中止，支持 `max_approval_denials` 覆盖或填 `0` 关闭，覆盖 PTC `run_code` 捕获拒绝报错的步内场景，并在无拒绝步骤后清零计数、正常释放持久会话）；通过 `system-prompt/assemble` 在 `read-only` + `deny` 会话中提示模型勿重试被自动拒绝的内联脚本命令，并在配置 `max_steps` 时于最后允许步前注入收口提示以避免硬杀丢弃全部成果（持久会话切换策略/预算时自动退场）；同步解除四端 Playbook、UI 文案与 README 中 `deny` 强绑 `max_steps` 的建议。

---

## [0.8.0] - 2026-12-27

> **DSH 0.3.x / 0.4.x Dual Compatibility, Runtime Hardening & 50%+ Static Context Slimming:** extends host support to DSH `0.3.0-rc.3 ~ 0.4.x` (`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`), resolves Cordis 4.3, vision, watchdog, `workspace/session-stop`, `version-mismatch`, and WorkBuddy / `opencode-go` probe issues (P0/P1), delivers all 5 P2 compatibility improvements (`agentTeams`, `workspace_id`, async `readEvents()`, built-in preset localization, `./icon` export), slims MCP schemas + `templates/playbook.core.md` to **14,196 chars** (~3.5k tokens, >50% reduction), and folds `available_providers` by default behind `include_providers`.
>
> **DSH 0.3.x / 0.4.x 双轨兼容、运行时加固与静态上下文瘦身超 50%：** 宿主兼容范围扩展至 DSH `0.3.0-rc.3 ~ 0.4.x`（`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`），修复 Cordis 4.3、视觉桥、看门狗、`workspace/session-stop`、`version-mismatch` 与 WorkBuddy / `opencode-go` 双兼容探针（P0/P1），落地全部 5 项 P2 兼容增强（`agentTeams`、`workspace_id`、异步 `readEvents()`、内置预设英文名本地化、`./icon` 导出），将 7 个 MCP Schema + `templates/playbook.core.md` 合并静态开销压缩至 **14,196 字符**（约 3.5k tokens，砍半以上），并默认折叠 `available_providers`（通过 `include_providers` 按需展开）。

### Added & Changed

- **DSH `0.3.x` / `0.4.x` dual compatibility** (`package.json`): widened `engines.dsh` to `>=0.3.0-rc.3 <0.5.0-0` and added `"./icon": "./docs/assets/icon-180.png"` under `package.json#exports`.
- **Static context slimming (>50% reduction)** (`src/server.mjs`, `templates/playbook.core.md`, 4 synced host playbooks): slimmed all 7 MCP tool schemas (~17.7 KB → **7,403 chars**) and `templates/playbook.core.md` (~17.8 KB → **6,793 chars**), bringing combined static context to **14,196 chars** (~3.5k tokens), and documented `SESSION_BUSY` concurrency guidance for persistent sessions (parallel subagents with distinct `session_id`s on serial MCP hosts).
- **Compact `dsh_worker_config` provider summary (Decision 2)** (`src/server.mjs`): `dsh_worker_config({})` now folds `available_providers` into a compact `available_providers_summary` (`{ count, ids, truncated?, hint }`, capped at 16 IDs) by default while still validating `/providers` silently so `providers_warning` stays intact; pass read-only `include_providers: true` to expand the full model list (not persisted in session overrides).
- **Optional `workspace_id` passthrough for DSH 0.4 Workspace v3** (`src/server.mjs`, `src/hub/one-shot-runner.mjs`, `src/hub/persistent-runner.mjs`, `src/hub/persistent-sessions.mjs`, `src/types.d.ts`): added non-blank optional `workspace_id` on `dsh_swarm_worker` for multi-workspace same-`cwd` setups while keeping `cwd` validation intact; Hub resolves via `wsRegistry.get` with warn+fallback to `resolveByPath(cwd)` when lookup or `attachSession` fails.
- **DSH 0.4 `agentTeams` isolation** (`src/hub/one-shot-runner.mjs`, `src/hub/persistent-runner.mjs`): appends `team/mode` disabled during `agents.create` setup (plus post-create `setEnabled(agent, false)` fallback) so `agent-team.defaultEnabled` never leaks into worker sessions; no-op on DSH 0.3 where `agentTeams` is absent.
- **Async `session.readEvents()` compatibility migration** (`src/hub/persistent-sessions.mjs`, `src/hub/persistent-runner.mjs`): introduced `readSessionEvents()` and async preset/approval resolvers preferring DSH 0.4's `session.readEvents()` while retaining sync `snapshotEvents()` / `resolvePersistedSessionPreset()` / `resolvePersistedApprovalPolicy()` exports for DSH 0.3 compatibility.
- **Built-in preset localization without `trust` field** (`src/client/index.tsx`): `resolvePresetLabel()` localizes shipped built-in preset IDs when `trust === 'system'` or when `trust` is omitted and the name is blank, matches the ID, or matches a shipped built-in name — preserving user custom renames and non-system presets.
- **Version, docs, host config & manifest sync**: bumped all 4 version anchors (`package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `src/server.mjs`) to `0.8.0` and synchronized `README.md`, `README.zh.md`, `SECURITY.md`, `CONTRIBUTING.md`, GitHub issue templates, `docs/PATTERN-AUDIT.md`, and all 4 host `dsh-config` docs.

- **双轨兼容、上下文瘦身与 P2 增强：** `engines.dsh` 放宽为 `>=0.3.0-rc.3 <0.5.0-0` 并新增 `package.json#exports["./icon"]`；7 个 MCP Schema（~17.7 KB → **7,403 字符**）与 `templates/playbook.core.md`（~17.8 KB → **6,793 字符**）合并瘦身至 **14,196 字符**（约 3.5k tokens），并补入持久会话 `SESSION_BUSY` 并发指引；`dsh_worker_config({})` 默认将 `available_providers` 折叠为紧凑 `available_providers_summary`（传 `include_providers: true` 展开全量列表，后端仍静默核对 `/providers` 保留 `providers_warning`）；新增 `dsh_swarm_worker` 可选非空 `workspace_id`（`wsRegistry.get` 失败自动告警回退 `resolveByPath`）、`agentTeams`（`agent-team.defaultEnabled`）隔离、异步 `session.readEvents()` 兼容迁移（保留同步导出兼容 0.3），以及前端缺失 `trust` 字段时的内置 Preset 英文名本地化（保留用户自定义改名）。

### Fixed

- **P0 — Cordis 4.3 question handoff hook registration** (`src/worker-question.mjs`): switched `agentCtx.on(..., true)` to `{ prepend: true }` so unattended worker question handoff remains compatible with Cordis 4.3.
- **P1 — Turn watchdog hook dispatch shape** (`src/hub/watchdogs.mjs`): updated `fireTurnWatchdog` to cancel/terminate with `kind: 'hook'` for DSH 0.4 compatibility.
- **P1 — Vision adapter `imageRequestTarget` & native multimodal skip** (`src/vision-route.mjs`): returned a non-empty normalized `{ width, height, maxImageBytes, imageTargetBytes }` target from `imageRequestTarget()`, added abort guards, and skipped vision-bridge transcription when the active non-bridge model declares `'image'` in `inputModalities`.
- **P1 — `workspace/session-stop` graceful teardown** (`src/hub/index.mjs`): subscribed to `workspace/session-stop` with `{ prepend: true }` accepting `{ sessionId }` / `{ sessionIds }` (and string/array forms) to close matching persistent sessions (including `-wt` `dshSessionId` and `resumeInFlight` tombstoning) and cancel/drain matching one-shot jobs in parallel before sibling listeners run.
- **P1 — Managed Hub `version-mismatch` exit diagnosis** (`src/hub-launcher.mjs`): detected `version-mismatch` strictly within the current boot's redacted log tail (isolating stale pre-boot logs and disabling diagnosis on boot-lock timeouts) and appended actionable CLI upgrade guidance.
- **P1 — `provider-probe` dual compatibility for WorkBuddy & `opencode-go`** (`src/provider-probe.mjs`): first invokes `llm.stream` omitting `sessionId` for `dsh-connect-workbuddy@5.43.6+`, and retries once with a unique `dsh-crew-probe-${nonce}` `sessionId` on non-timeout failure so `opencode-go` (Issue #11) continues passing connectivity probes.

- **P0/P1 核心修复：** `worker-question.mjs` 改为 Cordis 4.3 `{ prepend: true }`；`watchdogs.mjs` 的 `fireTurnWatchdog` 补齐 `kind: 'hook'`；`vision-route.mjs` 的 `imageRequestTarget` 返回非空规范化契约并在原生多模态模型上跳过转写（含 abort 守卫）；`hub/index.mjs` 监听 `workspace/session-stop` 兼容 `{ sessionId }` / `{ sessionIds }`，优雅释放活跃持久会话（含 `-wt` `dshSessionId` 与 `resumeInFlight`）并取消运行中 one-shot；`hub-launcher.mjs` 在当前启动脱敏日志片段内隔离检测 `version-mismatch` 并输出 CLI 升级诊断；`provider-probe.mjs` 首次省略 `sessionId` 兼容 `dsh-connect-workbuddy@5.43.6+`，若报错且未超时则回退唯一 `sessionId` 重试一次兼顾 `opencode-go`（Issue #11）。

---

## [0.7.1] - 2026-12-24

> **Protocol Hardening, Summary Parser Resilience & Full Documentation Alignment:** closes a top-level MCP Zod schema stripping bypass of `M-03`, hardens summary parsing against short model preambles and stale Hub `summary_missing` flags, and aligns all 4 host playbooks/config docs, UI copy, templates, and SVG diagrams with `v0.7.x`.
>
> **协议层加固、摘要解析增强与全量文档对齐：** 修复 MCP SDK Zod 静默剥离顶层 `provider`/`model` 导致的 `M-03` 绕过漏洞，增强摘要解析器对短开场白及旧 Hub 误标 `summary_missing` 的兜底能力，并完成全部 4 端宿主文档、UI 双语文案、社区模板与 SVG 架构图的全量校准。

### Fixed

- **Closed top-level `M-03` tier-policy bypass in `dsh_swarm_worker`** (`src/server.mjs`): switched the top-level `dsh_swarm_worker` `inputSchema` to `z.object(swarmWorkerShape).passthrough()` so MCP SDK Zod parsing no longer silently strips disallowed top-level `provider` / `model` overrides before `M-03` validation rejects them.
- **Summary parser preamble tolerance & stricter contract idempotency** (`src/summary-parser.mjs`, `tests/summary-parser.test.mjs`): tolerated short leading preambles (`<= 8` lines / `<= 600` chars) and fenced summary blocks appearing after a preamble; tightened `appendSummaryContract()` idempotency checks to require line-start `KEY:` contract headers so prose mentions no longer suppress contract injection.
- **Fallback summary re-parse for older Hub instances** (`src/mcp/swarm-dispatch.mjs`, `tests/v070-t2c-mcp-lock-watch.test.mjs`): when `finalizeWorkerResult()` takes the `report_path` branch and encounters an older Hub that falsely flagged `summary_missing: true` while full `result` text is still present in memory, it re-parses the summary locally instead of dropping structured fields.

- **协议层与摘要解析修复：** `dsh_swarm_worker` 顶层 `inputSchema` 改为 `z.object(swarmWorkerShape).passthrough()`，彻底堵住 MCP SDK 静默丢弃顶层 `provider`/`model` 导致绕过 `M-03` 的协议层漏洞；`summary-parser.mjs` 容忍短开场白（`<= 8` 行 / `<= 600` 字）及开场白后代码围栏摘要，并将 `appendSummaryContract()` 幂等检测收紧为行首 `KEY:` 契约头；`finalizeWorkerResult()` 在 `report_path` 分支对旧 Hub 误标 `summary_missing: true` 且内存中保留 `result` 的结果执行兜底重解析。

### Changed

- **Full documentation, UI copy, MCP schema & SVG alignment**: synchronized `templates/playbook.core.md`, all 4 generated host playbooks and `dsh-config` docs, `README.md` / `README.zh.md`, `.env.example`, `SECURITY.md`, `CONTRIBUTING.md`, GitHub Issue/PR templates, `docs/PATTERN-AUDIT.md`, all 6 `docs/assets/*.svg` diagrams, `src/client/copy.ts`, `src/server.mjs` schema descriptions, and `scripts/sync-host-docs.mjs` Watcher JSON examples.

- **全量文档、文案与图表对齐：** 同步校准 `templates/playbook.core.md` 与 4 端宿主 Playbook / `dsh-config` 文档、`README.md` / `README.zh.md`、`.env.example`、`SECURITY.md`、`CONTRIBUTING.md`、Issue/PR 模板、`docs/PATTERN-AUDIT.md`、6 张 `docs/assets/*.svg`、`src/client/copy.ts` 双语 UI 文案、`src/server.mjs` Schema 描述及 `scripts/sync-host-docs.mjs` Watcher 示例。

---

## [0.7.0] - 2026-12-21

> **Full Security, Reliability & Engineering Overhaul (Community PRs #7/#8/#10 + 108-Item Audit):** lands community contributions by **@Minervaowl7** with review hardening (`R7-1..7`, `R8-2..7`, `R10-1..4`), and systematically closes all 4 Critical, 19 High, 50 Medium, and 35 Low findings across MCP dispatch, Hub/Seam A·B·C state machines, OS/Windows spawning & process cleanup, 4-host installers (including Codex MCP restoration), the React 19 settings panel, statusline, verification gates, and npm packaging hygiene.
>
> **全量安全、可靠性与工程加固版本（社区 PR #7/#8/#10 + 108 项全量审计修复）：** 合并 **@Minervaowl7** 的三项社区 PR 并完成评审加固（`R7-1..7`、`R8-2..7`、`R10-1..4`），系统性关闭全部 4 项 Critical、19 项 High、50 项 Medium 与 35 项 Low 问题，覆盖 MCP 调度、Hub / 接缝 A·B·C 状态机、OS / Windows 派生与进程树清理、四端安装器（恢复 Codex MCP 注册）、React 19 设置面板、状态栏、验证脚本与 npm 打包卫生。

### Community Contributions & Review Hardening (PRs #7, #8, #10 — thanks @Minervaowl7!)

- **PR #7 — Managed Hub log boundaries, cancel guards & `hub_profile` validation** (`R7-1..7`): latched boot log byte offsets (preventing stale `404` entries from killing healthy new Hubs within `<150ms`), anchored tail reading on empty-start log rotation & prevented oversized-line livelocks, unified liveness/handle-ownership guards and orphan worktree cleanup, added `401`/`403` probe grace, and extracted shared `src/hub-profile.mjs` (`HUB_PROFILE_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/`, forbidding `..`).
- **PR #8 — `on_approval: "deny"` & `preset_readonly`** (`R8-2..7`): added `on_approval: "deny"` (in-band `approval/policy: "never"`) and `preset_readonly` across Hub, MCP, React 19 panel, and all 4 host docs. Review hardening **`R8-4`** makes `approval/policy` sync log-authoritative with explicit `approval/policy: "ask"` when leaving `"never"`, avoiding sticky policy leaks across persistent turns.
- **PR #10 — Streaming liveness watchdog & stall phase attribution** (`R10-1..4`): fed the stall watchdog on streaming progress and attributed the active stall phase. Review hardening **`R10-2`** enforces strict streaming liveness excluding empty deltas and error finishes so stalled or failing streams cannot indefinitely reset the watchdog.
- **Issue #11 — Unique `sessionId` in `probeProvider` (`src/provider-probe.mjs`)**: passed `sessionId: \`dsh-crew-probe-${nonce}\`` to `llm.stream(...)` so providers like `opencode-go` that derive required `x-opencode-session` headers from `options.sessionId` no longer fail connectivity checks with HTTP 400 `MissingSessionID` (`route_error`).

- **社区 PR 亮点与评审加固（感谢 @Minervaowl7）及 Issue #11 修复：** PR #7 修复托管 Hub 日志偏移边界、取消守卫与 `hub_profile` 共享校验（`R7-1..7`）；PR #8 新增 `on_approval: "deny"` 与 `preset_readonly`，并经 **`R8-4`** 加固为显式 `approval/policy: "ask"` 日志权威同步以防止持久会话策略泄漏；PR #10 新增流式活跃度喂狗与停滞阶段归因，并经 **`R10-2`** 排除空增量与错误结束帧以确保严格流式存活判定；Issue #11 修复 `probeProvider` 调用 `llm.stream` 未传 `sessionId` 导致 `opencode-go` 误报 `route_error`（400 `MissingSessionID`）。

### Security & Critical Fixes (4 Critical + High Highlights)

- **Workspace write-lock & injection hardening (`C-01`..`C-04`)**: prevented concurrent read-only Hub dispatches (`allow_concurrent_cwd: true`) from overwriting active writer `cwd-lock` holders (`C-01`); hardened Windows `.cmd`/`.bat` fallback `quoteCmdArg` against quote-escape RCE and metacharacter corruption (`C-02`); eliminated sequential `.replaceAll()` cross-placeholder injection and `$&`/`$$` expansion in `multimodal.mjs#fillTemplate` (`C-03`); escaped Unicode curly quotes (`U+2018`/`U+2019`/`U+201A`/`U+201B`) in PowerShell `psq()` (`C-04`).
- **Boundary & permission enforcement (`H-01`..`H-03`, `H-06`, `M-03`, `M-04`, `M-26`)**: added strict `HUB_JOB_ID_RE` + `encodeURIComponent` in `hub-client.mjs` (`H-01`); enforced `isValidHubProfile` at MCP boundaries and switched `dsh_worker_probe` to `allowAutoStart: false` (`H-02`); enforced `DSH_CREW_MAX_PERMISSION` on external CLI workers `agy`/`grok` (`H-03`); validated `task` in `spawnOneShot` to prevent anonymous Hub registry DoS (`H-06`); closed `tasks[]` `.passthrough()` tier-policy bypass (`M-03`), `report_dir` boundary checks (`M-04`), and loopback-only URL validation in `config-store.mjs` / `hub-client.mjs` (`M-26`).

- **严重漏洞与安全边界加固：** 修复并发只读任务覆写活动写锁（`C-01`）、Windows `.cmd` 双引号逃逸注入（`C-02`）、`fillTemplate` 跨占位符注入（`C-03`）、PowerShell 弯引号注入（`C-04`）、`job_id` 路径穿越（`H-01`）、`hub_profile` 与 `dsh_worker_probe` 免审批冷启放大（`H-02`）、CLI Worker 绕过 `DSH_CREW_MAX_PERMISSION`（`H-03`）以及 `spawnOneShot` 匿名打崩 Hub DoS（`H-06`）。

### Hub, Seams A·B·C, MCP & `dsh-watch` Reliability

- **Hub & persistent-session state machine (`H-07`..`H-10`, `M-15`..`M-25`)**: guarded `followup()` and ACL worktree fallback against cancelled/closed/reassigned turns (`H-07`, `H-09`), serialized `turnEpoch` / `activeJob` / `handle` ownership across cancel and watchdog paths (`H-08`), hardened `worker-question.mjs` against idle null jobs and terminal overwrites (`H-10`); fixed `readLogTail` boundary secret redaction (`M-16`), `hub-boot.lock` stale window & TOCTOU (`M-17`), pre-boot `updatedAt` matching (`M-18`), in-flight HTTP tracking during idle shutdown (`M-19`), handle-dispose ordering (`M-20`), Seam A/B idle session drain & tombstone persistence (`M-21`, `M-22`), recursive installer cache invalidation (`M-23`), `/jobs/:id?wait` client-disconnect cleanup (`M-24`), and DSH 0.3 `tool/result` ACL failure detection (`M-25`).
- **MCP dispatch, `cwd-lock`, shards & `dsh-watch` (`H-04`, `H-05`, `M-01`..`M-14`)**: handled structured object `summary` in `scripts/dsh-watch.mjs` (`H-04`) plus legacy polling, 5xx streak, and shell-quoting fixes (`M-12`); removed global `process.exit` signal hijacking and listener leaks in `status-shard.mjs` (`H-05`, `M-01`, `M-11`, `L-04`); added LRU/active-lock-safe route eviction (`M-02`), Windows ACL `\b` word boundaries (`M-05`), `Object.hasOwn` in `resolveProfile` (`M-06`), transient-wait lock preservation (`M-07`), Hub-only `watch_cmd` filtering (`M-08`), case-insensitive `normalizeCwd` (`M-09`), deduplicated `dsh_worker_status` (`M-10`), missing-job `cwd` preservation (`M-13`), and mixed-batch CLI lock release (`M-14`).

- **Hub、接缝 A·B·C 与 MCP 调度稳定性：** 加固持久会话与单次执行器的取消/超时/ACL 降级状态机与提问交接（`H-07`..`H-10`）；修复日志尾部脱敏、冷启锁脑裂、在途请求空闲自退、接缝 A/B 与 DSH 0.3 `tool/result` ACL 检测（`M-15`..`M-25`）；修复 `dsh-watch.mjs` 丢弃结构化对象 `summary`（`H-04`）与 `status-shard.mjs` 劫持 `SIGINT`/`SIGTERM` 强退宿主（`H-05`）。

### OS / Windows, 4-Host Installers, React 19 Panel & Packaging

- **OS / Windows & process cleanup (`H-13`, `H-14`, `M-30`, `M-31`, `M-37`)**: tightened `isWorkerCommand` matching and added `cmd.exe` worker shape support (`H-13`); replaced premature Windows `SIGTERM` with async `taskkill /T` tree termination and post-grace PID re-verification (`H-14`); fixed `cli-workers.mjs` / `jobs.mjs` stall timers, UTF-8, and waiter cleanup (`M-30`); hardened `multimodal.mjs` UTF-8, dynamic config dirs, URL/redirect SSRF guards, and per-request temp test images (`M-31`, `L-15`); fixed `canonicalCwd('/tmp/foo')` on Windows so POSIX paths are never re-rooted to a Windows drive (`M-37`).
- **4-host installers (`H-11`, `H-12`, `H-15`, `H-16`, `M-27`..`M-29`, `M-32`, `M-33`)**: restored `[mcp_servers.dsh-crew]` with `tool_timeout_sec = 7200` in `installCodex` (`H-12`); replaced `execSync` shell interpolation in `claude.mjs` with `prepareSpawnSpec` + `spawnSync` (`H-11`), protected third-party `dsh-crew` plugin permissions & `statusLine` cleanup (`H-16`), and quoted paths containing spaces (`M-29`); fixed `describeViaClaude` omitting empty/`"default"` `--model` (`H-15`); hardened atomic JSON/TOML writes & `grok` `disabled_mcp_servers` cleanup (`M-27`, `M-28`), `config-store` schema validation (`M-32`), and `uninstallCodex --project` / `cli.mjs` exit codes / `agyStatus` (`M-33`).
- **React 19 settings panel (`H-17`..`H-19`, `M-38`..`M-46`, `L-29`..`L-35`)**: surfaced failed `/config` saves with rollback (`H-17`), isolated `refreshAll` failures with 401/403 handling (`H-18`), fixed concurrent `custom_tiers[]` save/delete races (`H-19`), and resolved Escape/key/ghost/argv/Select/timer/a11y/copy issues.
- **Statusline, verification gates, docs & npm packaging (`M-34`, `M-35`, `M-47`, `M-49`, `M-50`, `L-23`, `L-26`)**: shortened manifest `description` to `<= 220` chars, re-included `docs/assets/market-*.png` referenced by `screenshots.json`, excluded internal dev/verification/build scripts and bulky hero PNGs from the npm tarball, and clarified `DSH_CREW_MAX_PERMISSION` in `.env.example` (`M-34`); fixed docs drift (`MIN_LINE_CHARS = 8192`, `startedAt`, `hub_profile` regex, `config-store.mjs` comment) (`M-35`); fixed `verify-wpc14-proc-endpoints.mjs` to assert DSH 0.3 `HTTP 401` auth protection instead of skipping as legacy 404 (`M-47`); updated `smoke-cwd.mjs` for `M-37` (`M-49`); refactored `unattended-worker` and `tier-binding-wiring` to behavioral tests (`M-50`); hardened `statusline/*.sh` with `bash` invocation, `needs_input` count, newest-`updatedAt` shard dedup, and corrupt-JSON tolerance (`L-23`); updated `capture-ui.mjs` for React 19, cleaned `.gitattributes`, enabled Windows `smoke:pack` in CI, and added `--test-isolation=none` to `npm test` (`L-26`).

- **Windows 进程树、四端安装器、React 19 面板与打包卫生：** 恢复 Codex `[mcp_servers.dsh-crew]`（`tool_timeout_sec = 7200`）（`H-12`），消除 Claude 安装器 `execSync` 注入（`H-11`），修复 Windows `taskkill /T` 子进程树清理（`H-14`）与 `describeViaClaude` 默认空模型回归（`H-15`），修复 `canonicalCwd('/tmp/foo')` 不重根到盘符（`M-37`），全面加固 React 19 设置面板并发与错误回滚（`H-17`..`H-19`、`M-38`..`M-46`），缩短 `description` 并修复 `screenshots.json` 打包断链（`M-34`），同步五处文档漂移（`M-35`），加固 `statusline`（`L-23`）与双端 CI `smoke:pack`（`L-26`）。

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
