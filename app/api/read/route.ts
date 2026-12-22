import { all, player } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'
import { readScoreboard } from '@/lib/reader'

export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  const file = Buffer.from(await req.arrayBuffer())
  if (!file.length || file.length > 40_000_000) return Response.json({ error: 'That image is missing or too large.' }, { status: 400 })
  try {
    const known = [...new Set([(await player()) ?? '', ...(await all()).flatMap(m => m.players.map(p => p.name))].filter(Boolean))]
    const reading = await readScoreboard(file, known)
    if (!reading) return Response.json({ error: 'No scoreboard found in that image. Use a full screenshot, or enter the match by hand.' }, { status: 422 })
    return Response.json({ reading })
  } catch (e) {
    if (e instanceof Error && /unsupported image|corrupt|Input buffer/i.test(e.message)) return Response.json({ error: 'That file isn’t an image the app can open. Use a PNG or JPG.' }, { status: 415 })
    return failed(e)
  }
}
