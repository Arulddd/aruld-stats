import { Match, Mode, MODES, Player } from './types'
import { meIn, ratio } from './stats'

export type BestMetric = { id: string; label: string; dp: number; of: (p: Player) => number | null }
export const bestMetrics = (mode: Mode): BestMetric[] => [
  { id: 'kills', label: 'Kills', dp: 0, of: p => p.kills },
  { id: 'kd', label: 'K/D', dp: 2, of: p => ratio([p], 'kills') },
  { id: 'eliminations', label: 'Eliminations', dp: 0, of: p => p.eliminations },
  ...MODES[mode].columns.map(c => ({ id: c.key as string, label: c.label, dp: 0, of: (p: Player) => p[c.key] })),
  { id: 'score', label: 'Score', dp: 0, of: p => p.score },
]
export type Best = BestMetric & { value: number; match: Match }

/** Best single map for each stat. If two are level, the first one keeps it. */
export function bests(ms: Match[], mode: Mode): Best[] {
  return bestMetrics(mode).flatMap(metric => {
    let top: Best | null = null
    for (const match of ms) {
      const me = match.mode === mode ? meIn(match) : undefined, value = me ? metric.of(me) : null
      if (value && (!top || value > top.value)) top = { ...metric, value, match }
    }
    return top ? [top] : []
  })
}

/** The first few maps in a mode would all be records, so they don't count as beating one. */
const ENOUGH = 3
export type NewBest = { id: string; label: string; dp: number; value: number; before: number }
export function newBests(match: Match, others: Match[]): NewBest[] {
  const me = meIn(match), earlier = others.filter(m => m.id !== match.id && m.mode === match.mode && meIn(m))
  if (!me || earlier.length < ENOUGH) return []
  return bests(earlier, match.mode).flatMap(b => {
    const value = b.of(me)
    return value != null && value > b.value ? [{ id: b.id, label: b.label, dp: b.dp, value, before: b.value }] : []
  })
}
/** Which of this match's stats are still personal bests. */
export function bestsHeld(match: Match, all: Match[]): Set<string> {
  if (all.filter(m => m.mode === match.mode && meIn(m)).length <= ENOUGH) return new Set()
  return new Set(bests(all, match.mode).filter(b => b.match.id === match.id).map(b => b.id))
}

export function longestStreak(ms: Match[]) {
  let run: Match[] = [], best: Match[] = []
  for (const m of ms) {
    run = m.result === 'win' ? [...run, m] : []
    if (run.length > best.length) best = run
  }
  return best
}
