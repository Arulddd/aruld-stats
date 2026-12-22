// Reads a scoreboard on this PC. Nothing is sent anywhere.
// The scoreboard is always drawn to the same layout, so once the column headers are found
// every number's position is known. Positions below are in pixels on a 1920x1080 screen.
import path from 'node:path'
import sharp from 'sharp'
import { createWorker, PSM, Worker } from 'tesseract.js'
import digits from './digits.json'
import { Mode, StatKey, nameKey } from './types'
import type { Reading } from './reading'

type Img = { g: Buffer; rgb: Buffer; w: number; h: number }
type Geo = { s: number; ox: number; oy: number }
type Patch = { b: Buffer; W: number; H: number }
type Glyph = { x0: number; x1: number; y0: number; y1: number; w: number; h: number; lo: number; th: number }

const RIGHT = 880, HEAD_Y = 326.4, ROW_Y = 365, ROW = 40, K = 4
// Fixed words used to find the scoreboard: text, left edge, middle height.
const HEADS: [string, number, number][] = [
  ...([['LEVEL', 170], ['PLAYER', 250.7], ['SCORE', 499.7], ['KILLS', 650.7], ['KILLS', 611.7], ['KILLS', 839.5], ['CAPTURES', 612.5], ['PLANTS', 725.5], ['DEFUSES', 838.5]] as [string, number][])
    .flatMap(([t, x]) => [[t, x, HEAD_Y], [t, x + RIGHT, HEAD_Y]] as [string, number, number][]),
  ['ELIMINATIONS', 899, 939.7], ['DEATHS', 1136, 939.7], ['RATIO', 1382, 939.7],
]
const COLUMNS: Record<Mode, [StatKey, number][]> = {
  hardpoint: [['score', 499], ['kills', 650], ['obj_time', 801]],
  snd: [['score', 499], ['kills', 612], ['plants', 726], ['defuses', 839]],
  hijack: [['score', 499], ['captures', 612], ['data_uploaded', 726], ['kills', 839]],
}

let ready: Promise<Worker> | null = null
const reader = () => (ready ??= createWorker('eng', 1, {
  langPath: path.join(process.env.STATS_MODULES || path.join(process.cwd(), 'node_modules'), '@tesseract.js-data', 'eng', '4.0.0_best_int'), cacheMethod: 'none',
}).catch(e => { ready = null; throw e }))
const grey = (b: Buffer, width: number, height: number) => sharp(b, { raw: { width, height, channels: 1 } })

async function load(file: Buffer): Promise<Img> {
  const { data, info } = await sharp(file, { limitInputPixels: 50_000_000 }).rotate().flatten().toColourspace('srgb')
    .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true })
  const g = Buffer.alloc(info.width * info.height), c = info.channels
  for (let i = 0; i < g.length; i++) g[i] = Math.max(data[i * c], data[i * c + 1], data[i * c + 2])
  return { g, rgb: data, w: info.width, h: info.height }
}

/** Cuts out a box given in 1920x1080 positions, enlarged. Null if it's off the picture. */
async function cut(im: Img, o: Geo, x: number, y: number, w: number, h: number, zoom = K): Promise<Patch | null> {
  const left = Math.round(x * o.s + o.ox), top = Math.round(y * o.s + o.oy), width = Math.round(w * o.s), height = Math.round(h * o.s)
  if (left < 0 || top < 0 || width < 3 || height < 3 || left + width > im.w || top + height > im.h) return null
  const W = Math.round(w * zoom), H = Math.round(h * zoom)
  const b = await grey(im.g, im.w, im.h).extract({ left, top, width, height }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer()
  return { b, W, H }
}

async function words(png: Buffer, psm: PSM) {
  const w = await reader()
  await w.setParameters({ tessedit_pageseg_mode: psm })
  const { data } = await w.recognize(png, {}, { text: true, blocks: true })
  return {
    text: data.text.trim(), confidence: data.confidence,
    words: (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(x => ({ text: x.text, ...x.bbox }))))),
  }
}

/** Separate bright shapes in a patch, left to right. */
function shapes(p: Patch, minH: number, maxH: number): Glyph[] {
  const { b, W, H } = p, sorted = Uint8Array.from(b).sort()
  const lo = sorted[Math.floor(sorted.length * 0.4)], hi = sorted[Math.floor(sorted.length * 0.985)]
  if (hi - lo < 40) return []
  const th = (lo + hi) / 2, seen = new Uint8Array(W * H), out: Glyph[] = []
  for (let i = 0; i < W * H; i++) {
    if (seen[i] || b[i] <= th) continue
    const stack = [i]; seen[i] = 1
    let x0 = W, x1 = 0, y0 = H, y1 = 0
    while (stack.length) {
      const q = stack.pop()!, x = q % W, y = (q - x) / W
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const j = Y * W + X
        if (X >= 0 && Y >= 0 && X < W && Y < H && !seen[j] && b[j] > th) { seen[j] = 1; stack.push(j) }
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    if (h >= minH && h <= maxH) out.push({ x0, x1, y0, y1, w, h, lo, th })
  }
  return out.sort((a, c) => a.x0 - c.x0)
}

/** Matches one shape against the scoreboard font's digits. */
function digit(p: Patch, o: Glyph): string | null {
  const N = 12, M = 18, f: number[] = [], w = Math.max(o.w, o.h * 0.6), cx = (o.x0 + o.x1) / 2
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    let sum = 0
    for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) {
      const X = Math.round(cx - w / 2 + ((i + (u + 0.5) / 4) * w) / N), Y = Math.round(o.y0 + ((j + (v + 0.5) / 4) * o.h) / M)
      sum += X < 0 || X >= p.W || Y >= p.H ? o.lo : p.b[Y * p.W + X]
    }
    f.push(sum / 16)
  }
  const m = f.reduce((a, b) => a + b) / f.length, len = Math.hypot(...f.map(v => v - m)) || 1
  const best: Record<string, number> = {}
  for (const t of digits) {
    const v = t.f.reduce((a, k, i) => a + k * (f[i] - m), 0) / len / 1000
    if (!(best[t.d] > v)) best[t.d] = v
  }
  const [a, b] = Object.entries(best).sort((x, y) => y[1] - x[1])
  return a[1] > 0.8 && a[1] - b[1] > 0.06 ? a[0] : null
}
function number(p: Patch | null, minH = 9, maxH = 20): number | null {
  if (!p) return null
  const found = shapes(p, minH * K, 999)
  // Too tall, or running off the side: the box isn't where the number is, so don't trust it.
  if (found.some(g => g.h > maxH * K || g.x0 < 2 || g.x1 > p.W - 3)) return null
  const s = found.flatMap(g => split(p, g)).map(g => digit(p, g))
  return s.length && s.length < 7 && s.every(d => d !== null) ? Number(s.join('')) : null
}
/** Neighbouring digits sometimes touch. Cut them apart at the darkest column near each expected join. */
function split(p: Patch, g: Glyph): Glyph[] {
  const n = Math.round(g.w / (g.h * 0.6))
  if (n < 2) return [g]
  const cuts = [g.x0]
  for (let i = 1; i < n; i++) {
    const at = g.x0 + (g.w * i) / n
    let best = Math.round(at), low = Infinity
    for (let x = Math.round(at - g.h * 0.18); x <= at + g.h * 0.18; x++) {
      let t = 0
      for (let y = g.y0; y <= g.y1; y++) t += p.b[y * p.W + x]
      if (t < low) { low = t; best = x }
    }
    cuts.push(best)
  }
  cuts.push(g.x1 + 1)
  return cuts.slice(1).map((end, i) => {
    // Shrink each piece back to its own lit area.
    let x0 = end, x1 = cuts[i], y0 = g.y1, y1 = g.y0
    for (let y = g.y0; y <= g.y1; y++) for (let x = cuts[i] + (i ? 1 : 0); x < end; x++) if (p.b[y * p.W + x] > g.th) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    return { ...g, x0, x1, y0, y1, w: Math.max(1, x1 - x0 + 1), h: Math.max(1, y1 - y0 + 1) }
  })
}

/** The big team score is a blocky font, so read it by which strokes are lit, like a digital clock. */
const STROKES: Record<string, string> = { '1110111': '0', '1011001': '2', '1010000': '7', '1011000': '7', '1011011': '3', '0111010': '4', '1101011': '5', '1101111': '6', '1010010': '7', '1111111': '8', '1111011': '9' }
function bigDigit(p: Patch, o: Glyph): string | null {
  if (o.w / o.h < 0.34) return '1'
  const lit = (x: number, y: number, across: boolean) => {
    let n = 0
    for (let k = -6; k <= 6; k++) {
      const X = Math.round(o.x0 + (x + (across ? k * 0.02 : 0)) * o.w), Y = Math.round(o.y0 + (y + (across ? 0 : k * 0.006)) * o.h)
      if (p.b[Math.min(p.H - 1, Y) * p.W + Math.min(p.W - 1, X)] > o.th) n++
    }
    return n > 6
  }
  const bar = (y0: number, y1: number) => { for (let y = y0; y <= y1; y += 0.015) if (lit(0.5, y, true)) return '1'; return '0' }
  const code = bar(0.03, 0.12) + (lit(0.14, 0.4, false) ? '1' : '0') + (lit(0.8, 0.355, false) ? '1' : '0') + bar(0.43, 0.57)
    + (lit(0.14, 0.6, false) ? '1' : '0') + (lit(0.86, 0.6, false) ? '1' : '0') + bar(0.88, 0.97)
  return STROKES[code] ?? null
}
async function teamScore(im: Img, o: Geo, side: 'left' | 'right', live: boolean): Promise<number | null> {
  const [x, y, w, h, dh, edge] = live
    ? (side === 'left' ? [745, 155, 210, 112, 88, 936] : [970, 155, 210, 112, 88, 985])
    : (side === 'left' ? [600, 8, 165, 162, 138, 748] : [1158, 8, 165, 162, 138, 1172])
  const p = await cut(im, o, x, y, w, h, 2)
  if (!p) return null
  const gs = shapes(p, dh * 0.88 * 2, dh * 1.12 * 2).filter(g => g.w < g.h * 0.7)
  if (!gs.length || gs.length > 3) return null
  const at = side === 'left' ? gs[gs.length - 1].x1 / 2 + x : gs[0].x0 / 2 + x
  if (Math.abs(at - edge) > 14) return null
  const s = gs.map(g => bigDigit(p, g))
  return s.every(d => d !== null) ? Number(s.join('')) : null
}

/** Finds the scale and position of the scoreboard from the words around it. */
type Word = { text: string; x0: number; y0: number; y1: number }
function locate(found: Word[]): Geo | null {
  const pts = found.flatMap(f => {
    const t = f.text.toUpperCase().replace(/0/g, 'O').replace(/5/g, 'S').replace(/[^A-Z]/g, '')
    return t.length < 4 ? [] : HEADS.filter(([h]) => distance(t, h) <= 1).map(([, bx, by]) => ({ bx, by, x: f.x0, y: (f.y0 + f.y1) / 2 }))
  })
  let best: typeof pts = []
  for (const a of pts) for (const b of pts) {
    if (b.bx - a.bx < 60) continue
    const s = (b.x - a.x) / (b.bx - a.bx)
    if (s < 0.4 || s > 1.6 || Math.abs(b.y - a.y - (b.by - a.by) * s) > 5) continue
    const fit = pts.filter(q => Math.abs(q.x - a.x - (q.bx - a.bx) * s) < 3 && Math.abs(q.y - a.y - (q.by - a.by) * s) < 5)
    if (fit.length > best.length) best = fit
  }
  if (best.length < 3) return null
  const mean = (v: number[]) => v.reduce((a, b) => a + b) / v.length
  const mb = mean(best.map(q => q.bx)), mx = mean(best.map(q => q.x))
  const s = best.reduce((t, q) => t + (q.bx - mb) * (q.x - mx), 0) / best.reduce((t, q) => t + (q.bx - mb) ** 2, 0)
  return { s, ox: mx - s * mb, oy: mean(best.map(q => q.y - s * q.by)) }
}

/** Keeps whichever position fits the most words closely. An uncropped screenshot sits exactly in its usual place. */
function tighten(found: Word[], first: Geo, im: Img): Geo {
  const options = [first, locate(found)]
  if (Math.abs(im.w / im.h - 16 / 9) < 0.02) options.unshift({ s: im.w / 1920, ox: 0, oy: 0 })
  const fits = (o: Geo) => found.filter(f => {
    const t = f.text.toUpperCase().replace(/0/g, 'O').replace(/5/g, 'S').replace(/[^A-Z]/g, '')
    return t.length > 3 && HEADS.some(([h, x, y]) => distance(t, h) <= 1 && Math.abs(f.x0 - x * o.s - o.ox) < 2 * o.s && Math.abs((f.y0 + f.y1) / 2 - y * o.s - o.oy) < 2.5 * o.s)
  }).length
  let best = first, n = -1
  for (const o of options) if (o && fits(o) > n) { n = fits(o); best = o }
  return best
}

const squash = (s: string) => nameKey(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s/g, '')
  .replace(/[o]/g, '0').replace(/[il|]/g, '1').replace(/s/g, '5').replace(/¥/g, 'y')
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
function tidy(raw: string, known: string[]) {
  let s = raw.split('\n')[0].replace(/¥/g, 'Y').replace(/^[¢«»<€=\s-]+(?=[\[\w])/, '').trim()
  s = s.replace(/^\[\s*([^\]\s]{1,6})\s+J(?=\S)/, '[$1]').replace(/^\[\s*([^\]]{1,6}?)\s*\]\s*/, '[$1]')
  const key = squash(s)
  if (!key) return { name: s, sure: false }
  let hit = '', d = 99
  for (const k of known) { const n = distance(key, squash(k)); if (n < d) { d = n; hit = k } }
  if (d <= Math.floor(squash(hit).length / 4)) return { name: hit, sure: true }
  return { name: s, sure: false }
}
async function readName(im: Img, o: Geo, dx: number, r: number, known: string[]) {
  const p = await cut(im, o, dx ? 1134 : 256, ROW_Y - 13 + ROW * r, 230, 27)
  if (!p) return { name: '', sure: false }
  // Trim to the text itself: short names get missed in a wide empty box.
  const sorted = Uint8Array.from(p.b).sort(), lo = sorted[Math.floor(sorted.length * 0.4)], hi = sorted[Math.floor(sorted.length * 0.99)], th = (lo + hi) / 2
  let x0 = p.W, x1 = 0
  for (let x = 0; x < p.W; x++) { let n = 0; for (let y = 0; y < p.H; y++) if (p.b[y * p.W + x] > th) n++; if (n > 5) { x0 = Math.min(x0, x); x1 = x } }
  if (x1 - x0 < 8) return { name: '', sure: false }
  const left = Math.max(0, x0 - 8), width = Math.min(p.W, x1 + 9) - left
  let best = { text: '', confidence: -1 }
  for (const g of [1, 1.6]) {
    let q = grey(p.b, p.W, p.H).extract({ left, top: 0, width, height: p.H }).normalise()
    if (g > 1) q = q.gamma(g)
    const flat = await q.negate().toColourspace('b-w').raw().toBuffer()
    const png = await grey(flat, width, p.H).extend({ top: 24, bottom: 24, left: 30, right: 30, background: '#dcdcdc' }).png().toBuffer()
    const t = await words(png, PSM.SINGLE_LINE)
    if (t.text && t.confidence > best.confidence) best = t
    if (best.confidence > 80) break
  }
  const out = tidy(best.text, known)
  return { ...out, sure: out.sure || best.confidence >= 75 }
}

/** Your own row on the in-game scoreboard is gold. The panel at the bottom belongs to it. */
function goldRow(im: Img, o: Geo) {
  const score = (dx: number, r: number) => {
    let t = 0, n = 0
    for (let x = 300; x < 480; x += 4) for (const y of [-13, 13]) {
      const X = Math.round((x + dx) * o.s + o.ox), Y = Math.round((ROW_Y + ROW * r + y) * o.s + o.oy)
      if (X < 0 || Y < 0 || X >= im.w || Y >= im.h) continue
      const i = (Y * im.w + X) * (im.rgb.length / (im.w * im.h)); t += Math.min(im.rgb[i], im.rgb[i + 1]) - im.rgb[i + 2]; n++
    }
    return n ? t / n : 0
  }
  const all = [0, RIGHT].flatMap(dx => [0, 1, 2, 3].map(r => ({ dx, r, v: score(dx, r) }))).sort((a, b) => b.v - a.v)
  return all[0].v > 12 && all[0].v > all[1].v * 1.6 ? all[0] : null
}

async function readMap(im: Img, o: Geo) {
  const p = await cut(im, o, 1500, 101, 292, 23)
  if (!p) return null
  // Dark letters in a light box, against the right-hand edge.
  // A column belongs to the box if most of it is light, or it has the box's light top edge.
  const light = (x: number) => { let n = 0; for (let y = 2; y < 10; y++) if (p.b[y * p.W + x] >= 115) n++; return n >= 4 }
  let r = p.W - 1
  while (r > 0 && !light(r)) r--
  let l = r
  while (l > 0 && light(l)) l--
  if (r < p.W - 60 || r - l < 60) return null
  // Try it a few ways and keep the reading the text reader is surest of.
  let best = { text: '', confidence: -1 }
  const width = r - l - 18
  for (const [trim, zoom, psm] of [[0, 1, PSM.SINGLE_LINE], [8, 1, PSM.SINGLE_LINE], [8, 0.5, PSM.SINGLE_LINE], [8, 1, PSM.SINGLE_WORD]] as [number, number, PSM][]) {
    const height = p.H - trim * 2
    const flat = await grey(p.b, p.W, p.H).extract({ left: l + 10, top: trim, width, height }).normalise().toColourspace('b-w').raw().toBuffer()
    const png = await grey(flat, width, height).resize({ width: Math.round(width * zoom) }).png().toBuffer()
    const t = await words(await sharp(png).extend({ top: 25, bottom: 25, left: 25, right: 25, background: '#eeeeee' }).png().toBuffer(), psm)
    const text = t.text.replace(/[^A-Za-z0-9' -]/g, '').trim()
    if (text.length > 2 && t.confidence > best.confidence) best = { text, confidence: t.confidence }
    if (best.confidence > 85) break
  }
  return best.confidence > 40 ? best.text : null
}

/** Works out the mode from its words, allowing misread letters, and from where the Kills column sits. */
const MODE_WORDS: [string, Mode][] = [['HARDPOINT', 'hardpoint'], ['OBJ', 'hardpoint'], ['SEARCH', 'snd'], ['DESTROY', 'snd'], ['PLANTS', 'snd'], ['DEFUSES', 'snd'],
  ['HIJACK', 'hijack'], ['CAPTURES', 'hijack'], ['UPLOADED', 'hijack'], ['DATA', 'hijack']]
function findMode(found: { text: string; x0: number; y0: number; y1: number }[], o: Geo): Mode | null {
  const votes: Record<Mode, number> = { hardpoint: 0, snd: 0, hijack: 0 }
  for (const f of found) {
    const t = f.text.toUpperCase().replace(/0/g, 'O').replace(/[1|]/g, 'I').replace(/5/g, 'S').replace(/[^A-Z]/g, '')
    const x = (f.x0 - o.ox) / o.s, y = ((f.y0 + f.y1) / 2 - o.oy) / o.s
    const header = Math.abs(y - HEAD_Y) < 8
    for (const [w, m] of MODE_WORDS) {
      // Short words only count in the header row, where a chance match can't happen.
      if (w.length < 6 ? header && t === w : distance(t, w) <= Math.floor(w.length / 4)) votes[m]++
    }
    if (header && distance(t, 'KILLS') <= 1) for (const m of Object.keys(COLUMNS) as Mode[]) {
      const at = COLUMNS[m].find(([k]) => k === 'kills')![1]
      if (Math.min(Math.abs(x - at), Math.abs(x - at - RIGHT)) < 12) votes[m] += 2
    }
  }
  const [a, b] = (Object.entries(votes) as [Mode, number][]).sort((x, y) => y[1] - x[1])
  return a[1] > b[1] ? a[0] : null
}
/** If no word was legible: Hardpoint has three columns of numbers, in places the other modes leave empty. */
async function modeFromNumbers(im: Img, o: Geo): Promise<Mode | null> {
  let hits = 0
  for (const dx of [0, RIGHT]) for (let r = 0; r < 4; r++) {
    const [a, b] = [await cut(im, o, 641 + dx, ROW_Y - 12 + ROW * r, 56, 24), await cut(im, o, 792 + dx, ROW_Y - 12 + ROW * r, 40, 24)]
    if (number(a) !== null && number(b) !== null) hits++
  }
  return hits >= 5 ? 'hardpoint' : null
}

async function findWords(im: Img, look: 'plain' | 'contrast' | 'halves'): Promise<Word[]> {
  const zoom = Math.min(3, 3840 / im.w), out: Word[] = []
  const parts = look === 'halves' ? [0, 1].map(i => ({ left: Math.floor((im.w / 2) * i), width: Math.floor(im.w / 2) })) : [{ left: 0, width: im.w }]
  for (const { left, width } of parts) {
    let q = grey(im.g, im.w, im.h).extract({ left, top: 0, width, height: im.h })
    q = look === 'plain' ? q.normalise() : q.clahe({ width: 80, height: 80, maxSlope: 4 })
    const flat = await q.negate().toColourspace('b-w').raw().toBuffer()
    const t = await words(await grey(flat, width, im.h).resize({ width: Math.round(width * zoom), kernel: 'cubic' }).png().toBuffer(), PSM.SPARSE_TEXT)
    out.push(...t.words.map(w => ({ text: w.text, x0: w.x0 / zoom + left, y0: w.y0 / zoom, y1: w.y1 / zoom })))
  }
  return out
}
async function headerWords(im: Img, o: Geo): Promise<Word[]> {
  const out: Word[] = []
  for (const dx of [0, RIGHT]) {
    const p = await cut(im, o, 490 + dx, 314, 440, 25)
    if (!p) continue
    const flat = await grey(p.b, p.W, p.H).normalise().negate().toColourspace('b-w').raw().toBuffer()
    const t = await words(await grey(flat, p.W, p.H).png().toBuffer(), PSM.SINGLE_LINE)
    // Back to positions on the screenshot, so every pass can be treated alike.
    const X = (v: number) => (v / K + 490 + dx) * o.s + o.ox, Y = (v: number) => (v / K + 314) * o.s + o.oy
    out.push(...t.words.map(w => ({ text: w.text, x0: X(w.x0), y0: Y(w.y0), y1: Y(w.y1) })))
  }
  return out
}
type Cells = Partial<Record<StatKey, number | null>>[][]
async function readCells(im: Img, o: Geo, mode: Mode): Promise<Cells> {
  const out: Cells = []
  for (const dx of [0, RIGHT]) {
    const team: Cells[number] = []
    for (let r = 0; r < 4; r++) {
      const row: Cells[number][number] = {}
      for (const [key, x] of COLUMNS[mode]) row[key] = number(await cut(im, o, x + dx - 9, ROW_Y - 12 + ROW * r, 56, 24))
      team.push(row)
    }
    out.push(team)
  }
  return out
}

async function run(file: Buffer, known: string[]): Promise<Reading | null> {
  const im = await load(file)
  let best: { o: Geo; mode: Mode; cells: Cells; share: number } | null = null
  // Easiest look first. If the numbers don't line up, look again with more contrast, then one half at a time.
  for (const look of ['plain', 'contrast', 'halves', 'usual'] as const) {
    const o = look === 'usual' ? (Math.abs(im.w / im.h - 16 / 9) < 0.02 ? { s: im.w / 1920, ox: 0, oy: 0 } : null) : null
    const seen = o ? [] : look === 'usual' ? null : await findWords(im, look)
    let at = o ?? (seen && locate(seen))
    if (!at) continue
    const all = [...seen!, ...(await headerWords(im, at))]
    at = tighten(all, at, im)
    const mode = findMode(all, at) ?? (await modeFromNumbers(im, at))
    if (!mode) continue
    const cells = await readCells(im, at, mode)
    const used = cells.flat().filter(r => COLUMNS[mode].some(([k]) => r[k] != null)).length
    const share = cells.flat().reduce((n, r) => n + COLUMNS[mode].filter(([k]) => r[k] != null).length, 0) / (8 * COLUMNS[mode].length)
    if (used > 1 && (!best || share > best.share)) best = { o: at, mode, cells, share }
    if (share > 0.95) break
  }
  // Mostly unreadable means it was lined up wrongly. Better to say so than to save rubbish.
  if (!best || best.share < 0.45) return null
  const { o, mode, cells } = best

  const unsure: string[] = []
  const team = async (dx: number) => {
    const rows = []
    for (let r = 0; r < 4; r++) {
      const row: Reading['left_players'][number] = { name: '', ...cells[dx ? 1 : 0][r] }
      if (COLUMNS[mode].every(([k]) => row[k] === null)) continue // empty slot
      const n = await readName(im, o, dx, r, known)
      row.name = n.name
      if (!n.sure) unsure.push(n.name || 'a blank name')
      rows.push(Object.assign(row, { slot: r }))
    }
    return rows
  }
  const left = await team(0), right = await team(RIGHT)
  if (left.length + right.length < 2) return null

  let ls = await teamScore(im, o, 'left', true), rs = await teamScore(im, o, 'right', true)
  const live = ls !== null || rs !== null
  if (!live) { ls = await teamScore(im, o, 'left', false); rs = await teamScore(im, o, 'right', false) }

  const panel: Reading['panel'] = { name: null, eliminations: null, deaths: null, elim_d_ratio: null }
  const gold = goldRow(im, o), owner = gold && (gold.dx ? right : left).find(p => p.slot === gold.r)
  if (owner) {
    const e = number(await cut(im, o, 915, 956, 76, 30), 13, 24), d = number(await cut(im, o, 1124, 956, 76, 30), 13, 24)
    const r = number(await cut(im, o, 1335, 956, 76, 30), 13, 24) // the point is too small to count, so 1.86 reads as 186
    const ratio = r === null ? null : r / 100
    if (e !== null && d !== null) Object.assign(panel, { name: owner.name, eliminations: e, deaths: d, elim_d_ratio: ratio })
  }
  return { is_scoreboard: true, mode, map: await readMap(im, o), left_score: ls, right_score: rs, left_players: left, right_players: right, panel, unsure,
    highlighted: owner ? { side: gold!.dx ? 'right' : 'left', row: (gold!.dx ? right : left).indexOf(owner) } : null }
}

// One at a time: the text reader can't be shared.
let queue: Promise<unknown> = Promise.resolve()
export function readScoreboard(file: Buffer, known: string[]): Promise<Reading | null> {
  const job = queue.then(() => run(file, known))
  queue = job.catch(() => {})
  return job
}
