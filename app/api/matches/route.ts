import { all, clean, remove, save, setSlots } from '@/lib/store'
import { myMatches } from '@/lib/sync'
import { countMap, needsRoom } from '@/lib/licence'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await myMatches()) } catch (e) { return failed(e) }
}
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const body = await req.json(), match = clean(body)
    // Editing a match that's already saved is always allowed.
    const old = typeof body.id === 'string' && (await all()).some(m => m.id === body.id) ? body.id as string : undefined
    if (!old) await needsRoom()
    const id = await save(match, old)
    if (!old) await countMap()
    return Response.json({ id })
  } catch (e) { return failed(e) }
}
/** { slots: { id: map number } } puts a series in the right order. */
export async function PUT(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const { slots } = await req.json()
    if (!slots || typeof slots !== 'object') throw new TypeError('Nothing to change.')
    return Response.json(await setSlots(slots))
  } catch (e) { return failed(e) }
}
export async function DELETE(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await remove(new URL(req.url).searchParams.get('id') ?? '')) } catch (e) { return failed(e) }
}
