import { player, setPlayer } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  return refuse(req) ?? Response.json({ player: await player(), reopen: process.env.STATS_REOPEN === '1' })
}
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json({ player: await setPlayer((await req.json()).player) }) } catch (e) { return failed(e) }
}
