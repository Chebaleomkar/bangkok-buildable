// The only file that touches engine shapes.
import type { CheckLine, Design } from '@engine'
import { elevation, localFrame, type Site } from './locate'
import type { DesignView, FindingLine, Pin, Position3 } from './types'
import { RULES, type RuleId } from '@engine'
import { capital, shortName } from '../wording'

/** A pin's words: the rule's short name ("Height plane from the road"), else the check line's own label. */
const pinLabel = (line: FindingLine) => capital(line.ruleId in RULES ? shortName(line.ruleId as RuleId, line.label) : line.label)

const BINDING_SLACK_M = 0.05
const BINDING_SLACK_FRACTION = 0.005
/** Pins closer than this share a spot, and their labels stack. */
const SAME_SPOT_M = 8
/** Lines about the access road, pinned on the widest road edge when they measure no place. */
const ROAD_RULES = new Set(['M33-2'])

function atLimit(l: CheckLine): boolean {
  if (l.result !== 'PASS' || l.comparison === 'none' || l.required === null || l.measured === null) return false
  // A zero limit (containment, corner intrusion) is met by every design with no breach: not binding.
  if (l.required === 0) return false
  const slack = Math.abs(l.measured - l.required)
  return l.unit === 'm' ? slack <= BINDING_SLACK_M : slack <= Math.abs(l.required) * BINDING_SLACK_FRACTION
}

const lineId = (ruleId: string, n: number) => `${ruleId}#${n}`

function toLines(lines: readonly CheckLine[]): FindingLine[] {
  const seen = new Map<string, number>()
  return lines.map((l) => {
    const n = seen.get(l.ruleId) ?? 0
    seen.set(l.ruleId, n + 1)
    return {
      id: lineId(l.ruleId, n),
      ruleId: l.ruleId,
      label: l.label,
      required: l.required,
      measured: l.measured,
      unit: l.unit,
      comparison: l.comparison,
      result: l.result,
      notChecked: l.notChecked === true,
      status: l.status,
      sourceUrl: l.sourceUrl,
      clause: l.clause,
      thaiQuote: l.thaiQuote,
      note: l.note,
      binding: atLimit(l),
    }
  })
}

/** A pin for every FAIL or binding line: at the checker's `where`; else on the road edge for road rules, or at the plot centre. */
function pinsFor(raw: readonly CheckLine[], lines: readonly FindingLine[], site: Site): Pin[] {
  const frame = localFrame(site.plot[0]!)
  const plotXY = site.plot.map(frame.toXY)
  const centre = frame.toLonLat([plotXY.reduce((s, p) => s + p[0], 0) / plotXY.length, plotXY.reduce((s, p) => s + p[1], 0) / plotXY.length])
  const road = site.roads.length ? site.roads.reduce((m, r) => (r.rowWidthM > m.rowWidthM ? r : m)) : null
  const roadMid = road && frame.toLonLat([(plotXY[road.edgeIndex]![0] + plotXY[(road.edgeIndex + 1) % plotXY.length]![0]) / 2, (plotXY[road.edgeIndex]![1] + plotXY[(road.edgeIndex + 1) % plotXY.length]![1]) / 2])
  const pins: Pin[] = []
  lines.forEach((line, i) => {
    const kind = line.result === 'FAIL' ? 'fail' : line.binding ? 'binding' : null
    if (!kind) return
    const where = raw[i]!.where
    const z = where?.z ?? 0
    const ends = where?.lonLat.map((p): Position3 => [p[0], p[1], z]) ?? []
    const span = where && where.kind !== 'point' && ends.length >= 2 ? ([ends[0]!, ends[1]!] as const) : null
    const position: Position3 = span
      ? [(span[0][0] + span[1][0]) / 2, (span[0][1] + span[1][1]) / 2, z]
      : (ends[0] ?? (roadMid && ROAD_RULES.has(line.ruleId) ? [roadMid[0], roadMid[1], 0] : [centre[0], centre[1], 0]))
    pins.push({ lineId: line.id, ruleId: line.ruleId, label: pinLabel(line), position, kind, span, stack: 0, atPlot: !where })
  })
  const xy = pins.map((p) => frame.toXY([p.position[0], p.position[1]]))
  pins.forEach((p, i) => {
    p.stack = pins.slice(0, i).filter((q, j) => Math.hypot(xy[i]![0] - xy[j]![0], xy[i]![1] - xy[j]![1]) < SAME_SPOT_M && Math.abs(q.position[2] - p.position[2]) < SAME_SPOT_M).length
  })
  return pins
}

export function toDesignView(design: Design, site: Site): DesignView {
  const volumes = design.volumes.map((v) => ({ polygon: v.polygon, baseZ: v.baseZ, topZ: v.topZ }))
  const a = design.areaStatement
  const lines = toLines(design.check.lines)
  const tested = lines.filter((l) => l.result === 'PASS' || l.result === 'FAIL')
  return {
    id: design.id,
    name: design.name,
    summary: design.summary,
    notes: design.notes,
    fits: design.fits,
    volumes,
    area: {
      plotAreaM2: a.plotAreaM2,
      farAllowed: a.farAllowed,
      farUsed: a.farUsed,
      maxGfaM2: a.maxGfaM2,
      gfaM2: a.gfaM2,
      builtUpM2: a.builtUpAreaM2,
      footprintM2: a.footprintM2,
      coverage: a.coverage,
      openSpaceM2: a.openSpaceM2,
      openSpaceRequiredM2: a.openSpaceRequiredM2,
      floors: a.floors,
      heightM: a.heightM,
      saleableM2: a.saleableAreaM2,
      yield: { value: a.yield.value, label: a.yield.label },
      parking: { spaces: a.parking.requiredSpaces, ruleIds: a.parking.ruleIds, basis: a.parking.basis, basementAreaM2: a.parking.basementAreaM2 },
      costThb: { low: a.firstCost.lowTHB, high: a.firstCost.highTHB },
      assumptions: a.assumptions,
      notes: a.notes,
    },
    pass: design.check.summary.pass,
    lines,
    passCount: tested.filter((l) => l.result === 'PASS').length,
    testedCount: tested.length,
    pins: pinsFor(design.check.lines, lines, site),
    elevation: elevation(volumes, site),
  }
}
