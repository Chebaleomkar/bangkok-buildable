import { expect, test } from 'vitest'
import { RULE_IDS, RULES } from '@engine'
import { ruleLinks, sourceLine } from './sources'

test('without links, the official link is the rule source and there is no archive', () => {
  expect(ruleLinks('B49')).toEqual({ official: RULES.B49.source.url, archive: null })
})

test('an id that is not a rule has no links', () => {
  expect(ruleLinks('PLOT')).toEqual({ official: null, archive: null })
})

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'
const numbers = (s: string) => (s.replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d))).match(/\d+/g) ?? []).map(Number)

test('every rule has an English source line whose clause numbers are the engine clause numbers, in order', () => {
  for (const id of RULE_IDS) {
    const line = sourceLine(id)
    expect(line, id).toBeTruthy()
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
