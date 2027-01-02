'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Match, Mode, MODES, MODE_KEYS, Player, Side, StatKey, blankPlayer } from '@/lib/types'
import { toTop } from './Titlebar'
import { guessOpponent, opponents as teamsPlayed } from '@/lib/insights'
import { suggestResult, toMatch } from '@/lib/reading'
import { numberOf, takenAt } from '@/lib/order'
import { HowTo, ShotsFolder } from './Shots'
import type { Found, ShotsApi } from './useShots'

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function blankMatch(myName: string): Match {
  const players = (['us', 'them'] as Side[]).flatMap(s => [1, 2, 3, 4].map(i => blankPlayer(s, i)))
  players[0].name = myName; players[0].is_me = true
  return { played_on: localDate(new Date()), mode: 'hardpoint', map: null, match_type: 'league', opponent: null, score_us: 0, score_them: 0, result: 'draw', notes: null, players }
}

const taken = (f: File) => takenAt(f.name, f.lastModified).getTime()
const byTaken = (a: File, b: File) => taken(a) - taken(b) || a.name.localeCompare(b.name, undefined, { numeric: true })

type Item = { shot?: string; key: number; file: File; url: string; state: 'waiting' | 'ready' | 'failed'; match?: Match; warnings: string[]; error?: string }
type Last = Pick<Match, 'played_on' | 'opponent' | 'match_type'>

/** Two records of the same map. */
export const sameMatch = (x: Match, m: Match) => x.played_on === m.played_on && x.mode === m.mode && x.score_us === m.score_us && x.score_them === m.score_them
  && x.players.find(p => p.is_me)?.kills === m.players.find(p => p.is_me)?.kills

export async function readShot(file: File, myName: string) {
  const res = await fetch('/api/read', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file }).catch(() => { throw new Error('The app has stopped. Close it and open it again.') })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(body.error ?? 'The screenshot couldn’t be read. Skip it, or enter it by hand.'), { status: res.status })
  const t = takenAt(file.name, file.lastModified), out = toMatch(body.reading, localDate(t), myName)
  return { ...out, match: { ...out.match, taken_at: t.toISOString() } }
}

type AddProps = { active: boolean; existing: Match[]; myName: string; onQueue: (left: number, byHand: boolean) => void; shots: ShotsApi; incoming: Found[]; onTaken: () => void; onAddShots: (list: Found[]) => void; onSaved: (m: Match, more: boolean) => Promise<void>; onDone: () => void }
/** Takes one screenshot or a whole night's worth. They're read in the background while you check them one at a time. */
export default function AddMatch({ active, existing, myName, onQueue, onSaved, onDone, shots, incoming, onTaken, onAddShots }: AddProps) {
  const [items, setItems] = useState<Item[]>([]), [total, setTotal] = useState(0), [byHand, setByHand] = useState(false), [last, setLast] = useState<Last | null>(null)
  const picker = useRef<HTMLInputElement>(null), next = useRef(0), reading = useRef(false)

  const add = useCallback((list: Iterable<File>) => {
    const files = [...list].sort(byTaken)
    if (!files.length) return
    setTotal(t => t + files.length)
    setItems(old => [...old, ...files.map((file): Item => ({ key: next.current++, file, url: URL.createObjectURL(file), state: 'waiting', warnings: [] }))])
  }, [])

  // From the screenshots folder. Most have already been read, so they're ready to check straight away.
  useEffect(() => {
    if (!incoming.length) return
    setTotal(t => t + incoming.length)
    setItems(old => [...old, ...[...incoming].sort((a, b) => byTaken(a.file, b.file)).map((f): Item => ({ key: next.current++, file: f.file, url: URL.createObjectURL(f.file), shot: f.id, state: f.match ? 'ready' : 'waiting', match: f.match, warnings: f.warnings ?? [] }))])
    onTaken()
  }, [incoming, onTaken])

  useEffect(() => { onQueue(items.length, byHand) }, [items.length, byHand, onQueue])
  useEffect(() => {
    const item = items.find(i => i.state === 'waiting')
    if (!item || reading.current) return
    reading.current = true
    readShot(item.file, myName).then(
      out => ({ state: 'ready' as const, ...out }),
      e => ({ state: 'failed' as const, error: e instanceof Error ? e.message : 'The screenshot couldn’t be read.' }),
    ).then(patch => { reading.current = false; setItems(old => old.map(i => (i.key === item.key ? { ...i, ...patch } : i))) })
  }, [items, myName])
  useEffect(() => {
    if (!active || items.length || byHand) return
    const paste = (e: ClipboardEvent) => add([...(e.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/')))
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [active, items.length, byHand, add])

  const item = items[0], number = total - items.length + 1
  const drop = () => {
    URL.revokeObjectURL(item.url)
    if (item.shot) shots.done([item.shot])
    setItems(old => old.slice(1))
    if (items.length === 1) { setTotal(0); setLast(null); if (total > 1) onDone() }
  }
  const saved = async (m: Match) => {
    setLast({ played_on: m.played_on, opponent: m.opponent, match_type: m.match_type })
    await onSaved(m, items.length > 1)
    if (item) drop(); else setByHand(false)
  }

  if (!item && byHand) return <Review title="Enter a match" match={blankMatch(myName)} existing={existing} myName={myName} onSaved={saved} onCancel={() => setByHand(false)} cancel="Cancel" />
  if (!item) return <>
    <h1>Add matches</h1>
    <HowTo open={existing.length < 5} />
    <div className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files) }}>
      <p>Drop your scoreboards here, one or a whole night’s worth. You can also paste one with Ctrl+V.</p>
      <button className="primary" onClick={() => picker.current?.click()}>Choose screenshots</button>
      <button className="quiet" onClick={() => setByHand(true)}>Enter by hand</button>
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files ?? []); e.target.value = '' }} />
    </div>
    <ShotsFolder shots={shots} onAdd={onAddShots} />
  </>

  const many = total > 1, title = many ? `Match ${number} of ${total}` : 'Check and save'
  const read = items.filter(i => i.state !== 'waiting').length
  const progress = many && <div className="progress"><progress max={total} value={number - 1} aria-label="Matches checked" /><span className="muted">{items.length === 1 ? 'Last one' : read === items.length ? `${items.length} left to check` : `${items.length} left to check, ${items.length - read} still being read`}</span></div>
  if (item.state !== 'ready') return <>
    <h1>{title}</h1>{progress}
    <div className="drop"><img src={item.url} alt="Your screenshot" />
      {item.state === 'waiting' ? <p role="status">Reading the scoreboard…</p> : <>
        <p className="alert" role="alert">{item.error}</p>
        <button className="primary" onClick={() => setItems(old => old.map((i, n) => (n ? i : { ...i, state: 'ready', match: { ...blankMatch(myName), played_on: localDate(new Date(taken(i.file))), taken_at: new Date(taken(i.file)).toISOString() } })))}>Enter by hand</button>
        <button className="quiet" onClick={drop}>{many ? 'Skip this one' : 'Try another'}</button></>}
    </div>
  </>
  const same = last && last.played_on === item.match!.played_on
  return <Review key={item.key} title={title} near={[...existing, ...items.slice(1).flatMap(i => i.match ?? [])]} progress={progress} shot={item.url} existing={existing} myName={myName} onSaved={saved} onCancel={drop} cancel={many ? 'Skip this one' : 'Cancel'}
    save={items.length > 1 ? 'Save and next' : undefined}
    match={same ? { ...item.match!, opponent: last.opponent, match_type: last.match_type } : item.match!}
    warnings={same && last.opponent ? [...item.warnings, `Opponent copied from your last match: ${last.opponent}. Change it if this was a different team.`] : item.warnings} />
}

export function EditMatch({ match, existing, myName, onSaved, onCancel }: { match: Match; existing: Match[]; myName: string; onSaved: () => void; onCancel: () => void }) {
  return <Review title="Edit match" match={match} existing={existing} myName={myName} onSaved={async () => onSaved()} onCancel={onCancel} cancel="Cancel" />
}

type Props = { title: string; match: Match; existing: Match[]; /** Saved maps and the ones still waiting, to work out which map of the series this is. */ near?: Match[]; myName: string; onSaved: (m: Match) => Promise<void>; onCancel: () => void; cancel: string; save?: string; shot?: string; warnings?: string[]; progress?: React.ReactNode }
function Review({ title, match, existing, near = existing, myName, onSaved, onCancel, cancel, save: saveLabel = 'Save match', shot, warnings = [], progress }: Props) {
  const [m, setM] = useState<Match>(match)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(toTop, [])

  const set = (patch: Partial<Match>) => setM({ ...m, ...patch })
  const setScore = (patch: { score_us?: number; score_them?: number }) => { const n = { ...m, ...patch }; setM({ ...n, result: suggestResult(n.score_us, n.score_them) }) }
  const setPlayer = (p: Player, patch: Partial<Player>) => set({ players: m.players.map(q => q === p ? { ...q, ...patch } : q) })
  const cols: { key: StatKey; label: string }[] = [{ key: 'score', label: 'Score' }, { key: 'kills', label: 'Kills' }, ...MODES[m.mode].columns, { key: 'eliminations', label: 'Elims' }, { key: 'deaths', label: 'Deaths' }]
  const wholeNumber = (s: string) => { const d = s.replace(/\D/g, '').slice(0, 6); return d === '' ? null : Number(d) }
  const twin = existing.find(x => x.id !== m.id && sameMatch(x, m))
  const number = numberOf(m, near)
  const maps = [...new Set(existing.map(x => x.map).filter(Boolean))] as string[], opponents = teamsPlayed(existing).map(t => t.name)
  const guess = m.opponent?.trim() ? null : guessOpponent(m, existing), chips = m.opponent?.trim() ? [] : [...(guess ? [guess] : []), ...opponents.filter(o => o !== guess)].slice(0, 5)

  async function save() {
    if (!m!.players.some(p => p.is_me)) return setError('Pick your row with the “Me” button first.')
    if (!m!.played_on) return setError('Pick the date you played.')
    setBusy(true); setError('')
    const allowed = new Set<StatKey>(cols.map(c => c.key))
    const players = m!.players.filter(p => p.name.trim() || p.is_me).map(p => {
      const q = { ...p, name: p.name.trim() || myName }
      for (const c of ['obj_time', 'plants', 'defuses', 'captures', 'data_uploaded'] as StatKey[]) if (!allowed.has(c)) q[c] = null
      return q
    })
    const res = await fetch('/api/matches', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...m, players }) }).catch(() => null)
    const body = await res?.json().catch(() => null)
    if (!res?.ok) { setBusy(false); return setError('The match wasn’t saved. ' + (body?.error ?? 'Close the app, open it again and retry.')) }
    await onSaved({ ...m, id: body.id, players })
  }
  const team = (side: Side, title: string) => <div className={'team edit ' + side}><div className="scroll"><table>
    <thead><tr><th scope="col">{title}</th>{side === 'us' && <th scope="col">Me</th>}{cols.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
    <tbody>{m.players.filter(p => p.side === side).map(p => <tr key={p.position} className={p.is_me ? 'me' : ''}>
      <td><input aria-label={`${title} player ${p.position} name`} value={p.name} onChange={e => setPlayer(p, { name: e.target.value })} /></td>
      {side === 'us' && <td><input type="radio" name="me" aria-label={`${p.name || 'Player ' + p.position} is me`} checked={p.is_me} onChange={() => set({ players: m.players.map(q => ({ ...q, is_me: q === p })) })} /></td>}
      {cols.map(c => <td key={c.key}><input className="n" inputMode="numeric" aria-label={`${p.name || 'Player ' + p.position} ${c.label}`} value={p[c.key] ?? ''} placeholder="–" onChange={e => setPlayer(p, { [c.key]: wholeNumber(e.target.value) })} /></td>)}
    </tr>)}</tbody></table></div></div>

  return <>
    <h1>{title}</h1>{progress}
    {shot && <img className="shot" src={shot} alt="The screenshot being checked" />}
    {number && <p className="mapof"><b>Map {number}</b> of this series</p>}
    {warnings.length > 0 && <ul className="notes">{warnings.map(w => <li key={w}>{w}</li>)}</ul>}
    {twin && <p className="alert">This looks like a match you’ve already saved. Check before saving it twice.</p>}
    <div className="fields">
      <label>Mode<select value={m.mode} onChange={e => set({ mode: e.target.value as Mode })}>{MODE_KEYS.map(k => <option key={k} value={k}>{MODES[k].label}</option>)}</select></label>
      <label>Map<input list="maps" value={m.map ?? ''} onChange={e => set({ map: e.target.value })} /></label>
      <label>Date<input type="date" value={m.played_on} onChange={e => set({ played_on: e.target.value })} /></label>
      <label>Type<select value={m.match_type} onChange={e => set({ match_type: e.target.value as Match['match_type'] })}><option value="league">League</option><option value="scrim">Scrim</option></select></label>
      <label>Opponent<input list="opponents" value={m.opponent ?? ''} onChange={e => set({ opponent: e.target.value })} /></label>
      <label>Your score<input inputMode="numeric" value={m.score_us} onChange={e => setScore({ score_us: wholeNumber(e.target.value) ?? 0 })} /></label>
      <label>Their score<input inputMode="numeric" value={m.score_them} onChange={e => setScore({ score_them: wholeNumber(e.target.value) ?? 0 })} /></label>
      <label>Result<select value={m.result} onChange={e => set({ result: e.target.value as Match['result'] })}><option value="win">Win</option><option value="loss">Loss</option><option value="draw">Draw</option></select></label>
    </div>
    {chips.length > 0 && <div className="chips"><span className="muted">{guess ? `This looks like ${guess}, from the players’ names.` : 'Teams you’ve played:'}</span>{chips.map(c => <button key={c} type="button" className={c === guess ? 'guess' : ''} onClick={() => set({ opponent: c })}>{c}</button>)}</div>}
    <datalist id="maps">{maps.map(x => <option key={x} value={x} />)}</datalist><datalist id="opponents">{opponents.map(x => <option key={x} value={x} />)}</datalist>
    <div className="teams wide">{team('us', 'Your team')}{team('them', 'Opponents')}</div>
    <label>Notes<textarea rows={2} value={m.notes ?? ''} onChange={e => set({ notes: e.target.value })} /></label>
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="row start"><button className="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : saveLabel}</button><button className="quiet" disabled={busy} onClick={onCancel}>{cancel}</button></div>
  </>
}
