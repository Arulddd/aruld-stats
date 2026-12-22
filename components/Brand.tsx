/** "Stat Fiend", cut on the diagonal, with the Aruld logo underneath. */
export default function Brand({ large }: { large?: boolean }) {
  return <div className={large ? 'brand large' : 'brand'}>
    <strong><span>Stat Fiend</span><span aria-hidden="true">Stat Fiend</span></strong>
    <small>by <img src="/logo.webp" alt="Aruld" width={736} height={404} /></small>
  </div>
}
