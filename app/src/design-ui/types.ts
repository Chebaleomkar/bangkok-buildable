/** Longitude, latitude in degrees. */
export type LonLat = readonly [lon: number, lat: number]
/** Longitude, latitude, metres above ground. */
export type Position3 = readonly [lon: number, lat: number, z: number]

export type RuleStatus = 'CONFIRMED' | 'SINGLE-SOURCE' | 'UNVERIFIED' | 'ENGINE'
export type LineResult = 'PASS' | 'FAIL' | 'N/A' | 'INFO'

export interface ViewVolume {
  polygon: readonly LonLat[]
  baseZ: number
  topZ: number
}

/** A market input. `source: null` is shown as "assumption, source pending". Never law. */
export interface Assumption {
  key: string
  label: string
  value: number
  unit: string
  source: string | null
}

export interface AreaView {
  plotAreaM2: number
  farAllowed: number
  farUsed: number
  maxGfaM2: number
  gfaM2: number
  builtUpM2: number
  footprintM2: number
  coverage: number
  saleableM2: number
  yield: { count: number; label: string }
  parkingSpaces: number
  basementParking: boolean
  costThb: { low: number; high: number }
  assumptions: readonly Assumption[]
}

export interface FindingLine {
  /** Stable within one design: `${ruleId}#${n}`, n counting lines with the same rule ID. */
  id: string
  ruleId: string
  label: string
  required: number | null
  measured: number | null
  unit: string
  comparison: '>=' | '<=' | 'none'
  result: LineResult
  status: RuleStatus
  sourceUrl: string | null
  note: string
  /** Passes with no slack left: this rule shaped the design. */
  binding: boolean
}

export interface Pin {
  lineId: string
  ruleId: string
  position: Position3
  kind: 'fail' | 'binding'
}

export type Checklist =
  | { kind: 'checked'; lines: readonly FindingLine[]; passCount: number; testedCount: number }
  | { kind: 'invalid'; errors: readonly string[] }

/** One bar of the street elevation: metres along the road edge, metres above ground. */
export interface ElevationBar {
  x0: number
  x1: number
  z0: number
  z1: number
}

export interface DesignView {
  id: string
  name: string
  typology: string
  volumes: readonly ViewVolume[]
  area: AreaView
  checklist: Checklist
  pins: readonly Pin[]
  /** FAIL or binding lines that have no spot on the model (area budgets, eligibility). */
  unpinned: readonly string[]
  elevation: { frontageM: number; heightM: number; bars: readonly ElevationBar[] }
}
