import type { Pt } from '../geo'
import type { SolidSlab } from '../engineBridge'
import type { DesignView } from '../design-ui'
import type { Building } from '../sites'
import { writeGlb, type GlbMesh } from './glb'

/** Nearby buildings within this distance of the plot's middle go in the model too. */
const NEARBY_M = 150

/**
 * The 3D model for "Download 3D model (.glb)": the envelope, the selected design, the plot outline and the
 * buildings within 150 m, in local metres round the plot's middle (Y up). Opens in Blender.
 */
export function modelFile(plot: Pt[], solids: readonly SolidSlab[], design: DesignView | null, buildings: readonly Building[]): Uint8Array {
  const origin: Pt = [plot.reduce((s, p) => s + p[0], 0) / plot.length, plot.reduce((s, p) => s + p[1], 0) / plot.length]
  const kx = 111_320 * Math.cos((origin[1] * Math.PI) / 180)
  const near = buildings.filter((b) => Math.hypot((b.ring[0][0] - origin[0]) * kx, (b.ring[0][1] - origin[1]) * 110_574) <= NEARBY_M)
  const meshes: GlbMesh[] = [
    { name: 'plot', slabs: [{ polygons: [[plot]], baseZ: 0, topZ: 0.1 }], color: [0.85, 0.26, 0.05] },
    { name: 'envelope', slabs: solids.map((s) => ({ polygons: [s.polygon.map((r) => r.map((p): [number, number] => [p[0], p[1]]))], baseZ: s.baseZ, topZ: s.topZ })), color: [0.95, 0.42, 0.1] },
  ]
  if (design && design.volumes.length) meshes.push({ name: `design: ${design.name}`, slabs: design.volumes.map((v) => ({ polygons: [[v.polygon]], baseZ: v.baseZ, topZ: v.topZ })), color: [0.54, 0.18, 0.03] })
  if (near.length) meshes.push({ name: 'buildings', slabs: near.map((b) => ({ polygons: [[b.ring]], baseZ: 0, topZ: b.height })), color: [0.9, 0.88, 0.85] })
  return writeGlb(meshes, origin)
}
