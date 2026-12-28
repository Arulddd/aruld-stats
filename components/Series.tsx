'use client'
import { Match, MODES, bareName } from '@/lib/types'
import { fmt } from '@/lib/stats'
import { series, seriesOpponent, seriesPlayers, seriesScore } from '@/lib/insights'
import { drawSeries } from '@/lib/card'
import { shortDate } from './Form'
import PlayerLink from './PlayerLink'
import { SharePicture } from './Share'

export default function SeriesList({ matches }: { matches: Match[] }) {
  const all = series(matches).reverse()
  if (!all.length) return <p className="muted">Two or more maps against the same team on the same day show here as a series.</p>
  return <div className="list">{all.map(ms => { const [us, them] = seriesScore(ms), result = us > them ? 'win' : us < them ? 'loss' : 'draw', who = seriesOpponent(ms), { all: players, top } = seriesPlayers(ms), mine = players.find(p => p.me)
    const team = (side: 'us' | 'them', title: string) => <div className={'team ' + side}><div className="scroll"><table><thead><tr>{[title, 'Maps', 'Kills', ...(players.some(p => !p.me && p.kd != null) ? ['K/D'] : [])].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{players.filter(p => p.side === side).map(p => <tr key={p.key} className={p.me ? 'me' : ''}><th scope="row"><PlayerLink id={p.key}>{p.name}</PlayerLink></th><td>{p.rows.length}</td><td>{p.kills}</td>{players.some(x => !x.me && x.kd != null) && <td>{fmt(p.kd, 2)}</td>}</tr>)}</tbody></table></div></div>
    return <details key={ms[0].id} className={result}>
      <summary><span className={'result ' + result}>{{ win: 'Win', loss: 'Loss', draw: 'Level' }[result]}</span><span className="num">{us}-{them}</span>
        <span className="what">{who ? 'Against ' + who : 'Opponent not set'}<small>{shortDate(ms[0].played_on)}, {ms[0].match_type}, {ms.length} maps</small></span>
        <span className="num">{mine?.kills ?? '–'} kills{mine?.kd != null && <small>{fmt(mine.kd, 2)} K/D</small>}</span></summary>
      {top && <p className="topman">Player of the series: <b><PlayerLink id={top.key}>{top.name}</PlayerLink></b></p>}
      <table className="plain"><thead><tr><th scope="col">Map</th><th scope="col">Score</th><th scope="col">Your kills</th></tr></thead>
        <tbody>{ms.map(m => <tr key={m.id}><th scope="row"><span className={'result ' + m.result}>{m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Drew'}</span> {MODES[m.mode].label}{m.map && ' on ' + m.map}</th><td>{m.score_us}-{m.score_them}</td><td>{m.players.find(p => p.is_me)?.kills ?? '–'}</td></tr>)}</tbody></table>
      <div className="teams">{team('us', 'Your team')}{team('them', who ?? 'Opponents')}</div>
      {mine && <div className="row start"><SharePicture label="Share series" file={'stat-fiend-series-' + ms[0].played_on + (who ? '-' + bareName(who).toLowerCase().replace(/[^a-z0-9]+/g, '-') : '')} draw={() => drawSeries(ms)} /></div>}
    </details> })}</div>
}
