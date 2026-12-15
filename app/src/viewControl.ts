import type * as maplibregl from 'maplibre-gl'
import { createOrbit } from './orbit'
import type { Pt } from './geo'

const ICONS = {
  left: '<path d="M7.5 5.5H4v-3.5"/><path d="M4.4 5.4A6.5 6.5 0 1 1 3.6 12"/>',
  right: '<path d="M12.5 5.5H16v-3.5"/><path d="M15.6 5.4A6.5 6.5 0 1 0 16.4 12"/>',
  top: '<rect x="4" y="4" width="12" height="12" rx="1.5"/><path d="M4 10h12M10 4v12"/>',
  model: '<path d="M10 2.5l6.5 3.5v8L10 17.5 3.5 14V6z"/><path d="M3.5 6L10 9.5 16.5 6M10 9.5v8"/>',
  menu: '<circle cx="5" cy="10" r="1.3" fill="currentColor"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/><circle cx="15" cy="10" r="1.3" fill="currentColor"/>',
  north: '<path d="M10 3l4 12-4-2.5L6 15z"/>',
  sun: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
  orbit: '<ellipse cx="10" cy="10" rx="7.5" ry="3.5"/><path d="M14.5 5.2l2.2 1.5-1.4 2.2"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/>',
}

/**
 * Turn the view: 45° left and right, and a slow 360° orbit round the centre of the view. Sits under the zoom
 * buttons and the compass (which resets to north).
 */
export class ViewControl implements maplibregl.IControl {
  private box: HTMLDivElement | null = null
  private orbit: ReturnType<typeof createOrbit> | null = null
  private viewButton: HTMLButtonElement | null = null

  /** `centre`: where the orbit turns round (the plot); `view`: the top-down or 3D camera, and its switch. */
  private centre: () => Pt | null
  private view: { isTop(): boolean; toggle(): void }

  private onSun: () => void

  constructor(centre: () => Pt | null, view: { isTop(): boolean; toggle(): void }, onSun: () => void) {
    this.centre = centre
    this.view = view
    this.onSun = onSun
  }

  onAdd(map: maplibregl.Map) {
    const box = document.createElement('div')
    box.className = 'maplibregl-ctrl maplibregl-ctrl-group view-control'
    const button = (icon: string, label: string, onClick: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.title = label
      b.setAttribute('aria-label', label)
      b.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`
      b.addEventListener('click', onClick)
      box.append(b)
      return b
    }
    // Visible: the top-down or 3D switch and the 360° turn. The rest sits in a small View menu.
    this.viewButton = button('', '', () => this.view.toggle())
    this.showView()
    const spin = button(ICONS.orbit, 'Play a 360° turn round the plot (any click or key stops it)', () => {
      if (!this.orbit || this.orbit.running()) return this.orbit?.stop()
      const c = this.centre()
      if (!c) return this.orbit.start()
      // Bring the plot to the centre of the view first, so the camera turns round it.
      map.once('moveend', () => this.orbit?.start())
      map.easeTo({ center: c, duration: 500 })
    })
    spin.setAttribute('aria-pressed', 'false')
    this.orbit = createOrbit(map, (running) => {
      spin.setAttribute('aria-pressed', String(running))
      spin.classList.toggle('is-on', running)
    })
    // The orbit button's own click must not count as the input that stops it.
    spin.addEventListener('pointerdown', (e) => e.stopPropagation(), true)
    this.orbit.ignoreKeysOn(spin)

    // Turn round the plot, like the orbit: the plot keeps its place on screen while the view turns.
    const turn = (deg: number) => map.easeTo({ bearing: map.getBearing() + deg, duration: 450, around: this.centre() ?? undefined })
    const menu = document.createElement('div')
    menu.className = 'view-menu'
    menu.id = 'view-menu'
    menu.hidden = true
    const toggle = button(ICONS.menu, 'View: turn and face north', () => setOpen(menu.hidden !== false))
    toggle.setAttribute('aria-haspopup', 'true')
    toggle.setAttribute('aria-controls', 'view-menu')
    toggle.setAttribute('aria-expanded', 'false')
    const setOpen = (open: boolean) => {
      menu.hidden = !open
      toggle.setAttribute('aria-expanded', String(open))
      if (open) menu.querySelector('button')?.focus()
    }
    const item = (icon: string, label: string, onClick: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.innerHTML = `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span>${label}</span>`
      b.addEventListener('click', () => {
        onClick()
        setOpen(false)
      })
      menu.append(b)
    }
    item(ICONS.left, 'Turn 45° left', () => turn(-45))
    item(ICONS.right, 'Turn 45° right', () => turn(45))
    // North only: the tilt stays.
    item(ICONS.north, 'Face north', () => map.resetNorth())
    item(ICONS.sun, 'Sun and shadows', () => this.onSun())
    menu.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      toggle.focus()
    })
    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !box.contains(e.target as Node)) setOpen(false)
    })
    box.append(menu)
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

  onRemove() {
    this.orbit?.stop()
    this.box?.remove()
  }
}
