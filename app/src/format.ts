/**
 * Every number the panel prints goes through here. A non-finite value (an uncapped budget, a 0/0) prints
 * as a dash and is reported in development, so ∞ and NaN never reach the client.
 */
export const fmt = (n: number, digits = 0) => {
  if (!Number.isFinite(n)) {
    if (import.meta.env.DEV) console.warn('fmt: non-finite number', n)
    return '—'
  }
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/**
 * Engine prose carries raw numbers ("10000 m²"): group any run of five or more digits the way fmt does, and a
 * four-digit area ("2400 m²"). Other four-digit numbers stay as written, since they are often years ("2013 plan").
 */
export const prose = (text: string) =>
  calm(text)
    .replace(/\b\d{5,}\b|\b\d{4}\b(?=(?:\.\d+)? ?m²)/g, (n) => fmt(Number(n)))
    // "3 × 10 m" reads "3 m by 10 m": no maths signs in sentences.
    .replace(/(\d+(?:\.\d+)?) × (\d+(?:\.\d+)?) m\b/g, '$1 m by $2 m')

/** The engine marks unsettled readings "UNVERIFIED"; on screen that reads calmly, "not yet confirmed". */
export const calm = (text: string) =>
  text.replace(/\(UNVERIFIED reading\)|\(UNVERIFIED\)/g, '(not yet confirmed)').replace(/\bUNVERIFIED\b/g, 'not yet confirmed')

/** Non-finite values print as a dash (fmt), never ∞ or NaN. */
export const fmtArea = (m2: number) => (Number.isFinite(m2) ? `${fmt(m2)} m²` : '—')
export const fmtRatio = (r: number) => fmt(r, 2)
export const fmtPercent = (f: number) => (Number.isFinite(f) ? `${Math.round(f * 100)}%` : '—')
export const fmtInt = (n: number) => fmt(n)

/** Thai baht in millions, as feasibility sheets quote them. */
export const fmtBahtRange = (low: number, high: number) => `THB ${fmt(low / 1e6)}–${fmt(high / 1e6)} million`

export function fmtValue(v: number | null, unit: string): string {
  if (v === null) return '–'
  if (unit === 'm²') return fmtArea(v)
  if (unit === 'm') return `${fmt(v, 2)} m`
  return fmt(v, 2)
}

export const fmtComparison = (c: '>=' | '<=' | 'none') => (c === '>=' ? 'at least ' : c === '<=' ? 'at most ' : '')

export function fmtAssumption(a: { value: number | null; unit: string }): string {
  if (a.value === null) return '–'
  if (a.unit === 'ratio') return fmtPercent(a.value)
  return `${fmt(a.value)} ${a.unit}`
}

/** The allowed FAR is null when both FAR rules are switched off. */
export const fmtFarAllowed = (far: number | null) => (far === null || !Number.isFinite(far) ? 'No cap (FAR rules off)' : fmt(far, 2))

/** The engine starts a poor fit's first note with this phrase. */
export const POOR_FIT = "Doesn't fit this plot well"
/** The note without that opening, for places that already say it. */
export const withoutPoorFit = (note: string) => (note.startsWith(POOR_FIT) ? note.slice(POOR_FIT.length).replace(/^:\s*/, '') : note)

/** What a figure with no sourced value reads as. */
export const NO_FIGURE = 'No sourced figure'

/** A construction cost range, or null when either end has no sourced figure. */
export const fmtCost = (c: { low: number | null; high: number | null }) => (c.low === null || c.high === null ? null : fmtBahtRange(c.low, c.high))

/** "94.1 m, 29 floors". */
export const fmtHeightFloors = (heightM: number, floors: number) => `${fmt(heightM, 1)} m, ${floors} floors`
