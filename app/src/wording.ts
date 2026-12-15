import type { RuleId } from '@engine'

/**
 * Budget rules whose switch changes a number: the two floor-area caps and the open-space rows the engine
 * filters by the enabled set (analyze.ts). P2b, M33-6 and the parking rules are reported but never change the
 * geometry or the budget, so they get no switch. Geometric rules are all switchable (GEOMETRIC_RULE_IDS).
 */
export const SWITCHABLE_BUDGET_RULES: ReadonlySet<RuleId> = new Set<RuleId>(['P1', 'M33-5', 'P2', 'M55-33'])

/** How sure we are of a rule's reading, in words a client can use. One table for the rules list and the design checklist. */
export const STATUS_WORDS: Record<'CONFIRMED' | 'SINGLE-SOURCE' | 'UNVERIFIED' | 'ENGINE', string> = {
  CONFIRMED: 'Confirmed in the law text',
  'SINGLE-SOURCE': 'One source, not cross-checked',
  UNVERIFIED: 'Our reading, not yet confirmed',
  ENGINE: 'Geometry check by this tool',
}

/**
 * Short client names for rules, for prose and the headline ("road access (M33-2)"). The full label stays as the
 * hover title. No numbers here: any figure comes from the engine.
 */
const SHORT_NAMES: Partial<Record<RuleId, string>> = {
  P1: "the zone's floor area ratio",
  P2: 'the open space ratio',
  P2b: 'the planted-ground share',
  P4: 'the permitted-use table',
  P7: 'the road condition for large uses',
  B49: 'the road height plane',
  B50: 'the road setback',
  B51: 'the corner cut-off',
  'M55-50': 'the side setback',
  'M55-33': 'open space by largest floor',
  'B52(1)/(2)': 'open space by land area',
  'B52(6)+B53': 'the front open space',
  B54: 'the setback for openings',
  B55: 'the clear space round the building',
  'M33-2': 'road access',
  'M33-3': 'the fire road',
  'M33-4': 'the high-rise setback',
  'M33-5': "the plot's floor area ratio cap",
  'M33-6': 'the vacant-land share',
  PK2: 'parking',
  PK3: 'parking for large buildings',
}

export const shortName = (id: RuleId, label: string) => SHORT_NAMES[id] ?? label

/** First letter upper case, for a short name that starts a sentence or a line. */
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** P1 and M33-5 are both a floor area ratio: when both bind they say the same thing, so callers name the pair once. */
export function splitFarPair<T>(items: readonly T[], idOf: (t: T) => string): { both: boolean; rest: T[] } {
  const both = items.some((t) => idOf(t) === 'P1') && items.some((t) => idOf(t) === 'M33-5')
  return { both, rest: both ? items.filter((t) => idOf(t) !== 'P1' && idOf(t) !== 'M33-5') : [...items] }
}

const CODE = String.raw`(?:M33-\d|M55-\d+(?:/\d+)?|B\d{2}(?:\(\d\)(?:/\(\d\))?)?(?:\+B53)?|P\d+b?|PK\d|[A-D]\d+)`
const CODE_LIST = new RegExp(String.raw`\s?\(${CODE}(?:(?:, | and | or |/|; also )${CODE})*\)`, 'g')

/** Research text with its rule and gap ids taken out: "Basement (M33-4, M33-7)" -> "Basement". The ids stay in the data. */
export const withoutCodes = (text: string) =>
  text
    .replace(CODE_LIST, '')
    // The research notes' short forms of the laws and the city, spelled out.
    .replace(/\bMR ?(\d+)/g, 'Ministerial Regulation No. $1')
    .replace(/\barts?\. ?(\d+(?:[–-]\d+)?)/g, (_, n: string) => `${/[–-]/.test(n) ? 'sections' : 'section'} ${n}`)
    .replace(/\bBMA\b/g, 'the city')
