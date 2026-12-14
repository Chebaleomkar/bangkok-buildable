// generateDesigns: four concept designs for a plot, each with its volumes, the independent
// checker's verdict and an area statement. The generators place volumes; only the checker says
// whether they pass. A typology that does not fit is still returned, with its FAIL lines.
import type { EngineInput, EngineResult } from '../analyze';
import { check, type CheckLine, type CheckResult, type CheckSummary, type Volume } from '../checker';
import { parsePlot } from '../plot';
import { RULE_IDS, RULES } from '../rules';
import { ASSUMPTION_INFO, type RuleId } from '../types';
import { resolveMarket, type AssumptionValue, type MarketInputs } from './market';
import {
  courtyardBlock, frontCutForOpenSpace, inFrame, massingGfa, noUsableFloor, openCourtyard, siteContext, slenderTowerOnPodium, steppedEnvelope, towerOnPodium, twinSlabs, TYPOLOGY_ASSUMPTIONS,
  type Massing, type SiteContext, type SteppedSpec, type VolumeRole,
} from './massing';
import { placementFrames } from './rects';
import { areaStatement, type AreaStatement } from './statement';

export type DesignId = 'tower-podium' | 'twin-slabs' | 'courtyard' | 'max-area';

/** A checker volume with the floors always given and the part of the design it plays. */
export interface DesignVolume extends Volume {
  floors: number;
  name: string;
  role: VolumeRole;
  footprintM2: number;
}

export interface Design {
  id: DesignId;
  name: string;
  /** One line on what the typology is. */
  summary: string;
  /**
   * The generator's own claim that the typology was placed inside the envelope at or above its
   * minimum size. False with no volumes means it does not fit: `notes` says why, and the check
   * holds one failing 'PLOT' line labelled "does not fit" so the design never reads as a pass.
   * False with volumes means a poor fit: it holds under a quarter of what the plot can hold, and
   * `notes[0]` starts "Doesn't fit this plot well:". Its check is the real one.
   * Whether a placed design passes is `check.summary.pass`, never this flag.
   */
  fits: boolean;
  /** How it was placed, what was cut back, or why it does not fit. */
  notes: string[];
  /** The massing parameters the generator settled on (storeys, plate area, gap, and so on). */
  parameters: Record<string, number>;
  /** Volumes in the checker's contract: outer rings only, no overlap in 3D. */
  volumes: DesignVolume[];
  /** The independent checker's verdict on exactly these volumes. */
  check: { lines: CheckLine[]; summary: CheckSummary };
  areaStatement: AreaStatement;
}

export interface DesignOptions {
  /** Overrides for the market assumptions of the area statement. */
  market?: Partial<MarketInputs>;
}

/** The lines that measure geometry: containment, setbacks, the height plane and spacing between buildings. */
/** Ruling: a typology that holds less than this share of what the plot can hold is marked as a poor fit. Not law. */
const POOR_FIT_SHARE = 0.25;
const fmt0 = (x: number) => Math.round(x).toLocaleString('en-US');

/** The two caps on floor area ratio. Switched off, they stop limiting the designs. */
const FAR_CAP_IDS: readonly RuleId[] = ['P1', 'M33-5'];

export const GEOMETRIC_CHECK_IDS: readonly (RuleId | 'PLOT')[] = ['PLOT', 'B49', 'B50', 'M55-41', 'B51', 'M55-50', 'B54', 'B55', 'M33-4', 'M33-3', 'M55-48'];

const typology = (key: keyof typeof TYPOLOGY_ASSUMPTIONS, label: string, unit: string): AssumptionValue => ({ key, label, value: TYPOLOGY_ASSUMPTIONS[key], unit, kind: 'ASSUMPTION', source: 'Design assumption. Not law.', range: null });

/** The assumptions behind the massings, for the UI to list. The minimum usable width is here by Ruling 2. */
export const DESIGN_ASSUMPTIONS: readonly AssumptionValue[] = [
  typology('towerPlateMinM2', 'Tower floor plate, smallest', 'm²'),
  typology('towerPlateMaxM2', 'Tower floor plate, largest', 'm²'),
  typology('towerPlateMaxAspect', 'Tower floor plate, longest side over shortest', 'ratio'),
  typology('slenderPlateMinLengthM', 'Slender tower plate, shortest length', 'm'),
  typology('slenderPlateMaxAspect', 'Slender tower plate, longest side over shortest', 'ratio'),
  typology('slenderTowerMaxSlenderness', 'Slender tower, height over narrowest side, most', 'ratio'),
  typology('podiumStoreys', 'Podium storeys, preferred', 'storeys'),
  typology('podiumStoreysMin', 'Podium storeys, fewest', 'storeys'),
  typology('slabDepthMaxM', 'Slab block depth, largest', 'm'),
  typology('slabDepthMinM', 'Slab block depth, smallest', 'm'),
  typology('slabLengthMinM', 'Slab block length, smallest', 'm'),
  typology('courtyardStoreysMin', 'Courtyard block storeys, fewest', 'storeys'),
  typology('courtyardStoreysMax', 'Courtyard block storeys, most', 'storeys'),
  typology('wingDepthM', 'Courtyard wing depth, preferred', 'm'),
  typology('wingDepthMinM', 'Courtyard wing depth, smallest', 'm'),
  { key: 'courtyardYardMinM', label: 'Courtyard yard width, smallest', value: RULES['M55-48'].params.bothMidM, unit: 'm', kind: 'ASSUMPTION', source: 'Design assumption: taken equal to the gap the national rule asks between facing walls with openings. The rule itself is about separate buildings.', range: null },
];

const TITLES: Readonly<Record<DesignId, { name: string; summary: string }>> = {
  'tower-podium': { name: 'Tower on podium', summary: 'One slender tower set back where the height limit from the road allows the most height, on a low podium toward the road.' },
  'twin-slabs': { name: 'Twin slabs', summary: 'Two parallel slab blocks with the fire-access gap between them, lower than the tower.' },
  courtyard: { name: 'Courtyard block', summary: 'A perimeter ring of 8 to 12 floors round an open yard that counts as open space.' },
  'max-area': { name: 'Max floor area', summary: 'The most floor area that passes every measured rule: the ceiling to read the floor area limit against.' },
};

export function generateDesigns(input: EngineInput, analysis: EngineResult, options: DesignOptions = {}): Design[] {
  if (analysis.status === 'invalid') return [];
  const parsed = parsePlot(input.plot, input.roads ?? []);
  const frames = parsed.ok ? placementFrames(parsed.plot) : [];
  const frame = frames[0];
  if (!parsed.ok || !frame) return [];
  const { plot } = parsed;
  const a = analysis.assumptions;
  const exclusive = analysis.sizeRegime.gfaHeldBelowExtraLarge;
  // The floor area to design to is the analysis budget, which honours the rules the user switched off.
  // With no cap at all it is what the envelope holds.
  const { budgets } = analysis;
  const targetGfaM2 = Number.isFinite(budgets.maxGfaM2) ? budgets.maxGfaM2 : budgets.envelopeAreaM2;
  const capsOff = FAR_CAP_IDS.filter((id) => !new Set(input.enabledRules ?? RULE_IDS).has(id));
  const ctx = siteContext(plot, frame, a, analysis.zone, input.buildingType, targetGfaM2, exclusive, analysis.regime?.kind === 'low-rise-only');

  const market = resolveMarket(input.buildingType, options.market);
  const minWidth: AssumptionValue = { key: 'minUsableWidthM', label: ASSUMPTION_INFO.minUsableWidthM.label, value: a.minUsableWidthM, unit: 'm', kind: 'ASSUMPTION', source: 'Modelling assumption. Not law.', range: null, note: ASSUMPTION_INFO.minUsableWidthM.note };
  const storeyTop = (n: number) => a.groundFloorHeightM + (n - 1) * a.typicalFloorHeightM;

  // What the plot can hold: the floor area cap, or the whole envelope where that is less.
  const capacityM2 = Math.min(targetGfaM2, analysis.status === 'ok' ? budgets.envelopeAreaM2 : 0);

  const build = (id: DesignId, massing: Massing): Design | null => {
    // Notes name a volume by its part: "tower", or "slab 1" and "slab 2" where a role repeats.
    const roleCount = new Map<VolumeRole, number>();
    for (const part of massing.parts) roleCount.set(part.role, (roleCount.get(part.role) ?? 0) + 1);
    const roleSeen = new Map<VolumeRole, number>();
    const nameOf = (role: VolumeRole) => {
      roleSeen.set(role, (roleSeen.get(role) ?? 0) + 1);
      return roleCount.get(role) === 1 ? role : `${role} ${roleSeen.get(role)}`;
    };
    const volumes = massing.parts.map((part): DesignVolume => ({
      name: nameOf(part.role),
      polygon: part.ring.map((p) => plot.frame.toLonLat(p)),
      baseZ: part.fromStorey === 1 ? 0 : storeyTop(part.fromStorey - 1),
      topZ: storeyTop(part.toStorey),
      floors: part.toStorey - part.fromStorey + 1,
      role: part.role,
      footprintM2: part.areaM2,
    }));
    const run = (checkedVolumes: DesignVolume[]): CheckResult => check({
      plot: input.plot, roads: input.roads, zone: input.zone, buildingType: input.buildingType, volumes: checkedVolumes,
      nearStation: input.nearStation, hotelRooms: input.hotelRooms,
      assumptions: { groundFloorHeightM: a.groundFloorHeightM, typicalFloorHeightM: a.typicalFloorHeightM },
    });
    const first = run(volumes);
    // A design with nothing placed, or one the checker would not measure, is shown with no volumes
    // and one failing line that says so. An empty volume list alone would read as a pass.
    const rejected = first.status === 'checked' ? null : `The checker could not measure this design: ${first.errors.map((e) => e.message).join(' ')}`;
    // A tower and an 8-storey ring are high-rises. Where the road rules one out, that is the reason, not the setbacks.
    const noHighRise = analysis.regime && volumes.length === 0 && (id === 'tower-podium' || id === 'courtyard')
      ? `${TITLES[id].name} needs a high-rise, and this plot cannot have one. ${analysis.regime.note}`
      : null;
    // An adapted form is offered only if the checker passes it. One that fails is not drawn, and the reason names what failed.
    const adaptedFails = massing.variant && first.status === 'checked' && !first.summary.pass
      ? `${TITLES[id].name} does not fit: the usual form has no room, and the adapted form (${massing.variant.name}) fails ${first.lines.filter((l) => l.result === 'FAIL').map((l) => `"${l.label}"`).join(' and ')}. Nothing is drawn.`
      : null;
    const reason = rejected ?? noHighRise ?? adaptedFails ?? (volumes.length === 0 ? massing.notes[0] ?? 'Nothing was placed.' : null);
    const result = reason === null ? first : run([]);
    if (result.status !== 'checked') return null;
    if (reason !== null) {
      result.lines.unshift({ ruleId: 'PLOT', label: `${TITLES[id].name}: ${rejected ? 'could not be checked' : 'does not fit on this plot'}`, required: null, measured: null, unit: '', comparison: 'none', result: 'FAIL', pass: false, status: 'ENGINE', sourceUrl: null, clause: null, thaiQuote: null, note: reason });
      result.summary.pass = false;
      result.summary.failedRuleIds = ['PLOT'];
    }
    // A typology that holds little of what the plot can hold is shown, and marked as a poor fit.
    const gfaM2 = result.summary.gfaM2;
    const poorFit = id !== 'max-area' && reason === null && massing.fits && gfaM2 < POOR_FIT_SHARE * capacityM2
      ? `Doesn't fit this plot well: it holds ${fmt0(gfaM2)} m², ${fmt0((gfaM2 / capacityM2) * 100)}% of the ${fmt0(capacityM2)} m² this plot can hold. ${massing.notes[0] ?? ''}`.trim()
      : null;
    const notes = rejected ? [rejected, ...massing.notes] : noHighRise ? [noHighRise] : adaptedFails ? [adaptedFails] : poorFit ? [poorFit, ...massing.notes.slice(1)] : massing.notes;
    return {
      id, ...TITLES[id], ...(reason === null ? massing.variant : undefined), fits: massing.fits && reason === null && poorFit === null, notes, parameters: massing.parameters, volumes: reason === null ? volumes : [],
      check: { lines: result.lines, summary: result.summary },
      areaStatement: areaStatement({ summary: result.summary, budgets: analysis.budgets, zone: analysis.zone, buildingType: input.buildingType, market: market.inputs, assumptions: [...market.assumptions, minWidth], hotelRooms: input.hotelRooms }),
    };
  };

  // Each typology is tried in every frame; the one that fits with the most floor area is kept.
  const contexts = [ctx, ...frames.slice(1).map((f) => inFrame(ctx, f))];
  // The adapted form of a typology is tried only where its usual form fits in no frame.
  const place = (typology: (c: SiteContext) => Massing, adapted?: (c: SiteContext) => Massing): Massing => {
    let best: Massing | null = null;
    for (const c of contexts) {
      const m = typology(c);
      if (best === null || (m.fits && (!best.fits || massingGfa(m) > massingGfa(best) + 1e-6))) best = m;
    }
    return best!.fits || !adapted ? best! : place(adapted);
  };
  const towerMassing = place(towerOnPodium, slenderTowerOnPodium);
  const tower = build('tower-podium', towerMassing);
  const twin = build('twin-slabs', place((c) => twinSlabs(c, towerMassing.fits ? towerMassing.parameters.storeys! : null)));
  const courtyard = build('courtyard', place(courtyardBlock, openCourtyard));
  // Null only if the checker rejects the plot itself, which analyze has already accepted.
  if (!tower || !twin || !courtyard) return [];
  const max = maxFloorArea(ctx, build, [tower, twin, courtyard], capsOff);
  return max ? [tower, twin, courtyard, max] : [];
}

/**
 * The search for design 4. Candidates are the envelope stacked to each floor-area limit a rule
 * sets (the cap; 30,000 m², over which M33-2 asks an 18 m road; just under 10,000 m² and 23 m,
 * where M33-4 and M33-2 stop applying), each held back from the road as far as open space needs.
 * The three typologies that pass are candidates too. The one with the most floor area that the
 * checker passes wins. If none passes, the largest is returned with its FAIL lines.
 */
function maxFloorArea(ctx: SiteContext, build: (id: DesignId, m: Massing) => Design | null, typologies: Design[], capsOff: readonly RuleId[]): Design | null {
  // The checker tests every rule and its verdict stands. For the search alone, a design that fails nothing but a floor area
  // cap the user switched off is as good as passing, so the result can go past that cap. Its checklist still shows the FAIL.
  const acceptable = (d: Design) => d.check.summary.failedRuleIds.every((id) => capsOff.some((off) => off === id));
  const pastCaps = (d: Design): Design => (d.check.summary.pass ? d : { ...d, notes: [...d.notes, `You switched off ${capsOff.map((id) => `"${RULES[id].label.toLowerCase()}"`).join(' and ')}, so this design goes past ${capsOff.length === 1 ? 'that floor area limit' : 'those floor area limits'}. The checklist still tests every rule and shows the failure.`] });
  const largeProject = RULES['M33-2'].params.largeProjectAboveM2;
  const specs: SteppedSpec[] = [{ buildingClass: 'wide', limitM2: ctx.gfaLimitM2, frontCutM: 0, rearCutM: null }];
  if (ctx.gfaLimitM2 > largeProject) specs.push({ buildingClass: 'wide', limitM2: largeProject, frontCutM: 0, rearCutM: null });
  specs.push({ buildingClass: 'low', limitM2: ctx.lowGfaLimitM2, frontCutM: 0, rearCutM: null });

  const place = (spec: SteppedSpec) => {
    const withCut = { ...spec, frontCutM: frontCutForOpenSpace(ctx, spec) };
    const massing = steppedEnvelope(ctx, withCut);
    return { spec: withCut, massing, gfaM2: massingGfa(massing) };
  };
  const stepped = specs.map(place).filter((c) => c.massing.fits).sort((p, q) => q.gfaM2 - p.gfaM2);
  if (stepped.length === 0) return build('max-area', noUsableFloor(ctx));

  const asMax = (d: Design): Design => ({ ...d, id: 'max-area', name: TITLES['max-area'].name, summary: `${TITLES['max-area'].summary} Here that is the ${d.name.toLowerCase()} massing.`, notes: [`No larger massing passes every measured rule, so this is the ${d.name.toLowerCase()}.`, ...d.notes] });
  const passingTypology = typologies.filter(acceptable).sort((p, q) => q.check.summary.gfaM2 - p.check.summary.gfaM2)[0];
  let first: Design | null = null;
  for (let i = 0; i < stepped.length; i++) {
    const candidate = stepped[i]!;
    if (passingTypology && passingTypology.check.summary.gfaM2 >= candidate.gfaM2) return asMax(passingTypology);
    const design = build('max-area', candidate.massing);
    if (!design) return null;
    first ??= design;
    if (acceptable(design)) return pastCaps(design);
    // A deep footprint can fail the frontage test alone. Limiting its depth to three times its width fixes that.
    const failed = design.check.summary.failedRuleIds;
    if (failed.length === 1 && failed[0] === 'B52(6)+B53' && candidate.spec.rearCutM === null) {
      const us = candidate.massing.parts.filter((p) => p.fromStorey === 1).flatMap((p) => p.ring.map((q) => ctx.frame.toUV(q)));
      const width = Math.max(...us.map((p) => p[0])) - Math.min(...us.map((p) => p[0]));
      const front = Math.min(...us.map((p) => p[1]));
      stepped.splice(i + 1, 0, place({ ...candidate.spec, frontCutM: 0, rearCutM: front + 2.8 * width }));
      stepped.sort((p, q) => q.gfaM2 - p.gfaM2);
    }
  }
  return passingTypology ? asMax(passingTypology) : first;
}

