import { all, clean, remove, save } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await all()) } catch (e) { return failed(e) }
}
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const body = await req.json()
    return Response.json({ id: await save(clean(body), typeof body.id === 'string' ? body.id : undefined) })
  } catch (e) { return failed(e) }
}
export async function DELETE(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await remove(new URL(req.url).searchParams.get('id') ?? '')) } catch (e) { return failed(e) }
}
