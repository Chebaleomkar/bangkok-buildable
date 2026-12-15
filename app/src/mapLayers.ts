import { PathLayer, PolygonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import stationsRaw from '../../research/site/stations.geojson?raw'
import type { PickingInfo } from '@deck.gl/core'
import type { Pt } from './geo'
import type { SolidSlab } from './engineBridge'
import type { RoadMark } from './plotModel'
import { isMassTransit, lineName, stationLabel, type StationMatch } from './stations'
import { ACCENT_RGB, INK_RGB, edgeName } from './theme'
import { fmt } from './format'

/** Interleaved placement under Terra Draw's handles; MapboxOverlay reads it, the layer types don't declare it. */
export type Placement = { beforeId?: string }

/** Drawn over the 3D buildings and the envelope, never hidden behind them. */
const ON_TOP = { parameters: { depthCompare: 'always' as const } }

/** Map labels are small pills in the app's font. */
const LABEL = {
  ...ON_TOP,
  fontFamily: '"Geist Variable", "IBM Plex Sans Thai Looped", system-ui, sans-serif',
  fontWeight: 600,
  characterSet: 'auto' as const,
  getSize: 12,
  background: true,
  backgroundPadding: [7, 3, 7, 3] as [number, number, number, number],
  backgroundBorderRadius: 9,
  getBorderColor: [21, 23, 28, 30] as [number, number, number, number],
  getBorderWidth: 1,
}

/** How far along the station line, from the plot, its label sits. */
const STATION_LABEL_FROM_PLOT_M = 35

const fmtM = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })

export function tooltip({ object, layer }: PickingInfo) {
  if (!object || layer?.id !== 'envelope') return null
  const s = object as SolidSlab
  return {
    html: `<strong>Storey ${s.storey}</strong><br>${fmtM(s.baseZ)}–${fmtM(s.topZ)} m above ground<br>${fmt(s.areaM2)} m² floor plate${s.withinCap ? '' : '<br><em>beyond the floor-area cap</em>'}`,
    className: 'slab-tip',
    style: {},
  }
}

/** `lettered`: false when another edge's letter already sits within LETTER_GAP_M; the edge is still listed and pickable. */
export type Edge = { index: number; path: [Pt, Pt]; mid: Pt; label: string; road: boolean; lengthM: number; lettered: boolean }

/** How far outside the plot an edge's letter sits, so letters of short edges at one corner do not stack. */
const BADGE_OUT_M = 7
/** Letters closer than this would overlap at the default zoom. */
const LETTER_GAP_M = 14

export function edgesOf(plot: Pt[] | null, roads: ReadonlyMap<number, RoadMark>): Edge[] {
  if (!plot || plot.length < 3) return []
  // Local metres per degree at the plot, and the ring's winding, for the outward normal of each edge.
  const kx = 111320 * Math.cos((plot[0][1] * Math.PI) / 180)
  const ky = 110574
  const twiceArea = plot.reduce((s, a, i) => {
    const b = plot[(i + 1) % plot.length]
    return s + (a[0] * b[1] - b[0] * a[1])
  }, 0)
  const out = twiceArea > 0 ? 1 : -1
  const edges = plot.map((a, i): Edge => {
    const b = plot[(i + 1) % plot.length]
    const road = roads.get(i)
    const width = road?.widthM
    const dx = (b[0] - a[0]) * kx
    const dy = (b[1] - a[1]) * ky
    const len = Math.hypot(dx, dy) || 1
    const [nx, ny] = [(out * dy) / len, (-out * dx) / len]
    return {
      index: i,
      path: [a, b],
      mid: [(a[0] + b[0]) / 2 + (nx * BADGE_OUT_M) / kx, (a[1] + b[1]) / 2 + (ny * BADGE_OUT_M) / ky],
      label: road ? `${edgeName(i)} · road ${width ? `${fmtM(width)} m` : 'width?'}` : edgeName(i),
      road: Boolean(road),
      lengthM: len,
      lettered: true,
    }
  })
  // Road edges first, then longer edges, keep their letter; a letter that would overlap one kept is dropped.
  const kept: Edge[] = []
  for (const e of [...edges].sort((a, b) => Number(b.road) - Number(a.road) || b.lengthM - a.lengthM)) {
    e.lettered = e.road || kept.every((k) => Math.hypot((k.mid[0] - e.mid[0]) * kx, (k.mid[1] - e.mid[1]) * ky) >= LETTER_GAP_M)
    if (e.lettered) kept.push(e)
  }
  return edges
}

/** The plot's edges, pickable while road edges are being marked, and their letters; a road edge is an accent pill. */
/** `allLetters`: letter every edge (while reshaping); otherwise only the road sides carry a label. */
export function edgeLayers(edges: Edge[], picking: boolean, at: Placement, allLetters = false) {
  return [
    new PathLayer<Edge>({
      id: 'plot-edges',
      ...at,
      ...ON_TOP,
      data: edges,
      getPath: (e) => e.path,
      getWidth: (e) => (e.road ? 6 : picking ? 4 : 0),
      widthUnits: 'pixels',
      getColor: (e) => (e.road ? [...ACCENT_RGB, 255] : [...INK_RGB, picking ? 70 : 0]),
      capRounded: true,
      pickable: picking,
      autoHighlight: picking,
      highlightColor: [...ACCENT_RGB, 170],
      updateTriggers: { getWidth: picking, getColor: picking },
    }),
    new TextLayer<Edge>({
      id: 'edge-labels',
      ...LABEL,
      data: edges.filter((e) => e.lettered && (allLetters || e.road)),
      getPosition: (e) => e.mid,
      getText: (e) => e.label,
      getColor: (e) => (e.road ? [255, 255, 255, 255] : [...INK_RGB, 230]),
      getBackgroundColor: (e) => (e.road ? [...ACCENT_RGB, 255] : [255, 255, 255, 240]),
      // The letter is a click target for its edge too (MapView picks this layer with the edges).
      pickable: picking,
      updateTriggers: { pickable: picking },
    }),
  ]
}

/** The measured line from the plot to the nearest station, with its distance. */
export function stationLayers(station: StationMatch | null, at: Placement) {
  if (!station || station.distanceM <= 0) return []
  return [
    new PathLayer<StationMatch>({
      id: 'station-line',
      ...at,
      ...ON_TOP,
      data: [station],
      getPath: (s) => [s.from, s.to],
      getWidth: 2,
      widthUnits: 'pixels',
      getColor: [...INK_RGB, 220],
    }),
    new TextLayer<StationMatch>({
      id: 'station-label',
      ...LABEL,
      data: [station],
      // Near the plot end, so the label stays in view when the station is off screen.
      getPosition: (s) => {
        const f = Math.min(0.5, STATION_LABEL_FROM_PLOT_M / s.distanceM)
        return [s.from[0] + f * (s.to[0] - s.from[0]), s.from[1] + f * (s.to[1] - s.from[1])]
      },
      getText: (s) => `${fmtM(s.distanceM)} m to ${stationLabel(s)}`,
      getColor: [...INK_RGB, 255],
      getBackgroundColor: [255, 255, 255, 240],
      fontWeight: 500,
    }),
  ]
}

/** Where a rejected outline crosses itself, or the corner a reshape left on another edge. */
export function crossingLayers(crossing: Pt | null, label = 'Edges cross here') {
  if (!crossing) return []
  return [
    new ScatterplotLayer<Pt>({
      id: 'crossing',
      ...ON_TOP,
      data: [crossing],
      getPosition: (p) => p,
      getRadius: 9,
      radiusUnits: 'pixels',
      billboard: true,
      stroked: true,
      filled: true,
      getFillColor: [255, 255, 255, 220],
      getLineColor: [192, 40, 31, 255],
      lineWidthMinPixels: 2,
    }),
    new TextLayer<Pt>({
      id: 'crossing-label',
      ...LABEL,
      data: [crossing],
      getPosition: (p) => p,
      getText: () => label,
      updateTriggers: { getText: label },
      getColor: [255, 255, 255, 255],
      getBackgroundColor: [192, 40, 31, 255],
      getPixelOffset: [0, -24],
    }),
  ]
}

type Platform = { polygon: Pt[]; name: string; line: string; centre: Pt }

/** Every station platform in the research snapshot, with its English name. Static data. */
const PLATFORMS: Platform[] = (JSON.parse(stationsRaw) as { features: { geometry: { coordinates: Pt[][] }; properties: { name_en: string; line: string } }[] }).features.map((f) => {
  const ring = f.geometry.coordinates[0]
  return {
    polygon: ring,
    name: f.properties.name_en,
    line: f.properties.line,
    centre: [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length],
  }
})
const TRANSIT_RGB: [number, number, number] = [31, 140, 80]
/** A line whose place in the 500 m rule is not settled (the Airport Rail Link) gets a neutral grey. */
const OTHER_RGB: [number, number, number] = [96, 101, 110]
const lineRgb = (line: string) => (isMassTransit(line) ? TRANSIT_RGB : OTHER_RGB)

/** The station platforms, small and quiet; drawn once, they never change with the plot. */
export function transitLayers(at: Placement) {
  return [
    new PolygonLayer<Platform>({
      id: 'transit-platforms',
      ...at,
      data: PLATFORMS,
      getPolygon: (p) => p.polygon,
      getFillColor: (p) => [...lineRgb(p.line), 110],
      stroked: false,
    }),
    new TextLayer<Platform>({
      id: 'transit-names',
      ...LABEL,
      data: PLATFORMS.filter((p, i, all) => all.findIndex((q) => q.name === p.name) === i),
      getPosition: (p) => p.centre,
      getText: (p) => `${lineName(p.line)} ${p.name}`,
      getColor: [255, 255, 255, 255],
      getBackgroundColor: (p) => [...lineRgb(p.line), 230],
      getSize: 10,
      backgroundPadding: [5, 2, 5, 2],
    }),
  ]
}

/** A soft accent glow along the closed plot outline, under the buildings, so the plot reads as the hero. */
export function plotGlowLayer(plot: Pt[], at: Placement) {
  return new PathLayer<Pt[]>({
    id: 'plot-glow',
    ...at,
    data: [[...plot, plot[0]]],
    getPath: (r) => r,
    getWidth: 9,
    widthUnits: 'pixels',
    getColor: [...ACCENT_RGB, 60],
    jointRounded: true,
    capRounded: true,
  })
}
