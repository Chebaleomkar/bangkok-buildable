// QA's regression case: a 120-corner circle (radius 40 m, 5,024 m²) in zone P.5. Over 32 corners, the
// engine simplifies the outline and merges the marked road edges into one frontage.
import { expect, test } from 'vitest'
import { runAnalyze } from './engineBridge'
import { fromUtm, toUtm } from './geo'

const o = toUtm([100.5605, 13.7375])
const circle = Array.from({ length: 120 }, (_, i) => {
  const a = (i / 120) * 2 * Math.PI
  return fromUtm([o[0] + 40 * Math.cos(a), o[1] + 40 * Math.sin(a)])
})
const run = (edges: number[]) =>
  runAnalyze({ plot: circle, roads: edges.map((e) => ({ edgeIndex: e, rowWidthM: 30 })), zone: 'พ.5', buildingType: 'condo', nearStation: false }).result

test('edges A to G at 30 m: the outline is simplified and they merge into one frontage (50,243 m²)', () => {
  const r = run([0, 1, 2, 3, 4, 5, 6])
  expect(r.status).toBe('ok')
  if (r.status !== 'ok') return
  expect(r.warnings.map((w) => w.code)).toContain('simplified-outline')
  expect(r.budgets.achievableGfaM2).toBeCloseTo(50242.5, 0)
  expect(r.regime).toBeFalsy()
})

test('edge A alone (2.1 m of road) is too short a frontage for a high-rise: low-rise only, 10,000 m²', () => {
  const r = run([0])
  expect(r.status).toBe('ok')
  if (r.status !== 'ok') return
  expect(r.regime?.kind).toBe('low-rise-only')
  expect(r.budgets.achievableGfaM2).toBeCloseTo(10000, -1)
})
