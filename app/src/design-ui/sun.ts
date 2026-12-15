import { SolidPolygonLayer } from '@deck.gl/layers'
import type { LonLat, ViewVolume } from './types'

export type SunMoment = { month: number; day: number; hour: number }

/** 21 Dec, 15:00: the low winter sun gives Bangkok's longest afternoon shadows. */
export const WORST_CASE: SunMoment = { month: 12, day: 21, hour: 15 }

const BANGKOK_UTC_OFFSET_H = 7

/** The day the sun control covers: 07:00 to 18:00, when Bangkok's shadows say something. */
export const DAY_START_H = 7
export const DAY_END_H = 18

/**
 * Now, as Bangkok wall-clock time (UTC+7, whatever the machine's time zone), to the quarter hour and held
 * inside the day: before 07:00 shows 07:00, after 18:00 shows 18:00.
 */
export function bangkokNow(at: Date = new Date()): SunMoment {
  const local = new Date(at.getTime() + BANGKOK_UTC_OFFSET_H * 3_600_000)
  const hour = Math.round((local.getUTCHours() + local.getUTCMinutes() / 60) * 4) / 4
  return { month: local.getUTCMonth() + 1, day: local.getUTCDate(), hour: Math.min(DAY_END_H, Math.max(DAY_START_H, hour)) }
}
const YEAR = 2026
/** Below this the shadows run off the map and say nothing useful. */
const MIN_ALTITUDE_DEG = 2
/** Opaque shade colour: the blend takes the darker of this and the ground. */
const SHADE: [number, number, number, number] = [196, 195, 190, 255]

/** Epoch ms for a Bangkok wall-clock time, independent of the machine's time zone. */
export const bangkokTimestamp = (m: SunMoment) =>
  Date.UTC(YEAR, m.month - 1, m.day, Math.floor(m.hour) - BANGKOK_UTC_OFFSET_H, Math.round((m.hour % 1) * 60))

const RAD = Math.PI / 180

/** Solar altitude and azimuth (clockwise from north), NOAA low-precision formulae, good to about 0.5°. */
export function sunPosition(timestampMs: number, at: LonLat): { altitudeDeg: number; azimuthDeg: number } {
  const days = timestampMs / 86_400_000 + 2440587.5 - 2451545.0
  const g = (357.529 + 0.98560028 * days) * RAD
  const q = 280.459 + 0.98564736 * days
  const lambda = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const epsilon = (23.439 - 0.00000036 * days) * RAD
  const declination = Math.asin(Math.sin(epsilon) * Math.sin(lambda))
  const rightAscension = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda))
  const gmstHours = (18.697374558 + 24.06570982441908 * days) % 24
  const hourAngle = (gmstHours * 15 + at[0]) * RAD - rightAscension
  const lat = at[1] * RAD
  const altitude = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle))
  const azimuth = Math.atan2(-Math.sin(hourAngle), Math.tan(declination) * Math.cos(lat) - Math.sin(lat) * Math.cos(hourAngle))
  return { altitudeDeg: altitude / RAD, azimuthDeg: ((azimuth / RAD) % 360 + 360) % 360 }
}

type Ring = [number, number][]

/**
 * Ground shadows of prisms, projected along the sun ray. Each prism gives its footprint at the base
 * and top offsets plus one quad per wall; together they cover the exact shadow. They blend with
 * `min`, so the result is min(ground, shade): overlapping pieces shade once, and ground already
 * darker than the shade (roads, other shadows) is left as it is.
 */
export function sunShadowLayer(casters: readonly ViewVolume[], moment: SunMoment, layerProps: { beforeId?: string; id?: string } = {}) {
  const pieces: Ring[] = []
  const origin = casters[0]?.polygon[0]
  if (origin) {
    const { altitudeDeg, azimuthDeg } = sunPosition(bangkokTimestamp(moment), origin)
    if (altitudeDeg > MIN_ALTITUDE_DEG) {
      const perMetre = 1 / Math.tan(altitudeDeg * RAD)
      const kx = 1 / (111_320 * Math.cos(origin[1] * RAD))
      const ky = 1 / 110_574
      const dx = -Math.sin(azimuthDeg * RAD) * perMetre * kx
      const dy = -Math.cos(azimuthDeg * RAD) * perMetre * ky
      const at = (p: LonLat, h: number): [number, number] => [p[0] + dx * h, p[1] + dy * h]
      for (const v of casters) {
        const ring = v.polygon
        pieces.push(ring.map((p) => at(p, v.baseZ)), ring.map((p) => at(p, v.topZ)))
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length]!
          pieces.push([at(p, v.baseZ), at(q, v.baseZ), at(q, v.topZ), at(p, v.topZ)])
        })
      }
    }
  }
  return new SolidPolygonLayer<Ring>({
    id: 'sun-shadows',
    ...layerProps,
    data: pieces,
    getPolygon: (r) => r,
    getFillColor: SHADE,
    // The min blend needs full opacity: deck's default 0.8 left the shade invisible over the basemap.
    opacity: 1,
    updateTriggers: { getPolygon: [moment.month, moment.day, moment.hour] },
    parameters: { depthWriteEnabled: false, blend: true, blendColorOperation: 'min', blendAlphaOperation: 'max' },
  })
}
