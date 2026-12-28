import { extras, saveGoals, saveNote } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
/** Goals and map notes. */
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await extras()) } catch (e) { return failed(e) }
}
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const body = await req.json()
    return Response.json('goals' in body ? await saveGoals(body.goals) : await saveNote(body.key, body.note))
  } catch (e) { return failed(e) }
}
