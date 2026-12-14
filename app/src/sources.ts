import { RULES, type RuleId } from '@engine'

/** A link on a rule (brief 18): the official publication, or an archived copy of it. Optional until rules.json carries it. */
export type RuleLink = { kind: 'official' | 'archive'; label: string; url: string }

const PLAN = 'Bangkok Comprehensive Plan 2013'
const PLAN_TABLE = 'Bangkok Comprehensive Plan 2013, summary table'
const BYLAW = 'Bangkok Building Control Bylaw 2001'
const MR33 = 'Ministerial Regulation No. 33 (1992)'
const MR55 = 'Ministerial Regulation No. 55 (2000), as amended to No. 68'

/**
 * Where each rule comes from, in English. The engine keeps the Thai clause as evidence (rules.ts); this is the
 * line a user reads. A test holds the clause numbers here to the engine's.
 */
const SOURCES: Record<RuleId, string> = {
  P1: `${PLAN_TABLE}, floor area ratio row, footnote a`,
  P2: `${PLAN_TABLE}, open space ratio row, footnote b`,
  P2b: `${PLAN}, clauses 17–22, last paragraph, item 2`,
  P3b: `${PLAN}, clause 4`,
  P6: `${PLAN}, clauses 51–57`,
  P3: `${PLAN_TABLE}, setback and maximum height rows (left blank)`,
  P4: `${PLAN_TABLE}, use table and legend 1–3; clause 22 items 8, 9 and 10 for P.5`,
  B49: `${BYLAW}, section 49`,
  'M55-44': `${MR55}, clause 44`,
  'M55-45/46': `${MR55}, clauses 45 and 46`,
  B50: `${BYLAW}, section 50`,
  'M55-41': `${MR55}, clause 41`,
  B51: `${BYLAW}, section 51`,
  'M55-50': `${MR55}, clause 50`,
  'M55-48': `${MR55}, clause 48`,
  'M55-33': `${MR55}, clause 33 item 1`,
  'B52(1)/(2)': `${BYLAW}, section 52 items 1 and 2`,
  'B52(6)+B53': `${BYLAW}, section 52 item 6 and section 53`,
  B54: `${BYLAW}, section 54`,
  B55: `${BYLAW}, section 55`,
  'M33-1': `${MR33}, clause 1`,
  'M33-2': `${MR33}, clause 2`,
  'M33-3': `${MR33}, clause 3`,
  'M33-4': `${MR33}, clause 4`,
  'M33-5': `${MR33}, clause 5`,
  'M33-6': `${MR33}, clause 6`,
  'M33-7': `${MR33}, clause 7`,
  'M33-8': `${MR33}, clauses 29/1 and 29`,
  P7: `${PLAN}, clause 36`,
  PK1: `${BYLAW}, section 83 and section 5 item 101`,
  PK2: `${BYLAW}, section 84`,
  PK3: `${BYLAW}, section 84 item 16 and section 85`,
}

const isRule = (id: string): id is RuleId => id in RULES

/** "Bangkok Building Control Bylaw 2001, section 49", or null for an id that is not a rule. */
export const sourceLine = (id: string): string | null => (isRule(id) ? SOURCES[id] : null)

/**
 * The links to show for a rule: the official source as the main link (its own `links` entry, else
 * `source.url`), and an archived copy as a small second link when the rule has one.
 */
export function ruleLinks(id: string): { official: string | null; archive: RuleLink | null } {
  if (!isRule(id)) return { official: null, archive: null }
  const rule = RULES[id]
  const links = (rule as { links?: readonly RuleLink[] }).links ?? []
  return {
    official: links.find((l) => l.kind === 'official')?.url ?? rule.source.url ?? null,
    archive: links.find((l) => l.kind === 'archive') ?? null,
  }
}
