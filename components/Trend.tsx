'use client'
import { useEffect, useState } from 'react'
import { fmt, mean } from '@/lib/stats'

export type Point = { value: number; day: string; label: string; result: string }
const H = 230, L = 40, R = 14, T = 14, B = 26

export default function Trend({ points, dp, avgDp, name }: { points: Point[]; dp: number; avgDp: number; name: string }) {
  const [W, setW] = useState(720)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 760px)'), fit = () => setW(q.matches ? 360 : 720)
    fit(); q.addEventListener('change', fit)
    return () => q.removeEventListener('change', fit)
  }, [])
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2) return <p className="muted">Two maps with this stat are needed to draw a trend.</p>
  const rolling = points.map((_, i) => mean(points.slice(Math.max(0, i - 4), i + 1).map(p => p.value))!)
  const raw = Math.max(...points.map(p => p.value)) || 1
  const mag = 10 ** Math.floor(Math.log10(raw / 4)), step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s * 4 >= raw)!
  const max = step * 4
  const x = (i: number) => L + (i * (W - L - R)) / (points.length - 1), y = (v: number) => H - B - (v / max) * (H - T - B)
  const path = (vs: number[]) => vs.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('')
  const gap = (W - L - R) / (points.length - 1)
  // Other styles draw each map as a bar, a stack of blocks, a cross or a stem.
  const bar = Math.min(30, gap * 0.74)
  // Gothic draws each map as a spire, and Cyberpunk draws the average in steps. The styles show and hide them.
  const half = Math.min(9, gap * 0.36)
  const spire = (i: number, v: number) => { const a = x(i), t = y(v), b = y(0), s = Math.min(t + half * 2.4, b); return `M${a - half} ${b}V${s}Q${a - half * 0.8} ${t + half} ${a} ${t}Q${a + half * 0.8} ${t + half} ${a + half} ${s}V${b}Z` }
  const steps = rolling.map((v, i) => (i ? 'H' + (x(i) - gap / 2).toFixed(1) + 'V' : `M${x(0)} `) + y(v).toFixed(1)).join('') + 'H' + x(points.length - 1)
  const at = hover ?? points.length - 1, p = points[at]
  if (!p) return null
  return <figure className="trend">
    <figcaption>
      <span><i className="dot" />Each map</span><span><i className="line" />Average of last five</span>
      <output>{p.label}, {p.result}: <b>{fmt(p.value, dp)}</b> <span className="muted">(average {fmt(rolling[at], avgDp)})</span></output>
    </figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} over ${points.length} maps, latest ${fmt(p.value, dp)}`}
      onPointerMove={e => {
        const b = e.currentTarget.getBoundingClientRect()
        const i = Math.round(((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (points.length - 1))
        setHover(Math.min(points.length - 1, Math.max(0, i)))
      }} onPointerLeave={() => setHover(null)}>
      {[0, 1, 2, 3, 4].map(i => <g key={i}><line x1={L} x2={W - R} y1={y(i * step)} y2={y(i * step)} className="grid" />
        <text x={L - 8} y={y(i * step) + 4} textAnchor="end">{+(i * step).toFixed(2)}</text></g>)}
      <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className="cross" />
      <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="fade" stopOpacity=".5" /><stop offset="1" className="fade" stopOpacity="0" /></linearGradient></defs>
      <path d={path(rolling) + `L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="url(#fade)" className="under" />
      {points.map((q, i) => <path key={i} d={spire(i, q.value)} className={i === at ? 'spire now' : 'spire'} />)}
      <defs><pattern id="blocks" width="6" height="6" patternUnits="userSpaceOnUse" y={y(0)}><rect width="6" height="4.4" className="block" /></pattern>
        <pattern id="blocksnow" width="6" height="6" patternUnits="userSpaceOnUse" y={y(0)}><rect width="6" height="4.4" className="block now" /></pattern>
        <pattern id="halftone" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="1.7" cy="1.7" r="1.1" className="speck" /></pattern></defs>
      {points.map((q, i) => <g key={i} className={i === at ? 'mark-on' : ''}><rect x={Math.max(L, x(i) - bar / 2)} width={Math.min(bar, x(i) + bar / 2 - L)} y={y(q.value)} height={y(0) - y(q.value)} className="col" /><path d={`M${x(i)} ${y(0)}V${y(q.value)}`} className="stem" />
        <path d={`M${x(i) - 3.5} ${y(q.value) - 3.5}l7 7m0-7l-7 7`} className="ex" /></g>)}
      <path d={path(rolling)} className="avg" />
      <path d={steps + `V${y(0)}H${x(0)}Z`} className="stepfill" /><path d={steps} className="steps" />
      {points.map((q, i) => <circle key={i} cx={x(i)} cy={y(q.value)} r={i === at ? 6 : 4} className="pt" />)}
      <text x={L} y={H - 6}>{points[0].day}</text><text x={W - R} y={H - 6} textAnchor="end">{points[points.length - 1].day}</text>
    </svg>
  </figure>
}
