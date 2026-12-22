import { Match, Mode, MODES, MODE_KEYS, Player, STAT_KEYS, StatKey, blankPlayer, isSameName, nameKey } from './types'

type Row = { name: string } & Partial<Record<StatKey, number | null>>
export type Reading = {
  is_scoreboard: boolean; mode: Mode | 'unknown'; map: string | null
  left_score: number | null; right_score: number | null
  left_players: Row[]; right_players: Row[]
  panel: { name: string | null; eliminations: number | null; deaths: number | null; elim_d_ratio: number | null }
  unsure: string[]
  highlighted: { side: 'left' | 'right'; row: number } | null
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)
const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())
export const suggestResult = (us: number, them: number): Match['result'] => (us > them ? 'win' : us < them ? 'loss' : 'draw')

/** Turns what was read into a match with my team on the "us" side, plus anything worth double-checking. */
export function toMatch(r: Reading, playedOn: string, myName: string): { match: Match; warnings: string[] } {
  const warnings: string[] = []
  const mode = MODE_KEYS.includes(r.mode as Mode) ? (r.mode as Mode) : 'hardpoint'
  if (r.mode !== mode) warnings.push('The mode wasn’t readable. Check it’s right.')
  const left = r.left_players ?? [], right = r.right_players ?? []
  const isMe = (p: { name: string }) => isSameName(p.name, myName)
  const named = [...left, ...right].some(isMe)
  // Name not readable? The game highlights the row of whoever took the screenshot, so suggest that one.
  const mineOnRight = named ? !left.some(isMe) : r.highlighted?.side === 'right'
  const build = (rows: Row[], side: 'us' | 'them'): Player[] => rows.map((p, i) => {
    const out = blankPlayer(side, i + 1)
    out.name = String(p.name ?? '').trim()
    for (const k of STAT_KEYS) out[k] = num(p[k])
    return out
  })
  const players = [...build(mineOnRight ? right : left, 'us'), ...build(mineOnRight ? left : right, 'them')]
  const me = players.find(isMe) ?? (r.highlighted ? players.filter(p => p.side === 'us')[r.highlighted.row] : undefined)
  if (me) me.is_me = true
  if (me && !named) warnings.push(`“${myName}” wasn’t found, so the highlighted player is marked as you. If a teammate took this screenshot, pick your own row with the “Me” button.`)
  if (!me) warnings.push('Your name wasn’t found. Pick your row with the “Me” button.')

  if (r.panel?.name) {
    const owner = players.find(p => nameKey(p.name) === nameKey(r.panel.name!))
    const e = num(r.panel.eliminations), d = num(r.panel.deaths)
    if (owner) { owner.eliminations = e; owner.deaths = d }
    if (e !== null && d && r.panel.elim_d_ratio != null && Math.abs(e / d - r.panel.elim_d_ratio) > 0.011)
      warnings.push('Eliminations and deaths don’t match the ratio on screen. Check both.')
  }
  if (r.unsure?.length) warnings.push('Check these names: ' + r.unsure.join(', ') + '. Once you’ve fixed a name, close misreads of it are corrected next time.')
  if (me && me.deaths === null) warnings.push('Your deaths aren’t on this screenshot. Add them if you know them, or leave them blank.')
  if (!r.map) warnings.push('The map isn’t on this screenshot. Add it if you know it.')
  if (players.filter(p => p.side === 'us').length !== 4 || players.filter(p => p.side === 'them').length !== 4)
    warnings.push('Expected four players a side. Check nobody is missing.')
  const visible: StatKey[] = ['score', 'kills', ...MODES[mode].columns.map(c => c.key)]
  if (players.some(p => visible.some(k => p[k] === null))) warnings.push('Some numbers couldn’t be read. They’re blank below.')

  const l = num(r.left_score), rt = num(r.right_score)
  if (l === null || rt === null) warnings.push('The team scores weren’t fully readable. Check them.')
  const us = (mineOnRight ? rt : l) ?? 0, them = (mineOnRight ? l : rt) ?? 0
  return {
    warnings,
    match: {
      played_on: playedOn, mode, map: r.map ? titleCase(r.map.trim()) : null, match_type: 'league', opponent: null,
      score_us: us, score_them: them, result: suggestResult(us, them), notes: null, players,
    },
  }
}
