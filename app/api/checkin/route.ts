import { canShare, checkIn } from '@/lib/checkin'
import { settings, updateSettings } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
/** share is true, false, or null if they haven't been asked yet. */
export async function GET(req: Request) {
  return refuse(req) ?? Response.json({ available: canShare(), share: (await settings()).share ?? null })
}
/** With { share }, saves their choice. Either way, checks in if they've said yes. */
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const { share } = await req.json()
    if (typeof share === 'boolean') await updateSettings({ share })
    await checkIn()
    return Response.json({ ok: true })
  } catch (e) { return failed(e) }
}
