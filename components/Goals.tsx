'use client'
import { FormEvent, useState } from 'react'
import { Match, Mode, MODES, MODE_KEYS } from '@/lib/types'
import { fmt, meIn, mean, ratio, record, startMode } from '@/lib/stats'
import { ENOUGH_MAPS, Factor, Goal, factors, goalMaps, goalMetrics, goalText, runNow } from '@/lib/insights'
import { shortDate } from './Form'
import type { ExtrasApi } from './useExtras'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
export default function Goals({ matches, extras }: { matches: Match[]; extras: ExtrasApi }) {
  const [mode, setMode] = useState<Mode>(() => startMode(matches)), [metric, setMetric] = useState('kd'), [error, setError] = useState('')
  const metrics = goalMetrics(mode), chosen = metrics.find(m => m.id === metric) ?? metrics[0]
  const recent = matches.filter(m => m.mode === mode).flatMap(m => meIn(m) ?? []).slice(-5), now = chosen.id === 'kd' ? ratio(recent, 'kills') : mean(recent.map(chosen.of))
  const put = (g: Omit<Goal, 'id'>) => extras.saveGoals([...extras.goals.filter(x => x.mode !== g.mode || x.metric !== g.metric), { ...g, id: '' }])
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, target = +Number(String(new FormData(form).get('target')).replace(',', '.')).toFixed(chosen.dp)
    if (!(target > 0)) return setError('Enter a target above zero.')
    setError('')
    if (await put({ mode, metric: chosen.id, target })) form.reset()
  }
  const played = matches.filter(m => m.mode === mode && m.result !== 'draw' && meIn(m)), found = factors(matches, mode)
  const clear = found.filter(f => f.clear), rest = found.filter(f => !f.clear)
  const line = (f: Factor) => {
    const v = f.at.toFixed(f.dp) + f.unit, side = (ms: Match[]) => ({ rate: Math.round((100 * ms.filter(m => m.result === 'win').length) / ms.length), record: record(ms) }), a = side(f.above), b = side(f.below)
    const can = f.clear && goalMetrics(mode).some(g => g.id === f.id) && !extras.goals.some(g => g.mode === mode && g.metric === f.id) && f.gap > 0 && !f.lower
    return <li key={f.id}><h3>{f.label}</h3>
      <div className="split"><p><b>{a.rate}%</b> won with {v} or more <small>{a.record}</small></p><p><b>{b.rate}%</b> won with less than {v} <small>{b.record}</small></p></div>
      {can && <button onClick={() => put({ mode, metric: f.id, target: f.at })}>Make {f.at.toFixed(f.dp)} a goal</button>}</li>
  }
  return <>
    <h1>Goals</h1>
    {extras.goals.length > 0 && <div className="goals">{extras.goals.map(g => { const all = goalMaps(g, matches), ten = all.slice(-10), run = runNow(all), last = all[all.length - 1], dp = goalMetrics(g.mode).find(m => m.id === g.metric)?.dp ?? 0
      return <article key={g.id} className={last?.hit ? 'hit' : ''}>
        <h2>{goalText(g)}</h2><p className="muted">{MODES[g.mode].label}</p>
        {!last ? <p>No maps with this stat yet.</p> : <>
          <p>Hit in <b>{ten.filter(x => x.hit).length}</b> of your last {plural(ten.length, 'map')}{run > 1 && <>, and <b>{run} in a row</b> right now</>}.</p>
          <div className="hits">{ten.map((x, i) => <i key={i} className={x.hit ? 'win' : ''} title={`${shortDate(x.match.played_on)}${x.match.map ? ' on ' + x.match.map : ''}: ${x.hit ? 'hit' : 'missed'}`}>{fmt(x.value, dp)}</i>)}</div></>}
        <button className="quiet" onClick={() => extras.saveGoals(extras.goals.filter(x => x.id !== g.id))}>Remove goal</button>
      </article> })}</div>}
    <section><h2>Set a goal</h2>
      <form className="goalform" onSubmit={add}>
        <label>Mode<select value={mode} onChange={e => setMode(e.target.value as Mode)}>{MODE_KEYS.map(k => <option key={k} value={k}>{MODES[k].label}</option>)}</select></label>
        <label>Stat<select value={chosen.id} onChange={e => setMetric(e.target.value)}>{metrics.map(m => <option key={m.id} value={m.id}>{m.label}{m.lower ? ' (or fewer)' : ' (or more)'}</option>)}</select></label>
        <label>Target for each map<input name="target" inputMode="decimal" autoComplete="off" required /></label>
        <button className="primary">Set goal</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
      <p className="muted">{now == null ? 'You have no maps with this stat yet.' : `Your average over your last ${plural(recent.length, 'map')} is ${fmt(now, chosen.dp || 1)}.`} One goal for each stat in each mode: setting it again replaces it.</p>
    </section>
    <section><h2>What wins you maps</h2>
      <div className="seg" role="group" aria-label="Mode">{MODE_KEYS.map(k => <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{MODES[k].label}</button>)}</div>
      {played.length < ENOUGH_MAPS ? <p className="muted">This needs {ENOUGH_MAPS} {MODES[mode].label} maps with a winner, or it would mostly be luck. You have {played.length}.</p>
        : !found.length ? <p className="muted">Your {MODES[mode].label} stats are too alike from map to map to compare yet.</p> : <>
        {clear.length ? <ul className="factors">{clear.map(line)}</ul> : <p>Nothing stands out yet. None of your stats is clearly different between maps you win and maps you lose.</p>}
        {rest.length > 0 && <details className="weak"><summary>Stats with no clear link to winning ({rest.length})</summary><ul className="factors">{rest.map(line)}</ul></details>}
        <p className="muted">From {played.length} {MODES[mode].label} maps.{clear.length > 0 && ' These go together with winning, but that doesn’t prove they cause it.'}</p></>}
    </section>
  </>
}

/** Shown after saving: which goals the new maps hit. */
export function GoalResults({ added, goals, onClose }: { added: Match[]; goals: Goal[]; onClose: () => void }) {
  const rows = goals.flatMap(g => { const x = goalMaps(g, added); return x.length ? [{ g, x }] : [] })
  if (!rows.length) return null
  return <aside className="records goalnote" role="status"><h2>Your goals</h2>
    <ul>{rows.map(({ g, x }) => { const n = x.filter(y => y.hit).length, dp = goalMetrics(g.mode).find(m => m.id === g.metric)?.dp ?? 0
      return <li key={g.id}><b className={n ? '' : 'missed'}>{x.length > 1 ? `${n} of ${x.length}` : n ? 'Hit' : 'Missed'}</b><span>{goalText(g)}<small>{MODES[g.mode].label}{x.length === 1 && `, you got ${fmt(x[0].value, dp)}`}</small></span></li> })}</ul>
    <button className="quiet" onClick={onClose}>Close</button></aside>
}
