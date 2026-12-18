<p align="center">
  <img src="docs/assets/hero-banner.jpg" alt="DSH Crew X — DeepSeek Harness 多代理编排插件" width="100%" />
</p>

<p align="center">
  从 <strong>Claude Code</strong>、<strong>Codex</strong>、<strong>Antigravity</strong> 或 <strong>Grok</strong> 无缝调度 <a href="https://github.com/deepseek-ai/deepseek-harness"><strong>DeepSeek Harness</strong></a> Worker ——<br />
  内置自定义模型档位、托管无头 Web Hub、零轮询并发扇出、可选持久会话与 5 组弹性守卫。
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp;
  <a href="README.zh.md"><strong>简体中文</strong></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-crew-x"><img src="https://img.shields.io/npm/v/dsh-crew-x?style=flat&color=7c3aed&label=npm" alt="npm version" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/releases"><img src="https://img.shields.io/github/v/release/xiaobaijiadepugongyingpai-coder/dsh-crew-x?include_prereleases&style=flat&color=2563eb&label=release" alt="GitHub Release" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/actions/workflows/ci.yml"><img src="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%5E24.22.3_%7C%7C_%3E%3D26.13.1-1e1b4b?style=flat" alt="Node.js ^24.22.3 || >=26.13.1" /></a>
  <a href="#快速上手"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.3_~_0.3.x-0ea5e9?style=flat" alt="DSH 0.3.0-rc.3 ~ 0.3.x" /></a>
  <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-059669?style=flat" alt="License: MIT" /></a>
  <a href="https://github.com/ZSeven-W/dsh-crew"><img src="https://img.shields.io/badge/Fork-ZSeven--W%2Fdsh--crew-475569?style=flat" alt="Forked from ZSeven-W/dsh-crew" /></a>
</p>

<p align="center">
  <a href="#v061-核心亮点">版本亮点</a> &nbsp;·&nbsp;
  <a href="#认识一下-crew">认识 Crew</a> &nbsp;·&nbsp;
  <a href="#快速上手">快速上手</a> &nbsp;·&nbsp;
  <a href="#可视化控制面板与实机演示">控制面板与演示</a> &nbsp;·&nbsp;
  <a href="#核心能力">核心能力</a> &nbsp;·&nbsp;
  <a href="#架构总览">架构总览</a> &nbsp;·&nbsp;
  <a href="#实战工作流">实战工作流</a> &nbsp;·&nbsp;
  <a href="#参考手册">MCP 参考</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">更新日志</a>
</p>

---

## v0.6.1 核心亮点

> [!IMPORTANT]
> **`v0.6.1` 为 `v0.6.0` 的安全边界与运行时稳定性加固版本**（完整修复 Issues `#2`、`#3`、`#4`；仍要求 DSH `>=0.3.0-rc.3 <0.4.0-0`、React `^19.3.1` 与 Node `^24.22.3 || >=26.13.1`，停留在 DSH `0.2.x` 的用户请锁定 `dsh-crew-x@0.5.0`）。
> - **Hub HTTP 安全边界加固（Issue #3）**：将 `auth: 'anonymous'` 收紧至仅 MCP 与监听器必需的 5 条路由（`/ping`、`/jobs*`、`/sessions*`、`/providers`、`/worker-probe`），其余 8 条 Web 设置面板管理路由交还 DSH `0.3.x` 宿主鉴权（前端 `fetch` 统一携带 `credentials: 'same-origin'`）；封堵 `POST /jobs/:id/cancel` 简单请求 CSRF 并增加跨站 `Origin` 校验；补齐 `writeGlobalConfig()` 入参校验与原子落盘、路径/JSON 体 HTTP `400` 边界及 `mtimeMs` 模块缓存键。
> - **托管 `web` Hub 防孤儿泄漏、脱敏与探活诊断（Issue #2）**：冷启失败在 `finally` 彻底回收子进程树（Windows `taskkill /T /F`、POSIX 进程组终止），叠加静态 `package.json` 预检与动态 `404` 早停实现秒级快速失败；错误日志尾部统一脱敏 `?token=` 与 `Bearer` 密钥；探活保留 `401`/`403`/`404` 真实状态码并通过脱敏后的 `hub_diagnostics` 透出。
> - **并发状态机、持久会话与 CLI Worker 修复（Issue #4）**：纯 Hub 批量 `wait: true` 结算后自动并发补查完整 `result` 正文；消除持久会话 `SESSION_BUSY` 竞态与关闭期句柄泄漏；`runOnce` 仅在确认 `404` 时释放 `cwd` 锁，全链路精确绑定当次接单的 `hubInfo`；修复 `src/cli-workers.mjs` 多字节中文跨 chunk 乱码、无末尾 `\n` 丢末行与 Grok `_msgText` 回退被吞，并清理 `v0.6.0` 默认值文档残留。
> - **延续 `v0.6.0` 架构**：DSH `0.3.x` / React 19.3 / Node 24.22.3+ 适配、Standalone 与 `ds-flash`/`ds-pro` 转发代理退役（四端直调 MCP）、命名自定义档位（`custom_tiers`）及托管无头 Web Hub（`v0.4.0`）。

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
        <strong>子 Agent A（DeepSeek 小鲸鱼 Worker）</strong>—— 运行在 DeepSeek Harness 中的 <code>flash</code> / <code>pro</code> 与按需点名的 <code>custom_tiers</code> 专职子代理。负责并发只读审计、按需拉起托管 Web Hub、多轮持久会话排查与 Windows Worktree 隔离改动；干完活举起 <code>✓ VERDICT: PASS</code> 交差，超长细节自动落档至 <code>.dsh-reports/</code>。
      </p>
      <details>
        <summary>查看 Crew 原创徽章（DSH-CREW-X &amp; Agent A）</summary>
        <p align="center"><img src="docs/assets/mascot-emblem.jpg" alt="DSH Crew X 原创徽章" width="75%" /></p>
      </details>
    </td>
  </tr>
</table>

---

## 快速上手

### 1. 安装到 DeepSeek Harness

```bash
dsh plugin --profile web add dsh-crew-x
```

*（开启 `v0.4.0+` 托管无头 Web Hub 后，日常无需手动挂着 `dsh web` —— 派活时按需冷启、空闲自动下班；仅在需要打开控制面板配置时执行 `dsh web` 即可。）*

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
<summary>备选：从源码构建本地链接 / 本地运行</summary>

**本地源码开发构建：**

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
dsh plugin --profile web add link:/path/to/dsh-crew-x
dsh web
```

**为托管 `web` profile 启用 WorkBuddy：** 若托管 Web Hub 需要走 WorkBuddy 渠道，请先在 `web` profile 下安装一次对应 Provider 插件：

```bash
dsh plugin --profile web add dsh-connect-workbuddy
```

**不再提供 Standalone 回退（自 v0.6.0 起）：** DSH 模型路由派发必须连接可达的 DSH Hub（`hub_target: "auto"` 且 `hub_auto_start: true` 会按需拉起托管无头 Web Hub）。没有任何可达 Hub 且关闭 `hub_auto_start` 时，派发以 `HUB_UNAVAILABLE` 失败关闭。外部 CLI Worker（`worker: "agy"` / `"grok"`）完全不需要 Hub。`~/.config/dsh-crew/.env` 中的 `DEEPSEEK_API_KEY` 仅用于多模态 / 自定义 Provider 集成（参考 `.env.example`），不用于 Hub 派发。

</details>

> [!IMPORTANT]
> **兼容性与升级说明：**
> - **DSH 宿主适配范围：** 当前实测适配 **DSH `0.3.0-rc.3` ~ `0.3.x`**（`engines.dsh`: `>=0.3.0-rc.3 <0.4.0-0`），**React 19.3**（`^19.3.1`）与 **Node.js `^24.22.3 || >=26.13.1`**。本版本不再支持 DSH `0.1.x`–`0.2.x` 系列。
> - **破坏性变更（v0.6.0）：** Standalone 执行已退役 —— 不再接受 `mode: "standalone"`（仅 `auto | hub`），仍带该值的 `config.json` 会在读写时归一化为 `auto`。无任何可达 Hub 且 `hub_auto_start: false` 时，DSH 模型路由派发以 `HUB_UNAVAILABLE` 失败关闭，不再降级为独立子进程。外部 CLI Worker（`worker: "agy"` / `"grok"`）不受影响。
> - **禁止与原版混用：** 请勿在同一宿主内同时启用 `@zseven-w/dsh-crew` 与 `dsh-crew-x`，避免 MCP 工具名冲突。
> - **默认守卫：** `stall_timeout_sec` 默认 `180`，`on_approval` 默认 `'abort'`（遇审批快断并返回 `approval_required`，传 `'wait'` 可继续等待）。
> - **升级到 v0.6.0（从 v0.5.x / DSH 0.2.x）：** 请先将 DSH 升级至 `0.3.0-rc.3+`，更新 `dsh-crew-x` 后**重跑安装器**（`node src/install/cli.mjs all`，或设置面板的「更新」按钮），安装器会自动备份并清理残留的 `ds-flash` / `ds-pro` 代理文件，同时同步四端直调 Playbook（`config.json` 中旧的 `mode: "standalone"` 会自动归一化为 `"auto"`）。若仍需停留在 DSH `0.2.x`，请锁定使用 `dsh-crew-x@0.5.0`。
> - **从 pre-v0.3.0 升级必看：** `dsh_run_worker` 与 `dsh_spawn_worker` 已合并为 `dsh_swarm_worker`（`task` vs `tasks[]`、`wait: false|true`），`dsh_worker_result` 不再接受等待参数。**请重跑安装器**（`node src/install/cli.mjs all`，或设置面板的「更新」按钮），以自动清理两条失效白名单并补入 `dsh_swarm_worker`。

---

## 可视化控制面板与实机演示

`dsh-crew-x` 原生挂载于 **DSH 设置面板**，集模型绑定与自定义挡位、Hub 路由策略、持久会话池与多工作区实时看板于一体（以下均为 `dsh web` 实机录制与截图）：

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/demo-custom-tiers.gif" alt="实机演示 — 自定义档位探针与托管 Hub 路由切换" width="100%" />
      <p align="center"><sub><strong>自定义档位探测与 Hub 路由</strong> — 浏览 <code>flash</code> / <code>pro</code> 与命名 <code>custom_tiers</code>，一键发起 tool-call 探针验证，并切换正交 <code>hub_target</code> 路由策略。</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/demo-live-dispatch.gif" alt="实机演示 — Worker 任务看板并发扇出实时进度" width="100%" />
      <p align="center"><sub><strong>实时并发扇出看板</strong> — 同工作区并行派发多个只读任务（含 <code>minimax-m4</code> 等自定义档位），在任务看板实时观察进度、Token 消耗与结算状态。</sub></p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="docs/assets/hero-dispatch.png" alt="DSH Crew X 模型绑定与自定义档位" width="100%" />
      <p align="center"><sub><strong>模型绑定与自定义档位</strong> — 内置 <code>flash</code> / <code>pro</code> 与最多 64 个命名档位，支持逐行连通性探针。</sub></p>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/assets/hero-hub-routing.png" alt="DSH Crew X 执行模式与 Hub 路由卡片" width="100%" />
      <p align="center"><sub><strong>执行模式与 Hub 路由</strong> — 配置 <code>hub_target</code>（<code>auto</code> / <code>desktop</code> / <code>web</code>）、空闲自动关停、启动超时与实时发现地址。</sub></p>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/assets/hero-sessions.png" alt="DSH Crew X 活跃持久会话与任务看板" width="100%" />
      <p align="center"><sub><strong>持久会话池与任务看板</strong> — 活跃会话池、<code>↻ 会话 #轮次</code> 徽章与按工作区聚合的任务状态追踪。</sub></p>
    </td>
  </tr>
</table>

---

## 核心能力

`dsh-crew-x` 基于 [**ZSeven-W/dsh-crew**](https://github.com/ZSeven-W/dsh-crew)（`0.1.0-rc.15`）硬分叉演进，面向重度多轮研发、多模型路线编排、并行代码审计与 Windows 桌面环境进行了全面工程硬化。

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>自定义模型挡位（<code>custom_tiers</code>）</strong><br />
      在面板管理最多 64 个 <code>{ id, provider, model, preset }</code> 命名路由（ID 大小写不敏感唯一、逐行探针），并入 Issue #1 严格配对白名单、入口 Phase 0 <code>INVALID_TIER</code> 拦截及免重启热更新（<code>explicit_opt_in: true</code>）。
    </td>
    <td width="50%" valign="top">
      <strong>托管无头 Web Hub 与正交路由</strong><br />
      通过 <code>hub_target</code>（<code>auto</code> / <code>desktop</code> / <code>web</code>）灵活定位 Hub。全机互斥锁 <code>hub-boot.lock</code> 串行防撞车，空闲默认 <code>300s</code> 自动关停，<code>503 HUB_SHUTTING_DOWN</code> 触发客户端自动重试与路由重解析。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>统一正交派发与零轮询监听</strong><br />
      单一工具 <code>dsh_swarm_worker</code> 覆盖单任务与原子批量扇出（<code>task</code> vs <code>tasks[]</code>）；<code>wait: false</code> 配合 <code>scripts/dsh-watch.mjs</code> 消费 <code>GET /jobs/wait</code> 长轮询，结算瞬间仅以单行 <code>&lt; 150</code> 字符 JSON 唤醒宿主。
    </td>
    <td width="50%" valign="top">
      <strong>可选持久会话（Persistent Sessions）</strong><br />
      通过 <code>persistent: true</code> 将子代理与 DSH Hub 会话 1:1 绑定，内置单调 <code>turnEpoch</code> 看门狗、空闲自动回收（<code>1–1440m</code>）、Hub URL 钉死以及 <code>dsh_session_close</code> 墓碑销毁。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5 组正交弹性守卫</strong><br />
      按需组合 <code>stall_timeout_sec</code>（<code>180s</code>）、<code>on_approval</code>（<code>abort</code>）、<code>max_steps</code>、<code>max_output_tokens</code> 与 <code>inline_max_chars</code>。停滞或触发审批时快速中止并保留现场，告别无限期挂起。
    </td>
    <td width="50%" valign="top">
      <strong>按字符索引落档</strong><br />
      超过 <code>inline_max_chars</code>（默认 <code>50000</code>；<code>0</code> 强制落档）的输出自动写入 <code>&lt;cwd&gt;/.dsh-reports/</code>，向主模型仅回传紧凑摘要、1-based <code>report_index</code> 标题行号目录与 <code>tail_summary</code>。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>4 档沙盒与 Windows 全链路加固</strong><br />
      逐任务指定最小权限（<code>read-only</code> / <code>workspace-write</code> / <code>auto</code> / <code>full-access</code>）并受 <code>DSH_CREW_MAX_PERMISSION</code> 约束；Windows 遇 <code>Win32 5</code> ACL 拒绝（含紧随 <code>approval/asked</code>）自动迁入 <code>%TEMP%</code> Worktree 续跑，并全量禁用不安全 shell 展开。
    </td>
    <td width="50%" valign="top">
      <strong>严格类型工程护栏与双端 CI</strong><br />
      前端全量严格 TypeScript（<code>0</code> 处 <code>any</code>），后端 44 个 <code>.mjs</code> 启用 <code>// @ts-check</code>，12 份四端文档单源模板校验，接入 Ubuntu + Windows 双平台 CI（<code>492</code> 条单测 + tarball 冒烟门禁）。
    </td>
  </tr>
</table>

<details>
<summary><strong>完整对比：原版 <code>ZSeven-W/dsh-crew</code> vs. 增强版 <code>dsh-crew-x</code></strong></summary>

| 能力维度 | 原版 `ZSeven-W/dsh-crew` | 增强版 `dsh-crew-x` |
|---|---|---|
| **挡位与路由白名单** | 仅固定 `flash` / `pro` | `flash` / `pro` + 最多 64 个 `custom_tiers`，Issue #1 精确配对白名单与热更新 |
| **Hub 生命周期与路由** | 固定 Desktop 回环端口（`3080`） | 原子 `hub.json` + 托管无头 Web Hub（`hub-boot.lock`、空闲自退、`503` 重试） |
| **会话生命周期** | 纯无状态（One-shot） | 可选持久会话（`persistent: true`），1:1 绑定、空闲回收与 `turnEpoch` 看门狗 |
| **派发与等待模型** | 多工具重叠 + 手动轮询 `status` | 统一 `dsh_swarm_worker` + 事件驱动 `/jobs/wait` 与 `dsh-watch.mjs`（`< 150` 字符唤醒） |
| **模型目录与探针** | 手写 `config.json` | 可视化 Provider/模型下拉目录、自定义 ID 与逐行 tool-call 连通性探针 |
| **沙盒与 Windows ACL** | 全局模式，受限目录报 `Win32 5` | 4 档逐任务权限 + 权限天花板 + `%TEMP%\dsh-crew-worktrees` 降级 + `win-spawn.mjs` |
| **结果输出管理** | 大段原始报告全量回传 | 按字符阈值落档（`inline_max_chars: 50000`）+ 1-based `report_index` + `tail_summary` |
| **并发与目录锁** | 同工作区严格串行 | 反查自愈排他写锁（5 处泄漏路径全闭合）+ `allow_concurrent_cwd` 并行只读扇出 |
| **停滞与预算守卫** | 卡死或循环失控时无限挂起 | `stall_timeout_sec`（`180s`）、`on_approval`、`max_steps`、`max_output_tokens` 与有界 5s `dispose()` |

</details>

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

### 2. 显式按需调用自定义挡位（`custom_tiers`）

日常默认保持 `flash` / `pro`，当需要指定某个已配置的自定义模型路线时显式传入：

```jsonc
// 1. 先通过 dsh_worker_config({}) 查询已配置的自定义档位列表
// -> custom_tiers: [{ id: "minimax-m4", provider: "workbuddy", model: "minimax-m4", preset: "default", explicit_opt_in: true }]

// 2. 显式传入自定义档位名（会在入口 Phase 0 做 fail-closed 白名单校验）
{
  "task": "检查 src/mcp/swarm-dispatch.mjs 边界分支并给出 VERDICT",
  "tier": "minimax-m4",
  "effort": "high",
  "permission": "read-only",
  "wait": true
}
```

### 3. 跨轮次持久会话调试

在 **DSH Hub + Antigravity** 下可用（在设置面板或通过 `dsh_worker_config({ persistent_sessions: true })` 开启）。完整上下文与工具轨迹跨轮保留，任务收尾时显式销毁：

```jsonc
// 第 1 轮 — dsh_swarm_worker：开启持久会话并定位根因（此形态 wait 默认 true）
{ "task": "定位 src/hub/persistent-runner.mjs 中偶发超时的竞态原因", "tier": "pro", "persistent": true }
// -> 返回 { session_id: "session-9b1c4f8a-...", turnIndex: 1 }

// 第 2 轮 — dsh_swarm_worker：复用同一会话实施修复（无需重读仓库）
{ "session_id": "session-9b1c4f8a-...", "task": "补充 turnEpoch 守卫并运行测试套件" }

// 第 3 轮 — dsh_session_close：销毁句柄并写入墓碑（后续复用返回 SESSION_CLOSED）
{ "session_id": "session-9b1c4f8a-..." }
```

### 4. 托管无头 Web Hub 与 Windows 桌面端弹性适配

- **按需拉起托管 Hub：** 默认 `hub_target: "auto"`、`hub_auto_start: true` 时，优先复用 DSH Desktop（`hub.json`），未检测到则冷启全机唯一无头 `dsh --profile web --no-open --port 0`（`managed-hub.json`），空闲超过 `hub_idle_shutdown_sec`（`300s`）自动关停。
- **动态端口零配置热重连：** DSH Hub 原子更新 `~/.config/dsh-crew/hub.json`，MCP 客户端通过 CAS 自动切流，并将已派发任务与持久会话钉死在原 Hub URL 上绝不中途迁移。
- **Windows ACL 智能 Worktree 降级：** `permission: "auto"` 遇到目录权限受限（`SetNamedSecurityInfoW` / `Win32 5`，即使模型随后发出 `approval/asked` 提权请求）时，自动在 `%TEMP%\dsh-crew-worktrees\<id>` 建立隔离 Worktree 并写入 `.degradation.json`，返回 `worktree_path`、`isolation: "git-worktree"` 与 `degraded_from`。

---

## 参考手册

### 7 个 MCP 工具一览

| 工具名称 | 功能定位 | 核心入参 |
|---|---|---|
| `dsh_swarm_worker` | 统一派发：单任务或批量，阻塞或异步 | `task` \| `tasks[]`, `wait`, `tier`, `effort`, `worker`, `cwd`, `timeout_seconds`, `allow_concurrent_cwd`, `permission`, `preset`, `inline_limit`, `inline_max_chars`, `full_reply`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `persistent`, `session_id` |
| `dsh_worker_status` | 查看实时 Hub / CLI 任务与自愈目录锁 | *（无参数）* |
| `dsh_worker_result` | 纯瞬时读取已结算任务（含 `report_index`），永不等待或轮询 | `job_id`, `inline_limit`, `inline_max_chars`, `full_reply` |
| `dsh_worker_cancel` | 软取消 + 有界 5s 清理 + 释放目录锁 | `job_id` |
| `dsh_worker_config` | 读取配置与只读 `custom_tiers`，或动态覆盖会话默认配置 | `persistent_sessions`, `default_tier`, `default_effort`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `reset` |
| `dsh_worker_probe` | 无副作用测试模型路由 tool-call 连通性 | `tier`, `provider`, `model` |
| `dsh_session_close` | 显式销毁持久会话并记录墓碑 | `session_id` |

`dsh_swarm_worker` 用正交轴取代了多个重叠工具：

| 轴 | 取值 | 行为 |
|---|---|---|
| `task` / `tasks[]` | 单个字符串 / 数组 | 互斥二选一。批量项可按需覆盖顶层派发默认值。 |
| `wait` | `false`（默认）/ `true` | `false` 返回 `{ ok, jobs, job_ids, watch_cmd }`；`true` 以 ≤60s 切片等待并返回结果。 |
| `tier` | `flash` / `pro` / `<custom_id>` | Phase 0 快速失败校验（`INVALID_TIER`）。自定义档位仅在显式点名时使用；`tier_policy` 仍可钳制 `flash-only` / `pro-only`；`escalate_on_failure` 仅限单次阻塞 `flash` 任务。 |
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
  "mode": "auto",                                    // auto | hub
  "default_tier": "flash",                           // flash | pro
  "default_effort": "high",                          // off | high | max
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
  "inline_max_chars": 50000,                         // >0 阈值 | 0 强制落档 | -1 禁止落档
  "hub_target": "auto",                              // auto | desktop | web（先去哪找 Hub）
  "hub_auto_start": true,                            // 是否允许按需冷启托管 Web Hub
  "hub_idle_shutdown_sec": 300,                      // 托管 Hub 空闲自动关停秒数（0 关闭）
  "hub_profile": "web",                              // 传给 dsh --profile <name> --no-open --port 0
  "hub_boot_timeout_sec": 60                         // 等待托管 Hub 就绪的秒数（1–120）
}
```

> **提示（无人值守长耗时任务）：** 向 DSH 派发明确需要长时间运行的无人值守任务时，建议放宽所有限制参数（例如将 `default_timeout_seconds` / `timeout_seconds` 调大至最高 `7200`，将 `stall_timeout_sec` 设为 `0` 或更大的窗口，保持 `max_steps: null`、`max_output_tokens: null` 等），避免正常的长耗时工作被提前中止。

#### Hub 路由（`hub_target` 与托管 Web Hub）

| 键 | 默认值 | 行为 |
|---|---|---|
| `hub_target` | `auto` | `auto` 先看 DSH Desktop 的发现记录（`hub.json` / `hub_url`），找不到再按需拉起托管的 Web Hub；`desktop` 只钉 Desktop / 手动起的 Hub，永不自动启动；`web` 仅使用托管无头 Web Hub（`managed-hub.json` / 按需冷启）或显式 `DSHPLUGIN_CREW_HUB` 覆盖，绝不路由到 Desktop（`hub.json`）或 `hub_url`。 |
| `hub_auto_start` | `true` | 权限位：派发是否允许冷启一个托管的 `dsh --profile <profile> --no-open --port 0`。关闭后只用已运行的 Hub，且没有任何可达 Hub 时报以 `HUB_UNAVAILABLE` 失败关闭（standalone 回退已在 v0.6.0 退役）。 |
| `hub_idle_shutdown_sec` | `300` | 自动拉起的托管 Hub 空闲多少秒后自行退出；仅在无活跃等待者、无运行中任务且无活跃持久会话时计时。填 `0` 永不自动关停。 |
| `hub_profile` | `web` | 冷启托管 Hub 时传给 `dsh --profile <name> --no-open --port 0` 的 profile 名，必填。 |
| `hub_boot_timeout_sec` | `60` | 等待托管 Hub 就绪的最长秒数，超时按「Hub 不可达」（`retryable`）上报。 |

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
node scripts/sync-host-docs.mjs --check
npx tsc -p tsconfig.client.json --noEmit
npx tsc -p tsconfig.check.json --noEmit
npm run build && git diff --exit-code lib/
npm test   # Windows 下执行：node --test --test-isolation=none tests/*.test.mjs
npm run smoke:cwd
node scripts/verify-wpc9-guardrails.mjs
node scripts/verify-wpc10-client.mjs
node scripts/verify-wpc14-proc-endpoints.mjs
npm run smoke:mcp
npm run smoke:pack
```

</details>

---

## 致谢与开源许可

本项目基于 **[MIT 许可证](LICENSE)** 开源。

- **上游原项目：** Copyright (c) 2026 [ZSeven-W/dsh-crew](https://github.com/ZSeven-W/dsh-crew)（`0.1.0-rc.15`）—— 衷心致谢原作者设计了简洁优雅的 `Host ↔ MCP ↔ DSH Hub` 三端调度协议。
- **增强分叉版：** Copyright (c) 2026 [xiaobaijiadepugongyingpai-coder](https://github.com/xiaobaijiadepugongyingpai-coder)。
