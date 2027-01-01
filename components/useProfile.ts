'use client'
import { useCallback, useEffect, useState } from 'react'
import type { ProfileState } from '@/lib/publish'

/** Whether my profile is public. `stamp` changes whenever my stats or name do, so a public one is kept up to date. */
export function useProfile(stamp: string) {
  const [state, setState] = useState<ProfileState>({ available: false, choice: null, removing: false }), [error, setError] = useState('')
  const talk = useCallback(async (body?: object) => {
    const res = await fetch('/api/profile', body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const got = await res?.json().catch(() => null)
    if (res?.ok && got && 'choice' in got) { setState(got); return true }
    return false
  }, [])
  useEffect(() => { talk() }, [talk])
  const busy = state.choice === true || state.removing
  useEffect(() => {
    if (!busy || !stamp) return
    const soon = setTimeout(() => talk({}), 3000), often = setInterval(() => talk({}), 5 * 60_000)
    return () => { clearTimeout(soon); clearInterval(often) }
  }, [busy, stamp, talk])
  const choose = useCallback(async (open: boolean) => { const ok = await talk({ public: open }); setError(ok ? '' : 'Your choice wasn’t saved. Try again.'); return ok }, [talk])
  return { ...state, error, choose }
}
export type ProfileApi = ReturnType<typeof useProfile>
