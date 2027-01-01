import { asStyle, asTeam } from '@/lib/styles'
import { updateSettings } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try { const b = await req.json(), look = { style: asStyle(b.style), dark: b.dark !== false, team: asTeam(b.team) }; await updateSettings(look); return Response.json(look) } catch (e) { return failed(e) }
}
