import { expect, test } from 'vitest'
import { withoutCodes } from './wording'

test('research notes lose their ids and short law names', () => {
  expect(withoutCodes('Basement (M33-4, M33-7)')).toBe('Basement')
  expect(withoutCodes('Bylaw art. 49–50 say "road width"')).toBe('Bylaw sections 49–50 say "road width"')
  expect(withoutCodes('Text confirmed (MR 55 art. 41).')).toBe('Text confirmed (Ministerial Regulation No. 55 section 41).')
  expect(withoutCodes('If BMA excludes some floors')).toBe('If the city excludes some floors')
})
