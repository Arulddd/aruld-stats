'use client'
import { useEffect, useState } from 'react'
import { Style, STYLES, asStyle } from '@/lib/styles'

/** Changes the look straight away, and remembers it on this PC. */
export default function StylePicker() {
  const [style, setStyle] = useState<Style>('original'), [error, setError] = useState('')
  useEffect(() => setStyle(asStyle(document.documentElement.dataset.style)), [])
  async function pick(next: Style) {
    setStyle(next); setError('')
    document.documentElement.dataset.style = next
    const res = await fetch('/api/style', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ style: next }) }).catch(() => null)
    if (!res?.ok) setError('That style wasn’t saved, so it’ll change back next time.')
  }
  return <><label className="inline">Style<select value={style} onChange={e => pick(e.target.value as Style)}>{Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>{error && <span role="alert">{error}</span>}</>
}
