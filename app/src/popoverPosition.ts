/**
 * How far to move a popover card sideways so it sits inside its bounds (the panel's inner edges, or the
 * window), `margin` px clear of each side. A card wider than the room is pinned to the left edge.
 */
export function clampShift(card: { left: number; right: number }, bounds: { left: number; right: number }, margin = 8): number {
  const room = { left: bounds.left + margin, right: bounds.right - margin }
  if (card.right - card.left >= room.right - room.left) return room.left - card.left
  if (card.right > room.right) return room.right - card.right
  if (card.left < room.left) return room.left - card.left
  return 0
}
