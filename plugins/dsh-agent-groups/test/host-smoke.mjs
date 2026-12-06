// Host-half smoke test: mounts index.js against a mock Cordis context and
// exercises the prompt section, guard, delegate tool, and RPC routes.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.DSH_PROFILE_DIR = mkdtempSync(join(tmpdir(), 'ag-host-'))

const bundle = process.argv[2]
const { apply } = await import(new URL('file://' + bundle.replace(/\\/g, '/') + '/index.js').href)

const sections = []
const guards = []
const tools = new Map()
const routes = new Map()
const activations = []

const agent = { id: 's1', session: { id: 's1', header: {} } }
const childAgent = { id: 'c1', session: { id: 'c1', header: { parentSession: 's1' } } }
const agents = { s1: agent, c1: childAgent }

const subagents = {
  async startActivation(spec) {
    activations.push(spec)
    return {
      name: spec.name ?? 'agent-9',
      childId: 'child-9',
      result: Promise.resolve({ output: [{ type: 'text', text: '优化后的提示词正文' }], stopReason: 'completed' }),
      dispose: async () => {},
    }
  },
}

const services = { agents: { get: id => agents[id] }, subagents, connection: null }

const ctx = {
  logger: { error() {} },
  get: name => services[name],
  effect(fn) { return fn() },
  inject(names, cb) {
    const scope = {
      subagents,
      connection: { fetch: { register(spec) { routes.set(spec.path, spec); return () => {} } } },
      effect(fn) { return fn() },
    }
    if (names.includes('subagents')) scope.subagents = subagents
    cb(scope)
  },
  systemPrompt: { section(section) { sections.push(section); return () => {} } },
  tools: {
    guard(fn) { guards.push(fn); return () => {} },
    register(definition) { tools.set(definition.name, definition); return () => {} },
  },
}

apply(ctx)
await new Promise(resolve => setTimeout(resolve, 100))

const report = []
const check = (name, value) => report.push([name, value])

const rosterSection = sections.find(section => section.name === 'agent-groups:roster')
const flowSection = sections.find(section => section.name === 'agent-groups:flow')
check('sections registered', rosterSection !== undefined && flowSection !== undefined)
check('tool registered', tools.has('team_delegate'))
check('guard registered', guards.length === 1)
check('routes registered', routes.size === 6)

const roster = rosterSection.text({ agent })
check('roster for root', typeof roster === 'string' && roster.includes('开发组') && roster.includes('dev/frontend'))
const childRoster = rosterSection.text({ agent: childAgent })
check('no roster for child', childRoster === '')

const tool = tools.get('team_delegate')
const started = await tool.execute({ agent: 'dev/frontend', task: '做一个按钮' }, { agent, signal: new AbortController().signal })
check('delegate started', started.started === 'frontend' || typeof started.started === 'string')
check('delegate passed prompt', activations.length === 1 && activations[0].prompt[0].text.includes('做一个按钮'))
check('delegate parent delivery', activations[0].delivery === 'parent' && activations[0].agentOptions === undefined)

let blocked = ''
try {
  await tool.execute({ agent: 'nope', task: 'x' }, { agent, signal: new AbortController().signal })
} catch (error) {
  blocked = error.message
}
check('unknown member rejected', blocked.includes('没有可用的成员'))

const call = async (endpoint, payload) => {
  const route = routes.get('/api/agent-groups/' + endpoint)
  const request = new Request('http://local/api/agent-groups/' + endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: 'r1', method: 'agent-groups/' + endpoint, payload }),
  })
  const response = await route.fetch(request)
  const body = await response.json()
  return body.result
}

const state = await call('state', { sessionId: 's1' })
check('state returns groups', state.ok === true && state.value.groups.length === 2)
check('state session enabled dev', state.value.session.enabled.join(',') === 'dev')
check('state carries roster', typeof state.value.roster === 'string' && state.value.roster.includes('dev/frontend'))
check('state carries collection', state.value.collections.length === 1 && state.value.collections[0].id === 'product')
check('state carries seed flow', state.value.flows.some(flow => flow.id === 'review-loop'))

const picked = await call('session', { sessionId: 's1', enabled: ['dev'], allowNewAgents: true, flowId: 'review-loop' })
check('flow selected for session', picked.ok === true && picked.value.session.flowId === 'review-loop')
const flowText = flowSection.text({ agent })
check('flow section rendered', flowText.includes('本会话流程') && flowText.includes('dev/frontend') && flowText.includes('验收'))
check('flow notes rendered', flowText.includes('补充要求') && flowText.includes('资源不可用'))
check('flow hidden for child', flowSection.text({ agent: childAgent }) === '')
const pickedState = await call('state', { sessionId: 's1' })
check('state carries flow text', typeof pickedState.value.flow === 'string' && pickedState.value.flow.includes('实现 → 评审'))

const off = await call('session', { sessionId: 's1', enabled: ['dev'], allowNewAgents: false })
check('session persisted', off.ok === true && off.value.session.allowNewAgents === false)
const guardReason = guards[0]({ name: 'subagent', agent })
check('guard denies when locked', typeof guardReason === 'string' && guardReason.includes('已关闭'))
const lockedRoster = rosterSection.text({ agent })
check('locked roster text', lockedRoster.includes('已关闭') && !lockedRoster.includes('dev/frontend'))

let guardDenied = ''
try {
  await tool.execute({ agent: 'dev/frontend', task: 'x' }, { agent, signal: new AbortController().signal })
} catch (error) {
  guardDenied = error.message
}
check('tool refuses when locked', guardDenied.includes('已关闭'))

const saved = await call('save', {
  sessionId: 's1',
  groups: [
    { id: 'qa', name: '质量组', description: '测试', enabledByDefault: true, agents: [{ name: 'tester', title: '测试', purpose: '跑测试' }] },
  ],
  collections: [{ id: 'qa-pack', name: '质量集合' }],
  flows: [{ id: 'qa-flow', name: '测试流程', description: '跑一遍测试', steps: [{ id: 'step-1', title: '跑测试', owner: 'qa/tester', task: '跑测试', acceptance: '全部通过' }] }],
})
check('save accepted', saved.ok === true && saved.value.groups.length === 1)
check('save keeps collections', saved.ok === true && saved.value.collections.length === 1 && saved.value.collections[0].id === 'qa-pack')
check('save keeps flows', saved.ok === true && saved.value.flows.length === 1 && saved.value.flows[0].steps.length === 1)
const invalid = await call('save', { sessionId: 's1', groups: [{ id: 'Bad Id', name: 'x', agents: [] }] })
check('invalid id rejected', invalid.ok === false && invalid.error.message.includes('不合法'))
const invalidFlow = await call('save', {
  sessionId: 's1',
  groups: [{ id: 'qa', name: '质量组', agents: [] }],
  flows: [{ id: 'Bad Id', name: 'x', steps: [] }],
})
check('invalid flow rejected', invalidFlow.ok === false && invalidFlow.error.message.includes('流程 id'))

const opt = await call('optimize/start', { sessionId: 's1', groupId: 'qa', agentName: 'tester' })
check('optimize started', opt.ok === true && typeof opt.value.child === 'string')
await new Promise(resolve => setTimeout(resolve, 50))
const status = await call('optimize/status', { key: opt.value.key, sessionId: 's1' })
check('optimize finished', status.ok === true && status.value.status === 'done' && status.value.text.includes('优化后'))

const reset = await call('session/reset', { sessionId: 's1' })
check('reset restores defaults', reset.ok === true && reset.value.session.enabled.join(',') === 'qa')
check('reset clears lock', reset.value.session.allowNewAgents === true)

for (const [name, value] of report) console.log((value === true ? 'PASS ' : 'FAIL ') + name)
const failures = report.filter(([, value]) => value !== true)
console.log(`\n${report.length - failures.length}/${report.length} passed`)
if (failures.length > 0) process.exitCode = 1
