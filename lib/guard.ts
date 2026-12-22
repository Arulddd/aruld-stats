// The app only answers to this PC, and only to its own page.
export function refuse(req: Request): Response | null {
  const host = req.headers.get('host') ?? '', origin = req.headers.get('origin'), site = req.headers.get('sec-fetch-site')
  const ok = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && (!origin || origin === 'http://' + host) && (!site || site === 'same-origin' || site === 'none')
  return ok ? null : Response.json({ error: 'Not allowed.' }, { status: 403 })
}
export function failed(e: unknown) {
  if (e instanceof TypeError) return Response.json({ error: e.message }, { status: 400 })
  console.error(e)
  return Response.json({ error: e instanceof Error ? e.message : 'Something went wrong.' }, { status: 500 })
}
