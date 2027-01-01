/** The looks people can pick at the top of the app, each in dark or light. Each one is a block in app/styles.css. */
export const STYLES = { original: 'Original', clean: 'Clean', gothic: 'Gothic', cyber: 'Cyberpunk' } as const
export type Style = keyof typeof STYLES
export const asStyle = (v: unknown): Style => (typeof v === 'string' && Object.hasOwn(STYLES, v) ? (v as Style) : 'original')
/** What <html> needs for a look. Original in the dark is globals.css alone; everything else builds on the flat colours in app/styles.css. */
export const lookAttrs = (style: Style, dark: boolean) => ({ 'data-style': style, 'data-mode': dark ? 'dark' : 'light', 'data-flat': style === 'original' && dark ? undefined : '' })
