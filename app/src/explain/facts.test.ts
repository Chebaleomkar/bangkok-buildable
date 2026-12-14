import { describe, expect, it } from 'vitest'
import { DEMO_INPUT, demoFacts } from './demoFacts'
import { ground } from './ground'
import { ruleBased } from './ruleBased'
import { GAPS } from './facts'

const facts = demoFacts()
const json = JSON.stringify(facts, null, 2)

describe('facts on the demo plot (edge I at 31 m, condo, near a station)', () => {
  it('matches the committed snapshot, which the smoke script posts', async () => {
    await expect(`${json}\n`).toMatchFileSnapshot('./fixtures/demo-facts.json')
  })

  it('holds no plot coordinates', () => {
    for (const [lon, lat] of DEMO_INPUT.plot) {
      expect(json).not.toContain(String(lon).slice(0, 8))
      expect(json).not.toContain(String(lat).slice(0, 7))
    }
  })

  it('writes the zone with its plan year, never bare', () => {
    expect(facts.zone).toBe('Commercial zone P.5 (2013 plan)')
  })

  it('reads every gap row of research/gaps.md', () => {
    expect([...GAPS.keys()]).toEqual(expect.arrayContaining(['A1', 'A10', 'B7', 'C10', 'D8']))
    expect(GAPS.get('A1')?.title).toBe('Fire road all round a high-rise (M33-3)')
  })
})

describe('the rule-based text', () => {
  const doc = ruleBased(facts, true)
  const text = doc.sections.flatMap((s) => s.paragraphs).join('\n')

  it('has the four sections, plus designs when asked', () => {
    expect(doc.sections.map((s) => s.id)).toEqual(['build', 'why', 'levers', 'limits', 'designs'])
    expect(ruleBased(facts, false).sections.map((s) => s.id)).toEqual(['build', 'why', 'levers', 'limits'])
  })

  it('states the headline numbers', () => {
    expect(text).toContain(facts.plot.areaM2.text)
    expect(text).toContain(facts.fits.envelopeAreaM2.text)
    expect(text).toContain(facts.fits.achievableGfaM2.text)
    expect(text).toContain(facts.fits.heightM.text)
    if (facts.allowed.maxGfaM2) expect(text).toContain(facts.allowed.maxGfaM2.text)
    for (const s of facts.shapers) expect(text).toContain(s.floorAreaM2.text)
  })

  it('passes the grounding guard itself', () => {
    expect(ground(text, facts)).toMatchObject({ ok: true })
  })

  const variants = {
    'edge K at 12 m': { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 12 }] },
    hotel: { ...DEMO_INPUT, buildingType: 'hotel' as const },
    'two roads': { ...DEMO_INPUT, roads: [{ edgeIndex: 8, rowWidthM: 31 }, { edgeIndex: 10, rowWidthM: 12 }] },
    'a 6 m soi only (low-rise only)': { ...DEMO_INPUT, roads: [{ edgeIndex: 10, rowWidthM: 6 }] },
    'zone ย.10': { ...DEMO_INPUT, zone: 'ย.10' as const },
  }

  it.each(Object.entries(variants))('on %s: passes the guard and repeats no paragraph', (_, input) => {
    const f = demoFacts(input)
    const paragraphs = ruleBased(f, true).sections.flatMap((s) => s.paragraphs)
    expect(ground(paragraphs.join('\n'), f)).toMatchObject({ ok: true })
    expect(new Set(paragraphs).size).toBe(paragraphs.length)
    if (f.access?.ifRoadM) expect(paragraphs.join('\n')).toContain(`A road of ${f.access.ifRoadM.text} or more`)
  })

  it('on the 6 m soi: names the access limit once and the road that would lift it', () => {
    const f = demoFacts(variants['a 6 m soi only (low-rise only)'])
    expect(f.access?.kind).toBe('low-rise-only')
    expect(f.access?.ifRoadM?.text).toBe('10.0 m')
    const text = ruleBased(f, false).sections.flatMap((s) => s.paragraphs).join('\n')
    expect(text.split(f.access!.note).length).toBe(2)
  })

  it('covers both limits: the floor-area cap and the envelope', () => {
    const limits = new Set([facts, ...Object.values(variants).map((v) => demoFacts(v))].map((f) => f.limitedBy))
    expect(limits).toEqual(new Set(['floor-area-cap', 'envelope']))
  })
})
