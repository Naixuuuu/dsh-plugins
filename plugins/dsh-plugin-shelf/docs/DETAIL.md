# 插件货架（Plugin shelf）

换一台电脑要重装一整套 DSH 插件时，最麻烦的不是装，而是**记得装过哪些**。插件货架把这件事变成一个清单文件：清单跟着仓库走，插件负责比对和补齐。

## 它解决什么

- **清单在 GitHub 上**：`dsh-manifest.json` 记录这套插件面向的 DSH 版本，以及每个插件的包名、版本、仓库子目录和安装源。
- **本机状态由工具读**：直接读 Profile 的 `package.json`（依赖与 `dsh.profile.bundles`），不依赖任何额外状态文件，所以永远是真实情况。
- **差集可执行**：报告里每个缺失插件都带安装源，`plugin_shelf_install` 直接照着装，不需要人再查文档。

## 典型流程

1. 新机器装好 DSH，先装本插件（`github:Naixuuuu/dsh-plugins#path:/plugins/dsh-plugin-shelf`）。
2. 新建会话，对 Agent 说「按清单把插件补齐」。Agent 会先跑 `plugin_shelf_status` 报缺口，得到同意后跑 `plugin_shelf_install`。
3. 装完新建会话（部分插件还需要重启 DSH 才能在会话里挂载）。
4. 再跑一次 `plugin_shelf_status`，`missing` 归零即完成。

## 状态判定

| 状态 | 判定 |
|---|---|
| `missing` | 清单里有，Profile 的依赖和 `dsh.profile.bundles` 里都没有 |
| `outdated` | 装了，但能读到的本地版本与清单版本不同（`link:` / `file:` 依赖可读版本，git 与 registry 依赖读不到版本时按 `installed` 处理） |
| `installed` | 装了，版本未知或不冲突 |

## 版本对齐

清单的 `runtime.dsh` 与运行中的 DSH 版本不一致时，报告里 `dsh.matches` 为 `false`。这时先看差异再决定要不要装：像 `dsh-codex-parity` 这种锁上游包版本的 bundle，跨版本可能装得上但跑不起来。

## 边界

- 只装不删：不做升级、不覆盖已装版本（同名已装会由 `plugin_manager` 报告 `already-installed`，需要先卸载）。
- 不改其他人的 Profile：只操作当前进程所属的 Profile。
- 清单是意愿，不是审计：`extras` 只提示「本机装了但清单没有」，不会动它们。
