// The lon/lat boundary. Everything inside the engine works in local metres.
import proj4 from 'proj4';
import type { LonLat, Vec2 } from './types';

const WGS84 = '+proj=longlat +datum=WGS84 +no_defs';
/** EPSG:32647, the metric frame PLAN.md §5 fixes for Bangkok. */
const UTM_47N = '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs';
const utm = proj4(WGS84, UTM_47N);

/** UTM 47N translated so the origin sits at the plot, which keeps clipping coordinates small. */
export interface Frame {
  toLocal(p: LonLat): Vec2;
  toLonLat(p: Vec2): LonLat;
}

export function createFrame(origin: LonLat): Frame {
  const [ox, oy] = utm.forward([origin[0], origin[1]]) as [number, number];
  return {
    toLocal(p) {
      const [x, y] = utm.forward([p[0], p[1]]) as [number, number];
      return [x - ox, y - oy];
    },
    toLonLat(p) {
      const [lon, lat] = utm.inverse([p[0] + ox, p[1] + oy]) as [number, number];
      return [lon, lat];
    },
  };
}
