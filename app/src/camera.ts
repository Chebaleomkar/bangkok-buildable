import type { DrawMode } from './MapView'

export type View = 'top' | '3d'

/** The pitch of the 3D view, and of the top-down view (straight down). */
export const PITCH: Record<View, number> = { top: 0, '3d': 50 }

/**
 * The camera for a map mode. Picking, drawing or reshaping the plot looks straight down, so a click lands on the
 * ground point under the cursor rather than on a roof in front of it; everything else is the 3D view.
 * `override` is the user's own choice from the view button, kept until the mode changes.
 * Buildings lie flat as footprints while drawing or reshaping, whichever view is shown, so the outline
 * is never hidden behind them.
 */
export function cameraFor(mode: DrawMode, override: View | null): { view: View; flat: boolean } {
  const shaping = mode === 'drawing' || mode === 'editing' || mode === 'picking'
  return { view: override ?? (shaping ? 'top' : '3d'), flat: shaping }
}
