import { toUtm, type Pt } from './geo'
import type { Highway } from './sites'

/** What OSM says about the road beside an edge. Never a compliance value: only a hint or a labelled estimate. */
export type RoadHint = {
  name: string | null
  lanes: number | null
  oneway: boolean
  offsetM: number
  /** A prefill for the width: a sourced figure for a known road, else a lanes estimate on a two-way road. */
  estimateM: number | null
  source: SourcedRow | null
}

/** Road widths with a citation (RULES.md §4). Site data, not regulation; the user can always override. */
type SourcedRow = { rowM: number; citation: string; url: string }
const SOURCED_ROWS: { name: RegExp; row: SourcedRow }[] = [
  {
    name: /^(Sukhumvit Road|ถนนสุขุมวิท)$/i,
    row: {
      rowM: 31,
      citation: 'Bangkok city road report 2023',
      url: 'https://webportal.bangkok.go.th/public/user_files_editor/354/%E0%B8%B7study/67/3.%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%81%E0%B8%B2%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%9E%E0%B8%96%E0%B8%99%E0%B8%99%E0%B9%83%E0%B8%99%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3%20.pdf',
    },
  },
]
const sourcedRow = (road: Highway) => SOURCED_ROWS.find((k) => road.name && k.name.test(road.name))?.row ?? null

/** A plot edge the user marked as facing a public road. `widthM` null means the user still has to enter it. */
export type RoadMark = { widthM: number | null; origin: 'typed' | 'estimate' | 'sourced' | 'empty'; hint: RoadHint | null }

export type PlotState = { ring: Pt[] | null; roads: ReadonlyMap<number, RoadMark> }

export type PlotAction =
  | { type: 'ring'; ring: Pt[] | null }
  | { type: 'toggle-road'; edge: number; hint: RoadHint | null }
  | { type: 'width'; edge: number; widthM: number | null }

export const EMPTY_PLOT: PlotState = { ring: null, roads: new Map() }

export function plotReducer(state: PlotState, action: PlotAction): PlotState {
  switch (action.type) {
    case 'ring':
      if (!action.ring) return EMPTY_PLOT
      return { ring: action.ring, roads: state.ring ? remapRoads(state.ring, action.ring, state.roads) : new Map() }
    case 'toggle-road': {
      const roads = new Map(state.roads)
      if (roads.has(action.edge)) roads.delete(action.edge)
      else {
        const estimateM = action.hint?.estimateM ?? null
        const origin = estimateM === null ? 'empty' : action.hint?.source ? 'sourced' : 'estimate'
        roads.set(action.edge, { widthM: estimateM, origin, hint: action.hint })
      }
      return { ...state, roads }
    }
    case 'width': {
      const mark = state.roads.get(action.edge)
      if (!mark) return state
      const roads = new Map(state.roads)
      roads.set(action.edge, { ...mark, widthM: action.widthM, origin: action.widthM === null ? 'empty' : 'typed' })
      return { ...state, roads }
    }
  }
}

const key = ([x, y]: Pt) => `${x},${y}`

/**
 * Keeps road marks on the right edges when a corner is added or removed. A drag keeps the corner
 * count, so indices hold. Otherwise an old road edge p→q is stretched to the nearest corners that
 * survive (back from p, forward from q), and passes its mark to every new edge between them that
 * runs only through corners the old ring did not have or that were removed.
 */
function remapRoads(prev: Pt[], next: Pt[], roads: ReadonlyMap<number, RoadMark>): ReadonlyMap<number, RoadMark> {
  if (prev.length === next.length || roads.size === 0) return roads
  const nextIndex = new Map(next.map((p, i) => [key(p), i]))
  const survivor = (from: number, step: 1 | -1) => {
    for (let k = 0; k < prev.length; k++) {
      const i = (((from + step * k) % prev.length) + prev.length) % prev.length
      const at = nextIndex.get(key(prev[i]))
      if (at !== undefined) return at
    }
    return undefined
  }
  const prevKeys = new Set(prev.map(key))
  const out = new Map<number, RoadMark>()
  for (const [edge, mark] of roads) {
    const from = survivor(edge, -1)
    const to = survivor(edge + 1, 1)
    if (from === undefined || to === undefined || from === to) continue
    const path: number[] = []
    for (let i = from; ; i = (i + 1) % next.length) {
      path.push(i)
      const j = (i + 1) % next.length
      if (j === to) break
      if (prevKeys.has(key(next[j])) || path.length > next.length) {
        path.length = 0
        break
      }
    }
    for (const i of path) if (!out.has(i)) out.set(i, mark)
  }
  return out
}

const utmPaths = new WeakMap<Highway, Pt[]>()
const utmPath = (road: Highway) => {
  let pts = utmPaths.get(road)
  if (!pts) utmPaths.set(road, (pts = road.path.map(toUtm)))
  return pts
}

const LANE_WIDTH_M = 3.2
const VERGE_M = 2
const MAX_OFFSET_M = 40
const MAX_ANGLE_DEG = 20

/**
 * The drivable OSM road running alongside edge a→b: a road with a sourced width if one is in range,
 * else the nearest. Lanes give an estimate only on a two-way road: a one-way carriageway is often
 * half of a divided road, and its lanes say nothing about the full right of way.
 */
export function matchRoad(a: Pt, b: Pt, highways: Highway[]): RoadHint | null {
  const [ax, ay] = toUtm(a)
  const [bx, by] = toUtm(b)
  const len = Math.hypot(bx - ax, by - ay)
  if (len < 1) return null
  const ux = (bx - ax) / len
  const uy = (by - ay) / len
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  let best: { road: Highway; offset: number } | null = null
  let bestSourced: { road: Highway; offset: number } | null = null
  for (const road of highways) {
    const sourced = sourcedRow(road) !== null
    const pts = utmPath(road)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [px, py] = pts[i]
      const [qx, qy] = pts[i + 1]
      const sl = Math.hypot(qx - px, qy - py)
      if (sl < 1) continue
      const vx = (qx - px) / sl
      const vy = (qy - py) / sl
      if (Math.abs(ux * vx + uy * vy) < Math.cos((MAX_ANGLE_DEG * Math.PI) / 180)) continue
      const t = Math.max(0, Math.min(sl, (mx - px) * vx + (my - py) * vy))
      const offset = Math.hypot(px + vx * t - mx, py + vy * t - my)
      if (offset > MAX_OFFSET_M) continue
      if (!best || offset < best.offset) best = { road, offset }
      if (sourced && (!bestSourced || offset < bestSourced.offset)) bestSourced = { road, offset }
    }
  }
  const pick = bestSourced ?? best
  if (!pick) return null
  const { name, lanes, oneway } = pick.road
  const source = sourcedRow(pick.road)
  const estimateM = source ? source.rowM : lanes && !oneway ? lanes * LANE_WIDTH_M + VERGE_M : null
  return { name, lanes, oneway, offsetM: pick.offset, estimateM, source }
}
