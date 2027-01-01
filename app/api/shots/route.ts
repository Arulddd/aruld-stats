import { markShots, openShot, setFolder, shotsView } from '@/lib/shots'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
/** What's new in the screenshots folder. With ?id=, the picture itself. */
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const id = new URL(req.url).searchParams.get('id')
    if (!id) return Response.json(await shotsView())
    const file = await openShot(id)
    return file ? new Response(new Uint8Array(file), { headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff' } }) : Response.json({ error: 'That screenshot has gone.' }, { status: 404 })
  } catch (e) { return failed(e) }
}
/** { folder } picks a folder, or stops looking if it's null. { done } and { not } say what happened to each picture. */
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const b = await req.json()
    if ('folder' in b) await setFolder(b.folder)
    if (b.done) await markShots(b.done, 'done')
    if (b.not) await markShots(b.not, 'not')
    return Response.json(await shotsView())
  } catch (e) { return failed(e) }
}
