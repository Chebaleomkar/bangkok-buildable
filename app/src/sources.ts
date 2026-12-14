import { RULES, type RuleId } from '@engine'

/** A link on a rule (brief 18): the official publication, or an archived copy of it. Optional until rules.json carries it. */
export type RuleLink = { kind: 'official' | 'archive'; label: string; url: string }

/**
 * The links to show for a rule: the official source as the main link (its own `links` entry, else
 * `source.url`), and an archived copy as a small second link when the rule has one.
 */
export function ruleLinks(id: string): { official: string | null; archive: RuleLink | null } {
  const rule = (RULES as Partial<Record<string, (typeof RULES)[RuleId]>>)[id]
  if (!rule) return { official: null, archive: null }
  const links = (rule as { links?: readonly RuleLink[] }).links ?? []
  return {
    official: links.find((l) => l.kind === 'official')?.url ?? rule.source.url ?? null,
    archive: links.find((l) => l.kind === 'archive') ?? null,
  }
}
