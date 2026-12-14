import proj4 from 'proj4';
import type { EngineInput, LonLat, Volume } from '../src';

// Fixtures are drawn in UTM 47N metres near Asok and projected to lon/lat here, independently of
// the engine, so hand-computed areas and distances are exact in the engine's own frame.
const UTM_47N = '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs';
const [E0, N0] = proj4('WGS84', UTM_47N, [100.5603, 13.737]) as [number, number];

export type XY = readonly [number, number];
export const toLonLat = ([x, y]: XY): LonLat => proj4(UTM_47N, 'WGS84', [E0 + x, N0 + y]) as unknown as LonLat;
export const toXY = ([lon, lat]: LonLat): XY => {
  const [e, n] = proj4('WGS84', UTM_47N, [lon, lat]) as [number, number];
  return [e - E0, n - N0];
};
export const ring = (points: readonly XY[]): LonLat[] => points.map(toLonLat);
export const rectangle = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export const shoelace = (points: readonly XY[]) =>
  Math.abs(points.reduce((s, p, i) => { const q = points[(i + 1) % points.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export const pointToSegment = (p: XY, a: XY, b: XY) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** 40 m of frontage on edge 0 (y = 0), 60 m deep, road right of way 12 m, ย.10 (2013 plan), condo. */
export const RECT_40x60: EngineInput = {
  plot: ring(rectangle(0, 0, 40, 60)),
  roads: [{ edgeIndex: 0, rowWidthM: 12 }],
  zone: 'ย.10',
  buildingType: 'condo',
};

export const slabVolumes = (slabs: readonly { polygons: LonLat[][][]; baseZ: number; topZ: number }[]): Volume[] =>
  slabs.flatMap((s) => s.polygons.map((polygon) => ({ polygon: polygon[0]!, baseZ: s.baseZ, topZ: s.topZ, floors: 1 })));

export const box = (x0: number, y0: number, x1: number, y1: number, baseZ: number, topZ: number): Volume => ({
  polygon: ring(rectangle(x0, y0, x1, y1)),
  baseZ,
  topZ,
});
