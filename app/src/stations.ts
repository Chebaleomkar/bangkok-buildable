import stationsRaw from '../../research/site/stations.geojson?raw'
import { fromUtm, pointInRing, toUtm, type Pt } from './geo'

type Feature = {
  geometry: { type: 'Polygon'; coordinates: Pt[][] }
  properties: { name_en: string; line: string; geometry_kind: 'platform' | 'station-area' }
}
const DATA = JSON.parse(stationsRaw) as { metadata: { source: string }; features: Feature[] }

/** The research snapshot covers stations within this distance of the demo plot; past it, the data says nothing. */
const COVERAGE_M = 1500

/** "14 Dec 2026", from the snapshot date in the file's source note. */
export const STATIONS_DATE = (() => {
  const m = /(\d{4})-(\d{2})-(\d{2})T/.exec(DATA.metadata.source)
  if (!m) return 'date unknown'
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
})()

export type StationMatch = {
  name: string
  line: string
  /** A station-area is a hull of the station node and entrances, where the underground platform is not mapped. */
  approximate: boolean
  distanceM: number
  /** Nearest points, plot side and station side, lon/lat. */
  from: Pt
  to: Pt
}

const PREFIX: Record<string, string> = { 'BTS Sukhumvit Line': 'BTS', 'MRT Blue Line': 'MRT', 'Airport Rail Link (ARL)': 'Airport Rail Link' }
/** The line as a user reads it, from the data: "BTS", "MRT", "Airport Rail Link", or the data's own name. */
export const lineName = (line: string) => PREFIX[line] ?? line
/** BTS and MRT stations count for the 500 m rule; whether another line does is not settled. */
export const isMassTransit = (line: string) => line.startsWith('BTS') || line.startsWith('MRT')
export const stationLabel = (s: StationMatch) => `${lineName(s.line)} ${s.name} ${s.approximate ? 'station area' : 'platform'}`

const STATIONS = DATA.features.map((f) => ({
  name: f.properties.name_en,
  line: f.properties.line,
  approximate: f.properties.geometry_kind !== 'platform',
  ring: f.geometry.coordinates[0].slice(0, -1).map(toUtm),
}))

function nearestOnSegment(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  return [a[0] + t * dx, a[1] + t * dy]
}

/** Shortest straight line between two polygons on the UTM plane: boundary to boundary, 0 when they overlap. */
function between(a: Pt[], b: Pt[]): { d: number; pa: Pt; pb: Pt } {
  const overlap = a.find((p) => pointInRing(p, b)) ?? b.find((p) => pointInRing(p, a))
  if (overlap) return { d: 0, pa: overlap, pb: overlap }
  let best = { d: Infinity, pa: a[0], pb: b[0] }
  const scan = (pts: Pt[], ring: Pt[], flip: boolean) => {
    for (const p of pts) {
      for (let i = 0; i < ring.length; i++) {
        const q = nearestOnSegment(p, ring[i], ring[(i + 1) % ring.length])
        const d = Math.hypot(p[0] - q[0], p[1] - q[1])
        if (d < best.d) best = flip ? { d, pa: q, pb: p } : { d, pa: p, pb: q }
      }
    }
  }
  scan(a, b, false)
  scan(b, a, true)
  return best
}

/** The nearest mapped station to the plot, or null when none lies inside the data's coverage. */
export function nearestStation(plot: Pt[]): StationMatch | null {
  const utm = plot.map(toUtm)
  let best: { station: (typeof STATIONS)[number]; d: number; pa: Pt; pb: Pt } | null = null
  for (const station of STATIONS) {
    const line = between(utm, station.ring)
    if (!best || line.d < best.d) best = { station, ...line }
  }
  if (!best || best.d > COVERAGE_M) return null
  const { station, d, pa, pb } = best
  return { name: station.name, line: station.line, approximate: station.approximate, distanceM: d, from: fromUtm(pa), to: fromUtm(pb) }
}
