import { analyze, generateDesigns, type Design, type EngineInput } from '@engine'

export type DesignsState = { state: 'ready'; designs: Design[] } | { state: 'failed'; message: string }

export function runDesigns(input: EngineInput): DesignsState {
  try {
    const analysis = analyze(input)
    return { state: 'ready', designs: analysis.status === 'ok' ? generateDesigns(input, analysis) : [] }
  } catch (e) {
    return { state: 'failed', message: e instanceof Error ? e.message : String(e) }
  }
}
