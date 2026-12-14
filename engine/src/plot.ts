// Plot parsing and validation (PLAN.md §7). Shared by the envelope and the checker: it reads the
// input and decides nothing about any rule.
import { createFrame, type Frame } from './project';
import { edgeName, type LonLat, type PlotError, type PlotWarning, type RoadEdge, type Vec2 } from './types';

/** Points closer than this are the same point. It matches the corner-on-edge tolerance, so a very short edge is merged away and not read as a corner on its neighbour. */
const SAME_POINT_M = 0.05;
const ZERO_AREA_M2 = 1e-3;
/**
 * The engine measures in UTM zone 47N, centred on 99°E. Within this window, which holds all of
 * Thailand, lengths are within about 0.4% of true. Outside it the projection is not a usable ruler.
 */
const FRAME_LON = [93, 105] as const;
const FRAME_LAT = [0, 30] as const;
/** A corner closer than this to an edge it does not belong to is on that edge. An engine tolerance, not law. */
const CORNER_ON_EDGE_M = 0.05;
/** PLAN.md §7: warn under this area. */
export const TINY_PLOT_M2 = 200;
/** Warn when the plot's narrowest overall width is under this. */
export const SLIVER_WIDTH_M = 6;

/**
 * The narrowest strip that holds the whole plot: the smallest extent of its corners across any
 * direction. That direction always runs along a line through two corners, so every pair is tried.
 */
function narrowestWidth(ring: readonly Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 1; j < ring.length; j++) {
      const length = dist(ring[i]!, ring[j]!);
      if (length < SAME_POINT_M) continue;
      let lo = 0;
      let hi = 0;
      for (const p of ring) {
        const across = cross(ring[i]!, ring[j]!, p) / length;
        lo = Math.min(lo, across);
        hi = Math.max(hi, across);
      }
      best = Math.min(best, hi - lo);
    }
  }
  return best;
}

export interface PlotEdge {
  /** Index in the input ring, the one RoadEdge.edgeIndex refers to. */
  index: number;
  a: Vec2;
  b: Vec2;
  lengthM: number;
  kind: 'road' | 'side';
  rowWidthM: number | null;
}

/** A valid plot in local metres, counter-clockwise, so the inside is on the left of every edge. */
export interface Plot {
  frame: Frame;
  ring: Vec2[];
  edges: PlotEdge[];
  /** The area as drawn. Every area budget uses it. Equal to `outlineAreaM2` unless the outline was simplified. */
  areaM2: number;
  /** The area of `ring`, the outline the envelope is cut from. */
  outlineAreaM2: number;
  perimeterM: number;
}

export type ParsedPlot =
  | { ok: true; plot: Plot; warnings: PlotWarning[] }
  | { ok: false; errors: PlotError[] };

export function signedArea(ring: readonly Vec2[]): number {
  let twice = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return twice / 2;
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Where segments ab and cd meet, or null. Collinear overlaps report the start of the overlap. */
function segmentCrossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    const t = d1 / (d1 - d2);
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  }
  const within = (p: Vec2, q: Vec2, r: Vec2) =>
    Math.min(p[0], q[0]) - 1e-9 <= r[0] && r[0] <= Math.max(p[0], q[0]) + 1e-9 &&
    Math.min(p[1], q[1]) - 1e-9 <= r[1] && r[1] <= Math.max(p[1], q[1]) + 1e-9;
  if (d1 === 0 && within(c, d, a)) return a;
  if (d2 === 0 && within(c, d, b)) return b;
  if (d3 === 0 && within(a, b, c)) return c;
  if (d4 === 0 && within(a, b, d)) return d;
  return null;
}

function pointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const lengthSq = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / lengthSq));
  return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
}

function findSelfIntersection(ring: readonly Vec2[]): Vec2 | null {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    const next = ring[(i + 2) % n]!;
    // Neighbouring edges share b. They overlap only when the ring doubles back on itself.
    const turn = cross(a, b, next);
    const forward = (b[0] - a[0]) * (next[0] - b[0]) + (b[1] - a[1]) * (next[1] - b[1]);
    if (Math.abs(turn) < 1e-9 && forward < 0) return b;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const hit = segmentCrossing(a, b, ring[j]!, ring[(j + 1) % n]!);
      if (hit) return hit;
    }
  }
  return null;
}

/** ASSUMPTION, not law: an outline with more corners than this is simplified, with a warning, so the engine stays responsive. */
export const MAX_PLOT_VERTICES = 32;
const SIMPLIFY_START_M = 0.02;

/**
 * Douglas-Peucker on a closed ring: drops corners that lie within `tolerance` of the line between
 * the corners kept either side. `fixed` corners are always kept. Returns the indices kept, in order.
 */
function simplifyRing(ring: readonly Vec2[], fixed: ReadonlySet<number>, tolerance: number): number[] {
  const n = ring.length;
  const keep = new Uint8Array(n);
  let far = 0;
  for (let i = 1; i < n; i++) if (dist(ring[i]!, ring[0]!) > dist(ring[far]!, ring[0]!)) far = i;
  keep[0] = 1;
  keep[far] = 1;
  for (const i of fixed) keep[i] = 1;
  const anchors: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) anchors.push(i);
  const stack: [number, number][] = anchors.map((from, k) => [from, k + 1 < anchors.length ? anchors[k + 1]! : anchors[0]! + n]);
  while (stack.length > 0) {
    const [from, to] = stack.pop()!;
    const a = ring[from % n]!;
    const b = ring[to % n]!;
    const length = dist(a, b);
    let worst = -1;
    let reach = tolerance;
    for (let i = from + 1; i < to; i++) {
      const p = ring[i % n]!;
      const d = length < SAME_POINT_M ? dist(p, a) : Math.abs(cross(a, b, p)) / length;
      if (d > reach) {
        reach = d;
        worst = i;
      }
    }
    if (worst < 0) continue;
    keep[worst % n] = 1;
    stack.push([from, worst], [worst, to]);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i);
  return out;
}

export function parsePlot(input: readonly LonLat[], roadInput: readonly RoadEdge[]): ParsedPlot {
  const roads = Array.isArray(roadInput) ? roadInput : [];
  const errors: PlotError[] = [];
  const warnings: PlotWarning[] = [];

  if (!Array.isArray(input) || input.some((p) => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) {
    return { ok: false, errors: [{ code: 'bad-coordinate', message: 'Every plot point must be a finite [longitude, latitude] pair.' }] };
  }
  if (input.some((p) => p[0] < FRAME_LON[0] || p[0] > FRAME_LON[1] || p[1] < FRAME_LAT[0] || p[1] > FRAME_LAT[1])) {
    return { ok: false, errors: [{ code: 'bad-coordinate', message: `The plot must lie between ${FRAME_LON[0]}°E and ${FRAME_LON[1]}°E and between ${FRAME_LAT[0]}°N and ${FRAME_LAT[1]}°N. This tool measures in the map projection for Bangkok and is not accurate elsewhere.` }] };
  }
  const closed = input.length > 1 && input[0]![0] === input[input.length - 1]![0] && input[0]![1] === input[input.length - 1]![1];
  const open = closed ? input.slice(0, -1) : input.slice();
  if (open.length < 3) {
    return { ok: false, errors: [{ code: 'too-few-points', message: 'A plot needs at least 3 distinct points.' }] };
  }

  const frame = createFrame(open[0]!);
  const local = open.map((p) => frame.toLocal(p));

  // Drop repeated points. A kept vertex remembers the last input index merged into it, because
  // that is the input edge that leaves it.
  const kept: { p: Vec2; inputIndex: number }[] = [];
  local.forEach((p, i) => {
    const last = kept[kept.length - 1];
    if (last && dist(last.p, p) < SAME_POINT_M) last.inputIndex = i;
    else kept.push({ p, inputIndex: i });
  });
  while (kept.length > 1 && dist(kept[kept.length - 1]!.p, kept[0]!.p) < SAME_POINT_M) kept.pop();
  if (kept.length < 3) {
    return { ok: false, errors: [{ code: 'too-few-points', message: 'A plot needs at least 3 distinct points.' }] };
  }

  const ringIn = kept.map((k) => k.p);
  const area = signedArea(ringIn);
  const zeroArea: ParsedPlot = { ok: false, errors: [{ code: 'zero-area', message: 'The plot has no area: its points lie on one line.' }] };
  // Points on one line double back on themselves, which would otherwise read as a crossing.
  const far = ringIn.reduce((best, p) => (dist(p, ringIn[0]!) > dist(best, ringIn[0]!) ? p : best));
  if (ringIn.every((p) => Math.abs(cross(ringIn[0]!, far, p)) / dist(far, ringIn[0]!) < SAME_POINT_M)) return zeroArea;
  const roadByInputEdge = new Map<number, number>();
  for (const road of roads) {
    if (typeof road !== 'object' || road === null) {
      errors.push({ code: 'bad-road', message: 'A road must give a plot edge index and a width in metres.', edgeIndex: -1 });
    } else if (!Number.isInteger(road.edgeIndex) || road.edgeIndex < 0 || road.edgeIndex >= open.length) {
      errors.push({ code: 'bad-road', message: `Road edge index ${road.edgeIndex} is not an edge of the plot.`, edgeIndex: road.edgeIndex });
    } else if (!Number.isFinite(road.rowWidthM) || road.rowWidthM <= 0) {
      errors.push({ code: 'bad-road', message: `Road width on edge ${edgeName(road.edgeIndex)} must be a positive number of metres.`, edgeIndex: road.edgeIndex });
    } else {
      roadByInputEdge.set(road.edgeIndex, road.rowWidthM);
    }
  }
  let outline = kept;
  if (kept.length > MAX_PLOT_VERTICES) {
    // The two ends of a road edge stay, so the edge keeps its index and its road.
    const fixed = new Set<number>();
    kept.forEach((k, i) => {
      if (roadByInputEdge.has(k.inputIndex)) fixed.add(i).add((i + 1) % kept.length);
    });
    let tolerance = SIMPLIFY_START_M;
    let indices = simplifyRing(ringIn, fixed, tolerance);
    const few = (ix: number[]) => ix.length <= MAX_PLOT_VERTICES || ix.length <= fixed.size + 2;
    while (!few(indices)) {
      tolerance *= 2;
      indices = simplifyRing(ringIn, fixed, tolerance);
    }
    // The doubling overshoots, so close in on the smallest tolerance that gets under the limit.
    let tooSmall = tolerance / 2;
    for (let i = 0; i < 8 && tolerance > SIMPLIFY_START_M; i++) {
      const mid = (tooSmall + tolerance) / 2;
      const tried = simplifyRing(ringIn, fixed, mid);
      if (few(tried)) {
        tolerance = mid;
        indices = tried;
      } else {
        tooSmall = mid;
      }
    }
    outline = indices.map((i) => kept[i]!);
    const simple = outline.map((k) => k.p);
    warnings.push({ code: 'simplified-outline', message: `The outline has ${kept.length} corners. It was simplified to ${outline.length}, moving the boundary by at most ${tolerance.toFixed(2)} m. The buildable shape is cut from the simplified outline (${Math.abs(signedArea(simple)).toFixed(1)} m²). The plot area and every floor-area and open-space budget use the outline as drawn (${Math.abs(area).toFixed(1)} m²).` });
  }
  // A corner on another edge makes a spike of no width or an edge that runs back along another:
  // the outline no longer bounds one area, and a road frontage would be counted twice.
  const corners = outline.map((k) => k.p);
  for (let i = 0; i < corners.length; i++) {
    for (let j = 0; j < corners.length; j++) {
      // Edge j runs from corner j to corner j + 1; a corner's own two edges are skipped.
      if (j === i || (j + 1) % corners.length === i) continue;
      if (pointToSegment(corners[i]!, corners[j]!, corners[(j + 1) % corners.length]!) < CORNER_ON_EDGE_M) {
        return { ok: false, errors: [{ code: 'self-intersection', message: 'A corner sits on another edge; move it off the edge.', at: frame.toLonLat(corners[i]!) }] };
      }
    }
  }
  // A crossing is looked for in the outline the engine will use. Simplifying first keeps a very
  // detailed outline fast: the search compares every pair of edges.
  const crossing = findSelfIntersection(outline.map((k) => k.p));
  if (crossing) {
    return {
      ok: false,
      errors: [{ code: 'self-intersection', message: 'The plot outline crosses itself.', at: frame.toLonLat(crossing) }],
    };
  }
  if (errors.length > 0) return { ok: false, errors };

  const outlineArea = signedArea(outline.map((k) => k.p));
  if (Math.abs(outlineArea) < ZERO_AREA_M2) return zeroArea;

  let edges: PlotEdge[] = outline.map((k, i) => {
    const b = outline[(i + 1) % outline.length]!.p;
    const width = roadByInputEdge.get(k.inputIndex);
    roadByInputEdge.delete(k.inputIndex);
    return { index: k.inputIndex, a: k.p, b, lengthM: dist(k.p, b), kind: width === undefined ? 'side' : 'road', rowWidthM: width ?? null };
  });
  for (const lost of roadByInputEdge.keys()) {
    warnings.push({ code: 'road-on-degenerate-edge', message: `Edge ${edgeName(lost)} has no length, so its road setting was ignored.` });
  }
  if (outlineArea < 0) edges = edges.reverse().map((e) => ({ ...e, a: e.b, b: e.a }));

  // Simplifying is for the shape only (ruling). The plot area and every budget keep the drawn area.
  const areaM2 = Math.abs(area);
  const perimeterM = edges.reduce((sum, e) => sum + e.lengthM, 0);
  if (areaM2 < TINY_PLOT_M2) {
    warnings.push({ code: 'tiny-plot', message: `The plot is ${areaM2.toFixed(0)} m², under ${TINY_PLOT_M2} m². Results are indicative only.` });
  }
  // Compared as shown, to 0.1 m, so a plot drawn 6.0 m wide is not caught by the projection's last millimetre.
  const widthM = Math.round(narrowestWidth(edges.map((e) => e.a)) * 10) / 10;
  if (widthM < SLIVER_WIDTH_M) {
    warnings.push({ code: 'sliver-plot', message: `The plot is very thin: about ${widthM.toFixed(1)} m across at its narrowest.` });
  }
  return { ok: true, plot: { frame, ring: edges.map((e) => e.a), edges, areaM2, outlineAreaM2: Math.abs(outlineArea), perimeterM }, warnings };
}
