/** Longitude, latitude in degrees (WGS84). The only coordinate type that crosses the public API. */
export type LonLat = readonly [lon: number, lat: number];
/** Local metres: UTM 47N translated to an origin near the plot. Internal only. */
export type Vec2 = readonly [x: number, y: number];

export type RuleStatus = 'CONFIRMED' | 'SINGLE-SOURCE' | 'UNVERIFIED';
export type RuleKind = 'footprint-offset' | 'height-plane' | 'area-budget' | 'eligibility' | 'flag';

export type RuleId =
  | 'P1' | 'P2' | 'P2b' | 'P3' | 'P3b' | 'P4' | 'P6' | 'P7'
  | 'B49' | 'M55-44' | 'M55-45/46'
  | 'B50' | 'M55-41' | 'B51'
  | 'M55-50' | 'M55-48' | 'M55-33'
  | 'B52(1)/(2)' | 'B52(6)+B53' | 'B54' | 'B55'
  | 'M33-1' | 'M33-2' | 'M33-3' | 'M33-4' | 'M33-5' | 'M33-6' | 'M33-7' | 'M33-8'
  | 'PK1' | 'PK2' | 'PK3';

export interface RuleSource {
  document: string;
  clause: string;
  url: string;
  /** Original Thai clause text as quoted in RULES.md, or null where it quotes none. */
  thai: string | null;
}

export interface RuleRecord {
  id: RuleId;
  label: string;
  kind: RuleKind;
  /** Every regulation number the engine uses lives here, copied from RULES.md. */
  params: Readonly<Record<string, number>>;
  appliesTo: string;
  status: RuleStatus;
  /** Caveat on the status, from RULES.md, for the UI to show next to the label. */
  statusNote?: string;
  /** A rule with the same numbers that the engine applies instead of this one. */
  sameAs?: RuleId;
  source: RuleSource;
}

export type ZoneId = 'ย.5' | 'ย.6' | 'ย.7' | 'ย.8' | 'ย.9' | 'ย.10' | 'พ.3' | 'พ.4' | 'พ.5';

export interface Zone {
  id: ZoneId;
  planYear: 2013;
  /** Always carries the plan year, e.g. "ย.10 (2013 plan)". */
  label: string;
  far: number;
  osrPercent: number;
}

export type BuildingType = 'condo' | 'hotel' | 'office' | 'commercial';

export interface RoadEdge {
  /** Index of the plot edge from vertex i to vertex i+1 of the input ring (closing point not counted). */
  edgeIndex: number;
  /** Right-of-way width of the road in metres. RULES.md treats "road width" as ROW (UNVERIFIED). */
  rowWidthM: number;
}

/** Modelling assumptions. None of these is a regulation value; all are user-editable. */
export interface Assumptions {
  groundFloorHeightM: number;
  typicalFloorHeightM: number;
  /** A storey smaller than this is not a usable floor and ends the envelope. */
  minUsableAreaM2: number;
  /** A storey in which no circle of this diameter fits is not a usable floor. */
  minUsableWidthM: number;
  /** Engine limit on envelope height when no rule stops it (B49 toggled off). */
  maxStoreys: number;
  /**
   * M33-4 applies to every storey of a high-rise (23 m or more) or extra-large (10,000 m2 or more) building (M33-1).
   * 'auto' picks the envelope that holds the most floor area. 'standard' keeps the project under 10,000 m2.
   */
  sizeRegime: 'auto' | 'extra-large' | 'standard';
}

/** ASSUMPTION, not law: the narrowest floor the engine still counts as usable. Shown in the UI as an assumption. */
export const MIN_USABLE_WIDTH_M_ASSUMPTION = 3;

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  groundFloorHeightM: 4.5,
  typicalFloorHeightM: 3.2,
  minUsableAreaM2: 30,
  minUsableWidthM: MIN_USABLE_WIDTH_M_ASSUMPTION,
  maxStoreys: 100,
  sizeRegime: 'auto',
};

export type PlotError =
  | { code: 'too-few-points'; message: string }
  | { code: 'bad-coordinate'; message: string }
  | { code: 'bad-input'; message: string }
  | { code: 'zero-area'; message: string }
  | { code: 'self-intersection'; message: string; at: LonLat }
  | { code: 'bad-road'; message: string; edgeIndex: number }
  | { code: 'no-road-edge'; message: string }
  | { code: 'unknown-zone'; message: string }
  | { code: 'bad-volume'; message: string; volumeIndex: number };

export interface PlotWarning {
  code: 'tiny-plot' | 'sliver-plot' | 'road-on-degenerate-edge' | 'simplified-outline';
  message: string;
}

const BUILDING_TYPES: readonly BuildingType[] = ['condo', 'hotel', 'office', 'commercial'];
/** Engine limits on the assumptions, so that a mistyped value gives an error and not a loop or a NaN. Not regulation values. */
const FLOOR_HEIGHT_RANGE_M = [1, 50] as const;
const MAX_STOREYS_LIMIT = 500;

/** The first thing wrong with the building type or the assumptions, or null. Shared by the envelope and the checker. */
export function inputError(buildingType: BuildingType, a: Assumptions): PlotError | null {
  const bad = (message: string): PlotError => ({ code: 'bad-input', message });
  if (!BUILDING_TYPES.includes(buildingType)) return bad(`Building type "${String(buildingType)}" is not one of ${BUILDING_TYPES.join(', ')}.`);
  for (const key of ['groundFloorHeightM', 'typicalFloorHeightM'] as const) {
    if (!(a[key] >= FLOOR_HEIGHT_RANGE_M[0] && a[key] <= FLOOR_HEIGHT_RANGE_M[1])) return bad(`${ASSUMPTION_INFO[key].label} must be between ${FLOOR_HEIGHT_RANGE_M[0]} and ${FLOOR_HEIGHT_RANGE_M[1]} m.`);
  }
  for (const key of ['minUsableAreaM2', 'minUsableWidthM'] as const) {
    if (!(a[key] >= 0 && Number.isFinite(a[key]))) return bad(`${ASSUMPTION_INFO[key].label} must be zero or more.`);
  }
  if (!(Number.isInteger(a.maxStoreys) && a.maxStoreys >= 1 && a.maxStoreys <= MAX_STOREYS_LIMIT)) return bad(`${ASSUMPTION_INFO.maxStoreys.label} must be a whole number from 1 to ${MAX_STOREYS_LIMIT}.`);
  if (!['auto', 'extra-large', 'standard'].includes(a.sizeRegime)) return bad(`${ASSUMPTION_INFO.sizeRegime.label} must be auto, extra-large or standard.`);
  return null;
}

/** GeoJSON MultiPolygon coordinates: polygons of rings of closed lon/lat positions. */
/** The name of a plot edge as the app shows it: index 0 is A, 25 is Z, 26 is AA. */
export function edgeName(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : edgeName(Math.floor(index / 26) - 1) + edgeName(index % 26);
}

export type MultiPolygonCoords = LonLat[][][];

/** Labels for the modelling assumptions, so the UI can list each one as an assumption and never as law. */
export const ASSUMPTION_INFO: Readonly<Record<keyof Assumptions, { label: string; unit: string; kind: 'ASSUMPTION'; note: string }>> = {
  groundFloorHeightM: { label: 'Ground floor height', unit: 'm', kind: 'ASSUMPTION', note: 'Floor to floor. Not a regulation value.' },
  typicalFloorHeightM: { label: 'Typical floor height', unit: 'm', kind: 'ASSUMPTION', note: 'Floor to floor. Not a regulation value.' },
  minUsableAreaM2: { label: 'Smallest usable floor', unit: 'm²', kind: 'ASSUMPTION', note: 'A storey smaller than this is the last one counted. Not a regulation value.' },
  minUsableWidthM: { label: 'Minimum usable width', unit: 'm', kind: 'ASSUMPTION', note: 'A storey in which no circle of this diameter fits is the last one counted. Not a regulation value.' },
  maxStoreys: { label: 'Storey limit', unit: 'storeys', kind: 'ASSUMPTION', note: 'Engine limit when no rule stops the height.' },
  sizeRegime: { label: 'Project size regime', unit: '', kind: 'ASSUMPTION', note: "'auto' picks the class of building that holds the most floor area." },
};
