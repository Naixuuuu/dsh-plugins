// Client-half smoke test: evaluates client.js against a fake module loader and
// a tiny React renderer, then drives the dock and the panel.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const bundle = process.argv[2]
const source = readFileSync(join(bundle, 'client.js'), 'utf8')

// --------------------------------------------------------------- mini React

let currentInstance = null
let hookIndex = 0
let scheduled = false
const pendingEffects = []

function sameDeps(a, b) {
  if (!a || !b || a.length !== b.length) return false
  return a.every((value, index) => Object.is(value, b[index]))
}

const React = {
  Fragment: Symbol('Fragment'),
  createElement(type, props, ...children) {
    const flat = []
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === true) continue
      flat.push(child)
    }
    return { type, props: props === null || props === undefined ? {} : props, children: flat }
  },
  useState(init) {
    const owner = currentInstance
    const index = hookIndex++
    if (!(index in owner.state)) owner.state[index] = typeof init === 'function' ? init() : init
    const set = value => {
      const next = typeof value === 'function' ? value(owner.state[index]) : value
      if (!Object.is(next, owner.state[index])) {
        owner.state[index] = next
        scheduled = true
      }
    }
    return [owner.state[index], set]
  },
  useEffect(fn, deps) {
    const owner = currentInstance
    const index = hookIndex++
    const previous = owner.effects[index]
    if (previous === undefined || deps === undefined || !sameDeps(previous.deps, deps)) {
      owner.effects[index] = { deps, fn }
      pendingEffects.push({ owner, index })
    }
  },
  useCallback(fn, deps) {
    const owner = currentInstance
    const index = hookIndex++
    const previous = owner.memo[index]
    if (previous === undefined || deps === undefined || !sameDeps(previous.deps, deps)) {
      owner.memo[index] = { deps, value: fn }
    }
    return owner.memo[index].value
  },
  useMemo(fn, deps) {
    const owner = currentInstance
    const index = hookIndex++
    const previous = owner.memo[index]
    if (previous === undefined || deps === undefined || !sameDeps(previous.deps, deps)) {
      owner.memo[index] = { deps, value: fn() }
    }
    return owner.memo[index].value
  },
  useRef(value) {
    const owner = currentInstance
    const index = hookIndex++
    if (owner.refs[index] === undefined) owner.refs[index] = { current: value }
    return owner.refs[index]
  },
}

const instances = new Map()
function instanceFor(type) {
  if (!instances.has(type)) instances.set(type, { state: {}, effects: {}, refs: {}, memo: {} })
  return instances.get(type)
}

function renderNode(node) {
  if (node === null || node === undefined || node === false || node === true) return null
  if (Array.isArray(node)) return node.map(renderNode).flat().filter(item => item !== null)
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (typeof node.type === 'function') {
    if (node.type === React.Fragment) return node.children.map(renderNode).flat().filter(item => item !== null)
    const owner = instanceFor(node.type)
    const previous = currentInstance
    currentInstance = owner
    hookIndex = 0
    let output
    try {
      output = node.type(Object.assign({}, node.props, { children: node.children }))
    } finally {
      currentInstance = previous
    }
    return renderNode(output)
  }
  return {
    tag: node.type,
    props: node.props,
    children: node.children.map(renderNode).flat().filter(item => item !== null),
  }
}

async function render(type, props, ...children) {
  for (let pass = 0; pass < 25; pass += 1) {
    scheduled = false
    pendingEffects.length = 0
    const tree = renderNode(React.createElement(type, props, ...children))
    for (const { owner, index } of pendingEffects) owner.effects[index].fn()
    for (let tick = 0; tick < 3; tick += 1) await Promise.resolve()
    if (!scheduled) return tree
  }
  throw new Error('render did not settle')
}

function textOf(tree) {
  if (tree === null) return ''
  if (typeof tree === 'string') return tree
  if (Array.isArray(tree)) return tree.map(textOf).join(' ')
  return tree.children.map(textOf).join(' ')
}

function findAll(tree, predicate, found = []) {
  if (tree === null || typeof tree === 'string') return found
  if (predicate(tree)) found.push(tree)
  for (const child of tree.children) findAll(child, predicate, found)
  return found
}

// ------------------------------------------------------------- fake loader

globalThis.document = {
  addEventListener() {},
  removeEventListener() {},
  activeElement: null,
}

let captured
const fakeWindow = { __ModuleLoader__: { load(spec) { captured = spec } } }
const fakeRequire = id => {
  if (id === 'react') return React
  throw new Error('unexpected require: ' + id)
}
new Function('window', 'require', source)(fakeWindow, fakeRequire)

const report = []
const check = (name, value) => report.push([name, value])

check('module registered', captured !== undefined && captured.id === 'dsh-agent-groups')
const plugin = captured.factory(fakeRequire)
check('plugin exports apply+inject', typeof plugin.apply === 'function' && Array.isArray(plugin.inject))

// ---------------------------------------------------------------- fake host

const seedGroups = [
  {
    id: 'dev', name: '开发组', description: '研发小组', enabledByDefault: true,
    agents: [
      { name: 'frontend', title: '前端实现', purpose: '改界面', when: '需要改页面时', prompt: '你是前端', provider: '', model: '', effort: '', preset: '' },
      { name: 'reviewer', title: '只读评审', purpose: '看 diff', when: '落地后', prompt: '你是评审', provider: 'deepseek', model: 'deepseek-chat', effort: 'high', preset: 'standard' },
    ],
  },
  { id: 'design', name: '设计组', description: '设计小组', enabledByDefault: false, agents: [] },
]

const calls = []
const rosterText = '## Agent 组\n- dev/frontend — 前端实现'
const seedCollections = [{ id: 'research', name: '研究集合' }]
const seedFlows = [{
  id: 'week-loop', name: '周迭代', description: '每周一轮',
  steps: [{ id: 'step-1', title: '设计', owner: 'dev/frontend', task: '出方案', acceptance: '有方案', dependsOn: [] }],
}]
const flowTextOf = flowId => (flowId ? '## 本会话流程：周迭代' : '')
const rpc = async (endpoint, payload) => {
  calls.push([endpoint, payload])
  if (endpoint === 'state') {
    return {
      groups: seedGroups, collections: seedCollections, flows: seedFlows,
      session: { enabled: ['dev'], allowNewAgents: true, flowId: '' }, roster: rosterText, flow: '',
    }
  }
  if (endpoint === 'session') {
    return {
      groups: seedGroups, collections: seedCollections, flows: seedFlows,
      session: { enabled: payload.enabled, allowNewAgents: payload.allowNewAgents, flowId: payload.flowId || '' },
      roster: rosterText, flow: flowTextOf(payload.flowId),
    }
  }
  if (endpoint === 'session/reset') {
    return {
      groups: seedGroups, collections: seedCollections, flows: seedFlows,
      session: { enabled: ['dev'], allowNewAgents: true, flowId: '' }, roster: rosterText, flow: '',
    }
  }
  if (endpoint === 'save') {
    return {
      groups: payload.groups, collections: payload.collections || seedCollections, flows: payload.flows || seedFlows,
      session: { enabled: ['dev'], allowNewAgents: true, flowId: '' }, roster: rosterText, flow: '',
    }
  }
  if (endpoint === 'optimize/start') return { key: 'dev/frontend', child: 'prompt-frontend' }
  if (endpoint === 'optimize/status') return { status: 'done', text: '更具体的提示词', error: '' }
  throw new Error('unexpected endpoint ' + endpoint)
}

let registration
let topRegistration
let localeCall
const ctx = {
  effect(fn) { return fn() },
  locale: { register(ns, dict) { localeCall = [ns, dict]; return () => {} } },
  slots: {
    inject(key, callback) {
      const register = callback()
      return register
    },
    register(options, component) {
      if (options.name === 'conversation.session.header.actions' && options.id === 'agent-groups.session') registration = { options, component }
      if (options.name === 'conversation.hero.frame' && options.id === 'agent-groups.top') topRegistration = { options, component }
      return () => {}
    },
  },
  connection: { rpc: { call: async (path, method, payload) => ({ ok: true, value: await rpc(method.replace('agent-groups/', ''), payload) }) } },
}

plugin.apply(ctx)
check('locale registered', localeCall !== undefined && localeCall[0] === 'agent-groups')
check('session entry registered', registration !== undefined && registration.options.name === 'conversation.session.header.actions')
check('top layer registered', topRegistration !== undefined && topRegistration.options.name === 'conversation.hero.frame')
check('slot options', registration.options.order === 40 && registration.options.locale === 'agent-groups')
const injected = topRegistration.options.inject('s1')
check('inject provides rpc', typeof injected.rpc === 'function')

// ------------------------------------------------------------- render closed

const SessionPublisher = registration.component
const Top = topRegistration.component
const renderTop = () => render(Top, { hero: false, rpc: injected.rpc, t: value => value },
  React.createElement('div', null, 'BODY'))
await render(SessionPublisher, { sessionId: 's1' })
let tree = await renderTop()
const dockButton = findAll(tree, node => node.tag === 'button' && node.props.className === 'ag-dock')[0]
check('dock button rendered', dockButton !== undefined)
check('dock label', textOf(dockButton).includes('dock'))
check('body kept under the bar', textOf(tree).includes('BODY'))
const homeTree = await render(Top, { hero: true, rpc: injected.rpc }, React.createElement('div', null, 'BODY'))
check('hidden on home', findAll(homeTree, node => node.tag === 'button' && node.props.className === 'ag-dock').length === 0)

// -------------------------------------------------------------- open panel

dockButton.props.onClick()
tree = await renderTop()
const renderPanel = renderTop
const panelText = textOf(tree)
check('panel opened', panelText.includes('Agent 组') && panelText.includes('本会话'))
check('master switch present', panelText.includes('允许主 Agent 新建子 Agent'))
check('groups listed', panelText.includes('开发组') && panelText.includes('设计组'))
check('members listed', panelText.includes('dev/frontend') && panelText.includes('继承父会话模型'))
check('state fetched', calls.some(call => call[0] === 'state'))
check('roster preview rendered', panelText.includes('主 Agent 看到的队伍说明') && panelText.includes('dev/frontend — 前端实现'))

// toggle the design group on: the second group switch
const switches = findAll(tree, node => node.tag === 'button' && node.props.role === 'switch')
check('switch count', switches.length === 3)
switches[2].props.onClick()
tree = await renderPanel()
const sessionCall = calls.filter(call => call[0] === 'session').pop()
check('toggle persisted', sessionCall !== undefined && sessionCall[1].enabled.includes('design'))

// master switch off
const master = findAll(tree, node => node.tag === 'button' && node.props.role === 'switch')[0]
master.props.onClick()
tree = await renderPanel()
const allowCall = calls.filter(call => call[0] === 'session').pop()
check('master off persisted', allowCall !== undefined && allowCall[1].allowNewAgents === false)

// reset restores the defaults
const resetButton = findAll(tree, node => node.tag === 'button' && textOf(node) === '恢复默认')[0]
check('reset button present', resetButton !== undefined)
resetButton.props.onClick()
tree = await renderPanel()
const masterAfterReset = findAll(tree, node => node.tag === 'button' && node.props.role === 'switch')[0]
check('reset persisted', calls.some(call => call[0] === 'session/reset'))
check('reset restores switch', masterAfterReset.props['aria-checked'] === 'true')

// ------------------------------------------------------- collections & flow
const folders = findAll(tree, node => node.tag === 'details' && node.props.className === 'ag-folder')
check('collections folded', folders.length >= 1 && textOf(folders[0]).includes('研究集合'))
const useSelects = findAll(tree, node => node.tag === 'select')
check('flow selector present', useSelects.length >= 1)
useSelects[0].props.onChange({ target: { value: 'week-loop' } })
await new Promise(resolve => setTimeout(resolve, 20))
tree = await renderPanel()
const flowCall = calls.filter(call => call[0] === 'session').pop()
check('flow selected persisted', flowCall !== undefined && flowCall[1].flowId === 'week-loop')
check('flow preview updated', textOf(tree).includes('本会话流程：周迭代'))

// -------------------------------------------------------------- flow tab
const flowTab = findAll(tree, node => node.tag === 'button' && node.props.className === 'ag-tab')[2]
flowTab.props.onClick()
tree = await renderPanel()
const flowTabText = textOf(tree)
check('flow tab lists flows', flowTabText.includes('周迭代') && flowTabText.includes('新建流程'))
const addFlowButton = findAll(tree, node => node.tag === 'button' && textOf(node) === '+ 新建流程')[0]
addFlowButton.props.onClick()
tree = await renderPanel()
const saveFlow = findAll(tree, node => node.tag === 'button' && textOf(node) === '保存定义')[0]
check('flow save button present', saveFlow !== undefined)
saveFlow.props.onClick()
await new Promise(resolve => setTimeout(resolve, 30))
tree = await renderPanel()
const flowSaveCall = calls.filter(call => call[0] === 'save').pop()
check('flow saved with collections',
  flowSaveCall !== undefined && flowSaveCall[1].flows.length === 2 && flowSaveCall[1].collections !== undefined)

// ----------------------------------------------------------------- edit tab
const editTab = findAll(tree, node => node.tag === 'button' && node.props.className === 'ag-tab')[1]
editTab.props.onClick()
tree = await renderPanel()
const editText = textOf(tree)
check('edit tab shows groups', editText.includes('编辑定义') && editText.includes('删除组'))
check('save button present', findAll(tree, node => node.tag === 'button' && textOf(node) === '保存定义').length > 0)

// expand first group and its first member
const expand = findAll(tree, node => node.tag === 'button' && textOf(node) === '展开')[0]
expand.props.onClick()
tree = await renderPanel()
check('group editor opened', textOf(tree).includes('组说明') && textOf(tree).includes('组 id'))
const memberEdit = findAll(tree, node => node.tag === 'button' && textOf(node) === '编辑')[0]
memberEdit.props.onClick()
tree = await renderPanel()
const memberText = textOf(tree)
check('member editor opened', memberText.includes('系统提示词') && memberText.includes('AI 优化提示词'))
check('model fields', memberText.includes('provider') && memberText.includes('model') && memberText.includes('effort'))

// type into the prompt textarea
const textareas = findAll(tree, node => node.tag === 'textarea')
check('textarea rendered', textareas.length >= 1)
textareas[0].props.onChange({ target: { value: '新的提示词' } })
tree = await renderPanel()
check('prompt edited', textOf(tree).includes('有未保存的定义修改'))

// launch the optimizer and collect the candidate
const optimize = findAll(tree, node => node.tag === 'button' && textOf(node).includes('AI 优化提示词'))[0]
check('optimize button enabled after save?', optimize !== undefined)
// dirty blocks the optimizer: save first
const save = findAll(tree, node => node.tag === 'button' && textOf(node) === '保存定义')[0]
save.props.onClick()
await new Promise(resolve => setTimeout(resolve, 20))
tree = await renderPanel()
const optimize2 = findAll(tree, node => node.tag === 'button' && textOf(node).includes('AI 优化提示词'))[0]
check('optimize available after save', optimize2 !== undefined && optimize2.props.disabled !== true)
optimize2.props.onClick()
// the panel polls the optimize status every 1.5s
await new Promise(resolve => setTimeout(resolve, 1700))
tree = await renderPanel()
const afterOptimize = textOf(tree)
const candidate = findAll(tree, node => node.tag === 'textarea' && node.props.value === '更具体的提示词')[0]
if (process.env.AG_DEBUG === '1') {
  console.log('DEBUG endpoints:', calls.map(call => call[0]).join(','))
  console.log('DEBUG candidate textarea:', candidate !== undefined)
}
check('optimize candidate shown', afterOptimize.includes('候选提示词') && candidate !== undefined)
check('optimize used saved prompt', calls.some(call => call[0] === 'optimize/start'))

for (const [name, value] of report) console.log((value === true ? 'PASS ' : 'FAIL ') + name)
const failures = report.filter(([, value]) => value !== true)
console.log(`\n${report.length - failures.length}/${report.length} passed`)
if (failures.length > 0) process.exitCode = 1
