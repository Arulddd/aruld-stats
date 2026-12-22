'use client'
import { useCallback, useEffect, useState } from 'react'
import { Match } from '@/lib/types'
import { byDate } from '@/lib/stats'
import AddMatch from '@/components/AddMatch'
import Form from '@/components/Form'
import Matches from '@/components/Matches'
import Lobby from '@/components/Lobby'
import PlayerName from '@/components/PlayerName'
import Footer, { UpdateBanner } from '@/components/Updater'

const TABS = { form: 'Form', matches: 'Matches', lobby: 'Lobby' } as const
type Tab = keyof typeof TABS | 'add'

export default function Page() {
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [player, setPlayer] = useState<string | null | undefined>(undefined)
  const [renaming, setRenaming] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('form')
  const [editing, setEditing] = useState<Match | null>(null)


  const load = useCallback(async () => {
    const res = await fetch('/api/matches').catch(() => null), data = await res?.json().catch(() => null)
    if (!res?.ok || !Array.isArray(data)) return setError(data?.error ?? 'The app has stopped. Close it and open it again.')
    setError('')
    setMatches((data as Match[]).map(m => ({ ...m, players: [...m.players].sort((a, b) => a.position - b.position) })).sort(byDate))
  }, [])
  useEffect(() => {
    load()
    fetch('/api/player').then(r => r.json()).then(d => setPlayer(d.player ?? null)).catch(() => setPlayer(null))
  }, [load])


  if (player === undefined) return null
  if (player === null || renaming) return <PlayerName current={player} onSaved={n => { setPlayer(n); setRenaming(false) }} onCancel={player ? () => setRenaming(false) : undefined} />

  const go = (t: Tab) => { setEditing(null); setTab(t) }
  const saved = async () => { await load(); go('matches') }
  const remove = async (m: Match) => {
    const res = await fetch('/api/matches?id=' + encodeURIComponent(m.id!), { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) setError('That match couldn’t be deleted. Close the app, open it again and retry.')
    else await load()
  }

  return <>
    <header className="top">
      <img className="brand" src="/logo.webp" alt="Aruld" width={736} height={404} />
      <nav aria-label="Main">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map(t =>
          <button key={t} className="tab" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>{TABS[t]}</button>)}
      </nav>
      <button className="primary" onClick={() => go('add')}>Add match</button>
    </header>
    <UpdateBanner />
    <main>
      {error && <p className="alert" role="alert">{error} <button className="quiet" onClick={load}>Try again</button></p>}
      {tab === 'add' ? <AddMatch key={editing?.id ?? 'new'} initial={editing} existing={matches ?? []} myName={player} onSaved={saved} onCancel={() => go('matches')} />
        : !matches ? !error && <p className="muted">Loading your matches…</p>
        : !matches.length ? <section className="empty"><h1>No matches yet</h1><p>Upload a scoreboard and your form starts here.</p><button className="primary" onClick={() => go('add')}>Add match</button></section>
        : tab === 'form' ? <Form matches={matches} />
        : tab === 'matches' ? <Matches matches={matches} onEdit={m => { setEditing(m); setTab('add') }} onDelete={remove} />
        : <Lobby matches={matches} />}
    </main>
    <Footer player={player} onRename={() => setRenaming(true)} />
  </>
}
