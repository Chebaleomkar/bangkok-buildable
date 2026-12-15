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

/** A market input. `value: null` means no sourced figure exists. Never law. */
export interface Assumption {
  key: string
  label: string
  value: number | null
  unit: string
  source: string
  range: readonly [number, number] | null
  note?: string
}

export interface AreaView {
  plotAreaM2: number
  /** null when both FAR rules are switched off. */
  farAllowed: number | null
  farUsed: number
  maxGfaM2: number
  gfaM2: number
  builtUpM2: number
  footprintM2: number
  coverage: number
  openSpaceM2: number
  openSpaceRequiredM2: number
  floors: number
  heightM: number
  saleableM2: number | null
  yield: { value: number | null; label: string }
  parking: { spaces: number; ruleIds: readonly string[]; basis: string; basementAreaM2: number | null }
  costThb: { low: number | null; high: number | null }
  assumptions: readonly Assumption[]
  notes: readonly string[]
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
  /** An INFO line for a requirement the checker does not measure (the engine's flag). */
  notChecked: boolean
  status: RuleStatus
  sourceUrl: string | null
  clause: string | null
  thaiQuote: string | null
  note: string
  /** Passes with no slack left: this rule shaped the design. */
  binding: boolean
}

export interface Pin {
  lineId: string
  ruleId: string
  /** What the map shows by the pin: the rule's short plain-English name, never its ID. */
  label: string
  position: Position3
  kind: 'fail' | 'binding'
  /** The measured span (setback or gap), drawn as a line. Absent for point findings. */
  span: readonly [Position3, Position3] | null
  /** Rank among pins at the same spot, so stacked labels do not overlap. */
  stack: number
  /** True when the line has no place of its own and the pin sits at the plot centre. */
  atPlot: boolean
}

export interface DesignView {
  id: string
  name: string
  summary: string
  notes: readonly string[]
  volumes: readonly ViewVolume[]
  area: AreaView
  /** The generator's own judgement: false when the typology doesn't suit this plot (too little floor area, say). */
  fits: boolean
  /** The checker's verdict. The generator's own `fits` flag is not shown as one. */
  pass: boolean
  lines: readonly FindingLine[]
  passCount: number
  testedCount: number
  pins: readonly Pin[]
  elevation: { frontageM: number; heightM: number; bars: readonly ElevationBar[] }
}

/** One bar of the street elevation: metres along the road edge, metres above ground. */
export interface ElevationBar {
  x0: number
  x1: number
  z0: number
  z1: number
}
