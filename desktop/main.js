const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron')
const { fork } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const updates = require('./updates')

const modules = path.join(__dirname, '..', 'node_modules')
// A copy made for one player already knows their name. Otherwise the app asks.
const { player = '' } = require('../edition.json')
let win, server, running, quitting = false

function start(v) {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(v.dir, 'desktop', 'server.js'), [], { cwd: v.dir, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', STATS_MODULES: modules, STATS_PLAYER: player }, stdio: 'ignore', windowsHide: true })
    let up = false
    const fail = e => { clearTimeout(slow); child.kill(); reject(e) }
    const slow = setTimeout(() => fail(new Error('The app took too long to start.')), 60000)
    child.once('error', fail)
    child.once('message', async m => {
      if (!m.port) return fail(new Error(m.error))
      const url = 'http://127.0.0.1:' + m.port
      try { if (!(await fetch(url)).ok) throw new Error('The app started but didn’t respond.') } catch (e) { return fail(e) }
      clearTimeout(slow); up = true; server = child; resolve(url)
    })
    child.once('exit', code => {
      if (!up) return fail(new Error('The app stopped while starting (code ' + code + ').'))
      if (!quitting) { dialog.showErrorBox('Aruld Stats', 'The app stopped unexpectedly. Your saved matches are safe. Open it again to carry on.'); app.quit() }
    })
  })
}

async function startNewest() {
  let last
  const list = updates.installed()
  for (const [i, v] of list.entries()) {
    try {
      const url = await start(v)
      running = v
      for (const old of list.slice(i + 1)) try { updates.discard(old) } catch {}
      if (last) dialog.showMessageBox({ type: 'warning', title: 'Aruld Stats', message: `The last update wouldn’t start, so you’re back on version ${v.version}.`, detail: String(last.message || last) })
      return url
    } catch (e) { last = e; try { updates.discard(v) } catch {} }
  }
  throw last
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.setAppUserModelId('uk.aruld.stats')
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.on('before-quit', () => { quitting = true; server?.kill() })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    try {
      const url = await startNewest()
      const ours = e => e.senderFrame && new URL(e.senderFrame.url).origin === url
      ipcMain.handle('version', e => (ours(e) ? running.version : ''))
      let found = null
      ipcMain.handle('check', async e => {
        if (!ours(e)) return null
        try { found = await updates.check(running.version) } catch { return null } // offline, or GitHub is down: try next time
        return found && { version: found.version, manual: found.manual }
      })
      ipcMain.handle('update', async e => {
        if (!ours(e) || !found) return { cancelled: true }
        if (found.manual) { shell.openExternal(updates.RELEASES + '/latest'); return { cancelled: true } }
        try { updates.install(await updates.download(found), running.version) } catch (err) { return { error: String(err?.message || err) } }
        app.relaunch(); app.quit()
        return {}
      })
      ipcMain.handle('update-from-zip', async e => {
        if (!ours(e)) return { cancelled: true }
        const pick = await dialog.showOpenDialog(win, { title: 'Choose the update zip', defaultPath: app.getPath('downloads'), filters: [{ name: 'Aruld Stats update', extensions: ['zip'] }], properties: ['openFile'] })
        if (pick.canceled) return { cancelled: true }
        try { updates.install(fs.readFileSync(pick.filePaths[0]), running.version) } catch (err) { return { error: String(err?.message || err) } }
        app.relaunch(); app.quit()
        return {}
      })
      win = new BrowserWindow({ width: 1280, height: 900, minWidth: 420, minHeight: 500, show: false, title: 'Aruld Stats', backgroundColor: '#000000', icon: path.join(__dirname, 'app-icon.ico'), webPreferences: { spellcheck: false, preload: path.join(__dirname, 'preload.js') } })
      win.once('ready-to-show', () => win.show())
      win.on('page-title-updated', e => e.preventDefault())
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      win.webContents.on('will-navigate', (e, to) => { if (new URL(to).origin !== url) e.preventDefault() })
      win.webContents.session.setPermissionRequestHandler((_w, _p, done) => done(false))
      await win.loadURL(url)
    } catch (e) {
      dialog.showErrorBox('Aruld Stats couldn’t start', String(e?.message || e))
      app.quit()
    }
  })
}
