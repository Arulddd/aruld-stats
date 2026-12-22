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
      <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a7dff" stopOpacity=".5" /><stop offset="1" stopColor="#0a7dff" stopOpacity="0" /></linearGradient></defs>
      <path d={path(rolling) + `L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="url(#fade)" />
      <path d={path(rolling)} className="avg" />
      {points.map((q, i) => <circle key={i} cx={x(i)} cy={y(q.value)} r={i === at ? 6 : 4} className="pt" />)}
      <text x={L} y={H - 6}>{points[0].day}</text><text x={W - R} y={H - 6} textAnchor="end">{points[points.length - 1].day}</text>
    </svg>
  </figure>
}
