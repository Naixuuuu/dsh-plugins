/**
 * Agent groups — Host half.
 *
 * Owns the durable group document, the roster prompt section, the
 * `team_delegate` tool, the delegation gate, and the Web RPC route
 * `/api/agent-groups/*` used by the browser half.
 *
 * Deliberately imports only Node builtins and its own modules: the bundle is
 * installed from a linked workspace directory where only builtins resolve.
 */
import {
  enabledMembers,
  normalizeDocument,
  pruneSessions,
  readDocument,
  seedDocument,
  sessionState,
  storePath,
  writeDocument,
} from './lib/store.js'
import {
  delegationPrompt,
  flowSection,
  optimizerChildName,
  optimizerPrompt,
  rosterSection,
} from './lib/roster.js'

const DELEGATION_TOOLS = new Set(['subagent', 'subagent_fork', 'workflow', 'team_delegate'])
const OPTIMIZE_TIMEOUT_MS = 300000

/** Lower-first ordering inside the assembled system prompt. */
const ROSTER_ORDER = 7410

export const inject = ['tools', 'systemPrompt']

export function apply(ctx) {
  /** @type {ReturnType<typeof seedDocument> | undefined} */
  let document
  let loading
  let subagents
  let writeChain = Promise.resolve()
  const running = new Map()

  const load = () => {
    // After a write the in-memory document is authoritative; the initial read
    // promise must not resurrect the seed copy.
    if (document !== undefined) return Promise.resolve(document)
    if (loading === undefined) {
      loading = readDocument().then(value => {
        document = value
        return value
      })
    }
    return loading
  }

  /**
   * Sessions key the toggles: a subagent inherits its root conversation's
   * setting, so state is always stored under the top-level session id.
   */
  const rootKey = agent => {
    const agents = ctx.get('agents')
    let session = agent?.session
    for (let depth = 0; depth < 20; depth += 1) {
      const parentId = session?.header?.parentSession
      if (parentId === undefined) break
      const parent = agents?.get(parentId)
      if (parent === undefined) break
      session = parent.session
    }
    return session?.id
  }

  /** Resolve a client-supplied session id to the conversation that owns the toggles. */
  const resolveKey = sessionId => {
    const agent = ctx.get('agents')?.get(sessionId)
    if (agent === undefined) return sessionId
    return rootKey(agent) ?? sessionId
  }

  ctx.effect(() => {
    load().catch(error => {
      ctx.logger?.error?.('agent-groups: cannot read the group document', error)
    })
    return () => {}
  }, 'agent-groups: load')

  /** Persist a mutated document, serialized so two writers cannot interleave. */
  const persist = next => {
    const task = writeChain.then(async () => {
      const prepared = pruneSessions(normalizeDocument(next))
      await writeDocument(prepared)
      document = prepared
      return prepared
    })
    writeChain = task.catch(() => {})
    return task
  }

  ctx.inject(['subagents'], scope => {
    subagents = scope.subagents
    scope.effect(() => () => {
      subagents = undefined
    }, 'agent-groups: subagents')
  })

  // ------------------------------------------------------------ prompt section

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'agent-groups:roster',
    order: ROSTER_ORDER,
    interpolate: false,
    text: ({ agent }) => {
      if (agent === undefined || document === undefined) return ''
      // Only the root conversation gets a roster: children cannot delegate further.
      if (agent.session?.header?.parentSession !== undefined) return ''
      return rosterSection(document, rootKey(agent) ?? agent.session.id)
    },
  }), 'agent-groups: roster section')

  // The selected flow is its own section so switching flows changes only that block.
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'agent-groups:flow',
    order: ROSTER_ORDER + 1,
    interpolate: false,
    text: ({ agent }) => {
      if (agent === undefined || document === undefined) return ''
      if (agent.session?.header?.parentSession !== undefined) return ''
      return flowSection(document, rootKey(agent) ?? agent.session.id)
    },
  }), 'agent-groups: flow section')

  // ------------------------------------------------------------------- gating

  ctx.effect(() => ctx.tools.guard(execution => {
    const agent = execution.agent
    if (agent === undefined || document === undefined) return undefined
    if (!DELEGATION_TOOLS.has(execution.name)) return undefined
    const state = sessionState(document, rootKey(agent) ?? agent.session.id)
    if (state.allowNewAgents !== false) return undefined
    return `本会话已关闭「允许主 Agent 新建子 Agent」（Agent 组面板可打开），不能用 ${execution.name}。`
      + '请自己完成；确实需要人手时，请在回复里说明并请用户打开该开关。'
  }), 'agent-groups: delegation guard')

  // -------------------------------------------------------------- delegate tool

  ctx.effect(() => ctx.tools.register({
    name: 'team_delegate',
    description: 'Delegate one task to a configured member of an enabled Agent group. '
      + 'The roster section in your system prompt lists the available "group/member" addresses and what each member does. '
      + 'The member runs in its own session with its own prompt and model; it does not see this conversation, '
      + 'so the task must carry all context the member needs. The call returns the member name immediately; '
      + 'the member\'s final answer arrives later as a completion notice. Start independent delegations together.',
    parameters: {
      type: 'object',
      properties: {
        agent: {
          type: 'string',
          description: 'Member address from the roster, as "group-id/member-name" (or just the member name when it is unique).',
        },
        task: {
          type: 'string',
          description: 'Complete task brief: goal, acceptance criteria, files or areas involved, and any context the member cannot see.',
        },
      },
      required: ['agent', 'task'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: { started: { type: 'string' }, agent: { type: 'string' }, note: { type: 'string' } },
        required: ['started', 'agent'],
        additionalProperties: true,
      },
      render: (_args, value) => [{ type: 'text', text: `started ${value.agent} as subagent ${value.started}` }],
    },
    isConcurrencySafe: () => true,
    execute: async (args, exec) => {
      const agent = exec.agent
      if (agent === undefined) throw new Error('team_delegate requires a running Agent session.')
      const current = document ?? await load()
      const state = sessionState(current, agent.session.id)
      if (state.allowNewAgents === false) {
        throw new Error('本会话已关闭新建子 Agent，不能派活。请自己完成，或请用户打开「允许主 Agent 新建 Agent」开关。')
      }
      const members = enabledMembers(current, agent.session.id)
      if (members.length === 0) {
        throw new Error('本会话没有启用任何 Agent 组成员。请自己完成，或请用户打开某个组的开关。')
      }
      const wanted = String(args.agent ?? '').trim()
      const lowered = wanted.toLowerCase()
      const exact = members.find(member => member.address === lowered)
      const matches = exact !== undefined
        ? [exact]
        : members.filter(member => member.agent.name === lowered || member.address.endsWith(`/${lowered}`))
      if (matches.length === 0) {
        throw new Error(`没有可用的成员 "${wanted}"。可用：${members.map(member => member.address).join('、')}`)
      }
      if (matches.length > 1) {
        throw new Error(`"${wanted}" 在多组中重名，请用完整地址：${matches.map(member => member.address).join('、')}`)
      }
      if (subagents === undefined) throw new Error('子 Agent 服务不可用（当前配置未挂载 subagents）。')
      const member = matches[0]
      const prompt = delegationPrompt(member, String(args.task ?? ''))
      const options = {}
      if (member.agent.provider !== '' || member.agent.model !== '') {
        if (member.agent.provider !== '') options.provider = member.agent.provider
        if (member.agent.model !== '') options.model = member.agent.model
        if (member.agent.effort !== '') options.reasoningEffort = member.agent.effort
      }
      const base = {
        provider: 'spawn',
        label: `${member.group.id}/${member.agent.name}`,
        prompt: [{ type: 'text', text: prompt }],
        parent: agent,
        signal: exec.signal,
        delivery: 'parent',
        ...Object.keys(options).length === 0 ? {} : { agentOptions: options },
        ...member.agent.preset === '' ? {} : { agentPreset: member.agent.preset },
      }
      let started
      try {
        started = await subagents.startActivation({ ...base, name: member.agent.name })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/DUPLICATE_AGENT_NAME|INVALID_AGENT_NAME/i.test(message)) throw error
        started = await subagents.startActivation(base)
      }
      return {
        started: started.name,
        agent: member.address,
        note: 'The member works in the background; its final answer arrives as a completion notice. Do not poll.',
      }
    },
  }), 'agent-groups: team_delegate tool')

  // ------------------------------------------------------------------- RPC API

  const stateFor = (current, sessionId) => ({
    groups: current.groups,
    collections: current.collections,
    flows: current.flows,
    session: sessionState(current, sessionId),
    roster: rosterSection(current, sessionId),
    flow: flowSection(current, sessionId),
    meta: { store: storePath(), sessionKey: sessionId },
  })

  const validateGroups = groups => {
    if (!Array.isArray(groups)) throw new Error('groups must be an array')
    const ids = new Set()
    for (const group of groups) {
      if (typeof group?.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(group.id)) {
        throw new Error(`组 id 不合法：「${String(group?.id ?? '')}」。只允许小写字母开头，后接小写字母、数字或连字符，最多 32 位。`)
      }
      if (ids.has(group.id)) throw new Error(`组 id 重复：「${group.id}」。`)
      ids.add(group.id)
      const names = new Set()
      for (const agent of Array.isArray(group.agents) ? group.agents : []) {
        if (typeof agent?.name !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(agent.name)) {
          throw new Error(`成员名不合法：「${String(agent?.name ?? '')}」（组 ${group.id}）。规则同组 id。`)
        }
        if (names.has(agent.name)) throw new Error(`成员名重复：「${group.id}/${agent.name}」。`)
        names.add(agent.name)
      }
    }
  }

  const validateCollections = collections => {
    if (!Array.isArray(collections)) throw new Error('collections must be an array')
    const ids = new Set()
    for (const item of collections) {
      if (typeof item?.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(item.id)) {
        throw new Error(`集合 id 不合法：「${String(item?.id ?? '')}」。规则同组 id。`)
      }
      if (ids.has(item.id)) throw new Error(`集合 id 重复：「${item.id}」。`)
      ids.add(item.id)
    }
  }

  const validateFlows = flows => {
    if (!Array.isArray(flows)) throw new Error('flows must be an array')
    const ids = new Set()
    for (const flow of flows) {
      if (typeof flow?.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(flow.id)) {
        throw new Error(`流程 id 不合法：「${String(flow?.id ?? '')}」。规则同组 id。`)
      }
      if (ids.has(flow.id)) throw new Error(`流程 id 重复：「${flow.id}」。`)
      ids.add(flow.id)
      const stepIds = new Set()
      const steps = Array.isArray(flow.steps) ? flow.steps : []
      for (const step of steps) {
        if (typeof step?.id === 'string' && step.id !== '') {
          if (!/^[a-z][a-z0-9-]{0,31}$/.test(step.id)) throw new Error(`步骤 id 不合法：「${step.id}」（流程 ${flow.id}）。`)
          if (stepIds.has(step.id)) throw new Error(`步骤 id 重复：「${step.id}」（流程 ${flow.id}）。`)
          stepIds.add(step.id)
        }
        if (step?.owner !== undefined && typeof step.owner !== 'string') {
          throw new Error(`步骤负责人必须是字符串（流程 ${flow.id}）。`)
        }
      }
    }
  }

  const handlers = {
    async state(payload) {
      const current = await load()
      return stateFor(current, resolveKey(String(payload.sessionId ?? '')))
    },

    async save(payload) {
      const sessionId = resolveKey(String(payload.sessionId ?? ''))
      validateGroups(payload.groups)
      const current = await load()
      const collections = payload.collections === undefined ? current.collections : payload.collections
      const flows = payload.flows === undefined ? current.flows : payload.flows
      validateCollections(collections)
      validateFlows(flows)
      const next = {
        ...current,
        groups: payload.groups,
        collections,
        flows,
      }
      const saved = await persist(next)
      return stateFor(saved, sessionId)
    },

    async session(payload) {
      const sessionId = resolveKey(String(payload.sessionId ?? ''))
      if (sessionId === '') throw new Error('sessionId is required')
      const current = await load()
      const enabled = Array.isArray(payload.enabled)
        ? payload.enabled.filter(id => typeof id === 'string' && current.groups.some(group => group.id === id))
        : sessionState(current, sessionId).enabled
      const next = {
        ...current,
        sessions: {
          ...current.sessions,
          [sessionId]: {
            enabled,
            allowNewAgents: payload.allowNewAgents !== false,
            flowId: typeof payload.flowId === 'string'
              ? payload.flowId
              : sessionState(current, sessionId).flowId,
            updatedAt: Date.now(),
          },
        },
      }
      const saved = await persist(next)
      return stateFor(saved, sessionId)
    },

    async 'session/reset'(payload) {
      const sessionId = resolveKey(String(payload.sessionId ?? ''))
      if (sessionId === '') throw new Error('sessionId is required')
      const current = await load()
      const sessions = { ...current.sessions }
      delete sessions[sessionId]
      const saved = await persist({ ...current, sessions })
      return stateFor(saved, sessionId)
    },

    async 'optimize/start'(payload) {
      const sessionId = resolveKey(String(payload.sessionId ?? ''))
      const current = await load()
      const agent = ctx.get('agents')?.get(sessionId)
      if (agent === undefined) throw new Error('找不到这个会话正在运行的 Agent（会话可能已结束）。')
      if (subagents === undefined) throw new Error('子 Agent 服务不可用（当前配置未挂载 subagents）。')
      const group = current.groups.find(item => item.id === payload.groupId)
      const member = group?.agents.find(item => item.name === payload.agentName)
      if (group === undefined || member === undefined) throw new Error('找不到这个成员，先保存定义再试。')

      const key = `${group.id}/${member.name}`
      const previous = running.get(key)
      if (previous !== undefined) await previous.dispose().catch(() => {})
      running.delete(key)

      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), OPTIMIZE_TIMEOUT_MS)
      const childName = optimizerChildName(member)
      let activation
      try {
        activation = await subagents.startActivation({
          provider: 'spawn',
          label: `optimize prompt: ${key}`,
          name: childName,
          prompt: [{ type: 'text', text: optimizerPrompt(current, group, member) }],
          parent: agent,
          signal: controller.signal,
          delivery: 'caller',
        })
      } catch (error) {
        clearTimeout(timeout)
        const message = error instanceof Error ? error.message : String(error)
        if (!/DUPLICATE_AGENT_NAME|INVALID_AGENT_NAME/i.test(message)) throw error
        activation = await subagents.startActivation({
          provider: 'spawn',
          label: `optimize prompt: ${key}`,
          prompt: [{ type: 'text', text: optimizerPrompt(current, group, member) }],
          parent: agent,
          signal: controller.signal,
          delivery: 'caller',
        })
      }
      running.set(key, { activation, controller })
      const record = { status: 'running', child: activation.name, text: '', error: '', at: Date.now() }
      activation.result.then(async result => {
        clearTimeout(timeout)
        running.delete(key)
        const text = (result.output ?? [])
          .filter(block => block.type === 'text')
          .map(block => String(block.text ?? ''))
          .join('\n')
          .trim()
        const failed = result.stopReason !== 'completed' || text === ''
        const finished = {
          status: failed ? 'error' : 'done',
          child: activation.name,
          text: failed ? '' : text,
          error: failed ? `优化未完成（stop reason: ${String(result.stopReason)}）。` : '',
          at: Date.now(),
        }
        await persist({
          ...(document ?? current),
          optimize: { ...(document ?? current).optimize, [key]: finished },
        }).catch(() => {})
      }, async error => {
        clearTimeout(timeout)
        running.delete(key)
        await persist({
          ...(document ?? current),
          optimize: {
            ...(document ?? current).optimize,
            [key]: { status: 'error', child: activation?.name ?? '', text: '', error: error instanceof Error ? error.message : String(error), at: Date.now() },
          },
        }).catch(() => {})
      })
      await persist({
        ...current,
        optimize: { ...current.optimize, [key]: record },
      }).catch(() => {})
      return { key, child: activation.name }
    },

    async 'optimize/status'(payload) {
      const key = String(payload.key ?? '')
      const live = running.get(key)
      if (live !== undefined) return { status: 'running', child: live.activation.name, text: '', error: '' }
      const current = await load()
      const saved = current.optimize[key]
      if (saved === undefined) return { status: 'error', text: '', error: '优化记录已丢失，请重新发起。' }
      return { status: saved.status, text: saved.text, error: saved.error }
    },
  }

  ctx.inject(['connection'], scope => {
    const disposers = []
    for (const endpoint of Object.keys(handlers)) {
      const method = `agent-groups/${endpoint}`
      disposers.push(scope.connection.fetch.register({
        path: `/api/${method}`,
        methods: ['POST'],
        requestBody: 'buffered',
        async fetch(request) {
          if (!request.headers.get('content-type')?.startsWith('application/json')) {
            return new Response('Expected JSON', { status: 415 })
          }
          let body
          try {
            body = await request.json()
          } catch {
            return new Response('Invalid JSON', { status: 400 })
          }
          if (body?.type !== 'client-request' || typeof body.rpcId !== 'string' || body.method !== method) {
            return new Response('Invalid DSH RPC', { status: 400 })
          }
          let result
          try {
            const value = await handlers[endpoint](body.payload ?? {})
            result = { ok: true, value }
          } catch (error) {
            result = {
              ok: false,
              error: {
                code: 'agent-groups',
                message: error instanceof Error ? error.message : String(error),
                details: {},
              },
            }
          }
          return Response.json({ type: 'server-response', rpcId: body.rpcId, result })
        },
      }))
    }
    return scope.effect(() => () => {
      for (const dispose of disposers.reverse()) dispose()
    }, 'agent-groups: rpc routes')
  })
}

export { normalizeDocument }
