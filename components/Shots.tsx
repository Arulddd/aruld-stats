'use client'
import { useState } from 'react'
import type { Found, ShotsApi } from './useShots'

const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
/** Shows on every page when there's something new in the screenshots folder. */
export function NewShots({ shots, onAdd }: { shots: ShotsApi; onAdd: (list: Found[]) => void }) {
  const list = shots.found
  return <aside className="update ask newshots" aria-label="New screenshots">
    <p role="status"><b>{n(list.length, 'new scoreboard')} in your screenshots folder.</b> {list.length === 1 ? 'Check the numbers and save it.' : 'Check the numbers and save them, one at a time.'}</p>
    <button className="primary" onClick={() => onAdd(list)}>{list.length === 1 ? 'Add it' : `Add all ${list.length}`}</button>
    <button onClick={() => shots.done(list.map(f => f.id))}>{list.length === 1 ? 'Ignore it' : 'Ignore them'}</button>
  </aside>
}
/** The screenshots folder setting, on Add matches. */
export function ShotsFolder({ shots, onAdd }: { shots: ShotsApi; onAdd: (list: Found[]) => void }) {
  const { folder, missing, odd } = shots.state, [said, setSaid] = useState('')
  async function pick() {
    setSaid('')
    // The app window provides this. It's missing until the app has been reopened after the update that added it.
    if (!window.aruldApp?.folder) return setSaid('Close Stat Fiend and open it again, then choose your folder.')
    const to = await window.aruldApp.folder(folder ?? undefined).catch(() => null)
    if (to) await shots.choose(to)
  }
  return <section className="shotsfolder"><h2>Find my screenshots for me</h2>
    {!folder ? <><p>Choose the folder your screenshots are saved in. When you open the app after playing, your new scoreboards are ready to add.</p><button onClick={pick}>Choose folder</button></>
      : <><p>Looking in <b className="path">{folder}</b></p>
        {missing && <p className="alert" role="alert">That folder can’t be opened. It may have been moved or renamed. Choose it again.</p>}
        {!missing && !shots.found.length && <p className="muted">Nothing new right now. It looks whenever you have the app open in front of you.</p>}
        {odd.length > 0 && <p className="muted">{n(odd.length, 'picture')} from the last day didn’t look like {odd.length === 1 ? 'a scoreboard' : 'scoreboards'}. <button className="quiet" onClick={async () => onAdd(await shots.openOdd())}>Check {odd.length === 1 ? 'it' : 'them'} anyway</button></p>}
        <div className="row start"><button onClick={pick}>Change folder</button><button className="quiet" onClick={() => shots.choose(null)}>Stop looking</button></div></>}
    {(said || shots.error) && <p className="alert" role="alert">{said || shots.error}</p>}
    <p className="muted">Your screenshots stay where they are. They’re only read on this PC, and never uploaded.</p>
  </section>
}
/** Open for new people, and folded away once they've got the hang of it. */
export function HowTo({ open }: { open: boolean }) {
  return <details className="howto" open={open}><summary>How to add your matches</summary><ol>
    <li><b>Screenshot the scoreboard at the end of every map.</b> Press <kbd>Windows</kbd> + <kbd>Print Screen</kbd>, and Windows saves it in Pictures, in a folder called Screenshots. Capture the whole screen, and use your own screenshot, because your deaths only show on yours.</li>
    <li><b>Choose that folder once, under “Find my screenshots for me”.</b> After you’ve played, open Stat Fiend and it shows your new scoreboards. Click Add, and they’re all lined up for you.</li>
    <li><b>Check the numbers and save.</b> Fix anything that was misread, and fill in who you played. That’s it.</li>
  </ol><p>On a console, or using a different screenshot key? Put the pictures in any folder on this PC and choose that one. You can also drop them on this page or paste one with <kbd>Ctrl</kbd> + <kbd>V</kbd>.</p></details>
}
