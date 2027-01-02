'use client'
import { useCallback, useEffect, useState } from 'react'
import { Match, MODES } from '@/lib/types'
import { fmt } from '@/lib/stats'
import { inOrder } from '@/lib/order'
import { toTop } from '@/components/Titlebar'
import Brand from '@/components/Brand'
import AddMatch, { EditMatch } from '@/components/AddMatch'
import { NewShots } from '@/components/Shots'
import { Found, useShots } from '@/components/useShots'
import Form from '@/components/Form'
import Prep from '@/components/Prep'
import { NewBadges } from '@/components/Badges'
import Goals, { GoalResults } from '@/components/Goals'
import Week from '@/components/Week'
import { useExtras } from '@/components/useExtras'
import Matches from '@/components/Matches'
import Team from '@/components/Team'
import { useTeam } from '@/components/useTeam'
import Finder from '@/components/Finder'
import Lobby from '@/components/Lobby'
import Admin, { AdminUnlock } from '@/components/Admin'
import { SharingQuestion, useSharing } from '@/components/Sharing'
import KeyDesk from '@/components/KeyDesk'
import { LicenceNote, Locked, useLicence } from '@/components/Licence'
import Profile from '@/components/Profile'
import PublicProfilePage, { ProfileQuestion, ProfileSwitch } from '@/components/PublicProfile'
import { useProfile } from '@/components/useProfile'
import type { PublicProfile } from '@/lib/public'
import { OpenPlayer } from '@/components/PlayerLink'
import { ME } from '@/lib/profile'
import Bests from '@/components/Bests'
import ShareButton from '@/components/Share'
import { NewBest, newBests } from '@/lib/bests'
import PlayerName from '@/components/PlayerName'
import Footer, { UpdateBanner } from '@/components/Updater'

const TABS = { form: 'Form', matches: 'Matches', prep: 'Prep', goals: 'Goals', week: 'Week', lobby: 'Lobby', team: 'Team', bests: 'Bests', profile: 'Profile' } as const
type Tab = keyof typeof TABS | 'add' | 'admin' | 'public'

export default function Page() {
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [player, setPlayer] = useState<string | null | undefined>(undefined)
  const [admin, setAdmin] = useState(false), sharing = useSharing(), extras = useExtras(), licence = useLicence()
  const [reopen, setReopen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('form')
  const [editing, setEditing] = useState<Match | null>(null)
  const [who, setWho] = useState<{ id: string; from: Tab | null }>({ id: ME, from: null })
  const [seen, setSeen] = useState<{ who: PublicProfile; from: Tab } | null>(null), [asking, setAsking] = useState(false)
  const [queue, setQueue] = useState({ left: 0, byHand: false }), queued = queue.left, [incoming, setIncoming] = useState<Found[]>([])
  const [hideBadges, setHideBadges] = useState(false)
  const [batch, setBatch] = useState<{ list: Match[]; open: boolean }>({ list: [], open: false })
  const [records, setRecords] = useState<(NewBest & { match: Match })[]>([])


  const load = useCallback(async () => {
    const res = await fetch('/api/matches').catch(() => null), data = await res?.json().catch(() => null)
    if (!res?.ok || !Array.isArray(data)) return setError(data?.error ?? 'The app has stopped. Close it and open it again.')
    setError('')
    setMatches(inOrder((data as Match[]).map(m => ({ ...m, players: [...m.players].sort((a, b) => a.position - b.position) }))))
  }, [])
  const own = matches?.filter(m => !m.shared)
  // Changes whenever something my teammates should see changes.
  const team = useTeam(load, own && player ? JSON.stringify([player, own.map(({ notes: _, ...m }) => m)]) : '')
  const shots = useShots(player ?? '', own, !!player && !!matches && !licence.locked)
  const onQueue = useCallback((left: number, byHand: boolean) => setQueue({ left, byHand }), []), onTaken = useCallback(() => setIncoming([]), [])
  const profile = useProfile(own && player ? JSON.stringify([player, own.map(({ notes: _, ...m }) => m)]) : '')
  useEffect(() => {
    load()
    fetch('/api/admin?probe').then(r => r.json()).then(d => setAdmin(d.enabled === true)).catch(() => {})
    fetch('/api/player').then(r => r.json()).then(d => { setPlayer(d.player ?? null); setReopen(!!d.reopen) }).catch(() => setPlayer(null))
  }, [load])


  if (player === undefined) return null
  if (player === null || renaming) return <PlayerName current={player} onSaved={n => { setPlayer(n); setRenaming(false) }} onCancel={player ? () => setRenaming(false) : undefined} />

  const openPlayer = (id: string) => { setWho(w => ({ id, from: tab === 'profile' ? w.from ?? 'profile' : tab })); setEditing(null); setTab('profile'); toTop() }
  const openPublic = (p: PublicProfile) => { setSeen(s => ({ who: p, from: tab === 'public' ? s?.from ?? 'form' : tab })); setEditing(null); setTab('public'); toTop() }
  const go = (t: Tab) => { setWho({ id: ME, from: null }); setEditing(null); setTab(t); toTop() }
  const addShots = (list: Found[]) => { if (!list.length) return; shots.collect(list); setIncoming(list); go('add') }
  const saved = async () => { await load(); go('matches') }
  const added = async (m: Match, more: boolean) => {
    const fresh = newBests(m, matches ?? []).map(b => ({ ...b, match: m }))
    // In a batch, a later map can beat a record set a minute ago: show only the one that stands.
    setRecords(old => [...old.filter(o => o.match.mode !== m.mode || !fresh.some(f => f.id === o.id)), ...fresh])
    setHideBadges(false)
    setBatch(b => ({ list: b.open ? [...b.list, m] : [m], open: more }))
    await Promise.all([load(), licence.load()])
    if (!more) go('matches')
  }
  const reorder = async (slots: Record<string, number>) => {
    const res = await fetch('/api/matches', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slots }) }).catch(() => null)
    if (!res?.ok) setError('The order wasn’t saved. Close the app, open it again and retry.')
    else await load()
  }
  const remove = async (m: Match) => {
    const res = await fetch('/api/matches?id=' + encodeURIComponent(m.id!), { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) setError('That match couldn’t be deleted. Close the app, open it again and retry.')
    else await load()
  }

  return <>
    <Finder matches={matches ?? []} myName={player} online={profile.available} onOpen={openPlayer} onOpenPublic={openPublic} />
    {profile.available && (profile.choice === null || asking) && <ProfileQuestion player={player} profile={profile} onDone={() => setAsking(false)} />}
    <header className="top">
      <Brand />
      <nav aria-label="Main">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map(t =>
          <button key={t} className="tab" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>{TABS[t]}</button>)}
        {admin && <button className="tab admin" aria-current={tab === 'admin' ? 'page' : undefined} onClick={() => go('admin')}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" strokeWidth="2" /><rect x="2.5" y="7" width="11" height="8" rx="1" fill="currentColor" /></svg>Admin</button>}
      </nav>
      <button className="primary" onClick={() => go('add')}>{queued ? `Add matches (${queued})` : 'Add matches'}</button>
    </header>
    <UpdateBanner />
    {reopen && <aside className="update"><p><b>One more step.</b> Close Stat Fiend and open it again to finish the update.</p></aside>}
    {sharing.available && sharing.share === null && <SharingQuestion player={player} choose={sharing.choose} />}
    {/* Not while something's half typed in, because opening these would lose it. */}
    {shots.found.length > 0 && !licence.locked && !editing && !queue.byHand && <NewShots shots={shots} onAdd={addShots} />}
    <OpenPlayer.Provider value={openPlayer}><main>
      {error && <p className="alert" role="alert">{error} <button className="quiet" onClick={load}>Try again</button></p>}
      {/* Kept alive while hidden, so looking at another tab doesn't lose a batch that's half checked. */}
      {tab === 'add' && !editing && licence.locked && <Locked state={licence.state!} onDone={licence.load} />}
      <div hidden={tab !== 'add' || !!editing || licence.locked}><AddMatch active={tab === 'add' && !editing && !licence.locked} existing={own ?? []} myName={player} onQueue={onQueue} shots={shots} incoming={incoming} onTaken={onTaken} onAddShots={addShots} onSaved={added} onDone={() => go('matches')} /></div>
      {extras.error && <p className="alert" role="alert">{extras.error}</p>}
      <div className="callouts">
      {tab === 'matches' && !editing && matches && !hideBadges && <NewBadges matches={matches} added={batch.list} onSee={() => go('profile')} onClose={() => setHideBadges(true)} />}
      {tab === 'matches' && !editing && <GoalResults added={batch.list} goals={extras.goals} onClose={() => setBatch({ list: [], open: false })} />}
      {tab === 'matches' && !editing && records.length > 0 && <aside className="records" role="status">
        <h2>New personal best{records.length > 1 && 's'}</h2>
        <ul>{records.map(r => <li key={r.match.mode + r.id}><b>{fmt(r.value, r.dp)}</b><span>{r.label}, {MODES[r.match.mode].label}{r.match.map && ' on ' + r.match.map}<small>Your best was {fmt(r.before, r.dp)}</small></span><ShareButton match={r.match} matches={matches ?? []} /></li>)}</ul>
        <button className="quiet" onClick={() => setRecords([])}>Close</button>
      </aside>}
      </div>
      {editing ? <EditMatch key={editing.id} match={editing} existing={own ?? []} myName={player} onSaved={saved} onCancel={() => go('matches')} />
        : tab === 'add' ? null
        : tab === 'admin' ? <><Admin /><KeyDesk /></>
        : tab === 'public' && seen ? <PublicProfilePage who={seen.who} onBack={() => go(seen.from)} />
        : tab === 'team' ? <Team team={team} />
        : !matches ? !error && <p className="muted">Loading your matches…</p>
        : !matches.length ? <section className="empty"><h1>No matches yet</h1><p>Upload a scoreboard and your form starts here.</p><button className="primary" onClick={() => go('add')}>Add matches</button></section>
        : tab === 'form' ? <Form matches={matches} goals={extras.goals} onGoals={() => go('goals')} />
        : tab === 'matches' ? <Matches matches={matches} onEdit={m => { setEditing(m); setTab('matches') }} onDelete={remove} onOrder={reorder} />
        : tab === 'prep' ? <Prep matches={matches} extras={extras} />
        : tab === 'goals' ? <Goals matches={matches} extras={extras} />
        : tab === 'week' ? <Week matches={matches} />
        : tab === 'lobby' ? <Lobby matches={matches} />
        : tab === 'bests' ? <Bests matches={matches} />
        : <Profile key={who.id} matches={matches} id={who.id} myName={player} onBack={who.from ? () => go(who.from!) : undefined} />}
    </main></OpenPlayer.Provider>
    <AdminUnlock onUnlocked={() => { setAdmin(true); go('admin') }} />
    <Footer licence={<LicenceNote state={licence.state} onDone={licence.load} />} sharing={sharing} profile={<ProfileSwitch profile={profile} onAsk={() => setAsking(true)} />} player={player} onRename={() => setRenaming(true)} />
  </>
}
