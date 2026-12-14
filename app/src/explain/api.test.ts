import { describe, expect, it } from 'vitest'
import { handle, SYSTEM_PROMPT, type ExplainEnv } from '../../../api/explain'

const KEY = 'test-key-not-real'
const body = JSON.stringify({ facts: { zone: 'พ.5 (2013 plan)' } })

/** A fake upstream that records what it was sent and answers with `reply`. */
function upstream(reply: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(reply), { status })
  }
  return { calls, fetchImpl }
}

describe('api/explain', () => {
  it('answers 501 { enabled: false } without a key, for GET and POST, and calls nothing', async () => {
    const up = upstream({})
    for (const env of [{}, { EXPLAIN_API_KEY: '  ' }, { EXPLAIN_PROVIDER: 'anthropic' }] as ExplainEnv[]) {
      expect(await handle('GET', null, env, up.fetchImpl)).toEqual({ status: 501, body: { enabled: false } })
      expect(await handle('POST', body, env, up.fetchImpl)).toEqual({ status: 501, body: { enabled: false } })
    }
    expect(up.calls).toEqual([])
  })

  it('stays off for an OpenAI-compatible provider with no model or URL, or an unknown provider', async () => {
    for (const env of [
      { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'openai-compatible' },
      { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'openai-compatible', EXPLAIN_MODEL: 'm' },
      { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'other' },
    ]) {
      expect((await handle('GET', null, env)).status).toBe(501)
    }
  })

  it('reports enabled with the default Sonnet model, and never the key', async () => {
    const r = await handle('GET', null, { EXPLAIN_API_KEY: KEY })
    expect(r).toEqual({ status: 200, body: { enabled: true, provider: 'anthropic', model: 'claude-sonnet-5-5' } })
    expect(JSON.stringify(r)).not.toContain(KEY)
  })

  it('rejects a bad body before calling the model', async () => {
    const up = upstream({})
    const env = { EXPLAIN_API_KEY: KEY }
    expect((await handle('POST', null, env, up.fetchImpl)).status).toBe(413)
    expect((await handle('POST', 'x'.repeat(70_000), env, up.fetchImpl)).status).toBe(413)
    expect((await handle('POST', '{', env, up.fetchImpl)).status).toBe(400)
    expect((await handle('POST', '{"facts":[1]}', env, up.fetchImpl)).status).toBe(400)
    expect((await handle('PUT', body, env, up.fetchImpl)).status).toBe(405)
    expect(up.calls).toEqual([])
  })

  it('sends the facts and the system prompt to Anthropic, and returns the text blocks', async () => {
    const up = upstream({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '## What you can build\nIt fits.' }] })
    const r = await handle('POST', body, { EXPLAIN_API_KEY: KEY }, up.fetchImpl)
    expect(r).toEqual({ status: 200, body: { text: '## What you can build\nIt fits.', model: 'claude-sonnet-5-5' } })
    const [call] = up.calls
    expect(call.url).toBe('https://api.anthropic.com/v1/messages')
    expect((call.init.headers as Record<string, string>)['x-api-key']).toBe(KEY)
    const sent = JSON.parse(call.init.body as string)
    expect(sent.model).toBe('claude-sonnet-5-5')
    expect(sent.system).toBe(SYSTEM_PROMPT)
    expect(sent.messages[0].content).toContain('พ.5 (2013 plan)')
  })

  it('treats a refusal, a cut-off reply or an upstream error as no explanation', async () => {
    const env = { EXPLAIN_API_KEY: KEY }
    expect((await handle('POST', body, env, upstream({ stop_reason: 'refusal', content: [] }).fetchImpl)).status).toBe(502)
    expect((await handle('POST', body, env, upstream({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'half' }] }).fetchImpl)).status).toBe(502)
    const failed = await handle('POST', body, env, upstream({ error: 'bad key' }, 401).fetchImpl)
    expect(failed).toEqual({ status: 502, body: { error: 'Anthropic API 401' } })
  })

  it('calls an OpenAI-compatible endpoint when configured', async () => {
    const up = upstream({ choices: [{ finish_reason: 'stop', message: { content: 'Plain words.' } }] })
    const env = { EXPLAIN_API_KEY: KEY, EXPLAIN_PROVIDER: 'openai-compatible', EXPLAIN_MODEL: 'some-model', EXPLAIN_BASE_URL: 'https://llm.example/v1/' }
    expect(await handle('POST', body, env, up.fetchImpl)).toEqual({ status: 200, body: { text: 'Plain words.', model: 'some-model' } })
    expect(up.calls[0].url).toBe('https://llm.example/v1/chat/completions')
  })
})
