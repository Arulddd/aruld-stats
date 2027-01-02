const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron')
const { execFile, fork } = require('node:child_process')
const path = require('node:path')
const { existsSync, readdirSync } = require('node:fs')
const updates = require('./updates')

const modules = path.join(__dirname, '..', 'node_modules')
// A copy made for one player already knows their name. Otherwise the app asks.
const { player = '' } = require('../edition.json')
const APP_ID = 'uk.aruld.statfiend'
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
      if (!quitting) { dialog.showErrorBox('Stat Fiend', 'The app stopped unexpectedly. Your saved matches are safe. Open it again to carry on.'); app.quit() }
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
      if (last) dialog.showMessageBox({ type: 'warning', title: 'Stat Fiend', message: `The last update wouldn’t start, so you’re back on version ${v.version}.`, detail: String(last.message || last) })
      return url
    } catch (e) { last = e; try { updates.discard(v) } catch {} }
  }
  throw last
}

/** Shortcuts made by the installer show the icon inside the program, which an update can't change. This points them at the icon file, which it can.
 *  A shortcut someone has given their own icon is left alone. */
function refreshShortcuts() {
  if (process.platform !== 'win32' || !app.isPackaged) return
  const icon = path.join(__dirname, 'stat-fiend-icon.ico'), data = app.getPath('appData')
  const ours = p => p.toLowerCase() === process.execPath.toLowerCase(), old = ['app-icon.ico', 'stat-fiend.ico'].map(f => path.join(__dirname, f).toLowerCase())
  let changed = false
  for (const dir of [app.getPath('desktop'), path.join(data, 'Microsoft/Windows/Start Menu/Programs'), path.join(data, 'Microsoft/Internet Explorer/Quick Launch/User Pinned/TaskBar')]) {
    let names = []
    try { names = readdirSync(dir).filter(n => /^Stat Fiend.*\.lnk$/i.test(n)) } catch {} // nothing has ever been pinned
    for (const file of names.map(n => path.join(dir, n))) try {
      const link = shell.readShortcutLink(file)
      if (ours(link.target) && (!link.icon || ours(link.icon) || old.includes(link.icon.toLowerCase()))) changed = shell.writeShortcutLink(file, 'update', { ...link, icon, iconIndex: 0 }) || changed
    } catch {} // not one we can read
  }
  // Windows remembers old icons. This asks it to look again.
  if (changed) execFile('ie4uinit.exe', ['-show'], { windowsHide: true }, () => {})
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.setAppUserModelId(APP_ID)
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.on('before-quit', () => { quitting = true; server?.kill() })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    try {
      const url = await startNewest()
      const ours = e => e.senderFrame && new URL(e.senderFrame.url).origin === url
      ipcMain.handle('version', e => (ours(e) ? running.version : ''))
      // Picking the screenshots folder. Windows shows its own folder window, and the page only gets the folder they choose.
      ipcMain.handle('folder', async (e, from) => {
        if (!ours(e)) return null
        const shots = path.join(app.getPath('pictures'), 'Screenshots')
        const r = await dialog.showOpenDialog(win, { title: 'Choose your screenshots folder', buttonLabel: 'Use this folder', properties: ['openDirectory'], defaultPath: [from, shots].find(p => typeof p === 'string' && existsSync(p)) ?? app.getPath('pictures') })
        return r.canceled ? null : r.filePaths[0] ?? null
      })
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
      win = new BrowserWindow({ width: 1280, height: 900, minWidth: 420, minHeight: 500, show: false, titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#cfe0ee', height: 36 }, title: 'Stat Fiend', backgroundColor: '#000000', icon: path.join(__dirname, 'stat-fiend-icon.ico'), webPreferences: { spellcheck: false, preload: path.join(__dirname, 'preload.js') } })
      // Pinning the open window to the taskbar uses these, not the icon inside the program.
      if (process.platform === 'win32' && app.isPackaged) win.setAppDetails({ appId: APP_ID, appIconPath: path.join(__dirname, 'stat-fiend-icon.ico'), appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Stat Fiend' })
      win.once('ready-to-show', () => { win.maximize(); win.show(); refreshShortcuts() })
      win.on('page-title-updated', e => e.preventDefault())
      win.webContents.setWindowOpenHandler(({ url: to }) => {
        // The Buy button opens Stat Fiend's own website in the browser. Nothing else can open a window.
        if (['https://statfiend.net/', 'https://statfiend.aruld.workers.dev/'].some(a => to.startsWith(a))) shell.openExternal(to)
        return { action: 'deny' }
      })
      win.webContents.on('will-navigate', (e, to) => { if (new URL(to).origin !== url) e.preventDefault() })
      win.webContents.session.setPermissionRequestHandler((_w, _p, done) => done(false))
      await win.loadURL(url)
    } catch (e) {
      dialog.showErrorBox('Stat Fiend couldn’t start', String(e?.message || e))
      app.quit()
    }
  })
}
