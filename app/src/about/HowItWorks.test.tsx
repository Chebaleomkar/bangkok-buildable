import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HowItWorks } from './HowItWorks'
import { HOW_IT_WORKS, inline, linkLabel, parse } from './content'

const THAI = /[฀-๿]/
const CODE = /\b(P\d+b?|PK\d|M\d{2}-\d+|B\d{2}(?:\(\d\))?)\b/
const SYMBOL = /[≤≥÷×]/

describe('How it works', () => {
  const html = renderToStaticMarkup(<HowItWorks />)
  const text = html.replace(/<[^>]+>/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean)

  test('has the sections the brief asks for', () => {
    expect(HOW_IT_WORKS.title).toBe('How it works')
    expect(HOW_IT_WORKS.sections.map((s) => s.title)).toEqual([
      'What Plotwise does',
      'Where the data comes from',
      'How the answer is worked out',
      'How accurate it is',
      'What it does not do',
      'Two assumptions the tool states',
      'Credits',
    ])
  })

  test('visible text is plain English, with no rule codes, Thai or maths symbols', () => {
    expect(text.filter((s) => THAI.test(s) || CODE.test(s) || SYMBOL.test(s))).toEqual([])
  })

  test('every link is https, opens in a new tab and shows a short label', () => {
    const links = [...html.matchAll(/<a href="([^"]+)" target="_blank" rel="noreferrer">([^<]+)<\/a>/g)]
    expect(links.length).toBeGreaterThan(10)
    for (const [, url, label] of links) {
      expect(url).toMatch(/^https:\/\//)
      expect(label.length).toBeLessThan(30)
    }
    expect(html).toContain('openstreetmap.org')
  })

  test('the method is a numbered list of seven steps', () => {
    const method = HOW_IT_WORKS.sections.find((s) => s.title === 'How the answer is worked out')!
    expect(method.blocks[0]).toMatchObject({ kind: 'ol' })
    expect(method.blocks[0].kind === 'ol' && method.blocks[0].items.length).toBe(7)
  })
})

describe('the small Markdown reader', () => {
  test('reads bold lead-ins and bare URLs, keeping the full stop out of the link', () => {
    expect(inline('**Base map.** Tiles: https://openfreemap.org.')).toEqual([
      { kind: 'bold', text: 'Base map.' },
      { kind: 'text', text: ' Tiles: ' },
      { kind: 'link', url: 'https://openfreemap.org', text: 'openfreemap.org' },
      { kind: 'text', text: '.' },
    ])
  })

  test('labels archive links as archived copies', () => {
    expect(linkLabel('https://web.archive.org/web/2021id_/http://x.org/a.pdf')).toBe('archived copy')
    expect(linkLabel('https://www.openstreetmap.org/copyright')).toBe('openstreetmap.org')
  })

  test('splits headings, paragraphs and lists', () => {
    const doc = parse('# T\n\n## One\n\nA para\nwrapped.\n\n- a\n- b\n\n1. x\n2. y')
    expect(doc.title).toBe('T')
    expect(doc.sections[0].blocks.map((b) => b.kind)).toEqual(['p', 'ul', 'ol'])
  })
})
