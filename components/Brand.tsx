/** "Stat Fiend", cut on the diagonal. The large one, on the welcome screen, has the Aruld logo underneath. In the app the credit is in the footer. */
export default function Brand({ large }: { large?: boolean }) {
  return <div className={large ? 'brand large' : 'brand'}>
    <strong><span>Stat Fiend</span><span aria-hidden="true">Stat Fiend</span></strong>
    {large && <small>by <img src="/logo.webp" alt="Aruld" width={736} height={404} /></small>}
  </div>
}
