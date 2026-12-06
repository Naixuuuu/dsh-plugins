/**
 * Plugin shelf: compare the setup manifest published in a GitHub repository with
 * this machine's profile, and install whatever is missing.
 *
 * The manifest is plain JSON (`dsh-manifest.json`) committed at the repository
 * root. It records three kinds of additions, because this profile has all three:
 * `plugins` (bundle packages with an install spec), `skills` (skill directories
 * copied into the skills root) and `mcpServers` (mcp-manager entries that need a
 * local Python environment). The plugin also registers a `dsh-plugin-shelf` skill
 * so the agent knows the workflow without being told.
 * @module dsh-plugin-shelf
 */

import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-plugin-shelf'

export const inject = ['tools']

const DEFAULT_REPO = 'Naixuuuu/dsh-plugins'
const DEFAULT_REF = 'main'
const DEFAULT_MANIFEST = 'dsh-manifest.json'
const RAW_BASE = 'https://raw.githubusercontent.com'
const API_BASE = 'https://api.github.com'
const GITHUB_TOKEN_RECORD = 'dsh-github/token'
const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))
const EMBEDDED_MANIFEST = join(PACKAGE_DIR, 'manifest.json')
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SKILL_NAME = 'dsh-plugin-shelf'

const SKILL_CONTENT = `# dsh-plugin-shelf

用清单（manifest）对比「GitHub 上发布的环境」与「本机 Profile」，并在一台新机器上补齐。清单里有三类东西：

- plugins：插件包（bundle），按 spec 安装；
- skills：skill 目录，复制到 skills 根目录；
- mcpServers：mcp-manager 的 MCP 服务器条目，需要本机 Python 环境，只报状态、给出手动步骤。

## 何时用

- 用户问「我的插件装了哪些 / 哪些没装 / 换电脑怎么一次装好」。
- 在另一台机器上恢复同一套 DSH 环境（插件 + skill + MCP）。
- 刚装完 DSH，需要按清单补齐。

## 怎么做

1. 调 plugin_shelf_status（离线或私库读不到时加 offline: true）。它返回：
   - dsh.running / dsh.recorded / dsh.matches：本机 DSH 版本与清单记录版本的对比；
   - counts 与 missing：插件缺口；skills.missing：skill 缺口；mcpServers.missing：没在本机 profile patch 里配置的 MCP 服务器；
   - extras：本机装了但清单里没有的插件。
2. 把结果用中文讲清楚：三类各缺什么、DSH 版本是否一致。不要把整段 JSON 直接贴给用户。
3. 用户明确要求安装时，调 plugin_shelf_install，必须带 confirm: true；only: ["名称"] 可只处理一部分。插件走 Profile 安装接口，skill 会从 GitHub 下载到 skills 根目录，MCP 服务器放在返回的 manual 里。
4. 装完再调一次 plugin_shelf_status 确认 missing 归零，并提醒用户：新建会话后新插件/新 skill 才会出现，MCP 服务器改完 profile patch 需要重启 DSH。
5. DSH 版本不一致（dsh.matches 为 false）时先提醒用户；dsh-codex-parity 这类锁上游包版本的 bundle 可能因此装不上。

## 清单在哪

- 仓库：Naixuuuu/dsh-plugins（可在插件配置里改 repo / ref / manifestPath）
- 文件：dsh-manifest.json，schemaVersion 2。
- 插件安装源形如 github:Naixuuuu/dsh-plugins#path:/plugins/<目录>，由 pnpm 解析到仓库子目录。
- 插件包内自带一份 manifest.json 快照，网络或权限不可用时作为兜底。

## 注意

- 安装会改 Profile 或 skills 目录，影响这台机器上的所有会话；必须先得到用户同意。
- 私库拉取需要 token：依次取插件配置、dsh-github 的凭据记录、GITHUB_TOKEN / GH_TOKEN 环境变量。
- 插件安装源走 git，机器上必须能执行 git 且能访问 GitHub（代理需在 git 配置或环境变量里）。`

/**
 * Wrap model-facing text in one content block.
 * @param value - text to deliver.
 * @returns the content blocks.
 */
function textOf(value) {
  return [{ type: 'text', text: value }]
}

/**
 * Read and parse one JSON file.
 * @param path - filesystem path.
 * @returns the parsed value, or undefined when the file is missing or malformed.
 */
async function readJsonFile(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return undefined
  }
}

/**
 * Read one text file.
 * @param path - filesystem path.
 * @returns the contents, or undefined when it cannot be read.
 */
async function readTextFile(path) {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return undefined
  }
}

/**
 * Report whether a path exists.
 * @param path - filesystem path.
 * @returns whether stat succeeds.
 */
async function pathExists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

/**
 * Resolve DSH's home directory.
 * @returns the directory, or undefined when neither variable is set.
 */
function dshHome() {
  const explicit = process.env.DSH_HOME
  if (typeof explicit === 'string' && explicit !== '') return explicit
  const home = process.env.USERPROFILE ?? process.env.HOME
  if (typeof home !== 'string' || home === '') return undefined
  return join(home, '.dsh')
}

/**
 * Resolve this machine's profile directory.
 * @returns the directory path, or undefined when it cannot be derived.
 */
function profileDirectory() {
  const explicit = process.env.DSH_PROFILE_DIR
  if (typeof explicit === 'string' && explicit !== '') return explicit
  const base = dshHome()
  if (base === undefined) return undefined
  const profile = process.env.DSH_PROFILE ?? 'desktop'
  return join(base, 'profiles', profile)
}

/**
 * Resolve the skills root the filesystem provider reads.
 * @returns the directory, or undefined when DSH home cannot be derived.
 */
function skillsDirectory() {
  const base = dshHome()
  return base === undefined ? undefined : join(base, 'skills')
}

/**
 * Read the installed dependency map and selected bundle names of this profile.
 * @param dir - profile directory, or undefined.
 * @returns dependencies, selected bundles, and the profile directory.
 */
async function readLocalProfile(dir) {
  if (dir === undefined) return { dir: null, dependencies: {}, bundles: [] }
  const manifest = await readJsonFile(join(dir, 'package.json'))
  const dependencies = manifest?.dependencies !== null && typeof manifest?.dependencies === 'object'
    ? manifest.dependencies
    : {}
  const bundles = Array.isArray(manifest?.dsh?.profile?.bundles) ? manifest.dsh.profile.bundles : []
  return { dir, dependencies, bundles: bundles.filter(entry => typeof entry === 'string') }
}

/**
 * Read the running DSH version: the installation anchor first, then the version
 * of the shipped base bundle this profile actually composed.
 * @param ctx - plugin context, for the plugin manager service.
 * @returns the version, or undefined when it cannot be read.
 */
async function runningDshVersion(ctx) {
  const installDir = process.env.DSH_INSTALL_DIR
  if (typeof installDir === 'string' && installDir !== '') {
    const manifest = await readJsonFile(join(installDir, 'package.json'))
    if (typeof manifest?.version === 'string') return manifest.version
  }
  const manager = ctx.get('pluginManager')
  if (manager !== undefined && typeof manager.listBundles === 'function') {
    try {
      const bundles = await manager.listBundles()
      const base = Array.isArray(bundles) ? bundles.find(bundle => bundle?.name === '@deepseek-ai/dsh-base') : undefined
      if (typeof base?.version === 'string') return base.version
    } catch {
      // A refusing manager leaves the version unknown.
    }
  }
  return undefined
}

/**
 * Read the version a saved dependency spec points at, when it is a local directory.
 * @param spec - the spec saved in the profile manifest.
 * @returns the version, or undefined for registry and git specs.
 */
async function localSpecVersion(spec) {
  if (typeof spec !== 'string') return undefined
  const match = /^(?:link|file):(.+)$/.exec(spec)
  if (match === null) return undefined
  const manifest = await readJsonFile(join(match[1], 'package.json'))
  return typeof manifest?.version === 'string' ? manifest.version : undefined
}

/**
 * Resolve a GitHub token from plugin configuration, the dsh-github credential
 * record, or the environment, in that order.
 * @param config - plugin row configuration.
 * @returns the token, or undefined when no source has one.
 */
async function resolveGithubToken(ctx, config) {
  const configured = typeof config?.token === 'string' ? config.token.trim() : ''
  if (configured !== '') return configured
  const credentials = ctx.get('credentials')
  if (credentials !== undefined && typeof credentials.readRecord === 'function') {
    try {
      const record = await credentials.readRecord(GITHUB_TOKEN_RECORD)
      const payload = record !== undefined && record.kind === 'grant' ? record.payload : undefined
      const token = payload !== null && typeof payload === 'object' ? payload.token : undefined
      if (typeof token === 'string' && token !== '') return token
    } catch {
      // An unreadable store falls through to the environment.
    }
  }
  for (const variable of ['GITHUB_TOKEN', 'GH_TOKEN']) {
    const value = process.env[variable]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return undefined
}

/**
 * Fetch one URL and return its body text.
 * @param url - absolute URL.
 * @param headers - request headers.
 * @returns the body, or a failure description.
 */
async function fetchText(url, headers) {
  if (typeof fetch !== 'function') return { ok: false, reason: 'this Host exposes no global fetch' }
  let host
  try {
    host = new URL(url).host
  } catch {
    return { ok: false, reason: `invalid URL ${url}` }
  }
  let response
  try {
    response = await fetch(url, { headers })
  } catch (error) {
    return { ok: false, reason: `cannot reach ${host}: ${error instanceof Error ? error.message : String(error)}` }
  }
  if (!response.ok) return { ok: false, reason: `HTTP ${response.status} from ${host}` }
  return { ok: true, text: await response.text() }
}

/**
 * Read one file of the repository. The authenticated API is asked first when a
 * token exists, because raw.githubusercontent caches responses for minutes and
 * this manifest changes; without a token the anonymous raw endpoint is the only
 * option.
 * @param path - repository-relative path.
 * @param options - repository coordinates and a token resolver.
 * @returns the body, or a failure description.
 */
async function readRepositoryFile(path, options) {
  const reasons = []
  const token = await options.tokenFor()
  if (token !== undefined) {
    const api = await fetchText(
      `${API_BASE}/repos/${options.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(options.ref)}`,
      {
        accept: 'application/vnd.github.raw',
        authorization: `Bearer ${token}`,
        'user-agent': 'dsh-plugin-shelf',
        'x-github-api-version': '2022-11-28',
      },
    )
    if (api.ok) return api
    reasons.push(`authenticated read: ${api.reason}`)
  }
  const raw = await fetchText(`${RAW_BASE}/${options.repo}/${options.ref}/${path}`, {
    accept: 'text/plain',
    'user-agent': 'dsh-plugin-shelf',
  })
  if (raw.ok) return raw
  reasons.push(`anonymous read: ${raw.reason}`)
  if (token === undefined) reasons.push('no GitHub token is available for the authenticated read')
  return { ok: false, reason: reasons.join('; ') }
}

/**
 * Load the manifest: the repository copy when reachable, otherwise the copy
 * shipped inside this package.
 * @param options - repository coordinates, offline switch, and token resolver.
 * @returns the manifest, where it came from, and any fallback warnings.
 */
async function loadManifest(options) {
  const { repo, ref, manifestPath, offline } = options
  const embedded = await readJsonFile(EMBEDDED_MANIFEST)

  if (!offline) {
    const remote = await readRepositoryFile(manifestPath, options)
    if (remote.ok) {
      try {
        return { manifest: JSON.parse(remote.text), source: `github ${repo}@${ref}`, warnings: [] }
      } catch {
        // A malformed manifest falls through to the packaged copy.
        if (embedded !== undefined) {
          return { manifest: embedded, source: 'embedded copy', warnings: [`${manifestPath} in ${repo} is not valid JSON; using the copy packaged with this plugin`] }
        }
        throw new Error(`${manifestPath} in ${repo} is not valid JSON`)
      }
    }
    if (embedded !== undefined) {
      return { manifest: embedded, source: 'embedded copy', warnings: [`${remote.reason}; using the copy packaged with this plugin`] }
    }
    throw new Error(`Cannot read ${manifestPath} from ${repo}: ${remote.reason}`)
  }

  if (embedded === undefined) throw new Error(`This package has no readable ${EMBEDDED_MANIFEST}`)
  return { manifest: embedded, source: 'embedded copy', warnings: [] }
}

/**
 * Compare the manifest's plugins against the local profile.
 * @param manifest - parsed manifest.
 * @param local - local dependency map and selected bundles.
 * @returns per-plugin state, missing/outdated rows, and extras.
 */
async function evaluatePlugins(manifest, local) {
  const plugins = Array.isArray(manifest?.plugins) ? manifest.plugins : []
  const rows = []
  for (const plugin of plugins) {
    if (plugin === null || typeof plugin !== 'object' || typeof plugin.name !== 'string') continue
    const spec = local.dependencies[plugin.name]
    const installed = spec !== undefined || local.bundles.includes(plugin.name)
    const installedVersion = installed ? await localSpecVersion(spec) : undefined
    const wantedVersion = typeof plugin.version === 'string' ? plugin.version : undefined
    const outdated = installed && installedVersion !== undefined && wantedVersion !== undefined && installedVersion !== wantedVersion
    rows.push({
      name: plugin.name,
      version: wantedVersion ?? null,
      state: !installed ? 'missing' : outdated ? 'outdated' : 'installed',
      installedVersion: installedVersion ?? null,
      kind: typeof plugin.kind === 'string' ? plugin.kind : undefined,
      spec: typeof plugin.spec === 'string' ? plugin.spec : null,
      path: typeof plugin.path === 'string' ? plugin.path : undefined,
      enabled: plugin.enabled !== false,
      description: typeof plugin.description === 'string' ? plugin.description : undefined,
    })
  }
  const known = new Set(rows.map(row => row.name))
  const extras = Object.keys(local.dependencies)
    .filter(dependency => !known.has(dependency))
    .map(dependency => ({ name: dependency, spec: local.dependencies[dependency] }))
  return {
    plugins: rows,
    missing: rows.filter(row => row.state === 'missing'),
    outdated: rows.filter(row => row.state === 'outdated'),
    extras,
  }
}

/**
 * Compare the manifest's skills against the skills root.
 * @param manifest - parsed manifest.
 * @param root - skills root directory, or undefined.
 * @returns installed and missing skill rows.
 */
async function evaluateSkills(manifest, root) {
  const skills = Array.isArray(manifest?.skills) ? manifest.skills : []
  const entries = []
  for (const skill of skills) {
    if (skill === null || typeof skill !== 'object') continue
    if (typeof skill.name !== 'string' || !SKILL_NAME_RE.test(skill.name)) continue
    if (typeof skill.path !== 'string' || !skill.path.startsWith('skills/') || skill.path.includes('..')) continue
    const target = root === undefined ? undefined : join(root, skill.name)
    const installed = target !== undefined && await pathExists(join(target, 'SKILL.md'))
    entries.push({
      name: skill.name,
      path: skill.path,
      description: typeof skill.description === 'string' ? skill.description : undefined,
      files: Array.isArray(skill.files) ? skill.files.filter(file => typeof file === 'string') : [],
      installed,
      target: target ?? null,
    })
  }
  return {
    entries,
    missing: entries.filter(entry => !entry.installed),
    root: root ?? null,
  }
}

/**
 * Read the MCP server names the profile patch configures under `mcp-manager`.
 * @param dir - profile directory, or null.
 * @returns the configured server names.
 */
async function configuredMcpServers(dir) {
  if (dir === null || dir === undefined) return new Set()
  const text = await readTextFile(join(dir, 'cordis.patch.yml'))
  const names = new Set()
  if (text === undefined) return names
  let serversIndent
  for (const line of text.split('\n')) {
    if (serversIndent !== undefined) {
      if (line.trim() === '' || line.trimStart().startsWith('#')) continue
      const indent = line.match(/^\s*/)[0].length
      if (indent <= serversIndent) {
        serversIndent = undefined
        continue
      }
      const key = /^(\s+)([A-Za-z0-9_.-]+):\s*$/.exec(line)
      if (key !== null && indent === serversIndent + 2) names.add(key[2])
      continue
    }
    const start = /^(\s*)servers:\s*$/.exec(line)
    if (start !== null) serversIndent = start[1].length
  }
  return names
}

/**
 * Compare the manifest's MCP servers against the profile patch.
 * @param manifest - parsed manifest.
 * @param dir - profile directory, or null.
 * @returns configured and missing MCP server rows.
 */
async function evaluateMcp(manifest, dir) {
  const servers = Array.isArray(manifest?.mcpServers) ? manifest.mcpServers : []
  const configured = await configuredMcpServers(dir)
  const entries = []
  for (const server of servers) {
    if (server === null || typeof server !== 'object' || typeof server.name !== 'string') continue
    entries.push({
      name: server.name,
      transport: typeof server.transport === 'string' ? server.transport : 'stdio',
      description: typeof server.description === 'string' ? server.description : undefined,
      requires: server.requires !== null && typeof server.requires === 'object' ? server.requires : undefined,
      commandTemplate: typeof server.commandTemplate === 'string' ? server.commandTemplate : undefined,
      startupTimeoutMs: typeof server.startupTimeoutMs === 'number' ? server.startupTimeoutMs : undefined,
      configured: configured.has(server.name),
    })
  }
  return {
    entries,
    missing: entries.filter(entry => !entry.configured),
  }
}

/**
 * Install one skill by downloading each declared file into the skills root.
 * @param skill - the evaluated skill entry.
 * @param options - repository coordinates, token resolver, and skills root.
 * @returns the written target directory and files.
 */
async function installSkill(skill, options) {
  const target = join(options.skillsRoot, skill.name)
  const written = []
  for (const relative of skill.files) {
    if (relative === '' || relative.startsWith('/') || relative.includes('..')) {
      throw new Error(`the manifest lists an unsafe file path "${relative}" for skill ${skill.name}`)
    }
    const remotePath = `${skill.path}/${relative}`
    const file = await readRepositoryFile(remotePath, options)
    if (!file.ok) throw new Error(`cannot read ${remotePath}: ${file.reason}`)
    const destination = join(target, relative)
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, file.text, 'utf8')
    written.push(destination)
  }
  return { target, written }
}

/**
 * One-line human summary of a report.
 * @param report - comparison report.
 * @returns the summary sentence.
 */
function summarize(report) {
  const parts = []
  const missingPlugins = report.counts.missing
  const missingSkills = report.skills.counts.missing
  const missingMcp = report.mcpServers.counts.missing
  if (missingPlugins === 0 && missingSkills === 0 && missingMcp === 0) {
    parts.push(`Everything in the manifest is installed (${report.counts.total} plugins, ${report.skills.counts.total} skills, ${report.mcpServers.counts.total} MCP servers)`)
  } else {
    const missing = []
    if (missingPlugins > 0) missing.push(`${missingPlugins} plugin${missingPlugins === 1 ? '' : 's'}`)
    if (missingSkills > 0) missing.push(`${missingSkills} skill${missingSkills === 1 ? '' : 's'}`)
    if (missingMcp > 0) missing.push(`${missingMcp} MCP server${missingMcp === 1 ? '' : 's'}`)
    parts.push(`Missing ${missing.join(', ')}`)
  }
  if (report.counts.outdated > 0) parts.push(`${report.counts.outdated} plugin${report.counts.outdated === 1 ? '' : 's'} installed at another version`)
  if (report.dsh.matches === false) parts.push(`running DSH ${report.dsh.running} differs from the recorded ${report.dsh.recorded}`)
  return `${parts.join('; ')}.`
}

/**
 * Install the plugin tools and register the shelf skill.
 * @param ctx - plugin context with the `tools` service injected.
 * @param config - plugin row configuration.
 */
export function apply(ctx, config) {
  const repo = typeof config?.repo === 'string' && config.repo.trim() !== '' ? config.repo.trim() : DEFAULT_REPO
  const ref = typeof config?.ref === 'string' && config.ref.trim() !== '' ? config.ref.trim() : DEFAULT_REF
  const manifestPath = typeof config?.manifestPath === 'string' && config.manifestPath.trim() !== ''
    ? config.manifestPath.trim()
    : DEFAULT_MANIFEST
  const tokenFor = () => resolveGithubToken(ctx, config)
  const remote = { repo, ref, manifestPath, tokenFor }

  /**
   * Load the manifest and compare it with this machine.
   * @param offline - read only the packaged copy.
   * @returns the comparison report.
   */
  async function buildReport(offline) {
    const loaded = await loadManifest({ ...remote, offline })
    const local = await readLocalProfile(profileDirectory())
    const running = await runningDshVersion(ctx)
    const plugins = await evaluatePlugins(loaded.manifest, local)
    const skills = await evaluateSkills(loaded.manifest, skillsDirectory())
    const mcp = await evaluateMcp(loaded.manifest, local.dir)
    const recorded = typeof loaded.manifest?.runtime?.dsh === 'string' ? loaded.manifest.runtime.dsh : undefined
    const result = {
      repo,
      ref,
      manifestSource: loaded.source,
      manifestVersion: typeof loaded.manifest?.schemaVersion === 'number' ? loaded.manifest.schemaVersion : null,
      manifestUpdatedAt: typeof loaded.manifest?.updatedAt === 'string' ? loaded.manifest.updatedAt : undefined,
      profile: local.dir,
      dsh: {
        running: running ?? null,
        recorded: recorded ?? null,
        matches: running !== undefined && recorded !== undefined ? running === recorded : null,
      },
      counts: {
        total: plugins.plugins.length,
        installed: plugins.plugins.filter(row => row.state === 'installed').length,
        missing: plugins.missing.length,
        outdated: plugins.outdated.length,
      },
      missing: plugins.missing.map(({ name: pluginName, version, spec }) => ({ name: pluginName, version, spec })),
      outdated: plugins.outdated.map(({ name: pluginName, version, installedVersion }) => ({ name: pluginName, version, installedVersion })),
      plugins: plugins.plugins,
      extras: plugins.extras,
      skills: {
        root: skills.root,
        counts: {
          total: skills.entries.length,
          installed: skills.entries.filter(entry => entry.installed).length,
          missing: skills.missing.length,
        },
        entries: skills.entries,
        missing: skills.missing.map(({ name: skillName, path: skillPath }) => ({ name: skillName, path: skillPath })),
      },
      mcpServers: {
        counts: {
          total: mcp.entries.length,
          configured: mcp.entries.filter(entry => entry.configured).length,
          missing: mcp.missing.length,
        },
        entries: mcp.entries,
        missing: mcp.missing.map(({ name: serverName, requires }) => ({ name: serverName, requires })),
      },
      warnings: loaded.warnings,
    }
    result.summary = summarize(result)
    return result
  }

  ctx.tools.register({
    name: 'plugin_shelf_status',
    description: 'Compare the setup manifest published on GitHub with this machine: which plugin bundles, skills and MCP servers are missing, plus whether the running DSH version matches the recorded one. Read-only; it changes nothing.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        offline: {
          type: 'boolean',
          description: 'Read only the manifest copy shipped inside this plugin, skipping GitHub. Use it when the network or a private repository blocks the read.',
        },
      },
    },
    output: {
      schema: { type: 'string' },
      render(_args, value) {
        return textOf(value)
      },
    },
    async execute(args) {
      const status = await buildReport(args?.offline === true)
      return JSON.stringify(status, null, 2)
    },
  })

  ctx.tools.register({
    name: 'plugin_shelf_install',
    description: 'Install what the manifest records but this machine lacks: plugin bundles through the profile install API, skills by downloading their files from GitHub into the skills root. MCP servers need a local Python environment, so they are returned as manual steps. This changes the profile and the skills directory for every session; pass confirm: true only after the user agrees. New plugins and skills need a new session before they appear.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        confirm: {
          type: 'boolean',
          description: 'Required acknowledgement that this changes the profile and the skills directory. Anything but true is refused.',
        },
        only: {
          type: 'array',
          items: { type: 'string' },
          description: 'Handle only these manifest names (plugins, skills or MCP servers); omit to handle everything missing.',
        },
      },
      required: ['confirm'],
    },
    output: {
      schema: { type: 'string' },
      render(_args, value) {
        return textOf(value)
      },
    },
    async execute(args) {
      if (args?.confirm !== true) {
        throw new Error('Refusing to change this machine without confirm: true. Ask the user first, then call again with confirm: true.')
      }
      const wanted = Array.isArray(args?.only) ? args.only.filter(entry => typeof entry === 'string') : undefined
      const selected = name => wanted === undefined || wanted.includes(name)
      const current = await buildReport(false)
      const results = []
      let installed = 0
      let failed = 0

      const missingPlugins = current.missing.filter(plugin => selected(plugin.name))
      const manager = ctx.get('pluginManager')
      for (const plugin of missingPlugins) {
        if (plugin.spec === null) {
          results.push({ kind: 'plugin', name: plugin.name, status: 'skipped', reason: 'the manifest records no install spec for this plugin' })
          failed += 1
          continue
        }
        if (manager === undefined || typeof manager.installBundle !== 'function') {
          results.push({ kind: 'plugin', name: plugin.name, status: 'failed', reason: 'the plugin manager service is unavailable, so plugins cannot be installed by this tool' })
          failed += 1
          continue
        }
        try {
          const outcome = await manager.installBundle(plugin.spec, { enabled: plugin.enabled !== false })
          const applied = outcome?.application === 'applied' || outcome?.application === 'restart-required'
          results.push({
            kind: 'plugin',
            name: plugin.name,
            spec: plugin.spec,
            status: applied ? 'installed' : 'failed',
            application: outcome?.application ?? null,
            version: outcome?.version ?? null,
            ...outcome?.nextStep === undefined ? {} : { nextStep: outcome.nextStep },
            ...outcome?.error?.code === undefined ? {} : { error: outcome.error.code },
          })
          if (applied) installed += 1
          else failed += 1
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          results.push({
            kind: 'plugin',
            name: plugin.name,
            spec: plugin.spec,
            status: 'failed',
            error: message,
            reason: /approval|permission|denied/i.test(message) ? 'the install call was refused or not approved' : 'the install call threw',
          })
          failed += 1
        }
      }

      const skillsRoot = skillsDirectory()
      const missingSkills = current.skills.entries.filter(entry => !entry.installed && selected(entry.name))
      for (const skill of missingSkills) {
        if (skillsRoot === undefined) {
          results.push({ kind: 'skill', name: skill.name, status: 'failed', reason: 'cannot resolve the skills directory (no DSH_HOME)' })
          failed += 1
          continue
        }
        if (skill.files.length === 0) {
          results.push({ kind: 'skill', name: skill.name, status: 'skipped', reason: 'the manifest lists no files for this skill' })
          failed += 1
          continue
        }
        try {
          const outcome = await installSkill(skill, { ...remote, skillsRoot })
          results.push({ kind: 'skill', name: skill.name, status: 'installed', target: outcome.target, files: outcome.written.length })
          installed += 1
        } catch (error) {
          results.push({ kind: 'skill', name: skill.name, status: 'failed', error: error instanceof Error ? error.message : String(error) })
          failed += 1
        }
      }

      const manual = current.mcpServers.missing
        .filter(server => selected(server.name))
        .map(server => ({
          kind: 'mcp-server',
          name: server.name,
          pip: server.requires?.pip ?? [],
          commandTemplate: server.commandTemplate ?? null,
          steps: [
            `pip install ${(server.requires?.pip ?? []).join(' ') || '<package>'}`,
            `add an mcpManager servers.${server.name} entry to the profile patch with command ${server.commandTemplate ?? '<server executable>'}`,
            'restart DSH so the MCP server is launched',
          ],
        }))

      const skipped = [
        ...current.missing.filter(plugin => !selected(plugin.name)).map(plugin => plugin.name),
        ...current.skills.entries.filter(entry => !entry.installed && !selected(entry.name)).map(entry => entry.name),
      ]
      return JSON.stringify({
        attempted: missingPlugins.length + missingSkills.length,
        installed,
        failed,
        skipped,
        results,
        manual,
        nextStep: installed > 0
          ? 'Start a new session (restart DSH if a tool or skill still does not appear), then call plugin_shelf_status to confirm nothing is missing.'
          : undefined,
      }, null, 2)
    },
  })

  const skills = ctx.get('skills')
  if (skills !== undefined && typeof skills.register === 'function') {
    try {
      skills.register({
        name: SKILL_NAME,
        description: 'Check which DSH plugins, skills and MCP servers from the GitHub manifest are missing on this machine and install them.',
        whenToUse: 'Use when the user asks which plugins or skills are installed or missing, wants to restore the same DSH setup on another machine, or asks to install everything from the dsh-plugins manifest.',
        content: SKILL_CONTENT,
        source: 'plugin:dsh-plugin-shelf',
      })
    } catch (error) {
      ctx.logger?.warn?.(`dsh-plugin-shelf could not register its skill: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
