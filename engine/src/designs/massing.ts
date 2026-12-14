// The four concept massings. Each is placed inside the envelope of the building class it belongs
// to: a tower or an 8-floor ring is a high-rise, so it goes in the 'wide' envelope (6 m everywhere).
// A storey's slab is the allowed footprint at that storey's top, and slabs only shrink with height,
// so a part that tops out at storey N fits when its footprint lies inside slab N.
import type { BuildingClass } from '../envelope/distances';
import { computeSlabs, toPolygons, type LocalSlab } from '../envelope/envelope';
import { clipRegion, type Region } from '../envelope/footprint';
import { signedArea, type Plot } from '../plot';
import { IS_RESIDENTIAL, RULE_IDS, RULES } from '../rules';
import { edgeName, type Assumptions, type BuildingType, type Vec2, type Zone } from '../types';
import { bestRect, overlapArea, rectArea, rectDepth, rectRing, rectsInside, rectWidth, subtractRect, toShape, type Rect, type RoadFrame, type Shape } from './rects';

/** ASSUMPTIONS that shape the typologies. None is law; the ranges are the brief's. */
export const TYPOLOGY_ASSUMPTIONS = {
  /** Tower floor plate, m². */
  towerPlateMinM2: 600,
  towerPlateMaxM2: 1200,
  /** The plate's long side is at most this many times its short side. */
  towerPlateMaxAspect: 2,
  /** Where no such plate fits, a slender one is tried: at least this long, its long side at most this many times its short side. */
  slenderPlateMinLengthM: 12,
  slenderPlateMaxAspect: 3,
  /** A slender tower stands no taller than this many times its plate's short side. */
  slenderTowerMaxSlenderness: 10,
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
  /** Set when the typology was placed in an adapted form, such as an L-shaped courtyard block. Replaces the typology's name and summary. */
  variant?: { name: string; summary: string };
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
  /** Envelope of a building under 23 m, in the height band that holds the most floor area. Floor area must also stay under the extra-large threshold. */
  low: Level[];
  /** Floor area to stay at or under. */
  gfaLimitM2: number;
  /** Largest floor area the low class may hold: just under the extra-large threshold, and no more than the limit. */
  lowGfaLimitM2: number;
  /** Ground coverage that still leaves the open space a project at the floor-area limit needs. */
  maxCoverageM2: number;
  /** Ground coverage that still leaves the open space a project of this floor area needs. */
  coverageCap(gfaM2: number): number;
  /** Open space the rules ask of a project with this floor area and this largest floor. */
  openSpaceRequired(gfaM2: number, largestFloorM2: number): number;
  /** First storey whose top is at or over the high-rise threshold. */
  highRiseStorey: number;
}

/** A project just under a threshold it must not reach. */
const UNDER_THRESHOLD_MARGIN_M2 = 1;

export function siteContext(plot: Plot, frame: RoadFrame, assumptions: Assumptions, zone: Zone, buildingType: BuildingType, maxGfaM2: number, maxGfaExclusive: boolean, lowRiseOnly = false): SiteContext {
  // Designs are candidates for a permit, so they are placed against every setback, whatever the user switched off to explore the
  // envelope. Only the floor area target follows the switches: the caller passes it in from the analysis budget.
  const enabled = new Set(RULE_IDS);
  const levels = (slabs: LocalSlab[]): Level[] => slabs.map((slab) => ({ slab, shape: null }));
  // With no access road for a high-rise or extra-large building (M33-2) there is no 'wide' class to design in.
  const wide = lowRiseOnly ? [] : levels(computeSlabs(plot, enabled, assumptions, 'wide').slabs);
  const low = levels(computeSlabs(plot, enabled, assumptions, 'low').slabs);

  const residential = IS_RESIDENTIAL[buildingType];
  const landShare = (residential ? RULES['B52(1)/(2)'].params.residentialPercent : RULES['B52(1)/(2)'].params.otherPercent) / 100;
  const floorShare = (residential ? RULES['M55-33'].params.residentialPercent : RULES['M55-33'].params.otherPercent) / 100;
  const openSpaceRequired = (gfaM2: number, largestFloorM2: number) => Math.max((zone.osrPercent / 100) * gfaM2, landShare * plot.areaM2, floorShare * largestFloorM2);
  // The largest floor is the ground coverage here, so M55-33 caps coverage at plot ÷ (1 + share).
  const coverageCap = (gfaM2: number) => Math.min(plot.areaM2 - openSpaceRequired(gfaM2, 0), plot.areaM2 / (1 + floorShare));
  const gfaLimitM2 = maxGfaExclusive ? maxGfaM2 - UNDER_THRESHOLD_MARGIN_M2 : maxGfaM2;

  let highRiseStorey = 1;
  while (assumptions.groundFloorHeightM + (highRiseStorey - 1) * assumptions.typicalFloorHeightM < RULES['M33-1'].params.highRiseFromM) highRiseStorey++;

  return inFrame({
    plot, frame, assumptions, wide, low, gfaLimitM2,
    lowGfaLimitM2: Math.min(gfaLimitM2, RULES['M33-1'].params.extraLargeFromM2 - UNDER_THRESHOLD_MARGIN_M2),
    maxCoverageM2: coverageCap(gfaLimitM2),
    coverageCap,
    openSpaceRequired,
    highRiseStorey,
  }, frame);
}

/** The same site with every storey's footprint expressed in another frame. Storeys that share a footprint share its shape. */
export function inFrame(ctx: SiteContext, frame: RoadFrame): SiteContext {
  const shapes = new Map<Region, Shape | null>();
  const levels = (from: Level[]): Level[] => from.map(({ slab }) => {
    if (!shapes.has(slab.region)) shapes.set(slab.region, toShape(slab.region.rings, frame));
    return { slab, shape: shapes.get(slab.region)! };
  });
  return { ...ctx, frame, wide: levels(ctx.wide), low: levels(ctx.low) };
}

/** A typology that was not placed: no volumes, and the reason. */
const unplaced = (reason: string, parameters: Record<string, number>): Massing => ({ fits: false, notes: [reason], parameters, parts: [] });

const rectPart = (ctx: SiteContext, role: VolumeRole, r: Rect, fromStorey: number, toStorey: number): Part => ({ role, ring: rectRing(r).map(ctx.frame.toXY), areaM2: rectArea(r), fromStorey, toStorey });
/** What the frame's v axis measures from, for the notes. */
const axis = (ctx: SiteContext) => (ctx.frame.alongMainRoad ? 'the main road line' : `the line of plot edge ${edgeName(ctx.frame.edge.index)}, which the block is aligned to`);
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

/** A slender plate cut from a maximal rectangle: along its long side, centred. Null where the rectangle is too narrow or too short. */
function slenderPlate(maximal: Rect, minWidthM: number): Rect | null {
  const T = TYPOLOGY_ASSUMPTIONS;
  const alongU = rectWidth(maximal) >= rectDepth(maximal);
  const short = Math.min(rectWidth(maximal), rectDepth(maximal));
  const long = Math.min(Math.max(rectWidth(maximal), rectDepth(maximal)), T.slenderPlateMaxAspect * short, T.towerPlateMaxM2 / short);
  if (short < minWidthM || long < T.slenderPlateMinLengthM) return null;
  const [w, d] = alongU ? [long, short] : [short, long];
  const midU = (maximal.u0 + maximal.u1) / 2;
  const midV = (maximal.v0 + maximal.v1) / 2;
  return { u0: midU - w / 2, u1: midU + w / 2, v0: midV - d / 2, v1: midV + d / 2 };
}

/** How a tower's plate is cut from a maximal rectangle, and how tall that plate may stand. */
interface PlateRule {
  fit(maximal: Rect): Rect | null;
  maxHeightM(plate: Rect): number;
}

const STANDARD_PLATE: PlateRule = {
  fit: (m) => {
    const r = towerPlate(m);
    return rectArea(r) >= TYPOLOGY_ASSUMPTIONS.towerPlateMinM2 ? r : null;
  },
  maxHeightM: () => Infinity,
};

export function towerOnPodium(ctx: SiteContext): Massing {
  const T = TYPOLOGY_ASSUMPTIONS;
  const best = placeTower(ctx, STANDARD_PLATE, storeysToTry(ctx.highRiseStorey, ctx.wide.length));
  if (!best) return unplaced(`No tower fits: no storey at or above ${RULES['M33-1'].params.highRiseFromM} m has room for a ${T.towerPlateMinM2} m² rectangular plate inside the setbacks. Nothing is drawn.`, { storeys: 0, plateM2: 0, podiumStoreys: 0 });
  return best;
}

/**
 * The tower for a plot too narrow for the usual plate: a slender plate along the long side of the
 * buildable area, no taller than its slenderness allows. Tried only where towerOnPodium fits in no frame.
 */
export function slenderTowerOnPodium(ctx: SiteContext): Massing {
  const T = TYPOLOGY_ASSUMPTIONS;
  const rule: PlateRule = { fit: (m) => slenderPlate(m, ctx.assumptions.minUsableWidthM), maxHeightM: (plate) => T.slenderTowerMaxSlenderness * Math.min(rectWidth(plate), rectDepth(plate)) };
  // No plate is wider than the widest rectangle at the first high-rise storey, which bounds the height.
  const widest = Math.max(0, ...rectsInside(ctx.wide[ctx.highRiseStorey - 1]?.shape ?? null).map((m) => Math.min(rectWidth(m), rectDepth(m))));
  let top = ctx.highRiseStorey - 1;
  while (top < ctx.wide.length && ctx.wide[top]!.slab.topZ <= T.slenderTowerMaxSlenderness * widest + 1e-6) top++;
  // The best count is where the slenderness limit meets the plate, which a spread of counts can miss: look again round the best of the spread.
  const spread = storeysToTry(ctx.highRiseStorey, top);
  const coarse = placeTower(ctx, rule, spread);
  const step = Math.max(1, (spread[1] ?? 0) - (spread[0] ?? 0));
  const near = coarse ? Array.from({ length: 2 * step - 1 }, (_, i) => coarse.parameters.storeys! - step + 1 + i).filter((n) => n >= ctx.highRiseStorey && n <= top) : [];
  const best = coarse && placeTower(ctx, rule, near);
  if (!best) return unplaced(`No tower fits: no storey at or above ${RULES['M33-1'].params.highRiseFromM} m has room for a ${T.towerPlateMinM2} m² plate, or for a slender one at least ${T.slenderPlateMinLengthM} m long, inside the setbacks. Nothing is drawn.`, { storeys: 0, plateM2: 0, podiumStoreys: 0 });
  return {
    ...best,
    variant: { name: 'Tower on podium (slender)', summary: `One slender tower along the long side of the buildable area, on a low podium. The plot is too narrow for a ${T.towerPlateMinM2} m² plate.` },
    notes: [`The plot has no room for a ${T.towerPlateMinM2} m² plate, so the tower is slender. Its height is held to ${T.slenderTowerMaxSlenderness} times its narrow side, a design assumption.`, ...best.notes],
  };
}

function placeTower(ctx: SiteContext, rule: PlateRule, storeyCounts: number[]): Massing | null {
  const T = TYPOLOGY_ASSUMPTIONS;
  const candidate = (storeys: number) => {
    const level = ctx.wide[storeys - 1];
    const plate = bestRect(level?.shape ?? null, (m) => {
      const r = rule.fit(m);
      return r && level!.slab.topZ <= rule.maxHeightM(r) + 1e-6 ? { value: r, score: rectArea(r) + 1e-3 * r.v1 } : null;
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
  const best = bestByGfa(storeyCounts.map(candidate));
  if (!best) return null;
  const { plate, pieces, podiumStoreys, storeys } = best;
  return {
    fits: true,
    notes: [
      `Tower plate ${fmt(rectWidth(plate))} m by ${fmt(rectDepth(plate))} m, ${storeys} storeys, set ${fmt(plate.v0)} m back from ${axis(ctx)}${ctx.frame.alongMainRoad ? ' where the height limit from the road allows the height' : ''}.`,
      pieces.length > 0 ? `Podium of ${podiumStoreys} storeys from ${fmt(Math.min(...pieces.map((r) => r.v0)))} m off that line.` : 'No podium: it would leave too little open space or pass the floor-area limit.',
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
  // Bars end to end along the frame's edge, for a long thin footprint.
  const inLineDepth = Math.min(T.slabDepthMaxM, D);
  const inLineLength = Math.min((W - gapM) / 2, maxCoverageM2 / (2 * inLineDepth));
  if (inLineDepth >= T.slabDepthMinM && inLineLength >= T.slabLengthMinM) {
    options.push([{ u0: maximal.u0, u1: maximal.u0 + inLineLength, v0: maximal.v0, v1: maximal.v0 + inLineDepth }, { u0: maximal.u1 - inLineLength, u1: maximal.u1, v0: maximal.v0, v1: maximal.v0 + inLineDepth }]);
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
  if (!best) return unplaced(`Two slabs do not fit: no storey has room for two blocks ${T.slabDepthMinM} m deep and ${T.slabLengthMinM} m long with the gap the rules ask between them. Nothing is drawn.`, { storeys: 0, slabDepthM: 0, slabLengthM: 0, gapM: 0 });
  const [a, b] = best.bars;
  const alongRoad = a.u0 === b.u0;
  const inLine = !alongRoad && rectWidth(a) > rectDepth(a);
  const gap = alongRoad ? b.v0 - a.v1 : b.u0 - a.u1;
  const along = ctx.frame.alongMainRoad ? 'the main road' : `plot edge ${edgeName(ctx.frame.edge.index)}`;
  return {
    fits: true,
    notes: [
      `Two slabs of ${best.storeys} storeys, each ${fmt(rectWidth(a))} m by ${fmt(rectDepth(a))} m, ${alongRoad ? `one behind the other along ${along}` : inLine ? `end to end along ${along}` : `side by side at right angles to ${along}`}.`,
      `${fmt(gap)} m between them; the rules ask ${best.gapM} m ${best.gapM === highRiseGapM && best.storeys >= ctx.highRiseStorey ? 'for the fire road' : 'between facing walls with openings'}.`,
    ],
    parameters: { storeys: best.storeys, slabDepthM: Math.min(rectWidth(a), rectDepth(a)), slabLengthM: Math.max(rectWidth(a), rectDepth(a)), gapM: gap },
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
  if (!best) return unplaced(`No courtyard block fits: at ${T.courtyardStoreysMin} storeys there is no room for a rectangular ring of ${T.wingDepthMinM} m wings round a ${yardMin} m yard inside the setbacks. Nothing is drawn.`, { storeys: 0, wingDepthM: 0, yardWidthM: 0, yardDepthM: 0 });
  const { outer, wing, storeys } = best;
  return {
    fits: true,
    notes: [`Ring ${fmt(rectWidth(outer))} m by ${fmt(rectDepth(outer))} m, wings ${fmt(wing)} m deep, ${storeys} storeys, round an open yard ${fmt(rectWidth(outer) - 2 * wing)} m by ${fmt(rectDepth(outer) - 2 * wing)} m. The yard counts as open space.`],
    parameters: { storeys, wingDepthM: wing, yardWidthM: rectWidth(outer) - 2 * wing, yardDepthM: rectDepth(outer) - 2 * wing },
    parts: ringWings(outer, wing).filter((r) => rectArea(r) > 0).map((r) => rectPart(ctx, 'wing', r, 1, storeys)),
  };
}

const transpose = (r: Rect): Rect => ({ u0: r.v0, u1: r.v1, v0: r.u0, v1: r.u1 });

/** A spine wing along u with a return wing at one end (an L) or at both (a U). The wings touch and do not overlap. */
interface OpenBlock {
  spine: Rect;
  returns: Rect[];
  areaM2: number;
}

/** How many of the largest return wings at each end of a spine are paired when looking for a U. */
const RETURNS_TO_PAIR = 6;
/** How many of the largest spines are tried. */
const SPINES_TO_TRY = 8;

/**
 * The largest L or U that the maximal rectangles hold with its spine along u. A return wing reaches
 * at least `yardMinM` past the spine, so the yard it shelters is that deep, and the two returns of
 * a U stand at least `yardMinM` apart.
 */
function bestOpenBlock(rects: readonly Rect[], yardMinM: number, areaCapM2: number): OpenBlock | null {
  const T = TYPOLOGY_ASSUMPTIONS;
  let best: OpenBlock | null = null;
  const offer = (spine: Rect, returns: Rect[]) => {
    const areaM2 = rectArea(spine) + returns.reduce((sum, r) => sum + rectArea(r), 0);
    if (areaM2 <= areaCapM2 && (best === null || areaM2 > best.areaM2)) best = { spine, returns, areaM2 };
  };
  // The longest spines only: the search is one pass over every rectangle per spine, and a short spine does not win.
  const wingOf = (m: Rect) => Math.min(T.wingDepthM, rectDepth(m));
  const spines = rects.filter((m) => rectWidth(m) >= rectDepth(m) && wingOf(m) >= T.wingDepthMinM).sort((p, q) => rectWidth(q) * wingOf(q) - rectWidth(p) * wingOf(p)).slice(0, SPINES_TO_TRY);
  for (const m of spines) {
    const wing = wingOf(m);
    // The spine lies against one long side of its rectangle and the returns go out past the other.
    for (const toward of [1, -1] as const) {
      const spine: Rect = toward === 1 ? { ...m, v1: m.v0 + wing } : { ...m, v0: m.v1 - wing };
      const edge = toward === 1 ? spine.v1 : spine.v0;
      const atLow: Rect[] = [];
      const atHigh: Rect[] = [];
      for (const r of rects) {
        const reach = toward === 1 ? r.v1 - edge : edge - r.v0;
        const joins = toward === 1 ? r.v0 <= edge + 1e-9 : r.v1 >= edge - 1e-9;
        const lo = Math.max(r.u0, spine.u0);
        const hi = Math.min(r.u1, spine.u1);
        if (!joins || reach < yardMinM || hi - lo < T.wingDepthMinM) continue;
        const width = Math.min(T.wingDepthM, hi - lo);
        const v = toward === 1 ? { v0: edge, v1: r.v1 } : { v0: r.v0, v1: edge };
        atLow.push({ u0: lo, u1: lo + width, ...v });
        atHigh.push({ u0: hi - width, u1: hi, ...v });
      }
      const largest = (list: Rect[]) => list.sort((p, q) => rectArea(q) - rectArea(p)).slice(0, RETURNS_TO_PAIR);
      // The spine is cut to end flush with its return, so the block is an L or a U and never a T.
      for (const a of largest(atLow)) {
        if (spine.u1 - a.u1 >= yardMinM) offer({ ...spine, u0: a.u0 }, [a]);
        for (const b of largest(atHigh)) if (b.u0 - a.u1 >= yardMinM) offer({ ...spine, u0: a.u0, u1: b.u1 }, [a, b]);
      }
      for (const b of largest(atHigh)) if (b.u0 - spine.u0 >= yardMinM) offer({ ...spine, u1: b.u1 }, [b]);
    }
  }
  return best;
}

/**
 * The courtyard block for a plot that cannot hold a closed ring: wings on two sides of a yard (an
 * L) or on three (a U), the yard open to the rest. Tried only where courtyardBlock fits in no frame.
 */
export function openCourtyard(ctx: SiteContext): Massing {
  const T = TYPOLOGY_ASSUMPTIONS;
  const yardMin = RULES['M55-48'].params.bothMidM;
  const uncapped = new Map<Shape, { u: OpenBlock | null; v: OpenBlock | null }>();
  const candidate = (storeys: number) => {
    const shape = ctx.wide[storeys - 1]?.shape;
    if (!shape) return null;
    const areaCap = Math.min(ctx.maxCoverageM2, ctx.gfaLimitM2 / storeys);
    const rects = rectsInside(shape);
    // Storeys that share a footprint share the search, unless the area limit of this storey count cuts in.
    let largest = uncapped.get(shape);
    if (!largest) uncapped.set(shape, (largest = { u: bestOpenBlock(rects, yardMin, Infinity), v: bestOpenBlock(rects.map(transpose), yardMin, Infinity) }));
    const within = (block: OpenBlock | null, from: () => Rect[]) => (block === null || block.areaM2 <= areaCap ? block : bestOpenBlock(from(), yardMin, areaCap));
    const alongU = within(largest.u, () => rects);
    const alongV = within(largest.v, () => rects.map(transpose));
    const turned = alongV !== null && (alongU === null || alongV.areaM2 > alongU.areaM2);
    const block = turned ? { spine: transpose(alongV.spine), returns: alongV.returns.map(transpose), areaM2: alongV.areaM2 } : alongU;
    return block && { storeys, block, turned, gfaM2: block.areaM2 * storeys };
  };
  const best = bestByGfa(storeysToTry(T.courtyardStoreysMin, Math.min(T.courtyardStoreysMax, ctx.wide.length)).map(candidate));
  if (!best) return unplaced(`No courtyard block fits: at ${T.courtyardStoreysMin} storeys there is no room inside the setbacks for a ring of ${T.wingDepthMinM} m wings round a ${yardMin} m yard, or for wings on two or three sides of one. Nothing is drawn.`, { storeys: 0, wingDepthM: 0, yardWidthM: 0, yardDepthM: 0 });
  const { block, storeys, turned } = best;
  const { spine, returns } = block;
  const [length, depth] = turned ? [rectDepth(spine), rectWidth(spine)] : [rectWidth(spine), rectDepth(spine)];
  const along = (r: Rect) => (turned ? rectDepth(r) : rectWidth(r));
  const reach = Math.min(...returns.map((r) => (turned ? rectWidth(r) : rectDepth(r))));
  const yardLength = length - returns.reduce((sum, r) => sum + along(r), 0);
  const sides = returns.length === 2 ? 'three' : 'two';
  const shapeName = returns.length === 2 ? 'U' : 'L';
  return {
    fits: true,
    variant: { name: `Courtyard (${shapeName}-shape)`, summary: `Wings of ${T.courtyardStoreysMin} to ${T.courtyardStoreysMax} floors on ${sides} sides of a yard that is open on the rest and counts as open space. The plot is too narrow for a closed ring.` },
    notes: [
      `A closed ring does not fit, so the block is ${shapeName === 'L' ? 'an L' : 'a U'}: a wing ${fmt(length)} m by ${fmt(depth)} m with ${returns.length === 2 ? 'a return wing at each end' : 'a return wing at one end'} reaching ${fmt(reach)} m past it, ${storeys} storeys. The yard between them, ${fmt(yardLength)} m by ${fmt(reach)} m, is open on ${returns.length === 2 ? 'one side' : 'two sides'} and counts as open space.`,
    ],
    parameters: { storeys, wingDepthM: depth, yardWidthM: yardLength, yardDepthM: reach },
    parts: [spine, ...returns].map((r) => rectPart(ctx, 'wing', r, 1, storeys)),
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

const levelsOf = (ctx: SiteContext, buildingClass: BuildingClass) => (buildingClass === 'wide' ? ctx.wide : ctx.low);

const CLASS_NOTE: Readonly<Record<BuildingClass, string>> = {
  wide: ', stepping back under the height limit from the road',
  low: `, kept under ${RULES['M33-1'].params.highRiseFromM} m and under ${RULES['M33-1'].params.extraLargeFromM2.toLocaleString('en-US')} m² so that the ${RULES['M33-4'].params.distanceM} m high-rise distance does not apply`,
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
      ...(spec.rearCutM !== null ? [`Kept within ${fmt(spec.rearCutM)} m of the main road line so the frontage is long enough for its perimeter.`] : []),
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

/** For a plot with no buildable area at all. */
export function noUsableFloor(ctx: SiteContext): Massing {
  return unplaced('The setbacks leave no usable floor on this plot. Nothing is drawn.', { storeys: 0, tiers: 0, frontCutM: 0, floorAreaLimitM2: ctx.gfaLimitM2 });
}
