// What each geometric rule demands of one plot edge for one building. The envelope takes the largest
// demand per edge. Numbers come from the rule table only.
import type { Plot, PlotEdge } from '../plot';
import { RULES } from '../rules';
import type { RuleId, Vec2 } from '../types';

/**
 * Some rules read the whole building, not the storey, so an envelope is computed for one building:
 * - M33-4 keeps every storey of a 'wide' building 6 m from every edge. 'wide' is a high-rise or
 *   extra-large building (M33-1); 'low' is under 23 m and under 10,000 m².
 * - M55-50, B54 and B55 take their height band from the building's total height (ruling, 14 Dec).
 */
export type BuildingClass = 'low' | 'wide';

export interface Building {
  buildingClass: BuildingClass;
  /** Height of the whole building, to the top of its highest storey. */
  topZ: number;
  floors: number;
}

export type HeightClass = 'up-to-9m' | '9-to-23m' | '23m-and-over';

export function heightClass(topZ: number): HeightClass {
  if (topZ >= RULES['M33-1'].params.highRiseFromM) return '23m-and-over';
  return topZ > RULES['M55-50'].params.lowMaxHeightM ? '9-to-23m' : 'up-to-9m';
}

type EdgeDistanceRule = (edge: PlotEdge, building: Building) => number | null;

/**
 * Minimum distance from an edge, treated as a segment, to any part of the building. Null where the
 * rule does not apply to that edge or building. Every storey of the building keeps the same distance.
 */
export const EDGE_DISTANCE_RULES: Partial<Record<RuleId, EdgeDistanceRule>> = {
  // B50 and M55-41 ask the same distances. M55-41 has no small-residential exemption and the
  // stricter rule wins (ruling, 14 Dec), so the envelope never applies B50's exemption.
  B50: (edge) => {
    if (edge.rowWidthM === null) return null;
    const p = RULES.B50.params;
    const w = edge.rowWidthM;
    // Under 10 m the distance runs from the road centre line; the plot line is taken as the road boundary.
    if (w < p.narrowRoadBelowM) return p.narrowFromCentreM - w / 2;
    if (w <= p.midRoadUpToM) return w * p.midRoadFraction;
    return p.wideFromBoundaryM;
  },
  'M55-50': (edge, building) => {
    if (edge.kind !== 'side') return null;
    const p = RULES['M55-50'].params;
    return building.topZ <= p.lowMaxHeightM ? p.lowDistanceM : p.midDistanceM;
  },
  B54: (edge, building) => {
    if (edge.kind !== 'side') return null;
    const p = RULES.B54.params;
    return building.floors <= p.lowMaxFloors && building.topZ <= p.lowMaxHeightM ? p.lowDistanceM : p.highDistanceM;
  },
  B55: (_edge, building) => {
    const p = RULES.B55.params;
    return building.topZ <= p.lowMaxHeightM ? p.lowDistanceM : p.highDistanceM;
  },
  'M33-4': (_edge, building) => (building.buildingClass === 'wide' ? RULES['M33-4'].params.distanceM : null),
};

export interface EdgeDemand {
  edgeIndex: number;
  /** Largest segment distance any enabled rule asks for. */
  distanceM: number;
  /** The rules that ask for it. */
  ruleIds: RuleId[];
}

export function edgeDemands(plot: Plot, building: Building, enabled: ReadonlySet<RuleId>): EdgeDemand[] {
  return plot.edges.map((edge) => {
    let distanceM = 0;
    let ruleIds: RuleId[] = [];
    for (const [id, rule] of Object.entries(EDGE_DISTANCE_RULES) as [RuleId, EdgeDistanceRule][]) {
      if (!enabled.has(id)) continue;
      const d = rule(edge, building);
      if (d === null || d <= 0) continue;
      if (d > distanceM + 1e-9) {
        distanceM = d;
        ruleIds = [id];
      } else if (Math.abs(d - distanceM) <= 1e-9) {
        ruleIds.push(id);
      }
    }
    return { edgeIndex: edge.index, distanceM, ruleIds };
  });
}

/**
 * B49 for one road edge: a storey with top z must keep this far from the road edge.
 * Height ≤ 2 × (distance to the far side of the road) and the far side is one road width out.
 * The distance is measured to the edge itself, as for every other setback, so the forbidden
 * zone is the round-capped buffer of the edge and never reaches behind it on a concave plot.
 */
export function b49Distance(edge: PlotEdge, topZ: number): number | null {
  if (edge.rowWidthM === null) return null;
  return Math.max(0, topZ / RULES.B49.params.heightPerDistance - edge.rowWidthM);
}

/**
 * B51 cut-off triangles: one per corner where two road edges 3 to 8 m wide meet at under 135°.
 * The cut is 4 m long and makes equal angles with both roads.
 */
export function b51Triangles(plot: Plot): Vec2[][] {
  const p = RULES.B51.params;
  const inRange = (e: PlotEdge) => e.rowWidthM !== null && e.rowWidthM >= p.minRoadM && e.rowWidthM <= p.maxRoadM;
  const triangles: Vec2[][] = [];
  plot.edges.forEach((incoming, i) => {
    const outgoing = plot.edges[(i + 1) % plot.edges.length]!;
    if (!inRange(incoming) || !inRange(outgoing)) return;
    const corner = incoming.b;
    const u: Vec2 = [(incoming.a[0] - corner[0]) / incoming.lengthM, (incoming.a[1] - corner[1]) / incoming.lengthM];
    const v: Vec2 = [(outgoing.b[0] - corner[0]) / outgoing.lengthM, (outgoing.b[1] - corner[1]) / outgoing.lengthM];
    const turn = u[0] * v[1] - u[1] * v[0];
    // Counter-clockwise ring: a convex corner has the outgoing edge to the right of the reversed incoming edge.
    if (turn >= 0) return;
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    if (angle >= (p.maxCornerAngleDeg * Math.PI) / 180) return;
    const leg = p.cutLengthM / 2 / Math.sin(angle / 2);
    triangles.push([corner, [corner[0] + v[0] * leg, corner[1] + v[1] * leg], [corner[0] + u[0] * leg, corner[1] + u[1] * leg]]);
  });
  return triangles;
}
