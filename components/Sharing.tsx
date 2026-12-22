'use client'
import { useCallback, useEffect, useState } from 'react'

const send = (body: object) => fetch('/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
/** Whether this person lets Aruld see they're using the app. Nothing is sent until they've said yes. */
export function useSharing() {
  const [state, setState] = useState<{ available: boolean; share: boolean | null }>({ available: false, share: null })
  useEffect(() => { fetch('/api/checkin').then(r => r.json()).then(setState).catch(() => {}) }, [])
  useEffect(() => {
    if (!state.available || !state.share) return
    const t = setInterval(() => { send({}).catch(() => {}) }, 5 * 60_000)
    send({}).catch(() => {})
    return () => clearInterval(t)
  }, [state.available, state.share])
  const choose = useCallback((share: boolean) => { send({ share }).then(r => { if (r.ok) setState(s => ({ ...s, share })) }).catch(() => {}) }, [])
  return { ...state, choose }
}

export function SharingQuestion({ player, choose }: { player: string; choose: (share: boolean) => void }) {
  return <aside className="update ask" aria-label="Sharing">
    <p><b>Can Aruld see that you’re using Stat Fiend?</b> While it’s open, it would send your name ({player}), the app version and when you were last on. Never your matches, stats or screenshots. You can change this at the bottom of the app.</p>
    <button className="primary" onClick={() => choose(true)}>Yes, that’s fine</button>
    <button onClick={() => choose(false)}>No thanks</button>
  </aside>
}
