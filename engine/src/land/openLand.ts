// Open land: the city blocks between the mapped roads, minus the mapped buildings. There is no free
// parcel map for Bangkok, so this is where a plot may go (brief 19, decision 4).
import {
  booleanOpWithPolyTree, ClipType, difference, EndType, FillRule, inflatePaths, intersect, JoinType, pointInPolygon,
  PointInPolygonResult, PolyTree64, simplifyPaths, type Path64, type Paths64, type PolyPath64,
} from 'clipper2-ts';
import { parsePlot } from '../plot';
import { createFrame, type Frame } from '../project';
import type { LonLat, Vec2 } from '../types';
import { sourcedRoad } from './roadSides';

export interface LandBuilding { readonly ring: readonly LonLat[] }
export interface LandRoad { readonly path: readonly LonLat[]; readonly name: string | null }
/**
 * The mapped site around the plot. Pass the same object while it is unchanged: the index is cached per
 * object. `openLand` is computeOpenLand's result for these buildings and roads, baked or made in a
 * worker; without it the first lookup computes it, which takes about half a second.
 */
export interface LandContext {
  readonly buildings: readonly LandBuilding[];
  readonly roads: readonly LandRoad[];
  readonly openLand?: readonly (readonly LonLat[])[];
}
export interface Bbox { west: number; south: number; east: number; north: number }

export type OpenLandCheck =
  | { ok: true }
  | { ok: false; reason: 'corner-in-building' | 'edge-crosses-building' | 'building-inside' | 'crosses-road'; at: LonLat };

/** Pieces smaller than this are slivers, not plots. */
export const MIN_OPEN_LAND_M2 = 200;
/** Parts of open land narrower than this are strips along a road or a wall, not plots. */
export const MIN_OPEN_LAND_WIDTH_M = 8;
const MIN_WIDTH_M = MIN_OPEN_LAND_WIDTH_M;
/** Clearance kept from every mapped building. */
const BUILDING_BUFFER_M = 1;
/**
 * Half the width cut out along a road centreline that has no sourced width. Only for drawing the blocks:
 * it is never a road width the rules use.
 */
const ROAD_HALF_WIDTH_M = 4;
/** Clipper works on integers: 1 unit = 1 cm. */
const SCALE = 100;
/** Width of the cut that opens a hole (a building inside a block) so every piece is a single ring. */
const SLIT_M = 0.2;
const SIMPLIFY_M = 0.3;
/** A piece this close to the edge of the mapped buildings is cut off by it. */
const EDGE_M = 1;
const CELL_M = 50;
/** A corner or edge this close to a building's wall touches it rather than entering it. */
const TOUCH_M = 0.05;
/** Overlap below this is rounding along a shared outline. */
const MIN_OVERLAP_M2 = 0.5;

type Box = { minX: number; minY: number; maxX: number; maxY: number };
type Piece = { path: Path64; box: Box };
type Grid = Map<string, number[]>;
type Index = {
  frame: Frame;
  buildings: Piece[];
  buildingGrid: Grid;
  land: (Piece & { ring: LonLat[] })[];
  landGrid: Grid;
  /** Each road centreline segment, for refusing an outline that a road runs through. */
  roads: { a: Vec2; b: Vec2; box: Box }[];
  roadGrid: Grid;
};

const toPath = (pts: readonly Vec2[]): Path64 => pts.map(([x, y]) => ({ x: Math.round(x * SCALE), y: Math.round(y * SCALE) }));
const boxOf = (path: Path64): Box => {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const { x, y } of path) {
    box.minX = Math.min(box.minX, x / SCALE);
    box.minY = Math.min(box.minY, y / SCALE);
    box.maxX = Math.max(box.maxX, x / SCALE);
    box.maxY = Math.max(box.maxY, y / SCALE);
  }
  return box;
};
const areaM2 = (path: Path64) => {
  let twice = 0;
  for (let i = 0; i < path.length; i++) {
    const a = path[i]!;
    const b = path[(i + 1) % path.length]!;
    twice += a.x * b.y - b.x * a.y;
  }
  return twice / 2 / SCALE / SCALE;
};

function cells(box: Box): string[] {
  const out: string[] = [];
  for (let i = Math.floor(box.minX / CELL_M); i <= Math.floor(box.maxX / CELL_M); i++)
    for (let j = Math.floor(box.minY / CELL_M); j <= Math.floor(box.maxY / CELL_M); j++) out.push(`${i},${j}`);
  return out;
}
function gridOf(pieces: readonly { box: Box }[]): Grid {
  const grid: Grid = new Map();
  pieces.forEach((p, n) => {
    for (const c of cells(p.box)) (grid.get(c) ?? grid.set(c, []).get(c)!).push(n);
  });
  return grid;
}
function near(grid: Grid, box: Box): Set<number> {
  const out = new Set<number>();
  for (const c of cells(box)) for (const n of grid.get(c) ?? []) out.add(n);
  return out;
}
const overlaps = (a: Box, b: Box) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;

const indexes = new WeakMap<LandContext, Index>();

function indexFor(ctx: LandContext): Index {
  let index = indexes.get(ctx);
  if (!index) indexes.set(ctx, (index = build(ctx)));
  return index;
}

const frameFor = (ctx: LandContext) => createFrame(ctx.buildings[0]?.ring[0] ?? ctx.roads[0]?.path[0] ?? ([100.56, 13.74] as LonLat));

function build(ctx: LandContext): Index {
  const frame = frameFor(ctx);
  // The checks use each building shrunk by TOUCH_M, so an outline laid along a wall counts as touching it.
  const buildings = inflatePaths(buildingPaths(ctx, frame), -TOUCH_M * SCALE, JoinType.Miter, EndType.Polygon).map((path) => ({ path, box: boxOf(path) }));
  const land = (ctx.openLand ?? computeOpenLand(ctx)).map((ring) => {
    const path = toPath(ring.map(frame.toLocal));
    return { path, box: boxOf(path), ring: ring.slice() };
  });
  const roads = ctx.roads.flatMap((r) => {
    const pts = r.path.map(frame.toLocal);
    return pts.slice(1).map((b, k) => ({ a: pts[k]!, b, box: localBox([pts[k]!, b]) }));
  });
  return { frame, buildings, buildingGrid: gridOf(buildings), land, landGrid: gridOf(land), roads, roadGrid: gridOf(roads) };
}

function buildingPaths(ctx: LandContext, frame: Frame): Path64[] {
  // One winding for all: Clipper grows a positive ring and shrinks a negative one as a hole.
  return ctx.buildings.filter((b) => b.ring.length >= 3).map((b) => {
    const path = toPath(b.ring.map(frame.toLocal));
    return areaM2(path) < 0 ? path.reverse() : path;
  });
}

/**
 * The open land: the blocks between the roads, minus every building grown by 1 m, as single rings
 * (open: no repeated first corner) of at least 200 m² that the engine accepts as a plot. Slow (about
 * half a second for the bundled site), so bake it or run it off the main thread.
 */
export function computeOpenLand(ctx: LandContext): LonLat[][] {
  const frame = frameFor(ctx);
  const buildings = buildingPaths(ctx, frame);
  // Only where buildings are mapped: past their extent the roads go on, but empty-looking land there is
  // just land nobody fetched.
  const all = buildings.map(boxOf);
  if (all.length === 0) return [];
  const ext = { minX: Math.min(...all.map((b) => b.minX)), minY: Math.min(...all.map((b) => b.minY)), maxX: Math.max(...all.map((b) => b.maxX)), maxY: Math.max(...all.map((b) => b.maxY)) };
  const extent = toPath([[ext.minX, ext.minY], [ext.maxX, ext.minY], [ext.maxX, ext.maxY], [ext.minX, ext.maxY]]);

  // Roads grouped by cut width, so each width is one offset call.
  const byHalfWidth = new Map<number, Paths64>();
  for (const road of ctx.roads) {
    if (road.path.length < 2) continue;
    const half = (sourcedRoad(road.name)?.rowM ?? 2 * ROAD_HALF_WIDTH_M) / 2;
    (byHalfWidth.get(half) ?? byHalfWidth.set(half, []).get(half)!).push(toPath(road.path.map(frame.toLocal)));
  }
  const roadCuts = [...byHalfWidth].flatMap(([half, paths]) => inflatePaths(paths, half * SCALE, JoinType.Miter, EndType.Square));
  const blocks = difference([extent], roadCuts, FillRule.NonZero);
  const clearance = inflatePaths(buildings, BUILDING_BUFFER_M * SCALE, JoinType.Miter, EndType.Polygon);
  const open = new PolyTree64();
  booleanOpWithPolyTree(ClipType.Difference, blocks, clearance, open, FillRule.NonZero);

  const land: LonLat[][] = [];
  for (const piece of singleRings(open).flatMap(withoutStrips)) {
    const [path] = simplifyPaths([piece], SIMPLIFY_M * SCALE, true);
    if (!path || path.length < 3 || Math.abs(areaM2(path)) < MIN_OPEN_LAND_M2) continue;
    // Cut off by the edge of the mapped area: the real block goes on past it, unseen.
    const box = boxOf(path);
    if (box.minX <= ext.minX + EDGE_M || box.minY <= ext.minY + EDGE_M || box.maxX >= ext.maxX - EDGE_M || box.maxY >= ext.maxY - EDGE_M) continue;
    const ring = path.map((p) => frame.toLonLat([p.x / SCALE, p.y / SCALE]));
    // A cut can leave a ring that touches itself; the engine would refuse it as a plot.
    if (parsePlot(ring, []).ok) land.push(ring);
  }
  return land;
}

/**
 * The piece without its parts narrower than MIN_WIDTH_M (verges, medians, the land between a road and a
 * wall): shrunk by half that width, grown back, and kept inside the piece. A strip alone vanishes; a
 * wide piece with a thin tail keeps its wide part.
 */
function withoutStrips(piece: Path64): Path64[] {
  const half = (MIN_WIDTH_M / 2) * SCALE;
  const core = inflatePaths([piece], -half, JoinType.Miter, EndType.Polygon);
  if (core.length === 0) return [];
  const opened = inflatePaths(core, half, JoinType.Miter, EndType.Polygon);
  return intersect(opened, [piece], FillRule.NonZero).filter((p) => areaM2(p) > 0);
}

/**
 * The pieces as single rings. A building standing inside a block leaves a hole, and a plot is one ring,
 * so each hole is opened by a thin vertical cut through it to the piece's outer edge.
 */
function singleRings(tree: PolyPath64): Path64[] {
  const out: Path64[] = [];
  const visit = (node: PolyPath64) => {
    for (let i = 0; i < node.count; i++) {
      const outer = node.child(i);
      if (!outer.polygon) continue;
      const holes: Path64[] = [];
      for (let j = 0; j < outer.count; j++) {
        const hole = outer.child(j);
        if (hole.polygon) holes.push(hole.polygon);
        // Open land inside a hole: a yard enclosed by one building.
        visit(hole);
      }
      if (holes.length === 0) {
        out.push(outer.polygon);
        continue;
      }
      const box = boxOf(outer.polygon);
      const slits = holes.map((h) => {
        const hb = boxOf(h);
        const x = (hb.minX + hb.maxX) / 2;
        return toPath([[x - SLIT_M / 2, box.minY - 1], [x + SLIT_M / 2, box.minY - 1], [x + SLIT_M / 2, box.maxY + 1], [x - SLIT_M / 2, box.maxY + 1]]);
      });
      const cut = new PolyTree64();
      booleanOpWithPolyTree(ClipType.Difference, [outer.polygon, ...holes], slits, cut, FillRule.EvenOdd);
      visit(cut);
    }
  };
  visit(tree);
  return out;
}

const localBox = (pts: readonly Vec2[]): Box => ({
  minX: Math.min(...pts.map((p) => p[0])), minY: Math.min(...pts.map((p) => p[1])),
  maxX: Math.max(...pts.map((p) => p[0])), maxY: Math.max(...pts.map((p) => p[1])),
});
const at = ([x, y]: Vec2) => ({ x: Math.round(x * SCALE), y: Math.round(y * SCALE) });

/** The open-land rings (open: no repeated first corner) that touch the box, each at least 200 m². */
export function openLandAreas(bbox: Bbox, ctx: LandContext): LonLat[][] {
  const index = indexFor(ctx);
  const corners = ([[bbox.west, bbox.south], [bbox.east, bbox.south], [bbox.east, bbox.north], [bbox.west, bbox.north]] as LonLat[]).map(index.frame.toLocal);
  const box = localBox(corners);
  return index.land.filter((l) => overlaps(l.box, box)).map((l) => l.ring);
}

/** The open-land ring under a point, or null on a building, a road or a sliver. */
export function openLandAt(point: LonLat, ctx: LandContext): LonLat[] | null {
  const index = indexFor(ctx);
  const p = index.frame.toLocal(point);
  const box = { minX: p[0], minY: p[1], maxX: p[0], maxY: p[1] };
  for (const n of near(index.landGrid, box)) {
    const l = index.land[n]!;
    if (overlaps(l.box, box) && pointInPolygon(at(p), l.path) === PointInPolygonResult.IsInside) return l.ring;
  }
  return null;
}

/**
 * How far along ab (0 to 1) it crosses cd at one interior point, or null. Parallel or collinear segments,
 * such as an edge laid along a building's wall, do not cross.
 */
function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number | null {
  const r = [b[0] - a[0], b[1] - a[1]] as const;
  const s = [d[0] - c[0], d[1] - c[1]] as const;
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) <= 1e-9 * Math.hypot(...r) * Math.hypot(...s)) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  const eps = 1e-7;
  return t > eps && t < 1 - eps && u > eps && u < 1 - eps ? t : null;
}

/**
 * Whether an outline stands only on open land: no corner inside a mapped building, no edge through one,
 * and no building inside it. Touching a building's outline is allowed.
 */
export function isOnOpenLand(ring: readonly LonLat[], ctx: LandContext): OpenLandCheck {
  const index = indexFor(ctx);
  // Rounded as the buildings are, so a corner shared with a building lands on exactly its corner.
  const local = ring.map((p): Vec2 => {
    const [x, y] = index.frame.toLocal(p);
    return [Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE];
  });
  const lonLat = (p: Vec2) => index.frame.toLonLat(p);
  const candidates = [...near(index.buildingGrid, localBox(local))].map((n) => index.buildings[n]!);

  for (let i = 0; i < local.length; i++) {
    const p = local[i]!;
    const box = { minX: p[0], minY: p[1], maxX: p[0], maxY: p[1] };
    if (candidates.some((b) => overlaps(b.box, box) && pointInPolygon(at(p), b.path) === PointInPolygonResult.IsInside)) return { ok: false, reason: 'corner-in-building', at: ring[i]! };
  }
  for (let i = 0; i < local.length; i++) {
    const a = local[i]!;
    const b = local[(i + 1) % local.length]!;
    const edgeBox = localBox([a, b]);
    let first: number | null = null;
    for (const building of candidates) {
      if (!overlaps(building.box, edgeBox)) continue;
      const pts = building.path.map((q): Vec2 => [q.x / SCALE, q.y / SCALE]);
      for (let j = 0; j < pts.length; j++) {
        const t = crossing(a, b, pts[j]!, pts[(j + 1) % pts.length]!);
        if (t !== null && (first === null || t < first)) first = t;
      }
      // Both ends on its outline: the edge can still run straight through it.
      const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (first === null && pointInPolygon(at(mid), building.path) === PointInPolygonResult.IsInside) return { ok: false, reason: 'edge-crosses-building', at: lonLat(mid) };
    }
    // Where the edge first runs into a building.
    if (first !== null) return { ok: false, reason: 'edge-crosses-building', at: lonLat([a[0] + first * (b[0] - a[0]), a[1] + first * (b[1] - a[1])]) };
  }
  // Whatever the corners and edges did, an outline that covers part of a building is not on open land.
  const outline = toPath(local);
  const ringBox = localBox(local);
  for (const building of candidates) {
    if (!overlaps(building.box, ringBox)) continue;
    const shared = intersect([outline], [building.path], FillRule.NonZero);
    if (shared.reduce((sum, p) => sum + Math.abs(areaM2(p)), 0) > MIN_OVERLAP_M2) {
      const q = building.path[0]!;
      return { ok: false, reason: 'building-inside', at: lonLat([q.x / SCALE, q.y / SCALE]) };
    }
  }
  // A mapped road through the outline: a plot cannot span a public road, and its side on the road is no frontage.
  for (const n of near(index.roadGrid, ringBox)) {
    const road = index.roads[n]!;
    if (!overlaps(road.box, ringBox)) continue;
    for (let i = 0; i < local.length; i++) {
      const a = local[i]!;
      const b = local[(i + 1) % local.length]!;
      const t = crossing(a, b, road.a, road.b);
      if (t !== null) return { ok: false, reason: 'crosses-road', at: lonLat([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) };
    }
    for (const end of [road.a, road.b]) if (pointInPolygon(at(end), outline) === PointInPolygonResult.IsInside) return { ok: false, reason: 'crosses-road', at: lonLat(end) };
  }
  return { ok: true };
}
