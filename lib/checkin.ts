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

/** Talks to the key list in the same sheet. Adding and removing need the admin key; looking one up needs only the short key itself. */
async function keyList(body: object): Promise<{ ok?: true; key?: string }> {
  const res = await fetch(CHECKIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(25000), body: JSON.stringify(body) }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!data) throw new TypeError('Couldn’t check the key online. Check your internet and try again.')
  if (data.error === 'unknown key') throw new TypeError('That key isn’t valid. Check it was typed exactly.')
  if (data.error === 'bad check-in') throw new TypeError('admin' in body ? 'Your Google Sheet needs the new script before it can hold short keys.' : 'Short keys can’t be checked right now. Contact Aruld.')
  if (data.error) throw new TypeError(data.error === 'not allowed' ? 'The sheet didn’t accept your admin key.' : String(data.error))
  return data
}
export const publishKey = (admin: string, add: { code: string; key: string; name: string; id: string; made: string }) => keyList({ admin, add })
export const withdrawKey = (admin: string, remove: string) => keyList({ admin, remove })
export const findKey = async (code: string) => String((await keyList({ code })).key ?? '')

/** Team sync. `data` is already scrambled: see lib/sync.ts. */
export type TeamCall = { room: string; member: string; have?: Record<string, string>; put?: { rev: string; data: string }; create?: boolean; leave?: boolean }
export async function callTeam(team: TeamCall): Promise<{ id: string; rev: string; updated: string; data?: string }[]> {
  const res = await fetch(CHECKIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(60000), body: JSON.stringify({ team }) }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!data) throw new TypeError('Couldn’t reach your team. Check your internet and try again.')
  if (data.error === 'no team') throw new TypeError('No team uses that code. Check it was typed exactly.')
  if (data.error === 'team full') throw new TypeError('That team already has 8 players.')
  if (data.error === 'bad check-in') throw new TypeError('Team sync isn’t switched on yet. Try again later.')
  if (data.error || !Array.isArray(data.members)) throw new TypeError('Team sync isn’t working right now. Try again later.')
  return data.members
}

/** Public profiles. Only called with someone's stats once they've chosen to be public: see lib/publish.ts. */
export async function callProfiles(profile: { put: { id: string; name: string | null; stats: object } } | { remove: string } | { find: string; me?: string }): Promise<{ ok?: true; found?: unknown[] }> {
  const res = await fetch(CHECKIN_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(25000), body: JSON.stringify({ profile }) }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!data || data.error) throw new TypeError('Public profiles can’t be reached right now. Try again later.')
  return data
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
