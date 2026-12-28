// Optional check-ins: while the app is open, people who said yes tell Aruld's Google Sheet "I'm using Stat Fiend".
// Only a random ID, their in-game name and the app version are sent. Never matches, stats or screenshots.
// The sheet only gives the list back to someone with the admin key, which isn't in this code.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { player, settings, updateSettings } from './store'

const CHECKIN_URL = process.env.STATS_CHECKIN_URL || 'https://script.google.com/macros/s/AKfycbzow143w6XZfasMnksOlDwXjaF4wkGyxCve73au2AeIzFQWlF-k92YQ-8CnkL7_uL-tvw/exec'
export const canShare = () => CHECKIN_URL !== ''
export const appVersion = (): string => JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).version

export async function checkIn() {
  const s = await settings(), name = await player()
  if (!canShare() || s.share !== true || !name) return
  const id = s.id ?? randomUUID()
  if (!s.id) await updateSettings({ id })
  await fetch(CHECKIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ id, name, version: appVersion() }) }).catch(() => {}) // offline: try again next time
}

export async function readUsers(key: string) {
  const res = await fetch(`${CHECKIN_URL}?key=${encodeURIComponent(key)}&t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!data) throw new Error('Couldn’t reach the Google Sheet. Check your internet and try again.')
  if (data.error) throw new TypeError(data.error === 'not allowed' ? 'The sheet didn’t accept that admin key.' : String(data.error))
  return data.users as { id: string; name: string; version: string; firstSeen: string; lastSeen: string; checkins: number }[]
}

let cache: { at: number; value: { latest: string | null; downloads: number | null } } | null = null
/** GitHub's own public count of installer downloads. Kept for ten minutes, because GitHub limits how often it can be asked. */
export async function releases() {
  if (cache && Date.now() - cache.at < 600_000) return cache.value
  const res = await fetch('https://api.github.com/repos/Arulddd/aruld-stats/releases?per_page=100', { signal: AbortSignal.timeout(15000) }).catch(() => null)
  const list = res?.ok ? await res.json().catch(() => null) : null
  if (!Array.isArray(list)) return cache?.value ?? { latest: null, downloads: null }
  const downloads = list.flatMap((r: any) => r.assets ?? []).filter((a: any) => /Setup\.exe$/.test(a.name)).reduce((t: number, a: any) => t + a.download_count, 0)
  cache = { at: Date.now(), value: { latest: list[0]?.tag_name?.replace(/^v/, '') ?? null, downloads } }
  return cache.value
}
