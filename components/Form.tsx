'use client'
import { CSSProperties, useState } from 'react'
import { Match, Mode, MODES, Player, StatKey } from '@/lib/types'
import { byMap, fmt, killShare, killsPerRound, mean, meIn, ratio, record } from '@/lib/stats'
import Filters, { TypeFilter } from './Filters'
import Scoreboard from './Scoreboard'
import ShareButton from './Share'
import Trend from './Trend'

export const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

type Metric = { id: string; label: string; dp: number; one: (p: Player) => number | null; all: (ps: Player[]) => number | null }
const plain = (k: StatKey, label: string): Metric => ({ id: k, label, dp: 0, one: p => p[k], all: ps => mean(ps.map(p => p[k])) })
const over = (k: StatKey, id: string, label: string): Metric => ({ id, label, dp: 2, one: p => ratio([p], k), all: ps => ratio(ps, k) })

// Whole kills and deaths only: nobody gets 0.2 of a kill.
const avgDp = (m: Metric) => (['kills', 'deaths', 'score'].includes(m.id) ? 0 : Math.max(m.dp, 1))

export default function Form({ matches }: { matches: Match[] }) {
  const [mode, setMode] = useState<Mode>(matches[matches.length - 1].mode)
  const [type, setType] = useState<TypeFilter>('all')
  const [metricId, setMetric] = useState('kills')
  const ms = matches.filter(m => m.mode === mode && (type === 'all' || m.match_type === type) && meIn(m))
  const mine = ms.map(m => meIn(m)!)
  const metrics = [plain('kills', 'Kills'), over('kills', 'kd', 'K/D'), over('eliminations', 'ed', 'Elim/D'), plain('deaths', 'Deaths'),
    ...MODES[mode].columns.map(c => plain(c.key, c.label)), plain('score', 'Score')]
  const metric = metrics.find(m => m.id === metricId) ?? metrics[0]
  const enough = ms.length >= 6, recent = mine.slice(-5)
  const points = ms.flatMap(m => {
    const v = metric.one(meIn(m)!)
    return v == null ? [] : [{ value: v, day: shortDate(m.played_on), label: shortDate(m.played_on) + (m.map ? ' on ' + m.map : ''), result: m.result }]
  })
  const known = mine.filter(p => p.deaths != null).length

  const topKills = Math.max(1, ...byMap(ms).map(g => mean(g.matches.map(m => meIn(m)!.kills)) ?? 0))
  const last5 = ms.slice(-5)
  const tiles = [
    ...metrics.map(m => ({ label: m.label, dp: avgDp(m), all: m.all(mine), last: m.all(recent), unit: '', lead: m.id === 'kills' || m.id === 'kd', lowIsGood: m.id === 'deaths' })),
    ...(mode === 'snd' ? [{ label: 'Kills per round', dp: 2, all: killsPerRound(ms), last: killsPerRound(last5), unit: '', lead: false, lowIsGood: false }] : []),
    { label: 'Share of team kills', dp: 0, all: killShare(ms), last: killShare(last5), unit: '%', lead: false, lowIsGood: false },
  ]

  return <>
    <h1 className="sr">Form</h1>
    <Filters mode={mode} setMode={setMode} type={type} setType={setType} />
    {!ms.length ? <p className="muted">No {MODES[mode].label} maps here yet.</p> : <>
      <section className="hero"><div className="row"><h2>Latest map, {shortDate(ms[ms.length - 1].played_on)}</h2><ShareButton match={ms[ms.length - 1]} matches={matches} /></div><Scoreboard match={ms[ms.length - 1]} /></section>
      <section>
        <div className="row"><h2>Averages per map</h2>
          <div className="streak"><span>Last {Math.min(10, ms.length)}, record {record(ms)} overall</span>
            {ms.slice(-10).map((m, i) => <i key={i} className={m.result} title={`${shortDate(m.played_on)}: ${m.result}`}>{m.result[0].toUpperCase()}</i>)}</div></div>
        <dl className="tiles">{tiles.map(t => {
          const up = t.last != null && t.all != null ? t.last - t.all : 0, shown = fmt(Math.abs(up), t.dp), flat = Number(shown) === 0
          return <div key={t.label} className={t.lead ? 'tile lead' : 'tile'}><dt>{t.label}</dt><dd>{fmt(t.all, t.dp)}{t.all != null && t.unit}</dd>
            {enough && t.last != null && <dd className={'delta ' + (flat ? '' : up > 0 !== !!t.lowIsGood ? 'good' : 'bad')}>{flat ? 'Level' : `${up > 0 ? '▲' : '▼'} ${shown}${t.unit}`} over last five</dd>}</div>
        })}</dl>
        {known < ms.length && <p className="muted">Ratios and deaths use the {known} {known === 1 ? 'map' : 'maps'} where your deaths are known.</p>}
      </section>
      <section>
        <div className="row"><h2>Trend</h2><label className="inline">Stat
          <select value={metric.id} onChange={e => setMetric(e.target.value)}>{metrics.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label></div>
        <Trend key={mode + type + metric.id} points={points} dp={metric.dp} avgDp={avgDp(metric)} name={metric.label} />
      </section>
      <section>
        <h2>By map</h2>
        {!byMap(ms).length ? <p className="muted">Add a map name to a match to see this.</p> :
        <div className="scroll"><table className="plain">
          <thead><tr>{['Map', 'Played', 'Record', 'Kills', 'K/D', 'Elim/D'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{byMap(ms).map(g => { const ps = g.matches.map(m => meIn(m)!); return <tr key={g.map}><th scope="row">{g.map}</th><td>{ps.length}</td><td>{record(g.matches)}</td>
            <td className="bar" style={{ '--w': (100 * (mean(ps.map(p => p.kills)) ?? 0)) / topKills + '%' } as CSSProperties}>{fmt(mean(ps.map(p => p.kills)), 0)}</td><td>{fmt(ratio(ps, 'kills'), 2)}</td><td>{fmt(ratio(ps, 'eliminations'), 2)}</td></tr> })}</tbody>
        </table></div>}
      </section>
    </>}
  </>
}
