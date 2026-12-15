import { expect, test } from 'vitest'
import { searchPlaces } from './placeSearch'

test('finds a station by another spelling, and says what kind of place each result is', () => {
  const hits = searchPlaces('asoke')
  expect(hits[0].name).toBe('Asok (BTS)')
  expect(hits[0].kind).toBe('station')
})

test('Khlong Toei is a district, a sub-district and a station: all are offered, told apart by kind', () => {
  const kinds = searchPlaces('khlong toei').map((p) => p.kind)
  expect(new Set(kinds).size).toBeGreaterThan(1)
})

test('nothing for one letter or for an unknown name', () => {
  expect(searchPlaces('a')).toEqual([])
  expect(searchPlaces('zzqx')).toEqual([])
})

test('common spellings without the aspirate h still match', () => {
  expect(searchPlaces('lumpini').map((p) => p.name)).toContain('Lumphini')
  expect(searchPlaces('prom pong')[0].name).toBe('Phrom Phong (BTS)')
})
