import type { Pt } from './geo'

/** Plot ring in UTM 47N metres, open ring (first point not repeated). */
export type EnvelopeInput = { plot: Pt[] }

/** One storey-slab of the allowed volume: ring in UTM 47N metres, heights in metres above ground. */
export type Slab = { ring: Pt[]; z0: number; z1: number }

const TEST_HEIGHT_M = 30

/** Seam for the rule engine. Stub: the plot extruded 30 m. */
export function computeEnvelope(input: EnvelopeInput): Slab[] {
  return [{ ring: input.plot, z0: 0, z1: TEST_HEIGHT_M }]
}
