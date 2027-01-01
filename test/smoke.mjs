// Opens the installed app and uses it like a person would. Usage: node test/smoke.mjs <path to the app> [resources/app folder]
import { _electron } from 'playwright'
import { zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, statSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const [exe, appDir] = process.argv.slice(2), STATS_DIR = mkdtempSync(path.join(tmpdir(), 'stats-')), root = path.resolve(import.meta.dirname, '..')
const args = process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : []
async function open() {
  const app = await _electron.launch({ executablePath: exe, args, env: { ...process.env, STATS_DIR } })
  return { app, page: await app.firstWindow() }
}
async function read(page) {
  await page.click('header button:text("Add matches")')
  await page.setInputFiles('input[type=file]', path.join(import.meta.dirname, 'scoreboard.png'))
  await page.waitForSelector('text=Check and save', { timeout: 90000 })
  assert.equal(await page.locator('tr.me input').first().inputValue(), 'Tester')
  assert.equal(await page.inputValue('label:has-text("Map") input'), 'Lotus')
  assert.equal((await page.locator('.n').evaluateAll(e => e.map(x => x.value))).filter(Boolean).join(' '), '8440 41 157 4985 27 52 43 18 4405 32 49 4230 23 80 4820 25 73 4235 16 111 3565 19 76 3375 15 99')
}
let { app, page } = await open()
await page.waitForSelector('text=What’s your Call of Duty name?', { timeout: 60000 })
assert.equal(await page.evaluate(() => navigator.windowControlsOverlay.visible), true)
await page.fill('.welcome input', 'Tester'); await page.click('text=Start tracking')
await page.waitForSelector('text=No matches yet')
await page.click('text=Keep it private'); await page.waitForSelector('.ask-public', { state: 'detached' })
// Pick a screenshots folder. The folder window is Windows' own, so the test answers for it.
const shots = mkdtempSync(path.join(tmpdir(), 'shots-')), hour = Date.now() / 1000 - 3600
copyFileSync(path.join(import.meta.dirname, 'scoreboard.png'), path.join(shots, 'one.png')); utimesSync(path.join(shots, 'one.png'), hour, hour)
await app.evaluate(({ dialog }, to) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [to] }) }, shots)
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus())
await page.click('header button:text("Add matches")'); await page.click('text=Choose folder')
await page.waitForSelector('.shotsfolder .path')
if (await page.evaluate(() => document.hasFocus())) { await page.waitForSelector('text=1 new scoreboard', { timeout: 90000 }); console.log('ok: finds a new screenshot in the folder') }
else console.log('ok: folder picked (this window isn’t in front, so it rightly doesn’t look)')
await read(page)
await page.click('text=Save match'); await page.waitForSelector('h1:text-is("Matches")')
console.log('ok: asks for a name, reads a scoreboard, saves it')
await app.close()

// Install a pretend newer version the way the app does, then check the app opens on it.
const dir = path.join(root, 'update'), info = JSON.parse(readFileSync(path.join(dir, 'update.json'))), files = {}
const walk = d => { for (const n of readdirSync(d)) { const f = path.join(d, n); statSync(f).isDirectory() ? walk(f) : (files[path.relative(dir, f).split(path.sep).join('/')] = readFileSync(f)) } }
walk(dir)
files['package.json'] = Buffer.from(JSON.stringify({ ...JSON.parse(files['package.json']), version: '99.0.0' }))
info.version = '99.0.0'; info.files['package.json'] = createHash('sha256').update(files['package.json']).digest('hex'); files['update.json'] = Buffer.from(JSON.stringify(info))
const require = createRequire(import.meta.url), Module = require('node:module'), load = Module._load
Module._load = (id, ...rest) => (id === 'electron' ? {} : load(id, ...rest))
const updates = require(path.join(appDir, 'desktop', 'updates.js'))
assert.equal(updates.install(Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => ['aruld-stats/update/' + k, v])))), JSON.parse(readFileSync(path.join(appDir, 'package.json'))).version), '99.0.0')
;({ app, page } = await open())
await page.waitForSelector('text=Version 99.0.0', { timeout: 60000 })
await page.waitForSelector('text=Your averages so far')
await read(page)
console.log('ok: updates in place, keeps saved matches, still reads scoreboards')
await app.close()
