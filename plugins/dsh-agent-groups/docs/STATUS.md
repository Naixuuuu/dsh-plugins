# 状态：已安装，面板在真实 GUI 中验证过

## 已完成

- Host 半：`index.js` + `lib/store.js` + `lib/roster.js`
  - 持久化：`$DSH_PROFILE_DIR/agent-groups.json`（缺失时回退 `~/.dsh/agent-groups.json`），原子写、损坏回退 seed、会话记录上限与裁剪。
  - roster 段落：按会话启用组生成，只注入顶层会话；关闭「允许新建」时换成禁止文本。
  - `team_delegate` 工具：按 `组/成员` 派活，成员提示词 + 角色 + 任务拼装，`agentOptions` 传 provider/model/effort，可选 `agentPreset`，父子投递，重名自动降级。
  - guard：`subagent` / `subagent_fork` / `workflow` / `team_delegate` 在锁定会话里执行前拒绝。
  - RPC：`/api/agent-groups/{state,save,session,session/reset,optimize/start,optimize/status}`，DSH client-request/server-response 信封。
  - AI 优化：起一个可见子会话（delivery caller），结果落盘，供面板轮询取回。
- Client 半：`client.js`
  - `conversation.input.dock` 的「Agent 组」按钮：点开、再点收起，展开时按钮带 ▾。
  - 同一个 dock 里的一行面板（`order: 30`，渲染在按钮上方，因此紧贴输入框向上展开）：本会话开关、总开关、恢复默认、roster 预览/复制、组与成员编辑器、AI 优化按钮与候选回填、数据文件诊断行。不再使用居中弹窗与遮罩。
- 校验
  - `test/host-smoke.mjs`：mock ctx 下 23/23。
  - `test/client-smoke.mjs`：假 React 渲染器下 32/32（含开关、保存、优化轮询、恢复默认、roster 预览）。
  - `client.js` 解析检查通过（Electron `ELECTRON_RUN_AS_NODE` 下 `new Function`）。

## 已验证

- Desktop 0.2.2-rc.5 真实 GUI：两个 dock 入口都注册成功；面板在输入框正上方展开，对话区随之上移，再点按钮收起，Esc/× 可关。

## 未验证

- 真实 `subagents.startActivation` 派活与模型覆盖。
- AI 优化子会话在 UI 中的可见性。
- 存储路径是否落在 profile 目录（取决于 Host 进程是否带 `DSH_PROFILE_DIR`）。

## 安装

**Plugins → 添加插件 → 安装第三方插件**，填：

```
github:Naixuuuu/dsh-agent-groups
```

也可以填本目录的绝对路径（本地目录安装是链接，不会复制）。装完刷新页面，输入框上方出现「Agent 组」。数据文件路径会显示在面板底部。
