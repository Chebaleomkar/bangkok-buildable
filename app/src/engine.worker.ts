import { runAnalyze, runCosts, type Job } from './engineBridge'

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data
  const out = job.kind === 'analyze' ? runAnalyze(job.input) : runCosts(job.input)
  self.postMessage({ id, out })
}
