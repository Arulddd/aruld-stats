'use client'
import { CSSProperties, useState } from 'react'
import { Match, Mode, MODES, MODE_KEYS } from '@/lib/types'
import { fmt, mean, record, startMode } from '@/lib/stats'
import { FEW, mapRanking, margin, noteKey, opponents, rivals, teamKey, winPct } from '@/lib/insights'
import Filters, { TypeFilter } from './Filters'
import PlayerLink from './PlayerLink'
import { shortDate } from './Form'
import type { ExtrasApi } from './useExtras'

const VERDICT = { pick: 'Pick', avoid: 'Avoid', even: 'Even', few: 'Too few maps' }
export const signed = (v: number, dp = 0) => { const t = fmt(Math.abs(v), dp); return +t === 0 ? '0' : (v > 0 ? '+' : '−') + t }

export default function Prep({ matches, extras }: { matches: Match[]; extras: ExtrasApi }) {
  const teams = opponents(matches)
  const [team, setTeam] = useState(teams[0]?.key ?? '')
  const [mode, setMode] = useState<Mode>(() => startMode(matches)), [type, setType] = useState<TypeFilter>('all')
  const them = teams.find(t => t.key === team), met = them?.matches ?? [], players = rivals(met)
  const here = matches.filter(m => m.mode === mode && (type === 'all' || m.match_type === type)), maps = mapRanking(here), last = met[met.length - 1], rate = winPct(met)
  return <>
    <h1>Prep</h1>
    {!teams.length ? <p className="muted">Fill in the opponent’s name when you add a match, and your record against them shows here next time.</p>
      : <label className="inline pickteam">Who are you playing?<select value={team} onChange={e => setTeam(e.target.value)}>{teams.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}<option value="">Someone new</option></select></label>}
    {them && <>
      <dl className="tiles">
        <div className="tile lead"><dt>Your record against {them.name}</dt><dd>{record(met)}</dd></div>
        <div className="tile"><dt>Win rate</dt><dd>{rate == null ? '–' : fmt(rate, 0) + '%'}</dd></div>
        <div className="tile"><dt>Last played</dt><dd>{shortDate(last.played_on)}</dd><dd className="delta">{last.score_us}-{last.score_them}{last.map && ' on ' + last.map}</dd></div>
      </dl>
      <div className="pair">
        <section><h2>By mode</h2><table className="plain"><thead><tr>{['Mode', 'Maps', 'Record', 'Average score'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{MODE_KEYS.map(k => { const x = met.filter(m => m.mode === k); return x.length > 0 && <tr key={k}><th scope="row">{MODES[k].label}</th><td>{x.length}</td><td>{record(x)}</td><td>{fmt(mean(x.map(m => m.score_us)), k === 'hardpoint' ? 0 : 1)}-{fmt(mean(x.map(m => m.score_them)), k === 'hardpoint' ? 0 : 1)}</td></tr> })}</tbody></table></section>
        {players.length > 0 && <section><h2>Players to watch</h2><table className="plain"><thead><tr>{['Player', 'Maps', 'Kills against the lobby'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{players.slice(0, 6).map(p => <tr key={p.key}><th scope="row"><PlayerLink id={p.key}>{p.name}</PlayerLink></th><td>{p.maps}</td><td>{p.edge == null ? '–' : Math.round(p.edge) === 0 ? 'Level' : signed(p.edge) + '%'}</td></tr>)}</tbody></table>
          <p className="muted">How their kills compare with the average player in the same maps.</p></section>}
      </div>
    </>}
    <section>
      <h2>Maps to pick and avoid</h2>
      <Filters mode={mode} setMode={setMode} type={type} setType={setType} />
      {!maps.length ? <p className="muted">No {MODES[mode].label} maps with a map name here yet.</p> : <>
        <div className="maps">{maps.map(r => { const v = them ? r.matches.filter(m => teamKey(m.opponent) === them.key) : [], key = noteKey(mode, r.map)
          return <article key={key} className={r.verdict} style={{ '--w': (winPct(r.matches) ?? 0) + '%' } as CSSProperties}>
            <div className="maphead"><h3>{r.map}</h3><em>{VERDICT[r.verdict]}</em></div>
            <p><b>{record(r.matches)}</b> overall, {signed(r.margin, mode === 'hardpoint' ? 0 : 1)} average margin{them && <><br />{v.length ? <><b>{record(v)}</b> against {them.name}{v.length > 0 && `, ${signed(mean(v.map(margin))!, mode === 'hardpoint' ? 0 : 1)} average margin`}</> : `Not played against ${them.name}`}</>}</p>
            <Note key={key} label={`Notes for ${r.map}`} saved={extras.notes[key] ?? ''} save={n => extras.saveNote(key, n)} />
          </article> })}</div>
        <p className="muted">Based on how often you win each map and by how much. A map needs {FEW} results before it’s called a pick or an avoid. Notes save when you click away.</p></>}
    </section>
  </>
}

function Note({ label, saved, save }: { label: string; saved: string; save: (n: string) => Promise<boolean> }) {
  const [text, setText] = useState<string | null>(null), [state, setState] = useState('')
  const value = text ?? saved
  return <><textarea rows={2} aria-label={label} placeholder="Spawns, set-ups, what worked" maxLength={2000} value={value} onChange={e => { setText(e.target.value); setState('') }}
    onBlur={async () => { if (value.trim() !== saved) { setState('Saving…'); if (await save(value)) { setText(null); setState('Saved') } else setState('Not saved') } }} />
    <small role="status">{state}</small></>
}
