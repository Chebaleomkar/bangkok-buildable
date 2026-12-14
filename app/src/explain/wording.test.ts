import { RULE_IDS } from '@engine'
import { describe, expect, it } from 'vitest'
import { DEMO_INPUT, demoFacts } from './demoFacts'
import { wordingProblems } from './ground'
import { checkReply, sourceText } from './llm'

const facts = demoFacts()
const source = sourceText(facts)

const CODE = /\b(?:P\d|M\d{2}-\d+|B\d{2}|MR ?\d+)\b/
/** What a compliant model does to today's text: drops codes, their brackets and Thai, and spells the symbols. */
const english = (text: string) =>
  text
    .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, (p) => (CODE.test(p) || /[\u0E00-\u0E7F]/.test(p) ? '' : p))
    .replace(/[\u0E00-\u0E7F๐-๙]+[.\d]*/g, 'the zone')
    .replace(new RegExp(CODE.source, 'g'), 'the rule')
    .replace(/≤/g, 'at most').replace(/≥/g, 'at least').replace(/÷/g, 'divided by').replace(/×/g, 'by')

describe('the wording check', () => {
  it.each([
    ['the demo plot', DEMO_INPUT],
    ['edge K at 12 m', { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 12 }] }],
    ['a 6 m soi only', { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 6 }] }],
    ['zone ย.10', { ...DEMO_INPUT, zone: 'ย.10' as const }],
    ['both FAR rules off', { ...DEMO_INPUT, enabledRules: RULE_IDS.filter((id) => id !== 'P1' && id !== 'M33-5') }],
  ])('accepts an English-only version of the rule-based text on %s', (_, input) => {
    const f = demoFacts(input)
    const text = sourceText(f)
    expect(wordingProblems(english(text), text)).toEqual([])
    expect(checkReply(english(text), f, text).kind).toBe('ready')
  })

  it('accepts a faithful rephrasing', () => {
    const reply = english(source).replace('The rules that shape the envelope most', 'These are the rules that shape the envelope the most')
    expect(wordingProblems(reply, source)).toEqual([])
  })

  it.each([
    ['Thai text', 'The zone is พ.5.', 'Thai text: พ'],
    ['Thai digits', 'Clause ๔๙ applies.', 'Thai text: ๔๙'],
    ['a plan rule code', 'The cap is set by P1.', 'rule code: P1'],
    ['a regulation code', 'Every storey keeps 6 m back (M33-4).', 'rule code: M33-4'],
    ['a bylaw code', 'The road height plane (B49) takes the top.', 'rule code: B49'],
    ['a ministerial regulation', 'Under MR 33 the building is extra-large.', 'rule code: MR 33'],
    ['≤', 'Height ≤ 2 m.', 'symbol: ≤'],
    ['≥', 'A road ≥ 10 m.', 'symbol: ≥'],
    ['÷', 'Floor area ÷ plot area.', 'symbol: ÷'],
    ['×', 'A bay 3 × 10 m.', 'symbol: ×'],
  ])('rejects %s', (_, line, problem) => {
    const clean = english(source)
    expect(wordingProblems(`${clean}\n${line}`, source)).toContain(problem)
    expect(checkReply(`${clean}\n${line}`, facts, source).kind).not.toBe('ready')
  })

  it('rejects a rule ID the text never names', () => {
    expect(wordingProblems(`${english(source)}\nA9 also applies.`, source)).toEqual(['rule ID A9 is not in the text'])
    expect(wordingProblems(`${english(source)}\nSee PK2.`, source)).toEqual(['rule ID PK2 is not in the text'])
  })

  it('rejects field names, JSON keys and braces', () => {
    expect(wordingProblems(`${english(source)}\nThe cap (farCapM2) binds.`, source)).toEqual(['field name or code: farCapM2'])
    expect(wordingProblems(`${english(source)}\nThe achievableGfaM2 is shown.`, source)).toEqual(['field name or code: achievableGfaM2'])
    expect(wordingProblems(`${english(source)}\nSee max_gfa.`, source)).toEqual(['field name or code: max_gfa'])
    expect(wordingProblems(`${english(source)}\n"zone": "x"`, source)).toContain('field name or code: "zone":')
  })

  it('rejects a reply whose sections differ from the text', () => {
    const clean = english(source)
    const dropped = clean.replace(/## What would change it[\s\S]*?(?=## What this does not check)/, '')
    expect(wordingProblems(dropped, source)).toEqual(['the sections differ from the text'])
    expect(wordingProblems(clean.replace('## Why this height and shape', '## Why it is this tall'), source)).toEqual(['the sections differ from the text'])
  })

  it('withholds a leak in the panel with the reason, after the numbers pass', () => {
    const r = checkReply(`${english(source)}\nThe cap (farCapM2) binds.`, facts, source)
    expect(r).toEqual({ kind: 'failed', message: 'the AI reply changed more than the wording' })
  })

  it('shows the user a message with none of the banned tokens from the reply', () => {
    const r = checkReply(`${english(source)}\nUnder B49 in พ.5, 3 × 10 m.`, facts, source)
    expect(r.kind).toBe('failed')
    if (r.kind === 'failed') expect(r.message).not.toMatch(/[\u0E00-\u0E7F≤≥÷×]|\b(?:P\d|M\d{2}-\d+|B\d{2}|MR ?\d+)\b/)
  })
})

describe('a reply with non-breaking hyphens', () => {
  it('reads "M33‑4" as M33-4, so a code cannot hide behind U+2011, and accepts "floor‑area"', () => {
    expect(checkReply(`${english(source)}\nM33‑9 applies.`, facts, source)).toEqual({ kind: 'failed', message: 'the AI reply changed more than the wording' })
    expect(wordingProblems(`${english(source)}\nM33‑9 applies.`.replace(/\u2011/g, '-'), source)).toEqual(['rule code: M33-9'])
    expect(checkReply(english(source).replace(/floor area/g, 'floor‑area'), facts, source).kind).toBe('ready')
  })
})
