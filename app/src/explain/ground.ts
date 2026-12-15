/**
 * The grounding guard: every number in an LLM reply must be one the engine produced. A reply number
 * matches a fact number when the fact, rounded to the precision the reply wrote, equals it, and the
 * units agree. Only type imports here, so the smoke script can run this file under plain Node.
 */

/** 'far' is a floor area ratio: a number after "FAR" or before ":1". */
export type NumUnit = 'm²' | 'm' | 'm³' | '%' | 'storeys' | 'far' | null

export interface FoundNumber {
  /** The text as written, unit included. */
  raw: string
  value: number
  /** The rounding step the text was written at: 1 for "2,492", 0.1 for "12.5", 1000 for "30k". */
  step: number
  unit: NumUnit
}

export type GroundResult = { ok: true; checked: number } | { ok: false; checked: number; ungrounded: string[] }

const THAI_DIGITS = /[๐-๙]/g
const toAscii = (text: string) => text.replace(THAI_DIGITS, (d) => String(d.charCodeAt(0) - 0x0e50))

// Thousands separated by commas, thin or non-breaking spaces, or a plain space before exactly three digits.
const NUMBER = /\d{1,3}(?:(?:,|\u202f|\u00a0| )\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?/g

const MULTIPLIERS: [RegExp, number][] = [
  [/^\s?k\b/i, 1e3],
  [/^\s?thousand\b/i, 1e3],
  [/^\s?million\b/i, 1e6],
]

const UNITS: [RegExp, Exclude<NumUnit, null>][] = [
  [/^[\s-]?(?:m²|m2\b|sq\.?\s?m\b|sqm\b|square\s(?:metre|meter)s?\b)/i, 'm²'],
  [/^[\s-]?(?:m³|m3\b|cubic\s(?:metre|meter)s?\b)/i, 'm³'],
  [/^\s?(?:%|percent\b|per\scent\b)/i, '%'],
  [/^[\s-]?(?:storeys?\b|stories\b|story\b|floors?\b|levels?\b)/i, 'storeys'],
  [/^[\s-]?(?:m\b|metres?\b|meters?\b)/i, 'm'],
]

/** "seven storeys" is a number too: a word up to ten followed by a unit is checked like the digits. */
const SMALL_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const SMALL_WORD = /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/gi

const FAR_BEFORE = /\b(?:FAR|floor area ratio)(?:\s*(?:of|is|at|was|to|up to|=|:))*\s*$/i
const RATIO_AFTER = /^\s?:\s?1\b/

/** Spelled-out numbers above ten are not checked against the facts, so a reply that uses one is withheld. */
const NUMBER_WORDS = /\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\b/i

export function extractNumbers(text: string): FoundNumber[] {
  const src = toAscii(text)
  const out: FoundNumber[] = []
  NUMBER.lastIndex = 0
  for (let m = NUMBER.exec(src); m; m = NUMBER.exec(src)) {
    const literal = m[0].replace(/[,\u202f\u00a0 ]/g, '')
    const decimals = literal.includes('.') ? literal.split('.')[1].length : 0
    let value = Number(literal)
    let step = 10 ** -decimals
    let rest = src.slice(m.index + m[0].length)
    for (const [re, factor] of MULTIPLIERS) {
      const hit = re.exec(rest)
      if (!hit) continue
      value *= factor
      step *= factor
      rest = rest.slice(hit[0].length)
      break
    }
    const unitHit = UNITS.map(([re, u]) => [re.exec(rest), u] as const).find(([hit]) => hit)
    const ratio = RATIO_AFTER.exec(rest)
    const far = !unitHit && (ratio !== null || FAR_BEFORE.test(src.slice(0, m.index)))
    const end = src.length - rest.length + (unitHit?.[0]?.[0].length ?? ratio?.[0].length ?? 0)
    out.push({ raw: src.slice(m.index, end).trim(), value, step, unit: far ? 'far' : (unitHit?.[1] ?? null) })
    // The unit is consumed, so the 2 of "m2" is not read as a number.
    NUMBER.lastIndex = end
  }
  for (const m of src.matchAll(SMALL_WORD)) {
    const rest = src.slice(m.index + m[0].length)
    const unitHit = UNITS.map(([re, u]) => [re.exec(rest), u] as const).find(([hit]) => hit)
    if (unitHit) out.push({ raw: m[0] + unitHit[0]![0], value: SMALL_WORDS.indexOf(m[0].toLowerCase()), step: 1, unit: unitHit[1] })
  }
  return out
}

/** Every number in the facts: typed `{ value, unit }` fields, and the numbers written inside its strings. */
export function factNumbers(facts: unknown): FoundNumber[] {
  const out: FoundNumber[] = []
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(...extractNumbers(v))
    else if (typeof v === 'number' && Number.isFinite(v)) out.push({ raw: String(v), value: v, step: 0, unit: null })
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      if (typeof o.value === 'number' && typeof o.unit === 'string') {
        const unit = o.unit === '' ? null : (o.unit as NumUnit)
        out.push({ raw: String(o.value), value: o.value, step: 0, unit })
      }
      for (const [k, child] of Object.entries(o)) if (k !== 'value') walk(child)
    }
  }
  walk(facts)
  return out
}

const roundTo = (x: number, step: number) => Math.round(x / step) * step

/** Unitless whole numbers this small read as counts ("three rules", "point 4"), so they need no fact. A FAR is never a count. */
const isSmallCount = (n: FoundNumber) => n.unit === null && n.step >= 1 && n.value <= 10

function grounded(n: FoundNumber, facts: readonly FoundNumber[]): boolean {
  if (isSmallCount(n)) return true
  return facts.some((f) => {
    // Units must agree, and a bare number matches only a bare fact: "500" is not the "500 m" radius.
    if (f.unit !== n.unit) return false
    const tol = n.step * 1e-6
    return Math.abs(roundTo(Math.abs(f.value), n.step) - n.value) <= tol
  })
}

/** Digits from other scripts (full-width, Arabic-Indic and so on) are not read as numbers, so they are refused. */
const OTHER_DIGITS = /(?![0-9\u0E50-\u0E59])\p{Nd}/gu

export function ground(reply: string, facts: unknown): GroundResult {
  const found = extractNumbers(reply)
  const known = factNumbers(facts)
  const ungrounded = found.filter((n) => !grounded(n, known)).map((n) => n.raw)
  const word = NUMBER_WORDS.exec(reply)
  if (word) ungrounded.push(word[0])
  ungrounded.push(...new Set(reply.match(OTHER_DIGITS)))
  return ungrounded.length === 0 ? { ok: true, checked: found.length } : { ok: false, checked: found.length, ungrounded }
}

/** Rule and gap IDs as the app writes them: P1, P3b, PK1, B49, M33-4, M55-50, A1 … D8. */
const RULE_IDS = /\b(?:M\d+-\d+|PK\d+|P\d+[a-z]?|[A-D]\d+)\b/g
/** camelCase or snake_case names, JSON keys and braces: the facts' field names leaking into the prose. */
const IDENTIFIER = /\b[a-z]+(?:[A-Z][a-z0-9]*)+\b|\b[a-z]+_[a-z0-9_]+\b|"[A-Za-z_]\w*"\s*:|[{}]/g
const HEADING = /^#{1,3}\s+(.+?)\s*$/gm

export const headings = (text: string) => [...text.matchAll(HEADING)].map((m) => m[1].replace(/\*\*/g, '').trim().toLowerCase())

/** The app is English only, for readers who do not know the rule codes or maths symbols (Omkar, 15 Dec). */
const UNREADABLE: [RegExp, string][] = [
  [/[\u0E00-\u0E7F]+/g, 'Thai text'],
  [/\b(?:P\d|M\d{2}-\d+|B\d{2}|MR ?\d+)\b/g, 'rule code'],
  [/[≤≥÷×]/g, 'symbol'],
]

/**
 * A rewrite of the rule-based text may only rephrase it, in plain English. Returns what it did beyond
 * that: Thai text, a rule code or a maths symbol, a rule ID the text never names, a field name or JSON,
 * or sections that differ from the text's. Empty is good.
 */
export function wordingProblems(reply: string, source: string): string[] {
  const problems = UNREADABLE.flatMap(([re, what]) => [...new Set(reply.match(re) ?? [])].map((x) => `${what}: ${x}`))
  const known = new Set(source.match(RULE_IDS) ?? [])
  const coded = new Set(reply.match(UNREADABLE[1][0]) ?? [])
  problems.push(...[...new Set(reply.match(RULE_IDS) ?? [])].filter((id) => !known.has(id) && !coded.has(id)).map((id) => `rule ID ${id} is not in the text`))
  problems.push(...[...new Set(reply.match(IDENTIFIER) ?? [])].map((x) => `field name or code: ${x}`))
  const [got, want] = [headings(reply), headings(source)]
  if (got.join('|') !== want.join('|')) problems.push('the sections differ from the text')
  return problems
}

export type ReplyCheck = { kind: 'ok'; text: string } | { kind: 'ungrounded'; ungrounded: string[] } | { kind: 'wording'; problems: string[] }

/** Both guards, as the browser and the server run them: the numbers first, then the wording. */
export function checkRewrite(reply: string, facts: unknown, source: string): ReplyCheck {
  // gpt-oss writes "M33‑4" and "floor‑area" with a non-breaking hyphen; the IDs must read as the text's.
  const text = reply.replace(/[\u2010\u2011]/g, '-')
  const g = ground(text, facts)
  if (g.ok === false) return { kind: 'ungrounded', ungrounded: g.ungrounded }
  const problems = wordingProblems(text, source)
  return problems.length ? { kind: 'wording', problems } : { kind: 'ok', text }
}
