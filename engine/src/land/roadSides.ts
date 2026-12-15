// Which plot edges face a mapped road (brief 19, decision 5). A width comes only from a sourced figure;
// the tool never guesses one.
import { createFrame } from '../project';
import type { LonLat, Vec2 } from '../types';
import type { LandRoad } from './openLand';

export interface SourcedRoad { rowM: number; citation: string; url: string }

/** Road widths with a citation (RULES.md §4). Site data, not regulation; the user can always override. */
export const SOURCED_ROADS: readonly { name: RegExp; row: SourcedRoad }[] = [
  {
    name: /^(Sukhumvit Road|ถนนสุขุมวิท)$/i,
    row: {
      rowM: 31,
      citation: 'BMA road report 2023',
      url: 'https://webportal.bangkok.go.th/public/user_files_editor/354/%E0%B8%B7study/67/3.%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%81%E0%B8%B2%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%9E%E0%B8%96%E0%B8%99%E0%B8%99%E0%B9%83%E0%B8%99%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3%20.pdf',
    },
  },
];

export const sourcedRoad = (name: string | null): SourcedRoad | null => (name && SOURCED_ROADS.find((r) => r.name.test(name))?.row) || null;

export interface RoadSide {
  /** Edge i runs from corner i to corner i + 1. */
  edgeIndex: number;
  roadName: string | null;
  /** Only a sourced width; null means the user has to give it. */
  widthM: number | null;
  source: { citation: string; url: string } | null;
  /** From the edge's midpoint to the road centreline. */
  distanceM: number;
}

/**
 * A road this far from an edge's midpoint can be its frontage. The demo plot's edges sit 14 to 15 m from
 * the centrelines, behind service lanes.
 */
const MAX_DISTANCE_M = 20;
const MAX_ANGLE_DEG = 20;
const MIN_EDGE_M = 1;

/**
 * The edges whose outward side faces a road running roughly alongside them, each with the nearest such
 * road. Pass drivable roads only: a footpath or a service lane is not a frontage.
 */
export function roadSidesFor(ring: readonly LonLat[], roads: readonly LandRoad[]): RoadSide[] {
  if (ring.length < 3) return [];
  const frame = createFrame(ring[0]!);
  const local = ring.map(frame.toLocal);
  let twice = 0;
  for (let i = 0; i < local.length; i++) {
    const a = local[i]!;
    const b = local[(i + 1) % local.length]!;
    twice += a[0] * b[1] - b[0] * a[1];
  }
  // Counter-clockwise rings have the outside on the right of each edge.
  const outSign = twice > 0 ? 1 : -1;
  const paths = roads.map((r) => r.path.map(frame.toLocal));
  const cosMax = Math.cos((MAX_ANGLE_DEG * Math.PI) / 180);

  const sides: RoadSide[] = [];
  for (let i = 0; i < local.length; i++) {
    const a = local[i]!;
    const b = local[(i + 1) % local.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < MIN_EDGE_M) continue;
    const u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const out: Vec2 = [outSign * u[1], -outSign * u[0]];
    const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let best: { road: number; d: number } | null = null;
    paths.forEach((pts, road) => {
      for (let k = 0; k + 1 < pts.length; k++) {
        const p = pts[k]!;
        const q = pts[k + 1]!;
        const sl = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (sl < MIN_EDGE_M) continue;
        const v: Vec2 = [(q[0] - p[0]) / sl, (q[1] - p[1]) / sl];
        if (Math.abs(u[0] * v[0] + u[1] * v[1]) < cosMax) continue;
        const t = Math.max(0, Math.min(sl, (m[0] - p[0]) * v[0] + (m[1] - p[1]) * v[1]));
        const near: Vec2 = [p[0] + v[0] * t - m[0], p[1] + v[1] * t - m[1]];
        const d = Math.hypot(near[0], near[1]);
        if (d > MAX_DISTANCE_M || near[0] * out[0] + near[1] * out[1] <= 0) continue;
        if (!best || d < best.d) best = { road, d };
      }
    });
    if (!best) continue;
    const { road, d } = best as { road: number; d: number };
    const name = roads[road]!.name;
    const row = sourcedRoad(name);
    sides.push({ edgeIndex: i, roadName: name, widthM: row?.rowM ?? null, source: row ? { citation: row.citation, url: row.url } : null, distanceM: Math.round(d * 10) / 10 });
  }
  return sides;
}
