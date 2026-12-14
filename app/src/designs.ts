import { analyze, generateDesigns, type Design, type EngineInput } from '@engine'

/** `site` is the plot and roads the designs were made for, so views never pair them with a newer outline. */
export type DesignsState = { state: 'ready'; designs: Design[]; site: { plot: EngineInput['plot']; roads: NonNullable<EngineInput['roads']> } } | { state: 'failed'; message: string }

export function runDesigns(input: EngineInput): DesignsState {
  try {
    const analysis = analyze(input)
    const designs = analysis.status === 'ok' ? generateDesigns(input, analysis) : []
    return { state: 'ready', designs, site: { plot: input.plot, roads: input.roads ?? [] } }
  } catch (e) {
    return { state: 'failed', message: e instanceof Error ? e.message : String(e) }
  }
}
