import {
  analyze,
  GEOMETRIC_RULE_IDS,
  ruleCosts,
  type EngineInput,
  type EngineResult,
  type RuleCost,
  type RuleId,
} from '@engine'
import { runDesigns, type DesignsState } from './designs'

/** One polygon of one storey slab, ready for deck.gl: rings of [lon, lat, baseZ]. */
export type SolidSlab = {
  storey: number
  baseZ: number
  topZ: number
  areaM2: number
  withinCap: boolean
  polygon: [number, number, number][][]
}

export type Analysis = { result: EngineResult; solids: SolidSlab[] }

/** Cost of every geometric rule. For a rule that is off, the cost it would have if switched back on. */
export type Costs = { byRule: Partial<Record<RuleId, RuleCost>>; designs: DesignsState }

export type Job = { kind: 'analyze'; input: EngineInput } | { kind: 'costs'; input: EngineInput }
export type JobResult<J extends Job> = J['kind'] extends 'analyze' ? Analysis : Costs

export function runAnalyze(input: EngineInput): Analysis {
  const result = analyze(input)
  if (result.status === 'invalid') return { result, solids: [] }
  const withinCap = new Map(result.floorTable.map((row) => [row.storey, row.withinGfaCap]))
  const solids = result.slabs.flatMap((slab) =>
    slab.polygons.map((polygon) => ({
      storey: slab.storey,
      baseZ: slab.baseZ,
      topZ: slab.topZ,
      areaM2: slab.areaM2,
      withinCap: withinCap.get(slab.storey) ?? true,
      polygon: polygon.map((ring) => ring.map(([lon, lat]): [number, number, number] => [lon, lat, slab.baseZ])),
    })),
  )
  return { result, solids }
}

export function runCosts(input: EngineInput): Costs {
  const enabled = new Set<RuleId>(input.enabledRules ?? GEOMETRIC_RULE_IDS)
  const byRule: Costs['byRule'] = {}
  for (const cost of ruleCosts(input)) byRule[cost.ruleId] = cost
  for (const id of GEOMETRIC_RULE_IDS) {
    if (enabled.has(id)) continue
    const withRule = ruleCosts({ ...input, enabledRules: [...enabled, id] }).find((c) => c.ruleId === id)
    if (withRule) byRule[id] = withRule
  }
  return { byRule, designs: runDesigns(input) }
}
