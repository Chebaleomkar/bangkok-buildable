// Brief 15: what the engine tells a client. Every string it returns is walked for internal names,
// and the lines the legal audit asked for are pinned.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as engine from '../src';
import { analyze, check, generateDesigns, ruleCosts, RULES, type CheckInput, type EngineInput, type LonLat, type Volume } from '../src';
import { box, RECT_40x60, rectangle, ring } from './fixtures';

const ok = (r: ReturnType<typeof analyze>) => {
  if (r.status !== 'ok') throw new Error(`expected ok, got ${r.status}`);
  return r;
};
const checked = (r: ReturnType<typeof check>) => {
  if (r.status !== 'checked') throw new Error('not checked');
  return r;
};
const demoRing = (JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8')) as { features: { geometry: { coordinates: LonLat[][] } }[] }).features[0]!.geometry.coordinates[0]!;
/** The demo plot as reviewers load it: พ.5 (2013 plan), condo, Sukhumvit on edge I at 31 m. */
const DEMO: EngineInput = { plot: demoRing, roads: [{ edgeIndex: 8, rowWidthM: 31 }], zone: 'พ.5', buildingType: 'condo' };
const NARROW_ROAD: EngineInput = { ...RECT_40x60, plot: ring(rectangle(0, 0, 26, 80)), roads: [{ edgeIndex: 0, rowWidthM: 6 }] };
const BIG_12M: EngineInput = { ...RECT_40x60, plot: ring(rectangle(0, 0, 250, 250)), zone: 'พ.5' };
const tower = box(8, 8, 32, 40, 0, 36.5);

describe('client-facing text', () => {
  const strings: [string, string][] = [];
  /** Rule IDs and codes travel in fields of their own. Links are addresses, not prose. */
  const notProse = /url$|^(id|key|kind|code|reason|sameAs|emptiedBy|status|result|stoppedBy|buildingClass|heightClass|role|unit|comparison)$|ruleIds?$|_IDS$/i;
  const collect = (value: unknown, path: string, seen = new Set<unknown>()) => {
    if (typeof value === 'string') strings.push([path, value]);
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    for (const [key, child] of Object.entries(value)) if (!notProse.test(key)) collect(child, `${path}.${key}`, seen);
  };
  const inputs: Record<string, EngineInput> = {
    demo: DEMO,
    demoNoCaps: { ...DEMO, enabledRules: engine.RULE_IDS.filter((id) => id !== 'P1' && id !== 'M33-5') },
    // A large hotel on an 11 m road fails its use condition, so the adapted tower and courtyard are not drawn.
    demoHotel: { ...DEMO, roads: [{ edgeIndex: 10, rowWidthM: 11 }], buildingType: 'hotel', hotelRooms: 200 },
    rectangle: { ...RECT_40x60, zone: 'พ.5' },
    lowRiseOnly: NARROW_ROAD,
    gfaCapped: BIG_12M,
    twoRoads: { ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 6 }, { edgeIndex: 1, rowWidthM: 8 }] },
    sliver: { ...RECT_40x60, plot: ring(rectangle(0, 0, 5, 80)) },
    hotel: { ...RECT_40x60, zone: 'ย.8', buildingType: 'hotel', hotelRooms: 200, roads: [{ edgeIndex: 0, rowWidthM: 6 }] },
    office: { ...RECT_40x60, zone: 'พ.5', buildingType: 'office' },
    commercial: { ...RECT_40x60, zone: 'ย.10', buildingType: 'commercial' },
    unmodelledZone: { ...RECT_40x60, zone: 'ส' as EngineInput['zone'] },
    badRoad: { ...RECT_40x60, roads: [{ edgeIndex: 2, rowWidthM: -1 }] },
    lostRoad: { ...RECT_40x60, plot: ring([[0, 0], [0, 0], [40, 0], [40, 60], [0, 60]]), roads: [{ edgeIndex: 0, rowWidthM: 12 }, { edgeIndex: 1, rowWidthM: 12 }] },
  };
  // Volumes that reach every note the checker writes: a tower and a second building 4 m away, one
  // corner inside the cut-off of two narrow roads, one part outside the plot, an unnamed part, a small house.
  const volumeSets: Record<string, Volume[]> = {
    towerAlone: [tower],
    twoBuildings: [{ ...box(6, 6, 18, 40, 0, 36.5), name: 'tower' }, { ...box(22, 6, 34, 40, 0, 7.7), name: 'slab 2' }],
    cornerAndOutside: [box(38, 0.5, 45, 20, 0, 7.7), box(10, 10, 30, 30, 0, 7.7)],
    smallHouse: [box(3, 3, 17, 26, 0, 9.6)],
    badVolume: [{ polygon: ring(rectangle(0, 0, 0, 0)), baseZ: 0, topZ: 3 }],
  };
  collect(Object.fromEntries(Object.entries(engine).filter(([, v]) => typeof v !== 'function')), 'exports');
  for (const [name, input] of Object.entries(inputs)) {
    const analysis = analyze(input);
    collect(analysis, `${name}.analyze`);
    collect(generateDesigns(input, analysis), `${name}.designs`);
    collect(ruleCosts(input), `${name}.costs`);
    for (const [set, volumes] of Object.entries(volumeSets)) collect(check({ ...input, volumes }), `${name}.check.${set}`);
  }
  const offenders = (pattern: RegExp) => [...new Set(strings.filter(([, text]) => pattern.test(text)).map(([path, text]) => `${path}: ${text}`))];

  it('walks the notes it is meant to: tightest cases, the corner cut-off, a part outside, a gap, a bad volume, both access limits', () => {
    const all = strings.map(([, text]) => text).join('\n');
    for (const phrase of ['Tightest case:', 'at the corner of edges A and B', 'outside the plot', 'the buildings of tower and slab 2', 'Part 1: the footprint has no area', 'Exempt (small residential)', 'so this shows the largest building under 23 m', 'floor area is capped at 30,000 m²', 'is not modelled. This tool models Y.5', 'Road width on edge C', 'Edge A has no length', 'so this design goes past those floor area limits', 'and the adapted form (Tower on podium (slender)) fails', 'so the tower is slender', 'so the block is an L']) {
      expect(all, phrase).toContain(phrase);
    }
    expect(strings.length).toBeGreaterThan(5000);
  });

  it('never names an internal file, a research note, a ruling or an internal ID', () => {
    expect(offenders(/RULES|research\/|\.md|\.ts|\.json|ASSUMPTION \(|\bA\d\b|\bP3b\b/)).toEqual([]);
  });

  it('names edges by letter and volumes by name, never by index', () => {
    expect(offenders(/\bedges? \d|\bvolumes? \d/i)).toEqual([]);
  });

  it('keeps to plain words: no "binding", "height plane" or "envelope"', () => {
    expect(offenders(/\bbinding\b|height plane|\benvelope\b/i)).toEqual([]);
  });
});

describe('requirements the checker does not measure are lines of their own', () => {
  const lines = (volumes: Volume[], input: Omit<CheckInput, 'volumes'> = { ...RECT_40x60, zone: 'พ.5' }) => checked(check({ ...input, volumes })).lines;

  it('a single high-rise shows the 6 m fire road, the connecting road and the 12 m vacant strip as not checked', () => {
    const unmeasured = lines([tower]).filter((l) => l.notChecked);
    expect(unmeasured.map((l) => [l.ruleId, l.label, l.result, l.pass, l.measured])).toEqual([
      ['M33-3', '6 m fire road all round the building: not checked', 'INFO', null, null],
      ['P2b', RULES.P2b.label, 'INFO', null, null],
      ['M33-2', 'Access road continues to another public road: not checked', 'INFO', null, null],
      ['M33-2', '12 m vacant strip from the road to the building: not checked', 'INFO', null, null],
      ['M33-8', RULES['M33-8'].label, 'INFO', null, null],
    ]);
  });

  it('a building under both thresholds has none of the high-rise lines', () => {
    expect(lines([box(8, 8, 32, 40, 0, 7.7)]).filter((l) => l.notChecked).map((l) => l.ruleId)).toEqual(['P2b']);
  });

  it('the M33-1 lines are measured classifications: INFO with a measured value, never marked not checked', () => {
    const m331 = lines([tower]).filter((l) => l.ruleId === 'M33-1');
    expect(m331.map((l) => [l.result, l.notChecked ?? false, l.measured !== null])).toEqual([['INFO', false, true], ['INFO', false, true]]);
  });

  it('an INFO line neither passes nor fails, and only FAIL lines fail the design', () => {
    const result = checked(check({ ...RECT_40x60, zone: 'พ.5', volumes: [tower] }));
    for (const l of result.lines) expect(l.pass, l.label).toBe(l.result === 'FAIL' ? false : l.result === 'INFO' ? null : true);
    expect(result.summary.failedRuleIds).toEqual(result.lines.filter((l) => l.result === 'FAIL').map((l) => l.ruleId));
  });

  it('analyze lists the same three as NOT_CHECKED after the measured M33-2 line', () => {
    const e = ok(analyze({ ...RECT_40x60, zone: 'พ.5' })).eligibility.filter((l) => l.ruleId.startsWith('M33-'));
    expect(e.map((l) => [l.ruleId, l.result])).toEqual([['M33-2', 'PASS'], ['M33-2', 'NOT_CHECKED'], ['M33-2', 'NOT_CHECKED'], ['M33-3', 'NOT_CHECKED']]);
    expect(e[0]!.requirement).toBe('A plot side at least 12 m long on a road with right of way of at least 10 m');
  });

  it('a low-rise-only plot still has its M33-2 line, failing with the reason', () => {
    const r = ok(analyze(NARROW_ROAD));
    expect(r.regime?.kind).toBe('low-rise-only');
    expect(r.eligibility.filter((l) => l.ruleId === 'M33-2')).toMatchObject([{ result: 'FAIL', pass: false, finding: 'No road here has a right of way of at least 10 m (widest 6 m). The building shown is kept under 23 m and 10,000 m², where this rule does not apply' }]);
  });
});

describe('citations, statuses and the use table', () => {
  it('PK1 cites the large-building definition as ข้อ ๕ (๑๐๑)', () => {
    expect(RULES.PK1.source.clause).toBe('ข้อ ๘๓; ข้อ ๕ (๑๐๑)');
  });

  it('M55-45/46 is UNVERIFIED and says the tool is stricter than the national rule', () => {
    expect(RULES['M55-45/46'].status).toBe('UNVERIFIED');
    expect(RULES['M55-45/46'].statusNote).toContain('stricter than the national rule');
  });

  it('B50 states the conflict with the national rule in plain words', () => {
    expect(RULES.B50.status).toBe('CONFIRMED');
    expect(RULES.B50.statusNote).toContain('Ministerial Regulation No. 55 has no such exemption; we apply the stricter where both bind');
  });

  it('P4 says how the 500 m is measured and what the size band is taken on', () => {
    expect(RULES.P4.statusNote).toContain('boundary of the station platform (clause 37, confirmed)');
    expect(RULES.P4.statusNote).toContain('The law says operating area');
    expect(RULES.P4.source.clause).toContain('ข้อ ๒๒');
  });

  it('labels: any one floor, right of way, whole building', () => {
    expect(RULES['M33-1'].label).toContain('or on any one floor');
    expect(RULES['M33-2'].label).toContain('right of way 10 m');
    expect(RULES['M33-4'].appliesTo).toContain('whole building');
  });

  it('an office of 10,000 m² or less in พ.5 (2013 plan) is allowed from a sourced row, in analyze and in check', () => {
    // 20 × 30 m at FAR 10 is at most 6,000 m².
    const input: EngineInput = { ...RECT_40x60, plot: ring(rectangle(0, 0, 20, 30)), zone: 'พ.5', buildingType: 'office' };
    const p4 = ok(analyze(input)).eligibility.find((l) => l.ruleId === 'P4')!;
    expect(p4).toMatchObject({ result: 'PASS', unverifiedAllowed: false });
    expect(p4.finding).toBe('Allowed. The size band (up to 10,000 m²) is taken on the floor area above ground. The law says operating area, which also counts space used below ground and outdoors');
    const line = checked(check({ ...input, volumes: [box(3, 3, 17, 27, 0, 7.7)] })).lines.find((l) => l.ruleId === 'P4')!;
    expect(line.result).toBe('PASS');
    expect(line.note).toContain('The law says operating area');
  });

  it('the same office in ย.10 (2013 plan) is allowed from the sourced clause 17 row', () => {
    const p4 = ok(analyze({ ...RECT_40x60, plot: ring(rectangle(0, 0, 20, 30)), buildingType: 'office' })).eligibility.find((l) => l.ruleId === 'P4')!;
    expect(p4).toMatchObject({ result: 'PASS', unverifiedAllowed: false });
  });
});

describe('floor area and parking wording', () => {
  const input: EngineInput = { ...RECT_40x60, zone: 'พ.5' };
  const statementOf = (i: EngineInput, market?: { unitSizeM2: number }) => generateDesigns(i, analyze(i), { market })[3]!.areaStatement;

  it('says every roofed floor counts and takes no exemption; the basement car park is an unsourced assumption', () => {
    const notes = statementOf(input).notes.join(' ');
    expect(notes).toContain('counts every roofed floor above ground, parking floors included. No exemption is taken.');
    expect(notes).toContain('Assumption, unsourced: all required parking is in a basement');
    expect(notes).not.toMatch(/after any exemptions|does not count|outside the GFA/);
  });

  it('condo parking says the 60 m² test is per unit and one size stands in for all', () => {
    expect(statementOf(input).parking.basis).toContain('units under 60 m² need no parking. The test is per unit, and every unit is taken at the one size given (40 m²), so no unit counts');
    expect(statementOf(input, { unitSizeM2: 70 }).parking.basis).toContain('1 per unit of 60 m² or more. The test is per unit, and every unit is taken at the one size given (70 m²)');
  });

  it('commercial parking states the 1 per 60 m² assumption and the department-store rate', () => {
    expect(statementOf({ ...input, buildingType: 'commercial' }).parking.basis).toContain('1 per 60 m² of floor area, assuming a commercial building. A department store would need 1 per 20 m²');
  });

  it('with both floor-area-ratio rules off there is no allowed FAR; with either on there is', () => {
    const off = (ids: string[]): EngineInput => ({ ...input, enabledRules: engine.RULE_IDS.filter((id) => !ids.includes(id)) });
    expect(statementOf(off(['P1', 'M33-5'])).farAllowed).toBeNull();
    expect(ok(analyze(off(['P1', 'M33-5']))).budgets.farAllowed).toBeNull();
    expect(statementOf(off(['P1'])).farAllowed).toBe(10);
    expect(statementOf(input).farAllowed).toBe(10);
    expect(statementOf({ ...input, zone: 'ย.10' }).farAllowed).toBe(8);
  });
});

describe('a zone with no rows is refused', () => {
  it('returns the refusal with its note, and no designs', () => {
    const input = { ...RECT_40x60, zone: 'ส' as EngineInput['zone'] };
    const r = analyze(input);
    expect(r).toMatchObject({ status: 'invalid', refusal: { kind: 'zone-not-modelled', zone: 'ส' } });
    if (r.status !== 'invalid') throw new Error('expected a refusal');
    expect(r.refusal!.note).toBe('Public and institutional land S (2013 plan) is not modelled. This tool models Y.5, Y.6, Y.7, Y.8, Y.9, Y.10, P.3, P.4, P.5 of the 2013 plan, so it shows no floor area limit, no buildable volume and no designs for this plot.');
    expect(r.errors[0]).toMatchObject({ code: 'unknown-zone', message: r.refusal!.note });
    expect(generateDesigns(input, r)).toEqual([]);
    expect(ruleCosts(input)).toEqual([]);
  });

  it('other invalid inputs carry no refusal', () => {
    expect(analyze({ ...RECT_40x60, roads: [] })).not.toHaveProperty('refusal');
  });
});

describe('design volumes carry the names the notes use', () => {
  it('twin slabs are "slab 1" and "slab 2", and the notes of their check use those names', () => {
    const input: EngineInput = { ...RECT_40x60, zone: 'พ.5' };
    const twin = generateDesigns(input, analyze(input))[1]!;
    expect(twin.volumes.map((v) => v.name)).toEqual(['slab 1', 'slab 2']);
    expect(twin.check.lines.find((l) => l.ruleId === 'M33-4')!.note).toMatch(/^Tightest case: slab [12] \(building top [\d.]+ m\) to edge [A-D]\.$/);
  });
});

describe('designs follow the floor area budget of the analysis (QA)', () => {
  const off = (ids: string[]): EngineInput => ({ ...DEMO, enabledRules: engine.RULE_IDS.filter((id) => !ids.includes(id)) });
  const maxArea = (input: EngineInput) => {
    const analysis = ok(analyze(input));
    return { analysis, design: generateDesigns(input, analysis)[3]! };
  };

  it('with the caps on, the max floor area design stops at the zone cap', () => {
    const { analysis, design } = maxArea(DEMO);
    expect(design.check.summary.gfaM2).toBeCloseTo(analysis.budgets.farCapM2, 0);
    expect(design.check.summary.pass).toBe(true);
  });

  it('with both floor-area-ratio rules off it grows toward the envelope, and the checker still fails the two caps', () => {
    const { analysis, design } = maxArea(off(['P1', 'M33-5']));
    expect(analysis.budgets.maxGfaM2).toBe(Infinity);
    expect(design.check.summary.gfaM2).toBeGreaterThan(0.95 * analysis.budgets.envelopeAreaM2);
    expect(design.check.summary.gfaM2).toBeLessThanOrEqual(analysis.budgets.envelopeAreaM2 + 1e-6);
    // The checker has no switches: its verdict on the two caps stands, and the design says why it goes past them.
    expect(design.check.summary).toMatchObject({ pass: false, failedRuleIds: ['P1', 'M33-5'] });
    expect(design.notes.at(-1)).toBe('You switched off "floor area limit of the zone (total floor area divided by plot area)" and "floor area limit for high-rise and extra-large buildings", so this design goes past those floor area limits. The checklist still tests every rule and shows the failure.');
    expect(design.areaStatement.farAllowed).toBeNull();
  });

  it('with only P1 off, the other cap still holds the design', () => {
    // P1 off leaves M33-5, which is the same 10 : 1 in พ.5 (2013 plan): the design stays at the cap and passes.
    const { analysis, design } = maxArea(off(['P1']));
    expect(design.check.summary.gfaM2).toBeLessThanOrEqual(analysis.budgets.m33_5CapM2 + 1e-6);
    expect(design.check.lines.find((l) => l.ruleId === 'M33-5')!.result).toBe('PASS');
  });
});
