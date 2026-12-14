import { useMemo, useState } from 'react'
import { AmbientLight, LightingEffect, _SunLight } from '@deck.gl/core'
import { SolidPolygonLayer } from '@deck.gl/layers'
import type { LonLat } from './types'

export type SunMoment = { month: number; day: number; hour: number }

/** 21 Dec, 15:00: the low winter sun gives Bangkok's longest afternoon shadows. */
export const WORST_CASE: SunMoment = { month: 12, day: 21, hour: 15 }

const BANGKOK_UTC_OFFSET_H = 7
const YEAR = 2026
const RECEIVER_HALF_SIDE_M = 300

/** Epoch ms for a Bangkok wall-clock time, independent of the machine's time zone. */
export const bangkokTimestamp = (m: SunMoment) =>
  Date.UTC(YEAR, m.month - 1, m.day, Math.floor(m.hour) - BANGKOK_UTC_OFFSET_H, Math.round((m.hour % 1) * 60))

/**
 * Sun lighting with shadows for a Bangkok date and time. Pass `effects` to the MapboxOverlay and
 * add `shadowReceiver(centre)` as the lowest deck layer: shadows only land on deck layers, not on the basemap.
 */
export function useSunShadow(initial: SunMoment = WORST_CASE) {
  const [moment, setMoment] = useState<SunMoment>(initial)
  const effects = useMemo(() => {
    const sun = new _SunLight({ timestamp: bangkokTimestamp(moment), color: [255, 250, 240], intensity: 1.1, _shadow: true })
    const ambient = new AmbientLight({ color: [255, 255, 255], intensity: 1.15 })
    const effect = new LightingEffect({ ambient, sun })
    // LightingEffect takes shadowColor as 0–1 fractions, unlike layer colours. 0–255 values wash every lit surface to white.
    effect.shadowColor = [0.11, 0.106, 0.102, 0.34]
    return [effect]
  }, [moment])
  return { moment, setMoment, effects }
}

/** Ground plane that catches shadows. Add it as the lowest deck layer. */
export function shadowReceiver(centre: LonLat) {
  const dLon = RECEIVER_HALF_SIDE_M / (111_320 * Math.cos((centre[1] * Math.PI) / 180))
  const dLat = RECEIVER_HALF_SIDE_M / 110_574
  const [x, y] = centre
  return new SolidPolygonLayer<{ ring: [number, number][] }>({
    id: 'sun-shadow-receiver',
    data: [{ ring: [[x - dLon, y - dLat], [x + dLon, y - dLat], [x + dLon, y + dLat], [x - dLon, y + dLat]] }],
    getPolygon: (d) => d.ring,
    getFillColor: [250, 249, 246, 90],
    parameters: { depthWriteEnabled: false },
  })
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SOLSTICES: { label: string; moment: SunMoment }[] = [
  { label: '21 Dec', moment: { month: 12, day: 21, hour: 15 } },
  { label: '21 Jun', moment: { month: 6, day: 21, hour: 15 } },
]

const fmtHour = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`

export function SunControl({ moment, onChange }: { moment: SunMoment; onChange: (m: SunMoment) => void }) {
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
