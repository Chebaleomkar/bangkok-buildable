import { describe, expect, it } from 'vitest'
import { DEMO_INPUT } from './explain/demoFacts'
import type { Pt } from './geo'
import { nearestStation } from './stations'

const demo = DEMO_INPUT.plot as Pt[]
const shifted = (dLng: number, dLat: number) => demo.map(([lng, lat]): Pt => [lng + dLng, lat + dLat])

// Plots moved around the demo site, one overlapping a platform and one past the data's 1,500 m coverage.
const PLOTS: Record<string, Pt[]> = {
  demo,
  'east 300 m': shifted(0.0028, 0),
  'north 600 m': shifted(0, 0.0054),
  'south-west 900 m': shifted(-0.006, -0.0055),
  'north-east 180 m': shifted(0.0012, 0.0012),
  'far away': shifted(0.05, 0.05),
}
// A 130 m square centred on the demo's nearest platform point, so the plot and the platform overlap.
const [cx, cy] = nearestStation(demo)!.to
PLOTS['over the platform'] = [[cx - 0.0006, cy - 0.0006], [cx + 0.0006, cy - 0.0006], [cx + 0.0006, cy + 0.0006], [cx - 0.0006, cy + 0.0006]]

describe('nearestStation', () => {
  for (const [name, plot] of Object.entries(PLOTS)) {
    it(`${name}: same station, distance and end points as before`, () => {
      expect(nearestStation(plot)).toMatchSnapshot()
    })
  }

  it('finds no station past the coverage', () => {
    expect(nearestStation(PLOTS['far away'])).toBeNull()
  })
})
