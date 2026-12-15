// Brief 09: the two rulings of 14 Dec, measured through the checker and the envelope.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as engine from '../src';
import { analyze, check, generateDesigns, ruleCosts, type CheckInput, type EngineInput } from '../src';
import { box, RECT_40x60, rectangle, ring, slabVolumes } from './fixtures';
import { SLOW_TEST_TIMEOUT_MS } from './perfBudget';

const checked = (r: ReturnType<typeof check>) => {
  if (r.status !== 'checked') throw new Error('not checked');
  return r;
};
const line = (input: CheckInput, id: string) => checked(check(input)).lines.find((l) => l.ruleId === id)!;

describe('ruling 2: M55-50, B54 and B55 read the height of the whole building', () => {
  // 40 × 60 m plot, 12 m road on y = 0. A 2-storey podium (top 7.7 m) 2.5 m from the side edge
  // x = 0 and 1.5 m from the road. On its own it is a building under 9 m: sides 2 m, B55 1 m.
  const podium = box(2.5, 1.5, 20, 30, 0, 7.7);
  // A tower on the podium, 10 m from the side, from 7.7 m to 20.5 m (storeys 3 to 6). One building
  // of 20.5 m and 6 floors: sides 3 m (M55-50, B54), B55 2 m, on every part of it.
  const tower = box(10, 10, 20, 30, 7.7, 20.5);

  it('the podium alone is held to the bands of a low building', () => {
    const input = { ...RECT_40x60, volumes: [podium] };
    expect(line(input, 'M55-50')).toMatchObject({ result: 'PASS', required: 2 });
    expect(line(input, 'B54')).toMatchObject({ result: 'PASS', required: 2 });
    expect(line(input, 'B55')).toMatchObject({ result: 'PASS', required: 1 });
  });

  it('under a tower the same podium is held to the bands of the whole building', () => {
    const input = { ...RECT_40x60, volumes: [podium, tower] };
    const m5550 = line(input, 'M55-50');
    expect(m5550).toMatchObject({ result: 'FAIL', required: 3 });
    expect(m5550.measured).toBeCloseTo(2.5, 3);
    expect(m5550.where?.volumeIndex).toEqual([0]);
    expect(line(input, 'B54')).toMatchObject({ result: 'FAIL', required: 3 });
    const b55 = line(input, 'B55');
    expect(b55).toMatchObject({ result: 'FAIL', required: 2 });
    expect(b55.measured).toBeCloseTo(1.5, 3);
  });

  it('a separate low building beside a tall one keeps its own bands', () => {
    const apart = box(30, 40, 38, 55, 0, 7.7);
    const tall = box(8, 8, 20, 30, 0, 20.5);
    const result = checked(check({ ...RECT_40x60, volumes: [tall, apart] }));
    expect(result.summary.buildingCount).toBe(2);
    expect(result.lines.find((l) => l.ruleId === 'M55-50')).toMatchObject({ result: 'PASS', required: 2 });
    expect(result.lines.find((l) => l.ruleId === 'M55-50')!.measured).toBeCloseTo(2, 3);
  });

  it('B54 counts the floors of the whole building: 3 floors under 9 m still need 3 m', () => {
    const input = { ...RECT_40x60, volumes: [{ ...box(2.5, 10, 20, 30, 0, 8.8), floors: 3 }] };
    expect(line(input, 'M55-50')).toMatchObject({ result: 'PASS', required: 2 });
    expect(line(input, 'B54')).toMatchObject({ result: 'FAIL', required: 3 });
  });

  it('the envelope of each height band passes the checker as one building, at every height it can be built to', () => {
    for (const rowWidthM of [6, 12, 30]) {
      const input = { ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM }] };
      const r = analyze({ ...input, assumptions: { sizeRegime: 'standard' } });
      if (r.status !== 'ok') throw new Error(r.status);
      for (let storeys = r.slabs.length; storeys >= 1; storeys--) {
        // Over the cap the checker measures an extra-large building, which is another class.
        if (!r.floorTable[storeys - 1]!.withinGfaCap) continue;
        const failed = checked(check({ ...input, volumes: slabVolumes(r.slabs.slice(0, storeys)) })).lines.filter((l) => ['PLOT', 'B49', 'B50', 'M55-41', 'M55-50', 'B54', 'B55', 'M33-4'].includes(l.ruleId) && l.pass === false);
        expect(failed.map((l) => `${l.ruleId} at ${storeys} storeys, road ${rowWidthM} m`)).toEqual([]);
      }
    }
  });
});

describe('client-facing text', () => {
  // Every string the engine hands the app: the exported tables, and the results for a plot that
  // works, one with no buildable area, a use that fails its conditions, and inputs that are rejected.
  const strings: [string, string][] = [];
  const collect = (value: unknown, path: string, seen = new Set<unknown>()) => {
    if (typeof value === 'string') strings.push([path, value]);
    if (typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    // Links are addresses, not prose.
    for (const [key, child] of Object.entries(value)) if (!/url$/i.test(key)) collect(child, `${path}.${key}`, seen);
  };
  const inputs: Record<string, EngineInput> = {
    ok: { ...RECT_40x60, zone: 'พ.5' },
    small: { ...RECT_40x60, plot: ring(rectangle(0, 0, 20, 30)), roads: [{ edgeIndex: 0, rowWidthM: 8 }] },
    sliver: { ...RECT_40x60, plot: ring(rectangle(0, 0, 5, 80)) },
    hotel: { ...RECT_40x60, zone: 'ย.8', buildingType: 'hotel', hotelRooms: 200, roads: [{ edgeIndex: 0, rowWidthM: 6 }] },
    office: { ...RECT_40x60, zone: 'ย.5', buildingType: 'office' },
    bowtie: { ...RECT_40x60, plot: ring([[0, 0], [40, 40], [40, 0], [0, 40]]) },
    noRoad: { ...RECT_40x60, roads: [] },
    badRoad: { ...RECT_40x60, roads: [{ edgeIndex: 9, rowWidthM: -1 }] },
  };
  collect(Object.fromEntries(Object.entries(engine).filter(([, v]) => typeof v !== 'function')), 'exports');
  for (const [name, input] of Object.entries(inputs)) {
    const analysis = analyze(input);
    collect(analysis, `${name}.analyze`);
    collect(generateDesigns(input, analysis), `${name}.designs`);
    collect(ruleCosts(input), `${name}.costs`);
    collect(check({ ...input, volumes: [box(1, 1, 12, 20, 0, 30), box(15, 1, 19, 20, 0, 7.7)] }), `${name}.check`);
  }

  it('never names an internal file, a brief or a ruling', () => {
    expect(strings.length).toBeGreaterThan(2000);
    const internal = /RULES\.md|PLAN\.md|DECISIONS|\.ts\b|\.json\b|\.md\b|\bbrief \d|\bruling\b|\bRULES C\d|\bv1\b|rule table/i;
    expect(strings.filter(([, text]) => internal.test(text)).map(([path, text]) => `${path}: ${text}`)).toEqual([]);
  });
});

describe('break-it sweep: every input gets a defined result and none throws', () => {
  const base: EngineInput = { ...RECT_40x60, zone: 'พ.5' };
  /** Runs every entry point. A throw anywhere fails the test. */
  const all = (input: EngineInput) => {
    const analysis = analyze(input);
    const designs = generateDesigns(input, analysis);
    const costs = ruleCosts(input);
    const checkedSlabs = check({ ...input, volumes: analysis.status === 'ok' ? slabVolumes(analysis.slabs.slice(0, 2)) : [] });
    return { analysis, designs, costs, checkedSlabs };
  };
  const codes = (r: ReturnType<typeof analyze>) => (r.status === 'invalid' ? r.errors.map((e) => e.code) : []);
  const okOf = (r: ReturnType<typeof analyze>) => {
    if (r.status !== 'ok') throw new Error(`expected ok, got ${r.status}`);
    return r;
  };
  const circle = (n: number, radius: number, wobble = 0) => Array.from({ length: n }, (_, i) => {
    const r = radius * (1 - (i % 2) * wobble);
    return [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as const;
  });

  it('duplicate consecutive vertices are merged and the road stays on its edge', () => {
    // Input edges: 0 (0,0)→(0,0) no length, 1 (0,0)→(40,0), 2 no length, 3 (40,0)→(40,60), 4, 5 no length, 6.
    const plot = ring([[0, 0], [0, 0], [40, 0], [40, 0], [40, 60], [0, 60], [0, 60]]);
    const { analysis, designs } = all({ ...base, plot, roads: [{ edgeIndex: 1, rowWidthM: 12 }] });
    const r = okOf(analysis);
    expect(r.plot.areaM2).toBeCloseTo(2400, 3);
    expect(r.plot.edges.map((e) => [e.edgeIndex, e.kind])).toEqual([[1, 'road'], [3, 'side'], [4, 'side'], [6, 'side']]);
    expect(r.slabs[0]!.areaM2).toBeCloseTo(okOf(analyze(base)).slabs[0]!.areaM2, 3);
    expect(designs).toHaveLength(4);
    // A road marked on an edge with no length is ignored with a warning; with no other road the result says so.
    expect(codes(analyze({ ...base, plot, roads: [{ edgeIndex: 0, rowWidthM: 12 }] }))).toEqual(['no-road-edge']);
    const both = okOf(analyze({ ...base, plot, roads: [{ edgeIndex: 0, rowWidthM: 12 }, { edgeIndex: 1, rowWidthM: 12 }] }));
    expect(both.warnings.map((w) => w.code)).toEqual(['road-on-degenerate-edge']);
  });

  it('collinear vertices keep the area, and each piece of a split side is its own edge', () => {
    const plot = ring([[0, 0], [10, 0], [20, 0], [40, 0], [40, 30], [40, 60], [0, 60]]);
    const whole = [0, 1, 2].map((edgeIndex) => ({ edgeIndex, rowWidthM: 12 }));
    const { analysis, designs } = all({ ...base, plot, roads: whole });
    const r = okOf(analysis);
    expect(r.plot.areaM2).toBeCloseTo(2400, 3);
    expect(r.plot.edges).toHaveLength(7);
    // With the road on all three pieces of the frontage the envelope is the plain rectangle's.
    const plain = okOf(analyze(base));
    expect(r.slabs.map((s) => s.areaM2)).toEqual(plain.slabs.map((s) => expect.closeTo(s.areaM2, 3)));
    expect(designs.map((d) => d.check.summary.pass)).toEqual(generateDesigns(base, plain).map((d) => d.check.summary.pass));
    // All points on one line: no area.
    expect(codes(analyze({ ...base, plot: ring([[0, 0], [10, 0], [20, 0], [40, 0]]) }))).toEqual(['zero-area']);
  });

  it('a corner on another edge is refused: a spike of no width, or an edge running back along another (QA repro)', () => {
    const refused = (points: [number, number][]) => {
      const { analysis, designs, costs, checkedSlabs } = all({ ...base, plot: ring(points) });
      expect([designs, costs, checkedSlabs.status], JSON.stringify(points)).toEqual([[], [], 'invalid']);
      return analysis.status === 'invalid' ? analysis.errors.map((e) => e.message) : [analysis.status];
    };
    const message = ['A corner sits on another edge; move it off the edge.'];
    // Edge B runs back along edge A: only 26.7 m of the 40 m edge bounds the plot.
    expect(refused([[0, 0], [40, 0], [26.7, 0], [0, 60]])).toEqual(message);
    // A spike out and back along the same line.
    expect(refused([[0, 0], [40, 0], [40, 60], [20, 60], [20, 80], [20, 60], [0, 60]])).toEqual(message);
    // Two parts joined at one point, and a corner 3 cm from the opposite edge.
    expect(refused([[0, 0], [20, 0], [20, 20], [40, 20], [40, 40], [20, 40], [20, 20], [0, 20]])).toEqual(message);
    expect(refused([[0, 0], [40, 0], [40, 60], [20, 0.03], [0, 60]])).toEqual(message);
    // 6 cm clear of the edge is a plot, if an odd one.
    expect(analyze({ ...base, plot: ring([[0, 0], [40, 0], [40, 60], [20, 0.06], [0, 60]]) }).status).not.toBe('invalid');
    const at = analyze({ ...base, plot: ring([[0, 0], [40, 0], [26.7, 0], [0, 60]]) });
    expect(at.status === 'invalid' && at.errors[0]).toMatchObject({ code: 'self-intersection', at: [expect.any(Number), expect.any(Number)] });
  });

  it('a clockwise ring gives the same result as the counter-clockwise one, edge indices as drawn', () => {
    // Clockwise: (0,0) → (0,60) → (40,60) → (40,0). Its edge 3 is (40,0)→(0,0), the frontage.
    const cw = all({ ...base, plot: ring([[0, 0], [0, 60], [40, 60], [40, 0]]), roads: [{ edgeIndex: 3, rowWidthM: 12 }] });
    const ccw = all(base);
    const [a, b] = [okOf(cw.analysis), okOf(ccw.analysis)];
    expect(a.plot.edges.find((e) => e.kind === 'road')).toMatchObject({ edgeIndex: 3, lengthM: expect.closeTo(40, 3) });
    expect(a.slabs.map((s) => s.areaM2)).toEqual(b.slabs.map((s) => expect.closeTo(s.areaM2, 6)));
    expect(a.budgets.maxGfaM2).toBeCloseTo(b.budgets.maxGfaM2, 6);
    expect(cw.designs.map((d) => [d.id, d.fits, d.check.summary.pass, Math.round(d.check.summary.gfaM2)])).toEqual(ccw.designs.map((d) => [d.id, d.fits, d.check.summary.pass, Math.round(d.check.summary.gfaM2)]));
    // A closed ring (first point repeated) is the same plot.
    expect(okOf(analyze({ ...base, plot: [...base.plot, base.plot[0]!] })).plot.edges).toHaveLength(4);
  });

  it('a 2,000-vertex plot is simplified with a warning and stays fast', () => {
    for (const [name, points, trueArea] of [['circle', circle(2000, 40), Math.PI * 1600], ['saw-tooth', circle(2000, 40, 0.1), null]] as const) {
      const input: EngineInput = { ...base, plot: ring(points), roads: [{ edgeIndex: 0, rowWidthM: 12 }, { edgeIndex: 700, rowWidthM: 20 }] };
      const t0 = performance.now();
      const { analysis, designs, checkedSlabs } = all(input);
      const elapsed = performance.now() - t0;
      const r = okOf(analysis);
      expect(r.plot.edges.length, name).toBeLessThanOrEqual(32);
      const warning = r.warnings.find((w) => w.code === 'simplified-outline')!;
      expect(warning.message, name).toMatch(/The outline has 2000 corners\. It was simplified to \d+, moving the boundary by at most \d+\.\d\d m/);
      // Both road edges survive with their own indices and lengths.
      expect(r.plot.edges.filter((e) => e.kind === 'road').map((e) => [e.edgeIndex, e.rowWidthM]).sort((p, q) => p[0]! - q[0]!), name).toEqual([[0, 12], [700, 20]]);
      // The road edges are the drawn ones, end to end: the circle's chord is 2 × 40 × sin(π ÷ 2000) = 0.126 m.
      if (trueArea !== null) for (const e of r.plot.edges.filter((x) => x.kind === 'road')) expect(e.lengthM, name).toBeCloseTo(2 * 40 * Math.sin(Math.PI / 2000), 3);
      if (trueArea !== null) expect(Math.abs(r.plot.areaM2 - trueArea) / trueArea, name).toBeLessThan(0.02);
      expect(designs, name).toHaveLength(4);
      expect(checkedSlabs.status, name).toBe('checked');
      console.log(`2,000-vertex ${name}: ${r.plot.edges.length} corners after simplifying, analyze + designs + costs + check ${elapsed.toFixed(0)} ms. ${warning.message}`);
      expect(elapsed, name).toBeLessThan(3000);
    }
  }, SLOW_TEST_TIMEOUT_MS);

  it('a simplified outline shapes the envelope only: the plot area and every budget use the area as drawn (ruling)', () => {
    // QA repro: a 120-corner circle of radius 40 m. Drawn area ½ × 120 × 40² × sin(3°) = 5,024.3 m².
    const drawn = 0.5 * 120 * 1600 * Math.sin((2 * Math.PI) / 120);
    const input: EngineInput = { ...base, zone: 'ย.10', plot: ring(circle(120, 40)), roads: [{ edgeIndex: 0, rowWidthM: 30 }] };
    const r = okOf(analyze(input));
    expect(r.warnings.map((w) => w.code)).toContain('simplified-outline');
    expect(r.plot.edges.length).toBeLessThanOrEqual(32);
    expect(r.plot.areaM2).toBeCloseTo(drawn, 1);
    expect(r.budgets.plotAreaM2).toBeCloseTo(drawn, 1);
    // ย.10 (2013 plan): FAR 8. M33-5: FAR 10.
    expect(r.budgets.farCapM2).toBeCloseTo(8 * drawn, 0);
    expect(r.budgets.m33_5CapM2).toBeCloseTo(10 * drawn, 0);
    // B52(1)/(2): 30% of the land for a residential building.
    expect(r.budgets.openSpace.byRule.find((b) => b.ruleId === 'B52(1)/(2)')!.requiredM2).toBeCloseTo(0.3 * drawn, 0);
    expect(r.budgets.openSpace.providedAtFullCoverageM2).toBeCloseTo(drawn - r.slabs[0]!.areaM2, 3);
    // The checker divides by the same area.
    const c = check({ ...input, volumes: [{ ...box(-10, -10, 10, 10, 0, 20.5), floors: 6 }] });
    if (c.status !== 'checked') throw new Error('invalid');
    expect(c.summary.far).toBeCloseTo(2400 / drawn, 5);
    expect(c.summary.openSpaceM2).toBeCloseTo(drawn - 400, 1);
    // The shape is the simplified one, which is smaller here, and the warning gives both areas.
    expect(r.warnings.find((w) => w.code === 'simplified-outline')!.message).toMatch(/cut from the simplified outline \(49\d\d\.\d m²\)\. The plot area and every floor-area and open-space budget use the outline as drawn \(5024\.3 m²\)/);
    // An outline that is not simplified has one area.
    const plain = okOf(analyze(base));
    expect(plain.budgets.plotAreaM2).toBeCloseTo(2400, 3);
  });

  it('corners closer than 5 cm are one corner, and thresholds are written with a separator', () => {
    // A 2 cm edge at the corner (40,0): the two points merge and the plot is the plain rectangle.
    const r = okOf(analyze({ ...base, plot: ring([[0, 0], [40, 0], [40, 0.02], [40, 60], [0, 60]]) }));
    expect(r.plot.edges).toHaveLength(4);
    expect(r.plot.areaM2).toBeCloseTo(2400, 0);
    const held = okOf(analyze({ ...RECT_40x60, zone: 'พ.5', roads: [{ edgeIndex: 0, rowWidthM: 6 }] }));
    expect(held.sizeRegime.explanation).toContain('10,000 m²');
    expect(held.sizeRegime.explanation).not.toContain('10000');
    for (const d of generateDesigns({ ...RECT_40x60, zone: 'พ.5', roads: [{ edgeIndex: 0, rowWidthM: 6 }] }, held)) expect(d.notes.join(' '), d.id).not.toContain('10000');
  });

  it('a plot of up to 32 corners is never simplified', () => {
    const r = okOf(analyze({ ...base, plot: ring(circle(32, 40)) }));
    expect(r.plot.edges).toHaveLength(32);
    expect(r.warnings).toEqual([]);
  });

  it('a plot across the antimeridian, or anywhere outside the projection, is refused with the reason', () => {
    const far: Record<string, [number, number][]> = {
      antimeridian: [[179.9999, 10], [-179.9999, 10], [-179.9999, 10.0002], [179.9999, 10.0002]],
      'longitude 180': [[180, 10], [180, 10.0002], [179.9998, 10.0002], [179.9998, 10]],
      'north pole': [[0, 90], [90, 90], [180, 90], [-90, 90]],
      Boston: [[-70, 40], [-69.9996, 40], [-69.9996, 40.0004], [-70, 40.0004]],
      'null island': [[0, 0], [0.0004, 0], [0.0004, 0.0004], [0, 0.0004]],
    };
    for (const [name, plot] of Object.entries(far)) {
      const { analysis, designs, costs, checkedSlabs } = all({ ...base, plot });
      expect(codes(analysis), name).toEqual(['bad-coordinate']);
      expect(analysis.status === 'invalid' && analysis.errors[0]!.message, name).toContain('between 93°E and 105°E');
      expect([designs, costs, checkedSlabs.status], name).toEqual([[], [], 'invalid']);
    }
    // Chiang Mai and Hat Yai are inside the window.
    for (const [lon, lat] of [[98.98, 18.79], [100.47, 7.01]]) {
      expect(analyze({ ...base, plot: [[lon!, lat!], [lon! + 0.0004, lat!], [lon! + 0.0004, lat! + 0.0005], [lon!, lat! + 0.0005]] }).status).toBe('ok');
    }
  });

  it('a 1 m² plot has no buildable area, with warnings, and four designs that say they do not fit', () => {
    const { analysis, designs, costs } = all({ ...base, plot: ring(rectangle(0, 0, 1, 1)) });
    expect(analysis.status).toBe('no-buildable-area');
    if (analysis.status !== 'no-buildable-area') return;
    expect(analysis.plot.areaM2).toBeCloseTo(1, 4);
    expect(analysis.warnings.map((w) => w.code)).toEqual(['tiny-plot', 'sliver-plot']);
    expect(analysis.message).toContain('too small or too narrow');
    expect(analysis.budgets.maxGfaM2).toBeCloseTo(10, 4);
    expect(designs.map((d) => [d.fits, d.volumes.length, d.check.summary.pass])).toEqual(Array(4).fill([false, 0, false]));
    expect(costs.every((c) => Number.isFinite(c.volumeDeltaM3))).toBe(true);
  });

  it('a 200,000 m² plot is computed like any other', () => {
    // 400 × 500 m, 12 m road. FAR 10 → 2,000,000 m². 6 m all round: 388 × 488 = 189,344 m² on the ground.
    const { analysis, designs } = all({ ...base, plot: ring(rectangle(0, 0, 400, 500)) });
    const r = okOf(analysis);
    expect(r.plot.areaM2).toBeCloseTo(200000, 2);
    // FAR 10 gives 2,000,000 m², but over 30,000 m² needs an 18 m road (M33-2) and this one is 12 m.
    expect(r.budgets.farCapM2).toBeCloseTo(2000000, 1);
    expect(r.budgets.maxGfaM2).toBe(30000);
    expect(r.regime?.kind).toBe('gfa-capped');
    expect(r.sizeRegime.extraLarge).toBe(true);
    expect(r.slabs[0]!.areaM2).toBeCloseTo(388 * 488, 1);
    // B49 on a 12 m road: storey k tops at 4.5 + 3.2(k − 1) and keeps top ÷ 2 − 12 m from the road line.
    expect(r.slabs[49]!.areaM2).toBeCloseTo(388 * (500 - 6 - ((4.5 + 3.2 * 49) / 2 - 12)), 1);
    expect(r.stoppedBy).toBe('max-storeys');
    expect(designs).toHaveLength(4);
    expect(designs[3]!.check.summary.pass).toBe(true);
    for (const d of designs) expect(d.check.summary.gfaM2).toBeLessThanOrEqual(30000 + 1e-6);
  });

  it('a road on every edge: no side rules apply, and B49 closes in from all four sides', () => {
    const { analysis, designs } = all({ ...base, roads: [0, 1, 2, 3].map((edgeIndex) => ({ edgeIndex, rowWidthM: 12 })) });
    const r = okOf(analysis);
    for (const id of ['M55-50', 'B54'] as const) expect(r.appliedRules.find((a) => a.rule.id === id)!.applies).toBe(false);
    // 6 m all round (M33-4): 28 × 48 = 1,344 m². Storey 18 tops at 58.9 m and keeps 58.9 ÷ 2 − 12 = 17.45 m from each road,
    // leaving 40 − 34.9 = 5.1 m. Storey 19 tops at 62.1 m and would leave 40 − 2 × 19.05 = 1.9 m, under the minimum usable width.
    expect(r.slabs[0]!.areaM2).toBeCloseTo(1344, 3);
    expect(r.slabs).toHaveLength(18);
    expect(r.slabs[17]!.areaM2).toBeCloseTo(5.1 * 25.1, 1);
    expect(designs).toHaveLength(4);
    // Four 6 m roads: every corner is cut off by B51.
    const narrow = okOf(analyze({ ...base, roads: [0, 1, 2, 3].map((edgeIndex) => ({ edgeIndex, rowWidthM: 6 })) }));
    expect(narrow.appliedRules.find((a) => a.rule.id === 'B51')!.applies).toBe(true);
  });

  it('a right of way of zero, below zero, or not a number is refused, naming the edge', () => {
    for (const rowWidthM of [0, -5, NaN, Infinity, '12' as unknown as number, undefined as unknown as number]) {
      const { analysis, designs, costs, checkedSlabs } = all({ ...base, roads: [{ edgeIndex: 0, rowWidthM }] });
      expect(analysis, String(rowWidthM)).toMatchObject({ status: 'invalid', errors: [{ code: 'bad-road', edgeIndex: 0 }] });
      expect([designs, costs, checkedSlabs.status]).toEqual([[], [], 'invalid']);
    }
    for (const roads of [[null], [{ edgeIndex: 9, rowWidthM: 12 }], [{ edgeIndex: 0.5, rowWidthM: 12 }], [{}]] as unknown as EngineInput['roads'][]) {
      expect(codes(all({ ...base, roads }).analysis), JSON.stringify(roads)).toEqual(['bad-road']);
    }
    expect(codes(all({ ...base, roads: null as unknown as EngineInput['roads'] }).analysis)).toEqual(['no-road-edge']);
    // Extreme but valid widths compute.
    for (const rowWidthM of [0.001, 1e9]) expect(all({ ...base, roads: [{ edgeIndex: 0, rowWidthM }] }).analysis.status).toBe('ok');
  });

  it('NaN, infinite, missing or non-numeric coordinates are refused', () => {
    const bad: unknown[] = [
      [[100.56, 13.73], [NaN, 13.73], [100.561, 13.731]],
      [[100.56, 13.73], [100.561, Infinity], [100.561, 13.731]],
      [[100.56, 13.73], ['a', 'b'], [100.561, 13.731]],
      [[100.56, 13.73], null, [100.561, 13.731]],
      [[100.56], [100.561, 13.73], [100.561, 13.731]],
      null,
      'plot',
    ];
    for (const plot of bad) {
      const { analysis, designs, costs, checkedSlabs } = all({ ...base, plot: plot as EngineInput['plot'] });
      expect(codes(analysis), JSON.stringify(plot)).toEqual(['bad-coordinate']);
      expect([designs, costs, checkedSlabs.status]).toEqual([[], [], 'invalid']);
    }
    expect(codes(analyze({ ...base, plot: [] }))).toEqual(['too-few-points']);
  });

  it('assumptions that would loop or give NaN are refused: zero, negative or NaN floor heights, a storey limit out of range, an unknown use', () => {
    const wrong: Partial<EngineInput>[] = [
      { assumptions: { typicalFloorHeightM: 0 } },
      { assumptions: { typicalFloorHeightM: -3 } },
      { assumptions: { groundFloorHeightM: NaN } },
      { assumptions: { maxStoreys: 1e6 } },
      { assumptions: { maxStoreys: 2.5 } },
      { assumptions: { minUsableWidthM: -1 } },
      { assumptions: { sizeRegime: 'huge' as 'auto' } },
      { buildingType: 'casino' as 'condo' },
    ];
    for (const over of wrong) {
      const { analysis, designs, costs, checkedSlabs } = all({ ...base, ...over });
      expect(codes(analysis), JSON.stringify(over)).toEqual(['bad-input']);
      expect([designs, costs, checkedSlabs.status]).toEqual([[], [], 'invalid']);
    }
    expect(codes(analyze({ ...base, zone: 'ย.99' as 'ย.10' }))).toEqual(['unknown-zone']);
  });

  it('the checker refuses a volume it cannot measure, and generateDesigns never throws on a mismatched analysis', () => {
    const volumes = [{ polygon: ring(rectangle(5, 5, 20, 20)), baseZ: 0, topZ: NaN }, { polygon: [[NaN, 1]] as unknown as EngineInput['plot'], baseZ: 0, topZ: 5 }, { polygon: ring(rectangle(5, 5, 20, 20)), baseZ: 9, topZ: 3 }];
    const result = check({ ...base, volumes });
    expect(result).toMatchObject({ status: 'invalid', errors: [{ code: 'bad-volume', volumeIndex: 0 }, { code: 'bad-volume', volumeIndex: 1 }, { code: 'bad-volume', volumeIndex: 2 }] });
    // An analysis of one plot handed in with another plot's input.
    const other = { ...base, plot: ring(rectangle(0, 0, 9, 9)) };
    expect(() => generateDesigns(other, analyze(base))).not.toThrow();
    expect(() => generateDesigns({ ...base, roads: [] }, analyze(base))).not.toThrow();
  });
});

describe('P7: the parts that are not computed never read as a pass', () => {
  const hotel: EngineInput = { ...RECT_40x60, zone: 'พ.5', buildingType: 'hotel', hotelRooms: 200 };

  it('analyze marks them NOT_CHECKED and the checker marks them INFO', () => {
    const r = analyze(hotel);
    if (r.status !== 'ok') throw new Error(r.status);
    const p7 = r.eligibility.filter((l) => l.ruleId === 'P7');
    expect(p7.map((l) => [l.result, l.finding])).toEqual([
      ['PASS', '40.0 m of frontage on such a road'],
      ['NOT_CHECKED', 'Connecting roads: not checked'],
      ['NOT_CHECKED', expect.stringMatching(/^Plot within \d+ m of road: not checked$/)],
    ]);
    // No line anywhere says it was not checked and also says PASS.
    for (const l of r.eligibility) if (/not checked/i.test(l.finding)) expect([l.result, l.notChecked]).toEqual(['NOT_CHECKED', true]);
    const checked = check({ ...hotel, volumes: [box(6, 6, 34, 26, 0, 20)] });
    if (checked.status !== 'checked') throw new Error('invalid');
    expect(checked.lines.filter((l) => l.ruleId === 'P7').map((l) => l.result)).toEqual(['PASS', 'INFO', 'INFO']);
    for (const l of checked.lines) if (/not checked/i.test(l.label)) expect(['INFO', 'N/A'], l.ruleId).toContain(l.result);
  });

  it('every eligibility result agrees with its pass flag', () => {
    for (const zone of ['ย.8', 'ย.9', 'ย.10', 'พ.5'] as const) {
      for (const buildingType of ['condo', 'hotel', 'office', 'commercial'] as const) {
        const r = analyze({ ...RECT_40x60, zone, buildingType, roads: [{ edgeIndex: 0, rowWidthM: 8 }] });
        if (r.status === 'invalid') throw new Error('invalid');
        for (const l of r.eligibility) expect(l.pass, `${zone} ${buildingType} ${l.ruleId}`).toBe(l.result !== 'FAIL');
      }
    }
  });

  it('a condo has no P7 line in any zone, on any road, in analyze or in the checker', () => {
    for (const zone of ['ย.8', 'ย.9', 'ย.10', 'พ.5'] as const) {
      for (const rowWidthM of [6, 12, 30]) {
        const input: EngineInput = { ...RECT_40x60, zone, buildingType: 'condo', roads: [{ edgeIndex: 0, rowWidthM }] };
        const r = analyze(input);
        if (r.status === 'invalid') throw new Error('invalid');
        expect(r.eligibility.filter((l) => l.ruleId === 'P7'), `${zone} ${rowWidthM}`).toEqual([]);
        const checked = check({ ...input, volumes: [box(6, 6, 34, 26, 0, 20)] });
        expect(checked.status === 'checked' && checked.lines.some((l) => l.ruleId === 'P7'), `${zone} ${rowWidthM}`).toBe(false);
      }
    }
  });
});

describe('B49 measures to the road edge, never to the line through it (ruling)', () => {
  const demo = (JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8')) as { features: { geometry: { coordinates: [number, number][][] } }[] }).features[0]!.geometry.coordinates[0]!;
  const okOf = (r: ReturnType<typeof analyze>) => {
    if (r.status !== 'ok') throw new Error(r.status);
    return r;
  };
  /** Storeys whose top is at most 2 × (road width + the setback already kept) lose nothing to B49. */
  const uncut = (r: ReturnType<typeof okOf>, rowWidthM: number, setbackM: number) => r.slabs.filter((s) => s.topZ <= 2 * (rowWidthM + setbackM));

  it('QA repro 1: the demo plot with a 12 m road on edge A only keeps its full footprint up to 36 m', () => {
    // The line through edge A runs across this concave plot. Measured to the line, storeys 1 to 3 came out at 902, 867 and 829 m².
    const r = okOf(analyze({ plot: demo, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo' }));
    const ground = r.slabs[0]!.areaM2;
    expect(ground).toBeGreaterThan(1016);
    expect(ground).toBeLessThan(1018);
    // M33-4 already keeps 6 m, so B49 (top ÷ 2 − 12 m) first bites above 36 m: ten storeys, the tenth topping at 33.3 m.
    const free = uncut(r, 12, 6);
    expect(free).toHaveLength(10);
    for (const s of free) {
      expect(s.areaM2, `storey ${s.storey}`).toBeCloseTo(ground, 6);
      expect(s.setbacks.flatMap((d) => d.ruleIds), `storey ${s.storey}`).not.toContain('B49');
    }
    expect(r.slabs[10]!.areaM2).toBeLessThan(ground);
    expect(r.slabs[10]!.setbacks.find((d) => d.edgeIndex === 0)).toMatchObject({ distanceM: 36.5 / 2 - 12, ruleIds: ['B49'] });
  });

  it('QA repro 2: with a 12 m road on every edge the ground floor is the setback footprint, not 306 m²', () => {
    const roads = demo.slice(0, -1).map((_, edgeIndex) => ({ edgeIndex, rowWidthM: 12 }));
    const r = okOf(analyze({ plot: demo, roads, zone: 'พ.5', buildingType: 'condo' }));
    const oneRoad = okOf(analyze({ plot: demo, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo' }));
    // 6 m from every edge either way (M33-4), so the two ground floors are the same shape.
    expect(r.slabs[0]!.areaM2).toBeCloseTo(oneRoad.slabs[0]!.areaM2, 6);
    for (const s of uncut(r, 12, 6)) expect(s.areaM2, `storey ${s.storey}`).toBeCloseTo(r.slabs[0]!.areaM2, 6);
    // At 36.5 m every edge keeps 6.25 m. QA's independent model (nearest road segment, 0.5 m grid) gives 967 m².
    expect(Math.abs(r.slabs[10]!.areaM2 - 967)).toBeLessThan(10);
  });

  // An L: the road is the inner edge (40,20) → (20,20). The arm x < 20, y > 20 lies behind the line through it.
  const L: EngineInput = { plot: ring([[0, 0], [40, 0], [40, 20], [20, 20], [20, 60], [0, 60]]), roads: [{ edgeIndex: 2, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo' };

  it('a volume behind the line through the road edge is measured to the edge', () => {
    // Nearest point of the road edge to the box (5..15, 40..55) is its end (20,20): √(5² + 20²) = 20.62 m. Allowed 2 × (20.62 + 12) = 65.23 m.
    const line = (topZ: number) => {
      const c = check({ ...L, volumes: [box(5, 40, 15, 55, 0, topZ)] });
      if (c.status !== 'checked') throw new Error('invalid');
      return c.lines.find((l) => l.ruleId === 'B49')!;
    };
    expect(line(30)).toMatchObject({ result: 'PASS', required: expect.closeTo(2 * (Math.hypot(5, 20) + 12), 6), measured: 30 });
    expect(line(65)).toMatchObject({ result: 'PASS' });
    expect(line(66)).toMatchObject({ result: 'FAIL', required: expect.closeTo(65.231, 2) });
  });

  it('the envelope of the L keeps the arm behind the line, and passes the checker on B49 at every storey', () => {
    const r = okOf(analyze(L));
    expect(uncut(r, 12, 6).length).toBeGreaterThanOrEqual(10);
    for (const s of uncut(r, 12, 6)) expect(s.areaM2).toBeCloseTo(r.slabs[0]!.areaM2, 6);
    const c = check({ ...L, volumes: slabVolumes(r.slabs) });
    if (c.status !== 'checked') throw new Error('invalid');
    expect(c.lines.find((l) => l.ruleId === 'B49')).toMatchObject({ result: 'PASS' });
    // A storey pushed up by one more floor height at the top fails: the checker is not simply lenient.
    const top = r.slabs[r.slabs.length - 1]!;
    const raised = check({ ...L, volumes: [...slabVolumes(r.slabs), ...slabVolumes([{ ...top, baseZ: top.topZ, topZ: top.topZ + 3.2 }])] });
    expect(raised.status === 'checked' && raised.lines.find((l) => l.ruleId === 'B49')!.result).toBe('FAIL');
  });
});

describe('access caps the class of building (ruling): M33-2 failing means low-rise only', () => {
  const QA = { zone: 'ย.10', buildingType: 'condo' } as const;
  const rect = (w: number, d: number) => ring(rectangle(0, 0, w, d));
  const okOf = (r: ReturnType<typeof analyze>) => {
    if (r.status !== 'ok') throw new Error(r.status);
    return r;
  };
  const cases: Record<string, EngineInput> = {
    '26 × 80 m, 6 m road': { ...QA, plot: rect(26, 80), roads: [{ edgeIndex: 0, rowWidthM: 6 }] },
    '20 × 30 m, 8 m road': { ...QA, plot: rect(20, 30), roads: [{ edgeIndex: 0, rowWidthM: 8 }] },
    '15 × 25 m, 5 m road': { ...QA, plot: rect(15, 25), roads: [{ edgeIndex: 0, rowWidthM: 5 }] },
    '30 × 30 m corner, two 6 m roads': { ...QA, plot: rect(30, 30), roads: [{ edgeIndex: 0, rowWidthM: 6 }, { edgeIndex: 3, rowWidthM: 6 }] },
    '40 × 60 m, 12 m road': { ...RECT_40x60 },
    '40 × 60 m, 30 m road, พ.5': { ...RECT_40x60, zone: 'พ.5', roads: [{ edgeIndex: 0, rowWidthM: 30 }] },
    '250 × 250 m, 12 m road, พ.5': { plot: rect(250, 250), roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo' },
    'L, 12 m road': { ...QA, plot: ring([[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]]), roads: [{ edgeIndex: 0, rowWidthM: 12 }] },
    '12 × 50 m, 6 m road': { ...QA, plot: rect(12, 50), roads: [{ edgeIndex: 0, rowWidthM: 6 }] },
    '40 × 60 m, 9 m frontage on 12 m and the rest on 8 m': { ...QA, plot: ring([[0, 0], [9, 0], [40, 0], [40, 60], [0, 60]]), roads: [{ edgeIndex: 0, rowWidthM: 12 }, { edgeIndex: 1, rowWidthM: 8 }] },
  };

  it('QA repro: 26 × 80 m on a 6 m road is 6 storeys and 20.5 m, not 47 storeys and 16,640 m²', () => {
    const input = cases['26 × 80 m, 6 m road']!;
    const r = okOf(analyze(input));
    expect(r.regime).toMatchObject({ kind: 'low-rise-only', reason: 'M33-2' });
    expect(r.regime!.note).toBe('A high-rise or extra-large building needs a plot side at least 12 m long on a road with a right of way of at least 10 m. The widest road here is 6 m, so this shows the largest building under 23 m and 10,000 m².');
    expect(r.envelopeHeightM).toBeCloseTo(20.5, 6);
    expect(r.slabs).toHaveLength(6);
    expect(r.sizeRegime).toMatchObject({ extraLarge: false, highRise: false, m334BuildingWide: false });
    // Sides and rear 3 m, road 3 m (6 m from the centre line): 20 × 74 = 1,480 m² a floor; B49 trims the top storeys.
    expect(r.slabs[0]!.areaM2).toBeCloseTo(20 * 74, 3);
    expect(r.budgets.achievableGfaM2).toBeGreaterThan(6839);
    expect(r.budgets.achievableGfaM2).toBeLessThan(10000);
    expect(r.budgets.achievableGfaM2).toBeLessThanOrEqual(r.budgets.envelopeAreaM2);
    expect(r.appliedRules.find((a) => a.rule.id === 'M33-4')!.applies).toBe(false);
    // With the road at 10 m the plot would hold a high-rise.
    expect(r.regime!.highRiseIfAccess).toMatchObject({ roadWidthM: 10 });
    expect(r.regime!.highRiseIfAccess!.achievableGfaM2!).toBeGreaterThan(r.budgets.achievableGfaM2);
    // Every design stays inside the same limits and none fails M33-2.
    for (const d of generateDesigns(input, r)) {
      expect(d.check.summary.heightM, d.id).toBeLessThan(23);
      expect(d.check.summary.gfaM2, d.id).toBeLessThan(10000);
      expect(d.check.summary.failedRuleIds, d.id).not.toContain('M33-2');
    }
  });

  it('every plot with no 12 m side on a 10 m road is held under 23 m and 10,000 m², with M33-4 on or off, whatever regime the user asks for', () => {
    for (const [name, input] of Object.entries(cases)) {
      const access = name.includes('12 m road') || name.includes('30 m road');
      for (const off of [[], ['M33-4'], ['B49'], ['B49', 'M33-4']] as const) {
        for (const sizeRegime of ['auto', 'extra-large', 'standard'] as const) {
          const enabledRules = engine.RULE_IDS.filter((id) => !(off as readonly string[]).includes(id));
          const r = analyze({ ...input, enabledRules, assumptions: { sizeRegime } });
          if (r.status === 'invalid') throw new Error('invalid');
          const label = `${name}, off: ${off.join(' ') || 'none'}, ${sizeRegime}`;
          expect(r.regime?.kind === 'low-rise-only', label).toBe(!access);
          if (access) continue;
          expect(r.envelopeHeightM, label).toBeLessThan(23);
          expect(r.budgets.achievableGfaM2, label).toBeLessThan(10000);
          expect(r.budgets.maxGfaM2, label).toBeLessThanOrEqual(10000);
          expect(r.sizeRegime, label).toMatchObject({ extraLarge: false, highRise: false });
        }
      }
    }
    // A 12 m road with only 9 m of frontage on it: the note names the frontage, and a wider road elsewhere would help.
    const short = okOf(analyze(cases['40 × 60 m, 9 m frontage on 12 m and the rest on 8 m']!));
    expect(short.regime!.note).toContain('The longest such side here is 9.0 m');
    // Switching M33-2 off lifts the cap.
    const lifted = okOf(analyze({ ...cases['26 × 80 m, 6 m road']!, enabledRules: engine.RULE_IDS.filter((id) => id !== 'M33-2') }));
    expect(lifted.regime).toBeUndefined();
    expect(lifted.envelopeHeightM).toBeGreaterThan(23);
  });

  it('second tier: a 12 m road caps floor area at 30,000 m²; an 18 m road does not (QA repro, 250 × 250 m, พ.5)', () => {
    const big = (rowWidthM: number): EngineInput => ({ plot: rect(250, 250), roads: [{ edgeIndex: 0, rowWidthM }], zone: 'พ.5', buildingType: 'condo' });
    const r12 = okOf(analyze(big(12)));
    expect(r12.regime).toMatchObject({ kind: 'gfa-capped', reason: 'M33-2', highRiseIfAccess: { roadWidthM: 18 } });
    expect(r12.regime!.note).toBe('A building over 30,000 m² needs a plot side at least 12 m long on a road with a right of way of at least 18 m. The widest road here is 12 m, so floor area is capped at 30,000 m².');
    expect(r12.budgets).toMatchObject({ maxGfaM2: 30000, gfaBindingRuleIds: ['M33-2'] });
    expect(r12.budgets.farCapM2).toBeCloseTo(625000, 2);
    expect(r12.budgets.achievableGfaM2).toBeCloseTo(30000, 6);
    expect(r12.sizeRegime.extraLarge).toBe(true);
    expect(r12.eligibility.find((l) => l.ruleId === 'M33-2')).toMatchObject({ result: 'PASS' });
    expect(r12.regime!.highRiseIfAccess!.achievableGfaM2!).toBeGreaterThan(30000);
    // FAR 10 × 62,500 m² = 625,000 m², and nothing holds it back on a 30 m road.
    const r30 = okOf(analyze(big(30)));
    expect(r30.regime).toBeUndefined();
    expect(r30.budgets.maxGfaM2).toBeCloseTo(625000, 3);
    expect(okOf(analyze(big(18))).regime).toBeUndefined();
    expect(okOf(analyze(big(17.9))).regime?.kind).toBe('gfa-capped');
    // A plot whose own cap is under 30,000 m² is not told about a limit that takes nothing away.
    expect(okOf(analyze({ ...RECT_40x60, zone: 'พ.5' })).regime).toBeUndefined();
    // Designs stay within the tier, and the checker fails one that does not.
    for (const d of generateDesigns(big(12), r12)) {
      expect(d.check.summary.gfaM2, d.id).toBeLessThanOrEqual(30000 + 1e-6);
      expect(d.check.summary.failedRuleIds, d.id).not.toContain('M33-2');
    }
    const over = check({ ...big(12), volumes: [{ ...box(20, 30, 230, 230, 0, 14.1), floors: 4 }] });
    if (over.status !== 'checked') throw new Error('invalid');
    // 210 × 200 × 4 = 168,000 m² on a 12 m road.
    expect(over.summary.failedRuleIds).toContain('M33-2');
  });

  it('the thin-plot warning reads the narrowest width, not area over perimeter', () => {
    const warns = (plot: EngineInput['plot']) => {
      const r = analyze({ ...RECT_40x60, plot });
      if (r.status === 'invalid') throw new Error('invalid');
      return r.warnings.filter((w) => w.code === 'sliver-plot').map((w) => w.message);
    };
    // A 6 × 6 m square is small, not thin. Area ÷ half the perimeter gave 3.0 m.
    expect(warns(rect(6, 6))).toEqual([]);
    expect(warns(rect(5, 80))).toEqual(['The plot is very thin: about 5.0 m across at its narrowest.']);
    expect(warns(rect(40, 60))).toEqual([]);
    // A 4 m strip lying at 45°.
    expect(warns(ring([[0, 0], [50, 50], [50 - 4 * Math.SQRT1_2, 50 + 4 * Math.SQRT1_2], [-4 * Math.SQRT1_2, 4 * Math.SQRT1_2]]))).toEqual(['The plot is very thin: about 4.0 m across at its narrowest.']);
  });

  it('the checker fails a design of 23 m or more, or 10,000 m² or more, on such a plot', () => {
    const input = cases['26 × 80 m, 6 m road']!;
    const m332 = (volumes: Parameters<typeof check>[0]['volumes']) => {
      const c = check({ ...input, volumes });
      if (c.status !== 'checked') throw new Error('invalid');
      return c.summary.failedRuleIds.includes('M33-2');
    };
    expect(m332([{ ...box(3, 3, 23, 77, 0, 20.5), floors: 6 }])).toBe(false);
    expect(m332([{ ...box(6, 6, 20, 74, 0, 23.7), floors: 7 }])).toBe(true);
    // 20 × 74 × 7 floors = 10,360 m² under 23 m.
    expect(m332([{ ...box(3, 3, 23, 77, 0, 22.9), floors: 7 }])).toBe(true);
  });

  it('a rule cost is the full analysis with the rule off minus the analysis as it is (ruling)', () => {
    let worstMs = 0;
    for (const [name, input] of Object.entries(cases)) {
      const base = analyze(input);
      if (base.status === 'invalid') throw new Error('invalid');
      const t0 = performance.now();
      const costs = ruleCosts(input);
      worstMs = Math.max(worstMs, performance.now() - t0);
      expect(costs.map((c) => c.ruleId), name).toEqual(engine.GEOMETRIC_RULE_IDS);
      for (const cost of costs) {
        const off = analyze({ ...input, enabledRules: engine.RULE_IDS.filter((id) => id !== cost.ruleId) });
        if (off.status === 'invalid') throw new Error('invalid');
        const label = `${name}, ${cost.ruleId} off`;
        expect(Math.abs(off.budgets.envelopeAreaM2 - base.budgets.envelopeAreaM2 - cost.floorAreaDeltaM2), label).toBeLessThan(1);
        expect(Math.abs(off.budgets.achievableGfaM2 - base.budgets.achievableGfaM2 - cost.buildableDeltaM2), label).toBeLessThan(1);
        expect(Math.abs(off.envelopeHeightM - base.envelopeHeightM - cost.heightDeltaM), label).toBeLessThan(1e-6);
        expect(Math.abs((off.slabs[0]?.areaM2 ?? 0) - (base.slabs[0]?.areaM2 ?? 0) - cost.footprintDeltaM2), label).toBeLessThan(1);
      }
    }
    console.log(`ruleCosts, worst of ${Object.keys(cases).length} plots: ${worstMs.toFixed(0)} ms`);
  });

  it('QA repros: with B49 off the plot stays low-rise only, so B49 costs what it says', () => {
    // Before: "B49 costs 4 m²", and switching it off gave 100 storeys and 14,400 m².
    for (const name of ['20 × 30 m, 8 m road', '15 × 25 m, 5 m road', '30 × 30 m corner, two 6 m roads']) {
      const input = cases[name]!;
      const base = okOf(analyze(input));
      const off = okOf(analyze({ ...input, enabledRules: engine.RULE_IDS.filter((id) => id !== 'B49') }));
      const stated = ruleCosts(input).find((c) => c.ruleId === 'B49')!;
      expect(off.regime?.kind, name).toBe('low-rise-only');
      expect(off.slabs, name).toHaveLength(6);
      expect(off.budgets.achievableGfaM2 - base.budgets.achievableGfaM2, name).toBeCloseTo(stated.buildableDeltaM2, 3);
      expect(stated.buildableDeltaM2, name).toBeLessThan(100);
      expect(stated.unbounded, name).toBe(false);
    }
  });
});
