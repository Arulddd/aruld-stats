// Updates a copy of an older version the way the app does, then opens it twice: the second time it should have the new window.
// Usage: node test/upgrade.mjs <path to the older app> <its resources/app folder>
import { _electron } from 'playwright'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const [exe, appDir] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '..'), { version } = JSON.parse(readFileSync(path.join(root, 'package.json')))
const STATS_DIR = mkdtempSync(path.join(tmpdir(), 'stats-'))
const require = createRequire(import.meta.url), Module = require('node:module'), load = Module._load
Module._load = (id, ...rest) => (id === 'electron' ? {} : load(id, ...rest))
const old = JSON.parse(readFileSync(path.join(appDir, 'package.json'))).version
assert.equal(require(path.join(appDir, 'desktop', 'updates.js')).install(readFileSync(path.join(root, 'release', 'aruld-stats-update.zip')), old), version)
for (const time of [1, 2]) {
  const app = await _electron.launch({ executablePath: exe, args: process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : [], env: { ...process.env, STATS_DIR, STATS_PLAYER: 'Tester' } })
  const page = await app.firstWindow()
  if (time === 1) { await page.fill('.welcome input', 'Tester'); await page.click('text=Start tracking') }
  await page.waitForSelector(`text=Version ${version}`, { timeout: 60000 })
  console.log(`ok: ${old} to ${version}, open ${time}, window buttons built in: ${await page.evaluate(() => !!navigator.windowControlsOverlay?.visible)}, asks to reopen: ${await page.locator('text=One more step').count() > 0}`)
  if (time === 2) { assert.equal(await page.evaluate(() => navigator.windowControlsOverlay.visible), true); assert.equal(await page.locator('text=One more step').count(), 0) }
  if (time === 2 && process.platform === 'win32') { assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized()), true); console.log('ok: opens maximised') }
  // The installer's desktop shortcut should now use the icon that came with the update.
  if (time === 2 && process.platform === 'win32') {
    const icon = await app.evaluate(({ app, shell }) => shell.readShortcutLink(app.getPath('desktop') + '\\Stat Fiend.lnk').icon)
    assert.match(icon, /stat-fiend-icon\.ico$/i); assert.ok(readFileSync(icon).equals(readFileSync(path.join(root, 'desktop', 'stat-fiend-icon.ico')))); console.log('ok: shortcut has the new icon')
  }
  // A taskbar pin made before the update still points at the icon inside the program. Opening the app should fix it.
  if (time === 1 && process.platform === 'win32') {
    const dir = await app.evaluate(({ app }) => app.getPath('appData') + '\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')
    mkdirSync(dir, { recursive: true })
    assert.equal(await app.evaluate(({ shell }, [file, target]) => shell.writeShortcutLink(file, 'create', { target }), [path.join(dir, 'Stat Fiend (2).lnk'), exe]), true)
  }
  if (time === 2 && process.platform === 'win32') {
    assert.match(await app.evaluate(({ app, shell }) => shell.readShortcutLink(app.getPath('appData') + '\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar\\Stat Fiend (2).lnk').icon), /stat-fiend-icon\.ico$/i); console.log('ok: taskbar pin has the new icon')
  }
  await app.close()
}
