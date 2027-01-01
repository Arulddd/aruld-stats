import { createTeam, joinTeam, leaveTeam, syncTeam, teamView } from '@/lib/sync'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await teamView()) } catch (e) { return failed(e) }
}
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const { action, code } = await req.json()
    if (action === 'create') await createTeam()
    else if (action === 'join') await joinTeam(code)
    else if (action === 'leave') await leaveTeam()
    else if (action === 'sync') await syncTeam()
    else throw new TypeError('Not something the app can do.')
    return Response.json(await teamView())
  } catch (e) { return failed(e) }
}
