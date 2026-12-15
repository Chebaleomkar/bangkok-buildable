import type { GeoJSONStoreFeatures, TerraDraw } from 'terra-draw'
import { degenerateCorner, openRing, type Pt } from './geo'

export type Settled =
  | { kind: 'sound'; ring: Pt[] }
  /** The outline was degenerate and the store now holds `lastGood` again (read back, not assumed). */
  | { kind: 'reverted'; at: Pt; id: string | number; refused: boolean }
  /** Degenerate, and putting it back did not take: the caller must not claim it was put back. */
  | { kind: 'stuck'; at: Pt }
  | { kind: 'none' }

export const ringOf = (f: GeoJSONStoreFeatures | undefined): Pt[] | null =>
  f && f.geometry.type === 'Polygon' ? openRing(f.geometry.coordinates[0] as Pt[]) : null

const same = (a: Pt[] | null, b: Pt[]) => !!a && a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-9 && Math.abs(p[1] - b[i][1]) < 1e-9)

/**
 * After a reshape ends, check the stored outline. A degenerate one (a corner on another edge, which Terra Draw's
 * clamped drag can leave behind), or one `refuse` names a point for (it reaches onto a building), is replaced
 * by `lastGood`. Idempotent: on a sound outline it does nothing.
 */
export function settleOutline(draw: TerraDraw, id: string | number, lastGood: Pt[] | null, refuse: ((ring: Pt[]) => Pt | null) | null = null): Settled {
  const ring = ringOf(draw.getSnapshotFeature(id))
  if (!ring) return { kind: 'none' }
  const degenerate = degenerateCorner(ring)
  const at = degenerate ?? refuse?.(ring) ?? null
  if (!at) return { kind: 'sound', ring }
  // Put back for the open-land rule rather than a corner on an edge: the caller says which.
  const refused = !degenerate
  if (!lastGood) return { kind: 'stuck', at }
  const geometry = { type: 'Polygon' as const, coordinates: [[...lastGood, lastGood[0]]] }
  let nextId = id
  try {
    if (draw.getMode() === 'select') draw.deselectFeature(id)
    draw.updateFeatureGeometry(id, geometry)
  } catch {
    // Fall back to replacing the feature outright.
    draw.removeFeatures([id])
    const [added] = draw.addFeatures([{ type: 'Feature', geometry, properties: { mode: 'polygon' } }])
    if (!added?.valid) return { kind: 'stuck', at }
    nextId = added.id as string | number
  }
  return same(ringOf(draw.getSnapshotFeature(nextId)), lastGood) ? { kind: 'reverted', at, id: nextId, refused } : { kind: 'stuck', at }
}
