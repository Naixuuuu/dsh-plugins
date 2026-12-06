# dsh-plugin-shelf

给 DeepSeek Harness 的「插件货架」：把发布在 GitHub 上的环境清单（`dsh-manifest.json`）和本机对一遍，报告缺什么，并尽力补齐。适合换电脑时恢复同一套环境。

清单记录三类东西，因为这套环境三类都有：

| 类别 | 装法 |
|---|---|
| `plugins` | Profile 安装接口按 `spec` 装（`github:仓库#path:/子目录`） |
| `skills` | 从仓库下载 `files` 列出的文件到 skills 根目录（`~/.dsh/skills/<名字>/`） |
| `mcpServers` | 只报状态并给出手动步骤：需要本机 Python 环境，自动改 profile patch 风险太高 |

装上后它做两件事：

1. 注册两个工具 —— `plugin_shelf_status`（只读对比）和 `plugin_shelf_install`（带 `confirm: true` 才动本机）；
2. 注册一个 skill（`dsh-plugin-shelf`），让 Agent 知道什么时候该查清单、怎么补齐。

## 工具

| 工具 | 作用 |
|---|---|
| `plugin_shelf_status` | 返回 DSH 版本对比、插件状态（`installed` / `missing` / `outdated`）、skill 状态、MCP 服务器是否已在 profile patch 里配置，以及「本机装了但清单里没有」的插件。参数 `offline: true` 只读包内快照。 |
| `plugin_shelf_install` | 装缺失插件、下载缺失 skill、把缺失 MCP 服务器的步骤放进 `manual`。必须带 `confirm: true`；`only: ["名称"]` 可只处理一部分。 |

## 清单格式（schemaVersion 2）

```json
{
  "schemaVersion": 2,
  "runtime": { "dsh": "0.2.2-rc.5", "profile": "desktop" },
  "plugins": [
    {
      "name": "@local/dsh-github",
      "version": "1.0.0",
      "path": "plugins/dsh-github",
      "spec": "github:Naixuuuu/dsh-plugins#path:/plugins/dsh-github",
      "enabled": true
    }
  ],
  "skills": [
    { "name": "pubfig", "path": "skills/pubfig", "files": ["SKILL.md", "scripts/pubfig.py"] }
  ],
  "mcpServers": [
    {
      "name": "papers",
      "transport": "stdio",
      "startupTimeoutMs": 60000,
      "requires": { "pip": ["paper-radar-mcp==0.1.0"] },
      "commandTemplate": "<venv>/Scripts/paper-radar-mcp.exe"
    }
  ]
}
```

- `runtime.dsh`：这套环境对应的 DSH 版本；本机不同会在报告里标出。
- 插件的 `spec` 由 pnpm 解析到仓库子目录，已在本机验证。
- skill 的 `path` 必须在 `skills/` 下，`files` 逐条列出（含子目录），安装时按原路径写入。
- MCP 服务器的 `requires.pip` 记录 PyPI 包与精确版本（本机为 `paper-radar-mcp==0.1.0`、`label-image-mcp==0.9.0`）。

## 读取顺序

1. `raw.githubusercontent.com/<repo>/<ref>/<manifest>`（公开仓库，匿名可读）；
2. `api.github.com` 认证读取（token 依次取：插件配置 `token` → `dsh-github` 存的凭据记录 → `GITHUB_TOKEN` / `GH_TOKEN`）；
3. 包内自带的 `manifest.json` 快照（兜底，报告里会给出警告）。

## 配置

| 字段 | 默认值 | 含义 |
|---|---|---|
| `repo` | `Naixuuuu/dsh-plugins` | 清单所在的 GitHub 仓库 |
| `ref` | `main` | 分支或标签 |
| `manifestPath` | `dsh-manifest.json` | 清单在仓库里的路径 |
| `token` | 未设置 | 读取私库用的 token；优先用凭据记录或环境变量 |

## 安装

**Plugins → 添加插件** 填本目录绝对路径，或让 Agent 调 `plugin_manager` 的 `install_bundle`。安装源也可以是：

```
github:Naixuuuu/dsh-plugins#path:/plugins/dsh-plugin-shelf
```

装完**新建会话**：工具与 skill 在会话创建时挂载。换电脑时的推荐顺序是：先装本插件，再让 Agent 跑 `plugin_shelf_status` → `plugin_shelf_install`。

## 前置条件

- 插件安装源走 git：机器上要能执行 `git` 且能访问 GitHub（代理写在 git 配置或 `http_proxy` / `https_proxy` 里）。
- MCP 服务器需要 Python 环境，`manual` 里的步骤只是提示，不会自动执行。
- 安装会改动 Profile 与 skills 目录，所以工具强制要求 `confirm: true`。

## License

MIT
