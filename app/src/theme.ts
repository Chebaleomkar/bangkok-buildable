export const ACCENT = '#2f45b4'
export const ACCENT_RGB: [number, number, number] = [47, 69, 180]
export const INK = '#23262b'
export const INK_RGB: [number, number, number] = [35, 38, 43]
export const GREY_RGB: [number, number, number] = [120, 124, 130]
export const TAGGED_RGB: [number, number, number] = [196, 199, 204]
export const ESTIMATED_RGB: [number, number, number] = [226, 228, 231]

/** Survey-style edge letters: A, B, … Z, AA, AB, … */
export function edgeName(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : edgeName(Math.floor(i / 26) - 1) + edgeName(i % 26)
}
