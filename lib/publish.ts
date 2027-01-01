// Puts my summary online if I've chosen a public profile, and takes it down if I go private. Nothing is sent before I've chosen public.
import { createHash, randomBytes } from 'node:crypto'
import { callProfiles, canShare } from './checkin'
import { PublicProfile, asPublic, summary } from './public'
import { all, player, settings, updateSettings } from './store'

/** id is this PC's own secret for its row in the sheet. While it's there, a profile may be online. */
export type ProfileState = { available: boolean; choice: boolean | null; removing: boolean }
export async function profileView(): Promise<ProfileState> {
  const p = (await settings()).profile
  return { available: canShare(), choice: p?.public ?? null, removing: p?.public === false && !!p.id }
}
let queue: Promise<unknown> = Promise.resolve()
/** One at a time, so going private can't be overtaken by an update that was already on its way. */
function inTurn<T>(fn: () => Promise<T>): Promise<T> { const job = queue.then(fn); queue = job.catch(() => {}); return job }

async function bring() {
  const p = (await settings()).profile
  if (!p || !canShare()) return
  const name = await player(), stats = p.public && name ? summary(await all()) : null
  if (!stats) { // private, or nothing to show
    if (!p.id) return
    await callProfiles({ remove: p.id })
    return updateSettings({ profile: { public: p.public } })
  }
  const sent = createHash('sha256').update(JSON.stringify([name, stats])).digest('hex').slice(0, 16)
  if (p.sent === sent) return
  // Saved first: if the app stops halfway, it still knows which row to take down.
  const id = p.id ?? randomBytes(16).toString('hex')
  if (!p.id) await updateSettings({ profile: { ...p, id } })
  await callProfiles({ put: { id, name, stats } })
  await updateSettings({ profile: { public: true, id, sent } })
}
export const syncProfile = () => inTurn(bring)
/** The choice is saved even if the internet is down. The app tries again each time it checks. */
export const chooseProfile = (open: boolean) => inTurn(async () => {
  const p = (await settings()).profile
  await updateSettings({ profile: { ...p, public: open } })
  await bring().catch(() => {})
})
export async function findProfiles(text: string): Promise<PublicProfile[]> {
  const q = text.trim().slice(0, 40)
  if (q.length < 2 || !canShare()) return []
  const { found } = await callProfiles({ find: q, me: (await settings()).profile?.id })
  return (Array.isArray(found) ? found : []).slice(0, 8).flatMap(x => asPublic(x) ?? [])
}
