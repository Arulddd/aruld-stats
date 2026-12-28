'use client'
import { useState } from 'react'
import { Match, MODES, MODE_KEYS } from '@/lib/types'
import { fmt, meIn, ratio, record } from '@/lib/stats'
import { bestMap, weekChanges, weeks, winPct } from '@/lib/insights'
import { drawWeek } from '@/lib/card'
import { shortDate } from './Form'
import { SharePicture } from './Share'

const end = (start: string) => { const d = new Date(start + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 6); return d.toISOString().slice(0, 10) }
export default function Week({ matches }: { matches: Match[] }) {
  const all = weeks(matches), [start, setStart] = useState(all[0]?.start ?? '')
  const at = Math.max(0, all.findIndex(w => w.start === start)), week = all[at], before = all[at + 1]
  if (!week) return <><h1>Week</h1><p className="muted">No maps with you in them yet.</p></>
  const span = (s: string) => `${shortDate(s)} to ${shortDate(end(s))}`, ms = week.matches, mine = ms.map(m => meIn(m)!), rate = winPct(ms), was = before && winPct(before.matches), best = bestMap(ms), kd = ratio(mine, 'kills')
  return <>
    <div className="row weekhead"><h1>Your week</h1><label className="inline"><select aria-label="Week" value={week.start} onChange={e => setStart(e.target.value)}>{all.map(w => <option key={w.start} value={w.start}>{span(w.start)}</option>)}</select></label>
      <SharePicture label="Share this week" file={'stat-fiend-week-' + week.start} draw={() => drawWeek(ms, span(week.start))} /></div>
    <dl className="tiles weektiles">
      <div className="tile lead"><dt>Record</dt><dd>{record(ms)}</dd></div>
      <div className="tile"><dt>Maps</dt><dd>{ms.length}</dd></div>
      <div className="tile"><dt>Win rate</dt><dd>{rate == null ? '–' : fmt(rate, 0) + '%'}</dd>{was != null && <dd className="delta">Was {fmt(was, 0)}%</dd>}</div>
      {kd != null && <div className="tile"><dt>K/D</dt><dd>{fmt(kd, 2)}</dd></div>}
      {best && <div className="tile"><dt>Best map</dt><dd>{best.map ?? MODES[best.mode].label}</dd><dd className="delta">{meIn(best)!.kills ?? '–'} kills in {MODES[best.mode].label}, {best.score_us}-{best.score_them}</dd></div>}
    </dl>
    <div className="weekmodes">{MODE_KEYS.filter(k => ms.some(m => m.mode === k)).map(k => { const n = ms.filter(m => m.mode === k), old = before?.matches.filter(m => m.mode === k) ?? []
      return <section key={k}><h2>{MODES[k].label}</h2><table className="plain change"><thead><tr><th scope="col">Average</th><th scope="col">This week ({n.length})</th><th scope="col">{before ? `Before (${old.length})` : 'Before'}</th><th scope="col">Change</th></tr></thead>
        <tbody>{weekChanges(ms, before?.matches ?? [], k).map(c => { const d = c.was == null ? null : +c.now.toFixed(c.dp) - +c.was.toFixed(c.dp), flat = d != null && +d.toFixed(c.dp) === 0
          return <tr key={c.label}><th scope="row">{c.label}</th><td>{fmt(c.now, c.dp)}</td><td>{fmt(c.was, c.dp)}</td><td className={d == null || flat ? '' : d > 0 ? 'up' : 'down'}>{d == null ? '–' : flat ? 'Same' : `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d).toFixed(c.dp)}`}</td></tr> })}</tbody></table></section> })}</div>
    <p className="muted">{before ? `Compared with the last week you played, ${span(before.start)}.` : 'Your next week will be compared with this one.'} Your best map is the one where your score beat the lobby’s average by the most.</p>
  </>
}
