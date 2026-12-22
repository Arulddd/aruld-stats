'use client'
import { useEffect, useState } from 'react'

type Result = { error?: string; cancelled?: boolean }
type Found = { version: string; manual: boolean }
type Bridge = { version: () => Promise<string>; check: () => Promise<Found | null>; update: () => Promise<Result>; updateFromZip: () => Promise<Result> }
declare global { interface Window { aruldApp?: Bridge } }

const failed = (): Result => ({ error: 'The update didn’t install. Nothing has changed.' })

/** Checks when the app opens, every five minutes, and when you come back to the window. Offers the update at the top of the page. */
export function UpdateBanner() {
  const [found, setFound] = useState<Found | null>(null), [later, setLater] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    let last = 0
    const look = () => {
      if (Date.now() - last < 60_000) return // clicking in and out shouldn't pester GitHub
      last = Date.now()
      window.aruldApp?.check().then(f => f && setFound(f)).catch(() => {})
    }
    look()
    const t = setInterval(look, 5 * 60_000)
    window.addEventListener('focus', look)
    return () => { clearInterval(t); window.removeEventListener('focus', look) }
  }, [])
  if (!found || later === found.version) return null
  async function update() {
    setBusy(true); setError('')
    const r = await window.aruldApp!.update().catch(failed)
    if (r.error || r.cancelled) { setBusy(false); setError(r.error ?? '') }
  }
  return <aside className="update" aria-label="Update">
    <p><b>Version {found.version} is ready.</b> {found.manual ? 'This one needs the full installer.' : 'It takes a few seconds, and your matches aren’t touched.'}</p>
    <button className="primary" onClick={update} disabled={busy}>{busy ? 'Updating…' : found.manual ? 'Get the installer' : 'Update now'}</button>
    <button className="quiet" onClick={() => setLater(found.version)} disabled={busy}>Later</button>
    {error && <p className="alert" role="alert">{error}</p>}
  </aside>
}

export default function Footer({ player, onRename }: { player: string; onRename: () => void }) {
  const [version, setVersion] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { window.aruldApp?.version().then(setVersion) }, [])
  async function fromZip() {
    setBusy(true); setError('')
    const r = await window.aruldApp!.updateFromZip().catch(failed)
    if (r.error || r.cancelled) { setBusy(false); setError(r.error ?? '') }
  }
  return <footer className="foot">
    <span>Tracking <b>{player}</b></span>
    <button onClick={onRename}>Change name</button>
    {version && <><span>Version {version}</span>
    <button className="quiet" onClick={fromZip} disabled={busy}>{busy ? 'Updating…' : 'Update from zip'}</button></>}
    {error && <p className="alert" role="alert">{error}</p>}
  </footer>
}
