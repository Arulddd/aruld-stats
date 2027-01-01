'use client'
import { CSSProperties, useState } from 'react'
import { Match, Mode, MODES, Player, StatKey } from '@/lib/types'
import { byMap, fmt, killShare, killsPerRound, mean, meIn, ratio, record, startMode } from '@/lib/stats'
import { Goal, goalMaps, goalMetrics, goalText } from '@/lib/insights'
import Filters, { TypeFilter } from './Filters'
import Scoreboard from './Scoreboard'
import ShareButton from './Share'
import Trend from './Trend'
import { HighScores, Results, Story, TopPlayer } from './Extras'

export const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

type Metric = { id: string; label: string; dp: number; one: (p: Player) => number | null; all: (ps: Player[]) => number | null }
const plain = (k: StatKey, label: string): Metric => ({ id: k, label, dp: 0, one: p => p[k], all: ps => mean(ps.map(p => p[k])) })
const over = (k: StatKey, id: string, label: string): Metric => ({ id, label, dp: 2, one: p => ratio([p], k), all: ps => ratio(ps, k) })

// Whole numbers where a decimal is silly: nobody gets 0.2 of a kill.
const avgDp = (m: Metric) => (['kills', 'deaths', 'score', 'obj_time'].includes(m.id) ? 0 : Math.max(m.dp, 1))

export default function Form({ matches, goals, onGoals }: { matches: Match[]; goals: Goal[]; onGoals: () => void }) {
  const [mode, setMode] = useState<Mode>(() => startMode(matches))
  const [type, setType] = useState<TypeFilter>('all')
  const [metricId, setMetric] = useState('kills')
  const ms = matches.filter(m => m.mode === mode && (type === 'all' || m.match_type === type) && meIn(m))
  const mine = ms.map(m => meIn(m)!)
  const metrics = [plain('kills', 'Kills'), over('kills', 'kd', 'K/D'), over('eliminations', 'ed', 'Elim/D'), plain('deaths', 'Deaths'),
    ...MODES[mode].columns.map(c => plain(c.key, c.label)), plain('score', 'Score')]
  const metric = metrics.find(m => m.id === metricId) ?? metrics[0]
  const recent = mine.slice(-5)
  const points = ms.flatMap(m => {
    const v = metric.one(meIn(m)!)
    return v == null ? [] : [{ value: v, day: shortDate(m.played_on), label: shortDate(m.played_on) + (m.map ? ' on ' + m.map : ''), result: m.result }]
  })
  const known = recent.filter(p => p.deaths != null).length

  const topKills = Math.max(1, ...byMap(ms).map(g => mean(g.matches.map(m => meIn(m)!.kills)) ?? 0))
  const last5 = ms.slice(-5)
  const tiles = [
    ...metrics.map(m => ({ label: m.label, dp: avgDp(m), value: m.all(recent), unit: '', lead: m.id === 'kills' || m.id === 'kd' })),
    ...(mode === 'snd' ? [{ label: 'Kills per round', dp: 2, value: killsPerRound(last5), unit: '', lead: false }] : []),
    { label: 'Share of team kills', dp: 0, value: killShare(last5), unit: '%', lead: false },
  ]

  const latest = goals.filter(g => g.mode === mode).flatMap(g => { const x = goalMaps(g, ms.slice(-1))[0]; return x ? [{ g, x }] : [] })

  return <>
    <h1 className="sr">Form</h1>
    <Filters mode={mode} setMode={setMode} type={type} setType={setType} />
    {!ms.length ? <p className="muted">No {MODES[mode].label} maps here yet.</p> : <div className="dash">
      <section className="hero"><div className="row"><h2>Latest map, {shortDate(ms[ms.length - 1].played_on)}</h2><ShareButton match={ms[ms.length - 1]} matches={matches} /></div>
        <Story match={ms[ms.length - 1]} all={matches} /><Scoreboard match={ms[ms.length - 1]} /><TopPlayer match={ms[ms.length - 1]} /><HighScores match={ms[ms.length - 1]} /></section>
      <div className="side"><section>
        <div className="row"><h2>{ms.length < 5 ? 'Your averages so far' : 'Your last five'}</h2>
          <div className="streak"><span>Record {record(last5)}</span>
            {last5.map((m, i) => <i key={i} className={m.result} title={`${shortDate(m.played_on)}: ${m.result}`}>{m.result[0].toUpperCase()}</i>)}</div></div>
        <dl className="tiles">{tiles.map(t => <div key={t.label} className={t.lead ? 'tile lead' : 'tile'}><dt>{t.label}</dt><dd>{fmt(t.value, t.dp)}{t.value != null && t.unit}</dd></div>)}</dl>
        {known < last5.length && <p className="muted">{known ? `Ratios and deaths use the ${known} ${known === 1 ? 'map' : 'maps'} where your deaths are known.` : 'Add your deaths to these maps to see ratios.'}</p>}
      </section>
      <section className="latestgoals"><div className="row"><h2>Your goals</h2><button className="quiet" onClick={onGoals}>{latest.length ? 'All goals' : 'Set a goal'}</button></div>
        {!latest.length ? <p className="muted">Goals you set for {MODES[mode].label} show here, with how you did on your latest map.</p>
          : <ul>{latest.map(({ g, x }) => <li key={g.id} className={x.hit ? 'hit' : ''}><b>{x.hit ? 'Hit' : 'Missed'}</b><span>{goalText(g)}<small>You got {fmt(x.value, goalMetrics(mode).find(m => m.id === g.metric)?.dp ?? 0)}</small></span></li>)}</ul>}
      </section></div>
      <section className="trendbox">
        <div className="row"><h2>Trend</h2><label className="inline">Stat
          <select value={metric.id} onChange={e => setMetric(e.target.value)}>{metrics.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label></div>
        <Trend key={mode + type + metric.id} points={points} dp={metric.dp} avgDp={avgDp(metric)} name={metric.label} />
      </section>
      <section className="bymap">
        <h2>By map</h2>
        {!byMap(ms).length ? <p className="muted">Add a map name to a match to see this.</p> :
        <div className="scroll"><table className="plain">
          <thead><tr>{['Map', 'Played', 'Record', 'Kills', 'K/D', 'Elim/D'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{byMap(ms).map(g => { const ps = g.matches.map(m => meIn(m)!); return <tr key={g.map}><th scope="row">{g.map}</th><td>{ps.length}</td><td>{record(g.matches)}</td>
            <td className="bar" style={{ '--w': (100 * (mean(ps.map(p => p.kills)) ?? 0)) / topKills + '%' } as CSSProperties}>{fmt(mean(ps.map(p => p.kills)), 0)}</td><td>{fmt(ratio(ps, 'kills'), 2)}</td><td>{fmt(ratio(ps, 'eliminations'), 2)}</td></tr> })}</tbody>
        </table></div>}
      </section>
      <Results matches={last5} />
    </div>}
  </>
}
