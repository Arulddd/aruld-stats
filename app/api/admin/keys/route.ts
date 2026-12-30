import { keyDesk, makeKey, removeKey, setUpKeys } from '@/lib/licence'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try { return Response.json(await keyDesk()) } catch (e) { return failed(e) }
}
/** With { name, email }, makes a key. With { remove: id }, takes one off the list. With { setup: true }, makes the secret that signs them. */
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const b = await req.json()
    if (b.setup) { await setUpKeys(); return Response.json(await keyDesk()) }
    if (b.remove) { await removeKey(b.remove); return Response.json(await keyDesk()) }
    const made = await makeKey(b.name, b.email)
    return Response.json({ ...(await keyDesk()), made })
  } catch (e) { return failed(e) }
}
