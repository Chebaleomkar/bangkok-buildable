import { fmtArea, fmtBahtRange, fmtFarAllowed, fmtInt, fmtRatio, POOR_FIT, prose, withoutPoorFit } from './format'
import type { DesignView } from './types'

type Props = {
  designs: readonly DesignView[]
  selectedId: string | null
  onSelect: (id: string) => void
}

const orNone = (v: number | null, fmt: (n: number) => string) => (v === null ? <span className="dui-pending">No sourced figure</span> : fmt(v))

const ELEV_W = 132
const ELEV_H = 84

/** Street elevation from the road. Every option shares one scale so heights compare honestly. */
function Elevation({ design, scale }: { design: DesignView; scale: number }) {
  const { frontageM, bars } = design.elevation
  const left = (ELEV_W - frontageM * scale) / 2
  const ground = ELEV_H - 6
  return (
    <svg className="dui-elev" viewBox={`0 0 ${ELEV_W} ${ELEV_H}`} role="img" aria-label={`Street elevation of ${design.name}`}>
      <line x1={0} x2={ELEV_W} y1={ground} y2={ground} className="dui-elev-ground" />
      <line x1={left} x2={left} y1={ground} y2={ground + 4} className="dui-elev-tick" />
      <line x1={left + frontageM * scale} x2={left + frontageM * scale} y1={ground} y2={ground + 4} className="dui-elev-tick" />
      {bars.map((b, i) => (
        <rect key={i} x={left + b.x0 * scale} y={ground - b.z1 * scale} width={(b.x1 - b.x0) * scale} height={(b.z1 - b.z0) * scale} className="dui-elev-bar" />
      ))}
    </svg>
  )
}

/** Parts the checker does not measure (the engine's notChecked flag): a pass never covers them. Other INFO lines,
 * such as the high-rise threshold, are classifications, not gaps. */
const unmeasuredOf = (d: DesignView) => d.lines.filter((l) => l.notChecked).map((l) => l.label)

const whatIfOf = (d: DesignView) => d.notes.find((n) => n.startsWith('You switched off'))

/** One card per option, stacked, so all options fit the side panel without scrolling sideways. */
export function DesignCards({ designs, selectedId, onSelect }: Props) {
  const tallest = Math.max(1, ...designs.map((d) => d.elevation.heightM))
  const widest = Math.max(1, ...designs.map((d) => d.elevation.frontageM))
  const scale = Math.min((ELEV_H - 12) / tallest, (ELEV_W - 8) / widest)
  const figures: { label: string; cell: (d: DesignView) => React.ReactNode }[] = [
    { label: 'Gross floor area', cell: (d) => fmtArea(d.area.gfaM2) },
    { label: 'FAR used / allowed', cell: (d) => <>{fmtRatio(d.area.farUsed)}<span className="dui-of"> / {fmtFarAllowed(d.area.farAllowed)}</span></> },
    { label: 'Height', cell: (d) => `${d.area.heightM.toFixed(1)} m, ${d.area.floors} floors` },
    { label: 'Saleable area', cell: (d) => orNone(d.area.saleableM2, fmtArea) },
    { label: 'Yield (units)', cell: (d) => orNone(d.area.yield.value, fmtInt) },
    { label: 'Parking spaces', cell: (d) => fmtInt(d.area.parking.spaces) },
    { label: 'Construction cost (estimate)', cell: (d) => (d.area.costThb.low === null || d.area.costThb.high === null ? <span className="dui-pending">No sourced figure</span> : fmtBahtRange(d.area.costThb.low, d.area.costThb.high)) },
  ]
  // Unmeasured parts every placed option shares are said once, below the cards.
  const lists = designs.map(unmeasuredOf)
  const placedLists = lists.filter((_, i) => designs[i].volumes.length > 0)
  const shared = placedLists[0]?.filter((l) => placedLists.every((x) => x.includes(l))) ?? []
  return (
    <div className="dui">
      <p className="dui-caption">{designs.length} options, elevations on one scale. Pick one to see it on the map.</p>
      <ul className="dui-cards">
        {designs.map((d, i) => {
          const selected = d.id === selectedId
          const failing = d.testedCount - d.passCount
          const placed = d.volumes.length > 0
          const own = lists[i].filter((l) => !shared.includes(l))
          const cls = ['dui-card', selected ? 'is-selected' : '', d.fits ? '' : 'is-poor-fit'].filter(Boolean).join(' ')
          return (
            <li key={d.id} className={cls}>
              <button type="button" className="dui-option-btn" onClick={() => onSelect(d.id)} aria-pressed={selected} title={d.summary}>
                <Elevation design={d} scale={scale} />
                <span className="dui-card-body">
                  <span className="dui-option-name">{d.name}</span>
                  <span className={d.pass || !placed ? 'dui-passcount' : 'dui-passcount has-fail'}>
                    {!placed
                      ? 'Not placed on this plot'
                      : `${d.pass ? `Passes the ${d.testedCount} checks we measure` : `Fails ${failing} of the ${d.testedCount} checks we measure`}${lists[i].length ? `; ${lists[i].length} not measured` : ''}`}
                  </span>
                  {/* The engine's what-if note: the user switched off a floor-area cap, so the Fail is expected. */}
                  {whatIfOf(d) && <span className="dui-whatif">{prose(whatIfOf(d)!)}</span>}
                  {!d.fits && d.notes[0] && <span className="dui-poorfit">{placed ? `${POOR_FIT}: ${prose(withoutPoorFit(d.notes[0]))}` : prose(d.notes[0])}</span>}
                  {placed && (
                    <span className="dui-figs">
                      {figures.map((f) => (
                        <span key={f.label} className="dui-fig">
                          <span className="dui-fig-label">{f.label}</span>
                          <span className="dui-fig-value">{f.cell(d)}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </button>
              {placed && own.length > 0 && (
                <details className="dui-unmeasured">
                  <summary>Not measured for this option ({own.length})</summary>
                  <ul>{own.map((l) => <li key={l}>{l}</li>)}</ul>
                </details>
              )}
            </li>
          )
        })}
      </ul>
      {shared.length > 0 && (
        <details className="dui-unmeasured dui-footnote">
          <summary>{shared.length} parts are not measured for any option</summary>
          <ul>{shared.map((l) => <li key={l}>{l}</li>)}</ul>
        </details>
      )}
      <p className="dui-footnote">Saleable area, yield, parking and cost rest on market assumptions. See the area statement.</p>
    </div>
  )
}
