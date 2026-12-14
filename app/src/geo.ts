import proj4 from 'proj4'

const UTM47N = 'EPSG:32647'
proj4.defs(UTM47N, '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs')

export type Pt = [number, number]

// Built once: proj4(from, to, point) parses both projections on every call.
const utm = proj4('EPSG:4326', UTM47N)
export const toUtm = ([lng, lat]: Pt): Pt => utm.forward([lng, lat]) as Pt
export const fromUtm = ([x, y]: Pt): Pt => utm.inverse([x, y]) as Pt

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

export function pointInRing([x, y]: Pt, ring: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** A footprint counts as on the plot when its centroid or most of its corners fall inside. */
export function mostlyInside(footprint: Pt[], plot: Pt[]): boolean {
  const cx = footprint.reduce((s, p) => s + p[0], 0) / footprint.length
  const cy = footprint.reduce((s, p) => s + p[1], 0) / footprint.length
  if (pointInRing([cx, cy], plot)) return true
  return footprint.filter((p) => pointInRing(p, plot)).length * 2 > footprint.length
}

/** Closer than this, a corner counts as touching another edge or corner. */
const TOUCH_M = 0.05

const segmentDistance = ([px, py]: Pt, [ax, ay]: Pt, [bx, by]: Pt) => {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/**
 * The first corner that makes the outline degenerate: fewer than three corners, a corner on top of the next,
 * or a corner touching an edge it does not belong to. Null when the outline is sound. Input is an open lng/lat ring.
 */
export function degenerateCorner(lngLatRing: Pt[]): Pt | null {
  const n = lngLatRing.length
  if (n < 3) return lngLatRing[0] ?? null
  const utm = lngLatRing.map(toUtm)
  for (let i = 0; i < n; i++) {
    if (Math.hypot(utm[i][0] - utm[(i + 1) % n][0], utm[i][1] - utm[(i + 1) % n][1]) < TOUCH_M) return lngLatRing[i]
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      if (j === i || k === i) continue
      if (segmentDistance(utm[i], utm[j], utm[k]) < TOUCH_M) return lngLatRing[i]
    }
  }
  return null
}
