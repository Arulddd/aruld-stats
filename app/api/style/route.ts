import { asStyle } from '@/lib/styles'
import { updateSettings } from '@/lib/store'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try { const style = asStyle((await req.json()).style); await updateSettings({ style }); return Response.json({ style }) } catch (e) { return failed(e) }
}
