import {
  analyze,
  everyRuleCost,
  type EngineInput,
  type EngineResult,
  type RuleCost,
  type RuleId,
  ruleGeometry,
  type RulePrimitive,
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

/**
 * The engine's answer as the worker sends it: each slab without its polygons, which `solids` already carries
 * (about 167 KB of a 260 KB answer on the demo plot). The app reads only the slab count, the first and last
 * slab and their setbacks.
 */
type WithoutPolygons<R> = R extends { slabs: (infer S)[] } ? Omit<R, 'slabs'> & { slabs: Omit<S, 'polygons'>[] } : R
export type ShownResult = WithoutPolygons<EngineResult>

export type Analysis = { result: ShownResult; solids: SolidSlab[] }

/** Cost of every geometric rule. For a rule that is off, the cost it would have if switched back on. */
/** `markers`: each rule that shapes the envelope as a labelled 3D primitive (ruleGeometry), for the map. */
export type Costs = { byRule: Partial<Record<RuleId, RuleCost>>; designs: DesignsState; markers: RulePrimitive[] }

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
  const slabs = result.slabs.map((s) => {
    const slab: Partial<typeof s> = { ...s }
    delete slab.polygons
    return slab as Omit<typeof s, 'polygons'>
  })
  return { result: { ...result, slabs }, solids }
}

export function runCosts(input: EngineInput): Costs {
  const byRule: Costs['byRule'] = {}
  const costs = everyRuleCost(input)
  for (const cost of costs) byRule[cost.ruleId] = cost
  return { byRule, designs: runDesigns(input), markers: ruleGeometry(analyze(input), input, costs) }
}
