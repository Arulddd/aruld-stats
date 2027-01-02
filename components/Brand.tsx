import { LOGO_WIDTH, MARK, NAME, SMALL_MARK } from '@/lib/logo'

/** The Stat Fiend logo, in the colours of whichever style is on. The large one, on the welcome screen, has the Aruld logo underneath. In the app the credit is in the footer. */
export default function Brand({ large }: { large?: boolean }) {
  const mark = large ? MARK : SMALL_MARK
  return <div className={large ? 'brand large' : 'brand'}>
    <svg className="logo" viewBox={`0 0 ${LOGO_WIDTH} 100`} role="img" aria-label="Stat Fiend"><path d={mark[0] + NAME[0]} /><path d={mark[1] + NAME[1]} /></svg>
    {large && <small>by <img src="/logo.webp" alt="Aruld" width={736} height={404} /></small>}
  </div>
}
