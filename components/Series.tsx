'use client'
import { useState } from 'react'
import { Match, Mode, MODES, bareName } from '@/lib/types'
import { fmt } from '@/lib/stats'
import { series, seriesOpponent, seriesPlayers, seriesScore } from '@/lib/insights'
import { Order, place } from '@/lib/order'
import { drawSeries } from '@/lib/card'
import { shortDate } from './Form'
import PlayerLink from './PlayerLink'
import { SharePicture } from './Share'

export default function SeriesList({ matches, onOrder }: { matches: Match[]; onOrder: (slots: Record<string, number>) => Promise<void> }) {
  const all = series(matches).reverse()
  if (!all.length) return <p className="muted">Two or more maps against the same team on the same day show here as a series.</p>
  return <div className="list">{all.map(run => { const order = place(run), ms = order.maps.map(p => p.match), [us, them] = seriesScore(ms), result = us > them ? 'win' : us < them ? 'loss' : 'draw', who = seriesOpponent(ms), { all: players, top } = seriesPlayers(ms), mine = players.find(p => p.me)
    const team = (side: 'us' | 'them', title: string) => <div className={'team ' + side}><div className="scroll"><table><thead><tr>{[title, 'Maps', 'Kills', ...(players.some(p => !p.me && p.kd != null) ? ['K/D'] : [])].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{players.filter(p => p.side === side).map(p => <tr key={p.key} className={p.me ? 'me' : ''}><th scope="row"><PlayerLink id={p.key}>{p.name}</PlayerLink></th><td>{p.rows.length}</td><td>{p.kills}</td>{players.some(x => !x.me && x.kd != null) && <td>{fmt(p.kd, 2)}</td>}</tr>)}</tbody></table></div></div>
    return <details key={ms[0].id} className={result}>
      <summary><span className={'result ' + result}>{{ win: 'Win', loss: 'Loss', draw: 'Level' }[result]}</span><span className="num">{us}-{them}</span>
        <span className="what">{who ? 'Against ' + who : 'Opponent not set'}<small>{shortDate(ms[0].played_on)}, {ms[0].match_type}, {ms.length} maps</small></span>
        <span className="num">{mine?.kills ?? '–'} kills{mine?.kd != null && <small>{fmt(mine.kd, 2)} K/D</small>}</span></summary>
      {top && <p className="topman">Player of the series: <b><PlayerLink id={top.key}>{top.name}</PlayerLink></b></p>}
      <table className="plain"><thead><tr><th scope="col">Played</th><th scope="col">Score</th><th scope="col">Your kills</th></tr></thead>
        <tbody>{order.maps.map(({ match: m, n }) => <tr key={m.id}><th scope="row"><span className="mapno">Map {n}</span> <span className={'result ' + m.result}>{m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Drew'}</span> {MODES[m.mode].label}{m.map && ' on ' + m.map}</th><td>{m.score_us}-{m.score_them}</td><td>{m.players.find(p => p.is_me)?.kills ?? '–'}</td></tr>)}</tbody></table>
      <OrderCheck order={order} onOrder={onOrder} />
      <div className="teams">{team('us', 'Your team')}{team('them', who ?? 'Opponents')}</div>
      {mine && <div className="row start"><SharePicture label="Share series" file={'stat-fiend-series-' + ms[0].played_on + (who ? '-' + bareName(who).toLowerCase().replace(/[^a-z0-9]+/g, '-') : '')} draw={() => drawSeries(ms)} /></div>}
    </details> })}</div>
}

/** Two Hardpoints or two Searches look alike, so their order can be put right here. Maps a teammate added can't be changed. */
function OrderCheck({ order, onOrder }: { order: Order; onOrder: (slots: Record<string, number>) => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const pairs = order.pairs.map(mode => ({ mode, two: order.maps.filter(p => p.match.mode === mode) })).filter(p => p.two.every(x => !x.match.shared && x.match.id))
  if (!pairs.length) return null
  const unsure = pairs.filter(p => order.unsure.includes(p.mode)), many = (m: Mode) => (m === 'snd' ? 'Searches' : 'Hardpoints'), one = (m: Mode) => (m === 'snd' ? 'Search' : 'Hardpoint')
  const save = async (list: [string, number][]) => { setBusy(true); await onOrder(Object.fromEntries(list)); setBusy(false) }
  return <div className="ordering">
    {unsure.length > 0 && <p><b>Check the order.</b> The screenshots don’t show which {unsure.map(p => one(p.mode)).join(' or ')} came first.</p>}
    <div className="row start">{pairs.map(({ mode, two: [a, b] }) => <button key={mode} disabled={busy} onClick={() => save([[a.match.id!, b.n], [b.match.id!, a.n]])}>Swap the {many(mode)}</button>)}
      {unsure.length > 0 && <button className="quiet" disabled={busy} onClick={() => save(unsure.flatMap(p => p.two.map((x): [string, number] => [x.match.id!, x.n])))}>It’s right</button>}</div>
  </div>
}
