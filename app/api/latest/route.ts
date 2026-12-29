import { refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
/** The newest version on GitHub, or null if it can't be reached. Lets the button tell "up to date" from "couldn't check". */
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  const res = await fetch('https://github.com/Arulddd/aruld-stats/releases/latest/download/latest.json', { cache: 'no-store', signal: AbortSignal.timeout(15000) }).catch(() => null)
  const version = res?.ok ? (await res.json().catch(() => null))?.version : null
  return Response.json({ version: typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) ? version : null })
}
