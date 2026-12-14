import type { EnvelopeInput, Slab } from './engineBridge'
import type { EnvelopeRequest, EnvelopeResponse } from './envelope.worker'

type Listener = (slabs: Slab[]) => void

/** Latest-wins client for the envelope worker. Requests are coalesced to one per animation frame. */
export function createEnvelopeClient(onResult: Listener) {
  const worker = new Worker(new URL('./envelope.worker.ts', import.meta.url), { type: 'module' })
  let latest = 0
  let pending: EnvelopeInput | null = null
  let frame = 0

  worker.onmessage = (e: MessageEvent<EnvelopeResponse>) => {
    if (e.data.id === latest) onResult(e.data.slabs)
  }

  const flush = () => {
    frame = 0
    if (!pending) return
    const req: EnvelopeRequest = { id: ++latest, input: pending }
    pending = null
    worker.postMessage(req)
  }

  return {
    request(input: EnvelopeInput) {
      pending = input
      if (!frame) frame = requestAnimationFrame(flush)
    },
    clear() {
      pending = null
      latest++
      onResult([])
    },
    dispose() {
      cancelAnimationFrame(frame)
      worker.terminate()
    },
  }
}
