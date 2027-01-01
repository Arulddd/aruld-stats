// Watches the folder someone picked for new screenshots. Nothing is moved, changed or sent anywhere: the pictures are only read, on this PC.
import { createHash } from 'node:crypto'
import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { readPrivate, writePrivate } from './store'

const FILE = 'shots.json', DAY = 86_400_000, MOST = 60, BIG = 40_000_000
/** seen: pictures already dealt with. 'done' were added or skipped, 'not' didn't look like a scoreboard. */
type Saved = { folder: string; since: number; seen: Record<string, 'done' | 'not'> }
export type Shot = { id: string; name: string; at: number }
export type ShotsState = { folder: string | null; missing: boolean; fresh: Shot[]; odd: Shot[] }

const load = () => readPrivate<Saved | { folder: null }>(FILE).then(s => (s?.folder ? (s as Saved) : null))
let queue: Promise<unknown> = Promise.resolve()
function inTurn<T>(fn: () => Promise<T>): Promise<T> { const job = queue.then(fn); queue = job.catch(() => {}); return job }

async function pictures(s: Saved): Promise<Shot[]> {
  const out: Shot[] = []
  for (const e of await readdir(s.folder, { withFileTypes: true })) {
    if (!e.isFile() || !/\.(png|jpe?g|webp)$/i.test(e.name)) continue
    const f = await stat(path.join(s.folder, e.name)).catch(() => null)
    // One saved a moment ago might still be being written, so it waits for the next look.
    if (!f || f.mtimeMs < s.since || Date.now() - f.mtimeMs < 1500 || !f.size || f.size > BIG) continue
    out.push({ id: createHash('sha256').update(`${e.name}|${Math.round(f.mtimeMs)}|${f.size}`).digest('hex').slice(0, 20), name: e.name, at: Math.round(f.mtimeMs) })
  }
  return out.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name))
}
export async function shotsView(): Promise<ShotsState> {
  const s = await load()
  if (!s) return { folder: null, missing: false, fresh: [], odd: [] }
  const list = await pictures(s).catch(() => null)
  if (!list) return { folder: s.folder, missing: true, fresh: [], odd: [] }
  return { folder: s.folder, missing: false, fresh: list.filter(x => !s.seen[x.id]).slice(0, MOST), odd: list.filter(x => s.seen[x.id] === 'not' && Date.now() - x.at < DAY) }
}
/** Starts with the last day's pictures, so tonight's maps count but years of old ones don't. */
export const setFolder = (v: unknown) => inTurn(async () => {
  if (v === null) return writePrivate(FILE, { folder: null })
  const folder = typeof v === 'string' ? v.trim() : '', f = path.isAbsolute(folder) ? await stat(folder).catch(() => null) : null
  if (!f?.isDirectory()) throw new TypeError('That folder couldn’t be opened. Pick another one.')
  const old = await load()
  await writePrivate(FILE, old && old.folder === folder ? old : { folder, since: Date.now() - DAY, seen: {} })
})
export const markShots = (ids: unknown, as: 'done' | 'not') => inTurn(async () => {
  const s = await load()
  if (!s || !Array.isArray(ids)) return
  for (const id of ids.slice(0, 500)) if (typeof id === 'string' && /^[0-9a-f]{20}$/.test(id)) s.seen[id] = as
  const keys = Object.keys(s.seen)
  if (keys.length > 3000) { // forget the ones too old to come up again
    const here = (await pictures(s).catch(() => [])).slice(-1000), since = here[0]?.at ?? s.since, keep = new Set(here.map(x => x.id))
    s.since = since; s.seen = Object.fromEntries(Object.entries(s.seen).filter(([k]) => keep.has(k)))
  }
  await writePrivate(FILE, s)
})
/** One picture's contents. It has to be in the folder's own list, so this can't be used to read anything else. */
export async function openShot(id: string): Promise<Buffer | null> {
  const s = await load(), x = s && (await pictures(s).catch(() => [])).find(p => p.id === id)
  return x ? readFile(path.join(s!.folder, x.name)) : null
}
