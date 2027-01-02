import { Mode, Match, Player, StatKey, bareName, nameKey } from './types'

/** Screens open on Hardpoint, unless there are no Hardpoint maps yet. */
export const startMode = (ms: Match[]): Mode => (ms.some(m => m.mode === 'hardpoint') ? 'hardpoint' : ms[ms.length - 1]?.mode ?? 'hardpoint')
export const meIn = (m: Match) => m.players.find(p => p.is_me)
export const byDate = (a: Match, b: Match) =>
  a.seq != null && b.seq != null ? a.seq - b.seq : a.played_on.localeCompare(b.played_on) || (a.created_at ?? '').localeCompare(b.created_at ?? '')

export const mean = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}
/** Total over total, using only maps where both numbers are known. */
export function ratio(ps: Player[], top: StatKey, bottom: StatKey = 'deaths') {
  const ok = ps.filter(p => p[top] != null && p[bottom] != null)
  if (!ok.length) return null
  const t = ok.reduce((a, p) => a + p[top]!, 0), b = ok.reduce((a, p) => a + p[bottom]!, 0)
  return t / Math.max(b, 1)
}
export const record = (ms: Match[]) => {
  const n = (r: Match['result']) => ms.filter(m => m.result === r).length
  return n('win') + '-' + n('loss') + (n('draw') ? '-' + n('draw') : '')
}
/** My share of my team's kills, as a percentage. Skips maps with a missing teammate number. */
export function killShare(ms: Match[]) {
  let mine = 0, team = 0
  for (const m of ms) {
    const us = m.players.filter(p => p.side === 'us'), me = meIn(m)
    if (!me || us.some(p => p.kills == null)) continue
    mine += me.kills!; team += us.reduce((a, p) => a + p.kills!, 0)
  }
  return team ? (100 * mine) / team : null
}
export function killsPerRound(ms: Match[]) {
  const ok = ms.filter(m => meIn(m)?.kills != null && m.score_us + m.score_them > 0)
  if (!ok.length) return null
  return ok.reduce((a, m) => a + meIn(m)!.kills!, 0) / ok.reduce((a, m) => a + m.score_us + m.score_them, 0)
}
export function byMap(ms: Match[]) {
  const g = new Map<string, Match[]>()
  for (const m of ms) if (m.map) {
    const k = m.map.trim().toLowerCase()
    g.set(k, [...(g.get(k) ?? []), m])
  }
  return [...g.values()].map(v => ({ map: v[0].map!, matches: v })).sort((a, b) => b.matches.length - a.matches.length)
}
export function lobby(ms: Match[]) {
  const g = new Map<string, { name: string; me: boolean; rows: Player[]; with: number; against: number }>()
  for (const m of ms) for (const p of m.players) {
    const k = p.is_me ? '*me' : nameKey(p.name)
    if (!k) continue
    const e = g.get(k) ?? { name: bareName(p.name), me: p.is_me, rows: [], with: 0, against: 0 }
    e.rows.push(p); p.side === 'us' ? e.with++ : e.against++
    g.set(k, e)
  }
  return [...g.values()]
}
export const fmt = (v: number | null | undefined, dp = 1) => (v == null ? '–' : v.toFixed(dp))
