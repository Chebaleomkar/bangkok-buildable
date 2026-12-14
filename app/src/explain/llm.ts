import type { ExplainFacts } from './facts'
import { ground, wordingProblems } from './ground'
import { ruleBased, SECTION_TITLES, type ExplainDoc, type ExplainSection, type SectionId } from './ruleBased'

/**
 * The optional AI wording. It sends the rule-based text for the model to rephrase, and the facts object
 * for reference, and nothing else (no plot outline, no inputs beyond what the facts hold). It keeps the
 * reply only if every number in it is grounded and it changed nothing but the wording.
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

/** The rule-based explanation as the model sees it: "## " headings, paragraphs split by blank lines. */
export function docText(doc: ExplainDoc): string {
  return doc.sections.map((s) => [`## ${s.title}`, ...s.paragraphs].join('\n\n')).join('\n\n')
}

/** The panel sends the facts without designs when their section is hidden, so `ruleBased` leaves it out too. */
export const sourceText = (facts: ExplainFacts) => docText(ruleBased(facts, true))

export async function aiExplain(facts: ExplainFacts, signal: AbortSignal): Promise<AiResult> {
  const source = sourceText(facts)
  let res: Response
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ facts, source }), signal })
  } catch (e) {
    if (signal.aborted) throw e
    return { kind: 'failed', message: 'the AI service could not be reached' }
  }
  const body = (await res.json().catch(() => ({}))) as { text?: unknown; error?: unknown }
  if (!res.ok || typeof body.text !== 'string') return { kind: 'failed', message: typeof body.error === 'string' ? body.error : `the AI service answered ${res.status}` }
  return checkReply(body.text, facts, source)
}

/** The guards, applied to the whole reply, headings included: the numbers, then the wording. */
export function checkReply(reply: string, facts: ExplainFacts, source: string): AiResult {
  // gpt-oss writes "M33‑4" and "floor‑area" with a non-breaking hyphen; the IDs must read as the text's.
  const text = reply.replace(/[\u2010\u2011]/g, '-')
  const g = ground(text, facts)
  if (!g.ok) return { kind: 'withheld', ungrounded: g.ungrounded }
  // The panel prints this message, so it names no rule code, Thai text or symbol from the reply.
  if (wordingProblems(text, source).length) return { kind: 'failed', message: 'the AI reply changed more than the wording' }
  return { kind: 'ready', doc: parseSections(text) }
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
    } else if (!line.trim() || /^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) flush()
    else {
      const bullet = /^\s*[-*]\s+/.test(line)
      if (bullet) flush()
      para.push(line.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '').replace(/(^|[\s(])\*(?=\S)([^*]*?\S)\*/g, '$1$2'))
    }
  }
  flush()
  return { sections: sections.filter((s) => s.paragraphs.length > 0) }
}
