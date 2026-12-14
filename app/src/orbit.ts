/** What the orbit needs from the map: read and set the bearing, and hear the user. */
export type OrbitMap = {
  getBearing(): number
  setBearing(bearing: number): void
  getCanvasContainer(): HTMLElement
}

/** One full turn in this many milliseconds. */
export const ORBIT_TURN_MS = 30_000

/** Any of these from the user stops the orbit: they have taken the camera. */
const USER_INPUT = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const

/**
 * The "360° view": turns the camera slowly round the centre of the view, one turn in ORBIT_TURN_MS, until
 * stop() or any user input. Only the bearing changes, so no analysis runs per frame.
 */
export function createOrbit(map: OrbitMap, onChange: (running: boolean) => void, frame: (cb: (t: number) => void) => number = requestAnimationFrame, cancel: (id: number) => void = cancelAnimationFrame) {
  let id: number | null = null
  let last: number | null = null
  const el = map.getCanvasContainer()

  const tick = (t: number) => {
    if (last !== null) map.setBearing((map.getBearing() + ((t - last) / ORBIT_TURN_MS) * 360 + 540) % 360 - 180)
    last = t
    id = frame(tick)
  }
  const stop = () => {
    if (id === null) return
    cancel(id)
    id = null
    last = null
    for (const type of USER_INPUT) el.removeEventListener(type, stop, true)
    onChange(false)
  }
  const start = () => {
    if (id !== null) return
    for (const type of USER_INPUT) el.addEventListener(type, stop, true)
    id = frame(tick)
    onChange(true)
  }
  return { start, stop, toggle: () => (id === null ? start() : stop()), running: () => id !== null }
}
