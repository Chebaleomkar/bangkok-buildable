import { runAnalyze, runCosts, type Job } from './engineBridge'

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data
  try {
    const out = job.kind === 'analyze' ? runAnalyze(job.input) : runCosts(job.input)
    self.postMessage({ id, out })
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
