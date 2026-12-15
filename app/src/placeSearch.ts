import placesRaw from '../../research/site/places.geojson?raw'
import type { Pt } from './geo'

/** A named place from the offline gazetteer (research/site/places.geojson, OpenStreetMap names in English). */
export type Place = { name: string; kind: string; alt: string[]; at: Pt }

const PLACES: Place[] = (JSON.parse(placesRaw) as { features: { properties: { name: string; kind: string; alt?: string[] }; geometry: { coordinates: Pt } }[] }).features.map((f) => ({
  name: f.properties.name,
  kind: f.properties.kind,
  alt: f.properties.alt ?? [],
  at: f.geometry.coordinates,
}))

/**
 * Lower case, letters and digits only, and the romanisation's aspirate h dropped (ph/p, th/t, kh/k, ch/c), so
 * "Lumpini" finds Lumphini and "Prom Pong" finds Phrom Phong.
 */
const norm = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').replace(/([ptkc])h/g, '$1').replace(/\s+/g, ' ').trim()
const INDEX = PLACES.map((p) => ({ p, names: [p.name, ...p.alt].map(norm) }))

/**
 * Places matching what the user typed: a name or another spelling that starts with it first, then one with a
 * word that starts with it, then one that contains it. At most `limit`.
 */
export function searchPlaces(query: string, limit = 8): Place[] {
  const q = norm(query)
  if (q.length < 2) return []
  const rank = (names: string[]) =>
    names.some((n) => n.startsWith(q)) ? 0 : names.some((n) => n.split(' ').some((w) => w.startsWith(q))) ? 1 : names.some((n) => n.includes(q)) ? 2 : 3
  return INDEX.map(({ p, names }) => ({ p, r: rank(names) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || a.p.name.length - b.p.name.length)
    .slice(0, limit)
    .map((x) => x.p)
}

/** "station", "subdistrict" … as a user reads it. */
export const KIND_WORDS: Record<string, string> = {
  station: 'Station',
  road: 'Road',
  soi: 'Lane (soi)',
  district: 'District',
  subdistrict: 'Sub-district',
  neighbourhood: 'Neighbourhood',
  embassy: 'Embassy',
  landmark: 'Landmark',
  hotel: 'Hotel',
  temple: 'Temple',
  park: 'Park',
  hospital: 'Hospital',
  mall: 'Shopping mall',
  university: 'University',
}
