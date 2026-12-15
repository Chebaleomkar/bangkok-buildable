import { memo } from 'react'
import { FAR_BONUS_NOTE, FLOOR_AREA_BASIS_NOTE, RULES, type AppliedRule, type RuleCost, type RuleId } from '@engine'
import type { Costs, ShownResult } from './engineBridge'
import { edgeName } from './theme'
import { ruleLinks, sourceLine } from './sources'
import { fmt, prose, calm } from './format'
import { capital, shortName, STATUS_WORDS, SWITCHABLE_BUDGET_RULES } from './wording'
import { Term } from './Glossary'

type Analysed = Exclude<ShownResult, { status: 'invalid' }>

type Props = {
  /** The answer tab (outcome, budget, floors) or the rules tab (switches, costs, eligibility). */
  part: 'answer' | 'rules'
  result: ShownResult | null
  error: string | null
  defaults: { edge: number; widthM: number; origin: 'estimate' | 'sourced' }[]
  costs: Costs | null
  enabled: ReadonlySet<RuleId>
  onToggleRule(id: RuleId): void
  /** A reshape drag is in progress: the answer shown is from before it. */
  updating?: boolean
  /** Show a rule's marker on the model (rules that have one), and which rule is shown. */
  onShowRule?: (id: RuleId) => void
  shownRule?: RuleId | null
}

/** Eligibility lines are coloured by the engine's `result`, never by `pass` (which is true for anything not failing). */
const STATE_OF = { PASS: 'pass', FAIL: 'fail', UNVERIFIED: 'unverified', NOT_CHECKED: 'unchecked' } as const

const CHECK_LABEL = { pass: 'Pass', fail: 'Fail', unverified: 'Unverified', unchecked: 'Not checked' } as const

const m2 = (n: number) => `${fmt(n)} m²`

export const Results = memo(function Results({ part, result, error, defaults, costs, enabled, onToggleRule, updating, onShowRule, shownRule = null }: Props) {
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
  if (!result) {
    return (
      <div className="results skeleton" role="status" aria-label="Measuring">
        <i /><i /><i />
      </div>
    )
  }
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
      {part === 'answer' ? (
        <>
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
          <Floors r={result} />
        </>
      ) : (
        <>
          <Rules r={result} costs={costs} enabled={enabled} onToggleRule={onToggleRule} onShowRule={onShowRule} shownRule={shownRule} />
          <Eligibility r={result} />
        </>
      )}
    </div>
  )
})

function Outcome({ r, onToggleRule }: { r: Analysed; onToggleRule(id: RuleId): void }) {
  return (
    <section className="outcome">
      {r.status === 'no-buildable-area' ? (
        <>
          <p className="alert">{r.message}</p>
          {r.emptiedBy.length > 0 && (
            <div className="actions">
              {r.emptiedBy.map((id) => <button key={id} onClick={() => onToggleRule(id)} data-rule={id}>Switch off: {RULES[id].label}</button>)}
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
      {/* With a headline, the answer card shows the warnings; with no buildable area, they show here. */}
      {r.status !== 'ok' && r.warnings.map((w) => <p key={w.code} className="alert">{w.message}</p>)}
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
        {!uncapped && <Bar label="Allowed" sub={`set by ${b.gfaBindingRuleIds.map((id) => RULES[id].label.toLowerCase()).join(' and ')}`} value={b.maxGfaM2} scale={scale} kind="cap" />}
        <Bar label="Fits in envelope" sub={`${r.slabs.length} storeys of floor plate`} value={b.envelopeAreaM2} scale={scale} kind="envelope" />
      </div>
      <p className="aside">{FLOOR_AREA_BASIS_NOTE} {FAR_BONUS_NOTE}</p>
      <dl className="ledger">
        <div><dt>Plot area</dt><dd>{m2(b.plotAreaM2)}</dd></div>
        <div><dt>Zone limit, {fmt(r.zone.far)} times the plot area</dt><dd>{m2(b.farCapM2)}</dd></div>
        <div><dt>High-rise limit, {fmt(RULES['M33-5'].params.maxFar)} times the plot area</dt><dd>{m2(b.m33_5CapM2)}</dd></div>
      </dl>

      <h3>Open space required (<Term term="osr">open space ratio, OSR</Term>, and the other open-space rules)</h3>
      <dl className="ledger">
        {os.byRule.map((row) => (
          <div key={row.ruleId} className={os.bindingRuleIds.includes(row.ruleId) ? 'binding' : undefined}>
            <dt>
              <span className="rid" data-rule={row.ruleId}>{capital(shortName(row.ruleId, RULES[row.ruleId].label))}</span> {prose(row.basis)}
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

type Group = { title: string; note?: string; rules: AppliedRule[]; toggle: boolean; collapsed?: true }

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
    { title: 'Not triggered on this plot', rules: idle, toggle: false, collapsed: true },
  ]
}

function Rules({ r, costs, enabled, onToggleRule, onShowRule, shownRule }: { r: Analysed; costs: Costs | null; enabled: ReadonlySet<RuleId>; onToggleRule(id: RuleId): void; onShowRule?: (id: RuleId) => void; shownRule: RuleId | null }) {
  // The rules drawn on the model (ruleGeometry): those rows get "Show on the model".
  const marked = new Set(costs?.markers.flatMap((m) => [m.ruleId, ...(m.kind === 'ground-line' ? m.alsoRuleIds : [])]) ?? [])
  const show = (id: RuleId) => (onShowRule && marked.has(id) ? { onShow: onShowRule, shown: shownRule === id } : null)
  return (
    <section>
      <h2>Rules applied</h2>
      {groupRules(r).map((g) =>
        g.rules.length === 0 ? null : g.collapsed ? (
          <details key={g.title} className="rule-group">
            <summary>{g.title} ({g.rules.length})</summary>
            <ul className="rules">{g.rules.map((a) => <RuleRow key={a.rule.id} a={a} r={r} cost={null} costs={costs} toggle={false} on={enabled.has(a.rule.id)} onToggle={onToggleRule} marker={show(a.rule.id)} />)}</ul>
          </details>
        ) : (
          <div key={g.title} className="rule-group">
            <h3>{g.title}</h3>
            {g.note && <p className="aside">{g.note}</p>}
            <ul className="rules">
              {g.rules.map((a) => (
                <RuleRow key={a.rule.id} a={a} r={r} cost={costs?.byRule[a.rule.id] ?? null} costs={costs} toggle={g.toggle && !a.rule.sameAs && (a.rule.kind !== 'area-budget' || SWITCHABLE_BUDGET_RULES.has(a.rule.id))} on={enabled.has(a.rule.id)} onToggle={onToggleRule} marker={show(a.rule.id)} />
              ))}
            </ul>
          </div>
        ),
      )}
    </section>
  )
}

function RuleRow({ a, r, cost, costs, toggle, on, onToggle, marker = null }: { a: AppliedRule; r: Analysed; cost: RuleCost | null; costs: Costs | null; toggle: boolean; on: boolean; onToggle(id: RuleId): void; marker?: { onShow: (id: RuleId) => void; shown: boolean } | null }) {
  const { rule } = a
  const geometric = rule.kind === 'footprint-offset' || rule.kind === 'height-plane'
  const value = ruleValue(rule.id, r)
  const links = ruleLinks(rule.id)
  return (
    <li className={`rule${on ? '' : ' off'}${marker?.shown ? ' is-shown' : ''}`} data-rule={rule.id}>
      <div className="rule-head">
        <span className="rule-label">{rule.label}</span>
        {toggle && (
          <label className="switch" title={on ? `Switch off: ${rule.label}` : `Switch on: ${rule.label}`}>
            <input type="checkbox" checked={on} onChange={() => onToggle(rule.id)} aria-label={`${rule.label}: on`} />
            <span />
          </label>
        )}
      </div>
      <p className={`badge badge-${rule.status.toLowerCase()}`} title={rule.statusNote && calm(rule.statusNote)}>{STATUS_WORDS[rule.status]}</p>
      {rule.sameAs && <p className="aside">Same numbers as “{RULES[rule.sameAs].label}”, applied once there.</p>}
      {value && <p className="rule-value">{value}</p>}
      {marker && (
        <button type="button" className="link rule-show" aria-pressed={marker.shown} onClick={() => marker.onShow(rule.id)}>
          {marker.shown ? 'Shown on the model' : 'Show on the model'}
        </button>
      )}
      {geometric && !rule.sameAs && <p className="rule-cost">{costText(on, cost, costs)}</p>}
      {rule.statusNote && <p className="aside">{calm(rule.statusNote)}</p>}
      <p className="source">
        <a href={links.official ?? rule.source.url} target="_blank" rel="noreferrer">{sourceLine(rule.id)}</a>
        {links.archive && <a className="archive" href={links.archive.url} target="_blank" rel="noreferrer" title={links.archive.label}>archived copy</a>}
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
  if (id === 'P1') return `${fmt(r.zone.far)} times the plot area in ${r.zone.label}: ${m2(b.farCapM2)}`
  if (id === 'M33-5') return m2(b.m33_5CapM2)
  if (id === 'P2') return `${r.zone.osrPercent}% of total floor area`
  const os = b.openSpace.byRule.find((row) => row.ruleId === id)
  if (os) return `${m2(os.requiredM2)}: ${prose(os.basis)}`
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
            <li key={`${e.ruleId}#${i}`} className={`check check-${state}`} data-rule={e.ruleId}>
              <span className="check-mark">{CHECK_LABEL[state]}</span>

              <p>{e.requirement}</p>
              <p className="aside">{e.finding}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
