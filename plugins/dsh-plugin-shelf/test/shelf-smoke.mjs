/**
 * Smoke test for dsh-plugin-shelf without a DSH runtime: stubs the Cordis
 * context, a temporary DSH home/profile, and a fake GitHub, then drives both
 * tools across plugins, skills and MCP servers.
 *
 * Run with: node test/shelf-smoke.mjs
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const { apply } = await import(pathToFileURL(join(here, '..', 'index.js')).href)

const failures = []
let checks = 0

function check(condition, label) {
  checks += 1
  if (!condition) failures.push(label)
}

// ---- temporary DSH home, profile and installation ----
const root = mkdtempSync(join(tmpdir(), 'shelf-smoke-'))
const dshHome = join(root, '.dsh')
const profileDir = join(dshHome, 'profiles', 'desktop')
const installDir = join(root, 'install')
const linkedDir = join(root, 'linked-plugin')
mkdirSync(join(dshHome, 'skills'), { recursive: true })
mkdirSync(profileDir, { recursive: true })
mkdirSync(installDir, { recursive: true })
mkdirSync(linkedDir, { recursive: true })
writeFileSync(join(installDir, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.2.2-rc.5' }))
writeFileSync(join(linkedDir, 'package.json'), JSON.stringify({ name: '@local/dsh-github', version: '1.0.0' }))
writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
  name: 'dsh-profile-test',
  private: true,
  dependencies: {
    '@local/dsh-github': `link:${linkedDir}`,
    'unlisted-plugin': 'file:C:/somewhere/unlisted-plugin',
  },
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@local/dsh-github'] } },
}))
writeFileSync(join(profileDir, 'cordis.patch.yml'), [
  '- id: mcp-manager',
  '  name: "@deepseek-ai/dsh-mcp-manager"',
  '  config:',
  '    servers:',
  '      papers:',
  '        transport: stdio',
  "        command: 'C:\\somewhere\\paper-radar-mcp.exe'",
  '',
].join('\n'))
process.env.DSH_HOME = dshHome
process.env.DSH_PROFILE = 'desktop'
process.env.DSH_PROFILE_DIR = profileDir
process.env.DSH_INSTALL_DIR = installDir
process.env.GITHUB_TOKEN = 'test-token'

// ---- fake GitHub ----
globalThis.fetch = async (url, init) => {
  const target = String(url)
  if (target.includes('raw.githubusercontent.com')) {
    if (target.endsWith('/skills/pubfig/SKILL.md')) return new Response('# pubfig skill\n', { status: 200 })
    return new Response('missing', { status: 404 })
  }
  if (target.includes('api.github.com/repos/Naixuuuu/dsh-plugins/contents/skills/pubfig/scripts/pubfig.py')) {
    const authorized = init?.headers?.authorization === 'Bearer test-token'
    return new Response(authorized ? 'print("pubfig")\n' : 'denied', { status: authorized ? 200 : 401 })
  }
  return new Response('', { status: 404 })
}

// ---- stub context ----
function makeContext() {
  const tools = new Map()
  const skills = []
  const installs = []
  const ctx = {
    tools: { register(tool) { tools.set(tool.name, tool) } },
    logger: { warn(message) { console.log('[warn] ' + message) } },
    get(service) {
      if (service === 'skills') return { register(skill) { skills.push(skill) } }
      if (service === 'pluginManager') {
        return {
          async installBundle(spec, options) {
            installs.push({ spec, options })
            return { application: 'applied', version: '1.0.0' }
          },
        }
      }
      if (service === 'credentials') return { async readRecord() { return undefined } }
      return undefined
    },
  }
  apply(ctx, {})
  return { tools, skills, installs }
}

const { tools, skills, installs } = makeContext()

check(tools.has('plugin_shelf_status'), 'registers plugin_shelf_status')
check(tools.has('plugin_shelf_install'), 'registers plugin_shelf_install')
check(skills.length === 1, 'registers exactly one skill')
check(skills[0]?.name === 'dsh-plugin-shelf', 'skill is named dsh-plugin-shelf')
check(typeof skills[0]?.content === 'string' && skills[0].content.includes('plugins'), 'skill body covers plugins')
check(typeof skills[0]?.content === 'string' && skills[0].content.includes('skills'), 'skill body covers skills')
check(typeof skills[0]?.content === 'string' && skills[0].content.includes('mcpServers'), 'skill body covers MCP servers')

// ---- status ----
const status = JSON.parse(await tools.get('plugin_shelf_status').execute({ offline: true }))
check(status.manifestSource === 'embedded copy', 'offline status reads the embedded manifest')
check(status.manifestVersion === 2, 'reports schemaVersion 2')
check(status.dsh.running === '0.2.2-rc.5', 'reads the running DSH version')
check(status.dsh.matches === true, 'reports matching versions')
check(status.counts.total === 3, 'manifest has three plugins')
check(status.counts.installed === 1, 'counts the one installed plugin')
check(status.counts.missing === 2, 'counts the two missing plugins')
check(status.missing.every(entry => typeof entry.spec === 'string' && entry.spec.includes('#path:/plugins/')), 'missing plugins carry install specs')
check(status.extras.length === 1 && status.extras[0].name === 'unlisted-plugin', 'reports plugins outside the manifest')
check(status.skills.counts.total === 1, 'manifest has one skill')
check(status.skills.counts.missing === 1, 'counts the missing skill')
check(status.skills.entries[0]?.target?.endsWith(join('skills', 'pubfig')) === true, 'skill target is the skills root')
check(status.mcpServers.counts.total === 2, 'manifest has two MCP servers')
check(status.mcpServers.counts.configured === 1, 'detects the configured MCP server')
check(status.mcpServers.missing.length === 1 && status.mcpServers.missing[0].name === 'histo', 'reports the unconfigured MCP server')
check(status.summary.includes('Missing'), 'summary names the gap')

// ---- install refuses without confirm ----
let refused = false
try {
  await tools.get('plugin_shelf_install').execute({})
} catch (error) {
  refused = /confirm: true/.test(String(error.message))
}
check(refused, 'install refuses without confirm: true')
check(installs.length === 0, 'refused install changed nothing')

// ---- install only the skill: raw file + authenticated API file ----
const skillInstall = JSON.parse(await tools.get('plugin_shelf_install').execute({ confirm: true, only: ['pubfig'] }))
check(skillInstall.attempted === 1, 'only: attempts the skill alone')
check(skillInstall.installed === 1, 'only: installs the skill')
check(skillInstall.results[0]?.kind === 'skill', 'only: result is a skill')
check(skillInstall.results[0]?.files === 2, 'only: wrote both skill files')
const skillDir = join(dshHome, 'skills', 'pubfig')
check(existsSync(join(skillDir, 'SKILL.md')), 'writes SKILL.md')
check(readFileSync(join(skillDir, 'scripts', 'pubfig.py'), 'utf8').includes('pubfig'), 'writes the authenticated file through the API fallback')
check(installs.length === 0, 'only: no plugin install was attempted')
check(skillInstall.manual.length === 0, 'only: no manual MCP steps')

// ---- install everything ----
rmSync(skillDir, { recursive: true, force: true })
const full = JSON.parse(await tools.get('plugin_shelf_install').execute({ confirm: true }))
check(full.attempted === 3, 'full install attempts two plugins and one skill')
check(full.installed === 3, 'full install reports three installs')
check(full.failed === 0, 'full install reports no failures')
check(installs.length === 2, 'full install called the plugin manager twice')
check(installs.every(call => call.options.enabled === true), 'enables installed bundles')
check(full.manual.length === 1 && full.manual[0].name === 'histo', 'returns manual steps for the unconfigured MCP server')
check(full.manual[0].pip[0] === 'label-image-mcp==0.9.0', 'manual step names the pip package')
check(full.skipped.length === 0, 'full install skips nothing')

// ---- status after installs ----
const after = JSON.parse(await tools.get('plugin_shelf_status').execute({ offline: true }))
check(after.skills.counts.missing === 0, 'skill is installed after the run')

// ---- version fallback through the composed base bundle ----
delete process.env.DSH_INSTALL_DIR
const tools2 = new Map()
const ctx2 = {
  tools: { register(tool) { tools2.set(tool.name, tool) } },
  logger: { warn() {} },
  get(service) {
    if (service === 'pluginManager') {
      return {
        async listBundles() {
          return [
            { name: '@deepseek-ai/dsh-base', version: '0.2.2-rc.5' },
            { name: '@deepseek-ai/dsh-web-app', version: '0.2.2-rc.5' },
          ]
        },
      }
    }
    return undefined
  },
}
apply(ctx2, {})
const fallback = JSON.parse(await tools2.get('plugin_shelf_status').execute({ offline: true }))
check(fallback.dsh.running === '0.2.2-rc.5', 'falls back to the composed base bundle version')
check(fallback.dsh.matches === true, 'matches through the fallback')

console.log(`\n${checks - failures.length}/${checks} checks passed`)
if (failures.length > 0) {
  console.log('FAILED:')
  for (const label of failures) console.log(' - ' + label)
  process.exit(1)
}
