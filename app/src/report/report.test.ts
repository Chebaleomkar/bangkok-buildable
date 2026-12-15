import { describe, expect, test } from 'vitest'
import { RULE_IDS, type EngineInput, type RuleId } from '@engine'
import { DEMO_INPUT, demoFacts } from '../explain/demoFacts'
import { fromUtm, toUtm } from '../geo'
import { DISCLAIMER, reportContent, reportText } from './content'
import { PdfDoc, readJpeg, textWidth, wrap } from './pdf'
import { renderReport } from './render'

const THAI = /[฀-๿]/
const CODE = /\b(P\d+b?|PK\d|M\d{2}-\d+|B\d{2}(?:\(\d\))?)\b/
const SYMBOL = /[≤≥÷×]/

const rect = (w: number, h: number) => {
  const o = toUtm([100.5605, 13.7375])
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => fromUtm([o[0] + x, o[1] + y]))
}

const CASES: Record<string, EngineInput> = {
  demo: DEMO_INPUT,
  hotel: { ...DEMO_INPUT, buildingType: 'hotel' },
  office: { ...DEMO_INPUT, buildingType: 'office' },
  lowRise: { plot: rect(26, 80), roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo', nearStation: false },
  noCap: { ...DEMO_INPUT, enabledRules: RULE_IDS.filter((id: RuleId) => id !== 'P1' && id !== 'M33-5') },
  tiny: { plot: rect(6, 6), roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo', nearStation: false },
}

const DATE = new Date(2026, 11, 15)
const latin1 = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('')

describe('report content', () => {
  const demo = reportContent(demoFacts(), DATE)

  test('the demo plot gives the same numbers as the app', () => {
    expect(demo.date).toBe('15 December 2026')
    expect(demo.headline.figure).toBe('24,918 m²')
    expect(demo.headline.figures).toEqual([
      { label: 'Allowed', value: '24,918 m²' },
      { label: 'Fits in the envelope', value: '50,128 m²' },
      { label: 'Storeys', value: '71' },
      { label: 'Height', value: '228.5 m' },
    ])
    expect(demo.plot.find((p) => p.label === 'Plot area')?.value).toBe('2,492 m²')
    expect(demo.plot.find((p) => p.label === 'Zone')?.value).toMatch(/^Commercial zone P\.5 \(2013 plan\)/)
    expect(demo.plot.find((p) => p.label === 'Road sides')?.value).toMatch(/^Edge I: 31\.0 m road/)
  })

  test('the four demo designs all pass', () => {
    expect(demo.designs.map((d) => [d.name, d.verdict])).toEqual([
      ['Tower on podium (slender)', 'Pass'],
      ['Twin slabs', 'Pass'],
      ['Courtyard (L-shape)', 'Pass'],
      ['Max floor area', 'Pass'],
    ])
    expect(demo.designs[0].detail).toBe('10,022 m² of floor area, 30 storeys, 97.3 m high')
  })

  test('every rule carries an English source line and an official link', () => {
    expect(demo.rules.length).toBeGreaterThan(2)
    for (const r of demo.rules) {
      expect(r.source, r.name).not.toBe('')
      expect(r.url, r.name).toMatch(/^https:\/\//)
    }
  })

  test('the disclaimer is there, and only once', () => {
    expect(demo.disclaimer).toBe(DISCLAIMER)
    expect(demo.limits.some((l) => l.startsWith('This is a feasibility study'))).toBe(false)
    expect(demo.limits.length).toBeGreaterThan(0)
  })

  test.each(Object.entries(CASES))('%s: plain English, no rule codes, Thai or maths symbols', (_, input) => {
    const doc = reportContent(demoFacts(input), DATE)
    const bad = reportText(doc).filter((s) => THAI.test(s) || CODE.test(s) || SYMBOL.test(s))
    expect(bad).toEqual([])
  })

  test('a plot with nothing buildable says so', () => {
    const doc = reportContent(demoFacts(CASES.tiny), DATE)
    expect(doc.headline.figure).toBe('0 m²')
    expect(doc.headline.note).toBeTruthy()
  })
})

describe('pdf writer', () => {
  test('wraps text to the width', () => {
    const lines = wrap('The plan allows 24,918 m² of floor area, set by the floor area ratio of the zone.', 'regular', 10, 150)
    expect(lines.length).toBeGreaterThan(1)
    for (const l of lines) expect(textWidth(l, 'regular', 10)).toBeLessThanOrEqual(150)
    expect(lines.join(' ')).toBe('The plan allows 24,918 m² of floor area, set by the floor area ratio of the zone.')
  })

  test('reads a JPEG size from its frame header', () => {
    const sof = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x02, 0x58, 0x03]
    expect(readJpeg(Uint8Array.from(sof))).toMatchObject({ width: 600, height: 300, components: 3 })
    expect(readJpeg(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
  })

  test('the cross-reference table points at every object', () => {
    const pdf = new PdfDoc('Test (with brackets)')
    pdf.text('Hello (world) \\ 24,918 m²', 48, 60, { size: 12 })
    pdf.link(48, 50, 100, 12, 'https://example.org/a?b=1')
    pdf.addPage()
    pdf.text('Page two', 48, 60, { size: 12 })
    const s = latin1(pdf.bytes())
    expect(s.startsWith('%PDF-1.4')).toBe(true)
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true)
    const startxref = Number(/startxref\n(\d+)/.exec(s)![1])
    expect(s.slice(startxref, startxref + 4)).toBe('xref')
    const [, first, count] = /xref\n(\d+) (\d+)\n/.exec(s.slice(startxref))!.map(Number)
    expect(first).toBe(0)
    const rows = s.slice(startxref).split('\n').slice(2, 2 + count)
    rows.slice(1).forEach((row, i) => {
      const at = Number(row.slice(0, 10))
      expect(s.slice(at, at + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`)
    })
    expect(s).toContain('/Count 2')
    expect(s).toContain('/URI (https://example.org/a?b=1)')
    expect(s).toContain('(Hello \\(world\\) \\\\ 24,918 m\xb2)')
  })
})

describe('rendered report', () => {
  test('the demo report is a complete PDF with its links', () => {
    const s = latin1(renderReport(reportContent(demoFacts(), DATE)))
    expect(s.startsWith('%PDF-1.4')).toBe(true)
    expect(s).toContain('(Plotwise)')
    expect(s).toContain('(24,918 m\xb2)')
    expect(s).toContain('(Pass)')
    expect(s).toContain('/S /URI')
    expect(s).toMatch(/\(Page 1 of \d\)/)
    expect(s).not.toContain('/Im1')
  })

  test('a JPEG map snapshot is embedded as it is', () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x64, 0x00, 0xc8, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xd9])
    const url = `data:image/jpeg;base64,${btoa(latin1(jpeg))}`
    const s = latin1(renderReport(reportContent(demoFacts(), DATE), url))
    expect(s).toContain('/Width 200 /Height 100 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode')
    expect(s).toContain('/Im1 Do')
  })
})

describe('theme colours', () => {
  test('reads hex and rgb colours, and ignores the rest', async () => {
    const { parseColour } = await import('./render')
    expect(parseColour('#e0651b')).toEqual([224, 101, 27])
    expect(parseColour(' #fff ')).toEqual([255, 255, 255])
    expect(parseColour('rgb(10, 20, 30)')).toEqual([10, 20, 30])
    expect(parseColour('var(--x)')).toBeNull()
    expect(parseColour('')).toBeNull()
  })

  test('the accent colour reaches the PDF', () => {
    const s = latin1(renderReport(reportContent(demoFacts(), DATE), null, { accent: [255, 0, 0] }))
    expect(s).toContain('1 0 0 rg')
  })
})

describe('page breaks', () => {
  /** Each page's text runs as [size, text], in drawing order, read back from the PDF's content streams. */
  function pages(bytes: Uint8Array): [number, string][][] {
    const s = latin1(bytes)
    return [...s.matchAll(/stream\n([\s\S]*?)\nendstream/g)]
      .map((m) => m[1])
      .filter((c) => c.includes(' Tf '))
      .map((c) => [...c.matchAll(/\/F\d ([\d.]+) Tf [\d.]+ [\d.]+ Td \(((?:\\.|[^\\)])*)\) Tj/g)].map((t) => [Number(t[1]), t[2]] as [number, string]))
  }

  test('no heading is left alone at the foot of a page, whatever the length above it', () => {
    const base = reportContent(demoFacts(), DATE)
    let checked = 0
    for (let extra = 0; extra < 60; extra++) {
      const doc = { ...base, summary: [...base.summary, ...Array.from({ length: extra }, () => 'A line of padding to move the sections down the page.')] }
      for (const page of pages(renderReport(doc))) {
        const body = page.filter(([size]) => size > 8)
        const last = body.at(-1)
        // A section heading is 13 pt; the next thing after it on the same page must be its content.
        expect(last?.[0], `page ending "${last?.[1]}" with ${extra} extra lines`).not.toBe(13)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(100)
  })
})
