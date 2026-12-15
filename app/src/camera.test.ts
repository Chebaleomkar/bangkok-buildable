import { expect, test } from 'vitest'
import { cameraFor } from './camera'

test('picking, drawing and reshaping look straight down at flat footprints', () => {
  expect(cameraFor('picking', null)).toEqual({ view: 'top', flat: true })
  expect(cameraFor('drawing', null)).toEqual({ view: 'top', flat: true })
  expect(cameraFor('editing', null)).toEqual({ view: 'top', flat: true })
})

test('marking roads and the later steps use the 3D view with full buildings', () => {
  expect(cameraFor('roads', null)).toEqual({ view: '3d', flat: false })
  expect(cameraFor('idle', null)).toEqual({ view: '3d', flat: false })
})

test("the user's choice wins, but buildings stay flat while the outline is being shaped", () => {
  expect(cameraFor('drawing', '3d')).toEqual({ view: '3d', flat: true })
  expect(cameraFor('roads', 'top')).toEqual({ view: 'top', flat: false })
})
