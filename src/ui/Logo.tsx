import logoUrl from '../assets/logo.png'

export function Logo({ className }: { className?: string }) {
  return <img src={logoUrl} alt="Transporte Cantarini S.R.L." width={1005} height={273} className={className} />
}
