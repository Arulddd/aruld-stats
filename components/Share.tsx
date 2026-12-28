'use client'
import { useEffect, useRef, useState } from 'react'
import { Match, MODES } from '@/lib/types'
import { bestsHeld } from '@/lib/bests'
import { drawCard } from '@/lib/card'

export default function ShareButton({ match, matches, quiet }: { match: Match; matches: Match[]; quiet?: boolean }) {
  const file = ['stat-fiend', match.played_on, MODES[match.mode].label, match.map].filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return <SharePicture quiet={quiet} label="Share" file={file} draw={() => drawCard(match, bestsHeld(match, matches))} />
}
export function SharePicture({ label, file, draw, quiet }: { label: string; file: string; draw: () => Promise<Blob>; quiet?: boolean }) {
  const [open, setOpen] = useState(false)
  return <><button className={quiet ? 'quiet' : undefined} onClick={() => setOpen(true)}>{label}</button>
    {open && <ShareDialog label={label} file={file + '.png'} draw={draw} onClose={() => setOpen(false)} />}</>
}

function ShareDialog({ label, file, draw, onClose }: { label: string; file: string; draw: () => Promise<Blob>; onClose: () => void }) {
  const [make] = useState(() => draw) // drawn once, when opened
  const box = useRef<HTMLDialogElement>(null)
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null), [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    let url = '', gone = false
    box.current?.showModal()
    make().then(blob => { if (!gone) { url = URL.createObjectURL(blob); setCard({ blob, url }) } }, () => setError('The picture couldn’t be made. Close this and try again.'))
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [make])
  async function copy() {
    setBusy(true); setError(''); setNote('')
    const res = await fetch('/api/copy', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: card!.blob }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (res?.ok) setNote('Copied. Paste it into Discord with Ctrl+V.')
    else setError(body?.error ?? 'The picture couldn’t be copied. Save it instead.')
  }
  return <dialog ref={box} className="share" onClose={onClose} aria-label={label}>
    {card ? <img src={card.url} alt="Your share card" width={1200} height={675} /> : !error && <p className="muted">Making your card…</p>}
    {note && <p role="status">{note}</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="row start">
      {card && <><button className="primary" onClick={copy} disabled={busy}>{busy ? 'Copying…' : 'Copy picture'}</button><a className="button" href={card.url} download={file}>Save picture</a></>}
      <button className="quiet" onClick={() => box.current?.close()}>Close</button>
    </div>
  </dialog>
}
