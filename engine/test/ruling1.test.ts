import { describe, expect, it } from 'vitest';
import { analyze, check, type EngineInput } from '../src';
import { box, RECT_40x60, rectangle, ring } from './fixtures';

// Ruling 1: M33-4 is building-wide. Once any part of a building reaches 23 m, or the project
// reaches 10,000 m², the 6 m applies to every part of it, the podium included.
describe('ruling 1: M33-4 applies to the whole building', () => {
  // 30 × 40 m, road 12 m on the 30 m edge, ย.10 (2013 plan): FAR cap 9,600 m², so never extra-large.
  //   Kept under 23 m (2 m then 3 m sides): 956.8 × 2 + 859.2 × 2 + 840 × 2 = 5,312 m² in 6 storeys.
  //   As a high-rise (6 m all round): 18 × 28 = 504 m² a storey for 10 storeys, then B49 trims it. Over 5,312 m² by storey 11.
  // The high-rise holds more floor area, so it is the envelope, and its ground storey is 504 m².
  const SMALL: EngineInput = { plot: ring(rectangle(0, 0, 30, 40)), roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'condo' };

  it('envelope: the storeys under a 23 m part keep 6 m from every edge', () => {
    const r = analyze(SMALL);
    if (r.status !== 'ok') throw new Error(r.status);
    expect(r.sizeRegime).toMatchObject({ extraLarge: false, highRise: true, m334BuildingWide: true, heightHeldBelowHighRise: false });
    expect(r.envelopeHeightM).toBeGreaterThanOrEqual(23);
    expect(Math.abs(r.slabs[0]!.areaM2 - 504)).toBeLessThan(0.5);
    for (const slab of r.slabs) {
      for (const s of slab.setbacks) expect(s.distanceM).toBeGreaterThanOrEqual(6);
    }
    expect(r.slabs[0]!.setbacks.every((s) => s.ruleIds.includes('M33-4'))).toBe(true);
  });

  it('envelope: the alternative with 2 m and 3 m sides stops below 23 m', () => {
    // 40 × 60 held under 10,000 m²: both envelopes reach the limit, and the lower one is kept.
    const r = analyze({ ...RECT_40x60, assumptions: { sizeRegime: 'standard' } });
    if (r.status !== 'ok') throw new Error(r.status);
    expect(r.sizeRegime).toMatchObject({ extraLarge: false, highRise: false, m334BuildingWide: false, heightHeldBelowHighRise: true });
    expect(r.stoppedBy).toBe('high-rise-threshold');
    expect(r.envelopeHeightM).toBeLessThan(23);
    expect(r.slabs.every((slab) => slab.setbacks.every((s) => !s.ruleIds.includes('M33-4')))).toBe(true);
  });

  // Podium 34 × 24 m, 2 storeys (7.7 m), 3 m from both sides. Tower 28 × 20 m on top of it, to 33.3 m, 6 m from both sides.
  // GFA 1,632 + 4,480 = 6,112 m²: a high-rise, not extra-large.
  const podium = box(3, 6, 37, 30, 0, 7.7);
  const tower = box(6, 6, 34, 26, 7.7, 33.3);

  it('checker: a podium 3 m from the side under a 33.3 m tower fails M33-4', () => {
    const result = check({ ...RECT_40x60, volumes: [podium, tower] });
    if (result.status !== 'checked') throw new Error(result.status);
    expect(result.summary).toMatchObject({ highRise: true, extraLarge: false, buildingCount: 1 });
    const line = result.lines.find((l) => l.ruleId === 'M33-4')!;
    expect(line).toMatchObject({ required: 6, result: 'FAIL' });
    expect(line.measured).toBeCloseTo(3, 3);
    expect(line.note).not.toContain('Open question');
    expect(result.summary.failedRuleIds).toEqual(['M33-4']);
  });

  it('checker: the same podium passes once it is 6 m from the sides', () => {
    const result = check({ ...RECT_40x60, volumes: [box(6, 6, 34, 30, 0, 7.7), tower] });
    if (result.status !== 'checked') throw new Error(result.status);
    expect(result.lines.filter((l) => l.pass === false)).toEqual([]);
  });

  it('checker: a separate low building on the same plot is not held to 6 m', () => {
    // 17 × 12 m, 7.7 m tall, 3 m from the side, 10 m behind the podium. It is its own building.
    const result = check({ ...RECT_40x60, volumes: [box(6, 6, 34, 30, 0, 7.7), tower, box(3, 40, 20, 52, 0, 7.7)] });
    if (result.status !== 'checked') throw new Error(result.status);
    expect(result.summary.buildingCount).toBe(2);
    expect(result.lines.find((l) => l.ruleId === 'M33-4')).toMatchObject({ result: 'PASS' });
    expect(result.lines.find((l) => l.ruleId === 'M55-50')!.measured).toBeCloseTo(3, 3);
  });
});
