import { useMemo } from 'react'
import { FAR_BONUS_NOTE, FLOOR_AREA_BASIS_NOTE, RULES, type BuildingType, type EngineInput, type RuleId, type RuleStatus } from '@engine'
import gapsRaw from '../../../research/gaps.md?raw'
import type { Costs, ShownResult } from '../engineBridge'
import { sourceLine } from '../sources'
import { fmt, prose } from '../format'
import { edgeName } from '../theme'

/**
 * Everything an explanation may say, and nothing else: the engine's own numbers and labels for the
 * current plot, rounded once here. The LLM path sends exactly this object, and the grounding guard
 * accepts only numbers found in it. It holds no plot coordinates.
 */
export interface ExplainFacts {
  zone: string
  buildingType: BuildingType
  nearStation: boolean
  status: 'ok' | 'no-buildable-area'
  plot: { areaM2: Num; roads: { edge: string; widthM: Num; lengthM: Num }[] }
  allowed: { maxGfaM2: Num | null; bindingRules: RuleRef[]; zoneFar: Num; farCapM2: Num; m33_5CapM2: Num }
  fits: { envelopeAreaM2: Num; achievableGfaM2: Num; heightM: Num; storeys: Num; stoppedByStoreyLimit: boolean }
  /** What limits buildable floor area: the floor-area cap, or the envelope's shape. */
  limitedBy: 'floor-area-cap' | 'envelope' | 'no-cap'
  /** The engine's sentence on the building class (M33-1, M33-4). */
  sizeRegime: string
  access: { kind: 'low-rise-only' | 'gfa-capped'; rule: RuleRef; note: string; ifRoadM: Num | null; gfaIfRoadM2: Num | null; heightIfRoadM: Num | null } | null
  /** Rules that cost the most envelope floor area, largest first, at most three. */
  shapers: Shaper[]
  openSpace: { requiredM2: Num; bindingRules: RuleRef[]; maxGroundCoverageM2: Num; rows: { rule: RuleRef; requiredM2: Num; basis: string }[] }
  noBuildableArea: { message: string; emptiedBy: RuleRef[] } | null
  notChecked: string[]
  gaps: Gap[]
  designs: DesignFact[]
}

export type Unit = 'm²' | 'm' | 'm³' | '%' | 'storeys' | ''

/** One engine number: its value rounded for display, and the text the panel prints. */
export interface Num {
  id: string
  value: number
  unit: Unit
  text: string
}

export interface RuleRef {
  id: RuleId
  label: string
  status: RuleStatus
  source: string
}

export interface Shaper {
  rule: RuleRef
  floorAreaM2: Num
  buildableM2: Num
  heightM: Num | null
  /** With the rule off only the engine's storey limit ends the envelope: the gains are a lower bound. */
  atLeast: boolean
}

export interface Gap {
  id: string
  title: string
  effect: string
}

export interface DesignFact {
  id: string
  name: string
  summary: string
  fits: boolean
  pass: boolean
  failed: { id: string; label: string }[]
  gfaM2: Num
  heightM: Num
  floors: Num
  farUsed: Num
  yieldText: string | null
  note: string | null
}

export interface ExplainSource {
  input: EngineInput | null
  result: ShownResult | null
  costs: Costs | null
}

const DIGITS: Record<Unit, number> = { 'm²': 0, m: 1, 'm³': 0, '%': 0, storeys: 0, '': 1 }

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits

export function num(id: string, raw: number, unit: Unit, digits = DIGITS[unit]): Num {
  const value = round(raw, digits)
  const shown = value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return { id, value, unit, text: unit === '' ? shown : unit === '%' ? `${shown}%` : `${shown} ${unit}` }
}

/** A floor area ratio, written "FAR 10" so the guard reads it as one. */
const farNum = (id: string, raw: number, digits: number): Num => {
  const n = num(id, raw, '', digits)
  return { ...n, text: `FAR ${n.text}` }
}

const ruleRef = (id: RuleId): RuleRef => {
  const r = RULES[id]
  return { id, label: r.label, status: r.status, source: sourceLine(id)! }
}

/** The tables of research/gaps.md, read as written: `| id | gap | what the tool does | effect | source |`. */
export const GAPS: ReadonlyMap<string, Gap> = new Map(
  gapsRaw
    .split('\n')
    .map((line) => line.split('|').map((c) => c.trim()))
    .filter((c) => /^[A-D]\d+$/.test(c[1] ?? ''))
    .map((c) => {
      // Sections A to C have five columns; section D has four, with the consequence third.
      const effect = c.length >= 7 ? c[4] : c[3]
      return [c[1], { id: c[1], title: c[2], effect: effect.replace(/\*\*/g, '') }] as const
    }),
)

/** Which gaps bear on this plot and choice. Order is the order shown: the ones that may overstate first. */
const GAP_APPLIES: [id: string, when: (f: { highRise: boolean; type: BuildingType; nearStation: boolean; roads: number; hasDesigns: boolean }) => boolean][] = [
  ['A1', (f) => f.highRise],
  ['A2', (f) => f.highRise || f.hasDesigns],
  ['A3', (f) => f.highRise],
  ['A4', (f) => f.type !== 'condo'],
  ['A5', (f) => f.nearStation],
  ['A6', (f) => f.highRise],
  ['A7', (f) => f.type === 'condo'],
  ['A8', (f) => f.type === 'commercial'],
  ['C1', () => true],
  ['C2', () => true],
  ['C3', () => true],
  ['C4', () => true],
  ['B2', (f) => f.roads > 1],
  ['C9', (f) => f.type === 'hotel'],
  ['C10', (f) => f.type === 'hotel'],
]
const MAX_GAPS = 6

export function buildFacts({ input, result, costs }: ExplainSource): ExplainFacts | null {
  if (!input || !result || result.status === 'invalid') return null
  const b = result.budgets
  const capped = Number.isFinite(b.maxGfaM2)
  const capBinds = capped && b.envelopeAreaM2 > b.maxGfaM2
  const highRise = result.sizeRegime.highRise || result.sizeRegime.extraLarge

  const shapers: Shaper[] = Object.values(costs?.byRule ?? {})
    .filter((c) => input.enabledRules === undefined || [...input.enabledRules].includes(c.ruleId))
    .filter((c) => c.floorAreaDeltaM2 >= 0.5 || c.heightDeltaM > 0.05)
    .sort((x, y) => Number(y.unbounded) - Number(x.unbounded) || y.floorAreaDeltaM2 - x.floorAreaDeltaM2)
    .slice(0, 3)
    .map((c) => ({
      rule: ruleRef(c.ruleId),
      floorAreaM2: num(`cost.${c.ruleId}.floorArea`, c.floorAreaDeltaM2, 'm²'),
      buildableM2: num(`cost.${c.ruleId}.buildable`, c.buildableDeltaM2, 'm²'),
      heightM: c.heightDeltaM > 0.05 ? num(`cost.${c.ruleId}.height`, c.heightDeltaM, 'm') : null,
      atLeast: c.unbounded,
    }))

  const access = result.regime
    ? {
        kind: result.regime.kind,
        rule: ruleRef(result.regime.reason as RuleId),
        note: prose(result.regime.note),
        ifRoadM: result.regime.highRiseIfAccess ? num('access.ifRoad', result.regime.highRiseIfAccess.roadWidthM, 'm') : null,
        gfaIfRoadM2: result.regime.highRiseIfAccess?.achievableGfaM2 !== undefined ? num('access.gfaIfRoad', result.regime.highRiseIfAccess.achievableGfaM2, 'm²') : null,
        heightIfRoadM: result.regime.highRiseIfAccess?.envelopeHeightM !== undefined ? num('access.heightIfRoad', result.regime.highRiseIfAccess.envelopeHeightM, 'm') : null,
      }
    : null

  const designsState = costs?.designs
  const designs: DesignFact[] =
    designsState?.state === 'ready'
      ? designsState.designs.map((d) => {
          const s = d.check.summary
          const a = d.areaStatement
          return {
            id: d.id,
            name: d.name,
            summary: d.summary,
            fits: d.fits,
            pass: s.pass,
            failed: s.failedRuleIds.map((id) => ({ id, label: id === 'PLOT' ? 'stays inside the plot' : RULES[id].label })),
            gfaM2: num(`design.${d.id}.gfa`, s.gfaM2, 'm²'),
            heightM: num(`design.${d.id}.height`, s.heightM, 'm'),
            floors: num(`design.${d.id}.floors`, s.floors, 'storeys'),
            farUsed: farNum(`design.${d.id}.far`, a.farUsed, 2),
            yieldText: a.yield.value === null ? null : `${fmt(a.yield.value)} ${a.yield.label}`,
            note: d.notes[0] === undefined ? null : prose(d.notes[0]),
          }
        })
      : []

  const roads = result.plot.edges.filter((e) => e.kind === 'road')
  const nearStation = input.nearStation ?? false
  const gapCtx = { highRise, type: input.buildingType, nearStation, roads: roads.length, hasDesigns: designs.some((d) => d.fits) }

  return {
    zone: result.zone.label,
    buildingType: input.buildingType,
    nearStation,
    status: result.status,
    plot: {
      areaM2: num('plot.area', b.plotAreaM2, 'm²'),
      roads: roads.map((e) => ({
        edge: edgeName(e.edgeIndex),
        widthM: num(`road.${edgeName(e.edgeIndex)}.width`, e.rowWidthM ?? 0, 'm'),
        lengthM: num(`road.${edgeName(e.edgeIndex)}.length`, e.lengthM, 'm'),
      })),
    },
    allowed: {
      maxGfaM2: capped ? num('allowed.maxGfa', b.maxGfaM2, 'm²') : null,
      bindingRules: b.gfaBindingRuleIds.map(ruleRef),
      zoneFar: farNum('zone.far', result.zone.far, 1),
      farCapM2: num('allowed.farCap', b.farCapM2, 'm²'),
      m33_5CapM2: num('allowed.m33_5Cap', b.m33_5CapM2, 'm²'),
    },
    fits: {
      envelopeAreaM2: num('fits.envelopeArea', b.envelopeAreaM2, 'm²'),
      achievableGfaM2: num('fits.achievable', b.achievableGfaM2, 'm²'),
      heightM: num('fits.height', result.envelopeHeightM, 'm'),
      storeys: num('fits.storeys', result.slabs.length, 'storeys'),
      stoppedByStoreyLimit: result.stoppedBy === 'max-storeys' && result.slabs.length > 0,
    },
    limitedBy: !capped ? 'no-cap' : capBinds ? 'floor-area-cap' : 'envelope',
    sizeRegime: prose(result.sizeRegime.explanation),
    access,
    shapers,
    openSpace: {
      requiredM2: num('openSpace.required', b.openSpace.requiredM2, 'm²'),
      bindingRules: b.openSpace.bindingRuleIds.map(ruleRef),
      maxGroundCoverageM2: num('openSpace.maxCoverage', b.openSpace.maxGroundCoverageM2, 'm²'),
      rows: b.openSpace.byRule.map((row) => ({ rule: ruleRef(row.ruleId), requiredM2: num(`openSpace.${row.ruleId}`, row.requiredM2, 'm²'), basis: row.basis })),
    },
    noBuildableArea: result.status === 'no-buildable-area' ? { message: prose(result.message), emptiedBy: result.emptiedBy.map(ruleRef) } : null,
    notChecked: [
      ...result.eligibility.filter((e) => e.notChecked).map((e) => `${e.ruleId}: ${e.requirement}`),
      FLOOR_AREA_BASIS_NOTE,
      FAR_BONUS_NOTE,
    ],
    gaps: GAP_APPLIES.filter(([, when]) => when(gapCtx))
      .map(([id]) => GAPS.get(id))
      .filter((g): g is Gap => g !== undefined)
      // Dimensions in words ("3 m by 10 m"), as the reader sees them.
      .map((g) => ({ ...g, effect: prose(g.effect) }))
      .slice(0, MAX_GAPS),
    designs,
  }
}

/** The facts for what App holds: the engine input, its analysis, and the costs worker's answer. */
export function useExplainFacts({ input, result, costs }: ExplainSource): ExplainFacts | null {
  return useMemo(() => buildFacts({ input, result, costs }), [input, result, costs])
}
