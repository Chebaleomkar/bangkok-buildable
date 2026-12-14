import { describe, expect, it } from 'vitest';
import { analyze, check, ruleCosts, RULE_IDS, RULES, type CheckResult, type EngineInput, type EngineResult, type RuleId } from '../src';
import { box, pointToSegment, RECT_40x60, rectangle, ring, slabVolumes, toXY, type XY } from './fixtures';

type Ok = Extract<EngineResult, { status: 'ok' }>;
const ok = (r: EngineResult): Ok => {
  if (r.status !== 'ok') throw new Error(`expected ok, got ${r.status}: ${JSON.stringify(r.status === 'invalid' ? r.errors : r.message)}`);
  return r;
};
const checked = (r: CheckResult) => {
  if (r.status !== 'checked') throw new Error(`expected checked, got ${JSON.stringify(r.errors)}`);
  return r;
};
const without = (...ids: RuleId[]) => RULE_IDS.filter((id) => !ids.includes(id));

/** The rows that measure geometry. The budget rows cannot pass for a full envelope: it holds more floor area than FAR allows. */
const GEOMETRY_ROWS = ['PLOT', 'B49', 'B50', 'B51', 'M55-50', 'B54', 'B55', 'M33-4', 'M33-3', 'M55-48'];

describe('1. rectangle 40 × 60 m, one road edge (ROW 12 m), ย.10 (2013 plan), condo', () => {
  // Plot: x 0..40 along the road (edge 0, y = 0), y 0..60 deep. Area 2,400 m².
  // P1: FAR 8 × 2,400 = 19,200 m². M33-5: 10 × 2,400 = 24,000 m². Max GFA = 19,200 m² (P1 binds).
  // 19,200 ≥ 10,000, so a full build is extra-large (M33-1) and M33-4 (6 m) applies to every edge
  // at every storey. B50 on a 12 m road asks 12 / 10 = 1.2 m and B55 asks 1 or 2 m: both smaller.
  //   Setback footprint: x 6..34, y 6..54 = 28 × 48 = 1,344 m².
  // B49: a storey with top z must keep y ≥ z/2 − 12. That passes 6 m once z > 36.
  //   Storey tops: z_k = 4.5 + 3.2 (k − 1). z_10 = 33.3, z_11 = 36.5.
  //   Storeys 1..10: 1,344 m² each.
  //   Storeys k ≥ 11: 28 × (54 − (z_k/2 − 12)) = 28 × (66 − z_k/2).
  //     k = 11: z 36.5 → 28 × 47.75 = 1,337.0      k = 12: z 39.7 → 28 × 46.15 = 1,292.2
  //     k = 13: z 42.9 → 28 × 44.55 = 1,247.4      k = 14: z 46.1 → 28 × 42.95 = 1,202.6
  //     k = 15: z 49.3 → 28 × 41.35 = 1,157.8
  //     k = 40: z 129.3 → 28 × 1.35 = 37.8 (≥ 30 m² but only 1.35 m deep)
  //   Height cutoff: a 3 m circle must fit (assumption), so the depth 66 − z/2 must be ≥ 3,
  //     z ≤ 126. k = 38: z 122.9, depth 4.55, 127.4 m². k = 39: z 126.1, depth 2.95 → stop.
  //     Last storey 38, envelope height 122.9 m.
  //   Sum of slabs: 10 × 1,344 = 13,440; storeys 11..38 are 28 terms with z from 36.5 to 122.9,
  //     Σz = 28 × (36.5 + 122.9) / 2 = 2,231.6, so Σ = 28 × (28 × 66 − 2,231.6 / 2) = 20,501.6.
  //     Total 33,941.6 m². Volume = 1,344 × 4.5 + 3.2 × (33,941.6 − 1,344) = 110,360.32 m³.
  //   Running total: 13,440 → 14,777 → 16,069.2 → 17,316.6 → 18,519.2 → 19,677 at storey 15,
  //     so the 19,200 m² cap is reached in storey 15.
  // Open space at max GFA (RULES C1): P2 4% × 19,200 = 768; B52 30% × 2,400 = 720;
  //   M55-33 30% × 1,344 = 403.2. Required 768 m², P2 binds. Ground slab leaves 2,400 − 1,344 = 1,056 m².
  const r = ok(analyze(RECT_40x60));
  const area = (storey: number) => r.slabs[storey - 1]!.areaM2;

  it('applies the extra-large regime and says so', () => {
    expect(r.sizeRegime.extraLarge).toBe(true);
    expect(r.zone.label).toBe('Residential zone Y.10 (2013 plan)');
  });

  it('matches the hand-computed per-storey footprints within 0.5 m²', () => {
    for (let k = 1; k <= 10; k++) expect(Math.abs(area(k) - 1344)).toBeLessThan(0.5);
    const expected: Record<number, number> = { 11: 1337.0, 12: 1292.2, 13: 1247.4, 14: 1202.6, 15: 1157.8, 38: 127.4 };
    for (const [k, a] of Object.entries(expected)) expect(Math.abs(area(Number(k)) - a)).toBeLessThan(0.5);
    for (let k = 11; k <= 38; k++) expect(Math.abs(area(k) - 28 * (66 - (4.5 + 3.2 * (k - 1)) / 2))).toBeLessThan(0.5);
  });

  it('cuts off at storey 38, 122.9 m', () => {
    expect(r.slabs).toHaveLength(38);
    expect(r.envelopeHeightM).toBeCloseTo(122.9, 6);
    expect(r.stoppedBy).toBe('no-usable-floor');
    expect(Math.abs(r.budgets.envelopeAreaM2 - 33941.6)).toBeLessThan(0.5);
    expect(Math.abs(r.envelopeVolumeM3 - 110360.32)).toBeLessThan(2);
  });

  it('gives max GFA 19,200 m², bound by P1, reached in storey 15', () => {
    expect(r.budgets.plotAreaM2).toBeCloseTo(2400, 3);
    expect(r.budgets.farCapM2).toBeCloseTo(19200, 2);
    expect(r.budgets.m33_5CapM2).toBeCloseTo(24000, 2);
    expect(r.budgets.maxGfaM2).toBeCloseTo(19200, 2);
    expect(r.budgets.gfaBindingRuleIds).toEqual(['P1']);
    expect(r.budgets.achievableGfaM2).toBeCloseTo(19200, 2);
    expect(r.budgets.storeyReachingCap).toBe(15);
    expect(Math.abs(r.floorTable[13]!.cumulativeAreaM2 - 18519.2)).toBeLessThan(0.5);
    expect(r.floorTable[13]!.withinGfaCap).toBe(true);
    expect(r.floorTable[14]!.withinGfaCap).toBe(false);
  });

  it('computes open space under all three denominators and reports P2 as binding', () => {
    const rows = Object.fromEntries(r.budgets.openSpace.byRule.map((row) => [row.ruleId, row.requiredM2]));
    expect(rows.P2).toBeCloseTo(768, 2);
    expect(rows['B52(1)/(2)']).toBeCloseTo(720, 2);
    expect(Math.abs(rows['M55-33']! - 403.2)).toBeLessThan(0.5);
    expect(r.budgets.openSpace.requiredM2).toBeCloseTo(768, 2);
    expect(r.budgets.openSpace.bindingRuleIds).toEqual(['P2']);
    expect(Math.abs(r.budgets.openSpace.providedAtFullCoverageM2 - 1056)).toBeLessThan(0.5);
  });

  it('names the rule that sets each edge distance', () => {
    const ground = r.slabs[0]!.setbacks;
    expect(ground.map((s) => s.distanceM)).toEqual([6, 6, 6, 6]);
    expect(ground.every((s) => s.ruleIds.includes('M33-4'))).toBe(true);
    const storey15 = r.slabs[14]!.setbacks.find((s) => s.edgeIndex === 0)!;
    expect(storey15.ruleIds).toEqual(['B49']);
    expect(storey15.distanceM).toBeCloseTo(49.3 / 2 - 12, 6);
  });

  // Standard regime, forced. M55-50, B54 and B55 read the height of the whole building (brief 09,
  // ruling 2), so every storey of a building keeps the same distances and each height band is a
  // building of its own (road edge: B50 1.2 m, then B55 2 m for a building over 15 m):
  //   building ≤ 9 m   (2 storeys): sides 2, rear 2, road 1.2 → 36 × 56.8 = 2,044.8 × 2 =  4,089.6
  //   building 9–15 m  (4 storeys): sides 3, rear 3, road 1.2 → 34 × 55.8 = 1,897.2 × 4 =  7,588.8
  //   building 15–23 m (6 storeys): sides 3, rear 3, road 2   → 34 × 55   = 1,870.0 × 6 = 11,220.0
  // The 6-storey building holds the most, so it is the envelope. Storey 7 tops out at 23.7 m. That
  // would make the building a high-rise and put M33-4's 6 m on every storey (Ruling 1), so it ends at storey 6.
  it('keeps one footprint on every storey and stops below 23 m when the project is not extra-large', () => {
    const std = ok(analyze({ ...RECT_40x60, assumptions: { sizeRegime: 'standard' } }));
    const expected = [1870, 1870, 1870, 1870, 1870, 1870];
    expect(std.slabs).toHaveLength(6);
    expected.forEach((a, i) => expect(Math.abs(std.slabs[i]!.areaM2 - a)).toBeLessThan(0.5));
    expect(std.slabs[0]!.setbacks.map((d) => [d.edgeIndex, d.distanceM, d.ruleIds])).toEqual([[0, 2, ['B55']], [1, 3, ['M55-50', 'B54']], [2, 3, ['M55-50', 'B54']], [3, 3, ['M55-50', 'B54']]]);
    expect(std.slabs.map((s) => s.heightClass)).toEqual(['up-to-9m', 'up-to-9m', '9-to-23m', '9-to-23m', '9-to-23m', '9-to-23m']);
    expect(std.stoppedBy).toBe('high-rise-threshold');
    expect(std.sizeRegime.gfaHeldBelowExtraLarge).toBe(true);
    expect(std.budgets.maxGfaM2).toBe(10000);
    expect(std.budgets.gfaBindingRuleIds).toEqual(['M33-1']);
  });
});

describe('2. concave plots: setbacks follow every edge', () => {
  // L: 60 × 60 with the 30 × 30 top-right corner removed. Area 2,700 m², FAR cap 21,600 → extra-large, 6 m everywhere.
  //   Bottom arm x 6..54, y 6..24 = 864. Left arm x 6..24, y 24..54 = 540.
  //   At the reflex corner (30,30) the forbidden zone is a quarter disc of radius 6, not a square:
  //   the 6 × 6 square x 24..30, y 24..30 keeps 36 − 9π = 7.73. Total 1,411.73 m².
  const L: XY[] = [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]];
  // U: 60 × 50 with a 20 × 30 notch cut from the top. Area 2,400 m² → extra-large, 6 m everywhere.
  //   Bar x 6..54, y 6..14 = 384. Two arms 8 × 30 = 240 each. Two reflex corners add 7.73 each. Total 879.45 m².
  const U: XY[] = [[0, 0], [60, 0], [60, 50], [40, 50], [40, 20], [20, 20], [20, 50], [0, 50]];
  // Small L: 30 × 30 with a 15 × 15 corner removed. Area 675 m², FAR cap 5,400 → not extra-large, classes step.
  const smallL: XY[] = [[0, 0], [30, 0], [30, 15], [15, 15], [15, 30], [0, 30]];

  const cases: [string, XY[], number | null][] = [
    ['L-shaped', L, 864 + 540 + 36 - 9 * Math.PI],
    ['U-shaped', U, 384 + 480 + 2 * (36 - 9 * Math.PI)],
    ['small L, stepped classes', smallL, null],
  ];

  for (const [name, shape, groundArea] of cases) {
    const input: EngineInput = { plot: ring(shape), roads: [{ edgeIndex: 0, rowWidthM: 16 }], zone: 'ย.10', buildingType: 'condo' };
    const r = ok(analyze(input));

    it(`${name}: ground footprint matches the hand area and never exceeds it`, () => {
      expect(r.slabs.length).toBeGreaterThan(2);
      if (groundArea === null) return;
      expect(Math.abs(r.slabs[0]!.areaM2 - groundArea)).toBeLessThan(0.5);
      expect(r.slabs[0]!.areaM2).toBeLessThanOrEqual(groundArea + 1e-6);
    });

    it(`${name}: the checker measures every slab clear of every edge and under the B49 plane`, () => {
      const result = checked(check({ ...input, volumes: slabVolumes(r.slabs) }));
      const geometry = result.lines.filter((l) => GEOMETRY_ROWS.includes(l.ruleId));
      expect(geometry.filter((l) => l.pass === false)).toEqual([]);
      for (const id of ['B50', 'M55-50', 'B54', 'B55', 'B49']) expect(geometry.find((l) => l.ruleId === id)!.result).toBe('PASS');
    });

    it(`${name}: no slab vertex is closer than d_i to edge i (measured in the test, a third way)`, () => {
      let tightest = Infinity;
      for (const slab of r.slabs) {
        for (const polygon of slab.polygons) {
          for (const vertex of polygon[0]!.map(toXY)) {
            shape.forEach((a, i) => {
              const b = shape[(i + 1) % shape.length]!;
              const demand = slab.setbacks.find((s) => s.edgeIndex === i)!;
              // The B49 distance on a road edge is to the line, which is never more than the distance to the segment.
              tightest = Math.min(tightest, pointToSegment(vertex, a, b) - demand.distanceM);
            });
          }
        }
      }
      expect(tightest).toBeGreaterThan(-1e-3);
      expect(tightest).toBeLessThan(0.05);
    });
  }

  it('small L: the storeys under 9 m keep the side distance of the whole building (ruling 2)', () => {
    const r = ok(analyze({ plot: ring(smallL), roads: [{ edgeIndex: 0, rowWidthM: 16 }], zone: 'ย.10', buildingType: 'condo' }));
    expect(r.sizeRegime.extraLarge).toBe(false);
    expect(r.slabs[1]!.heightClass).toBe('up-to-9m');
    expect(r.slabs[2]!.heightClass).toBe('9-to-23m');
    expect(r.envelopeHeightM).toBeGreaterThan(15);
    for (const slab of r.slabs.slice(0, 3)) expect(slab.setbacks.filter((d) => d.edgeIndex !== 0).map((d) => d.distanceM)).toEqual([3, 3, 3, 3, 3]);
    expect(r.slabs[2]!.areaM2).toBeCloseTo(r.slabs[0]!.areaM2, 6);
  });
});

describe('3. sliver plot 5 × 80 m', () => {
  // Road on a 5 m end (edge 0). FAR cap 3,200 m² → not extra-large. Ground storey: M55-50 and B54
  // each ask 2 m from both long sides, leaving a strip 1 m wide. Its area (about 77 m²) is over the
  // 30 m² minimum, but no 3 m circle fits (minimum usable width, an assumption), so nothing is buildable.
  // Switching M55-50 alone off changes nothing because B54 asks the same 2 m. Both off leaves B55's 1 m: a 3 m strip.
  const r = analyze({ plot: ring(rectangle(0, 0, 5, 80)), roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'condo' });

  it('returns "no buildable area" and names the rules', () => {
    expect(r.status).toBe('no-buildable-area');
    if (r.status !== 'no-buildable-area') return;
    expect(r.emptiedBy).toEqual(['M55-50', 'B54']);
    expect(r.message).toContain('M55-50 and B54');
    expect(r.slabs).toEqual([]);
    expect(r.warnings.map((w) => w.code)).toContain('sliver-plot');
  });

  it('is restored by switching those rules off', () => {
    const restored = analyze({ plot: ring(rectangle(0, 0, 5, 80)), roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'condo', enabledRules: without('M55-50', 'B54') });
    expect(restored.status).toBe('ok');
  });
});

describe('4. self-intersecting plot', () => {
  it('is rejected with the crossing point', () => {
    // Bow-tie: edges (0,0)→(40,40) and (40,0)→(0,40) cross at (20,20).
    const r = analyze({ ...RECT_40x60, plot: ring([[0, 0], [40, 40], [40, 0], [0, 40]]) });
    expect(r.status).toBe('invalid');
    if (r.status !== 'invalid') return;
    const error = r.errors[0]!;
    expect(error.code).toBe('self-intersection');
    if (error.code !== 'self-intersection') return;
    const [x, y] = toXY(error.at);
    expect(x).toBeCloseTo(20, 4);
    expect(y).toBeCloseTo(20, 4);
  });
});

describe('5. toggles', () => {
  const base = ok(analyze(RECT_40x60));
  const costs = Object.fromEntries(ruleCosts(RECT_40x60).map((c) => [c.ruleId, c]));

  it('B49 off makes the envelope taller', () => {
    const off = ok(analyze({ ...RECT_40x60, enabledRules: without('B49') }));
    expect(off.envelopeHeightM).toBeGreaterThan(base.envelopeHeightM);
    expect(off.stoppedBy).toBe('max-storeys');
    expect(costs.B49!.heightDeltaM).toBeGreaterThan(0);
    expect(costs.B49!.volumeDeltaM3).toBeGreaterThan(0);
    expect(costs.B49!.unbounded).toBe(true);
    expect(costs.B49!.footprintDeltaM2).toBeCloseTo(0, 6);
  });

  it('M33-4 off makes the envelope wider', () => {
    // Without M33-4 a tall building falls back to 3 m sides and rear (M55-50, B54) and 2 m on the road (B55): 34 × 55 = 1,870 m².
    const off = ok(analyze({ ...RECT_40x60, enabledRules: without('M33-4') }));
    expect(off.slabs[0]!.areaM2).toBeGreaterThan(base.slabs[0]!.areaM2);
    expect(Math.abs(costs['M33-4']!.footprintDeltaM2 - (1870 - 1344))).toBeLessThan(0.5);
    expect(costs['M33-4']!.volumeDeltaM3).toBeGreaterThan(0);
  });

  it('reports a cost for every enabled geometric rule and only those', () => {
    expect(Object.keys(costs).sort()).toEqual(['B49', 'B50', 'B51', 'B54', 'B55', 'M33-4', 'M55-50']);
    // B50 (1.2 m) sits behind M33-4 (6 m) on this plot, so it costs nothing while M33-4 is on.
    expect(costs.B50!.volumeDeltaM3).toBeCloseTo(0, 6);
  });
});

describe('6. the checker fails a deliberately bad volume', () => {
  // 10 × 20 m box, 1 m from the side edge x = 0, 20 m back from the road, 200 m tall.
  //   Side distance 1 m: M55-50 and B54 need 3 m, B55 needs 2 m, M33-4 needs 6 m → all FAIL.
  //   B49 at the front face (y = 20): allowed 2 × (20 + 12) = 64 m < 200 m → FAIL.
  //   Floors: 1 + floor((200 − 4.5) / 3.2) = 62. GFA 200 × 62 = 12,400 m², FAR 5.17 ≤ 8 → P1 passes.
  const result = checked(check({ ...RECT_40x60, volumes: [box(1, 20, 11, 40, 0, 200)] }));
  const row = (id: string) => result.lines.find((l) => l.ruleId === id)!;

  it('fails exactly the rules the volume breaks', () => {
    expect([...result.summary.failedRuleIds].sort()).toEqual(['B49', 'B54', 'B55', 'M33-4', 'M55-50']);
    expect(result.summary.pass).toBe(false);
  });

  it('reports required and measured values with status and source', () => {
    expect(row('M33-4')).toMatchObject({ required: 6, result: 'FAIL', status: 'CONFIRMED', sourceUrl: RULES['M33-4'].source.url });
    expect(row('M33-4').measured).toBeCloseTo(1, 3);
    expect(row('M55-50')).toMatchObject({ required: 3, result: 'FAIL', status: 'CONFIRMED' });
    expect(row('B49').required).toBeCloseTo(64, 3);
    expect(row('B49').measured).toBe(200);
    expect(result.summary.floors).toBe(62);
    expect(result.summary.gfaM2).toBeCloseTo(12400, 1);
    expect(row('P1').result).toBe('PASS');
    expect(result.summary.highRise).toBe(true);
    expect(result.summary.extraLarge).toBe(true);
  });

  it('fails a volume that leaves the plot', () => {
    const outside = checked(check({ ...RECT_40x60, volumes: [box(30, 10, 45, 30, 0, 7.7)] }));
    expect(outside.summary.failedRuleIds).toContain('PLOT');
    expect(outside.lines.find((l) => l.ruleId === 'PLOT')!.measured).toBeCloseTo(5, 2);
  });

  it('fails two towers 4 m apart on M33-3', () => {
    // Two 10 × 20 m towers, 33.3 m tall, 6 m from every edge, 4 m between them. M33-3 needs 6 m.
    const twin = checked(check({ ...RECT_40x60, volumes: [box(6, 6, 16, 26, 0, 33.3), box(20, 6, 30, 26, 0, 33.3)] }));
    expect(twin.summary.buildingCount).toBe(2);
    expect(twin.summary.failedRuleIds).toEqual(['M33-3']);
    expect(twin.lines.find((l) => l.ruleId === 'M33-3')).toMatchObject({ required: 6, result: 'FAIL' });
    expect(twin.lines.find((l) => l.ruleId === 'M33-3')!.measured).toBeCloseTo(4, 3);
  });

  it('passes a compliant tower on every row', () => {
    // 28 × 20 m, 6 m from the road and sides, 10 storeys (33.3 m). B49 at y = 6: 2 × 18 = 36 m ≥ 33.3 m.
    // GFA 5,600 m², FAR 2.33. Open space 2,400 − 560 = 1,840 m² ≥ max(224, 720, 168).
    const good = checked(check({ ...RECT_40x60, volumes: [box(6, 6, 34, 26, 0, 33.3)] }));
    expect(good.lines.filter((l) => l.pass === false)).toEqual([]);
    expect(good.summary).toMatchObject({ pass: true, floors: 10, highRise: true, extraLarge: false, openSpaceBindingRuleIds: ['B52(1)/(2)', 'M33-6'] });
    expect(good.summary.gfaM2).toBeCloseTo(5600, 1);
    expect(good.summary.openSpaceM2).toBeCloseTo(1840, 1);
  });
});

describe("7. the checker passes the envelope's own slabs", () => {
  const r = ok(analyze(RECT_40x60));

  it('on every geometric row, for the full envelope (which holds more floor area than P1 allows)', () => {
    const result = checked(check({ ...RECT_40x60, volumes: slabVolumes(r.slabs) }));
    expect(result.lines.filter((l) => GEOMETRY_ROWS.includes(l.ruleId) && l.pass === false)).toEqual([]);
    // The full envelope holds 33,941.6 m², FAR 14.14. That breaks P1 (8) and M33-5 (10), needs
    // 4% × 33,941.6 = 1,357.7 m² of open space against 1,056 (P2), and, being over 30,000 m²,
    // needs an 18 m road against 12 m (M33-2). Nothing else fails.
    expect(result.summary.failedRuleIds).toEqual(['P1', 'M33-5', 'P2', 'M33-2']);
    expect(Math.abs(result.summary.gfaM2 - r.budgets.envelopeAreaM2)).toBeLessThan(0.5);
    expect(result.summary.buildingCount).toBe(1);
  });

  it('on every row, for the envelope built up to the floor-area cap (storeys 1–14, 18,519.2 m²)', () => {
    const result = checked(check({ ...RECT_40x60, volumes: slabVolumes(r.slabs.slice(0, 14)) }));
    expect(result.lines.filter((l) => l.pass === false)).toEqual([]);
    expect(result.summary.pass).toBe(true);
    expect(Math.abs(result.summary.gfaM2 - 18519.2)).toBeLessThan(0.5);
    expect(Math.abs(result.summary.openSpaceM2 - 1056)).toBeLessThan(0.5);
  });
});

describe('10. the same rectangle as พ.5 (2013 plan): FAR 10 equals the M33-5 cap (RULES C4)', () => {
  // P1: FAR 10 × 2,400 = 24,000 m². M33-5: 10 × 2,400 = 24,000 m². Both bind.
  // Geometry is unchanged from test 1 (no zone number enters it): extra-large, 38 storeys, 33,941.6 m².
  // Running total: 19,677 at storey 15, then
  //   k = 16: z 52.5 → 28 × 39.75 = 1,113.0 → 20,790.0     k = 17: z 55.7 → 28 × 38.15 = 1,068.2 → 21,858.2
  //   k = 18: z 58.9 → 28 × 36.55 = 1,023.4 → 22,881.6     k = 19: z 62.1 → 28 × 34.95 = 978.6 → 23,860.2
  //   k = 20: z 65.3 → 28 × 33.35 = 933.8 → 24,794.0, so the cap is reached in storey 20.
  // Open space at 24,000 m²: P2 3% × 24,000 = 720; B52 30% × 2,400 = 720; M55-33 403.2. P2 and B52 tie at 720 m².
  const input: EngineInput = { ...RECT_40x60, zone: 'พ.5' };
  const r = ok(analyze(input));

  it('reports P1 and M33-5 both binding at 24,000 m²', () => {
    expect(r.zone).toMatchObject({ label: 'Commercial zone P.5 (2013 plan)', far: 10, osrPercent: 3 });
    expect(r.budgets.farCapM2).toBeCloseTo(24000, 2);
    expect(r.budgets.m33_5CapM2).toBeCloseTo(24000, 2);
    expect(r.budgets.maxGfaM2).toBeCloseTo(24000, 2);
    expect(r.budgets.gfaBindingRuleIds).toEqual(['P1', 'M33-5']);
    expect(r.budgets.storeyReachingCap).toBe(20);
    expect(Math.abs(r.floorTable[18]!.cumulativeAreaM2 - 23860.2)).toBeLessThan(0.5);
  });

  it('keeps the test 1 geometry and ties P2 with B52 on open space', () => {
    expect(r.slabs).toHaveLength(38);
    expect(Math.abs(r.budgets.envelopeAreaM2 - 33941.6)).toBeLessThan(0.5);
    expect(r.budgets.openSpace.requiredM2).toBeCloseTo(720, 2);
    expect(r.budgets.openSpace.bindingRuleIds).toEqual(['P2', 'B52(1)/(2)']);
  });

  it('reads the พ.5 use table (RULES.md P5): a condo is allowed with no condition', () => {
    expect(r.eligibility.find((l) => l.ruleId === 'P4')).toMatchObject({ pass: true, unverifiedAllowed: false, finding: 'Allowed' });
  });

  it('treats a zone with no sourced use table as allowed and unverified, never as a sourced pass', () => {
    const p4 = ok(analyze({ ...RECT_40x60, zone: 'พ.4' })).eligibility.find((l) => l.ruleId === 'P4')!;
    expect(p4).toMatchObject({ pass: true, unverifiedAllowed: true });
    expect(p4.finding).toContain('UNVERIFIED');
    expect(p4.finding).toContain('Commercial zone P.4 (2013 plan)');
  });

  it('checks end to end: the envelope up to the cap (storeys 1–19, 23,860.2 m²) passes every row', () => {
    const result = checked(check({ ...input, volumes: slabVolumes(r.slabs.slice(0, 19)) }));
    expect(result.lines.filter((l) => l.pass === false)).toEqual([]);
    expect(result.summary.far).toBeCloseTo(23860.2 / 2400, 3);
    expect(result.lines.find((l) => l.ruleId === 'P1')).toMatchObject({ required: 10, result: 'PASS' });
    expect(result.lines.find((l) => l.ruleId === 'M33-5')).toMatchObject({ required: 10, result: 'PASS' });
    expect(result.lines.find((l) => l.ruleId === 'P4')).toMatchObject({ result: 'PASS', pass: true });
    expect(checked(check({ ...input, zone: 'พ.4', volumes: slabVolumes(r.slabs.slice(0, 10)) })).lines.find((l) => l.ruleId === 'P4')).toMatchObject({ result: 'INFO', pass: null });
    // One more storey takes it to 24,794 m², FAR 10.33: both caps fail together. Open space still holds (3% × 24,794 = 743.8 ≤ 1,056).
    const over = checked(check({ ...input, volumes: slabVolumes(r.slabs.slice(0, 20)) }));
    expect(over.summary.failedRuleIds).toEqual(['P1', 'M33-5']);
  });
});
