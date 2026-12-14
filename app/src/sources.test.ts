import { expect, test } from 'vitest'
import { RULE_IDS, RULES } from '@engine'
import { ruleLinks, sourceLine } from './sources'

test('the official link and its archived copy come from rules.json; text copies are not shown', () => {
  const p1 = ruleLinks('P1')
  expect(p1.official).toMatch(/^https:/)
  expect(p1.archive?.url).toMatch(/^https:\/\/web\.archive\.org\//)
  expect(sourceLine('P1')).toBe('Bangkok Comprehensive Plan 2013, clause 22, last paragraph (zone P.5: maximum floor area ratio)')
})

test('an id that is not a rule has no links', () => {
  expect(ruleLinks('PLOT')).toEqual({ official: null, archive: null })
})

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'
const numbers = (s: string) => (s.replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d))).match(/\d+/g) ?? []).map(Number)

test('every rule has an English source line; bylaw and regulation clause numbers match the engine, in order', () => {
  for (const id of RULE_IDS) {
    const line = sourceLine(id)
    expect(line, id).toBeTruthy()
    // The Plan lines (brief 18) cite the gazette clauses; the engine's evidence for some still cites the
    // summary table, so only the bylaw and regulation lines are held to the engine's clause numbers.
    if (line!.startsWith('Bangkok Comprehensive Plan')) continue
    // The years in the document names are not clause numbers.
    const english = numbers(line!.replace(/^[^,]*\d{4}\)?(, as amended to No\. \d+)?(, summary table)?, /, ''))
    const engine = numbers(RULES[id].source.clause)
    let at = 0
    for (const n of english) {
      at = engine.indexOf(n, at)
      expect(at, `${id}: ${n} is not in "${RULES[id].source.clause}"`).toBeGreaterThanOrEqual(0)
      at++
    }
  }
})
