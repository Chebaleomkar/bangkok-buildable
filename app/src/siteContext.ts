import { useMemo } from 'react'
import { bboxOf, mostlyInside, type Pt } from './geo'
import { CONTEXT_RADIUS_M, type Building } from './sites'

/**
 * The mapped buildings around a plot: the ones standing on it are hidden (the design replaces them), and the
 * count of those within CONTEXT_RADIUS_M is for the context line.
 */
export function useSiteContext(buildings: Building[], ring: Pt[] | null) {
  // A string key, so the building layer recolours only when the set inside the plot changes.
  const hiddenKey = useMemo(() => {
    if (!ring) return ''
    const lons = ring.map((p) => p[0])
    const lats = ring.map((p) => p[1])
    const [w, e, s, n] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
    return buildings
      .filter((b) => !b.ring.every(([x, y]) => x < w || x > e || y < s || y > n) && mostlyInside(b.ring, ring))
      .map((b) => b.id)
      .join(',')
  }, [buildings, ring])
  const replacedCount = hiddenKey ? hiddenKey.split(',').length : 0
  // The buildings mostly inside the plot: shown faded, as the new building would replace them.
  const replaced = useMemo(() => new Set(hiddenKey ? hiddenKey.split(',').map(Number) : []), [hiddenKey])
  const neighbours = useMemo(() => buildings.filter((b) => !replaced.has(b.id)), [buildings, replaced])
  const nearbyCount = useMemo(() => {
    if (!ring) return null
    const box = bboxOf(ring, CONTEXT_RADIUS_M)
    return neighbours.filter((b) => b.ring.some(([x, y]) => x >= box.west && x <= box.east && y >= box.south && y <= box.north)).length
  }, [ring, neighbours])
  return { replacedCount, replaced, nearbyCount }
}
