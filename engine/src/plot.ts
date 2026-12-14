// Plot parsing and validation (PLAN.md §7). Shared by the envelope and the checker: it reads the
// input and decides nothing about any rule.
import { createFrame, type Frame } from './project';
import type { LonLat, PlotError, PlotWarning, RoadEdge, Vec2 } from './types';

/** Points closer than this are the same point. */
const SAME_POINT_M = 1e-3;
const ZERO_AREA_M2 = 1e-3;
/** PLAN.md §7: warn under this area. */
export const TINY_PLOT_M2 = 200;
/** Warn when the mean width (2 × area ÷ perimeter) is under this. */
export const SLIVER_MEAN_WIDTH_M = 6;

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
  areaM2: number;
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

export function parsePlot(input: readonly LonLat[], roads: readonly RoadEdge[]): ParsedPlot {
  const errors: PlotError[] = [];
  const warnings: PlotWarning[] = [];

  if (!Array.isArray(input) || input.some((p) => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) {
    return { ok: false, errors: [{ code: 'bad-coordinate', message: 'Every plot point must be a finite [longitude, latitude] pair.' }] };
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
  const crossing = findSelfIntersection(ringIn);
  if (crossing) {
    return {
      ok: false,
      errors: [{ code: 'self-intersection', message: 'The plot outline crosses itself.', at: frame.toLonLat(crossing) }],
    };
  }

  if (Math.abs(area) < ZERO_AREA_M2) return zeroArea;

  const roadByInputEdge = new Map<number, number>();
  for (const road of roads) {
    if (!Number.isInteger(road.edgeIndex) || road.edgeIndex < 0 || road.edgeIndex >= open.length) {
      errors.push({ code: 'bad-road', message: `Road edge index ${road.edgeIndex} is not an edge of the plot.`, edgeIndex: road.edgeIndex });
    } else if (!Number.isFinite(road.rowWidthM) || road.rowWidthM <= 0) {
      errors.push({ code: 'bad-road', message: `Road width on edge ${road.edgeIndex} must be a positive number of metres.`, edgeIndex: road.edgeIndex });
    } else {
      roadByInputEdge.set(road.edgeIndex, road.rowWidthM);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  let edges: PlotEdge[] = kept.map((k, i) => {
    const b = kept[(i + 1) % kept.length]!.p;
    const width = roadByInputEdge.get(k.inputIndex);
    roadByInputEdge.delete(k.inputIndex);
    return { index: k.inputIndex, a: k.p, b, lengthM: dist(k.p, b), kind: width === undefined ? 'side' : 'road', rowWidthM: width ?? null };
  });
  for (const lost of roadByInputEdge.keys()) {
    warnings.push({ code: 'road-on-degenerate-edge', message: `Edge ${lost} has no length, so its road setting was ignored.` });
  }
  if (area < 0) edges = edges.reverse().map((e) => ({ ...e, a: e.b, b: e.a }));

  const areaM2 = Math.abs(area);
  const perimeterM = edges.reduce((sum, e) => sum + e.lengthM, 0);
  if (areaM2 < TINY_PLOT_M2) {
    warnings.push({ code: 'tiny-plot', message: `The plot is ${areaM2.toFixed(0)} m², under ${TINY_PLOT_M2} m². Results are indicative only.` });
  }
  if ((2 * areaM2) / perimeterM < SLIVER_MEAN_WIDTH_M) {
    warnings.push({ code: 'sliver-plot', message: `The plot is very thin: about ${((2 * areaM2) / perimeterM).toFixed(1)} m wide on average.` });
  }
  return { ok: true, plot: { frame, ring: edges.map((e) => e.a), edges, areaM2, perimeterM }, warnings };
}
