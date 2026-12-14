import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { PolygonLayer } from '@deck.gl/layers'
import { AreaStatement, Checklist, DesignCards, SunControl, designLayers, sunShadowLayer, toDesignView, type DesignView } from './index'
import { AmbientLight, LightingEffect, _SunLight } from '@deck.gl/core'
import { bangkokTimestamp, WORST_CASE, type SunMoment } from './sun'
import type { Design } from '@engine'
import { localFrame } from './locate'
import type { LonLat, ViewVolume } from './types'
import fixture from './fixtures/designs.json'

const site = { plot: fixture.site.plot as unknown as LonLat[], roads: fixture.site.roads }
const frame = localFrame(site.plot[0]!)
const centre = frame.toLonLat([20, 30])
const params = new URLSearchParams(location.search)
/** `?options=4` repeats the fixtures to show a four-option sheet; `?panel=340` matches today's app panel. */
const OPTION_COUNT = Number(params.get('options') ?? fixture.designs.length)
const PANEL_PX = params.get('panel')

/** Made-up neighbours so the demo shows context shadows. Not OSM data. */
const CONTEXT: ViewVolume[] = [
  { x0: -34, y0: 6, x1: -10, y1: 46, h: 32 },
  { x0: 50, y0: 2, x1: 78, y1: 30, h: 18 },
  { x0: 48, y0: 40, x1: 74, y1: 72, h: 54 },
  { x0: -12, y0: -44, x1: 52, y1: -20, h: 24 },
  { x0: 2, y0: 72, x1: 38, y1: 96, h: 12 },
].map((b) => ({
  polygon: ([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as const).map((p) => frame.toLonLat(p)),
  baseZ: 0,
  topZ: b.h,
}))

function loadDesigns(): DesignView[] {
  const base = fixture.designs.map((d) => toDesignView(d as unknown as Design, site))
  return Array.from({ length: OPTION_COUNT }, (_, i) => {
    const d = base[i % base.length]!
    return i < base.length ? d : { ...d, id: `${d.id}-${i}`, name: `${d.name} (copy)` }
  })
}

export function Demo() {
  const designs = useMemo(() => loadDesigns(), [])
  const [selectedId, setSelectedId] = useState(designs[1]!.id)
  const [focusedLineId, setFocusedLineId] = useState<string | null>(null)
  const [beforeId, setBeforeId] = useState<string>()
  const design = designs.find((d) => d.id === selectedId)!
  const sun = useSunShadow()
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const overlay = useRef<MapboxOverlay | null>(null)

  useEffect(() => {
    const m = new maplibregl.Map({ container: container.current!, style: 'https://tiles.openfreemap.org/styles/positron', center: centre as [number, number], zoom: 17.4, pitch: 58, bearing: -28, maxPitch: 80 })
    const o = new MapboxOverlay({ interleaved: true, layers: [] })
    m.addControl(o)
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    m.once('load', () => setBeforeId(m.getStyle().layers.find((l) => l.type === 'symbol')?.id))
    map.current = m
    overlay.current = o
    Object.assign(window, { __dui: { map: m } })
    return () => m.remove()
  }, [])

  useEffect(() => {
    const placement = { beforeId }
    overlay.current?.setProps({
      effects: sun.effects,
      layers: [
        sunShadowLayer([...CONTEXT, ...design.volumes], sun.moment, placement),
        new PolygonLayer<ViewVolume>({
          id: 'demo-context',
          ...placement,
          data: CONTEXT,
          getPolygon: (b) => b.polygon.map((p) => [p[0], p[1]]),
          getElevation: (b) => b.topZ,
          extruded: true,
          wireframe: true,
          getFillColor: [218, 219, 222],
          getLineColor: [138, 144, 153],
        }),
        new PolygonLayer<{ ring: LonLat[] }>({
          id: 'demo-plot',
          ...placement,
          data: [{ ring: site.plot }],
          getPolygon: (d) => d.ring.map((p) => [p[0], p[1]]),
          filled: false,
          stroked: true,
          getLineColor: [28, 27, 26],
          lineWidthMinPixels: 1.5,
        }),
        ...designLayers(design, focusedLineId, placement),
      ],
    })
  }, [design, focusedLineId, sun.effects, sun.moment, beforeId])

  const focus = (lineId: string) => {
    setFocusedLineId(lineId)
    const pin = design.pins.find((p) => p.lineId === lineId)
    if (pin) map.current?.easeTo({ center: [pin.position[0], pin.position[1]], duration: 600 })
  }

  return (
    <div className="dui-demo" style={PANEL_PX ? { gridTemplateColumns: `${PANEL_PX}px 1fr` } : undefined}>
      <aside className="dui-demo-panel">
        <header>
          <h1>Concept options</h1>
          <p className="dui-demo-site">40 × 60 m plot, {fixture.site.zoneLabel}, condo, one 8 m road on the south edge. Fixture data from the engine checker.</p>
        </header>
        <DesignCards designs={designs} selectedId={selectedId} onSelect={(id) => { setSelectedId(id); setFocusedLineId(null) }} />
        <AreaStatement design={design} />
        <Checklist design={design} focusedLineId={focusedLineId} onFocusFinding={focus} />
      </aside>
      <main className="dui-demo-map">
        <div ref={container} className="dui-demo-canvas" />
        <div className="dui-demo-sun">
          <SunControl moment={sun.moment} onChange={sun.setMoment} />
        </div>
      </main>
    </div>
  )
}

/** Face shading from the sun. Shadows are drawn by `sunShadowLayer`, not by deck.gl's shadow map. */
function useSunShadow(initial: SunMoment = WORST_CASE) {
  const [moment, setMoment] = useState<SunMoment>(initial)
  const effects = useMemo(() => {
    const sun = new _SunLight({ timestamp: bangkokTimestamp(moment), color: [255, 250, 240], intensity: 1.1 })
    const ambient = new AmbientLight({ color: [255, 255, 255], intensity: 1.15 })
    return [new LightingEffect({ ambient, sun })]
  }, [moment])
  return { moment, setMoment, effects }
}
