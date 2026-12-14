import { useId } from 'react'
import { fmtArea, fmtAssumption, fmtBahtRange, fmtFarAllowed, fmtInt, fmtPercent, fmtRatio, POOR_FIT, prose, withoutPoorFit } from './format'
import type { Assumption, DesignView } from './types'
import { capital } from '../wording'

const DEFINITIONS = {
  plot: 'Land area inside the plot boundary as drawn.',
  far: 'Floor area ratio: gross floor area divided by plot area. It is the most a design may build. Setbacks, the height plane and open space often stop a design below it.',
  gfa: 'Gross floor area: the floor area that counts toward the FAR limit. Every roofed floor above ground counts, parking floors included; the tool takes no exemptions.',
  builtUp: 'Built-up area: all floor area of every storey, measured to the outside walls, including parts that do not count toward GFA, such as a basement car park.',
  coverage: 'Ground coverage: the building footprint on the ground divided by plot area.',
  openSpace: 'Open space: land left unbuilt, against the largest of the open-space requirements in the checklist.',
  saleable: 'Saleable area: the floor area buyers pay for. It is GFA times an efficiency assumption. Cores, corridors, walls and plant rooms make up the difference.',
} as const

const NO_FIGURE = 'No sourced figure'

function Term({ name, def }: { name: string; def: string }) {
  const id = useId()
  return (
    <span className="dui-term-wrap">
      <dfn className="dui-term" tabIndex={0} aria-describedby={id}>
        {name}
      </dfn>
      <span id={id} role="tooltip" className="dui-def">
        {def}
      </span>
    </span>
  )
}

function AssumptionBadge({ a }: { a: Assumption | undefined }) {
  return (
    <span className="dui-badge dui-badge-assumption" title={a?.source}>
      Assumption
    </span>
  )
}

const orNoFigure = (v: number | null, fmt: (n: number) => string) => (v === null ? <span className="dui-pending">{NO_FIGURE}</span> : fmt(v))

export function AreaStatement({ design }: { design: DesignView }) {
  const a = design.area
  const find = (key: string) => a.assumptions.find((x) => x.key === key)
  return (
    <section className="dui dui-area" aria-label={`Area statement for ${design.name}`}>
      {design.notes.length > 0 && (
        <div className={design.fits ? 'dui-design-notes' : 'dui-design-notes is-poor-fit'}>
          {!design.fits && <p className="dui-poorfit-head">{POOR_FIT}</p>}
          <ul>
            {design.notes.map((n) => <li key={n}>{prose(design.fits ? n : capital(withoutPoorFit(n)))}</li>)}
          </ul>
        </div>
      )}
      {design.volumes.length === 0 ? (
        <p className="dui-pending">This design has no massing on this plot, so there is nothing to measure.</p>
      ) : (
      <>
      <div className="dui-scroll">
        <table className="dui-ledger">
          <thead>
            <tr>
              <th scope="col">Area statement</th>
              <th scope="col" className="num">Allowed</th>
              <th scope="col" className="num">This design</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row"><Term name="Plot area" def={DEFINITIONS.plot} /></th>
              <td className="num dui-muted">–</td>
              <td className="num">{fmtArea(a.plotAreaM2)}</td>
            </tr>
            <tr>
              <th scope="row"><Term name="Floor area ratio" def={DEFINITIONS.far} /></th>
              <td className="num">{fmtFarAllowed(a.farAllowed)}</td>
              <td className="num">{fmtRatio(a.farUsed)}</td>
            </tr>
            <tr>
              <th scope="row"><Term name="Gross floor area" def={DEFINITIONS.gfa} /></th>
              <td className="num">{Number.isFinite(a.maxGfaM2) ? fmtArea(a.maxGfaM2) : <span className="dui-pending">No cap (FAR rules off)</span>}</td>
              <td className="num">
                {fmtArea(a.gfaM2)}
                <span className="dui-sub">{Number.isFinite(a.maxGfaM2) && a.maxGfaM2 > 0 ? `${fmtPercent(a.gfaM2 / a.maxGfaM2)} of the cap` : ''}</span>
              </td>
            </tr>
            <tr>
              <th scope="row"><Term name="Built-up area" def={DEFINITIONS.builtUp} /></th>
              <td className="num dui-muted">–</td>
              <td className="num">{fmtArea(a.builtUpM2)}</td>
            </tr>
            <tr>
              <th scope="row"><Term name="Ground coverage" def={DEFINITIONS.coverage} /></th>
              <td className="num dui-muted">–</td>
              <td className="num">
                {fmtPercent(a.coverage)}
                <span className="dui-sub">{fmtArea(a.footprintM2)} footprint</span>
              </td>
            </tr>
            <tr>
              <th scope="row"><Term name="Open space" def={DEFINITIONS.openSpace} /></th>
              <td className="num">≥ {fmtArea(a.openSpaceRequiredM2)}</td>
              <td className="num">{fmtArea(a.openSpaceM2)}</td>
            </tr>
            <tr>
              <th scope="row">Height and floors</th>
              <td className="num dui-muted">–</td>
              <td className="num">
                {a.heightM.toFixed(1)} m
                <span className="dui-sub">{a.floors} floors</span>
              </td>
            </tr>
          </tbody>
          <tbody className="dui-market">
            <tr>
              <th scope="row">
                <Term name="Saleable area" def={DEFINITIONS.saleable} /> <AssumptionBadge a={find('efficiency')} />
              </th>
              <td className="num dui-muted">–</td>
              <td className="num">{orNoFigure(a.saleableM2, fmtArea)}</td>
            </tr>
            <tr>
              <th scope="row">Yield <AssumptionBadge a={find('unitSizeM2')} /></th>
              <td className="num dui-muted">–</td>
              <td className="num">
                {orNoFigure(a.yield.value, fmtInt)}
                <span className="dui-sub">{a.yield.label}</span>
              </td>
            </tr>
            <tr>
              <th scope="row">
                Parking spaces <span className="dui-rulerefs">{a.parking.ruleIds.join(', ')}</span>
              </th>
              <td className="num dui-muted">–</td>
              <td className="num">
                {fmtInt(a.parking.spaces)} required
                {a.parking.basementAreaM2 !== null && <span className="dui-sub">{fmtArea(a.parking.basementAreaM2)} basement</span>}
              </td>
            </tr>
            <tr>
              <th scope="row">Construction cost range (estimate) <AssumptionBadge a={find('costLowPerM2')} /></th>
              <td className="num dui-muted">–</td>
              <td className="num">
                {a.costThb.low === null || a.costThb.high === null ? <span className="dui-pending">{NO_FIGURE}</span> : fmtBahtRange(a.costThb.low, a.costThb.high)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <details className="dui-assumptions">
        <summary>
          {a.assumptions.length} market assumptions and their sources
          {a.assumptions.some((x) => x.value === null) ? ', some with no sourced figure' : ''}
        </summary>
        <table className="dui-ledger dui-ledger-quiet">
          <tbody>
            {a.assumptions.map((x) => (
              <tr key={x.key}>
                <th scope="row">{x.label}</th>
                <td className="num">{x.value === null ? <span className="dui-pending">{NO_FIGURE}</span> : fmtAssumption(x)}</td>
                <td className="dui-source">
                  {x.source}
                  {x.note && <span className="dui-sub">{x.note}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {a.notes.length > 0 && (
          <ul className="dui-notes">
            {a.notes.map((n) => <li key={n}>{prose(n)}</li>)}
          </ul>
        )}
      </details>
      </>
      )}
    </section>
  )
}
