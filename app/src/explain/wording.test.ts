import { RULE_IDS } from '@engine'
import { describe, expect, it } from 'vitest'
import { DEMO_INPUT, demoFacts } from './demoFacts'
import { wordingProblems } from './ground'
import { checkReply, sourceText } from './llm'

const facts = demoFacts()
const source = sourceText(facts)

describe('the wording check', () => {
  it.each([
    ['the demo plot', DEMO_INPUT],
    ['edge K at 12 m', { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 12 }] }],
    ['a 6 m soi only', { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 6 }] }],
    ['zone ย.10', { ...DEMO_INPUT, zone: 'ย.10' as const }],
    ['both FAR rules off', { ...DEMO_INPUT, enabledRules: RULE_IDS.filter((id) => id !== 'P1' && id !== 'M33-5') }],
  ])('accepts the rule-based text itself on %s', (_, input) => {
    const f = demoFacts(input)
    const text = sourceText(f)
    expect(wordingProblems(text, text)).toEqual([])
    expect(checkReply(text, f, text).kind).toBe('ready')
  })

  it('accepts a faithful rephrasing', () => {
    const reply = source.replace('The rules that shape the envelope most', 'These are the rules that shape the envelope the most')
    expect(wordingProblems(reply, source)).toEqual([])
  })

  it('rejects a rule ID the text never names', () => {
    expect(wordingProblems(`${source}\nM55-48 also applies.`, source)).toEqual(['rule ID M55-48 is not in the text'])
    expect(wordingProblems(`${source}\nSee B12.`, source)).toEqual(['rule ID B12 is not in the text'])
  })

  it('rejects field names, JSON keys and braces', () => {
    expect(wordingProblems(`${source}\nThe cap (farCapM2) binds.`, source)).toEqual(['field name or code: farCapM2'])
    expect(wordingProblems(`${source}\nThe achievableGfaM2 is shown.`, source)).toEqual(['field name or code: achievableGfaM2'])
    expect(wordingProblems(`${source}\nSee max_gfa.`, source)).toEqual(['field name or code: max_gfa'])
    expect(wordingProblems(`${source}\n"zone": "x"`, source)).toContain('field name or code: "zone":')
  })

  it('rejects a reply whose sections differ from the text', () => {
    const dropped = source.replace(/## What would change it[\s\S]*?(?=## What this does not check)/, '')
    expect(wordingProblems(dropped, source)).toEqual(['the sections differ from the text'])
    expect(wordingProblems(source.replace('## Why this height and shape', '## Why it is this tall'), source)).toEqual(['the sections differ from the text'])
  })

  it('withholds a leak in the panel with the reason, after the numbers pass', () => {
    const r = checkReply(`${source}\nThe cap (farCapM2) binds.`, facts, source)
    expect(r).toEqual({ kind: 'failed', message: 'the AI reply changed more than the wording: field name or code: farCapM2' })
  })
})

describe('a reply with non-breaking hyphens', () => {
  it('reads "M33‑4" as M33-4, so an invented ID cannot hide behind U+2011', () => {
    expect(checkReply(`${source}\nM33‑9 applies.`, facts, source)).toEqual({ kind: 'failed', message: 'the AI reply changed more than the wording: rule ID M33-9 is not in the text' })
    expect(checkReply(source.replace('(M33-4)', '(M33‑4)'), facts, source).kind).toBe('ready')
  })
})
