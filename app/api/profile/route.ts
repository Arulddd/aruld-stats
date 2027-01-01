import { chooseProfile, findProfiles, profileView, syncProfile } from '@/lib/publish'
import { failed, refuse } from '@/lib/guard'

export const dynamic = 'force-dynamic'
/** Whether this person's profile is public. With ?q=, looks up other people's public profiles instead. */
export async function GET(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const q = new URL(req.url).searchParams.get('q')
    return Response.json(q == null ? await profileView() : { found: await findProfiles(q) })
  } catch (e) { return failed(e) }
}
/** With { public }, saves their choice and acts on it. Otherwise brings a public profile up to date. */
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  try {
    const b = await req.json()
    if (typeof b.public === 'boolean') await chooseProfile(b.public)
    else await syncProfile()
    return Response.json(await profileView())
  } catch (e) { return failed(e) }
}
