# dsh-codex-parity

A configuration-only bundle that gives every session in this profile the two
capabilities Codex++ shares with its clients — Computer Use and browser
control — without Codex++ and without an MCP bridge.

## What it mounts

| Row id | Package | Purpose |
|---|---|---|
| `codex-parity-browser-use` | `@deepseek-ai/dsh-browser-use` | Exclusive browser-use provider registry |
| `codex-parity-browser` | `@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp` | Chrome DevTools MCP tools under `mcp__chrome-devtools-mcp__*` |
| `codex-parity-computer-use` | `@deepseek-ai/dsh-computer-use` | Exclusive computer-use provider registry |
| `codex-parity-computer` | `@deepseek-ai/dsh-experimental-computer-use-cua-driver-native` | Cua Driver tools under `cua_driver_native__*` |

Browser tools open a session-scoped, isolated headless browser
(`--isolated --headless=true`) on first use and close it when the session's
runtime is disposed. The browser is started by the pinned
`chrome-devtools-mcp@1.9.0` server, which the provider launches with the
running Harness's Node executable.

Computer Use tools load the pinned `@trycua/cua-driver@0.28.0` native SDK
in-process. Tool names, descriptions and schemas come from the driver itself
(56 tools on Windows: `list_apps`, `get_window_state`, `click`, `type_text`,
`press_key`, `browser_navigate`, session recording, and so on). Desktop actions
use the Windows integrity level and permissions of the app that launched DSH;
`check_permissions` reports what is available (UIA and PostMessage were
available in this profile's host).

## Browser executable

This host has no system Google Chrome, and Microsoft Edge launches but closes
the DevTools pipe (`Target.setDiscoverTargets: Target closed`) when it is
started from the Harness host, so the bundle points the pinned server at a
portable Chrome for Testing build:

```yaml
config:
  mode: launch        # or attach with endpoint
  headless: true
  executablePath: 'C:\Users\Tomor\.dsh\chrome-for-testing\chrome-win64\chrome.exe'
```

The build is Chrome for Testing 158.0.8127.107, unpacked from the official
`chrome-win64.zip` download; it is not installed system-wide and never
auto-updates. Change `executablePath` to a system Chrome executable to use that
instead, or switch to `mode: attach` and an `endpoint` to drive an already
running browser with its current tabs and login state. The computer-use
provider has no configuration fields.

## Usage notes

- Start a new session after installing or re-enabling the bundle: browser tools
  are attached during session creation, and existing sessions keep their tool
  catalog.
- Browser logins do not survive a session; use `mode: attach` for a logged-in
  browser.
- Cua Driver works on the live desktop. Prefer background delivery, take a fresh
  window snapshot before acting, and verify the outcome from fresh state.
- Both providers are experimental upstream packages: tool schemas follow those
  pins and carry no DSH stability promise. Expect roughly 85 extra tool
  definitions in every request while the bundle is enabled.
- Turning the bundle off removes both tool sets for future sessions.

## 中文说明

这是一个只含配置的 bundle，把 Codex++ 通过 MCP 分享给客户端的两种能力直接装进
DSH：电脑操作（Computer Use）与浏览器控制（Browser Use），不需要 Codex++，也
不需要额外的 MCP 桥。

- 浏览器工具（`mcp__chrome-devtools-mcp__*`）由固定版本的
  `chrome-devtools-mcp` 启动一个会话独占、隔离的无头 Chrome for Testing，首次
  使用时才启动，会话结束即关闭。
- 电脑操作工具（`cua_driver_native__*`）在 DSH 进程内加载 Cua Driver 原生 SDK，
  直接操作当前 Windows 桌面；权限沿用启动 DSH 的应用自身的权限。
- 本机没有系统版 Chrome，而 Microsoft Edge 在 DSH 宿主中启动后会关闭 DevTools
  管道，所以 bundle 使用 `C:\Users\Tomor\.dsh\chrome-for-testing`
  下的便携版 Chrome for Testing（158.0.8127.107，不装系统、不自动更新）。换成
  系统 Chrome 只需改 `executablePath`。
- 安装或重新启用后请新建会话：浏览器工具在会话创建时挂载，已有会话不会热更新。
- 需要保留登录状态的网站请改用 `mode: attach` 连接已开启调试端口的浏览器。
- 两个上游包都是实验性的，启用后每次请求大约多出 85 个工具定义；关闭该 bundle
  即同时撤下两组工具。
