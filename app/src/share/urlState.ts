import type { BuildingType, DesignId } from '@engine'
import demoRaw from '../../../research/demo-plot.geojson?raw'
import { openRing, type Pt } from '../geo'

/**
 * The answer as a URL hash, so a link opens the same plot, roads, building type, design and view on any
 * device (brief 20, feature 2). It holds only geometry and choices: no names, times or identifiers.
 *
 *   #/1/p/<ring>/r/8-31,3-x/t/condo/d/courtyard/v/3d,-20/f/20
 *
 * "1" is the format version. The ring is lon/lat at 1e-7 degrees (about 1 cm), the first corner absolute and
 * the rest as differences, each number zigzag-encoded as a base64url varint. A road side is "edge-width",
 * with "x" for a side marked but without a width yet. d, v and f are optional.
 *
 * The example plot is "x/1" in place of the ring. Decoding it always gives the app's own demo ring, and any
 * ring in the link is ignored, so the flag cannot carry another outline past the open-land check.
 */

/** The example plot, as the app loads it: the demo footprint near Asok, without its closing corner. */
export const EXAMPLE_RING: Pt[] = openRing((JSON.parse(demoRaw) as { features: { geometry: { coordinates: Pt[][] } }[] }).features[0].geometry.coordinates[0])

export interface LinkState {
  /** True for the example plot; its ring is then always EXAMPLE_RING. */
  example: boolean
  ring: Pt[]
  /** Marked road sides; widthM null is a side whose width is still to be set ("Road width?"). */
  roads: { edge: number; widthM: number | null }[]
  buildingType: BuildingType
  /** The selected design's id (its position in the list changes with the inputs), or null. */
  design: DesignId | null
  view: { mode: 'top' | '3d'; bearing: number } | null
  /** The storey of the floor view, from 1, or null when off. */
  floor: number | null
}

export type DecodeResult = { ok: true; state: LinkState } | { ok: false; reason: string }

export const VERSION = '1'
const SCALE = 1e7
const MAX_CORNERS = 500
const WIDTH_MIN = 1
const WIDTH_MAX = 200
const TYPES: readonly BuildingType[] = ['condo', 'hotel', 'office', 'commercial']
const DESIGNS: readonly DesignId[] = ['tower-podium', 'twin-slabs', 'courtyard', 'max-area']
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const VALUE = new Map([...DIGITS].map((c, i) => [c, i]))

/** Each character holds 5 bits of the number and a sixth bit saying another character follows. */
function writeInt(n: number, out: string[]) {
  let z = n < 0 ? -2 * n - 1 : 2 * n
  do {
    const low = z % 32
    z = Math.floor(z / 32)
    out.push(DIGITS[low + (z > 0 ? 32 : 0)])
  } while (z > 0)
}

function readInts(text: string): number[] | null {
  const out: number[] = []
  let z = 0
  let scale = 1
  let open = false
  for (const ch of text) {
    const v = VALUE.get(ch)
    if (v === undefined) return null
    z += (v % 32) * scale
    scale *= 32
    open = v >= 32
    if (!open) {
      out.push(z % 2 === 1 ? -(z + 1) / 2 : z / 2)
      z = 0
      scale = 1
    }
    if (scale > 2 ** 45) return null
  }
  return open ? null : out
}

export function encodeRing(ring: Pt[]): string {
  const out: string[] = []
  let px = 0
  let py = 0
  for (const [lon, lat] of ring) {
    const x = Math.round(lon * SCALE)
    const y = Math.round(lat * SCALE)
    writeInt(x - px, out)
    writeInt(y - py, out)
    px = x
    py = y
  }
  return out.join('')
}

export function decodeRing(text: string): Pt[] | null {
  const ints = readInts(text)
  if (!ints || ints.length % 2 !== 0) return null
  const ring: Pt[] = []
  let x = 0
  let y = 0
  for (let i = 0; i < ints.length; i += 2) {
    x += ints[i]
    y += ints[i + 1]
    ring.push([x / SCALE, y / SCALE])
  }
  return ring
}

const width = (w: number) => String(Math.round(w * 100) / 100)

export function encodeState(s: LinkState): string {
  const parts = ['#', VERSION, ...(s.example ? ['x', '1'] : ['p', encodeRing(s.ring)]), 'r', s.roads.map((r) => `${r.edge}-${r.widthM === null ? 'x' : width(r.widthM)}`).join(','), 't', s.buildingType]
  if (s.design !== null) parts.push('d', s.design)
  if (s.view) parts.push('v', `${s.view.mode},${Math.round(s.view.bearing)}`)
  if (s.floor !== null) parts.push('f', String(s.floor))
  return parts.join('/')
}

const fail = (why: string): DecodeResult => ({ ok: false, reason: `This link could not be opened: ${why}` })

export function decodeState(hash: string): DecodeResult {
  const text = hash.replace(/^#/, '')
  if (text === '' || text === '/') return { ok: false, reason: 'No plot in this link.' }
  const parts = text.replace(/^\//, '').split('/')
  if (parts[0] !== VERSION) return fail('it was made by a different version of Plotwise.')
  const fields = new Map<string, string>()
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i + 1] === undefined || fields.has(parts[i])) return fail('the link is damaged or cut short.')
    fields.set(parts[i], parts[i + 1])
  }

  const x = fields.get('x')
  if (x !== undefined && x !== '1') return fail('the example marker is damaged.')
  const example = x === '1'
  let ring: Pt[]
  if (example) ring = EXAMPLE_RING.map((p) => [p[0], p[1]] as Pt)
  else {
    const ringText = fields.get('p')
    if (!ringText) return fail('it has no plot outline.')
    const read = decodeRing(ringText)
    if (!read) return fail('the plot outline is damaged.')
    if (read.length < 3) return fail('the plot outline has fewer than 3 corners.')
    if (read.length > MAX_CORNERS) return fail(`the plot outline has more than ${MAX_CORNERS} corners.`)
    if (read.some(([lon, lat]) => Math.abs(lon) > 180 || Math.abs(lat) > 90)) return fail('the plot outline is not on the map.')
    ring = read
  }

  const roads: LinkState['roads'] = []
  const roadText = fields.get('r') ?? ''
  for (const item of roadText === '' ? [] : roadText.split(',')) {
    const m = /^(\d{1,3})-(x|\d{1,3}(?:\.\d{1,2})?)$/.exec(item)
    if (!m) return fail('a road side is damaged.')
    const edge = Number(m[1])
    if (edge >= ring.length) return fail('a road side does not belong to the plot.')
    if (roads.some((r) => r.edge === edge)) return fail('a road side is listed twice.')
    const widthM = m[2] === 'x' ? null : Number(m[2])
    if (widthM !== null && (widthM < WIDTH_MIN || widthM > WIDTH_MAX)) return fail(`a road width is outside ${WIDTH_MIN} to ${WIDTH_MAX} m.`)
    roads.push({ edge, widthM })
  }

  const type = fields.get('t') ?? 'condo'
  if (!(TYPES as readonly string[]).includes(type)) return fail('the building type is not one Plotwise knows.')

  // A design this version doesn't have opens with none selected, rather than failing the whole link.
  const d = fields.get('d')
  const design = d !== undefined && (DESIGNS as readonly string[]).includes(d) ? (d as DesignId) : null

  let view: LinkState['view'] = null
  const v = fields.get('v')
  if (v !== undefined) {
    const m = /^(top|3d),(-?\d{1,3})$/.exec(v)
    if (!m || Math.abs(Number(m[2])) > 360) return fail('the view is damaged.')
    view = { mode: m[1] as 'top' | '3d', bearing: Number(m[2]) }
  }

  let floor: number | null = null
  const f = fields.get('f')
  if (f !== undefined) {
    if (!/^[1-9]\d{0,2}$/.test(f)) return fail('the floor number is damaged.')
    floor = Number(f)
  }

  return { ok: true, state: { example, ring, roads, buildingType: type as BuildingType, design, view, floor } }
}
