/** Plan indigo (index.css --accent): the envelope, road edges and everything that is the user's proposal. */
export const ACCENT_RGB: [number, number, number] = [61, 47, 217]
export const ACCENT = '#3D2FD9'
/** A darker indigo for the concept designs, so they read apart from the envelope. */
export const ACCENT_DEEP_RGB: [number, number, number] = [36, 26, 140]
export const INK = '#15171c'
export const INK_RGB: [number, number, number] = [21, 23, 28]

/** Survey-style edge letters: A, B, … Z, AA, AB, … */
export function edgeName(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : edgeName(Math.floor(i / 26) - 1) + edgeName(i % 26)
}
