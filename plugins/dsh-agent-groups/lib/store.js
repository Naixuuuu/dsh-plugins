/**
 * Durable store for agent groups, group collections and saved flows.
 *
 * The whole document is one JSON file in the profile directory:
 *   { version, groups: [...], collections: [...], flows: [...], sessions: {...}, optimize: {...} }
 *
 * Nothing here imports a Harness package: the plugin must load from a linked
 * workspace directory where only Node builtins resolve.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const DOC_VERSION = 2
const MAX_GROUPS = 24
const MAX_AGENTS = 24
const MAX_COLLECTIONS = 24
const MAX_FLOWS = 24
const MAX_STEPS = 40
const MAX_PROMPT = 20000
const MAX_SESSIONS = 500
const MAX_OPTIMIZE = 40

const ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/

/** Where the document lives: the profile when the Host runs one, else the home dir. */
export function storePath() {
  const profile = process.env.DSH_PROFILE_DIR
  if (typeof profile === 'string' && profile.trim() !== '') return join(profile.trim(), 'agent-groups.json')
  return join(homedir(), '.dsh', 'agent-groups.json')
}

function text(value, max = 400) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function id(value, fallback) {
  const raw = text(value, 32).trim().toLowerCase()
  return ID_PATTERN.test(raw) ? raw : fallback
}

function seedAgent(name, title, purpose, when, prompt) {
  return {
    id: name,
    name,
    title,
    purpose,
    when,
    prompt,
    provider: '',
    model: '',
    effort: '',
    preset: '',
  }
}

/** Built-in starter groups so the editor is never empty on first open. */
export function seedDocument() {
  return {
    version: DOC_VERSION,
    collections: [
      { id: 'product', name: '产品研发' },
    ],
    groups: [
      {
        id: 'dev',
        name: '开发组',
        description: '研发小组：实现、自测与评审，可按任务并行拆活。',
        collection: 'product',
        enabledByDefault: true,
        agents: [
          seedAgent(
            'frontend',
            '前端实现',
            '改界面、样式与交互，不碰后端接口。',
            '需要改页面、组件或前端行为时。',
            '你是资深前端工程师。先读清相关组件与样式约定，再做最小改动；交付时说明改了哪些文件、如何验证，并主动指出未覆盖的边界情况。',
          ),
          seedAgent(
            'backend',
            '后端实现',
            '接口、数据模型、迁移与校验。',
            '需要新增或修改服务端行为时。',
            '你是资深后端工程师。改动前先确认现有接口契约与数据流，保持向后兼容；交付时列出接口变化、数据迁移步骤与回滚方式。',
          ),
          seedAgent(
            'reviewer',
            '只读评审',
            '只看不改：跑测试、审 diff、给结论。',
            '代码或配置落地后需要独立验收时。',
            '你是严格的代码评审者。只读与执行检查类命令，不修改文件。逐条指出问题（位置、原因、建议），最后给出一句结论：可以合并或需要返工。',
          ),
        ],
      },
      {
        id: 'design',
        name: '设计组',
        description: '设计小组：交互、视觉与交付物，产出可打开的稿子。',
        collection: 'product',
        enabledByDefault: false,
        agents: [
          seedAgent(
            'interaction',
            '交互设计',
            '梳理流程、状态与边界，产出交互说明。',
            '需求还不清楚或流程有歧义时。',
            '你是交互设计师。先列清用户目标、关键路径、异常状态，再给方案；输出可直接执行的结构说明，而不是形容词。',
          ),
          seedAgent(
            'visual',
            '视觉设计',
            '版式、配色、组件样式与视觉交付。',
            '界面需要定稿或需要视觉打磨时。',
            '你是视觉设计师。沿用项目现有的设计语言，给出具体的尺寸、间距、色值与字体层级；交付 HTML/CSS 原型或图片，并说明取舍。',
          ),
        ],
      },
    ],
    flows: [
      {
        id: 'review-loop',
        name: '实现 → 评审 → 返工',
        description: '先让实现组落地，再由评审组只读验收，未通过就退回同一组返工。',
        notes: '涉及算力或额度时先说明预算；资源不可用（欠费、额度不足）时立即停止并告知用户。',
        steps: [
          {
            id: 'step-1',
            title: '实现',
            owner: 'dev/frontend',
            task: '按需求完成实现，给出改动文件、验证方式与未覆盖的风险。',
            acceptance: '改动可运行，且有可复现的验证步骤',
            dependsOn: [],
          },
          {
            id: 'step-2',
            title: '评审',
            owner: 'dev/reviewer',
            task: '只读评审上一环的实现：跑测试、看 diff，逐条指出问题并给出「可以合并 / 需要返工」的结论。',
            acceptance: '结论明确，问题带位置与修改建议',
            dependsOn: ['step-1'],
          },
        ],
      },
    ],
    sessions: {},
    optimize: {},
  }
}

/** Normalize one agent row; unknown fields are dropped so the file stays small. */
function normalizeAgent(raw, index) {
  const name = id(raw?.name, `agent-${index + 1}`)
  return {
    id: name,
    name,
    title: text(raw?.title, 80),
    purpose: text(raw?.purpose, 300),
    when: text(raw?.when, 200),
    prompt: text(raw?.prompt, MAX_PROMPT),
    provider: text(raw?.provider, 80),
    model: text(raw?.model, 120),
    effort: text(raw?.effort, 40),
    preset: id(raw?.preset, '') === '' ? '' : text(raw.preset, 64),
  }
}

function collectionId(value) {
  const raw = text(value, 32).trim().toLowerCase()
  return ID_PATTERN.test(raw) ? raw : ''
}

function normalizeGroup(raw, index) {
  const agents = Array.isArray(raw?.agents) ? raw.agents.slice(0, MAX_AGENTS) : []
  return {
    id: id(raw?.id, `group-${index + 1}`),
    name: text(raw?.name, 80) || `组 ${index + 1}`,
    description: text(raw?.description, 400),
    collection: collectionId(raw?.collection),
    enabledByDefault: raw?.enabledByDefault === true,
    agents: agents.map(normalizeAgent),
  }
}

function normalizeCollection(raw, index) {
  return {
    id: id(raw?.id, `collection-${index + 1}`),
    name: text(raw?.name, 80) || `集合 ${index + 1}`,
  }
}

function normalizeStep(raw, index) {
  const dependsOn = Array.isArray(raw?.dependsOn)
    ? raw.dependsOn.filter(item => typeof item === 'string').slice(0, MAX_STEPS)
    : []
  return {
    id: id(raw?.id, `step-${index + 1}`),
    title: text(raw?.title, 120) || `步骤 ${index + 1}`,
    owner: text(raw?.owner, 96),
    task: text(raw?.task, 4000),
    acceptance: text(raw?.acceptance, 600),
    dependsOn,
  }
}

function normalizeFlow(raw, index) {
  const steps = Array.isArray(raw?.steps) ? raw.steps.slice(0, MAX_STEPS) : []
  return {
    id: id(raw?.id, `flow-${index + 1}`),
    name: text(raw?.name, 80) || `流程 ${index + 1}`,
    description: text(raw?.description, 400),
    notes: text(raw?.notes, 2000),
    steps: steps.map(normalizeStep),
  }
}

/** Drop duplicated ids so the UI and the tool never address two rows at once. */
function dedupe(rows, prefix, syncName = false) {
  const seen = new Set()
  return rows.map((row, index) => {
    let candidate = row.id
    if (candidate === '' || seen.has(candidate)) candidate = `${prefix}-${index + 1}`
    seen.add(candidate)
    return syncName ? { ...row, id: candidate, name: candidate } : { ...row, id: candidate }
  })
}

/** Coerce unknown JSON into the current document shape. */
export function normalizeDocument(raw) {
  const groups = Array.isArray(raw?.groups) ? raw.groups.slice(0, MAX_GROUPS).map(normalizeGroup) : []
  const collections = Array.isArray(raw?.collections)
    ? raw.collections.slice(0, MAX_COLLECTIONS).map(normalizeCollection)
    : []
  const flows = Array.isArray(raw?.flows) ? raw.flows.slice(0, MAX_FLOWS).map(normalizeFlow) : []
  const normalizedCollections = dedupe(collections, 'collection')
  const collectionIds = new Set(normalizedCollections.map(item => item.id))
  const document = {
    version: DOC_VERSION,
    collections: normalizedCollections,
    groups: dedupe(groups, 'group').map(group => ({
      ...group,
      collection: collectionIds.has(group.collection) ? group.collection : '',
      agents: dedupe(group.agents, 'agent', true),
    })),
    flows: dedupe(flows.map(flow => ({ ...flow, steps: dedupe(flow.steps, 'step') })), 'flow'),
    sessions: {},
    optimize: {},
  }
  const flowIds = new Set(document.flows.map(flow => flow.id))
  const sessions = raw?.sessions !== null && typeof raw?.sessions === 'object' ? raw.sessions : {}
  for (const [sessionId, value] of Object.entries(sessions).slice(0, MAX_SESSIONS)) {
    if (typeof sessionId !== 'string' || sessionId === '') continue
    const enabled = Array.isArray(value?.enabled)
      ? value.enabled.filter(item => typeof item === 'string').slice(0, MAX_GROUPS)
      : undefined
    const flowId = text(value?.flowId, 64)
    document.sessions[sessionId] = {
      enabled,
      allowNewAgents: value?.allowNewAgents !== false,
      flowId: flowIds.has(flowId) ? flowId : '',
      updatedAt: Number.isFinite(value?.updatedAt) ? value.updatedAt : 0,
    }
  }
  const optimize = raw?.optimize !== null && typeof raw.optimize === 'object' ? raw.optimize : {}
  for (const [key, value] of Object.entries(optimize).slice(-MAX_OPTIMIZE)) {
    if (typeof key !== 'string' || typeof value !== 'object' || value === null) continue
    document.optimize[key] = {
      status: value.status === 'done' || value.status === 'error' ? value.status : 'running',
      child: text(value.child, 64),
      text: text(value.text, MAX_PROMPT),
      error: text(value.error, 600),
      at: Number.isFinite(value.at) ? value.at : 0,
    }
  }
  return document
}

/** Resolve the effective state of one conversation. */
export function sessionState(document, sessionId) {
  const stored = document.sessions[sessionId]
  const enabled = stored?.enabled ?? document.groups.filter(group => group.enabledByDefault).map(group => group.id)
  const flowId = stored?.flowId ?? ''
  return {
    enabled: enabled.filter(groupId => document.groups.some(group => group.id === groupId)),
    allowNewAgents: stored?.allowNewAgents !== false,
    flowId: document.flows.some(flow => flow.id === flowId) ? flowId : '',
  }
}

/** The saved flow selected for this conversation, if any. */
export function selectedFlow(document, sessionId) {
  const { flowId } = sessionState(document, sessionId)
  if (flowId === '') return undefined
  return document.flows.find(flow => flow.id === flowId)
}

/** Every enabled member, addressed as `group-id/agent-name`. */
export function enabledMembers(document, sessionId) {
  const state = sessionState(document, sessionId)
  const members = []
  for (const group of document.groups) {
    if (!state.enabled.includes(group.id)) continue
    for (const agent of group.agents) members.push({ group, agent, address: `${group.id}/${agent.name}` })
  }
  return members
}

/** Read the document, falling back to the seed when it is missing or unreadable. */
export async function readDocument() {
  const path = storePath()
  let raw
  try {
    raw = await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return seedDocument()
    throw error
  }
  try {
    return normalizeDocument(JSON.parse(raw))
  } catch {
    return seedDocument()
  }
}

/** Replace the document atomically so a crash cannot truncate the file. */
export async function writeDocument(document) {
  const path = storePath()
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(normalizeDocument(document), null, 2)}\n`, 'utf8')
  await rename(temporary, path)
}

/** Drop the oldest session entries once the cap is exceeded. */
export function pruneSessions(document) {
  const entries = Object.entries(document.sessions)
  if (entries.length <= MAX_SESSIONS) return document
  entries.sort((left, right) => (left[1].updatedAt ?? 0) - (right[1].updatedAt ?? 0))
  for (const [key] of entries.slice(0, entries.length - MAX_SESSIONS)) delete document.sessions[key]
  return document
}
