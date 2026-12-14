import { useId } from 'react'
import { fmtArea, fmtBahtRange, fmtInt, fmtPercent, fmtRatio } from './format'
import type { Assumption, DesignView } from './types'

const DEFINITIONS = {
  plot: 'Land area inside the plot boundary as drawn.',
  far: 'Floor area ratio: gross floor area divided by plot area. It is a ceiling, not a target. Setbacks, the height plane and open space often stop a design first.',
  gfa: 'Gross floor area: the floor area that counts toward the FAR limit. Every floor counts here, parking included, because the parking exemption (P3b) is unverified.',
  builtUp: 'Built-up area: all floor area of every storey, measured to the outside walls, including parts the law leaves out of GFA. Equal to GFA here because nothing is exempted.',
  coverage: 'Ground coverage: the building footprint on the ground divided by plot area.',
  saleable: 'Saleable area: the floor area buyers pay for. It is GFA times an efficiency assumption. Cores, corridors, walls and plant rooms make up the difference.',
} as const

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

function AssumptionBadge({ a }: { a?: Assumption }) {
  if (!a) return <span className="dui-badge dui-badge-assumption">Assumption</span>
  return (
    <span className="dui-badge dui-badge-assumption" title={a.source ?? 'Source pending'}>
      Assumption{a.source === null ? ', source pending' : ''}
    </span>
  )
}

export function AreaStatement({ design }: { design: DesignView }) {
  const a = design.area
  const find = (key: string) => a.assumptions.find((x) => x.key === key)
  const anyPending = a.assumptions.some((x) => x.source === null)
  return (
    <section className="dui dui-area" aria-label={`Area statement for ${design.name}`}>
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
            <td className="num">{fmtRatio(a.farAllowed)}</td>
            <td className="num">{fmtRatio(a.farUsed)}</td>
          </tr>
          <tr>
            <th scope="row"><Term name="Gross floor area" def={DEFINITIONS.gfa} /></th>
            <td className="num">{fmtArea(a.maxGfaM2)}</td>
            <td className="num">
              {fmtArea(a.gfaM2)}
              <span className="dui-sub">{fmtPercent(a.gfaM2 / a.maxGfaM2)} of the cap</span>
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
        </tbody>
        <tbody className="dui-market">
          <tr>
            <th scope="row">
              <Term name="Saleable area" def={DEFINITIONS.saleable} /> <AssumptionBadge a={find('efficiency')} />
            </th>
            <td className="num dui-muted">–</td>
            <td className="num">{fmtArea(a.saleableM2)}</td>
          </tr>
          <tr>
            <th scope="row">Yield <AssumptionBadge a={find('unitSize')} /></th>
            <td className="num dui-muted">–</td>
            <td className="num">{fmtInt(a.yield.count)} {a.yield.label}</td>
          </tr>
          <tr>
            <th scope="row">Parking spaces <AssumptionBadge a={find('parkingRatio')} /></th>
            <td className="num dui-muted">–</td>
            <td className="num">
              {fmtInt(a.parkingSpaces)}
              {a.basementParking && <span className="dui-sub">needs a basement</span>}
            </td>
          </tr>
          <tr>
            <th scope="row">First cost range <AssumptionBadge a={find('costLow')} /></th>
            <td className="num dui-muted">–</td>
            <td className="num">{fmtBahtRange(a.costThb.low, a.costThb.high)}</td>
          </tr>
        </tbody>
      </table>
      <details className="dui-assumptions">
        <summary>
          {a.assumptions.length} market assumptions{anyPending ? ', sources pending' : ''}
        </summary>
        <table className="dui-ledger dui-ledger-quiet">
          <tbody>
            {a.assumptions.map((x) => (
              <tr key={x.key}>
                <th scope="row">{x.label}</th>
                <td className="num">
                  {x.unit === 'of GFA' ? fmtPercent(x.value) : fmtInt(x.value)} <span className="dui-unit">{x.unit}</span>
                </td>
                <td className="dui-source">{x.source ?? <span className="dui-pending">Source pending</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
