/**
 * POST /api/explain: words the engine's facts in plain English through an LLM. GET reports whether
 * a key is configured. The key and provider come from server env vars only. Without a key both
 * methods answer 501 { enabled: false }, so the app never shows the AI option.
 *
 * Self-contained on purpose: no npm packages and no imports from app/ or engine/, because Vercel
 * builds this folder on its own. The browser checks every number in the reply (app/src/explain/ground.ts).
 */

export interface ExplainEnv {
  EXPLAIN_PROVIDER?: string
  EXPLAIN_API_KEY?: string
  EXPLAIN_MODEL?: string
  EXPLAIN_BASE_URL?: string
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** The facts object is about 12 KB on the demo plot. Anything far larger is not ours. */
const MAX_BODY_BYTES = 64 * 1024
const MAX_TOKENS = 8000
/** The current Claude Sonnet (claude-api skill, models table). */
const ANTHROPIC_DEFAULT_MODEL = 'claude-sonnet-5-5'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'

export const SYSTEM_PROMPT =
  'You explain zoning results to a Bangkok property developer. Use ONLY the facts JSON. Never introduce a number that isn\'t in the facts. Cite rule names as given. Plain English, short paragraphs.'

const INSTRUCTIONS = [
  'Write the explanation under these headings, each on its own line starting with "## ", in this order:',
  '## What you can build',
  '## Why this height and shape',
  '## What would change it',
  '## What this does not check',
  'Add "## The designs" last only if the facts list designs, with one paragraph per design: why it passes or fails, and its main trade-off against the others.',
  'Copy every number exactly as the facts write it in a "text" field, with its unit. Do not round, add, subtract or compare numbers into new ones. Write rule IDs and zone labels exactly as given.',
  'Where a rule status is UNVERIFIED, say it is unverified.',
].join('\n')

type Provider = { kind: 'anthropic'; key: string; model: string; baseUrl: string } | { kind: 'openai-compatible'; key: string; model: string; baseUrl: string }

/** Null when the AI path is off: no key, an unknown provider, or an OpenAI-compatible provider without a model or URL. */
export function readProvider(env: ExplainEnv): Provider | null {
  const key = env.EXPLAIN_API_KEY?.trim()
  if (!key) return null
  const kind = (env.EXPLAIN_PROVIDER?.trim() || 'anthropic') as Provider['kind']
  const model = env.EXPLAIN_MODEL?.trim()
  if (kind === 'anthropic') return { kind, key, model: model || ANTHROPIC_DEFAULT_MODEL, baseUrl: env.EXPLAIN_BASE_URL?.trim() || ANTHROPIC_URL }
  if (kind === 'openai-compatible' && model && env.EXPLAIN_BASE_URL?.trim()) return { kind, key, model, baseUrl: env.EXPLAIN_BASE_URL.trim().replace(/\/+$/, '') }
  return null
}

export interface Reply {
  status: number
  body: Record<string, unknown>
}

export async function handle(method: string, rawBody: string | null, env: ExplainEnv, fetchImpl: Fetch = fetch): Promise<Reply> {
  const provider = readProvider(env)
  if (!provider) return { status: 501, body: { enabled: false } }
  if (method === 'GET') return { status: 200, body: { enabled: true, provider: provider.kind, model: provider.model } }
  if (method !== 'POST') return { status: 405, body: { error: 'Use GET or POST.' } }

  if (!rawBody || rawBody.length > MAX_BODY_BYTES) return { status: 413, body: { error: 'Body missing or too large.' } }
  let facts: unknown
  try {
    facts = (JSON.parse(rawBody) as { facts?: unknown }).facts
  } catch {
    return { status: 400, body: { error: 'Body is not JSON.' } }
  }
  if (!facts || typeof facts !== 'object' || Array.isArray(facts)) return { status: 400, body: { error: 'Expected { facts: {...} }.' } }

  const user = `${INSTRUCTIONS}\n\nFacts JSON:\n${JSON.stringify(facts)}`
  try {
    const text = provider.kind === 'anthropic' ? await callAnthropic(provider, user, fetchImpl) : await callOpenAiCompatible(provider, user, fetchImpl)
    return text ? { status: 200, body: { text, model: provider.model } } : { status: 502, body: { error: 'The model returned no text.' } }
  } catch (e) {
    return { status: 502, body: { error: e instanceof Error ? e.message : String(e) } }
  }
}

async function callAnthropic(p: Provider, user: string, fetchImpl: Fetch): Promise<string | null> {
  const res = await fetchImpl(p.baseUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': p.key,
      'anthropic-version': '2026-10-21',
      // Server-side fallback on a refusal, routed by refusal category.
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: p.model,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      output_config: { effort: 'medium' },
      fallbacks: 'default',
      messages: [{ role: 'user', content: user }],
    }),
  })
  if (!res.ok) throw new Error(`Anthropic API ${res.status}`)
  const msg = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] }
  // A refusal, or a reply cut off at max_tokens, is no explanation.
  if (msg.stop_reason !== 'end_turn') throw new Error(`Model stopped: ${msg.stop_reason ?? 'unknown'}`)
  const text = (msg.content ?? []).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('')
  return text.trim() || null
}

async function callOpenAiCompatible(p: Provider, user: string, fetchImpl: Fetch): Promise<string | null> {
  const res = await fetchImpl(`${p.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
    body: JSON.stringify({
      model: p.model,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: user },
      ],
    }),
  })
  if (!res.ok) throw new Error(`Provider API ${res.status}`)
  const msg = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: string | null } }[] }
  const choice = msg.choices?.[0]
  if (choice?.finish_reason && choice.finish_reason !== 'stop') throw new Error(`Model stopped: ${choice.finish_reason}`)
  return choice?.message?.content?.trim() || null
}

/** Vercel's Node runtime passes `process.env`; this file declares the one field it reads. */
declare const process: { env: ExplainEnv }

const respond = async (request: Request) => {
  const reply = await handle(request.method, request.method === 'POST' ? await request.text() : null, process.env)
  return Response.json(reply.body, { status: reply.status, headers: { 'cache-control': 'no-store' } })
}

export const GET = respond
export const POST = respond
