import type { DesignView } from './design-ui'
import { fmtArea, fmtBahtRange, fmtFarAllowed, fmtInt, fmtRatio } from './design-ui/format'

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
    'Bangkok Buildable: what the 2013 Bangkok plan and building law allow on this plot',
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
      `Height: ${a.heightM.toFixed(1)} m, ${a.floors} floors`,
      `Footprint: ${fmtArea(a.footprintM2)}; open space ${fmtArea(a.openSpaceM2)} (required ${fmtArea(a.openSpaceRequiredM2)})`,
      `Saleable area: ${a.saleableM2 === null ? none : fmtArea(a.saleableM2)}`,
      `${a.yield.label}: ${a.yield.value === null ? none : fmtInt(a.yield.value)}`,
      `Parking spaces: ${fmtInt(a.parking.spaces)}`,
      `Construction cost (estimate): ${a.costThb.low === null || a.costThb.high === null ? none : fmtBahtRange(a.costThb.low, a.costThb.high)}`,
      `Checks: ${d.passCount} of ${d.testedCount} measured checks pass`,
    )
  }
  lines.push(
    '',
    'Rules: Bangkok Comprehensive Plan 2013 (B.E. 2556), BMA building bylaw, MR 33/55. Some readings unverified; see the app.',
    'Saleable area, yield, parking and cost rest on market assumptions. This is a feasibility estimate, not legal advice.',
  )
  return lines.join('\n')
}
