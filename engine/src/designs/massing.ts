// The four concept massings. Each is placed inside the envelope of the building class it belongs
// to: a tower or an 8-floor ring is a high-rise, so it goes in the 'wide' envelope (6 m everywhere).
// A storey's slab is the allowed footprint at that storey's top, and slabs only shrink with height,
// so a part that tops out at storey N fits when its footprint lies inside slab N.
import type { BuildingClass } from '../envelope/distances';
import { computeSlabs, toPolygons, type LocalSlab } from '../envelope/envelope';
import { clipRegion, type Region } from '../envelope/footprint';
import { signedArea, type Plot } from '../plot';
import { IS_RESIDENTIAL, RULE_IDS, RULES } from '../rules';
import type { Assumptions, BuildingType, Vec2, Zone } from '../types';
import { bestRect, largestRect, overlapArea, rectArea, rectDepth, rectRing, rectWidth, subtractRect, toShape, type Rect, type RoadFrame, type Shape } from './rects';

/** ASSUMPTIONS that shape the typologies. None is law; the ranges are the brief's. */
export const TYPOLOGY_ASSUMPTIONS = {
  /** Tower floor plate, m². */
  towerPlateMinM2: 600,
  towerPlateMaxM2: 1200,
  /** The plate's long side is at most this many times its short side. */
  towerPlateMaxAspect: 2,
  /** Podium storeys: the first that fits, from the preferred count down. */
  podiumStoreys: 3,
  podiumStoreysMin: 2,
  /** A slab block is this deep at most (two rooms and a corridor), this deep at least, and at least this long. */
  slabDepthMaxM: 22,
  slabDepthMinM: 8,
  slabLengthMinM: 16,
  courtyardStoreysMin: 8,
  courtyardStoreysMax: 12,
  /** Depth of each wing of the courtyard ring, preferred and smallest. */
  wingDepthM: 10,
  wingDepthMinM: 8,
} as const;

export type VolumeRole = 'podium' | 'tower' | 'slab' | 'wing' | 'tier';

/** One extruded part of a massing: a footprint in plot metres over a run of whole storeys. */
export interface Part {
  role: VolumeRole;
  ring: Vec2[];
  areaM2: number;
  fromStorey: number;
  toStorey: number;
}

export interface Massing {
  /** The generator's own claim: the typology was placed inside the envelope at or above its minimum size. */
  fits: boolean;
  /** How it was placed, and what was cut back or would not fit. */
  notes: string[];
  parameters: Record<string, number>;
  parts: Part[];
}

export const massingGfa = (m: Massing) => m.parts.reduce((sum, p) => sum + p.areaM2 * (p.toStorey - p.fromStorey + 1), 0);

interface Level {
  slab: LocalSlab;
  shape: Shape | null;
}

export interface SiteContext {
  plot: Plot;
  frame: RoadFrame;
  assumptions: Assumptions;
  /** Envelope of a high-rise or extra-large building, by storey. */
  wide: Level[];
  /** Envelope of a building under 23 m. Floor area must also stay under the extra-large threshold. */
  low: Level[];
  /** Envelope of a small residential building exempt from B50. Empty for other uses. */
  small: Level[];
  /** Floor area to stay at or under. */
  gfaLimitM2: number;
  /** Largest floor area the low class may hold: just under the extra-large threshold, and no more than the limit. */
  lowGfaLimitM2: number;
  /** Largest floor area of the B50-exempt small residential class. */
  smallGfaLimitM2: number;
  /** Ground coverage that still leaves the open space a project at the floor-area limit needs. */
  maxCoverageM2: number;
  /** Ground coverage that still leaves the open space a project of this floor area needs. */
  coverageCap(gfaM2: number): number;
  /** Open space the rules ask of a project with this floor area and this largest floor. */
  openSpaceRequired(gfaM2: number, largestFloorM2: number): number;
  /** First storey whose top is at or over the high-rise threshold. */
  highRiseStorey: number;
  /** Centre of the nominal form a typology falls back to when it does not fit. */
  anchor: Vec2;
}

/** A project just under a threshold it must not reach. */
const UNDER_THRESHOLD_MARGIN_M2 = 1;

export function siteContext(plot: Plot, frame: RoadFrame, assumptions: Assumptions, zone: Zone, buildingType: BuildingType, maxGfaM2: number, maxGfaExclusive: boolean): SiteContext {
  // Designs are candidates for a permit, so they are placed against every rule, whatever the user switched off to explore the envelope.
  const enabled = new Set(RULE_IDS);
  const levels = (slabs: LocalSlab[]): Level[] => slabs.map((slab) => ({ slab, shape: toShape(slab.region.rings, frame) }));
  const wide = levels(computeSlabs(plot, enabled, assumptions, 'wide').slabs);
  const low = levels(computeSlabs(plot, enabled, assumptions, 'low').slabs);

  const residential = IS_RESIDENTIAL[buildingType];
  const small = residential ? levels(computeSlabs(plot, enabled, assumptions, 'small-residential').slabs) : [];
  const landShare = (residential ? RULES['B52(1)/(2)'].params.residentialPercent : RULES['B52(1)/(2)'].params.otherPercent) / 100;
  const floorShare = (residential ? RULES['M55-33'].params.residentialPercent : RULES['M55-33'].params.otherPercent) / 100;
  const openSpaceRequired = (gfaM2: number, largestFloorM2: number) => Math.max((zone.osrPercent / 100) * gfaM2, landShare * plot.areaM2, floorShare * largestFloorM2);
  // The largest floor is the ground coverage here, so M55-33 caps coverage at plot ÷ (1 + share).
  const coverageCap = (gfaM2: number) => Math.min(plot.areaM2 - openSpaceRequired(gfaM2, 0), plot.areaM2 / (1 + floorShare));
  const gfaLimitM2 = maxGfaExclusive ? maxGfaM2 - UNDER_THRESHOLD_MARGIN_M2 : maxGfaM2;

  let highRiseStorey = 1;
  while (assumptions.groundFloorHeightM + (highRiseStorey - 1) * assumptions.typicalFloorHeightM < RULES['M33-1'].params.highRiseFromM) highRiseStorey++;

  const base = largestRect(wide[0]?.shape ?? null) ?? largestRect(low[0]?.shape ?? null) ?? largestRect(toShape([plot.ring], frame));
  const anchor: Vec2 = base ? [(base.u0 + base.u1) / 2, (base.v0 + base.v1) / 2] : frame.toUV([plot.ring.reduce((s, p) => s + p[0], 0) / plot.ring.length, plot.ring.reduce((s, p) => s + p[1], 0) / plot.ring.length]);

  return {
    plot, frame, assumptions, wide, low, small, gfaLimitM2,
    smallGfaLimitM2: Math.min(gfaLimitM2, RULES.B50.params.exemptMaxAreaM2),
    lowGfaLimitM2: Math.min(gfaLimitM2, RULES['M33-1'].params.extraLargeFromM2 - UNDER_THRESHOLD_MARGIN_M2),
    maxCoverageM2: coverageCap(gfaLimitM2),
    coverageCap,
    openSpaceRequired,
    highRiseStorey,
    anchor,
  };
}

const rectPart = (ctx: SiteContext, role: VolumeRole, r: Rect, fromStorey: number, toStorey: number): Part => ({ role, ring: rectRing(r).map(ctx.frame.toXY), areaM2: rectArea(r), fromStorey, toStorey });
const centred = (centre: Vec2, w: number, d: number): Rect => ({ u0: centre[0] - w / 2, u1: centre[0] + w / 2, v0: centre[1] - d / 2, v1: centre[1] + d / 2 });
const fmt = (n: number) => n.toFixed(1);

/** Storey counts to try between two bounds: every one when there are few, an even spread otherwise. */
function storeysToTry(from: number, to: number): number[] {
  const MAX = 10;
  if (to < from) return [];
  if (to - from < MAX) return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return [...new Set(Array.from({ length: MAX }, (_, i) => Math.round(from + ((to - from) * i) / (MAX - 1))))];
}

/** The candidate with the most floor area; between equals, the lower one. */
function bestByGfa<T extends { gfaM2: number; storeys: number }>(candidates: (T | null)[]): T | null {
  let best: T | null = null;
  for (const c of candidates) if (c && (best === null || c.gfaM2 > best.gfaM2 + 1e-6 || (Math.abs(c.gfaM2 - best.gfaM2) <= 1e-6 && c.storeys < best.storeys))) best = c;
  return best;
}

// ---------------------------------------------------------------------------------------------
// 1. Tower on podium

/** The plate cut from a maximal rectangle: against its rear edge, where B49 allows the most height, and centred. */
function towerPlate(maximal: Rect): Rect {
  const max = TYPOLOGY_ASSUMPTIONS.towerPlateMaxM2;
  const wide = rectWidth(maximal) >= rectDepth(maximal);
  let short = Math.min(rectWidth(maximal), rectDepth(maximal));
  let long = Math.min(Math.max(rectWidth(maximal), rectDepth(maximal)), TYPOLOGY_ASSUMPTIONS.towerPlateMaxAspect * short);
  if (short * long > max) {
    // Trim the longer side first, and no further than square.
    long = Math.max(max / short, Math.sqrt(max));
    short = max / long;
  }
  const [w, d] = wide ? [long, short] : [short, long];
  const mid = (maximal.u0 + maximal.u1) / 2;
  return { u0: mid - w / 2, u1: mid + w / 2, v0: maximal.v1 - d, v1: maximal.v1 };
}

/** The podium cut back from the rear until it and the tower leave the required open space. Null if it cannot. */
function trimPodium(podium: Rect, tower: Rect, maxCoverageM2: number): Rect | null {
  const covered = (p: Rect) => rectArea(p) + rectArea(tower) - overlapArea(p, tower);
  if (covered(podium) <= maxCoverageM2) return podium;
  // It must keep hold of the tower, or the two become separate buildings.
  const least = Math.max(podium.v0 + 1, Math.min(podium.v1, tower.v0 + 1));
  let lo = least;
  let hi = podium.v1;
  if (covered({ ...podium, v1: lo }) > maxCoverageM2) return null;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (covered({ ...podium, v1: mid }) <= maxCoverageM2) lo = mid;
    else hi = mid;
  }
  return { ...podium, v1: lo };
}

export function towerOnPodium(ctx: SiteContext): Massing {
  const T = TYPOLOGY_ASSUMPTIONS;
  const candidate = (storeys: number) => {
    const plate = bestRect(ctx.wide[storeys - 1]?.shape ?? null, (m) => {
      const r = towerPlate(m);
      return rectArea(r) >= T.towerPlateMinM2 ? { value: r, score: rectArea(r) + 1e-3 * r.v1 } : null;
    });
    if (!plate) return null;
    for (let podiumStoreys = T.podiumStoreys; podiumStoreys >= T.podiumStoreysMin; podiumStoreys--) {
      const found = bestRect(ctx.wide[podiumStoreys - 1]?.shape ?? null, (m) => (overlapArea(m, plate) > 0 ? { value: m, score: rectArea(m) - 1e-3 * m.v0 } : null));
      const podium = found && trimPodium(found, plate, ctx.maxCoverageM2);
      if (!podium) continue;
      const pieces = subtractRect(podium, plate);
      const gfaM2 = rectArea(plate) * storeys + pieces.reduce((s, r) => s + rectArea(r), 0) * podiumStoreys;
      if (gfaM2 <= ctx.gfaLimitM2) return { storeys, plate, podiumStoreys, pieces, gfaM2 };
    }
    const gfaM2 = rectArea(plate) * storeys;
    return gfaM2 <= ctx.gfaLimitM2 ? { storeys, plate, podiumStoreys: 0, pieces: [] as Rect[], gfaM2 } : null;
  };
  const best = bestByGfa(storeysToTry(ctx.highRiseStorey, ctx.wide.length).map(candidate));
  if (!best) {
    const side = Math.sqrt(T.towerPlateMinM2);
    return {
      fits: false,
      notes: [`No tower fits: no storey at or above ${RULES['M33-1'].params.highRiseFromM} m has room for a ${T.towerPlateMinM2} m² plate inside the setbacks. Shown at its smallest size so the checklist says which rules stop it.`],
      parameters: { storeys: ctx.highRiseStorey, plateM2: T.towerPlateMinM2, podiumStoreys: 0 },
      parts: [rectPart(ctx, 'tower', centred(ctx.anchor, side, side), 1, ctx.highRiseStorey)],
    };
  }
  const { plate, pieces, podiumStoreys, storeys } = best;
  return {
    fits: true,
    notes: [
      `Tower plate ${fmt(rectWidth(plate))} × ${fmt(rectDepth(plate))} m, ${storeys} storeys, set ${fmt(plate.v0)} m back from the main road where the B49 plane allows the height.`,
      pieces.length > 0 ? `Podium of ${podiumStoreys} storeys from ${fmt(Math.min(...pieces.map((r) => r.v0)))} m off the road line.` : 'No podium: it would leave too little open space or pass the floor-area limit.',
    ],
    parameters: { storeys, plateM2: rectArea(plate), podiumStoreys: pieces.length > 0 ? podiumStoreys : 0 },
    parts: [...pieces.map((r) => rectPart(ctx, 'podium', r, 1, podiumStoreys)), rectPart(ctx, 'tower', plate, 1, storeys)],
  };
}

// ---------------------------------------------------------------------------------------------
// 2. Twin slabs

/** Two equal bars cut from a maximal rectangle, the gap between them at least `gapM`. Null if the rectangle is too small. */
function twoBars(maximal: Rect, gapM: number, maxCoverageM2: number): [Rect, Rect] | null {
  const T = TYPOLOGY_ASSUMPTIONS;
  const W = rectWidth(maximal);
  const D = rectDepth(maximal);
  const options: [Rect, Rect][] = [];
  // Bars along the road, one behind the other.
  const depth = Math.min(T.slabDepthMaxM, (D - gapM) / 2);
  if (depth >= T.slabDepthMinM && W >= T.slabLengthMinM) {
    const length = Math.max(T.slabLengthMinM, Math.min(W, maxCoverageM2 / (2 * depth)));
    const u0 = (maximal.u0 + maximal.u1 - length) / 2;
    options.push([{ u0, u1: u0 + length, v0: maximal.v0, v1: maximal.v0 + depth }, { u0, u1: u0 + length, v0: maximal.v1 - depth, v1: maximal.v1 }]);
  }
  // Bars at right angles to the road, side by side. No longer than three times their width, so each keeps a B53 frontage.
  const width = Math.min(T.slabDepthMaxM, (W - gapM) / 2);
  if (width >= T.slabDepthMinM) {
    const length = Math.min(D, 3 * width - 0.5, maxCoverageM2 / (2 * width));
    if (length >= T.slabLengthMinM) options.push([{ u0: maximal.u0, u1: maximal.u0 + width, v0: maximal.v0, v1: maximal.v0 + length }, { u0: maximal.u1 - width, u1: maximal.u1, v0: maximal.v0, v1: maximal.v0 + length }]);
  }
  options.sort((a, b) => rectArea(b[0]) - rectArea(a[0]));
  return options[0] ?? null;
}

export function twinSlabs(ctx: SiteContext, lowerThanStoreys: number | null): Massing {
  const T = TYPOLOGY_ASSUMPTIONS;
  const m5548 = RULES['M55-48'].params;
  const highRiseGapM = RULES['M33-3'].params.roadWidthM;
  const candidate = (levels: Level[], limitM2: number, gapFor: (topZ: number) => number) => (storeys: number) => {
    const level = levels[storeys - 1];
    if (!level) return null;
    const gapM = gapFor(level.slab.topZ);
    const bars = bestRect(level.shape, (m) => {
      const pair = twoBars(m, gapM, ctx.maxCoverageM2);
      return pair ? { value: pair, score: rectArea(pair[0]) } : null;
    });
    if (!bars) return null;
    const gfaM2 = 2 * rectArea(bars[0]) * storeys;
    return gfaM2 <= limitM2 ? { storeys, bars, gapM, gfaM2 } : null;
  };
  const top = Math.min(ctx.wide.length, lowerThanStoreys === null ? Infinity : lowerThanStoreys - 1);
  const best = bestByGfa([
    ...storeysToTry(ctx.highRiseStorey, top).map(candidate(ctx.wide, ctx.gfaLimitM2, () => highRiseGapM)),
    // Under 23 m and under 10,000 m², M55-48 sets the gap by height.
    ...storeysToTry(2, ctx.low.length).map(candidate(ctx.low, ctx.lowGfaLimitM2, (topZ) => (topZ <= m5548.lowMaxHeightM ? m5548.bothLowM : m5548.bothMidM))),
  ]);
  if (!best) {
    const length = T.slabLengthMinM;
    const depth = T.slabDepthMinM;
    const offset = (depth + highRiseGapM) / 2;
    return {
      fits: false,
      notes: [`Two slabs do not fit: no storey has room for two blocks ${depth} m deep and ${length} m long with the gap the rules ask between them. Shown at their smallest size so the checklist says which rules stop them.`],
      parameters: { storeys: 2, slabDepthM: depth, slabLengthM: length, gapM: highRiseGapM },
      parts: [-offset, offset].map((dv) => rectPart(ctx, 'slab', centred([ctx.anchor[0], ctx.anchor[1] + dv], length, depth), 1, 2)),
    };
  }
  const [a, b] = best.bars;
  const alongRoad = a.u0 === b.u0;
  const gap = alongRoad ? b.v0 - a.v1 : b.u0 - a.u1;
  return {
    fits: true,
    notes: [
      `Two slabs of ${best.storeys} storeys, each ${fmt(rectWidth(a))} × ${fmt(rectDepth(a))} m, ${alongRoad ? 'along the road, one behind the other' : 'at right angles to the road, side by side'}.`,
      `${fmt(gap)} m between them; the rules ask ${best.gapM} m (${best.gapM === highRiseGapM && best.storeys >= ctx.highRiseStorey ? 'M33-3' : 'M55-48'}).`,
    ],
    parameters: { storeys: best.storeys, slabDepthM: alongRoad ? rectDepth(a) : rectWidth(a), slabLengthM: alongRoad ? rectWidth(a) : rectDepth(a), gapM: gap },
    parts: best.bars.map((r) => rectPart(ctx, 'slab', r, 1, best.storeys)),
  };
}

// ---------------------------------------------------------------------------------------------
// 3. Courtyard block

/** A ring as four wings that touch. The front wing comes first and runs the full width. */
function ringWings(outer: Rect, wing: number): Rect[] {
  return [
    { u0: outer.u0, u1: outer.u1, v0: outer.v0, v1: outer.v0 + wing },
    { u0: outer.u0, u1: outer.u1, v0: outer.v1 - wing, v1: outer.v1 },
    { u0: outer.u0, u1: outer.u0 + wing, v0: outer.v0 + wing, v1: outer.v1 - wing },
    { u0: outer.u1 - wing, u1: outer.u1, v0: outer.v0 + wing, v1: outer.v1 - wing },
  ];
}

export function courtyardBlock(ctx: SiteContext): Massing {
  const T = TYPOLOGY_ASSUMPTIONS;
  // ASSUMPTION: the yard is at least as wide as the gap M55-48 asks between facing walls with openings.
  const yardMin = RULES['M55-48'].params.bothMidM;
  const ringArea = (r: Rect, wing: number) => rectArea(r) - (rectWidth(r) - 2 * wing) * (rectDepth(r) - 2 * wing);
  const candidate = (storeys: number) => {
    const areaCap = Math.min(ctx.maxCoverageM2, ctx.gfaLimitM2 / storeys);
    return bestRect(ctx.wide[storeys - 1]?.shape ?? null, (m) => {
      const wing = Math.min(T.wingDepthM, (Math.min(rectWidth(m), rectDepth(m)) - yardMin) / 2);
      if (wing < T.wingDepthMinM) return null;
      let outer = m;
      if (ringArea(outer, wing) > areaCap) {
        // Shorten the ring from the rear until it meets the coverage and floor-area limits.
        const depth = (areaCap + 4 * wing * wing) / (2 * wing) - rectWidth(m);
        if (depth < 2 * wing + yardMin) return null;
        outer = { ...m, v1: m.v0 + depth };
      }
      const gfaM2 = ringArea(outer, wing) * storeys;
      return { value: { storeys, outer, wing, gfaM2 }, score: gfaM2 };
    });
  };
  const best = bestByGfa(storeysToTry(T.courtyardStoreysMin, Math.min(T.courtyardStoreysMax, ctx.wide.length)).map(candidate));
  if (!best) {
    const side = 2 * T.wingDepthMinM + yardMin;
    return {
      fits: false,
      notes: [`No courtyard block fits: at ${T.courtyardStoreysMin} storeys there is no room for a ring of ${T.wingDepthMinM} m wings round a ${yardMin} m yard. Shown at its smallest size so the checklist says which rules stop it.`],
      parameters: { storeys: T.courtyardStoreysMin, wingDepthM: T.wingDepthMinM, yardWidthM: yardMin, yardDepthM: yardMin },
      parts: ringWings(centred(ctx.anchor, side, side), T.wingDepthMinM).map((r) => rectPart(ctx, 'wing', r, 1, T.courtyardStoreysMin)),
    };
  }
  const { outer, wing, storeys } = best;
  return {
    fits: true,
    notes: [`Ring ${fmt(rectWidth(outer))} × ${fmt(rectDepth(outer))} m, wings ${fmt(wing)} m deep, ${storeys} storeys, round an open yard ${fmt(rectWidth(outer) - 2 * wing)} × ${fmt(rectDepth(outer) - 2 * wing)} m. The yard counts as open space.`],
    parameters: { storeys, wingDepthM: wing, yardWidthM: rectWidth(outer) - 2 * wing, yardDepthM: rectDepth(outer) - 2 * wing },
    parts: ringWings(outer, wing).filter((r) => rectArea(r) > 0).map((r) => rectPart(ctx, 'wing', r, 1, storeys)),
  };
}

// ---------------------------------------------------------------------------------------------
// 4. Max floor area: the envelope itself, storey by storey, up to a floor-area limit.

export type SteppedClass = BuildingClass;

export interface SteppedSpec {
  buildingClass: SteppedClass;
  limitM2: number;
  /** Keep only the part at least this far from the main road line. It frees open space where B49 is tightest. */
  frontCutM: number;
  /** Keep only the part within this distance of the main road line. Null for no limit. */
  rearCutM: number | null;
}

const FAR_AWAY_M = 1e5;

function band(ctx: SiteContext, fromV: number, toV: number): Vec2[] {
  return rectRing({ u0: -FAR_AWAY_M, u1: FAR_AWAY_M, v0: fromV, v1: toV }).map(ctx.frame.toXY);
}

const sameRing = (a: readonly Vec2[], b: readonly Vec2[]) => a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i]![0]) < 1e-7 && Math.abs(p[1] - b[i]![1]) < 1e-7);

const levelsOf = (ctx: SiteContext, buildingClass: BuildingClass) => (buildingClass === 'wide' ? ctx.wide : buildingClass === 'low' ? ctx.low : ctx.small);

const CLASS_NOTE: Readonly<Record<BuildingClass, string>> = {
  wide: ', stepping back under the B49 plane',
  low: `, kept under ${RULES['M33-1'].params.highRiseFromM} m and under ${RULES['M33-1'].params.extraLargeFromM2} m² so that M33-4 does not apply`,
  'small-residential': `, kept to ${RULES.B50.params.exemptMaxFloors} floors, ${RULES.B50.params.exemptMaxHeightM} m and ${RULES.B50.params.exemptMaxAreaM2} m² so that the B50 exemption for a small residential building applies (UNVERIFIED)`,
};

/** The envelope's storeys stacked up to the limit, the top one trimmed from the front to land on it. */
export function steppedEnvelope(ctx: SiteContext, spec: SteppedSpec): Massing {
  const levels = levelsOf(ctx, spec.buildingClass);
  const cut = spec.frontCutM > 0 || spec.rearCutM !== null ? band(ctx, spec.frontCutM > 0 ? spec.frontCutM : -FAR_AWAY_M, spec.rearCutM ?? FAR_AWAY_M) : null;
  // A footprint with a hole cannot be sent to the checker as one ring, so such a piece is left out.
  const solidRings = (region: Region) => toPolygons(region).filter((polygon) => polygon.length === 1).map((polygon) => polygon[0]!);
  const areaOf = (rings: Vec2[][]) => rings.reduce((s, r) => s + signedArea(r), 0);

  const tiers: { rings: Vec2[][]; areaM2: number; fromStorey: number; toStorey: number }[] = [];
  let gfaM2 = 0;
  let trimmedTop = false;
  for (const { slab, shape } of levels) {
    const region = cut ? clipRegion(slab.region, cut) : slab.region;
    let rings = solidRings(region);
    let areaM2 = areaOf(rings);
    if (areaM2 < ctx.assumptions.minUsableAreaM2) break;
    const room = spec.limitM2 - gfaM2;
    if (areaM2 > room) {
      if (room < ctx.assumptions.minUsableAreaM2 || !shape) break;
      // Area falls as the cut line moves back, so bisect for the line that leaves just under the room left.
      let lo = Math.max(shape.bounds.v0, spec.frontCutM);
      let hi = Math.min(shape.bounds.v1, spec.rearCutM ?? Infinity);
      const rearV = hi;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (clipRegion(region, band(ctx, mid, FAR_AWAY_M)).areaM2 <= room) hi = mid;
        else lo = mid;
      }
      if (rearV - hi < ctx.assumptions.minUsableWidthM) break;
      rings = solidRings(clipRegion(region, band(ctx, hi, FAR_AWAY_M)));
      areaM2 = areaOf(rings);
      if (areaM2 < ctx.assumptions.minUsableAreaM2) break;
      trimmedTop = true;
    }
    const last = tiers[tiers.length - 1];
    if (last && last.rings.length === rings.length && last.rings.every((r, i) => sameRing(r, rings[i]!))) last.toStorey = slab.storey;
    else tiers.push({ rings, areaM2, fromStorey: slab.storey, toStorey: slab.storey });
    gfaM2 += areaM2;
    if (trimmedTop) break;
  }
  const storeys = tiers[tiers.length - 1]?.toStorey ?? 0;
  return {
    fits: tiers.length > 0,
    notes: [
      `The whole allowed footprint on each of ${storeys} storeys${CLASS_NOTE[spec.buildingClass]}.`,
      ...(trimmedTop ? ['The top storey is cut back from the road side to stop at the floor-area limit.'] : []),
      ...(spec.frontCutM > 0 ? [`Held ${fmt(spec.frontCutM)} m back from the main road line to leave the required open space.`] : []),
      ...(spec.rearCutM !== null ? [`Kept within ${fmt(spec.rearCutM)} m of the main road line so the frontage is long enough for its perimeter (B52(6)+B53).`] : []),
    ],
    parameters: { storeys, tiers: tiers.length, frontCutM: spec.frontCutM, floorAreaLimitM2: spec.limitM2 },
    parts: tiers.flatMap((t) => t.rings.map((ring): Part => ({ role: 'tier', ring, areaM2: signedArea(ring), fromStorey: t.fromStorey, toStorey: t.toStorey }))),
  };
}

/** The front cut that brings the ground coverage down to what the open-space rules allow. Zero when none is needed. */
export function frontCutForOpenSpace(ctx: SiteContext, spec: SteppedSpec): number {
  const ground = levelsOf(ctx, spec.buildingClass)[0];
  if (!ground?.shape) return 0;
  const full = steppedEnvelope(ctx, spec);
  const coverage = full.parts.filter((p) => p.fromStorey === 1).reduce((s, p) => s + p.areaM2, 0);
  const gfaM2 = massingGfa(full);
  if (ctx.plot.areaM2 - coverage >= ctx.openSpaceRequired(gfaM2, coverage)) return 0;
  // The floor area only falls as the cut grows, so the open space needed at no cut is enough at any cut.
  const target = ctx.coverageCap(gfaM2);
  const rear = spec.rearCutM ?? FAR_AWAY_M;
  let lo = ground.shape.bounds.v0;
  let hi = ground.shape.bounds.v1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (clipRegion(ground.slab.region, band(ctx, mid, rear)).areaM2 <= target) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** A one-storey box of the smallest usable size, for a plot with no buildable area at all. */
export function nominalBox(ctx: SiteContext): Massing {
  const width = ctx.assumptions.minUsableWidthM;
  const length = ctx.assumptions.minUsableAreaM2 / width;
  return {
    fits: false,
    notes: ['The setbacks leave no usable floor on this plot. Shown as the smallest usable floor so the checklist says which rules stop it.'],
    parameters: { storeys: 1, tiers: 1, frontCutM: 0, floorAreaLimitM2: ctx.gfaLimitM2 },
    parts: [rectPart(ctx, 'tier', centred(ctx.anchor, length, width), 1, 1)],
  };
}
