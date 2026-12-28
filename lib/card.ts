import { Match, MODES } from './types'
import { fmt, meIn, ratio } from './stats'
import { bestMap, seriesOpponent, seriesScore, winPct } from './insights'
import { bareName } from './types'
import { bestMetrics } from './bests'

const W = 1200, H = 675
const head = (px: number, w = 700) => `${w} ${px}px "Saira Condensed"`, body = (px: number, w = 400) => `${w} ${px}px "Saira Variable"`, bebas = (px: number) => `400 ${px}px "Bebas Neue"`

/** The background, logo and drawing tools every picture shares. */
async function begin(corner: string) {
  const logo = new Image()
  logo.src = '/logo.webp'
  await Promise.all([logo.decode(), ...[head(40), head(40, 600), body(20), bebas(40)].map(f => document.fonts.load(f))])
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const c = canvas.getContext('2d')!
  const poly = (pts: number[][]) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath() }
  const text = (t: string, x: number, y: number, font: string, fill: string | CanvasGradient, align: CanvasTextAlign = 'left') => { c.font = font; c.fillStyle = fill; c.textAlign = align; c.fillText(t, x, y) }
  /** Shrinks long names to fit rather than running off the card. */
  const fit = (t: string, max: number, px: number, font: (n: number) => string) => { let n = px; do { c.font = font(n) } while (c.measureText(t).width > max && --n > 22); while (c.measureText(t).width > max && t.length > 2) t = t.slice(0, -2) + '…'; return { t, font: font(n) } }
  const down = (y0: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, s]) => g.addColorStop(o, s)); return g }

  c.fillStyle = '#000'; c.fillRect(0, 0, W, H)
  const glow = c.createRadialGradient(W * 0.5, -120, 0, W * 0.5, -120, 820)
  glow.addColorStop(0, '#0046bd'); glow.addColorStop(0.5, '#001a4d'); glow.addColorStop(1, 'transparent')
  c.fillStyle = glow; c.fillRect(0, 0, W, H)
  c.fillStyle = '#0a5cff1f'; poly([[760, 0], [980, 0], [650, H], [430, H]]); c.fill(); poly([[1100, 0], [W, 0], [W, 90], [915, H], [770, H]]); c.fill()

  // Name of the app, cut on the diagonal like the logo in the header.
  const cut = (dx: number, fill: string | CanvasGradient, pts: number[][]) => { c.save(); poly(pts); c.clip(); text('STAT FIEND', 56 + dx, 104, bebas(66), fill); c.restore() }
  const blue = c.createLinearGradient(56, 0, 290, 0); blue.addColorStop(0, '#19b9ff'); blue.addColorStop(1, '#2f7dff')
  cut(0, '#fff', [[40, 40], [320, 40], [320, 74], [40, 86]]); cut(2, blue, [[40, 89], [320, 77], [320, 120], [40, 120]])
  text('by', 58, 142, body(20), '#93abc4'); c.drawImage(logo, 86, 112, 84, 46)
  text(corner, W - 56, 92, body(23), '#93abc4', 'right')
  const steel = down(196, 330, [[0.1, '#fff'], [0.5, '#dfe8f0'], [0.66, '#8796a6'], [0.95, '#e4edf5']])
  const title = (name: string, line1: string, line2: string | null) => {
    const n = fit(name, 560, 92, x => head(x)), a = fit(line1, 560, 40, x => head(x, 600))
    text(n.t, 54, 282, n.font, down(212, 290, [[0.15, '#fff'], [0.6, '#a9b7c6'], [1, '#eef5fa']])); text(a.t, 56, 338, a.font, '#fff')
    if (line2) { const b = fit(line2, 560, 27, x => body(x)); text(b.t, 56, 380, b.font, '#93abc4') }
  }
  /** Two big numbers, ours and theirs, with the result under them if there is one. */
  const score = (us: number, them: number, result: Match['result'] | null) => {
    c.shadowBlur = 34
    c.shadowColor = '#0a6cff'; text(String(us), 866, 326, head(170), steel, 'right')
    c.shadowColor = '#d2341a'; text(String(them), 902, 326, head(170), steel)
    c.shadowBlur = 0
    if (!result) { text('Won', 862, 382, body(27), '#93abc4', 'right'); text('Lost', 908, 382, body(27), '#93abc4'); return }
    const tag = { win: ['Win', '#4be0a0', '#00140c'], loss: ['Loss', '#ff7a62', '#200500'], draw: ['Draw', '#93abc4', '#00140c'] }[result]
    c.fillStyle = tag[1]; poly([[828, 352], [952, 352], [940, 398], [816, 398]]); c.fill(); text(tag[0], 884, 386, head(32), tag[2], 'center')
  }
  type Tile = { label: string; value: string; note?: string; bright?: boolean }
  const tiles = (list: Tile[]) => {
    const gap = 16, tw = (W - 112 - gap * (list.length - 1)) / list.length, y = 448, h = 168
    list.forEach((t, i) => {
      const x = 56 + i * (tw + gap), g = c.createLinearGradient(x, y, x + tw, y + h)
      g.addColorStop(0, t.bright ? '#0f62f5' : '#0b2a5c'); g.addColorStop(0.7, t.bright ? '#06286b' : '#050f20')
      c.fillStyle = g; poly([[x, y], [x + tw - 20, y], [x + tw, y + 20], [x + tw, y + h], [x, y + h]]); c.fill()
      c.fillStyle = t.bright ? '#7fe0ff' : '#12437f'; c.fillRect(x, y + h - 4, tw, 4)
      const l = fit(t.label, tw - 40, 23, n => body(n)); text(l.t, x + 20, y + 40, l.font, '#cfe0f2')
      const v = fit(t.value, tw - 36, 84, n => head(n)); text(v.t, x + 19, y + 118, v.font, down(y + 56, y + 122, [[0.1, '#fff'], [0.6, '#c3cfdb'], [1, '#fff']]))
      if (t.note) { const n = fit(t.note, tw - 36, 20, z => body(z, 600)); text(n.t, x + 20, y + 149, n.font, t.bright ? '#7fe0ff' : '#93abc4') }
    })
  }
  const done = () => new Promise<Blob>((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('The picture couldn’t be made.'))), 'image/png'))
  return { title, score, tiles, done }
}
const longDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const kind = (m: Match) => (m.match_type === 'league' ? 'League' : 'Scrim')
const kills = (ps: { kills: number | null }[]) => ps.reduce((t, p) => t + (p.kills ?? 0), 0)

// Only the player's own stats go on these pictures, nobody else's.
export async function drawCard(match: Match, held: Set<string>): Promise<Blob> {
  const d = await begin(`${kind(match)}, ${longDay(match.played_on)}`), me = meIn(match)!
  d.title(bareName(me.name), MODES[match.mode].label + (match.map ? ' on ' + match.map : ''), match.opponent && 'against ' + match.opponent)
  d.score(match.score_us, match.score_them, match.result)
  const known = bestMetrics(match.mode).flatMap(m => { const v = m.of(me); return v == null ? [] : [{ ...m, v }] })
  d.tiles(known.filter(t => t.id !== 'score' || known.length < 5).slice(0, 5).map(t => ({ label: t.label, value: fmt(t.v, t.dp), bright: held.has(t.id), note: held.has(t.id) ? 'Personal best' : undefined })))
  return d.done()
}

export async function drawSeries(ms: Match[]): Promise<Blob> {
  const first = ms[0], d = await begin(`${kind(first)}, ${longDay(first.played_on)}`), mine = ms.flatMap(m => meIn(m) ?? []), [us, them] = seriesScore(ms), who = seriesOpponent(ms), kd = ratio(mine, 'kills')
  d.title(bareName(mine[0].name), who ? 'Series against ' + who : 'Series', `${kills(mine)} kills${kd == null ? '' : `, ${fmt(kd, 2)} K/D`} over ${ms.length} maps`)
  d.score(us, them, us > them ? 'win' : us < them ? 'loss' : 'draw')
  // Seven maps is the most that stays readable. A longer night shows its last seven.
  d.tiles(ms.slice(-7).map(m => ({ label: m.map ?? MODES[m.mode].label, value: `${m.score_us}-${m.score_them}`, note: `${{ win: 'Won', loss: 'Lost', draw: 'Drew' }[m.result]}, ${meIn(m)?.kills ?? '–'} kills`, bright: m.result === 'win' })))
  return d.done()
}

export async function drawWeek(ms: Match[], span: string): Promise<Blob> {
  const d = await begin('Weekly recap'), mine = ms.map(m => meIn(m)!), n = (r: Match['result']) => ms.filter(m => m.result === r).length, best = bestMap(ms), kd = ratio(mine, 'kills'), rate = winPct(ms)
  d.title(bareName(mine[mine.length - 1].name), span, `${ms.length} ${ms.length === 1 ? 'map' : 'maps'} played${n('draw') ? `, ${n('draw')} drawn` : ''}`)
  d.score(n('win'), n('loss'), null)
  d.tiles([{ label: 'Kills', value: String(kills(mine)) }, ...(kd == null ? [] : [{ label: 'K/D', value: fmt(kd, 2) }]), ...(rate == null ? [] : [{ label: 'Win rate', value: fmt(rate, 0) + '%' }]),
    ...(best ? [{ label: 'Best map', value: best.map ?? MODES[best.mode].label, note: `${meIn(best)!.kills ?? '–'} kills`, bright: true }] : [])])
  return d.done()
}
