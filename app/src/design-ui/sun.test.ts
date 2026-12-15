import { expect, test } from 'vitest'
import { bangkokNow } from './sun'

test('now in Bangkok is UTC+7 to the quarter hour, held inside 07:00 to 18:00', () => {
  // 15 Dec 2026, 06:10 UTC is 13:10 in Bangkok.
  expect(bangkokNow(new Date(Date.UTC(2026, 11, 15, 6, 10)))).toEqual({ month: 12, day: 15, hour: 13.25 })
  // 23:00 UTC is 06:00 the next day in Bangkok: before daylight, so 07:00.
  expect(bangkokNow(new Date(Date.UTC(2026, 11, 15, 23, 0)))).toEqual({ month: 12, day: 16, hour: 7 })
  // 14:00 UTC is 21:00 in Bangkok: after 18:00, so 18:00.
  expect(bangkokNow(new Date(Date.UTC(2026, 11, 15, 14, 0))).hour).toBe(18)
})
