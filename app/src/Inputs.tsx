import { useState } from 'react'
import { DEFAULT_ASSUMPTIONS, RULES, type Assumptions, type BuildingType } from '@engine'
import type { DrawMode } from './MapView'
import type { RoadMark } from './plotModel'
import { CONTEXT_RADIUS_M, type SiteStatus } from './sites'
import type { ZoneReading } from './zone'
import type { Gate, HeightsDraft, MoveNote } from './App'
import { toUtm, type Pt } from './geo'
import { edgeName } from './theme'
import { fmt } from './format'
import { NumberField } from './NumberField'
import { Term } from './Glossary'
import { STATIONS_DATE, stationLabel, type StationMatch } from './stations'

type Props = {
  mode: DrawMode
  mapReady: boolean
  drawCorners: number | null
  metrics: { area: number; perimeter: number; corners: number } | null
  ring: Pt[] | null
  roads: ReadonlyMap<number, RoadMark>
  isDemo: boolean
  moveNote: MoveNote | null
  gate: Gate
  buildingType: BuildingType
  zone: ZoneReading
  heights: HeightsDraft | null
  defaults: Assumptions | null
  hiddenCount: number
  siteStatus: SiteStatus
  /** Mapped buildings near the plot; null before a plot is drawn. */
  buildingCount: number | null
  onDraw(): void
  onDemo(): void
  onClear(): void
  onMode(mode: 'roads' | 'editing'): void
  onToggleRoad(edge: number): void
  onWidth(edge: number, widthM: number | null): void
  onBuildingType(t: BuildingType): void
  onHeights(h: HeightsDraft): void
  station: StationMatch | null
  stationOverride: boolean | null
  nearStation: boolean | null
  /** null hands the answer back to the station data. */
  onNearStation(near: boolean | null): void
}

const TYPES: { id: BuildingType; label: string }[] = [
  { id: 'condo', label: 'Condominium' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'office', label: 'Office' },
]

const PLOT_HINT: Record<DrawMode, string> = {
  idle: 'Draw the plot on the map, or load the demo plot near Asok.',
  drawing: 'Click each corner. Close the outline on the first corner, double-click the last one, or press Enter.',
  roads: 'Click the edges that face a public road. Click again to unmark.',
  editing: 'Drag a corner to reshape. Drag a midpoint to add a corner; right-click a corner to delete it.',
}


function edgeLength(ring: Pt[], i: number) {
  const [ax, ay] = toUtm(ring[i])
  const [bx, by] = toUtm(ring[(i + 1) % ring.length])
  return Math.hypot(bx - ax, by - ay)
}

const MOVE_TEXT: Record<MoveNote, string> = {
  crossing: 'Edges may not cross. That move was rejected; the crossing is marked on the map.',
  reverted: 'That move left a corner on another edge, so the plot was put back as it was before the drag. The corner is marked on the map.',
  stuck: 'That move left a corner on another edge, and the plot could not be put back. Drag the marked corner away from the edge, or redraw the plot.',
}

export function Inputs(p: Props) {
  // Once a road is marked, only road edges are listed; the rest are a click away (or on the map).
  const [showAllEdges, setShowAllEdges] = useState(false)
  const collapsed = !showAllEdges && p.roads.size > 0
  const base = p.defaults ?? DEFAULT_ASSUMPTIONS
  const heights = p.heights ?? { groundFloorHeightM: base.groundFloorHeightM, typicalFloorHeightM: base.typicalFloorHeightM }
  const hasPlot = p.ring !== null

  return (
    <div className="inputs">
      <section className="step">
        <h2><span className="step-no">1</span>Plot</h2>
        <div className="actions">
          <button className="primary" onClick={p.onDraw} disabled={!p.mapReady}>{hasPlot || p.mode === 'drawing' ? 'Redraw' : 'Draw plot'}</button>
          <button onClick={p.onDemo} disabled={!p.mapReady}>Load demo plot</button>
          {!p.mapReady && <span className="loading-note" role="status">Loading the map…</span>}
          {hasPlot && (
            <button onClick={() => p.onMode(p.mode === 'editing' ? 'roads' : 'editing')}>
              {p.mode === 'editing' ? 'Done reshaping' : 'Reshape'}
            </button>
          )}
          {(hasPlot || p.mode === 'drawing') && <button className="quiet" onClick={p.onClear}>Clear</button>}
        </div>
        {/* In an unmodelled zone no road is needed, so the road-marking hint would contradict "Not needed" below. */}
        {!(p.mode === 'roads' && p.gate === 'unmodelled-zone') && (
          <p className="hint">
            {PLOT_HINT[p.mode]}
            {p.mode === 'drawing' && p.drawCorners !== null && <strong className="corner-count"> {p.drawCorners} {p.drawCorners === 1 ? 'corner' : 'corners'} placed.</strong>}
          </p>
        )}
        {p.moveNote && <p className="alert">{MOVE_TEXT[p.moveNote]}</p>}
        {p.isDemo && hasPlot && (
          <p className="aside">
            Illustrative plot (OSM footprint), not a surveyed lot. Edge I faces Sukhumvit Road and edge K faces Soi Sukhumvit 17, both behind service lanes: which edge is the legal frontage depends on land lines we don't have.
          </p>
        )}
        <dl className="figures">
          <div><dt>Area</dt><dd className="lead">{p.metrics ? fmt(p.metrics.area, 1) : '–'}<small> m²</small></dd></div>
          <div><dt>Perimeter</dt><dd>{p.metrics ? fmt(p.metrics.perimeter, 1) : '–'}<small> m</small></dd></div>
          <div><dt>Corners</dt><dd>{p.metrics ? p.metrics.corners : '–'}</dd></div>
        </dl>
      </section>

      <section className="step">
        <h2><span className="step-no">2</span>Road edges</h2>
        {!p.ring ? (
          <p className="hint">Draw a plot first.</p>
        ) : p.gate === 'unmodelled-zone' ? (
          <p className="hint">Not needed: this tool does not model the zone this plot is in (see the note at the top).</p>
        ) : (
          <>
            {p.gate === 'no-road' && (
              <p className="prompt">Which edges face a public road? Click them on the map or tick them below. Nothing is computed until one is marked; the tool never guesses a road.</p>
            )}
            {p.gate === 'no-width' && <p className="prompt">Enter the right-of-way width of each marked road.</p>}
            <ul className="edges">
              {p.ring.map((_, i) => {
                const road = p.roads.get(i)
                if (collapsed && !road) return null
                return (
                  <li key={i} className={road ? 'is-road' : undefined}>
                    <label className="edge-pick">
                      <input type="checkbox" checked={Boolean(road)} onChange={() => p.onToggleRoad(i)} />
                      <span className="edge-name">{edgeName(i)}</span>
                      <span className="edge-len">{fmt(edgeLength(p.ring!, i), 1)} m</span>
                    </label>
                    {road && (
                      <div className="road">
                        <label className="road-width">
                          <span>Road width (<Term term="right of way">right of way</Term>)</span>
                          <NumberField
                            value={road.widthM}
                            min={1}
                            max={200}
                            step={0.5}
                            placeholder="enter"
                            label={`Road width for edge ${edgeName(i)} in metres`}
                            onCommit={(v) => p.onWidth(i, v)}
                          />
                        </label>
                        <RoadNote mark={road} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {p.roads.size > 0 && (
              <button type="button" className="link edges-more" onClick={() => setShowAllEdges(!showAllEdges)}>
                {collapsed ? `Show all ${p.ring.length} edges` : 'Show only the road edges'}
              </button>
            )}
            <StationToggle near={p.nearStation} station={p.station} overridden={p.stationOverride !== null} onChange={p.onNearStation} />
          </>
        )}
      </section>

      <section className="step">
        <h2><span className="step-no">3</span>Building type</h2>
        <div className="segmented" role="radiogroup" aria-label="Building type">
          {TYPES.map((t) => (
            <button key={t.id} role="radio" aria-checked={p.buildingType === t.id} className={p.buildingType === t.id ? 'on' : undefined} onClick={() => p.onBuildingType(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Zone</h2>
        {!p.ring ? (
          <p className="hint">Read from the 2013 zone map once the plot is drawn.</p>
        ) : (
          <p className="zone-label">
            {p.zone.sourceUrl ? <a href={p.zone.sourceUrl} target="_blank" rel="noreferrer">{p.zone.label}</a> : p.zone.label}
          </p>
        )}
        {p.zone.blocked && <p className="banner">{p.zone.blocked}</p>}
        {p.zone.warning && <p className="alert">{p.zone.warning}</p>}
      </section>

      <section>
        <h2>Assumptions</h2>
        <p className="aside">Modelling choices, not regulation values. Edit the floor heights to test a different section.</p>
        <div className="assumptions">
          <label>
            <span>Ground floor, floor to floor</span>
            <NumberField value={heights.groundFloorHeightM} min={2.5} max={8} step={0.1} label="Ground floor, floor to floor, metres" onCommit={(v) => p.onHeights({ ...heights, groundFloorHeightM: v })} />
          </label>
          <label>
            <span>Typical floor, floor to floor</span>
            <NumberField value={heights.typicalFloorHeightM} min={2.5} max={6} step={0.1} label="Typical floor, floor to floor, metres" onCommit={(v) => p.onHeights({ ...heights, typicalFloorHeightM: v })} />
          </label>
        </div>
        {p.defaults && (
          <p className="aside">
            A floor counts as usable when it holds {fmt(p.defaults.minUsableAreaM2)} m² and a {fmt(p.defaults.minUsableWidthM)} m wide strip. The envelope stops at {p.defaults.maxStoreys} storeys if no rule ends it first.
          </p>
        )}
        <p className="aside">
          {p.buildingCount === null
            ? 'Context: OpenStreetMap buildings around Asok'
            : p.buildingCount === 0
              ? `No mapped buildings within ${CONTEXT_RADIUS_M} m of this plot`
              : `Context: ${fmt(p.buildingCount)} OpenStreetMap buildings within ${CONTEXT_RADIUS_M} m of the plot`}
          {p.siteStatus.state === 'loading' ? ', loading more…' : p.siteStatus.state === 'error' ? `; live update failed (${p.siteStatus.message})` : ''}.
          {p.hiddenCount > 0 && ` Existing buildings on the plot are hidden (${p.hiddenCount}).`}
        </p>
      </section>
    </div>
  )
}

const STATION_RADIUS_M = RULES.P4.params.stationRadiusM

/** P4 and P7 accept station proximity instead of a wide road. Not set is shown as not set, never as a silent "no". */
function StationToggle({ near, station, overridden, onChange }: { near: boolean | null; station: StationMatch | null; overridden: boolean; onChange(near: boolean | null): void }) {
  const measured = station && `${fmt(station.distanceM)} m to ${stationLabel(station)} (OSM, ${STATIONS_DATE})${station.approximate ? ', approximate: the MRT platform is not mapped' : ''}`
  return (
    <div className="station">
      <label className="edge-pick">
        <input type="checkbox" checked={near === true} onChange={(e) => onChange(e.currentTarget.checked)} />
        <span>Within {fmt(STATION_RADIUS_M)} m of a BTS/MRT station platform, measured from the platform boundary (plan gazette ข้อ ๓๗)</span>
      </label>
      <p className={near === null ? 'prompt' : 'aside'}>
        {near === null
          ? 'Not set: no mapped station near this plot. Check manually. Until you set it, the rules that accept a nearby station (P4, P7) treat the plot as not near one.'
          : !overridden && measured
            ? `Auto: ${measured}. Untick or tick to change it.`
            : `Set by you: ${near ? 'within' : 'not within'} the station distance.${measured ? ` The data says ${measured}.` : ''}`}
        {overridden && station && (
          <>
            {' '}
            <button type="button" className="link" onClick={() => onChange(null)}>Use the measured value</button>
          </>
        )}
      </p>
    </div>
  )
}

function RoadNote({ mark }: { mark: RoadMark }) {
  const h = mark.hint
  if (!h) return mark.origin === 'typed' ? null : <p className="aside">No mapped road runs alongside this edge. Enter its width.</p>
  const road = `${h.name ?? 'An unnamed road'}, ${fmt(h.offsetM)} m from the edge`
  if (mark.origin === 'sourced' && h.source) {
    return (
      <p className="aside">
        Default for {h.name}: {fmt(h.source.rowM)} m right of way, <a href={h.source.url} target="_blank" rel="noreferrer">{h.source.citation}</a>, editable. Edit it if your survey differs.
      </p>
    )
  }
  if (mark.origin === 'estimate') {
    return <p className="aside">Estimate: {road}, has {h.lanes} lanes in OpenStreetMap. Replace it with the surveyed width if you have it.</p>
  }
  if (mark.origin === 'typed') return <p className="aside">Nearest mapped road alongside: {road}.</p>
  if (h.lanes && h.oneway) {
    return <p className="aside">Nearest mapped road alongside: {road}. It is a one-way carriageway of {h.lanes} lanes, often half of a divided road, so its full width is not mapped. Enter it.</p>
  }
  return <p className="aside">Nearest mapped road alongside: {road}, with no lane count. Enter its width.</p>
}
