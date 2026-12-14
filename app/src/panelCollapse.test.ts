import { expect, test } from 'vitest'
import { isToggleKey, readCollapsed } from './panelCollapse'

const store = (v: string | null) => ({ getItem: () => v })
const key = (k: string, tagName = 'BODY', mods: Partial<KeyboardEvent> = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...mods, target: { tagName, isContentEditable: false } }) as unknown as KeyboardEvent

test('a first visit starts open; a session that collapsed the panel keeps it collapsed', () => {
  expect(readCollapsed(store(null))).toBe(false)
  expect(readCollapsed(store('0'))).toBe(false)
  expect(readCollapsed(store('1'))).toBe(true)
  expect(readCollapsed(null)).toBe(false)
})

test('"[" toggles the panel, but not while typing or with a modifier', () => {
  expect(isToggleKey(key('['))).toBe(true)
  expect(isToggleKey(key('[', 'INPUT'))).toBe(false)
  expect(isToggleKey(key('[', 'TEXTAREA'))).toBe(false)
  expect(isToggleKey(key('[', 'BODY', { ctrlKey: true }))).toBe(false)
  expect(isToggleKey(key(']'))).toBe(false)
})
