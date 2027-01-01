'use client'
import { ReactNode, useEffect, useState } from 'react'

type Result = { error?: string; cancelled?: boolean }
type Found = { version: string; manual: boolean }
type Bridge = { folder?: (from?: string) => Promise<string | null>; version: () => Promise<string>; check: () => Promise<Found | null>; update: () => Promise<Result> }
declare global { interface Window { aruldApp?: Bridge } }

const failed = (): Result => ({ error: 'The update didn’t install. Nothing has changed.' })

const FOUND = 'stat-fiend-update'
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
    const show = (e: Event) => { setFound((e as CustomEvent<Found>).detail); setLater(''); setError('') } // from the button at the bottom
    window.addEventListener('focus', look)
    window.addEventListener(FOUND, show)
    return () => { clearInterval(t); window.removeEventListener('focus', look); window.removeEventListener(FOUND, show) }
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

function CheckButton({ version }: { version: string }) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState('')
  async function check() {
    setBusy(true); setSaid('')
    const found = await window.aruldApp!.check().catch(() => null)
    if (found) {
      window.dispatchEvent(new CustomEvent(FOUND, { detail: found }))
      window.scrollTo({ top: 0 })
      setSaid(`Version ${found.version} is ready, at the top of the page.`)
    } else {
      // The app's own check says nothing when it fails, so ask GitHub again before saying all is well.
      const latest = await fetch('/api/latest').then(r => r.json()).then(d => d.version as string | null).catch(() => null)
      const [a, b] = [latest ?? '0.0.0', version].map(v => v.split('.').reduce((t, n) => t * 10000 + Number(n), 0))
      setSaid(!latest ? 'Couldn’t reach GitHub. Check your internet and try again.' : a > b ? `Version ${latest} is out, but the app couldn’t fetch it. Close the app, open it and try again.` : 'You’re up to date.')
    }
    setBusy(false)
  }
  return <><button onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Check for updates'}</button><span role="status">{said}</span></>
}

export default function Footer({ player, onRename, sharing, licence, profile }: { licence: ReactNode; profile: ReactNode; player: string; onRename: () => void; sharing: { available: boolean; share: boolean | null; choose: (v: boolean) => void } }) {
  const [version, setVersion] = useState('')
  useEffect(() => { window.aruldApp?.version().then(setVersion) }, [])
  return <footer className="foot">
    <span>Tracking <b>{player}</b></span>
    <button onClick={onRename}>Change name</button>
    {licence}
    {version && <span>Version {version}</span>}
    {version && <CheckButton version={version} />}
    <span className="credit">Developed by <img src="/logo.webp" alt="Aruld" width={736} height={404} /></span>
    <span>The only official site is <a href="https://statfiend.net/" target="_blank" rel="noreferrer">statfiend.net</a></span>
    {sharing.available && sharing.share !== null && <label className="inline tick"><input type="checkbox" checked={sharing.share} onChange={e => sharing.choose(e.target.checked)} />Let Aruld see I’m using the app (name, version and when)</label>}
    {profile}
  </footer>
}
