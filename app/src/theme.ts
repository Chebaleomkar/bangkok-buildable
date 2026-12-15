/** Plotwise tangerine for the map (brighter than index.css --accent, which is set for text contrast): the plot, envelope and road edges. */
export const ACCENT_RGB: [number, number, number] = [242, 106, 27]
export const ACCENT = '#F26A1B'
/** A deep burnt orange for the concept designs, so they read apart from the envelope. */
export const ACCENT_DEEP_RGB: [number, number, number] = [138, 46, 8]
export const INK = '#15171c'
export const INK_RGB: [number, number, number] = [21, 23, 28]

/** Survey-style edge letters: A, B, … Z, AA, AB, … */
export function edgeName(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : edgeName(Math.floor(i / 26) - 1) + edgeName(i % 26)
}
