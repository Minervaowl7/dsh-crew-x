<p align="center">
  <img src="docs/assets/hero-banner.jpg" alt="DSH Crew X — DeepSeek Harness 多代理编排插件" width="100%" />
</p>

<p align="center">
  从 <strong>Claude Code</strong>、<strong>Codex</strong>、<strong>Antigravity</strong> 或 <strong>Grok</strong> 无缝调度 <a href="https://github.com/deepseek-ai/deepseek-harness"><strong>DeepSeek Harness</strong></a> Worker ——<br />
  内置可选持久会话、停滞与审批快断守卫、零轮询并发扇出与按字符索引落档。
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp;
  <a href="README.zh.md"><strong>简体中文</strong></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-crew-x"><img src="https://img.shields.io/npm/v/dsh-crew-x?style=flat&color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/releases"><img src="https://img.shields.io/github/v/release/xiaobaijiadepugongyingpai-coder/dsh-crew-x?include_prereleases&style=flat&color=2563eb&label=release" alt="GitHub Release" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%E2%89%A518-1e1b4b?style=flat" alt="Node.js >= 18" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-059669?style=flat" alt="License: MIT" /></a>
  <a href="https://github.com/ZSeven-W/dsh-crew"><img src="https://img.shields.io/badge/Fork-ZSeven--W%2Fdsh--crew-475569?style=flat" alt="Forked from ZSeven-W/dsh-crew" /></a>
</p>

<p align="center">
  <a href="#快速上手">快速上手</a> &nbsp;·&nbsp;
  <a href="#认识一下-crew">认识 Crew</a> &nbsp;·&nbsp;
  <a href="#核心能力">核心能力</a> &nbsp;·&nbsp;
  <a href="#可视化控制面板">控制面板</a> &nbsp;·&nbsp;
  <a href="#架构总览">架构总览</a> &nbsp;·&nbsp;
  <a href="#实战工作流">实战工作流</a> &nbsp;·&nbsp;
  <a href="#参考手册">MCP 参考</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">更新日志</a>
</p>

---

## 快速上手

### 1. 安装到 DeepSeek Harness

```bash
dsh plugin --profile web add dsh-crew-x
dsh web
```

### 2. 一键接入 AI 编码宿主

```bash
# 一键接入全部 4 个宿主（Claude Code、Codex、Antigravity、Grok）
node src/install/cli.mjs all

# 或按需接入单个宿主：
node src/install/cli.mjs agy --agy-permissions=safe  # Antigravity（自动放行 4 项安全查询工具，写入 timeoutSeconds: 7200）
node src/install/cli.mjs claude --statusline        # Claude Code（安装 statusline.sh；claude-hud 请执行 cli.mjs hud）
node src/install/cli.mjs codex                      # OpenAI Codex CLI（tool_timeout_sec = 7200）
node src/install/cli.mjs grok                       # Grok Build CLI
```

<details>
<summary>备选：从源码构建本地链接 / 离线 Standalone 回退模式</summary>

**本地源码开发构建：**

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
dsh plugin --profile web add link:/path/to/dsh-crew-x
dsh web
```

**Standalone 离线回退：** 当本机未启动 DSH 实例时，在 `~/.config/dsh-crew/.env` 配置 `DEEPSEEK_API_KEY`（参考 `.env.example`）即可自动回退至独立进程运行。

</details>

> [!IMPORTANT]
> **兼容性与升级说明：**
> - **禁止与原版混用：** 请勿在同一宿主内同时启用 `@zseven-w/dsh-crew` 与 `dsh-crew-x`，避免 MCP 工具名冲突。
> - **默认守卫：** `stall_timeout_sec` 默认 `180`，`on_approval` 默认 `'abort'`（遇审批快断并返回 `approval_required`，传 `'wait'` 可继续等待）。
> - **v0.3.0 破坏性变更 —— 统一派发工具：** `dsh_run_worker` 与 `dsh_spawn_worker` 已合并为 `dsh_swarm_worker`（`task` vs `tasks[]`、`wait: false|true`），`dsh_worker_result` 不再接受任何等待参数。**请重跑安装器**（`node src/install/cli.mjs all`，或设置面板的「更新」按钮），以自动清理两条失效白名单并补入 `dsh_swarm_worker`；否则派发会被宿主拒绝。

---

## 认识一下 Crew

<table>
  <tr>
    <td width="40%" align="center" valign="middle">
      <img src="docs/assets/mascot-comic.jpg" alt="DSH Crew X 漫画 — 主代理为子 Agent A 鼓掌" width="100%" />
    </td>
    <td width="60%" valign="middle">
      <h3>主代理 &times; DeepSeek 小鲸鱼 Worker</h3>
      <p>
        <strong>主代理（统筹指挥官）</strong>—— 你日常使用的 AI 编码宿主（<code>Claude Code</code>、<code>Codex</code>、<code>Antigravity</code> 或 <code>Grok</code>）。专注架构拆解、任务派发与结果拍板，主上下文始终保持清爽不爆仓。
      </p>
      <p>
        <strong>子 Agent A（DeepSeek 小鲸鱼 Worker）</strong>—— 运行在 DeepSeek Harness 中的 <code>flash</code> / <code>pro</code> 专职子代理。负责并发只读审计、多轮持久会话排查与 Windows Worktree 隔离改动；干完活举起 <code>✓ VERDICT: PASS</code> 交差，超长细节自动落档至 <code>.dsh-reports/</code>。
      </p>
      <details>
        <summary>查看 Crew 原创徽章（DSH-CREW-X &amp; Agent A）</summary>
        <p align="center"><img src="docs/assets/mascot-emblem.jpg" alt="DSH Crew X 原创徽章" width="75%" /></p>
      </details>
    </td>
  </tr>
</table>

---

## 核心能力

`dsh-crew-x` 基于 [**ZSeven-W/dsh-crew**](https://github.com/ZSeven-W/dsh-crew)（`0.1.0-rc.15`）硬分叉演进，面向重度多轮研发、并行代码审计与 Windows 桌面环境进行了全面工程硬化。

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>可选持久会话（Persistent Sessions）</strong><br />
      通过 <code>persistent: true</code> 将子代理与 DSH Hub 会话 1:1 绑定，内置单调 <code>turnEpoch</code> 看门狗、空闲自动回收（<code>1–1440m</code>）以及 <code>dsh_session_close</code> 墓碑销毁。
    </td>
    <td width="50%" valign="top">
      <strong>5 组正交弹性守卫</strong><br />
      按需组合 <code>stall_timeout_sec</code>、<code>on_approval</code>、<code>max_steps</code>、<code>max_output_tokens</code> 与 <code>inline_max_chars</code>。停滞或触发审批时快速中止并保留现场，告别无限期挂起。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>零轮询并发扇出</strong><br />
      排他写锁（反查自愈）与只读并发放行（<code>allow_concurrent_cwd: true</code>）协同工作；配合 <code>scripts/dsh-watch.mjs</code> 静默等待多任务，终态仅输出单行 <code>&lt; 150</code> 字符 JSON 唤醒宿主。
    </td>
    <td width="50%" valign="top">
      <strong>按字符索引落档</strong><br />
      超过 <code>inline_max_chars</code>（默认 <code>20000</code>；<code>0</code> 强制落档）的输出自动写入 <code>&lt;cwd&gt;/.dsh-reports/</code>，向主模型仅回传紧凑摘要、1-based <code>report_index</code> 标题行号目录与 <code>tail_summary</code>。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>动态端口发现与一键探针</strong><br />
      DSH Hub 原子广播实时回环端口至 <code>~/.config/dsh-crew/hub.json</code>，MCP 客户端通过 CAS 无缝热重连；设置面板提供实时 Provider 下拉目录与无副作用 tool-call 连通性探针。
    </td>
    <td width="50%" valign="top">
      <strong>4 档沙盒与 Windows Worktree 降级</strong><br />
      逐任务指定最小权限（<code>read-only</code> / <code>workspace-write</code> / <code>auto</code> / <code>full-access</code>）并受 <code>DSH_CREW_MAX_PERMISSION</code> 约束；Windows 遇 ACL 拒绝（<code>Win32 5</code>）时自动迁入 <code>%TEMP%</code> 隔离 Worktree 续跑。
    </td>
  </tr>
</table>

<details>
<summary><strong>完整对比：原版 <code>ZSeven-W/dsh-crew</code> vs. 增强版 <code>dsh-crew-x</code></strong></summary>

| 能力维度 | 原版 `ZSeven-W/dsh-crew` | 增强版 `dsh-crew-x` |
|---|---|---|
| **会话生命周期** | 纯无状态（One-shot） | 可选持久会话（`persistent: true`），1:1 绑定、空闲回收与 `turnEpoch` 看门狗 |
| **连接与发现** | 固定回环端口（`3080`） | 原子 `hub.json` 发现 + CAS 热重连，完美适配 DSH Desktop 随机端口 |
| **模型路由绑定** | 手写 `config.json` | 可视化 Provider/模型下拉目录、自定义 ID 与一键 tool-call 连通性探针 |
| **沙盒与 Windows ACL** | 全局模式，受限目录报 `Win32 5` | 4 档逐任务权限 + 权限天花板 + `%TEMP%\dsh-crew-worktrees` 自动降级 |
| **结果输出管理** | 大段原始报告全量回传 | 按字符阈值落档（`inline_max_chars: 20000`）+ 1-based `report_index` + `tail_summary` |
| **并发与目录锁** | 同工作区严格串行 | 反查自愈排他写锁 + `allow_concurrent_cwd` 并行只读扇出 |
| **停滞与预算守卫** | 卡死或循环失控时无限挂起 | `stall_timeout_sec`、`on_approval`、`max_steps`、`max_output_tokens` 与有界 5s `dispose()` |
| **任务等待模型** | 反复手动轮询 `dsh_worker_status` | 零依赖 `scripts/dsh-watch.mjs`（`--mode all\|any`，终态单行 `< 150` 字符唤醒） |

</details>

---

## 可视化控制面板

`dsh-crew-x` 原生挂载于 **DSH 设置面板**，集模型路由配置、持久会话池管理与多工作区实时任务看板于一体：

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/hero-dispatch.png" alt="DSH Crew X 派发策略与模型路由绑定" width="100%" />
      <p align="center"><sub><strong>派发策略与连通性探针</strong> — 可视化 <code>flash</code> / <code>pro</code> Provider 与模型绑定、预设选择、一键 tool-call 探针及持久会话开关。</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/hero-sessions.png" alt="DSH Crew X 活跃持久会话与任务看板" width="100%" />
      <p align="center"><sub><strong>活跃会话池与任务看板</strong> — 按工作区聚合的实时任务列表、<code>↻ 会话 #轮次</code> 徽章与并行只读任务追踪。</sub></p>
    </td>
  </tr>
</table>

运行分组整合为 **执行模式与 Hub 路由** 卡片，暴露 `mode`、`hub_target`（`auto` / `desktop` / `web`）、`hub_auto_start`、`hub_idle_shutdown_sec`、`hub_profile`、`hub_boot_timeout_sec` 与默认折叠的 **高级：手动固定 Hub 地址**（`hub_url`）：中英双语文案、内联校验（`0..86400` 秒、profile 非空、`1..120` 启动超时），且所有保存都走与面板其余字段相同的 `/config` 串行写入链（`default_timeout_seconds` 位于 **派发默认值** 卡片）。

**自定义挡位（`custom_tiers`）** 支持在面板中配置 `{ id, provider, model, preset }` 命名路由（最多 64 条、ID 大小写不敏感唯一、逐行连通性探针），与内置 `flash` / `pro` 并行管理：
- **显式按需启用：** 日常派发仍仅使用 `flash` / `pro`（`default_tier`、`tier_policy`、`escalate_on_failure` 保持不变）；仅当用户显式指定自定义模型时，先查询 `dsh_worker_config({})` -> `custom_tiers`（`explicit_opt_in: true`），再传入 `tier: "<custom_id>"`。
- **Issue #1 严格配对白名单与热更新：** 已配置的 `custom_tiers` 以精确 `(provider, model)` 对并入 `allowed_bindings`（禁止跨槽位混搭），修改 `~/.config/dsh-crew/config.json` 后无需重启 MCP 即可热生效；未知 `tier` 会在入口处快速失败返回 `INVALID_TIER`（零 `cwd` 锁、零 Hub 冷启动）。

---

## 架构总览

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-zh-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-zh-light.svg" />
    <img src="docs/assets/architecture-zh-light.svg" alt="DSH Crew X 三端协同编排架构图" width="100%" />
  </picture>
</p>

---

## 实战工作流

### 1. 并行只读代码审计与索引落档

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/report-offload-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/report-offload-light.svg" />
    <img src="docs/assets/report-offload-light.svg" alt="全量回传与按字符索引落档对比" width="100%" />
  </picture>
</p>

同一仓库内并行扇出多个只读审计 Worker，并通过零轮询监听脚本等待结算：

```jsonc
// 1. 通过 dsh_swarm_worker 一次调用完成整批派发（一次审批、一次入队）
{
  "tasks": [
    { "task": "审查 src/auth 中的 JWT 刷新重放风险", "tier": "flash", "permission": "read-only", "allow_concurrent_cwd": true },
    { "task": "审查 src/db 中的 SQL 注入与慢查询", "tier": "flash", "permission": "read-only", "allow_concurrent_cwd": true }
  ],
  "wait": false
}
// -> { ok: true, jobs, job_ids: ["hub-17-...", "hub-18-..."], watch_cmd: "node .../dsh-watch.mjs --job hub-17-...,hub-18-... --mode any --coalesce 0 --deadline 0" }
```

```bash
# 2. 在后台 shell 中直接运行返回的 watch_cmd。它消费 Hub 的事件驱动长轮询，
#    结算瞬间输出单行 JSON，且完整保留每个 job_id。
node scripts/dsh-watch.mjs --job <id1[,id2...]> --mode any|all --coalesce <sec> --deadline 0
# -> { ok, r, settled: [{ id, st, sr, s, summary, report_path, report_index }], run: [...], next_watch_cmd }
```

`run` 非空时，按返回的 `next_watch_cmd` 原样续挂即可。

### 2. 跨轮次持久会话调试

在 **DSH Hub + Antigravity** 下可用（在设置面板或通过 `dsh_worker_config({ persistent_sessions: true })` 开启）。完整上下文与工具轨迹跨轮保留，任务收尾时显式销毁：

```jsonc
// 第 1 轮 — dsh_swarm_worker：开启持久会话并定位根因（此形态 wait 默认 true）
{ "task": "定位 src/hub/index.mjs 中偶发超时的竞态原因", "tier": "pro", "persistent": true }
// -> 返回 { session_id: "session-9b1c4f8a-...", turnIndex: 1 }

// 第 2 轮 — dsh_swarm_worker：复用同一会话实施修复（无需重读仓库）
{ "session_id": "session-9b1c4f8a-...", "task": "补充 turnEpoch 守卫并运行测试套件" }

// 第 3 轮 — dsh_session_close：销毁句柄并写入墓碑（后续复用返回 SESSION_CLOSED）
{ "session_id": "session-9b1c4f8a-..." }
```

### 3. Windows 桌面端弹性适配

- **动态端口零配置热重连：** DSH Hub 原子更新 `~/.config/dsh-crew/hub.json`，MCP 客户端通过 CAS 自动切流，无视 DSH Desktop 重启后的随机端口变化。
- **Windows ACL 智能 Worktree 降级：** `permission: "auto"` 遇到目录权限受限（`SetNamedSecurityInfoW` / `Win32 5`）时，自动在 `%TEMP%\dsh-crew-worktrees\<id>` 建立隔离 Worktree 并写入 `.degradation.json`，返回 `worktree_path`、`isolation: "git-worktree"` 与 `degraded_from`。

---

## 参考手册

### 7 个 MCP 工具一览

| 工具名称 | 功能定位 | 核心入参 |
|---|---|---|
| `dsh_swarm_worker` | 统一派发：单任务或批量，阻塞或异步 | `task` \| `tasks[]`, `wait`, `tier`, `effort`, `worker`, `cwd`, `timeout_seconds`, `allow_concurrent_cwd`, `permission`, `preset`, `inline_limit`, `inline_max_chars`, `full_reply`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `persistent`, `session_id` |
| `dsh_worker_status` | 查看实时 Hub / Standalone / CLI 任务与自愈目录锁 | *（无参数）* |
| `dsh_worker_result` | 纯瞬时读取已结算任务（含 `report_index`），永不等待或轮询 | `job_id`, `inline_limit`, `inline_max_chars`, `full_reply` |
| `dsh_worker_cancel` | 软取消 + 有界 5s 清理 + 释放目录锁 | `job_id` |
| `dsh_worker_config` | 读取或动态覆盖运行时默认配置 | `persistent_sessions`, `default_tier`, `default_effort`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `reset` |
| `dsh_worker_probe` | 无副作用测试模型路由 tool-call 连通性 | `tier`, `provider`, `model` |
| `dsh_session_close` | 显式销毁持久会话并记录墓碑 | `session_id` |

`dsh_swarm_worker` 用正交轴取代了多个重叠工具：

| 轴 | 取值 | 行为 |
|---|---|---|
| `task` / `tasks[]` | 单个字符串 / 数组 | 互斥二选一。批量项可按需覆盖顶层派发默认值。 |
| `wait` | `false`（默认）/ `true` | `false` 返回 `{ ok, jobs, job_ids, watch_cmd }`；`true` 以 ≤60s 切片等待并返回结果。 |
| `persistent` / `session_id` | 仅单任务 | 跨轮复用 Hub 会话。始终阻塞；用于 `tasks[]` 报 `PERSISTENT_BATCH_UNSUPPORTED`，显式 `wait: false` 报 `PERSISTENT_ASYNC_UNSUPPORTED`。 |

### 零轮询后台监听脚本（`scripts/dsh-watch.mjs`）

```bash
node scripts/dsh-watch.mjs --job <id1[,id2...]> [--mode all|any] [--coalesce <sec>] [--deadline <sec>] [--poll <sec>] [--hub-url <url>]
```

事件驱动：消费 Hub 的多任务长轮询 `GET /jobs/wait`（≤60s 切片），结算瞬间唤醒；仅当 Hub 版本过旧（无该路由）时才回退到逐任务轮询。监听期间零 stdout 输出，退出时输出单行 JSON，完整保留 job_id，并带上 `settled` 明细（`summary`、`report_path`、`report_index`）、仍在 `run` 的列表与即用型 `next_watch_cmd`。

`--hub-url <url>` 把监听钉在某一个回环 Hub 地址上。派发被路由到非默认 Hub 时，返回的 `watch_cmd` / `next_watch_cmd` 已自带该参数，续挂不会漂移到别的实例。

`--deadline 0`（默认）表示无外层墙钟死线 —— 卡死由 Hub 的 `stall_timeout_sec` 兜底。传正整数时按秒截止并退出码 `2`，同时返回快照与 `next_watch_cmd`，因此超时只是续挂而非丢包。

退出码：`0` 任务已结算 · `1` 参数错误或 Hub 不可达 · `2` 达到超时截止时间。

<details>
<summary><strong>配置文件（<code>config.json</code>）、环境变量与本地验收命令</strong></summary>

#### `~/.config/dsh-crew/config.json`

```jsonc
{
  "mode": "auto",                                    // auto | hub | standalone
  "default_tier": "flash",                           // flash | pro
  "default_effort": "max",                           // off | high | max
  "persistent_sessions": false,                      // 持久会话全局开关
  "persistent_session_idle_timeout_enabled": true,   // 空闲自动回收开关
  "persistent_session_idle_timeout_minutes": 30,     // 空闲回收阈值（1–1440 分钟）
  "preset_flash": "default",                         // Flash 绑定的 Agent 预设
  "preset_pro": "default",                           // Pro 绑定的 Agent 预设
  "custom_tiers": [],                                // 自定义命名挡位 [{ id, provider, model, preset }]（仅显式按需启用）
  "report_dir": "",                                  // 留空则写入 <cwd>/.dsh-reports/
  "stall_timeout_sec": 180,                          // 无事件停滞看门狗秒数（0 关闭）
  "on_approval": "abort",                            // abort | wait（触发审批时的策略）
  "max_steps": null,                                 // 单次任务步数上限（null 不限）
  "max_output_tokens": null,                         // 单次任务输出 Token 上限（null 不限）
  "inline_max_chars": 20000,                         // >0 阈值 | 0 强制落档 | -1 禁止落档
  "hub_target": "auto",                              // auto | desktop | web（先去哪找 Hub）
  "hub_auto_start": true,                            // 是否允许按需冷启托管 Web Hub
  "hub_idle_shutdown_sec": 300,                      // 托管 Hub 空闲自动关停秒数（0 关闭）
  "hub_profile": "web",                              // 传给 dsh --profile <name> --no-open --port 0
  "hub_boot_timeout_sec": 25                         // 等待托管 Hub 就绪的秒数（1–120）
}
```

#### Hub 路由（`hub_target` 与托管 Web Hub）

| 键 | 默认值 | 行为 |
|---|---|---|
| `hub_target` | `auto` | `auto` 先看 DSH Desktop 的发现记录（`hub.json` / `hub_url`），找不到再按需拉起托管的 Web Hub；`desktop` 只钉 Desktop / 手动起的 Hub，永不自动启动；`web` 仅使用托管无头 Web Hub（`managed-hub.json` / 按需冷启）或显式 `DSHPLUGIN_CREW_HUB` 覆盖，绝不路由到 Desktop（`hub.json`）或 `hub_url`。 |
| `hub_auto_start` | `true` | 权限位：派发是否允许冷启一个托管的 `dsh --profile <profile> --no-open --port 0`。关闭后只用已运行的 Hub，`auto` 退化为 standalone。 |
| `hub_idle_shutdown_sec` | `300` | 自动拉起的托管 Hub 空闲多少秒后自行退出；仅在无活跃等待者、无运行中任务且无活跃持久会话时计时。填 `0` 永不自动关停。 |
| `hub_profile` | `web` | 冷启托管 Hub 时传给 `dsh --profile <name> --no-open --port 0` 的 profile 名，必填。 |
| `hub_boot_timeout_sec` | `25` | 等待托管 Hub 就绪的最长秒数，超时按「Hub 不可达」（`retryable`）上报。 |

- **单机最多一个托管 Hub**：`hub-boot.lock` 串行化并发冷启（落败方等待胜出方而非另起一个），`managed-hub.json` 记录存活的 `{ pid, url, profile, started_at }`，因此第二个 MCP server 会直接发现它，不会另起一个。
- **路由钉死**：一旦解析出 Hub，任务与其持久会话的后续轮次都钉在该 URL 上；刻意跳过重新解析 —— 会话绝不会中途迁移。
- **关停保护**：正在关停的 Hub 返回 `503` 且 `code: "HUB_SHUTTING_DOWN"`；客户端识别该码后自动重试，并在 Hub 退出后重新解析路由。
- **只读即只读**：`dsh_worker_status` / `dsh_worker_result` / `dsh_worker_config` / `dsh_worker_probe` 一律以 `allowAutoStart: false` 解析，因此查看配置永远不会拉起 `dsh web` 进程。

#### 关键环境变量

- `DSH_CREW_MAX_PERMISSION` — 强制锁定权限天花板（`read-only` | `workspace-write` | `auto` | `full-access`）。
- `DSHPLUGIN_CREW_HUB` — 覆盖 `hub.json` / `hub_url` 动态发现，固定回环 Hub 地址（也是 `hub_target: "web"` 唯一接受的显式地址）。
- `DSH_CREW_ORIGIN_CHAIN` / `DSH_CREW_DEPTH` — 跨进程调用链环路拦截与最大嵌套深度（默认 `3`）。

#### 本地验收命令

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

## 致谢与开源许可

本项目基于 **[MIT 许可证](LICENSE)** 开源。

- **上游原项目：** Copyright (c) 2026 [ZSeven-W/dsh-crew](https://github.com/ZSeven-W/dsh-crew)（`0.1.0-rc.15`）—— 衷心致谢原作者设计了简洁优雅的 `Host ↔ MCP ↔ DSH Hub` 三端调度协议。
- **增强分叉版：** Copyright (c) 2026 [xiaobaijiadepugongyingpai-coder](https://github.com/xiaobaijiadepugongyingpai-coder)。
