/** Longitude, latitude in degrees (WGS84). The only coordinate type that crosses the public API. */
export type LonLat = readonly [lon: number, lat: number];
/** Local metres: UTM 47N translated to an origin near the plot. Internal only. */
export type Vec2 = readonly [x: number, y: number];

export type RuleStatus = 'CONFIRMED' | 'SINGLE-SOURCE' | 'UNVERIFIED';
export type RuleKind = 'footprint-offset' | 'height-plane' | 'area-budget' | 'eligibility' | 'flag';

export type RuleId =
  | 'P1' | 'P2' | 'P3' | 'P4'
  | 'B49' | 'M55-44' | 'M55-45/46'
  | 'B50' | 'M55-41' | 'B51'
  | 'M55-50' | 'M55-48' | 'M55-33'
  | 'B52(1)/(2)' | 'B52(6) + B53' | 'B54' | 'B55'
  | 'M33-1' | 'M33-2' | 'M33-3' | 'M33-4' | 'M33-5' | 'M33-6' | 'M33-7';

export interface RuleSource {
  document: string;
  clause: string;
  url: string;
  /** Original Thai clause text as quoted in RULES.md. Null where RULES.md has no Thai text (MR 33: translation only). */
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

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  groundFloorHeightM: 4.5,
  typicalFloorHeightM: 3.2,
  minUsableAreaM2: 30,
  minUsableWidthM: 3,
  maxStoreys: 100,
  sizeRegime: 'auto',
};

export type PlotError =
  | { code: 'too-few-points'; message: string }
  | { code: 'bad-coordinate'; message: string }
  | { code: 'zero-area'; message: string }
  | { code: 'self-intersection'; message: string; at: LonLat }
  | { code: 'bad-road'; message: string; edgeIndex: number }
  | { code: 'no-road-edge'; message: string }
  | { code: 'unknown-zone'; message: string }
  | { code: 'bad-volume'; message: string; volumeIndex: number };

export interface PlotWarning {
  code: 'tiny-plot' | 'sliver-plot' | 'road-on-degenerate-edge';
  message: string;
}

/** GeoJSON MultiPolygon coordinates: polygons of rings of closed lon/lat positions. */
export type MultiPolygonCoords = LonLat[][][];
