import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { PolygonLayer } from '@deck.gl/layers'
import { AreaStatement, Checklist, DesignCards, SunControl, designLayers, shadowReceiver, toDesignView, useSunShadow, type EngineDesign } from './index'
import { localFrame } from './locate'
import type { LonLat } from './types'
import fixture from './fixtures/designs.json'

const site = { plot: fixture.site.plot as unknown as LonLat[], roads: fixture.site.roads }
const frame = localFrame(site.plot[0]!)
const centre = frame.toLonLat([20, 30])

/** Made-up neighbours so the demo shows context shadows. Not OSM data. */
const CONTEXT = [
  { x0: -34, y0: 6, x1: -10, y1: 46, h: 32 },
  { x0: 50, y0: 2, x1: 78, y1: 30, h: 18 },
  { x0: 48, y0: 40, x1: 74, y1: 72, h: 54 },
  { x0: -12, y0: -44, x1: 52, y1: -20, h: 24 },
  { x0: 2, y0: 72, x1: 38, y1: 96, h: 12 },
].map((b) => ({ ring: [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map((p) => frame.toLonLat(p as [number, number])), h: b.h }))

export function Demo() {
  const designs = useMemo(() => fixture.designs.map((d) => toDesignView(d as unknown as EngineDesign, site)), [])
  const [selectedId, setSelectedId] = useState(designs[1]!.id)
  const [focusedLineId, setFocusedLineId] = useState<string | null>(null)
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
    map.current = m
    overlay.current = o
    Object.assign(window, { __dui: { map: m } })
    return () => m.remove()
  }, [])

  useEffect(() => {
    overlay.current?.setProps({
      effects: sun.effects,
      layers: [
        shadowReceiver(centre),
        new PolygonLayer({
          id: 'demo-context',
          data: CONTEXT,
          getPolygon: (b) => b.ring,
          getElevation: (b) => b.h,
          extruded: true,
          wireframe: true,
          getFillColor: [218, 219, 222],
          getLineColor: [138, 144, 153],
        }),
        new PolygonLayer({
          id: 'demo-plot',
          data: [{ ring: site.plot }],
          getPolygon: (d) => d.ring as unknown as [number, number][],
          filled: false,
          stroked: true,
          getLineColor: [28, 27, 26],
          lineWidthMinPixels: 1.5,
        }),
        ...designLayers(design, focusedLineId),
      ],
    })
  }, [design, focusedLineId, sun.effects])

  const focus = (lineId: string) => {
    setFocusedLineId(lineId)
    const pin = design.pins.find((p) => p.lineId === lineId)
    if (pin) map.current?.easeTo({ center: [pin.position[0], pin.position[1]], duration: 600 })
  }

  return (
    <div className="dui-demo">
      <aside className="dui-demo-panel">
        <header>
          <h1>Concept options</h1>
          <p className="dui-demo-site">40 × 60 m plot, {fixture.site.zoneLabel}, condo, one 12 m road on the south edge. Fixture data from the engine checker.</p>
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
