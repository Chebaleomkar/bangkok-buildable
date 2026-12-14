import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { RULES, type RuleId } from '@engine'
import type { DesignView } from './design-ui'
import type { Costs, ShownResult } from './engineBridge'
import { summaryText } from './summaryText'
import { fmt, prose } from './format'
import { capital, shortName, splitFarPair } from './wording'
import { Term } from './Glossary'

type Analysed = Extract<ShownResult, { status: 'ok' }>

const m2 = (n: number) => `${fmt(n)} m²`

type SummaryProps = { result: ShownResult | null; costs: Costs | null; zoneLabel: string; design: DesignView | null; children?: ReactNode }

/**
 * The answer card: what can be built, on its own. "Why this answer?" opens Allowed against Fits, the rule
 * that limits it, and the explanation and floor table the caller passes in. Every figure is the engine's.
 */
export const Summary = memo(function Summary({ result, ...rest }: SummaryProps) {
  if (!result || result.status !== 'ok') return null
  return <Headline r={result} {...rest} />
})

type LimitPart = { key: string; text: string; title?: string }

/** What limits the buildable floor area, as parts the card lists and the copied summary joins. */
function limitParts(r: Analysed, costs: Costs | null): { parts: LimitPart[]; fallback: string; capBinds: boolean } {
  const b = r.budgets
  const uncapped = !Number.isFinite(b.maxGfaM2)
  const capBinds = !uncapped && b.envelopeAreaM2 > b.maxGfaM2
  // Envelope-limited: the shaping rule whose removal gains the most floor area (an unbounded gain ranks first).
  const shaper = capBinds
    ? null
    : Object.values(costs?.byRule ?? {})
        .filter((c) => c.floorAreaDeltaM2 > 0)
        .sort((x, y) => Number(y.unbounded) - Number(x.unbounded) || y.floorAreaDeltaM2 - x.floorAreaDeltaM2)[0]
  const ids: RuleId[] = capBinds ? b.gfaBindingRuleIds : shaper ? [shaper.ruleId] : []
  const { both, rest } = splitFarPair(ids, (id) => id)
  const parts: LimitPart[] = [
    ...(both ? [{ key: 'far', text: `Floor area limit: ${fmt(r.zone.far, 0)} times the plot area` }] : []),
    ...rest.map((id) => ({ key: id, text: capital(shortName(id, RULES[id].label)), title: RULES[id].label })),
  ]
  return { parts, fallback: capBinds ? "the plan's floor-area cap" : 'the setbacks and height plane', capBinds }
}

function Headline({ r, costs, zoneLabel, design, children }: Omit<SummaryProps, 'result'> & { r: Analysed }) {
  // Closed by default, and kept mounted closed so the explanation keeps its state.
  const [open, setOpen] = useState(false)
  const whyId = useId()
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(copiedTimer.current), [])
  const b = r.budgets
  // The engine's access cap, when the roads forbid a high-rise or cap the floor area.
  const cap = r.regime ?? null
  const alt = cap?.highRiseIfAccess
  // Both floor-area rules switched off: the budget has no cap, only the geometry limits.
  const uncapped = !Number.isFinite(b.maxGfaM2)
  const { parts, fallback, capBinds } = limitParts(r, costs)
  // When road access sets the cap, say so wherever the cap is compared, not 'the plan'.
  const byAccess = !uncapped && b.gfaBindingRuleIds.includes('M33-2')
  const capSetter = byAccess ? 'road access' : 'the plan'
  // The engine's storey limit is a model limit, not a legal height: say so wherever a height reaches it.
  const maxStoreys = r.assumptions.maxStoreys
  const capHeightM = r.assumptions.groundFloorHeightM + (maxStoreys - 1) * r.assumptions.typicalFloorHeightM
  const atStoreyLimit = (h: number) => Math.abs(h - capHeightM) < 0.05
  const limitedBy = parts.length > 0 ? parts.map((p) => p.text).join('; ') : fallback
  // One scale for the gauge: the larger of Allowed and Fits.
  const scale = Math.max(b.envelopeAreaM2, uncapped ? 0 : b.maxGfaM2, 1)
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`

  const copy = () => {
    const text = summaryText({
      zoneLabel,
      plotAreaM2: b.plotAreaM2,
      allowedM2: uncapped ? null : b.maxGfaM2,
      fitsM2: b.envelopeAreaM2,
      buildableM2: b.achievableGfaM2,
      limitedBy,
      accessNote: cap ? prose(cap.note || cap.reason) : null,
      design,
    })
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
      <p className="answer-kicker">You can build</p>
      <p className="answer-figure">{fmt(b.achievableGfaM2)}<small>m²</small></p>
      <div className="answer-gauge" aria-hidden="true">
        <i className="g-fits" style={{ width: pct(b.envelopeAreaM2) }} />
        <i className="g-build" style={{ width: pct(b.achievableGfaM2) }} />
        {!uncapped && <i className="g-cap" style={{ left: `calc(${pct(b.maxGfaM2)} - 1px)` }} />}
      </div>
      <p className="headline-actions">
        <button type="button" className="primary" aria-expanded={open} aria-controls={whyId} onClick={() => setOpen(!open)}>
          {open ? 'Hide the reasons' : 'Why this answer?'}
        </button>
        <button type="button" onClick={copy} disabled={!costs}>
          Copy summary
        </button>
        <span role="status" className="aside">
          {copied === 'ok'
            ? `Copied: the headline${design && design.volumes.length > 0 ? ` and the ${design.name} area statement` : ''}, as plain text.`
            : copied === 'failed'
              ? 'The browser blocked copying. Try again after clicking the page.'
              : !costs ? 'Copy is available once the rule costs are measured.' : null}
        </span>
      </p>
      <div className="why" id={whyId} hidden={!open}>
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
        {children}
      </div>
    </section>
  )
}
