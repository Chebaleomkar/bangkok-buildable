/**
 * POST /api/explain: rewords the app's plain, rule-based explanation in warmer English through an LLM.
 * The model only rephrases that text; the facts go along for reference. GET reports whether a key is
 * configured. The key and provider come from server env vars only. Without a key both methods answer
 * 501 { enabled: false }, so the app never shows the AI option.
 *
 * No npm packages. The one import is the reply guard (app/src/explain/ground.ts), which has no imports
 * of its own. The server and the browser both run it, so a script that skips the browser still gets
 * only a checked rewrite of the app's own text.
 */

import { checkRewrite, headings } from '../app/src/explain/ground.js'

export interface ExplainEnv {
  EXPLAIN_PROVIDER?: string
  EXPLAIN_API_KEY?: string
  EXPLAIN_MODEL?: string
  EXPLAIN_BASE_URL?: string
  /** Comma-separated origins allowed to POST, besides localhost and 127.0.0.1 outside production. */
  EXPLAIN_ALLOWED_ORIGINS?: string
  /** Set by Vercel: 'production', 'preview' or 'development'. */
  VERCEL_ENV?: string
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** The facts are about 9 KB and the text about 4 KB on the demo plot. Anything far larger is not ours. */
const MAX_BODY_BYTES = 64 * 1024
const MAX_SOURCE_BYTES = 8 * 1024
const MAX_FACTS_BYTES = 16 * 1024
/** Below the function's maxDuration in vercel.json (30 s), so a slow provider gets a clean 504. */
const UPSTREAM_TIMEOUT_MS = 25_000
/**
 * The rule-based text's section titles, in order (SECTION_TITLES in app/src/explain/ruleBased.ts, kept
 * equal by a test). The designs section is optional. Text with other headings is not ours to rephrase.
 */
export const SOURCE_HEADINGS = ['What you can build', 'Why this height and shape', 'What would change it', 'What this does not check', 'The designs']
/** Anthropic's adaptive thinking shares this budget. */
const ANTHROPIC_MAX_TOKENS = 8000
/** A rewrite of the demo text is about 1,100 tokens; the rest is room for a little reasoning. */
const OPENAI_MAX_TOKENS = 2000
const TEMPERATURE = 0.3
/** The current Claude Sonnet (claude-api skill, models table). */
const ANTHROPIC_DEFAULT_MODEL = 'claude-sonnet-5-5'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const GROQ_URL = 'https://api.groq.com/openai/v1'
const GROQ_DEFAULT_MODEL = 'openai/gpt-oss-120b'
const PRODUCTION_ORIGIN = 'https://plotwise-bangkok.vercel.app,https://bangkok-buildable-delta.vercel.app'

export const SYSTEM_PROMPT =
  'You rewrite a zoning explanation for a Bangkok property developer. You only rephrase the text you are given: you never interpret it, and you never add, drop or change a fact.'

const INSTRUCTIONS = [
  'Rewrite the explanation below in warmer, clearer English for a property developer.',
  '- Keep the same sections: the same "## " headings, word for word, in the same order.',
  '- Keep every number with its unit exactly as written, and every rule by its plain name.',
  '- Write English only, for a reader who knows no rule codes and no maths symbols. Leave out rule codes (such as B49, M33-4, P1 or MR 33) and any Thai text. Write "at most", "at least", "divided by" and "by" instead of the symbols ≤, ≥, ÷ and ×.',
  '- Do not add claims, numbers, causes, reasons or advice the text does not state. Do not combine numbers into new ones. Where the text gives no reason (for a trade-off, a limit or a verdict), give none.',
  '- When the text says a rule "costs" an area or a height, that is how much the rule takes away from the envelope. It is not a limit. Keep that meaning.',
  '- Keep labels such as "unverified", "not modelled" and "not checked".',
  '- Write plain prose, or bullet points that start with "- ". No other Markdown: no bold, italics, tables or horizontal rules. No field names, code or JSON.',
  'The facts JSON after the text is for reference only, to check what a number means. Never quote its field names, and add nothing from it.',
].join('\n')

export type Provider =
  | { kind: 'anthropic'; key: string; model: string; baseUrl: string }
  | { kind: 'openai-compatible'; name: 'openai-compatible' | 'groq'; key: string; model: string; baseUrl: string }

/** Null when the AI path is off: no key, an unknown provider, or an OpenAI-compatible provider without a model or URL. */
export function readProvider(env: ExplainEnv): Provider | null {
  const key = env.EXPLAIN_API_KEY?.trim()
  if (!key) return null
  const name = env.EXPLAIN_PROVIDER?.trim() || 'anthropic'
  const model = env.EXPLAIN_MODEL?.trim()
  const baseUrl = env.EXPLAIN_BASE_URL?.trim().replace(/\/+$/, '')
  if (name === 'anthropic') return { kind: 'anthropic', key, model: model || ANTHROPIC_DEFAULT_MODEL, baseUrl: baseUrl || ANTHROPIC_URL }
  if (name === 'groq') return { kind: 'openai-compatible', name, key, model: model || GROQ_DEFAULT_MODEL, baseUrl: baseUrl || GROQ_URL }
  if (name === 'openai-compatible' && model && baseUrl) return { kind: 'openai-compatible', name, key, model, baseUrl }
  return null
}

/** Browsers send Origin on every POST. Outside a browser it can be forged, so the limiter is the real defence. */
export function originAllowed(origin: string | null, env: ExplainEnv): boolean {
  if (!origin) return false
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false
  }
  const local = (url.hostname === 'localhost' || url.hostname === '127.0.0.1') && (url.protocol === 'http:' || url.protocol === 'https:')
  if (local) return env.VERCEL_ENV !== 'production'
  const allowed = (env.EXPLAIN_ALLOWED_ORIGINS?.trim() || PRODUCTION_ORIGIN).split(',').map((o) => o.trim().replace(/\/+$/, ''))
  return allowed.includes(url.origin)
}

/**
 * The limiter's key for an address. One IPv6 user usually holds a whole /64, so the key is that
 * prefix. IPv4, including IPv4-mapped IPv6, is the address itself.
 */
export function rateKey(ip: string): string {
  const addr = ip.replace(/%.*$/, '')
  if (!addr.includes(':')) return addr
  const v4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(addr)
  if (v4) return v4[1]
  const [head, tail] = addr.split('::').map((part) => (part ? part.split(':') : []))
  const groups = tail ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`
}

export type Verdict = 'ok' | 'ip-limit' | 'daily-limit'
export interface Limiter {
  take(ip: string): Verdict
}

/**
 * Per-IP sliding window plus a global cap per UTC day. In memory, so it holds per function instance
 * only: a cold start or a second instance starts from zero. Best effort, not a spend cap.
 */
export function createLimiter({ perIp = 10, windowMs = 10 * 60_000, daily = 500 } = {}, now: () => number = Date.now): Limiter {
  const hits = new Map<string, number[]>()
  let day = ''
  let dayCount = 0
  return {
    take(ip) {
      const t = now()
      const today = new Date(t).toISOString().slice(0, 10)
      if (today !== day) {
        day = today
        dayCount = 0
      }
      if (hits.size > 5000) for (const [k, ts] of hits) if (ts[ts.length - 1] <= t - windowMs) hits.delete(k)
      const recent = (hits.get(ip) ?? []).filter((x) => x > t - windowMs)
      if (recent.length >= perIp) return 'ip-limit'
      if (dayCount >= daily) return 'daily-limit'
      recent.push(t)
      hits.set(ip, recent)
      dayCount++
      return 'ok'
    },
  }
}

export interface ExplainRequest {
  method: string
  body: string | null
  origin: string | null
  ip: string
}

export interface Reply {
  status: number
  body: Record<string, unknown>
}

export async function handle(req: ExplainRequest, env: ExplainEnv, limiter: Limiter, fetchImpl: Fetch = fetch): Promise<Reply> {
  const provider = readProvider(env)
  if (!provider) return { status: 501, body: { enabled: false } }
  const name = provider.kind === 'anthropic' ? provider.kind : provider.name
  if (req.method === 'GET') return { status: 200, body: { enabled: true, provider: name, model: provider.model } }
  if (req.method !== 'POST') return { status: 405, body: { error: 'Use GET or POST.' } }
  if (!originAllowed(req.origin, env)) return { status: 403, body: { error: 'Origin not allowed.' } }

  if (!req.body || bytes(req.body) > MAX_BODY_BYTES) return { status: 413, body: { error: 'Body missing or too large.' } }
  let parsed: { facts?: unknown; source?: unknown }
  try {
    parsed = JSON.parse(req.body) as typeof parsed
  } catch {
    return { status: 400, body: { error: 'Body is not JSON.' } }
  }
  const { facts, source } = parsed ?? {}
  if (!facts || typeof facts !== 'object' || Array.isArray(facts) || typeof source !== 'string' || !source.trim()) {
    return { status: 400, body: { error: 'Expected { facts: {...}, source: "..." }.' } }
  }
  if (bytes(source) > MAX_SOURCE_BYTES || bytes(JSON.stringify(facts)) > MAX_FACTS_BYTES) return { status: 413, body: { error: 'The text or the facts are too large.' } }
  if (!isOurText(source)) return { status: 400, body: { error: "The text does not have the explanation's sections." } }

  const verdict = limiter.take(rateKey(req.ip))
  if (verdict !== 'ok') return { status: 429, body: { error: verdict === 'ip-limit' ? 'Too many requests from this address. Try again in a few minutes.' : 'The daily AI limit is reached. Try again tomorrow.' } }

  let text: string | null
  try {
    text = await rewrite(provider, source, facts, fetchImpl)
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') return { status: 504, body: { error: 'The AI service timed out.' } }
    return { status: 502, body: { error: e instanceof Error ? e.message : String(e) } }
  }
  if (!text) return { status: 502, body: { error: 'The model returned no text.' } }
  // The browser runs this guard too; running it here means no caller gets an unchecked reply.
  const check = checkRewrite(text, facts, source)
  if (check.kind === 'ungrounded') return { status: 422, body: { error: "the AI reply used a number the engine didn't produce", ungrounded: check.ungrounded } }
  if (check.kind === 'wording') return { status: 422, body: { error: 'the AI reply changed more than the wording' } }
  return { status: 200, body: { text, model: provider.model } }
}

const bytes = (s: string) => new TextEncoder().encode(s).length

/** The sections, in order, are the four fixed ones, optionally followed by the designs. */
function isOurText(source: string): boolean {
  const got = headings(source).join('|')
  const want = SOURCE_HEADINGS.map((h) => h.toLowerCase())
  return got === want.slice(0, 4).join('|') || got === want.join('|')
}

/** One model call: the rule-based text to rephrase, with the facts for reference. */
export function rewrite(provider: Provider, source: string, facts: object, fetchImpl: Fetch = fetch): Promise<string | null> {
  const user = `${INSTRUCTIONS}\n\nThe explanation:\n\n${source}\n\nFacts JSON, for reference only:\n${JSON.stringify(facts)}`
  return provider.kind === 'anthropic' ? callAnthropic(provider, user, fetchImpl) : callOpenAiCompatible(provider, user, fetchImpl)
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
      max_tokens: ANTHROPIC_MAX_TOKENS,
      system: SYSTEM_PROMPT,
      output_config: { effort: 'medium' },
      fallbacks: 'default',
      messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Anthropic API ${res.status}`)
  const msg = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] }
  // A refusal, or a reply cut off at max_tokens, is no explanation.
  if (msg.stop_reason !== 'end_turn') throw new Error(`Model stopped: ${msg.stop_reason ?? 'unknown'}`)
  const text = (msg.content ?? []).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('')
  return text.trim() || null
}

/**
 * Groq's reasoning models think before they answer. Rephrasing needs little of that, and the thinking
 * shares max_tokens with the answer. gpt-oss takes no `reasoning_format`; qwen can switch reasoning off.
 */
function groqReasoning(model: string): Record<string, unknown> {
  if (model.startsWith('openai/gpt-oss')) return { reasoning_effort: 'low', include_reasoning: false }
  if (model.startsWith('qwen/')) return { reasoning_effort: 'none' }
  return {}
}

async function callOpenAiCompatible(p: Provider, user: string, fetchImpl: Fetch): Promise<string | null> {
  const res = await fetchImpl(`${p.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
    body: JSON.stringify({
      model: p.model,
      max_tokens: OPENAI_MAX_TOKENS,
      temperature: TEMPERATURE,
      ...(p.kind === 'openai-compatible' && p.name === 'groq' ? groqReasoning(p.model) : {}),
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Provider API ${res.status}`)
  const msg = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: string | null } }[] }
  const choice = msg.choices?.[0]
  if (choice?.finish_reason && choice.finish_reason !== 'stop') throw new Error(`Model stopped: ${choice.finish_reason}`)
  // Only the answer: never a `reasoning` field, and no <think> block a model may put in the content.
  return choice?.message?.content?.replace(/^\s*<think>[\s\S]*?<\/think>/, '').trim() || null
}

/** Vercel's Node runtime passes `process.env`; this file declares the one field it reads. */
declare const process: { env: ExplainEnv }

const limiter = createLimiter()

const respond = async (request: Request) => {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  const body = request.method === 'POST' ? await request.text() : null
  const reply = await handle({ method: request.method, body, origin: request.headers.get('origin'), ip }, process.env, limiter)
  return Response.json(reply.body, { status: reply.status, headers: { 'cache-control': 'no-store' } })
}

export const GET = respond
export const POST = respond
