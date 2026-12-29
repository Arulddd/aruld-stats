'use client'
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import type { Licence } from '@/lib/licence'

export function useLicence() {
  const [state, setState] = useState<Licence | null>(null)
  const load = useCallback(() => fetch('/api/licence').then(r => r.json()).then(d => { if (typeof d.on === 'boolean') setState(d) }).catch(() => {}), [])
  useEffect(() => { load() }, [load])
  const trial = !!state?.on && state.limited && !state.licensed
  return { state, load, trial, locked: trial && state!.used >= state!.limit }
}

export function KeyForm({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const key = new FormData(e.currentTarget).get('key')
    setBusy(true); setError('')
    const res = await fetch('/api/licence', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key }) }).catch(() => null), body = await res?.json().catch(() => null)
    setBusy(false)
    if (!res?.ok) return setError(body?.error ?? 'That didn’t work. Try again.')
    onDone()
  }
  return <form className="stack keyform" onSubmit={submit}>
    <label>Access key<textarea name="key" rows={3} placeholder="FIEND-" autoComplete="off" spellCheck={false} required /></label>
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="row start"><button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Unlock Stat Fiend'}</button></div>
  </form>
}

export function Locked({ state, onDone }: { state: Licence; onDone: () => void }) {
  return <section className="empty locked-add"><h1>You’ve used your {state.limit} free maps</h1>
    <p>Your matches and stats are still here to look at. To add more, you need an access key.</p>
    {state.problem && <p className="alert" role="alert">{state.problem}</p>}
    {state.buy && <p><a className="buy" href={state.buy} target="_blank" rel="noreferrer">Buy a key, £25</a> <span className="muted">{state.buy.replace(/^https:\/\/|\/?#.*$/g, '')}</span></p>}
    <KeyForm onDone={onDone} /></section>
}

/** At the bottom of the app: what's left of the trial, or who the key belongs to. */
export function LicenceNote({ state, onDone }: { state: Licence | null; onDone: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  if (!state?.on) return null
  if (state.licensed) return <span>Key: <b>{state.name}</b></span>
  return <>{state.limited && <span>Free trial: <b>{Math.min(state.used, state.limit)} of {state.limit}</b> maps used</span>}<button onClick={() => box.current?.showModal()}>Enter access key</button>
    <dialog ref={box} className="share unlock" aria-label="Access key"><h2>Unlock Stat Fiend</h2>
      {state.problem && <p className="alert" role="alert">{state.problem}</p>}
      {state.buy && <p><a className="buy" href={state.buy} target="_blank" rel="noreferrer">Buy a key, £25</a> <span className="muted">{state.buy.replace(/^https:\/\/|\/?#.*$/g, '')}</span></p>}
      <KeyForm onDone={() => { box.current?.close(); onDone() }} /><button className="quiet" onClick={() => box.current?.close()}>Cancel</button></dialog></>
}
