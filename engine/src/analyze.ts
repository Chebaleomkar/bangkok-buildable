// The envelope-side entry point: validate, pick the size regime, stack the slabs, total the areas.
import { evaluateEligibility, type EligibilityLine } from './eligibility';
import { b51Triangles, type BuildingClass, type EdgeDemand, type HeightClass } from './envelope/distances';
import { computeSlabs, toPolygons, totalArea, totalVolume, type LocalEnvelope } from './envelope/envelope';
import { parsePlot, type Plot } from './plot';
import { GEOMETRIC_RULE_IDS, IS_RESIDENTIAL, RULE_IDS, RULES, ZONES } from './rules';
import {
  DEFAULT_ASSUMPTIONS,
  type Assumptions,
  type BuildingType,
  type LonLat,
  type MultiPolygonCoords,
  type PlotError,
  type PlotWarning,
  type RoadEdge,
  type RuleId,
  type RuleRecord,
  type Zone,
  type ZoneId,
} from './types';

export interface EngineInput {
  /** Plot outline, lon/lat. The closing point is optional. */
  plot: readonly LonLat[];
  roads: readonly RoadEdge[];
  zone: ZoneId;
  buildingType: BuildingType;
  /** Defaults to every rule. A rule left out of the set is switched off. */
  enabledRules?: Iterable<RuleId>;
  assumptions?: Partial<Assumptions>;
  /** P4: within 500 m of a mass-transit station. */
  nearStation?: boolean;
  /** P4 hotel bands. Left out, the larger band is assumed. */
  hotelRooms?: number;
}

export interface Slab {
  /** 1 is the ground floor. */
  storey: number;
  baseZ: number;
  topZ: number;
  heightClass: HeightClass;
  areaM2: number;
  polygons: MultiPolygonCoords;
  /** Per plot edge: the distance kept and the rules that set it. */
  setbacks: EdgeDemand[];
}

export interface FloorRow {
  storey: number;
  topZ: number;
  areaM2: number;
  cumulativeAreaM2: number;
  /** False from the storey where the running total passes the floor-area cap. */
  withinGfaCap: boolean;
}

export interface OpenSpaceBudget {
  /** One row per denominator (RULES C1). */
  byRule: { ruleId: RuleId; requiredM2: number; basis: string }[];
  requiredM2: number;
  /** The rules asking for the most. More than one when they tie; empty when all are switched off. */
  bindingRuleIds: RuleId[];
  /** Plot area minus the ground slab: what is left open if the ground slab is fully built. */
  providedAtFullCoverageM2: number;
  /** Largest ground coverage that still leaves the required open space. */
  maxGroundCoverageM2: number;
  /** P2b: this much of the required open space must be permeable planted ground. A requirement to show; planting is not modelled. Null when P2b is switched off. */
  permeablePlantingRequiredM2: number | null;
}

export interface Budgets {
  plotAreaM2: number;
  /** P1: zone FAR × plot area. */
  farCapM2: number;
  /** M33-5: 10 × plot area. */
  m33_5CapM2: number;
  /** An upper limit. When M33-1 binds it is exclusive: the project must stay under it to remain below extra-large. */
  maxGfaM2: number;
  /** The rules that set max GFA. P1 and M33-5 both bind where the zone FAR equals 10 (RULES C4). */
  gfaBindingRuleIds: RuleId[];
  /** Sum of every slab: the floor area the geometry alone allows. */
  envelopeAreaM2: number;
  /** min(envelope area, max GFA). */
  achievableGfaM2: number;
  /** First storey at which the running total reaches the cap, or null if the envelope never does. */
  storeyReachingCap: number | null;
  /** P3b, an ASSUMPTION for the UI to state: which floors count toward FAR. */
  floorAreaBasisNote: string;
  /** P6, for the UI to state: the FAR bonus the engine does not apply. */
  farBonusNote: string;
  openSpace: OpenSpaceBudget;
}

export interface SizeRegime {
  /** M33-1 extra-large: the envelope is for a project of 10,000 m² or more. */
  extraLarge: boolean;
  /** M33-1 high-rise: the envelope reaches 23 m or more. */
  highRise: boolean;
  /** The class of building the envelope was computed for. The flags below restate it. */
  buildingClass: BuildingClass;
  /** M33-4 was applied to every storey, the podium included. True for a high-rise or extra-large envelope. */
  m334BuildingWide: boolean;
  /** The envelope is a small residential building, exempt from B50 bands (1) to (3). UNVERIFIED. */
  b50Exempt: boolean;
  /** True when floor area is kept under 10,000 m² so the project stays below extra-large. */
  gfaHeldBelowExtraLarge: boolean;
  /** True when the envelope stops below 23 m, which keeps M33-4 off it. */
  heightHeldBelowHighRise: boolean;
  explanation: string;
}

export interface AppliedRule {
  rule: RuleRecord;
  enabled: boolean;
  /** Whether the rule has any bearing on this plot and envelope. */
  applies: boolean;
}

interface AnalysisBase {
  zone: Zone;
  buildingType: BuildingType;
  plot: { areaM2: number; perimeterM: number; edges: { edgeIndex: number; kind: 'road' | 'side'; lengthM: number; rowWidthM: number | null }[] };
  warnings: PlotWarning[];
  assumptions: Assumptions;
  sizeRegime: SizeRegime;
  appliedRules: AppliedRule[];
  slabs: Slab[];
  envelopeHeightM: number;
  envelopeVolumeM3: number;
  /** 'max-storeys': no enabled rule ended the envelope, the engine limit did. 'high-rise-threshold': it stops below 23 m to stay out of M33-4. 'small-building-limit': it stops at the B50 exemption's 3 floors and 10 m. */
  stoppedBy: 'no-usable-floor' | 'max-storeys' | 'high-rise-threshold' | 'small-building-limit';
  floorTable: FloorRow[];
  budgets: Budgets;
  eligibility: EligibilityLine[];
}

export type EngineResult =
  | { status: 'invalid'; errors: PlotError[] }
  | ({ status: 'ok' } & AnalysisBase)
  | ({
      status: 'no-buildable-area';
      /** The smallest set of rules that, switched off together, gives a usable ground floor. Empty if no set of up to three does. */
      emptiedBy: RuleId[];
      message: string;
    } & AnalysisBase);

export const FLOOR_AREA_BASIS_NOTE = 'ASSUMPTION (P3b, UNVERIFIED): FAR counts every roofed floor, parking floors included.';
export const FAR_BONUS_NOTE = `FAR bonus (P6): up to +${RULES.P6.params.maxBonusPercent}% possible, not modelled. The cap shown is the base FAR.`;

/** Two area requirements this close are reported as tied. */
const TIE_M2 = 1e-6;

interface Resolved {
  plot: Plot;
  warnings: PlotWarning[];
  enabled: Set<RuleId>;
  assumptions: Assumptions;
}

function resolve(input: EngineInput): { ok: true; value: Resolved } | { ok: false; errors: PlotError[] } {
  if (!(input.zone in ZONES)) {
    return { ok: false, errors: [{ code: 'unknown-zone', message: `Zone "${String(input.zone)}" is not in the 2013 plan table.` }] };
  }
  const parsed = parsePlot(input.plot, input.roads ?? []);
  if (!parsed.ok) return parsed;
  if (!parsed.plot.edges.some((e) => e.kind === 'road')) {
    return { ok: false, errors: [{ code: 'no-road-edge', message: 'Mark at least one plot edge as a road. The engine does not guess one.' }] };
  }
  return {
    ok: true,
    value: {
      plot: parsed.plot,
      warnings: parsed.warnings,
      enabled: new Set(input.enabledRules ?? RULE_IDS),
      assumptions: { ...DEFAULT_ASSUMPTIONS, ...input.assumptions },
    },
  };
}

function gfaCaps(plot: Plot, zone: Zone, enabled: ReadonlySet<RuleId>) {
  const farCapM2 = zone.far * plot.areaM2;
  const m33_5CapM2 = RULES['M33-5'].params.maxFar * plot.areaM2;
  const caps: { ruleId: RuleId; capM2: number }[] = [];
  if (enabled.has('P1')) caps.push({ ruleId: 'P1', capM2: farCapM2 });
  if (enabled.has('M33-5')) caps.push({ ruleId: 'M33-5', capM2: m33_5CapM2 });
  const capM2 = Math.min(Infinity, ...caps.map((c) => c.capM2));
  return { farCapM2, m33_5CapM2, capM2, bindingRuleIds: caps.filter((c) => c.capM2 <= capM2 + TIE_M2).map((c) => c.ruleId) };
}

interface Regime {
  envelope: LocalEnvelope;
  regime: SizeRegime;
  maxGfaM2: number;
  gfaBindingRuleIds: RuleId[];
  /** The project must stay under maxGfaM2, not at it. */
  exclusive: boolean;
}

/**
 * Some rules depend on the whole building, so a plot has one envelope per class of building
 * (see BuildingClass). Each class carries a floor-area limit of its own. The class that holds the
 * most floor area is the envelope; on a tie the less regulated class wins.
 */
function pickRegime(r: Resolved, buildingType: BuildingType, caps: { capM2: number; bindingRuleIds: RuleId[] }): Regime {
  const { extraLargeFromM2: threshold, highRiseFromM } = RULES['M33-1'].params;
  const small = RULES.B50.params;
  const { plot, enabled, assumptions } = r;
  const reach = (e: LocalEnvelope) => Math.min(totalArea(e.slabs), caps.capM2);
  const isHighRise = (e: LocalEnvelope) => (e.slabs[e.slabs.length - 1]?.topZ ?? 0) >= highRiseFromM;
  const base = { extraLarge: false, highRise: false, m334BuildingWide: false, b50Exempt: false, gfaHeldBelowExtraLarge: false, heightHeldBelowHighRise: false };

  const wide = computeSlabs(plot, enabled, assumptions, 'wide');
  if (assumptions.sizeRegime === 'extra-large') {
    return {
      envelope: wide, maxGfaM2: caps.capM2, gfaBindingRuleIds: caps.bindingRuleIds, exclusive: false,
      regime: { ...base, buildingClass: 'wide', extraLarge: true, highRise: isHighRise(wide), m334BuildingWide: true, explanation: 'Set by the user: extra-large project, so M33-4 applies to every storey.' },
    };
  }
  const low = computeSlabs(plot, enabled, assumptions, 'low');
  // The low envelope is never extra-large. The wide one may be, unless the user ruled that out.
  const lowHeld = reach(low) >= threshold;
  const wideHeld = assumptions.sizeRegime === 'standard' && reach(wide) >= threshold;
  const lowGfa = lowHeld ? threshold : reach(low);
  const wideGfa = wideHeld ? threshold : reach(wide);

  if (IS_RESIDENTIAL[buildingType] && enabled.has('B50')) {
    const exempt = computeSlabs(plot, enabled, assumptions, 'small-residential');
    const exemptGfa = Math.min(reach(exempt), small.exemptMaxAreaM2);
    if (exemptGfa > Math.max(lowGfa, wideGfa)) {
      const held = reach(exempt) > small.exemptMaxAreaM2;
      return {
        envelope: exempt, maxGfaM2: held ? small.exemptMaxAreaM2 : caps.capM2, gfaBindingRuleIds: held ? ['B50'] : caps.bindingRuleIds, exclusive: false,
        regime: { ...base, buildingClass: 'small-residential', b50Exempt: true, explanation: `A small residential building (at most ${small.exemptMaxFloors} floors, ${small.exemptMaxHeightM} m and ${small.exemptMaxAreaM2} m²) is exempt from the B50 road setback (UNVERIFIED), and on this plot it holds more floor area than a larger building that keeps the setback.` },
      };
    }
  }

  // A held envelope must stay under the threshold, so on a tie the one that may reach it wins.
  if (wideGfa > lowGfa || (wideGfa === lowGfa && lowHeld && !wideHeld)) {
    const extraLarge = wideGfa >= threshold && !wideHeld;
    const explanation = extraLarge
      ? `A full build reaches ${threshold} m² or more, so the project is extra-large (M33-1) and M33-4 applies to every storey.`
      : `The envelope is a high-rise (${highRiseFromM} m or more, M33-1), so M33-4 applies to every storey, the podium included.${wideHeld ? ` Floor area is held under ${threshold} m² so the project stays below extra-large.` : ''} It holds more floor area than a building kept under ${highRiseFromM} m.`;
    return {
      envelope: wide, maxGfaM2: wideHeld ? threshold : caps.capM2, gfaBindingRuleIds: wideHeld ? ['M33-1'] : caps.bindingRuleIds, exclusive: wideHeld,
      regime: { ...base, buildingClass: 'wide', extraLarge, highRise: isHighRise(wide), m334BuildingWide: true, gfaHeldBelowExtraLarge: wideHeld, explanation },
    };
  }
  const heightHeld = low.stoppedBy === 'high-rise-threshold';
  const explanation = [
    heightHeld ? `The envelope stops below ${highRiseFromM} m, so the building is not a high-rise and M33-4 does not apply. A high-rise would need 6 m on every storey and would hold no more floor area.` : `The plot cannot reach ${highRiseFromM} m or ${threshold} m² of floor area, so M33-4 does not apply (M33-1).`,
    lowHeld ? `Floor area is held under ${threshold} m² so the project stays below the extra-large threshold (M33-1).` : '',
  ].filter(Boolean).join(' ');
  return {
    envelope: low, maxGfaM2: lowHeld ? threshold : caps.capM2, gfaBindingRuleIds: lowHeld ? ['M33-1'] : caps.bindingRuleIds, exclusive: lowHeld,
    regime: { ...base, buildingClass: 'low', gfaHeldBelowExtraLarge: lowHeld, heightHeldBelowHighRise: heightHeld, explanation },
  };
}

function openSpaceBudget(plot: Plot, zone: Zone, buildingType: BuildingType, enabled: ReadonlySet<RuleId>, gfaM2: number, groundSlabM2: number): OpenSpaceBudget {
  const share = (p: { residentialPercent: number; otherPercent: number }) => (IS_RESIDENTIAL[buildingType] ? p.residentialPercent : p.otherPercent);
  const landShare = share(RULES['B52(1)/(2)'].params);
  const floorShare = share(RULES['M55-33'].params);
  const all: OpenSpaceBudget['byRule'] = [
    { ruleId: 'P2', requiredM2: (zone.osrPercent / 100) * gfaM2, basis: `${zone.osrPercent}% of ${gfaM2.toFixed(0)} m² total floor area` },
    { ruleId: 'B52(1)/(2)', requiredM2: (landShare / 100) * plot.areaM2, basis: `${landShare}% of ${plot.areaM2.toFixed(0)} m² land area (M33-6 asks the same)` },
    { ruleId: 'M55-33', requiredM2: (floorShare / 100) * groundSlabM2, basis: `${floorShare}% of the ${groundSlabM2.toFixed(0)} m² largest floor` },
  ];
  const byRule = all.filter((row) => enabled.has(row.ruleId));
  const requiredM2 = Math.max(0, ...byRule.map((row) => row.requiredM2));
  return {
    byRule,
    requiredM2,
    bindingRuleIds: byRule.filter((row) => row.requiredM2 >= requiredM2 - TIE_M2).map((row) => row.ruleId),
    providedAtFullCoverageM2: plot.areaM2 - groundSlabM2,
    maxGroundCoverageM2: Math.max(0, plot.areaM2 - requiredM2),
    permeablePlantingRequiredM2: enabled.has('P2b') ? RULES.P2b.params.permeableShare * requiredM2 : null,
  };
}

/** Smallest set of geometric rules whose removal leaves a usable ground floor. */
function findEmptyingRules(r: Resolved, buildingClass: BuildingClass): RuleId[] {
  const candidates = GEOMETRIC_RULE_IDS.filter((id) => r.enabled.has(id));
  const restores = (off: RuleId[]) => {
    const enabled = new Set(r.enabled);
    off.forEach((id) => enabled.delete(id));
    return computeSlabs(r.plot, enabled, r.assumptions, buildingClass, 1).slabs.length > 0;
  };
  const combos = (size: number, from = 0): RuleId[][] =>
    size === 0 ? [[]] : candidates.slice(from).flatMap((id, i) => combos(size - 1, from + i + 1).map((rest) => [id, ...rest]));
  for (let size = 1; size <= 3; size++) {
    const hit = combos(size).find(restores);
    if (hit) return hit;
  }
  return [];
}

function ruleApplies(id: RuleId, plot: Plot, highRiseOrExtraLarge: boolean): boolean {
  const roads = plot.edges.filter((e) => e.kind === 'road').length;
  switch (id) {
    case 'B51':
      return b51Triangles(plot).length > 0;
    case 'M55-45/46':
      return roads > 1;
    case 'M55-50':
    case 'B54':
      return roads < plot.edges.length;
    case 'M33-2':
    case 'M33-3':
    case 'M33-4':
    case 'M33-5':
    case 'M33-6':
    case 'M33-7':
      return highRiseOrExtraLarge;
    // Spacing between separate buildings: nothing to apply to an envelope, the checker measures it.
    case 'M55-48':
      return false;
    default:
      return true;
  }
}

export function analyze(input: EngineInput): EngineResult {
  const resolved = resolve(input);
  if (!resolved.ok) return { status: 'invalid', errors: resolved.errors };
  const r = resolved.value;
  const { plot, enabled, assumptions } = r;
  const zone = ZONES[input.zone];

  const caps = gfaCaps(plot, zone, enabled);
  const { envelope, regime, maxGfaM2, gfaBindingRuleIds, exclusive } = pickRegime(r, input.buildingType, caps);

  let running = 0;
  let storeyReachingCap: number | null = null;
  const floorTable: FloorRow[] = envelope.slabs.map((s) => {
    running += s.region.areaM2;
    if (storeyReachingCap === null && running >= maxGfaM2) storeyReachingCap = s.storey;
    return { storey: s.storey, topZ: s.topZ, areaM2: s.region.areaM2, cumulativeAreaM2: running, withinGfaCap: exclusive ? running < maxGfaM2 : running <= maxGfaM2 };
  });
  const envelopeAreaM2 = running;
  const achievableGfaM2 = Math.min(envelopeAreaM2, maxGfaM2);
  const groundSlabM2 = envelope.slabs[0]?.region.areaM2 ?? 0;
  const envelopeHeightM = envelope.slabs[envelope.slabs.length - 1]?.topZ ?? 0;
  const highRiseOrExtraLarge = regime.extraLarge || regime.highRise;

  const close = (ring: readonly (readonly [number, number])[]): LonLat[] => {
    const out = ring.map((p) => plot.frame.toLonLat(p));
    return [...out, out[0]!];
  };
  // Storeys in one height class share a region, so each region is projected once.
  const projected = new Map<object, MultiPolygonCoords>();
  const polygonsOf = (region: LocalEnvelope['slabs'][number]['region']) => {
    let polygons = projected.get(region);
    if (!polygons) {
      polygons = toPolygons(region).map((polygon) => polygon.map(close));
      projected.set(region, polygons);
    }
    return polygons;
  };
  const base: AnalysisBase = {
    zone,
    buildingType: input.buildingType,
    plot: {
      areaM2: plot.areaM2,
      perimeterM: plot.perimeterM,
      edges: plot.edges.map((e) => ({ edgeIndex: e.index, kind: e.kind, lengthM: e.lengthM, rowWidthM: e.rowWidthM })),
    },
    warnings: r.warnings,
    assumptions,
    sizeRegime: regime,
    appliedRules: RULE_IDS.map((id) => ({ rule: RULES[id], enabled: enabled.has(id), applies: ruleApplies(id, plot, highRiseOrExtraLarge) })),
    slabs: envelope.slabs.map((s) => ({
      storey: s.storey,
      baseZ: s.baseZ,
      topZ: s.topZ,
      heightClass: s.heightClass,
      areaM2: s.region.areaM2,
      polygons: polygonsOf(s.region),
      setbacks: s.demands,
    })),
    envelopeHeightM,
    envelopeVolumeM3: totalVolume(envelope.slabs),
    stoppedBy: envelope.stoppedBy,
    floorTable,
    budgets: {
      plotAreaM2: plot.areaM2,
      farCapM2: caps.farCapM2,
      m33_5CapM2: caps.m33_5CapM2,
      maxGfaM2,
      gfaBindingRuleIds,
      envelopeAreaM2,
      achievableGfaM2,
      storeyReachingCap,
      floorAreaBasisNote: FLOOR_AREA_BASIS_NOTE,
      farBonusNote: FAR_BONUS_NOTE,
      openSpace: openSpaceBudget(plot, zone, input.buildingType, enabled, achievableGfaM2, groundSlabM2),
    },
    eligibility: evaluateEligibility({
      plot,
      zone: input.zone,
      buildingType: input.buildingType,
      gfaM2: achievableGfaM2,
      highRiseOrExtraLarge,
      nearStation: input.nearStation ?? false,
      hotelRooms: input.hotelRooms,
    }),
  };

  if (envelope.slabs.length > 0) return { status: 'ok', ...base };
  const emptiedBy = findEmptyingRules(r, regime.buildingClass);
  return {
    status: 'no-buildable-area',
    emptiedBy,
    message:
      emptiedBy.length > 0
        ? `No buildable area: ${emptiedBy.join(' and ')} leave${emptiedBy.length === 1 ? 's' : ''} no usable ground floor on this plot. Switching ${emptiedBy.length === 1 ? 'it' : 'them'} off restores one.`
        : `No buildable area: the plot is too small or too narrow for a floor ${assumptions.minUsableWidthM} m wide and ${assumptions.minUsableAreaM2} m² in area, whatever rules are switched off.`,
    ...base,
  };
}

export interface RuleCost {
  ruleId: RuleId;
  /** Envelope volume gained by switching this one rule off. */
  volumeDeltaM3: number;
  /** Ground-floor footprint gained. */
  footprintDeltaM2: number;
  /** Summed floor area of all slabs gained. */
  floorAreaDeltaM2: number;
  heightDeltaM: number;
  /** True when, with the rule off, only the engine's storey limit ends the envelope, so the deltas are a lower bound. */
  unbounded: boolean;
}

/** What each enabled geometric rule costs: the envelope with that rule off, minus the envelope as it is. */
export function ruleCosts(input: EngineInput): RuleCost[] {
  const resolved = resolve(input);
  if (!resolved.ok) return [];
  const r = resolved.value;
  const { buildingClass } = pickRegime(r, input.buildingType, gfaCaps(r.plot, ZONES[input.zone], r.enabled)).regime;
  const measure = (enabled: ReadonlySet<RuleId>) => {
    const e = computeSlabs(r.plot, enabled, r.assumptions, buildingClass);
    return {
      volume: totalVolume(e.slabs),
      footprint: e.slabs[0]?.region.areaM2 ?? 0,
      area: totalArea(e.slabs),
      height: e.slabs[e.slabs.length - 1]?.topZ ?? 0,
      stoppedBy: e.stoppedBy,
    };
  };
  const base = measure(r.enabled);
  return GEOMETRIC_RULE_IDS.filter((id) => r.enabled.has(id)).map((ruleId) => {
    const without = new Set(r.enabled);
    without.delete(ruleId);
    const off = measure(without);
    return {
      ruleId,
      volumeDeltaM3: off.volume - base.volume,
      footprintDeltaM2: off.footprint - base.footprint,
      floorAreaDeltaM2: off.area - base.area,
      heightDeltaM: off.height - base.height,
      unbounded: off.stoppedBy === 'max-storeys',
    };
  });
}
