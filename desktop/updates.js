// Installs updates from the project zip. Each one goes in its own folder next to the original app,
// so if a new version won't start, the app falls back to the one before it.
const { net } = require('electron')
const { unzipSync } = require('fflate')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const SHELL = 2 // goes up only when an update needs install.bat again
const MAX = 200e6
const base = path.join(__dirname, '..'), versions = path.join(base, 'versions')
const valid = v => /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v)
const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false }

/** Installed versions, newest first. The original install is always the last resort. */
function installed() {
  const original = { version: require('../package.json').version, dir: base, original: true }
  let found = []
  try { found = fs.readdirSync(versions).filter(valid).map(v => ({ version: v, dir: path.join(versions, v) })).filter(v => fs.existsSync(path.join(v.dir, 'desktop', 'server.js'))) } catch {}
  return [...found.filter(v => newer(v.version, original.version)).sort((a, b) => (newer(a.version, b.version) ? -1 : 1)), original]
}
function discard(v) { if (!v.original) fs.rmSync(v.dir, { recursive: true, force: true }) }

/** Throws a message fit to show if the zip can't be used. */
function install(zip, current) {
  if (zip.length > MAX) throw new Error('That file is too big to be an update.')
  let files
  try { files = unzipSync(zip, { filter: f => /^aruld-stats\/update\/[^\\]*[^/\\]$/.test(f.name) && f.originalSize < 50e6 }) } catch { throw new Error('That zip couldn’t be opened. Download it again.') }
  const prefix = 'aruld-stats/update/'
  let info
  try { info = JSON.parse(Buffer.from(files[prefix + 'update.json']).toString()) } catch { throw new Error('That isn’t an Aruld Stats update. Pick the aruld-stats zip.') }
  if (!valid(info.version)) throw new Error('That update isn’t valid.')
  if (info.shell > SHELL) throw new Error(`Version ${info.version} needs a full install. Unzip it and run install.bat.`)
  if (!newer(info.version, current)) throw new Error(`You’re already on version ${current}. That zip is version ${info.version}.`)

  const tmp = path.join(versions, '.incoming'), to = path.join(versions, info.version)
  fs.rmSync(tmp, { recursive: true, force: true })
  try {
    for (const [name, hash] of Object.entries(info.files)) {
      const data = files[prefix + name], out = path.resolve(tmp, name)
      if (!out.startsWith(tmp + path.sep)) throw new Error('That update isn’t valid.')
      if (!data || createHash('sha256').update(data).digest('hex') !== hash) throw new Error('That zip is damaged. Download it again.')
      fs.mkdirSync(path.dirname(out), { recursive: true })
      fs.writeFileSync(out, data)
    }
    fs.rmSync(to, { recursive: true, force: true })
    fs.renameSync(tmp, to)
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  return info.version
}
// New versions are published as GitHub releases. The address is fixed, so nothing in a release can send the app elsewhere.
const RELEASES = 'https://github.com/Arulddd/aruld-stats/releases'
async function get(url, max) {
  const res = await net.fetch(url, { signal: AbortSignal.timeout(120000), cache: 'no-store' })
  if (!res.ok) throw new Error('GitHub answered ' + res.status)
  if (Number(res.headers.get('content-length')) > max) throw new Error('Too big')
  const data = Buffer.from(await res.arrayBuffer())
  if (data.length > max) throw new Error('Too big')
  return data
}
/** The newer version on GitHub, or null. `manual` means it needs the full installer. */
async function check(current) {
  const info = JSON.parse(await get(RELEASES + '/latest/download/latest.json', 1e5))
  if (!valid(info.version) || !/^[0-9a-f]{64}$/.test(info.sha256) || !newer(info.version, current)) return null
  return { version: info.version, sha256: info.sha256, manual: !(info.shell <= SHELL) }
}
async function download(info) {
  let zip
  try { zip = await get(`${RELEASES}/download/v${info.version}/aruld-stats-update.zip`, MAX) } catch { throw new Error('The update didn’t download. Check your internet and try again.') }
  if (createHash('sha256').update(zip).digest('hex') !== info.sha256) throw new Error('The download was damaged. Try again.')
  return zip
}
module.exports = { installed, discard, install, check, download, RELEASES, SHELL }
