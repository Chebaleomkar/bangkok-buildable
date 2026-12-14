// The only file that touches engine types. When brief 04's `Design` and `AreaStatement` land, swap
// the two mirror interfaces below for imports from the engine and fix any field names here.
// CheckLine, CheckResult and Volume mirror engine/src/checker/check.ts structurally: importing that
// file directly type-checks it under the app's noUnusedLocals, and it has an unused local.
import { elevation, pinsFor, type Site } from './locate'
import type { Assumption, Checklist, DesignView, FindingLine, LonLat, LineResult, RuleStatus } from './types'

export interface Volume {
  polygon: readonly LonLat[]
  baseZ: number
  topZ: number
  floors?: number
}

export interface CheckLine {
  ruleId: string
  label: string
  required: number | null
  measured: number | null
  unit: 'm' | 'm²' | 'ratio' | ''
  comparison: '>=' | '<=' | 'none'
  result: LineResult
  pass: boolean
  status: RuleStatus
  sourceUrl: string | null
  note: string
}

export type CheckResult =
  | { status: 'invalid'; errors: readonly { message: string }[] }
  | { status: 'checked'; lines: readonly CheckLine[] }

/** Mirror of brief 04's AreaStatement, from the field list in briefs/04-designs.md. */
export interface EngineAreaStatement {
  plotAreaM2: number
  farAllowed: number
  farUsed: number
  maxGfaM2: number
  footprintM2: number
  coverage: number
  builtUpM2: number
  gfaM2: number
  saleableM2: number
  unitYield: { count: number; label: string }
  parkingSpaces: number
  basementParking: boolean
  costLowThb: number
  costHighThb: number
  /** `source` is a citation, or a string starting "PENDING" when research has none yet. */
  assumptions: readonly { key: string; label: string; value: number; unit: string; source: string }[]
}

/** Mirror of brief 04's Design. `check` must be the checker's verdict on `volumes`, in this order. */
export interface EngineDesign {
  id: string
  name: string
  typology: string
  volumes: readonly Volume[]
  area: EngineAreaStatement
  check: CheckResult
  /** Rules the generator reports as binding (for example `budgets.gfaBindingRuleIds`). */
  bindingRuleIds?: readonly string[]
}

const BINDING_SLACK_M = 0.05
const BINDING_SLACK_FRACTION = 0.005

function atLimit(l: CheckLine): boolean {
  if (l.result !== 'PASS' || l.comparison === 'none' || l.required === null || l.measured === null) return false
  // A zero limit (containment, corner intrusion) is met by every design that has no breach: not binding.
  if (l.required === 0) return false
  const slack = Math.abs(l.measured - l.required)
  return l.unit === 'm' ? slack <= BINDING_SLACK_M : slack <= Math.abs(l.required) * BINDING_SLACK_FRACTION
}

function toLines(lines: readonly CheckLine[], bindingRuleIds: ReadonlySet<string>): FindingLine[] {
  const seen = new Map<string, number>()
  return lines.map((l) => {
    const n = seen.get(l.ruleId) ?? 0
    seen.set(l.ruleId, n + 1)
    return {
      id: `${l.ruleId}#${n}`,
      ruleId: l.ruleId,
      label: l.label,
      required: l.required,
      measured: l.measured,
      unit: l.unit,
      comparison: l.comparison,
      result: l.result,
      status: l.status,
      sourceUrl: l.sourceUrl,
      note: l.note,
      binding: atLimit(l) || (l.result === 'PASS' && bindingRuleIds.has(l.ruleId)),
    }
  })
}

const toAssumption = (a: EngineAreaStatement['assumptions'][number]): Assumption => ({
  ...a,
  source: /^pending/i.test(a.source.trim()) ? null : a.source,
})

export function toDesignView(design: EngineDesign, site: Site): DesignView {
  const volumes = design.volumes.map((v) => ({ polygon: v.polygon, baseZ: v.baseZ, topZ: v.topZ }))
  const a = design.area
  let checklist: Checklist
  let pinned = { pins: [] as DesignView['pins'], unpinned: [] as string[] }
  if (design.check.status === 'invalid') {
    checklist = { kind: 'invalid', errors: design.check.errors.map((e) => e.message) }
  } else {
    const lines = toLines(design.check.lines, new Set(design.bindingRuleIds ?? []))
    const tested = lines.filter((l) => l.result === 'PASS' || l.result === 'FAIL')
    checklist = { kind: 'checked', lines, passCount: tested.filter((l) => l.result === 'PASS').length, testedCount: tested.length }
    pinned = pinsFor(lines, volumes, site)
  }
  return {
    id: design.id,
    name: design.name,
    typology: design.typology,
    volumes,
    area: {
      plotAreaM2: a.plotAreaM2,
      farAllowed: a.farAllowed,
      farUsed: a.farUsed,
      maxGfaM2: a.maxGfaM2,
      gfaM2: a.gfaM2,
      builtUpM2: a.builtUpM2,
      footprintM2: a.footprintM2,
      coverage: a.coverage,
      saleableM2: a.saleableM2,
      yield: a.unitYield,
      parkingSpaces: a.parkingSpaces,
      basementParking: a.basementParking,
      costThb: { low: a.costLowThb, high: a.costHighThb },
      assumptions: a.assumptions.map(toAssumption),
    },
    checklist,
    pins: pinned.pins,
    unpinned: pinned.unpinned,
    elevation: elevation(volumes, site),
  }
}
