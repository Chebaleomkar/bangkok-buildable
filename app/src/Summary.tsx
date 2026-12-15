import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import type { DesignView } from './design-ui'
import type { Costs, ShownResult } from './engineBridge'
import { copySummaryText, limitParts } from './summaryText'
import { fmt, prose } from './format'
import { Term } from './Glossary'
import { Popover } from './Popover'

const Chevron = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6l4 4 4-4" /></svg>
)

type Analysed = Extract<ShownResult, { status: 'ok' }>

const m2 = (n: number) => `${fmt(n)} m²`

type SummaryProps = {
  result: ShownResult | null
  costs: Costs | null
  zoneLabel: string
  design: DesignView | null
  /** The details (reasons, rules, design checks) are open, and the id of their region. */
  detailsOpen: boolean
  detailsId: string
  onDetails: () => void
  /** Save the PDF report, or null while it cannot be made yet (the designs are still being worked out). */
  onReport: (() => Promise<void>) | null
  /** The inputs line (building type, road sides), shown right under the number. */
  inputs?: ReactNode
  /** Look out from a floor of the envelope (from the storey chips). */
  onFloorView?: (floor: number) => void
  /** Copy a link that opens this same answer; resolves false if the browser refused. */
  onCopyLink?: () => Promise<boolean>
  /** Save the envelope, the selected design, the plot and nearby buildings as a .glb file. */
  onDownloadModel?: () => void
}

/**
 * The answer card: the one number, the envelope's height and storeys as chips, and two actions: open the
 * details, or copy a summary. Every figure is the engine's. With no figure to show (measuring, rejected,
 * no buildable area) it renders nothing, and the caller shows the outcome in the open.
 */
export const Summary = memo(function Summary({ result, ...rest }: SummaryProps) {
  if (!result || result.status !== 'ok') return null
  return <Headline r={result} {...rest} />
})

/** What makes the engine's storey limit visible: a height at the limit is the tool's stop, not a legal height. */
function storeyLimit(r: Analysed) {
  const maxStoreys = r.assumptions.maxStoreys
  const capHeightM = r.assumptions.groundFloorHeightM + (maxStoreys - 1) * r.assumptions.typicalFloorHeightM
  return { maxStoreys, at: (h: number) => Math.abs(h - capHeightM) < 0.05 }
}

function Headline({ r, costs, zoneLabel, design, detailsOpen, detailsId, onDetails, onReport, inputs, onFloorView, onCopyLink, onDownloadModel }: Omit<SummaryProps, 'result'> & { r: Analysed }) {
  const [saving, setSaving] = useState<'busy' | 'failed' | null>(null)
  const [linked, setLinked] = useState<'ok' | 'failed' | null>(null)
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(copiedTimer.current), [])
  const b = r.budgets
  // The engine's access cap, when the roads forbid a high-rise or cap the floor area.
  const cap = r.regime ?? null
  const alt = cap?.highRiseIfAccess
  const { maxStoreys, at: atStoreyLimit } = storeyLimit(r)

  const copy = () => {
    const text = copySummaryText(r, costs, zoneLabel, design)
    navigator.clipboard.writeText(text).then(
      () => setCopied('ok'),
      () => setCopied('failed'),
    )
    clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(null), 4000)
  }
  return (
    <section className="headline" aria-live="polite">
      {cap && (
        <div className="headline-cap" role="note">
          <p><strong>{cap.kind === 'low-rise-only' ? 'Low-rise only' : 'Capped by road access'}.</strong> {prose(cap.note || cap.reason)}</p>
          {alt && alt.roadWidthM !== undefined && (alt.achievableGfaM2 !== undefined || alt.envelopeHeightM !== undefined) && (
            <p className="aside">
              {/^(8|11|18)(\D|$)/.test(String(alt.roadWidthM)) ? 'With an' : 'With a'} {fmt(alt.roadWidthM, Number.isInteger(alt.roadWidthM) ? 0 : 1)} m road:
              {alt.achievableGfaM2 !== undefined && ` ${m2(alt.achievableGfaM2)} of floor area`}
              {alt.achievableGfaM2 !== undefined && alt.envelopeHeightM !== undefined && ','}
              {alt.envelopeHeightM !== undefined && ` up to ${fmt(alt.envelopeHeightM, 1)} m high`}
              {alt.envelopeHeightM !== undefined && atStoreyLimit(alt.envelopeHeightM) && ` (where the tool stops, at ${maxStoreys} storeys; no rule limits the height)`}.
            </p>
          )}
        </div>
      )}
      <p className="eyebrow">Your plot</p>
      <p className="answer-kicker">You can build</p>
      <p className="answer-figure"><em>{fmt(b.achievableGfaM2)}</em><small>m²</small></p>
      {inputs}
      <ul className="answer-chips" aria-label="The envelope">
        <li>{fmt(r.envelopeHeightM, 1)} m high</li>
        <li>{r.slabs.length} storeys</li>
        {onFloorView && (
          <li className="chip-action">
            <button type="button" onClick={() => onFloorView(Math.min(20, r.slabs.length))}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></svg>
              View from a floor
            </button>
          </li>
        )}
      </ul>
      {/* Plot warnings (tiny, thin, simplified) qualify the figure, so they sit with it. */}
      {r.warnings.map((w) => <p key={w.code} className="alert">{w.message}</p>)}
      <p className="headline-actions">
        <button type="button" className="primary" aria-expanded={detailsOpen} aria-controls={detailsId} onClick={onDetails}>
          {detailsOpen ? 'Hide details' : 'Details'}
        </button>
        <Popover label={<>Share<Chevron /></>} className="share-button" align="start">
          {(close) => (
            <span className="menu-list" role="group" aria-label="Share">
              <button
                type="button"
                disabled={!onReport || saving === 'busy'}
                onClick={async () => {
                  if (!onReport) return
                  setSaving('busy')
                  try {
                    await onReport()
                    setSaving(null)
                    close()
                  } catch (e) {
                    console.error('report failed', e)
                    setSaving('failed')
                  }
                }}
              >
                {saving === 'busy' ? 'Preparing the PDF…' : 'Download PDF report'}
              </button>
              {onDownloadModel && (
                <button
                  type="button"
                  onClick={() => {
                    onDownloadModel()
                    close()
                  }}
                >
                  Download 3D model (.glb)
                </button>
              )}
              {onCopyLink && (
                <button
                  type="button"
                  onClick={async () => {
                    setLinked((await onCopyLink()) ? 'ok' : 'failed')
                    close()
                  }}
                >
                  Copy link
                </button>
              )}
              <button
                type="button"
                disabled={!costs}
                onClick={() => {
                  copy()
                  close()
                }}
              >
                Copy summary
              </button>
            </span>
          )}
        </Popover>
        <span role="status" className="aside">
          {linked === 'ok'
            ? 'Link copied: it opens this same answer on any device.'
            : linked === 'failed'
              ? 'The browser blocked copying. Try again after clicking the page.'
              : copied === 'ok'
            ? `Copied: the headline${design && design.volumes.length > 0 ? ` and the ${design.name} area statement` : ''}, as plain text.`
            : copied === 'failed'
              ? 'The browser blocked copying. Try again after clicking the page.'
              : saving === 'failed'
                ? 'The report could not be made. Try again.'
                : null}
        </span>
      </p>
    </section>
  )
}

/**
 * Why the number is what it is: Allowed against Fits on one gauge, the rule that limits it, and what the
 * words mean. The first part of the details.
 */
export const Reasons = memo(function Reasons({ result, costs }: { result: ShownResult | null; costs: Costs | null }) {
  if (!result || result.status !== 'ok') return null
  const r = result
  const b = r.budgets
  // Both floor-area rules switched off: the budget has no cap, only the geometry limits.
  const uncapped = !Number.isFinite(b.maxGfaM2)
  const { parts, fallback, capBinds } = limitParts(r, costs)
  // When road access sets the cap, say so wherever the cap is compared, not 'the plan'.
  const byAccess = !uncapped && b.gfaBindingRuleIds.includes('M33-2')
  const capSetter = byAccess ? 'road access' : 'the plan'
  const { maxStoreys } = storeyLimit(r)
  // One scale for the gauge: the larger of Allowed and Fits.
  const scale = Math.max(b.envelopeAreaM2, uncapped ? 0 : b.maxGfaM2, 1)
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`
  return (
    <section className="reasons">
      <div className="answer-gauge" aria-hidden="true">
        <i className="g-fits" style={{ width: pct(b.envelopeAreaM2) }} />
        <i className="g-build" style={{ width: pct(b.achievableGfaM2) }} />
        {!uncapped && <i className="g-cap" style={{ left: `calc(${pct(b.maxGfaM2)} - 1px)` }} />}
      </div>
      <dl className="headline-figures">
        {uncapped ? (
          <div><dt>Allowed</dt><dd className="headline-nocap">No floor-area cap<small>both FAR rules switched off</small></dd></div>
        ) : (
          <div><dt><i className="sw" style={{ background: 'var(--ink)' }} />Allowed</dt><dd>{m2(b.maxGfaM2)}</dd></div>
        )}
        <div><dt><i className="sw" style={{ background: 'color-mix(in srgb, var(--accent) 22%, white)' }} />Fits</dt><dd>{m2(b.envelopeAreaM2)}</dd></div>
        <div className="headline-limit">
          <dt>Limited by</dt>
          <dd>
            {parts.length > 0
              ? parts.map((p) => <span key={p.key} className="limit-rule" title={p.title}>{p.text}</span>)
              : capBinds || costs ? fallback : 'measuring…'}
          </dd>
        </div>
      </dl>
      <p className="aside">
        {uncapped ? (
          <>Both floor-area rules are switched off, so only the setbacks and the height plane limit the building.</>
        ) : byAccess ? (
          <>Allowed is capped by road access at {m2(b.maxGfaM2)} of <Term term="gfa">gross floor area (GFA)</Term>. The <Term term="far">floor area ratio (FAR)</Term> alone would allow {m2(b.farCapM2)}.</>
        ) : (
          <>Allowed is the plan's cap on <Term term="gfa">gross floor area (GFA)</Term>, set by the <Term term="far">floor area ratio (FAR)</Term>.</>
        )}{' '}Fits is what the <Term term="envelope">envelope</Term>, the largest building the setbacks and height rules allow, can hold.{' '}
        <strong>{m2(b.achievableGfaM2)}</strong> of floor area can be built{uncapped ? '.' : capBinds ? `, because the envelope holds more than ${capSetter} allows.` : `, because the setbacks and height plane leave less than ${capSetter} allows.`}
        {r.stoppedBy === 'max-storeys' && ` No rule limits the height here. The envelope stops where the tool stops, at ${maxStoreys} storeys, so Fits is a lower bound.`}
      </p>
    </section>
  )
})

