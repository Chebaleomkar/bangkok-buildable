import type { Job, JobResult } from './engineBridge'

/**
 * Latest-wins client for one engine worker. At most one job is in flight; while it runs, newer
 * requests replace each other and only the last is sent. The in-flight answer is still shown when
 * it lands, so a drag keeps updating; answers from before clear() are dropped.
 */
/** `onWorking` reports whether a job is running, queued or waiting on the delay, so the UI can say an answer is out of date. */
export function createEngineClient<J extends Job>(onResult: (out: JobResult<J> | null) => void, onError: (message: string) => void, delayMs = 0, onWorking?: (working: boolean) => void) {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
  let latest = 0
  let busy = false
  let pending: J | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let waiting = false
  let working = false
  const report = () => {
    const now = busy || pending !== null || waiting
    if (now !== working) onWorking?.((working = now))
  }

  const send = () => {
    waiting = false
    if (busy || !pending) return report()
    busy = true
    worker.postMessage({ id: ++latest, job: pending })
    pending = null
    report()
  }

  worker.onmessage = (e: MessageEvent<{ id: number; out?: JobResult<J>; error?: string }>) => {
    busy = false
    if (e.data.id === latest) {
      if (e.data.error !== undefined) onError(e.data.error)
      else onResult(e.data.out as JobResult<J>)
    }
    send()
  }
  worker.onerror = (e) => {
    busy = false
    onError(e.message || 'the engine worker stopped')
    send()
  }

  return {
    request(job: J) {
      pending = job
      clearTimeout(timer)
      if (delayMs) {
        waiting = true
        timer = setTimeout(send, delayMs)
        report()
      } else send()
    },
    clear() {
      pending = null
      waiting = false
      clearTimeout(timer)
      latest++
      onResult(null)
      report()
    },
    dispose() {
      clearTimeout(timer)
      worker.terminate()
    },
  }
}

/** A worker client for one kind of engine job. */
export type EngineClient<J extends Job> = ReturnType<typeof createEngineClient<J>>
