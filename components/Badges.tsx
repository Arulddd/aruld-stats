'use client'
import { CSSProperties } from 'react'
import { Match } from '@/lib/types'
import { fmt } from '@/lib/stats'
import { Badge, ROLE_MAPS, badges, newBadges, role } from '@/lib/awards'
import { ME, Outing } from '@/lib/profile'
import { shortDate } from './Form'

const Mark = ({ b }: { b: Badge }) => <i className={`mark${b.times ? '' : ' locked'}${b.rare ? ' rare' : ''}`} aria-hidden="true"><b>{b.mark}</b></i>

export function RoleBox({ os, mine }: { os: Outing[]; mine: boolean }) {
  const r = role(os)
  if (!r) return <section><h2>Role</h2><p className="muted">This needs {ROLE_MAPS} maps with teammates’ stats to compare with.</p></section>
  const bars = [['Kills', r.kills], ['Objective', r.objective]] as const, widest = Math.max(50, ...bars.map(b => Math.abs(b[1])))
  return <section><h2>Role</h2><p className="rolename">{r.name}</p><p>{mine ? r.what.replace('their teammates', 'your teammates') : r.what}</p>
    <ul className="versus">{bars.map(([label, v]) => <li key={label}><span>{label}</span><i className={v < 0 ? 'under' : ''} style={{ '--w': (50 * Math.abs(v)) / widest + '%' } as CSSProperties} /><b>{Math.round(v) === 0 ? 'Level' : `${v > 0 ? '+' : '−'}${fmt(Math.abs(v), 0)}%`}</b></li>)}</ul>
    <p className="muted">Compared with {mine ? 'your' : 'their'} teammates over {r.maps} maps, in every mode.</p></section>
}

export function BadgeList({ matches, id }: { matches: Match[]; id: string }) {
  const mine = id === ME, all = badges(matches, id), got = all.filter(b => b.times), left = all.filter(b => !b.times)
  const item = (b: Badge) => <li key={b.id} className={b.times ? '' : 'locked'}><Mark b={b} /><span><b>{b.name}{b.times > 1 && <em>×{b.times}</em>}</b><small>{b.what}</small><small>{b.first ? `First on ${shortDate(b.first.played_on)}` : b.soFar ?? 'Not earned yet'}</small></span></li>
  return <section><div className="row"><h2>Badges</h2><span className="muted">{got.length} of {all.length}</span></div>
    {!got.length && <p className="muted">No badges yet.</p>}
    {/* Other players only show what they've earned. Yours also show what's left to get. */}
    <ul className="badges">{got.map(item)}{mine && left.map(item)}</ul>
    {!mine && <p className="muted">From the maps you’ve added. K/D badges need deaths, which the scoreboard only shows for you.</p>}
  </section>
}

export function NewBadges({ matches, added, onSee, onClose }: { matches: Match[]; added: Match[]; onSee: () => void; onClose: () => void }) {
  const list = newBadges(matches, added, ME)
  return list.length > 0 && <aside className="records" role="status"><h2>New badge{list.length > 1 && 's'}</h2>
    <ul>{list.map(b => <li key={b.id}><Mark b={b} /><span>{b.name}<small>{b.what}</small></span></li>)}</ul>
    <button onClick={onSee}>See all badges</button> <button className="quiet" onClick={onClose}>Close</button></aside>
}
