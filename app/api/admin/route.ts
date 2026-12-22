import { canShare, readUsers, releases } from '@/lib/checkin'
import { adminKey, setAdminKey, settings } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  const key = await adminKey()
  if (!key || !canShare()) return Response.json({ enabled: false })
  if (new URL(req.url).searchParams.has('probe')) return Response.json({ enabled: true })
  try {
    const [users, info, s] = await Promise.all([readUsers(key), releases(), settings()])
    return Response.json({ enabled: true, users, me: s.id ?? null, ...info })
  } catch (e) { return failed(e) }
}
/** Saves the admin key on this PC, but only once the sheet has accepted it. */
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const key = String((await req.json()).key ?? '').trim()
    if (!key) throw new TypeError('Paste the admin key.')
    await readUsers(key)
    await setAdminKey(key)
    return Response.json({ ok: true })
  } catch (e) { return failed(e) }
}
