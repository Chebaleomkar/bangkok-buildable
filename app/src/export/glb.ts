// A binary glTF (.glb) writer for the 3D download (brief 20, feature 4). No dependency: slabs are
// extruded into prisms, caps are ear-clipped, and the file is laid out by hand.
// Local metres around `origin`, Y up: X east, Y height, Z south (glTF is right-handed).
import { toUtm, type Pt } from '../geo'

type Ring = readonly (readonly [number, number])[]

export interface GlbSlab {
  /** Lon/lat polygons, each an outer ring and its holes, closed or open. */
  polygons: readonly (readonly Ring[])[]
  baseZ: number
  topZ: number
}

export interface GlbMesh {
  /** The node name Blender shows, e.g. "envelope", "design: Tower on podium", "plot". */
  name: string
  slabs: readonly GlbSlab[]
  /** Linear RGB, 0 to 1. */
  color?: readonly [number, number, number]
}

type V2 = [number, number]
type V3 = [number, number, number]

const signedArea = (r: readonly V2[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2
const cross2 = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

function openRing(ring: Ring, toLocal: (p: Pt) => V2): V2[] {
  const pts = ring.map(([x, y]) => toLocal([x, y]))
  const out: V2[] = []
  for (const p of pts) {
    const last = out[out.length - 1]
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p)
  }
  if (out.length > 1 && out[0]![0] === out[out.length - 1]![0] && out[0]![1] === out[out.length - 1]![1]) out.pop()
  return out
}

function inTriangle(p: V2, a: V2, b: V2, c: V2): boolean {
  const d1 = cross2(a, b, p)
  const d2 = cross2(b, c, p)
  const d3 = cross2(c, a, p)
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}

/** Join each hole to the outer ring with a two-way cut, so one simple ring is left (Eberly's bridge). */
function bridgeHoles(outer: V2[], holes: V2[][]): V2[] {
  let ring = outer
  const sorted = [...holes].sort((a, b) => Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0])))
  for (const hole of sorted) {
    const m = hole.reduce((best, p, i) => (p[0] > hole[best]![0] ? i : best), 0)
    const M = hole[m]!
    // The nearest ring edge the ray to +x from M meets, and its endpoint further along x.
    let hitX = Infinity
    let pick = -1
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      if ((a[1] > M[1]) === (b[1] > M[1])) continue
      const t = (M[1] - a[1]) / (b[1] - a[1])
      const x = a[0] + t * (b[0] - a[0])
      if (x >= M[0] && x < hitX) { hitX = x; pick = a[0] > b[0] ? i : (i + 1) % ring.length }
    }
    if (pick < 0) continue
    const I: V2 = [hitX, M[1]]
    const P = ring[pick]!
    // A ring vertex inside the triangle M, I, P would block the cut: take the one closest in angle.
    let best = pick
    let bestAngle = Infinity
    for (let i = 0; i < ring.length; i++) {
      const q = ring[i]!
      if (i === pick || q[0] < M[0] || !inTriangle(q, M, I, P)) continue
      const angle = Math.abs(Math.atan2(q[1] - M[1], q[0] - M[0]))
      if (angle < bestAngle || (angle === bestAngle && q[0] < ring[best]![0])) { bestAngle = angle; best = i }
    }
    const turned = [...hole.slice(m), ...hole.slice(0, m), M]
    ring = [...ring.slice(0, best + 1), ...turned, ring[best]!, ...ring.slice(best + 1)]
  }
  return ring
}

/** Triangles of a counter-clockwise simple ring, as index triples into it. */
function earClip(ring: V2[]): [number, number, number][] {
  const idx = ring.map((_, i) => i)
  const tris: [number, number, number][] = []
  let guard = 0
  while (idx.length > 3 && guard++ < ring.length * ring.length) {
    let clipped = false
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length]!
      const i1 = idx[k]!
      const i2 = idx[(k + 1) % idx.length]!
      const a = ring[i0]!
      const b = ring[i1]!
      const c = ring[i2]!
      if (cross2(a, b, c) <= 0) continue
      // Bridge vertices repeat, so a copy of a corner is not an obstacle.
      const blocked = idx.some((j) => {
        const p = ring[j]!
        if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) return false
        return inTriangle(p, a, b, c)
      })
      if (blocked) continue
      tris.push([i0, i1, i2])
      idx.splice(k, 1)
      clipped = true
      break
    }
    // Only degenerate corners remain: drop one and go on.
    if (!clipped) idx.splice(0, 1)
  }
  if (idx.length === 3 && cross2(ring[idx[0]!]!, ring[idx[1]!]!, ring[idx[2]!]!) > 0) tris.push([idx[0]!, idx[1]!, idx[2]!])
  return tris
}

interface Geometry { positions: number[]; normals: number[]; indices: number[] }

function addTriangle(g: Geometry, a: V3, b: V3, c: V3, n: V3) {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const base = g.positions.length / 3
  // glTF faces are counter-clockwise seen from the front.
  const order = face[0]! * n[0] + face[1]! * n[1] + face[2]! * n[2] >= 0 ? [a, b, c] : [a, c, b]
  for (const p of order) { g.positions.push(...p); g.normals.push(...n) }
  g.indices.push(base, base + 1, base + 2)
}

/** East, north and height to glTF's X, Y, Z. */
const gl = ([e, n]: V2, z: number): V3 => [e, z, -n]

function addSlab(g: Geometry, slab: GlbSlab, toLocal: (p: Pt) => V2) {
  for (const polygon of slab.polygons) {
    const rings = polygon.map((r) => openRing(r, toLocal)).filter((r) => r.length >= 3)
    if (rings.length === 0) continue
    const outer = signedArea(rings[0]!) >= 0 ? rings[0]! : [...rings[0]!].reverse()
    const holes = rings.slice(1).map((h) => (signedArea(h) <= 0 ? h : [...h].reverse()))
    const cap = bridgeHoles(outer, holes)
    for (const [i, j, k] of earClip(cap)) {
      addTriangle(g, gl(cap[i]!, slab.topZ), gl(cap[j]!, slab.topZ), gl(cap[k]!, slab.topZ), [0, 1, 0])
      addTriangle(g, gl(cap[i]!, slab.baseZ), gl(cap[j]!, slab.baseZ), gl(cap[k]!, slab.baseZ), [0, -1, 0])
    }
    // Walls: the outer ring counter-clockwise and holes clockwise keep the solid on the left of every edge.
    for (const ring of [outer, ...holes]) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length]!
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (len === 0) return
        const out: V3 = gl([(b[1] - a[1]) / len, -(b[0] - a[0]) / len], 0)
        addTriangle(g, gl(a, slab.baseZ), gl(b, slab.baseZ), gl(b, slab.topZ), out)
        addTriangle(g, gl(a, slab.baseZ), gl(b, slab.topZ), gl(a, slab.topZ), out)
      })
    }
  }
}

const pad4 = (n: number) => (n + 3) & ~3

export function writeGlb(meshes: readonly GlbMesh[], origin: Pt): Uint8Array {
  const [ox, oy] = toUtm(origin)
  const toLocal = (p: Pt): V2 => { const [x, y] = toUtm(p); return [x - ox, y - oy] }

  const json = {
    asset: { version: '2.0', generator: 'Plotwise' },
    scene: 0,
    scenes: [{ nodes: meshes.map((_, i) => i) }],
    nodes: [] as object[],
    meshes: [] as object[],
    materials: [] as object[],
    accessors: [] as object[],
    bufferViews: [] as object[],
    buffers: [] as object[],
  }
  const parts: Uint8Array[] = []
  let offset = 0
  const view = (bytes: Uint8Array, target: number) => {
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, target })
    const padded = new Uint8Array(pad4(bytes.byteLength))
    padded.set(bytes)
    parts.push(padded)
    offset += padded.byteLength
    return json.bufferViews.length - 1
  }

  for (const mesh of meshes) {
    const g: Geometry = { positions: [], normals: [], indices: [] }
    for (const slab of mesh.slabs) addSlab(g, slab, toLocal)
    if (g.indices.length === 0) { json.nodes.push({ name: mesh.name }); continue }
    const count = g.positions.length / 3
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    g.positions.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3]!, v); max[i % 3] = Math.max(max[i % 3]!, v) })
    const pos = view(new Uint8Array(new Float32Array(g.positions).buffer), 34962)
    const nor = view(new Uint8Array(new Float32Array(g.normals).buffer), 34962)
    const ind = view(new Uint8Array(new Uint32Array(g.indices).buffer), 34963)
    const a0 = json.accessors.length
    json.accessors.push(
      { bufferView: pos, componentType: 5126, count, type: 'VEC3', min: min.map(Math.fround), max: max.map(Math.fround) },
      { bufferView: nor, componentType: 5126, count, type: 'VEC3' },
      { bufferView: ind, componentType: 5125, count: g.indices.length, type: 'SCALAR' },
    )
    json.materials.push({ name: mesh.name, pbrMetallicRoughness: { baseColorFactor: [...(mesh.color ?? [0.8, 0.8, 0.8]), 1], metallicFactor: 0, roughnessFactor: 0.9 } })
    json.meshes.push({ name: mesh.name, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1 }, indices: a0 + 2, material: json.materials.length - 1 }] })
    json.nodes.push({ name: mesh.name, mesh: json.meshes.length - 1 })
  }
  json.buffers.push({ byteLength: offset })
  for (const key of ['meshes', 'materials', 'accessors', 'bufferViews', 'buffers'] as const) if (json[key].length === 0 || (key === 'buffers' && offset === 0)) delete (json as Partial<typeof json>)[key]

  const text = new TextEncoder().encode(JSON.stringify(json))
  const jsonLength = pad4(text.byteLength)
  const total = 12 + 8 + jsonLength + (offset > 0 ? 8 + offset : 0)
  const out = new Uint8Array(total)
  const dv = new DataView(out.buffer)
  dv.setUint32(0, 0x46546c67, true) // "glTF"
  dv.setUint32(4, 2, true)
  dv.setUint32(8, total, true)
  dv.setUint32(12, jsonLength, true)
  dv.setUint32(16, 0x4e4f534a, true) // "JSON"
  out.set(text, 20)
  out.fill(0x20, 20 + text.byteLength, 20 + jsonLength)
  if (offset > 0) {
    const at = 20 + jsonLength
    dv.setUint32(at, offset, true)
    dv.setUint32(at + 4, 0x004e4942, true) // "BIN\0"
    let p = at + 8
    for (const part of parts) { out.set(part, p); p += part.byteLength }
  }
  return out
}
