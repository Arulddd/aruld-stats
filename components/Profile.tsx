'use client'
import { CSSProperties, useState } from 'react'
import { Match, Mode, MODES, MODE_KEYS, StatKey, bareName } from '@/lib/types'
import { byMap, fmt, mean, ratio, startMode } from '@/lib/stats'
import { ME, Outing, againstLobby, company, myTeamIn, outings, recordOf, streakNow, topOfTeam, winRate } from '@/lib/profile'
import Filters, { TypeFilter } from './Filters'
import { BadgeList, RoleBox } from './Badges'
import PlayerLink from './PlayerLink'
import { shortDate } from './Form'

const avg = (os: Outing[], k: StatKey) => mean(os.map(o => o.p[k]))
const kd = (os: Outing[], k: StatKey = 'kills') => ratio(os.map(o => o.p), k)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const percent = (v: number | null) => (v == null ? '–' : fmt(v, 0) + '%')

export default function Profile({ matches, id, myName, onBack }: { matches: Match[]; id: string; myName: string; onBack?: () => void }) {
  const mine = id === ME, everything = outings(matches, id)
  const [mode, setMode] = useState<Mode>(() => startMode(everything.map(e => e.match)))
  const [type, setType] = useState<TypeFilter>('all')
  // The filters belong to the section under them. Everything else covers every map.
  const os = everything, here = os.filter(o => o.match.mode === mode && (type === 'all' || o.match.match_type === type))
  const full = mine ? myName : everything[everything.length - 1]?.p.name ?? 'Unknown player', name = bareName(full), tag = full.slice(0, full.length - name.length).trim()
  if (!everything.length) return <><h1>{name}</h1><p className="muted">No maps with this player yet.</p></>

  const run = streakNow(os), top = topOfTeam(os), known = os.filter(o => o.p.deaths != null)
  const tiles = [
    { label: 'Maps', value: String(os.length), note: recordOf(os) + ' record' },
    { label: 'Win rate', value: percent(winRate(os)), note: run.length > 1 && run.result !== 'draw' ? `${run.length} ${run.result === 'win' ? 'wins' : 'losses'} in a row` : '' },
    ...(known.length ? [{ label: 'K/D', value: fmt(kd(known), 2), note: `Elim/D ${fmt(kd(known, 'eliminations'), 2)}` }] : []),
    ...(top ? [{ label: 'Top of the team', value: percent((100 * top.top) / top.of), note: `Best score in ${top.top} of ${top.of} maps` }] : []),
  ]
  const lobby = againstLobby(here, mode), widest = Math.max(50, ...lobby.map(l => Math.abs(l.diff)))
  const wins = here.filter(o => o.result === 'win'), losses = here.filter(o => o.result === 'loss')
  const rows: [string, (x: Outing[]) => string][] = [['Kills', x => fmt(avg(x, 'kills'), 0)], ...(here.some(o => o.p.deaths != null) ? [['K/D', x => fmt(kd(x), 2)], ['Deaths', x => fmt(avg(x, 'deaths'), 0)]] as [string, (x: Outing[]) => string][] : []),
    ...MODES[mode].columns.map(c => [c.label, x => fmt(avg(x, c.key), c.key === 'obj_time' ? 0 : 1)] as [string, (x: Outing[]) => string]), ['Score', x => fmt(avg(x, 'score'), 0)]]
  const maps = byMap(here.map(o => o.match)).map(g => ({ map: g.map, os: here.filter(o => g.matches.includes(o.match)) }))
  const people = (side: 'with' | 'against', title: string) => {
    const list = company(os.map(o => o.match), id, side).slice(0, 6)
    return list.length > 0 && <section><h2>{title}</h2><div className="scroll"><table className="plain">
      <thead><tr><th scope="col">Player</th><th scope="col">Maps</th><th scope="col">Record</th><th scope="col">Win rate</th></tr></thead>
      <tbody>{list.map(c => <tr key={c.key}><th scope="row"><PlayerLink id={c.key}>{c.key === ME ? myName + ' (you)' : c.name || 'Unnamed'}</PlayerLink></th><td>{c.os.length}</td><td>{recordOf(c.os)}</td><td>{percent(winRate(c.os))}</td></tr>)}</tbody>
    </table></div></section>
  }
  const together = os.filter(myTeamIn), apart = os.filter(o => !myTeamIn(o))

  return <>
    {onBack && <button className="quiet back" onClick={onBack}>Back</button>}
    <div className="who"><div><h1>{name}</h1><p className="muted">{[tag, mine ? 'Your profile' : [together.length && `${plural(together.length, 'map')} on your team`, apart.length && `${plural(apart.length, 'map')} against you`].filter(Boolean).join(', ')].filter(Boolean).join(' ')}</p></div>
      {os.length > 0 && <div className="streak"><span>Last {Math.min(10, os.length)}</span>{os.slice(-10).map((o, i) => <i key={i} className={o.result} title={`${shortDate(o.match.played_on)}: ${o.result}`}>{o.result[0].toUpperCase()}</i>)}</div>}</div>
    <dl className="tiles">{tiles.map(t => <div key={t.label} className="tile four"><dt>{t.label}</dt><dd>{t.value}</dd>{t.note && <dd className="delta">{t.note}</dd>}</div>)}</dl>
    <div className="honours"><RoleBox os={os} mine={mine} /><BadgeList matches={matches} id={id} /></div>
    <section><h2>By mode</h2><div className="scroll"><table className="plain">
      <thead><tr>{['Mode', 'Maps', 'Record', 'Kills', ...(known.length ? ['K/D', 'Elim/D'] : []), 'Score', 'Most kills'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{MODE_KEYS.map(k => { const x = os.filter(o => o.match.mode === k); return x.length > 0 && <tr key={k}><th scope="row">{MODES[k].label}</th><td>{x.length}</td><td>{recordOf(x)}</td><td>{fmt(avg(x, 'kills'), 0)}</td>
        {known.length > 0 && <><td>{fmt(kd(x), 2)}</td><td>{fmt(kd(x, 'eliminations'), 2)}</td></>}<td>{fmt(avg(x, 'score'), 0)}</td><td>{Math.max(...x.map(o => o.p.kills ?? 0)) || '–'}</td></tr> })}</tbody>
    </table></div></section>
    <section><Filters mode={mode} setMode={setMode} type={type} setType={setType} />
      {!here.length ? <p className="muted">No {MODES[mode].label} maps here yet.</p> : <>
        {lobby.length > 0 && <><h2>Against the rest of the lobby</h2><p className="muted">Compared with the average player in the same {MODES[mode].label} maps.</p>
          <ul className="versus">{lobby.map(l => <li key={l.label}><span>{l.label}</span><i className={l.diff < 0 ? 'under' : ''} style={{ '--w': (50 * Math.abs(l.diff)) / widest + '%' } as CSSProperties} /><b>{Math.round(l.diff) === 0 ? 'Level' : `${l.diff > 0 ? '+' : '−'}${fmt(Math.abs(l.diff), 0)}%`}</b></li>)}</ul></>}
        <div className="pair">
          <div><h2>Wins and losses</h2><table className="plain"><thead><tr><th scope="col">Average</th><th scope="col">In wins ({wins.length})</th><th scope="col">In losses ({losses.length})</th></tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label}><th scope="row">{label}</th><td>{f(wins)}</td><td>{f(losses)}</td></tr>)}</tbody></table></div>
          {maps.length > 0 && <div><h2>Maps</h2><table className="plain"><thead><tr><th scope="col">Map</th><th scope="col">Played</th><th scope="col">Record</th><th scope="col">Kills</th></tr></thead>
            <tbody>{maps.slice(0, 8).map(g => <tr key={g.map}><th scope="row">{g.map}</th><td>{g.os.length}</td><td>{recordOf(g.os)}</td><td>{fmt(avg(g.os, 'kills'), 0)}</td></tr>)}</tbody></table></div>}
        </div></>}
    </section>
    <div className="pair">{people('with', mine ? 'Your teammates' : 'Plays with')}{people('against', mine ? 'Most faced' : 'Plays against')}</div>
  </>
}
