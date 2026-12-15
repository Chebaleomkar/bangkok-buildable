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
  const [editing, setEditing] = useState<string | null>(null)
  const groups = groupRoads(p.roads)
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
        {groups.map((g) => {
          const edges = g.edges.map(edgeName).join(', ')
          const open = g.widthM === null || editing === g.key
          return (
            <li key={g.key} className={g.widthM === null ? 'road-chip is-missing' : 'road-chip'}>
              <span className="road-chip-head">
                {g.edges.map((e) => (
                  <span key={e} className="edge-badge" aria-hidden="true">{edgeName(e)}</span>
                ))}
                <span className="road-chip-name">{g.name}</span>
                {g.widthM === null ? (
                  <strong className="road-chip-ask">Road width?</strong>
                ) : (
                  <button
                    type="button"
                    className="road-chip-width"
                    aria-expanded={editing === g.key}
                    aria-label={`${g.name} (edge ${edges}): ${fmt(g.widthM, 1)} m wide. Change the width`}
                    title={g.citation ? `${fmt(g.widthM, 0)} m from the ${g.citation}` : undefined}
                    onClick={() => setEditing(editing === g.key ? null : g.key)}
                  >
                    {fmt(g.widthM, g.widthM % 1 ? 1 : 0)} m
                  </button>
                )}
                <button type="button" className="road-chip-remove" aria-label={`Remove ${g.name} (edge ${edges}) from road sides`} title="Remove from road sides" onClick={() => g.edges.forEach(p.onToggleRoad)}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                </button>
              </span>
              {open && (
                <span className="quick-widths" role="group" aria-label={`Width of ${g.name}`}>
                  {QUICK_WIDTHS_M.map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={g.widthM === w}
                      onClick={() => {
                        g.edges.forEach((e) => p.onWidth(e, w))
                        setEditing(null)
                      }}
                    >
                      {w} m
                    </button>
                  ))}
                  <OtherWidth onCommit={(w) => { g.edges.forEach((e) => p.onWidth(e, w)); setEditing(null) }} />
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

type RoadGroup = { key: string; name: string; edges: number[]; widthM: number | null; citation: string | null }

/**
 * Road sides grouped by the road they face, so one answer sets the width of every edge on the same road; the
 * unnamed ones share one chip (Settings sets an edge on its own). A group's width is its edges' width while
 * they agree, else null (asked again).
 */
function groupRoads(roads: readonly (readonly [number, RoadMark])[]): RoadGroup[] {
  const byKey = new Map<string, { name: string; marks: [number, RoadMark][] }>()
  for (const [edge, r] of roads) {
    const name = r.hint?.name ?? null
    const key = name ?? 'unnamed'
    const g = byKey.get(key) ?? { name: name ?? 'Unnamed roads', marks: [] }
    g.marks.push([edge, r])
    byKey.set(key, g)
  }
  return [...byKey].map(([key, g]) => {
    const widths = new Set(g.marks.map(([, r]) => r.widthM))
    const widthM = widths.size === 1 ? g.marks[0][1].widthM : null
    return { key, name: g.name, edges: g.marks.map(([e]) => e), widthM, citation: g.marks[0][1].hint?.source?.citation ?? null }
  })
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
