<p align="center">
  <img src="docs/assets/hero-banner.jpg" alt="DSH Crew X — DeepSeek Harness 多代理编排插件" width="100%" />
</p>

<h3 align="center">把具体读写任务、并发审计与多轮排查，从 Claude Code / Codex / Antigravity / Grok 派给 DeepSeek Harness Worker</h3>

<p align="center">
  主代理专注架构与拍板，Worker 承接具体读写改码（可搭配自建 Git Worktree 并发）、只读审计与多轮排查。可绑定 <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness (DSH)</a> 中已注册的模型路由，内置托管无头 Web Hub、5 组快断守卫与 Windows Worktree 隔离。
</p>

<p align="center">
  <sub><strong>v0.8.0</strong> — DSH <code>0.3.x / 0.4.x</code> 双轨兼容、Cordis 4.3 与 Workspace v3 适配、WorkBuddy / <code>opencode-go</code> 双兼容探针、静态上下文瘦身超 50%（<strong>14,196 字符</strong>）与默认折叠 <code>available_providers_summary</code> · <a href="CHANGELOG.md">更新日志</a></sub>
</p>

<p align="center">
  <a href="README.md">English</a> &nbsp;·&nbsp;
  <a href="README.zh.md"><strong>简体中文</strong></a>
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
  <a href="#30-秒上手">上手</a> &nbsp;·&nbsp;
  <a href="#它替你省下什么">优势</a> &nbsp;·&nbsp;
  <a href="#实机运行效果">演示</a> &nbsp;·&nbsp;
  <a href="#核心能力">核心能力</a> &nbsp;·&nbsp;
  <a href="#适合谁使用">对比</a> &nbsp;·&nbsp;
  <a href="#架构总览">架构</a> &nbsp;·&nbsp;
  <a href="#实战工作流">工作流</a> &nbsp;·&nbsp;
  <a href="#常见问题与排查">FAQ</a> &nbsp;·&nbsp;
  <a href="#参考手册">MCP 参考</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">更新日志</a>
</p>

---

## 30 秒上手

> **需要：** DSH `0.3.0-rc.3 ~ 0.4.x`、Node.js `^24.22.3 || >=26.13.1` 与 React `^19.3.1`。

> [!NOTE]
> 仍停留在 DSH `0.2.x` 的用户请锁定 `dsh-crew-x@0.5.0`。请勿在同一宿主内同时启用 `@zseven-w/dsh-crew`（MCP 工具名会冲突）。

### 1. 安装插件到 DeepSeek Harness

```bash
dsh plugin --profile web add dsh-crew-x
```

### 2. 接入 Claude Code / Codex / Antigravity / Grok

- **推荐（UI 一键接入）：** 运行一次 `dsh web`，打开 **设置 → DSH Crew X → 集成（Integrations）**，点击对应宿主旁的 **安装**（升级后点 **更新**），然后关闭 `dsh web` 即可。
- **源码 / 无头 CLI：** 在克隆的仓库目录中执行：
  ```bash
  node src/install/cli.mjs all
  # 或按需接入单个宿主：
  node src/install/cli.mjs agy --agy-permissions=safe  # Antigravity（自动放行 4 项安全查询工具，写入 timeoutSeconds: 7200）
  node src/install/cli.mjs claude --statusline        # Claude Code（安装 statusline.sh；claude-hud 请执行 cli.mjs hud）
  node src/install/cli.mjs codex                      # OpenAI Codex CLI（tool_timeout_sec = 7200）
  node src/install/cli.mjs grok                       # Grok Build CLI
  ```

完成！默认开启 **托管无头 Web Hub**，派活时按需冷启 `dsh --profile web`、空闲 `300s` 自动关停，日常无需手动挂着 `dsh web`。

<details>
<summary><strong>源码构建、扩展 Provider 插件与升级说明</strong></summary>

**本地源码开发构建：**

```bash
git clone https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x.git
cd dsh-crew-x
pnpm install
npm run build
dsh plugin --profile web add link:/path/to/dsh-crew-x
dsh web
```

**搭配其他 Provider 扩展插件使用托管 Web Hub：** 安装在 `web` profile 下的任意 Provider 扩展插件都会被设置面板自动发现，并可直接绑定到 `flash`/`pro` 或 `custom_tiers`。若在托管无头 Web Hub 模式下使用其他 DSH Provider 插件，只需在 `web` profile 中安装一次对应插件（例如 `dsh plugin --profile web add <provider-plugin>`），随后点击 **探测** 验证工具调用可用性。

**不再提供 Standalone 回退（自 v0.6.0 起）：** DSH 模型路由派发必须连接可达的 DSH Hub（`hub_target: "auto"` 且 `hub_auto_start: true` 会按需拉起托管无头 Web Hub）。没有任何可达 Hub 且关闭 `hub_auto_start` 时，派发以 `HUB_UNAVAILABLE` 失败关闭。外部 CLI Worker（`worker: "agy"` / `"grok"`）完全不需要 Hub。`~/.config/dsh-crew/.env` 中的 `DEEPSEEK_API_KEY` 仅服务于内置原生 DeepSeek VL 视觉桥接（自定义 OpenAI 兼容 Provider 使用 `config.json` 中各自的 `api_key`，Hub 派发从不读取该键；详见 `.env.example`）。

**兼容性与升级说明：**
- **DSH 宿主适配范围：** 当前实测适配 **DSH `0.3.0-rc.3` ~ `0.4.x`**（`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`），**React 19.3**（`^19.3.1`）与 **Node.js `^24.22.3 || >=26.13.1`**。本版本不再支持 DSH `0.1.x`–`0.2.x` 系列。
- **破坏性变更（v0.6.0）：** Standalone 执行已退役 —— 不再接受 `mode: "standalone"`（仅 `auto | hub`），仍带该值的 `config.json` 会在读写时归一化为 `auto`。
- **v0.2.2 默认值变更（v0.3.1+ 更新）：** `stall_timeout_sec` 默认 `180`，`on_approval` 默认 `'abort'`（无人值守 `read-only` 任务可传 `'deny'` 在带内自动拒绝越权升级，或 `'wait'` 保持等待审批）。
- **从 v0.5.x / DSH 0.2.x 升级：** 请先将 DSH 升级至 `0.3.0-rc.3+`，更新 `dsh-crew-x` 后**重跑安装器**（设置面板的「更新」按钮，或在源码目录执行 `node src/install/cli.mjs all`），安装器会自动备份并清理残留的 `ds-flash` / `ds-pro` 代理文件，同时同步四端直调 Playbook。仍需停留在 DSH `0.2.x` 的用户请锁定 `dsh-crew-x@0.5.0`。
- **从 pre-v0.3.0 升级：** `dsh_run_worker` 与 `dsh_spawn_worker` 已合并为 `dsh_swarm_worker`（`task` vs `tasks[]`、`wait: false|true`），`dsh_worker_result` 不再接受等待参数。请重跑安装器以更新宿主白名单。

</details>

---

## 它替你省下什么

| 你的痛点 | `dsh-crew-x` 的做法 |
|---|---|
| 报告回传两难：全量撑爆上下文，摘要还得再读一遍 | 提供**双模式可选回传**：**摘要 + 1-based `report_index` 落档**（任意正数 `inline_max_chars`，默认 `50000`，传 `0` 强制落档，写入 `<cwd>/.dsh-reports/`），**或全量直回**（`full_reply: true` 内联返回正文；传 `inline_max_chars: -1` 在 `done` 成功任务上可连落档文件一并跳过，非 `done` 任务仍保留诊断落档） |
| 想并发跑多个审计或并行改码 | 一次 `tasks[]` 批量派发、原子目录锁、通过 `dsh-watch.mjs` 零轮询唤醒结算——既可同仓并发只读审计，也可搭配 Git Worktree / 分支并发派发读写任务 |
| 想按任务灵活调度 DSH 中已注册的各类模型 | 自动读取 DSH 实例内已注册的内置路由及其他 Provider 扩展插件注册的路由，绑定到 `flash`/`pro` 或最多 64 个命名 `custom_tiers`；每行 **探测** 按钮可提前验证该路由能否实际执行工具调用 |
| 多轮排查每轮重读仓库 | 可选持久会话（`persistent: true`），对话与工具历史跨轮保持温热 |
| Windows 权限报错直接失败 | `permission: "auto"` 自动降级到 `%TEMP%\dsh-crew-worktrees\<id>` 隔离 Git Worktree |
| Worker 卡死 / 等审批 | 停滞、审批、步数、token、落档 5 组守卫快断并保留部分状态 |

---

## 实机运行效果

<p align="center">
  <img src="docs/assets/demo-live-dispatch.gif" alt="实机演示 — Worker 任务看板并发扇出实时进度" width="82%" />
  <br />
  <sub><strong>实时并发扇出看板</strong> — 并行派发多个只读审计或具体读写任务（搭配 Git Worktree 可并发读写，含自定义档位），在任务看板实时观察进度、Token 消耗与结算状态。</sub>
</p>

<p align="center">
  <sub>如果它帮你省下了宝贵的主上下文，欢迎点个 <a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/stargazers">⭐ Star</a> · 疑问讨论：<a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/discussions">Discussions</a> · 问题反馈：<a href="https://github.com/xiaobaijiadepugongyingpai-coder/dsh-crew-x/issues">Issues</a></sub>
</p>

<details>
<summary><strong>更多演示与界面截图 — 自定义档位探针、Hub 路由与持久会话</strong></summary>

<p align="center">
  <img src="docs/assets/demo-custom-tiers.gif" alt="实机演示 — 自定义档位探针与托管 Hub 路由切换" width="82%" />
  <br />
  <sub><strong>自定义档位探测与 Hub 路由</strong> — 浏览 <code>flash</code> / <code>pro</code> 与命名 <code>custom_tiers</code>，一键发起 tool-call 探针验证，并切换正交 <code>hub_target</code> 路由策略。</sub>
</p>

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

</details>

<details>
<summary><strong>v0.8.0（及 v0.7.1 / v0.7.0 / v0.6.1）更新说明 — DSH 0.3–0.4 双轨兼容、Cordis 4.3 与 Workspace v3 适配、双兼容探针及静态上下文瘦身超 50%</strong></summary>

> [!IMPORTANT]
> **`v0.8.0`（DSH `0.3.x / 0.4.x` 双轨兼容与上下文瘦身）：** `engines.dsh` 扩展为 `>=0.3.0-rc.3 <0.5.0-0` 并新增 `exports["./icon"]`。修复 Cordis 4.3 `{ prepend: true }` 提问交接（`worker-question.mjs`）、`fireTurnWatchdog` `kind: 'hook'`、非空 `imageRequestTarget` 与原生多模态跳过转写、`workspace/session-stop` 优雅释放（含 `-wt` `dshSessionId`、`resumeInFlight` 及运行中 one-shot）、当前启动脱敏日志 `version-mismatch` 诊断，以及 `provider-probe` 双兼容探测（首次省略 `sessionId` 兼容 `dsh-connect-workbuddy@5.43.6+`，失败未超时回退唯一 `sessionId` 重试一次兼顾 `opencode-go` / Issue `#11`）。落地全部 5 项 P2 增强（`agentTeams` 隔离、Workspace v3 可选 `workspace_id`、异步 `readEvents()` 兼容迁移、无 `trust` 内置 Preset 本地化、`./icon` 导出）；7 个 MCP Schema（`7,403` 字符）+ `templates/playbook.core.md`（`6,793` 字符）合并瘦身至 **14,196 字符**（约 3.5k tokens，砍半以上）并补入 `SESSION_BUSY` 持久会话并发指引；`dsh_worker_config({})` 默认折叠 `available_providers` 为紧凑 `available_providers_summary`（传 `include_providers: true` 展开全量列表）。详情见 [CHANGELOG.md](CHANGELOG.md)。

> [!IMPORTANT]
> **`v0.7.1`（协议层加固、摘要解析增强与全量文档对齐）：** 修复 `dsh_swarm_worker` 顶层 MCP Zod 静默剥离 `provider`/`model` 导致绕过 `M-03` 的漏洞（`.passthrough()`）；增强 `summary-parser.mjs` 容忍前导短开场白（`<= 8` 行 / `<= 600` 字）与围栏摘要，并将 `appendSummaryContract()` 幂等检测收紧为行首 `KEY:` 契约头；`finalizeWorkerResult` 在 `report_path` 分支对旧 Hub 误标 `summary_missing: true` 兜底重解析；同步校准全部四端宿主文档、双语 UI 文案、模板与 6 张 SVG 图表。详情见 [CHANGELOG.md](CHANGELOG.md)。

> [!IMPORTANT]
> **`v0.7.0`（全量安全、并发与 UX 加固版本）：** 整合社区 PR `#7`/`#8`/`#10`（感谢 `@Minervaowl7`）并完成 108 项审计修复，覆盖安全边界、Hub 并发状态机、Windows 安全派生、四端安装器（恢复 Codex `[mcp_servers.dsh-crew]` 注册）与 React 19 面板。核心特性：`on_approval: "deny"` 与 `preset_readonly`、流式活跃度喂狗（`agent/assistant-stream`）、精确 `Origin` 主机端口校验、`dsh_worker_probe` 强制 `allowAutoStart: false`、`dsh_swarm_worker` 禁止直传 `provider`/`model`（`M-03`）、`report_dir` 相对路径校验（`M-04`）及 Windows `smoke:pack` CI 门禁。完整条目见 [CHANGELOG.md](CHANGELOG.md)。

> [!IMPORTANT]
> **`v0.6.2`（基于 `v0.6.1` 的维护补丁）：** 从打包产物 `lib/server.mjs` 中剔除未使用的 `ajv`（`new Function`），体积减少 ~282 KB 并彻底消除 `dshmarket` 的 `dynamic-code` 误报；修复 `findUsableBash()` 在 `windows-latest` CI 上的测试隔离问题；全面升级中英文 README 与 `dshmarket` 展示素材，补齐 8 个社区健康文件。零运行时行为变化。

> [!IMPORTANT]
> **`v0.6.1` 为 `v0.6.0` 的安全边界与运行时稳定性加固版本**（完整修复 Issues `#2`、`#3`、`#4`；仍要求 DSH `>=0.3.0-rc.3 <0.4.0-0`、React `^19.3.1` 与 Node `^24.22.3 || >=26.13.1`，停留在 DSH `0.2.x` 的用户请锁定 `dsh-crew-x@0.5.0`）。
> - **Hub HTTP 安全边界加固（Issue #3）**：将 `auth: 'anonymous'` 收紧至仅 MCP 与监听器必需的 5 条路由（`/ping`、`/jobs*`、`/sessions*`、`/providers`、`/worker-probe`），其余 8 条 Web 设置面板管理路由交还 DSH `0.3.x` 宿主鉴权（前端 `fetch` 统一携带 `credentials: 'same-origin'`）；封堵 `POST /jobs/:id/cancel` 简单请求 CSRF 并增加跨站 `Origin` 校验；补齐 `writeGlobalConfig()` 入参校验与原子落盘、路径/JSON 体 HTTP `400` 边界及 `mtimeMs` 模块缓存键。
> - **托管 `web` Hub 防孤儿泄漏、脱敏与探活诊断（Issue #2）**：冷启失败在 `finally` 彻底回收子进程树（Windows `taskkill /T /F`、POSIX 进程组终止），叠加静态 `package.json` 预检与动态 `404` 早停实现秒级快速失败；错误日志尾部统一脱敏 `?token=` 与 `Bearer` 密钥；探活保留 `401`/`403`/`404` 真实状态码并通过脱敏后的 `hub_diagnostics` 透出。
> - **并发状态机、持久会话与 CLI Worker 修复（Issue #4）**：纯 Hub 批量 `wait: true` 结算后自动并发补查完整 `result` 正文；消除持久会话 `SESSION_BUSY` 竞态与关闭期句柄泄漏；`runOnce` 仅在确认 `404` 时释放 `cwd` 锁，全链路精确绑定当次接单的 `hubInfo`；修复 `src/cli-workers.mjs` 多字节中文跨 chunk 乱码、无末尾 `\n` 丢末行与 Grok `_msgText` 回退被吞，并清理 `v0.6.0` 默认值文档残留。
> - **延续 `v0.6.0` 架构**：DSH `0.3.x` / React 19.3 / Node 24.22.3+ 适配、Standalone 与 `ds-flash`/`ds-pro` 转发代理退役（四端直调 MCP）、命名自定义档位（`custom_tiers`）及托管无头 Web Hub（`v0.4.0`）。

</details>

---

## 认识一下 Crew

<table>
  <tr>
    <td width="38%" align="center" valign="middle">
      <img src="docs/assets/mascot-emblem.jpg" alt="DSH Crew X 原创徽章 — 主代理与子 Agent A" width="100%" />
    </td>
    <td width="62%" valign="middle">
      <h3>主代理 &times; DeepSeek 小鲸鱼 Worker</h3>
      <p>
        <strong>主代理（统筹指挥官）</strong>—— 你日常使用的 AI 编码宿主（<code>Claude Code</code>、<code>Codex</code>、<code>Antigravity</code> 或 <code>Grok</code>）。专注架构拆解、任务派发与结果拍板，主上下文始终保持清爽不爆仓。
      </p>
      <p>
        <strong>子 Agent A（DeepSeek 小鲸鱼 Worker）</strong>—— 运行在 DeepSeek Harness 中的 <code>flash</code> / <code>pro</code> 与按需点名的 <code>custom_tiers</code> 专职子代理。既能承接具体读写改码（搭配 Git Worktree / 分支可并发读写），也能并发只读审计、按需拉起托管 Web Hub、多轮持久会话排查及在 Windows ACL 受限时自动降级 Worktree 隔离；支持按需选择摘要落档至 <code>.dsh-reports/</code> 或全量直回。
      </p>
      <details>
        <summary>原创漫画海报（“Stop everything and applaud Subagent A!”）</summary>
        <p align="center"><img src="docs/assets/mascot-comic.jpg" alt="DSH Crew X 漫画 — 主代理为子 Agent A 鼓掌" width="85%" /></p>
      </details>
    </td>
  </tr>
</table>

---

## 核心能力

- **并发读写与双模式回传**：支持具体读写任务、并发审计及搭配 Git Worktree 并发读写；按需选择摘要落档或全量回传。
- **兼容 DSH 已注册的模型路由**：内置及扩展 Provider 插件注册的路由均可绑定 flash/pro 与最多 64 个命名自定义档位，支持逐行一键探针。
- **托管无头 Web Hub**：派发时按需冷启、空闲 300s 自动关停，日常无需手动挂着 dsh web。
- **可选持久会话**：多轮排查保持上下文温热，支持空闲自动回收与显式销毁。
- **5 组快断守卫与 Windows 隔离**：停滞/审批/步数/Token 快速止损，Windows 权限受限时自动降级至独立 Git Worktree。

<details>
<summary><strong>展开全部 8 项工程能力详解</strong></summary>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>自定义模型档位（<code>custom_tiers</code>）</strong><br />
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
      单一工具 <code>dsh_swarm_worker</code> 覆盖单任务与原子批量扇出（<code>task</code> vs <code>tasks[]</code>）；<code>wait: false</code> 配合 <code>scripts/dsh-watch.mjs</code> 消费 <code>GET /jobs/wait</code> 长轮询，结算瞬间以单行紧凑 JSON 唤醒宿主（自适应预算 <code>max(8192, jobs * 512)</code> 字符；<code>MIN_LINE_CHARS = 8192</code>）。
    </td>
    <td width="50%" valign="top">
      <strong>可选持久会话（Persistent Sessions）</strong><br />
      通过 <code>persistent: true</code> 将子代理与 DSH Hub 会话 1:1 绑定，内置单调 <code>turnEpoch</code> 看门狗、空闲自动回收（<code>1–1440m</code>）、Hub URL 钉死以及 <code>dsh_session_close</code> 墓碑销毁。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5 组正交弹性守卫</strong><br />
      按需组合 <code>stall_timeout_sec</code>（<code>180s</code>）、<code>on_approval</code>（<code>abort</code> / <code>deny</code> / <code>wait</code>）、<code>max_steps</code>、<code>max_output_tokens</code> 与 <code>inline_max_chars</code>。停滞或触发审批时快速中止（或通过 <code>deny</code> 下发 DSH <code>approval/policy: "never"</code> 原地自动拒绝并续跑），告别无限期挂起。
    </td>
    <td width="50%" valign="top">
      <strong>双模式结果回传（摘要落档 / 全量回传）</strong><br />
      按任务需要自由切换：既可落档至 <code>&lt;cwd&gt;/.dsh-reports/</code> 仅回传紧凑摘要、1-based <code>report_index</code> 与 <code>tail_summary</code>（任意正数 <code>inline_max_chars</code>，默认 <code>50000</code>，传 <code>0</code> 强制落档），也可全量直回（<code>full_reply: true</code> 内联返回正文；传 <code>inline_max_chars: -1</code> 在 <code>done</code> 成功任务上连落档文件一并跳过，非 <code>done</code> 任务仍写入诊断报告）。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>4 档沙盒与 Windows 全链路加固</strong><br />
      逐任务指定最小权限（<code>read-only</code> / <code>workspace-write</code> / <code>auto</code> / <code>full-access</code>）并受 <code>DSH_CREW_MAX_PERMISSION</code> 约束；Windows 遇 <code>Win32 5</code> ACL 拒绝（含紧随 <code>approval/asked</code>）自动迁入 <code>%TEMP%</code> Worktree 续跑，并具备 CVE-2024-27980 安全启动（全量禁用不安全 shell 展开）。
    </td>
    <td width="50%" valign="top">
      <strong>严格类型工程护栏与双端 CI</strong><br />
      前端全量严格 TypeScript（<code>0</code> 处 <code>any</code>），后端 <code>// @ts-check</code> 模块，4 份四端 Playbook 单源模板校验，接入 Ubuntu + Windows 双平台 CI（<code>794</code> 条单测 / 61 个测试文件 + 双端 tarball 冒烟门禁）。
    </td>
  </tr>
</table>

</details>

---

## 适合谁使用？

**适合你，如果你：**
- 使用 Claude Code / Codex / Antigravity / Grok 作为主代理，希望借助 DeepSeek Harness 并发消化具体读写改码（含搭配 Git Worktree 并发读写）、只读审计与排查任务
- 希望在设置面板里统一调度 DSH 已注册的各类模型（含官方及扩展 Provider 插件接入的模型），并一键验证工具调用可用性
- 希望按需在「摘要落档省上下文」与「全量直回免二次读盘」之间自由切换
- 在 Windows 下开发，希望目录 ACL 权限报错时自动降级隔离而不直接中止任务

**可以跳过，如果你：**
- 完全不使用 DeepSeek Harness（本插件依赖 DSH 运行时，并非独立 Agent 框架）
- 平时只跑单个短小任务 —— 宿主自带 subagent 更轻量
- 无法运行在 Node `^24.22.3 || >=26.13.1` 范围内（如 `< 24.22.3`、`25.x` 或 `26.0–26.13.0`），或停留在 DSH `0.2.x`（可锁定 `dsh-crew-x@0.5.0`）

<details>
<summary><strong>三方对比：宿主自带 Subagent vs. 原版 <code>ZSeven-W/dsh-crew</code> vs. <code>dsh-crew-x</code></strong></summary>

| 能力维度 | 宿主自带 Subagent | 原版 `ZSeven-W/dsh-crew` | 增强版 `dsh-crew-x` |
|---|---|---|---|
| **模型档位与路由** | 绑定宿主默认模型 | 仅固定 `flash` / `pro` | 兼容 DSH 已注册模型路由（内置及其他 Provider 插件），`flash` / `pro` + 最多 64 个 `custom_tiers` 与探针 |
| **Hub 生命周期** | 不适用（宿主内） | 固定 Desktop 回环端口（`3080`） | 原子 `hub.json` + 托管无头 Web Hub（`hub-boot.lock`、`300s` 空闲自退、`503` 重试） |
| **会话生命周期** | 因宿主而异 | 纯无状态（One-shot） | 可选持久会话（`persistent: true`），1:1 绑定、空闲回收与 `turnEpoch` 看门狗 |
| **派发与等待模型** | 因宿主而异 | 多工具重叠 + 手动轮询 `status` | 统一 `dsh_swarm_worker` + 事件驱动 `/jobs/wait` 与 `dsh-watch.mjs`（单行 JSON 唤醒，`MIN_LINE_CHARS = 8192`） |
| **沙盒与 Windows ACL** | 仅宿主沙盒 | 全局模式，受限目录报 `Win32 5` | 4 档逐任务权限 + 权限天花板 + `%TEMP%\dsh-crew-worktrees` 降级 + `win-spawn.mjs` |
| **结果输出管理** | 直接进主上下文 / 截断 | 大段原始报告全量回传 | 双模式可选：摘要 + 1-based `report_index` 落档（默认 `inline_max_chars: 50000` / `0`）**或**全量直回（`-1` / `full_reply: true`） |
| **并发与目录锁** | 因宿主而异 | 同工作区严格串行 | 反查自愈排他写锁 + `allow_concurrent_cwd` 并行只读扇出 + 搭配 Git Worktree 并发读写 |
| **停滞与预算守卫** | 有限 / 因宿主而异 | 卡死或循环失控时无限挂起 | `stall_timeout_sec`（`180s`）、`on_approval`、`max_steps`、`max_output_tokens` 与有界 5s `dispose()` |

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

### 1. 并发审计、读写任务与双模式回传

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/report-offload-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/report-offload-light.svg" />
    <img src="docs/assets/report-offload-light.svg" alt="全量回传与按字符索引落档对比" width="100%" />
  </picture>
</p>

同一仓库内并行扇出多个只读审计 Worker，并通过零轮询监听脚本等待结算；若是具体读写改码任务，传入 `permission: "workspace-write"`（或 `"auto"`）即可直接派发，需要同仓并行改码时可搭配独立 Git Worktree / 分支（为每个任务传入各自 worktree 的 `cwd`）：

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

### 2. 显式按需调用自定义档位（`custom_tiers`）

日常默认保持 `flash` / `pro`，当需要指定某个已配置的自定义模型路线时显式传入：

```jsonc
// 1. 先通过 dsh_worker_config({}) 查询已配置的自定义档位列表
// -> custom_tiers: [{ id: "my-tier", provider: "<provider>", model: "<model>", preset: "default", explicit_opt_in: true }]

// 2. 显式传入自定义档位名（会在入口 Phase 0 做 fail-closed 白名单校验）
{
  "task": "检查 src/mcp/swarm-dispatch.mjs 边界分支并给出 VERDICT",
  "tier": "my-tier",
  "effort": "high",
  "permission": "read-only",
  "wait": true
}
```

### 3. 跨轮次持久会话调试

在任意 MCP 宿主连接 **DSH Hub** 模式下均可用（在设置面板或通过 `dsh_worker_config({ persistent_sessions: true })` 开启；不支持外部 CLI `agy`/`grok`）。完整上下文与工具轨迹跨轮保留，任务收尾时显式销毁：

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

## 常见问题与排查

<details>
<summary><strong>展开 8 个高频安装与运行问题</strong></summary>

1. **派发报 `HUB_UNAVAILABLE`**
   先在 `dsh_worker_config({})` 或 `dsh_worker_probe` 里查看脱敏后的 `hub_diagnostics`。通常是因为没有可达的 DSH Desktop / Web Hub 且关闭了 `hub_auto_start`（或目标 `hub_profile` 没装 `dsh-crew-x`）。开启 `hub_auto_start: true`、手动启动 `dsh web`，或改用无需 Hub 的 `worker: "agy"` / `"grok"`。
2. **版本不匹配（DSH `0.2.x` / 不受支持的 Node 版本 / React）**
   `v0.8.0` 支持 DSH `0.3.0-rc.3 ~ 0.4.x`（`engines.dsh`: `>=0.3.0-rc.3 <0.5.0-0`）、Node.js `^24.22.3 || >=26.13.1`（Node `< 24.22.3`、`25.x` 与 `26.0–26.13.0` 不支持）与 React `^19.3.1`。仍需使用 DSH `0.2.x` 请锁定 `dsh-crew-x@0.5.0`。
3. **切勿与 `@zseven-w/dsh-crew` 共存**
   两者注册的 MCP 工具名相同（如 `dsh_swarm_worker`），同时启用会冲突。请先停用或卸载原版插件。
4. **如何在托管无头 Web Hub 中使用其他 DSH Provider 插件接入的模型？**
   只需把对应 Provider 扩展插件安装到 `web` profile 中（`dsh plugin --profile web add <provider-plugin>`），设置面板会自动读取并允许绑定到 `flash`/`pro` 或 `custom_tiers`，点击 **探测** 即可验证工具调用连通性。
5. **Windows `Win32 5` ACL 自动降级到 Git Worktree 如何核验？**
   排他写任务默认使用 `"workspace-write"`（遇 ACL 拒绝会失败关闭），Windows 写任务建议传入 `permission: "auto"`。当触发 `SetNamedSecurityInfoW` 拒绝时，返回结果会包含 `isolation: "git-worktree"`、`worktree_path`（位于 `%TEMP%\dsh-crew-worktrees\<id>`）及 `degraded_from`。
6. **升级插件后必须更新集成配置**
   每次升级 `dsh-crew-x` 后，请打开 `dsh web` → **设置 → DSH Crew X → 集成 → 更新**（或在源码目录执行 `node src/install/cli.mjs all`），避免旧的代理文件或 Playbook 残留。
7. **摘要落档 vs 全量回传怎么选？落档报告存在哪里？**
   按需切换即可：超出任意正数 `inline_max_chars`（默认 `50000`，传 `0` 强制落档）的输出会写入 `<cwd>/.dsh-reports/`（在 Git 仓库中自动维护 `.gitignore`，`read-only` 任务除外；受限回退 `~/.config/dsh-crew/reports/<workspace-slug>/`），仅返回摘要 + 1-based `report_index` 行号区间；若主会话需要直接读取完整报告而不想二次读盘，传 `full_reply: true`（内联返回正文，Hub 侧仍可能落档）或 `inline_max_chars: -1`（全量内联并在 `done` 成功任务上跳过写盘；非 `done` 异常任务仍写入诊断报告）。
8. **长时间无人值守任务被提前中止**
   派发时显式放宽限制：`timeout_seconds: 7200`、`stall_timeout_sec: 0`（或更大的窗口），并保持 `max_steps: null` / `max_output_tokens: null`。

   无人值守的只读审计可用 `on_approval: "deny"` 自动拒绝提权，无需设置固定步数。连续拒绝 5 次后，任务以 `approval_denied_loop` 中止。同一次 `run_code` 中的多次请求分别计数，完成一个没有拒绝的步骤后清零。

   直接调用 Hub 时，可为单个任务、批量任务中的各项或持久会话的每一轮设置 `max_approval_denials`（`0` 关闭熔断）。MCP 和全局配置使用默认阈值。设置 `max_steps` 后，Hub 会提示模型在最后一步给出结论。完整系统提示词可能屏蔽该提示。超限仍会触发 `budget_exceeded`，可能只保留部分输出。

</details>

---

## 参考手册

### 7 个 MCP 工具一览

| 工具名称 | 功能定位 | 核心入参 |
|---|---|---|
| `dsh_swarm_worker` | 统一派发：单任务或批量，阻塞或异步 | `task` \| `tasks[]`, `wait`, `tier`, `effort`, `worker`, `cwd`, `workspace_id`, `timeout_seconds`, `allow_concurrent_cwd`, `permission`, `preset`, `inline_limit`, `inline_max_chars`, `full_reply`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `persistent`, `session_id` |
| `dsh_worker_status` | 查看实时 Hub / CLI 任务与自愈目录锁 | *（无参数）* |
| `dsh_worker_result` | 纯瞬时读取已结算任务（含 `report_index`），永不等待或轮询 | `job_id`, `inline_limit`, `inline_max_chars`, `full_reply` |
| `dsh_worker_cancel` | 软取消 + 有界 5s 清理 + 释放目录锁 | `job_id` |
| `dsh_worker_config` | 读取配置（默认折叠为 `available_providers_summary`）与只读 `custom_tiers`，或动态覆盖会话默认配置 | `enabled`, `mode`, `default_tier`, `default_effort`, `default_timeout_seconds`, `tier_policy`, `escalate_on_failure`, `origin_depth_limit`, `preset_flash`, `preset_pro`, `preset_readonly`, `report_dir`, `flash_provider`, `flash_model`, `pro_provider`, `pro_model`, `persistent_sessions`, `stall_timeout_sec`, `on_approval`, `max_steps`, `max_output_tokens`, `inline_max_chars`, `hub_target`, `hub_auto_start`, `hub_idle_shutdown_sec`, `hub_profile`, `hub_boot_timeout_sec`, `include_providers`, `reset` |
| `dsh_worker_probe` | 无副作用测试模型路由 tool-call 连通性（首次省略 `sessionId` 兼容 WorkBuddy，失败未超时回退唯一 `sessionId` 兼容 `opencode-go`） | `tier`, `provider`, `model` |
| `dsh_session_close` | 显式销毁持久会话并记录墓碑 | `session_id` |

`dsh_swarm_worker` 用正交轴取代了多个重叠工具：

| 轴 | 取值 | 行为 |
|---|---|---|
| `task` / `tasks[]` | 单个字符串 / 数组 | 互斥二选一。批量项可按需覆盖顶层派发默认值。 |
| `wait` | `false`（默认）/ `true` | `false` 返回 `{ ok, jobs, job_ids }`，Hub 任务同时返回 `watch_cmd`（纯外部 CLI 任务不返回 `watch_cmd`）；`true` 以 ≤60s 切片等待并返回结果。 |
| `tier` | `flash` / `pro` / `<custom_id>` | Phase 0 快速失败校验（`INVALID_TIER`）。自定义档位仅在显式点名时使用；`dsh_swarm_worker` 禁止直接传 `provider`/`model` 覆盖；`tier_policy` 仍可钳制 `flash-only` / `pro-only`；`escalate_on_failure` 仅限单次阻塞 `flash` 任务。 |
| `persistent` / `session_id` | 仅单任务 | 跨轮复用 DSH Hub 会话（任意 MCP 宿主可用）。始终阻塞；同一 `session_id` 并发轮次返回 `SESSION_BUSY`（串行 MCP 宿主上如需并行持久会话，请为并行子代理分配不同 `session_id`）。未开启报 `PERSISTENT_SESSIONS_DISABLED`，用于 `tasks[]` 报 `PERSISTENT_BATCH_UNSUPPORTED`，显式 `wait: false` 报 `PERSISTENT_ASYNC_UNSUPPORTED`，外部 CLI 报 `PERSISTENT_CLI_UNSUPPORTED`，无可达 Hub 报 `PERSISTENT_STANDALONE_UNSUPPORTED`。 |
| `workspace_id` | 可选非空字符串 | DSH 0.4 Workspace v3 同目录多工作区选择器（保留 `cwd` 校验；查找或挂载失败时告警并回退 `resolveByPath(cwd)`）。 |

### 零轮询后台监听脚本（`scripts/dsh-watch.mjs`）

```bash
node scripts/dsh-watch.mjs --job <id1[,id2...]> [--mode all|any] [--coalesce <sec>] [--deadline <sec>] [--poll <sec>] [--hub-url <url>]
```

事件驱动：消费 Hub 的多任务长轮询 `GET /jobs/wait`（≤60s 切片），结算瞬间唤醒；仅当 Hub 版本过旧（无该路由）时才回退到逐任务轮询。监听期间零 stdout 输出，退出时输出单行 JSON，完整保留 job_id，并带上 `settled` 明细（`summary`、`report_path`、`report_index`）、仍在 `run` 的列表与即用型 `next_watch_cmd`。大批量结算超出行长预算时，会依次降级为精简 `settled`（省略 `summary`/`report_index`/`err`）或 `done`/`fail` ID 分桶，此时可按需调用 `dsh_worker_result` 拉取完整明细。

`--hub-url <url>` 把监听钉在某一个回环 Hub 地址上。派发被路由到非默认 Hub 时，返回的 `watch_cmd` / `next_watch_cmd` 已自带该参数，续挂不会漂移到别的实例。

`--deadline 0`（默认）表示无外层墙钟死线 —— 卡死由 Hub 的 `stall_timeout_sec` 兜底。传正整数时按秒截止并退出码 `2`，同时返回快照与 `next_watch_cmd`，因此超时只是续挂而非丢包。

退出码：`0` 任务已结算 · `1` 参数错误、Hub 不可达或所请求的全部 job ID 均不存在 · `2` 达到超时截止时间。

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
  "preset_readonly": "",                             // permission="read-only" 时的可选预设覆盖（"" = 跟随档位预设）
  "custom_tiers": [],                                // 自定义命名档位 [{ id, provider, model, preset }]（仅显式按需启用）
  "report_dir": "",                                  // 留空则写入 <cwd>/.dsh-reports/
  "stall_timeout_sec": 180,                          // 无 session/event 或有效 assistant-stream 分片进度时的停滞看门狗秒数（0 关闭；MCP/配置上限 7200，Hub 内部上限 86400）
  "on_approval": "abort",                            // abort | deny | wait（避免将 deny 设为 Windows auto 写任务的全局默认值）
  "max_steps": null,                                 // 单次任务步数上限（null 不限）
  "max_output_tokens": null,                         // 单次任务输出 Token 上限（null 不限）
  "inline_max_chars": 50000,                         // >0 阈值 | 0 强制落档 | -1 全量内联（done 跳过写盘，非 done 仍写诊断报告）
  "hub_target": "auto",                              // auto | desktop | web（先去哪找 Hub）
  "hub_auto_start": true,                            // 是否允许按需冷启托管 Web Hub
  "hub_idle_shutdown_sec": 300,                      // 托管 Hub 空闲自动关停秒数（0 关闭）
  "hub_profile": "web",                              // 传给 dsh --profile <name> --no-open --port 0
  "hub_boot_timeout_sec": 60                         // 等待托管 Hub 就绪的秒数（1–120）
}
```

#### Hub 路由（`hub_target` 与托管 Web Hub）

| 键 | 默认值 | 行为 |
|---|---|---|
| `hub_target` | `auto` | `auto` 先看 DSH Desktop 的发现记录（`hub.json` / `hub_url`），找不到再按需拉起托管的 Web Hub；`desktop` 只钉 Desktop / 手动起的 Hub，永不自动启动；`web` 仅使用托管无头 Web Hub（`managed-hub.json` / 按需冷启）或显式 `DSHPLUGIN_CREW_HUB` 覆盖，绝不路由到 Desktop（`hub.json`）或 `hub_url`。 |
| `hub_auto_start` | `true` | 权限位：派发是否允许冷启一个托管的 `dsh --profile <profile> --no-open --port 0`。关闭后只用已运行的 Hub，且没有任何可达 Hub 时报以 `HUB_UNAVAILABLE` 失败关闭。 |
| `hub_idle_shutdown_sec` | `300` | 自动拉起的托管 Hub 空闲多少秒后自行退出；仅在无活跃等待者、无运行中任务、无在途 HTTP 请求且无活跃持久会话时计时。填 `0` 永不自动关停。 |
| `hub_profile` | `web` | 冷启托管 Hub 时传给 `dsh --profile <name> --no-open --port 0` 的 profile 名；须为 1..64 位、匹配 `^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$` 且不得包含 `..`。 |
| `hub_boot_timeout_sec` | `60` | 等待托管 Hub 就绪的最长秒数，超时返回 `HUB_UNAVAILABLE`（附 `hub_diagnostics`）。 |

- **单机至多一个托管 Hub**：`hub-boot.lock` 串行化并发冷启，`managed-hub.json` 记录存活的 `{ pid, url, profile, startedAt }`。
- **路由钉死**：任务及持久会话后续轮次一旦解析出 Hub URL 即全程锁定，绝不中途切换。
- **退场重试守卫**：开始关停的托管 Hub 会返回 `503` 及 `code: "HUB_SHUTTING_DOWN"`，客户端自动重试并在其退出后重新解析。
- **只读工具绝不冷启**：`dsh_worker_status` / `dsh_worker_result` / `dsh_worker_config` / `dsh_worker_probe` 始终以 `allowAutoStart: false` 解析路由。`dsh_worker_config({})` 默认将 `available_providers` 折叠为紧凑 `available_providers_summary`（最多展示 16 个 ID 与总数），同时后端静默核对 `/providers` 保留 `providers_warning`；传 `include_providers: true` 展开完整模型列表（不写入会话覆盖）。7 个 MCP Schema（`7,403` 字符）与 `templates/playbook.core.md`（`6,793` 字符）合并静态开销为 **14,196 字符**（约 3.5k tokens）。

#### 关键环境变量

- `DSH_CREW_MAX_PERMISSION` — 强制锁定权限天花板（`read-only` | `workspace-write` | `auto` | `full-access`）。请在 MCP 宿主配置或 Shell 环境中导出（切勿写入 `.env`，DSH 会拒绝加载 `.env` 中的 `DSH_*` 键）。
- `DSHPLUGIN_CREW_HUB` — 覆盖 `hub.json` / `hub_url` 动态发现，固定回环 Hub 地址（也是 `hub_target: "web"` 唯一接受的显式地址）。
- `DSH_CREW_ORIGIN_CHAIN` / `DSH_CREW_DEPTH` — 跨进程调用链环路拦截与嵌套深度追踪（以 `DSH_CREW_ORIGIN_CHAIN` 长度为权威依据，受会话 `origin_depth_limit` 默认 `3` 限制；`DSH_CREW_DEPTH` 仅作可观测性输出）。

#### 本地验收命令

完整贡献指南与验收命令请参见 [CONTRIBUTING.md](CONTRIBUTING.md)。

</details>

---

## 致谢与开源许可

本项目基于 **[MIT 许可证](LICENSE)** 开源。

- **上游原项目：** Copyright (c) 2026 [ZSeven-W/dsh-crew](https://github.com/ZSeven-W/dsh-crew)（`0.1.0-rc.15`）—— 衷心致谢原作者设计了 `Host ↔ MCP ↔ DSH Hub` 三端调度协议。
- **增强分叉版：** Copyright (c) 2026 [xiaobaijiadepugongyingpai-coder](https://github.com/xiaobaijiadepugongyingpai-coder).
