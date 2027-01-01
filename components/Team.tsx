'use client'
import { FormEvent, useState } from 'react'
import { Match, Mode, MODES, nameKey } from '@/lib/types'
import { ME } from '@/lib/profile'
import { fmt, mean, record, startMode } from '@/lib/stats'
import { margin, winPct } from '@/lib/insights'
import { SPLIT, mapLeaders, playerKd, shareOf, swings, teamDeaths, teamKd, teamKills, teamPlayers } from '@/lib/teamstats'
import Filters, { TypeFilter } from './Filters'
import PlayerLink from './PlayerLink'
import Scoreboard from './Scoreboard'
import { signed } from './Prep'
import { shortDate } from './Form'
import type { TeamApi, TeamData } from './useTeam'

const ago = (iso: string | null) => { if (!iso) return 'not yet'; const m = Math.round((Date.now() - Date.parse(iso)) / 60_000); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 120 ? '1 hour ago' : m < 48 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago` }

export default function Team({ team }: { team: TeamApi }) {
  const { data } = team
  const [picked, setMode] = useState<Mode | null>(null), [type, setType] = useState<TypeFilter>('all')
  if (!data) return <><h1>Team</h1><p className="muted">Loading your team…</p></>
  const linked = data.players.length > 1 && data.matches.length > 0, all = data.matches, mode = picked ?? startMode(all), here = all.filter(m => m.mode === mode && (type === 'all' || m.match_type === type))
  return <>
    <h1>Team</h1>
    {data.available && !linked && <Sync team={team} data={data} />}
    {!all.length ? data.players.length > 1 && <p className="muted">Maps that at least two of you played together show here. Once someone adds one, your team’s stats start.</p>
      : <><Filters mode={mode} setMode={setMode} type={type} setType={setType} />
        {!here.length ? <p className="muted">No {MODES[mode].label} maps here yet.</p> : <Stats ms={here} mode={mode} names={data.players.map(p => p.name)} />}</>}
    {data.available && linked && <Sync team={team} data={data} />}
  </>
}

function Sync({ team, data }: { team: TeamApi; data: TeamData }) {
  const [joining, setJoining] = useState(false), [leaving, setLeaving] = useState(false), [copied, setCopied] = useState('')
  const copy = () => navigator.clipboard.writeText(data.code!).then(() => setCopied('Copied'), () => setCopied('Select the code and press Ctrl+C.'))
  async function join(e: FormEvent<HTMLFormElement>) { e.preventDefault(); if (await team.act('join', String(new FormData(e.currentTarget).get('code') ?? ''))) setJoining(false) }
  const error = team.error && <p className="alert" role="alert">{team.error}</p>
  if (!data.code) return <section className="teamsync">
    <h2>Join up with your team</h2>
    <p>Link your apps, and a map one of you adds shows up for all of you. Everyone’s deaths and eliminations fill in too, because each person’s own screenshot has theirs.</p>
    <p>One of you makes the team and sends the code to the others. Your name and your maps are then shared with everyone who has the code, including maps you’ve already added. Your screenshots and notes aren’t. They’re scrambled before they leave your PC, so nobody without the code can read them.</p>
    {!data.licensed ? <p><b>Everyone in the team needs an access key.</b> Enter yours at the bottom of the app.</p>
      : joining ? <form className="row start" onSubmit={join}><label>Team code<input name="code" placeholder="TEAM-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} required autoFocus /></label><button className="primary" disabled={team.busy}>{team.busy ? 'Joining…' : 'Join team'}</button><button type="button" className="quiet" onClick={() => setJoining(false)}>Cancel</button></form>
      : <div className="row start"><button className="primary" disabled={team.busy} onClick={() => team.act('create')}>{team.busy ? 'Making your team…' : 'Make a team'}</button><button disabled={team.busy} onClick={() => setJoining(true)}>I’ve got a code</button></div>}
    {error}
  </section>
  return <section className="teamsync">
    <div className="row"><h2>{data.players.length === 1 ? 'Waiting for your teammates' : `${data.players.length} of you are linked`}</h2><span className="muted" role="status">{team.busy ? 'Updating…' : `Updated ${ago(data.updated)}`}</span></div>
    {data.players.length === 1 && <p>Send this code to your teammates. They open the Team page, click “I’ve got a code” and type it in.</p>}
    <div className="row start teamcode"><code>{data.code}</code><button onClick={copy}>Copy code</button><span role="status">{copied}</span></div>
    <ul className="linked">{data.players.map(p => <li key={p.id}><b>{p.name}{p.me && ' (you)'}</b><small>{p.maps} {p.maps === 1 ? 'map' : 'maps'} added{!p.me && `, last ${ago(p.updated)}`}</small></li>)}</ul>
    {error}
    <div className="row start"><button disabled={team.busy} onClick={() => team.act('sync')}>Update now</button>
      {leaving ? <><button className="danger" disabled={team.busy} onClick={async () => { if (await team.act('leave')) setLeaving(false) }}>Leave for good</button><button className="quiet" onClick={() => setLeaving(false)}>Stay</button><span className="muted">Your maps come out of the team’s list. They stay on this PC.</span></>
        : <button className="quiet" onClick={() => setLeaving(true)}>Leave team</button>}</div>
  </section>
}

function Stats({ ms, mode, names }: { ms: Match[]; mode: Mode; names: string[] }) {
  const cols = MODES[mode].columns, players = teamPlayers(ms, names), rate = winPct(ms), kd = teamKd(ms), last = ms[ms.length - 1], far = mode === 'hardpoint' ? 0 : 1
  const kills = mean(ms.map(teamKills)), deaths = mean(ms.map(teamDeaths)), rows = swings(ms, mode, players), maps = mapLeaders(ms, mode, players)
  let run = 0; while (run < ms.length && ms[ms.length - 1 - run].result === last.result) run++
  const known = players.some(p => p.rows.some(r => r.deaths != null)), gaps = players.some(p => p.rows.some(r => r.deaths == null))
  return <>
    <dl className="tiles teamtiles">
      <div className="tile lead"><dt>Record</dt><dd>{record(ms)}</dd></div>
      <div className="tile"><dt>Win rate</dt><dd>{rate == null ? '–' : fmt(rate, 0) + '%'}</dd></div>
      <div className="tile"><dt>Right now</dt><dd>{run} {{ win: run === 1 ? 'win' : 'wins', loss: run === 1 ? 'loss' : 'losses', draw: run === 1 ? 'draw' : 'draws' }[last.result]}</dd>{run > 1 && <dd className="delta">in a row</dd>}</div>
      <div className="tile"><dt>Team K/D</dt><dd>{fmt(kd, 2)}</dd><dd className="delta">{fmt(kills, 0)} kills, {fmt(deaths, 0)} deaths a map</dd></div>
      <div className="tile"><dt>Average margin</dt><dd>{signed(mean(ms.map(margin))!, far)}</dd></div>
    </dl>
    <section><h2>Side by side</h2><div className="scroll"><table className="plain">
      <thead><tr>{['Player', 'Maps', 'Kills', ...(known ? ['Deaths', 'K/D', 'Elims'] : []), ...cols.map(c => c.label), 'Score', 'Share of kills'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{players.map(p => { const avg = (k: 'kills' | 'deaths' | 'eliminations' | 'score' | (typeof cols)[number]['key'], dp = 0) => fmt(mean(p.rows.map(r => r[k])), dp), d = p.rows.filter(r => r.deaths != null).length, share = shareOf(p), few = mode === 'snd' ? 1 : 0
        return <tr key={p.key} className={p.me ? 'me' : ''}><th scope="row"><PlayerLink id={p.me ? ME : nameKey(p.name)}>{p.name}</PlayerLink></th><td>{p.rows.length}</td><td>{avg('kills', few)}</td>{known && <><td>{avg('deaths', few)}{d > 0 && d < p.rows.length && <small>{d} of {p.rows.length} maps</small>}</td><td>{fmt(playerKd(p), 2)}</td><td>{avg('eliminations', few)}</td></>}
          {cols.map(c => <td key={c.key}>{avg(c.key, c.key === 'obj_time' ? 0 : 1)}</td>)}<td>{avg('score')}</td><td>{share == null ? '–' : fmt(share, 0) + '%'}</td></tr> })}</tbody>
    </table></div>
    <p className="muted">Averages per map.{gaps && (names.length > 1 ? ' A player’s deaths and eliminations come from their own screenshots, so they fill in as each of you links up and adds maps.' : ' Your teammates’ deaths aren’t on your screenshots. Link up with them to fill those in.')} Team deaths are the other team’s kills.</p></section>
    <div className="pair">
      <section><h2>When you win and when you lose</h2>{!rows.length ? <p className="muted">This needs at least {SPLIT} wins and {SPLIT} losses in {MODES[mode].label}.</p> : <table className="plain"><thead><tr>{['Average', 'In wins', 'In losses', 'Difference'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => { const d = r.won - r.lost, flat = +d.toFixed(r.dp) === 0; return <tr key={r.label}><th scope="row">{r.label}</th><td>{fmt(r.won, r.dp)}</td><td>{fmt(r.lost, r.dp)}</td><td>{flat ? 'Same' : signed(d, r.dp)}</td></tr> })}</tbody></table>}</section>
      <section><h2>Who’s best where</h2>{!maps.length ? <p className="muted">Add map names to your matches to see this.</p> : <table className="plain"><thead><tr>{['Map', 'Record', 'Team K/D', 'Most kills', `Most ${cols[0].label.toLowerCase()}`].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{maps.map(r => <tr key={r.map}><th scope="row">{r.map}</th><td>{record(r.matches)}</td><td>{fmt(r.kd, 2)}</td>{[r.kills, r.objective].map((b, i) => <td key={i}>{b && b.value > 0 ? <>{b.name}<small>{fmt(b.value, i && cols[0].key !== 'obj_time' || mode === 'snd' ? 1 : 0)} a map</small></> : '–'}</td>)}</tr>)}</tbody></table>}</section>
    </div>
    <section><h2>Latest map together, {shortDate(last.played_on)}</h2><Scoreboard match={last} /></section>
  </>
}
