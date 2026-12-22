import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { failed, refuse } from '@/lib/guard'

/** Puts a share card on the Windows clipboard, ready to paste into Discord. */
export async function POST(req: Request) {
  const no = refuse(req); if (no) return no
  if (process.platform !== 'win32') return Response.json({ error: 'Copying isn’t available here. Save the picture instead.' }, { status: 501 })
  const png = Buffer.from(await req.arrayBuffer())
  if (png.length > 10_000_000 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return Response.json({ error: 'That isn’t a picture.' }, { status: 400 })
  const dir = await mkdtemp(path.join(tmpdir(), 'stat-fiend-'))
  try {
    const file = path.join(dir, 'card.png')
    await writeFile(file, png)
    await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command',
      "$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $i = [Drawing.Image]::FromFile($env:STATS_CARD); [Windows.Forms.Clipboard]::SetImage($i); $i.Dispose()"],
      { env: { ...process.env, STATS_CARD: file }, windowsHide: true, timeout: 20000 })
    return Response.json({ ok: true })
  } catch (e) { console.error(e); return failed(new Error('The picture couldn’t be copied. Save it instead.')) }
  finally { await rm(dir, { recursive: true, force: true }).catch(() => {}) }
}
