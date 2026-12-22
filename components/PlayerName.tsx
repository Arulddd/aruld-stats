'use client'
import { FormEvent, useState } from 'react'

export default function PlayerName({ current, onSaved, onCancel }: { current: string | null; onSaved: (name: string) => void; onCancel?: () => void }) {
  const [name, setName] = useState(current ?? ''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    const res = await fetch('/api/player', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: name }) }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (res?.ok) onSaved(body.player)
    else setError(body?.error ?? 'Your name wasn’t saved. Close the app, open it again and retry.')
  }
  return <main className="welcome">
    <img src="/logo.webp" alt="Aruld Stats" width={736} height={404} />
    <h1>What’s your Call of Duty name?</h1>
    <p>The app looks for this name on every scoreboard you upload. That’s how it knows which player is you and whose stats to track.</p>
    <form onSubmit={submit} className="stack">
      <label>In-game name<input value={name} onChange={e => setName(e.target.value)} maxLength={40} autoFocus spellCheck={false} autoComplete="off" aria-describedby="name-help" /></label>
      <p id="name-help" className="muted">Type it exactly as it appears on the scoreboard, without your clan tag. It stays on this PC, and you can change it later.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="row start"><button className="primary" disabled={busy || !name.trim()}>{busy ? 'Saving…' : current ? 'Save name' : 'Start tracking'}</button>
        {onCancel && <button type="button" className="quiet" onClick={onCancel}>Cancel</button>}</div>
    </form>
  </main>
}
