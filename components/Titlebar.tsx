'use client'
import { useEffect, useState } from 'react'
import { Style, STYLES, lookAttrs } from '@/lib/styles'

type Overlay = EventTarget & { visible: boolean }
/** Scrolls back to the top, wherever the scrolling happens (see data-titlebar in globals.css). */
export const toTop = () => { document.body.scrollTo(0, 0); window.scrollTo(0, 0) }

/** The strip along the top: the style and dark mode controls, and the part you drag the window by. Windows draws its own buttons at the far right. */
export default function Titlebar(props: { style: Style; dark: boolean }) {
  const [look, setLook] = useState(props), [error, setError] = useState('')
  async function change(next: { style: Style; dark: boolean }) {
    setLook(next); setError('')
    for (const [k, v] of Object.entries(lookAttrs(next.style, next.dark))) v === undefined ? document.documentElement.removeAttribute(k) : document.documentElement.setAttribute(k, v)
    const res = await fetch('/api/style', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) }).catch(() => null)
    if (!res?.ok) setError('Not saved, so this will change back next time.')
  }
  useEffect(() => {
    const overlay = (navigator as Navigator & { windowControlsOverlay?: Overlay }).windowControlsOverlay
    if (!overlay) return
    const fit = () => { document.documentElement.toggleAttribute('data-titlebar', overlay.visible) }
    fit()
    overlay.addEventListener('geometrychange', fit)
    return () => overlay.removeEventListener('geometrychange', fit)
  }, [])
  return <div className="titlebar"><div className="look">
    {error && <span role="alert">{error}</span>}
    <label>Style<select value={look.style} onChange={e => change({ ...look, style: e.target.value as Style })}>{Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <button type="button" role="switch" aria-checked={look.dark} onClick={() => change({ ...look, dark: !look.dark })}>Dark mode<i aria-hidden="true" /></button>
  </div></div>
}
