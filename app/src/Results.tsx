import { memo, useState } from 'react'
import type { DesignView } from './design-ui'
import { summaryText } from './summaryText'
import { FAR_BONUS_NOTE, FLOOR_AREA_BASIS_NOTE, RULES, type AppliedRule, type EngineResult, type RuleCost, type RuleId } from '@engine'
import type { Costs } from './engineBridge'
import type { Gate } from './App'
import { edgeName } from './theme'
import { fmt, prose } from './format'
import { capital, shortName, STATUS_WORDS, SWITCHABLE_BUDGET_RULES } from './wording'
import { Term } from './Glossary'

type Analysed = Exclude<EngineResult, { status: 'invalid' }>

type Props = {
  gate: Gate
  result: EngineResult | null
  error: string | null
  defaults: { edge: number; widthM: number; origin: 'estimate' | 'sourced' }[]
  costs: Costs | null
  enabled: ReadonlySet<RuleId>
  onToggleRule(id: RuleId): void
  /** A reshape drag is in progress: the answer shown is from before it. */
  updating?: boolean
}

const GATE_TEXT: Record<Exclude<Gate, 'ready'>, string> = {
  'no-plot': 'Draw a plot to see what can be built on it.',
  'no-road': 'Mark at least one road edge. The envelope depends on which side faces the road and how wide it is.',
  'no-width': 'Enter the right-of-way width of every marked road, within the range shown, to see the envelope.',
  'bad-height': 'Enter both floor heights within the range shown to see the envelope.',
  'unmodelled-zone': 'This plot is outside the zones the tool models. See the note at the top of this panel.',
}

/** Eligibility lines are coloured by the engine's `result`, never by `pass` (which is true for anything not failing). */
const STATE_OF = { PASS: 'pass', FAIL: 'fail', UNVERIFIED: 'unverified', NOT_CHECKED: 'unchecked' } as const

const CHECK_LABEL = { pass: 'Pass', fail: 'Fail', unverified: 'Unverified', unchecked: 'Not checked' } as const

const m2 = (n: number) => `${fmt(n)} m²`

export const Results = memo(function Results({ gate, result, error, defaults, costs, enabled, onToggleRule, updating }: Props) {
  if (gate === 'no-plot' || gate === 'no-road' || gate === 'no-width') {
    return (
      <div className="results">
        <p className="empty">The rules, the envelope and the floor-by-floor table appear here once the plot and its road are set. The steps are at the top of this panel.</p>
      </div>
    )
  }
  if (gate !== 'ready') {
    return (
      <div className="results">
        <p className="empty">{GATE_TEXT[gate]}</p>
      </div>
    )
  }
  if (error) {
    return (
      <div className="results">
        <section>
          <h2>The engine failed on this input</h2>
          <p className="alert">{error}</p>
          <p className="aside">Reshape the plot or change an input to try again.</p>
        </section>
      </div>
    )
  }
  if (!result) return <div className="results"><p className="empty">Measuring…</p></div>
  if (result.status === 'invalid') {
    return (
      <div className="results">
        <section>
          <h2>{result.refusal ? 'Zone not modelled' : 'Plot rejected'}</h2>
          {result.refusal ? <p className="alert">{result.refusal.note}</p> : result.errors.map((e, i) => <p key={i} className="alert">{e.message}</p>)}
        </section>
      </div>
    )
  }
  return (
    <div className={updating ? 'results is-updating' : 'results'} aria-busy={updating}>
      {updating && <p className="updating-note" role="status">Updating when you release the corner…</p>}
      {defaults.length > 0 && (
        <section className="outcome-note">
          {defaults.map((d) => (
            <p key={d.edge} className="prompt">
              Edge {edgeName(d.edge)} uses a {d.origin === 'sourced' ? 'sourced default' : 'lanes estimate'} of {fmt(d.widthM, 1)} m for the road width, not a surveyed figure.
            </p>
          ))}
        </section>
      )}
      <Outcome r={result} onToggleRule={onToggleRule} />
      <Budget r={result} />
      <Rules r={result} costs={costs} enabled={enabled} onToggleRule={onToggleRule} />
      <Floors r={result} />
      <Eligibility r={result} />
    </div>
  )
})

/**
 * The top of the side panel, above the inputs: the three first-run steps until the inputs are complete,
 * then the headline answer. On both tabs, so the answer is never below the fold.
 */
export const Summary = memo(function Summary({ gate, result, costs, blocked, zoneLabel, design }: { gate: Gate; result: EngineResult | null; costs: Costs | null; blocked: string | null; zoneLabel: string; design: DesignView | null }) {
  if (gate === 'unmodelled-zone') {
    return (
      <section className="headline headline-blocked" role="alert">
        <h2>Zone not modelled</h2>
        <p>{blocked}</p>
      </section>
    )
  }
  if (gate === 'no-plot' || gate === 'no-road' || gate === 'no-width') return <FirstRun gate={gate} />
  if (gate !== 'ready' || !result || result.status !== 'ok') return null
  return <Headline r={result} costs={costs} zoneLabel={zoneLabel} design={design} />
})

const STEPS = [
  { title: 'Plot', todo: 'Draw it on the map, or load the demo plot near Asok.', done: 'Plot drawn.' },
  { title: 'Road', todo: "Mark the edges that face a public road and enter each road's width.", done: 'Road edges and widths set.' },
  { title: 'Building type', todo: 'Condominium, hotel or office. Condominium is selected; change it any time.', done: '' },
] as const

/** Shown until the three inputs are complete: each step ticks off as it is done, then the results replace it. */
function FirstRun({ gate }: { gate: 'no-plot' | 'no-road' | 'no-width' }) {
  const doneCount = gate === 'no-plot' ? 0 : 1
  return (
    <section className="first-run">
      <h2>Three inputs, then the answer</h2>
      <ol>
        {STEPS.map((s, i) => {
          const done = i < doneCount
          const current = i === doneCount
          return (
            <li key={s.title} className={done ? 'is-done' : current ? 'is-current' : undefined}>
              <strong>{s.title}.</strong> {done ? s.done : s.todo}
              {current && gate === 'no-width' && <span className="first-run-now"> Enter the width of every marked road, within the range shown.</span>}
            </li>
          )
        })}
      </ol>
      <p className="aside">You then get how much floor area the plan allows, how much fits under the setbacks and height plane, and concept designs checked rule by rule.</p>
    </section>
  )
}


/** The answer at a glance: allowed, fits, and the rule that limits it. Every figure is the engine's. */
function Headline({ r, costs, zoneLabel, design }: { r: Analysed; costs: Costs | null; zoneLabel: string; design: DesignView | null }) {
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)
  const b = r.budgets
  // The engine's access cap, when the roads forbid a high-rise or cap the floor area.
  const cap = r.status === 'ok' ? r.regime ?? null : null
  const alt = cap?.highRiseIfAccess
  // Both floor-area rules switched off: the budget has no cap, only the geometry limits.
  const uncapped = !Number.isFinite(b.maxGfaM2)
  const capBinds = !uncapped && b.envelopeAreaM2 > b.maxGfaM2
  // Envelope-limited: the shaping rule whose removal gains the most floor area (an unbounded gain ranks first).
  const shaper = capBinds
    ? null
    : Object.values(costs?.byRule ?? {})
        .filter((c) => c.floorAreaDeltaM2 > 0)
        .sort((x, y) => Number(y.unbounded) - Number(x.unbounded) || y.floorAreaDeltaM2 - x.floorAreaDeltaM2)[0]
  const limitIds = capBinds ? b.gfaBindingRuleIds : shaper ? [shaper.ruleId] : []
  // P1 and M33-5 are both a floor area ratio; when both bind they say the same thing, so name it once.
  // When road access sets the cap, say so wherever the cap is compared, not 'the plan'.
  const byAccess = !uncapped && b.gfaBindingRuleIds.includes('M33-2')
  const capSetter = byAccess ? 'road access' : 'the plan'
  const bothFar = limitIds.includes('P1') && limitIds.includes('M33-5')
  const otherIds = bothFar ? limitIds.filter((id) => id !== 'P1' && id !== 'M33-5') : limitIds
  const farBoth = `Floor area ratio ${fmt(r.zone.far, 0)} : 1 (zone plan, P1; also MR 33, M33-5)`
  // The engine's storey limit is a model limit, not a legal height: say so wherever a height reaches it.
  const maxStoreys = r.assumptions.maxStoreys
  const capHeightM = r.assumptions.groundFloorHeightM + (maxStoreys - 1) * r.assumptions.typicalFloorHeightM
  const atStoreyLimit = (h: number) => Math.abs(h - capHeightM) < 0.05
  const limitedBy =
    limitIds.length > 0
      ? [...(bothFar ? [farBoth] : []), ...otherIds.map((id) => `${capital(shortName(id, RULES[id].label))} (${id})`)].join('; ')
      : capBinds ? "the plan's floor-area cap" : 'the setbacks and height plane'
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
    setTimeout(() => setCopied(null), 4000)
  }
  return (
    <section className="headline" aria-live="polite">
      {cap && (
        <div className="headline-cap" role="note">
          <p><strong>{cap.kind === 'low-rise-only' ? 'Low-rise only' : 'Capped by road access'}:</strong> {prose(cap.note || cap.reason)}</p>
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
      <dl className="headline-figures">
        {uncapped ? (
          <div><dt>Allowed</dt><dd className="headline-nocap">No floor-area cap<small>both FAR rules switched off</small></dd></div>
        ) : (
          <div><dt>Allowed</dt><dd>{m2(b.maxGfaM2)}</dd></div>
        )}
        <div><dt>Fits</dt><dd>{m2(b.envelopeAreaM2)}</dd></div>
        <div className="headline-limit">
          <dt>Limited by</dt>
          <dd>
            {limitIds.length > 0
              ? [
                  ...(bothFar ? [<span key="far" className="limit-rule">{farBoth}</span>] : []),
                  ...otherIds.map((id) => (
                  <span key={id} className="limit-rule" title={RULES[id].label}>
                    {capital(shortName(id, RULES[id].label))} ({id})
                  </span>
                  )),
                ]
              : capBinds
                ? "the plan's floor-area cap"
                : costs ? 'the setbacks and height plane' : 'measuring…'}
          </dd>
        </div>
      </dl>
      <p className="aside">
        {uncapped ? (
          <>Both floor-area rules are switched off, so only the setbacks and the height plane limit the building.</>
        ) : byAccess ? (
          <>Allowed is capped by road access (M33-2) at {m2(b.maxGfaM2)} of <Term term="gfa">gross floor area (GFA)</Term>; the <Term term="far">floor area ratio (FAR)</Term> alone would allow {m2(b.farCapM2)}.</>
        ) : (
          <>Allowed is the plan's cap on <Term term="gfa">gross floor area (GFA)</Term>, set by the <Term term="far">floor area ratio (FAR)</Term>.</>
        )}{' '}Fits is what the <Term term="envelope">envelope</Term>, the largest building the setbacks and height rules allow, can hold.{' '}
        <strong>{m2(b.achievableGfaM2)}</strong> of floor area can be built{uncapped ? '.' : capBinds ? `: the envelope holds more than ${capSetter} allows.` : `: the setbacks and height plane leave less than ${capSetter} allows.`}
        {r.stoppedBy === 'max-storeys' && ` No rule limits the height here: the envelope stops where the tool stops, at ${maxStoreys} storeys, so Fits is a lower bound.`}
      </p>
      <p className="headline-copy">
        <button type="button" onClick={copy} disabled={!costs}>
          Copy summary
        </button>
        <span role="status" className="aside">
          {copied === 'ok'
            ? `Copied: the headline${design && design.volumes.length > 0 ? ` and the ${design.name} area statement` : ''}, as plain text.`
            : copied === 'failed'
              ? 'The browser blocked copying. Try again after clicking the page.'
              : !costs ? 'Available once the rule costs are measured.' : design ? null : "Open the Designs tab first to include a design's area statement."}
        </span>
      </p>
    </section>
  )
}

function Outcome({ r, onToggleRule }: { r: Analysed; onToggleRule(id: RuleId): void }) {
  return (
    <section className="outcome">
      {r.status === 'no-buildable-area' ? (
        <>
          <p className="alert">{r.message}</p>
          {r.emptiedBy.length > 0 && (
            <div className="actions">
              {r.emptiedBy.map((id) => <button key={id} onClick={() => onToggleRule(id)} title={id}>Switch off: {RULES[id].label}</button>)}
            </div>
          )}
        </>
      ) : (
        <dl className="figures">
          <div><dt>Envelope height</dt><dd className="lead">{fmt(r.envelopeHeightM, 1)}<small> m</small></dd></div>
          <div><dt>Storeys</dt><dd>{r.slabs.length}</dd></div>
          <div><dt>Volume</dt><dd>{fmt(r.envelopeVolumeM3)}<small> m³</small></dd></div>
        </dl>
      )}
      {r.stoppedBy === 'max-storeys' && r.slabs.length > 0 && (
        <p className="alert">No switched-on rule limits the height, so the envelope stops at the {r.assumptions.maxStoreys}-storey model limit.</p>
      )}
      {r.warnings.map((w) => <p key={w.code} className="alert">{w.message}</p>)}
      <p className="aside">{prose(r.sizeRegime.explanation)}</p>
    </section>
  )
}

function Budget({ r }: { r: Analysed }) {
  const b = r.budgets
  const uncapped = !Number.isFinite(b.maxGfaM2)
  const scale = Math.max(uncapped ? 0 : b.maxGfaM2, b.envelopeAreaM2, 1)
  const os = b.openSpace
  return (
    <section>
      <h2>Floor area</h2>
      <div className="bars">
        {!uncapped && <Bar label="Allowed" sub={`set by ${b.gfaBindingRuleIds.map((id) => `${id} (${RULES[id].label})`).join(' and ')}`} value={b.maxGfaM2} scale={scale} kind="cap" />}
        <Bar label="Fits in envelope" sub={`${r.slabs.length} storeys of floor plate`} value={b.envelopeAreaM2} scale={scale} kind="envelope" />
      </div>
      <p className="aside">{FLOOR_AREA_BASIS_NOTE} {FAR_BONUS_NOTE}</p>
      <dl className="ledger">
        <div><dt>Plot area</dt><dd>{m2(b.plotAreaM2)}</dd></div>
        <div><dt>P1, zone FAR {r.zone.far} × plot</dt><dd>{m2(b.farCapM2)}</dd></div>
        <div><dt>M33-5, FAR {RULES['M33-5'].params.maxFar} × plot</dt><dd>{m2(b.m33_5CapM2)}</dd></div>
      </dl>

      <h3>Open space required (<Term term="osr">open space ratio, OSR</Term>, and the other open-space rules)</h3>
      <dl className="ledger">
        {os.byRule.map((row) => (
          <div key={row.ruleId} className={os.bindingRuleIds.includes(row.ruleId) ? 'binding' : undefined}>
            <dt>
              <span className="rid">{row.ruleId}</span> {row.basis}
              {os.bindingRuleIds.includes(row.ruleId) && <em> binding</em>}
            </dt>
            <dd>{m2(row.requiredM2)}</dd>
          </div>
        ))}
        <div><dt>Largest ground coverage that leaves it open</dt><dd>{m2(os.maxGroundCoverageM2)}</dd></div>
      </dl>
    </section>
  )
}

function Bar({ label, sub, value, scale, kind }: { label: string; sub: string; value: number; scale: number; kind: 'cap' | 'envelope' }) {
  return (
    <div className={`bar bar-${kind}`}>
      <div className="bar-head"><span>{label}</span><span className="num">{m2(value)}</span></div>
      <div className="bar-track"><div className="bar-fill" style={{ width: `${(value / scale) * 100}%` }} /></div>
      <div className="bar-sub">{sub}</div>
    </div>
  )
}

type Group = { title: string; note?: string; rules: AppliedRule[]; toggle: boolean }

function groupRules(r: Analysed): Group[] {
  const geometric: AppliedRule[] = []
  const budgets: AppliedRule[] = []
  const conditions: AppliedRule[] = []
  const idle: AppliedRule[] = []
  for (const a of r.appliedRules) {
    const k = a.rule.kind
    if (!a.applies) idle.push(a)
    else if (k === 'footprint-offset' || k === 'height-plane') geometric.push(a)
    else if (k === 'area-budget') budgets.push(a)
    else conditions.push(a)
  }
  return [
    { title: 'Rules that shape the envelope', note: 'Switch a rule off to see what it costs. The 3D view updates live.', rules: geometric, toggle: true },
    { title: 'Floor-area and open-space budgets', note: 'Rules without a switch are requirements the tool reports but does not apply to the shape or the budget.', rules: budgets, toggle: true },
    { title: 'Conditions and references', rules: conditions, toggle: false },
    { title: 'Not triggered on this plot', rules: idle, toggle: false },
  ]
}

function Rules({ r, costs, enabled, onToggleRule }: { r: Analysed; costs: Costs | null; enabled: ReadonlySet<RuleId>; onToggleRule(id: RuleId): void }) {
  return (
    <section>
      <h2>Rules applied</h2>
      {groupRules(r).map((g) =>
        g.rules.length === 0 ? null : g.title === 'Not triggered on this plot' ? (
          <details key={g.title} className="rule-group">
            <summary>{g.title} ({g.rules.length})</summary>
            <ul className="rules">{g.rules.map((a) => <RuleRow key={a.rule.id} a={a} r={r} cost={null} costs={costs} toggle={false} on={enabled.has(a.rule.id)} onToggle={onToggleRule} />)}</ul>
          </details>
        ) : (
          <div key={g.title} className="rule-group">
            <h3>{g.title}</h3>
            {g.note && <p className="aside">{g.note}</p>}
            <ul className="rules">
              {g.rules.map((a) => (
                <RuleRow key={a.rule.id} a={a} r={r} cost={costs?.byRule[a.rule.id] ?? null} costs={costs} toggle={g.toggle && !a.rule.sameAs && (a.rule.kind !== 'area-budget' || SWITCHABLE_BUDGET_RULES.has(a.rule.id))} on={enabled.has(a.rule.id)} onToggle={onToggleRule} />
              ))}
            </ul>
          </div>
        ),
      )}
    </section>
  )
}

function RuleRow({ a, r, cost, costs, toggle, on, onToggle }: { a: AppliedRule; r: Analysed; cost: RuleCost | null; costs: Costs | null; toggle: boolean; on: boolean; onToggle(id: RuleId): void }) {
  const { rule } = a
  const geometric = rule.kind === 'footprint-offset' || rule.kind === 'height-plane'
  const value = ruleValue(rule.id, r)
  return (
    <li className={`rule${on ? '' : ' off'}`}>
      <div className="rule-head">
        <span className="rule-label">{rule.label}</span>
        {toggle && (
          <label className="switch" title={on ? `Switch off: ${rule.label}` : `Switch on: ${rule.label}`}>
            <input type="checkbox" checked={on} onChange={() => onToggle(rule.id)} aria-label={`${rule.label} (${rule.id}) on`} />
            <span />
          </label>
        )}
      </div>
      <p className={`badge badge-${rule.status.toLowerCase()}`} title={rule.statusNote}>{STATUS_WORDS[rule.status]}</p>
      {rule.sameAs && <p className="aside">Same numbers as {rule.sameAs}, applied once there.</p>}
      {value && <p className="rule-value">{value}</p>}
      {geometric && !rule.sameAs && <p className="rule-cost">{costText(on, cost, costs)}</p>}
      {rule.statusNote && <p className="aside">{rule.statusNote}</p>}
      <p className="source">
        <a href={rule.source.url} target="_blank" rel="noreferrer" title={rule.source.thai ?? undefined}>{rule.source.document}, {rule.source.clause}</a>
        <span className="rid-small">{rule.id}</span>
      </p>
    </li>
  )
}

function costText(on: boolean, cost: RuleCost | null, costs: Costs | null): string {
  if (!costs) return 'Measuring its cost…'
  if (!cost) return on ? 'No cost on this plot.' : 'Off.'
  const area = cost.floorAreaDeltaM2
  const atLeast = cost.unbounded ? 'at least ' : ''
  const height = cost.heightDeltaM > 0.05 ? ` and ${atLeast}${fmt(cost.heightDeltaM, 1)} m of height` : ''
  if (Math.abs(area) < 0.5 && cost.heightDeltaM <= 0.05) return on ? 'No cost on this plot.' : 'Off. It would cost nothing here.'
  const buildable = Math.abs(cost.buildableDeltaM2) >= 0.5 ? `, ${atLeast}${m2(cost.buildableDeltaM2)} buildable` : ', nothing buildable (the floor-area cap still binds)'
  const body = `${atLeast}${m2(area)} of envelope floor area${buildable}${height}`
  return on ? `Costs ${body}.` : `Off. Switched on, it would cost ${body}.`
}

/** The engine's own figures for a rule on this plot: setbacks per edge, budgets, or an eligibility finding. */
function ruleValue(id: RuleId, r: Analysed): string | null {
  const b = r.budgets
  if (id === 'P1') return `FAR ${r.zone.far} for ${r.zone.label}: ${m2(b.farCapM2)}`
  if (id === 'M33-5') return m2(b.m33_5CapM2)
  if (id === 'P2') return `OSR ${r.zone.osrPercent}% of floor area`
  const os = b.openSpace.byRule.find((row) => row.ruleId === id)
  if (os) return `${m2(os.requiredM2)}: ${os.basis}`
  const el = r.eligibility.find((e) => e.ruleId === id)
  if (el) return `Needs: ${el.requirement}. Here: ${el.finding}.`
  const ground = r.slabs[0]
  const top = r.slabs[r.slabs.length - 1]
  if (!ground) return null
  const at = (slab: typeof ground) => {
    const byDistance = new Map<number, string[]>()
    for (const d of slab.setbacks) {
      if (!d.ruleIds.includes(id) || d.distanceM <= 0) continue
      const key = Math.round(d.distanceM * 100) / 100
      byDistance.set(key, [...(byDistance.get(key) ?? []), edgeName(d.edgeIndex)])
    }
    return [...byDistance].map(([dist, edges]) => `${fmt(dist, 1)} m from ${edges.join(', ')}`).join('; ')
  }
  const g = at(ground)
  const t = top !== ground ? at(top) : ''
  if (!g && !t) return null
  if (!t || t === g) return `Sets ${g} on every storey it governs.`
  return `${g ? `Ground floor: ${g}. ` : ''}Storey ${top.storey}: ${t}.`
}

function Floors({ r }: { r: Analysed }) {
  const b = r.budgets
  const rows = [...r.floorTable].reverse()
  if (rows.length === 0) return null
  return (
    <section>
      <h2>Floor by floor</h2>
      <p className="aside">
        Read as a section: top storey first.{' '}
        {!Number.isFinite(b.maxGfaM2) ? null : b.storeyReachingCap ? `Floors above the line exceed the floor-area cap of ${m2(b.maxGfaM2)}.` : `The envelope never reaches the floor-area cap of ${m2(b.maxGfaM2)}.`}
      </p>
      <div className="floors-scroll">
        <table className="floors">
          <thead>
            <tr><th>Storey</th><th>Top (m)</th><th>Floor plate (m²)</th><th>Running total (m²)</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <FloorRow key={row.storey} row={row} capHere={row.storey === b.storeyReachingCap} capM2={b.maxGfaM2} />
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={2}>Envelope total</td><td>{m2(b.envelopeAreaM2)}</td><td>{m2(r.floorTable[r.floorTable.length - 1].cumulativeAreaM2)}</td></tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function FloorRow({ row, capHere, capM2 }: { row: Analysed['floorTable'][number]; capHere: boolean; capM2: number }) {
  return (
    <>
      {capHere && (
        <tr className="cap-line"><td colSpan={4}>Floor-area cap {m2(capM2)} reached at storey {row.storey}</td></tr>
      )}
      <tr className={row.withinGfaCap ? undefined : 'over'}>
        <td>{row.storey}</td>
        <td>{fmt(row.topZ, 1)}</td>
        <td>{fmt(row.areaM2)}</td>
        <td>{fmt(row.cumulativeAreaM2)}</td>
      </tr>
    </>
  )
}

function Eligibility({ r }: { r: Analysed }) {
  if (r.eligibility.length === 0) return null
  return (
    <section>
      <h2>Eligibility</h2>
      <ul className="checks">
        {r.eligibility.map((e, i) => {
          // A part the engine does not check, or a use allowed without a sourced row, is never shown as a pass.
          const state = STATE_OF[e.result]
          return (
            // A rule can return several lines (P7 has three), so the id alone is not a unique key.
            <li key={`${e.ruleId}#${i}`} className={`check check-${state}`}>
              <span className="check-mark">{CHECK_LABEL[state]}</span>
              <span className="rid">{e.ruleId}</span>
              <p>{e.requirement}</p>
              <p className="aside">{e.finding}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
