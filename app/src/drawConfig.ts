/**
 * Terra Draw's polygon mode finishes the outline on a click this close to the first or last corner.
 * Its 40 px default dropped edges under about 12 m at zoom 19 (the demo plot has 4.3 m edges); 8 px
 * still lets a click on the first corner, or a double-click on the last, finish it.
 * Checked by `npx tsx scripts/check-draw.mts`.
 */
export const DRAW_POINTER_DISTANCE_PX = 8
