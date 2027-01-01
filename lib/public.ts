// Public profiles: the short summary of someone's own stats that other players can look up, and only if they chose to be public.
import { role } from './awards'
import { ME, outings } from './profile'
import { mean, ratio } from './stats'
import { Match, Mode, MODES, MODE_KEYS, StatKey } from './types'

export const ROLES = ['Does it all', 'Support', 'Slayer', 'Objective', 'All-rounder']
export type ModeStats = { maps: number; w: number; l: number; d: number; kills: number | null; kd: number | null; score: number | null } & Partial<Record<StatKey, number | null>>
export type Stats = { role: string | null; maps: number; w: number; l: number; d: number; kd: number | null; modes: Partial<Record<Mode, ModeStats>> }
export type PublicProfile = { name: string; updated: string; stats: Stats }

const two = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100)
/** Only my own numbers, added up. Never who I played with or against, or anything about a single match. */
export function summary(list: Match[]): Stats | null {
  const os = outings(list, ME)
  if (!os.length) return null
  const wld = (x: typeof os) => ({ maps: x.length, w: x.filter(o => o.result === 'win').length, l: x.filter(o => o.result === 'loss').length, d: x.filter(o => o.result === 'draw').length })
  const kd = (x: typeof os) => two(ratio(x.filter(o => o.p.deaths != null).map(o => o.p), 'kills'))
  const modes: Stats['modes'] = {}
  for (const k of MODE_KEYS) {
    const x = os.filter(o => o.match.mode === k), avg = (s: StatKey) => two(mean(x.map(o => o.p[s])))
    if (x.length) modes[k] = { ...wld(x), kills: avg('kills'), kd: kd(x), score: avg('score'), ...Object.fromEntries(MODES[k].columns.map(c => [c.key, avg(c.key)])) }
  }
  return { role: role(os)?.name ?? null, ...wld(os), kd: kd(os), modes }
}
/** Whatever comes back from the internet is rebuilt piece by piece. Anything odd is left out. */
export function asPublic(x: any): PublicProfile | null {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e7 ? v : null), n = (v: unknown) => Math.floor(num(v) ?? 0)
  const name = typeof x?.name === 'string' ? x.name.trim().slice(0, 40) : '', s = x?.stats
  if (!name || !s || typeof s !== 'object' || !n(s.maps)) return null
  const wld = (o: any) => ({ maps: n(o.maps), w: n(o.w), l: n(o.l), d: n(o.d) }), modes: Stats['modes'] = {}
  for (const k of MODE_KEYS) {
    const o = s.modes?.[k]
    if (o && typeof o === 'object' && n(o.maps)) modes[k] = { ...wld(o), kills: num(o.kills), kd: num(o.kd), score: num(o.score), ...Object.fromEntries(MODES[k].columns.map(c => [c.key, num(o[c.key])])) }
  }
  return { name, updated: typeof x.updated === 'string' && !Number.isNaN(Date.parse(x.updated)) ? x.updated : '', stats: { role: ROLES.includes(s.role) ? s.role : null, ...wld(s), kd: num(s.kd), modes } }
}
export const rate = (s: { w: number; l: number }) => (s.w + s.l ? (100 * s.w) / (s.w + s.l) : null)
