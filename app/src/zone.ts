import { booleanIntersects } from '@turf/boolean-intersects'
import { booleanWithin } from '@turf/boolean-within'
import { polygon } from '@turf/helpers'
import { ZONES, type ZoneId } from '@engine'
import raw from '../../research/zone.geojson?raw'
import type { Pt } from './geo'

type ZoneFeature = {
  type: 'Feature'
  geometry: { type: 'Polygon'; coordinates: Pt[][] }
  properties: { zone: string; block: string; plan: string; source_url: string[] }
}

const FEATURES = (JSON.parse(raw) as { features: ZoneFeature[] }).features

/** Used when the plot is off the traced map. Results are greyed out then. */
const FALLBACK: ZoneId = 'พ.5'

export type ZoneReading = {
  zone: ZoneId
  /** Zone with plan year, block and provenance, e.g. "พ.5 (2013 plan), block พ.5-3 / พ.5-4, traced from BMA sheet (±20 m)". */
  label: string
  sourceUrl: string | null
  /** Set when the plot is outside a modelled zone: the reason, shown instead of any result. */
  blocked: string | null
  warning: string | null
}

const isModelled = (zone: string): zone is ZoneId => zone in ZONES
const MODELLED = `This tool models zones ${Object.keys(ZONES).join(', ')} of the 2013 plan`
const NOTHING = 'so no envelope, rule results or designs are shown.'
const describe = (f: ZoneFeature) =>
  `${ZONES[f.properties.zone as ZoneId]?.label ?? `${f.properties.zone} (2013 plan)`}, block ${f.properties.block}, traced from BMA sheet (±20 m)`

export function readZone(ring: Pt[] | null): ZoneReading {
  const base = { zone: FALLBACK, label: `${ZONES[FALLBACK].label}, assumed`, sourceUrl: null, blocked: null, warning: null }
  if (!ring || ring.length < 3) return base
  const plot = polygon([[...ring, ring[0]]])
  const hits = FEATURES.filter((f) => booleanIntersects(plot, f))
  if (hits.length === 0) {
    return {
      ...base,
      blocked: `This plot is outside the zone map traced around Asok, so its zone is not known. ${MODELLED}, ${NOTHING}`,
    }
  }
  const home = hits.find((f) => booleanWithin(plot, f))
  if (home) {
    const z = home.properties.zone
    if (!isModelled(z)) {
      return { ...base, label: describe(home), sourceUrl: home.properties.source_url[0], blocked: `This plot is in ${z} (2013 plan), which is not modelled. ${MODELLED}, ${NOTHING}` }
    }
    return { zone: z, label: describe(home), sourceUrl: home.properties.source_url[0], blocked: null, warning: null }
  }
  const modelled = hits.filter((f) => isModelled(f.properties.zone))
  if (modelled.length === 0) {
    return { ...base, blocked: `This plot is in ${hits[0].properties.zone} (2013 plan), which is not modelled. ${MODELLED}, ${NOTHING}` }
  }
  const strictest = modelled.reduce((a, b) => (ZONES[b.properties.zone as ZoneId].far < ZONES[a.properties.zone as ZoneId].far ? b : a))
  const names = [...new Set(hits.map((f) => `${f.properties.zone} (2013 plan)`))]
  return {
    zone: strictest.properties.zone as ZoneId,
    label: describe(strictest),
    sourceUrl: strictest.properties.source_url[0],
    blocked: null,
    warning:
      names.length > 1
        ? `The plot straddles ${names.join(' and ')}. The more restrictive ${ZONES[strictest.properties.zone as ZoneId].label} is used. Zone edges are traced to ±20 m.`
        : `The plot crosses the edge of the traced zone map. Zone edges are traced to ±20 m.`,
  }
}
