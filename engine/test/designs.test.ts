import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze, check, generateDesigns, GEOMETRIC_CHECK_IDS, parkingRequired, ZONES, type Design, type EngineInput, type LonLat } from '../src';
import { RECT_40x60, rectangle, ring, toLonLat, type XY } from './fixtures';
import { limitMs, limitNote, SLOW_TEST_TIMEOUT_MS } from './perfBudget';

const designsFor = (input: EngineInput, options?: Parameters<typeof generateDesigns>[2]) => generateDesigns(input, analyze(input), options);
const geometricFails = (d: Design) => d.check.lines.filter((l) => l.pass === false && GEOMETRIC_CHECK_IDS.includes(l.ruleId)).map((l) => l.ruleId);
const byId = (designs: Design[]) => Object.fromEntries(designs.map((d) => [d.id, d])) as Record<Design['id'], Design>;

/** Holds for every design on every plot: the contract with the checker, and the generator's claim against the checker's verdict. */
function expectSound(designs: Design[], label: string) {
  expect(designs.map((d) => d.id), label).toEqual(['tower-podium', 'twin-slabs', 'courtyard', 'max-area']);
  for (const d of designs) {
    // A design is either placed, or it has no volumes and says it does not fit. Nothing is ever drawn outside the plot.
    if (!d.fits && d.volumes.length > 0) {
      // A poor fit is shown with its real check and says so first.
      expect(d.notes[0], `${label} ${d.id}`).toMatch(/^Doesn't fit this plot well: it holds [\d,]+ m², \d+% of the [\d,]+ m² this plot can hold\./);
      expect(d.id).not.toBe('max-area');
    } else if (!d.fits) {
      expect(d.volumes, `${label} ${d.id}: not fitting, so nothing is drawn`).toEqual([]);
      expect(d.check.summary, `${label} ${d.id}: an empty design must not read as a pass`).toMatchObject({ pass: false, failedRuleIds: ['PLOT'] });
      expect(d.check.lines[0]!.label).toMatch(/does not fit on this plot|could not be checked/);
      expect(d.notes[0]).toBeTruthy();
      continue;
    }
    expect(d.volumes.length, `${label} ${d.id}: marked as fitting`).toBeGreaterThan(0);
    for (const v of d.volumes) {
      expect(v.topZ).toBeGreaterThan(v.baseZ);
      expect(Number.isInteger(v.floors) && v.floors >= 1).toBe(true);
    }
    expect(geometricFails(d), `${label} ${d.id}: placed`).toEqual([]);
    // Volumes that share a level must not overlap in plan: their areas add up to the area they cover together.
    const ground = d.volumes.filter((v) => v.baseZ === 0);
    expect(ground.reduce((s, v) => s + v.footprintM2, 0), `${label} ${d.id}: overlap at ground`).toBeCloseTo(d.check.summary.groundCoverageM2, 1);
    expect(d.volumes.reduce((s, v) => s + v.footprintM2 * v.floors, 0)).toBeCloseTo(d.check.summary.gfaM2, 0);
  }
}

describe('1. the 40 × 60 m พ.5 (2013 plan) rectangle with a 12 m road', () => {
  const input: EngineInput = { ...RECT_40x60, zone: 'พ.5' };
  const analysis = analyze(input);
  const designs = generateDesigns(input, analysis);
  const d = byId(designs);

  it('gives four designs, and the three typologies pass every geometric line', () => {
    expectSound(designs, 'พ.5 rectangle');
    for (const id of ['tower-podium', 'twin-slabs', 'courtyard'] as const) {
      expect(d[id].fits, id).toBe(true);
      expect(geometricFails(d[id]), id).toEqual([]);
      for (const ruleId of ['B49', 'B50', 'M55-50', 'M33-4'] as const) expect(d[id].check.lines.find((l) => l.ruleId === ruleId)!.result, `${id} ${ruleId}`).toBe('PASS');
    }
    expect(d['twin-slabs'].check.lines.find((l) => l.ruleId === 'M33-3')).toMatchObject({ result: 'PASS', required: 6 });
    expect(d['twin-slabs'].check.summary.buildingCount).toBe(2);
    expect(d['tower-podium'].check.summary.buildingCount).toBe(1);
    expect(d.courtyard.check.summary.buildingCount).toBe(1);
  });

  it('the max floor area design passes every rule, tops the others and stays within the cap', () => {
    if (analysis.status !== 'ok') throw new Error(analysis.status);
    const max = d['max-area'].check.summary;
    expect(d['max-area'].check.lines.filter((l) => l.pass === false)).toEqual([]);
    for (const id of ['tower-podium', 'twin-slabs', 'courtyard'] as const) expect(max.gfaM2).toBeGreaterThanOrEqual(d[id].check.summary.gfaM2);
    expect(max.gfaM2).toBeLessThanOrEqual(analysis.budgets.maxGfaM2);
    // The envelope holds 33,941.6 m², more than the cap, so the ceiling here is the FAR cap of 24,000 m².
    expect(max.gfaM2).toBeGreaterThan(23999);
  });

  it('the designs are different massings', () => {
    // Tower: a podium of 3 storeys and a plate of 600 to 1,200 m² that reaches at least 23 m.
    const tower = d['tower-podium'];
    expect(tower.volumes.map((v) => v.role).sort()).toEqual(['podium', 'tower']);
    expect(tower.parameters.plateM2).toBeGreaterThanOrEqual(600);
    expect(tower.parameters.plateM2).toBeLessThanOrEqual(1200);
    expect(tower.check.summary.highRise).toBe(true);
    expect(d['twin-slabs'].check.summary.heightM).toBeLessThan(tower.check.summary.heightM);
    expect(d.courtyard.check.summary.floors).toBeGreaterThanOrEqual(8);
    expect(d.courtyard.check.summary.floors).toBeLessThanOrEqual(12);
    // The courtyard's yard is open: the ring covers less than the rectangle it stands on.
    expect(d.courtyard.parameters.yardWidthM! * d.courtyard.parameters.yardDepthM!).toBeGreaterThan(36);
    const gfas = designs.map((x) => Math.round(x.check.summary.gfaM2));
    expect(new Set(gfas).size).toBe(4);
  });

  it('carries the verdict of the public checker, run again from scratch', () => {
    for (const design of designs) {
      const again = check({ ...input, volumes: design.volumes });
      if (again.status !== 'checked') throw new Error('not checked');
      expect(again.summary).toEqual(design.check.summary);
    }
  });
});

describe('2. concave plots', () => {
  const L: XY[] = [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]];
  const U: XY[] = [[0, 0], [60, 0], [60, 50], [40, 50], [40, 20], [20, 20], [20, 50], [0, 50]];
  for (const [name, plot] of [['L', L], ['U', U]] as const) {
    it(`${name}-shaped: four designs, and none marked as fitting has a geometric FAIL`, () => {
      const designs = designsFor({ ...RECT_40x60, zone: 'พ.5', plot: ring(plot) });
      expectSound(designs, name);
      expect(designs[3]!.check.summary.pass).toBe(true);
    });
  }

  it('the U is too narrow in each arm for a tower or a ring, and says so through the checker', () => {
    const d = byId(designsFor({ ...RECT_40x60, zone: 'พ.5', plot: ring(U) }));
    expect(d['tower-podium'].fits).toBe(false);
    expect(d.courtyard.fits).toBe(false);
    expect(d.courtyard.check.summary.pass).toBe(false);
  });

  it('the demo plot (research/demo-plot.geojson) with Sukhumvit at 30 m on its long edge', () => {
    const geo = JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8')) as { features: { geometry: { type: string; coordinates: LonLat[][] } }[] };
    const plot = geo.features.find((f) => f.geometry.type === 'Polygon')!.geometry.coordinates[0]!.slice(0, -1);
    const first = analyze({ plot, roads: [{ edgeIndex: 0, rowWidthM: 30 }], zone: 'พ.5', buildingType: 'condo' });
    if (first.status === 'invalid') throw new Error('invalid');
    const longest = first.plot.edges.reduce((a, b) => (b.lengthM > a.lengthM ? b : a));
    const input: EngineInput = { plot, roads: [{ edgeIndex: longest.edgeIndex, rowWidthM: 30 }], zone: 'พ.5', buildingType: 'condo', nearStation: true };
    const designs = designsFor(input);
    expectSound(designs, 'demo plot');
    expect(designs[3]!.check.summary.pass).toBe(true);
  });

  // The plot reviewers load first: 13 corners, concave, about 87 × 28 m, skew to its short road edge.
  // Inside M33-4's 6 m the footprint is 9 to 15 m wide. A 600 m² plate no longer than twice its
  // width needs 17.3 m, and a ring of 8 m wings round a 6 m yard needs 22 m, so neither fits in its
  // usual form. The adapted forms do (brief 15, phase 2): a slender tower and an L-shaped block.
  const demoRoads = [
    ['edge I (Sukhumvit) at 31 m only', [{ edgeIndex: 8, rowWidthM: 31 }]],
    ['edge K at 12 m only', [{ edgeIndex: 10, rowWidthM: 12 }]],
    ['edge I at 31 m and edge K at 12 m', [{ edgeIndex: 8, rowWidthM: 31 }, { edgeIndex: 10, rowWidthM: 12 }]],
  ] as const;
  for (const [name, roads] of demoRoads) {
    it(`the demo plot with the road on ${name}: nothing outside the plot, no setback FAIL, and the tower and courtyard fit in their adapted forms`, () => {
      const geo = JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8')) as { features: { geometry: { type: string; coordinates: LonLat[][] } }[] };
      const input: EngineInput = { plot: geo.features[0]!.geometry.coordinates[0]!, roads: [...roads], zone: 'พ.5', buildingType: 'condo' };
      const designs = designsFor(input);
      expectSound(designs, name);
      const d = byId(designs);
      for (const design of designs) expect(design.check.lines.filter((l) => l.ruleId === 'PLOT' && l.measured !== null && l.measured > 1e-3), design.id).toEqual([]);
      expect(d['tower-podium']).toMatchObject({ name: 'Tower on podium (slender)', fits: true, check: { summary: { pass: true, highRise: true, buildingCount: 1 } } });
      expect(d['tower-podium'].notes[0]).toContain('so the tower is slender');
      expect(d.courtyard).toMatchObject({ name: 'Courtyard (L-shape)', fits: true, check: { summary: { pass: true, buildingCount: 1 } } });
      expect(d.courtyard.notes[0]).toContain('A closed ring does not fit, so the block is an L');
      // The slender tower stands no taller than ten times its narrow side.
      const plate = d['tower-podium'].volumes.find((v) => v.role === 'tower')!;
      expect(plate.topZ).toBeLessThanOrEqual(10 * Math.sqrt(d['tower-podium'].parameters.plateM2! / 3) + 1e-6);
      // Two slabs end to end along the 87 m side, which no frame aligned to the short road edge can hold.
      expect(d['twin-slabs']).toMatchObject({ fits: true, check: { summary: { pass: true, buildingCount: 2 } } });
      expect(d['twin-slabs'].check.summary.gfaM2).toBeGreaterThan(6000);
      // Every volume of every design lies inside the envelope storey by storey: the checker's setback lines all pass.
      for (const design of designs) expect(geometricFails(design), design.id).toEqual(design.volumes.length === 0 ? ['PLOT'] : []);
      expect(d['max-area'].check.summary.pass).toBe(true);
      expect(d['max-area'].check.summary.gfaM2).toBeGreaterThanOrEqual(d['twin-slabs'].check.summary.gfaM2);
    });
  }

  it('30 random plots: no design marked as fitting has a geometric FAIL, and the max design never hides one', () => {
    let seed = 4041;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const zones = Object.keys(ZONES) as (keyof typeof ZONES)[];
    let fitted = 0;
    for (let n = 0; n < 30; n++) {
      const vertices = 4 + Math.floor(random() * 9);
      const scale = 20 + random() * 70;
      const points: XY[] = Array.from({ length: vertices }, (_, i) => {
        const angle = ((i + random() * 0.6) / vertices) * 2 * Math.PI;
        const radius = scale * (0.45 + random() * 0.55);
        return [radius * Math.cos(angle), radius * Math.sin(angle)] as const;
      });
      const input: EngineInput = { plot: points.map(toLonLat), roads: [{ edgeIndex: 0, rowWidthM: 6 + Math.floor(random() * 30) }], zone: zones[Math.floor(random() * zones.length)]!, buildingType: 'condo' };
      const designs = designsFor(input);
      expectSound(designs, `case ${n} ${JSON.stringify(points)} ${JSON.stringify(input.roads)} ${input.zone}`);
      fitted += designs.filter((d) => d.fits).length;
    }
    expect(fitted).toBeGreaterThan(40);
  }, SLOW_TEST_TIMEOUT_MS);
});

describe('3. a typology that cannot fit is returned empty, with the reason', () => {
  // 18 × 22 m: 6 m from every edge leaves 6 × 10 m, short of a 600 m² plate and of a slender one 12 m long.
  const d = byId(designsFor({ ...RECT_40x60, zone: 'พ.5', plot: ring(rectangle(0, 0, 18, 22)) }));

  it('the tower is there, marked as not fitting, with no volume and one failing line that says why', () => {
    const tower = d['tower-podium'];
    expect(tower.fits).toBe(false);
    expect(tower.volumes).toEqual([]);
    expect(tower.check.summary).toMatchObject({ pass: false, failedRuleIds: ['PLOT'], gfaM2: 0 });
    expect(tower.notes[0]).toContain('No tower fits');
    expect(tower.check.lines[0]).toMatchObject({ ruleId: 'PLOT', result: 'FAIL', label: 'Tower on podium: does not fit on this plot', status: 'ENGINE' });
    expect(Object.values(tower.areaStatement).every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true);
  });

  it('on a narrow road every design stays under 23 m and 10,000 m², so none fails M33-2', () => {
    const narrow = byId(designsFor({ ...RECT_40x60, zone: 'พ.5', roads: [{ edgeIndex: 0, rowWidthM: 6 }] }));
    for (const id of ['tower-podium', 'twin-slabs', 'courtyard'] as const) {
      expect(narrow[id].check.summary.failedRuleIds.filter((r) => r !== 'PLOT'), id).toEqual([]);
      expect(narrow[id].check.summary).toMatchObject({ highRise: false, extraLarge: false });
    }
    expect(narrow['tower-podium'].notes[0]).toMatch(/^Tower on podium needs a high-rise, and this plot cannot have one\. A high-rise or extra-large building needs/);
    expect(narrow['twin-slabs']).toMatchObject({ fits: true, check: { summary: { pass: true } } });
    expect(narrow['max-area'].check.summary).toMatchObject({ pass: true, highRise: false, extraLarge: false });
    expect(narrow['max-area'].check.summary.gfaM2).toBeLessThan(10000);
  });

  it('a plot with no buildable area still gets four designs, none passing', () => {
    // 5 × 80 m sliver from brief 03: no usable floor.
    const input: EngineInput = { ...RECT_40x60, plot: ring(rectangle(0, 0, 5, 80)), roads: [{ edgeIndex: 0, rowWidthM: 12 }], buildingType: 'hotel' };
    expect(analyze(input).status).toBe('no-buildable-area');
    const designs = designsFor(input);
    expect(designs).toHaveLength(4);
    for (const design of designs) expect([design.fits, design.check.summary.pass]).toEqual([false, false]);
  });

  it('an invalid plot gives no designs', () => {
    expect(designsFor({ ...RECT_40x60, plot: [] })).toEqual([]);
  });
});

describe('4. area statement', () => {
  const input: EngineInput = { ...RECT_40x60, zone: 'พ.5' };
  const tower = byId(designsFor(input))['tower-podium'];
  const s = tower.areaStatement;

  it('arithmetic holds for the tower on podium', () => {
    const gfa = tower.check.summary.gfaM2;
    expect(s.plotAreaM2).toBeCloseTo(2400, 3);
    expect(s.gfaM2).toBe(gfa);
    expect(s.farAllowed).toBe(10);
    expect(s.farUsed).toBeCloseTo(gfa / 2400, 9);
    expect(s.coverage).toBeCloseTo(tower.check.summary.groundCoverageM2 / 2400, 9);
    expect(s.efficiency).toBe(0.55);
    expect(s.saleableAreaM2).toBeCloseTo(gfa * 0.55, 6);
    expect(s.yield).toMatchObject({ kind: 'units', value: Math.floor((gfa * 0.55) / 40) });
    // Units of 40 m² are under 60 m², so PK2 asks nothing by use and PK3 sets it: 1 per 120 m² of GFA.
    expect(s.parking).toMatchObject({ byUseSpaces: 0, largeBuildingSpaces: Math.ceil(gfa / 120), requiredSpaces: Math.ceil(gfa / 120) });
    const basement = s.parking.requiredSpaces * 27;
    expect(s.parking.basementAreaM2).toBe(basement);
    expect(s.builtUpAreaM2).toBeCloseTo(gfa + basement, 6);
    expect(s.firstCost.lowTHB).toBeCloseTo(gfa * 25000 + basement * 20000, 3);
    expect(s.firstCost.highTHB).toBeCloseTo(gfa * 30000 + basement * 25200, 3);
    expect(s.firstCost.highTHB!).toBeGreaterThan(s.firstCost.lowTHB!);
    expect(s.firstCost.lowTHB).toBe(s.firstCost.aboveGroundLowTHB! + s.firstCost.basementLowTHB!);
    expect(s.permeablePlantingRequiredM2).toBeCloseTo(s.openSpaceRequiredM2 / 2, 9);
  });

  it('labels every market input as an assumption with a source, and states P3b, P6 and the minimum width', () => {
    for (const a of s.assumptions) {
      expect(a.kind).toBe('ASSUMPTION');
      expect(a.source.length).toBeGreaterThan(10);
      expect(a.source).not.toContain('PENDING');
    }
    expect(s.assumptions.find((a) => a.key === 'efficiency')).toMatchObject({ value: 0.55, range: [0.53, 0.61] });
    expect(s.assumptions.find((a) => a.key === 'minUsableWidthM')).toMatchObject({ value: 3, kind: 'ASSUMPTION' });
    expect(s.notes.join(' ')).toContain('every roofed floor above ground, parking floors included');
    expect(s.notes.join(' ')).toContain('up to +20% is possible for public benefits, not modelled');
  });

  it('takes user overrides, and leaves unsourced lines empty', () => {
    const custom = byId(designsFor(input, { market: { efficiency: 0.6, unitSizeM2: 65 } }))['tower-podium'].areaStatement;
    expect(custom.saleableAreaM2).toBeCloseTo(custom.gfaM2 * 0.6, 6);
    // Units of 65 m² are over 60 m², so PK2 asks 1 per unit.
    expect(custom.parking.byUseSpaces).toBe(custom.yield.value);
    expect(custom.assumptions.find((a) => a.key === 'efficiency')!.source).toContain('Set by the user');
    const hotel = byId(designsFor({ ...input, buildingType: 'hotel', hotelRooms: 200 }))['tower-podium'].areaStatement;
    expect(hotel.saleableAreaM2).toBeNull();
    expect(hotel.yield).toMatchObject({ kind: 'keys', value: 200 });
    expect(hotel.assumptions.find((a) => a.key === 'efficiency')).toMatchObject({ value: null });
    expect(hotel.firstCost.lowTHB).not.toBeNull();
    // 200 rooms: 10 for the first 30, 14 for the next 70, 10 for the last 100 = 34.
    expect(hotel.parking.byUseSpaces).toBe(34);
    const commercial = byId(designsFor({ ...input, buildingType: 'commercial' }))['tower-podium'].areaStatement;
    expect(commercial.firstCost.lowTHB).toBeNull();
  });

  it('parking follows PK1 to PK3 (the RULES.md example)', () => {
    const condo = (unitSizeM2: number) => parkingRequired({ buildingType: 'condo', gfaM2: 30000, heightM: 60, unitsOrKeys: 400, unitSizeM2 });
    expect(condo(35)).toMatchObject({ byUseSpaces: 0, largeBuildingSpaces: 250, requiredSpaces: 250 });
    expect(condo(60)).toMatchObject({ byUseSpaces: 400, largeBuildingSpaces: 250, requiredSpaces: 400 });
    expect(parkingRequired({ buildingType: 'office', gfaM2: 12000, heightM: 40, unitsOrKeys: null, unitSizeM2: null })).toMatchObject({ byUseSpaces: 200, largeBuildingSpaces: 100, requiredSpaces: 200 });
    expect(parkingRequired({ buildingType: 'hotel', gfaM2: 1500, heightM: 12, unitsOrKeys: 30, unitSizeM2: null })).toMatchObject({ byUseSpaces: 10, largeBuildingSpaces: null, requiredSpaces: 10 });
    expect(parkingRequired({ buildingType: 'hotel', gfaM2: 1500, heightM: 12, unitsOrKeys: 100, unitSizeM2: null }).byUseSpaces).toBe(24);
    // 15 m tall and over 1,000 m² is a large building too.
    expect(parkingRequired({ buildingType: 'condo', gfaM2: 1200, heightM: 15, unitsOrKeys: 20, unitSizeM2: 40 }).largeBuildingSpaces).toBe(10);
  });
});

describe('6. performance', () => {
  // The 12-vertex concave plot of brief 03's performance test.
  const plot: XY[] = [[0, 0], [70, 0], [120, 5], [125, 60], [118, 110], [100, 150], [70, 145], [66, 100], [50, 98], [45, 148], [5, 140], [-4, 60]];
  const median = (input: EngineInput) => {
    const analysis = analyze(input);
    for (let i = 0; i < 3; i++) generateDesigns(input, analysis);
    const times: number[] = [];
    for (let i = 0; i < 7; i++) {
      const t0 = performance.now();
      const designs = generateDesigns(input, analysis);
      times.push(performance.now() - t0);
      expect(designs).toHaveLength(4);
    }
    return times.sort((a, b) => a - b)[3]!;
  };

  it('four designs and their checks in under 150 ms on a 12-vertex plot (median of 7 after warm-up)', () => {
    const wide = median({ plot: ring(plot), roads: [{ edgeIndex: 0, rowWidthM: 60 }, { edgeIndex: 1, rowWidthM: 60 }], zone: 'ย.10', buildingType: 'condo', assumptions: { maxStoreys: 60 } });
    // Narrow roads make B49 step the envelope at every storey, which is the most volumes the max design can have.
    const narrow = median({ plot: ring(plot), roads: [{ edgeIndex: 0, rowWidthM: 18 }, { edgeIndex: 1, rowWidthM: 18 }], zone: 'ย.10', buildingType: 'condo' });
    console.log(`generateDesigns, 12 vertices: median ${wide.toFixed(1)} ms with 60 m roads, ${narrow.toFixed(1)} ms with 18 m roads. ${limitNote(150)}`);
    expect(wide).toBeLessThan(limitMs(150));
    expect(narrow).toBeLessThan(limitMs(150));
  }, SLOW_TEST_TIMEOUT_MS);
});

describe('a typology that holds under a quarter of what the plot can hold is marked as a poor fit (ruling)', () => {
  it('is shown with its volumes and its real check, fits false, and the note says how little it holds', () => {
    let seed = 99;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const zones = Object.keys(ZONES) as (keyof typeof ZONES)[];
    let poor = 0;
    for (let n = 0; n < 60; n++) {
      const vertices = 4 + Math.floor(random() * 9);
      const scale = 20 + random() * 70;
      const points: XY[] = Array.from({ length: vertices }, (_, i) => {
        const angle = ((i + random() * 0.6) / vertices) * 2 * Math.PI;
        const radius = scale * (0.45 + random() * 0.55);
        return [radius * Math.cos(angle), radius * Math.sin(angle)] as const;
      });
      const input: EngineInput = { plot: points.map(toLonLat), roads: [{ edgeIndex: 0, rowWidthM: 6 + Math.floor(random() * 30) }], zone: zones[Math.floor(random() * zones.length)]!, buildingType: 'condo' };
      const analysis = analyze(input);
      if (analysis.status !== 'ok') continue;
      const capacity = Math.min(analysis.budgets.maxGfaM2, analysis.slabs.reduce((sum, s) => sum + s.areaM2, 0));
      for (const d of generateDesigns(input, analysis).slice(0, 3)) {
        if (d.volumes.length === 0) continue;
        const share = d.check.summary.gfaM2 / capacity;
        expect(d.fits, `case ${n} ${d.id} holds ${(share * 100).toFixed(1)}%`).toBe(share >= 0.25);
        if (!d.fits) {
          poor++;
          expect(d.notes[0]).toContain("Doesn't fit this plot well:");
          expect(d.notes[0]).toContain(`${Math.round(share * 100)}% of the ${Math.round(capacity).toLocaleString('en-US')} m²`);
        }
      }
    }
    expect(poor).toBeGreaterThan(0);
  }, SLOW_TEST_TIMEOUT_MS);
});
