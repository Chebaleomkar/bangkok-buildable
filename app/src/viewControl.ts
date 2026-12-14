import type * as maplibregl from 'maplibre-gl'
import { createOrbit } from './orbit'

const ICONS = {
  left: '<path d="M7.5 5.5H4v-3.5"/><path d="M4.4 5.4A6.5 6.5 0 1 1 3.6 12"/>',
  right: '<path d="M12.5 5.5H16v-3.5"/><path d="M15.6 5.4A6.5 6.5 0 1 0 16.4 12"/>',
  orbit: '<ellipse cx="10" cy="10" rx="7.5" ry="3.5"/><path d="M14.5 5.2l2.2 1.5-1.4 2.2"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/>',
}

/**
 * Turn the view: 45° left and right, and a slow 360° orbit round the centre of the view. Sits under the zoom
 * buttons and the compass (which resets to north).
 */
export class ViewControl implements maplibregl.IControl {
  private box: HTMLDivElement | null = null
  private orbit: ReturnType<typeof createOrbit> | null = null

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
    const turn = (deg: number) => map.easeTo({ bearing: map.getBearing() + deg, duration: 450 })
    button(ICONS.left, 'Turn the view 45° left', () => turn(-45))
    button(ICONS.right, 'Turn the view 45° right', () => turn(45))
    const spin = button(ICONS.orbit, 'Turn the view all the way round (any click or key stops it)', () => this.orbit?.toggle())
    spin.setAttribute('aria-pressed', 'false')
    this.orbit = createOrbit(map, (running) => {
      spin.setAttribute('aria-pressed', String(running))
      spin.classList.toggle('is-on', running)
    })
    // The orbit button's own click must not count as the input that stops it.
    spin.addEventListener('pointerdown', (e) => e.stopPropagation(), true)
    this.box = box
    return box
  }

  onRemove() {
    this.orbit?.stop()
    this.box?.remove()
  }
}
