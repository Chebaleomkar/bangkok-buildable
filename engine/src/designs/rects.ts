// Rectangle placement for the concept designs. Everything here works in a frame aligned to one
// plot edge: u runs along the edge and v runs into the plot. In the main road's frame "further
// from the road" is "larger v". A rectangle is accepted only if every grid cell it covers lies wholly
// inside the allowed region, which holds on concave plots where a corners-only test does not.
import type { Plot, PlotEdge } from '../plot';
import type { Vec2 } from '../types';

export interface Rect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export const rectWidth = (r: Rect) => r.u1 - r.u0;
export const rectDepth = (r: Rect) => r.v1 - r.v0;
export const rectArea = (r: Rect) => rectWidth(r) * rectDepth(r);

/** Area shared by two rectangles, zero when they only touch. */
export function overlapArea(a: Rect, b: Rect): number {
  return Math.max(0, Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0)) * Math.max(0, Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0));
}

/** A leftover strip thinner than this is dropped: it is rounding residue or too thin to build. */
const MIN_PIECE_M = 0.5;

/** The parts of `a` outside `b`, as up to four rectangles that touch but do not overlap. */
export function subtractRect(a: Rect, b: Rect): Rect[] {
  if (overlapArea(a, b) <= 0) return [a];
  const vLo = Math.max(a.v0, b.v0);
  const vHi = Math.min(a.v1, b.v1);
  return [
    { u0: a.u0, u1: a.u1, v0: a.v0, v1: vLo },
    { u0: a.u0, u1: a.u1, v0: vHi, v1: a.v1 },
    { u0: a.u0, u1: Math.max(a.u0, b.u0), v0: vLo, v1: vHi },
    { u0: Math.min(a.u1, b.u1), u1: a.u1, v0: vLo, v1: vHi },
  ].filter((r) => rectWidth(r) >= MIN_PIECE_M && rectDepth(r) >= MIN_PIECE_M);
}

export interface RoadFrame {
  /** The plot edge the frame is aligned to. */
  edge: PlotEdge;
  /** True for the frame of the main road, where v is the distance from the road line. */
  alongMainRoad: boolean;
  toUV(p: Vec2): Vec2;
  toXY(p: Vec2): Vec2;
}

function edgeFrame(edge: PlotEdge, alongMainRoad: boolean): RoadFrame {
  const ux = (edge.b[0] - edge.a[0]) / edge.lengthM;
  const uy = (edge.b[1] - edge.a[1]) / edge.lengthM;
  const [ox, oy] = edge.a;
  return {
    edge,
    alongMainRoad,
    // The plot is counter-clockwise, so the left normal (−uy, ux) points into it.
    toUV: ([x, y]) => [(x - ox) * ux + (y - oy) * uy, -(x - ox) * uy + (y - oy) * ux],
    toXY: ([u, v]) => [ox + u * ux - v * uy, oy + u * uy + v * ux],
  };
}

/** The main road is the widest one, and the longest edge among equals. */
export function roadFrame(plot: Plot): RoadFrame | null {
  const road = plot.edges
    .filter((e) => e.kind === 'road')
    .sort((p, q) => q.rowWidthM! - p.rowWidthM! || q.lengthM - p.lengthM)[0];
  return road ? edgeFrame(road, true) : null;
}

/** Two frames closer than this in direction, a quarter turn apart included, hold the same rectangles. */
const SAME_DIRECTION_DEG = 8;
const MAX_FRAMES = 3;

/**
 * The frames a typology is tried in: the main road's first, then the plot's longest edges that run
 * in another direction. A plot whose long sides are skew to its road holds far larger rectangles
 * along those sides than along the road.
 */
export function placementFrames(plot: Plot): RoadFrame[] {
  const main = roadFrame(plot);
  if (!main) return [];
  const direction = (e: PlotEdge) => ((Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180) / Math.PI + 360) % 90;
  const apart = (p: number, q: number) => Math.min(Math.abs(p - q), 90 - Math.abs(p - q));
  const frames = [main];
  for (const edge of [...plot.edges].sort((p, q) => q.lengthM - p.lengthM)) {
    if (frames.length === MAX_FRAMES) break;
    if (frames.every((f) => apart(direction(f.edge), direction(edge)) > SAME_DIRECTION_DEG)) frames.push(edgeFrame(edge, false));
  }
  return frames;
}

export const rectRing = (r: Rect): Vec2[] => [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]];

/** A region as rings in the road frame, holes included. */
export interface Shape {
  rings: Vec2[][];
  bounds: Rect;
}

export function toShape(rings: readonly (readonly Vec2[])[], frame: RoadFrame): Shape | null {
  const uv = rings.map((ring) => ring.map(frame.toUV));
  const all = uv.flat();
  if (all.length < 3) return null;
  const bounds = {
    u0: Math.min(...all.map((p) => p[0])),
    u1: Math.max(...all.map((p) => p[0])),
    v0: Math.min(...all.map((p) => p[1])),
    v1: Math.max(...all.map((p) => p[1])),
  };
  return rectWidth(bounds) > 0 && rectDepth(bounds) > 0 ? { rings: uv, bounds } : null;
}

/** Cells never get smaller than this, and a side of the bounding box never gets more cells than the cap. */
const MIN_CELL_M = 0.5;
const MAX_CELLS_PER_SIDE = 40;
/** A cell is tested slightly shrunk, so a region edge that runs along a grid line does not block it. */
const SHRINK_M = 1e-6;

interface Grid {
  bounds: Rect;
  nu: number;
  nv: number;
  du: number;
  dv: number;
  /** 1 where the whole cell lies inside the shape. Row-major, v outer. */
  inside: Uint8Array;
}

/** True when segment ab has a point inside the closed rectangle. */
function segmentMeetsRect(a: Vec2, b: Vec2, u0: number, v0: number, u1: number, v1: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-d[0], a[0] - u0) && clip(d[0], u1 - a[0]) && clip(-d[1], a[1] - v0) && clip(d[1], v1 - a[1]);
}

/**
 * The grid spans the shape's bounding box exactly, so on a region whose sides run along the road
 * frame the cells line up with its edges and nothing is lost. A cell is inside when its centre is
 * inside (even-odd, by scanline) and no region edge enters it.
 */
function buildGrid(shape: Shape): Grid {
  const { bounds } = shape;
  const cells = (length: number) => Math.max(1, Math.min(MAX_CELLS_PER_SIDE, Math.floor(length / MIN_CELL_M)));
  const nu = cells(rectWidth(bounds));
  const nv = cells(rectDepth(bounds));
  const du = rectWidth(bounds) / nu;
  const dv = rectDepth(bounds) / nv;
  const inside = new Uint8Array(nu * nv);

  for (let j = 0; j < nv; j++) {
    const v = bounds.v0 + (j + 0.5) * dv;
    const crossings: number[] = [];
    for (const ring of shape.rings) {
      for (let k = 0; k < ring.length; k++) {
        const a = ring[k]!;
        const b = ring[(k + 1) % ring.length]!;
        if (a[1] > v !== b[1] > v) crossings.push(a[0] + ((v - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    crossings.sort((p, q) => p - q);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const from = Math.max(0, Math.ceil((crossings[k]! - bounds.u0) / du - 0.5));
      const to = Math.min(nu - 1, Math.floor((crossings[k + 1]! - bounds.u0) / du - 0.5));
      for (let i = from; i <= to; i++) inside[j * nu + i] = 1;
    }
  }

  for (const ring of shape.rings) {
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!;
      const b = ring[(k + 1) % ring.length]!;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - bounds.u0) / du) - 1);
      const i1 = Math.min(nu - 1, Math.floor((Math.max(a[0], b[0]) - bounds.u0) / du) + 1);
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - bounds.v0) / dv) - 1);
      const j1 = Math.min(nv - 1, Math.floor((Math.max(a[1], b[1]) - bounds.v0) / dv) + 1);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (inside[j * nu + i] === 0) continue;
          const u0 = bounds.u0 + i * du + SHRINK_M;
          const v0 = bounds.v0 + j * dv + SHRINK_M;
          if (segmentMeetsRect(a, b, u0, v0, u0 + du - 2 * SHRINK_M, v0 + dv - 2 * SHRINK_M)) inside[j * nu + i] = 0;
        }
      }
    }
  }
  return { bounds, nu, nv, du, dv, inside };
}

/**
 * Every rectangle of whole cells that cannot grow sideways or toward the road. Any rectangle that
 * fits the grid lies inside one of them, so a caller that wants "the best rectangle such that …"
 * scores sub-rectangles of these.
 */
function maximalRects(grid: Grid): Rect[] {
  const { bounds, nu, nv, du, dv, inside } = grid;
  const heights = new Int32Array(nu + 1);
  const out: Rect[] = [];
  const stack: number[] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) heights[i] = inside[j * nu + i] ? heights[i]! + 1 : 0;
    stack.length = 0;
    for (let i = 0; i <= nu; i++) {
      while (stack.length > 0 && heights[stack[stack.length - 1]!]! > heights[i]!) {
        const h = heights[stack.pop()!]!;
        const left = stack.length > 0 ? stack[stack.length - 1]! + 1 : 0;
        // Skip a rectangle that the next row up would extend: it comes back taller from that row.
        let grows = j + 1 < nv;
        for (let k = left; grows && k < i; k++) grows = inside[(j + 1) * nu + k] === 1;
        if (!grows) out.push({ u0: bounds.u0 + left * du, u1: bounds.u0 + i * du, v0: bounds.v0 + (j + 1 - h) * dv, v1: bounds.v0 + (j + 1) * dv });
      }
      stack.push(i);
    }
  }
  return out;
}

const cache = new WeakMap<Shape, Rect[]>();

/** The maximal rectangles of a shape. Cached per shape, because several designs ask about the same storey. */
export function rectsInside(shape: Shape | null): Rect[] {
  if (!shape) return [];
  let rects = cache.get(shape);
  if (!rects) {
    rects = maximalRects(buildGrid(shape));
    cache.set(shape, rects);
  }
  return rects;
}

/**
 * The best candidate over all maximal rectangles. `fit` turns a maximal rectangle into the
 * rectangle the caller would place in it, or null if it is no use; the highest score wins.
 */
export function bestRect<T>(shape: Shape | null, fit: (maximal: Rect) => { value: T; score: number } | null): T | null {
  let best: { value: T; score: number } | null = null;
  for (const rect of rectsInside(shape)) {
    const candidate = fit(rect);
    if (candidate && (best === null || candidate.score > best.score)) best = candidate;
  }
  return best?.value ?? null;
}
