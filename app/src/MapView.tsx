import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { PathLayer, PolygonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import { WebMercatorViewport, type Layer, type PickingInfo } from '@deck.gl/core'
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
  type GeoJSONStoreFeatures,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { openRing, pointInRing, type Pt } from './geo'
import { settleOutline } from './settleOutline'
import type { SolidSlab } from './engineBridge'
import { designLayers, sunShadowLayer, type DesignView } from './design-ui'
import type { SunMoment } from './design-ui/sun'
import { stationLabel, type StationMatch } from './stations'
import { DRAW_POINTER_DISTANCE_PX } from './drawConfig'
import type { Building } from './sites'
import type { RoadMark } from './plotModel'
import { ACCENT_RGB, ESTIMATED_RGB, INK, INK_RGB, TAGGED_RGB, edgeName } from './theme'

const ASOK: Pt = [100.5604, 13.7378]
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

export type DrawMode = 'idle' | 'drawing' | 'roads' | 'editing'

export type MapHandle = {
  startDrawing(): void
  clear(): void
  /** False when Terra Draw refuses the outline. */
  loadPlot(ring: Pt[]): boolean
  setMode(mode: 'roads' | 'editing'): void
}

type Props = {
  mode: DrawMode
  plot: Pt[] | null
  roads: ReadonlyMap<number, RoadMark>
  buildings: Building[]
  solids: SolidSlab[]
  crossing: Pt | null
  /** The selected concept design: drawn in 3D, and the envelope dims behind it. */
  design: DesignView | null
  focusedLineId: string | null
  /** Sun moment for shadows, or null for none. */
  sun: SunMoment | null
  /** The measured line from the plot to the nearest station, drawn while that measurement is in use. */
  station: StationMatch | null
  onPlot: (ring: Pt[] | null) => void
  onMode: (mode: DrawMode) => void
  onReject: (candidate: Pt[] | null) => void
  /** A reshape ended degenerate (a corner on another edge); `at` is the offending corner. `putBack` is true only once the store holds the earlier outline again. */
  onRevert: (at: Pt, putBack: boolean) => void
  /** A reshape drag (a corner or the whole outline) started (true) or ended (false). */
  onDragging: (active: boolean) => void
  onEdgeClick: (edge: number) => void
  onReady: () => void
  /** Corners placed so far while drawing, or null when not drawing. */
  onDrawCorners: (count: number | null) => void
  handleRef: React.MutableRefObject<MapHandle | null>
}

type Edge = { index: number; path: [Pt, Pt]; mid: Pt; label: string; road: boolean }

const polygonOf = (f: GeoJSONStoreFeatures): Pt[] | null =>
  f.geometry.type === 'Polygon' ? openRing(f.geometry.coordinates[0] as Pt[]) : null

/** The camera fit keeps the envelope this far inside the map's edges, and never zooms out past FIT_MIN_ZOOM. */
const FIT_MARGIN_PX = 40
const FIT_MIN_ZOOM = 14

/** How far along the station line, from the plot, its label sits. */
const STATION_LABEL_FROM_PLOT_M = 35

/** Terra Draw rejects coordinates finer than its default precision of 9 decimals. */
const roundCoord = (v: number) => Math.round(v * 1e9) / 1e9

const fmtM = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })

function tooltip({ object, layer }: PickingInfo) {
  if (!object || layer?.id !== 'envelope') return null
  const s = object as SolidSlab
  return {
    html: `<strong>Storey ${s.storey}</strong><br>${fmtM(s.baseZ)}–${fmtM(s.topZ)} m above ground<br>${s.areaM2.toLocaleString('en-US', { maximumFractionDigits: 0 })} m² floor plate${s.withinCap ? '' : '<br><em>beyond the floor-area cap</em>'}`,
    className: 'slab-tip',
    style: {},
  }
}

export function MapView(props: Props) {
  const { mode, plot, roads, buildings, solids, crossing, design, focusedLineId, sun, station, handleRef } = props
  const dim = design !== null
  const container = useRef<HTMLDivElement>(null)
  const overlay = useRef<MapboxOverlay | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  /** Set when a plot is loaded or drawn: the first envelope for it then gets the camera fitted to its height. */
  const fitPending = useRef(false)
  const [beforeId, setBeforeId] = useState<string>()
  const cb = useRef(props)
  useLayoutEffect(() => {
    cb.current = props
  })

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current!,
      style: STYLE_URL,
      center: ASOK,
      zoom: 17,
      pitch: 55,
      bearing: -20,
      maxPitch: 80,
      attributionControl: { compact: true },
    })
    Object.assign(window, { __gm: { map } })
    mapRef.current = map
    map.on('error', (e) => console.error('map error', e.error?.message ?? e))
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right')

    const deck = new MapboxOverlay({ interleaved: true, layers: [], pickingRadius: 6, getTooltip: tooltip })
    overlay.current = deck
    map.addControl(deck)
    // Terra Draw refuses a crossing corner drag on its own, before our validation sees it. Rebuild the
    // attempted outline from the pointer so the engine can still mark where it would cross.
    let dragged: number | null = null
    map.on('mousedown', (e) => {
      const ring = cb.current.plot
      dragged = null
      if (cb.current.mode !== 'editing' || !ring) return
      let best = 14
      ring.forEach((c, i) => {
        const p = map.project(c)
        const d = Math.hypot(p.x - e.point.x, p.y - e.point.y)
        if (d < best) [best, dragged] = [d, i]
      })
      if (dragged !== null || pointInRing([e.lngLat.lng, e.lngLat.lat], ring)) cb.current.onDragging(true)
    })
    // On the window, so a release outside the map still ends the drag.
    const release = () => {
      dragged = null
      cb.current.onDragging(false)
      // Terra Draw does not always raise 'finish' after a clamped drag, so settle here too, once its own
      // pointer handlers have run.
      setTimeout(settle, 0)
    }
    // Capture phase, so a handler that stops propagation cannot hide the release from us.
    window.addEventListener('pointerup', release, true)
    map.on('mousemove', (e) => {
      const ring = cb.current.plot
      if (dragged === null || !ring || e.originalEvent.buttons !== 1) return
      const attempt = ring.map((c, i): Pt => (i === dragged ? [roundCoord(e.lngLat.lng), roundCoord(e.lngLat.lat)] : c))
      const f = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...attempt, attempt[0]]] }, properties: {} } as GeoJSONStoreFeatures
      if (!ValidateNotSelfIntersecting(f).valid) cb.current.onReject(attempt)
    })

    // deck's layer onClick does not fire in interleaved mode here, so pick the edge on MapLibre's click.
    map.on('click', (e) => {
      if (cb.current.mode !== 'roads') return
      const hit = deck.pickObject({ x: e.point.x, y: e.point.y, radius: 6, layerIds: ['plot-edges'] })
      if (hit?.object) cb.current.onEdgeClick((hit.object as Edge).index)
    })

    let draw: TerraDraw | null = null
    let plotId: string | number | null = null
    /** The outline before the current reshape, restored if the reshape ends degenerate. */
    let lastGood: Pt[] | null = null

    /** After a reshape: keep a sound outline as the new lastGood, or put a degenerate one back. Idempotent. */
    const settle = () => {
      if (!draw || plotId === null || cb.current.mode !== 'editing') return
      const s = settleOutline(draw, plotId, lastGood)
      if (s.kind === 'sound') lastGood = s.ring
      else if (s.kind === 'reverted') {
        plotId = s.id
        draw.selectFeature(plotId)
        emit()
        cb.current.onRevert(s.at, true)
      } else if (s.kind === 'stuck') cb.current.onRevert(s.at, false)
    }

    const guard = (f: GeoJSONStoreFeatures) => {
      const res = ValidateNotSelfIntersecting(f)
      cb.current.onReject(res.valid ? null : polygonOf(f))
      return res
    }

    const emit = () => {
      if (plotId === null) return
      const f = draw!.getSnapshotFeature(plotId)
      if (f) cb.current.onPlot(polygonOf(f))
    }

    const enter = (next: 'roads' | 'editing') => {
      if (plotId === null) return
      if (next === 'editing') {
        draw!.setMode('select')
        draw!.selectFeature(plotId)
      } else {
        draw!.setMode('static')
      }
      cb.current.onMode(next)
    }

    map.once('load', () => {
      const adapter = new TerraDrawMapLibreGLAdapter({ map })
      const polygonMode = new TerraDrawPolygonMode({
            pointerDistance: DRAW_POINTER_DISTANCE_PX,
            validation: guard,
            styles: {
              fillColor: INK,
              fillOpacity: 0.05,
              outlineColor: INK,
              outlineWidth: 1.5,
              closingPointColor: '#ffffff',
              closingPointOutlineColor: INK,
              closingPointWidth: 5,
              closingPointOutlineWidth: 1.5,
            },
          })
      draw = new TerraDraw({
        adapter,
        modes: [
          polygonMode,
          new TerraDrawSelectMode({
            flags: {
              polygon: {
                feature: {
                  validation: guard,
                  coordinates: { draggable: true, midpoints: true, deletable: true },
                },
              },
            },
            styles: {
              selectedPolygonColor: INK,
              selectedPolygonFillOpacity: 0.05,
              selectedPolygonOutlineColor: INK,
              selectedPolygonOutlineWidth: 1.5,
              selectionPointColor: '#ffffff',
              selectionPointOutlineColor: INK,
              selectionPointWidth: 5,
              selectionPointOutlineWidth: 1.5,
              midPointColor: INK,
              midPointOutlineColor: '#ffffff',
              midPointWidth: 3,
              midPointOutlineWidth: 1,
            },
          }),
        ],
      })
      draw.start()
      draw.setMode('static')
      setBeforeId('td-polygon')

      draw.on('finish', (id, ctx) => {
        if (ctx.mode === 'select' && id === plotId) {
          cb.current.onDragging(false)
          setTimeout(settle, 0)
          return
        }
        if (ctx.mode !== 'polygon' || ctx.action !== 'draw') return
        plotId = id
        fitPending.current = true
        cb.current.onDrawCorners(null)
        emit()
        const f = draw!.getSnapshotFeature(plotId)
        lastGood = f ? polygonOf(f) : null
        enter('roads')
      })
      draw.on('change', (ids) => {
        if (plotId !== null && ids.includes(plotId)) emit()
        else if (plotId === null && draw!.getMode() === 'polygon') {
          // Polygon mode counts its placed corners, but raises 'change' before counting the click it is
          // handling, so read the count once the click is done. (A private field; terra-draw 1.40.)
          queueMicrotask(() => {
            const placed = (polygonMode as unknown as { currentCoordinate?: number }).currentCoordinate
            if (draw!.getMode() === 'polygon' && typeof placed === 'number' && placed > 0) cb.current.onDrawCorners(placed)
          })
        }
      })

      const reset = () => {
        draw!.clear()
        cb.current.onDrawCorners(null)
        plotId = null
        lastGood = null
        cb.current.onPlot(null)
        cb.current.onReject(null)
      }

      handleRef.current = {
        startDrawing() {
          reset()
          draw!.setMode('polygon')
          cb.current.onMode('drawing')
        },
        clear() {
          reset()
          draw!.setMode('static')
          cb.current.onMode('idle')
        },
        loadPlot(source) {
          reset()
          draw!.setMode('static')
          const ring = source.map(([x, y]): Pt => [roundCoord(x), roundCoord(y)])
          const [result] = draw!.addFeatures([
            { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] }, properties: { mode: 'polygon' } },
          ])
          if (!result?.valid) {
            console.error('plot rejected by Terra Draw:', result?.reason)
            cb.current.onMode('idle')
            return false
          }
          plotId = result.id as string | number
          lastGood = ring
          emit()
          enter('roads')
          const lons = ring.map((p) => p[0])
          const lats = ring.map((p) => p[1])
          map.fitBounds(
            [
              [Math.min(...lons), Math.min(...lats)],
              [Math.max(...lons), Math.max(...lats)],
            ],
            { padding: { top: 220, bottom: 80, left: 120, right: 120 }, pitch: 50, bearing: -20, duration: 800, maxZoom: 18.5 },
          )
          fitPending.current = true
          return true
        },
        setMode: enter,
      }
      Object.assign(window, { __gm: { map, draw, deck } })
      cb.current.onReady()
    })

    return () => {
      window.removeEventListener('pointerup', release, true)
      handleRef.current = null
      draw?.stop()
      map.remove()
      mapRef.current = null
    }
  }, [handleRef])

  const edges = useMemo<Edge[]>(() => {
    if (!plot || plot.length < 3) return []
    return plot.map((a, i) => {
      const b = plot[(i + 1) % plot.length]
      const road = roads.get(i)
      const width = road?.widthM
      return {
        index: i,
        path: [a, b],
        mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        label: road ? `${edgeName(i)}  road ${width ? `${fmtM(width)} m` : 'width?'}` : edgeName(i),
        road: Boolean(road),
      }
    })
  }, [plot, roads])

  // Interleaved placement under Terra Draw's handles; MapboxOverlay reads it, the layer types don't declare it.
  const at = useMemo(() => ({ beforeId }), [beforeId])

  const buildingLayer = useMemo(
    () =>
      new PolygonLayer<Building>({
        id: 'site-buildings',
        ...at,
        data: buildings,
        getPolygon: (b) => b.ring,
        getElevation: (b) => b.height,
        extruded: true,
        wireframe: true,
        getFillColor: (b) => (b.source === 'default' ? ESTIMATED_RGB : TAGGED_RGB),
        getLineColor: [150, 154, 160],
        lineWidthMinPixels: 1,
        material: { ambient: 0.5, diffuse: 0.6, shininess: 8, specularColor: [180, 180, 180] },
      }),
    [buildings, at],
  )

  const envelopeLayer = useMemo(
    () =>
      new PolygonLayer<SolidSlab>({
        id: 'envelope',
        ...at,
        data: solids,
        getPolygon: (s) => s.polygon,
        getElevation: (s) => s.topZ - s.baseZ,
        extruded: true,
        wireframe: true,
        pickable: !dim,
        autoHighlight: true,
        highlightColor: [...ACCENT_RGB, 150],
        getFillColor: (s) => (dim ? [...ACCENT_RGB, 6] : s.withinCap ? [...ACCENT_RGB, 26] : [...ACCENT_RGB, 9]),
        getLineColor: (s) => (dim ? [...ACCENT_RGB, 40] : s.withinCap ? [...ACCENT_RGB, 150] : [...ACCENT_RGB, 60]),
        lineWidthMinPixels: 1,
        updateTriggers: { getFillColor: [dim], getLineColor: [dim] },
        parameters: { depthWriteEnabled: false },
      }),
    [solids, dim, at],
  )

  const designLayerList = useMemo<Layer[]>(() => (design ? designLayers(design, focusedLineId, at) : []), [design, focusedLineId, at])

  // Casters: the context buildings near the design and the design itself. Keyed on the design, not the
  // plot outline, so a corner drag does not recompute shadows every frame.
  const shadowLayer = useMemo(() => {
    const origin = design?.volumes[0]?.polygon[0]
    if (!sun || !origin) return null
    const [lon0, lat0] = origin
    const near = buildings.filter((b) => Math.abs(b.ring[0][0] - lon0) < 0.002 && Math.abs(b.ring[0][1] - lat0) < 0.002)
    const casters = [...near.map((b) => ({ polygon: b.ring, baseZ: 0, topZ: b.height })), ...(design?.volumes ?? [])]
    return sunShadowLayer(casters, sun, at)
  }, [sun, buildings, design, at])

  const edgeLayers = useMemo(() => {
    const picking = mode === 'roads'
    return [
      new PathLayer<Edge>({
        id: 'plot-edges',
        ...at,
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
        parameters: { depthCompare: 'always' },
      }),
      new TextLayer<Edge>({
        id: 'edge-labels',
        data: edges,
        getPosition: (e) => e.mid,
        getText: (e) => e.label,
        getSize: 12,
        getColor: (e) => (e.road ? [...ACCENT_RGB, 255] : [...INK_RGB, 200]),
        fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
        fontWeight: 500,
        characterSet: 'auto',
        background: true,
        getBackgroundColor: [255, 255, 255, 230],
        backgroundPadding: [4, 2],
        getPixelOffset: [0, -12],
        parameters: { depthCompare: 'always' },
      }),
    ]
  }, [edges, mode, at])

  const stationLayers = useMemo(
    () =>
      station && station.distanceM > 0
        ? [
            new PathLayer<StationMatch>({
              id: 'station-line',
              ...at,
              data: [station],
              getPath: (s) => [s.from, s.to],
              getWidth: 2,
              widthUnits: 'pixels',
              getColor: [...INK_RGB, 220],
              parameters: { depthCompare: 'always' },
            }),
            new TextLayer<StationMatch>({
              id: 'station-label',
              data: [station],
              // Near the plot end, so the label stays in view when the station is off screen.
              getPosition: (s) => {
                const f = Math.min(0.5, STATION_LABEL_FROM_PLOT_M / s.distanceM)
                return [s.from[0] + f * (s.to[0] - s.from[0]), s.from[1] + f * (s.to[1] - s.from[1])]
              },
              getText: (s) => `${fmtM(s.distanceM)} m to ${stationLabel(s)}`,
              getSize: 12,
              getColor: [...INK_RGB, 255],
              fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
              fontWeight: 500,
              background: true,
              getBackgroundColor: [255, 255, 255, 235],
              backgroundPadding: [4, 2],
              parameters: { depthCompare: 'always' },
            }),
          ]
        : [],
    [station, at],
  )

  const crossingLayers = useMemo(
    () =>
      crossing
        ? [
            new ScatterplotLayer<Pt>({
              id: 'crossing',
              data: [crossing],
              getPosition: (p) => p,
              getRadius: 9,
              radiusUnits: 'pixels',
              billboard: true,
              stroked: true,
              filled: true,
              getFillColor: [255, 255, 255, 220],
              getLineColor: [...INK_RGB, 255],
              lineWidthMinPixels: 2,
              parameters: { depthCompare: 'always' },
            }),
            new TextLayer<Pt>({
              id: 'crossing-label',
              data: [crossing],
              getPosition: (p) => p,
              getText: () => 'Edges cross here',
              getSize: 12,
              getColor: [...INK_RGB, 255],
              fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
              fontWeight: 600,
              background: true,
              getBackgroundColor: [255, 255, 255, 240],
              backgroundPadding: [5, 3],
              getPixelOffset: [0, -22],
              parameters: { depthCompare: 'always' },
            }),
          ]
        : [],
    [crossing],
  )

  useEffect(() => {
    const map = (window as unknown as { __gm?: { map: maplibregl.Map } }).__gm?.map
    if (map && buildings.length && map.getLayer('building')) map.setLayoutProperty('building', 'visibility', 'none')
  }, [buildings, beforeId])

  // The first envelope for a new plot can reach well above the plot's framing (QA: 228 m cut off at the top).
  // Once the plot's own fit has settled, zoom out (never in) until every slab's top ring projects inside the
  // map with a margin. The projection is deck.gl's, the same camera model the overlay draws with.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !fitPending.current || solids.length === 0) return
    fitPending.current = false
    const points = solids.flatMap((s) => s.polygon[0].map(([x, y]) => [x, y, s.topZ] as [number, number, number]))
    const fit = () => {
      const { clientWidth: width, clientHeight: height } = map.getContainer()
      const c = map.getCenter()
      const inside = (zoom: number) => {
        const vp = new WebMercatorViewport({ width, height, longitude: c.lng, latitude: c.lat, zoom, pitch: map.getPitch(), bearing: map.getBearing() })
        return points.every((p) => {
          const [x, y] = vp.project(p)
          return x >= FIT_MARGIN_PX && x <= width - FIT_MARGIN_PX && y >= FIT_MARGIN_PX && y <= height - FIT_MARGIN_PX
        })
      }
      let zoom = map.getZoom()
      while (!inside(zoom) && zoom > FIT_MIN_ZOOM) zoom -= 0.25
      if (zoom < map.getZoom()) map.easeTo({ zoom, duration: 700 })
    }
    if (map.isMoving()) map.once('moveend', fit)
    else fit()
  }, [solids])

  useEffect(() => {
    overlay.current?.setProps({ layers: [...(shadowLayer ? [shadowLayer] : []), buildingLayer, ...designLayerList, envelopeLayer, ...edgeLayers, ...stationLayers, ...crossingLayers] })
  }, [shadowLayer, buildingLayer, designLayerList, envelopeLayer, edgeLayers, stationLayers, crossingLayers])

  return <div ref={container} className={`map mode-${mode}`} />
}

