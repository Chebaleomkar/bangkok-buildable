import { useMemo } from 'react'
import { bboxOf, mostlyInside, type Pt } from './geo'
import { CONTEXT_RADIUS_M, type Building } from './sites'

/**
 * The mapped buildings around a plot: the ones standing on it are hidden (the design replaces them), and the
 * count of those within CONTEXT_RADIUS_M is for the context line.
 */
export function useSiteContext(buildings: Building[], ring: Pt[] | null) {
  // A string key, so the neighbour layer rebuilds only when the hidden set changes.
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
  const hiddenCount = hiddenKey ? hiddenKey.split(',').length : 0
  const visibleBuildings = useMemo(() => {
    const hidden = new Set(hiddenKey ? hiddenKey.split(',').map(Number) : [])
    return buildings.filter((b) => !hidden.has(b.id))
  }, [buildings, hiddenKey])
  const nearbyCount = useMemo(() => {
    if (!ring) return null
    const box = bboxOf(ring, CONTEXT_RADIUS_M)
    return visibleBuildings.filter((b) => b.ring.some(([x, y]) => x >= box.west && x <= box.east && y >= box.south && y <= box.north)).length
  }, [ring, visibleBuildings])
  return { hiddenCount, visibleBuildings, nearbyCount }
}
