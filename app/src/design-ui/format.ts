/** A non-finite number (an uncapped budget, a 0/0) prints as a dash, never ∞ or NaN. */
const grouped = (digits: number) => {
  const f = new Intl.NumberFormat('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return { format: (n: number) => (Number.isFinite(n) ? f.format(n) : '—') }
}
const int = grouped(0)
const two = grouped(2)

export const fmtArea = (m2: number) => (Number.isFinite(m2) ? `${int.format(m2)} m²` : '—')
export const fmtRatio = (r: number) => two.format(r)
export const fmtPercent = (f: number) => (Number.isFinite(f) ? `${Math.round(f * 100)}%` : '—')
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

/** Engine prose carries raw numbers ("10000 m²"): group any run of five or more digits. */
export const prose = (text: string) => text.replace(/\b\d{5,}\b/g, (n) => int.format(Number(n)))

/** The allowed FAR is null when both FAR rules are switched off. */
export const fmtFarAllowed = (far: number | null) => (far === null || !Number.isFinite(far) ? 'No cap (FAR rules off)' : two.format(far))

/** The engine starts a poor fit's first note with this phrase. */
export const POOR_FIT = "Doesn't fit this plot well"
/** The note without that opening, for places that already say it. */
export const withoutPoorFit = (note: string) => (note.startsWith(POOR_FIT) ? note.slice(POOR_FIT.length).replace(/^:\s*/, '') : note)
