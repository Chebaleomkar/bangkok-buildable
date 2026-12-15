import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ViewControl } from './viewControl'
import { createOrbit } from './orbit'
import type { FloorView } from './floorView'
import { snapshotMap } from './report'
import { styleAsModel, GROUND_RGB } from './mapStyle'
import { cameraFor, PITCH, type View } from './camera'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { PathLayer, PolygonLayer } from '@deck.gl/layers'
import { WebMercatorViewport, type Layer } from '@deck.gl/core'
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
  type GeoJSONStoreFeatures,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { pointInRing, type Pt } from './geo'
import { ringOf, settleOutline } from './settleOutline'
import type { SolidSlab } from './engineBridge'
import { designLayers, sunShadowLayer, type DesignView } from './design-ui'
import { bangkokTimestamp, sunPosition, WORST_CASE, type SunMoment } from './design-ui/sun'
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core'
import type { StationMatch } from './stations'
import { crossingLayers, edgeLayers, edgesOf, plotGlowLayer, ruleMarkerLayers, stationLayers, transitLayers, tooltip, type Edge } from './mapLayers'
import type { RuleId, RulePrimitive } from '@engine'
import { DRAW_POINTER_DISTANCE_PX } from './drawConfig'
import type { Building } from './sites'
import type { RoadMark } from './plotModel'
import { ACCENT, ACCENT_RGB } from './theme'

const ASOK: Pt = [100.5604, 13.7378]
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

/** 'picking': choosing an open-land area with a click, before any outline exists. */
export type DrawMode = 'idle' | 'picking' | 'drawing' | 'roads' | 'editing'

export type MapHandle = {
  startDrawing(): void
  /** Show the open-land areas and wait for a click on one (see onPickAt). */
  startPicking(): void
  /** Fly the camera to a place (search). */
  flyTo(at: Pt): void
  /** The map as a JPEG data URL for the report, or null if the canvas cannot be read. */
  snapshot(): Promise<string | null>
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
  /** Ids of the buildings inside the closed plot outline: the new building would replace them. */
  replaced: ReadonlySet<number>
  /** The landing page: the city turns slowly behind the hero (not under reduced motion). */
  showcase: boolean
  /** Open land (city blocks minus buildings): drawn and hoverable while picking or drawing. */
  openLand: readonly Pt[][]
  /** A click on the map while picking, at this ground point. */
  onPickAt: (at: Pt) => void
  /** Where a drawn or reshaped outline reaches onto a building, or null when it may stand. null: no check. */
  refuse: ((ring: Pt[]) => Pt | null) | null
  /** A drawn outline was refused at this point; the drawing starts again. */
  onRefuse: (at: Pt) => void
  /** The sun button: open or close the sun card. */
  onSun: () => void
  /** The sun card is open (the sun button shows pressed). */
  sunOpen: boolean
  /** "View from floor N": the camera stands inside the envelope at that floor, or null for the normal view. */
  floorView: FloorView | null
  /** The rules drawn on the model, the one focused from Rules, and a click on a marker's label. */
  markers: readonly RulePrimitive[]
  focusedRule: RuleId | null
  onMarkerClick: (id: RuleId) => void
  /** "Hide the controls": the map labels go too, only the 3D stays. */
  clean: boolean
  onClean: () => void
  solids: SolidSlab[]
  crossing: Pt | null
  /** The words on the crossing marker. */
  crossingLabel: string
  /** The selected concept design: drawn in 3D, and the envelope dims behind it. */
  design: DesignView | null
  focusedLineId: string | null
  /** Sun moment for the shadows and the facade light; the worst-case afternoon when null. */
  sun: SunMoment | null
  /** The measured line from the plot to the nearest station, drawn while that measurement is in use. */
  station: StationMatch | null
  /** Pixels of the map covered by the floating panel, on the left (desktop) or at the bottom (mobile sheet). */
  inset: { left: number; bottom: number }
  onPlot: (ring: Pt[] | null) => void
  onMode: (mode: DrawMode) => void
  onReject: (candidate: Pt[] | null) => void
  /** A reshape ended degenerate (a corner on another edge); `at` is the offending corner. `putBack` is true only once the store holds the earlier outline again. */
  onRevert: (at: Pt, putBack: boolean, cause?: 'crossing') => void
  /** A reshape drag (a corner or the whole outline) started (true) or ended (false). */
  onDragging: (active: boolean) => void
  onEdgeClick: (edge: number) => void
  onReady: () => void
  /** Corners placed so far while drawing, or null when not drawing. */
  onDrawCorners: (count: number | null) => void
  handleRef: React.MutableRefObject<MapHandle | null>
}


/** The camera fit keeps the envelope this far inside the visible map, and never zooms out past FIT_MIN_ZOOM. */
const FIT_MARGIN_PX = 40

/**
 * The way sunlight travels (east, north, up) at Asok for a moment: the opposite of the direction to the sun,
 * from its azimuth (clockwise from north) and altitude.
 */
function sunDirection(moment: SunMoment): [number, number, number] {
  const { altitudeDeg, azimuthDeg } = sunPosition(bangkokTimestamp(moment), ASOK)
  const alt = (altitudeDeg * Math.PI) / 180
  const az = (azimuthDeg * Math.PI) / 180
  return [-Math.sin(az) * Math.cos(alt), -Math.cos(az) * Math.cos(alt), -Math.sin(alt)]
}

/** Building edges: warm ink at about 70% opacity; a corner is drawn where the outline turns more than 20°. */
const INK_EDGE: [number, number, number, number] = [92, 64, 40, 178]
const CORNER_TURN_RAD = (20 * Math.PI) / 180

/**
 * The floor view looks out and a little down, as from a window: 76°. Nearer level the view's centre lands
 * kilometres away, past the buildings the map has, and MapLibre draws the horizon poorly.
 */
const FLOOR_PITCH = 76

/** Matte clay, the colour of an architect's massing model. Faces are shaded by the light, not tinted. */
const CLAY: [number, number, number] = [240, 237, 231]
/** Thin darker edges on the top and vertical edges of each block. */
const CLAY_EDGE: [number, number, number, number] = [104, 99, 92, 150]
/** Buildings inside the plot, which the new building would replace: footprint-light. */
const REPLACED_ALPHA = 55
/** Haze: blocks this far from the plot (m) start to fade into the ground, up to HAZE_MAX of the way. */
const HAZE_FROM_M = 300
const HAZE_SPAN_M = 900
const HAZE_MAX = 0.55
/** Blocks this close to the plot (m) cast ground shadows. */
const SHADOW_RADIUS_M = 450

function hazed(b: Building, centre: Pt): [number, number, number] {
  const [lon, lat] = b.ring[0]
  const d = Math.hypot((lon - centre[0]) * 111_320 * Math.cos((centre[1] * Math.PI) / 180), (lat - centre[1]) * 110_574)
  const t = Math.min(HAZE_MAX, Math.max(0, (d - HAZE_FROM_M) / HAZE_SPAN_M))
  return [0, 1, 2].map((i) => Math.round(CLAY[i] + (GROUND_RGB[i] - CLAY[i]) * t)) as [number, number, number]
}
const FIT_MIN_ZOOM = 14

/** Terra Draw rejects coordinates finer than its default precision of 9 decimals. */
const roundCoord = (v: number) => Math.round(v * 1e9) / 1e9

export function MapView(props: Props) {
  const { mode, plot, roads, buildings, replaced, solids, crossing, design, focusedLineId, sun, station, handleRef } = props
  const dim = design !== null
  const container = useRef<HTMLDivElement>(null)
  const overlay = useRef<MapboxOverlay | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  /** Set when a plot is loaded or drawn: the first envelope for it then gets the camera fitted to its height. */
  const fitPending = useRef(false)
  const [beforeId, setBeforeId] = useState<string>()
  const [mapReady, setMapReady] = useState(false)
  // The user's own camera choice from the view button, kept only while the mode it was made in lasts.
  const [choice, setChoice] = useState<{ mode: DrawMode; view: View } | null>(null)
  const camera = cameraFor(mode, choice?.mode === mode ? choice.view : null)
  const viewRef = useRef<View>(camera.view)
  const viewControl = useRef<ViewControl | null>(null)
  const cb = useRef(props)
  useLayoutEffect(() => {
    cb.current = props
  })

  // The floor view: the camera at eye height on that floor, looking out level (pitch 88°). Returns false when
  // not in the floor view, so the turn buttons fall back to turning round the plot.
  const floorRef = useRef<FloorView | null>(null)
  /** Jumps the camera to show the plot and envelope whole on the full canvas (3D); false when there is no plot. */
  const frameForReportRef = useRef<() => boolean>(() => false)
  const beforeFloor = useRef<maplibregl.CameraOptions | null>(null)
  const standAt = (bearing: number): boolean => {
    const f = floorRef.current
    const map = mapRef.current
    if (!f || !map) return false
    // MapLibre's near-level pitch can fail to build its matrices (seen at 88° with a roll): try without the roll,
    // then a lower pitch, and never let a camera error take the app down.
    for (const pitch of [FLOOR_PITCH, 70, 60]) {
      try {
        const { roll: _roll, ...options } = map.calculateCameraOptionsFromCameraLngLatAltRotation(f.at, f.altM, bearing, pitch)
        map.jumpTo(options)
        return true
      } catch (e) {
        console.warn('floor view camera at pitch', pitch, 'failed', e)
      }
    }
    return true
  }

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current!,
      style: STYLE_URL,
      center: ASOK,
      zoom: 17,
      pitch: 55,
      bearing: -20,
      maxPitch: 80,
      // Right-drag turns the view at 0.5° per pixel, the same anywhere on the screen. (MapLibre reads
      // rotateDegreesPerPixelMoved from the options but does not type it; its default is 0.8 and orbital.)
      aroundCenter: false,
      ...({ rotateDegreesPerPixelMoved: 0.5 } as object),
      attributionControl: { compact: true },
    })
    Object.assign(window, { __gm: { map } })
    mapRef.current = map
    map.on('error', (e) => console.error('map error', e.error?.message ?? e))
    // Zoom only; facing north is in the View menu (north only, the tilt stays).
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right')

    const deck = new MapboxOverlay({ interleaved: true, layers: [], pickingRadius: 6, getTooltip: tooltip })
    overlay.current = deck
    map.addControl(deck)
    // In the floor view a drag turns round the eye: after MapLibre turns the view about its centre, the eye is
    // put back where it stands, facing the new bearing.
    map.on('rotate', (e) => {
      if (floorRef.current && (e as { originalEvent?: unknown }).originalEvent) standAt(map.getBearing())
    })
    // Terra Draw refuses a crossing corner drag on its own, before our validation sees it. Rebuild the
    // attempted outline from the pointer so the engine can still mark where it would cross.
    let dragged: number | null = null
    /** Where the current drag tried to make edges cross, if it did. */
    let crossedAt: Pt | null = null
    map.on('mousedown', (e) => {
      const ring = cb.current.plot
      dragged = null
      crossedAt = null
      if (cb.current.mode !== 'editing' || !ring) return
      let best = 14
      ring.forEach((c, i) => {
        const p = map.project(c)
        const d = Math.hypot(p.x - e.point.x, p.y - e.point.y)
        if (d < best) [best, dragged] = [d, i]
      })
      // A midpoint handle sits on the boundary, where pointInRing may say no: count it as a drag too, so
      // the slow panel work waits for the release there as well.
      const onMidpoint = ring.some((c, i) => {
        const n = ring[(i + 1) % ring.length]
        const p = map.project([(c[0] + n[0]) / 2, (c[1] + n[1]) / 2])
        return Math.hypot(p.x - e.point.x, p.y - e.point.y) < 14
      })
      if (dragged !== null || onMidpoint || pointInRing([e.lngLat.lng, e.lngLat.lat], ring)) cb.current.onDragging(true)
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
      if (!ValidateNotSelfIntersecting(f).valid) {
        // Terra Draw stops the corner at its last valid spot; remember it tried to cross, to put it back.
        crossedAt = attempt[dragged]
        cb.current.onReject(attempt)
      }
    })

    // deck's layer onClick does not fire in interleaved mode here, so pick the edge on MapLibre's click.
    map.on('click', (e) => {
      if (cb.current.mode === 'picking') return cb.current.onPickAt([e.lngLat.lng, e.lngLat.lat])
      const marker = deck.pickObject({ x: e.point.x, y: e.point.y, radius: 4, layerIds: ['rule-labels'] })
      if (marker?.object) return cb.current.onMarkerClick((marker.object as RulePrimitive).ruleId)
      if (cb.current.mode !== 'roads') return
      const hit = deck.pickObject({ x: e.point.x, y: e.point.y, radius: 10, layerIds: ['plot-edges', 'edge-labels'] })
      if (hit?.object) cb.current.onEdgeClick((hit.object as Edge).index)
    })

    let draw: TerraDraw | null = null
    let plotId: string | number | null = null
    /** The outline before the current reshape, restored if the reshape ends degenerate. */
    let lastGood: Pt[] | null = null

    /** After a reshape: keep a sound outline as the new lastGood, or put a degenerate one back. Idempotent. */
    const settle = () => {
      if (!draw || plotId === null || cb.current.mode !== 'editing') return
      // A drag that tried to cross edges is put back whole, not left clamped at a smaller outline.
      const crossed = crossedAt
      crossedAt = null
      const s = settleOutline(draw, plotId, lastGood, crossed ? () => crossed : cb.current.refuse)
      if (s.kind === 'sound') lastGood = s.ring
      else if (s.kind === 'reverted') {
        plotId = s.id
        draw.selectFeature(plotId)
        emit()
        if (crossed) cb.current.onRevert(s.at, true, 'crossing')
        else if (s.refused) cb.current.onRefuse(s.at)
        else cb.current.onRevert(s.at, true)
      } else if (s.kind === 'stuck') cb.current.onRevert(s.at, false)
    }

    const guard = (f: GeoJSONStoreFeatures) => {
      const res = ValidateNotSelfIntersecting(f)
      cb.current.onReject(res.valid ? null : ringOf(f))
      return res
    }

    const emit = () => {
      if (plotId === null) return
      const f = draw!.getSnapshotFeature(plotId)
      if (f) cb.current.onPlot(ringOf(f))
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
      // The ground as an architect's site model, with English labels only.
      styleAsModel(map)
      // The turn, orbit and top-down buttons under the zoom controls.
      const plotCentre = (): Pt | null => {
        const ring = cb.current.plot
        return ring && ring.length ? [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length] : null
      }
      const view = new ViewControl(plotCentre, {
        isTop: () => viewRef.current === 'top',
        toggle: () => setChoice({ mode: cb.current.mode, view: viewRef.current === 'top' ? '3d' : 'top' }),
      }, () => cb.current.onSun(), (bearing) => standAt(bearing), () => cb.current.onClean())
      viewControl.current = view
      map.addControl(view, 'top-right')
      const adapter = new TerraDrawMapLibreGLAdapter({ map })
      const polygonMode = new TerraDrawPolygonMode({
            pointerDistance: DRAW_POINTER_DISTANCE_PX,
            validation: guard,
            styles: {
              fillColor: ACCENT,
              fillOpacity: 0.05,
              outlineColor: ACCENT,
              outlineWidth: 2,
              closingPointColor: '#ffffff',
              closingPointOutlineColor: ACCENT,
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
              selectedPolygonColor: ACCENT,
              selectedPolygonFillOpacity: 0.05,
              selectedPolygonOutlineColor: ACCENT,
              selectedPolygonOutlineWidth: 2,
              selectionPointColor: '#ffffff',
              selectionPointOutlineColor: ACCENT,
              selectionPointWidth: 5,
              selectionPointOutlineWidth: 1.5,
              midPointColor: ACCENT,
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
        // Plots must be on open land: an outline onto a building is removed, and drawing starts again.
        const drawn = ringOf(draw!.getSnapshotFeature(id))
        const refusedAt = drawn ? cb.current.refuse?.(drawn) : null
        if (refusedAt) {
          draw!.removeFeatures([id])
          cb.current.onDrawCorners(null)
          cb.current.onRefuse(refusedAt)
          return
        }
        plotId = id
        fitPending.current = true
        cb.current.onDrawCorners(null)
        emit()
        const f = draw!.getSnapshotFeature(plotId)
        lastGood = f ? ringOf(f) : null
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
        flyTo(at) {
          map.flyTo({ center: at, zoom: 17, duration: 900, essential: true })
        },
        // The report's picture is the plot and its envelope, wherever the view has wandered: frame them on the
        // whole canvas, wait for the map to settle, capture, then put the view back as it was.
        snapshot: async () => {
          const before = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }
          const framed = !floorRef.current && frameForReportRef.current()
          if (framed) await new Promise<void>((done) => {
            const timer = setTimeout(done, 4000)
            map.once('idle', () => {
              clearTimeout(timer)
              done()
            })
          })
          const image = await snapshotMap(map)
          if (framed) map.jumpTo(before)
          return image
        },
        startPicking() {
          reset()
          draw!.setMode('static')
          cb.current.onMode('picking')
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
            { padding: { top: 200, bottom: 80 + cb.current.inset.bottom, left: 80 + cb.current.inset.left, right: 80 }, pitch: 50, bearing: -20, duration: 800, maxZoom: 18.5 },
          )
          fitPending.current = true
          return true
        },
        setMode: enter,
      }
      Object.assign(window, { __gm: { map, draw, deck } })
      cb.current.onReady()
      setMapReady(true)
    })

    return () => {
      window.removeEventListener('pointerup', release, true)
      handleRef.current = null
      draw?.stop()
      map.remove()
      mapRef.current = null
    }
  }, [handleRef])

  const edges = useMemo(() => edgesOf(plot, roads), [plot, roads])

  // Interleaved placement under Terra Draw's handles; MapboxOverlay reads it, the layer types don't declare it.
  const at = useMemo(() => ({ beforeId }), [beforeId])

  // Haze is measured from the plot's centre on a 20 m grid, so a corner drag does not recolour the city.
  const hazeKey = useMemo(() => {
    const c = plot?.length ? [plot.reduce((s, p) => s + p[0], 0) / plot.length, plot.reduce((s, p) => s + p[1], 0) / plot.length] : ASOK
    return `${Math.round(c[0] / 0.0002) * 0.0002},${Math.round(c[1] / 0.0002) * 0.0002}`
  }, [plot])
  const buildingLayer = useMemo(() => {
    const centre = hazeKey.split(',').map(Number) as Pt
    return new PolygonLayer<Building>({
      id: 'site-buildings',
      ...at,
      data: buildings,
      getPolygon: (b) => b.ring,
      // Flat footprints while the outline is drawn or reshaped. Only the height attribute updates on the
      // switch; the polygons are not re-tessellated. (PolygonLayer does not pass elevationScale to its fill.)
      // Buildings inside the plot lie flat too: the new building replaces them, so they must not hide it.
      getElevation: (b) => (camera.flat || replaced.has(b.id) ? 0 : b.height),
      // Flat, the footprints are plain 2D shapes with a crisp outline. In 3D the edges are drawn separately
      // (buildingEdges): roof outlines and the real corners only, as on a drawing.
      extruded: !camera.flat,
      wireframe: false,
      stroked: camera.flat,
      getFillColor: (b) => [...hazed(b, centre), replaced.has(b.id) ? REPLACED_ALPHA : 255],
      getLineColor: (b) => (replaced.has(b.id) ? [CLAY_EDGE[0], CLAY_EDGE[1], CLAY_EDGE[2], 90] : CLAY_EDGE),
      lineWidthMinPixels: 1,
      lineWidthUnits: 'pixels',
      getLineWidth: 1,
      material: { ambient: 0.8, diffuse: 0.4, shininess: 0, specularColor: [0, 0, 0] },
      updateTriggers: { getElevation: [camera.flat, replaced], getFillColor: [hazeKey, replaced], getLineColor: replaced },
    })
  }, [buildings, replaced, at, hazeKey, camera.flat])

  // Warm-ink edges on the 3D buildings: each roof outline, and a vertical line only where the footprint turns
  // by more than 20°, so curved and finely traced walls do not fill with lines. Static per building set.
  const buildingEdges = useMemo(() => {
    if (camera.flat) return null
    const paths: [number, number, number][][] = []
    for (const b of buildings) {
      if (replaced.has(b.id)) continue
      const ring = b.ring
      const n = ring.length
      paths.push([...ring, ring[0]].map((p): [number, number, number] => [p[0], p[1], b.height]))
      for (let i = 0; i < n; i++) {
        const a = ring[(i - 1 + n) % n]
        const c = ring[i]
        const d = ring[(i + 1) % n]
        const t1 = Math.atan2(c[1] - a[1], c[0] - a[0])
        const t2 = Math.atan2(d[1] - c[1], d[0] - c[0])
        const turn = Math.abs(((t2 - t1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
        if (turn > CORNER_TURN_RAD) paths.push([[c[0], c[1], 0], [c[0], c[1], b.height]])
      }
    }
    return new PathLayer<[number, number, number][]>({
      id: 'building-edges',
      ...at,
      data: paths,
      getPath: (p) => p,
      getColor: INK_EDGE,
      getWidth: 1,
      widthUnits: 'pixels',
    })
  }, [buildings, replaced, camera.flat, at])

  const envelopeLayers = useMemo(() => {
    // Hidden while the outline is drawn or reshaped (the corner handles stay clear), and in the floor view,
    // where the camera stands inside it.
    const solid = new PolygonLayer<SolidSlab>({
      id: 'envelope',
      ...at,
      data: camera.flat || props.floorView ? [] : solids,
      getPolygon: (s) => s.polygon,
      getElevation: (s) => s.topZ - s.baseZ,
      extruded: true,
      wireframe: true,
      pickable: !dim,
      autoHighlight: true,
      highlightColor: [...ACCENT_RGB, 150],
      getFillColor: (s) => (dim ? [...ACCENT_RGB, 6] : s.withinCap ? [...ACCENT_RGB, 46] : [...ACCENT_RGB, 12]),
      getLineColor: (s) => (dim ? [...ACCENT_RGB, 40] : s.withinCap ? [...ACCENT_RGB, 210] : [...ACCENT_RGB, 70]),
      lineWidthMinPixels: 1,
      updateTriggers: { getFillColor: [dim], getLineColor: [dim] },
      parameters: { depthWriteEnabled: false },
    })
    // The same slab edges, faint, drawn through any building in front, so the envelope stays readable.
    const xray = new PolygonLayer<SolidSlab>({
      id: 'envelope-xray',
      ...at,
      data: dim || camera.flat || props.floorView ? [] : solids.filter((s) => s.withinCap),
      getPolygon: (s) => s.polygon,
      getElevation: (s) => s.topZ - s.baseZ,
      extruded: true,
      wireframe: true,
      filled: false,
      getLineColor: [...ACCENT_RGB, 55],
      lineWidthMinPixels: 1,
      parameters: { depthCompare: 'always', depthWriteEnabled: false },
    })
    return [solid, xray]
  }, [solids, dim, at, camera.flat, props.floorView])

  const designLayerList = useMemo<Layer[]>(() => (design ? designLayers(design, focusedLineId, at) : []), [design, focusedLineId, at])
  const designPins = useMemo(() => designLayerList.filter((l) => l.id.startsWith('design-pin')), [designLayerList])
  const designSolids = useMemo(() => designLayerList.filter((l) => !l.id.startsWith('design-pin')), [designLayerList])

  // Cast shadows on the ground from every block and from the design, projected along the sun ray. The
  // city's shadows rebuild only when the sun or the buildings change, the design's only when the design
  // does, so a plot drag never recomputes them. None while the buildings lie flat.
  const moment = sun ?? WORST_CASE
  // Only blocks within SHADOW_RADIUS_M of the plot cast: farther shadows are lost in the haze, and fewer
  // pieces keep the sun slider smooth.
  const cityCasters = useMemo(() => {
    const centre = hazeKey.split(',').map(Number) as Pt
    const kx = 111_320 * Math.cos((centre[1] * Math.PI) / 180)
    return buildings
      .filter((b) => !replaced.has(b.id) && Math.hypot((b.ring[0][0] - centre[0]) * kx, (b.ring[0][1] - centre[1]) * 110_574) < SHADOW_RADIUS_M)
      .map((b) => ({ polygon: b.ring, baseZ: 0, topZ: b.height }))
  }, [buildings, replaced, hazeKey])
  const cityShadow = useMemo(() => sunShadowLayer(cityCasters, moment, { ...at, id: 'city-shadows' }), [cityCasters, moment, at])
  const designShadow = useMemo(() => (design ? sunShadowLayer(design.volumes, moment, { ...at, id: 'design-shadows' }) : null), [design, moment, at])
  const shadowLayers = useMemo(() => (camera.flat ? [] : [cityShadow, ...(designShadow ? [designShadow] : [])]), [camera.flat, cityShadow, designShadow])

  // Soft model lighting: an even ambient, the sun from the shadow control for orientation shading, and a
  // weak light from straight above so roofs read lighter than walls.
  const lighting = useMemo(
    () => [
      new LightingEffect({
        ambient: new AmbientLight({ intensity: 1.0 }),
        // The sun's direction worked out here, from the same position the shadows use, so the light is right
        // from the first frame after a change (deck's SunLight only sets it while it draws).
        sun: new DirectionalLight({ direction: sunDirection(moment), color: [255, 250, 242], intensity: 1.1 }),
        above: new DirectionalLight({ direction: [0, 0, -1], color: [255, 255, 255], intensity: 0.45 }),
      }),
    ],
    [moment],
  )
  useEffect(() => overlay.current?.setProps({ effects: lighting }), [lighting])

  // Ease to the top-down or 3D view when the camera choice changes; the bearing stays.
  useEffect(() => {
    viewRef.current = camera.view
    viewControl.current?.showView()
    mapRef.current?.easeTo({ pitch: PITCH[camera.view], duration: 600 })
  }, [camera.view])

  // Zoom out (never in) until every slab's top ring projects inside the free map with a margin. Kept in a
  // ref, refreshed after each render, so effects and camera callbacks always fit the current envelope.
  const fitEnvelopeRef = useRef(() => {})
  useLayoutEffect(() => {
    frameForReportRef.current = () => {
      const map = mapRef.current
      const ring = cb.current.plot
      if (!map || !ring?.length) return false
      const points = solids.length
        ? solids.flatMap((s) => s.polygon[0].map(([x, y]) => [x, y, s.topZ] as [number, number, number]))
        : ring.map(([x, y]) => [x, y, 0] as [number, number, number])
      const centre: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
      const { clientWidth: width, clientHeight: height } = map.getContainer()
      const pitch = map.getPitch() > 5 ? map.getPitch() : PITCH['3d']
      const bearing = map.getBearing()
      const margin = 40
      let zoom = 19
      const fits = (z: number) => {
        const vp = new WebMercatorViewport({ width, height, longitude: centre[0], latitude: centre[1], zoom: z, pitch, bearing })
        return points.every((p) => {
          const [x, y] = vp.project(p)
          return x >= margin && x <= width - margin && y >= margin && y <= height - margin
        })
      }
      while (!fits(zoom) && zoom > FIT_MIN_ZOOM) zoom -= 0.25
      map.jumpTo({ center: centre, zoom, pitch, bearing })
      return true
    }
    fitEnvelopeRef.current = () => {
      const map = mapRef.current
      const ring = cb.current.plot
      // The floor view owns the camera until it is left.
      if (!map || !ring?.length || floorRef.current) return
      // The plot's centre goes to the middle of the free map (beside the panel, above the sheet), and the
      // camera zooms out (never in) until every slab's top ring, or the plot itself, fits there.
      const points = solids.length
        ? solids.flatMap((s) => s.polygon[0].map(([x, y]) => [x, y, s.topZ] as [number, number, number]))
        : ring.map(([x, y]) => [x, y, 0] as [number, number, number])
      const centre: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
      const { clientWidth: width, clientHeight: height } = map.getContainer()
      const { left, bottom } = cb.current.inset
      const offset: [number, number] = [left / 2, -bottom / 2]
      const inside = (zoom: number) => {
        const vp = new WebMercatorViewport({ width, height, longitude: centre[0], latitude: centre[1], zoom, pitch: map.getPitch(), bearing: map.getBearing() })
        return points.every((p) => {
          const [px, py] = vp.project(p)
          const x = px + offset[0]
          const y = py + offset[1]
          return x >= left + FIT_MARGIN_PX && x <= width - FIT_MARGIN_PX && y >= FIT_MARGIN_PX && y <= height - bottom - FIT_MARGIN_PX
        })
      }
      let zoom = map.getZoom()
      while (!inside(zoom) && zoom > FIT_MIN_ZOOM) zoom -= 0.25
      map.easeTo({ center: centre, offset, zoom: Math.min(zoom, map.getZoom()), duration: 600 })
    }
  })

  // When the free map area changes (the panel hidden or shown, Wider, the mobile sheet), bring the plot back
  // to the middle of the free area, then zoom out if the envelope no longer fits. Not while another camera
  // move runs (a plot fit or the envelope zoom), so this never cancels one.
  const lastInset = useRef(props.inset)
  useEffect(() => {
    const map = mapRef.current
    const before = lastInset.current
    lastInset.current = props.inset
    if (!map || floorRef.current || !cb.current.plot?.length || map.isMoving() || (before.left === props.inset.left && before.bottom === props.inset.bottom)) return
    fitEnvelopeRef.current()
  }, [props.inset])

  // Entering the floor view (or moving to another floor, keeping the way it faces); leaving puts the normal
  // view back, fitted to the free map.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const was = floorRef.current
    floorRef.current = props.floorView
    if (props.floorView) {
      // Remember the normal view, to put it back exactly on leaving.
      if (!was) beforeFloor.current = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }
      map.setMaxPitch(89)
      // Dragging turns the view where the eye stands (re-placed on each turn); it does not walk.
      map.dragPan.disable()
      standAt(was ? map.getBearing() : props.floorView.bearingDeg)
    } else if (was) {
      map.dragPan.enable()
      map.setMaxPitch(80)
      if (beforeFloor.current) map.jumpTo(beforeFloor.current)
      else {
        map.jumpTo({ pitch: PITCH['3d'] })
        fitEnvelopeRef.current()
      }
      beforeFloor.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- standAt reads refs only
  }, [props.floorView])

  // The landing page's slow turn of the city. Started once the map is ready; stopped when the hero goes.
  useEffect(() => {
    const map = mapRef.current
    if (!props.showcase || !mapReady || !map || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const orbit = createOrbit(map, () => {})
    orbit.start()
    return () => orbit.stop()
  }, [props.showcase, mapReady])

  // Open land while a plot is picked or drawn: faint sand blocks, the one under the pointer lit in the accent.
  const shaping = mode === 'picking' || mode === 'drawing'
  const openLandLayer = useMemo(
    () =>
      shaping && props.openLand.length
        ? new PolygonLayer<Pt[]>({
            id: 'open-land',
            ...at,
            data: props.openLand as Pt[][],
            getPolygon: (r) => r,
            getFillColor: [...ACCENT_RGB, mode === 'picking' ? 28 : 14],
            getLineColor: [...ACCENT_RGB, mode === 'picking' ? 120 : 60],
            lineWidthMinPixels: 1,
            stroked: true,
            pickable: mode === 'picking',
            autoHighlight: mode === 'picking',
            highlightColor: [...ACCENT_RGB, 110],
            updateTriggers: { getFillColor: mode, getLineColor: mode },
          })
        : null,
    [shaping, mode, props.openLand, at],
  )

  useEffect(() => viewControl.current?.showSun(props.sunOpen), [props.sunOpen, mapReady])

  // Rule markers: on the envelope (not over a design, not while the outline is shaped).
  const markerLayerList = useMemo(
    () => (dim || camera.flat ? [] : ruleMarkerLayers(props.markers, props.focusedRule, at)),
    [dim, camera.flat, props.markers, props.focusedRule, at],
  )
  // A rule picked in Rules: bring its marker's label to the middle of the free map.
  useEffect(() => {
    const map = mapRef.current
    const m = props.markers.find((x) => x.ruleId === props.focusedRule || (x.kind === 'ground-line' && props.focusedRule !== null && x.alsoRuleIds.includes(props.focusedRule)))
    if (!map || !m || floorRef.current) return
    const p = m.kind === 'ground-line' ? m.path[Math.floor(m.path.length / 2)] : m.kind === 'ceiling' ? m.ring[0] : m.kind === 'plane' ? m.corners[2] : m.polygons[0][0][0]
    map.easeTo({ center: [p[0], p[1]], offset: [props.inset.left / 2, -props.inset.bottom / 2], duration: 600 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- frames on a new focus only
  }, [props.focusedRule])

  const glowLayer = useMemo(() => (plot && mode !== 'drawing' ? plotGlowLayer(plot, at) : null), [plot, mode, at])

  const edgeLayerList = useMemo(() => edgeLayers(edges, mode === 'roads', at, mode === 'editing'), [edges, mode, at])

  const stationLayerList = useMemo(() => stationLayers(station, at), [station, at])
  const transitLayerList = useMemo(() => transitLayers(at), [at])

  const crossingLayerList = useMemo(() => crossingLayers(crossing, props.crossingLabel), [crossing, props.crossingLabel])

  useEffect(() => {
    const map = mapRef.current
    if (map && buildings.length && map.getLayer('building')) map.setLayoutProperty('building', 'visibility', 'none')
  }, [buildings, beforeId])

  // The first envelope for a new plot can reach well above the plot's framing (QA: 228 m cut off at the top).
  // Once the plot's own fit has settled, zoom out (never in) until every slab's top ring projects inside the
  // map with a margin. The projection is deck.gl's, the same camera model the overlay draws with.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !fitPending.current || solids.length === 0) return
    fitPending.current = false
    const fit = () => fitEnvelopeRef.current()
    if (!map.isMoving()) return fit()
    // A later plot or a cleared one must not run this fit when the current move ends.
    map.once('moveend', fit)
    return () => {
      map.off('moveend', fit)
    }
  }, [solids])

  useEffect(() => {
    overlay.current?.setProps({
      // Clean view: no labels or markers on the model.
      // Clean view and the floor view: no labels or markers on the model.
      layers: props.clean || props.floorView
        ? [...shadowLayers, buildingLayer, ...(buildingEdges ? [buildingEdges] : []), ...designLayerList, ...envelopeLayers]
        : [
            ...shadowLayers, ...transitLayerList, ...(openLandLayer ? [openLandLayer] : []), ...(glowLayer ? [glowLayer] : []), buildingLayer,
            ...(buildingEdges ? [buildingEdges] : []), ...designSolids, ...envelopeLayers, ...markerLayerList, ...edgeLayerList, ...stationLayerList,
            // The design's finding pins and their labels last, so nothing (the envelope, edges) paints over them.
            ...designPins, ...crossingLayerList,
          ],
    })
  }, [props.clean, props.floorView, buildingEdges, markerLayerList, shadowLayers, transitLayerList, openLandLayer, glowLayer, buildingLayer, designLayerList, designPins, designSolids, envelopeLayers, edgeLayerList, stationLayerList, crossingLayerList])

  return <div ref={container} className={`map mode-${mode}`} />
}

