import { expect, test } from 'vitest'
import { prose } from './format'

test('prose groups long numbers and four-digit areas, and leaves years alone', () => {
  expect(prose('10% of 24000 m² and 2400 m², 1344.5 m² in the 2013 plan')).toBe('10% of 24,000 m² and 2,400 m², 1,344.5 m² in the 2013 plan')
})

test('prose writes dimensions in words', () => {
  expect(prose('a bay 3 × 10 m and 2.4 × 7 m')).toBe('a bay 3 m by 10 m and 2.4 m by 7 m')
})

import { calm } from './format'
test('"UNVERIFIED" reads calmly on screen', () => {
  expect(calm('Road width is taken as right of way (UNVERIFIED).')).toBe('Road width is taken as right of way (not yet confirmed).')
  expect(calm('the open space the rules require (UNVERIFIED reading).')).toBe('the open space the rules require (not yet confirmed).')
  expect(calm('That outcome is UNVERIFIED: the bylaw may override.')).toBe('That outcome is not yet confirmed: the bylaw may override.')
})
