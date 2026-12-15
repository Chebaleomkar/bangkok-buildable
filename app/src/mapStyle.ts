import type * as maplibregl from 'maplibre-gl'

/** The model table: a calm warm-grey ground that the clay buildings and the tangerine envelope stand on. */
export const GROUND = '#EFEDE8'
const BLOCK = '#E9E6E0'
const ROAD = '#F8F7F4'
const ROAD_EDGE = '#DEDAD3'
const PARK = '#D5DDCB'
const WATER = '#C3CFD6'
const LABEL = '#6E7177'
const TRANSIT = '#1F8C50'

/**
 * A label's English name, or nothing. OpenMapTiles fills name_en with the local (Thai) name when there is no
 * English one, so name_en counts only when it differs from name.
 */
const ENGLISH_NAME = ['coalesce', ['get', 'name:en'], ['case', ['!=', ['get', 'name_en'], ['get', 'name']], ['get', 'name_en'], '']] as maplibregl.ExpressionSpecification

/** The labels that stay: major road names and district names. Everything else is hidden to keep the table quiet. */
const KEEP_LABELS = new Set(['highway-name-major', 'label_other', 'label_village', 'label_town', 'label_city', 'label_city_capital'])

const paint = (map: maplibregl.Map, id: string, key: string, value: unknown) => map.getLayer(id) && map.setPaintProperty(id, key, value)

/**
 * Restyles OpenFreeMap's Positron as an architect's site model: plain ground, roads a touch lighter than
 * the blocks, sage parks, grey-blue water, the rail lines in green, and a few small English labels.
 * Runs once at style load.
 */
export function styleAsModel(map: maplibregl.Map) {
  for (const l of map.getStyle().layers) {
    const id = l.id
    if (l.type === 'background') paint(map, id, 'background-color', GROUND)
    else if (l.type === 'fill') {
      if (id === 'park' || id === 'landcover_wood') paint(map, id, 'fill-color', PARK)
      else if (id === 'water') paint(map, id, 'fill-color', WATER)
      else paint(map, id, 'fill-color', BLOCK)
      paint(map, id, 'fill-opacity', 1)
    } else if (l.type === 'line') {
      if (id === 'waterway') paint(map, id, 'line-color', WATER)
      else if (id.startsWith('railway_transit')) {
        paint(map, id, 'line-color', TRANSIT)
        paint(map, id, 'line-opacity', 0.85)
      } else if (id.includes('casing')) paint(map, id, 'line-color', ROAD_EDGE)
      else if (id.startsWith('highway') || id.startsWith('road') || id.startsWith('tunnel')) paint(map, id, 'line-color', ROAD)
    } else if (l.type === 'symbol') {
      if (!KEEP_LABELS.has(id)) {
        map.setLayoutProperty(id, 'visibility', 'none')
        continue
      }
      map.setLayoutProperty(id, 'text-field', ENGLISH_NAME)
      map.setLayoutProperty(id, 'text-size', id === 'highway-name-major' ? 11 : 12)
      paint(map, id, 'text-color', LABEL)
      paint(map, id, 'text-halo-color', 'rgba(255, 255, 255, 0.9)')
      paint(map, id, 'text-halo-width', 1.2)
    }
  }
  // A pale sky over the horizon, fading into the ground colour, so a pitched view does not end in a hard edge.
  map.setSky({
    'sky-color': '#DCE5EC',
    'horizon-color': '#F3F1EC',
    'fog-color': GROUND,
    'sky-horizon-blend': 0.6,
    'horizon-fog-blend': 0.8,
    'fog-ground-blend': 0.5,
    'atmosphere-blend': 0,
  })
}

/** The ground colour as RGB, for fading far buildings into it. */
export const GROUND_RGB: [number, number, number] = [0xef, 0xed, 0xe8]
