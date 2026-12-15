import { describe, expect, test } from 'vitest'
import { analyze } from '@engine'
import { DEMO_INPUT } from '../explain/demoFacts'
import { fromUtm, toUtm, type Pt } from '../geo'
import { EXAMPLE_RING, decodeRing, decodeState, encodeRing, encodeState, type LinkState } from './urlState'

const DEMO: LinkState = {
  example: false,
  ring: DEMO_INPUT.plot as Pt[],
  roads: [{ edge: 8, widthM: 31 }, { edge: 10, widthM: null }],
  buildingType: 'condo',
  design: 'courtyard',
  view: { mode: '3d', bearing: -20 },
  floor: 20,
}

/** A circle of radius 40 m near Asok with `n` corners. */
function circle(n: number): Pt[] {
  const c = toUtm([100.5605, 13.7375])
  return Array.from({ length: n }, (_, i) => fromUtm([c[0] + 40 * Math.cos((2 * Math.PI * i) / n), c[1] + 40 * Math.sin((2 * Math.PI * i) / n)]))
}

const rounded = (ring: Pt[]): Pt[] => ring.map(([x, y]) => [Math.round(x * 1e7) / 1e7, Math.round(y * 1e7) / 1e7])

const decoded = (hash: string) => {
  const r = decodeState(hash)
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

describe('round trip', () => {
  test('the demo comes back with every part, its corners to 1e-7 degrees', () => {
    const hash = encodeState(DEMO)
    expect(hash).toMatch(/^#\/1\/p\/[A-Za-z0-9_-]+\/r\/8-31,10-x\/t\/condo\/d\/courtyard\/v\/3d,-20\/f\/20$/)
    expect(decoded(hash)).toEqual({ ...DEMO, ring: rounded(DEMO.ring) })
  })

  test('the demo opened from a link gives the same answer', () => {
    const s = decoded(encodeState({ ...DEMO, roads: [{ edge: 8, widthM: 31 }] }))
    const before = analyze(DEMO_INPUT)
    const after = analyze({ ...DEMO_INPUT, plot: s.ring, roads: s.roads.map((r) => ({ edgeIndex: r.edge, rowWidthM: r.widthM! })) })
    expect(after.status).toBe(before.status)
    if (after.status === 'invalid' || before.status === 'invalid') throw new Error('demo did not analyse')
    // The corners move by under a centimetre, so the answer agrees to well under 1 m².
    expect(Math.round(after.budgets.achievableGfaM2)).toBe(Math.round(before.budgets.achievableGfaM2))
    expect(after.budgets.plotAreaM2).toBeCloseTo(before.budgets.plotAreaM2, 1)
    expect(after.slabs.length).toBe(before.slabs.length)
  })

  test('optional parts left out decode as null, and the hash may lack its #', () => {
    const plain: LinkState = { ...DEMO, design: null, view: null, floor: null, roads: [] }
    const hash = encodeState(plain)
    expect(hash).not.toMatch(/\/[dvf]\//)
    expect(decoded(hash.slice(1))).toEqual({ ...plain, ring: rounded(plain.ring) })
  })

  test('a 120-corner plot fits well under 2,000 characters, to about 1 cm', () => {
    const ring = circle(120)
    const roads = Array.from({ length: 120 }, (_, i) => ({ edge: i, widthM: i % 3 === 0 ? null : 12.5 }))
    const hash = encodeState({ ...DEMO, ring, roads })
    expect(hash.length).toBeLessThan(2000)
    const back = decoded(hash)
    expect(back.roads).toEqual(roads)
    back.ring.forEach((p, i) => {
      const [x, y] = toUtm(p)
      const [x0, y0] = toUtm(ring[i])
      expect(Math.hypot(x - x0, y - y0)).toBeLessThan(0.02)
    })
  })

  test('the ring alone is about 4 characters a corner', () => {
    expect(encodeRing(circle(120)).length).toBeLessThan(600)
    expect(decodeRing(encodeRing([[100.5, 13.7], [100.5000001, 13.7], [100.5, 13.7000001]]))).toEqual([[100.5, 13.7], [100.5000001, 13.7], [100.5, 13.7000001]])
  })

  test('widths keep two decimals, and bearings are whole degrees', () => {
    const s = decoded(encodeState({ ...DEMO, roads: [{ edge: 0, widthM: 12.25 }], view: { mode: 'top', bearing: 44.6 } }))
    expect(s.roads).toEqual([{ edge: 0, widthM: 12.25 }])
    expect(s.view).toEqual({ mode: 'top', bearing: 45 })
  })
})

describe('bad links fail in plain English', () => {
  const good = encodeState(DEMO)
  const cases: [string, string][] = [
    ['', 'No plot in this link.'],
    ['#/', 'No plot in this link.'],
    [good.replace('#/1/', '#/2/'), 'different version'],
    ['#/p/abc/r//t/condo', 'different version'],
    [good.replace(/\/p\/[^/]+/, ''), 'no plot outline'],
    [good.replace(/\/p\/[^/]+/, '/p/ab!cd'), 'outline is damaged'],
    [good.replace(/\/p\/[^/]+/, '/p/' + encodeRing([[100.5, 13.7], [100.6, 13.7]])), 'fewer than 3 corners'],
    [good.replace(/\/p\/[^/]+/, '/p/' + encodeRing([[300, 13.7], [100.6, 13.7], [100.6, 13.8]])), 'not on the map'],
    [good.replace(/\/p\/[^/]+/, '/p/' + encodeRing(circle(501))), 'more than 500 corners'],
    [good.replace(/\/p\/([^/]+)/, (_, r: string) => `/p/${r.slice(0, -1)}`), 'outline is damaged'],
    [good.replace('8-31', '8-0'), 'outside 1 to 200 m'],
    [good.replace('8-31', '8-500'), 'outside 1 to 200 m'],
    [good.replace('8-31', '99-31'), 'does not belong to the plot'],
    [good.replace('8-31', 'eight-31'), 'road side is damaged'],
    [good.replace('10-x', '8-x'), 'listed twice'],
    [good.replace('/t/condo', '/t/castle'), 'building type'],
    [good.replace('3d,-20', 'sideways,0'), 'view is damaged'],
    [good.replace('/f/20', '/f/0'), 'floor number'],
    [good.slice(0, good.lastIndexOf('/')), 'damaged or cut short'],
  ]

  test.each(cases)('%s', (hash, why) => {
    const r = decodeState(hash)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toContain(why)
    expect(r.reason).toMatch(/^(This link could not be opened: .+\.|No plot in this link\.)$/)
    expect(r.reason).not.toMatch(/[{}[\]_]|undefined|NaN|Error/)
  })
})

describe('the example plot', () => {
  const example: LinkState = { ...DEMO, example: true, ring: EXAMPLE_RING }

  test('encodes as x/1 with no ring, and decodes to the app\'s demo ring', () => {
    const hash = encodeState(example)
    expect(hash).toMatch(/^#\/1\/x\/1\/r\/8-31,10-x\/t\/condo\//)
    expect(hash).not.toContain('/p/')
    expect(hash.length).toBeLessThan(80)
    expect(decoded(hash)).toEqual(example)
  })

  test('the example ring is the demo plot without its closing corner', () => {
    expect(EXAMPLE_RING.length).toBe((DEMO_INPUT.plot as Pt[]).length - 1)
    expect(EXAMPLE_RING).toEqual((DEMO_INPUT.plot as Pt[]).slice(0, -1))
  })

  test('x/1 with a ring in the link: the ring is ignored, so it cannot skip the open-land check', () => {
    const other = encodeRing(circle(12))
    for (const hash of [`#/1/x/1/p/${other}/r/0-12/t/condo`, `#/1/p/${other}/x/1/r/0-12/t/condo`]) {
      const s = decoded(hash)
      expect(s.example).toBe(true)
      expect(s.ring).toEqual(EXAMPLE_RING)
    }
  })

  test('x/1 with a damaged ring still opens the example', () => {
    expect(decoded('#/1/x/1/p/!!!/r/8-31/t/condo').ring).toEqual(EXAMPLE_RING)
  })

  test('a plain link is not the example, and a bad marker fails', () => {
    expect(decoded(encodeState(DEMO)).example).toBe(false)
    const r = decodeState('#/1/x/yes/r/8-31/t/condo')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toBe('This link could not be opened: the example marker is damaged.')
  })

  test('road sides are checked against the example ring', () => {
    const r = decodeState(`#/1/x/1/r/${EXAMPLE_RING.length}-12/t/condo`)
    expect(r.ok).toBe(false)
  })

  test('the returned ring is a copy, so the app cannot change the canonical one', () => {
    const s = decoded(encodeState(example))
    s.ring[0][0] = 0
    expect(EXAMPLE_RING[0][0]).not.toBe(0)
  })
})

describe('designs', () => {
  test('a design this version does not have opens with none selected', () => {
    const s = decoded(encodeState(DEMO).replace('/d/courtyard', '/d/pagoda'))
    expect(s.design).toBeNull()
    expect(s.buildingType).toBe('condo')
  })

  test('every design id survives the trip', () => {
    for (const design of ['tower-podium', 'twin-slabs', 'courtyard', 'max-area'] as const) expect(decoded(encodeState({ ...DEMO, design })).design).toBe(design)
  })
})

describe('privacy', () => {
  test('the hash holds only the plot, the choices and the view', () => {
    const hash = encodeState(DEMO)
    const keys = hash.split('/').slice(2).filter((_, i) => i % 2 === 0)
    expect(keys).toEqual(['p', 'r', 't', 'd', 'v', 'f'])
    expect(encodeState({ ...DEMO, example: true }).split('/').slice(2).filter((_, i) => i % 2 === 0)).toEqual(['x', 'r', 't', 'd', 'v', 'f'])
    expect(hash).not.toMatch(/@|%|\?|=|&|\d{4}-\d{2}-\d{2}/)
  })
})
