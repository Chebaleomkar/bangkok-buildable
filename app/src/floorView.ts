import { toUtm, type Pt } from './geo'
import type { SolidSlab } from './engineBridge'

/** Eye height above the floor, metres. */
export const EYE_M = 1.6

/** Where the camera stands for "View from floor N": the floor's middle, at eye height, facing `bearingDeg`. */
export type FloorView = { floor: number; at: Pt; altM: number; floorM: number; bearingDeg: number }

/**
 * The bearing (degrees clockwise from north) from the plot's middle to the middle of its widest road side: the
 * way the floor view looks out. Null when no road side is marked.
 */
export function facingRoad(ring: readonly Pt[], roads: readonly (readonly [number, { widthM: number | null }])[]): number | null {
  const main = [...roads].filter(([, r]) => r.widthM !== null).sort((a, b) => (b[1].widthM ?? 0) - (a[1].widthM ?? 0))[0]
  if (!main || ring.length < 3) return null
  const pts = ring.map(toUtm)
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  const a = pts[main[0]]
  const b = pts[(main[0] + 1) % pts.length]
  const dx = (a[0] + b[0]) / 2 - cx
  const dy = (a[1] + b[1]) / 2 - cy
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

/** The camera for floor `floor` (1 = ground) of the envelope's slabs, facing `bearingDeg`. Null past the top. */
export function floorView(solids: readonly SolidSlab[], floor: number, bearingDeg: number): FloorView | null {
  const slab = solids.find((s) => s.storey === floor)
  if (!slab) return null
  const ring = slab.polygon[0]
  const at: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
  return { floor, at, altM: slab.baseZ + EYE_M, floorM: slab.baseZ, bearingDeg }
}
