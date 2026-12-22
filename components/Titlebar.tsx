'use client'
import { useEffect, useState } from 'react'

type Overlay = EventTarget & { visible: boolean }
/** Scrolls back to the top, wherever the scrolling happens (see data-titlebar in globals.css). */
export const toTop = () => { document.body.scrollTo(0, 0); window.scrollTo(0, 0) }

/** The strip you drag the window by. Windows draws its own minimise, maximise and close buttons on top of it. */
export default function Titlebar() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const overlay = (navigator as Navigator & { windowControlsOverlay?: Overlay }).windowControlsOverlay
    if (!overlay) return
    const look = () => { setOn(overlay.visible); document.documentElement.toggleAttribute('data-titlebar', overlay.visible) }
    look()
    overlay.addEventListener('geometrychange', look)
    return () => overlay.removeEventListener('geometrychange', look)
  }, [])
  return on ? <div className="titlebar" aria-hidden="true" /> : null
}
