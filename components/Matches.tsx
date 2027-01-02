'use client'
import { useState } from 'react'
import { Match, MODES } from '@/lib/types'
import { fmt, meIn, ratio } from '@/lib/stats'
import { shortDate } from './Form'
import Scoreboard from './Scoreboard'
import SeriesList from './Series'
import ShareButton from './Share'

export default function Matches({ matches, onEdit, onDelete, onOrder }: { onOrder: (slots: Record<string, number>) => Promise<void>; matches: Match[]; onEdit: (m: Match) => void; onDelete: (m: Match) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [view, setView] = useState<'maps' | 'series'>('maps')
  return <>
    <h1>Matches</h1>
    <div className="seg views" role="group" aria-label="Show"><button aria-pressed={view === 'maps'} onClick={() => setView('maps')}>Maps</button><button aria-pressed={view === 'series'} onClick={() => setView('series')}>Series</button></div>
    {view === 'series' ? <SeriesList matches={matches} onOrder={onOrder} /> : <div className="list">{[...matches].reverse().map(m => {
      const me = meIn(m), kd = me ? ratio([me], 'kills') : null
      return <details key={m.id} className={m.result}>
        <summary>
          <span className={'result ' + m.result}>{m.result === 'win' ? 'Win' : m.result === 'loss' ? 'Loss' : 'Draw'}</span>
          <span className="num">{m.score_us}-{m.score_them}</span>
          <span className="what">{MODES[m.mode].label}{m.map && ' on ' + m.map}<small>{shortDate(m.played_on)}, {m.match_type}{m.opponent && ' against ' + m.opponent}{m.shared && `, added by ${m.shared}`}</small></span>
          <span className="num">{me?.kills ?? '–'} kills{kd != null && <small>{fmt(kd, 2)} K/D</small>}</span>
        </summary>
        <Scoreboard match={m} />
        {m.notes && <p>{m.notes}</p>}
        <div className="row start">
          {me && <ShareButton match={m} matches={matches} />}
          {m.shared ? <span className="muted">Added by {m.shared}, so you can’t change it here. To fill in your deaths, add your own screenshot of this map.</span> : <><button onClick={() => onEdit(m)}>Edit match</button>
          {confirming === m.id ? <><button className="danger" onClick={() => onDelete(m)}>Delete for good</button><button className="quiet" onClick={() => setConfirming(null)}>Keep it</button></>
            : <button className="quiet" onClick={() => setConfirming(m.id!)}>Delete match</button>}</>}
        </div>
      </details>
    })}</div>}
  </>
}
