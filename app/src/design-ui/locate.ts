// Spots on the model for checklist findings. Pure display geometry: it finds the point the checker
// named (closest point, nearest vertex), and never re-derives a rule threshold.
import type { ElevationBar, FindingLine, LonLat, Pin, Position3, ViewVolume } from './types'

type XY = readonly [number, number]

/** Equirectangular frame at the plot's first vertex. Sub-centimetre over a plot, enough for a marker. */
export function localFrame(origin: LonLat) {
  const kx = Math.cos((origin[1] * Math.PI) / 180) * 111_320
  const ky = 110_574
  return {
    toXY: (p: LonLat): XY => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * ky],
    toLonLat: (p: XY): LonLat => [origin[0] + p[0] / kx, origin[1] + p[1] / ky],
  }
}

const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]]
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1]
const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])

function closestOnSegment(p: XY, a: XY, b: XY): XY {
  const d = sub(b, a)
  const len2 = dot(d, d)
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), d) / len2))
  return [a[0] + t * d[0], a[1] + t * d[1]]
}

const edgesOf = (ring: readonly XY[]) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const)

/** The pair of points, one on each segment set, with the least distance between them. */
function closestPair(r: readonly XY[], s: readonly XY[]): { onR: XY; onS: XY } {
  let best = { d: Infinity, onR: r[0]!, onS: s[0]! }
  const offer = (onR: XY, onS: XY) => {
    const d = dist(onR, onS)
    if (d < best.d) best = { d, onR, onS }
  }
  for (const [a, b] of edgesOf(s)) for (const p of r) offer(p, closestOnSegment(p, a, b))
  for (const [a, b] of edgesOf(r)) for (const q of s) offer(closestOnSegment(q, a, b), q)
  return best
}

function insideRing(p: XY, ring: readonly XY[]): boolean {
  let inside = false
  for (const [a, b] of edgesOf(ring)) {
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

const centroid = (ring: readonly XY[]): XY => [
  ring.reduce((s, p) => s + p[0], 0) / ring.length,
  ring.reduce((s, p) => s + p[1], 0) / ring.length,
]

export interface Site {
  plot: readonly LonLat[]
  roads: readonly { edgeIndex: number; rowWidthM: number }[]
}

const GFA_RULES = new Set(['P1', 'M33-5', 'M33-1'])

/**
 * Where a line's finding sits. The checker names the volume and edge in its note
 * ("volume 2 (top 65.3 m) to edge 1", "buildings holding volumes 0 and 3"); this reads those
 * indices, which refer to the order of the volumes the checker was given.
 */
export function locate(line: FindingLine, volumes: readonly ViewVolume[], site: Site): Position3 | null {
  const f = localFrame(site.plot[0]!)
  const plot = site.plot.map(f.toXY)
  const rings = volumes.map((v) => v.polygon.map(f.toXY))
  const at = (p: XY, z: number): Position3 => [...f.toLonLat(p), z]
  const volumeIdx = [...line.note.matchAll(/volumes? (\d+)(?: and (\d+))?/g)].flatMap((m) => [m[1], m[2]]).filter((s) => s !== undefined).map(Number).filter((i) => i < volumes.length)
  const edgeIdx = /edge (\d+)/.exec(line.note)?.[1]
  const edge = edgeIdx === undefined ? null : ([plot[+edgeIdx]!, plot[(+edgeIdx + 1) % plot.length]!] as const)

  if (line.ruleId === 'B49' && edge && volumeIdx.length) {
    const i = volumeIdx[0]!
    const [a, b] = edge
    const n: XY = [-(b[1] - a[1]), b[0] - a[0]]
    const nearest = rings[i]!.reduce((m, p) => (Math.abs(dot(sub(p, a), n)) < Math.abs(dot(sub(m, a), n)) ? p : m))
    return at(nearest, volumes[i]!.topZ)
  }
  if (edge && volumeIdx.length) {
    const i = volumeIdx[0]!
    return at(closestPair(rings[i]!, edge).onR, volumes[i]!.topZ)
  }
  if (volumeIdx.length === 2 && /buildings holding/.test(line.note)) {
    const [i, j] = volumeIdx as [number, number]
    const { onR, onS } = closestPair(rings[i]!, rings[j]!)
    return at([(onR[0] + onS[0]) / 2, (onR[1] + onS[1]) / 2], Math.min(volumes[i]!.topZ, volumes[j]!.topZ))
  }
  if (line.ruleId === 'PLOT' && volumeIdx.length) {
    const i = volumeIdx[0]!
    const outside = rings[i]!
      .filter((p) => !insideRing(p, plot))
      .map((p) => ({ p, d: dist(p, closestPair([p], plot).onS) }))
      .sort((m, n) => n.d - m.d)
    return outside.length ? at(outside[0]!.p, volumes[i]!.baseZ) : null
  }
  if (GFA_RULES.has(line.ruleId) && volumes.length) {
    const i = volumes.reduce((m, v, k) => (v.topZ > volumes[m]!.topZ ? k : m), 0)
    return at(centroid(rings[i]!), volumes[i]!.topZ)
  }
  if (line.ruleId === 'M33-2' && site.roads.length) {
    const road = site.roads.reduce((m, r) => (r.rowWidthM > m.rowWidthM ? r : m))
    const a = plot[road.edgeIndex]!
    const b = plot[(road.edgeIndex + 1) % plot.length]!
    return at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 0)
  }
  return null
}

export function pinsFor(lines: readonly FindingLine[], volumes: readonly ViewVolume[], site: Site): { pins: Pin[]; unpinned: string[] } {
  const pins: Pin[] = []
  const unpinned: string[] = []
  for (const line of lines) {
    const kind = line.result === 'FAIL' ? 'fail' : line.binding ? 'binding' : null
    if (!kind) continue
    const position = locate(line, volumes, site)
    if (position) pins.push({ lineId: line.id, ruleId: line.ruleId, position, kind })
    else unpinned.push(line.id)
  }
  return { pins, unpinned }
}

/** Street elevation seen from the first road: each volume as a bar along the road edge, farthest drawn first. */
export function elevation(volumes: readonly ViewVolume[], site: Site) {
  const f = localFrame(site.plot[0]!)
  const plot = site.plot.map(f.toXY)
  const road = site.roads[0]?.edgeIndex ?? 0
  const a = plot[road]!
  const b = plot[(road + 1) % plot.length]!
  const len = dist(a, b)
  const u: XY = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const along = (p: XY) => dot(sub(p, a), u)
  const plotXs = plot.map(along)
  const x0 = Math.min(...plotXs)
  const n: XY = [-u[1], u[0]]
  const depth = (v: ViewVolume) => Math.min(...v.polygon.map((p) => Math.abs(dot(sub(f.toXY(p), a), n))))
  const bars: ElevationBar[] = [...volumes]
    .sort((v, w) => depth(w) - depth(v))
    .map((v) => {
      const xs = v.polygon.map((p) => along(f.toXY(p)) - x0)
      return { x0: Math.min(...xs), x1: Math.max(...xs), z0: v.baseZ, z1: v.topZ }
    })
  return { frontageM: Math.max(...plotXs) - x0, heightM: Math.max(0, ...volumes.map((v) => v.topZ)), bars }
}
