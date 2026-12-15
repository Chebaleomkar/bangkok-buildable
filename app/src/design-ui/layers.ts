import type { Layer } from '@deck.gl/core'
import { LineLayer, PolygonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import { ACCENT_DEEP_RGB, ACCENT_RGB } from '../theme'
import type { DesignView, Pin, ViewVolume } from './types'

const INK: [number, number, number] = [28, 27, 26]
const PAPER: [number, number, number] = [250, 249, 246]

/** `layerProps` is spread into every layer, for MapView's `beforeId` placement. */
export type LayerPlacement = { beforeId?: string }

/** Pins for FAIL lines and lines at their limit, labelled with the rule's plain name, with the measured span drawn. The focused one is enlarged. */
export function findingPins(design: DesignView, selectedFindingId: string | null, layerProps: LayerPlacement = {}): Layer[] {
  const colour = (p: Pin): [number, number, number] => (p.kind === 'fail' ? ACCENT_RGB : INK)
  const focused = (p: Pin) => p.lineId === selectedFindingId
  const spans = design.pins.filter((p) => p.span)
  return [
    new LineLayer<Pin>({
      id: `design-pin-spans-${design.id}`,
      ...layerProps,
      data: spans,
      getSourcePosition: (p) => [...p.span![0]],
      getTargetPosition: (p) => [...p.span![1]],
      getColor: colour,
      getWidth: (p) => (focused(p) ? 3 : 2),
      widthUnits: 'pixels',
      parameters: { depthCompare: 'always' },
      updateTriggers: { getWidth: selectedFindingId },
    }),
    new ScatterplotLayer<Pin>({
      id: `design-pins-${design.id}`,
      ...layerProps,
      data: design.pins,
      getPosition: (p) => [...p.position],
      radiusUnits: 'pixels',
      getRadius: (p) => (focused(p) ? 9 : 6),
      stroked: true,
      filled: true,
      getFillColor: (p) => (focused(p) ? colour(p) : PAPER),
      getLineColor: colour,
      lineWidthUnits: 'pixels',
      getLineWidth: 2,
      billboard: true,
      parameters: { depthCompare: 'always' },
      updateTriggers: { getRadius: selectedFindingId, getFillColor: selectedFindingId },
    }),
    new TextLayer<Pin>({
      id: `design-pin-labels-${design.id}`,
      ...layerProps,
      data: design.pins,
      getPosition: (p) => [...p.position],
      getText: (p) => p.label,
      getSize: (p) => (focused(p) ? 14 : 12),
      getColor: colour,
      // Well above the pin (and the edge labels round the plot), stacked when pins share a spot.
      getPixelOffset: (p) => [0, -30 - 20 * p.stack],
      fontFamily: 'ui-sans-serif, system-ui, "Segoe UI", sans-serif',
      fontWeight: 600,
      background: true,
      getBackgroundColor: [...PAPER, 235],
      backgroundPadding: [4, 2],
      characterSet: 'auto',
      billboard: true,
      parameters: { depthCompare: 'always' },
      updateTriggers: { getSize: selectedFindingId },
    }),
  ]
}

/** The design's volumes, solid in the accent colour, plus its finding pins. */
export function designLayers(design: DesignView, selectedFindingId: string | null = null, layerProps: LayerPlacement = {}): Layer[] {
  return [
    new PolygonLayer<ViewVolume>({
      id: `design-volumes-${design.id}`,
      ...layerProps,
      data: design.volumes,
      getPolygon: (v) => v.polygon.map((p) => [p[0], p[1], v.baseZ]),
      getElevation: (v) => v.topZ - v.baseZ,
      extruded: true,
      wireframe: true,
      getFillColor: [...ACCENT_DEEP_RGB, 225],
      getLineColor: [...INK, 200],
      lineWidthMinPixels: 1,
      material: { ambient: 0.5, diffuse: 0.6, shininess: 8, specularColor: [60, 60, 60] },
    }),
    ...findingPins(design, selectedFindingId, layerProps),
  ]
}
