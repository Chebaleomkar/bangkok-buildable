import proj4 from 'proj4'

const UTM47N = 'EPSG:32647'
proj4.defs(UTM47N, '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs')

export type Pt = [number, number]

export const toUtm = ([lng, lat]: Pt): Pt => proj4('EPSG:4326', UTM47N, [lng, lat]) as Pt
export const fromUtm = ([x, y]: Pt): Pt => proj4(UTM47N, 'EPSG:4326', [x, y]) as Pt

export function openRing(ring: Pt[]): Pt[] {
  const first = ring[0]
  const last = ring[ring.length - 1]
  return ring.length > 1 && first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring
}

export function areaM2(utmRing: Pt[]): number {
  let s = 0
  for (let i = 0; i < utmRing.length; i++) {
    const [x1, y1] = utmRing[i]
    const [x2, y2] = utmRing[(i + 1) % utmRing.length]
    s += x1 * y2 - x2 * y1
  }
  return Math.abs(s) / 2
}

export function perimeterM(utmRing: Pt[]): number {
  let s = 0
  for (let i = 0; i < utmRing.length; i++) {
    const [x1, y1] = utmRing[i]
    const [x2, y2] = utmRing[(i + 1) % utmRing.length]
    s += Math.hypot(x2 - x1, y2 - y1)
  }
  return s
}

export type Bbox = { west: number; south: number; east: number; north: number }

export function bboxOf(lngLatRing: Pt[], marginM: number): Bbox {
  const utm = lngLatRing.map(toUtm)
  const xs = utm.map((p) => p[0])
  const ys = utm.map((p) => p[1])
  const [west, south] = fromUtm([Math.min(...xs) - marginM, Math.min(...ys) - marginM])
  const [east, north] = fromUtm([Math.max(...xs) + marginM, Math.max(...ys) + marginM])
  return { west, south, east, north }
}

export const bboxContains = (outer: Bbox, inner: Bbox) =>
  inner.west >= outer.west &&
  inner.east <= outer.east &&
  inner.south >= outer.south &&
  inner.north <= outer.north
