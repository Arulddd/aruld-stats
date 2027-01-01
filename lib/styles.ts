/** The looks people can pick at the top of the app, each in dark or light. Each one is a block in app/styles.css or app/more-styles.css. */
export const STYLES = { original: 'Original', clean: 'Clean', gothic: 'Gothic', cyber: 'Cyberpunk', broadcast: 'Broadcast', tactical: 'Tactical', arcade: 'Retro arcade', team: 'Team colours', newspaper: 'Newspaper', blueprint: 'Blueprint', contrast: 'High contrast' } as const
export type Style = keyof typeof STYLES
export const asStyle = (v: unknown): Style => (typeof v === 'string' && Object.hasOwn(STYLES, v) ? (v as Style) : 'original')
/** What <html> needs for a look. Original in the dark is globals.css alone; everything else builds on the flat colours in app/styles.css. */
export const lookAttrs = (style: Style, dark: boolean) => ({ 'data-style': style, 'data-mode': dark ? 'dark' : 'light', 'data-flat': style === 'original' && dark ? undefined : '' })

/** The two colours people pick for the Team colours style: main, then second. */
export type Team = [string, string]
export const TEAM: Team = ['#0c7a4b', '#ffc72c']
const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
export const asTeam = (v: unknown): Team => (Array.isArray(v) && v.length === 2 && v.every(hex) ? [v[0].toLowerCase(), v[1].toLowerCase()] : TEAM)

const parts = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const light = (c: string) => { const [r, g, b] = parts(c).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const mix = (c: string, to: string, t: number) => { const q = parts(to); return '#' + parts(c).map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('') }
/** Moves a colour towards white or black until it can be read on a background. */
const readable = (c: string, on: string, to: string, least = 4.5) => { let t = 0; while (t < 1 && contrast(mix(c, to, t), on) < least) t += 0.05; return mix(c, to, Math.min(t, 1)) }
const textOn = (c: string) => (contrast('#ffffff', c) >= contrast('#000000', c) ? '#ffffff' : '#000000')
/** The colours the Team colours style needs, worked out so words stay readable whatever two colours are picked. */
export function teamVars([a, b]: Team, dark: boolean): Record<string, string> {
  const bg = dark ? '#1e2126' : '#e4e7ea', to = dark ? '#ffffff' : '#000000'
  return { '--a': a, '--on-a': textOn(a), '--b': b, '--on-b': textOn(b), '--a-text': readable(a, bg, to), '--b-text': readable(b, bg, to), '--b-top': readable(b, '#121417', '#ffffff') }
}
