import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { analyze, RULE_IDS, RULES, type Assumptions, type BuildingType, type EngineInput, type EngineResult, type RuleId } from '@engine'
import demoRaw from '../../research/demo-plot.geojson?raw'
import { MapView, type DrawMode, type MapHandle } from './MapView'
import { areaM2, bboxOf, mostlyInside, openRing, perimeterM, toUtm, type Pt } from './geo'
import { createEngineClient } from './workerClient'
import { CONTEXT_RADIUS_M, createSiteLoader, type Building, type Highway, type SiteStatus } from './sites'
import type { Analysis, Costs, Job, SolidSlab } from './engineBridge'
import { EMPTY_PLOT, matchRoad, plotReducer } from './plotModel'
import { readZone } from './zone'
import { Inputs } from './Inputs'
import { Results, Summary } from './Results'
import { DesignsPane } from './DesignsPane'
import { ExplainPanel, useExplainFacts } from './explain'
import { nearestStation } from './stations'
import { useGlossary } from './glossaryContext'
import { toDesignView, WORST_CASE } from './design-ui'
import type { SunMoment } from './design-ui/sun'

export type Tab = 'rules' | 'designs'

export type MoveNote = 'crossing' | 'reverted' | 'stuck'

export type Gate = 'no-plot' | 'unmodelled-zone' | 'no-road' | 'no-width' | 'bad-height' | 'ready'

export type FloorHeights = Pick<Assumptions, 'groundFloorHeightM' | 'typicalFloorHeightM'>
/** Floor heights as the fields hold them: null while a field holds no valid number. */
export type HeightsDraft = { [K in keyof FloorHeights]: FloorHeights[K] | null }

const NO_SOLIDS: SolidSlab[] = []

const DEMO = (() => {
  const f = (JSON.parse(demoRaw) as { features: { geometry: { coordinates: Pt[][] } }[] }).features[0]
  return openRing(f.geometry.coordinates[0])
})()

function GlossaryButton() {
  const open = useGlossary()
  return (
    <button type="button" className="glossary-open" onClick={() => open(null)} aria-label="What do these terms mean?" title="What do these terms mean?">
      ?
    </button>
  )
}

export default function App() {
  const [plot, dispatch] = useReducer(plotReducer, EMPTY_PLOT)
  const [mode, setMode] = useState<DrawMode>('idle')
  const [mapReady, setMapReady] = useState(false)
  const [drawCorners, setDrawCorners] = useState<number | null>(null)
  const [isDemo, setIsDemo] = useState(false)
  const [crossing, setCrossing] = useState<Pt | null>(null)
  /** What the message under the plot says about the marked point. */
  const [moveNote, setMoveNote] = useState<MoveNote>('crossing')
  const [buildingType, setBuildingType] = useState<BuildingType>('condo')
  const [enabled, setEnabled] = useState<ReadonlySet<RuleId>>(() => new Set(RULE_IDS))
  const [heights, setHeights] = useState<HeightsDraft | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [costs, setCosts] = useState<Costs | null>(null)
  /** The costs worker (rule costs and designs) has a newer input than its last answer. */
  const [costsWorking, setCostsWorking] = useState(false)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [site, setSite] = useState<{ buildings: Building[]; highways: Highway[] }>({ buildings: [], highways: [] })
  /** The user's own answer to "near a station?"; null means use the automatic one from the station data. */
  const [stationOverride, setStationOverride] = useState<boolean | null>(null)
  const [tab, setTab] = useState<Tab>('rules')
  const [pickedDesign, setPickedDesign] = useState<string | null>(null)
  // A focused line belongs to one set of designs: a regenerated set starts with nothing focused.
  const [focus, setFocus] = useState<{ lineId: string; of: unknown } | null>(null)
  const [moment, setMoment] = useState<SunMoment>(WORST_CASE)
  const [siteStatus, setSiteStatus] = useState<SiteStatus>({ state: 'idle' })
  const handle = useRef<MapHandle | null>(null)
  const clients = useRef<{ analyze: ReturnType<typeof createEngineClient<Job & { kind: 'analyze' }>>; costs: ReturnType<typeof createEngineClient<Job & { kind: 'costs' }>> } | null>(null)
  const loader = useRef<ReturnType<typeof createSiteLoader> | null>(null)
  const crossingTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    clients.current = {
      analyze: createEngineClient<Job & { kind: 'analyze' }>(
        (a) => {
          setAnalysis(a)
          setEngineError(null)
        },
        setEngineError,
      ),
      costs: createEngineClient<Job & { kind: 'costs' }>(setCosts, setEngineError, 180, setCostsWorking),
    }
    loader.current = createSiteLoader(setSite, setSiteStatus)
    return () => {
      clients.current?.analyze.dispose()
      clients.current?.costs.dispose()
      loader.current?.dispose()
    }
  }, [])

  const ring = plot.ring
  /**
   * While a reshape drag is in progress only the envelope follows the pointer. The zone, the station, the
   * hidden neighbours and the site load use the outline from the start of the drag, the rules panel keeps
   * the answer from then, and rule costs and designs wait for the release. Null when not dragging.
   */
  const [drag, setDrag] = useState<{ ring: Pt[] | null; result: EngineResult | null; input: EngineInput | null } | null>(null)
  const slowRing = drag ? drag.ring : ring
  const zone = useMemo(() => readZone(slowRing), [slowRing])

  const station = useMemo(() => (slowRing ? nearestStation(slowRing) : null), [slowRing])
  const stationAuto = station ? station.distanceM <= RULES.P4.params.stationRadiusM : null
  // null only when neither the user nor the data says: the engine then gets false and the road step says so.
  const nearStation = stationOverride ?? stationAuto

  const metrics = useMemo(() => {
    if (!ring || ring.length < 3) return null
    const utm = ring.map(toUtm)
    return { area: areaM2(utm), perimeter: perimeterM(utm), corners: ring.length }
  }, [ring])

  const roads = useMemo(() => [...plot.roads].sort((a, b) => a[0] - b[0]), [plot.roads])
  const gate: Gate = !ring
    ? 'no-plot'
    : zone.blocked !== null
      ? 'unmodelled-zone'
      : roads.length === 0
      ? 'no-road'
      : roads.some(([, r]) => !(r.widthM !== null && r.widthM > 0))
        ? 'no-width'
        : heights && (heights.groundFloorHeightM === null || heights.typicalFloorHeightM === null)
          ? 'bad-height'
          : 'ready'

  const input = useMemo<EngineInput | null>(() => {
    if (gate !== 'ready' || !ring) return null
    return {
      plot: ring,
      roads: roads.map(([edgeIndex, r]) => ({ edgeIndex, rowWidthM: r.widthM as number })),
      zone: zone.zone,
      buildingType,
      enabledRules: [...enabled],
      assumptions: (heights as FloorHeights | null) ?? undefined,
      nearStation: nearStation ?? false,
    }
  }, [gate, ring, roads, zone.zone, buildingType, enabled, heights, nearStation])

  useEffect(() => {
    const c = clients.current
    if (!c) return
    if (!input) {
      c.analyze.clear()
      c.costs.clear()
      return
    }
    c.analyze.request({ kind: 'analyze', input })
  }, [input])

  // Rule costs and designs re-run the engine many times over: never mid-drag, once on release.
  const costsAsked = useRef<EngineInput | null>(null)
  useEffect(() => {
    const c = clients.current
    if (!c || !input || drag || costsAsked.current === input) return
    costsAsked.current = input
    c.costs.request({ kind: 'costs', input })
  }, [input, drag])

  useEffect(() => {
    if (slowRing) loader.current?.load(slowRing)
  }, [slowRing])

  // A string key, so the neighbour layer rebuilds only when the hidden set changes.
  const hiddenKey = useMemo(() => {
    const ring = slowRing
    if (!ring) return ''
    const lons = ring.map((p) => p[0])
    const lats = ring.map((p) => p[1])
    const [w, e, s, n] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
    return site.buildings
      .filter((b) => !b.ring.every(([x, y]) => x < w || x > e || y < s || y > n) && mostlyInside(b.ring, ring))
      .map((b) => b.id)
      .join(',')
  }, [site.buildings, slowRing])
  const hiddenCount = hiddenKey ? hiddenKey.split(',').length : 0
  const visibleBuildings = useMemo(() => {
    const hidden = new Set(hiddenKey ? hiddenKey.split(',').map(Number) : [])
    return site.buildings.filter((b) => !hidden.has(b.id))
  }, [site.buildings, hiddenKey])
  /** Mapped buildings near the plot (a corner within CONTEXT_RADIUS_M of its bounding box), for the context line. */
  const nearbyCount = useMemo(() => {
    if (!slowRing) return null
    const box = bboxOf(slowRing, CONTEXT_RADIUS_M)
    return visibleBuildings.filter((b) => b.ring.some(([x, y]) => x >= box.west && x <= box.east && y >= box.south && y <= box.north)).length
  }, [slowRing, visibleBuildings])

  const onReject = (candidate: Pt[] | null) => {
    if (!candidate) return
    // The plot is rejected before it reaches the worker, so ask the engine here where the edges cross.
    const res = analyze({ plot: candidate, roads: [], zone: zone.zone, buildingType })
    const hit = res.status === 'invalid' ? res.errors.find((e) => e.code === 'self-intersection') : undefined
    if (!hit || hit.code !== 'self-intersection') return
    setCrossing([hit.at[0], hit.at[1]])
    setMoveNote('crossing')
    clearTimeout(crossingTimer.current)
    crossingTimer.current = setTimeout(() => setCrossing(null), 6000)
  }

  const onRevert = (at: Pt, putBack: boolean) => {
    setCrossing(at)
    setMoveNote(putBack ? 'reverted' : 'stuck')
    clearTimeout(crossingTimer.current)
    crossingTimer.current = setTimeout(() => setCrossing(null), 6000)
  }

  const onPlot = (next: Pt[] | null) => {
    dispatch({ type: 'ring', ring: next })
    if (!next) {
      setIsDemo(false)
      setStationOverride(null)
    }
  }

  const toggleRoad = (edge: number) => {
    if (!ring) return
    const hint = plot.roads.has(edge) ? null : matchRoad(ring[edge], ring[(edge + 1) % ring.length], site.highways)
    dispatch({ type: 'toggle-road', edge, hint })
  }

  const toggleRule = useCallback(
    (id: RuleId) =>
      setEnabled((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    [],
  )

  const result = input ? analysis?.result ?? null : null
  const panelResult = drag ? drag.result : result
  // From the answer the panel shows, so a drag does not rebuild the explanation on every move.
  const explainFacts = useExplainFacts({ input: drag ? drag.input : input, result: panelResult, costs: input ? costs : null })

  const onDragging = (active: boolean) => {
    if (active === (drag !== null)) return
    setDrag(active ? { ring, result, input } : null)
  }

  const defaults = useMemo(
    () => roads.filter(([, r]) => r.origin === 'estimate' || r.origin === 'sourced').map(([edge, r]) => ({ edge, widthM: r.widthM as number, origin: r.origin as 'estimate' | 'sourced' })),
    [roads],
  )
  const onSelectDesign = useCallback((id: string) => {
    setPickedDesign(id)
    setFocus(null)
  }, [])

  // Switching tabs keeps the tab bar at the top of the panel, so the new content starts in view.
  const showTab = (next: Tab, button: HTMLElement) => {
    setTab(next)
    const bar = button.parentElement
    const panel = bar?.closest('.panel')
    if (!bar || !panel) return
    const gap = bar.getBoundingClientRect().top - panel.getBoundingClientRect().top
    if (gap > 1) requestAnimationFrame(() => panel.scrollBy({ top: gap }))
  }

  const designsState = input ? costs?.designs ?? null : null
  // Keyed on the worker's answer only: a corner drag changes `input` every frame, the designs far less often.
  const designViews = useMemo(
    // Designs that don't suit the plot go last, so the default pick is one that does.
    () => (designsState?.state === 'ready' ? designsState.designs.map((d) => toDesignView(d, designsState.site)).sort((a, b) => Number(b.fits) - Number(a.fits)) : []),
    [designsState],
  )
  const selected = designViews.find((d) => d.id === pickedDesign) ?? designViews[0] ?? null
  const shown = tab === 'designs' ? selected : null
  const focusedLine = focus && focus.of === designsState ? focus.lineId : null
  const onFocusLine = useCallback(
    (id: string) => setFocus(focusedLine === id ? null : { lineId: id, of: designsState }),
    [focusedLine, designsState],
  )

  return (
    <div className={`app tab-${tab}`}>
      <aside className="panel">
        <header className="masthead">
          <div className="masthead-row">
            <h1>Bangkok Buildable</h1>
            <GlossaryButton />
          </div>
          <p>What the 2013 Bangkok plan and building law allow on one plot, measured storey by storey.</p>
        </header>
        <Summary gate={gate} result={panelResult} costs={input ? costs : null} blocked={zone.blocked} zoneLabel={zone.label} design={selected} />
        {explainFacts && (
          <details className="explain-disclosure">
            <summary>Explain this result</summary>
            <ExplainPanel facts={explainFacts} showDesigns={tab === 'designs'} headless />
          </details>
        )}
        <Inputs
          mode={mode}
          mapReady={mapReady}
          drawCorners={drawCorners}
          metrics={metrics}
          ring={ring}
          roads={plot.roads}
          isDemo={isDemo}
          moveNote={crossing !== null ? moveNote : null}
          gate={gate}
          buildingType={buildingType}
          zone={zone}
          heights={heights}
          defaults={result && result.status !== 'invalid' ? result.assumptions : null}
          hiddenCount={hiddenCount}
          siteStatus={siteStatus}
          buildingCount={nearbyCount}
          onDraw={() => {
            setIsDemo(false)
            handle.current?.startDrawing()
          }}
          onDemo={() => setIsDemo(handle.current?.loadPlot(DEMO) ?? false)}
          onClear={() => handle.current?.clear()}
          onMode={(m) => handle.current?.setMode(m)}
          onToggleRoad={toggleRoad}
          onWidth={(edge, widthM) => dispatch({ type: 'width', edge, widthM })}
          onBuildingType={setBuildingType}
          onHeights={setHeights}
          station={station}
          stationOverride={stationOverride}
          nearStation={nearStation}
          onNearStation={setStationOverride}
        />
        <div
          className="tabs"
          role="tablist"
          aria-label="Results"
          onKeyDown={(e) => {
            // Arrow keys move between the two tabs, as a tab list should.
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            const next = tab === 'rules' ? 'designs' : 'rules'
            const button = e.currentTarget.querySelector<HTMLElement>(`#tab-${next}`)
            if (!button) return
            e.preventDefault()
            button.focus()
            showTab(next, button)
          }}
        >
          <button type="button" role="tab" id="tab-rules" aria-controls="tabpanel" tabIndex={tab === 'rules' ? 0 : -1} aria-selected={tab === 'rules'} onClick={(e) => showTab('rules', e.currentTarget)}>
            Rules and envelope
          </button>
          <button type="button" role="tab" id="tab-designs" aria-controls="tabpanel" tabIndex={tab === 'designs' ? 0 : -1} aria-selected={tab === 'designs'} onClick={(e) => showTab('designs', e.currentTarget)}>
            Designs{designViews.length ? ` (${designViews.length})` : ''}
          </button>
        </div>
        <div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'designs' ? (
          <DesignsPane
            gate={gate}
            updating={(costsWorking || drag !== null) && designsState !== null}
            state={designsState}
            designs={designViews}
            selected={selected}
            focusedLineId={focusedLine}
            moment={moment}
            onSelect={onSelectDesign}
            onFocusLine={onFocusLine}
            onMoment={setMoment}
          />
        ) : (
        <Results
          gate={gate}
          result={panelResult}
          updating={drag !== null}
          error={input ? engineError : null}
          defaults={defaults}
          costs={input ? costs : null}
          enabled={enabled}
          onToggleRule={toggleRule}
        />
        )}
        </div>
      </aside>
      <MapView
        mode={mode}
        plot={ring}
        roads={plot.roads}
        buildings={visibleBuildings}
        solids={input && analysis ? analysis.solids : NO_SOLIDS}
        crossing={crossing}
        design={shown}
        focusedLineId={focusedLine}
        sun={tab === 'designs' ? moment : null}
        station={stationOverride === null ? station : null}
        onPlot={onPlot}
        onMode={setMode}
        onReject={onReject}
        onRevert={onRevert}
        onDragging={onDragging}
        onEdgeClick={toggleRoad}
        onReady={() => setMapReady(true)}
        onDrawCorners={setDrawCorners}
        handleRef={handle}
      />
    </div>
  )
}
