/** The looks people can pick at the bottom of the app. Each one is a block in app/styles.css. */
export const STYLES = { original: 'Original', clean: 'Clean', gothic: 'Gothic', cyber: 'Cyberpunk' } as const
export type Style = keyof typeof STYLES
export const asStyle = (v: unknown): Style => (typeof v === 'string' && Object.hasOwn(STYLES, v) ? (v as Style) : 'original')
