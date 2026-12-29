'use client'
import { useState } from 'react'
import { Match, Mode, MODES } from '@/lib/types'
import { bests, longestStreak } from '@/lib/bests'
import { fmt, meIn, startMode } from '@/lib/stats'
import Filters, { TypeFilter } from './Filters'
import { shortDate } from './Form'
import ShareButton from './Share'

export default function Bests({ matches }: { matches: Match[] }) {
  const [mode, setMode] = useState<Mode>(() => startMode(matches))
  const [type, setType] = useState<TypeFilter>('all')
  const ms = matches.filter(m => m.mode === mode && (type === 'all' || m.match_type === type) && meIn(m))
  const streak = longestStreak(ms), first = streak[0], last = streak[streak.length - 1]
  return <>
    <h1>Personal bests</h1>
    <Filters mode={mode} setMode={setMode} type={type} setType={setType} />
    {!ms.length ? <p className="muted">No {MODES[mode].label} maps here yet.</p> : <>
      <div className="tiles">
        {bests(ms, mode).map(b => <article key={b.id} className={b.id === 'kills' || b.id === 'kd' ? 'tile best lead' : 'tile best'}>
          <h2>{b.label}</h2><p className="big">{fmt(b.value, b.dp)}</p>
          <p className="muted">{b.match.map && b.match.map + ', '}{shortDate(b.match.played_on)}{b.match.opponent && <><br />against {b.match.opponent}</>}</p>
          <ShareButton match={b.match} matches={matches} />
        </article>)}
        {streak.length > 1 && <article className="tile best"><h2>Longest win streak</h2><p className="big">{streak.length} maps</p>
          <p className="muted">{shortDate(first.played_on)}{first.played_on !== last.played_on && ' to ' + shortDate(last.played_on)}</p></article>}
      </div>
      <p className="muted">Your best single map for each stat in {MODES[mode].label}, from {ms.length} {ms.length === 1 ? 'map' : 'maps'}.</p>
    </>}
  </>
}
