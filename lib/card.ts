import { place } from './order'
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
  const box = (x: number, y: number, w: number, h: number, round: number, fill: string) => { c.beginPath(); c.roundRect(x, y, w, h, round); c.fillStyle = fill; c.fill() }

  c.fillStyle = '#05090f'; c.fillRect(0, 0, W, H)

  // Name of the app, cut on the diagonal like the logo in the header.
  const cut = (dx: number, fill: string | CanvasGradient, pts: number[][]) => { c.save(); poly(pts); c.clip(); text('STAT FIEND', 56 + dx, 104, bebas(66), fill); c.restore() }
  const blue = c.createLinearGradient(56, 0, 290, 0); blue.addColorStop(0, '#19b9ff'); blue.addColorStop(1, '#2f7dff')
  cut(0, '#fff', [[40, 40], [320, 40], [320, 74], [40, 86]]); cut(2, blue, [[40, 89], [320, 77], [320, 120], [40, 120]])
  text('by', 58, 142, body(20), '#9db1c6'); c.drawImage(logo, 86, 112, 84, 46)
  text(corner, W - 56, 92, body(23), '#9db1c6', 'right')
  const title = (name: string, line1: string, line2: string | null) => {
    const n = fit(name, 560, 92, x => head(x)), a = fit(line1, 560, 40, x => head(x, 600))
    text(n.t, 54, 282, n.font, '#f4f8fc'); text(a.t, 56, 338, a.font, '#fff')
    if (line2) { const b = fit(line2, 560, 27, x => body(x)); text(b.t, 56, 380, b.font, '#9db1c6') }
  }
  /** Two big numbers, ours and theirs, with the result under them if there is one. */
  const score = (us: number, them: number, result: Match['result'] | null) => {
    text(String(us), 866, 326, head(170), '#f4f8fc', 'right'); text(String(them), 902, 326, head(170), '#9db1c6')
    if (!result) { text('Won', 862, 382, body(27), '#9db1c6', 'right'); text('Lost', 908, 382, body(27), '#9db1c6'); return }
    const tag = { win: ['Win', '#4bd99c', '#00140c'], loss: ['Loss', '#ff806a', '#2a0500'], draw: ['Draw', '#9db1c6', '#00140c'] }[result]
    box(824, 352, 120, 46, 4, tag[1]); text(tag[0], 884, 386, head(32), tag[2], 'center')
  }
  type Tile = { label: string; value: string; note?: string; bright?: boolean }
  const tiles = (list: Tile[]) => {
    const gap = 16, tw = (W - 112 - gap * (list.length - 1)) / list.length, y = 448, h = 168
    list.forEach((t, i) => {
      const x = 56 + i * (tw + gap)
      box(x, y, tw, h, 5, t.bright ? '#0b52cc' : '#1a293b'); if (!t.bright) box(x + 1.5, y + 1.5, tw - 3, h - 3, 4, '#0c1522')
      const l = fit(t.label, tw - 40, 23, n => body(n)); text(l.t, x + 20, y + 40, l.font, t.bright ? '#d9e8fd' : '#9db1c6')
      const v = fit(t.value, tw - 36, 84, n => head(n)); text(v.t, x + 19, y + 118, v.font, '#fff')
      if (t.note) { const n = fit(t.note, tw - 36, 20, z => body(z, 600)); text(n.t, x + 20, y + 149, n.font, t.bright ? '#d9e8fd' : '#9db1c6') }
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
  d.tiles(place(ms).maps.slice(-7).map(({ match: m, n }) => ({ label: `${n}. ${m.map ?? MODES[m.mode].label}`, value: `${m.score_us}-${m.score_them}`, note: `${{ win: 'Won', loss: 'Lost', draw: 'Drew' }[m.result]}, ${meIn(m)?.kills ?? '–'} kills`, bright: m.result === 'win' })))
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
