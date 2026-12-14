import type { ExplainFacts } from './facts'
import { ground } from './ground'
import { SECTION_TITLES, type ExplainDoc, type ExplainSection, type SectionId } from './ruleBased'

/**
 * The optional AI wording. It sends the facts object and nothing else (no plot outline, no inputs
 * beyond what the facts hold), then keeps the reply only if every number in it is grounded.
 */

const ENDPOINT = '/api/explain'

let status: Promise<boolean> | null = null

/**
 * True only when the server says `{ enabled: true }` in JSON. A static host or `vite dev` answers
 * with the app's HTML or a 404, which reads as off.
 */
export function aiEnabled(): Promise<boolean> {
  status ??= fetch(ENDPOINT, { headers: { accept: 'application/json' } })
    .then(async (res) => {
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return false
      return ((await res.json()) as { enabled?: unknown }).enabled === true
    })
    .catch(() => false)
  return status
}

export type AiResult = { kind: 'ready'; doc: ExplainDoc } | { kind: 'withheld'; ungrounded: string[] } | { kind: 'failed'; message: string }

export async function aiExplain(facts: ExplainFacts, signal: AbortSignal): Promise<AiResult> {
  let res: Response
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ facts }), signal })
  } catch (e) {
    if (signal.aborted) throw e
    return { kind: 'failed', message: 'the AI service could not be reached' }
  }
  const body = (await res.json().catch(() => ({}))) as { text?: unknown; error?: unknown }
  if (!res.ok || typeof body.text !== 'string') return { kind: 'failed', message: typeof body.error === 'string' ? body.error : `the AI service answered ${res.status}` }
  return checkReply(body.text, facts)
}

/** The guard, applied to the whole reply, headings included. */
export function checkReply(text: string, facts: ExplainFacts): AiResult {
  const g = ground(text, facts)
  return g.ok ? { kind: 'ready', doc: parseSections(text) } : { kind: 'withheld', ungrounded: g.ungrounded }
}

const ID_BY_TITLE = new Map(Object.entries(SECTION_TITLES).map(([id, title]) => [title.toLowerCase(), id as SectionId]))

/** "## Title" lines start sections; blank lines split paragraphs. Text before the first heading is dropped. */
export function parseSections(text: string): ExplainDoc {
  const sections: ExplainSection[] = []
  let current: ExplainSection | null = null
  let para: string[] = []
  const flush = () => {
    if (current && para.length) current.paragraphs.push(para.join(' ').trim())
    para = []
  }
  for (const line of text.split(/\r?\n/)) {
    const heading = /^#{1,3}\s+(.+?)\s*$/.exec(line)
    if (heading) {
      flush()
      const title = heading[1].replace(/\*\*/g, '')
      current = { id: ID_BY_TITLE.get(title.toLowerCase()) ?? 'build', title, paragraphs: [] }
      sections.push(current)
    } else if (!line.trim()) flush()
    else {
      const bullet = /^\s*[-*]\s+/.test(line)
      if (bullet) flush()
      para.push(line.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, ''))
    }
  }
  flush()
  return { sections: sections.filter((s) => s.paragraphs.length > 0) }
}
