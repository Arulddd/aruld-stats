import { Match, MODES } from './types'
import { fmt, meIn } from './stats'
import { bareName } from './types'
import { bestMetrics } from './bests'

const W = 1200, H = 675
const head = (px: number, w = 700) => `${w} ${px}px "Saira Condensed"`, body = (px: number, w = 400) => `${w} ${px}px "Saira Variable"`, bebas = (px: number) => `400 ${px}px "Bebas Neue"`

/** Draws a match as a picture to post. Only the player's own stats are on it, nobody else's. */
export async function drawCard(match: Match, held: Set<string>): Promise<Blob> {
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
  const day = new Date(match.played_on + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  text(`${match.match_type === 'league' ? 'League' : 'Scrim'}, ${day}`, W - 56, 92, body(23), '#93abc4', 'right')

  const me = meIn(match)!
  const name = fit(bareName(me.name), 560, 92, n => head(n)), where = MODES[match.mode].label + (match.map ? ' on ' + match.map : '')
  text(name.t, 54, 282, name.font, down(212, 290, [[0.15, '#fff'], [0.6, '#a9b7c6'], [1, '#eef5fa']]))
  const w1 = fit(where, 560, 40, n => head(n, 600)); text(w1.t, 56, 338, w1.font, '#fff')
  if (match.opponent) { const v = fit('against ' + match.opponent, 560, 27, n => body(n)); text(v.t, 56, 380, v.font, '#93abc4') }

  const chrome = down(196, 330, [[0.1, '#fff'], [0.5, '#dfe8f0'], [0.66, '#8796a6'], [0.95, '#e4edf5']])
  c.shadowBlur = 34
  c.shadowColor = '#0a6cff'; text(String(match.score_us), 866, 326, head(170), chrome, 'right')
  c.shadowColor = '#d2341a'; text(String(match.score_them), 902, 326, head(170), chrome)
  c.shadowBlur = 0
  const tag = { win: ['Win', '#4be0a0', '#00140c'], loss: ['Loss', '#ff7a62', '#200500'], draw: ['Draw', '#93abc4', '#00140c'] }[match.result]
  c.fillStyle = tag[1]; poly([[828, 352], [952, 352], [940, 398], [816, 398]]); c.fill(); text(tag[0], 884, 386, head(32), tag[2], 'center')

  const known = bestMetrics(match.mode).flatMap(m => { const v = m.of(me); return v == null ? [] : [{ ...m, v }] })
  const tiles = known.filter(t => t.id !== 'score' || known.length < 5).slice(0, 5)
  const gap = 16, tw = (W - 112 - gap * (tiles.length - 1)) / tiles.length, y = 448, h = 168
  tiles.forEach((t, i) => {
    const x = 56 + i * (tw + gap), best = held.has(t.id)
    const g = c.createLinearGradient(x, y, x + tw, y + h)
    g.addColorStop(0, best ? '#0f62f5' : '#0b2a5c'); g.addColorStop(0.7, best ? '#06286b' : '#050f20')
    c.fillStyle = g; poly([[x, y], [x + tw - 20, y], [x + tw, y + 20], [x + tw, y + h], [x, y + h]]); c.fill()
    c.fillStyle = best ? '#7fe0ff' : '#12437f'; c.fillRect(x, y + h - 4, tw, 4)
    text(t.label, x + 20, y + 40, body(23), '#cfe0f2')
    const v = fit(fmt(t.v, t.dp), tw - 36, 84, n => head(n)); text(v.t, x + 19, y + 118, v.font, down(y + 56, y + 122, [[0.1, '#fff'], [0.6, '#c3cfdb'], [1, '#fff']]))
    if (best) text('Personal best', x + 20, y + 149, body(20, 600), '#7fe0ff')
  })
  return new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('The picture couldn’t be made.'))), 'image/png'))
}
