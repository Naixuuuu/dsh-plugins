# dsh-plugins

[DeepSeek Harness](https://github.com/deepseek-ai)（DSH）插件合集：把当前在用的 DSH 插件集中到一个仓库，每个插件目录都是一个**自包含、可单独安装**的 bundle 包。

## 包含的插件

| 目录 | 包名 | 版本 | 类型 | 能力 |
|---|---|---|---|---|
| [`plugins/dsh-github`](plugins/dsh-github/README.md) | `@local/dsh-github` | 1.0.0 | Host 插件 | 9 个 GitHub 工具：登录/状态/登出，仓库增删改查，单文件提交 |
| [`plugins/dsh-agent-groups`](plugins/dsh-agent-groups/README.md) | `dsh-agent-groups` | 0.1.0 | Host + Client 插件 | 按对话启用「Agent 组」，编辑成员的模型与提示词，`team_delegate` 派活与禁止新建的 guard |
| [`plugins/dsh-codex-parity`](plugins/dsh-codex-parity/README.md) | `dsh-codex-parity` | 1.0.0 | 纯配置 bundle | 电脑操作（`cua_driver_native__*`）+ 浏览器控制（`mcp__chrome-devtools-mcp__*`） |
| [`plugins/dsh-plugin-shelf`](plugins/dsh-plugin-shelf/README.md) | `dsh-plugin-shelf` | 1.1.0 | Host 插件 + skill | 对照 [`dsh-manifest.json`](dsh-manifest.json) 报告本机缺哪些插件 / skill / MCP 服务器，并补齐缺失项 |

## 环境清单

根目录的 [`dsh-manifest.json`](dsh-manifest.json) 是这台机器的**完整环境清单**（`schemaVersion: 2`），换电脑时以它为准：

- `runtime.dsh`：清单对应的 DSH 版本（当前 `0.2.2-rc.5`）；
- `plugins[]`：插件包的包名、版本、仓库子目录、安装源 `spec`、是否启用；`spec` 形如 `github:Naixuuuu/dsh-plugins#path:/plugins/dsh-github`，pnpm 解析到仓库子目录，已在本机验证；
- `skills[]`：skill 的目录与文件列表（当前 `pubfig`，位于 [`skills/pubfig`](skills/pubfig/SKILL.md)），安装时按原路径下载到 `~/.dsh/skills/`；
- `mcpServers[]`：`papers`（`paper-radar-mcp==0.1.0`）与 `histo`（`label-image-mcp==0.9.0`）两个 MCP 服务器，记录 transport、启动超时和 pip 依赖；它们需要本机 Python 环境，货架只报状态并给出手动步骤。

新机器上的恢复顺序：先装 `dsh-plugin-shelf`，再让 Agent 跑 `plugin_shelf_status` → `plugin_shelf_install`，插件与 skill 自动补齐，MCP 服务器按返回的 `manual` 步骤装。

## 环境

- 目标 DSH **0.2.2-rc.5**（`dsh-codex-parity` 显式锁定该版本的上游包；其余两个插件不挑版本，凡提供 `dsh.bundle.patch` 的 DSH 均可加载）。
- 无需在仓库内安装依赖：DSH 自带运行时，插件包不做构建。
- `dsh-codex-parity` 的 `cordis.patch.yml` 里 `executablePath` 是**绝对路径**，换机器要改成自己的 Chrome 路径。

## 安装

每个插件目录都能单独安装，三种方式任选：

1. **本地目录**：**Plugins → 添加插件**，填该插件目录的绝对路径（本地目录安装是链接，不会复制文件）。
2. **独立仓库**：`dsh-github` 与 `dsh-agent-groups` 各自也有根目录即包的仓库，可直接填安装源
   `github:Naixuuuu/dsh-github-plugin` / `github:Naixuuuu/dsh-agent-groups`。
3. **由 Agent 安装**：让 Agent 调 `plugin_manager`，`action: install_bundle`，`target` 指向插件目录。

装好后**新建会话**再使用：工具与 Client 槽位在会话创建时挂载，已有会话不会热更新。

> 说明：本仓库是 monorepo，包在各子目录里。当前版本按目录安装（方式 1/3）是确定可用的；带子路径的 `github:` 安装源语法未在本机验证，需要时先克隆再按方式 1 安装。

## 各插件要点

### dsh-github

`plugins/dsh-github/` — 把 GitHub 当工作区用：链接一个账号（token 存进 Profile 的凭据存储，不进 `cordis.patch.yml`），然后建仓库、列仓库、改设置、逐文件提交。删除仓库与「私有转公开」都必须用 `owner/repo` 精确确认。

### dsh-agent-groups

`plugins/dsh-agent-groups/` — 先定义「组」（成员、模型、职责、提示词），再在每个对话里开关要用的组。开启组的成员会渲染成 roster 注入系统提示词，主 Agent 因此知道该派谁；派活走 `team_delegate`。关掉「允许主 Agent 新建子 Agent」总开关后，`team_delegate`、`subagent`、`subagent_fork`、`workflow` 会在执行前被拦截。

### dsh-codex-parity

`plugins/dsh-codex-parity/` — 只含配置的 bundle，把 Codex++ 通过 MCP 分享的两种能力直接装进 DSH：会话独占的无头浏览器（首次使用时启动，会话结束关闭）与进程内加载的 Cua Driver 桌面工具。两者都是上游实验包，启用后每次请求大约多出 85 个工具定义。

## 目录结构

```
plugins/
  dsh-github/          index.js、cordis.patch.yml、locale/、docs/、icon.svg
  dsh-agent-groups/    index.js、client.js、lib/、test/、locale/、docs/、icon.svg
  dsh-codex-parity/    cordis.patch.yml、locale/、icon.svg
  dsh-plugin-shelf/    index.js、manifest.json、cordis.patch.yml、locale/、docs/、icon.svg
skills/
  pubfig/              SKILL.md、scripts/pubfig.py
dsh-manifest.json      环境清单：DSH 版本 + 插件 / skill / MCP 服务器
```

## 来源

| 插件 | 来源 |
|---|---|
| `dsh-github` | 本机工作区 `plugins/dsh-github`（与 `Naixuuuu/dsh-github-plugin` 同源） |
| `dsh-agent-groups` | `Naixuuuu/dsh-agent-groups` @ `f160727`（main） |
| `dsh-codex-parity` | 本机工作区 `bundles/dsh-codex-parity` |
| `dsh-plugin-shelf` | 本仓库新增 |

未收录：整理期间已被清理的两个临时排障 bundle（`dsh-browser-mode-test` 的 headed 覆盖、`dsh-chrome-diag` 的直连 MCP 诊断），以及工作区里的临时脚本与解包产物——它们不是长期维护的插件。

## License

各插件目录保留自己的许可：`dsh-github`、`dsh-agent-groups` 为 MIT；`dsh-codex-parity` 仅含配置。

---

## English

A single repository for every DSH plugin currently in use. Each `plugins/<name>` directory is a self-contained bundle package (`package.json` declares `dsh.bundle.patch`) and can be installed on its own: **Plugins → Add plugin** with the directory path, or `plugin_manager` `install_bundle` with that path as `target`.

- `dsh-github` — GitHub repository tools: link an account, then create/list/inspect/update/delete repositories and commit files.
- `dsh-agent-groups` — per-conversation agent groups: toggle groups, edit each member's model and prompt, delegate via `team_delegate`, and block new subagents when the master switch is off.
- `dsh-codex-parity` — configuration-only bundle mounting Computer Use (`cua_driver_native__*`) and browser control (`mcp__chrome-devtools-mcp__*`). Its `executablePath` is machine-specific; change it before installing elsewhere.
- `dsh-plugin-shelf` — reads [`dsh-manifest.json`](dsh-manifest.json), reports which recorded plugins, skills and MCP servers this machine is missing, and installs the missing plugins and skills. Also registers a `dsh-plugin-shelf` skill. Install this one first on a new machine.
- [`skills/pubfig`](skills/pubfig/SKILL.md) — the paper-figure skill, installed into the skills root instead of as a bundle. The manifest also records two MCP servers (`papers`, `histo`) that need a local Python environment.

Targets DSH 0.2.2-rc.5. Start a new session after installing.
