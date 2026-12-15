import { useState } from 'react'
import { Popover } from './Popover'
import { NumberField } from './NumberField'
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
  /** The plot's area, for the line's first part, and its "Edit outline" action. */
  plotAreaM2: number | null
  onEditOutline: () => void
}

const Chevron = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6l4 4 4-4" /></svg>
)

/**
 * The answer's inputs as one line under the number: "Condo · Sukhumvit Road 31 m · + Soi Sukhumvit 17".
 * Each part opens a small card to change it. A road with no width says "width?" and its card opens by itself;
 * the answer waits until it is set.
 */
export function AnswerInputs(p: Props) {
  const groups = groupRoads(p.roads)
  const typeLabel = TYPES.find((t) => t.id === p.buildingType)?.label ?? 'Condo'
  const firstMissing = groups.find((g) => g.widthM === null)?.key
  return (
    <section className="input-line" aria-label="Your plot">
      <p className="input-line-row">
        {p.plotAreaM2 !== null && (
          <span className="line-item">
            <button type="button" className="line-part" onClick={p.onEditOutline} aria-label={`Plot of ${fmt(p.plotAreaM2, 0)} m². Edit its outline`}>
              {fmt(p.plotAreaM2, 0)} m² plot
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10.5 2.5l3 3-8 8H2.5v-3z" /></svg>
            </button>
            <span className="line-dot" aria-hidden="true">·</span>
          </span>
        )}
        <Popover className="line-part" label={<>{typeLabel}<Chevron /></>} ariaLabel={`Building type: ${typeLabel}. Change it`}>
          {(close) => (
            <span className="segmented chips" role="radiogroup" aria-label="Building type">
              {TYPES.map((t) => {
                const on = p.buildingType === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={on ? 'on' : undefined}
                    onClick={() => {
                      p.onBuildingType(t.id)
                      close()
                    }}
                  >
                    {t.label}
                  </button>
                )
              })}
            </span>
          )}
        </Popover>
        {groups.map((g) => {
          const edges = g.edges.map(edgeName).join(', ')
          const width = g.widthM === null ? 'width?' : `${fmt(g.widthM, g.widthM % 1 ? 1 : 0)} m`
          return (
            <span key={g.key} className="line-item">
              <span className="line-dot" aria-hidden="true">·</span>
              <Popover
                className={g.widthM === null ? 'line-part is-missing' : 'line-part'}
                defaultOpen={g.key === firstMissing}
                label={<>{g.name} <strong>{width}</strong></>}
                ariaLabel={`${g.name} (edge ${edges}): ${g.widthM === null ? 'width not set' : `${width} wide`}. Change it`}
                title={g.citation ? `${width} from the ${g.citation}` : undefined}
              >
                {(close) => (
                  <span className="width-card">
                    <span className="width-card-title">{g.name}: width in metres <span className="width-card-edges">edge {edges}</span></span>
                    <WidthRow
                      value={g.widthM}
                      label={`Width of ${g.name}`}
                      onPick={(w, done) => {
                        g.edges.forEach((e) => p.onWidth(e, w))
                        if (done) close()
                      }}
                    />
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        g.edges.forEach(p.onToggleRoad)
                        close()
                      }}
                    >
                      Remove this road side
                    </button>
                  </span>
                )}
              </Popover>
            </span>
          )
        })}
        {p.offers.map((o) => (
          <span key={`offer-${o.edge}`} className="line-item">
            <span className="line-dot" aria-hidden="true">·</span>
            <button type="button" className="line-part is-offer" onClick={() => p.onToggleRoad(o.edge)} aria-label={`Add ${o.name ?? 'the unnamed road'} at edge ${edgeName(o.edge)} as a road side`}>
              + {o.name ?? 'Unnamed road'}
            </button>
          </span>
        ))}
      </p>
      {p.gate === 'no-road' && <p className="hint">Which side faces a road? Tap that edge on the map.</p>}
    </section>
  )
}

/** The quick widths as one segmented row, and "Other" for a stepper. */
function WidthRow({ value, label, onPick }: { value: number | null; label: string; onPick: (w: number, done: boolean) => void }) {
  const quick = value !== null && (QUICK_WIDTHS_M as readonly number[]).includes(value)
  const [other, setOther] = useState(value !== null && !quick)
  return (
    <span className="width-row">
      <span className="segmented chips" role="radiogroup" aria-label={label}>
        {QUICK_WIDTHS_M.map((w) => (
          <button key={w} type="button" role="radio" aria-checked={value === w && !other} className={value === w && !other ? 'on' : undefined} onClick={() => onPick(w, true)}>
            {w}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={other} className={other ? 'on' : undefined} onClick={() => setOther(true)}>
          Other
        </button>
      </span>
      {other && <NumberField value={value} min={1} max={200} step={0.5} label={label} onCommit={(w) => w !== null && onPick(w, false)} />}
    </span>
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
