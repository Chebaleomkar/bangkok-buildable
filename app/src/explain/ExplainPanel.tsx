import { useEffect, useMemo, useState } from 'react'
import type { ExplainFacts } from './facts'
import { aiEnabled, aiExplain, type AiResult } from './llm'
import { ruleBased, type ExplainDoc } from './ruleBased'
import './explain.css'

type Props = {
  facts: ExplainFacts | null
  /** Add the per-design section. Pass true on the Designs tab. */
  showDesigns?: boolean
  /** Leave out the heading, when the caller already names the panel (a disclosure summary). */
  headless?: boolean
}

/** Waits for a pause in edits (a corner drag re-runs the engine many times) before asking the AI. */
const AI_DEBOUNCE_MS = 800

/**
 * "Explain this result": the plain, rule-based explanation always; the AI wording only when the
 * server has a key, the user switches it on, and every number in the reply is the engine's.
 */
export function ExplainPanel({ facts, showDesigns = false, headless = false }: Props) {
  const [enabled, setEnabled] = useState(false)
  const [aiOn, setAiOn] = useState(false)
  const [ai, setAi] = useState<{ of: string; result: AiResult } | null>(null)

  useEffect(() => {
    let live = true
    void aiEnabled().then((on) => live && setEnabled(on))
    return () => {
      live = false
    }
  }, [])

  // The facts the AI sees: without the designs when their section is not shown.
  const sent = useMemo(() => (facts ? (showDesigns ? facts : { ...facts, designs: [] }) : null), [facts, showDesigns])
  // Only built while the AI is on, and the request follows the key, so an identical rebuilt facts object
  // neither costs a stringify with the AI off nor restarts a call in flight.
  const key = useMemo(() => (enabled && aiOn && sent ? JSON.stringify(sent) : ''), [enabled, aiOn, sent])
  const plain = useMemo(() => (facts ? ruleBased(facts, showDesigns) : null), [facts, showDesigns])

  useEffect(() => {
    if (!key) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      aiExplain(JSON.parse(key) as ExplainFacts, abort.signal)
        .then((result) => setAi({ of: key, result }))
        .catch((e: unknown) => {
          if (!abort.signal.aborted) console.error('AI explanation failed', e)
        })
    }, AI_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [key])

  if (!facts || !plain) return null
  const current = enabled && aiOn && ai?.of === key ? ai.result : null
  const waiting = enabled && aiOn && !current
  const doc: ExplainDoc = current?.kind === 'ready' ? current.doc : plain

  return (
    <section className="explain" aria-live="polite">
      <div className="explain-head">
        {!headless && <h2>Explain this result</h2>}
        {enabled && (
          <label className="explain-ai" title="Rewords the same facts with an AI model. Every number is checked against the engine's.">
            <input type="checkbox" checked={aiOn} onChange={(e) => setAiOn(e.target.checked)} /> AI wording (beta)
          </label>
        )}
      </div>
      {waiting && <p className="aside">Writing the AI wording… The plain explanation is shown meanwhile.</p>}
      {current?.kind === 'withheld' && (
        <p className="explain-note" title={`Not in the engine's figures: ${current.ungrounded.join(', ')}`}>
          AI explanation withheld. It used a number the engine didn't produce. The plain explanation is shown.
        </p>
      )}
      {current?.kind === 'failed' && <p className="explain-note">AI wording unavailable ({current.message}). The plain explanation is shown.</p>}
      {current?.kind === 'ready' && <p className="aside">AI wording. Every number in it was checked against the engine's figures.</p>}
      {doc.sections.map((s) => (
        <div key={`${s.id}-${s.title}`} className="explain-section">
          <h3>{s.title}</h3>
          {s.id === 'limits' || s.id === 'designs' ? (
            <ul>{s.paragraphs.map((p, i) => <li key={i}>{p}</li>)}</ul>
          ) : (
            s.paragraphs.map((p, i) => <p key={i}>{p}</p>)
          )}
        </div>
      ))}
    </section>
  )
}
