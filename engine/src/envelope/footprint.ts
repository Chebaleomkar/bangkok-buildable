// Allowed footprint = plot − ∪ forbidden shapes (PLAN.md §5). Each edge gets its own round-capped
// buffer, so the result is exact per edge and safe on concave plots.
import { difference, FillRule, intersect, type Path64, type Paths64 } from 'clipper2-ts';
import type { Plot, PlotEdge } from '../plot';
import { signedArea } from '../plot';
import type { Vec2 } from '../types';

/** Clipper works on integers: 1 unit = 0.1 mm. */
const SCALE = 1e4;
/**
 * Segments per semicircular cap. The arc polygon is circumscribed, so it never undercuts the
 * distance. A cap shapes the footprint along its whole arc only at a reflex corner of the plot,
 * so those get the fine arc: 64 segments leave a 6 m quarter arc 0.006 m² over the true circle.
 */
const CAP_SEGMENTS_REFLEX = 64;
const CAP_SEGMENTS_CONVEX = 16;

const toPath = (ring: readonly Vec2[]): Path64 => ring.map(([x, y]) => ({ x: Math.round(x * SCALE), y: Math.round(y * SCALE) }));
const fromPath = (path: Path64): Vec2[] => path.map((p) => [p.x / SCALE, p.y / SCALE] as const);

/** Every point within `d` of segment ab, with the caps drawn outside the true circle. */
function segmentBuffer(edge: PlotEdge, d: number, segmentsAtA: number, segmentsAtB: number): Vec2[] {
  const { a, b } = edge;
  const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const ring: Vec2[] = [];
  const cap = (centre: Vec2, from: number, segments: number) => {
    const step = Math.PI / segments;
    const capRadius = d / Math.cos(step / 2);
    ring.push([centre[0] + d * Math.cos(from), centre[1] + d * Math.sin(from)]);
    for (let i = 0; i < segments; i++) {
      const t = from + (i + 0.5) * step;
      ring.push([centre[0] + capRadius * Math.cos(t), centre[1] + capRadius * Math.sin(t)]);
    }
    ring.push([centre[0] + d * Math.cos(from + Math.PI), centre[1] + d * Math.sin(from + Math.PI)]);
  };
  cap(b, heading - Math.PI / 2, segmentsAtB);
  cap(a, heading + Math.PI / 2, segmentsAtA);
  return ring;
}

/** Every point less than `inside` metres inside the line through the edge, out to `reach` metres. */
function halfPlane(edge: PlotEdge, inside: number, reach: number): Vec2[] {
  const { a, b } = edge;
  const ux = (b[0] - a[0]) / edge.lengthM;
  const uy = (b[1] - a[1]) / edge.lengthM;
  const nx = -uy;
  const ny = ux;
  const at = (along: number, across: number): Vec2 => [a[0] + ux * along + nx * across, a[1] + uy * along + ny * across];
  return [at(-reach, -reach), at(edge.lengthM + reach, -reach), at(edge.lengthM + reach, inside), at(-reach, inside)];
}

export interface Region {
  /** Outer rings and holes in local metres. Holes are clockwise. */
  rings: Vec2[][];
  areaM2: number;
}

const EMPTY: Region = { rings: [], areaM2: 0 };

function toRegion(paths: Paths64): Region {
  const rings = paths.map(fromPath).filter((r) => r.length >= 3);
  return rings.length === 0 ? EMPTY : { rings, areaM2: rings.reduce((sum, r) => sum + signedArea(r), 0) };
}

/** The part of a region inside a convex polygon. */
export function clipRegion(region: Region, polygon: readonly Vec2[]): Region {
  if (region.rings.length === 0) return region;
  return toRegion(intersect(region.rings.map(toPath), [toPath(polygon)], FillRule.NonZero));
}

export interface FootprintCutter {
  /** Plot minus the buffer of every edge at its distance, minus any fixed shapes. */
  setback(distances: readonly number[]): Region;
  /** Region minus the half-planes of the given edges. */
  cutHalfPlanes(region: Region, cuts: readonly { edge: PlotEdge; inside: number }[]): Region;
}

export function createFootprintCutter(plot: Plot, fixedShapes: readonly Vec2[][]): FootprintCutter {
  const plotPaths: Paths64 = [toPath(plot.ring)];
  const fixed = fixedShapes.map(toPath);
  // Counter-clockwise ring: the plot turns right at a reflex vertex.
  const capSegments = plot.edges.map((edge, i) => {
    const next = plot.edges[(i + 1) % plot.edges.length]!;
    const turn = (edge.b[0] - edge.a[0]) * (next.b[1] - next.a[1]) - (edge.b[1] - edge.a[1]) * (next.b[0] - next.a[0]);
    return turn < 0 ? CAP_SEGMENTS_REFLEX : CAP_SEGMENTS_CONVEX;
  });
  const reach = 4 * plot.ring.reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 1) + 100;
  // The lowest point of the plot above each edge line: a half-plane below it removes nothing.
  const lowestInside = new Map<PlotEdge, number>();
  const cache = new Map<string, Region>();

  return {
    setback(distances) {
      const key = distances.join('|');
      let region = cache.get(key);
      if (!region) {
        const clips = fixed.slice();
        plot.edges.forEach((edge, i) => {
          const d = distances[i]!;
          // capSegments[i] is the vertex at this edge's end, so its start is the previous entry.
          if (d > 0) clips.push(toPath(segmentBuffer(edge, d, capSegments[(i + plot.edges.length - 1) % plot.edges.length]!, capSegments[i]!)));
        });
        region = clips.length === 0 ? { rings: [plot.ring], areaM2: plot.areaM2 } : toRegion(difference(plotPaths, clips, FillRule.NonZero));
        cache.set(key, region);
      }
      return region;
    },
    cutHalfPlanes(region, cuts) {
      const clips: Paths64 = [];
      for (const { edge, inside } of cuts) {
        let lowest = lowestInside.get(edge);
        if (lowest === undefined) {
          const nx = -(edge.b[1] - edge.a[1]) / edge.lengthM;
          const ny = (edge.b[0] - edge.a[0]) / edge.lengthM;
          lowest = Math.min(...plot.ring.map((p) => (p[0] - edge.a[0]) * nx + (p[1] - edge.a[1]) * ny));
          lowestInside.set(edge, lowest);
        }
        if (inside > lowest) clips.push(toPath(halfPlane(edge, inside, reach)));
      }
      if (clips.length === 0 || region.rings.length === 0) return region;
      return toRegion(difference(region.rings.map(toPath), clips, FillRule.NonZero));
    },
  };
}
