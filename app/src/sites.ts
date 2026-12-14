import { bboxContains, bboxOf, type Bbox, type Pt } from './geo'

export const LEVEL_HEIGHT_M = 3.2
export const DEFAULT_HEIGHT_M = 9
export const FETCH_MARGIN_M = 300

export type HeightSource = 'height' | 'levels' | 'default'
export type Building = { id: number; ring: Pt[]; height: number; source: HeightSource }
/** A drivable OSM road centreline, kept for the road-width estimate. */
export type Highway = { id: number; path: Pt[]; name: string | null; lanes: number | null }
export type Site = { buildings: Building[]; highways: Highway[] }

const DRIVABLE = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$/

type Tags = Record<string, string>
type OsmWay = { id: number; tags?: Tags; geometry?: { lon: number; lat: number }[]; nodes?: number[] }
type OsmNode = { id: number; lat: number; lon: number }
type OsmElement = ({ type: 'way' } & OsmWay) | ({ type: 'node' } & OsmNode) | { type: 'relation' }

export function heightOf(tags: Tags): { height: number; source: HeightSource } {
  const h = parseFloat(tags.height)
  if (h > 0) return { height: h, source: 'height' }
  const levels = parseFloat(tags['building:levels'])
  if (levels > 0) return { height: levels * LEVEL_HEIGHT_M, source: 'levels' }
  return { height: DEFAULT_HEIGHT_M, source: 'default' }
}

const toBuilding = (id: number, ring: Pt[], tags: Tags): Building | null =>
  ring.length >= 4 ? { id, ring: ring.slice(0, -1), ...heightOf(tags) } : null

function toHighway(id: number, path: Pt[], tags: Tags): Highway | null {
  if (!DRIVABLE.test(tags.highway ?? '') || path.length < 2) return null
  const lanes = parseInt(tags.lanes, 10)
  return { id, path, name: tags.name ?? tags['name:en'] ?? null, lanes: lanes > 0 ? lanes : null }
}

function collect(id: number, path: Pt[], tags: Tags | undefined, out: Site) {
  if (!tags) return
  if (tags.building) {
    const b = toBuilding(id, path, tags)
    if (b) out.buildings.push(b)
  } else if (tags.highway) {
    const h = toHighway(id, path, tags)
    if (h) out.highways.push(h)
  }
}

async function getJson(res: Response): Promise<{ elements: OsmElement[] }> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('json')) throw new Error(`unexpected content-type ${type}`)
  return res.json()
}

function overpass(url: string) {
  return async (b: Bbox, signal: AbortSignal): Promise<Site> => {
    const box = `${b.south},${b.west},${b.north},${b.east}`
    const query = `[out:json][timeout:25];(way["building"](${box});way["highway"](${box}););out geom tags;`
    const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), signal })
    const { elements } = await getJson(res)
    const out: Site = { buildings: [], highways: [] }
    for (const el of elements) {
      if (el.type !== 'way' || !el.geometry) continue
      collect(el.id, el.geometry.map((g): Pt => [g.lon, g.lat]), el.tags, out)
    }
    return out
  }
}

async function osmApi(b: Bbox, signal: AbortSignal): Promise<Site> {
  const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${b.west},${b.south},${b.east},${b.north}`
  const { elements } = await getJson(await fetch(url, { signal }))
  const nodes = new Map<number, Pt>()
  for (const el of elements) if (el.type === 'node') nodes.set(el.id, [el.lon, el.lat])
  const out: Site = { buildings: [], highways: [] }
  for (const el of elements) {
    if (el.type !== 'way' || !el.nodes) continue
    const path = el.nodes.map((n) => nodes.get(n))
    if (path.some((p) => !p)) continue
    collect(el.id, path as Pt[], el.tags, out)
  }
  return out
}

/** Sources race; the first to return buildings wins. Overpass first-class, OSM API as the always-reachable fallback. */
const SOURCES = [
  overpass('https://overpass-api.de/api/interpreter'),
  overpass('https://overpass.private.coffee/api/interpreter'),
  osmApi,
]

async function fetchSite(b: Bbox): Promise<Site> {
  const ctl = new AbortController()
  const timeout = setTimeout(() => ctl.abort(), 30_000)
  try {
    return await Promise.any(SOURCES.map((src) => src(b, ctl.signal)))
  } finally {
    clearTimeout(timeout)
    ctl.abort()
  }
}

/** Accumulating site cache. Refetches only when the plot reaches outside the last fetched area. */
export function createSiteLoader(onChange: (site: Site) => void, onStatus: (s: SiteStatus) => void) {
  const store = new Map<number, Building>()
  const roads = new Map<number, Highway>()
  let covered: Bbox | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0

  const load = (ring: Pt[]) => {
    const need = bboxOf(ring, FETCH_MARGIN_M / 3)
    if (covered && bboxContains(covered, need)) return
    clearTimeout(timer)
    timer = setTimeout(async () => {
      const gen = ++generation
      const target = bboxOf(ring, FETCH_MARGIN_M)
      onStatus({ state: 'loading' })
      try {
        const found = await fetchSite(target)
        if (gen !== generation) return
        for (const b of found.buildings) store.set(b.id, b)
        for (const h of found.highways) roads.set(h.id, h)
        covered = target
        onChange({ buildings: [...store.values()], highways: [...roads.values()] })
        onStatus({ state: 'ready' })
      } catch (e) {
        if (gen !== generation) return
        onStatus({ state: 'error', message: e instanceof AggregateError ? 'all building sources failed' : String(e) })
      }
    }, 600)
  }

  return { load, dispose: () => clearTimeout(timer) }
}

export type SiteStatus = { state: 'idle' } | { state: 'loading' } | { state: 'ready' } | { state: 'error'; message: string }
