# 插件货架（Plugin shelf）

换一台电脑要重装一整套 DSH 环境时，最麻烦的不是装，而是**记得装过哪些**。插件货架把这件事变成一个清单文件：清单跟着仓库走，插件负责比对和补齐。

## 它解决什么

- **清单在 GitHub 上**：`dsh-manifest.json` 记录这套环境面向的 DSH 版本，以及三类东西——插件包、skill 目录、MCP 服务器。
- **本机状态由工具读**：
  - 插件读 Profile 的 `package.json`（依赖与 `dsh.profile.bundles`）；
  - skill 读 skills 根目录里是否存在 `SKILL.md`；
  - MCP 服务器读 Profile 的 `cordis.patch.yml` 里 `mcp-manager` 的 `servers` 键。
  三者都是真实情况，不依赖额外的状态文件。
- **差集可执行**：插件有安装源就直接装；skill 有文件列表就从 GitHub 下载；MCP 服务器给出 pip 命令与 patch 片段。

## 典型流程

1. 新机器装好 DSH，先装本插件（`github:Naixuuuu/dsh-plugins#path:/plugins/dsh-plugin-shelf`）。
2. 新建会话，对 Agent 说「按清单把我这套环境补齐」。Agent 会先跑 `plugin_shelf_status` 报缺口，得到同意后跑 `plugin_shelf_install`。
3. 装完新建会话（插件、skill 都要在新会话里生效）；MCP 服务器按 `manual` 里的步骤装 Python 包并改 profile patch，然后重启 DSH。
4. 再跑一次 `plugin_shelf_status`，三类 `missing` 都归零即完成。

## 状态判定

| 类别 | 判定 |
|---|---|
| 插件 `missing` | 清单里有，Profile 的依赖和 `dsh.profile.bundles` 里都没有 |
| 插件 `outdated` | 装了，但能读到的本地版本与清单版本不同（`link:` / `file:` 依赖可读版本） |
| 插件 `installed` | 装了，版本未知或不冲突 |
| skill `missing` | skills 根目录下没有 `SKILL.md` |
| MCP `configured` | profile patch 的 `servers:` 块里有这个键 |

## 版本对齐

清单的 `runtime.dsh` 与运行中的 DSH 版本不一致时，报告里 `dsh.matches` 为 `false`。这时先看差异再决定要不要装：像 `dsh-codex-parity` 这种锁上游包版本的 bundle，跨版本可能装得上但跑不起来。

## 边界

- 只装不删：不升级、不覆盖已装插件（同名已装会由 `plugin_manager` 报告 `already-installed`，需要先卸载）；skill 只补齐缺失目录，不覆盖已有的。
- 不改其他人的 Profile：只操作当前进程所属的 Profile。
- MCP 服务器不自动改配置：`manual` 只是步骤提示。
- 清单是意愿，不是审计：`extras` 只提示「本机装了但清单没有」，不会动它们。
