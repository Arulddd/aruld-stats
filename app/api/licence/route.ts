import { licence, useKey } from '@/lib/licence'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await licence()) } catch (e) { return failed(e) }
}
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try { await useKey((await req.json()).key); return Response.json(await licence()) } catch (e) { return failed(e) }
}
