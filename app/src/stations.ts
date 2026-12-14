import stationsRaw from '../../research/site/stations.geojson?raw'
import { fromUtm, toUtm, type Pt } from './geo'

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

const PREFIX: Record<string, string> = { 'BTS Sukhumvit Line': 'BTS', 'MRT Blue Line': 'MRT', 'Airport Rail Link (ARL)': 'ARL' }
export const stationLabel = (s: StationMatch) => `${PREFIX[s.line] ?? s.line} ${s.name} ${s.approximate ? 'station area' : 'platform'}`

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

function inside(p: Pt, ring: Pt[]): boolean {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

/** Shortest straight line between two polygons on the UTM plane: boundary to boundary, 0 when they overlap. */
function between(a: Pt[], b: Pt[]): { d: number; pa: Pt; pb: Pt } {
  if (a.some((p) => inside(p, b))) {
    const p = a.find((q) => inside(q, b))!
    return { d: 0, pa: p, pb: p }
  }
  if (b.some((p) => inside(p, a))) {
    const p = b.find((q) => inside(q, a))!
    return { d: 0, pa: p, pb: p }
  }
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
  let best: (StationMatch & { d: number }) | null = null
  for (const s of STATIONS) {
    const { d, pa, pb } = between(utm, s.ring)
    if (!best || d < best.d) best = { name: s.name, line: s.line, approximate: s.approximate, distanceM: d, from: fromUtm(pa), to: fromUtm(pb), d }
  }
  if (!best || best.d > COVERAGE_M) return null
  return { name: best.name, line: best.line, approximate: best.approximate, distanceM: best.d, from: best.from, to: best.to }
}
