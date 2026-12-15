/** What the orbit needs from the map: read and set the bearing, and hear the user. */
export type OrbitMap = {
  getBearing(): number
  setBearing(bearing: number): void
  getCanvasContainer(): HTMLElement
}

/** One full turn in this many milliseconds. */
export const ORBIT_TURN_MS = 30_000

/** Any of these on the map from the user stops the orbit: they have taken the camera. */
const USER_INPUT = ['pointerdown', 'wheel', 'touchstart'] as const

/**
 * The "360° view": turns the camera slowly round the centre of the view, one turn in ORBIT_TURN_MS, until
 * stop() or any user input. Only the bearing changes, so no analysis runs per frame.
 */
export function createOrbit(
  map: OrbitMap,
  onChange: (running: boolean) => void,
  frame: (cb: (t: number) => void) => number = requestAnimationFrame,
  cancel: (id: number) => void = cancelAnimationFrame,
  /** Any key pressed anywhere on the page stops it too: focus is rarely on the map itself. */
  keys: EventTarget = window,
) {
  let id: number | null = null
  let last: number | null = null
  const el = map.getCanvasContainer()
  /** Enter and Space on the orbit button toggle it through its click, so only those keys are not "any key". */
  let except: EventTarget | null = null
  const onKey = (e: Event) => {
    const key = (e as KeyboardEvent).key
    if (e.target === except && (key === 'Enter' || key === ' ')) return
    stop()
  }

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
    keys.removeEventListener('keydown', onKey, true)
    onChange(false)
  }
  const start = () => {
    if (id !== null) return
    for (const type of USER_INPUT) el.addEventListener(type, stop, true)
    keys.addEventListener('keydown', onKey, true)
    id = frame(tick)
    onChange(true)
  }
  return {
    start,
    stop,
    toggle: () => (id === null ? start() : stop()),
    running: () => id !== null,
    /** Enter and Space on this element (the orbit button) toggle it rather than stop it. */
    ignoreKeysOn: (target: EventTarget) => {
      except = target
    },
  }
}
