import { expect, test } from 'vitest'
import { createOrbit, ORBIT_TURN_MS } from './orbit'

function setup() {
  let bearing = 170
  const el = new EventTarget() as HTMLElement
  const page = new EventTarget()
  const frames: ((t: number) => void)[] = []
  const states: boolean[] = []
  const orbit = createOrbit(
    { getBearing: () => bearing, setBearing: (b) => (bearing = b), getCanvasContainer: () => el },
    (running) => states.push(running),
    (cb) => frames.push(cb),
    () => frames.splice(0),
    page,
  )
  const step = (t: number) => frames.splice(0).forEach((cb) => cb(t))
  return { orbit, el, page, step, states, bearing: () => bearing }
}

test('turns the bearing at one turn per 30 s, and wraps past 180°', () => {
  const s = setup()
  s.orbit.start()
  s.step(0)
  s.step(ORBIT_TURN_MS / 18) // 20°
  expect(s.bearing()).toBeCloseTo(-170, 6)
  expect(s.orbit.running()).toBe(true)
})

test('stops on toggle, and on any user input', () => {
  const s = setup()
  s.orbit.toggle()
  s.orbit.toggle()
  expect(s.orbit.running()).toBe(false)
  s.orbit.start()
  s.el.dispatchEvent(new Event('pointerdown'))
  expect(s.orbit.running()).toBe(false)
  expect(s.states).toEqual([true, false, true, false])
  s.step(1000)
  expect(s.bearing()).toBe(170)
})

test('any key anywhere on the page stops it; on the orbit button, all but Enter and Space', () => {
  for (const key of ['Escape', 'a', 'ArrowLeft']) {
    const s = setup()
    s.orbit.start()
    const e = new Event('keydown')
    Object.assign(e, { key })
    s.page.dispatchEvent(e)
    expect(s.orbit.running(), key).toBe(false)
  }
  const onButton = (key: string) => {
    const e = new Event('keydown')
    Object.defineProperty(e, 'target', { value: button })
    Object.assign(e, { key })
    return e
  }
  const button = new EventTarget()
  for (const key of ['Enter', ' ']) {
    const s = setup()
    s.orbit.ignoreKeysOn(button)
    s.orbit.start()
    s.page.dispatchEvent(onButton(key))
    expect(s.orbit.running(), key).toBe(true)
  }
  // Focus stays on the button after clicking it: Escape, letters, arrows and Shift there still stop it.
  for (const key of ['Escape', 'a', 'ArrowLeft', 'Shift']) {
    const s = setup()
    s.orbit.ignoreKeysOn(button)
    s.orbit.start()
    s.page.dispatchEvent(onButton(key))
    expect(s.orbit.running(), key).toBe(false)
  }
})
