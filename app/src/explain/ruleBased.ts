import type { DesignFact, ExplainFacts, RuleRef } from './facts'
import { FAR_BONUS_NOTE, FLOOR_AREA_BASIS_NOTE } from '@engine'
import { capital, shortName } from '../wording'

export type SectionId = 'build' | 'why' | 'levers' | 'limits' | 'designs'

export interface ExplainSection {
  id: SectionId
  title: string
  paragraphs: string[]
}

export interface ExplainDoc {
  sections: ExplainSection[]
}

export const SECTION_TITLES: Record<SectionId, string> = {
  build: 'What you can build',
  why: 'Why this height and shape',
  levers: 'What would change it',
  limits: 'What this does not check',
  designs: 'The designs',
}

const STATUS_NOTE: Record<RuleRef['status'], string> = {
  CONFIRMED: '',
  'SINGLE-SOURCE': ' (one source, not cross-checked)',
  UNVERIFIED: ' (unverified: our reading, not yet confirmed)',
}

const rule = (r: RuleRef) => `${shortName(r.id, r.label)} (${r.id}${STATUS_NOTE[r.status]})`
const rules = (rs: RuleRef[]) => {
  // P1 and M33-5 are both a floor area ratio: when both bind, name the ratio once.
  const far = rs.some((r) => r.id === 'P1') && rs.some((r) => r.id === 'M33-5')
  const rest = far ? rs.filter((r) => r.id !== 'P1' && r.id !== 'M33-5') : rs
  return [...(far ? ["the zone's floor area ratio (P1; also M33-5)"] : []), ...rest.map(rule)].join(' and ')
}
/** "M33-2: …" from the engine becomes "Road access (M33-2): …". */
const named = (line: string) => line.replace(/^([A-Z][A-Za-z0-9()/+-]*): /, (_, id: string) => `${capital(shortName(id as RuleRef['id'], id))} (${id}): `)
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`)

function build(f: ExplainFacts): string[] {
  if (f.noBuildableArea) {
    const off = f.noBuildableArea.emptiedBy
    return [`On this ${f.plot.areaM2.text} plot in ${f.zone}, nothing can be built as the rules stand. ${sentence(f.noBuildableArea.message)}${off.length ? ` The rules involved: ${rules(off)}.` : ''}`]
  }
  const byAccess = f.allowed.bindingRules.some((r) => r.id === 'M33-2')
  const allowed = !f.allowed.maxGfaM2
    ? 'both floor-area rules are switched off, so there is no floor-area cap.'
    : byAccess
      ? `road access (${f.allowed.bindingRules.map((r) => r.id).join(', ')}) allows ${f.allowed.maxGfaM2.text} of floor area; the zone's floor area ratio alone would allow ${f.allowed.farCapM2.text}.`
      : `the plan allows ${f.allowed.maxGfaM2.text} of floor area, set by ${rules(f.allowed.bindingRules)}.`
  const fits = `The envelope, the largest building the setbacks and height rules allow, holds ${f.fits.envelopeAreaM2.text} in ${f.fits.storeys.text}, up to ${f.fits.heightM.text}.`
  const limit =
    f.limitedBy === 'floor-area-cap'
      ? `So ${f.fits.achievableGfaM2.text} can be built, and the floor-area cap limits it, because the envelope holds more than ${byAccess ? 'road access' : 'the plan'} allows.`
      : f.limitedBy === 'envelope'
        ? `So ${f.fits.achievableGfaM2.text} can be built, and the setbacks and height plane limit it, because they leave less than ${byAccess ? 'road access' : 'the plan'} allows.`
        : `So ${f.fits.achievableGfaM2.text} can be built, limited only by the setbacks and height plane.`
  // The engine's class sentence already embeds the access note on a low-rise-only plot.
  const regime = f.access ? f.sizeRegime.replace(f.access.note, '').trim() : f.sizeRegime
  const out = [`On this ${f.plot.areaM2.text} plot in ${f.zone}, for a ${f.buildingType}, ${allowed} ${fits} ${limit}`]
  if (f.access) out.push(`${f.access.kind === 'low-rise-only' ? 'Low-rise only' : 'Capped by road access'}: ${sentence(f.access.note)}`)
  if (regime) out.push(sentence(regime))
  if (f.fits.stoppedByStoreyLimit) out.push("No switched-on rule limits the height, so the envelope stops at the model's storey limit.")
  return out
}

function why(f: ExplainFacts): string[] {
  if (f.shapers.length === 0) return ['No switched-on rule takes floor area out of the envelope on this plot, or the rule costs are still being measured.']
  const lines = f.shapers.map((s) => {
    const atLeast = s.atLeast ? 'at least ' : ''
    const height = s.heightM ? ` and ${atLeast}${s.heightM.text} of height` : ''
    return `${capital(rule(s.rule))} costs ${atLeast}${s.floorAreaM2.text} of envelope floor area${height}. Source: ${s.rule.source}.`
  })
  return [`The rules that shape the envelope most, by the floor area each one takes away:`, ...lines]
}

function levers(f: ExplainFacts): string[] {
  const out: string[] = []
  const a = f.access
  if (a?.ifRoadM && (a.gfaIfRoadM2 || a.heightIfRoadM)) {
    const what = [a.gfaIfRoadM2 && `${a.gfaIfRoadM2.text} of floor area`, a.heightIfRoadM && `up to ${a.heightIfRoadM.text} high`].filter(Boolean).join(', ')
    out.push(`A road of ${a.ifRoadM.text} or more along a long enough plot side would lift the access limit (${a.rule.id}). The plot would then hold ${what}.`)
  }
  for (const s of f.shapers) {
    const atLeast = s.atLeast ? 'at least ' : ''
    const gain =
      s.buildableM2.value > 0
        ? `adds ${atLeast}${s.buildableM2.text} of buildable floor area`
        : `adds ${atLeast}${s.floorAreaM2.text} to the envelope but no buildable floor area, because the floor-area cap still binds`
    out.push(`Switching off ${rule(s.rule)}, which only a variance could do, ${gain}.`)
  }
  if (f.limitedBy === 'floor-area-cap') out.push('The floor-area cap binds, so a bigger envelope adds nothing on its own. The FAR bonus (P6) could raise the cap; the tool names it but does not apply it.')
  out.push(`To keep the open space required (${f.openSpace.requiredM2.text}, set by ${rules(f.openSpace.bindingRules)}), ground coverage can be at most ${f.openSpace.maxGroundCoverageM2.text}.`)
  return out
}

/** The engine's general notes, and the rule each one is about. */
const NOTE_RULE = new Map<string, string>([
  [FLOOR_AREA_BASIS_NOTE, 'P3b'],
  [FAR_BONUS_NOTE, 'P6'],
])

const RULE_ID = /\b(?:M33-\d+|M55-\d+|P\d+b?|PK\d+|B\d+)\b/g

function limits(f: ExplainFacts): string[] {
  // One entry per rule. A rule's own not-checked line beats a research gap naming that rule; a gap beats the
  // engine's general notes on the same rule (the gap says more).
  const idsOf = (n: string) => [/^([^:]+):/.exec(n)?.[1], NOTE_RULE.get(n), ...(n.match(RULE_ID) ?? [])].filter((x): x is string => !!x)
  const ruleLines = f.notChecked.filter((n) => !NOTE_RULE.has(n))
  const listed = new Set(ruleLines.flatMap(idsOf))
  const gaps = f.gaps.filter((g) => !(g.title.match(RULE_ID) ?? []).some((id) => listed.has(id)))
  const gapIds = new Set(gaps.flatMap((g) => g.title.match(RULE_ID) ?? []))
  const notes = f.notChecked.filter((n) => !(NOTE_RULE.has(n) && gapIds.has(NOTE_RULE.get(n)!)))
  return [
    ...notes.map((n) => sentence(named(n))),
    ...gaps.map((g) => `${g.title} (${g.id}): ${sentence(g.effect)}`),
    'This is a feasibility study, not a permit review.',
  ]
}

function designLine(d: DesignFact, all: DesignFact[]): string {
  if (!d.fits && d.gfaM2.value === 0) return `${d.name}: does not fit this plot. ${d.note ? sentence(d.note) : ''}`.trim()
  const verdict = d.pass ? 'passes every rule the checker measures' : `fails ${d.failed.map((x) => `${x.label} (${x.id})`).join(', ')}`
  const placed = all.filter((x) => x.gfaM2.value > 0)
  const most = placed.every((x) => x.gfaM2.value <= d.gfaM2.value)
  const tallest = placed.every((x) => x.heightM.value <= d.heightM.value)
  const lowest = placed.every((x) => x.heightM.value >= d.heightM.value)
  const trade = [most ? 'the most floor area of the set' : 'less floor area than the largest', tallest ? 'the tallest' : lowest ? 'the lowest' : null].filter(Boolean).join(', ')
  const poor = !d.fits && d.note ? ` ${sentence(d.note)}` : ''
  return `${d.name}: ${verdict}. ${d.gfaM2.text} of floor area in ${d.floors.text}, ${d.heightM.text} high, ${d.farUsed.text}${d.yieldText ? `, ${d.yieldText}` : ''}. Trade-off: ${trade}.${poor}`
}

export function ruleBased(f: ExplainFacts, withDesigns: boolean): ExplainDoc {
  const sections: ExplainSection[] = [
    { id: 'build', title: SECTION_TITLES.build, paragraphs: build(f) },
    { id: 'why', title: SECTION_TITLES.why, paragraphs: why(f) },
    { id: 'levers', title: SECTION_TITLES.levers, paragraphs: levers(f) },
    { id: 'limits', title: SECTION_TITLES.limits, paragraphs: limits(f) },
  ]
  if (withDesigns && f.designs.length > 0) sections.push({ id: 'designs', title: SECTION_TITLES.designs, paragraphs: f.designs.map((d) => designLine(d, f.designs)) })
  return { sections }
}
