import { RULES, type RuleId } from '@engine'
import type { DesignView } from './design-ui'
import type { Costs, ShownResult } from './engineBridge'
import { capital, shortName, splitFarPair } from './wording'
import { fmt, prose } from './format'
import { fmtArea, fmtFarAllowed, fmtInt, fmtRatio, fmtCost, fmtHeightFloors } from './format'

/** What the headline shows, as the copy text needs it. Every figure is the engine's. */
export type SummaryFacts = {
  zoneLabel: string
  plotAreaM2: number
  /** null when both FAR rules are switched off. */
  allowedM2: number | null
  fitsM2: number
  buildableM2: number
  limitedBy: string
  accessNote: string | null
  design: DesignView | null
}

/** Plain text for a client email: the headline, then the selected design's area statement. */
export function summaryText(f: SummaryFacts): string {
  const lines = [
    'Plotwise (Bangkok): what the 2013 Bangkok plan and building law allow on this plot',
    `Prepared ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    '',
    `Zone: ${f.zoneLabel}`,
    `Plot area: ${fmtArea(f.plotAreaM2)}`,
    `Allowed floor area: ${f.allowedM2 === null ? 'no cap (both FAR rules switched off)' : fmtArea(f.allowedM2)}`,
    `Fits in the envelope: ${fmtArea(f.fitsM2)}`,
    `Buildable: ${fmtArea(f.buildableM2)}`,
    `Limited by: ${f.limitedBy}`,
  ]
  if (f.accessNote) lines.push(`Road access: ${f.accessNote}`)
  const d = f.design
  if (d && d.volumes.length > 0) {
    const a = d.area
    const none = 'no sourced figure'
    lines.push(
      '',
      `Concept design: ${d.name}`,
      `Gross floor area: ${fmtArea(a.gfaM2)}`,
      `FAR used / allowed: ${fmtRatio(a.farUsed)} / ${fmtFarAllowed(a.farAllowed)}`,
      `Height: ${fmtHeightFloors(a.heightM, a.floors)}`,
      `Footprint: ${fmtArea(a.footprintM2)}; open space ${fmtArea(a.openSpaceM2)} (required ${fmtArea(a.openSpaceRequiredM2)})`,
      `Saleable area: ${a.saleableM2 === null ? none : fmtArea(a.saleableM2)}`,
      `${a.yield.label}: ${a.yield.value === null ? none : fmtInt(a.yield.value)}`,
      `Parking spaces: ${fmtInt(a.parking.spaces)}`,
      `Construction cost (estimate): ${fmtCost(a.costThb) ?? none}`,
      `Checks: ${d.passCount} of ${d.testedCount} measured checks pass`,
    )
  }
  lines.push(
    '',
    'Rules: Bangkok Comprehensive Plan 2013, Bangkok Building Control Bylaw 2001, and Ministerial Regulations No. 33 (1992) and No. 55 (2000). Some readings are not yet verified; see the app.',
    'Saleable area, yield, parking and cost rest on market assumptions. This is a feasibility estimate, not legal advice.',
  )
  return lines.join('\n')
}

type Analysed = Extract<ShownResult, { status: 'ok' }>

type LimitPart = { key: string; text: string; title?: string }

/** What limits the buildable floor area, as parts the card lists and the copied summary joins. */
export function limitParts(r: Analysed, costs: Costs | null): { parts: LimitPart[]; fallback: string; capBinds: boolean } {
  const b = r.budgets
  const uncapped = !Number.isFinite(b.maxGfaM2)
  const capBinds = !uncapped && b.envelopeAreaM2 > b.maxGfaM2
  // Envelope-limited: the shaping rule whose removal gains the most floor area (an unbounded gain ranks first).
  const shaper = capBinds
    ? null
    : Object.values(costs?.byRule ?? {})
        .filter((c) => c.floorAreaDeltaM2 > 0)
        .sort((x, y) => Number(y.unbounded) - Number(x.unbounded) || y.floorAreaDeltaM2 - x.floorAreaDeltaM2)[0]
  const ids: RuleId[] = capBinds ? b.gfaBindingRuleIds : shaper ? [shaper.ruleId] : []
  const { both, rest } = splitFarPair(ids, (id) => id)
  const parts: LimitPart[] = [
    ...(both ? [{ key: 'far', text: `Floor area limit: ${fmt(r.zone.far, 0)} times the plot area` }] : []),
    ...rest.map((id) => ({ key: id, text: capital(shortName(id, RULES[id].label)), title: RULES[id].label })),
  ]
  return { parts, fallback: capBinds ? "the plan's floor-area cap" : 'the setbacks and height plane', capBinds }
}

/** The plain-text summary "Copy summary" puts on the clipboard. Exported so the English guard reads the real text. */
export function copySummaryText(r: Analysed, costs: Costs | null, zoneLabel: string, design: DesignView | null): string {
  const b = r.budgets
  const { parts, fallback } = limitParts(r, costs)
  const cap = r.regime ?? null
  return summaryText({
    zoneLabel,
    plotAreaM2: b.plotAreaM2,
    allowedM2: Number.isFinite(b.maxGfaM2) ? b.maxGfaM2 : null,
    fitsM2: b.envelopeAreaM2,
    buildableM2: b.achievableGfaM2,
    limitedBy: parts.length > 0 ? parts.map((p) => p.text).join('; ') : fallback,
    accessNote: cap ? prose(cap.note || cap.reason) : null,
    design,
  })
}

