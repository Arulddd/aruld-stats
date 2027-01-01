'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Shot, ShotsState } from '@/lib/shots'
import { Match } from '@/lib/types'
import { readShot, sameMatch } from './AddMatch'

export type Found = { id: string; file: File; match?: Match; warnings?: string[] }
const post = (body: object) => fetch('/api/shots', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const openFile = async (s: Shot) => { const r = await fetch('/api/shots?id=' + s.id).catch(() => null); return r?.ok ? new File([await r.blob()], s.name, { lastModified: s.at }) : null }

/** Looks in the screenshots folder while the app is the window in front. It never reads pictures in the background, so it can't slow a game down. */
export function useShots(myName: string, existing: Match[] | undefined, on: boolean) {
  const [state, setState] = useState<ShotsState>({ folder: null, missing: false, fresh: [], odd: [] }), [found, setFound] = useState<Found[]>([]), [error, setError] = useState('')
  const busy = useRef(false), known = useRef(new Set<string>()), spell = useRef(0)
  const take = useCallback(async (res: Response | null) => { const d = await res?.json().catch(() => null); if (res?.ok && d && 'folder' in d) { setState(d); return d as ShotsState } setError(d?.error ?? ''); return null }, [])

  const look = useCallback(async () => {
    if (busy.current || !document.hasFocus()) return
    busy.current = true
    const mine = spell.current
    try {
      const s = await take(await fetch('/api/shots').catch(() => null))
      for (const shot of s?.fresh ?? []) {
        if (known.current.has(shot.id)) continue
        if (!document.hasFocus() || mine !== spell.current) break
        const file = await openFile(shot)
        if (!file) continue
        const out = await readShot(file, myName).catch(e => ({ not: (e as { status?: number }).status }))
        if (mine !== spell.current) break
        if (!('not' in out)) { known.current.add(shot.id); setFound(f => [...f, { id: shot.id, file, ...out }]) }
        else if (out.not === 422 || out.not === 415) { known.current.add(shot.id); await take(await post({ not: [shot.id] }).catch(() => null)) }
        else break // the app itself had a problem, so try this one again next time
      }
    } finally { busy.current = false }
  }, [myName, take])
  useEffect(() => {
    if (!on) return
    look()
    const t = setInterval(look, 10_000)
    window.addEventListener('focus', look)
    return () => { clearInterval(t); window.removeEventListener('focus', look) }
  }, [on, look, state.folder])

  const choose = useCallback(async (folder: string | null) => { spell.current++; known.current.clear(); setFound([]); setError(''); return !!(await take(await post({ folder }).catch(() => null))) }, [take])
  const done = useCallback((ids: string[]) => { ids.forEach(i => known.current.add(i)); setFound(f => f.filter(x => !ids.includes(x.id))); post({ done: ids }).then(take).catch(() => {}) }, [take])
  /** Hands them to Add matches. They only count as dealt with once each one is saved or skipped. */
  const collect = (list: Found[]) => setFound(f => f.filter(x => !list.some(y => y.id === x.id)))
  const openOdd = async () => (await Promise.all(state.odd.map(async s => { const file = await openFile(s); return file ? [{ id: s.id, file }] : [] }))).flat()

  // Ones already saved, from dropping the same picture in by hand.
  const old = existing ? found.filter(f => existing.some(m => sameMatch(m, f.match!))).map(f => f.id).join() : ''
  useEffect(() => { if (old) done(old.split(',')) }, [old, done])
  return { state, found: old ? found.filter(f => !old.includes(f.id)) : found, error, choose, done, collect, openOdd }
}
export type ShotsApi = ReturnType<typeof useShots>
