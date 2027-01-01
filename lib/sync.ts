// Team sync. Each player keeps one row in Aruld's Google Sheet holding the maps they've added, and reads their teammates' rows.
// The rows are scrambled (AES-256-GCM) with a secret made from the team code. The code is never sent, so only people who have it can read them.
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, scryptSync } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { callTeam, canShare } from './checkin'
import { licence } from './licence'
import { combine, Member } from './squad'
import { all, clean, player, readPrivate, writePrivate } from './store'
import { Match } from './types'

const FILE = 'team.json', LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', LIMIT = 355_000
type Mate = Member & { rev: string; updated: string }
type Saved = { code: string; member: string; sent: string; updated: string | null; mates: Mate[] }
export type TeamState = { available: boolean; licensed: boolean; code: string | null; updated: string | null; players: { id: string; name: string; maps: number; updated: string | null; me: boolean }[] }

const tidy = (v: unknown) => String(v ?? '').toUpperCase().replace(/^\s*TEAM\b/, '').replace(/[^A-Z0-9]/g, '')
const show = (c: string) => 'TEAM-' + c.replace(/(.{4})(?=.)/g, '$1-')
const made = new Map<string, { key: Buffer; room: string }>()
function secrets(code: string) {
  let s = made.get(code)
  if (!s) { const b = scryptSync(code, 'stat-fiend-team-1', 64); s = { key: b.subarray(0, 32), room: b.subarray(32).toString('hex') }; made.set(code, s) }
  return s
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16)
function lock(text: string, key: Buffer) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), body = Buffer.concat([c.update(gzipSync(text, { level: 9 })), c.final()])
  return 'z' + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')
}
function unlock(data: string, key: Buffer) {
  const b = Buffer.from(data.slice(1), 'base64url'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()]), { maxOutputLength: 40_000_000 }).toString('utf8')
}
/** What teammates get: my name and my maps, without my notes. If there are too many to fit, the oldest stay here. */
function parcel(name: string, list: Match[], key: Buffer) {
  let ms = [...list].sort((a, b) => b.played_on.localeCompare(a.played_on))
  const text = () => JSON.stringify({ v: 1, name, matches: ms.map(({ notes: _, shared: __, ...m }) => m) })
  const rev = hash(text())
  return { rev, data: () => { let d = lock(text(), key); while (d.length > LIMIT && ms.length > 1) { ms = ms.slice(0, Math.floor(ms.length * 0.9)); d = lock(text(), key) } return d } }
}
/** Everything from a teammate is checked like something typed in by hand. Anything odd is left out. */
function open(id: string, data: string, key: Buffer): Member | null {
  try {
    const x = JSON.parse(unlock(data, key)), name = typeof x.name === 'string' ? x.name.trim().slice(0, 40) : ''
    if (!name || !Array.isArray(x.matches)) return null
    return { id, name, matches: x.matches.slice(0, 20000).flatMap((m: any) => { try { return [{ ...clean(m), id: String(m.id ?? '').slice(0, 60), created_at: typeof m.created_at === 'string' ? m.created_at.slice(0, 30) : undefined }] } catch { return [] } }) }
  } catch { return null }
}

const load = () => readPrivate<Saved>(FILE)
let queue: Promise<unknown> = Promise.resolve()
/** One at a time, so saving three maps quickly can't mix up three syncs. */
function inTurn<T>(fn: () => Promise<T>): Promise<T> { const job = queue.then(fn); queue = job.catch(() => {}); return job }

async function exchange(s: Saved, extra: { create?: boolean; join?: boolean } = {}): Promise<Saved> {
  const { key, room } = secrets(s.code), name = (await player()) ?? 'Player', mine = parcel(name, await all(), key)
  const have = Object.fromEntries(s.mates.map(m => [m.id, m.rev])), put = () => ({ rev: mine.rev, data: mine.data() })
  let rows = await callTeam({ room, member: s.member, have, ...(s.sent !== mine.rev || extra.join || extra.create ? { put: put() } : {}), ...(extra.join ? {} : { create: true }) })
  // My row should always be there. If it isn't, the sheet was cleared, so put it back.
  if (!rows.some(r => r.id === s.member)) rows = await callTeam({ room, member: s.member, have, put: put(), create: true })
  const mates = rows.filter(r => r.id !== s.member).flatMap((r): Mate[] => {
    const old = s.mates.find(m => m.id === r.id), fresh = r.data ? open(r.id, r.data, key) : null
    return fresh ? [{ ...fresh, rev: r.rev, updated: r.updated }] : old ? [old] : []
  })
  const next = { ...s, sent: mine.rev, updated: new Date().toISOString(), mates }
  await writePrivate(FILE, next)
  return next
}
async function allowed() {
  if (!canShare()) throw new TypeError('Team sync isn’t available in this copy.')
  const l = await licence()
  if (l.limited && !l.licensed) throw new TypeError('Team sync needs an access key. Enter yours at the bottom of the app.')
}
export const createTeam = () => inTurn(async () => {
  await allowed()
  if (await load()) throw new TypeError('Leave your team before making a new one.')
  const code = Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  await exchange({ code, member: randomBytes(8).toString('hex'), sent: '', updated: null, mates: [] }, { create: true })
})
export const joinTeam = (raw: unknown) => inTurn(async () => {
  await allowed()
  if (await load()) throw new TypeError('Leave your team before joining another.')
  const code = tidy(raw)
  if (code.length !== 12) throw new TypeError('That doesn’t look like a team code. It should look like TEAM-XXXX-XXXX-XXXX.')
  await exchange({ code, member: randomBytes(8).toString('hex'), sent: '', updated: null, mates: [] }, { join: true })
})
/** Takes my maps out of the team's list, then forgets the team. Maps I added stay on this PC. */
export const leaveTeam = () => inTurn(async () => {
  const s = await load(); if (!s) return
  await callTeam({ room: secrets(s.code).room, member: s.member, leave: true })
  await writePrivate(FILE, null)
})
export const syncTeam = () => inTurn(async () => { const s = await load(); if (s) { await allowed(); await exchange(s) } })

async function everyone() {
  const s = await load(), me: Member = { id: s?.member ?? 'me', name: (await player()) ?? '', matches: await all() }
  return { s, me, ...(me.name ? combine(me, s?.mates ?? []) : { mine: me.matches, team: me.matches }) }
}
/** My matches, with what my team knows filled in. Without a team, exactly what's saved. */
export async function myMatches(): Promise<Match[]> {
  const s = await load().catch(() => null) // a damaged team file must never hide someone's own matches
  return s?.mates.length ? (await everyone()).mine : all()
}
export async function teamView(): Promise<TeamState & { matches: Match[] }> {
  const { s, me, team } = await everyone(), l = await licence()
  return { available: canShare(), licensed: !l.limited || l.licensed, code: s ? show(s.code) : null, updated: s?.updated ?? null, matches: team,
    players: s ? [{ id: me.id, name: me.name, maps: me.matches.length, updated: s.updated, me: true }, ...s.mates.map(m => ({ id: m.id, name: m.name, maps: m.matches.length, updated: m.updated, me: false }))] : [] }
}
