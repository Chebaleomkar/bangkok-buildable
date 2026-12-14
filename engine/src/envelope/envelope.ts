// The buildable envelope as a stack of storey slabs: slab k is the allowed footprint at the top
// of storey k. Exact at storey resolution (PLAN.md §5).
import type { Plot } from '../plot';
import { RULES } from '../rules';
import type { Assumptions, RuleId, Vec2 } from '../types';
import { b49LineDistance, b51Triangles, edgeDemands, heightClass, type BuildingClass, type EdgeDemand, type HeightClass } from './distances';
import { createFootprintCutter, type FootprintCutter, type Region } from './footprint';

export interface LocalSlab {
  storey: number;
  baseZ: number;
  topZ: number;
  heightClass: HeightClass;
  region: Region;
  /** What governs each edge of this storey. For road edges the B49 line distance is included when it is the larger. */
  demands: EdgeDemand[];
}

/**
 * Why a stack ended. 'high-rise-threshold': the next storey would make a 'low' building a high-rise.
 * 'height-band': a taller building falls in the next height band of M55-50, B54 or B55, keeps a
 * larger distance on every storey, and holds less floor area.
 */
export type StoppedBy = 'no-usable-floor' | 'max-storeys' | 'high-rise-threshold' | 'height-band';

export interface LocalEnvelope {
  slabs: LocalSlab[];
  stoppedBy: StoppedBy;
}

/** A floor exactly as wide as the minimum still counts as usable. */
const FIT_SLACK_M = 1e-3;

const storeyTop = (index: number, a: Assumptions) => a.groundFloorHeightM + (index - 1) * a.typicalFloorHeightM;

/** A run of total storey counts over which the building-wide rules ask the same distance of every edge. */
interface HeightBand {
  fromStoreys: number;
  toStoreys: number;
  demands: EdgeDemand[];
  /** Why a building of this band cannot be taller. */
  ceiling: StoppedBy;
}

function heightBands(plot: Plot, enabled: ReadonlySet<RuleId>, a: Assumptions, buildingClass: BuildingClass, maxStoreys: number): HeightBand[] {
  const bands: HeightBand[] = [];
  let key = '';
  for (let floors = 1; floors <= maxStoreys; floors++) {
    const topZ = storeyTop(floors, a);
    if (buildingClass === 'low' && enabled.has('M33-4') && topZ >= RULES['M33-1'].params.highRiseFromM) {
      if (bands.length > 0) bands[bands.length - 1]!.ceiling = 'high-rise-threshold';
      return bands;
    }
    const demands = edgeDemands(plot, { buildingClass, topZ, floors }, enabled);
    const demandKey = demands.map((d) => d.distanceM).join('|');
    const last = bands[bands.length - 1];
    if (last && demandKey === key) {
      last.toStoreys = floors;
    } else {
      if (last) last.ceiling = 'height-band';
      bands.push({ fromStoreys: floors, toStoreys: floors, demands, ceiling: 'max-storeys' });
      key = demandKey;
    }
  }
  return bands;
}

/** The storeys of one height band, from the ground up to the band's ceiling or the last usable floor. */
function stack(cutter: FootprintCutter, plot: Plot, enabled: ReadonlySet<RuleId>, a: Assumptions, band: HeightBand): LocalEnvelope {
  const roadEdges = enabled.has('B49') ? plot.edges.filter((e) => e.kind === 'road') : [];
  const halfWidth = Math.max(0, a.minUsableWidthM / 2 - FIT_SLACK_M);
  const distances = band.demands.map((d) => d.distanceM);
  const coreDistances = distances.map((d) => d + halfWidth);
  const slabs: LocalSlab[] = [];

  for (let index = 1; index <= band.toStoreys; index++) {
    const topZ = storeyTop(index, a);
    const lines = roadEdges.map((edge) => ({ edge, inside: b49LineDistance(edge, topZ)! }));
    const region = cutter.cutHalfPlanes(cutter.setback(distances), lines);
    if (region.areaM2 < a.minUsableAreaM2) return { slabs, stoppedBy: 'no-usable-floor' };
    // A circle of the minimum width fits exactly when the same cut, pushed in by its radius, leaves something.
    const core = cutter.cutHalfPlanes(cutter.setback(coreDistances), lines.map((l) => ({ edge: l.edge, inside: l.inside + halfWidth })));
    if (core.areaM2 <= 0) return { slabs, stoppedBy: 'no-usable-floor' };

    const demands = band.demands.map((d) => ({ ...d, ruleIds: [...d.ruleIds] }));
    for (const line of lines) {
      const demand = demands.find((d) => d.edgeIndex === line.edge.index)!;
      if (line.inside > demand.distanceM + 1e-9) {
        demand.distanceM = line.inside;
        demand.ruleIds = ['B49'];
      } else if (line.inside > 0 && Math.abs(line.inside - demand.distanceM) <= 1e-9) {
        demand.ruleIds.push('B49');
      }
    }
    slabs.push({ storey: index, baseZ: index === 1 ? 0 : storeyTop(index - 1, a), topZ, heightClass: heightClass(topZ), region, demands });
  }
  return { slabs, stoppedBy: band.ceiling };
}

/**
 * The envelope of one class of building. The building-wide rules split the class into height
 * bands, each with its own stack. A band counts only if its stack reaches the band's lowest
 * building. The band that holds the most floor area is the envelope; between equals, the lower one.
 */
export function computeSlabs(plot: Plot, enabled: ReadonlySet<RuleId>, a: Assumptions, buildingClass: BuildingClass, maxStoreys = a.maxStoreys): LocalEnvelope {
  const cutter = createFootprintCutter(plot, enabled.has('B51') ? b51Triangles(plot) : []);
  let best: LocalEnvelope = { slabs: [], stoppedBy: 'no-usable-floor' };
  for (const band of heightBands(plot, enabled, a, buildingClass, maxStoreys)) {
    const envelope = stack(cutter, plot, enabled, a, band);
    if (envelope.slabs.length >= band.fromStoreys && totalArea(envelope.slabs) > totalArea(best.slabs)) best = envelope;
  }
  return best;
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
