// The bundled OSM extract as the app reads it (app/src/sites.ts: bakedSite and collect), for the
// open-land tests and the bake script.
import { readFileSync } from 'node:fs';
import type { LandContext, LonLat } from '../src';

type Feature = { geometry: { type: string; coordinates: unknown }; properties: Record<string, string> };
const read = (name: string): Feature[] => JSON.parse(readFileSync(new URL(`../../research/site/${name}.geojson`, import.meta.url), 'utf8')).features;

const DRIVABLE = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$/;

export function bundledSite(): LandContext {
  const buildings = read('buildings')
    .filter((f) => f.geometry.type === 'Polygon' && f.properties.building)
    .map((f) => (f.geometry.coordinates as LonLat[][])[0]!)
    .filter((ring) => ring.length >= 4)
    .map((ring) => ({ ring: ring.slice(0, -1) }));
  const roads = read('roads')
    .filter((f) => f.geometry.type === 'LineString' && DRIVABLE.test(f.properties.highway ?? '') && (f.geometry.coordinates as LonLat[]).length >= 2)
    .map((f) => ({ path: f.geometry.coordinates as LonLat[], name: f.properties['name:en'] ?? f.properties.name ?? null }));
  return { buildings, roads };
}

/** 1e-7 degrees is about 1 cm. */
const round = ([x, y]: LonLat): LonLat => [Math.round(x * 1e7) / 1e7, Math.round(y * 1e7) / 1e7];

export function openLandFeatures(rings: readonly (readonly LonLat[])[]) {
  return {
    type: 'FeatureCollection',
    features: rings.map((ring) => {
      const r = ring.map(round);
      return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...r, r[0]!]] } };
    }),
  };
}

export function bakedOpenLand(): LonLat[][] {
  return read('open-land').map((f) => (f.geometry.coordinates as LonLat[][])[0]!.slice(0, -1));
}
