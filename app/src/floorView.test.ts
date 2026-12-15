import { expect, test } from 'vitest'
import { facingRoad, floorView, EYE_M } from './floorView'
import { fromUtm, toUtm, type Pt } from './geo'
import type { SolidSlab } from './engineBridge'

const o = toUtm([100.5605, 13.7375])
const square: Pt[] = [[0, 0], [40, 0], [40, 40], [0, 40]].map(([x, y]) => fromUtm([o[0] + x, o[1] + y]))

test('the floor view faces the widest marked road side', () => {
  // Edge 0 runs along the south side, edge 1 the east side.
  expect(facingRoad(square, [[0, { widthM: 10 }], [1, { widthM: 30 }]])).toBeCloseTo(90, 0)
  expect(facingRoad(square, [[0, { widthM: 10 }]])).toBeCloseTo(180, 0)
  expect(facingRoad(square, [[1, { widthM: null }]])).toBeNull()
})

test('the eye stands in the middle of the floor, 1.6 m above it', () => {
  const slab = (storey: number, baseZ: number): SolidSlab => ({ storey, baseZ, topZ: baseZ + 3, areaM2: 1600, withinCap: true, polygon: [square.map(([x, y]) => [x, y, baseZ] as [number, number, number])] })
  const v = floorView([slab(1, 0), slab(2, 4.5)], 2, 90)!
  expect(v.floorM).toBe(4.5)
  expect(v.altM).toBeCloseTo(4.5 + EYE_M)
  expect(toUtm(v.at)[0] - o[0]).toBeCloseTo(20, 0)
  expect(floorView([slab(1, 0)], 5, 0)).toBeNull()
})
