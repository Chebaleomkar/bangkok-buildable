import { describe, expect, it } from 'vitest'
import { demoFacts } from './demoFacts'
import { checkRewrite, extractNumbers, factNumbers, ground } from './ground'

const facts = demoFacts()
const plot = facts.plot.areaM2
const fits = facts.fits
const b49 = facts.shapers.find((s) => s.rule.id === 'B49')!

const accepts = (reply: string) => expect(ground(reply, facts), reply).toMatchObject({ ok: true })
const rejects = (reply: string, ...bad: string[]) => {
  const r = ground(reply, facts)
  expect(r.ok, reply).toBe(false)
  if (!r.ok && bad.length) expect(r.ungrounded).toEqual(bad)
}

describe('extractNumbers', () => {
  it('reads separators, decimals, units and multipliers', () => {
    expect(extractNumbers('2,492 m² and 228.5 m, 30 000 m2, 30k m², 20%, 71 storeys, 12-storey, 6 metres')).toEqual([
      { raw: '2,492 m²', value: 2492, step: 1, unit: 'm²' },
      { raw: '228.5 m', value: 228.5, step: 0.1, unit: 'm' },
      { raw: '30 000 m2', value: 30000, step: 1, unit: 'm²' },
      { raw: '30k m²', value: 30000, step: 1000, unit: 'm²' },
      { raw: '20%', value: 20, step: 1, unit: '%' },
      { raw: '71 storeys', value: 71, step: 1, unit: 'storeys' },
      { raw: '12-storey', value: 12, step: 1, unit: 'storeys' },
      { raw: '6 metres', value: 6, step: 1, unit: 'm' },
    ])
  })

  it('reads Thai digits, and never a hyphen as a minus sign', () => {
    expect(extractNumbers('ข้อ ๔๙').map((n) => n.value)).toEqual([49])
    expect(extractNumbers('M33-4').map((n) => n.value)).toEqual([33, 4])
  })
})

describe('the grounding guard accepts a faithful reply', () => {
  it('quotes the facts as written', () => {
    accepts(`On this ${plot.text} plot in ${facts.zone}, the plan allows ${facts.allowed.maxGfaM2!.text}. The envelope holds ${fits.envelopeAreaM2.text} in ${fits.storeys.text}, up to ${fits.heightM.text}.`)
  })

  it('paraphrases with other separators, unit spellings and coarser rounding', () => {
    accepts(`The plot is ${plot.value.toLocaleString('fr-FR')} square metres and the envelope tops out near ${Math.round(fits.heightM.value)} metres.`)
    accepts(`About ${Math.round(fits.envelopeAreaM2.value / 1000)}k m² fits in the envelope.`)
    accepts(`B49 costs at least ${b49.floorAreaM2.value} m2 of floor area.`)
  })

  it('cites rule sources, clauses and the plan year', () => {
    accepts('The height near the road (Bangkok Building Control Bylaw 2001, section 49) and the high-rise setback shape it; the zone sets the cap under the 2013 plan.')
    accepts('B52(1)/(2) and P2 set the open space. The height plane is two to one.')
  })

  it('lets small unitless counts through', () => {
    accepts('Three rules matter, and 2 of them are setbacks. See point 4.')
  })
})

describe('the grounding guard rejects an invented number', () => {
  it('an area the engine never produced', () => {
    rejects(`The plan allows 25,500 m² on this ${plot.text} plot.`, '25,500 m²')
  })

  it('a height off by rounding the reply did not ask for', () => {
    rejects(`The envelope reaches ${(fits.heightM.value + 0.2).toFixed(1)} m.`, `${(fits.heightM.value + 0.2).toFixed(1)} m`)
  })

  it('a more precise number than the facts hold', () => {
    rejects(`The plot is ${plot.value}.37 m².`)
  })

  it('a rounding coarse enough to flatter: 30k is not 24,918', () => {
    rejects('Roughly 30k m² can be built.', '30k m²')
  })

  it('a small number with a unit: 1 to 10 are free only as counts', () => {
    rejects('A setback of 4 m applies on the side.', '4 m')
    rejects('Build 9 storeys.', '9 storeys')
  })

  it('a real number with the wrong unit', () => {
    rejects(`The tower is ${plot.value} m tall.`, `${plot.value} m`)
    rejects(`It has ${fits.storeys.value} m² of floor.`, `${fits.storeys.value} m²`)
  })

  it('a rule ID the facts never mention', () => {
    rejects('M55-48 does not apply.', '48')
  })

  it('a floor area ratio the zone does not have, even a small one', () => {
    rejects('The zone FAR is 8.', '8')
    rejects('FAR 12 applies here.', '12')
    rejects('A 9:1 ratio is allowed.', '9:1')
    accepts(`The zone FAR is ${facts.allowed.zoneFar.value}, and M33-5 caps any plot at 10:1.`)
  })

  it('a bare number that only exists with a unit', () => {
    rejects('It holds 500 units.', '500')
    rejects(`The plot is ${plot.text.replace(' m²', '')} in total.`)
  })

  it('a large number spelled out', () => {
    rejects('About twenty thousand square metres fit.', 'twenty')
  })

  it('a number written in Thai digits', () => {
    rejects('ความสูง ๑๒๓ เมตร', '123')
  })

  it('a number word up to ten before a unit is checked like the digits', () => {
    const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
    const known = new Set(factNumbers(facts).filter((n) => n.unit === 'm').map((n) => n.value))
    const absent = words.findIndex((_, i) => !known.has(i) && i > 0)
    rejects(`A setback of ${words[absent]} metres.`, `${words[absent]} metres`)
    expect(extractNumbers('Seven storeys and two-level parking.')).toMatchObject([
      { value: 7, unit: 'storeys' },
      { value: 2, unit: 'storeys' },
    ])
    // Without a unit it stays a count.
    accepts('Two rules shape it.')
  })

  it('digits from other scripts', () => {
    rejects('A height of １２ m.', '１', '２')
    rejects('A height of ٣ m.', '٣')
  })
})

describe('checkRewrite', () => {
  const source = '## What you can build\n\nThe plot is 10 m wide.'
  const f = { width: { value: 10, unit: 'm' } }

  it('passes a rewrite, normalising non-breaking hyphens', () => {
    expect(checkRewrite('## What you can build\n\nThe plot\u2011is 10 m wide.', f, source)).toEqual({ kind: 'ok', text: '## What you can build\n\nThe plot-is 10 m wide.' })
  })

  it('reports numbers before wording', () => {
    expect(checkRewrite('## Other\n\nThe plot is 12 m wide.', f, source)).toEqual({ kind: 'ungrounded', ungrounded: ['12 m'] })
    expect(checkRewrite('## Other\n\nThe plot is 10 m wide.', f, source)).toEqual({ kind: 'wording', problems: ['the sections differ from the text'] })
  })
})
