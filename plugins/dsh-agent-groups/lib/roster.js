/**
 * Text the model sees, derived from one document + one conversation.
 * Pure functions: no Harness imports, no I/O.
 */
import { enabledMembers, selectedFlow, sessionState } from './store.js'

const MAX_ROSTER_MEMBERS = 60

/** Render the roster section, or '' when the conversation needs no section. */
export function rosterSection(document, sessionId) {
  const state = sessionState(document, sessionId)
  if (!state.allowNewAgents) {
    return [
      '## Agent 组',
      '本会话已关闭「允许主 Agent 新建子 Agent」。不要调用 `team_delegate`、`subagent`、`subagent_fork` 或 `workflow`；所有工作自己完成。',
      '确实需要人手时，在回复里说明原因，请用户打开会话里的「允许主 Agent 新建 Agent」开关。',
    ].join('\n')
  }
  const members = enabledMembers(document, sessionId)
  if (members.length === 0) return ''

  const lines = [
    '## Agent 组',
    '本会话启用了以下 Agent 组。派活只能用 `team_delegate`，`agent` 参数填「组id/成员名」。',
  ]
  let rendered = 0
  for (const group of document.groups) {
    if (!state.enabled.includes(group.id)) continue
    const rows = group.agents.filter(() => rendered < MAX_ROSTER_MEMBERS)
    if (rows.length === 0) continue
    lines.push('', `### ${group.name}（${group.id}）${group.description === '' ? '' : `— ${group.description}`}`)
    for (const agent of group.agents) {
      if (rendered >= MAX_ROSTER_MEMBERS) break
      rendered += 1
      const head = `${group.id}/${agent.name}`
      const title = agent.title === '' ? '' : `${agent.title}：`
      const purpose = agent.purpose === '' ? '（未填写职责）' : agent.purpose
      const when = agent.when === '' ? '' : ` 何时用：${agent.when}`
      lines.push(`- ${head} — ${title}${purpose}${when}`)
    }
  }
  lines.push(
    '',
    '派活规则：',
    '- 一次调用派一个成员；互不依赖的任务在同一回合并行派发，然后继续做别的事。',
    '- `task` 写清目标、验收标准、涉及文件，并补上该成员需要的上下文：它看不到本对话。',
    '- 只等结果时结束回合，不要轮询；成员完成后会以通知回到本会话。',
    '- 只能用上面列出的成员，不要用 `subagent`、`subagent_fork`、`workflow` 新建名单外的 Agent。',
  )
  return lines.join('\n')
}

/**
 * Render the saved flow selected for this conversation, or '' when none is selected.
 * The flow names the order and the owner of every step, so the main agent delegates
 * along it instead of inventing its own plan.
 */
export function flowSection(document, sessionId) {
  const flow = selectedFlow(document, sessionId)
  if (flow === undefined || flow.steps.length === 0) return ''
  const lines = [
    `## 本会话流程：${flow.name}`,
    flow.description === '' ? '' : flow.description,
    flow.notes === '' ? '' : `补充要求：${flow.notes}`,
    '按下面的顺序推进；每一步只派给括号里的成员，用 `team_delegate`，把上一步的交付作为下一步的输入。',
    '',
  ].filter(line => line !== '')
  flow.steps.forEach((step, index) => {
    const owner = step.owner === '' ? '（未指定负责人）' : `「${step.owner}」`
    lines.push(`${index + 1}. ${step.title} → ${owner}`)
    if (step.task !== '') lines.push(`   任务：${step.task}`)
    if (step.acceptance !== '') lines.push(`   验收：${step.acceptance}`)
    if (step.dependsOn.length > 0) lines.push(`   依赖：${step.dependsOn.join('、')}`)
  })
  lines.push(
    '',
    '流程规则：',
    '- 严格按顺序，不要跳步；某一步没通过验收就退回同一步返工，不要顺手发明新步骤。',
    '- 每一步交付后，把要传给下一步的关键结论转述给下一个成员（它看不到本对话）。',
    '- 用户中途改了目标时，先停下来说清影响，再决定是否重排流程。',
  )
  return lines.join('\n')
}

/** Build one child's task prompt from its configured role and the delegated task. */export function delegationPrompt(member, task) {
  const { group, agent } = member
  const parts = []
  if (agent.prompt.trim() !== '') parts.push(agent.prompt.trim())
  parts.push('## 你的角色')
  const role = [agent.title, agent.purpose].filter(value => value.trim() !== '').join('：')
  parts.push(role === '' ? `你是「${group.name}」的成员 ${agent.name}。` : role)
  if (agent.when.trim() !== '') parts.push(`你通常在以下时机被调用：${agent.when.trim()}。`)
  if (group.description.trim() !== '') parts.push(`所在组：${group.name}（${group.description.trim()}）`)
  parts.push('', '## 任务', task.trim())
  parts.push('', '## 交付', '- 把结论写进最终回复：主 Agent 只收到你的最终回复，看不到你的过程。')
  parts.push('- 给出改动文件、验证方式，以及你知道但未覆盖的风险。')
  return parts.join('\n')
}

/** Task prompt for the visible optimizer child. */
export function optimizerPrompt(document, group, agent) {
  const lines = [
    '你是一名提示词工程师。请优化下面这个子 Agent 的系统提示词，让它更具体、可执行、可验收。',
    '',
    '要求：',
    '- 保留原意与角色定位，不要扩写成长篇流程手册；控制在 200–400 字。',
    '- 说清：职责边界、工作方法、交付物形态、自检标准。',
    '- 不要引入原文没有的工具、权限或能力。',
    '- 只输出优化后的提示词正文，不要解释，不要 Markdown 代码围栏，不要写「优化后的提示词：」这类前缀。',
    '',
    '## 成员',
    `组：${group.name}${group.description.trim() === '' ? '' : `（${group.description.trim()}）`}`,
    `名称：${agent.name}`,
    `标题：${agent.title === '' ? '（未填写）' : agent.title}`,
    `职责：${agent.purpose === '' ? '（未填写）' : agent.purpose}`,
    `何时使用：${agent.when === '' ? '（未填写）' : agent.when}`,
    '',
    '## 当前提示词',
    agent.prompt.trim() === '' ? '（空：请根据上面的职责直接写一版）' : agent.prompt.trim(),
  ]
  return lines.join('\n')
}

/** A child name that satisfies the subagent name rule (1–32, lower-case, leading letter). */
export function optimizerChildName(agent) {
  const base = `prompt-${agent.name}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32)
  return /^[a-z]/.test(base) ? base : `p-${base}`.slice(0, 32)
}
