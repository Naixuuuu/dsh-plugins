# 状态：已安装，顶部入口在真实 GUI 中验证过

## 已完成

- Host 半：`index.js` + `lib/store.js` + `lib/roster.js`
  - 持久化：`$DSH_PROFILE_DIR/agent-groups.json`（缺失时回退 `~/.dsh/agent-groups.json`），原子写、损坏回退 seed、会话记录上限与裁剪。
  - roster 段落：按会话启用组生成，只注入顶层会话；关闭「允许新建」时换成禁止文本。
  - `team_delegate` 工具：按 `组/成员` 派活，成员提示词 + 角色 + 任务拼装，`agentOptions` 传 provider/model/effort，可选 `agentPreset`，父子投递，重名自动降级。
  - guard：`subagent` / `subagent_fork` / `workflow` / `team_delegate` 在锁定会话里执行前拒绝。
  - RPC：`/api/agent-groups/{state,save,session,session/reset,optimize/start,optimize/status}`，DSH client-request/server-response 信封。
  - AI 优化：起一个可见子会话（delivery caller），结果落盘，供面板轮询取回。
- Client 半：`client.js`
  - `conversation.hero.frame` 里的顶栏：会话标题栏下面一行「Agent 组」按钮，点开、再点收起，展开时按钮带 ▾；空白首页不显示。
  - 面板长在按钮下面（对话区最上方，占满一列宽度），把消息往下挤而不是遮住；本会话开关、总开关、恢复默认、roster 预览/复制、组与成员编辑器、AI 优化按钮与候选回填、数据文件诊断行。Esc / × 可关。
  - `conversation.session.header.actions` 里的隐形条目：只把当前 Session id 交给顶栏（该 slot 的 `inject` 工厂是唯一能拿到会话 id 的地方），不渲染任何内容。
  - 组集合：组带 `collection` 字段；「本会话」页把组按集合折叠成 `<details>` 菜单，「编辑定义」页维护集合（新建/改名/删除）。
  - 流程：`flows` 保存多套模板（步骤：标题/负责人/任务/验收/依赖）；「流程」页编辑，「本会话」页选择；选中后在系统提示词里单独成段。
- 校验
  - `test/host-smoke.mjs`：mock ctx 下 32/32（含集合、流程选区、流程段落、校验拒绝）。
  - `test/client-smoke.mjs`：假 React 渲染器下 41/41（含集合折叠、流程选择、流程编辑保存）。
  - 四个 JS 文件解析检查通过。

## 已验证

- Desktop 0.2.2-rc.5 真实 GUI：顶栏出现在会话标题栏正下方，面板在其下方展开、把消息下挤，再点按钮/× 收起；切换会话后顶栏跟随。
- 顶栏的会话 id 有两个来源：header.actions 的 inject，以及从会话 body 的 `data-conversation-session` 读到的兜底值（硬刷新后 header 入口可能早于绑定挂载，只有前者会空）。

## 未验证

- 真实 `subagents.startActivation` 派活与模型覆盖。
- AI 优化子会话在 UI 中的可见性。
- 存储路径是否落在 profile 目录（取决于 Host 进程是否带 `DSH_PROFILE_DIR`）。

## 安装

**Plugins → 添加插件 → 安装第三方插件**，填：

```
github:Naixuuuu/dsh-agent-groups
```

也可以填本目录的绝对路径（本地目录安装是链接，不会复制）。装完刷新页面（页面会缓存客户端包，必要时 Ctrl+Shift+R），对话区顶部出现「Agent 组」。数据文件路径会显示在面板底部。
