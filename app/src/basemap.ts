import type * as maplibregl from 'maplibre-gl'

export type Basemap = 'satellite' | 'map'

const SOURCE = 'esri-imagery'
const LAYER = 'satellite'
/** Esri World Imagery: free raster tiles, no key. */
const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
/** Tile errors before any imagery loaded that mean the service is down: the map falls back to the vector style. */
const FAILS_BEFORE_FALLBACK = 4

/** Vector layers the photo replaces: flat fills that would cover it. Roads, rail and labels stay on top. */
const isFill = (l: maplibregl.LayerSpecification) => l.type === 'fill' || l.type === 'background'
/** Road and rail lines stay, fainter, so the photo reads and the roads still show. */
const isLine = (l: maplibregl.LayerSpecification) => l.type === 'line' && !l.id.startsWith('boundary')
const isTransit = (id: string) => id.startsWith('railway_transit')

type Saved = { layer: string; kind: 'paint' | 'layout'; key: string; value: unknown }

/**
 * Adds the aerial photo under the vector style and switches between the two. Labels stay English
 * (the text-field set at load) and gain a dark halo on the photo. The BTS and MRT lines are drawn in
 * a strong colour in both modes.
 */
export function installBasemap(map: maplibregl.Map, onFallback: () => void) {
  const layers = map.getStyle().layers
  const firstAbove = layers.find((l) => !isFill(l) || l.id === 'park')?.id
  map.addSource(SOURCE, { type: 'raster', tiles: [TILES], tileSize: 256, maxzoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' })
  map.addLayer({ id: LAYER, type: 'raster', source: SOURCE, paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.05 } }, firstAbove)

  for (const l of layers) {
    if (!isTransit(l.id) || l.type !== 'line') continue
    map.setPaintProperty(l.id, 'line-color', '#1f9e57')
    map.setPaintProperty(l.id, 'line-opacity', 0.9)
  }

  // What the satellite mode changes, so the map mode can put it back.
  const saved: Saved[] = []
  const change = (layer: string, kind: Saved['kind'], key: string, value: unknown) => {
    const get = kind === 'paint' ? map.getPaintProperty(layer, key) : map.getLayoutProperty(layer, key)
    saved.push({ layer, kind, key, value: get })
    if (kind === 'paint') map.setPaintProperty(layer, key, value)
    else map.setLayoutProperty(layer, key, value)
  }

  let mode: Basemap = 'map'
  const set = (next: Basemap) => {
    if (next === mode) return
    for (const s of saved.splice(0).reverse()) {
      if (s.kind === 'paint') map.setPaintProperty(s.layer, s.key, s.value)
      else map.setLayoutProperty(s.layer, s.key, s.value)
    }
    mode = next
    map.setLayoutProperty(LAYER, 'visibility', next === 'satellite' ? 'visible' : 'none')
    if (next === 'map') return
    for (const l of map.getStyle().layers) {
      if (l.id === LAYER) continue
      if (isFill(l)) change(l.id, 'layout', 'visibility', 'none')
      else if (isLine(l) && !isTransit(l.id)) change(l.id, 'paint', 'line-opacity', 0.35)
      else if (l.type === 'symbol') {
        change(l.id, 'paint', 'text-color', '#ffffff')
        change(l.id, 'paint', 'text-halo-color', 'rgba(15, 17, 22, 0.85)')
        change(l.id, 'paint', 'text-halo-width', 1.6)
      }
    }
  }

  // Fall back to the vector style if the imagery service fails before any tile arrives.
  let loaded = false
  let fails = 0
  map.on('data', (e) => {
    if ((e as { sourceId?: string; tile?: unknown }).sourceId === SOURCE && (e as { tile?: unknown }).tile) loaded = true
  })
  map.on('error', (e) => {
    if (loaded || (e as { sourceId?: string }).sourceId !== SOURCE) return
    if (++fails === FAILS_BEFORE_FALLBACK) {
      set('map')
      onFallback()
    }
  })

  set('satellite')
  return { set, mode: () => mode }
}
