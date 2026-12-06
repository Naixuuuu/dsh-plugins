/**
 * Plugin shelf: compare the plugin manifest published in a GitHub repository with
 * this machine's profile, and install whatever is missing.
 *
 * The manifest is plain JSON (`dsh-manifest.json`) committed at the repository
 * root: the DSH version the set was built for, plus every plugin with the install
 * spec that puts it back. The plugin also registers a `dsh-plugin-shelf` skill so
 * the agent knows the workflow without being told.
 * @module dsh-plugin-shelf
 */

import { readFile } from 'node:fs/promises'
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

const SKILL_NAME = 'dsh-plugin-shelf'

const SKILL_CONTENT = `# dsh-plugin-shelf

用清单（manifest）对比「GitHub 上发布的插件」与「本机 Profile 已装的插件」，并在一台新机器上补齐。

## 何时用

- 用户问「我的插件装了哪些 / 哪些没装 / 换电脑怎么一次装好」。
- 在另一台机器上恢复同一套 DSH 插件环境。
- 刚装完 DSH，需要按清单补齐插件。

## 怎么做

1. 调 plugin_shelf_status（离线或私库读不到时加 offline: true）。它返回：
   - dsh.running / dsh.recorded / dsh.matches：本机 DSH 版本与清单记录版本的对比；
   - missing：清单里有、本机没装的插件（含 spec 安装源）；
   - plugins：逐个插件的 installed / missing / outdated 状态；
   - extras：本机装了但清单里没有的插件。
2. 把结果用中文讲清楚：缺几个、分别是什么、DSH 版本是否一致。不要把整段 JSON 直接贴给用户。
3. 用户明确要求安装时，调 plugin_shelf_install，必须带 confirm: true；只装一部分时用 only: ["插件名"]。它会逐个调用 Profile 的安装接口，返回每个插件的结果。
4. 安装完再调一次 plugin_shelf_status 确认 missing 归零，并提醒用户：新建会话后新插件的工具与界面才会出现（有时还需要重启 DSH）。
5. 如果 DSH 版本不一致（dsh.matches 为 false），先提醒用户版本差异，再决定是否继续安装；dsh-codex-parity 这类锁上游包版本的 bundle 可能因此装不上。

## 清单在哪

- 仓库：Naixuuuu/dsh-plugins（可在插件配置里改 repo / ref / manifestPath）
- 文件：dsh-manifest.json，每项含 name、version、spec、enabled、path。
- 安装源形如 github:Naixuuuu/dsh-plugins#path:/plugins/<目录>，由 pnpm 解析到仓库子目录。
- 插件包内自带一份 manifest.json 快照，网络或权限不可用时作为兜底。

## 注意

- 安装会改 Profile，影响这台机器上的所有会话；必须先得到用户同意。
- 私库拉取需要 token：依次取插件配置、dsh-github 的凭据记录、GITHUB_TOKEN / GH_TOKEN 环境变量。
- 安装源走 git，机器上必须能执行 git 且能访问 GitHub（代理需在 git 配置或环境变量里）。`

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
 * Resolve this machine's profile directory.
 * @returns the directory path, or undefined when neither variable is set.
 */
function profileDirectory() {
  const explicit = process.env.DSH_PROFILE_DIR
  if (typeof explicit === 'string' && explicit !== '') return explicit
  const home = process.env.USERPROFILE ?? process.env.HOME
  if (typeof home !== 'string' || home === '') return undefined
  const profile = process.env.DSH_PROFILE ?? 'desktop'
  return join(home, '.dsh', 'profiles', profile)
}

/**
 * Read the installed dependency map and selected bundle names of this profile.
 * @returns dependencies, selected bundles, and the profile directory.
 */
async function readLocalProfile() {
  const dir = profileDirectory()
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
 * Fetch one URL and parse its JSON body.
 * @param url - absolute URL.
 * @param headers - request headers.
 * @returns the parsed body, or a failure description.
 */
async function fetchJson(url, headers) {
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
  const raw = await response.text()
  if (!response.ok) return { ok: false, reason: `HTTP ${response.status} from ${host}` }
  try {
    return { ok: true, value: JSON.parse(raw) }
  } catch {
    return { ok: false, reason: `${host} returned a body that is not JSON` }
  }
}

/**
 * Load the manifest: the repository copy when reachable, otherwise the copy
 * shipped inside this package.
 * @param options - repository coordinates, offline switch, and token resolver.
 * @returns the manifest, where it came from, and any fallback warnings.
 */
async function loadManifest(options) {
  const { repo, ref, manifestPath, offline, tokenFor } = options
  const embedded = await readJsonFile(EMBEDDED_MANIFEST)

  if (!offline) {
    const raw = await fetchJson(`${RAW_BASE}/${repo}/${ref}/${manifestPath}`, {
      accept: 'application/json',
      'user-agent': 'dsh-plugin-shelf',
    })
    if (raw.ok) return { manifest: raw.value, source: `github raw ${repo}@${ref}`, warnings: [] }

    const reasons = [raw.reason]
    const token = await tokenFor()
    if (token !== undefined) {
      const api = await fetchJson(
        `${API_BASE}/repos/${repo}/contents/${manifestPath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref)}`,
        {
          accept: 'application/vnd.github.raw+json',
          authorization: `Bearer ${token}`,
          'user-agent': 'dsh-plugin-shelf',
          'x-github-api-version': '2022-11-28',
        },
      )
      if (api.ok) return { manifest: api.value, source: `github api ${repo}@${ref}`, warnings: [] }
      reasons.push(`authenticated read: ${api.reason}`)
    } else {
      reasons.push('no GitHub token is available for the authenticated read')
    }

    if (embedded !== undefined) {
      return { manifest: embedded, source: 'embedded copy', warnings: [`${reasons.join('; ')}; using the copy packaged with this plugin`] }
    }
    throw new Error(`Cannot read ${manifestPath} from ${repo}: ${reasons.join('; ')}`)
  }

  if (embedded === undefined) throw new Error(`This package has no readable ${EMBEDDED_MANIFEST}`)
  return { manifest: embedded, source: 'embedded copy', warnings: [] }
}

/**
 * Compare the manifest against the local profile.
 * @param manifest - parsed manifest.
 * @param local - local dependency map and selected bundles.
 * @returns per-plugin state, counts, and extras.
 */
async function evaluate(manifest, local) {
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
 * One-line human summary of a report.
 * @param report - comparison report.
 * @returns the summary sentence.
 */
function summarize(report) {
  const parts = []
  parts.push(report.counts.missing === 0
    ? `All ${report.counts.total} manifest plugins are installed`
    : `${report.counts.missing} of ${report.counts.total} manifest plugins are missing`)
  if (report.counts.outdated > 0) parts.push(`${report.counts.outdated} installed at another version`)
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

  /**
   * Load the manifest and compare it with this profile.
   * @param offline - read only the packaged copy.
   * @returns the comparison report.
   */
  async function buildReport(offline) {
    const loaded = await loadManifest({ repo, ref, manifestPath, offline, tokenFor })
    const local = await readLocalProfile()
    const running = await runningDshVersion(ctx)
    const evaluated = await evaluate(loaded.manifest, local)
    const recorded = typeof loaded.manifest?.runtime?.dsh === 'string' ? loaded.manifest.runtime.dsh : undefined
    const result = {
      repo,
      ref,
      manifestSource: loaded.source,
      manifestUpdatedAt: typeof loaded.manifest?.updatedAt === 'string' ? loaded.manifest.updatedAt : undefined,
      profile: local.dir,
      dsh: {
        running: running ?? null,
        recorded: recorded ?? null,
        matches: running !== undefined && recorded !== undefined ? running === recorded : null,
      },
      counts: {
        total: evaluated.plugins.length,
        installed: evaluated.plugins.filter(row => row.state === 'installed').length,
        missing: evaluated.missing.length,
        outdated: evaluated.outdated.length,
      },
      missing: evaluated.missing.map(({ name: pluginName, version, spec }) => ({ name: pluginName, version, spec })),
      outdated: evaluated.outdated.map(({ name: pluginName, version, installedVersion }) => ({ name: pluginName, version, installedVersion })),
      plugins: evaluated.plugins,
      extras: evaluated.extras,
      warnings: loaded.warnings,
    }
    result.summary = summarize(result)
    return result
  }

  ctx.tools.register({
    name: 'plugin_shelf_status',
    description: 'List the plugins recorded in the GitHub manifest and report which are missing or outdated on this machine, with the install spec of each. Also compares the running DSH version with the version the manifest records. Read-only: it installs nothing.',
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
    description: 'Install every plugin the manifest records but this profile does not have, one after another, using the manifest install specs. This changes the installed plugins of the current profile for every session; pass confirm: true only after the user agrees. New plugins need a new session (and sometimes a DSH restart) before their tools appear.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        confirm: {
          type: 'boolean',
          description: 'Required acknowledgement that this installs plugins into the current profile. Anything but true is refused.',
        },
        only: {
          type: 'array',
          items: { type: 'string' },
          description: 'Install only these manifest plugin names; omit to install every missing plugin.',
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
        throw new Error('Refusing to change the profile without confirm: true. Ask the user first, then call again with confirm: true.')
      }
      const manager = ctx.get('pluginManager')
      if (manager === undefined || typeof manager.installBundle !== 'function') {
        throw new Error('The plugin manager service is unavailable here, so this tool cannot install anything. Install each plugin through Plugins → Add plugin instead.')
      }
      const current = await buildReport(false)
      const wanted = Array.isArray(args?.only) ? args.only.filter(entry => typeof entry === 'string') : undefined
      const targets = current.missing.filter(plugin => wanted === undefined || wanted.includes(plugin.name))
      const results = []
      let installed = 0
      let failed = 0
      for (const plugin of targets) {
        if (plugin.spec === null) {
          results.push({ name: plugin.name, status: 'skipped', reason: 'the manifest records no install spec for this plugin' })
          failed += 1
          continue
        }
        try {
          const outcome = await manager.installBundle(plugin.spec, { enabled: plugin.enabled !== false })
          const applied = outcome?.application === 'applied' || outcome?.application === 'restart-required'
          results.push({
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
            name: plugin.name,
            spec: plugin.spec,
            status: 'failed',
            error: message,
            reason: /approval|permission|denied/i.test(message) ? 'the install call was refused or not approved' : 'the install call threw',
          })
          failed += 1
        }
      }
      const skipped = current.missing.filter(plugin => !targets.includes(plugin)).map(plugin => plugin.name)
      return JSON.stringify({
        attempted: targets.length,
        installed,
        failed,
        skipped,
        results,
        nextStep: installed > 0 ? 'Start a new session (restart DSH if a tool still does not appear), then call plugin_shelf_status to confirm nothing is missing.' : undefined,
      }, null, 2)
    },
  })

  const skills = ctx.get('skills')
  if (skills !== undefined && typeof skills.register === 'function') {
    try {
      skills.register({
        name: SKILL_NAME,
        description: 'Check which DSH plugins from the GitHub manifest are missing on this machine and install them all.',
        whenToUse: 'Use when the user asks which plugins are installed or missing, wants to restore the same plugin set on another machine, or asks to install every plugin from the dsh-plugins manifest.',
        content: SKILL_CONTENT,
        source: 'plugin:dsh-plugin-shelf',
      })
    } catch (error) {
      ctx.logger?.warn?.(`dsh-plugin-shelf could not register its skill: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
