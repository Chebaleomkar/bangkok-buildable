import { expect, test } from 'vitest'
import { clampShift } from './popoverPosition'

const panel = { left: 16, right: 496 }

test('a card anchored to a chip near the panel edge moves left to fit inside it', () => {
  // QA: "Soi Sama Han Yaek 3 width?" chip at x 300, a 360 px card would end at 660.
  expect(clampShift({ left: 300, right: 660 }, panel)).toBe(488 - 660)
})

test('a card that fits stays put; one past the left edge moves right', () => {
  expect(clampShift({ left: 40, right: 400 }, panel)).toBe(0)
  expect(clampShift({ left: 4, right: 300 }, panel)).toBe(24 - 4)
})

test('a card wider than the panel is pinned to its left edge', () => {
  expect(clampShift({ left: 200, right: 800 }, panel)).toBe(24 - 200)
})
