import type * as maplibregl from 'maplibre-gl'
import { createOrbit } from './orbit'
import type { Pt } from './geo'

/** One icon set: 20-unit, 1.7-px round strokes (lucide-style). */
const ICONS = {
  left: '<path d="M3.5 4v4.5H8"/><path d="M4.2 12.5a6.5 6.5 0 1 0 1.5-6.8L3.5 8.5"/>',
  right: '<path d="M16.5 4v4.5H12"/><path d="M15.8 12.5a6.5 6.5 0 1 1-1.5-6.8l2.2 2.8"/>',
  top: '<rect x="4" y="4" width="12" height="12" rx="1.5"/><path d="M4 10h12M10 4v12"/>',
  model: '<path d="M10 2.5l6.5 3.5v8L10 17.5 3.5 14V6z"/><path d="M3.5 6L10 9.5 16.5 6M10 9.5v8"/>',
  // The needle's north half is filled in the accent; the group rotates with the map's bearing.
  north: '<circle cx="10" cy="10" r="7.5"/><g class="needle"><path d="M10 4.2l2.3 5.8H7.7z" fill="var(--accent, #c2410c)" stroke="none"/><path d="M10 15.8L7.7 10h4.6z" fill="currentColor" stroke="none" opacity=".35"/></g>',
  sun: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
  clean: '<path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.2"/><path d="M3.5 16.5l13-13"/>',
  full: '<path d="M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5"/>',
  orbit: '<ellipse cx="10" cy="10" rx="7.5" ry="3.5"/><path d="M14.5 5.2l2.2 1.5-1.4 2.2"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/>',
}

/**
 * The view buttons under the zoom: one group with the 3D/top switch and the 360° turn, and one with turn 45° left,
 * turn 45° right, face north (a needle that shows the heading) and sun and shadows.
 */
export class ViewControl implements maplibregl.IControl {
  private box: HTMLDivElement | null = null
  private orbit: ReturnType<typeof createOrbit> | null = null
  private viewButton: HTMLButtonElement | null = null
  private sunButton: HTMLButtonElement | null = null

  /** `centre`: where turns and the orbit pivot (the plot); `view`: the top-down or 3D camera, and its switch. */
  private centre: () => Pt | null
  private view: { isTop(): boolean; toggle(): void }
  private onSun: () => void
  /** In the floor view the camera turns where it stands: this takes the new bearing and returns true. */
  private turnInPlace: (bearing: number) => boolean
  /** "Hide the controls": only the 3D stays. */
  private onClean: () => void

  constructor(
    centre: () => Pt | null,
    view: { isTop(): boolean; toggle(): void },
    onSun: () => void,
    turnInPlace: (bearing: number) => boolean = () => false,
    onClean: () => void = () => {},
  ) {
    this.centre = centre
    this.view = view
    this.onSun = onSun
    this.turnInPlace = turnInPlace
    this.onClean = onClean
  }

  onAdd(map: maplibregl.Map) {
    const box = document.createElement('div')
    box.className = 'maplibregl-ctrl view-control'
    const group = () => {
      const g = document.createElement('div')
      g.className = 'maplibregl-ctrl-group view-group'
      box.append(g)
      return g
    }
    const button = (into: HTMLElement, icon: string, label: string, onClick: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.title = label
      b.setAttribute('aria-label', label)
      b.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`
      b.addEventListener('click', onClick)
      into.append(b)
      return b
    }

    const camera = group()
    this.viewButton = button(camera, '', '', () => this.view.toggle())
    this.showView()
    const spin = button(camera, ICONS.orbit, 'Play a 360° turn round the plot (any click or key stops it)', () => {
      if (!this.orbit || this.orbit.running()) return this.orbit?.stop()
      if (this.turnInPlace(map.getBearing())) return this.orbit.start()
      const c = this.centre()
      if (!c) return this.orbit.start()
      // Bring the plot to the centre of the view first, so the camera turns round it.
      map.once('moveend', () => this.orbit?.start())
      map.easeTo({ center: c, duration: 500 })
    })
    spin.setAttribute('aria-pressed', 'false')
    // Turning in place in the floor view, round the plot otherwise.
    const turner = {
      getBearing: () => map.getBearing(),
      setBearing: (b: number) => {
        if (!this.turnInPlace(b)) map.setBearing(b)
      },
      getCanvasContainer: () => map.getCanvasContainer(),
    }
    this.orbit = createOrbit(turner, (running) => {
      spin.setAttribute('aria-pressed', String(running))
      spin.classList.toggle('is-on', running)
    })
    // The orbit button's own click must not count as the input that stops it.
    spin.addEventListener('pointerdown', (e) => e.stopPropagation(), true)
    this.orbit.ignoreKeysOn(spin)

    const turns = group()
    // Turn round the plot, like the orbit: the plot keeps its place on screen while the view turns.
    const turn = (deg: number) => {
      if (this.turnInPlace(map.getBearing() + deg)) return
      map.easeTo({ bearing: map.getBearing() + deg, duration: 450, around: this.centre() ?? undefined })
    }
    button(turns, ICONS.left, 'Turn the view 45° left', () => turn(-45))
    button(turns, ICONS.right, 'Turn the view 45° right', () => turn(45))
    // Face north keeps the tilt; the needle turns with the map, so it also shows which way is north.
    const north = button(turns, ICONS.north, 'Face north', () => map.resetNorth({ duration: 450 }))
    const needle = north.querySelector<SVGGElement>('.needle')!
    const heading = () => needle.setAttribute('transform', `rotate(${-map.getBearing()} 10 10)`)
    map.on('rotate', heading)
    heading()
    this.sunButton = button(turns, ICONS.sun, 'Sun and shadows: date and time', () => this.onSun())
    this.sunButton.setAttribute('aria-pressed', 'false')

    // Clean view and full screen: for screenshots and showing the model to someone.
    const show = group()
    button(show, ICONS.clean, 'Hide the controls (only the 3D stays; Escape brings them back)', () => this.onClean())
    if (document.fullscreenEnabled) {
      const full = button(show, ICONS.full, 'Full screen', () => {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void document.documentElement.requestFullscreen()
      })
      document.addEventListener('fullscreenchange', () => {
        const on = !!document.fullscreenElement
        full.title = on ? 'Leave full screen' : 'Full screen'
        full.setAttribute('aria-label', full.title)
        full.setAttribute('aria-pressed', String(on))
      })
    }

    this.box = box
    return box
  }

  /** The button offers the other camera: 3D over the top-down view, top-down over 3D. */
  showView() {
    const b = this.viewButton
    if (!b) return
    const top = this.view.isTop()
    const label = top ? 'Show the 3D view' : 'Look straight down (corners land exactly where you click)'
    b.title = label
    b.setAttribute('aria-label', label)
    b.querySelector('svg')!.innerHTML = top ? ICONS.model : ICONS.top
  }

  /** The sun button shows pressed while the sun card is open. */
  showSun(open: boolean) {
    this.sunButton?.setAttribute('aria-pressed', String(open))
    this.sunButton?.classList.toggle('is-on', open)
  }

  onRemove() {
    this.orbit?.stop()
    this.box?.remove()
  }
}
