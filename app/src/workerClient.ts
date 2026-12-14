import type { Job, JobResult } from './engineBridge'

/**
 * Latest-wins client for one engine worker. At most one job is in flight; while it runs, newer
 * requests replace each other and only the last is sent. Answers to superseded jobs are dropped.
 */
export function createEngineClient<J extends Job>(onResult: (out: JobResult<J> | null) => void, delayMs = 0) {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
  let latest = 0
  let busy = false
  let pending: J | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const send = () => {
    if (busy || !pending) return
    busy = true
    worker.postMessage({ id: ++latest, job: pending })
    pending = null
  }

  worker.onmessage = (e: MessageEvent<{ id: number; out: JobResult<J> }>) => {
    busy = false
    if (e.data.id === latest) onResult(e.data.out)
    send()
  }

  return {
    request(job: J) {
      pending = job
      clearTimeout(timer)
      if (delayMs) timer = setTimeout(send, delayMs)
      else send()
    },
    clear() {
      pending = null
      clearTimeout(timer)
      latest++
      onResult(null)
    },
    dispose() {
      clearTimeout(timer)
      worker.terminate()
    },
  }
}
