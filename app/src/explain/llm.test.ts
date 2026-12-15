import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoFacts } from './demoFacts'
import { ExplainPanel } from './ExplainPanel'
import { aiExplain, checkReply, parseSections } from './llm'

const facts = demoFacts()
const allowed = facts.allowed.maxGfaM2!.text

const faithful = `## What you can build
The plan allows ${allowed} on this ${facts.plot.areaM2.text} plot. The envelope holds ${facts.fits.envelopeAreaM2.text}.

## Why this height and shape
- The road height plane costs at least ${facts.shapers[0].floorAreaM2.text}.
- The high-rise setback keeps 6 m from other land.

## What this does not check
The fire road.`

describe('the AI reply', () => {
  it('is kept when every number is grounded, and split into the sections', () => {
    const r = checkReply(faithful, facts, faithful)
    expect(r.kind).toBe('ready')
    if (r.kind !== 'ready') return
    expect(r.doc.sections.map((s) => s.id)).toEqual(['build', 'why', 'limits'])
    expect(r.doc.sections[1].paragraphs).toEqual([`The road height plane costs at least ${facts.shapers[0].floorAreaM2.text}.`, 'The high-rise setback keeps 6 m from other land.'])
  })

  it('is withheld when one number is invented, and names it', () => {
    const r = checkReply(`${faithful}\nA 45-storey tower would fit.`, facts, faithful)
    expect(r).toEqual({ kind: 'withheld', ungrounded: ['45-storey'] })
  })

  it('reads headings it does not know as plain sections', () => {
    expect(parseSections('Intro dropped\n## **Summary**\nOne.\n\nTwo.').sections).toEqual([{ id: 'build', title: 'Summary', paragraphs: ['One.', 'Two.'] }])
  })
})

describe('ExplainPanel', () => {
  it('renders the plain explanation, with no AI switch until the server says it is enabled', () => {
    const html = renderToString(createElement(ExplainPanel, { facts, showDesigns: true }))
    expect(html).toContain('Explain this result')
    expect(html).toContain('What you can build')
    expect(html).toContain('The designs')
    expect(html).toContain(allowed)
    expect(html).not.toContain('AI wording')
  })

  it('renders nothing without facts', () => {
    expect(renderToString(createElement(ExplainPanel, { facts: null }))).toBe('')
  })
})

describe('parseSections on Markdown a model adds anyway', () => {
  it('drops horizontal rules and the asterisks of italics', () => {
    const doc = parseSections('## What you can build\nOne.\n\n---\n\n*Assumption, not yet confirmed*: FAR counts parking.\n- **Road (B49)** - *Trade-off*: less, 2 × 3 m.')
    expect(doc.sections[0].paragraphs).toEqual(['One.', 'Assumption, not yet confirmed: FAR counts parking.', 'Road (B49) - Trade-off: less, 2 × 3 m.'])
  })
})

describe('aiExplain', () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (status: number, json: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(json), { status })))

  it('shows a reply the server withheld for a number as withheld, and a wording refusal as failed', async () => {
    answer(422, { error: "the AI reply used a number the engine didn't produce", ungrounded: ['30,000 m²'] })
    expect(await aiExplain(facts, new AbortController().signal)).toEqual({ kind: 'withheld', ungrounded: ['30,000 m²'] })
    answer(422, { error: 'the AI reply changed more than the wording' })
    expect(await aiExplain(facts, new AbortController().signal)).toEqual({ kind: 'failed', message: 'the AI reply changed more than the wording' })
  })

  it('gives up after its own timeout, and passes the panel\'s abort through', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.signal).toBeInstanceOf(AbortSignal)
      throw new DOMException('The operation timed out.', 'TimeoutError')
    }))
    expect(await aiExplain(facts, new AbortController().signal)).toEqual({ kind: 'failed', message: 'the AI service took too long' })

    const abort = new AbortController()
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      abort.abort()
      return init.signal!.throwIfAborted() as never
    }))
    await expect(aiExplain(facts, abort.signal)).rejects.toThrow()
  })
})
