'use client'
import { useMemo, useState } from 'react'
import { Match, bareName } from '@/lib/types'
import { ME, keyOf, myTeamIn, outings } from '@/lib/profile'

type Found = { id: string; name: string; maps: number }
/** The search box in the top strip. It covers everyone who has been in a lobby on this PC, and opens their profile. */
export default function Finder({ matches, myName, onOpen }: { matches: Match[]; myName: string; onOpen: (id: string) => void }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0)
  const people = useMemo(() => {
    const all = new Map<string, Found>()
    for (const m of matches) for (const p of m.players) {
      const id = keyOf(p)
      if (id) all.set(id, { id, name: id === ME ? myName : bareName(p.name), maps: (all.get(id)?.maps ?? 0) + 1 })
    }
    return [...all.values()]
  }, [matches, myName])
  const q = bareName(text).toLowerCase(), starts = (f: Found) => Number(f.name.toLowerCase().startsWith(q))
  const found = q ? people.filter(f => f.name.toLowerCase().includes(q)).sort((a, b) => starts(b) - starts(a) || b.maps - a.maps).slice(0, 8) : []
  const showing = open && q !== '', pick = Math.min(at, found.length - 1)
  const note = (f: Found) => {
    if (f.id === ME) return 'You'
    const os = outings(matches, f.id), on = os.filter(myTeamIn).length, off = os.length - on
    return [on && `${on} with you`, off && `${off} against you`].filter(Boolean).join(', ')
  }
  const choose = (f?: Found) => { if (!f) return; setText(''); setOpen(false); setAt(0); (document.activeElement as HTMLElement | null)?.blur(); onOpen(f.id) }
  return <div className="finder" role="search">
    <input type="text" role="combobox" aria-label="Find a player" placeholder="Find a player" autoComplete="off" spellCheck={false} maxLength={40} aria-expanded={showing} aria-controls="found" aria-autocomplete="list" aria-activedescendant={showing && found.length ? 'found-' + pick : undefined}
      value={text} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onChange={e => { setText(e.target.value); setAt(0); setOpen(true) }}
      onKeyDown={e => {
        if (e.key === 'Enter') choose(found[pick])
        else if (e.key === 'Escape') { setText(''); setOpen(false) }
        else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) { e.preventDefault(); setOpen(true); setAt((pick + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length) }
      }} />
    {/* Pressing the mouse would take the cursor out of the box and close the list before the click landed. */}
    {showing && (found.length ? <ul id="found" role="listbox" aria-label="Players" onMouseDown={e => e.preventDefault()}>{found.map((f, i) =>
      <li key={f.id} id={'found-' + i} role="option" aria-selected={i === pick} onMouseEnter={() => setAt(i)} onClick={() => choose(f)}><b>{f.name}</b><small>{note(f)}</small></li>)}</ul>
      : <p id="found" role="status">Nobody by that name in your matches.</p>)}
  </div>
}
