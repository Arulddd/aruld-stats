// Runs the tracker behind the window. Only this PC can reach it, on whichever port is free.
const http = require('node:http')
const next = require('next')
process.on('disconnect', () => process.exit(0)) // the window has closed
const app = next({ dev: false, dir: process.cwd(), hostname: '127.0.0.1' })
app.prepare().then(() => {
  const handle = app.getRequestHandler()
  const server = http.createServer((req, res) => handle(req, res))
  server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }))
}).catch(e => { process.send({ error: String(e?.stack || e) }); setTimeout(() => process.exit(1), 200) })
