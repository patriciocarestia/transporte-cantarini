const moneyFmt = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const wholeFmt = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

export const money = (cents: number) => moneyFmt.format(cents / 100)
export const moneyWhole = (cents: number) => wholeFmt.format(cents / 100)
export function moneyShort(cents: number): string {
  const p = cents / 100
  if (Math.abs(p) >= 1_000_000) return `$ ${(p / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (Math.abs(p) >= 1_000) return `$ ${(p / 1_000).toLocaleString('es-AR', { maximumFractionDigits: 0 })} mil`
  return moneyWhole(cents)
}

export function parseMoney(s: string): number {
  let t = s.replace(/[$\s]/g, '')
  if (!t) return NaN
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if ((t.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}

export const moneyEditable = (cents: number) =>
  (cents / 100).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const formatDate = (date: string) => date.split('-').reverse().join('/')
export const formatDateShort = (date: string) => {
  const [, m, d] = date.split('-')
  return `${d}/${m}`
}

export const formatCuit = (s: string) => (s.length === 11 ? `${s.slice(0, 2)}-${s.slice(2, 10)}-${s.slice(10)}` : s)
export function timeAgo(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

export function cuitCheckDigit(first10: string): number {
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const sum = first10.split('').reduce((acc, d, i) => acc + Number(d) * weights[i], 0)
  const r = 11 - (sum % 11)
  return r === 11 ? 0 : r
}

export function isValidCuit(c: string): boolean {
  const s = c.replace(/\D/g, '')
  if (s.length !== 11) return false
  const d = cuitCheckDigit(s.slice(0, 10))
  return d !== 10 && d === Number(s[10])
}
