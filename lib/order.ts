// Puts maps in the order they were played. A best of five is always Hardpoint, Search and Destroy, Hijack, Search and Destroy, Hardpoint.
import { series } from './insights'
import { Match, Mode } from './types'

const PLAN: Mode[] = ['hardpoint', 'snd', 'hijack', 'snd', 'hardpoint']
/** Two screenshots of the same mode in one series are at least a map apart. Closer than this, the time is probably when they were copied or downloaded. */
const GAP = 5 * 60_000
const when = (m: Match) => m.taken_at ?? m.created_at ?? ''
const early = (a: Match, b: Match) => a.played_on.localeCompare(b.played_on) || when(a).localeCompare(when(b)) || (a.created_at ?? '').localeCompare(b.created_at ?? '')
const clear = (a: Match, b: Match) => !!a.taken_at && !!b.taken_at && Math.abs(Date.parse(a.taken_at) - Date.parse(b.taken_at)) >= GAP
const settled = (a: Match, b: Match) => !!a.slot && !!b.slot && a.slot !== b.slot

export type Placed = { match: Match; n: number }
/** pairs: the modes played twice, which can be swapped. unsure: the ones where the times didn't show which came first. */
export type Order = { maps: Placed[]; pairs: Mode[]; unsure: Mode[] }
/** Numbers the maps if they're already in best of five order. Maps that weren't added leave a gap. */
function follow(ms: Match[]): Placed[] | null {
  let at = 0
  const out: Placed[] = []
  for (const match of ms) {
    while (at < 5 && PLAN[at] !== match.mode) at++
    if (at === 5) return null
    out.push({ match, n: ++at })
  }
  return out
}
/** The maps of one series, in order and numbered. */
export function place(list: Match[]): Order {
  const ms = [...list].sort(early), of = (mode: Mode) => ms.filter(m => m.mode === mode)
  const plain = { maps: ms.map((match, i) => ({ match, n: i + 1 })), pairs: [], unsure: [] }
  if (PLAN.some(mode => of(mode).length > PLAN.filter(x => x === mode).length)) return plain
  const pairs = (['hardpoint', 'snd'] as Mode[]).filter(mode => of(mode).length === 2), picked = pairs.some(mode => settled(of(mode)[0], of(mode)[1]))
  const straight = follow(ms), timed = ms.every((m, i) => !i || clear(ms[i - 1], m))
  if (!picked && ms[0].match_type === 'scrim' && !straight) return plain // scrims get played in any order
  const unsure = pairs.filter(mode => { const [a, b] = of(mode); return !settled(a, b) && !(clear(a, b) && (straight || !timed)) && !(straight && !a.taken_at && !b.taken_at) })
  if (!picked && straight) return { maps: straight, pairs, unsure }
  const maps = PLAN.flatMap((mode, i): Placed[] => {
    let two = of(mode)
    if (two.length === 2 && settled(two[0], two[1])) two = two.sort((a, b) => a.slot! - b.slot!)
    const match = two[PLAN.indexOf(mode) === i ? 0 : 1]
    return match ? [{ match, n: i + 1 }] : []
  })
  return { maps, pairs, unsure }
}
/** Everything, oldest first, with each series in the order it was played. `seq` keeps it that way when a screen sorts its own list. */
export function inOrder(list: Match[]): Match[] {
  const ms = list.map(m => ({ ...m, seq: undefined })).sort(early), at = new Map(ms.map((m, i) => [m as Match, i]))
  for (const s of series(ms)) { const from = at.get(s[0])!; place(s).maps.forEach((p, i) => { ms[from + i] = p.match as typeof ms[number] }) }
  return ms.map((m, seq) => ({ ...m, seq }))
}
/** Which map of its series this one is, next to the others from that day. Null if it can't be sure. */
export function numberOf(m: Match, others: Match[]): number | null {
  const now = { ...m, seq: undefined, created_at: m.created_at ?? new Date().toISOString() }, ms = [...others.filter(o => o.played_on === m.played_on && (!m.id || o.id !== m.id)).map(o => ({ ...o, seq: undefined })), now].sort(early)
  const run = series(ms).find(s => s.includes(now))
  const order = run && place(run)
  return order && !order.unsure.includes(m.mode) ? order.maps.find(p => p.match === now)?.n ?? null : null
}

/** When a screenshot was taken. The name is best, because the file's own time changes when it's downloaded or copied. */
export function takenAt(name: string, modified: number): Date {
  const year = /(20\d\d)[-_. ]?(\d\d)[-_. ]?(\d\d)(?:[ T_.,-]|at)*(\d\d)[-_.: ]?(\d\d)[-_.: ]?(\d\d)/.exec(name)
  const day = /(?<!\d)(\d{1,2})[-_.](\d{1,2})[-_.](20\d\d)[ _-]+(\d{1,2})[-_.](\d{1,2})[-_.](\d{1,2})(?:[ _]?([AP])M)?/i.exec(name)
  const make = (y: number, mo: number, d: number, h: number, mi: number, s: number) => {
    const t = new Date(y, mo - 1, d, h, mi, s)
    return t.getMonth() === mo - 1 && t.getDate() === d && h < 24 && mi < 60 && s < 60 && t.getTime() < Date.now() + 86_400_000 ? t : null
  }
  let t: Date | null = null
  if (year) { const [, y, mo, d, h, mi, s] = year.map(Number); t = make(y, mo, d, h, mi, s) }
  else if (day) {
    const [, a, b, y, hour, mi, s] = day.map(Number), pm = day[7]?.toUpperCase(), h = pm ? (hour % 12) + (pm === 'P' ? 12 : 0) : hour
    // 12-hour clocks come with month first. Otherwise it's day first, unless that isn't a real date.
    t = pm ? make(y, a, b, h, mi, s) ?? make(y, b, a, h, mi, s) : make(y, b, a, h, mi, s) ?? make(y, a, b, h, mi, s)
  }
  return t ?? new Date(modified || Date.now())
}
