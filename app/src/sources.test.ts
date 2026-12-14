import { expect, test } from 'vitest'
import { RULES } from '@engine'
import { ruleLinks } from './sources'

test('without links, the official link is the rule source and there is no archive', () => {
  expect(ruleLinks('B49')).toEqual({ official: RULES.B49.source.url, archive: null })
})

test('an id that is not a rule has no links', () => {
  expect(ruleLinks('PLOT')).toEqual({ official: null, archive: null })
})
