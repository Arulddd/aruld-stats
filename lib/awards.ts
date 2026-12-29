import { Match, Mode, MODE_KEYS, StatKey } from './types'
import { byMap, ratio } from './stats'
import { Outing, outings } from './profile'
import { series } from './insights'

// Role: kills and objective work next to the teammates in the same maps
const OBJECTIVE: Record<Mode, StatKey[]> = { hardpoint: ['obj_time'], snd: ['plants', 'defuses'], hijack: ['captures', 'data_uploaded'] }
export const ROLE_MAPS = 5
export type Role = { name: string; what: string; kills: number; objective: number; maps: number }
/** How far above or below their teammates they are, as a percentage. Null if there's too little to go on. */
function against(os: Outing[], key: StatKey, least: number) {
  let own = 0, mates = 0
  for (const { match, p } of os) {
    const others = match.players.filter(x => x.side === p.side && x !== p).flatMap(x => x[key] ?? [])
    if (p[key] == null || !others.length) continue
    own += p[key]!; mates += others.reduce((a, b) => a + b, 0) / others.length
  }
  // Capped, so one odd map can't decide it.
  return mates >= least ? 100 * (Math.min(own / mates, 3) - 1) : null
}
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
export function role(all: Outing[]): Role | null {
  const parts = MODE_KEYS.flatMap(mode => {
    const os = all.filter(o => o.match.mode === mode), kills = against(os, 'kills', 1), obj = OBJECTIVE[mode].flatMap(k => against(os, k, 3) ?? [])
    return kills == null || !obj.length ? [] : [{ n: os.filter(o => o.p.kills != null && o.match.players.some(x => x.side === o.p.side && x !== o.p && x.kills != null)).length, kills, objective: avg(obj) }]
  })
  const maps = parts.reduce((t, x) => t + x.n, 0)
  if (maps < ROLE_MAPS) return null
  const mix = (k: 'kills' | 'objective') => parts.reduce((t, x) => t + x[k] * x.n, 0) / maps
  // Objective numbers swing more than kills do, so they need a bigger gap to count.
  const kills = mix('kills'), objective = mix('objective'), a = kills / 5, b = objective / 12
  const [name, what] = a >= 1 && b >= 1 ? ['Does it all', 'More kills and more objective work than their teammates.']
    : a <= -1 && b <= -1 ? ['Support', 'Fewer kills and less objective work than their teammates. The scoreboard can’t show callouts, trades or holding spawns.']
    : a >= 1 || b <= -1 ? ['Slayer', 'Does more in the gunfights than on the objective.']
    : b >= 1 || a <= -1 ? ['Objective', 'Does more on the objective than in the gunfights.']
    : ['All-rounder', 'Close to their teammates on both kills and objective work.']
  return { name, what, kills, objective, maps }
}

// Badges
type Rule = { id: string; name: string; mark: string; what: string; rare?: boolean; /** The maps that earned it. */ won: (os: Outing[]) => Match[]; soFar?: (os: Outing[]) => string | null }
const maps = (ok: (o: Outing) => boolean) => (os: Outing[]) => os.filter(ok).map(o => o.match)
const most = (of: (o: Outing) => number | null, unit = '', dp = 0) => (os: Outing[]) => { const v = os.flatMap(o => of(o) ?? []); return v.length ? `Best so far ${Math.max(...v).toFixed(dp)}${unit}` : null }
const kills = (mode?: Mode) => (o: Outing) => (!mode || o.match.mode === mode ? o.p.kills : null)
const stat = (mode: Mode, k: StatKey) => (o: Outing) => (o.match.mode === mode ? o.p[k] : null)
const kd = (o: Outing) => ((o.p.kills ?? 0) >= 10 ? ratio([o.p], 'kills') : null)
const atLeast = (of: (o: Outing) => number | null, n: number) => maps(o => (of(o) ?? -1) >= n)
const reach = (n: number) => (os: Outing[]) => (os.length >= n ? [os[n - 1].match] : [])
const played = (n: number) => (os: Outing[]) => `${os.length} of ${n}`
function runs(os: Outing[], n: number) {
  const out: Match[] = []; let run = 0, best = 0
  for (const o of os) { run = o.result === 'win' ? run + 1 : 0; best = Math.max(best, run); if (run === n) out.push(o.match) }
  return { out, best }
}
function sweeps(os: Outing[]) {
  const won = new Map(os.map(o => [o.match, o.result === 'win']))
  return series(os.map(o => o.match)).filter(s => s.length >= 3 && s.every(m => won.get(m))).map(s => s[s.length - 1])
}
const homes = (os: Outing[]) => byMap(os.filter(o => o.result === 'win').map(o => o.match))
const RULES: Rule[] = [
  { id: 'kills30', name: 'Thirty bomb', mark: '30', what: '30 kills in one map', won: atLeast(kills(), 30), soFar: most(kills()) },
  { id: 'kills40', name: 'Forty bomb', mark: '40', what: '40 kills in one map', rare: true, won: atLeast(kills(), 40), soFar: most(kills()) },
  { id: 'snd10', name: 'Search party', mark: '10', what: '10 kills in a Search and Destroy map', won: atLeast(kills('snd'), 10), soFar: most(kills('snd')) },
  { id: 'kd2', name: 'Two for one', mark: '2.0', what: '2.00 K/D in one map, with 10 kills or more', won: atLeast(kd, 2), soFar: most(kd, '', 2) },
  { id: 'hill', name: 'Hill holder', mark: '100s', what: '100 seconds of objective time in one map', won: atLeast(stat('hardpoint', 'obj_time'), 100), soFar: most(stat('hardpoint', 'obj_time'), ' seconds') },
  { id: 'plants', name: 'Demolition', mark: '3', what: '3 plants in one map', won: atLeast(stat('snd', 'plants'), 3), soFar: most(stat('snd', 'plants')) },
  { id: 'defuses', name: 'Bomb squad', mark: '2', what: '2 defuses in one map', won: atLeast(stat('snd', 'defuses'), 2), soFar: most(stat('snd', 'defuses')) },
  { id: 'captures', name: 'Hijacker', mark: '3', what: '3 captures in one map', won: atLeast(stat('hijack', 'captures'), 3), soFar: most(stat('hijack', 'captures')) },
  { id: 'top', name: 'Top of the lobby', mark: '1st', what: 'The highest score of all players', won: maps(o => o.p.score != null && o.match.players.filter(x => x.score != null).length >= 6 && o.match.players.every(x => x === o.p || (x.score ?? 0) < o.p.score!)) },
  { id: 'close', name: 'Nail-biter', mark: '6-5', what: 'Win by one round, or by 10 points or fewer', won: maps(o => o.result === 'win' && Math.abs(o.match.score_us - o.match.score_them) <= (o.match.mode === 'snd' ? 1 : 10)) },
  { id: 'streak', name: 'On fire', mark: '5W', what: 'Win 5 maps in a row', won: os => runs(os, 5).out, soFar: os => `Best so far ${runs(os, 5).best}` },
  { id: 'sweep', name: 'Clean sweep', mark: '3-0', what: 'Win every map of a series, 3 maps or more', rare: true, won: sweeps },
  { id: 'home', name: 'Home turf', mark: '5', what: 'Win 5 times on the same map', won: os => homes(os).flatMap(g => (g.matches.length >= 5 ? [g.matches[4]] : [])), soFar: os => { const g = homes(os)[0]; return g ? `${g.matches.length} of 5 on ${g.map}` : null } },
  { id: 'maps25', name: 'Regular', mark: '25', what: 'Play 25 maps', won: reach(25), soFar: played(25) },
  { id: 'maps100', name: 'Veteran', mark: '100', what: 'Play 100 maps', rare: true, won: reach(100), soFar: played(100) },
]
export type Badge = Pick<Rule, 'id' | 'name' | 'mark' | 'what' | 'rare'> & { times: number; first: Match | null; soFar: string | null }
export function badges(ms: Match[], key: string): Badge[] {
  const os = outings(ms, key)
  return RULES.map(({ id, name, mark, what, rare, won, soFar }) => { const w = won(os).sort((a, b) => a.played_on.localeCompare(b.played_on)); return { id, name, mark, what, rare, times: w.length, first: w[0] ?? null, soFar: w.length ? null : soFar?.(os) ?? null } })
}
/** Badges these maps earned for the first time. */
export function newBadges(all: Match[], added: Match[], key: string) {
  const ids = new Set(added.map(m => m.id)), had = new Set(badges(all.filter(m => !ids.has(m.id)), key).filter(b => b.times).map(b => b.id))
  return ids.size ? badges(all, key).filter(b => b.times && !had.has(b.id)) : []
}
