'use client'
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'

type User = { id: string; name: string; version: string; firstSeen: string; lastSeen: string; checkins: number }
type Data = { users: User[]; me: string | null; latest: string | null; downloads: number | null }
const mins = (d: string) => (Date.now() - Date.parse(d)) / 60000
const ONLINE = 11 // they check in every five minutes, so this allows for one being missed
const older = (a: string, b: string) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false }
const ago = (d: string) => { const m = mins(d); return m < ONLINE ? 'Now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? 'day' : 'days'} ago` }

export default function Admin() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [find, setFind] = useState('')
  const load = useCallback(async () => {
    const res = await fetch('/api/admin').catch(() => null), body = await res?.json().catch(() => null)
    if (res?.ok && body?.users) { setData(body); setError('') } else setError(body?.error ?? 'The list couldn’t be loaded.')
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t) }, [load])
  if (!data) return <><h1>Admin</h1>{error ? <p className="alert" role="alert">{error} <button className="quiet" onClick={load}>Try again</button></p> : <p className="muted">Loading…</p>}</>
  const users = [...data.users].sort((a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen)), within = (m: number) => users.filter(u => mins(u.lastSeen) < m).length
  const behind = (u: User) => !!data.latest && older(u.version, data.latest)
  const tiles: [string, string | number][] = [['Online now', within(ONLINE)], ['Last 24 hours', within(1440)], ['Last 7 days', within(10080)], ['Everyone', users.length], ['Out of date', users.filter(behind).length], ['Installer downloads', data.downloads ?? '–']]
  const shown = users.filter(u => u.name.toLowerCase().includes(find.trim().toLowerCase()))
  return <>
    <h1>Admin</h1>
    {error && <p className="alert" role="alert">{error} Showing the last list that loaded.</p>}
    <dl className="tiles">{tiles.map(([label, value], i) => <div key={label} className={i ? 'tile' : 'tile first'}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section>
      <div className="row"><h2>Users</h2><label className="inline">Find<input value={find} onChange={e => setFind(e.target.value)} /></label></div>
      {!shown.length ? <p className="muted">{users.length ? 'Nobody by that name.' : 'Nobody has checked in yet.'}</p> : <div className="scroll"><table className="plain">
        <thead><tr>{['Name', 'Last seen', 'Version', 'First seen'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map(u => <tr key={u.id} className={u.id === data.me ? 'me' : ''}><th scope="row"><i className={mins(u.lastSeen) < ONLINE ? 'on' : 'off'} />{u.name}{u.id === data.me && ' (you)'}</th><td>{ago(u.lastSeen)}</td><td>{u.version}{behind(u) && <small>Out of date</small>}</td><td>{new Date(u.firstSeen).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td></tr>)}</tbody>
      </table></div>}
      <p className="muted">Refreshes every 30 seconds. Only people who agreed to share are listed. Installer downloads is GitHub’s count, which also includes automatic tests of each release.</p>
    </section>
  </>
}

/** Ctrl+Shift+A opens this. The key is checked by the Google Sheet, so opening it is no use to anyone else. */
export function AdminUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); setError(''); box.current?.showModal() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setBusy(true); setError('')
    const res = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: new FormData(form).get('key') }) }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (!res?.ok) return setError(body?.error ?? 'That didn’t work. Try again.')
    form.reset(); box.current?.close(); onUnlocked()
  }
  return <dialog ref={box} className="share unlock" aria-label="Admin"><form onSubmit={submit} className="stack">
    <h2>Admin</h2><label>Admin key<input name="key" type="password" autoComplete="off" required /></label>
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="row start"><button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Unlock'}</button><button type="button" className="quiet" onClick={() => box.current?.close()}>Cancel</button></div>
  </form></dialog>
}
