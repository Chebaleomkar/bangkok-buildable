// Seam for concept designs (brief 04). The engine's `generateDesigns` lands separately; until it is
// exported this module reports "coming" and the panel says so. Design UI belongs to the next brief.
import * as engine from '@engine'
import type { EngineInput } from '@engine'

type Named = { name?: string; id?: string; typology?: string }
type GenerateDesigns = (input: EngineInput, analysis: ReturnType<typeof engine.analyze>) => Named[]

export type DesignsState = { state: 'coming' } | { state: 'ready'; names: string[] } | { state: 'failed'; message: string }

const generateDesigns = (engine as Record<string, unknown>).generateDesigns as GenerateDesigns | undefined

export function runDesigns(input: EngineInput): DesignsState {
  if (!generateDesigns) return { state: 'coming' }
  try {
    const analysis = engine.analyze(input)
    if (analysis.status !== 'ok') return { state: 'ready', names: [] }
    const designs = generateDesigns(input, analysis)
    return { state: 'ready', names: designs.map((d, i) => d.name ?? d.typology ?? d.id ?? `Design ${i + 1}`) }
  } catch (e) {
    return { state: 'failed', message: e instanceof Error ? e.message : String(e) }
  }
}
