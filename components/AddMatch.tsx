'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Match, Mode, MODES, MODE_KEYS, Player, Side, StatKey, blankPlayer } from '@/lib/types'
import { suggestResult, toMatch } from '@/lib/reading'

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function blankMatch(myName: string): Match {
  const players = (['us', 'them'] as Side[]).flatMap(s => [1, 2, 3, 4].map(i => blankPlayer(s, i)))
  players[0].name = myName; players[0].is_me = true
  return { played_on: localDate(new Date()), mode: 'hardpoint', map: null, match_type: 'league', opponent: null, score_us: 0, score_them: 0, result: 'draw', notes: null, players }
}

type Props = { initial: Match | null; existing: Match[]; myName: string; onSaved: () => void; onCancel: () => void }
export default function AddMatch({ initial, existing, myName, onSaved, onCancel }: Props) {
  const [m, setM] = useState<Match | null>(initial)
  const [shot, setShot] = useState(''), [warnings, setWarnings] = useState<string[]>([])
  const [error, setError] = useState(''), [busy, setBusy] = useState<'' | 'reading' | 'saving'>('')
  const picker = useRef<HTMLInputElement>(null)

  const read = useCallback(async (file: File) => {
    setError(''); setBusy('reading')
    try {
      setShot(URL.createObjectURL(file))
      const res = await fetch('/api/read', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file }).catch(() => { throw new Error('The app has stopped. Close it and open it again.') })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'The screenshot couldn’t be read. Try again, or enter it by hand.')
      const out = toMatch(body.reading, localDate(new Date(file.lastModified || Date.now())), myName)
      setM(out.match); setWarnings(out.warnings)
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Try again.') }
    setBusy('')
  }, [myName])

  useEffect(() => {
    if (m) return
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find(f => f.type.startsWith('image/')); if (f) read(f) }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [m, read])

  if (!m) return <>
    <h1>Add match</h1>
    <div className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !busy) read(f) }}>
      {shot && <img src={shot} alt="Your screenshot" />}
      {busy ? <p role="status">Reading the scoreboard…</p> : <>
        <p>Drop a scoreboard here, paste it with Ctrl+V, or choose a file.</p>
        <button className="primary" onClick={() => picker.current?.click()}>Choose screenshot</button>
        <button className="quiet" onClick={() => setM(blankMatch(myName))}>Enter by hand</button></>}
      <input ref={picker} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = '' }} />
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
  </>

  const set = (patch: Partial<Match>) => setM({ ...m, ...patch })
  const setScore = (patch: { score_us?: number; score_them?: number }) => { const n = { ...m, ...patch }; setM({ ...n, result: suggestResult(n.score_us, n.score_them) }) }
  const setPlayer = (p: Player, patch: Partial<Player>) => set({ players: m.players.map(q => q === p ? { ...q, ...patch } : q) })
  const cols: { key: StatKey; label: string }[] = [{ key: 'score', label: 'Score' }, { key: 'kills', label: 'Kills' }, ...MODES[m.mode].columns, { key: 'eliminations', label: 'Elims' }, { key: 'deaths', label: 'Deaths' }]
  const wholeNumber = (s: string) => { const d = s.replace(/\D/g, '').slice(0, 6); return d === '' ? null : Number(d) }
  const twin = existing.find(x => x.id !== m.id && x.played_on === m.played_on && x.mode === m.mode && x.score_us === m.score_us && x.score_them === m.score_them
    && x.players.find(p => p.is_me)?.kills === m.players.find(p => p.is_me)?.kills)
  const maps = [...new Set(existing.map(x => x.map).filter(Boolean))] as string[], opponents = [...new Set(existing.map(x => x.opponent).filter(Boolean))] as string[]

  async function save() {
    if (!m!.players.some(p => p.is_me)) return setError('Pick your row with the “Me” button first.')
    if (!m!.played_on) return setError('Pick the date you played.')
    setBusy('saving'); setError('')
    const allowed = new Set<StatKey>(cols.map(c => c.key))
    const players = m!.players.filter(p => p.name.trim() || p.is_me).map(p => {
      const q = { ...p, name: p.name.trim() || myName }
      for (const c of ['obj_time', 'plants', 'defuses', 'captures', 'data_uploaded'] as StatKey[]) if (!allowed.has(c)) q[c] = null
      return q
    })
    const res = await fetch('/api/matches', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...m, players }) }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy('')
    if (!res?.ok) setError('The match wasn’t saved. ' + (body?.error ?? 'Close the app, open it again and retry.'))
    else onSaved()
  }
  const team = (side: Side, title: string) => <div className={'team edit ' + side}><div className="scroll"><table>
    <thead><tr><th scope="col">{title}</th>{side === 'us' && <th scope="col">Me</th>}{cols.map(c => <th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
    <tbody>{m.players.filter(p => p.side === side).map(p => <tr key={p.position} className={p.is_me ? 'me' : ''}>
      <td><input aria-label={`${title} player ${p.position} name`} value={p.name} onChange={e => setPlayer(p, { name: e.target.value })} /></td>
      {side === 'us' && <td><input type="radio" name="me" aria-label={`${p.name || 'Player ' + p.position} is me`} checked={p.is_me} onChange={() => set({ players: m.players.map(q => ({ ...q, is_me: q === p })) })} /></td>}
      {cols.map(c => <td key={c.key}><input className="n" inputMode="numeric" aria-label={`${p.name || 'Player ' + p.position} ${c.label}`} value={p[c.key] ?? ''} placeholder="–" onChange={e => setPlayer(p, { [c.key]: wholeNumber(e.target.value) })} /></td>)}
    </tr>)}</tbody></table></div></div>

  return <>
    <h1>{initial ? 'Edit match' : 'Check and save'}</h1>
    {shot && <img className="shot" src={shot} alt="The screenshot being checked" />}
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
    <datalist id="maps">{maps.map(x => <option key={x} value={x} />)}</datalist><datalist id="opponents">{opponents.map(x => <option key={x} value={x} />)}</datalist>
    <div className="teams wide">{team('us', 'Your team')}{team('them', 'Opponents')}</div>
    <label>Notes<textarea rows={2} value={m.notes ?? ''} onChange={e => set({ notes: e.target.value })} /></label>
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="row start"><button className="primary" disabled={!!busy} onClick={save}>{busy === 'saving' ? 'Saving…' : 'Save match'}</button><button className="quiet" onClick={onCancel}>Cancel</button></div>
  </>
}
