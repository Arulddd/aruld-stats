import { Match, MODES, Side } from '@/lib/types'
import { keyOf } from '@/lib/profile'
import PlayerLink from './PlayerLink'

export default function Scoreboard({ match }: { match: Match }) {
  const extra = match.players.some(p => p.eliminations != null || p.deaths != null)
  const cols = [{ key: 'score' as const, label: 'Score' }, { key: 'kills' as const, label: 'Kills' }, ...MODES[match.mode].columns,
    ...(extra ? [{ key: 'eliminations' as const, label: 'Elims' }, { key: 'deaths' as const, label: 'Deaths' }] : [])]
  const team = (side: Side, title: string) => <div className={'team ' + side}><div className="scroll"><table>
    <thead><tr><th scope="col">{title}</th>{cols.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
    <tbody>{match.players.filter(p => p.side === side).map(p => <tr key={p.position} className={p.is_me ? 'me' : ''}>
      <th scope="row" title={p.name}><PlayerLink id={keyOf(p)}>{p.name || 'Unnamed'}</PlayerLink></th>{cols.map(c => <td key={c.key}>{p[c.key] ?? '–'}</td>)}</tr>)}</tbody>
  </table></div></div>
  return <div className={'board ' + match.result}>
    <div className="boardhead" data-us="Your team" data-them={match.opponent ?? 'Opponents'}>
      <span className="us" data-n={match.score_us} data-team="Your team">{match.score_us}</span>
      <p><b>{match.map ?? 'Map not set'}</b>{MODES[match.mode].label}<em className={match.result}>{match.result === 'win' ? 'Win' : match.result === 'loss' ? 'Loss' : 'Draw'}</em></p>
      <span className="them" data-n={match.score_them} data-team={match.opponent ?? 'Opponents'}>{match.score_them}</span>
    </div>
    <div className="teams">{team('us', 'Your team')}{team('them', match.opponent ?? 'Opponents')}</div>
  </div>
}
