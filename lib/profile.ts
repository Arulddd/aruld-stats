import { Match, Mode, MODES, Player, StatKey, bareName, nameKey } from './types'
import { byDate, meIn } from './stats'

/** The app's own user is "*me", whatever their name was on the day. Everyone else goes by name, ignoring clan tags. */
export const ME = '*me'
export const keyOf = (p: Player) => (p.is_me ? ME : nameKey(p.name))
type Result = Match['result']
const flip = { win: 'loss', loss: 'win', draw: 'draw' } as const
/** One map a player was in. The result is theirs, not ours: beating them is a loss on their profile. */
export type Outing = { match: Match; p: Player; result: Result }

export const outings = (ms: Match[], key: string): Outing[] => [...ms].sort(byDate).flatMap(match => {
  const p = match.players.find(x => keyOf(x) === key)
  return p ? [{ match, p, result: p.side === 'us' ? match.result : flip[match.result] }] : []
})
export const recordOf = (os: Outing[]) => {
  const n = (r: Result) => os.filter(o => o.result === r).length
  return n('win') + '-' + n('loss') + (n('draw') ? '-' + n('draw') : '')
}
export const winRate = (os: Outing[]) => {
  const n = os.filter(o => o.result !== 'draw').length
  return n ? (100 * os.filter(o => o.result === 'win').length) / n : null
}
/** The run they're on right now: { result: 'win', length: 3 }. */
export function streakNow(os: Outing[]) {
  const last = os[os.length - 1]?.result
  let length = 0
  for (let i = os.length - 1; i >= 0 && os[i].result === last; i--) length++
  return { result: last, length }
}
/** How often they had their team's highest score, over maps where the whole team's score is known. */
export function topOfTeam(os: Outing[]) {
  const ok = os.filter(o => { const t = o.match.players.filter(p => p.side === o.p.side); return t.length > 1 && t.every(p => p.score != null) })
  const top = ok.filter(o => o.match.players.every(p => p.side !== o.p.side || p.score! <= o.p.score!)).length
  return ok.length ? { top, of: ok.length } : null
}
/** Their numbers against the average player in the same lobbies: 20 means 20% above. */
export function againstLobby(os: Outing[], mode: Mode) {
  const stats: { key: StatKey; label: string }[] = [{ key: 'kills', label: 'Kills' }, { key: 'score', label: 'Score' }, ...MODES[mode].columns]
  return stats.flatMap(({ key, label }) => {
    let own = 0, lobby = 0
    for (const { match, p } of os) {
      const all = match.players.map(x => x[key]).filter((v): v is number => v != null)
      if (match.mode !== mode || p[key] == null || all.length < 2) continue
      own += p[key]!; lobby += all.reduce((a, b) => a + b, 0) / all.length
    }
    return lobby ? [{ label, diff: 100 * (own / lobby - 1) }] : []
  })
}
/** Who they play with or against. Each record belongs to the player on that row, so opponents who beat us show as winning. */
export function company(ms: Match[], key: string, side: 'with' | 'against') {
  const g = new Map<string, { key: string; name: string; os: Outing[] }>()
  for (const o of outings(ms, key)) for (const p of o.match.players) {
    const k = keyOf(p)
    if (!k || k === key || (p.side === o.p.side) !== (side === 'with')) continue
    const e = g.get(k) ?? { key: k, name: bareName(p.name), os: [] }
    e.os.push({ match: o.match, p, result: side === 'with' ? o.result : flip[o.result] }); g.set(k, e)
  }
  return [...g.values()].sort((a, b) => b.os.length - a.os.length)
}
export const myTeamIn = (o: Outing) => o.p.side === (meIn(o.match)?.side ?? 'us')
