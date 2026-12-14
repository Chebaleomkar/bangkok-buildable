import { RULES } from '@engine'
import rulesRaw from '../../research/rules.json?raw'

/** A link on a rule (brief 18): the official publication, or an archived copy of it. Text copies are not shown. */
export type RuleLink = { kind: 'official' | 'archive' | 'copy'; label: string; url: string }

/**
 * research/rules.json carries each rule's links. The official link's label is the source line a user reads,
 * in English; the engine keeps the Thai clause as evidence (rules.ts), and a test holds the clause numbers
 * here to the engine's.
 */
const LINKS = new Map((JSON.parse(rulesRaw) as { id: string; links?: RuleLink[] }[]).map((r) => [r.id, r.links ?? []]))

const isRule = (id: string): id is keyof typeof RULES => id in RULES

/** "Bangkok Building Control Bylaw 2001, section 49", or null for an id that is not a rule. */
export const sourceLine = (id: string): string | null => (isRule(id) ? (LINKS.get(id)?.find((l) => l.kind === 'official')?.label ?? null) : null)

/**
 * The links to show for a rule: the official source as the main link (its own `links` entry, else
 * `source.url`), and an archived copy as a small second link when the rule has one.
 */
export function ruleLinks(id: string): { official: string | null; archive: RuleLink | null } {
  if (!isRule(id)) return { official: null, archive: null }
  const rule = RULES[id]
  const links = LINKS.get(id) ?? []
  return {
    official: links.find((l) => l.kind === 'official')?.url ?? rule.source.url ?? null,
    archive: links.find((l) => l.kind === 'archive') ?? null,
  }
}
