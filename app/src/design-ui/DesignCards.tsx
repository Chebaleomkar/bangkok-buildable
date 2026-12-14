import { fmtArea, fmtBahtRange, fmtFarAllowed, fmtInt, fmtRatio, prose } from './format'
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

export function DesignCards({ designs, selectedId, onSelect }: Props) {
  const tallest = Math.max(1, ...designs.map((d) => d.elevation.heightM))
  const widest = Math.max(1, ...designs.map((d) => d.elevation.frontageM))
  const scale = Math.min((ELEV_H - 12) / tallest, (ELEV_W - 8) / widest)
  const rows: { label: string; cell: (d: DesignView) => React.ReactNode }[] = [
    { label: 'Gross floor area', cell: (d) => fmtArea(d.area.gfaM2) },
    { label: 'FAR used / allowed', cell: (d) => <>{fmtRatio(d.area.farUsed)}<span className="dui-of"> / {fmtFarAllowed(d.area.farAllowed)}</span></> },
    { label: 'Height', cell: (d) => `${d.area.heightM.toFixed(1)} m, ${d.area.floors} fl` },
    { label: 'Saleable area', cell: (d) => orNone(d.area.saleableM2, fmtArea) },
    { label: 'Yield', cell: (d) => orNone(d.area.yield.value, fmtInt) },
    { label: 'Parking spaces', cell: (d) => fmtInt(d.area.parking.spaces) },
    { label: 'First cost', cell: (d) => (d.area.costThb.low === null || d.area.costThb.high === null ? <span className="dui-pending">No sourced figure</span> : fmtBahtRange(d.area.costThb.low, d.area.costThb.high)) },
  ]
  return (
    <div className="dui dui-sheet-wrap">
      <table className="dui-sheet">
        <thead>
          <tr>
            <th scope="col" className="dui-sheet-corner">
              <span className="dui-caption">{designs.length} options on one scale</span>
            </th>
            {designs.map((d) => {
              const selected = d.id === selectedId
              const failing = d.testedCount - d.passCount
              // Parts the checker did not measure (an INFO or NOT_CHECKED line with no measured value): a pass never
              // covers them. INFO lines with a value, such as the high-rise threshold, are classifications, not gaps.
              const unmeasured = d.lines.filter((l) => l.result !== 'PASS' && l.result !== 'FAIL' && l.result !== 'N/A' && l.measured === null)
              const cls = ['dui-option', selected ? 'is-selected' : '', d.fits ? '' : 'is-poor-fit'].filter(Boolean).join(' ')
              return (
                <th key={d.id} scope="col" className={cls}>
                  <button type="button" className="dui-option-btn" onClick={() => onSelect(d.id)} aria-pressed={selected} title={d.summary}>
                    <Elevation design={d} scale={scale} />
                    <span className="dui-option-name">{d.name}</span>
                    <span className={d.pass ? 'dui-passcount' : 'dui-passcount has-fail'}>
                      {d.volumes.length === 0 ? 'Not placed on this plot' : d.pass ? (d.fits ? 'Passes every measured check' : 'Passes its measured checks') : `Fails ${failing} of ${d.testedCount} measured checks`}
                    </span>
                    {unmeasured.length > 0 && (
                      <span className="dui-unmeasured" title={unmeasured.map((l) => `${l.label} (${l.ruleId})`).join('\n')}>
                        Not measured: {unmeasured.map((l) => l.label).join('; ')}
                      </span>
                    )}
                    {!d.fits && (
                      <span className="dui-poorfit">
                        Doesn't fit this plot well{d.notes[0] ? `: ${prose(d.notes[0])}` : ''}
                      </span>
                    )}
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {designs.map((d) => (
                // A design with no volumes has nothing to measure: a dash, not zeros.
                <td key={d.id} className={d.id === selectedId ? 'is-selected' : undefined}>{d.volumes.length === 0 ? <span className="dui-pending">—</span> : r.cell(d)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="dui-footnote">Saleable, yield, parking and cost rest on market assumptions. See the area statement.</p>
    </div>
  )
}
