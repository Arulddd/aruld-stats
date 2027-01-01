'use client'
import { FormEvent, useEffect, useState } from 'react'
import type { Made } from '@/lib/licence'

type Desk = { code: string | null; live: boolean; limited: boolean; other: boolean; keys: Made[]; made?: Made }
/** Copies without the clipboard permission, which the app window doesn't give. */
function copyText(text: string) {
  const t = document.createElement('textarea')
  t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'
  document.body.append(t); t.select()
  const ok = document.execCommand('copy'); t.remove()
  return ok
}
function Copy({ text, label }: { text: string; label: string }) {
  const [said, setSaid] = useState('')
  return <button type="button" onClick={() => { setSaid(copyText(text) ? 'Copied' : 'Couldn’t copy'); setTimeout(() => setSaid(''), 2000) }}>{said || label}</button>
}

export default function KeyDesk() {
  const [desk, setDesk] = useState<Desk | null>(null), [error, setError] = useState(''), [find, setFind] = useState(''), [busy, setBusy] = useState(false), [going, setGoing] = useState<string | null>(null)
  async function talk(body?: object) {
    setBusy(true)
    const res = await fetch('/api/admin/keys', body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null), got = await res?.json().catch(() => null)
    setBusy(false)
    if (res?.ok && got?.keys) { setDesk(got); setError(''); return true }
    setError(got?.error ?? 'The app didn’t answer. Close it and open it again.'); return false
  }
  useEffect(() => { talk() }, [])
  async function make(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    if (await talk({ name: f.get('name'), email: f.get('email') })) form.reset()
  }
  const shown = desk?.keys.filter(k => (k.name + ' ' + k.email).toLowerCase().includes(find.trim().toLowerCase())) ?? []
  return <section><h2>Access keys</h2>
    {error && <p className="alert" role="alert">{error}</p>}
    {desk?.other && <p className="alert" role="alert">{desk.code ? 'The keys made on this PC won’t work, because the app is set to a different setup code.' : 'This PC doesn’t have the signing file. Put your backup of signing.json in the AruldStats folder.'}</p>}
    {!desk ? null : !desk.code ? !desk.other && <><p>Do this once. It makes the secret file that signs your keys, and keeps it on this PC.</p><button className="primary" onClick={() => talk({ setup: true })}>Set up access keys</button></> : <>
      {!desk.live && !desk.other && <div className="notes setup"><p><b>Keys aren’t switched on yet.</b> Send this setup code to whoever builds the app. It’s safe to share. You can make keys now, ready for when it’s on.</p><p className="row start"><code>{desk.code}</code><Copy text={desk.code} label="Copy setup code" /></p></div>}
      {desk.live && !desk.limited && <div className="notes setup"><p><b>Keys work now, but the 5-map limit isn’t on yet.</b> Send your friends their keys first. They enter them with the Enter access key button at the bottom of the app.</p></div>}
      <form className="goalform" onSubmit={make}><label>Who is it for?<input name="name" maxLength={40} autoComplete="off" required /></label><label>Their email (optional)<input name="email" type="email" maxLength={120} autoComplete="off" /></label><button className="primary" disabled={busy}>{busy ? 'Working…' : 'Make a key'}</button></form>
      {desk.made && <div className="newkey" role="status"><p><b>Key for {desk.made.name}</b></p><code>{desk.made.short}</code><Copy text={desk.made.short ?? desk.made.key} label="Copy key" /></div>}
      {desk.keys.length > 0 && <><div className="row keyfind"><span className="muted">{desk.keys.length} made</span><label className="inline">Find<input value={find} onChange={e => setFind(e.target.value)} /></label></div>
        <div className="scroll"><table className="plain"><thead><tr>{['For', 'Email', 'Made', 'Key', ''].map((h, i) => <th scope="col" key={i}>{h || <span className="sr">Actions</span>}</th>)}</tr></thead>
          <tbody>{shown.map(k => <tr key={k.id}><th scope="row">{k.name}</th><td>{k.email || '–'}</td><td>{new Date(k.made + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>{k.short ?? `Long key ${k.id}`}</td><td><span className="row start">{going === k.id ? <><button type="button" disabled={busy} onClick={async () => { if (await talk({ remove: k.id })) setGoing(null) }}>{busy ? 'Removing…' : 'Yes, remove'}</button><button type="button" onClick={() => setGoing(null)}>Keep</button></> : <><Copy text={k.short ?? k.key} label="Copy key" /><button type="button" onClick={() => setGoing(k.id)}>Remove</button></>}</span></td></tr>)}</tbody></table></div><p className="muted">Removing a key stops it being entered on another PC, except for the older long keys. Anyone who has already unlocked the app stays unlocked.</p></>}
      <p className="muted">Back up signing.json and keys.json from the AruldStats folder in your user folder. Without signing.json you can’t make more keys. Never send it to anyone.</p></>}
  </section>
}
