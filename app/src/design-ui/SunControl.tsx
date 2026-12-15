import type { SunMoment } from './sun'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The solstices and equinoxes, at 15:00: the year's shadow extremes and the two in-between days. */
const SOLSTICES: { label: string; moment: SunMoment }[] = [
  { label: '21 Dec', moment: { month: 12, day: 21, hour: 15 } },
  { label: '21 Mar', moment: { month: 3, day: 21, hour: 15 } },
  { label: '21 Jun', moment: { month: 6, day: 21, hour: 15 } },
  { label: '21 Sep', moment: { month: 9, day: 21, hour: 15 } },
]

const fmtHour = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`

type Props = {
  moment: SunMoment
  onChange: (m: SunMoment) => void
  /** Back to the real Bangkok time. */
  onNow?: () => void
  /** Sweep the sun across the day; `playing` while it runs (the same button stops it). */
  onPlay?: () => void
  playing?: boolean
}

export function SunControl({ moment, onChange, onNow, onPlay, playing = false }: Props) {
  return (
    <fieldset className="dui dui-sun">
      <legend>Sun and shadow, Bangkok time</legend>
      <div className="dui-sun-row">
        <label>
          <span className="dui-sun-label">Date</span>
          <select value={moment.month} onChange={(e) => onChange({ ...moment, month: +e.target.value })}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{moment.day} {m}</option>)}
          </select>
        </label>
        <label className="dui-sun-time">
          <span className="dui-sun-label">Time <output>{fmtHour(moment.hour)}</output></span>
          <input type="range" min={7} max={18} step={0.25} value={moment.hour} onChange={(e) => onChange({ ...moment, hour: +e.target.value })} />
        </label>
      </div>
      {(onNow || onPlay) && (
        <div className="dui-sun-presets">
          {onNow && <button type="button" onClick={onNow}>Back to now</button>}
          {onPlay && (
            <button type="button" onClick={onPlay} aria-pressed={playing}>
              {playing ? 'Stop' : 'Play the day'}
            </button>
          )}
        </div>
      )}
      <div className="dui-sun-presets">
        {SOLSTICES.map((s) => (
          <button key={s.label} type="button" onClick={() => onChange(s.moment)} aria-pressed={s.moment.month === moment.month && s.moment.hour === moment.hour}>
            {s.label}, 15:00
          </button>
        ))}
      </div>
    </fieldset>
  )
}
