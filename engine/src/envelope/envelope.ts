// The buildable envelope as a stack of storey slabs: slab k is the allowed footprint at the top
// of storey k. Exact at storey resolution (PLAN.md §5).
import type { Plot } from '../plot';
import { RULES } from '../rules';
import type { Assumptions, RuleId, Vec2 } from '../types';
import { b49LineDistance, b51Triangles, edgeDemands, heightClass, type BuildingClass, type EdgeDemand, type HeightClass, type Storey } from './distances';
import { createFootprintCutter, type Region } from './footprint';

export interface LocalSlab {
  storey: number;
  baseZ: number;
  topZ: number;
  heightClass: HeightClass;
  region: Region;
  /** What governs each edge of this storey. For road edges the B49 line distance is included when it is the larger. */
  demands: EdgeDemand[];
}

export interface LocalEnvelope {
  slabs: LocalSlab[];
  /** Why the stack ended. The last two: the next storey would take the building out of its class. */
  stoppedBy: 'no-usable-floor' | 'max-storeys' | 'high-rise-threshold' | 'small-building-limit';
}

/** A floor exactly as wide as the minimum still counts as usable. */
const FIT_SLACK_M = 1e-3;

export function storeyAt(index: number, a: Assumptions, buildingClass: BuildingClass): Storey {
  const baseZ = index === 1 ? 0 : a.groundFloorHeightM + (index - 2) * a.typicalFloorHeightM;
  return { index, baseZ, topZ: a.groundFloorHeightM + (index - 1) * a.typicalFloorHeightM, buildingClass };
}

/** The envelope of one class of building. A class other than 'wide' ends the stack where the next storey would leave the class. */
export function computeSlabs(plot: Plot, enabled: ReadonlySet<RuleId>, a: Assumptions, buildingClass: BuildingClass, maxStoreys = a.maxStoreys): LocalEnvelope {
  const cutter = createFootprintCutter(plot, enabled.has('B51') ? b51Triangles(plot) : []);
  const roadEdges = plot.edges.filter((e) => e.kind === 'road');
  const halfWidth = Math.max(0, a.minUsableWidthM / 2 - FIT_SLACK_M);
  const slabs: LocalSlab[] = [];

  for (let index = 1; index <= maxStoreys; index++) {
    const storey = storeyAt(index, a, buildingClass);
    if (buildingClass === 'small-residential' && (index > RULES.B50.params.exemptMaxFloors || storey.topZ > RULES.B50.params.exemptMaxHeightM)) return { slabs, stoppedBy: 'small-building-limit' };
    if (buildingClass !== 'wide' && enabled.has('M33-4') && storey.topZ >= RULES['M33-1'].params.highRiseFromM) return { slabs, stoppedBy: 'high-rise-threshold' };
    const demands = edgeDemands(plot, storey, enabled);
    const lines = enabled.has('B49') ? roadEdges.map((edge) => ({ edge, inside: b49LineDistance(edge, storey.topZ)! })) : [];

    const region = cutter.cutHalfPlanes(cutter.setback(demands.map((d) => d.distanceM)), lines);
    if (region.areaM2 < a.minUsableAreaM2) return { slabs, stoppedBy: 'no-usable-floor' };
    // A circle of the minimum width fits exactly when the same cut, pushed in by its radius, leaves something.
    const core = cutter.cutHalfPlanes(
      cutter.setback(demands.map((d) => d.distanceM + halfWidth)),
      lines.map((l) => ({ edge: l.edge, inside: l.inside + halfWidth })),
    );
    if (core.areaM2 <= 0) return { slabs, stoppedBy: 'no-usable-floor' };

    for (const line of lines) {
      const demand = demands.find((d) => d.edgeIndex === line.edge.index)!;
      if (line.inside > demand.distanceM + 1e-9) {
        demand.distanceM = line.inside;
        demand.ruleIds = ['B49'];
      } else if (line.inside > 0 && Math.abs(line.inside - demand.distanceM) <= 1e-9) {
        demand.ruleIds.push('B49');
      }
    }
    slabs.push({ storey: index, baseZ: storey.baseZ, topZ: storey.topZ, heightClass: heightClass(storey.topZ), region, demands });
  }
  return { slabs, stoppedBy: 'max-storeys' };
}

export const totalArea = (slabs: readonly LocalSlab[]) => slabs.reduce((sum, s) => sum + s.region.areaM2, 0);
export const totalVolume = (slabs: readonly LocalSlab[]) => slabs.reduce((sum, s) => sum + s.region.areaM2 * (s.topZ - s.baseZ), 0);

/** Split a region's rings into polygons: each outer ring with the holes that sit inside it. */
export function toPolygons(region: Region): Vec2[][][] {
  const signed = (r: readonly Vec2[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const outers = region.rings.filter((r) => signed(r) > 0).map((r) => [r]);
  for (const hole of region.rings.filter((r) => signed(r) < 0)) {
    const [x, y] = hole[0]!;
    const owner = outers.find(([outer]) => {
      let inside = false;
      for (let i = 0, j = outer!.length - 1; i < outer!.length; j = i++) {
        const a = outer![i]!;
        const b = outer![j]!;
        if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
      }
      return inside;
    });
    owner?.push(hole);
  }
  return outers;
}
