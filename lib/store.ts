// Your matches live in one file in your user folder, outside the app, so updating the app never touches them.
import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, open, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import type { Goal } from './insights'
import type { Style, Team } from './styles'
import { Match, MODE_KEYS, Player, STAT_KEYS, bareName, blankPlayer } from './types'

const dir = process.env.STATS_DIR || path.join(homedir(), 'AruldStats')
const file = path.join(dir, 'matches.json'), backup = path.join(dir, 'matches.backup.json')

export async function all(): Promise<Match[]> {
  let raw: string
  try { raw = await readFile(file, 'utf8') } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw e
  }
  try {
    const list = JSON.parse(raw)
    if (Array.isArray(list)) return list
  } catch {}
  throw new Error(`Your saved matches file is damaged. Nothing has been overwritten. Replace ${file} with matches.backup.json from the same folder.`)
}
async function write(list: Match[]) {
  await mkdir(dir, { recursive: true })
  const tmp = file + '.tmp', h = await open(tmp, 'w')
  try { await h.writeFile(JSON.stringify(list, null, 1)); await h.sync() } finally { await h.close() }
  await copyFile(file, backup).catch(e => { if (e.code !== 'ENOENT') throw e })
  await rename(tmp, file)
}
let queue: Promise<unknown> = Promise.resolve()
function change<T>(fn: (list: Match[]) => { list: Match[]; out: T }): Promise<T> {
  const job = queue.then(async () => { const r = fn(await all()); await write(r.list); return r.out })
  queue = job.catch(() => {})
  return job
}

type Settings = { player?: string; share?: boolean; id?: string; licence?: string; trial?: number; style?: Style; dark?: boolean; team?: Team; profile?: { public: boolean; id?: string; sent?: string } }
const settingsFile = path.join(dir, 'settings.json'), adminFile = path.join(dir, 'admin.json')
export async function settings(): Promise<Settings> {
  try { return JSON.parse(await readFile(settingsFile, 'utf8')) ?? {} } catch { return {} }
}
let saving: Promise<unknown> = Promise.resolve()
export function updateSettings(patch: Settings): Promise<void> {
  const job = saving.then(async () => {
    const next = { ...(await settings()), ...patch }
    await mkdir(dir, { recursive: true })
    await writeFile(settingsFile + '.tmp', JSON.stringify(next))
    await rename(settingsFile + '.tmp', settingsFile)
  })
  saving = job.catch(() => {})
  return job
}
/** The player's in-game name: what they entered, or the one this copy was made for, or null. */
export const player = async (): Promise<string | null> => text((await settings()).player, 40) ?? text(process.env.STATS_PLAYER, 40)
export async function setPlayer(v: unknown) {
  const name = text(typeof v === 'string' ? bareName(v) : v, 40)
  if (!name) throw new TypeError('Enter your in-game name.')
  await updateSettings({ player: name })
  return name
}
/** Only Aruld's PC has this file. It's what makes the Admin tab appear. */
export async function adminKey(): Promise<string | null> {
  try { return text(JSON.parse(await readFile(adminFile, 'utf8')).key, 200) } catch { return null }
}
export async function setAdminKey(key: string) {
  await mkdir(dir, { recursive: true })
  await writeFile(adminFile, JSON.stringify({ key }), { mode: 0o600 })
}

/** Files only Aruld's PC has. A damaged one is an error, never silently replaced. */
export async function readPrivate<T>(name: string): Promise<T | null> {
  let raw: string
  try { raw = await readFile(path.join(dir, name), 'utf8') } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e }
  try { return JSON.parse(raw) } catch { throw new Error(`${name} is damaged. Put your backup copy back in ${dir}.`) }
}
export async function writePrivate(name: string, value: unknown) {
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, name + '.tmp'), JSON.stringify(value, null, 1), { mode: 0o600 })
  await rename(path.join(dir, name + '.tmp'), path.join(dir, name))
}
export type Extras = { goals: Goal[]; notes: Record<string, string> }
const extrasFile = path.join(dir, 'extras.json')
export async function extras(): Promise<Extras> {
  let raw: string
  try { raw = await readFile(extrasFile, 'utf8') } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { goals: [], notes: {} }
    throw e
  }
  try { const x = JSON.parse(raw); return { goals: Array.isArray(x.goals) ? x.goals : [], notes: x.notes && typeof x.notes === 'object' ? x.notes : {} } } catch {}
  throw new Error(`Your saved goals and map notes are damaged, and nothing has been overwritten. Your matches are safe. To start them again, delete ${extrasFile}.`)
}
let extrasQueue: Promise<unknown> = Promise.resolve()
function changeExtras(fn: (x: Extras) => Extras): Promise<Extras> {
  const job = extrasQueue.then(async () => {
    const next = fn(await extras())
    await mkdir(dir, { recursive: true })
    await writeFile(extrasFile + '.tmp', JSON.stringify(next, null, 1))
    await rename(extrasFile + '.tmp', extrasFile)
    return next
  })
  extrasQueue = job.catch(() => {})
  return job
}
export function saveGoals(list: unknown) {
  if (!Array.isArray(list) || list.length > 30) throw new TypeError('That’s too many goals. Remove one first.')
  const goals = list.map((g: any): Goal => {
    if (!MODE_KEYS.includes(g?.mode) || !text(g.metric, 30) || !Number.isFinite(g.target) || g.target <= 0 || g.target > 1e6) throw new TypeError('Enter a target above zero.')
    return { id: text(g.id, 60) ?? randomUUID(), mode: g.mode, metric: g.metric, target: g.target }
  })
  return changeExtras(x => ({ ...x, goals }))
}
export function saveNote(key: unknown, note: unknown) {
  const k = text(key, 100), n = text(note, 2000)
  if (!k || !MODE_KEYS.some(m => k.startsWith(m + '|'))) throw new TypeError('Pick a map first.')
  return changeExtras(x => { const notes = { ...x.notes }; if (n) notes[k] = n; else delete notes[k]; return { ...x, notes } })
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
const whole = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1e7 ? (v as number) : null)
export function clean(x: any): Match {
  const bad = (m: string): never => { throw new TypeError(m) }
  if (!x || !MODE_KEYS.includes(x.mode)) bad('Pick a mode.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.played_on)) bad('Pick the date you played.')
  if (!['win', 'loss', 'draw'].includes(x.result) || !['league', 'scrim'].includes(x.match_type)) bad('Pick a result and a type.')
  if (whole(x.score_us) === null || whole(x.score_them) === null) bad('Team scores must be whole numbers.')
  if (!Array.isArray(x.players) || x.players.length > 24) bad('The player list isn’t right.')
  const players: Player[] = x.players.map((p: any, i: number) => {
    const q = blankPlayer(p?.side === 'them' ? 'them' : 'us', whole(p?.position) ?? i + 1)
    q.name = text(p?.name, 60) ?? ''; q.is_me = p?.is_me === true
    for (const k of STAT_KEYS) q[k] = whole(p?.[k])
    return q
  })
  if (players.filter(p => p.is_me).length !== 1) bad('Pick your row with the “Me” button first.')
  return { played_on: x.played_on, mode: x.mode, map: text(x.map, 60), match_type: x.match_type, opponent: text(x.opponent, 60),
    score_us: x.score_us, score_them: x.score_them, result: x.result, notes: text(x.notes, 2000), players,
    ...(typeof x.taken_at === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(x.taken_at) && !Number.isNaN(Date.parse(x.taken_at)) ? { taken_at: x.taken_at } : {}), ...(Number.isInteger(x.slot) && x.slot >= 1 && x.slot <= 5 ? { slot: x.slot } : {}) }
}
export const save = (m: Match, id?: string) => change(list => {
  if (!id) { const n = { ...m, id: randomUUID(), created_at: new Date().toISOString() }; return { list: [...list, n], out: n.id } }
  const old = list.find(x => x.id === id)
  if (!old) throw new TypeError('That match no longer exists.')
  return { list: list.map(x => (x.id === id ? { ...m, id, created_at: old.created_at } : x)), out: id }
})
/** Saves which map of the series each one was. */
export const setSlots = (slots: Record<string, unknown>) => change(list => ({ list: list.map(m => { const n = slots[m.id!]; return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 5 ? { ...m, slot: n as number } : m }), out: true }))
export const remove = (id: string) => change(list => ({ list: list.filter(x => x.id !== id), out: true }))
