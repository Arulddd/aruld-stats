'use client'
import { useState } from 'react'
import { Match, Mode, MODES, nameKey } from '@/lib/types'
import { ME } from '@/lib/profile'
import PlayerLink from './PlayerLink'
import { FEW, lineups, margin, winPct } from '@/lib/insights'
import { signed } from './Prep'
import { fmt, lobby, mean, record, startMode } from '@/lib/stats'
import Filters, { TypeFilter } from './Filters'

export default function Lobby({ matches }: { matches: Match[] }) {
  const [mode, setMode] = useState<Mode>(() => startMode(matches))
  const [type, setType] = useState<TypeFilter>('all')
  const [who, setWho] = useState<'with' | 'against' | 'lineups'>('with')
  const extra = MODES[mode].columns
  const here = matches.filter(m => m.mode === mode && (type === 'all' || m.match_type === type)), squads = lineups(here)
  const rows = who === 'lineups' ? [] : lobby(here)
    .filter(r => r.me || r[who] > 0)
    .map(r => ({ ...r, rows: r.me ? r.rows : r.rows.filter(p => p.side === (who === 'with' ? 'us' : 'them')) }))
    .map(r => ({ ...r, kills: mean(r.rows.map(p => p.kills)) }))
    .sort((a, b) => (b.kills ?? -1) - (a.kills ?? -1))
  return <>
    <h1>Lobby</h1>
    <Filters mode={mode} setMode={setMode} type={type} setType={setType} />
    <div className="seg" role="group" aria-label="Players">
      <button aria-pressed={who === 'with'} onClick={() => setWho('with')}>Teammates</button>
      <button aria-pressed={who === 'against'} onClick={() => setWho('against')}>Opponents</button>
      <button aria-pressed={who === 'lineups'} onClick={() => setWho('lineups')}>Line-ups</button>
    </div>
    {who === 'lineups' ? <>{!squads.length ? <p className="muted">No {MODES[mode].label} maps with your whole team named yet.</p> : <div className="scroll"><table className="plain">
      <thead><tr>{['Line-up', 'Maps', 'Record', 'Win rate', 'Average margin'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{squads.map(s => { const rate = winPct(s.matches); return <tr key={s.key} className={s.matches.length < FEW ? 'few' : ''}><th scope="row">{s.names.join(', ')}</th><td>{s.matches.length}</td><td>{record(s.matches)}</td><td>{rate == null ? '–' : fmt(rate, 0) + '%'}</td><td>{signed(mean(s.matches.map(margin))!, mode === 'hardpoint' ? 0 : 1)}</td></tr> })}</tbody>
    </table></div>}
    <p className="muted">Best first. Line-ups with fewer than {FEW} maps are at the bottom, because that’s too few to judge. If the same four show twice, a name was misread: open that match and fix it.</p></>
    : <>{!rows.length ? <p className="muted">No {MODES[mode].label} maps here yet.</p> : <div className="scroll"><table className="plain">
      <thead><tr><th scope="col">Player</th><th scope="col">Maps</th><th scope="col">Kills</th><th scope="col">Score</th>{extra.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={(r.me ? '*' : '') + r.name} className={r.me ? 'me' : ''}><th scope="row"><PlayerLink id={r.me ? ME : nameKey(r.name)}>{r.name}{r.me && ' (you)'}</PlayerLink></th><td>{r.rows.length}</td><td>{fmt(r.kills, 0)}</td>
        <td>{fmt(mean(r.rows.map(p => p.score)), 0)}</td>{extra.map(c => <td key={c.key}>{fmt(mean(r.rows.map(p => p[c.key])), c.key === 'obj_time' ? 0 : 1)}</td>)}</tr>)}</tbody>
    </table></div>}
    <p className="muted">Averages per map. Click a name to see their profile. Clan tags are ignored, so a player who changes tag stays on one row.</p></>}
  </>
}
