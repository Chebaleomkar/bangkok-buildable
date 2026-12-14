import type { ElevationBar, LonLat, ViewVolume } from './types'

type XY = readonly [number, number]

/** Equirectangular frame at the plot's first vertex. Sub-centimetre over a plot, enough for display. */
export function localFrame(origin: LonLat) {
  const kx = Math.cos((origin[1] * Math.PI) / 180) * 111_320
  const ky = 110_574
  return {
    toXY: (p: LonLat): XY => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * ky],
    toLonLat: (p: XY): LonLat => [origin[0] + p[0] / kx, origin[1] + p[1] / ky],
  }
}

export interface Site {
  plot: readonly LonLat[]
  roads: readonly { edgeIndex: number; rowWidthM: number }[]
}

const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]]
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1]

/** Street elevation seen from the first road: each volume as a bar along the road edge, farthest drawn first. */
export function elevation(volumes: readonly ViewVolume[], site: Site) {
  const f = localFrame(site.plot[0]!)
  const plot = site.plot.map(f.toXY)
  const road = site.roads[0]?.edgeIndex ?? 0
  const a = plot[road]!
  const b = plot[(road + 1) % plot.length]!
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const u: XY = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const n: XY = [-u[1], u[0]]
  const along = (p: XY) => dot(sub(p, a), u)
  const plotXs = plot.map(along)
  const x0 = Math.min(...plotXs)
  const depth = (v: ViewVolume) => Math.min(...v.polygon.map((p) => Math.abs(dot(sub(f.toXY(p), a), n))))
  const bars: ElevationBar[] = [...volumes]
    .sort((v, w) => depth(w) - depth(v))
    .map((v) => {
      const xs = v.polygon.map((p) => along(f.toXY(p)) - x0)
      return { x0: Math.min(...xs), x1: Math.max(...xs), z0: v.baseZ, z1: v.topZ }
    })
  return { frontageM: Math.max(...plotXs) - x0, heightM: Math.max(0, ...volumes.map((v) => v.topZ)), bars }
}
