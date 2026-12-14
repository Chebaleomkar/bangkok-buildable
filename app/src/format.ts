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

/** Engine prose carries raw numbers ("10000 m²"): group any run of five or more digits the way fmt does. */
export const prose = (text: string) => text.replace(/\b\d{5,}\b/g, (n) => fmt(Number(n)))
