import { Match, MODES, bareName } from '@/lib/types'
import { keyOf } from '@/lib/profile'
import { ratio } from '@/lib/stats'
import { story } from '@/lib/story'
import PlayerLink from './PlayerLink'

/* Parts of the Form screen that only some styles show. app/more-styles.css switches them on. */
const WORD = { win: 'Win', loss: 'Loss', draw: 'Draw' }

/** Newspaper: the latest map as a front page. */
export function Story({ match, all }: { match: Match; all: Match[] }) {
  const s = story(match, all)
  return <div className="story"><h3>{s.headline}</h3><p className="standfirst">{s.standfirst}</p><div className="report">{s.body.map(p => <p key={p}>{p}</p>)}</div></div>
}
/** Broadcast: whoever scored the most. */
export function TopPlayer({ match }: { match: Match }) {
  const p = match.players.filter(p => p.score != null).sort((a, b) => b.score! - a.score!)[0]
  if (!p) return null
  const kd = ratio([p], 'kills')
  return <div className="topplayer"><span>Top of the lobby</span><strong>{bareName(p.name) || 'Unnamed'}</strong>
    <dl>{p.kills != null && <div><dd>{p.kills}</dd><dt>kills</dt></div>}<div><dd>{kd != null ? kd.toFixed(2) : p.score}</dd><dt>{kd != null ? 'K/D' : 'score'}</dt></div></dl></div>
}
/** Broadcast: your last five results along the bottom. */
export function Results({ matches }: { matches: Match[] }) {
  return <div className="results"><b>Results</b><ul>{matches.map(m => <li key={m.id}><i className={m.result}>{WORD[m.result]}</i>{m.map ?? MODES[m.mode].label} <b>{m.score_us}–{m.score_them}</b></li>)}</ul></div>
}
/** Retro arcade: the whole lobby as a high score table. */
export function HighScores({ match }: { match: Match }) {
  const cols = [{ key: 'kills' as const, label: 'Kills' }, ...MODES[match.mode].columns, ...(match.players.some(p => p.eliminations != null || p.deaths != null) ? [{ key: 'eliminations' as const, label: 'Elims' }, { key: 'deaths' as const, label: 'Deaths' }] : [])]
  const ps = [...match.players].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
  return <div className="highscores"><h3>High scores</h3><div className="scroll"><table>
    <thead><tr><th scope="col">Rank</th><th scope="col">Name</th><th scope="col">Side</th><th scope="col">Score</th>{cols.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
    <tbody>{ps.map((p, i) => <tr key={p.side + p.position} className={p.is_me ? 'me' : ''}><td>{i + 1}{['st', 'nd', 'rd'][i] ?? 'th'}</td><th scope="row"><PlayerLink id={keyOf(p)}>{p.name || 'Unnamed'}</PlayerLink></th><td>{p.is_me ? 'You' : p.side === 'us' ? 'Your team' : match.opponent ?? 'Opponents'}</td><td>{p.score ?? '–'}</td>{cols.map(c => <td key={c.key}>{p[c.key] ?? '–'}</td>)}</tr>)}</tbody>
  </table></div></div>
}
