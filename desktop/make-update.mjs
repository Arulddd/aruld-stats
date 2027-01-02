// Collects the built app into update/, which "Update from zip" installs. Run after npm run build.
import { createHash } from 'node:crypto'
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const SHELL = Number(readFileSync(new URL('./updates.js', import.meta.url), 'utf8').match(/const SHELL = (\d+)/)[1])
const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'update'), { version } = JSON.parse(readFileSync(path.join(root, 'package.json')))
rmSync(out, { recursive: true, force: true })
const skip = /^\.next\/(cache|dev|diagnostics|types|trace.*|turbopack|node_modules)$|\.map$|\.nft\.json$/
const add = rel => cpSync(path.join(root, rel), path.join(out, rel), { recursive: true, filter: f => !skip.test(path.relative(root, f).split(path.sep).join('/')) })
for (const f of ['.next', 'public', 'desktop/stat-fiend-icon.ico', 'desktop/server.js', 'desktop/main.js', 'desktop/preload.js', 'desktop/updates.js', 'next.config.mjs', 'package.json']) { mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); add(f) }
// The build links to these packages. Links don't survive a zip on Windows, so point at them by name.
for (const name of readdirSync(path.join(root, '.next', 'node_modules'))) {
  const dir = path.join(out, '.next', 'node_modules', name), real = name.replace(/-[0-9a-f]{16}$/, '')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, main: 'index.js' }))
  writeFileSync(path.join(dir, 'index.js'), `module.exports = require('${real}')\n`)
}
const files = {}
const walk = dir => { for (const n of readdirSync(dir)) { const f = path.join(dir, n); lstatSync(f).isDirectory() ? walk(f) : (files[path.relative(out, f).split(path.sep).join('/')] = createHash('sha256').update(readFileSync(f)).digest('hex')) } }
for (const f of ['required-server-files.json', 'required-server-files.js']) { const p = path.join(out, '.next', f); writeFileSync(p, readFileSync(p, 'utf8').replaceAll(JSON.stringify(root).slice(1, -1), '.')) }
walk(out)
writeFileSync(path.join(out, 'update.json'), JSON.stringify({ version, shell: SHELL, files }, null, 1))
// The two files a GitHub release needs: the update itself, and a note of which version it is.
const { zipSync } = await import('fflate')
const zip = zipSync(Object.fromEntries([...Object.keys(files), 'update.json'].map(f => ['aruld-stats/update/' + f, readFileSync(path.join(out, f))])), { level: 9 })
mkdirSync(path.join(root, 'release'), { recursive: true })
writeFileSync(path.join(root, 'release', 'aruld-stats-update.zip'), zip)
writeFileSync(path.join(root, 'release', 'latest.json'), JSON.stringify({ version, shell: SHELL, sha256: createHash('sha256').update(zip).digest('hex') }))
console.log('update', version, Object.keys(files).length, 'files')
