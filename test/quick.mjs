// Starts the built update and reads a scoreboard with it, without the desktop window. Takes a few seconds.
import { fork } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const root = path.resolve(import.meta.dirname, '..'), dir = path.join(root, 'update')
const child = fork(path.join(dir, 'desktop', 'server.js'), [], { cwd: dir, env: { ...process.env, NODE_ENV: 'production', STATS_MODULES: path.join(root, 'node_modules'), STATS_DIR: mkdtempSync(path.join(tmpdir(), 'stats-')) } })
const { port, error } = await new Promise((ok, no) => { child.once('message', ok); child.once('exit', c => no(new Error('stopped: ' + c))) })
assert.ok(port, error)
const url = 'http://127.0.0.1:' + port, post = (p, body, type = 'application/json') => fetch(url + p, { method: 'POST', headers: { 'content-type': type }, body }).then(r => r.json())
assert.equal((await fetch(url)).status, 200)
assert.equal((await post('/api/player', JSON.stringify({ player: 'Tester' }))).player, 'Tester')
const { reading } = await post('/api/read', readFileSync(path.join(root, 'test', 'scoreboard.png')), 'application/octet-stream')
assert.deepEqual([reading.mode, reading.map, reading.left_score, reading.right_score], ['hardpoint', 'LOTUS', 228, 250])
assert.deepEqual(reading.left_players.map(p => [p.score, p.kills, p.obj_time]), [[8440, 41, 157], [4985, 27, 52], [4405, 32, 49], [4230, 23, 80]])
if (process.platform === 'win32') {
  const { execFileSync } = await import('node:child_process')
  assert.deepEqual(await post('/api/copy', readFileSync(path.join(root, 'app', 'icon.png')), 'application/octet-stream'), { ok: true })
  assert.equal(execFileSync('powershell.exe', ['-NoProfile', '-STA', '-Command', 'Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.Clipboard]::GetImage().Width'], { encoding: 'utf8' }).trim(), '256')
  console.log('ok: copies a picture to the clipboard')
}
// Goals and map notes are kept, and one doesn't wipe the other
await post('/api/extras', JSON.stringify({ goals: [{ mode: 'hardpoint', metric: 'kd', target: 1.1 }] }))
const kept = await post('/api/extras', JSON.stringify({ key: 'snd|lotus', note: 'Watch the flank' }))
assert.deepEqual([kept.goals.length, kept.goals[0].target, kept.notes], [1, 1.1, { 'snd|lotus': 'Watch the flank' }])
assert.match((await post('/api/extras', JSON.stringify({ goals: [{ mode: 'hardpoint', metric: 'kd', target: 0 }] }))).error, /above zero/)
console.log('latest on GitHub:', (await (await fetch(url + '/api/latest')).json()).version)
// Nothing is shared until they've been asked, and nobody gets the Admin tab without the key
assert.deepEqual(await (await fetch(url + '/api/checkin')).json(), { available: true, share: null })
assert.deepEqual(await (await fetch(url + '/api/admin?probe')).json(), { enabled: false })
console.log('sheet, with a wrong key:', (await post('/api/admin', JSON.stringify({ key: 'wrong' }))).error)
assert.equal(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).version, JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version)
assert.equal((await fetch(url + '/api/admin/keys')).status, 400)
const lic = await (await fetch(url + '/api/licence')).json()
assert.deepEqual([lic.on, lic.limited, lic.licensed], [true, true, false])
assert.match((await post('/api/licence', JSON.stringify({ key: 'FIEND-abc.def' }))).error, /isn’t valid/)
assert.match((await post('/api/licence', JSON.stringify({ key: 'ABCD-2345' }))).error, /XXXX-XXXX-XXXX/)
// The style is remembered, and anything unknown falls back to the original look
assert.match(await (await fetch(url)).text(), /data-style="original"/)
assert.deepEqual(await post('/api/style', JSON.stringify({ style: 'team', dark: false, team: ['#C8102E', '#f2f2f2'] })), { style: 'team', dark: false, team: ['#c8102e', '#f2f2f2'] })
assert.match(await (await fetch(url)).text(), /data-style="team" data-mode="light".*--a:#c8102e/)
assert.deepEqual(await post('/api/style', JSON.stringify({ style: 'nope', team: ['red', 'url(x)'] })), { style: 'original', dark: true, team: ['#0c7a4b', '#ffc72c'] })
// Team sync: nothing is shared without a team, and making one needs a key
const team = await (await fetch(url + '/api/team')).json()
assert.deepEqual([team.available, team.licensed, team.code, team.players], [true, false, null, []])
assert.match((await post('/api/team', JSON.stringify({ action: 'create' }))).error, /needs an access key/)
// Nobody has a public profile unless they choose one
assert.deepEqual(await (await fetch(url + '/api/profile')).json(), { available: true, choice: null, removing: false })
// The screenshots folder: nothing is looked at until one is picked, then only new pictures in it
assert.deepEqual(await (await fetch(url + '/api/shots')).json(), { folder: null, missing: false, fresh: [], odd: [] })
assert.match((await post('/api/shots', JSON.stringify({ folder: 'nope' }))).error, /couldn’t be opened/)
const shots = mkdtempSync(path.join(tmpdir(), 'shots-')), hour = Date.now() / 1000 - 3600
copyFileSync(path.join(root, 'test', 'scoreboard.png'), path.join(shots, 'one.png')); utimesSync(path.join(shots, 'one.png'), hour, hour)
const seen = await post('/api/shots', JSON.stringify({ folder: shots }))
assert.deepEqual([seen.folder, seen.fresh.map(f => f.name)], [shots, ['one.png']])
assert.equal((await (await fetch(url + '/api/shots?id=' + seen.fresh[0].id)).arrayBuffer()).byteLength, readFileSync(path.join(shots, 'one.png')).length)
assert.deepEqual((await post('/api/shots', JSON.stringify({ done: [seen.fresh[0].id] }))).fresh, [])
// Five free maps, then a key is needed
const map = { played_on: '2026-12-01', mode: 'hardpoint', map: 'Lotus', match_type: 'league', opponent: null, score_us: 250, score_them: 200, result: 'win', notes: null, players: reading.left_players.map((p, i) => ({ ...p, side: 'us', position: i + 1, name: 'P' + i, is_me: i === 0 })) }
for (let i = 0; i < 5; i++) assert.ok((await post('/api/matches', JSON.stringify(map))).id)
assert.match((await post('/api/matches', JSON.stringify(map))).error, /5 free maps/)
console.log('ok: starts, saves a name and reads a scoreboard')
child.disconnect()
