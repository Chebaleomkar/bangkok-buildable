import type { Assumptions } from '@engine'
import type { Pt } from './geo'
import type { RoadMark } from './plotModel'

/** How far the inputs are: the first thing missing, or 'ready' when the engine can run. */
export type Gate = 'no-plot' | 'unmodelled-zone' | 'no-road' | 'no-width' | 'bad-height' | 'ready'

export type FloorHeights = Pick<Assumptions, 'groundFloorHeightM' | 'typicalFloorHeightM'>
/** Floor heights as the fields hold them: null while a field holds no valid number. */
export type HeightsDraft = { [K in keyof FloorHeights]: FloorHeights[K] | null }

export type Ready = { gate: 'ready'; roads: { edgeIndex: number; rowWidthM: number }[]; heights: FloorHeights | undefined }

/**
 * The first input still missing, in the order the steps ask for them. 'ready' carries the road widths and the
 * floor heights as numbers, so a caller never has to assert that they are set.
 */
export function gateOf(ring: Pt[] | null, blocked: string | null, roads: readonly (readonly [number, RoadMark])[], heights: HeightsDraft | null): Exclude<Gate, 'ready'> | Ready {
  if (!ring) return 'no-plot'
  if (blocked !== null) return 'unmodelled-zone'
  if (roads.length === 0) return 'no-road'
  const widths: Ready['roads'] = []
  for (const [edgeIndex, r] of roads) {
    if (r.widthM === null || !(r.widthM > 0)) return 'no-width'
    widths.push({ edgeIndex, rowWidthM: r.widthM })
  }
  if (!heights) return { gate: 'ready', roads: widths, heights: undefined }
  const { groundFloorHeightM, typicalFloorHeightM } = heights
  if (groundFloorHeightM === null || typicalFloorHeightM === null) return 'bad-height'
  return { gate: 'ready', roads: widths, heights: { groundFloorHeightM, typicalFloorHeightM } }
}
