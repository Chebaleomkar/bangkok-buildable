import { describe, expect, it } from 'vitest'
import { createLimiter, handle, originAllowed, SYSTEM_PROMPT, type ExplainEnv, type ExplainRequest } from '../../../api/explain'

const KEY = 'test-key-not-real'
const SOURCE = '## What you can build\nThe plan allows 24,918 m².'
const body = JSON.stringify({ facts: { zone: 'พ.5 (2013 plan)' }, source: SOURCE })
const post = (b: string | null = body, over: Partial<ExplainRequest> = {}): ExplainRequest => ({ method: 'POST', body: b, origin: 'http://localhost:5173', ip: '1.2.3.4', ...over })
const get: ExplainRequest = { method: 'GET', body: null, origin: null, ip: '1.2.3.4' }
const open = () => createLimiter({ perIp: 1000, daily: 1000 })

/** A fake upstream that records what it was sent and answers with `reply`. */
function upstream(reply: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(reply), { status })
  }
  return { calls, fetchImpl }
}
const groqOk = (content: string) => upstream({ choices: [{ finish_reason: 'stop', message: { content, reasoning: 'secret thoughts' } }] })

describe('api/explain', () => {
  it('answers 501 { enabled: false } without a key, for GET and POST, and calls nothing', async () => {
    const up = upstream({})
    for (const env of [{}, { EXPLAIN_API_KEY: '  ' }, { EXPLAIN_PROVIDER: 'groq' }] as ExplainEnv[]) {
      expect(await handle(get, env, open(), up.fetchImpl)).toEqual({ status: 501, body: { enabled: false } })
      expect(await handle(post(), env, open(), up.fetchImpl)).toEqual({ status: 501, body: { enabled: false } })
    }
    expect(up.calls).toEqual([])
  })

  it('stays off for an OpenAI-compatible provider with no model or URL, or an unknown provider', async () => {
    for (const env of [
      { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'openai-compatible' },
      { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'openai-compatible', EXPLAIN_MODEL: 'm' },
      { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'other' },
    ]) {
      expect((await handle(get, env, open())).status).toBe(501)
    }
  })

  it('reports enabled with the default model, and never the key', async () => {
    const r = await handle(get, { EXPLAIN_API_KEY: KEY }, open())
    expect(r).toEqual({ status: 200, body: { enabled: true, provider: 'anthropic', model: 'claude-sonnet-5-5' } })
    expect(JSON.stringify(r)).not.toContain(KEY)
    expect(await handle(get, { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'groq' }, open())).toEqual({ status: 200, body: { enabled: true, provider: 'groq', model: 'openai/gpt-oss-120b' } })
  })

  it('rejects a bad body before calling the model', async () => {
    const up = upstream({})
    const env = { EXPLAIN_API_KEY: KEY }
    expect((await handle(post(null), env, open(), up.fetchImpl)).status).toBe(413)
    expect((await handle(post('x'.repeat(70_000)), env, open(), up.fetchImpl)).status).toBe(413)
    expect((await handle(post('{'), env, open(), up.fetchImpl)).status).toBe(400)
    expect((await handle(post('{"facts":[1],"source":"x"}'), env, open(), up.fetchImpl)).status).toBe(400)
    expect((await handle(post('{"facts":{}}'), env, open(), up.fetchImpl)).status).toBe(400)
    expect((await handle({ ...post(), method: 'PUT' }, env, open(), up.fetchImpl)).status).toBe(405)
    expect(up.calls).toEqual([])
  })

  it('sends the text to rephrase, the facts and the system prompt to Anthropic, and returns the text blocks', async () => {
    const up = upstream({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '## What you can build\nIt fits.' }] })
    const r = await handle(post(), { EXPLAIN_API_KEY: KEY }, open(), up.fetchImpl)
    expect(r).toEqual({ status: 200, body: { text: '## What you can build\nIt fits.', model: 'claude-sonnet-5-5' } })
    const [call] = up.calls
    expect(call.url).toBe('https://api.anthropic.com/v1/messages')
    expect((call.init.headers as Record<string, string>)['x-api-key']).toBe(KEY)
    const sent = JSON.parse(call.init.body as string)
    expect(sent.model).toBe('claude-sonnet-5-5')
    expect(sent.system).toBe(SYSTEM_PROMPT)
    expect(sent.messages[0].content).toContain(SOURCE)
    expect(sent.messages[0].content).toContain('พ.5 (2013 plan)')
  })

  it('treats a refusal, a cut-off reply or an upstream error as no explanation', async () => {
    const env = { EXPLAIN_API_KEY: KEY }
    expect((await handle(post(), env, open(), upstream({ stop_reason: 'refusal', content: [] }).fetchImpl)).status).toBe(502)
    expect((await handle(post(), env, open(), upstream({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'half' }] }).fetchImpl)).status).toBe(502)
    expect(await handle(post(), env, open(), upstream({ error: 'bad key' }, 401).fetchImpl)).toEqual({ status: 502, body: { error: 'Anthropic API 401' } })
    const groq = { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'groq' }
    expect((await handle(post(), groq, open(), upstream({ choices: [{ finish_reason: 'length', message: { content: 'half' } }] }).fetchImpl)).status).toBe(502)
  })

  it('calls an OpenAI-compatible endpoint when configured', async () => {
    const up = groqOk('Plain words.')
    const env = { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'openai-compatible', EXPLAIN_MODEL: 'some-model', EXPLAIN_BASE_URL: 'https://llm.example/v1/' }
    expect(await handle(post(), env, open(), up.fetchImpl)).toEqual({ status: 200, body: { text: 'Plain words.', model: 'some-model' } })
    expect(up.calls[0].url).toBe('https://llm.example/v1/chat/completions')
    const sent = JSON.parse(up.calls[0].init.body as string)
    expect(sent).toMatchObject({ model: 'some-model', max_tokens: 2000, temperature: 0.3 })
    expect(sent).not.toHaveProperty('reasoning_effort')
  })

  it('groq: calls Groq with gpt-oss by default, keeps only the answer, and EXPLAIN_MODEL overrides', async () => {
    const up = groqOk('<think>hmm</think>\n## What you can build\nIt fits.')
    const r = await handle(post(), { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'groq' }, open(), up.fetchImpl)
    expect(r).toEqual({ status: 200, body: { text: '## What you can build\nIt fits.', model: 'openai/gpt-oss-120b' } })
    expect(up.calls[0].url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect((up.calls[0].init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`)
    expect(JSON.parse(up.calls[0].init.body as string)).toMatchObject({ model: 'openai/gpt-oss-120b', include_reasoning: false, reasoning_effort: 'low' })

    const qwen = groqOk('Fine.')
    await handle(post(), { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'groq', EXPLAIN_MODEL: 'qwen/qwen3.8-27b' }, open(), qwen.fetchImpl)
    expect(JSON.parse(qwen.calls[0].init.body as string)).toMatchObject({ model: 'qwen/qwen3.8-27b', reasoning_effort: 'none' })
  })
})

describe('abuse protection', () => {
  const env = { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'groq' }

  it('lets POST through only from the production site, localhost and 127.0.0.1', async () => {
    for (const o of ['https://bangkok-buildable-delta.vercel.app', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://localhost']) expect(originAllowed(o, {})).toBe(true)
    for (const o of [null, '', 'null', 'https://evil.example', 'http://localhost.evil.example', 'https://bangkok-buildable-delta.vercel.app.evil.example', 'http://bangkok-buildable-delta.vercel.app']) expect(originAllowed(o, {})).toBe(false)

    const up = groqOk('x')
    expect(await handle(post(body, { origin: 'https://evil.example' }), env, open(), up.fetchImpl)).toEqual({ status: 403, body: { error: 'Origin not allowed.' } })
    expect((await handle(post(body, { origin: null }), env, open(), up.fetchImpl)).status).toBe(403)
    expect(up.calls).toEqual([])
    expect((await handle({ ...get, origin: 'https://evil.example' }, env, open())).status).toBe(200)
  })

  it('reads the allowlist from EXPLAIN_ALLOWED_ORIGINS, which replaces the production default', () => {
    const custom = { EXPLAIN_ALLOWED_ORIGINS: 'https://preview.example.app, https://other.example/' }
    expect(originAllowed('https://preview.example.app', custom)).toBe(true)
    expect(originAllowed('https://other.example', custom)).toBe(true)
    expect(originAllowed('https://bangkok-buildable-delta.vercel.app', custom)).toBe(false)
    expect(originAllowed('http://localhost:3000', custom)).toBe(true)
  })

  it('allows 10 requests per IP per 10 minutes, then frees them as the window slides', () => {
    let t = Date.UTC(2026, 11, 15, 10)
    const limiter = createLimiter({}, () => t)
    for (let i = 0; i < 10; i++) {
      expect(limiter.take('a')).toBe('ok')
      t += 30_000
    }
    expect(limiter.take('a')).toBe('ip-limit')
    expect(limiter.take('b')).toBe('ok')
    t = Date.UTC(2026, 11, 15, 10) + 10 * 60_000 + 1
    expect(limiter.take('a')).toBe('ok')
    expect(limiter.take('a')).toBe('ip-limit')
  })

  it('caps all requests at 500 per UTC day, and resets at midnight', () => {
    let t = Date.UTC(2026, 11, 15, 23, 0)
    const limiter = createLimiter({}, () => t)
    for (let i = 0; i < 500; i++) expect(limiter.take(`ip${i}`)).toBe('ok')
    expect(limiter.take('fresh')).toBe('daily-limit')
    t = Date.UTC(2026, 11, 16, 0, 0)
    expect(limiter.take('fresh')).toBe('ok')
  })

  it('answers 429 once the limit is hit, without calling the model, and counts only valid requests', async () => {
    const t = Date.UTC(2026, 11, 15, 10)
    const limiter = createLimiter({ perIp: 2 }, () => t)
    const up = groqOk('Fine.')
    expect((await handle(post('{'), env, limiter, up.fetchImpl)).status).toBe(400)
    expect((await handle(post(), env, limiter, up.fetchImpl)).status).toBe(200)
    expect((await handle(post(), env, limiter, up.fetchImpl)).status).toBe(200)
    expect((await handle(post(), env, limiter, up.fetchImpl)).status).toBe(429)
    expect((await handle(post(body, { ip: '5.6.7.8' }), env, limiter, up.fetchImpl)).status).toBe(200)
    expect(up.calls).toHaveLength(3)
  })
})
