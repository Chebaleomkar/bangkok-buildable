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
