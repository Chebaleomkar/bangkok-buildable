const grouped = (digits: number) => new Intl.NumberFormat('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const int = grouped(0)
const two = grouped(2)

export const fmtArea = (m2: number) => `${int.format(m2)} m²`
export const fmtRatio = (r: number) => two.format(r)
export const fmtPercent = (f: number) => `${Math.round(f * 100)}%`
export const fmtInt = (n: number) => int.format(n)

/** Thai baht in millions, as feasibility sheets quote them. */
export const fmtBahtRange = (low: number, high: number) => `฿${int.format(low / 1e6)}–${int.format(high / 1e6)} M`

export function fmtValue(v: number | null, unit: string): string {
  if (v === null) return '–'
  if (unit === 'm²') return fmtArea(v)
  if (unit === 'm') return `${two.format(v)} m`
  if (unit === 'ratio') return two.format(v)
  return two.format(v)
}

export const fmtComparison = (c: '>=' | '<=' | 'none') => (c === '>=' ? '≥ ' : c === '<=' ? '≤ ' : '')

export function fmtAssumption(a: { value: number | null; unit: string }): string {
  if (a.value === null) return '–'
  if (a.unit === 'ratio') return fmtPercent(a.value)
  return `${int.format(a.value)} ${a.unit}`
}
