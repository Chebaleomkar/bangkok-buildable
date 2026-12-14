// The independent pass/fail checker. It takes finished volumes and measures them against the rule
// table from scratch. It shares the plot parser, the rule data and the types with the envelope
// code, and nothing else (test/isolation.test.ts enforces this).
import { parsePlot, type Plot, type PlotEdge } from '../plot';
import { IS_RESIDENTIAL, P4_TABLE, RULES, ZONES, type P4Band } from '../rules';
import { DEFAULT_ASSUMPTIONS, edgeName, inputError, type Assumptions, type BuildingType, type LonLat, type PlotError, type RoadEdge, type RuleId, type RuleStatus, type Vec2, type ZoneId } from '../types';
import {
  leftDistance,
  pointInRing,
  pointSegmentDistance,
  properCrossing,
  ringArea,
  ringPerimeter,
  closestPair,
  ringRingDistance,
  ringSegments,
  ringSegmentDistance,
  sampleRingEdges,
  sampleRingInterior,
  unionArea,
} from './geom';

/**
 * One extruded solid. Volumes must not overlap in 3D: floor area is summed per volume, so an
 * overlap is counted twice. Volumes that touch or overlap in plan are treated as one building.
 */
export interface Volume {
  /** Footprint, lon/lat, outer ring only (no holes). The closing point is optional. */
  polygon: readonly LonLat[];
  baseZ: number;
  topZ: number;
  /** Floors inside the volume. Left out, they are counted from the floor-height assumptions. */
  floors?: number;
  /** What the notes call this volume, such as "tower" or "slab 1". Left out, it is "part 1", "part 2" in input order. */
  name?: string;
}

export interface CheckInput {
  plot: readonly LonLat[];
  roads: readonly RoadEdge[];
  zone: ZoneId;
  buildingType: BuildingType;
  volumes: readonly Volume[];
  nearStation?: boolean;
  hotelRooms?: number;
  assumptions?: Partial<Pick<Assumptions, 'groundFloorHeightM' | 'typicalFloorHeightM'>>;
}

export interface CheckLine {
  /** 'PLOT' is the engine's own containment check, not a regulation. */
  ruleId: RuleId | 'PLOT';
  label: string;
  required: number | null;
  measured: number | null;
  unit: 'm' | 'm²' | 'ratio' | '';
  /** How measured must relate to required. */
  comparison: '>=' | '<=' | 'none';
  /** 'INFO' is a classification (it has a measured value) or a requirement the checker does not measure (`notChecked`). Neither is a pass. */
  result: 'PASS' | 'FAIL' | 'N/A' | 'INFO';
  /** True for PASS and N/A, false for FAIL, null for INFO: an INFO line was not tested, so it neither passes nor fails. */
  pass: boolean | null;
  /** True on a legal requirement the checker does not measure. The label says which. */
  notChecked?: true;
  status: RuleStatus | 'ENGINE';
  sourceUrl: string | null;
  /** The clause the rule comes from, as cited in the rule table. Null for the engine's own check. */
  clause: string | null;
  /** The clause in Thai, where the rule table quotes it. */
  thaiQuote: string | null;
  note: string;
  /** Where the tightest case was measured, for a pin on the model. Absent on lines that measure no place. */
  where?: CheckWhere;
}

/**
 * 'point': one spot, such as the part of a volume nearest the B49 plane, with its height.
 * 'segment': from the nearest point of a volume to the nearest point of a plot edge.
 * 'gap': the nearest pair of points of two separate buildings.
 */
export interface CheckWhere {
  kind: 'point' | 'segment' | 'gap';
  lonLat: LonLat[];
  /** Height of the spot above ground, m. */
  z?: number;
  /** Index into the volumes given to check(). */
  volumeIndex?: number[];
  /** Index of the plot edge measured against. */
  edgeIndex?: number;
}

export interface CheckSummary {
  pass: boolean;
  failedRuleIds: (RuleId | 'PLOT')[];
  heightM: number;
  floors: number;
  gfaM2: number;
  far: number;
  highRise: boolean;
  extraLarge: boolean;
  buildingCount: number;
  groundCoverageM2: number;
  openSpaceM2: number;
  requiredOpenSpaceM2: number;
  /** More than one when requirements tie. */
  openSpaceBindingRuleIds: RuleId[];
}

export type CheckResult =
  | { status: 'invalid'; errors: PlotError[] }
  | { status: 'checked'; lines: CheckLine[]; summary: CheckSummary };

/** Measuring tolerances and sampling density. Not regulation values. */
const LENGTH_TOL_M = 1e-3;
const AREA_TOL_M2 = 1e-2;
const RATIO_TOL = 1e-6;
const EDGE_SAMPLE_STEP_M = 1;
const INTERIOR_SAMPLES_PER_SIDE = 6;
const FRONTAGE_MAX_BEND_DEG = 15;

interface Solid {
  index: number;
  name: string;
  ring: Vec2[];
  areaM2: number;
  baseZ: number;
  topZ: number;
  floors: number;
  /** Storey number of the volume's top floor, counted from the ground. */
  topStorey: number;
}

interface Margin {
  required: number;
  measured: number;
  where: string;
  /** Worked out only for the case that ends up on the line. */
  locate?: () => CheckWhere;
}

/** Keeps the case with the least slack. `slack` is positive when the rule is met. */
class Worst {
  private slack = Infinity;
  case: Margin | null = null;
  offer(slack: number, margin: Margin) {
    if (slack < this.slack) {
      this.slack = slack;
      this.case = margin;
    }
  }
}

const passOf = (result: CheckLine['result']) => (result === 'FAIL' ? false : result === 'INFO' ? null : true);

/** A requirement of the law that the checker does not measure: shown, never passed or failed. */
function notCheckedLine(ruleId: RuleId, label: string, note: string, required: number | null = null, unit: CheckLine['unit'] = ''): CheckLine {
  return { ...makeLine(ruleId, label, { required, measured: null, unit, comparison: 'none', forceResult: 'INFO', note }), notChecked: true };
}

function makeLine(
  ruleId: RuleId | 'PLOT',
  label: string,
  spec: { required: number | null; measured: number | null; unit: CheckLine['unit']; comparison: CheckLine['comparison']; applicable?: boolean; note?: string; forceResult?: CheckLine['result']; where?: CheckWhere },
): CheckLine {
  const tol = spec.unit === 'm' ? LENGTH_TOL_M : spec.unit === 'm²' ? AREA_TOL_M2 : RATIO_TOL;
  let result: CheckLine['result'];
  if (spec.forceResult) result = spec.forceResult;
  else if (spec.applicable === false || spec.required === null || spec.measured === null) result = 'N/A';
  else if (spec.comparison === 'none') result = 'INFO';
  else if (spec.comparison === '>=') result = spec.measured >= spec.required - tol ? 'PASS' : 'FAIL';
  else result = spec.measured <= spec.required + tol ? 'PASS' : 'FAIL';
  const rule = ruleId === 'PLOT' ? null : RULES[ruleId];
  return {
    ruleId,
    label,
    required: spec.required,
    measured: spec.measured,
    unit: spec.unit,
    comparison: spec.comparison,
    result,
    pass: passOf(result),
    status: rule?.status ?? 'ENGINE',
    sourceUrl: rule?.source.url ?? null,
    clause: rule?.source.clause ?? null,
    thaiQuote: rule?.source.thai ?? null,
    note: spec.note ?? '',
    ...(spec.where ? { where: spec.where } : {}),
  };
}

function worstLine(ruleId: RuleId, label: string, worst: Worst, comparison: '>=' | '<=', notApplicable: string): CheckLine {
  const c = worst.case;
  return makeLine(ruleId, label, {
    required: c?.required ?? null,
    measured: c?.measured ?? null,
    unit: 'm',
    comparison,
    applicable: c !== null,
    note: c ? `Tightest case: ${c.where}.` : notApplicable,
    where: c?.locate?.(),
  });
}

function parseVolumes(volumes: readonly Volume[], plot: Plot, a: Assumptions): { solids: Solid[]; errors: PlotError[] } {
  const errors: PlotError[] = [];
  const solids: Solid[] = [];
  /** Storey tops sit at ground height, then every typical height above it. */
  const floorsBetween = (z0: number, z1: number) => {
    let count = 0;
    for (let top = a.groundFloorHeightM; top <= z1 + LENGTH_TOL_M; top += a.typicalFloorHeightM) if (top > z0 + LENGTH_TOL_M) count++;
    return count;
  };
  volumes.forEach((v, index) => {
    const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim() : `part ${index + 1}`;
    const bad = (message: string) => errors.push({ code: 'bad-volume', message: `${name[0]!.toUpperCase()}${name.slice(1)}: ${message}`, volumeIndex: index });
    if (!Array.isArray(v.polygon) || v.polygon.some((p) => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return bad('the footprint needs finite [longitude, latitude] points.');
    if (!Number.isFinite(v.baseZ) || !Number.isFinite(v.topZ) || v.baseZ < 0 || v.topZ <= v.baseZ) return bad('topZ must be above baseZ, and baseZ at or above ground.');
    if (v.floors !== undefined && (!Number.isInteger(v.floors) || v.floors < 1)) return bad('floors must be a whole number of 1 or more.');
    const ring = v.polygon.map((p) => plot.frame.toLocal(p));
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first && last && ring.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < LENGTH_TOL_M) ring.pop();
    const areaM2 = ring.length >= 3 ? ringArea(ring) : 0;
    if (areaM2 < AREA_TOL_M2) return bad('the footprint has no area.');
    const floors = v.floors ?? Math.max(1, floorsBetween(v.baseZ, v.topZ));
    solids.push({ index, name, ring, areaM2, baseZ: v.baseZ, topZ: v.topZ, floors, topStorey: floorsBetween(0, v.baseZ) + floors });
  });
  return { solids, errors };
}

/** Volumes that touch or overlap in plan form one building. */
function groupBuildings(solids: readonly Solid[]): Solid[][] {
  const parent = solids.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      if (find(i) !== find(j) && ringRingDistance(solids[i]!.ring, solids[j]!.ring) <= LENGTH_TOL_M) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, Solid[]>();
  solids.forEach((s, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), s]));
  return [...groups.values()];
}

function longestFrontage(plot: Plot, minRowM: number): number {
  const edges = plot.edges;
  const ok = (e: PlotEdge) => e.rowWidthM !== null && e.rowWidthM >= minRowM;
  let best = 0;
  for (let start = 0; start < edges.length; start++) {
    let run = 0;
    for (let k = 0; k < edges.length; k++) {
      const e = edges[(start + k) % edges.length]!;
      if (!ok(e)) break;
      run += e.lengthM;
      const next = edges[(start + k + 1) % edges.length]!;
      const bend = Math.acos(Math.max(-1, Math.min(1, ((e.b[0] - e.a[0]) * (next.b[0] - next.a[0]) + (e.b[1] - e.a[1]) * (next.b[1] - next.a[1])) / (e.lengthM * next.lengthM))));
      if (!ok(next) || next.rowWidthM !== e.rowWidthM || bend > (FRONTAGE_MAX_BEND_DEG * Math.PI) / 180) break;
    }
    best = Math.max(best, run);
  }
  return best;
}

/** Deepest reach of any volume into a B51 corner cut-off, in metres past the cut line. */
function cornerIntrusion(plot: Plot, solids: readonly Solid[]): { depth: number; corners: number; where: string } {
  const p = RULES.B51.params;
  const inRange = (e: PlotEdge) => e.rowWidthM !== null && e.rowWidthM >= p.minRoadM && e.rowWidthM <= p.maxRoadM;
  let depth = 0;
  let corners = 0;
  let where = '';
  plot.edges.forEach((incoming, i) => {
    const outgoing = plot.edges[(i + 1) % plot.edges.length]!;
    if (!inRange(incoming) || !inRange(outgoing)) return;
    const corner = incoming.b;
    // Inside is on the left of each edge, so a convex corner turns left.
    if (leftDistance(outgoing.b, incoming.a, incoming.b) <= 0) return;
    const back: Vec2 = [(incoming.a[0] - corner[0]) / incoming.lengthM, (incoming.a[1] - corner[1]) / incoming.lengthM];
    const ahead: Vec2 = [(outgoing.b[0] - corner[0]) / outgoing.lengthM, (outgoing.b[1] - corner[1]) / outgoing.lengthM];
    const angle = Math.acos(Math.max(-1, Math.min(1, back[0] * ahead[0] + back[1] * ahead[1])));
    if (angle >= (p.maxCornerAngleDeg * Math.PI) / 180) return;
    corners++;
    const leg = p.cutLengthM / 2 / Math.sin(angle / 2);
    const onIncoming: Vec2 = [corner[0] + back[0] * leg, corner[1] + back[1] * leg];
    const onOutgoing: Vec2 = [corner[0] + ahead[0] * leg, corner[1] + ahead[1] * leg];
    // The corner lies to the right of the cut line onIncoming→onOutgoing.
    const past = (q: Vec2) => -leftDistance(q, onIncoming, onOutgoing);
    const inTriangle = (q: Vec2) => past(q) >= 0 && leftDistance(q, incoming.a, incoming.b) >= 0 && leftDistance(q, outgoing.a, outgoing.b) >= 0;
    for (const s of solids) {
      const probes: Vec2[] = s.ring.filter(inTriangle);
      if (pointInRing(corner, s.ring)) probes.push(corner);
      for (let k = 0; k < s.ring.length; k++) {
        const a = s.ring[k]!;
        const b = s.ring[(k + 1) % s.ring.length]!;
        for (const hit of [properCrossing(a, b, corner, onIncoming), properCrossing(a, b, corner, onOutgoing)]) if (hit) probes.push(hit);
      }
      for (const q of probes) {
        if (past(q) > depth) {
          depth = past(q);
          where = `${s.name} at the corner of edges ${edgeName(incoming.index)} and ${edgeName(outgoing.index)}`;
        }
      }
    }
  });
  return { depth, corners, where };
}

export function check(input: CheckInput): CheckResult {
  if (!(input.zone in ZONES)) {
    return { status: 'invalid', errors: [{ code: 'unknown-zone', message: `${String(input.zone)} (2013 plan) is not modelled, so nothing is checked.` }] };
  }
  const assumptions: Assumptions = { ...DEFAULT_ASSUMPTIONS, ...input.assumptions };
  const wrong = inputError(input.buildingType, assumptions);
  if (wrong) return { status: 'invalid', errors: [wrong] };
  const parsed = parsePlot(input.plot, input.roads ?? []);
  if (!parsed.ok) return { status: 'invalid', errors: parsed.errors };
  const plot = parsed.plot;
  const { solids, errors } = parseVolumes(input.volumes ?? [], plot, assumptions);
  if (errors.length > 0) return { status: 'invalid', errors };

  const zone = ZONES[input.zone];
  const residential = IS_RESIDENTIAL[input.buildingType];
  const m331 = RULES['M33-1'].params;
  const lines: CheckLine[] = [];

  const heightM = solids.reduce((m, s) => Math.max(m, s.topZ), 0);
  const floors = solids.reduce((m, s) => Math.max(m, s.topStorey), 0);
  const gfaM2 = solids.reduce((sum, s) => sum + s.areaM2 * s.floors, 0);
  const levels = [...new Set(solids.map((s) => s.baseZ))];
  const largestFloorM2 = levels.reduce((m, z) => Math.max(m, unionArea(solids.filter((s) => s.baseZ <= z + LENGTH_TOL_M && s.topZ > z + LENGTH_TOL_M).map((s) => s.ring))), 0);
  const highRise = heightM >= m331.highRiseFromM;
  const extraLarge = gfaM2 >= m331.extraLargeFromM2 || largestFloorM2 >= m331.extraLargeFromM2;
  const special = highRise || extraLarge;
  const buildings = groupBuildings(solids);
  const roadEdges = plot.edges.filter((e) => e.kind === 'road');
  const distance = (s: Solid, e: PlotEdge) => ringSegmentDistance(s.ring, e.a, e.b);
  const lonLat = (points: Vec2[]) => points.map((p) => plot.frame.toLonLat(p));
  const toEdge = (s: Solid, e: PlotEdge) => (): CheckWhere => ({ kind: 'segment', lonLat: lonLat(closestPair(s.ring, [[e.a, e.b]])), z: s.baseZ, volumeIndex: [s.index], edgeIndex: e.index });

  // Containment. Edge distances say nothing about a volume that sits outside the plot.
  let outside = 0;
  let outsideWhere = '';
  let outsideAt: CheckWhere | undefined;
  for (const s of solids) {
    for (const q of sampleRingEdges(s.ring, EDGE_SAMPLE_STEP_M / 2)) {
      if (pointInRing(q, plot.ring)) continue;
      const d = Math.min(...plot.edges.map((e) => pointSegmentDistance(q, e.a, e.b)));
      if (d > outside) {
        outside = d;
        outsideWhere = s.name;
        outsideAt = { kind: 'point', lonLat: lonLat([q]), z: s.baseZ, volumeIndex: [s.index] };
      }
    }
  }
  lines.push(makeLine('PLOT', 'Every volume lies inside the plot', { required: 0, measured: outside, unit: 'm', comparison: '<=', note: outside > LENGTH_TOL_M ? `The ${outsideWhere} reaches ${outside.toFixed(2)} m outside the plot.` : '', where: outside > LENGTH_TOL_M ? outsideAt : undefined }));

  // M33-1 thresholds.
  lines.push(makeLine('M33-1', `High-rise threshold: ${highRise ? 'high-rise' : 'not high-rise'}`, { required: m331.highRiseFromM, measured: heightM, unit: 'm', comparison: 'none', note: `High-rise from ${m331.highRiseFromM} m. Height is taken to the top of the highest volume.` }));
  lines.push(makeLine('M33-1', `Extra-large threshold: ${extraLarge ? 'extra-large' : 'not extra-large'}`, { required: m331.extraLargeFromM2, measured: Math.max(gfaM2, largestFloorM2), unit: 'm²', comparison: 'none', note: `Extra-large from ${m331.extraLargeFromM2.toLocaleString('en-US')} m² in total or on any one floor.` }));

  // Distances to plot edges. M33-4, M55-50, B54 and B55 are classed by the height and floors of the
  // whole building a volume belongs to, not by the volume's own top (ruling, 14 Dec).
  const topOf = (b: readonly Solid[]) => b.reduce((m, s) => Math.max(m, s.topZ), 0);
  const buildingOf = new Map<Solid, { topZ: number; floors: number }>();
  for (const b of buildings) {
    const whole = { topZ: topOf(b), floors: b.reduce((m, s) => Math.max(m, s.topStorey), 0) };
    for (const s of b) buildingOf.set(s, whole);
  }
  const at = (s: Solid, e: PlotEdge) => `${s.name} (building top ${buildingOf.get(s)!.topZ.toFixed(1)} m) to edge ${edgeName(e.index)}`;
  // B50's small-residential exemption is also a property of the whole building. Strict reading: floors and height and area.
  const b50p = RULES.B50.params;
  const b50Exempt = new Set<Solid>();
  for (const b of buildings) {
    const small = residential
      && b.every((s) => s.topStorey <= b50p.exemptMaxFloors)
      && topOf(b) <= b50p.exemptMaxHeightM + LENGTH_TOL_M
      && b.reduce((sum, s) => sum + s.areaM2 * s.floors, 0) <= b50p.exemptMaxAreaM2 + AREA_TOL_M2;
    if (small) for (const s of b) b50Exempt.add(s);
  }
  const m5550 = new Worst();
  const b54 = new Worst();
  const b55 = new Worst();
  const b50 = new Worst();
  const m5541 = new Worst();
  const m334 = new Worst();
  for (const s of solids) {
    const whole = buildingOf.get(s)!;
    const needs334 = extraLarge || whole.topZ >= m331.highRiseFromM;
    for (const e of plot.edges) {
      const d = distance(s, e);
      const where = at(s, e);
      const locate = toEdge(s, e);
      if (e.kind === 'side') {
        const p = RULES['M55-50'].params;
        const need = whole.topZ <= p.lowMaxHeightM ? p.lowDistanceM : p.midDistanceM;
        m5550.offer(d - need, { required: need, measured: d, where, locate });
        const q = RULES.B54.params;
        const need54 = whole.floors <= q.lowMaxFloors && whole.topZ <= q.lowMaxHeightM ? q.lowDistanceM : q.highDistanceM;
        b54.offer(d - need54, { required: need54, measured: d, where, locate });
      } else {
        const p = b50p;
        const w = e.rowWidthM!;
        // The exemption lifts bands (1) to (3) only. The 3 m from the centre line of a road under 6 m stays.
        const bands = w < p.narrowRoadBelowM ? p.narrowFromCentreM - w / 2 : w <= p.midRoadUpToM ? w * p.midRoadFraction : p.wideFromBoundaryM;
        const need = b50Exempt.has(s) ? (w < p.veryNarrowRoadBelowM ? p.veryNarrowFromCentreM - w / 2 : null) : bands;
        if (need !== null) b50.offer(d - need, { required: need, measured: d, where: `${where}, road ${w} m wide`, locate });
        // M55-41 asks the same bands of every building: it has no small-residential exemption.
        m5541.offer(d - bands, { required: bands, measured: d, where: `${where}, road ${w} m wide`, locate });
      }
      const r = RULES.B55.params;
      const need55 = whole.topZ <= r.lowMaxHeightM ? r.lowDistanceM : r.highDistanceM;
      b55.offer(d - need55, { required: need55, measured: d, where, locate });
      if (needs334) m334.offer(d - RULES['M33-4'].params.distanceM, { required: RULES['M33-4'].params.distanceM, measured: d, where, locate });
    }
  }
  const b50Line = worstLine('B50', RULES.B50.label, b50, '>=', 'No volumes.');
  if (b50Exempt.size > 0) {
    const exemptNote = `Exempt (small residential): under the bylaw a residential building of at most ${b50p.exemptMaxFloors} floors, ${b50p.exemptMaxHeightM} m and ${b50p.exemptMaxAreaM2.toLocaleString('en-US')} m² is not held to this setback. MR 55 has no such exemption; we apply the stricter where both bind, so the national road setback line still holds this building to the same distance.`;
    if (b50.case === null) {
      b50Line.label = `${RULES.B50.label}: exempt (small residential)`;
      b50Line.result = 'INFO';
      b50Line.pass = passOf('INFO');
      b50Line.note = exemptNote;
    } else {
      b50Line.note += ` ${exemptNote}`;
    }
  }
  lines.push(b50Line);
  const m5541Line = worstLine('M55-41', RULES['M55-41'].label, m5541, '>=', 'No volumes.');
  if (b50Exempt.size > 0) {
    m5541Line.status = 'UNVERIFIED';
    m5541Line.note += ' The bylaw exempts a small residential building here, the national rule does not, and the stricter applies. UNVERIFIED: the bylaw exemption may override the national rule; not settled.';
  }
  lines.push(m5541Line);
  lines.push(worstLine('M55-50', RULES['M55-50'].label, m5550, '>=', 'The plot has no side or rear edge.'));
  lines.push(worstLine('B54', RULES.B54.label, b54, '>=', 'The plot has no side or rear edge.'));
  lines.push(worstLine('B55', RULES.B55.label, b55, '>=', 'No volumes.'));
  lines.push(worstLine('M33-4', RULES['M33-4'].label, m334, '>=', `No building reaches ${m331.highRiseFromM} m and the project is not extra-large.`));

  // B49: height against twice the distance to the far side of each road. The distance is to the
  // road edge itself (the segment), never to the line through it, so it is never negative.
  const b49 = new Worst();
  const slope = RULES.B49.params.heightPerDistance;
  for (const s of solids) {
    const probes = [...sampleRingEdges(s.ring, EDGE_SAMPLE_STEP_M), ...sampleRingInterior(s.ring, INTERIOR_SAMPLES_PER_SIDE)];
    for (const e of roadEdges) {
      for (const q of probes) {
        const allowed = slope * (pointSegmentDistance(q, e.a, e.b) + e.rowWidthM!);
        b49.offer(allowed - s.topZ, { required: allowed, measured: s.topZ, where: `${s.name} against the road on edge ${edgeName(e.index)} (right of way ${e.rowWidthM} m)`, locate: () => ({ kind: 'point', lonLat: lonLat([q]), z: s.topZ, volumeIndex: [s.index], edgeIndex: e.index }) });
      }
    }
  }
  lines.push(worstLine('B49', RULES.B49.label, b49, '<=', 'No volumes.'));

  // B51 corner cut-off.
  const corner = cornerIntrusion(plot, solids);
  lines.push(makeLine('B51', RULES.B51.label, { required: 0, measured: corner.depth, unit: 'm', comparison: '<=', applicable: corner.corners > 0, note: corner.corners === 0 ? 'No corner between two roads 3 to 8 m wide.' : corner.depth > LENGTH_TOL_M ? `Deepest intrusion past the cut line: ${corner.where}.` : '' }));

  // Gaps between separate buildings.
  const m333 = new Worst();
  const m5548 = new Worst();
  for (let i = 0; i < buildings.length; i++) {
    for (let j = i + 1; j < buildings.length; j++) {
      const [a, b] = [buildings[i]!, buildings[j]!];
      let gap = Infinity;
      let nearest: [Solid, Solid] = [a[0]!, b[0]!];
      for (const s of a) {
        for (const t of b) {
          const d = ringRingDistance(s.ring, t.ring);
          if (d < gap) {
            gap = d;
            nearest = [s, t];
          }
        }
      }
      const [s, t] = nearest;
      const locate = (): CheckWhere => ({ kind: 'gap', lonLat: lonLat(closestPair(s.ring, ringSegments(t.ring))), z: Math.max(s.baseZ, t.baseZ), volumeIndex: [s.index, t.index] });
      const where = `the buildings of ${a[0]!.name} and ${b[0]!.name}`;
      const [ha, hb] = [topOf(a), topOf(b)];
      if (extraLarge || ha >= m331.highRiseFromM || hb >= m331.highRiseFromM) {
        const need = RULES['M33-3'].params.roadWidthM;
        m333.offer(gap - need, { required: need, measured: gap, where, locate });
      } else {
        const p = RULES['M55-48'].params;
        const lows = (ha <= p.lowMaxHeightM ? 1 : 0) + (hb <= p.lowMaxHeightM ? 1 : 0);
        const need = lows === 2 ? p.bothLowM : lows === 1 ? p.lowFacingMidM : p.bothMidM;
        m5548.offer(gap - need, { required: need, measured: gap, where, locate });
      }
    }
  }
  lines.push(worstLine('M33-3', 'Gap between separate buildings, wide enough for the fire road', m333, '>=', 'No pair of separate buildings with a high-rise or extra-large one.'));
  // M33-3 binds every high-rise, a single tower included. The road is not modelled; only the gap between buildings is.
  if (special) lines.push(notCheckedLine('M33-3', `${RULES['M33-3'].params.roadWidthM} m fire road all round the building: not checked`, `A high-rise or extra-large building needs an uncovered road with a carriageway at least ${RULES['M33-3'].params.roadWidthM} m wide all round it, for fire engines. The road is not modelled. The ${RULES['M33-4'].params.distanceM} m kept from the plot boundary leaves room for it.`, RULES['M33-3'].params.roadWidthM, 'm'));
  lines.push(worstLine('M55-48', RULES['M55-48'].label, m5548, '>=', 'No pair of separate buildings under 23 m.'));

  // Floor area.
  const far = gfaM2 / plot.areaM2;
  lines.push(makeLine('P1', `${RULES.P1.label}: ${zone.label}`, { required: zone.far, measured: far, unit: 'ratio', comparison: '<=', note: `${gfaM2.toFixed(1)} m² of floor area on ${plot.areaM2.toFixed(1)} m² of land. Every roofed floor counts, parking floors included, and no exemption is taken (an assumption, not yet confirmed).` }));
  lines.push(makeLine('M33-5', RULES['M33-5'].label, { required: RULES['M33-5'].params.maxFar, measured: far, unit: 'ratio', comparison: '<=', applicable: special, note: special ? '' : 'Not a high-rise or extra-large building.' }));

  // Open space under all three denominators (RULES C1).
  const groundCoverageM2 = unionArea(solids.map((s) => s.ring));
  const openSpaceM2 = plot.areaM2 - groundCoverageM2;
  const landPercent = residential ? RULES['B52(1)/(2)'].params.residentialPercent : RULES['B52(1)/(2)'].params.otherPercent;
  const land336 = residential ? RULES['M33-6'].params.residentialPercent : RULES['M33-6'].params.otherPercent;
  const floorPercent = residential ? RULES['M55-33'].params.residentialPercent : RULES['M55-33'].params.otherPercent;
  const openRows: { ruleId: RuleId; required: number; applicable: boolean; note: string }[] = [
    { ruleId: 'P2', required: (zone.osrPercent / 100) * gfaM2, applicable: true, note: `${zone.osrPercent}% of total floor area, ${zone.label}.` },
    { ruleId: 'B52(1)/(2)', required: (landPercent / 100) * plot.areaM2, applicable: true, note: `${landPercent}% of the land area.` },
    { ruleId: 'M33-6', required: (land336 / 100) * plot.areaM2, applicable: special, note: special ? `${land336}% of the plot area.` : 'Not a high-rise or extra-large building.' },
    { ruleId: 'M55-33', required: (floorPercent / 100) * largestFloorM2, applicable: true, note: `${floorPercent}% of the largest floor, ${largestFloorM2.toFixed(1)} m².` },
  ];
  const bindingOpen = openRows.filter((r) => r.applicable).reduce((max, r) => (r.required > max.required ? r : max));
  const isBindingOpen = (r: (typeof openRows)[number]) => r.applicable && r.required >= bindingOpen.required - AREA_TOL_M2;
  for (const row of openRows) {
    lines.push(makeLine(row.ruleId, RULES[row.ruleId].label, { required: row.required, measured: openSpaceM2, unit: 'm²', comparison: '>=', applicable: row.applicable, note: `${row.note}${isBindingOpen(row) ? ' This is the largest of the open-space requirements.' : ''}` }));
  }

  lines.push(notCheckedLine('P2b', RULES.P2b.label, `Not checked: planting is not modelled. ${RULES.P2b.params.permeableShare * 100}% of the ${bindingOpen.required.toFixed(1)} m² of required open space must be permeable planted ground.`, RULES.P2b.params.permeableShare * bindingOpen.required, 'm²'));

  // M33-2 access.
  const m332 = RULES['M33-2'].params;
  const needRow = gfaM2 > m332.largeProjectAboveM2 ? m332.largeProjectRoadM : m332.minRoadM;
  const widestRow = roadEdges.reduce((m, e) => Math.max(m, e.rowWidthM!), 0);
  lines.push(makeLine('M33-2', `Right of way of the access road (project ${gfaM2 > m332.largeProjectAboveM2 ? 'over' : 'up to'} ${m332.largeProjectAboveM2.toLocaleString('en-US')} m²)`, { required: needRow, measured: widestRow, unit: 'm', comparison: '>=', applicable: special, note: special ? '' : 'Not a high-rise or extra-large building.' }));
  lines.push(makeLine('M33-2', `Plot side on a road with right of way of at least ${needRow} m`, { required: m332.minFrontageM, measured: longestFrontage(plot, needRow), unit: 'm', comparison: '>=', applicable: special, note: special ? '' : 'Not a high-rise or extra-large building.' }));
  if (special) {
    lines.push(notCheckedLine('M33-2', 'Access road continues to another public road: not checked', `The road must run on at ${needRow} m or more until it joins another public road at least ${needRow} m wide. This tool has no road network.`, needRow, 'm'));
    lines.push(notCheckedLine('M33-2', `${m332.vacantStripM} m vacant strip from the road to the building: not checked`, `A strip at least ${m332.vacantStripM} m wide must stay vacant from the road to the building. The site layout is not modelled.`, m332.vacantStripM, 'm'));
  }

  // B52(6)+B53, arithmetic only. A building passes on B53 (frontage over 1/8 of its perimeter,
  // within 20 m of the road) or on B52(6) (front space wide enough, along 1/6 of its perimeter).
  const f = RULES['B52(6)+B53'].params;
  const frontApplies = floors > f.appliesAboveFloors || heightM > f.appliesAboveHeightM;
  const front = new Worst();
  for (const b of buildings) {
    const ground = b.filter((s) => s.baseZ <= LENGTH_TOL_M).sort((p, q) => q.areaM2 - p.areaM2)[0];
    if (!ground || roadEdges.length === 0) continue;
    const road = roadEdges.reduce((near, e) => (distance(ground, e) < distance(ground, near) ? e : near));
    const frontDistance = distance(ground, road);
    const along = ground.ring.map((q) => ((q[0] - road.a[0]) * (road.b[0] - road.a[0]) + (q[1] - road.a[1]) * (road.b[1] - road.a[1])) / road.lengthM);
    const frontage = Math.max(...along) - Math.min(...along);
    const perimeter = ringPerimeter(ground.ring);
    const frontSpace = b.some((s) => s.topStorey > f.tallAboveFloors) ? f.frontSpaceOver3FloorsM : f.frontSpaceM;
    const onB53 = frontDistance <= f.maxFrontDistanceB53M + LENGTH_TOL_M;
    const need = onB53 ? perimeter * f.perimeterFractionB53 : perimeter * f.perimeterFractionB52;
    const slack = onB53 || frontDistance >= frontSpace - LENGTH_TOL_M ? frontage - need : -Infinity;
    front.offer(slack, { required: need, measured: frontage, where: `${ground.name}, ${frontDistance.toFixed(1)} m from the road on edge ${edgeName(road.index)}, perimeter ${perimeter.toFixed(1)} m, tested on ${onB53 ? 'the one-eighth of perimeter rule' : 'the one-sixth of perimeter rule'}` });
  }
  const frontLine = worstLine('B52(6)+B53', RULES['B52(6)+B53'].label, front, '>=', 'No ground-level volume.');
  if (!frontApplies) {
    frontLine.result = 'N/A';
    frontLine.pass = passOf('N/A');
    frontLine.note = `Applies over ${f.appliesAboveFloors} floors or ${f.appliesAboveHeightM} m.`;
  } else {
    frontLine.note += ' Frontage is the width of the ground footprint along the road. The 6 m internal road the bylaw asks for is not modelled.';
  }
  lines.push(frontLine);

  // P4 permitted use.
  const p4 = RULES.P4.params;
  const band: P4Band =
    input.buildingType === 'condo' ? 'condo'
    : input.buildingType === 'hotel' ? (input.hotelRooms !== undefined && input.hotelRooms <= p4.hotelRoomBand ? 'hotel-small' : 'hotel-large')
    : input.buildingType === 'commercial' ? (gfaM2 <= p4.sizeBandM2 ? 'commercial-small' : 'commercial-large')
    : gfaM2 > p4.sizeBandM2 ? 'office-large' : 'office-small';
  const cell = P4_TABLE[input.zone]?.[band];
  // The law sizes office and commercial by operating area. The checker has the floor area above ground only.
  const sizeBasis = input.buildingType === 'office' || input.buildingType === 'commercial'
    ? ` The size band (${gfaM2 > p4.sizeBandM2 ? 'over' : 'up to'} ${p4.sizeBandM2.toLocaleString('en-US')} m²) is taken on the floor area above ground. The law says operating area, which also counts space used below ground and outdoors.`
    : '';
  const station = input.nearStation ?? false;
  if (cell === undefined) {
    lines.push(makeLine('P4', RULES.P4.label, { required: null, measured: null, unit: '', comparison: 'none', forceResult: 'INFO', note: `UNVERIFIED: no sourced use-table row for ${input.buildingType} of this size in ${zone.label} yet. Treated as allowed.${sizeBasis}` }));
  } else if (cell === 'allowed' || cell === 'not-allowed') {
    lines.push(makeLine('P4', RULES.P4.label, { required: null, measured: null, unit: '', comparison: 'none', forceResult: cell === 'allowed' ? 'PASS' : 'FAIL', note: `${cell === 'allowed' ? `Allowed in ${zone.label} with no condition.` : `Not allowed in ${zone.label}.`}${sizeBasis}` }));
  } else {
    const need = cell === 1 ? p4.cond1RowM : cell === 2 ? p4.cond2RowM : p4.cond3RowM;
    lines.push(makeLine('P4', `${RULES.P4.label}: condition ${cell}`, { required: need, measured: widestRow, unit: 'm', comparison: '>=', forceResult: station ? 'PASS' : undefined, note: `Road right of way at least ${need} m, or within ${p4.stationRadiusM} m of a mass-transit station (${station ? 'set: within' : 'not set'}).${sizeBasis}` }));
    // P7 spells the road condition out. The station alternative replaces all of it.
    if (!station) {
      const p7 = RULES.P7.params;
      const needFrontage = cell === 1 ? p7.cond1FrontageM : cell === 2 ? p7.cond2FrontageM : p7.cond3FrontageM;
      const within = cell === 1 ? p7.cond1WithinM : cell === 2 ? p7.cond2WithinM : p7.cond3WithinM;
      lines.push(makeLine('P7', `Plot side on a road with right of way of at least ${need} m`, { required: needFrontage, measured: longestFrontage(plot, need), unit: 'm', comparison: '>=' }));
      lines.push(notCheckedLine('P7', 'Connecting roads: not checked', 'The road must run on to join other public roads of the widths the clause sets. This tool has no road network.'));
      lines.push(notCheckedLine('P7', `Plot within ${within} m of road: not checked`, 'Distance of the plot from the edge of that road is not measured.', within, 'm'));
    }
  }
  lines.push(special
    ? notCheckedLine('M33-8', RULES['M33-8'].label, 'Not modelled: a bay for a fire engine and one for an ambulance, and a clear area on the roof.')
    : makeLine('M33-8', RULES['M33-8'].label, { required: null, measured: null, unit: '', comparison: 'none', forceResult: 'N/A', note: 'Not a high-rise or extra-large building.' }));

  const failedRuleIds = [...new Set(lines.filter((l) => l.result === 'FAIL').map((l) => l.ruleId))];
  return {
    status: 'checked',
    lines,
    summary: {
      pass: failedRuleIds.length === 0,
      failedRuleIds,
      heightM,
      floors,
      gfaM2,
      far,
      highRise,
      extraLarge,
      buildingCount: buildings.length,
      groundCoverageM2,
      openSpaceM2,
      requiredOpenSpaceM2: bindingOpen.required,
      openSpaceBindingRuleIds: openRows.filter(isBindingOpen).map((r) => r.ruleId),
    },
  };
}
