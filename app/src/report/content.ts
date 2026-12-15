import { RULES, type BuildingType, type RuleId } from '@engine'
import type { ExplainFacts, RuleRef } from '../explain/facts'
import { ruleBased } from '../explain/ruleBased'
import { ruleLinks, sourceLine } from '../sources'
import { STATUS_WORDS, capital, withoutCodes } from '../wording'

/** What the PDF report says, as plain data: the renderer only lays it out. English only, no rule codes. */
export interface ReportDoc {
  date: string
  plot: { label: string; value: string }[]
  headline: { kicker: string; figure: string; figures: { label: string; value: string }[]; note: string | null }
  summary: string[]
  designs: { name: string; verdict: 'Pass' | 'Fail' | 'Does not fit'; detail: string; failed: string[] }[]
  rules: { name: string; source: string; status: string; url: string | null; archiveUrl: string | null }[]
  limits: string[]
  disclaimer: string
}

export const DISCLAIMER =
  'This is a feasibility study, not a permit review. It reads the 2013 Bangkok Comprehensive Plan and the building law for the plot as drawn, with the road widths entered. Confirm the land title, the zone and the road widths, and have an architect check the design before relying on these figures.'

const TYPE_NAMES: Record<BuildingType, string> = { condo: 'Condominium', hotel: 'Hotel', office: 'Office', commercial: 'Commercial' }

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The rules the answer rests on: the ones that set the cap, shape the envelope, set open space, or fail a design. */
function rulesOf(f: ExplainFacts): RuleRef[] {
  const seen = new Map<RuleId, RuleRef>()
  const add = (r: RuleRef) => seen.has(r.id) || seen.set(r.id, r)
  f.allowed.bindingRules.forEach(add)
  if (f.access) add(f.access.rule)
  f.shapers.forEach((s) => add(s.rule))
  f.openSpace.rows.forEach((row) => add(row.rule))
  f.noBuildableArea?.emptiedBy.forEach(add)
  for (const d of f.designs)
    for (const x of d.failed) {
      if (x.id in RULES && !seen.has(x.id as RuleId)) {
        const r = RULES[x.id as RuleId]
        add({ id: x.id as RuleId, label: r.label, status: r.status, source: sourceLine(x.id) ?? '' })
      }
    }
  return [...seen.values()]
}

export function reportContent(f: ExplainFacts, date: Date): ReportDoc {
  const doc = ruleBased(f, false)
  const section = (id: string) => doc.sections.find((s) => s.id === id)?.paragraphs ?? []
  const limits = section('limits').filter((p) => !p.startsWith('This is a feasibility study'))

  const roads = f.plot.roads.length
    ? f.plot.roads.map((r) => `Edge ${r.edge}: ${r.widthM.text} road, ${r.lengthM.text} of frontage`).join('\n')
    : 'None marked'

  const headline = f.noBuildableArea
    ? { kicker: 'You can build', figure: '0 m²', figures: [], note: f.noBuildableArea.message }
    : {
        kicker: 'You can build',
        figure: f.fits.achievableGfaM2.text,
        figures: [
          { label: 'Allowed', value: f.allowed.maxGfaM2?.text ?? 'No floor-area cap' },
          { label: 'Fits in the envelope', value: f.fits.envelopeAreaM2.text },
          { label: 'Storeys', value: f.fits.storeys.text.replace(/ storeys$/, '') },
          { label: 'Height', value: f.fits.heightM.text },
        ],
        note: f.access ? `${f.access.kind === 'low-rise-only' ? 'Low-rise only' : 'Capped by road access'}. ${f.access.note}` : null,
      }

  return {
    date: formatDate(date),
    plot: [
      { label: 'Plot area', value: f.plot.areaM2.text },
      { label: 'Zone', value: f.zone },
      { label: 'Building type', value: TYPE_NAMES[f.buildingType] },
      { label: 'Road sides', value: roads },
      { label: 'Within 500 m of a station', value: f.nearStation ? 'Yes' : 'No' },
    ],
    headline,
    summary: section('build'),
    designs: f.designs.map((d) => ({
      name: d.name,
      verdict: !d.fits && d.gfaM2.value === 0 ? 'Does not fit' : d.pass ? 'Pass' : 'Fail',
      detail: d.gfaM2.value > 0 ? `${d.gfaM2.text} of floor area, ${d.floors.text}, ${d.heightM.text} high` : (d.note ?? 'Does not fit this plot.'),
      failed: d.failed.map((x) => capital(withoutCodes(x.label))),
    })),
    rules: rulesOf(f).map((r) => {
      const links = ruleLinks(r.id)
      return { name: capital(withoutCodes(r.label)), source: r.source, status: STATUS_WORDS[r.status], url: links.official, archiveUrl: links.archive?.url ?? null }
    }),
    limits,
    disclaimer: DISCLAIMER,
  }
}

/** Every string a reader sees, for the English guard. */
export function reportText(doc: ReportDoc): string[] {
  return [
    doc.date,
    ...doc.plot.flatMap((p) => [p.label, p.value]),
    doc.headline.kicker,
    doc.headline.figure,
    ...doc.headline.figures.flatMap((x) => [x.label, x.value]),
    ...(doc.headline.note ? [doc.headline.note] : []),
    ...doc.summary,
    ...doc.designs.flatMap((d) => [d.name, d.verdict, d.detail, ...d.failed]),
    ...doc.rules.flatMap((r) => [r.name, r.source, r.status]),
    ...doc.limits,
    doc.disclaimer,
  ]
}
