import { fmtArea, fmtBahtRange, fmtInt, fmtRatio } from './format'
import type { DesignView } from './types'

type Props = {
  designs: readonly DesignView[]
  selectedId: string | null
  onSelect: (id: string) => void
}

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
    { label: 'FAR used / allowed', cell: (d) => <>{fmtRatio(d.area.farUsed)}<span className="dui-of"> / {fmtRatio(d.area.farAllowed)}</span></> },
    { label: 'Saleable area', cell: (d) => fmtArea(d.area.saleableM2) },
    { label: 'Yield', cell: (d) => `${fmtInt(d.area.yield.count)} ${d.area.yield.label}` },
    { label: 'Parking spaces', cell: (d) => fmtInt(d.area.parkingSpaces) + (d.area.basementParking ? ' (basement)' : '') },
    { label: 'First cost', cell: (d) => fmtBahtRange(d.area.costThb.low, d.area.costThb.high) },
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
              const checks = d.checklist
              const failing = checks.kind === 'checked' ? checks.testedCount - checks.passCount : null
              return (
                <th key={d.id} scope="col" className={selected ? 'dui-option is-selected' : 'dui-option'}>
                  <button type="button" className="dui-option-btn" onClick={() => onSelect(d.id)} aria-pressed={selected}>
                    <Elevation design={d} scale={scale} />
                    <span className="dui-option-name">{d.name}</span>
                    {checks.kind === 'checked' ? (
                      <span className={failing ? 'dui-passcount has-fail' : 'dui-passcount'}>
                        {checks.passCount}/{checks.testedCount} checks pass
                      </span>
                    ) : (
                      <span className="dui-passcount has-fail">Not checked: invalid volumes</span>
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
                <td key={d.id} className={d.id === selectedId ? 'is-selected' : undefined}>{r.cell(d)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="dui-footnote">Saleable, yield, parking and cost rest on market assumptions. See the area statement.</p>
    </div>
  )
}
