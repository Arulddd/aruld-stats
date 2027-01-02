export type Mode = 'hardpoint' | 'snd' | 'hijack'
export type Side = 'us' | 'them'
export type StatKey = 'score' | 'kills' | 'eliminations' | 'deaths' | 'obj_time' | 'plants' | 'defuses' | 'captures' | 'data_uploaded'

export const MODES: Record<Mode, { label: string; columns: { key: StatKey; label: string }[] }> = {
  hardpoint: { label: 'Hardpoint', columns: [{ key: 'obj_time', label: 'Obj. time' }] },
  snd: { label: 'Search and Destroy', columns: [{ key: 'plants', label: 'Plants' }, { key: 'defuses', label: 'Defuses' }] },
  hijack: { label: 'Hijack', columns: [{ key: 'captures', label: 'Captures' }, { key: 'data_uploaded', label: 'Data' }] },
}
export const MODE_KEYS = Object.keys(MODES) as Mode[]
export const STAT_KEYS: StatKey[] = ['score', 'kills', 'eliminations', 'deaths', 'obj_time', 'plants', 'defuses', 'captures', 'data_uploaded']

export type Player = { side: Side; position: number; name: string; is_me: boolean } & Record<StatKey, number | null>
export type Match = {
  id?: string
  played_on: string
  mode: Mode
  map: string | null
  match_type: 'league' | 'scrim'
  opponent: string | null
  score_us: number
  score_them: number
  result: 'win' | 'loss' | 'draw'
  notes: string | null
  created_at?: string
  /** When the screenshot was taken, if it came from one. */
  taken_at?: string
  /** Which map of a best of five this is, if they said so themselves. */
  slot?: number
  /** Its place among all the maps. Worked out each time they're loaded, and never saved. */
  seq?: number
  /** Set when a teammate added this map, to say who. It can't be edited here. */
  shared?: string
  players: Player[]
}

// Clan tags change, so "[ABC]Player" and "Player" count as the same player.
export const bareName = (n: string) => n.replace(/^\s*\[[^\]]*\]\s*/, '').trim()
export const nameKey = (n: string) => bareName(n).toLowerCase()
export const isSameName = (a: string, b: string) => nameKey(a) !== '' && nameKey(a) === nameKey(b)

export const blankPlayer = (side: Side, position: number): Player => ({
  side, position, name: '', is_me: false, score: null, kills: null, eliminations: null, deaths: null,
  obj_time: null, plants: null, defuses: null, captures: null, data_uploaded: null,
})
