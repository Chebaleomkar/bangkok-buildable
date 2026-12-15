import type { Map as MapLibreMap } from 'maplibre-gl'
import type { ExplainFacts } from '../explain/facts'

export interface ReportInput {
  /** The facts the explanation panel uses (useExplainFacts). */
  facts: ExplainFacts
  /** A JPEG data URL of the map, from snapshotMap. Left out of the report when missing. */
  mapImage?: string | null
  date?: Date
  fileName?: string
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * Builds the PDF report in the browser and saves it. The writer and the report text load on the first
 * click, so they add nothing to the first page load.
 */
export async function downloadReport(r: ReportInput): Promise<void> {
  const date = r.date ?? new Date()
  const [{ reportContent }, { renderReport, parseColour }] = await Promise.all([import('./content'), import('./render')])
  // The report takes the app's ink and accent colours when the theme sets them as plain colours.
  const css = getComputedStyle(document.documentElement)
  const ink = parseColour(css.getPropertyValue('--ink')) ?? undefined
  const accent = parseColour(css.getPropertyValue('--accent')) ?? undefined
  const bytes = renderReport(reportContent(r.facts, date), r.mapImage, { ink, accent })
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = r.fileName ?? `Plotwise-report-${isoDay(date)}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * A JPEG of the map as drawn now, deck.gl layers included (they share the map's canvas). The canvas is read
 * inside the next render, while its buffer still holds the frame, so the map needs no preserveDrawingBuffer.
 * Null if the browser refuses to read the canvas.
 */
export function snapshotMap(map: MapLibreMap, quality = 0.85): Promise<string | null> {
  return new Promise((resolve) => {
    map.once('render', () => {
      try {
        resolve(map.getCanvas().toDataURL('image/jpeg', quality))
      } catch {
        resolve(null)
      }
    })
    map.triggerRepaint()
  })
}
