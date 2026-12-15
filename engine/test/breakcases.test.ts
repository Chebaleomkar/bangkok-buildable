import { describe, expect, it } from 'vitest';
import { analyze, check, RULE_IDS, RULES, ZONES, type EngineInput, type EngineResult, type RuleId } from '../src';
import { unionArea } from '../src/checker/geom';
import { box, RECT_40x60, rectangle, ring, shoelace, slabVolumes, toLonLat, toXY, type XY } from './fixtures';
import { SLOW_TEST_TIMEOUT_MS } from './perfBudget';

const ok = (r: EngineResult) => {
  if (r.status !== 'ok') throw new Error(`expected ok, got ${r.status}`);
  return r;
};
const errorCodes = (r: EngineResult) => (r.status === 'invalid' ? r.errors.map((e) => e.code) : [r.status]);
const only = (...ids: RuleId[]) => ids;
const without = (...ids: RuleId[]) => RULE_IDS.filter((id) => !ids.includes(id));

describe('input validation never throws', () => {
  it('rejects fewer than 3 distinct points', () => {
    expect(errorCodes(analyze({ ...RECT_40x60, plot: [] }))).toEqual(['too-few-points']);
    expect(errorCodes(analyze({ ...RECT_40x60, plot: ring([[0, 0], [10, 0]]) }))).toEqual(['too-few-points']);
    expect(errorCodes(analyze({ ...RECT_40x60, plot: ring([[0, 0], [10, 0], [10, 0], [0, 0]]) }))).toEqual(['too-few-points']);
  });

  it('rejects points on one line as zero area', () => {
    expect(errorCodes(analyze({ ...RECT_40x60, plot: ring([[0, 0], [10, 0], [20, 0]]) }))).toEqual(['zero-area']);
  });

  it('rejects a ring that doubles back along its own edge', () => {
    expect(errorCodes(analyze({ ...RECT_40x60, plot: ring([[0, 0], [40, 0], [40, 60], [40, 20], [0, 60]]) }))).toEqual(['self-intersection']);
  });

  it('rejects non-finite coordinates, bad roads, a missing road and an unknown zone', () => {
    expect(errorCodes(analyze({ ...RECT_40x60, plot: [[100.56, NaN], [100.57, 13.7], [100.57, 13.8]] }))).toEqual(['bad-coordinate']);
    expect(errorCodes(analyze({ ...RECT_40x60, roads: [{ edgeIndex: 7, rowWidthM: 12 }] }))).toEqual(['bad-road']);
    expect(errorCodes(analyze({ ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 0 }] }))).toEqual(['bad-road']);
    expect(errorCodes(analyze({ ...RECT_40x60, roads: [] }))).toEqual(['no-road-edge']);
    expect(errorCodes(analyze({ ...RECT_40x60, zone: 'ย.99' as never }))).toEqual(['unknown-zone']);
    expect(check({ ...RECT_40x60, volumes: [{ polygon: ring([[0, 0], [1, 1]]), baseZ: 0, topZ: 3 }] }).status).toBe('invalid');
    expect(check({ ...RECT_40x60, volumes: [box(6, 6, 20, 20, 10, 5)] }).status).toBe('invalid');
  });

  it('gives the same answer for a clockwise ring, a closed ring and a ring with repeated points', () => {
    const base = ok(analyze(RECT_40x60));
    // Clockwise: (0,0) → (0,60) → (40,60) → (40,0). The road is now input edge 3, (40,0) → (0,0).
    const clockwise = ok(analyze({ ...RECT_40x60, plot: ring([[0, 0], [0, 60], [40, 60], [40, 0]]), roads: [{ edgeIndex: 3, rowWidthM: 12 }] }));
    const closed = ok(analyze({ ...RECT_40x60, plot: [...RECT_40x60.plot, RECT_40x60.plot[0]!] }));
    // The repeated point shifts the input indices: the road edge (0,0) → (40,0) starts at input index 1.
    const repeated = ok(analyze({ ...RECT_40x60, plot: ring([[0, 0], [0, 0], [40, 0], [40, 60], [0, 60]]), roads: [{ edgeIndex: 1, rowWidthM: 12 }] }));
    for (const other of [clockwise, closed, repeated]) {
      expect(other.slabs).toHaveLength(base.slabs.length);
      expect(other.budgets.envelopeAreaM2).toBeCloseTo(base.budgets.envelopeAreaM2, 3);
    }
    expect(clockwise.plot.edges.find((e) => e.kind === 'road')!.edgeIndex).toBe(3);
    expect(repeated.plot.edges.find((e) => e.kind === 'road')!.edgeIndex).toBe(1);
  });

  it('warns on a tiny plot and still computes', () => {
    const r = analyze({ ...RECT_40x60, plot: ring(rectangle(0, 0, 12, 12)) });
    expect(r.status).not.toBe('invalid');
    if (r.status !== 'invalid') expect(r.warnings.map((w) => w.code)).toContain('tiny-plot');
  });
});

describe('output geometry', () => {
  it('returns closed lon/lat rings whose area matches the reported area', () => {
    const r = ok(analyze(RECT_40x60));
    for (const slab of r.slabs) {
      const outer = slab.polygons[0]![0]!;
      expect(outer[0]).toEqual(outer[outer.length - 1]);
      expect(Math.abs(shoelace(outer.slice(0, -1).map(toXY)) - slab.areaM2)).toBeLessThan(0.01);
    }
  });
});

describe('B50 road setback bands (RULES B50), read off the ground storey with M33-4 and B55 off', () => {
  // Under 10 m: 6 m from the centre line = 6 − W/2 from the plot line. 10–20 m: W/10. Over 20 m: 2 m.
  const cases: [number, number][] = [[4, 4], [8, 2], [10, 1], [12, 1.2], [20, 2], [30, 2]];
  for (const [width, expected] of cases) {
    it(`road ${width} m wide → ${expected} m`, () => {
      const r = ok(analyze({ ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: width }], enabledRules: without('M33-4', 'B55') }));
      const road = r.slabs[0]!.setbacks.find((s) => s.edgeIndex === 0)!;
      expect(road.distanceM).toBeCloseTo(expected, 9);
      expect(road.ruleIds).toEqual(['B50']);
    });
  }
});

describe('two road edges (RULES C5: every road edge constrains the height)', () => {
  // Roads on edge 0 (y = 0, 12 m wide) and edge 1 (x = 40, 6 m wide). Extra-large, 6 m all round.
  // Storey 15, top 49.3 m: y ≥ 24.65 − 12 = 12.65 and x ≤ 40 − (24.65 − 6) = 21.35.
  //   Footprint x 6..21.35, y 12.65..54 = 15.35 × 41.35 = 634.72 m².
  const input: EngineInput = { ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }, { edgeIndex: 1, rowWidthM: 6 }] };
  const r = ok(analyze(input));

  it('cuts the storey with both planes', () => {
    expect(Math.abs(r.slabs[14]!.areaM2 - 634.72)).toBeLessThan(0.5);
  });

  it('is lower than with the one wide road, and the checker agrees with every slab', () => {
    expect(r.envelopeHeightM).toBeLessThan(ok(analyze(RECT_40x60)).envelopeHeightM);
    const result = check({ ...input, volumes: slabVolumes(r.slabs) });
    expect(result.status === 'checked' && result.lines.find((l) => l.ruleId === 'B49')!.result).toBe('PASS');
  });
});

describe('B51 corner cut-off', () => {
  // Roads 6 m wide on edge 0 (y = 0) and edge 1 (x = 40) meet at (40,0) at 90°. The 4 m cut makes
  // equal angles, so each leg is 2 / sin 45° = 2.83 m and the triangle is 4 m².
  const input: EngineInput = { ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 6 }, { edgeIndex: 1, rowWidthM: 6 }] };

  it('removes the 4 m² triangle from the footprint', () => {
    const r = ok(analyze({ ...input, enabledRules: only('B51'), assumptions: { maxStoreys: 1 } }));
    expect(Math.abs(r.slabs[0]!.areaM2 - (2400 - 4))).toBeLessThan(0.01);
    expect(r.appliedRules.find((a) => a.rule.id === 'B51')!.applies).toBe(true);
  });

  it('does not apply when a road is wider than 8 m or the corner is not between two roads', () => {
    expect(ok(analyze(RECT_40x60)).appliedRules.find((a) => a.rule.id === 'B51')!.applies).toBe(false);
    const wide = ok(analyze({ ...input, roads: [{ edgeIndex: 0, rowWidthM: 6 }, { edgeIndex: 1, rowWidthM: 9 }] }));
    expect(wide.appliedRules.find((a) => a.rule.id === 'B51')!.applies).toBe(false);
  });

  it('the checker measures a volume sitting in the corner: 2 m past the cut line', () => {
    const result = check({ ...input, volumes: [box(30, 0, 40, 10, 0, 4.5)] });
    if (result.status !== 'checked') throw new Error('invalid');
    const line = result.lines.find((l) => l.ruleId === 'B51')!;
    expect(line.result).toBe('FAIL');
    expect(line.measured).toBeCloseTo(2, 6);
  });
});

describe('P4 and M33-2 eligibility', () => {
  const hotel: EngineInput = { ...RECT_40x60, buildingType: 'hotel', roads: [{ edgeIndex: 0, rowWidthM: 10 }] };
  const p4 = (r: EngineResult) => ok(r).eligibility.find((l) => l.ruleId === 'P4')!;

  it('hotel over 80 rooms in ย.10 (2013 plan) needs a 12 m road or a station (condition 1)', () => {
    expect(p4(analyze(hotel)).pass).toBe(false);
    expect(p4(analyze({ ...hotel, nearStation: true })).pass).toBe(true);
    expect(p4(analyze({ ...hotel, roads: [{ edgeIndex: 0, rowWidthM: 12 }] })).pass).toBe(true);
    expect(p4(analyze({ ...hotel, hotelRooms: 60 })).pass).toBe(true);
  });

  it('office over 10,000 m² is not allowed in ย.8 (2013 plan)', () => {
    expect(p4(analyze({ ...RECT_40x60, zone: 'ย.8', buildingType: 'office' }))).toMatchObject({ pass: false, unverifiedAllowed: false });
  });

  it('M33-2 fails a high-rise on a road under 10 m, in the envelope result and in the checker', () => {
    const narrow: EngineInput = { ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 8 }] };
    // The envelope is held to what the road allows. The eligibility list still says why: one failing M33-2 line.
    expect(ok(analyze(narrow)).regime).toMatchObject({ kind: 'low-rise-only', reason: 'M33-2' });
    expect(ok(analyze(narrow)).eligibility.filter((l) => l.ruleId === 'M33-2')).toMatchObject([{ result: 'FAIL', pass: false, finding: 'No road here has a right of way of at least 10 m (widest 8 m). The building shown is kept under 23 m and 10,000 m², where this rule does not apply' }]);
    const result = check({ ...narrow, volumes: [box(6, 6, 34, 26, 0, 23.7)] });
    expect(result.status === 'checked' && result.summary.failedRuleIds).toContain('M33-2');
  });
});

describe('rule table', () => {
  it('carries the P1 / P2 rows of RULES.md with the plan year in every label', () => {
    const rows = Object.values(ZONES).map((z) => [z.label, z.far, z.osrPercent]);
    expect(rows).toEqual([
      ['Residential zone Y.5 (2013 plan)', 4, 7.5], ['Residential zone Y.6 (2013 plan)', 4.5, 6.5], ['Residential zone Y.7 (2013 plan)', 5, 6], ['Residential zone Y.8 (2013 plan)', 6, 5], ['Residential zone Y.9 (2013 plan)', 7, 4.5],
      ['Residential zone Y.10 (2013 plan)', 8, 4], ['Commercial zone P.3 (2013 plan)', 7, 4.5], ['Commercial zone P.4 (2013 plan)', 8, 4], ['Commercial zone P.5 (2013 plan)', 10, 3],
    ]);
  });

  it('gives every rule a source link and its Thai clause text', () => {
    for (const rule of Object.values(RULES)) {
      expect(rule.source.url).toMatch(/^https:\/\//);
      expect(rule.source.thai, rule.id).toBeTruthy();
    }
  });
});

describe('checker union area (exact strip method)', () => {
  const sq = (x: number, y: number, s: number): XY[] => rectangle(x, y, x + s, y + s);
  it('handles overlap, nesting, disjoint and concave shapes', () => {
    expect(unionArea([sq(0, 0, 10), sq(5, 5, 10)])).toBeCloseTo(175, 9);
    expect(unionArea([sq(0, 0, 10), sq(2, 2, 3)])).toBeCloseTo(100, 9);
    expect(unionArea([sq(0, 0, 10), sq(20, 0, 5)])).toBeCloseTo(125, 9);
    expect(unionArea([sq(0, 0, 10), sq(0, 0, 10)])).toBeCloseTo(100, 9);
    // L (area 300) and a diamond centred on its reflex corner (area 50): three quarters of the diamond overlap the L.
    const L: XY[] = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]];
    const diamond: XY[] = [[10, 5], [15, 10], [10, 15], [5, 10]];
    expect(unionArea([L, diamond])).toBeCloseTo(300 + 12.5, 9);
  });
});

describe('fuzz: the checker agrees with the envelope on random plots', () => {
  // Deterministic generator, so a failure reproduces.
  let seed = 20261214;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const GEOMETRY_ROWS = ['PLOT', 'B49', 'B50', 'M55-41', 'B51', 'M55-50', 'B54', 'B55', 'M33-4'];
  const zones = Object.keys(ZONES) as (keyof typeof ZONES)[];

  it('60 star-shaped plots, convex and concave, 1 to 3 road edges', () => {
    let built = 0;
    for (let n = 0; n < 60; n++) {
      const vertices = 4 + Math.floor(random() * 9);
      const scale = 12 + random() * 60;
      const points: XY[] = Array.from({ length: vertices }, (_, i) => {
        const angle = ((i + random() * 0.6) / vertices) * 2 * Math.PI;
        const radius = scale * (0.45 + random() * 0.55);
        return [radius * Math.cos(angle), radius * Math.sin(angle)] as const;
      });
      const roadCount = 1 + Math.floor(random() * 3);
      const roads = Array.from({ length: roadCount }, (_, i) => ({ edgeIndex: (i * 2) % vertices, rowWidthM: 4 + Math.floor(random() * 30) }))
        .filter((road, i, all) => all.findIndex((o) => o.edgeIndex === road.edgeIndex) === i);
      const input: EngineInput = { plot: points.map(toLonLat), roads, zone: zones[Math.floor(random() * zones.length)]!, buildingType: 'condo' };

      const r = analyze(input);
      expect(r.status, `case ${n}`).not.toBe('invalid');
      if (r.status !== 'ok') continue;
      built++;
      // Up to the floor-area cap, which is also where the engine's size regime and the checker's measured one agree.
      const withinCap = r.slabs.filter((_, i) => r.floorTable[i]!.withinGfaCap);
      const result = check({ ...input, volumes: slabVolumes(withinCap.length > 0 ? withinCap : r.slabs.slice(0, 1)) });
      if (result.status !== 'checked') throw new Error(`case ${n}: checker rejected the slabs`);
      const failed = result.lines.filter((l) => GEOMETRY_ROWS.includes(l.ruleId) && l.pass === false).map((l) => `${l.ruleId}: required ${l.required}, measured ${l.measured}. ${l.note}`);
      expect(failed, `case ${n}: ${JSON.stringify(points)} roads ${JSON.stringify(roads)}`).toEqual([]);
    }
    expect(built).toBeGreaterThan(30);
  }, SLOW_TEST_TIMEOUT_MS);
});
