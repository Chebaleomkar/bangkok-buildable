import { useState } from 'react'
import type { BuildingType } from '@engine'
import type { RoadMark } from './plotModel'
import type { Gate } from './gate'
import { edgeName } from './theme'
import { fmt } from './format'

/** One-tap road widths. The tool never guesses one: a side with no sourced width waits for the user's pick. */
const QUICK_WIDTHS_M = [6, 8, 10, 12, 18, 30] as const

const TYPES: { id: BuildingType; label: string }[] = [
  { id: 'condo', label: 'Condo' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'office', label: 'Office' },
]

/** A road side the map shows beside the plot that is not marked yet. */
export type RoadOffer = { edge: number; name: string | null }

type Props = {
  gate: Gate
  roads: readonly (readonly [number, RoadMark])[]
  offers: readonly RoadOffer[]
  buildingType: BuildingType
  onBuildingType: (t: BuildingType) => void
  onWidth: (edge: number, widthM: number | null) => void
  onToggleRoad: (edge: number) => void
}

/**
 * The answer screen's inputs, as chips: the building type, and each road side with its width. A side with
 * no width shows "Road width?" and the quick picks; the answer waits until it is set.
 */
export function AnswerInputs(p: Props) {
  const [editing, setEditing] = useState<number | null>(null)
  return (
    <section className="answer-inputs" aria-label="Your plot">
      <div className="segmented chips" role="radiogroup" aria-label="Building type">
        {TYPES.map((t) => {
          const on = p.buildingType === t.id
          return (
            <button key={t.id} type="button" role="radio" aria-checked={on} className={on ? 'on' : undefined} onClick={() => p.onBuildingType(t.id)}>
              {t.label}
            </button>
          )
        })}
      </div>
      <ul className="road-chips" aria-label="Road sides">
        {p.roads.map(([edge, r]) => {
          const name = r.hint?.name ?? 'Road'
          const open = r.widthM === null || editing === edge
          return (
            <li key={edge} className={r.widthM === null ? 'road-chip is-missing' : 'road-chip'}>
              <span className="road-chip-head">
                <span className="edge-badge" aria-hidden="true">{edgeName(edge)}</span>
                <span className="road-chip-name">{name}</span>
                {r.widthM === null ? (
                  <strong className="road-chip-ask">Road width?</strong>
                ) : (
                  <button
                    type="button"
                    className="road-chip-width"
                    aria-expanded={editing === edge}
                    aria-label={`Edge ${edgeName(edge)}, ${name}: ${fmt(r.widthM, 1)} m wide. Change the width`}
                    title={r.origin === 'sourced' && r.hint?.source ? `${fmt(r.widthM, 0)} m from the ${r.hint.source.citation}` : undefined}
                    onClick={() => setEditing(editing === edge ? null : edge)}
                  >
                    {fmt(r.widthM, r.widthM % 1 ? 1 : 0)} m
                  </button>
                )}
                <button type="button" className="road-chip-remove" aria-label={`Edge ${edgeName(edge)} does not face a road`} title="Not a road side" onClick={() => p.onToggleRoad(edge)}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                </button>
              </span>
              {open && (
                <span className="quick-widths" role="group" aria-label={`Width of the road at edge ${edgeName(edge)}`}>
                  {QUICK_WIDTHS_M.map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={r.widthM === w}
                      onClick={() => {
                        p.onWidth(edge, w)
                        setEditing(null)
                      }}
                    >
                      {w} m
                    </button>
                  ))}
                  <OtherWidth onCommit={(w) => { p.onWidth(edge, w); setEditing(null) }} />
                </span>
              )}
            </li>
          )
        })}
        {p.offers.map((o) => (
          <li key={`offer-${o.edge}`}>
            <button type="button" className="road-offer" onClick={() => p.onToggleRoad(o.edge)}>
              + <span className="edge-badge" aria-hidden="true">{edgeName(o.edge)}</span> {o.name ?? 'Road'}
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">
        {p.gate === 'no-road'
          ? 'Which side faces a road? Tap that edge on the map.'
          : p.gate === 'no-width'
            ? 'Pick the road width to see the answer.'
            : 'Tap a plot edge on the map to add or remove a road side.'}
      </p>
    </section>
  )
}

/** A width the quick picks don't cover, in metres; committed on Enter or when the field loses focus. */
function OtherWidth({ onCommit }: { onCommit: (w: number) => void }) {
  const [text, setText] = useState('')
  const commit = () => {
    const w = Number(text)
    if (text !== '' && w >= 1 && w <= 200) onCommit(w)
  }
  return (
    <input
      type="number"
      inputMode="decimal"
      min={1}
      max={200}
      step={0.5}
      name="road-width"
      autoComplete="off"
      placeholder="Other…"
      aria-label="Other width, metres"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  )
}
