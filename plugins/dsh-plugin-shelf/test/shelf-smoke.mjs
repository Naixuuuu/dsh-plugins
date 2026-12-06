/**
 * Smoke test for dsh-plugin-shelf without a DSH runtime: stubs the Cordis
 * context, drives both tools against a temporary profile, and checks the
 * registration surface (tools + skill).
 *
 * Run with: node test/shelf-smoke.mjs
 */

import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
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

// ---- temporary profile: one manifest plugin installed, one not, plus an extra ----
const root = mkdtempSync(join(tmpdir(), 'shelf-smoke-'))
const profileDir = join(root, 'profile')
const installDir = join(root, 'install')
const linkedDir = join(root, 'linked-plugin')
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
process.env.DSH_PROFILE_DIR = profileDir
process.env.DSH_INSTALL_DIR = installDir

// ---- stub context ----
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

check(tools.has('plugin_shelf_status'), 'registers plugin_shelf_status')
check(tools.has('plugin_shelf_install'), 'registers plugin_shelf_install')
check(skills.length === 1, 'registers exactly one skill')
check(skills[0]?.name === 'dsh-plugin-shelf', 'skill is named dsh-plugin-shelf')
check(typeof skills[0]?.content === 'string' && skills[0].content.length > 200, 'skill has a body')
check(typeof skills[0]?.description === 'string' && skills[0].description.length > 0, 'skill has a description')

// ---- status (offline: the packaged manifest copy) ----
const statusRaw = await tools.get('plugin_shelf_status').execute({ offline: true })
const status = JSON.parse(statusRaw)
check(status.manifestSource === 'embedded copy', 'offline status reads the embedded manifest')
check(status.dsh.running === '0.2.2-rc.5', 'reads the running DSH version')
check(status.dsh.recorded === '0.2.2-rc.5', 'reads the recorded DSH version')
check(status.dsh.matches === true, 'reports matching versions')
check(status.counts.total === 3, 'manifest has three plugins')
check(status.counts.installed === 1, 'counts the one installed plugin')
check(status.counts.missing === 2, 'counts the two missing plugins')
check(status.missing.every(entry => typeof entry.spec === 'string' && entry.spec.includes('#path:/plugins/')), 'missing entries carry install specs')
check(status.plugins.find(row => row.name === '@local/dsh-github')?.state === 'installed', 'linked plugin is installed')
check(status.plugins.find(row => row.name === '@local/dsh-github')?.installedVersion === '1.0.0', 'reads the linked version')
check(status.extras.length === 1 && status.extras[0].name === 'unlisted-plugin', 'reports plugins outside the manifest')
check(typeof status.summary === 'string' && status.summary.includes('missing'), 'summary names the gap')

// ---- install refuses without confirm ----
let refused = false
try {
  await tools.get('plugin_shelf_install').execute({})
} catch (error) {
  refused = /confirm: true/.test(String(error.message))
}
check(refused, 'install refuses without confirm: true')
check(installs.length === 0, 'refused install changed nothing')

// ---- install with confirm ----
const installReport = JSON.parse(await tools.get('plugin_shelf_install').execute({ confirm: true }))
check(installReport.attempted === 2, 'attempts both missing plugins')
check(installReport.installed === 2, 'reports both installed')
check(installReport.failed === 0, 'reports no failures')
check(installs.length === 2, 'called the plugin manager twice')
check(installs.every(call => call.options.enabled === true), 'enables installed bundles')
check(installReport.results.every(row => row.status === 'installed'), 'per-plugin status is installed')

// ---- only: narrows the target list ----
installs.length = 0
const narrowed = JSON.parse(await tools.get('plugin_shelf_install').execute({ confirm: true, only: ['dsh-plugin-shelf'] }))
check(narrowed.attempted === 1, 'only: installs a single plugin')
check(narrowed.skipped.length === 1, 'only: reports the skipped plugin')
check(installs[0]?.spec.includes('dsh-plugin-shelf'), 'only: used the right spec')

console.log(`\n${checks - failures.length}/${checks} checks passed`)

// ---- version fallback: no DSH_INSTALL_DIR, read the composed base bundle ----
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

console.log(`\n${checks - failures.length}/${checks} checks passed (with version fallback)`)
if (failures.length > 0) {
  console.log('FAILED:')
  for (const label of failures) console.log(' - ' + label)
  process.exit(1)
}
