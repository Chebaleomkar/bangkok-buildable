import type { MoveNote } from './App'

/** What the panel says after a refused or put-back move, and why. */
export const MOVE_TEXT: Record<MoveNote, string> = {
  crossing: 'Edges may not cross. That move was rejected; the crossing is marked on the map.',
  'crossed-back': 'That move would make edges cross, so the plot was put back as it was. The crossing is marked on the map.',
  reverted: 'That move left a corner on another edge, so the plot was put back as it was before the drag. The corner is marked on the map.',
  stuck: 'That move left a corner on another edge, and the plot could not be put back. Drag the marked corner away from the edge, or redraw the plot.',
  building: 'Plots must be on open land. That outline reaches onto a building, marked on the map.',
  road: 'Plots must be on open land. That outline crosses a road, marked on the map.',
  'not-open': 'That spot is not open land. Click one of the highlighted areas.',
}
