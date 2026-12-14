import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { PolygonLayer } from '@deck.gl/layers'
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
  type GeoJSONStoreFeatures,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { fromUtm, openRing, type Pt } from './geo'
import type { Slab } from './engineBridge'
import type { Building } from './sites'
import { ACCENT, ACCENT_RGB, ESTIMATED_RGB, TAGGED_RGB } from './theme'

export const ASOK: Pt = [100.5604, 13.7378]
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

export type DrawMode = 'idle' | 'drawing' | 'editing'

export type MapHandle = { startDrawing(): void; clear(): void }

type Props = {
  buildings: Building[]
  slabs: Slab[]
  onPlot: (ring: Pt[] | null) => void
  onMode: (mode: DrawMode) => void
  onReject: (reason: string | null) => void
  handleRef: React.MutableRefObject<MapHandle | null>
}

const polygonOf = (f: GeoJSONStoreFeatures): Pt[] | null =>
  f.geometry.type === 'Polygon' ? openRing(f.geometry.coordinates[0] as Pt[]) : null

export function MapView({ buildings, slabs, onPlot, onMode, onReject, handleRef }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const overlay = useRef<MapboxOverlay | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [beforeId, setBeforeId] = useState<string>()
  const cb = useRef({ onPlot, onMode, onReject })
  cb.current = { onPlot, onMode, onReject }

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current!,
      style: STYLE_URL,
      center: ASOK,
      zoom: 16.6,
      pitch: 55,
      maxPitch: 80,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    Object.assign(window, { __gm: { map } })
    map.on('error', (e) => console.error('map error', e.error?.message ?? e))
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right')

    const deck = new MapboxOverlay({ interleaved: true, layers: [] })
    overlay.current = deck
    map.addControl(deck)

    let draw: TerraDraw | null = null
    let plotId: string | number | null = null

    const guard = (f: GeoJSONStoreFeatures) => {
      const res = ValidateNotSelfIntersecting(f)
      cb.current.onReject(res.valid ? null : 'Edges may not cross. That move was rejected.')
      return res
    }

    map.once('load', () => {
      const adapter = new TerraDrawMapLibreGLAdapter({ map })
      draw = new TerraDraw({
        adapter,
        modes: [
          new TerraDrawPolygonMode({
            validation: guard,
            styles: {
              fillColor: ACCENT,
              fillOpacity: 0.14,
              outlineColor: ACCENT,
              outlineWidth: 2,
              closingPointColor: '#ffffff',
              closingPointOutlineColor: ACCENT,
              closingPointWidth: 6,
              closingPointOutlineWidth: 2,
            },
          }),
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
              selectedPolygonFillOpacity: 0.14,
              selectedPolygonOutlineColor: ACCENT,
              selectedPolygonOutlineWidth: 2,
              selectionPointColor: '#ffffff',
              selectionPointOutlineColor: ACCENT,
              selectionPointWidth: 6,
              selectionPointOutlineWidth: 2,
              midPointColor: ACCENT,
              midPointOutlineColor: '#ffffff',
              midPointWidth: 4,
              midPointOutlineWidth: 1,
            },
          }),
        ],
      })
      draw.start()
      draw.setMode('static')
      setBeforeId('td-polygon')

      draw.on('finish', (id, ctx) => {
        if (ctx.mode !== 'polygon' || ctx.action !== 'draw') return
        plotId = id
        draw!.setMode('select')
        draw!.selectFeature(id)
        cb.current.onMode('editing')
        const f = draw!.getSnapshotFeature(id)
        if (f) cb.current.onPlot(polygonOf(f))
      })
      draw.on('change', (ids) => {
        if (plotId === null || !ids.includes(plotId)) return
        const f = draw!.getSnapshotFeature(plotId)
        if (f) cb.current.onPlot(polygonOf(f))
      })

      handleRef.current = {
        startDrawing() {
          draw!.clear()
          plotId = null
          cb.current.onPlot(null)
          cb.current.onReject(null)
          draw!.setMode('polygon')
          cb.current.onMode('drawing')
        },
        clear() {
          draw!.clear()
          draw!.setMode('static')
          plotId = null
          cb.current.onPlot(null)
          cb.current.onReject(null)
          cb.current.onMode('idle')
        },
      }
      Object.assign(window, { __gm: { map, draw } })
    })

    return () => {
      handleRef.current = null
      draw?.stop()
      map.remove()
    }
  }, [handleRef])

  useEffect(() => {
    const map = mapRef.current
    if (map && buildings.length && map.getLayer('building')) map.setLayoutProperty('building', 'visibility', 'none')
    const placement = { beforeId }
    overlay.current?.setProps({
      layers: [
        new PolygonLayer<Building>({
          id: 'site-buildings',
          ...placement,
          data: buildings,
          getPolygon: (b) => b.ring,
          getElevation: (b) => b.height,
          extruded: true,
          wireframe: true,
          getFillColor: (b) => (b.source === 'default' ? ESTIMATED_RGB : TAGGED_RGB),
          getLineColor: [105, 109, 116],
          lineWidthMinPixels: 1,
          material: { ambient: 0.42, diffuse: 0.75, shininess: 16, specularColor: [200, 200, 200] },
        }),
        new PolygonLayer<Slab>({
          id: 'envelope-volume',
          ...placement,
          data: slabs,
          getPolygon: (s) => s.ring.map((p) => [...fromUtm(p), s.z0]),
          getElevation: (s) => s.z1 - s.z0,
          extruded: true,
          wireframe: true,
          getFillColor: [...ACCENT_RGB, 70],
          getLineColor: [...ACCENT_RGB, 255],
          lineWidthMinPixels: 1.5,
          parameters: { depthWriteEnabled: false },
        }),
      ],
    })
  }, [buildings, slabs, beforeId])

  return <div ref={container} className="map" />
}
