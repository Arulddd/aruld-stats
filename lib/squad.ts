import { Match, Player, STAT_KEYS, bareName, isSameName, nameKey } from './types'

/** One person in a team, with every map they've added. */
export type Member = { id: string; name: string; matches: Match[] }
export type Copy = { by: Member; match: Match }

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next }
  return row[b.length]
}
/** The same name, allowing for a letter or two being misread off a screenshot. */
export function closeName(a: string, b: string) {
  const x = nameKey(a), y = nameKey(b), n = Math.min(x.length, y.length)
  return x !== '' && (x === y || (n >= 4 && distance(x, y) <= (n >= 8 ? 2 : 1)))
}
/** Who on one scoreboard is who on the other. Exact names first, so a close misread can't take someone else's row. */
function pair(a: Player[], b: Player[]) {
  const left = [...b], out: [Player, Player][] = [], rest: Player[] = []
  const take = (p: Player, same: (x: string, y: string) => boolean) => { const i = left.findIndex(q => q.side === p.side && same(p.name, q.name)); if (i < 0) return false; out.push([p, left.splice(i, 1)[0]]); return true }
  for (const p of a) if (!take(p, isSameName)) rest.push(p)
  for (const p of rest) take(p, closeName)
  return out
}
const day = (d: string) => Date.parse(d + 'T12:00:00Z') / 864e5
/** How far apart two scoreboards are, or null if they can't be the same map. Teammates press the button at slightly different moments, so the numbers may differ a little. */
export function apart(a: Match, b: Match): number | null {
  if (a.mode !== b.mode || Math.abs(day(a.played_on) - day(b.played_on)) > 1) return null
  if (a.map && b.map && a.map.trim().toLowerCase() !== b.map.trim().toLowerCase()) return null
  const slack = a.mode === 'hardpoint' ? 45 : 1, us = a.score_us - b.score_us, them = a.score_them - b.score_them
  // Time only goes one way: both scores, and everyone's kills, must be level or ahead on the same screenshot.
  if (Math.abs(us) > slack || Math.abs(them) > slack || us * them < 0) return null
  const same = pair(a.players, b.players)
  if (same.length < Math.min(5, a.players.length, b.players.length) || same.filter(([p]) => p.side === 'us').length < 2) return null
  const gaps = same.flatMap(([p, q]) => (p.kills == null || q.kills == null ? [] : [p.kills - q.kills]))
  const ahead = gaps.filter(g => g > 0).length, behind = gaps.filter(g => g < 0).length, off = gaps.reduce((t, g) => t + Math.abs(g), 0)
  // One number typed in wrong shouldn't split a map in two, so allow a single one the other way.
  if (Math.min(ahead, behind) > 1 || Math.max(0, ...gaps.map(Math.abs)) > 8 || (gaps.length ? off / gaps.length : 0) > (a.mode === 'hardpoint' ? 3 : 1.5)) return null
  if (gaps.length < 3 && (us || them)) return null // too few numbers to be sure, so the score has to match exactly
  return Math.abs(us) + Math.abs(them) + off + Math.abs(day(a.played_on) - day(b.played_on)) * 5
}
/** Puts each map's copies together. Two maps from the same person are always two different maps. */
export function groups(members: Member[]): Copy[][] {
  const out: Copy[][] = []
  for (const by of members) {
    const options = by.matches.flatMap((match, i) => out.flatMap((g, j) => { const d = g.map(c => apart(c.match, match)).filter(x => x !== null); return d.length ? [{ i, j, d: Math.min(...d) }] : [] })).sort((a, b) => a.d - b.d)
    const placed = new Map<number, number>(), used = new Set<number>()
    for (const o of options) if (!placed.has(o.i) && !used.has(o.j)) { placed.set(o.i, o.j); used.add(o.j) }
    by.matches.forEach((match, i) => { const j = placed.get(i); if (j === undefined) out.push([{ by, match }]); else out[j].push({ by, match }) })
  }
  return out
}
/** Fills the gaps in one copy from the others. Deaths and eliminations come from that player's own screenshot, because only theirs shows them. */
function fill(base: Match, copies: Copy[]): Match {
  const others = copies.filter(c => c.match !== base).map(c => ({ by: c.by, rows: new Map(pair(base.players, c.match.players)) }))
  const first = <K extends 'map' | 'opponent'>(k: K) => base[k] ?? copies.find(c => c.match[k])?.match[k] ?? null
  return { ...base, taken_at: base.taken_at ?? copies.find(c => c.match.taken_at)?.match.taken_at, map: first('map'), opponent: first('opponent'), players: base.players.map(p => {
    const q = { ...p }
    for (const k of STAT_KEYS) q[k] ??= others.map(o => o.rows.get(p)?.[k]).find(v => v != null) ?? null
    const own = others.find(o => p.side === 'us' && closeName(o.by.name, p.name))?.rows.get(p)
    if (own?.deaths != null) { q.deaths = own.deaths; q.eliminations = own.eliminations ?? q.eliminations }
    return q
  }) }
}
const settle = (m: Match, members: Member[], myName: string): Match => {
  // Everyone in the team gets the name they entered themselves, so a misread doesn't split them in two.
  const players = m.players.map(p => { const who = p.side === 'us' ? members.find(x => isSameName(x.name, p.name)) ?? members.find(x => closeName(x.name, p.name)) : undefined; return { ...p, is_me: false, name: who ? who.name : p.name } })
  const me = players.find(p => p.side === 'us' && isSameName(p.name, myName))
  if (me) me.is_me = true
  return { ...m, notes: null, players }
}
const late = (m: Match) => (m.score_us + m.score_them) * 1000 + m.players.reduce((t, p) => t + (p.kills ?? 0), 0)

/** Everything the team has added. `mine` is my list with the gaps filled, plus maps I was in that a teammate added. `team` is every map at least two of the team played together. */
export function combine(me: Member, others: Member[]): { mine: Match[]; team: Match[] } {
  const members = [me, ...others], mine: Match[] = [], team: Match[] = []
  for (const g of groups(members)) {
    const own = g.find(c => c.by === me), last = [...g].sort((a, b) => late(b.match) - late(a.match))[0]
    const whole = { ...settle(fill(last.match, g), members, me.name), id: `${g[0].by.id}:${g[0].match.id}` }
    if (own) mine.push(fill(own.match, g))
    else if (whole.players.some(p => p.is_me)) mine.push({ ...whole, shared: new Intl.ListFormat('en-GB').format([...new Set(g.map(c => bareName(c.by.name)))]) })
    if (!others.length || members.filter(x => whole.players.some(p => p.side === 'us' && isSameName(p.name, x.name))).length > 1) team.push(whole)
  }
  return { mine, team }
}
