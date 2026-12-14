import { fmtComparison, fmtValue } from './format'
import type { DesignView, FindingLine } from './types'

type Props = {
  design: DesignView
  focusedLineId?: string | null
  onFocusFinding: (lineId: string) => void
}

const ORDER: Record<FindingLine['result'], number> = { FAIL: 0, PASS: 1, INFO: 2, 'N/A': 3 }
const rank = (l: FindingLine) => ORDER[l.result] * 2 + (l.result === 'PASS' && !l.binding ? 1 : 0)

const STATUS_TEXT: Record<FindingLine['status'], string> = {
  CONFIRMED: 'Confirmed',
  'SINGLE-SOURCE': 'Single source',
  UNVERIFIED: 'Unverified',
  ENGINE: 'Engine check',
}

export function Checklist({ design, focusedLineId, onFocusFinding }: Props) {
  const c = design.checklist
  if (c.kind === 'invalid') {
    return (
      <section className="dui dui-checklist" aria-label={`Rule check for ${design.name}`}>
        <p className="dui-invalid">The checker could not read these volumes:</p>
        <ul className="dui-errors">{c.errors.map((e) => <li key={e}>{e}</li>)}</ul>
      </section>
    )
  }
  const lines = [...c.lines].sort((a, b) => rank(a) - rank(b))
  const pinned = new Set(design.pins.map((p) => p.lineId))
  return (
    <section className="dui dui-checklist" aria-label={`Rule check for ${design.name}`}>
      <div className="dui-scroll">
      <table className="dui-ledger dui-rules">
        <caption>
          {c.passCount} of {c.testedCount} measured checks pass
          {c.testedCount > c.passCount ? `, ${c.testedCount - c.passCount} fail` : ''}
        </caption>
        <thead>
          <tr>
            <th scope="col">Rule</th>
            <th scope="col">Check</th>
            <th scope="col" className="num">Required</th>
            <th scope="col" className="num">Measured</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const cls = ['dui-rule', `is-${l.result === 'N/A' ? 'na' : l.result.toLowerCase()}`, l.binding ? 'is-binding' : '', l.id === focusedLineId ? 'is-focused' : '']
            return (
              <tr
                key={l.id}
                className={cls.filter(Boolean).join(' ')}
                tabIndex={0}
                onClick={() => onFocusFinding(l.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onFocusFinding(l.id)
                  }
                }}
                aria-current={l.id === focusedLineId ? 'true' : undefined}
              >
                <th scope="row" className="dui-ruleid">
                  {l.ruleId}
                  {pinned.has(l.id) && <span className="dui-pinmark" aria-label="Pinned on the model" title="Pinned on the model" />}
                </th>
                <td className="dui-check">
                  <span className="dui-label">{l.label}</span>
                  <span className="dui-meta">
                    <span className={`dui-status dui-status-${l.status.toLowerCase()}`}>{STATUS_TEXT[l.status]}</span>
                    {l.sourceUrl ? (
                      <a href={l.sourceUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                        Source
                      </a>
                    ) : l.status !== 'ENGINE' ? (
                      <span className="dui-pending">Source pending</span>
                    ) : null}
                  </span>
                  {l.note && <span className="dui-note">{l.note}</span>}
                </td>
                <td className="num">{l.required === null ? '–' : fmtComparison(l.comparison) + fmtValue(l.required, l.unit)}</td>
                <td className="num">{fmtValue(l.measured, l.unit)}</td>
                <td className="dui-result">
                  <span className="dui-verdict">{l.result}</span>
                  {l.binding && <span className="dui-binding">At limit</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>
    </section>
  )
}
