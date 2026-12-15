import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze, parsePlot, ruleCosts, ruleGeometry, type EngineInput, type LonLat, type RulePrimitive } from '../src';

const demoRing = (JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8')) as { features: { geometry: { coordinates: LonLat[][] } }[] }).features[0]!.geometry.coordinates[0]!;
const DEMO: EngineInput = { plot: demoRing, roads: [{ edgeIndex: 8, rowWidthM: 31 }], zone: 'พ.5', buildingType: 'condo' };

const parsed = parsePlot(DEMO.plot, DEMO.roads!);
if (!parsed.ok) throw new Error('demo plot');
const { frame, edges } = parsed.plot;

const distToEdge = (p: LonLat, index: number) => {
  const e = edges.find((x) => x.index === index)!;
  const [x, y] = frame.toLocal(p);
  const dx = e.b[0] - e.a[0];
  const dy = e.b[1] - e.a[1];
  const t = Math.max(0, Math.min(1, ((x - e.a[0]) * dx + (y - e.a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - e.a[0] - t * dx, y - e.a[1] - t * dy);
};

describe('ruleGeometry on the demo plot', () => {
  const analysis = analyze(DEMO);
  const costs = ruleCosts(DEMO);
  const prims = ruleGeometry(analysis, DEMO, costs);
  const of = <K extends RulePrimitive['kind']>(kind: K) => prims.filter((p): p is Extract<RulePrimitive, { kind: K }> => p.kind === kind);

  it('draws the 6 m clearance 6 m from the plot boundary', () => {
    const lines = of('ground-line').filter((l) => l.ruleId === 'M33-4');
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.label).toBe('6 m clearance');
      expect(line.distanceM).toBe(6);
      for (const p of line.path) expect(Math.min(...edges.map((e) => distToEdge(p, e.index)))).toBeCloseTo(6, 2);
    }
  });

  it('raises one road plane per road side, through the bylaw heights', () => {
    const planes = of('plane');
    expect(planes.map((p) => p.edgeIndex)).toEqual([8]);
    const [farA, , topB] = planes[0]!.corners;
    expect(farA![2]).toBe(0);
    expect(topB![2]).toBeCloseTo(analysis.status === 'ok' ? analysis.envelopeHeightM : NaN, 6);
    // At the far side of the 31 m road the plane is at 0; at the plot edge it is 2 × 31 = 62 m up.
    const far = frame.toLocal([farA![0], farA![1]]);
    const top = frame.toLocal([topB![0], topB![1]]);
    expect(distToEdge([farA![0], farA![1]], 8)).toBeCloseTo(31, 3);
    const run = Math.hypot(top[0] - far[0], top[1] - far[1]);
    const along = (() => { const e = edges.find((x) => x.index === 8)!; return Math.abs(((top[0] - far[0]) * (e.b[0] - e.a[0]) + (top[1] - far[1]) * (e.b[1] - e.a[1])) / e.lengthM); })();
    expect(topB![2] / Math.sqrt(run * run - along * along)).toBeCloseTo(2, 6);
    expect(planes[0]!.label).toBe('Height limit from the road');
  });

  it('marks a rule binding only when switching it off gains floor area', () => {
    const gain = new Map(costs.map((c) => [c.ruleId, c.floorAreaDeltaM2]));
    for (const p of prims.filter((x) => x.kind === 'ground-line' || x.kind === 'plane')) expect(p.binding).toBe((gain.get(p.ruleId) ?? 0) > 1e-6);
    expect(prims.some((p) => p.binding)).toBe(true);
  });

  it('labels in plain English, with no rule codes', () => {
    for (const p of prims) expect(p.label).not.toMatch(/\b(?:M33|M55|B\d\d|P\d)\b/);
  });

  it('is plain data a worker can post', () => {
    expect(structuredClone(prims)).toEqual(prims);
    expect(JSON.parse(JSON.stringify(prims))).toEqual(prims);
  });

  it('keeps the open space as the ground outside the ground floor', () => {
    const area = of('ground-area');
    expect(area).toHaveLength(1);
    expect(area[0]!.label).toMatch(/^Open space: at least [\d,]+ m² kept free$/);
  });

  it('gives nothing for an invalid analysis', () => {
    expect(ruleGeometry({ status: 'invalid', errors: [] }, DEMO, [])).toEqual([]);
  });
});

describe('ruleGeometry ceilings', () => {
  it('puts the floor area limit at the top of the storey that reaches it', () => {
    const analysis = analyze(DEMO);
    if (analysis.status !== 'ok') throw new Error('demo');
    const cap = ruleGeometry(analysis, DEMO).find((p) => p.kind === 'ceiling' && p.label === 'Floor area limit');
    const storey = analysis.budgets.storeyReachingCap;
    if (storey === null) expect(cap).toBeUndefined();
    else expect(cap && cap.kind === 'ceiling' && cap.z).toBe(analysis.slabs[storey - 1]!.topZ);
  });
});

describe('ruleGeometry on a small plot on a narrow road', () => {
  const at = (x: number, y: number): LonLat => [100.56 + x / (111320 * Math.cos((13.74 * Math.PI) / 180)), 13.74 + y / 110574];
  const input: EngineInput = { plot: [at(0, 0), at(30, 0), at(30, 40), at(0, 40)], roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.5', buildingType: 'condo' };
  const small = parsePlot(input.plot, input.roads!);
  if (!small.ok) throw new Error('small plot');
  const lines = ruleGeometry(analyze(input), input).filter((p): p is Extract<RulePrimitive, { kind: 'ground-line' }> => p.kind === 'ground-line');
  const toEdge = (p: LonLat, i: number) => {
    const e = small.plot.edges[i]!;
    const [x, y] = small.plot.frame.toLocal(p);
    const t = Math.max(0, Math.min(1, ((x - e.a[0]) * (e.b[0] - e.a[0]) + (y - e.a[1]) * (e.b[1] - e.a[1])) / e.lengthM ** 2));
    return Math.hypot(x - e.a[0] - t * (e.b[0] - e.a[0]), y - e.a[1] - t * (e.b[1] - e.a[1]));
  };

  it('draws the road setback along the road side only, at its distance', () => {
    const road = lines.filter((l) => l.ruleId === 'B50');
    expect(road).toHaveLength(1);
    expect(road[0]!.edgeIndex).toBe(0);
    expect(road[0]!.label).toBe('Road setback 2 m');
    for (const p of road[0]!.path) expect(toEdge(p, 0)).toBeCloseTo(2, 2);
  });

  it('draws one line for rules that ask the same distance, naming them all', () => {
    const side = lines.filter((l) => l.distanceM === 3);
    expect(side).toHaveLength(1);
    expect([side[0]!.ruleId, ...side[0]!.alsoRuleIds].sort()).toEqual(['B54', 'M55-50']);
    expect(side[0]!.label).toBe('3 m from neighbouring land');
  });
});
