import { Match, Mode, MODES, Player, nameKey, bareName } from './types'
import { byMap, mean, meIn, ratio } from './stats'
import { keyOf } from './profile'
import { bestMetrics } from './bests'

export const margin = (m: Match) => m.score_us - m.score_them
const wins = (ms: Match[]) => ms.filter(m => m.result === 'win').length
const decided = (ms: Match[]) => ms.filter(m => m.result !== 'draw')
export const winPct = (ms: Match[]) => { const d = decided(ms); return d.length ? (100 * wins(d)) / d.length : null }
/** Win rate pulled towards 50% when there are few maps, so 1-0 doesn't beat 9-1. */
const steady = (ms: Match[]) => (wins(ms) + ms.filter(m => m.result === 'draw').length / 2 + 1) / (ms.length + 2)
export const FEW = 3

// Opponents
export const teamKey = (n: string | null) => (n ?? '').trim().toLowerCase()
export function opponents(ms: Match[]) {
  const g = new Map<string, { key: string; name: string; matches: Match[] }>()
  for (const m of ms) {
    const k = teamKey(m.opponent); if (!k) continue
    const e = g.get(k) ?? { key: k, name: '', matches: [] }
    e.name = m.opponent!.trim(); e.matches.push(m); g.set(k, e)
  }
  const when = (e: { matches: Match[] }) => e.matches[e.matches.length - 1].played_on
  return [...g.values()].sort((a, b) => when(b).localeCompare(when(a)))
}
const them = (m: Match) => m.players.filter(p => p.side === 'them').map(p => nameKey(p.name)).filter(Boolean)
const shared = (a: Match, b: Match) => { const x = new Set(them(a)); return them(b).filter(n => x.has(n)).length }
/** A team you've played before with at least two of the same players. */
export function guessOpponent(match: Match, existing: Match[]) {
  let best: { name: string; n: number } | null = null
  for (const o of opponents(existing)) {
    const n = Math.max(...o.matches.filter(m => m.id !== match.id).map(m => shared(m, match)), 0)
    if (n >= 2 && n > (best?.n ?? 0)) best = { name: o.name, n }
  }
  return best?.name ?? null
}
/** Kills next to the average player in the same lobbies, so modes with different kill counts can be mixed. 20 means 20% above. */
export function rivals(ms: Match[]) {
  const g = new Map<string, { key: string; name: string; maps: number; last: string; own: number; lobby: number }>()
  for (const m of ms) {
    const avg = mean(m.players.map(p => p.kills))
    for (const p of m.players) {
      const k = nameKey(p.name)
      if (p.side !== 'them' || !k) continue
      const e = g.get(k) ?? { key: k, name: '', maps: 0, last: '', own: 0, lobby: 0 }
      e.name = bareName(p.name); e.maps++; e.last = m.played_on
      if (p.kills != null && avg) { e.own += p.kills; e.lobby += avg }
      g.set(k, e)
    }
  }
  return [...g.values()].map(e => ({ ...e, edge: e.lobby ? 100 * (e.own / e.lobby - 1) : null })).sort((a, b) => (b.edge ?? -999) - (a.edge ?? -999))
}

// Maps to pick and avoid
export type MapRank = { map: string; matches: Match[]; margin: number; verdict: 'pick' | 'avoid' | 'even' | 'few' }
export function mapRanking(ms: Match[]): MapRank[] {
  return byMap(ms).map(({ map, matches }) => {
    // How close the maps were counts a little; how many you won counts a lot.
    const close = mean(matches.map(m => margin(m) / Math.max(m.score_us, m.score_them, 1)))!, rate = steady(matches) + 0.15 * close
    const verdict = matches.length < FEW ? 'few' : rate >= 0.62 ? 'pick' : rate <= 0.38 ? 'avoid' : 'even'
    return { map, matches, margin: mean(matches.map(margin))!, verdict, rate } as MapRank & { rate: number }
  }).sort((a, b) => Number(a.verdict === 'few') - Number(b.verdict === 'few') || b.rate - a.rate)
}
export const noteKey = (mode: Mode, map: string) => mode + '|' + map.trim().toLowerCase()

// Line-ups
export function lineups(ms: Match[]) {
  const g = new Map<string, { key: string; names: string[]; matches: Match[] }>()
  for (const m of ms) {
    const us = m.players.filter(p => p.side === 'us')
    if (us.length < 2 || us.some(p => !keyOf(p))) continue
    const key = us.map(keyOf).sort().join('|'), e = g.get(key) ?? { key, names: [], matches: [] }
    e.names = [...us].sort((a, b) => Number(b.is_me) - Number(a.is_me) || nameKey(a.name).localeCompare(nameKey(b.name))).map(p => bareName(p.name))
    e.matches.push(m); g.set(key, e)
  }
  return [...g.values()].sort((a, b) => Number(a.matches.length < FEW) - Number(b.matches.length < FEW) || steady(b.matches) - steady(a.matches) || b.matches.length - a.matches.length)
}

// Series: maps in a row on the same day against the same team
export function series(ms: Match[]) {
  const out: Match[][] = []
  for (const m of ms) {
    const run = out[out.length - 1], last = run?.[run.length - 1]
    const a = teamKey(last?.opponent ?? null), b = teamKey(m.opponent)
    if (last && last.played_on === m.played_on && last.match_type === m.match_type && (a && b ? a === b : shared(last, m) >= 2)) run.push(m)
    else out.push([m])
  }
  return out.filter(r => r.length > 1)
}
export const seriesScore = (ms: Match[]) => [wins(ms), ms.filter(m => m.result === 'loss').length] as const
export const seriesOpponent = (ms: Match[]) => ms.find(m => m.opponent)?.opponent ?? null
/** Everyone's totals. Best is by score next to the average player in each map, for people who played at least half of them. */
export function seriesPlayers(ms: Match[]) {
  const g = new Map<string, { key: string; name: string; me: boolean; side: Player['side']; rows: Player[]; rate: number[] }>()
  for (const m of ms) {
    const avg = mean(m.players.map(p => p.score))
    for (const p of m.players) {
      const k = keyOf(p); if (!k) continue
      const e = g.get(k) ?? { key: k, name: bareName(p.name), me: p.is_me, side: p.side, rows: [], rate: [] }
      e.rows.push(p); if (p.score != null && avg) e.rate.push(p.score / avg)
      g.set(k, e)
    }
  }
  const all = [...g.values()].map(e => ({ ...e, rating: mean(e.rate), kills: e.rows.reduce((t, p) => t + (p.kills ?? 0), 0), kd: ratio(e.rows, 'kills') })).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
  return { all, top: all.find(e => e.rating && e.rate.length * 2 >= ms.length) ?? null }
}

// Goals
export type Goal = { id: string; mode: Mode; metric: string; target: number }
export type GoalMetric = { id: string; label: string; dp: number; lower?: boolean; of: (p: Player) => number | null }
export const goalMetrics = (mode: Mode): GoalMetric[] => [...bestMetrics(mode), { id: 'deaths', label: 'Deaths', dp: 0, lower: true, of: p => p.deaths }]
export const goalText = (g: Goal) => {
  const m = goalMetrics(g.mode).find(x => x.id === g.metric)
  if (!m) return ''
  const v = g.target.toFixed(m.dp)
  return `${v} ${m.id === 'kd' ? 'K/D' : m.id === 'obj_time' ? 'seconds of objective time' : m.label.toLowerCase()} or ${m.lower ? 'fewer' : m.id === 'kd' ? 'better' : 'more'}`
}
export type GoalMap = { match: Match; value: number; hit: boolean }
/** Every map that counts towards a goal, oldest first. Maps without that stat are left out. */
export function goalMaps(g: Goal, ms: Match[]): GoalMap[] {
  const metric = goalMetrics(g.mode).find(x => x.id === g.metric)
  return !metric ? [] : ms.flatMap(match => {
    const me = match.mode === g.mode ? meIn(match) : undefined, value = me ? metric.of(me) : null
    // Judged on the number people see, so 1.10 shown on screen counts as 1.10.
    return value == null ? [] : [{ match, value, hit: metric.lower ? +value.toFixed(metric.dp) <= g.target : +value.toFixed(metric.dp) >= g.target }]
  })
}
export function runNow(list: { hit: boolean }[]) { let n = 0; while (n < list.length && list[list.length - 1 - n].hit) n++; return n }

// What goes with winning
export const ENOUGH_MAPS = 20
const GROUP = 5
export type Factor = { id: string; label: string; dp: number; unit: string; at: number; above: Match[]; below: Match[]; gap: number; clear: boolean; lower: boolean }
export function factors(ms: Match[], mode: Mode): Factor[] {
  const share = (m: Match) => { const us = m.players.filter(p => p.side === 'us'), me = meIn(m), t = us.reduce((a, p) => a + (p.kills ?? 0), 0); return !me || !t || us.length < 2 || us.some(p => p.kills == null) ? null : (100 * me.kills!) / t }
  const list: { id: string; label: string; dp: number; unit: string; lower?: boolean; of: (m: Match) => number | null }[] = [
    ...goalMetrics(mode).filter(g => g.id !== 'score').map(g => ({ ...g, unit: g.id === 'obj_time' ? ' seconds' : '', of: (m: Match) => { const me = meIn(m); return me ? g.of(me) : null } })),
    { id: 'share', label: 'Share of team kills', dp: 0, unit: '%', of: share },
  ]
  const pool = decided(ms.filter(m => m.mode === mode && meIn(m)))
  return list.flatMap(f => {
    const rows = pool.flatMap(m => { const v = f.of(m); return v == null ? [] : [{ m, v: +v.toFixed(f.dp) }] })
    if (rows.length < ENOUGH_MAPS) return []
    // Split as close to half and half as repeated values allow.
    const cuts = [...new Set(rows.map(r => r.v))].sort((a, b) => a - b).slice(1)
    const off = (c: number) => Math.abs(rows.filter(r => r.v >= c).length - rows.length / 2)
    const at = cuts.sort((a, b) => off(a) - off(b))[0]
    if (at == null) return []
    const above = rows.filter(r => r.v >= at).map(r => r.m), below = rows.filter(r => r.v < at).map(r => r.m)
    if (above.length < GROUP || below.length < GROUP) return []
    const a = wins(above) / above.length, b = wins(below) / below.length, all = (wins(above) + wins(below)) / rows.length
    const spread = Math.sqrt(all * (1 - all) * (1 / above.length + 1 / below.length))
    return [{ id: f.id, label: f.label, dp: f.dp, unit: f.unit, at, above, below, gap: 100 * (a - b), clear: spread > 0 && Math.abs(a - b) / spread >= 2.2, lower: !!f.lower }]
  }).sort((x, y) => Number(y.clear) - Number(x.clear) || Math.abs(y.gap) - Math.abs(x.gap))
}

// Weeks, Monday to Sunday
export function weekOf(day: string) {
  const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
export function weeks(ms: Match[]) {
  const g = new Map<string, Match[]>()
  for (const m of ms) if (meIn(m)) { const k = weekOf(m.played_on); g.set(k, [...(g.get(k) ?? []), m]) }
  return [...g].map(([start, matches]) => ({ start, matches })).sort((a, b) => b.start.localeCompare(a.start))
}
/** Your best map: the highest score next to the average player in that lobby. */
export function bestMap(ms: Match[]) {
  let top: { match: Match; rate: number } | null = null
  for (const match of ms) {
    const me = meIn(match), avg = mean(match.players.map(p => p.score))
    if (me?.score != null && avg && (!top || me.score / avg > top.rate)) top = { match, rate: me.score / avg }
  }
  return top?.match ?? null
}
export function weekChanges(now: Match[], before: Match[], mode: Mode) {
  const mine = (ms: Match[]) => ms.filter(m => m.mode === mode).map(m => meIn(m)!)
  const a = mine(now), b = mine(before)
  const avg = (k: 'kills' | 'score' | (typeof MODES)[Mode]['columns'][number]['key']) => (ps: Player[]) => mean(ps.map(p => p[k]))
  const list = [{ label: 'Kills', dp: 1, of: avg('kills') }, { label: 'K/D', dp: 2, of: (ps: Player[]) => ratio(ps, 'kills') }, ...MODES[mode].columns.map(c => ({ label: c.label, dp: c.key === 'obj_time' ? 0 : 1, of: avg(c.key) })), { label: 'Score', dp: 0, of: avg('score') }]
  return list.flatMap(x => { const v = x.of(a), was = x.of(b); return v == null ? [] : [{ label: x.label, dp: x.dp, now: v, was }] })
}
