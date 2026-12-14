import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze, check, P4_TABLE, RULES, ZONES, type EngineInput, type RuleId, type RuleRecord, type Volume, type ZoneId } from '../src';
import { box, RECT_40x60, rectangle, ring, toXY } from './fixtures';

const ok = (r: ReturnType<typeof analyze>) => {
  if (r.status !== 'ok') throw new Error(`expected ok, got ${r.status}`);
  return r;
};
const checked = (r: ReturnType<typeof check>) => {
  if (r.status !== 'checked') throw new Error('not checked');
  return r;
};

describe('B50 small-residential exemption (UNVERIFIED)', () => {
  // Eval case 8b: 20 × 30 m plot on an 8 m road, condo of 3 floors, 9.6 m, 966 m², 1.5 m from the road line.
  // Not exempt it would need 6 − 4 = 2 m. Residential, ≤ 3 floors, ≤ 10 m and ≤ 1,000 m²: exempt.
  const case8b = {
    plot: [[100.525959456, 13.726496684], [100.526144374, 13.726495541], [100.526146128, 13.72676671], [100.525961209, 13.726767853]] as [number, number][],
    roads: [{ edgeIndex: 0, rowWidthM: 8 }],
    zone: 'ย.10' as const,
    buildingType: 'condo' as const,
    volumes: [{ polygon: [[100.525987281, 13.726510071], [100.526116724, 13.726509271], [100.526118069, 13.726717168], [100.525988626, 13.726717968]] as [number, number][], baseZ: 0, topZ: 9.6, floors: 3 }],
  };

  it('eval case 8b comes out exempt, not FAIL', () => {
    const result = checked(check(case8b));
    const b50 = result.lines.find((l) => l.ruleId === 'B50')!;
    expect(b50).toMatchObject({ result: 'INFO', pass: null, status: 'CONFIRMED' });
    expect(b50.label).toContain('exempt (small residential)');
    expect(result.summary.failedRuleIds).not.toContain('B50');
  });

  it('M55-41 is the binding line for the exempt building, marked UNVERIFIED (brief 09, ruling 1)', () => {
    const result = checked(check(case8b));
    const m5541 = result.lines.find((l) => l.ruleId === 'M55-41')!;
    expect(m5541).toMatchObject({ result: 'FAIL', required: 2, status: 'UNVERIFIED' });
    expect(m5541.measured).toBeCloseTo(1.5, 3);
    expect(m5541.note).toContain('the bylaw exemption may override the national rule; not settled');
    expect(result.summary.failedRuleIds).toEqual(['M55-41']);
    const back = checked(check({ ...case8b, volumes: [{ ...case8b.volumes[0]!, polygon: case8b.volumes[0]!.polygon.map(([lon, lat]) => [lon, lat + 0.00001] as [number, number]) }] }));
    expect(back.lines.find((l) => l.ruleId === 'M55-41')).toMatchObject({ result: 'PASS', status: 'UNVERIFIED' });
    expect(back.lines.find((l) => l.ruleId === 'B50')).toMatchObject({ result: 'INFO' });
  });

  it('a building B50 does not exempt gets the same answer on both lines, and M55-41 keeps its CONFIRMED status', () => {
    const result = checked(check({ ...case8b, buildingType: 'hotel' }));
    const [b50, m5541] = ['B50', 'M55-41'].map((id) => result.lines.find((l) => l.ruleId === id)!);
    expect(b50).toMatchObject({ result: 'FAIL', required: 2, status: 'CONFIRMED' });
    expect(m5541).toMatchObject({ result: 'FAIL', required: 2, status: 'CONFIRMED' });
  });

  it('is strict: 10.9 m, a hotel, or more than 1,000 m² is not exempt', () => {
    const b50 = (over: object) => checked(check({ ...case8b, ...over })).lines.find((l) => l.ruleId === 'B50')!;
    expect(b50({ volumes: [{ ...case8b.volumes[0]!, topZ: 10.9 }] })).toMatchObject({ result: 'FAIL', required: 2 });
    expect(b50({ buildingType: 'hotel' })).toMatchObject({ result: 'FAIL', required: 2 });
    expect(b50({ volumes: [{ ...case8b.volumes[0]!, floors: 4, topZ: 9.9 }] })).toMatchObject({ result: 'FAIL' });
  });

  it('never lifts the 3 m from the centre line of a road under 6 m', () => {
    // Road 4 m wide: 3 − 2 = 1 m from the plot line, exempt or not. The volume is 0.5 m from it.
    const small = box(4, 0.5, 16, 6, 0, 7.7);
    const result = checked(check({ plot: ring(rectangle(0, 0, 20, 30)), roads: [{ edgeIndex: 0, rowWidthM: 4 }], zone: 'ย.10', buildingType: 'condo', volumes: [small] }));
    const b50 = result.lines.find((l) => l.ruleId === 'B50')!;
    expect(b50).toMatchObject({ result: 'FAIL', required: 1 });
    expect(b50.measured).toBeCloseTo(0.5, 3);
  });

  // 12 × 8 m plot on a 6 m road. Exempt from B50 a building would keep B55's 1 m from the road and
  // fit 8 × 5 = 40 m². M55-41 has no exemption, so it keeps 6 − 3 = 3 m from the road and 2 m from
  // the rear: 3 m deep, 8 × 3 = 24 m², under the 30 m² minimum. Nothing fits, for a condo as for a hotel.
  const tiny: EngineInput = { plot: ring(rectangle(0, 0, 12, 8)), roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo' };

  it('envelope: the exemption frees no ground, because M55-41 still asks the distance', () => {
    const r = analyze(tiny);
    expect(r.status).toBe('no-buildable-area');
    if (r.status !== 'no-buildable-area') return;
    expect(r.emptiedBy).toEqual(['B50']);
    expect(analyze({ ...tiny, buildingType: 'hotel' }).status).toBe('no-buildable-area');
  });
});

describe('reflex-corner arc', () => {
  // Eval case 5: L 60 × 60 with the 30 × 30 corner removed, road 12 m on edge 0, พ.5 (2013 plan), extra-large.
  // Exact total over the envelope, with the true quarter circle at the reflex corner: 30,615.28 m² (reports/06-eval.md).
  it('the L-plot envelope total is within 0.5 m² of the exact area', () => {
    const r = ok(analyze({ plot: ring([[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]]), roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: { sizeRegime: 'extra-large' } }));
    expect(Math.abs(r.budgets.envelopeAreaM2 - 30615.28)).toBeLessThan(0.5);
    expect(r.budgets.envelopeAreaM2).toBeLessThanOrEqual(30615.28);
    // Storey 1 exactly: 1,404 + 36 − 9π = 1,411.7257 m².
    expect(r.slabs[0]!.areaM2).toBeGreaterThan(1411.7257 - 0.01);
    expect(r.slabs[0]!.areaM2).toBeLessThanOrEqual(1411.7257);
  });
});

describe('requirements the engine reports and does not model', () => {
  const r = ok(analyze({ ...RECT_40x60, zone: 'พ.5' }));
  const tower = box(6, 6, 34, 26, 0, 33.3);

  it('P2b: half of the required open space as permeable planting, in the budget and as an INFO line', () => {
    expect(r.budgets.openSpace.requiredM2).toBeCloseTo(720, 2);
    expect(r.budgets.openSpace.permeablePlantingRequiredM2).toBeCloseTo(360, 2);
    const line = checked(check({ ...RECT_40x60, zone: 'พ.5', volumes: [tower] })).lines.find((l) => l.ruleId === 'P2b')!;
    expect(line).toMatchObject({ result: 'INFO', pass: null, notChecked: true, status: 'CONFIRMED' });
    expect(line.required).toBeCloseTo(360, 2);
  });

  it('P3b and P6: stated as notes, and the cap stays at the base FAR', () => {
    expect(r.budgets.floorAreaBasisNote).toContain('every roofed floor above ground, parking floors included');
    expect(r.budgets.farBonusNote).toContain('up to +20% is possible for public benefits, not modelled');
    expect(r.budgets.maxGfaM2).toBeCloseTo(24000, 3);
  });

  it('M33-8: one INFO line for a high-rise, not applicable below', () => {
    const lines = (volumes: ReturnType<typeof box>[]) => checked(check({ ...RECT_40x60, volumes })).lines.filter((l) => l.ruleId === 'M33-8');
    expect(lines([tower])).toHaveLength(1);
    expect(lines([tower])[0]).toMatchObject({ result: 'INFO', pass: null, notChecked: true });
    expect(lines([box(6, 6, 34, 26, 0, 7.7)])[0]).toMatchObject({ result: 'N/A' });
  });

  it('extra-large is 10,000 m² in total or on any one floor', () => {
    // One storey of 110 × 100 m on a 120 × 120 m plot: 11,000 m² on a single floor, 4.5 m tall.
    const big = checked(check({ plot: ring(rectangle(0, 0, 120, 120)), roads: [{ edgeIndex: 0, rowWidthM: 30 }], zone: 'พ.5', buildingType: 'condo', volumes: [box(6, 6, 116, 106, 0, 4.5)] }));
    expect(big.summary).toMatchObject({ extraLarge: true, highRise: false });
  });
});

describe('P7: the road behind use conditions 1 to 3', () => {
  // Hotel over 80 rooms in พ.5 (2013 plan) is condition 1: right of way ≥ 12 m and a plot side ≥ 12 m on it.
  const hotel = (roads: EngineInput['roads'], nearStation = false) =>
    checked(check({ plot: ring(rectangle(0, 0, 40, 60)), roads, zone: 'พ.5', buildingType: 'hotel', hotelRooms: 200, nearStation, volumes: [box(6, 8, 34, 28, 0, 33.3)] }));
  const p7 = (result: ReturnType<typeof hotel>) => result.lines.filter((l) => l.ruleId === 'P7');

  it('passes on 40 m of frontage on a 12 m road, with two "not checked" lines', () => {
    const lines = p7(hotel([{ edgeIndex: 0, rowWidthM: 12 }]));
    expect(lines.map((l) => l.result)).toEqual(['PASS', 'INFO', 'INFO']);
    expect(lines[0]).toMatchObject({ required: 12 });
    expect(lines[0]!.measured).toBeCloseTo(40, 3);
    expect(lines[1]!.label).toBe('Connecting roads: not checked');
    expect(lines[2]!.label).toBe('Plot within 200 m of road: not checked');
  });

  it('fails when the road is under 12 m, and the station toggle bypasses all of it', () => {
    const narrow = hotel([{ edgeIndex: 0, rowWidthM: 10 }]);
    expect(p7(narrow)[0]).toMatchObject({ result: 'FAIL', measured: 0 });
    expect(narrow.summary.failedRuleIds).toEqual(['P4', 'P7']);
    const station = hotel([{ edgeIndex: 0, rowWidthM: 10 }], true);
    expect(p7(station)).toEqual([]);
    expect(station.summary.failedRuleIds).toEqual([]);
  });

  it('leaves a condo alone, and shows in analyze too', () => {
    expect(checked(check({ ...RECT_40x60, zone: 'พ.5', volumes: [box(6, 6, 34, 26, 0, 33.3)] })).lines.some((l) => l.ruleId === 'P7')).toBe(false);
    const r = ok(analyze({ ...RECT_40x60, zone: 'พ.5', buildingType: 'hotel', hotelRooms: 200 }));
    const lines = r.eligibility.filter((l) => l.ruleId === 'P7');
    expect(lines.map((l) => l.result)).toEqual(['PASS', 'NOT_CHECKED', 'NOT_CHECKED']);
  });
});

// rules.ts is kept in step with research/rules.json by hand: the JSON's nested params do not fit
// RuleRecord. This test is the tripwire for the numbers the engine uses.
describe('rule table agrees with research/rules.json', () => {
  const json = JSON.parse(readFileSync(new URL('../../research/rules.json', import.meta.url), 'utf8')) as { id: string; status: string; params: Record<string, any>; thai_quote: string; source_url: string }[];
  const byId = new Map(json.map((r) => [r.id, r]));
  const j = (id: string) => byId.get(id)!.params;

  it('has every rule ID of rules.json except P5, which is the พ.5 row of the use table', () => {
    expect(json.map((r) => r.id).filter((id) => !(id in RULES))).toEqual(['P5']);
  });

  it('carries the status of every rule in rules.json, its Thai text and its numbers', () => {
    for (const rule of json) {
      if (rule.id === 'P5') continue;
      const mine: RuleRecord = RULES[rule.id as RuleId];
      // One named exception: the M55-45/46 row states the engine's choice (the limit of every road), which RULES C5 marks UNVERIFIED. The MR 55 text itself is confirmed.
      expect(mine.status, rule.id).toBe(rule.id === 'M55-45/46' ? 'UNVERIFIED' : rule.status.split(/[ (;]/)[0]);
      // A status with a caveat in rules.json ("CONFIRMED (table); UNVERIFIED (…)") carries the caveat in the note the UI shows.
      const caveat = /UNVERIFIED|not modelled/i.exec(rule.status.slice(rule.status.indexOf(' ') + 1))?.[0];
      if (rule.status.includes(' ') && caveat) expect(mine.statusNote?.toLowerCase(), rule.id).toContain(caveat.toLowerCase());
      if (rule.id.startsWith('M33-') || rule.id.startsWith('PK') || ['P2b', 'P3b', 'P6', 'P7'].includes(rule.id)) expect(mine.source.thai, rule.id).toBe(rule.thai_quote);
    }
    for (const zone of Object.keys(ZONES) as ZoneId[]) {
      expect([ZONES[zone].far, ZONES[zone].osrPercent]).toEqual([j('P1').far_by_zone[zone], j('P2').osr_pct_by_zone[zone]]);
    }
    expect(RULES.P2b.params.permeableShare).toBe(j('P2b').permeable_share_of_open_space_min);
    expect(RULES.P6.params.maxBonusPercent).toBe(j('P6').cap_total_pct_of_far);
    expect([RULES['M33-1'].params.highRiseFromM, RULES['M33-1'].params.extraLargeFromM2]).toEqual([j('M33-1').high_rise_m, j('M33-1').extra_large_m2]);
    const m2 = RULES['M33-2'].params;
    expect([m2.minFrontageM, m2.minRoadM, m2.largeProjectRoadM]).toEqual([j('M33-2').side_min_m, j('M33-2').road_min_m, j('M33-2').road_min_m_if_gfa_over_30000]);
    expect(RULES['M33-3'].params.roadWidthM).toBe(j('M33-3').carriageway_width_min_m);
    expect(RULES['M33-4'].params.distanceM).toBe(j('M33-4').distance_m);
    expect(RULES['M33-5'].params.maxFar).toBe(j('M33-5').far_max);
    expect([RULES['M33-6'].params.residentialPercent, RULES['M33-6'].params.otherPercent]).toEqual([j('M33-6').residential_pct, j('M33-6').other_pct]);
    const pk = RULES.PK2.params;
    const hotel = j('PK2').hotel;
    expect([pk.condoCarsPerUnit, RULES.PK1.params.condoUnitMinM2]).toEqual([j('PK2').condo.per_unit, j('PK2').condo.units_min_m2]);
    expect([pk.hotelFirstRooms, pk.hotelFirstCars, pk.hotelRoomsPerCar, pk.hotelLargeRoomsPerCar]).toEqual([hotel.rooms_le_100.first_rooms, hotel.rooms_le_100.first_cars, hotel.rooms_le_100.then_rooms_per_car, hotel.rooms_gt_100.then_rooms_per_car]);
    expect([pk.officeM2PerCar, pk.commercialM2PerCar]).toEqual([j('PK2').office_m2_per_car, j('PK2').commercial_building_m2_per_car]);
    expect(RULES.PK3.params.largeBuildingM2PerCar).toBe(j('PK3').large_building_m2_per_car);
    const p7 = RULES.P7.params;
    const tiers = j('P7').tiers;
    expect([p7.cond1FrontageM, p7.cond2FrontageM, p7.cond3FrontageM]).toEqual([tiers[1].frontage_min_m, tiers[2].frontage_min_m, tiers[3].frontage_min_m]);
    expect([p7.cond1WithinM, p7.cond2WithinM, p7.cond3WithinM]).toEqual([tiers[1].plot_within_m_of_road_edge, tiers[2].plot_within_m_of_road_edge, tiers[3].plot_within_m_of_road_edge]);
    expect([RULES.P4.params.cond1RowM, RULES.P4.params.cond2RowM, RULES.P4.params.cond3RowM]).toEqual([tiers[1].row_min_m, tiers[2].row_min_m, tiers[3].row_min_m]);
  });

  it('carries the พ.5 and ย.10 use rows', () => {
    const cellOf = (zone: 'P4' | 'P5', use: string, over: boolean) => {
      const row = j(zone).rows.find((r: any) => r.use === use && (use === 'condo' || (over ? 'rooms_over' in r || 'area_over_m2' in r : 'rooms_max' in r || 'area_max_m2' in r)));
      return row.cond === null ? 'allowed' : Number(row.cond);
    };
    for (const [zone, key] of [['ย.10', 'P4'], ['พ.5', 'P5']] as const) {
      const mine = P4_TABLE[zone]!;
      expect([mine.condo, mine['hotel-small'], mine['hotel-large'], mine['commercial-small'], mine['commercial-large'], mine['office-large']], zone).toEqual([
        cellOf(key, 'condo', false), cellOf(key, 'hotel', false), cellOf(key, 'hotel', true), cellOf(key, 'commercial', false), cellOf(key, 'commercial', true), cellOf(key, 'office', true),
      ]);
    }
  });
});

describe('checker lines say where and cite their clause', () => {
  // 40 × 60 m plot, road on the south edge (edge 0).
  const metres = toXY;
  const run = (volumes: Volume[]) => {
    const r = check({ ...RECT_40x60, volumes });
    if (r.status !== 'checked') throw new Error('not checked');
    return (id: string) => r.lines.find((l) => l.ruleId === id)!;
  };

  it('a setback line runs from the volume to the edge it is nearest', () => {
    // 2 m from the east edge (edge 1), which must be 6 m under M33-4.
    const line = run([box(10, 10, 38, 40, 0, 26.9)])('M33-4');
    expect(line.result).toBe('FAIL');
    expect(line.measured).toBeCloseTo(2, 3);
    expect(line.where).toMatchObject({ kind: 'segment', volumeIndex: [0], edgeIndex: 1, z: 0 });
    const [onVolume, onEdge] = line.where!.lonLat.map(metres);
    expect(onVolume![0]).toBeCloseTo(38, 2);
    expect(onEdge![0]).toBeCloseTo(40, 2);
    expect(onEdge![1]).toBeCloseTo(onVolume![1]!, 2);
  });

  it('B49 points at the spot nearest the road, at the height of the volume top', () => {
    // 6 m back from a 12 m road allows 36 m. A top at 39.7 m fails at the front face.
    const line = run([box(6, 6, 34, 40, 0, 39.7)])('B49');
    expect(line.result).toBe('FAIL');
    expect(line.where).toMatchObject({ kind: 'point', z: 39.7, volumeIndex: [0], edgeIndex: 0 });
    expect(metres(line.where!.lonLat[0]!)[1]).toBeCloseTo(6, 2);
  });

  it('the gap line joins the nearest points of the two buildings', () => {
    const line = run([box(6, 10, 18, 40, 0, 26.9), box(21, 10, 34, 40, 0, 26.9)])('M33-3');
    expect(line).toMatchObject({ result: 'FAIL', required: 6 });
    expect(line.measured).toBeCloseTo(3, 3);
    expect(line.where).toMatchObject({ kind: 'gap', volumeIndex: [0, 1] });
    const [a, b] = line.where!.lonLat.map(metres);
    expect([a![0], b![0]].map((x) => Math.round(x! * 100) / 100)).toEqual([18, 21]);
    expect(a![1]).toBeCloseTo(b![1]!, 2);
  });

  it('carries the clause and the Thai text of the rule table, and nothing for lines that measure no place', () => {
    const line = run([box(10, 10, 30, 40, 0, 26.9)]);
    expect(line('M33-4')).toMatchObject({ clause: RULES['M33-4'].source.clause, thaiQuote: RULES['M33-4'].source.thai, sourceUrl: RULES['M33-4'].source.url });
    expect(line('M33-4').thaiQuote).toBeTruthy();
    expect(line('PLOT')).toMatchObject({ clause: null, thaiQuote: null });
    expect(line('PLOT').where).toBeUndefined();
    expect(line('P1').where).toBeUndefined();
    expect(line('M33-3').where).toBeUndefined();
  });
});
