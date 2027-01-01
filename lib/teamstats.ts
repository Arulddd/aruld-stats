import { Match, Mode, MODES, Player, StatKey, bareName, nameKey } from './types'
import { byMap, mean, ratio } from './stats'

const us = (m: Match) => m.players.filter(p => p.side === 'us'), them = (m: Match) => m.players.filter(p => p.side === 'them')
const sum = (ps: Player[], k: StatKey) => (ps.length && ps.every(p => p[k] != null) ? ps.reduce((t, p) => t + p[k]!, 0) : null)
/** Every kill they get is one of our deaths, so this is known even when nobody's own deaths are. Falling off the map isn't counted. */
export const teamKills = (m: Match) => sum(us(m), 'kills')
export const teamDeaths = (m: Match) => sum(them(m), 'kills')
/** Total over total, for maps where both are known. */
export function teamKd(ms: Match[]) {
  const ok = ms.filter(m => teamKills(m) != null && teamDeaths(m))
  return ok.length ? ok.reduce((t, m) => t + teamKills(m)!, 0) / ok.reduce((t, m) => t + teamDeaths(m)!, 0) : null
}
export type TeamPlayer = { key: string; name: string; me: boolean; rows: Player[]; maps: Match[] }
/** The people in the team, then whoever else has played the most, up to four. */
export function teamPlayers(ms: Match[], names: string[] = []): TeamPlayer[] {
  const g = new Map<string, TeamPlayer>()
  for (const m of ms) for (const p of us(m)) {
    const key = nameKey(p.name); if (!key) continue
    const e = g.get(key) ?? { key, name: '', me: false, rows: [], maps: [] }
    e.name = bareName(p.name); e.me ||= p.is_me; e.rows.push(p); e.maps.push(m); g.set(key, e)
  }
  const list = [...g.values()].sort((a, b) => b.rows.length - a.rows.length), want = new Set(names.map(nameKey))
  const linked = want.size > 1 ? list.filter(p => want.has(p.key)) : []
  return [...linked, ...list.filter(p => !linked.includes(p)).slice(0, Math.max(0, 4 - linked.length))]
}
/** Their part of the team's kills, as a percentage. */
export function shareOf(p: TeamPlayer) {
  let own = 0, all = 0
  p.maps.forEach((m, i) => { const t = teamKills(m); if (t != null) { own += p.rows[i].kills!; all += t } })
  return all ? (100 * own) / all : null
}
export type Swing = { label: string; dp: number; won: number; lost: number; lower?: boolean; player?: boolean }
export const SPLIT = 3
/** Averages in the maps you win next to the maps you lose. */
export function swings(ms: Match[], mode: Mode, players: TeamPlayer[]): Swing[] {
  const won = ms.filter(m => m.result === 'win'), lost = ms.filter(m => m.result === 'loss')
  const row = (label: string, dp: number, of: (m: Match) => number | null, extra: Partial<Swing> = {}): Swing[] => {
    const a = won.map(of).filter(v => v != null), b = lost.map(of).filter(v => v != null)
    return a.length < SPLIT || b.length < SPLIT ? [] : [{ label, dp, won: mean(a)!, lost: mean(b)!, ...extra }]
  }
  return [...row('Team kills', 0, teamKills), ...row('Team deaths', 0, teamDeaths, { lower: true }), ...MODES[mode].columns.map(c => row('Team ' + c.label.toLowerCase(), c.key === 'obj_time' ? 0 : 1, m => sum(us(m), c.key))).flat(),
    ...players.flatMap(p => row(`${p.name}’s kills`, mode === 'snd' ? 1 : 0, m => us(m).find(x => nameKey(x.name) === p.key)?.kills ?? null, { player: true }))]
}
/** Who does best on each map: the most kills, and the most of that mode's objective. Only people with enough maps there count. */
export function mapLeaders(ms: Match[], mode: Mode, players: TeamPlayer[]) {
  const obj = MODES[mode].columns[0]
  return byMap(ms).map(({ map, matches }) => {
    const best = (k: StatKey) => players.flatMap(p => { const v = matches.flatMap(m => us(m).filter(x => nameKey(x.name) === p.key && x[k] != null).map(x => x[k]!)); return v.length >= Math.min(2, matches.length) ? [{ name: p.name, value: mean(v)! }] : [] }).sort((a, b) => b.value - a.value)[0] ?? null
    return { map, matches, kd: teamKd(matches), kills: best('kills'), objective: best(obj.key) }
  }).sort((a, b) => b.matches.length - a.matches.length)
}
export const playerKd = (p: TeamPlayer) => ratio(p.rows, 'kills')
