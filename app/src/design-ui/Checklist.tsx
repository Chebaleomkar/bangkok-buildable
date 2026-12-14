import { memo } from 'react'
import { STATUS_WORDS } from '../wording'
import { ruleLinks } from '../sources'
import { fmtComparison, fmtValue, prose } from '../format'
import type { DesignView, FindingLine } from './types'

type Props = {
  design: DesignView
  focusedLineId?: string | null
  onFocusFinding: (lineId: string) => void
}

const ORDER: Record<FindingLine['result'], number> = { FAIL: 0, PASS: 1, INFO: 2, 'N/A': 3 }
/** Only PASS and FAIL were measured. INFO reads 'Not checked' when the engine flags it notChecked, else 'Info'; never a pass. */
const VERDICT: Partial<Record<FindingLine['result'], string>> = { PASS: 'Pass', FAIL: 'Fail', 'N/A': 'Not applicable' }
const rank = (l: FindingLine) => ORDER[l.result] * 2 + (l.result === 'PASS' && !l.binding ? 1 : 0)


export const Checklist = memo(function Checklist({ design, focusedLineId, onFocusFinding }: Props) {
  const lines = [...design.lines].sort((a, b) => rank(a) - rank(b))
  const pins = new Map(design.pins.map((p) => [p.lineId, p]))
  const failing = design.testedCount - design.passCount
  return (
    <section className="dui dui-checklist" aria-label={`Rule check for ${design.name}`}>
      <div className="dui-scroll">
        <table className="dui-ledger dui-rules">
          <caption>
            {design.passCount} of {design.testedCount} measured checks pass
            {failing ? `, ${failing} fail` : ''}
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
              const pin = pins.get(l.id)
              const focused = l.id === focusedLineId
              const cls = ['dui-rule', `is-${l.result === 'N/A' ? 'na' : l.result === 'PASS' || l.result === 'FAIL' ? l.result.toLowerCase() : 'info'}`, l.binding ? 'is-binding' : '', focused ? 'is-focused' : '']
              return (
                <tr
                  key={l.id}
                  className={cls.filter(Boolean).join(' ')}
                  tabIndex={0}
                  onClick={() => onFocusFinding(l.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onFocusFinding(l.id)
                    }
                  }}
                  aria-current={focused ? 'true' : undefined}
                >
                  <th scope="row" className="dui-ruleid">
                    {l.ruleId}
                    {pin && (
                      <span
                        className={pin.atPlot ? 'dui-pinmark is-plot' : 'dui-pinmark'}
                        role="img"
                        aria-label={pin.atPlot ? 'Pinned at the plot centre' : 'Pinned on the model'}
                        title={pin.atPlot ? 'Pinned at the plot centre: this rule measures no single spot' : 'Pinned on the model'}
                      />
                    )}
                  </th>
                  <td className="dui-check">
                    <span className="dui-label">{l.label}</span>
                    <span className="dui-meta">
                      <span className={`dui-status dui-status-${l.status.toLowerCase()}`}>{STATUS_WORDS[l.status]}</span>
                      {l.sourceUrl ? (
                        <SourceLinks ruleId={l.ruleId} fallback={l.sourceUrl} />
                      ) : l.status !== 'ENGINE' ? (
                        <span className="dui-pending">Source pending</span>
                      ) : null}
                    </span>
                    {l.note && <span className="dui-note">{prose(l.note)}</span>}
                    {(l.clause || l.thaiQuote) && (
                      <details className="dui-clause" onClick={(e) => e.stopPropagation()}>
                        <summary>{l.clause ?? 'Original text'}</summary>
                        {l.thaiQuote ? <blockquote lang="th">{l.thaiQuote}</blockquote> : <p className="dui-pending">No Thai text quoted in the rule table.</p>}
                      </details>
                    )}
                  </td>
                  <td className="num">{l.required === null ? '–' : fmtComparison(l.comparison) + fmtValue(l.required, l.unit)}</td>
                  <td className="num">{fmtValue(l.measured, l.unit)}</td>
                  <td className="dui-result">
                    <span className="dui-verdict">{VERDICT[l.result] ?? (l.notChecked ? 'Not checked' : 'Info')}</span>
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
})

/** The official source, and an archived copy when the rule has one. Clicks don't toggle the row. */
function SourceLinks({ ruleId, fallback }: { ruleId: string; fallback: string }) {
  const { official, archive } = ruleLinks(ruleId)
  return (
    <>
      <a href={official ?? fallback} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
        Source
      </a>
      {archive && (
        <a href={archive.url} target="_blank" rel="noreferrer" title={archive.label} onClick={(e) => e.stopPropagation()}>
          archived copy
        </a>
      )}
    </>
  )
}
