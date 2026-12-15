import { describe, expect, it } from 'vitest'
import { fromUtm, toUtm, type Pt } from '../geo'
import { writeGlb, type GlbMesh } from './glb'

const ORIGIN: Pt = [100.56, 13.74]
const [ox, oy] = toUtm(ORIGIN)
/** A ring of local east/north metres around the origin, as lon/lat. */
const ring = (pts: [number, number][]) => pts.map(([e, n]) => fromUtm([ox + e, oy + n]))
const square = (x0: number, y0: number, x1: number, y1: number) => ring([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]])

interface Parsed {
  json: {
    asset: { version: string }
    nodes: { name: string; mesh?: number }[]
    meshes?: { primitives: { attributes: { POSITION: number; NORMAL: number }; indices: number }[] }[]
    accessors?: { bufferView: number; count: number; min?: number[]; max?: number[] }[]
    bufferViews?: { byteOffset: number; byteLength: number }[]
  }
  bin: DataView | null
}

function parse(glb: Uint8Array): Parsed {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  expect(dv.getUint32(0, true)).toBe(0x46546c67)
  expect(dv.getUint32(4, true)).toBe(2)
  expect(dv.getUint32(8, true)).toBe(glb.byteLength)
  const jsonLength = dv.getUint32(12, true)
  expect(dv.getUint32(16, true)).toBe(0x4e4f534a)
  expect(jsonLength % 4).toBe(0)
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))) as Parsed['json']
  const at = 20 + jsonLength
  if (at === glb.byteLength) return { json, bin: null }
  expect(dv.getUint32(at + 4, true)).toBe(0x004e4942)
  return { json, bin: new DataView(glb.buffer, glb.byteOffset + at + 8, dv.getUint32(at, true)) }
}

/** Positions and triangles of one node's mesh, read back from the binary chunk. */
function meshOf(p: Parsed, name: string) {
  const node = p.json.nodes.find((n) => n.name === name)!
  const prim = p.json.meshes![node.mesh!]!.primitives[0]!
  const acc = (i: number) => p.json.accessors![i]!
  const viewOf = (i: number) => p.json.bufferViews![acc(i).bufferView]!
  const pos = acc(prim.attributes.POSITION)
  const pv = viewOf(prim.attributes.POSITION)
  const positions = Array.from({ length: pos.count }, (_, i) => [0, 1, 2].map((k) => p.bin!.getFloat32(pv.byteOffset + (i * 3 + k) * 4, true)))
  const iv = viewOf(prim.indices)
  const indices = Array.from({ length: acc(prim.indices).count }, (_, i) => p.bin!.getUint32(iv.byteOffset + i * 4, true))
  return { positions, indices, pos }
}

/** Area of the upward-facing triangles at height y, seen from above, signed so that glTF's front side counts positive. */
function capArea(m: ReturnType<typeof meshOf>, y: number) {
  let area = 0
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.positions[m.indices[t + k]!]!)
    if (![a, b, c].every((p) => Math.abs(p![1]! - y) < 1e-3)) continue
    // Seen from +Y with X east and Z south, counter-clockwise is positive.
    const cross = (b![2]! - a![2]!) * (c![0]! - a![0]!) - (b![0]! - a![0]!) * (c![2]! - a![2]!)
    area += cross / 2
  }
  return area
}

describe('writeGlb', () => {
  const meshes: GlbMesh[] = [
    { name: 'envelope', slabs: [{ polygons: [[square(-10, -10, 10, 10)]], baseZ: 0, topZ: 3.5 }, { polygons: [[square(-8, -8, 8, 8)]], baseZ: 3.5, topZ: 6.5 }] },
    { name: 'design: Tower on podium', slabs: [{ polygons: [[square(-20, -20, 20, 20), square(-5, -5, 5, 5).reverse()]], baseZ: 0, topZ: 10 }], color: [0.2, 0.4, 0.9] },
    { name: 'plot', slabs: [] },
  ]
  const parsed = parse(writeGlb(meshes, ORIGIN))

  it('writes a glTF 2.0 file with one named node per mesh', () => {
    expect(parsed.json.asset.version).toBe('2.0')
    expect(parsed.json.nodes.map((n) => n.name)).toEqual(['envelope', 'design: Tower on podium', 'plot'])
    expect(parsed.json.nodes[2]!.mesh).toBeUndefined()
  })

  it('extrudes each slab into a closed prism: two caps and a wall per edge', () => {
    // Per box slab: 2 triangles a cap, 2 caps, 2 triangles on each of 4 walls, 3 vertices each.
    const env = meshOf(parsed, 'envelope')
    expect(env.pos.count).toBe(2 * (2 * 2 + 4 * 2) * 3)
    expect(env.indices.length).toBe(env.pos.count)
    // A square with a square hole: 8 cap triangles (n + 2h - 2), 8 walls.
    const design = meshOf(parsed, 'design: Tower on podium')
    expect(design.pos.count).toBe((2 * 8 + 8 * 2) * 3)
  })

  it('puts the model in local metres around the origin, Y up', () => {
    const env = meshOf(parsed, 'envelope')
    expect(env.pos.min![0]).toBeCloseTo(-10, 3)
    expect(env.pos.max![0]).toBeCloseTo(10, 3)
    expect(env.pos.min![1]).toBe(0)
    expect(env.pos.max![1]).toBeCloseTo(6.5, 5)
    expect(env.pos.min![2]).toBeCloseTo(-10, 3)
  })

  it('covers each cap exactly, holes left open, facing out', () => {
    const design = meshOf(parsed, 'design: Tower on podium')
    expect(capArea(design, 10)).toBeCloseTo(40 * 40 - 10 * 10, 1)
    expect(capArea(design, 0)).toBeCloseTo(-(40 * 40 - 10 * 10), 1)
    expect(capArea(meshOf(parsed, 'envelope'), 6.5)).toBeCloseTo(16 * 16, 1)
  })

  it('triangulates a concave outline and a clockwise ring', () => {
    const ell = ring([[0, 0], [0, 30], [10, 30], [10, 10], [30, 10], [30, 0]])
    const m = meshOf(parse(writeGlb([{ name: 'L', slabs: [{ polygons: [[ell]], baseZ: 0, topZ: 1 }] }], ORIGIN)), 'L')
    expect(capArea(m, 1)).toBeCloseTo(30 * 10 + 20 * 10, 1)
    expect(m.pos.count).toBe((2 * 4 + 6 * 2) * 3)
  })
})
