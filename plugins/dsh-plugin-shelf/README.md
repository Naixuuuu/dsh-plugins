# dsh-plugin-shelf

给 DeepSeek Harness 的「插件货架」：把发布在 GitHub 上的插件清单（`dsh-manifest.json`）和本机 Profile 对一遍，报告缺哪些插件，并一键全部装上。适合换电脑时恢复同一套插件环境。

装上后它做两件事：

1. 注册两个工具 —— `plugin_shelf_status`（只读对比）和 `plugin_shelf_install`（带 `confirm: true` 才动 Profile）；
2. 注册一个 skill（`dsh-plugin-shelf`），让 Agent 知道什么时候该查清单、怎么补齐。

## 工具

| 工具 | 作用 |
|---|---|
| `plugin_shelf_status` | 读取清单，返回本机 DSH 版本与清单记录版本的对比、每个插件的 `installed` / `missing` / `outdated` 状态、缺失项及其安装源、以及「本机装了但清单里没有」的插件。参数 `offline: true` 只读包内快照。 |
| `plugin_shelf_install` | 按清单逐个安装缺失插件，返回每个插件的结果。必须带 `confirm: true`；`only: ["名称"]` 可只装一部分。 |

## 清单格式

仓库根目录的 `dsh-manifest.json`：

```json
{
  "schemaVersion": 1,
  "runtime": { "dsh": "0.2.2-rc.5", "profile": "desktop" },
  "plugins": [
    {
      "name": "@local/dsh-github",
      "version": "1.0.0",
      "kind": "host-plugin",
      "path": "plugins/dsh-github",
      "spec": "github:Naixuuuu/dsh-plugins#path:/plugins/dsh-github",
      "enabled": true,
      "description": "GitHub 仓库工具"
    }
  ]
}
```

- `runtime.dsh`：这套插件对应的 DSH 版本；本机版本不同时工具会在报告里标出来。
- `spec`：安装源。`github:用户/仓库#path:/子目录` 由 pnpm 解析到仓库子目录，已在本机验证可用。
- `enabled`：装完是否启用，默认 `true`。

## 读取顺序

1. `raw.githubusercontent.com/<repo>/<ref>/dsh-manifest.json`（公开仓库，匿名可读）；
2. `api.github.com` 认证读取（token 依次取：插件配置 `token` → `dsh-github` 存的凭据记录 → `GITHUB_TOKEN` / `GH_TOKEN`）；
3. 包内自带的 `manifest.json` 快照（网络或权限不可用时的兜底，报告里会给出警告）。

## 配置

| 字段 | 默认值 | 含义 |
|---|---|---|
| `repo` | `Naixuuuu/dsh-plugins` | 清单所在的 GitHub 仓库 |
| `ref` | `main` | 分支或标签 |
| `manifestPath` | `dsh-manifest.json` | 清单在仓库里的路径 |
| `token` | 未设置 | 读取私库用的 token；优先用凭据记录或环境变量，避免写进配置文件 |

## 安装

**Plugins → 添加插件** 填本目录绝对路径，或让 Agent 调 `plugin_manager` 的 `install_bundle`。安装源也可以是：

```
github:Naixuuuu/dsh-plugins#path:/plugins/dsh-plugin-shelf
```

装完**新建会话**：工具与 skill 在会话创建时挂载。换电脑时的推荐顺序是：先装本插件，再让 Agent 跑一次 `plugin_shelf_status` → `plugin_shelf_install`，剩下的插件自动补齐。

## 前置条件

- 安装源走 git，机器上要能执行 `git` 且能访问 GitHub（代理写在 git 配置或 `http_proxy` / `https_proxy` 环境变量里）。
- 私库需要 token；公开仓库不需要。
- 安装会改动 Profile，影响该机器上的所有会话，所以工具强制要求 `confirm: true`。

## License

MIT
