// Runs the tracker behind the window. Only this PC can reach it, on whichever port is free.
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const next = require('next')
process.on('disconnect', () => process.exit(0)) // the window has closed

/** Updates live in resources/app/versions/<number>. The window itself starts from resources/app/desktop,
 *  so an update that changes the window copies its files there, ready for the next time the app opens. */
function updateWindow() {
  const dir = process.cwd()
  if (path.basename(path.dirname(dir)) !== 'versions') return false
  const from = path.join(dir, 'desktop'), to = path.resolve(dir, '..', '..', 'desktop')
  try {
    const changed = ['stat-fiend-icon.ico', 'preload.js', 'updates.js', 'main.js'].filter(f => !fs.existsSync(path.join(to, f)) || !fs.readFileSync(path.join(from, f)).equals(fs.readFileSync(path.join(to, f))))
    for (const f of changed) fs.copyFileSync(path.join(from, f), path.join(to, f + '.new')) // all copied before any is swapped in
    for (const f of changed) fs.renameSync(path.join(to, f + '.new'), path.join(to, f))
    return changed.length > 0
  } catch (e) { console.error(e); return false } // the old window still works, so carry on
}

const app = next({ dev: false, dir: process.cwd(), hostname: '127.0.0.1' })
app.prepare().then(() => {
  if (updateWindow()) process.env.STATS_REOPEN = '1'
  const handle = app.getRequestHandler()
  const server = http.createServer((req, res) => handle(req, res))
  server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }))
}).catch(e => { process.send({ error: String(e?.stack || e) }); setTimeout(() => process.exit(1), 200) })
