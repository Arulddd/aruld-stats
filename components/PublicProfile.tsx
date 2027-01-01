'use client'
import { useEffect, useRef, useState } from 'react'
import { MODES, MODE_KEYS } from '@/lib/types'
import { PublicProfile, rate } from '@/lib/public'
import { fmt } from '@/lib/stats'
import type { ProfileApi } from './useProfile'

/** Asked once, the first time the app opens. Neither answer is picked for them, and it has to be answered. */
export function ProfileQuestion({ player, profile, onDone }: { player: string; profile: ProfileApi; onDone?: () => void }) {
  const box = useRef<HTMLDialogElement>(null), done = useRef(false), [busy, setBusy] = useState(false)
  // The cursor starts on the heading, so pressing Enter by accident doesn't choose for them.
  const show = () => { box.current?.showModal(); box.current?.querySelector('h2')?.focus() }
  useEffect(show, [])
  async function pick(open: boolean) {
    setBusy(true)
    if (await profile.choose(open)) { done.current = true; box.current?.close(); onDone?.() }
    setBusy(false)
  }
  return <dialog ref={box} className="share ask-public" aria-labelledby="ask-public" onCancel={e => e.preventDefault()} onClose={() => { if (!done.current) show() }}>
    <h2 id="ask-public" tabIndex={-1}>Do you want a public profile?</h2>
    <div className="warning"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M12 2.5 23 21.5H1z" fill="currentColor" /><path d="M12 9v6M12 17.2v2" stroke="#ffc24a" strokeWidth="2.2" /></svg>
      <p><b>If you choose public, anyone using Stat Fiend can search for you and see your stats.</b></p></div>
    <p><b>What they’d see:</b> your in-game name ({player}), your role, how many maps you’ve played, and your win rate, K/D and averages in each mode.</p>
    <p><b>What they’d never see:</b> your screenshots, your notes, single matches, or who you played with.</p>
    <p>The app works the same either way. You can change this at the bottom of the app, and going private deletes your profile.</p>
    {profile.error && <p className="alert" role="alert">{profile.error}</p>}
    <div className="two"><button type="button" disabled={busy} onClick={() => pick(true)}>Make it public</button><button type="button" disabled={busy} onClick={() => pick(false)}>Keep it private</button></div>
  </dialog>
}
/** The switch at the bottom of the app. Turning it on shows the full question again. */
export function ProfileSwitch({ profile, onAsk }: { profile: ProfileApi; onAsk: () => void }) {
  if (!profile.available || profile.choice === null) return null
  return <><label className="inline tick"><input type="checkbox" checked={profile.choice} onChange={e => (e.target.checked ? onAsk() : profile.choose(false))} />Public profile (anyone using Stat Fiend can see my stats)</label>
    {profile.removing && <span role="status">Your profile hasn’t been deleted yet. The app will keep trying while you’re online.</span>}
    {profile.error && <span role="alert">{profile.error}</span>}</>
}

const pc = (v: number | null) => (v == null ? '–' : fmt(v, 0) + '%')
/** Someone else's public profile. */
export default function PublicProfilePage({ who, onBack }: { who: PublicProfile; onBack: () => void }) {
  const s = who.stats, rec = (x: { w: number; l: number; d: number }) => `${x.w}-${x.l}${x.d ? '-' + x.d : ''}`
  const tiles = [{ label: 'Maps', value: String(s.maps), note: rec(s) + ' record' }, { label: 'Win rate', value: pc(rate(s)) }, ...(s.kd != null ? [{ label: 'K/D', value: fmt(s.kd, 2) }] : []), ...(s.role ? [{ label: 'Role', value: s.role }] : [])]
  return <>
    <button className="quiet back" onClick={onBack}>Back</button>
    <div className="who"><div><h1>{who.name}</h1><p className="muted">Public profile{who.updated && `, updated ${new Date(who.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`}</p></div></div>
    <dl className="tiles">{tiles.map(t => <div key={t.label} className={'tile four' + (t.label === 'Role' ? ' words' : '')}><dt>{t.label}</dt><dd>{t.value}</dd>{'note' in t && t.note && <dd className="delta">{t.note}</dd>}</div>)}</dl>
    {MODE_KEYS.map(k => { const m = s.modes[k]; return m && <section key={k}><h2>{MODES[k].label}</h2><div className="scroll"><table className="plain">
      <thead><tr>{['Maps', 'Record', 'Win rate', 'Kills', 'K/D', 'Score', ...MODES[k].columns.map(c => c.label)].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody><tr><td>{m.maps}</td><td>{rec(m)}</td><td>{pc(rate(m))}</td><td>{fmt(m.kills, 0)}</td><td>{fmt(m.kd, 2)}</td><td>{fmt(m.score, 0)}</td>{MODES[k].columns.map(c => <td key={c.key}>{fmt(m[c.key], c.key === 'obj_time' ? 0 : 1)}</td>)}</tr></tbody>
    </table></div></section> })}
    <p className="muted"><b>Name not verified.</b> Anyone can type any name into Stat Fiend, so this might not be who you think it is. The numbers are averages per map, from the maps they’ve added themselves.</p>
  </>
}
