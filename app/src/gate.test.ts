import { describe, expect, test } from 'vitest'
import { gateOf } from './gate'
import type { RoadMark } from './plotModel'
import type { Pt } from './geo'

const ring: Pt[] = [[100.56, 13.73], [100.561, 13.73], [100.561, 13.731]]
const road = (widthM: number | null): RoadMark => ({ widthM, origin: 'typed', hint: null })
const gate = (g: ReturnType<typeof gateOf>) => (typeof g === 'string' ? g : g.gate)

describe('gateOf', () => {
  test('no plot', () => expect(gate(gateOf(null, null, [], null))).toBe('no-plot'))
  test('a zone the tool does not model stops before the road', () => expect(gate(gateOf(ring, 'not modelled', [], null))).toBe('unmodelled-zone'))
  test('no road edge marked', () => expect(gate(gateOf(ring, null, [], null))).toBe('no-road'))
  test('a marked road without a width', () => expect(gate(gateOf(ring, null, [[0, road(31)], [2, road(null)]], null))).toBe('no-width'))
  test('a floor height field without a valid number', () =>
    expect(gate(gateOf(ring, null, [[0, road(31)]], { groundFloorHeightM: null, typicalFloorHeightM: 3.2 }))).toBe('bad-height'))
  test('ready carries the widths and heights as numbers', () =>
    expect(gateOf(ring, null, [[0, road(31)]], { groundFloorHeightM: 4.5, typicalFloorHeightM: 3.2 })).toEqual({
      gate: 'ready',
      roads: [{ edgeIndex: 0, rowWidthM: 31 }],
      heights: { groundFloorHeightM: 4.5, typicalFloorHeightM: 3.2 },
    }))
})
