'use client'
import { useCallback, useEffect, useState } from 'react'
import type { Extras } from '@/lib/store'
import type { Goal } from '@/lib/insights'

export type ExtrasApi = { goals: Goal[]; notes: Record<string, string>; error: string; saveGoals: (g: Goal[]) => Promise<boolean>; saveNote: (key: string, note: string) => Promise<boolean> }
/** Goals and map notes, saved on this PC. */
export function useExtras(): ExtrasApi {
  const [data, setData] = useState<Extras>({ goals: [], notes: {} }), [error, setError] = useState('')
  const talk = useCallback(async (body?: object) => {
    const res = await fetch('/api/extras', body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const got = await res?.json().catch(() => null)
    if (res?.ok && got?.goals) { setData(got); setError(''); return true }
    setError(got?.error ?? 'Your goals and map notes couldn’t be reached. Close the app and open it again.')
    return false
  }, [])
  useEffect(() => { talk() }, [talk])
  return { ...data, error, saveGoals: goals => talk({ goals }), saveNote: (key, note) => talk({ key, note }) }
}
