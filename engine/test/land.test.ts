import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeOpenLand, isOnOpenLand, MIN_OPEN_LAND_M2, openLandAreas, openLandAt, parsePlot, roadSidesFor, type LandContext, type LonLat } from '../src';
import { bakedOpenLand, bundledSite, openLandFeatures } from './landSite';

/** Local metres near Asok to lon/lat, close enough for synthetic sites. */
const at = (x: number, y: number): LonLat => [100.56 + x / 108_000, 13.74 + y / 110_600];
const rect = (x0: number, y0: number, x1: number, y1: number): LonLat[] => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];

/** Small buildings at the corners of the mapped area, 30 m outside the roads. */
const corners = [rect(-32, -32, -30, -30), rect(230, -32, 232, -30), rect(230, 230, 232, 232), rect(-32, 230, -30, 232)].map((ring) => ({ ring }));
const ROADS = [
  { path: [at(-40, 0), at(240, 0)], name: 'Test Road' },
  { path: [at(-40, 200), at(240, 200)], name: 'Test Road' },
  { path: [at(0, -40), at(0, 240)], name: 'Side Road' },
  { path: [at(200, -40), at(200, 240)], name: 'Side Road' },
];
/** A 200 m block between four roads, with one 40 m square building in it. */
const block: LandContext = { roads: ROADS, buildings: [...corners, { ring: rect(80, 80, 120, 120) }] };

function inside([x, y]: LonLat, ring: readonly LonLat[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

describe('open land on a synthetic block', () => {
  it('offers the land round a building as single rings that leave the building out', () => {
    const ring = openLandAt(at(20, 100), block);
    expect(ring).not.toBeNull();
    expect(inside(at(20, 100), ring!)).toBe(true);
    expect(inside(at(100, 100), ring!)).toBe(false);
    expect(isOnOpenLand(ring!, block)).toEqual({ ok: true });
    expect(parsePlot(ring!, []).ok).toBe(true);
  });

  it('offers nothing on a building or on a road', () => {
    expect(openLandAt(at(100, 100), block)).toBeNull();
    expect(openLandAt(at(100, 1), block)).toBeNull();
  });

  it('refuses a corner in a building, an edge through one and a building inside the outline', () => {
    expect(isOnOpenLand(rect(90, 50, 110, 90), block)).toMatchObject({ ok: false, reason: 'corner-in-building' });
    expect(isOnOpenLand(rect(70, 95, 130, 105), block)).toMatchObject({ ok: false, reason: 'edge-crosses-building' });
    expect(isOnOpenLand(rect(60, 60, 140, 140), block)).toMatchObject({ ok: false, reason: 'building-inside' });
  });

  it('refuses an outline that a road runs through, or that holds a stretch of road', () => {
    const across = isOnOpenLand(rect(20, -10, 60, 30), block);
    expect(across).toMatchObject({ ok: false, reason: 'crosses-road' });
    expect(across.ok === false && across.at[0]).toBeCloseTo(at(60, 0)[0], 5);
    const inner = { ...block, roads: [...block.roads, { path: [at(150, 40), at(160, 45)], name: 'Soi End' }] };
    const holds = isOnOpenLand(rect(140, 30, 170, 60), inner);
    expect(holds).toMatchObject({ ok: false, reason: 'crosses-road' });
    expect(holds.ok === false && holds.at[1]).toBeCloseTo(at(150, 40)[1], 9);
    // Beside a road, not on it.
    expect(isOnOpenLand(rect(20, 10, 60, 50), block)).toEqual({ ok: true });
  });

  it('says where the problem is', () => {
    const r = isOnOpenLand(rect(90, 50, 110, 90), block);
    expect(r.ok === false && r.at).toEqual(at(110, 90));
    const crossing = isOnOpenLand(rect(70, 95, 130, 105), block);
    expect(crossing.ok === false && crossing.at[0]).toBeCloseTo(at(80, 95)[0], 5);
  });

  it('accepts clear land, and an outline that only touches a building', () => {
    expect(isOnOpenLand(rect(10, 20, 50, 60), block)).toEqual({ ok: true });
    expect(isOnOpenLand(rect(40, 80, 80, 120), block)).toEqual({ ok: true });
  });

  it('offers nothing past the roads, where the land runs to the edge of the mapped area', () => {
    expect(openLandAt(at(-15, 100), block)).toBeNull();
    expect(openLandAt(at(100, 215), block)).toBeNull();
  });

  it('drops strips narrower than 8 m, and keeps the wide part of a piece with thin tails', () => {
    // The building leaves a 6 m strip along the bottom road and 5 m strips along the side roads.
    const strips: LandContext = { roads: ROADS, buildings: [...corners, { ring: rect(10, 11, 190, 60) }] };
    expect(openLandAt(at(100, 7), strips)).toBeNull();
    expect(openLandAt(at(6, 30), strips)).toBeNull();
    const wide = openLandAt(at(100, 120), strips);
    expect(wide).not.toBeNull();
    expect(Math.min(...wide!.map((p) => p[1]))).toBeGreaterThan(at(0, 60)[1]);
  });

  it('lists the areas in a box', () => {
    expect(openLandAreas({ west: at(0, 0)[0], south: at(0, 0)[1], east: at(30, 0)[0], north: at(0, 200)[1] }, block)).toHaveLength(1);
    expect(openLandAreas({ west: at(0, 0)[0], south: at(0, 0)[1], east: at(200, 0)[0], north: at(0, 200)[1] }, block).length).toBeGreaterThan(1);
  });

  it('uses baked open land when given it', () => {
    const baked = { ...block, openLand: [rect(5, 5, 40, 40)] };
    expect(openLandAt(at(20, 20), baked)).toEqual(rect(5, 5, 40, 40));
    expect(openLandAt(at(60, 20), baked)).toBeNull();
  });
});

describe('road sides', () => {
  it('finds the edge facing a road, on the outside only, whatever the ring direction', () => {
    const ring = rect(30, 10, 60, 50);
    const sides = roadSidesFor(ring, block.roads);
    expect(sides.map((s) => s.edgeIndex)).toEqual([0]);
    expect(sides[0]).toMatchObject({ roadName: 'Test Road', widthM: null, source: null });
    expect(sides[0]!.distanceM).toBeCloseTo(10, 0);
    // Reversed, edge 0 (bottom) becomes edge 2.
    expect(roadSidesFor([...ring].reverse(), block.roads).map((s) => s.edgeIndex)).toEqual([2]);
  });

  it('ignores a road that is too far, or across the edge', () => {
    expect(roadSidesFor(rect(30, 30, 60, 70), block.roads)).toEqual([]);
    expect(roadSidesFor(rect(30, 10, 60, 50), [{ path: [at(90, -50), at(90, 100)], name: 'Cross Street' }])).toEqual([]);
  });
});

describe('the bundled site and the demo plot', () => {
  const site = bundledSite();
  const ctx: LandContext = { ...site, openLand: bakedOpenLand() };
  const demo: LonLat[] = JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8')).features[0].geometry.coordinates[0].slice(0, -1);

  it('detects edge I on Sukhumvit at its sourced 31 m and edge K on Soi Sukhumvit 17 with no width', () => {
    const sides = roadSidesFor(demo, site.roads);
    expect(sides.map(({ edgeIndex, roadName, widthM }) => ({ edgeIndex, roadName, widthM }))).toEqual([
      { edgeIndex: 8, roadName: 'Sukhumvit Road', widthM: 31 },
      { edgeIndex: 10, roadName: 'Soi Sukhumvit 17', widthM: null },
    ]);
    expect(sides[0]!.source?.citation).toBe('BMA road report 2023');
    expect(sides[1]!.source).toBeNull();
  });

  it('offers nothing on a building: the demo plot is a mall footprint', () => {
    const centre = demo.reduce<LonLat>((c, p) => [c[0] + p[0] / demo.length, c[1] + p[1] / demo.length], [0, 0]);
    expect(inside(centre, demo)).toBe(true);
    expect(openLandAt(centre, ctx)).toBeNull();
  });

  it('refuses an outline through a building', () => {
    expect(isOnOpenLand(demo, ctx).ok).toBe(false);
    const exchange = site.buildings.find((b) => b.ring[0]![0] === 100.5613489)!;
    const [x0, y0] = exchange.ring[0]!;
    const through: LonLat[] = [[x0 - 0.0003, y0 + 0.0002], [x0 + 0.0008, y0 + 0.0002], [x0 + 0.0008, y0 + 0.00025], [x0 - 0.0003, y0 + 0.00025]];
    expect(isOnOpenLand(through, ctx)).toMatchObject({ ok: false });
  });

  it('QA, Plotwise B: a 40 × 60 plot drawn across Sukhumvit is refused, and one beside it gets Sukhumvit at 31 m', () => {
    // The QA ring (UTM 668420, 1519330, 40 m east by 60 m north). Both Sukhumvit carriageways run through its
    // north-east corner at about 35° to its edges, so no edge lies along the road.
    const across: LonLat[] = [[100.5576596, 13.7383209], [100.5580295, 13.7383186], [100.5580331, 13.7388609], [100.5576632, 13.7388632]];
    expect(isOnOpenLand(across, ctx).ok).toBe(false);
    expect(isOnOpenLand(across, { buildings: [], roads: site.roads })).toMatchObject({ ok: false, reason: 'crosses-road' });
    expect(roadSidesFor(across, site.roads).some((s) => s.roadName === 'Sukhumvit Road')).toBe(false);

    // The same 40 × 60 plot turned to run along the south-west-bound carriageway, its long side 18 m from it.
    const way = site.roads.find((r) => r.name === 'Sukhumvit Road' && r.path[0]![0] === 100.5561841)!;
    const k = Math.floor(way.path.length / 2);
    const [p0, p1] = [way.path[k]!, way.path[k + 1]!];
    const e = [(p1[0] - p0[0]) * 108_000, (p1[1] - p0[1]) * 110_600];
    const len = Math.hypot(e[0]!, e[1]!);
    const [ux, uy] = [e[0]! / len, e[1]! / len];
    const pt = (s: number, t: number): LonLat => [p0[0] + (ux * s - uy * t) / 108_000, p0[1] + (uy * s + ux * t) / 110_600];
    const beside = [pt(-30, 18), pt(-30, 58), pt(30, 58), pt(30, 18)];
    const sides = roadSidesFor(beside, site.roads);
    expect(sides.find((s) => s.edgeIndex === 3)).toMatchObject({ roadName: 'Sukhumvit Road', widthM: 31 });
    expect(isOnOpenLand(beside, { buildings: [], roads: site.roads })).toEqual({ ok: true });
  });

  it('every baked piece is open land the engine accepts as a plot, at least 200 m²', () => {
    const rings = ctx.openLand!;
    expect(rings.length).toBeGreaterThan(300);
    for (const ring of rings) {
      expect(isOnOpenLand(ring, ctx)).toEqual({ ok: true });
      const plot = parsePlot(ring, []);
      expect(plot.ok).toBe(true);
      if (plot.ok) expect(plot.plot.areaM2).toBeGreaterThanOrEqual(MIN_OPEN_LAND_M2 - 1);
    }
  });

  it('the bake is current: node scripts/bake-open-land.mts rewrites it', () => {
    const fresh = openLandFeatures(computeOpenLand(site)).features.map((f) => f.geometry.coordinates);
    expect(fresh).toEqual(openLandFeatures(bakedOpenLand()).features.map((f) => f.geometry.coordinates));
    expect(readFileSync(new URL('../../app/public/site/open-land.geojson', import.meta.url), 'utf8')).toBe(readFileSync(new URL('../../research/site/open-land.geojson', import.meta.url), 'utf8'));
  });

  it('a hover lookup takes well under 5 ms once the index is built', () => {
    openLandAt(demo[0]!, ctx);
    const t = performance.now();
    for (let i = 0; i < 1000; i++) openLandAt([100.5525 + (i % 40) * 0.00035, 13.732 + Math.floor(i / 40) * 0.0005], ctx);
    expect((performance.now() - t) / 1000).toBeLessThan(5);
  });
});
