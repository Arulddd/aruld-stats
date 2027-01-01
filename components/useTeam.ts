'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Match } from '@/lib/types'
import type { TeamState } from '@/lib/sync'
import { byDate } from '@/lib/stats'

export type TeamData = TeamState & { matches: Match[] }
export type TeamApi = { data: TeamData | null; busy: boolean; error: string; act: (action: 'create' | 'join' | 'leave' | 'sync', code?: string) => Promise<boolean> }
const tidy = (d: TeamData): TeamData => ({ ...d, matches: d.matches.map(m => ({ ...m, players: [...m.players].sort((a, b) => a.position - b.position) })).sort(byDate) })

/** Keeps the team up to date: when the app opens, when you come back to it, every ten minutes, and whenever your matches change. */
export function useTeam(onChange: () => void, stamp: string): TeamApi {
  const [data, setData] = useState<TeamData | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const last = useRef(0), changed = useRef(onChange), code = data?.code ?? null
  changed.current = onChange
  const act = useCallback(async (action: string, given?: string) => {
    setBusy(true); last.current = Date.now()
    const res = await fetch('/api/team', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, code: given }) }).catch(() => null), body = await res?.json().catch(() => null)
    setBusy(false)
    if (!res?.ok || !Array.isArray(body?.matches)) { setError(body?.error ?? 'The app has stopped. Close it and open it again.'); return false }
    setError(''); setData(tidy(body)); changed.current()
    return true
  }, [])
  // What's already on this PC, straight away. Also after any change to my own matches.
  useEffect(() => { if (stamp) fetch('/api/team').then(r => r.json()).then(d => { if (Array.isArray(d.matches)) setData(tidy(d)) }).catch(() => {}) }, [stamp])
  useEffect(() => {
    if (!code) return
    const t = setTimeout(() => act('sync'), 1500) // a moment later, so a batch of saves goes up together
    return () => clearTimeout(t)
  }, [code, stamp, act])
  useEffect(() => {
    if (!code) return
    const again = () => { if (Date.now() - last.current > 2 * 60_000) act('sync') }, t = setInterval(again, 10 * 60_000)
    window.addEventListener('focus', again)
    return () => { clearInterval(t); window.removeEventListener('focus', again) }
  }, [code, act])
  return { data, busy, error, act }
}
