import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { analyze, isOnOpenLand, type DesignId, type RulePrimitive, openLandAt, parsePlot, roadSidesFor, RULE_IDS, type LandContext, type RoadSide, RULES, type BuildingType, type EngineInput, type EngineResult, type RuleId } from '@engine'
import demoRaw from '../../research/demo-plot.geojson?raw'
import { MapView, type DrawMode, type MapHandle } from './MapView'
import { areaM2, openRing, perimeterM, toUtm, type Pt } from './geo'
import { createEngineClient, type EngineClient } from './workerClient'
import { createSiteLoader, loadOpenLand, type Building, type Highway, type SiteStatus } from './sites'
import type { Analysis, Costs, Job, ShownResult, SolidSlab } from './engineBridge'
import { EMPTY_PLOT, matchRoad, plotReducer, type RoadHint } from './plotModel'
import { readZone } from './zone'
import { BuildingStep, PlotStep, RoadStep } from './Inputs'
import { MOVE_TEXT } from './moveText'
import { Results } from './Results'
import { Reasons, Summary } from './Summary'
import { DesignsPane } from './DesignsPane'
import { ExplainPanel, useExplainFacts } from './explain'
import { nearestStation } from './stations'
import { useGlossary } from './glossaryContext'
import { bangkokNow, DAY_END_H, DAY_START_H, DesignCards, SunControl, toDesignView } from './design-ui'
import type { SunMoment } from './design-ui/sun'
import { gateOf, type Gate, type HeightsDraft } from './gate'
import { usePanelCollapse } from './panelCollapse'
import { Logo } from './Logo'
import { AnswerInputs } from './AnswerInputs'
import { Popover } from './Popover'
import { ErrorBoundary } from './ErrorBoundary'
import { PlaceSearchBox } from './PlaceSearchBox'
import { downloadReport } from './report'
import { modelFile } from './export/modelFile'
import { decodeState, encodeState, type LinkState } from './share/urlState'
import { facingRoad, floorView } from './floorView'
import { HowItWorks } from './about'
import { fmt } from './format'
import { useSiteContext } from './siteContext'

type Tab = 'answer' | 'rules' | 'designs' | 'settings'

export type MoveNote = 'crossing' | 'crossed-back' | 'reverted' | 'stuck' | 'building' | 'road' | 'not-open'

type Step = 'welcome' | 'plot' | 'road' | 'building' | 'answer'
type WizardStep = Exclude<Step, 'welcome'>

const STEPS: { id: WizardStep; label: string; title: string; intro: string }[] = [
  { id: 'plot', label: 'Plot', title: 'Your plot', intro: 'Click each corner on the map, then close the outline.' },
  { id: 'road', label: 'Road', title: 'Which sides face a road?', intro: 'The rules depend on which edges touch a public road and how wide that road is. Click those edges on the map, or tick them here.' },
  { id: 'building', label: 'Building', title: 'What will you build?', intro: 'The building type changes some rules, such as parking and which uses the zone allows.' },
  { id: 'answer', label: 'Answer', title: 'What you can build', intro: '' },
]

/** How to turn the 3D view, by the kind of pointer. */
const TURN_HINT =
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
    ? 'Twist with two fingers to turn the view, or use the turn buttons by the map controls.'
    : 'Drag with the right mouse button, or hold Ctrl and drag, to turn the view. The buttons by the zoom controls turn it too.'

const ORDER: WizardStep[] = STEPS.map((s) => s.id)

const TABS: { id: Tab; label: string }[] = [
  { id: 'answer', label: 'Why' },
  { id: 'rules', label: 'Rules' },
  { id: 'designs', label: 'Design checks' },
  { id: 'settings', label: 'Settings' },
]

const NO_SOLIDS: SolidSlab[] = []

const DEMO = (() => {
  const f = (JSON.parse(demoRaw) as { features: { geometry: { coordinates: Pt[][] } }[] }).features[0]
  return openRing(f.geometry.coordinates[0])
})()

type AnalyzeJob = Job & { kind: 'analyze' }
type CostsJob = Job & { kind: 'costs' }
type SelfIntersection = Extract<Extract<EngineResult, { status: 'invalid' }>['errors'][number], { code: 'self-intersection' }>

/** Panel widths in index.css, so the camera can keep the plot clear of the panel. */
/**
 * QA only: with a build made with VITE_QA=1 and "?anyplot=1" in the address, the open-land check is off, so
 * the checklist's synthetic plots (which sit on buildings) can be placed. In a normal build the condition is
 * the constant false, and the bundler drops it and its text.
 */
const QA_ANY_PLOT = import.meta.env.VITE_QA === '1' && new URLSearchParams(window.location.search).get('anyplot') === '1'

/** "Play the day": 07:00 to 18:00 in this many milliseconds. */
const PLAY_DAY_MS = 12_000

/** Development only: "?crash=1" throws inside the map, to see the error backstop. Absent from a build. */
const DEV_CRASH = import.meta.env.DEV && new URLSearchParams(window.location.search).get('crash') === '1'
function Crash(): never {
  throw new Error('Test crash (?crash=1)')
}

/** No markers until the rule costs are in. */
const NO_MARKERS: RulePrimitive[] = []

/** No open land until it has loaded. */
const EMPTY_LAND: Pt[][] = []
const PANEL_PX = { step: 408, answer: 480, wide: 680 }
/** On mobile, the collapsed bottom sheet keeps a slim bar this tall. */
const COLLAPSED_BAR_PX = 56
const MOBILE_PX = 760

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
  /** A marked point on the map with what the message under the plot says about it. */
  const [mark, setMark] = useState<{ at: Pt; note: MoveNote } | null>(null)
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
  const [step, setStep] = useState<Step>('welcome')
  const [tab, setTab] = useState<Tab>('answer')
  const [wide, setWide] = useState(false)
  const [pickedDesign, setPickedDesign] = useState<string | null>(null)
  // The answer screen's details (why, rules, design checks): closed until asked for.
  const [detailsOpen, setDetailsOpen] = useState(false)
  // The sun's date and hour for the shadows, from the View menu.
  const [sunOpen, setSunOpen] = useState(false)
  // A new or changed plot closes the sun card, so it never sits over a plot the user has not looked at yet.
  const [sunPlot, setSunPlot] = useState<Pt[] | null>(null)
  // The How it works page, over everything.
  const [aboutOpen, setAboutOpen] = useState(false)
  // A shared link in the address is read once everything it needs has loaded; until then it is left alone.
  // A damaged link is told at once, without waiting for the map and the site data a good link needs.
  const [linkCheck] = useState(() => (window.location.hash.startsWith('#/') ? decodeState(window.location.hash) : null))
  const [linkReady, setLinkReady] = useState(() => !linkCheck || !linkCheck.ok)
  const [linkNote, setLinkNote] = useState<string | null>(() => (linkCheck && !linkCheck.ok ? linkCheck.reason : null))
  // "View from floor N": the storey looked out from, or null for the normal view.
  const [floor, setFloor] = useState<number | null>(null)
  // The rule shown on the model (from Rules, or a click on its marker).
  const [focusedRule, setFocusedRule] = useState<RuleId | null>(null)
  // "Hide the controls": only the 3D model stays on screen; Escape or the pill brings everything back.
  const [clean, setClean] = useState(false)
  useEffect(() => {
    if (!clean) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setClean(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clean])
  // A focused line belongs to one set of designs: a regenerated set starts with nothing focused.
  const [focus, setFocus] = useState<{ lineId: string; of: unknown } | null>(null)
  // The sun starts at the real Bangkok time; "Play the day" sweeps it from 07:00 to 18:00.
  const [moment, setMoment] = useState<SunMoment>(() => bangkokNow())
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const from = performance.now()
    let id = 0
    const tick = (t: number) => {
      const hour = DAY_START_H + ((t - from) / PLAY_DAY_MS) * (DAY_END_H - DAY_START_H)
      if (hour >= DAY_END_H) {
        setMoment((m) => ({ ...m, hour: DAY_END_H }))
        setPlaying(false)
        return
      }
      setMoment((m) => ({ ...m, hour: Math.round(hour * 4) / 4 }))
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing])
  const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [siteStatus, setSiteStatus] = useState<SiteStatus>({ state: 'idle' })
  const handle = useRef<MapHandle | null>(null)
  const clients = useRef<{ analyze: EngineClient<AnalyzeJob>; costs: EngineClient<CostsJob> } | null>(null)
  const loader = useRef<ReturnType<typeof createSiteLoader> | null>(null)
  const [bakedSite, setBakedSite] = useState<{ buildings: Building[]; highways: Highway[] } | null>(null)
  const [openLand, setOpenLand] = useState<Pt[][] | null>(null)
  const markTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    clients.current = {
      analyze: createEngineClient<AnalyzeJob>(
        (a) => {
          setAnalysis(a)
          setEngineError(null)
        },
        setEngineError,
      ),
      costs: createEngineClient<CostsJob>(setCosts, setEngineError, 180, setCostsWorking),
    }
    loader.current = createSiteLoader((next) => {
      // The loader's first site is the bundled extract: the one the baked open land matches.
      setBakedSite((was) => was ?? next)
      setSite(next)
    }, setSiteStatus)
    loadOpenLand().then(
      (land) => {
        setOpenLand(land)
        ;(window as { plotwiseBoot?: { progress(p: number): void } }).plotwiseBoot?.progress(0.7)
      },
      (e) => console.error('open land failed to load', e),
    )
    return () => {
      clients.current?.analyze.dispose()
      clients.current?.costs.dispose()
      loader.current?.dispose()
      clearTimeout(markTimer.current)
    }
  }, [])

  const ring = plot.ring
  /**
   * While a reshape drag is in progress only the envelope follows the pointer. The zone, the station, the
   * hidden neighbours and the site load use the outline from the start of the drag, the panel keeps the
   * answer from then, and rule costs and designs wait for the release. Null when not dragging.
   */
  const [drag, setDrag] = useState<{ ring: Pt[] | null; result: ShownResult | null; input: EngineInput | null } | null>(null)
  const slowRing = drag ? drag.ring : ring
  if (slowRing !== sunPlot) {
    setSunPlot(slowRing)
    if (sunOpen) setSunOpen(false)
    // One plot replacing another changes the floors: back to the normal view. (A plot arriving from a link,
    // where there was none, keeps the link's floor.)
    if (floor !== null && sunPlot !== null) setFloor(null)
  }
  const zone = useMemo(() => readZone(slowRing), [slowRing])

  const station = useMemo(() => (slowRing ? nearestStation(slowRing) : null), [slowRing])
  // The plot's own warnings (tiny, thin), from the engine's plot check, so the plot step shows them before
  // any road is marked.
  const plotWarnings = useMemo(() => {
    if (!slowRing) return []
    const parsed = parsePlot(slowRing, [])
    return parsed.ok ? parsed.warnings.filter((w) => w.code === 'tiny-plot' || w.code === 'sliver-plot') : []
  }, [slowRing])
  const stationAuto = station ? station.distanceM <= RULES.P4.params.stationRadiusM : null
  // null only when neither the user nor the data says: the engine then gets false and the road step says so.
  const nearStation = stationOverride ?? stationAuto

  const metrics = useMemo(() => {
    if (!ring || ring.length < 3) return null
    const utm = ring.map(toUtm)
    const edgeLengths = utm.map(([ax, ay], i) => {
      const [bx, by] = utm[(i + 1) % utm.length]
      return Math.hypot(bx - ax, by - ay)
    })
    return { area: areaM2(utm), perimeter: perimeterM(utm), corners: ring.length, edgeLengths }
  }, [ring])

  const roads = useMemo(() => [...plot.roads].sort((a, b) => a[0] - b[0]), [plot.roads])
  const ready = gateOf(ring, zone.blocked, roads, heights)
  const gate: Gate = typeof ready === 'string' ? ready : 'ready'

  const input = useMemo<EngineInput | null>(() => {
    if (typeof ready === 'string' || !ring) return null
    return {
      plot: ring,
      roads: ready.roads,
      zone: zone.zone,
      buildingType,
      enabledRules: [...enabled],
      assumptions: ready.heights,
      nearStation: nearStation ?? false,
    }
    // `ready` is rebuilt every render; its content follows from ring, roads and heights.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const { replacedCount, replaced, nearbyCount } = useSiteContext(site.buildings, slowRing)

  /** Marks a point on the map with a message under the plot, for six seconds. */
  const flag = (at: Pt, note: MoveNote) => {
    setMark({ at, note })
    clearTimeout(markTimer.current)
    markTimer.current = setTimeout(() => setMark(null), 6000)
  }

  const onReject = (candidate: Pt[] | null) => {
    if (!candidate) return
    // The plot is rejected before it reaches the worker, so ask the engine here where the edges cross.
    const res = analyze({ plot: candidate, roads: [], zone: zone.zone, buildingType })
    const hit = res.status === 'invalid' ? res.errors.find((e): e is SelfIntersection => e.code === 'self-intersection') : undefined
    if (hit) flag([hit.at[0], hit.at[1]], 'crossing')
  }

  const onRevert = (at: Pt, putBack: boolean, cause?: 'crossing') => flag(at, cause === 'crossing' ? 'crossed-back' : putBack ? 'reverted' : 'stuck')

  const onPlot = (next: Pt[] | null) => {
    dispatch({ type: 'ring', ring: next })
    // A new outline (from nothing) starts with no design picked; a reshape keeps it.
    if (!ring || !next) setPickedDesign(null)
    if (!next) {
      setIsDemo(false)
      setStationOverride(null)
    }
  }

  // A width only from a source: a lanes estimate is a guess, so that side asks "Road width?" instead.
  const sourcedOnly = (hint: RoadHint | null): RoadHint | null => (hint && !hint.source ? { ...hint, estimateM: null } : hint)
  const toggleRoad = (edge: number) => {
    if (!ring) return
    const hint = plot.roads.has(edge) ? null : sourcedOnly(matchRoad(ring[edge], ring[(edge + 1) % ring.length], site.highways))
    dispatch({ type: 'toggle-road', edge, hint })
  }

  // Road sides read from the map's roads (roadSidesFor): marked on their own once a plot is closed, and
  // offered as chips when unmarked. A width only where a source gives one.
  const sides = useMemo(() => (slowRing && mode !== 'drawing' ? roadSidesFor(slowRing, site.highways) : []), [slowRing, mode, site.highways])
  const markSides = (list: readonly RoadSide[]) => {
    for (const side of list)
      dispatch({
        type: 'toggle-road',
        edge: side.edgeIndex,
        hint: {
          name: side.roadName,
          lanes: null,
          oneway: false,
          offsetM: side.distanceM,
          estimateM: side.widthM,
          source: side.widthM !== null && side.source ? { rowM: side.widthM, ...side.source } : null,
        },
      })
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
  // The PDF report: ready once the explanation's facts and the designs are; the map is captured as shown.
  const reportReady = explainFacts !== null && costs?.designs.state === 'ready'
  const saveReport = async () => {
    if (!explainFacts) return
    await downloadReport({ facts: explainFacts, mapImage: (await handle.current?.snapshot()) ?? null })
  }

  const onDragging = (active: boolean) => {
    if (active === (drag !== null)) return
    setDrag(active ? { ring, result, input } : null)
  }

  const defaults = useMemo(
    () => roads.filter(([, r]) => r.origin === 'estimate' || r.origin === 'sourced').map(([edge, r]) => ({ edge, widthM: r.widthM as number, origin: r.origin as 'estimate' | 'sourced' })),
    [roads],
  )
  // Picking the card already on the map takes it off again, back to the envelope.
  const onSelectDesign = useCallback((id: string) => {
    setPickedDesign((was) => (was === id ? null : id))
    setFocus(null)
  }, [])

  const designsState = input ? costs?.designs ?? null : null
  // Keyed on the worker's answer only: a corner drag changes `input` every frame, the designs far less often.
  const designViews = useMemo(
    // One fixed order (the engine's), so the cards don't move when an input changes.
    () => (designsState?.state === 'ready' ? designsState.designs.map((d) => toDesignView(d, designsState.site)) : []),
    [designsState],
  )
  // The design in the details when none is picked: the first that suits the plot.
  const selected = designViews.find((d) => d.id === pickedDesign) ?? designViews.find((d) => d.fits) ?? designViews[0] ?? null
  const focusedLine = focus && focus.of === designsState ? focus.lineId : null
  const onFocusLine = useCallback(
    (id: string) => setFocus(focusedLine === id ? null : { lineId: id, of: designsState }),
    [focusedLine, designsState],
  )

  // The wizard: a step is open once everything before it is set. If an input is undone (a road unmarked on
  // the map, the plot cleared), the panel falls back to the first step that needs it.
  const open: Record<WizardStep, boolean> = {
    plot: true,
    road: ring !== null && gate !== 'unmodelled-zone' && mode !== 'drawing',
    building: gate === 'ready' || gate === 'bad-height',
    // The answer screen holds the road and building inputs as chips, so it opens once a plot is closed.
    answer: ring !== null && mode !== 'drawing',
  }
  const asked = step === 'welcome' ? null : step
  const current: WizardStep | null = asked && (open[asked] ? asked : [...ORDER.slice(0, ORDER.indexOf(asked))].reverse().find((s) => open[s]) ?? 'plot')
  const at = current ? ORDER.indexOf(current) : -1
  const whyNot =
    current === 'plot'
      ? mode === 'drawing' ? 'Finish the outline first.' : !ring ? 'Pick or draw a plot.' : gate === 'unmodelled-zone' ? 'This zone is not modelled, so there is no answer for this plot.' : null
      : current === 'road'
        ? gate === 'no-road' ? 'Mark at least one road edge.' : gate === 'no-width' ? 'Enter the width of each marked road.' : null
        : current === 'building' && gate === 'bad-height' ? 'Enter both floor heights within the range shown.' : null

  const go = (s: WizardStep) => {
    // Leaving the plot step ends a reshape, so the map returns to the 3D view with full buildings.
    if (s !== 'plot' && mode === 'editing') handle.current?.setMode('roads')
    setStep(s)
    body.current?.scrollTo({ top: 0 })
  }
  // A closed outline (drawn, or reshaped) goes straight to the answer; a new one gets its road sides first.
  const lastMode = useRef(mode)
  useEffect(() => {
    const was = lastMode.current
    lastMode.current = mode
    if (step !== 'plot' || !ring || mode !== 'roads' || (was !== 'drawing' && was !== 'editing')) return
    if (plot.roads.size === 0) markSides(roadSidesFor(ring, site.highways))
    go('answer')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on the mode change only
  }, [mode])
  // The example: the demo plot (a building footprint, so the open-land check is skipped for it), its side
  // with a sourced width (Sukhumvit Road, 31 m) marked, the others offered, and the answer at once.
  const tryExample = () => {
    const loaded = handle.current?.loadPlot(DEMO) ?? false
    setIsDemo(loaded)
    if (loaded) markSides(roadSidesFor(DEMO, site.highways).filter((side) => side.widthM !== null))
    go('answer')
  }

  // Open land: the baked areas while the site is the bundled extract; after a live top-up the engine works
  // them out from the new site itself. One context object per site, so its index is built once.
  const landCtx = useMemo<LandContext>(
    () => ({ buildings: site.buildings, roads: site.highways, ...(openLand && site === bakedSite ? { openLand } : {}) }),
    [site, openLand, bakedSite],
  )
  const onPickAt = (at: Pt) => {
    const ring = openLandAt(at, landCtx)
    if (!ring) return flag(at, 'not-open')
    setIsDemo(false)
    const plotRing = ring.map(([x, y]): Pt => [x, y])
    handle.current?.loadPlot(plotRing)
    markSides(roadSidesFor(plotRing, site.highways))
    go('answer')
  }
  // Why the last outline was refused: across a road, or onto a building. Read by onRefuse for its message.
  const refusedBy = useRef<'road' | 'building'>('building')
  const refuse = useCallback(
    (candidate: Pt[]) => {
      const check = isOnOpenLand(candidate, landCtx)
      if (check.ok) return null
      refusedBy.current = check.reason === 'crosses-road' ? 'road' : 'building'
      return [check.at[0], check.at[1]] as Pt
    },
    [landCtx],
  )

  const newPlot = () => {
    setIsDemo(false)
    setPickedDesign(null)
    setDetailsOpen(false)
    handle.current?.startPicking()
    go('plot')
  }

  // The answer's inputs as one line: building type, each road side with its width, and the road sides on offer.
  const inputsLine = (
    <AnswerInputs
      gate={gate}
      roads={roads}
      offers={sides.filter((side) => !plot.roads.has(side.edgeIndex)).map((side) => ({ edge: side.edgeIndex, name: side.roadName }))}
      buildingType={buildingType}
      onBuildingType={setBuildingType}
      onWidth={(edge, widthM) => dispatch({ type: 'width', edge, widthM })}
      onToggleRoad={toggleRoad}
      plotAreaM2={metrics?.area ?? null}
      onEditOutline={() => handle.current?.setMode('editing')}
    />
  )

  const showTab = (t: Tab) => {
    setTab(t)
    // The tab bar sticks to the top of the panel body, so the new content starts in view.
    const bar = body.current?.querySelector<HTMLElement>('.tabs')
    if (bar && body.current && bar.offsetTop < body.current.scrollTop) body.current.scrollTo({ top: bar.offsetTop })
  }

  const onAnswer = current === 'answer'
  // The floor view's camera: the chosen storey of the envelope, facing the widest road side. Only on the answer.
  const solids = input && analysis ? analysis.solids : NO_SOLIDS
  const floorCount = solids.length
  const shownFloor = useMemo(() => {
    if (floor === null || !onAnswer || !ring) return null
    return floorView(solids, Math.min(floor, floorCount), facingRoad(ring, roads) ?? 0)
  }, [floor, onAnswer, ring, roads, solids, floorCount])

  // The shareable link: the answer's state in the address (no personal data), kept current while the answer
  // shows, and opened again on load.
  const linkState = useMemo<LinkState | null>(
    () =>
      onAnswer && ring
        ? {
            example: isDemo,
            ring,
            roads: roads.map(([edge, r]) => ({ edge, widthM: r.widthM })),
            buildingType,
            design: (pickedDesign as DesignId | null) ?? null,
            view: null,
            floor,
          }
        : null,
    [onAnswer, ring, isDemo, roads, buildingType, pickedDesign, floor],
  )
  useEffect(() => {
    if (!linkReady) return
    const hash = linkState ? encodeState(linkState) : ''
    if (window.location.hash !== hash) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`)
  }, [linkState, linkReady])
  // "Download 3D model": the envelope, the design on the map (if any), the plot and buildings within 150 m.
  // The figure caption: "2,492 m² plot · Zone P.5 · up to 24,918 m² · 71 storeys".
  const figureLine = useMemo(() => {
    if (!metrics || !onAnswer) return null
    const zoneShort = zone.label.replace(/^(\w+) zone /, 'Zone ').replace(/ \(2013 plan\).*$/, '')
    const parts = [`${fmt(metrics.area, 0)} m² plot`, zoneShort]
    if (panelResult?.status === 'ok') parts.push(`up to ${fmt(panelResult.budgets.achievableGfaM2)} m²`, `${panelResult.slabs.length} storeys`)
    return parts.join(' · ')
  }, [metrics, onAnswer, zone.label, panelResult])

  const downloadModel = () => {
    if (!ring) return
    const bytes = modelFile(ring, solids, shown, site.buildings)
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'model/gltf-binary' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `Plotwise-model-${new Date().toISOString().slice(0, 10)}.glb`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const copyLink = async () => {
    if (!linkState) return false
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}${encodeState(linkState)}`)
      return true
    } catch {
      return false
    }
  }

  // Opening a shared link, once the map, the site's roads and the open land are in. Until then the address is
  // left alone (linkReady), so a link is never overwritten before it is read.
  const openLink = () => {
    if (!handle.current || linkReady) return
    setLinkReady(true)
    const decoded = decodeState(window.location.hash)
    if (!decoded.ok) setLinkNote(decoded.reason)
    else {
      const st = decoded.state
      const check = st.example ? null : isOnOpenLand(st.ring, landCtx)
      if (check && !check.ok) setLinkNote("This link's plot is not on open land.")
      else {
        const plotRing = st.example ? DEMO : st.ring
        const loaded = handle.current.loadPlot(plotRing)
        if (!loaded) setLinkNote('This link could not be opened: its plot outline is not valid.')
        else {
          setIsDemo(st.example)
          // Road names from the map; widths exactly as the link has them (none guessed).
          const names = new Map(roadSidesFor(plotRing, site.highways).map((side) => [side.edgeIndex, side.roadName]))
          for (const r of st.roads) {
            dispatch({ type: 'toggle-road', edge: r.edge, hint: { name: names.get(r.edge) ?? null, lanes: null, oneway: false, offsetM: 0, estimateM: null, source: null } })
            dispatch({ type: 'width', edge: r.edge, widthM: r.widthM })
          }
          setBuildingType(st.buildingType)
          setPickedDesign(st.design)
          setFloor(st.floor)
          setStep('answer')
        }
      }
    }
  }
  useEffect(() => {
    if (linkReady || !mapReady || !bakedSite || !openLand || !handle.current) return
    // Loading the link's plot drives the map (an external system); run it after this render.
    queueMicrotask(openLink)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when everything a link needs is in
  }, [linkReady, mapReady, bakedSite, openLand])


  // A design is on the map once its card is picked, or while its checks are open in the details.
  const shown = onAnswer && (pickedDesign !== null || (detailsOpen && tab === 'designs')) ? selected : null
  // Where you are, from the same state as the shareable link: "Plot · Answer · Design: Twin slabs · Floor 20".
  const crumbs = [
    'Plot',
    ...(onAnswer ? ['Answer'] : []),
    ...(onAnswer && shown ? [`Design: ${shown.name}`] : []),
    ...(shownFloor ? [`Floor ${shownFloor.floor}`] : []),
  ]

  const mobile = typeof window !== 'undefined' && window.innerWidth < MOBILE_PX
  const { collapsed, toggle: togglePanel } = usePanelCollapse(step !== 'welcome')
  // Focus follows the panel: to the pill when it collapses, back to the hide button when it opens.
  const pillRef = useRef<HTMLButtonElement>(null)
  const hideRef = useRef<HTMLButtonElement>(null)
  // Whatever hid or showed it (the chevron, the pill or "["), keyboard focus must not stay in the hidden
  // panel or fall to the page: move it to the pill, and back to the hide button on reopening.
  const panelSeen = useRef(collapsed)
  useEffect(() => {
    if (panelSeen.current === collapsed) return
    panelSeen.current = collapsed
    const active = document.activeElement
    const lost = !active || active === document.body || !!document.getElementById('panel')?.contains(active)
    if (lost) requestAnimationFrame(() => (collapsed ? pillRef : hideRef).current?.focus())
  }, [collapsed])
  const panelPx = !current ? 0 : onAnswer ? (wide ? PANEL_PX.wide : PANEL_PX.answer) : PANEL_PX.step
  // Collapsed, the panel leaves only a slim pill (desktop) or bar (mobile), and the map takes the space.
  const inset = mobile
    ? { left: 0, bottom: !current ? 0 : collapsed ? COLLAPSED_BAR_PX : Math.round(window.innerHeight * 0.58) }
    : { left: collapsed ? 0 : panelPx + 16, bottom: 0 }
  // The pill names the step, and on the answer step the headline figure.
  const headline = onAnswer && panelResult && panelResult.status !== 'invalid' ? `${fmt(panelResult.budgets.achievableGfaM2)} m²` : null
  const meta = current ? STEPS[at] : null

  const stepProps = {
    mode,
    mapReady,
    drawCorners,
    metrics,
    ring,
    roads: plot.roads,
    isDemo,
    moveNote: mark?.note ?? null,
    plotWarnings,
    gate,
    buildingType,
    zone,
    heights,
    defaults: result && result.status !== 'invalid' ? result.assumptions : null,
    replacedCount,
    siteStatus,
    buildingCount: nearbyCount,
    onDraw: () => {
      setIsDemo(false)
      handle.current?.startDrawing()
    },
    onDemo: tryExample,
    onPick: () => {
      setIsDemo(false)
      handle.current?.startPicking()
    },
    onClear: () => handle.current?.clear(),
    onMode: (m: 'roads' | 'editing') => handle.current?.setMode(m),
    onToggleRoad: toggleRoad,
    suggestions: [],
    onSuggest: () => {},
    onWidth: (edge: number, widthM: number | null) => dispatch({ type: 'width', edge, widthM }),
    onBuildingType: setBuildingType,
    onHeights: setHeights,
    station,
    stationOverride,
    nearStation,
    onNearStation: setStationOverride,
  }

  return (
    <div className={`app${step === 'welcome' ? ' is-landing' : ''}${clean ? ' is-clean' : ''}`}>
      <ErrorBoundary scope="map">
        <MapView
          mode={mode}
          plot={ring}
          roads={plot.roads}
          buildings={site.buildings}
          replaced={replaced}
          showcase={step === 'welcome'}
          openLand={openLand ?? EMPTY_LAND}
          onPickAt={onPickAt}
          refuse={isDemo || QA_ANY_PLOT ? null : refuse}
          onRefuse={(at) => flag(at, refusedBy.current)}
          onSun={() => setSunOpen((open) => !open)}
          sunOpen={sunOpen}
          floorView={shownFloor}
        clean={clean}
        markers={onAnswer && input && costs ? costs.markers : NO_MARKERS}
        focusedRule={focusedRule}
        onMarkerClick={(id) => {
          setFocusedRule(id)
          setDetailsOpen(true)
          showTab('rules')
          requestAnimationFrame(() => document.querySelector(`[data-rule="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
        }}
        onClean={() => setClean(true)}
          solids={input && analysis ? analysis.solids : NO_SOLIDS}
          crossing={mark?.at ?? null}
          crossingLabel={mark?.note === 'building' ? 'On a building' : mark?.note === 'road' ? 'Crosses a road' : mark?.note === 'not-open' ? 'Not open land' : 'Edges cross here'}
          design={shown}
          focusedLineId={focusedLine}
          sun={moment}
          station={stationOverride === null ? station : null}
          inset={inset}
          onPlot={onPlot}
          onMode={setMode}
          onReject={onReject}
          onRevert={onRevert}
          onDragging={onDragging}
          onEdgeClick={toggleRoad}
          onReady={() => {
          setMapReady(true)
          // The page's own loader (index.html) fades out once the map is ready.
          ;(window as { plotwiseBoot?: { done(): void } }).plotwiseBoot?.done()
        }}
          onDrawCorners={setDrawCorners}
          handleRef={handle}
        />
        {DEV_CRASH && <Crash />}
      </ErrorBoundary>
      {step !== 'welcome' && (
        <div className="place-search-at" style={mobile ? undefined : { left: collapsed ? 260 : inset.left + 16 }}>
          <PlaceSearchBox onPlace={(place) => handle.current?.flyTo(place.at)} />
        </div>
      )}
      {onAnswer && mode === 'editing' && (
        <button type="button" className="map-done" onClick={() => handle.current?.setMode('roads')}>
          Done editing the outline
        </button>
      )}
      {onAnswer && !mobile && !shownFloor && (
        <button type="button" className="map-new-plot" onClick={newPlot} style={{ left: inset.left + 16 }}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
          New plot
        </button>
      )}
      {aboutOpen && (
        <div className="about-page" role="dialog" aria-modal="true" aria-label="How it works" onKeyDown={(e) => e.key === 'Escape' && setAboutOpen(false)}>
          <div className="about-bar">
            <Logo size={22} />
            <button type="button" className="ghost" autoFocus onClick={() => setAboutOpen(false)}>
              Back to the map
            </button>
          </div>
          <div className="about-scroll">
            <HowItWorks />
          </div>
        </div>
      )}
      {shownFloor && (
        <div className="floor-card" role="group" aria-label="View from a floor">
          <p className="floor-caption">Looking out from floor {shownFloor.floor} ({fmt(shownFloor.floorM, 0)} m)</p>
          <span className="floor-steps">
            <button type="button" className="stepper-btn" aria-label="One floor down" disabled={shownFloor.floor <= 1} onClick={() => setFloor(shownFloor.floor - 1)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 8h9" /></svg>
            </button>
            <button type="button" className="stepper-btn" aria-label="One floor up" disabled={shownFloor.floor >= floorCount} onClick={() => setFloor(shownFloor.floor + 1)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3.5 8h9M8 3.5v9" /></svg>
            </button>
          </span>
          <button type="button" className="primary" autoFocus onClick={() => setFloor(null)}>Exit</button>
        </div>
      )}
      {step !== 'welcome' && (
        // A figure caption on the drawing, in the summary style, and an honest note on what this is.
        <div className="map-caption" style={mobile ? undefined : { left: inset.left + 16 }}>
          {figureLine && <p className="fig-line"><span className="fig-no">Fig. 1</span> {figureLine}</p>}
          <p className="fig-note">Indicative study from the 2013 plan and city bylaws. Not a permit review.</p>
        </div>
      )}
      {clean && (
        <button type="button" className="clean-exit" autoFocus onClick={() => setClean(false)}>
          Show the controls
        </button>
      )}
      {QA_ANY_PLOT && <span className="qa-badge">QA: open-land check off</span>}
      {sunOpen && step !== 'welcome' && (
        <div className="sun-pop" role="dialog" aria-label="Sun and shadows" onKeyDown={(e) => e.key === 'Escape' && setSunOpen(false)}>
          <SunControl
            moment={moment}
            onChange={(m) => {
              setPlaying(false)
              setMoment(m)
            }}
            onNow={() => {
              setPlaying(false)
              setMoment(bangkokNow())
            }}
            onPlay={reducedMotion ? undefined : () => setPlaying(!playing)}
            playing={playing}
          />
          <button type="button" className="ghost icon-button sun-close" aria-label="Close sun and shadows" autoFocus onClick={() => setSunOpen(false)}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
          </button>
        </div>
      )}
      {step === 'welcome' ? (
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-top">
            <Logo />
            <span className="hero-top-actions">
              <button type="button" className="link-button" onClick={() => setAboutOpen(true)}>How it works</button>
              <GlossaryButton />
            </span>
          </div>
          <div className="hero-body">
            {linkNote && <p className="alert hero-note" role="alert">{linkNote}</p>}
            <h1 id="hero-title">See what you can build on any Bangkok plot in 30 seconds.</h1>
            <p className="hero-sub">The 2013 city plan and the building law, applied to your plot in 3D.</p>
            <div className="hero-actions">
              <button
                type="button"
                className="primary xl"
                disabled={!mapReady}
                onClick={() => {
                  setIsDemo(false)
                  handle.current?.startPicking()
                  go('plot')
                }}
              >
                Pick a plot
              </button>
              <button
                type="button"
                className="link-button"
                disabled={!mapReady}
                onClick={tryExample}
              >
                Try an example
              </button>
            </div>
            {!mapReady && <p className="loading-note" role="status">Loading the city…</p>}
          </div>
        </section>
      ) : (
        current && meta && (
          <>
          {collapsed && (
            <button type="button" ref={pillRef} className="panel-pill" onClick={togglePanel} aria-expanded={false} aria-controls="panel" title="Show the panel">
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 5l5 5-5 5" /></svg>
              <span className="n">{at + 1}</span>
              <span>{STEPS[at].label}{headline && ` · ${headline}`}</span>
            </button>
          )}
          <aside id="panel" className={`panel${onAnswer ? ' is-answer' : ''}${onAnswer && wide ? ' is-wide' : ''}${collapsed ? ' is-collapsed' : ''}`} aria-label="Plotwise" inert={collapsed}>
            <header className="panel-head">
              <div className="brand">
                <Logo as="p" size={22} />
                <div className="brand-actions">
                  {onAnswer && (
                    <button type="button" className="new-plot" onClick={newPlot}>
                      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
                      New plot
                    </button>
                  )}
                  <GlossaryButton />
                  <Popover
                    buttonRef={hideRef}
                    className="ghost icon-button"
                    align="end"
                    ariaLabel="Panel options"
                    title="Panel options"
                    label={<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="currentColor"><circle cx="5" cy="10" r="1.4" /><circle cx="10" cy="10" r="1.4" /><circle cx="15" cy="10" r="1.4" /></svg>}
                  >
                    {(close) => (
                      <span className="menu-list">
                        <button type="button" onClick={() => { close(); togglePanel() }} aria-controls="panel">
                          Hide the panel <kbd>[</kbd>
                        </button>
                        <button type="button" onClick={() => { close(); setAboutOpen(true) }}>
                          How it works
                        </button>
                        {onAnswer && !mobile && (
                          <button type="button" aria-pressed={wide} onClick={() => { setWide(!wide); close() }}>
                            {wide ? 'Make the panel narrower' : 'Make the panel wider'}
                          </button>
                        )}
                      </span>
                    )}
                  </Popover>
                </div>
              </div>
              {crumbs.length > 1 && (
                <nav className="crumbs" aria-label="Where you are">
                  {crumbs.map((c, i) => (
                    <span key={c} aria-current={i === crumbs.length - 1 ? 'location' : undefined}>
                      {c}
                    </span>
                  ))}
                </nav>
              )}
            </header>
            <div className="panel-body" ref={body}>
              {onAnswer ? (
                <>
                  {mark && <p className="alert answer-note" role="alert">{MOVE_TEXT[mark.note]}</p>}
                  {panelResult?.status !== 'ok' && gate !== 'unmodelled-zone' && (
                    // No number yet (a width or a road side to set, or still measuring): the inputs, with a light
                    // placeholder of the number and the cards to come.
                    <section className="headline is-waiting" aria-busy={gate === 'ready'}>
                      <p className="answer-kicker">You can build</p>
                      <span className="skeleton skeleton-figure" aria-hidden="true" />
                      {inputsLine}
                      {gate !== 'ready' && <span className="skeleton skeleton-cards" aria-hidden="true"><i /><i /></span>}
                    </section>
                  )}
                  <Summary onDownloadModel={downloadModel} onCopyLink={copyLink} onFloorView={setFloor} inputs={inputsLine} onReport={reportReady ? saveReport : null} result={panelResult} costs={input ? costs : null} zoneLabel={zone.label} design={selected} detailsOpen={detailsOpen} detailsId="answer-details" onDetails={() => {
                      setDetailsOpen(!detailsOpen)
                      // Opening: the details come in under the number, with focus on their current tab.
                      if (!detailsOpen) requestAnimationFrame(() => {
                        const t = document.getElementById(`tab-${tab}`)
                        t?.focus()
                        t?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
                      })
                    }} />
                  {/* No figure to headline (measuring, rejected, no buildable area): the outcome says why, in the open. */}
                  {gate === 'unmodelled-zone' && <p className="alert answer-blocked">{zone.blocked}</p>}
                  {gate === 'ready' && panelResult?.status !== 'ok' && (
                    <Results part="answer" result={panelResult} updating={drag !== null} error={input ? engineError : null} defaults={defaults} costs={input ? costs : null} enabled={enabled} onToggleRule={toggleRule} />
                  )}
                  <div id="answer-details" className="details" hidden={!detailsOpen}>
                    <div
                      className="tabs"
                      role="tablist"
                      aria-label="Details"
                      onKeyDown={(e) => {
                        // Arrow keys move between the tabs, as a tab list should.
                        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
                        const i = TABS.findIndex((t) => t.id === tab)
                        const t = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].id
                        e.preventDefault()
                        e.currentTarget.querySelector<HTMLElement>(`#tab-${t}`)?.focus()
                        showTab(t)
                      }}
                    >
                      {TABS.map((t) => (
                        <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls="tabpanel" tabIndex={tab === t.id ? 0 : -1} aria-selected={tab === t.id} onClick={() => showTab(t.id)}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
                      {/* Kept mounted on the other tabs, so the explanation keeps its AI switch and answer. */}
                      <div hidden={tab !== 'answer'}>
                        <Reasons result={panelResult} costs={input ? costs : null} />
                        <ExplainPanel facts={explainFacts} showDesigns headless />
                        {panelResult?.status === 'ok' && (
                          <Results part="answer" result={panelResult} updating={drag !== null} error={input ? engineError : null} defaults={defaults} costs={input ? costs : null} enabled={enabled} onToggleRule={toggleRule} />
                        )}
                        <p className="aside map-hint">{TURN_HINT}</p>
                      </div>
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
                      ) : tab === 'settings' ? (
                        <>
                          <RoadStep {...stepProps} />
                          <BuildingStep {...stepProps} />
                        </>
                      ) : tab === 'rules' ? (
                        <Results onShowRule={(id) => setFocusedRule(focusedRule === id ? null : id)} shownRule={focusedRule} part="rules" result={panelResult} updating={drag !== null} error={input ? engineError : null} defaults={defaults} costs={input ? costs : null} enabled={enabled} onToggleRule={toggleRule} />
                      ) : null}
                    </div>
                  </div>
                  {panelResult?.status === 'ok' && designViews.length > 0 && (
                    <section className="answer-designs">
                      <DesignCards compact designs={designViews} selectedId={pickedDesign} onSelect={onSelectDesign} />
                    </section>
                  )}
                </>
              ) : (
                <div key={current} className="step-enter">
                  <div className="step-intro">
                    <h2>{meta.title}</h2>
                    <p>{current === 'plot' && mode === 'picking' ? 'Click an open area on the map to make it your plot.' : meta.intro}</p>
                  </div>
                  {current === 'plot' ? <PlotStep {...stepProps} /> : current === 'road' ? <RoadStep {...stepProps} /> : <BuildingStep {...stepProps} />}
                </div>
              )}
            </div>
            {!onAnswer && <footer className="panel-foot">
              {onAnswer ? null : (
                <>
                  {whyNot && <span className="why-not" role="status">{whyNot}</span>}
                  <button type="button" className="primary next" disabled={!open.answer} onClick={() => go('answer')}>
                    See the answer
                  </button>
                </>
              )}
            </footer>}
          </aside>
          </>
        )
      )}
    </div>
  )
}
