import { computeEnvelope, type EnvelopeInput, type Slab } from './engineBridge'

export type EnvelopeRequest = { id: number; input: EnvelopeInput }
export type EnvelopeResponse = { id: number; slabs: Slab[] }

self.onmessage = (e: MessageEvent<EnvelopeRequest>) => {
  const { id, input } = e.data
  const res: EnvelopeResponse = { id, slabs: computeEnvelope(input) }
  self.postMessage(res)
}
