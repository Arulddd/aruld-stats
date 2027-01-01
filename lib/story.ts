import { Match, MODES, bareName } from './types'
import { meIn, ratio } from './stats'
import { newBests } from './bests'

const top = (m: Match, side: 'us' | 'them', skip = false) => m.players.filter(p => p.side === side && p.kills != null && !(skip && p.is_me)).sort((a, b) => b.kills! - a.kills!)[0]
const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`

/** The latest map written up as a front page, for the Newspaper style. `all` is every match, oldest first. */
export function story(m: Match, all: Match[]) {
  const me = meIn(m), name = (me && bareName(me.name)) || 'You', k = me?.kills ?? null, them = m.opponent ?? 'the opposition'
  const where = m.map ? `on ${m.map}` : `in ${MODES[m.mode].label}`, score = `${m.score_us}–${m.score_them}`
  const gap = Math.abs(m.score_us - m.score_them), close = gap <= (m.mode === 'hardpoint' ? 15 : 1), huge = gap >= (m.mode === 'hardpoint' ? 90 : 4)
  const topped = k != null && k > 0 && m.players.every(p => p.is_me || (p.kills ?? 0) < k)
  const best = newBests(m, all.filter(x => x.id !== m.id)).find(b => b.id === 'kills')

  const headline = m.result === 'draw' ? `Nothing in it ${where}`
    : m.result === 'win' ? (k != null && (topped || best) ? `${name} drops ${k} ${where}` : close ? `Nerves hold ${where}` : huge ? `One-way traffic ${where}` : `Job done ${where}`)
    : k != null && (topped || best) ? `${name}’s ${k} not enough` : close ? `So close ${where}` : huge ? `A day to forget ${where}` : `Beaten ${where}`

  const five = all.filter(x => x.mode === m.mode && meIn(x)).slice(-5), won = five.filter(x => x.result === 'win').length
  const result = m.result === 'draw' ? `It finishes ${score} against ${them}` : m.result === 'win' ? `Your team beat ${them} ${score}` : `Your team go down ${score} to ${them}`
  const standfirst = result + (best ? `, ${m.result === 'loss' ? 'despite' : 'with'} a new personal best of ${best.value} kills` : '') + (five.length === 5 ? `. That’s ${many(won, 'win')} from the last five` : '') + '.'

  const body: string[] = []
  if (me) {
    const bits = [me.score != null && `${me.score} points`, k != null && many(k, 'kill'), me.obj_time != null && `${many(me.obj_time, 'second')} of objective time`].filter(Boolean) as string[]
    const kd = ratio([me], 'kills'), before = ratio(five.filter(x => x.id !== m.id).map(x => meIn(x)!), 'kills')
    if (bits.length) body.push(`${name} finished with ${bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0]}.` + (kd != null ? ` That’s a K/D of ${kd.toFixed(2)}${before != null && five.length > 1 && Math.abs(kd - before) >= 0.05 ? `, ${kd > before ? 'up on' : 'down on'} ${before.toFixed(2)} across the maps before it` : ''}.` : ''))
  }
  const mate = top(m, 'us', true), foe = top(m, 'them')
  const lines = [mate?.name && `${bareName(mate.name)} added ${many(mate.kills!, 'kill')} for your team.`, foe?.name && `${bareName(foe.name)} led the way for ${them} with ${foe.kills}.`].filter(Boolean)
  if (lines.length) body.push(lines.join(' '))
  return { headline, standfirst, body }
}
