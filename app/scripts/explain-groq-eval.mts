// Compares Groq models on the AI rewording of the explanation: four plots, each model once per plot
// (or --repeat times). Every reply goes through the app's own checkReply: the number guard, then the
// wording check. Run from app/:
//   node scripts/explain-groq-eval.mts --dry                 prints the four source texts, no calls
//   node scripts/explain-groq-eval.mts [--models a,b] [--cases demo,k12,lowrise,faroff] [--repeat n] [--gap seconds]
// The key is GROQ_API_KEY in the repo root's .env.local (or the file EXPLAIN_ENV_FILE names), read at
// runtime and sent only to Groq. Each reply is saved to a JSON file in the OS temp folder.
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import { readProvider, rewrite } from '../../api/explain.ts'

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url))
const vite = { configFile: false as const, resolve: { alias: { '@engine': path('../../engine/src/index.ts') } } }
const load = async <T,>(file: string) => (await runnerImport<T>(path(file), vite)).module
const { demoFacts, DEMO_INPUT } = await load<typeof import('../src/explain/demoFacts.ts')>('../src/explain/demoFacts.ts')
const { checkReply, sourceText } = await load<typeof import('../src/explain/llm.ts')>('../src/explain/llm.ts')
const { RULE_IDS } = await load<typeof import('../../engine/src/index.ts')>('../../engine/src/index.ts')
const { ring, rectangle } = await load<typeof import('../../engine/test/fixtures.ts')>('../../engine/test/fixtures.ts')

const CASES = {
  demo: DEMO_INPUT,
  k12: { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 12 }] },
  lowrise: { plot: ring(rectangle(0, 0, 26, 80)), roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo' },
  faroff: { ...DEMO_INPUT, enabledRules: RULE_IDS.filter((id) => id !== 'P1' && id !== 'M33-5') },
} as const
type CaseId = keyof typeof CASES

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i < 0 ? undefined : process.argv[i + 1]
}
const models = (arg('models') ?? 'openai/gpt-oss-120b,qwen/qwen3.8-27b').split(',')
const cases = (arg('cases')?.split(',') ?? Object.keys(CASES)) as CaseId[]
const repeat = Number(arg('repeat') ?? 1)
/** Groq's free tier allows a few thousand tokens a minute and one call is about 5,700, so calls are spaced out. */
const gapMs = Number(arg('gap') ?? 65) * 1000

const inputs = cases.map((id) => {
  const facts = demoFacts(CASES[id] as typeof DEMO_INPUT)
  return { id, facts, source: sourceText(facts) }
})

if (process.argv.includes('--dry')) {
  for (const c of inputs) console.log(`=== ${c.id} (${c.source.length} chars, facts ${JSON.stringify(c.facts).length} chars)\n${c.source}\n`)
} else {
  const envFile = process.env.EXPLAIN_ENV_FILE ?? path('../../.env.local')
  const key = /^GROQ_API_KEY=(.+)$/m.exec(readFileSync(envFile, 'utf8'))?.[1]?.trim()
  if (!key) throw new Error(`No GROQ_API_KEY in ${envFile}`)

  type Row = { model: string; case: CaseId; secs: number; tokens: string; numbers: string; wording: string; zone: boolean; gfaMisread: boolean; pass: boolean; text: string | null; error?: string }
  const rows: Row[] = []
  let calls = 0
  for (const model of models) {
    const provider = readProvider({ EXPLAIN_PROVIDER: 'groq', EXPLAIN_API_KEY: key, EXPLAIN_MODEL: model })!
    for (let r = 0; r < repeat; r++) {
      for (const c of inputs) {
        let usage = ''
        // Reads the token counts from a copy of the response; rewrite() itself returns only the text.
        const counting = async (url: string, init: RequestInit) => {
          calls++
          const res = await fetch(url, init)
          const body = (await res.clone().json().catch(() => ({}))) as { usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } }
          usage = `${body.usage?.prompt_tokens ?? '?'}/${body.usage?.completion_tokens ?? '?'}`
          if (!res.ok) usage += ` (${body.error?.message ?? 'no message'})`
          return res
        }
        if (calls > 0) await new Promise((r) => setTimeout(r, gapMs))
        const started = Date.now()
        let text: string | null = null
        let error: string | undefined
        try {
          text = await rewrite(provider, c.source, c.facts, counting)
        } catch (e) {
          error = e instanceof Error ? e.message : String(e)
        }
        const secs = (Date.now() - started) / 1000
        const verdict = text ? checkReply(text, c.facts, c.source) : null
        rows.push({
          model,
          case: c.id,
          secs,
          tokens: usage,
          numbers: !verdict ? '-' : verdict.kind === 'withheld' ? verdict.ungrounded.join(', ') : 'ok',
          wording: !verdict || verdict.kind === 'withheld' ? '-' : verdict.kind === 'failed' ? verdict.message : 'ok',
          zone: !!text?.includes(c.facts.zone),
          gfaMisread: !!text && /ground floor area|gross floor area/i.test(text),
          pass: verdict?.kind === 'ready',
          text,
          error,
        })
        const last = rows[rows.length - 1]
        console.log(`${model} ${c.id}: ${last.pass ? 'PASS' : 'FAIL'} in ${secs.toFixed(1)} s, tokens in/out ${usage}${error ? `, error: ${error}` : ''}`)
      }
    }
  }

  const out = join(tmpdir(), `explain-groq-eval-${Date.now()}.json`)
  writeFileSync(out, JSON.stringify(rows, null, 2))
  console.log(`\n${calls} Groq calls. Replies saved to ${out}\n`)
  console.log('| model | case | pass | numbers | wording | zone verbatim | "ground/gross floor area" | s | tokens in/out |')
  console.log('|---|---|---|---|---|---|---|---|---|')
  for (const r of rows) console.log(`| ${r.model} | ${r.case} | ${r.pass ? 'yes' : 'no'} | ${r.error ?? r.numbers} | ${r.wording} | ${r.zone ? 'yes' : 'no'} | ${r.gfaMisread ? 'yes' : 'no'} | ${r.secs.toFixed(1)} | ${r.tokens} |`)
  for (const model of models) {
    const mine = rows.filter((r) => r.model === model)
    console.log(`${model}: ${mine.filter((r) => r.pass).length}/${mine.length} pass`)
  }
}
