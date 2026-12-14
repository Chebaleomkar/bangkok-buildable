import { analyze, type EngineInput } from '@engine'
import demoRaw from '../../../research/demo-plot.geojson?raw'
import { runCosts } from '../engineBridge'
import { buildFacts, type ExplainFacts } from './facts'

/** The demo plot as the report states it: edge I on Sukhumvit at 31 m, condo, near a station, every rule on. */
export const DEMO_INPUT: EngineInput = {
  plot: (JSON.parse(demoRaw) as { features: { geometry: { coordinates: [number, number][][] } }[] }).features[0].geometry.coordinates[0],
  roads: [{ edgeIndex: 8, rowWidthM: 31 }],
  zone: 'พ.5',
  buildingType: 'condo',
  nearStation: true,
}

export function demoFacts(input: EngineInput = DEMO_INPUT): ExplainFacts {
  const facts = buildFacts({ input, result: analyze(input), costs: runCosts(input) })
  if (!facts) throw new Error('demo plot did not analyse')
  return facts
}
