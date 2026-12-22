import { Match, Mode, MODES, MODE_KEYS } from '@/lib/types'
export type TypeFilter = 'all' | Match['match_type']
export default function Filters({ mode, setMode, type, setType }: { mode: Mode; setMode: (m: Mode) => void; type: TypeFilter; setType: (t: TypeFilter) => void }) {
  return <div className="filters">
    <div className="seg" role="group" aria-label="Mode">
      {MODE_KEYS.map(m => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{MODES[m].label}</button>)}
    </div>
    <label className="inline">Show
      <select value={type} onChange={e => setType(e.target.value as TypeFilter)}>
        <option value="all">League and scrims</option><option value="league">League only</option><option value="scrim">Scrims only</option>
      </select>
    </label>
  </div>
}
