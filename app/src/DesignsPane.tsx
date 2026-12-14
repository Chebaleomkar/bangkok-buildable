import { memo } from 'react'
import { AreaStatement, Checklist, DesignCards, SunControl, type DesignView } from './design-ui'
import type { SunMoment } from './design-ui/sun'
import type { DesignsState } from './designs'
import type { Gate } from './gate'

type Props = {
  gate: Gate
  /** A newer input is being worked on; the designs shown are for the previous one. */
  updating: boolean
  state: DesignsState | null
  designs: DesignView[]
  selected: DesignView | null
  focusedLineId: string | null
  moment: SunMoment
  onSelect: (id: string) => void
  onFocusLine: (lineId: string) => void
  onMoment: (m: SunMoment) => void
}

export const DesignsPane = memo(function DesignsPane(p: Props) {
  if (p.gate !== 'ready') {
    return (
      <section className="designs">
        <p className="prompt">
          {p.gate === 'unmodelled-zone'
            ? 'No concept designs for land outside the zones the tool models. See the note at the top of this panel.'
            : 'Concept designs need a plot, a road edge and its width. Finish steps 1 and 2 above.'}
        </p>
      </section>
    )
  }
  if (!p.state) {
    return (
      <section className="designs">
        <p className="aside">Generating designs inside the envelope…</p>
      </section>
    )
  }
  if (p.state.state === 'failed') {
    return (
      <section className="designs">
        <p className="alert">The design generator failed: {p.state.message}</p>
      </section>
    )
  }
  if (!p.selected) {
    return (
      <section className="designs">
        <p className="aside">No concept design fits this envelope.</p>
      </section>
    )
  }
  return (
    <div className={p.updating ? 'designs-pane is-updating' : 'designs-pane'} aria-busy={p.updating}>
      {p.updating && <p className="updating-note" role="status">Updating the designs for your latest change…</p>}
      <DesignCards designs={p.designs} selectedId={p.selected.id} onSelect={p.onSelect} />
      <AreaStatement design={p.selected} />
      <Checklist design={p.selected} focusedLineId={p.focusedLineId} onFocusFinding={p.onFocusLine} />
      <section className="designs-sun">
        <SunControl moment={p.moment} onChange={p.onMoment} />
      </section>
    </div>
  )
})
