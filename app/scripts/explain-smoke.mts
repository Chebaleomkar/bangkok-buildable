// Posts the demo-plot facts to a running /api/explain and prints the reply with the grounding verdict.
// Start `vercel dev` at the repo root first (see api/README.md), then from app/:
//   node scripts/explain-smoke.mts [url]        default url: http://localhost:3000/api/explain
// The facts are src/explain/fixtures/demo-facts.json, written by the facts snapshot test.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url))
const vite = { configFile: false as const, resolve: { alias: { '@engine': path('../../engine/src/index.ts') } } }
const { checkReply, sourceText } = (await runnerImport<typeof import('../src/explain/llm.ts')>(path('../src/explain/llm.ts'), vite)).module

const url = process.argv[2] ?? 'http://localhost:3000/api/explain'
const facts = JSON.parse(readFileSync(new URL('../src/explain/fixtures/demo-facts.json', import.meta.url), 'utf8'))
const source = sourceText(facts)

process.exitCode = 1
const status = await fetch(url).then(async (r) => ({ code: r.status, body: await r.text() }))
console.log(`GET ${url} -> ${status.code} ${status.body}`)
if (status.code !== 200) {
  console.log(status.code === 501 ? 'AI path is off: no EXPLAIN_API_KEY in the server env.' : 'Endpoint not reachable as expected.')
} else {
  await explain()
}

// process.exit() right after fetch trips a libuv assertion on Windows, so only the exit code is set.
async function explain() {
  const started = Date.now()
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', origin: new URL(url).origin }, body: JSON.stringify({ facts, source }) })
  const body = (await res.json()) as { text?: string; model?: string; error?: string }
  console.log(`POST -> ${res.status} in ${((Date.now() - started) / 1000).toFixed(1)} s${body.model ? `, model ${body.model}` : ''}`)
  if (typeof body.text !== 'string') {
    console.log(`No text: ${body.error ?? 'unknown error'}`)
    process.exitCode = 1
    return
  }

  console.log('\n' + body.text + '\n')
  const verdict = checkReply(body.text, facts, source)
  if (verdict.kind === 'ready') console.log('GROUNDED: every number is in the facts and only the wording changed. The app would show this text.')
  else if (verdict.kind === 'withheld') console.log(`REJECTED: not in the facts: ${verdict.ungrounded.join(', ')}. The app would show the plain explanation.`)
  else console.log(`REJECTED: ${verdict.message}. The app would show the plain explanation.`)
  process.exitCode = verdict.kind === 'ready' ? 0 : 2
}
