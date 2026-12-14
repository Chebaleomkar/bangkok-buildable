import { useEffect, useMemo, useRef, useState } from 'react'
import { MapView, ASOK, type DrawMode, type MapHandle } from './MapView'
import { areaM2, perimeterM, toUtm, type Pt } from './geo'
import { createEnvelopeClient } from './envelopeClient'
import { createSiteLoader, DEFAULT_HEIGHT_M, type Building, type SiteStatus } from './sites'
import type { Slab } from './engineBridge'
import { ESTIMATED_RGB, TAGGED_RGB } from './theme'

const rgb = (c: number[]) => `rgb(${c.join(',')})`
const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })

const HINTS: Record<DrawMode, string> = {
  idle: 'Draw the plot on the map to begin.',
  drawing: 'Click each corner. Close the shape by clicking the first corner again, or double-click the last.',
  editing: 'Drag a corner to reshape. Drag a midpoint dot to add a corner. Corners can be deleted with right-click.',
}

const SEED: Pt[] = [
  [ASOK[0] - 0.0003, ASOK[1] - 0.0003],
  [ASOK[0] + 0.0003, ASOK[1] - 0.0003],
  [ASOK[0] + 0.0003, ASOK[1] + 0.0003],
  [ASOK[0] - 0.0003, ASOK[1] + 0.0003],
]

export default function App() {
  const [plot, setPlot] = useState<Pt[] | null>(null)
  const [mode, setMode] = useState<DrawMode>('idle')
  const [reject, setReject] = useState<string | null>(null)
  const [slabs, setSlabs] = useState<Slab[]>([])
  const [buildings, setBuildings] = useState<Building[]>([])
  const [site, setSite] = useState<SiteStatus>({ state: 'idle' })
  const handle = useRef<MapHandle | null>(null)
  const envelope = useRef<ReturnType<typeof createEnvelopeClient> | null>(null)
  const loader = useRef<ReturnType<typeof createSiteLoader> | null>(null)

  useEffect(() => {
    envelope.current = createEnvelopeClient(setSlabs)
    loader.current = createSiteLoader(setBuildings, setSite)
    loader.current.load(SEED)
    return () => {
      envelope.current?.dispose()
      loader.current?.dispose()
    }
  }, [])

  useEffect(() => {
    if (!plot) return envelope.current?.clear()
    envelope.current?.request({ plot: plot.map(toUtm) })
    loader.current?.load(plot)
  }, [plot])

  const metrics = useMemo(() => {
    if (!plot || plot.length < 3) return null
    const utm = plot.map(toUtm)
    return { area: areaM2(utm), perimeter: perimeterM(utm), vertices: plot.length }
  }, [plot])

  const volume = useMemo(
    () => (metrics ? slabs.reduce((s, k) => s + metrics.area * (k.z1 - k.z0), 0) : 0),
    [metrics, slabs],
  )
  const estimated = buildings.filter((b) => b.source === 'default').length

  return (
    <div className="app">
      <aside className="panel">
        <header>
          <p className="eyebrow">Feasibility study / skeleton</p>
          <h1>Bangkok Buildable</h1>
        </header>

        <section>
          <h2>Plot</h2>
          <div className="actions">
            <button className="primary" onClick={() => handle.current?.startDrawing()}>
              {plot || mode === 'drawing' ? 'Redraw plot' : 'Draw plot'}
            </button>
            <button onClick={() => handle.current?.clear()} disabled={mode === 'idle'}>
              Clear
            </button>
          </div>
          <p className="hint">{HINTS[mode]}</p>
          {reject && <p className="warn">{reject}</p>}
          <dl className="figures">
            <div>
              <dt>Area</dt>
              <dd className="big">{metrics ? fmt(metrics.area, 1) : '—'}<span> m²</span></dd>
            </div>
            <div>
              <dt>Perimeter</dt>
              <dd>{metrics ? fmt(metrics.perimeter, 1) : '—'}<span> m</span></dd>
            </div>
            <div>
              <dt>Corners</dt>
              <dd>{metrics ? metrics.vertices : '—'}</dd>
            </div>
          </dl>
          <p className="note">Planar area in UTM 47N (EPSG:32647), not spherical.</p>
        </section>

        <section>
          <h2>Test volume</h2>
          <dl className="figures">
            <div>
              <dt>Height</dt>
              <dd>{slabs.length ? fmt(Math.max(...slabs.map((s) => s.z1)), 0) : '—'}<span> m</span></dd>
            </div>
            <div>
              <dt>Volume</dt>
              <dd>{slabs.length ? fmt(volume) : '—'}<span> m³</span></dd>
            </div>
          </dl>
          <p className="note">Placeholder from <code>computeEnvelope</code>, the seam for the rule engine. No rules applied.</p>
        </section>

        <section>
          <h2>Site</h2>
          <dl className="figures">
            <div>
              <dt>Buildings</dt>
              <dd>{buildings.length ? fmt(buildings.length) : '—'}</dd>
            </div>
            <div>
              <dt>Estimated</dt>
              <dd>{buildings.length ? fmt(estimated) : '—'}</dd>
            </div>
          </dl>
          <p className="note">
            {site.state === 'loading' && 'Loading OpenStreetMap buildings…'}
            {site.state === 'ready' && 'OpenStreetMap buildings within 300 m of the plot.'}
            {site.state === 'error' && `Buildings unavailable: ${site.message}.`}
            {site.state === 'idle' && ' '}
          </p>
          <ul className="legend">
            <li><i style={{ background: rgb(TAGGED_RGB) }} />Height or levels tagged in OSM</li>
            <li><i style={{ background: rgb(ESTIMATED_RGB) }} />Estimated, {DEFAULT_HEIGHT_M} m default</li>
            <li><i className="vol" />Allowed volume (test)</li>
          </ul>
        </section>
      </aside>
      <MapView buildings={buildings} slabs={slabs} onPlot={setPlot} onMode={setMode} onReject={setReject} handleRef={handle} />
    </div>
  )
}
