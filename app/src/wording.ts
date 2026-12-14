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
