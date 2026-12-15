import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeOpenLand, isOnOpenLand, MIN_OPEN_LAND_M2, openLandAreas, openLandAt, parsePlot, roadSidesFor, type LandContext, type LonLat } from '../src';
import { bakedOpenLand, bundledSite, openLandFeatures } from './landSite';

/** Local metres near Asok to lon/lat, close enough for synthetic sites. */
const at = (x: number, y: number): LonLat => [100.56 + x / 108_000, 13.74 + y / 110_600];
const rect = (x0: number, y0: number, x1: number, y1: number): LonLat[] => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];

/** Two roads 200 m apart and one 40 m square building in the block between them. */
const block: LandContext = {
  roads: [
    { path: [at(0, 0), at(200, 0)], name: 'Test Road' },
    { path: [at(0, 200), at(200, 200)], name: 'Test Road' },
  ],
  buildings: [{ ring: rect(80, 80, 120, 120) }],
};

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
    const ring = rect(20, 10, 60, 50);
    const sides = roadSidesFor(ring, block.roads);
    expect(sides.map((s) => s.edgeIndex)).toEqual([0]);
    expect(sides[0]).toMatchObject({ roadName: 'Test Road', widthM: null, source: null });
    expect(sides[0]!.distanceM).toBeCloseTo(10, 0);
    // Reversed, edge 0 (bottom) becomes edge 2.
    expect(roadSidesFor([...ring].reverse(), block.roads).map((s) => s.edgeIndex)).toEqual([2]);
  });

  it('ignores a road that is too far, or across the edge', () => {
    expect(roadSidesFor(rect(20, 30, 60, 70), block.roads)).toEqual([]);
    expect(roadSidesFor(rect(20, 10, 60, 50), [{ path: [at(90, -50), at(90, 100)], name: 'Cross Street' }])).toEqual([]);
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

  it('every baked piece is open land the engine accepts as a plot, at least 200 m²', () => {
    const rings = ctx.openLand!;
    expect(rings.length).toBeGreaterThan(500);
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
