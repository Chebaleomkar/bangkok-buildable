// Every string a user can see must be plain English: no Thai script, no internal rule codes, no maths
// symbols in sentences. This renders the real panels for a few plots and reads their text and tooltips.
import { describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { analyze, RULE_IDS, RULES, type EngineInput, type RuleId } from '@engine'
import { DEMO_INPUT } from './explain/demoFacts'
import { runAnalyze, runCosts } from './engineBridge'
import { buildFacts } from './explain/facts'
import { ruleBased } from './explain/ruleBased'
import { Results } from './Results'
import { Summary } from './Summary'
import { GlossaryProvider } from './Glossary'
import { AreaStatement, Checklist, DesignCards, toDesignView } from './design-ui'
import { BuildingStep, PlotStep, RoadStep } from './Inputs'
import { readZone } from './zone'
import { summaryText } from './summaryText'
import { fromUtm, toUtm, type Pt } from './geo'
import zoneRaw from '../../research/zone.geojson?raw'
import glossaryRaw from './content/glossary.md?raw'
import { readFileSync } from 'node:fs'
import { sourceLine } from './sources'

const THAI = /[฀-๿]/
const CODE = /\b(P\d+b?|PK\d|M\d{2}-\d+|B\d{2}(?:\(\d\))?)\b/
const SYMBOL = /[≤≥÷×]/

const rect = (w: number, h: number) => {
  const o = toUtm([100.5605, 13.7375])
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => fromUtm([o[0] + x, o[1] + y]))
}

const zoneFeature = (code: string) =>
  (JSON.parse(zoneRaw) as { features: { properties: { zone: string }; geometry: { coordinates: Pt[][] } }[] }).features.find((f) => f.properties.zone === code)!.geometry.coordinates[0]
/** A 20 m square inside a traced zone, or far outside the map. */
const square = (at: Pt): Pt[] => {
  const o = toUtm(at)
  return [[0, 0], [20, 0], [20, 20], [0, 20]].map(([x, y]) => fromUtm([o[0] + x, o[1] + y]))
}

const CASES: Record<string, EngineInput> = {
  demo: DEMO_INPUT,
  office: { ...DEMO_INPUT, buildingType: 'office' },
  hotel: { ...DEMO_INPUT, buildingType: 'hotel' },
  crossing: { ...DEMO_INPUT, plot: [DEMO_INPUT.plot[0], DEMO_INPUT.plot[2], DEMO_INPUT.plot[1], DEMO_INPUT.plot[3]] },
  publicLand: { ...DEMO_INPUT, plot: square(zoneFeature('ส')[0]), roads: [{ edgeIndex: 0, rowWidthM: 10 }] },
  outsideMap: { ...DEMO_INPUT, plot: square([100.45, 13.9]), roads: [{ edgeIndex: 0, rowWidthM: 10 }] },
  lowRise: { plot: rect(26, 80), roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo', nearStation: false },
  noCap: { ...DEMO_INPUT, enabledRules: RULE_IDS.filter((id: RuleId) => id !== 'P1' && id !== 'M33-5') },
}

/** Visible text and tooltips of rendered markup, one string per text run. */
function visible(html: string): string[] {
  const titles = [...html.matchAll(/(?:title|aria-label)="([^"]*)"/g)].map((m) => m[1])
  const text = html.replace(/<[^>]+>/g, '\n').split('\n')
  return [...text, ...titles].map((s) => s.replace(/&#x27;|&quot;|&amp;|&lt;|&gt;/g, ' ').trim()).filter(Boolean)
}

function offenders(lines: string[]) {
  return [...new Set(lines.filter((l) => THAI.test(l) || CODE.test(l) || SYMBOL.test(l)))]
}

const noop = () => {}

describe.each(Object.entries(CASES))('%s: every visible string is plain English', (name, input) => {
  const { result } = runAnalyze(input)
  const costs = runCosts(input)
  const designs = costs.designs.state === 'ready' ? costs.designs.designs.map((d) => toDesignView(d, (costs.designs as Extract<typeof costs.designs, { state: 'ready' }>).site)) : []
  const zone = readZone([...input.plot] as Pt[])
  const lines: string[] = []
  const render = (node: React.ReactNode) => lines.push(...visible(renderToStaticMarkup(<GlossaryProvider>{node}</GlossaryProvider>)))

  render(<Summary result={result} costs={costs} zoneLabel={zone.label} design={designs[0] ?? null} />)
  for (const part of ['answer', 'rules'] as const)
    render(<Results part={part} result={result} error={null} defaults={[]} costs={costs} enabled={new Set(input.enabledRules ?? RULE_IDS)} onToggleRule={noop} />)
  render(<DesignCards designs={designs} selectedId={designs[0]?.id ?? null} onSelect={noop} />)
  for (const d of designs) {
    render(<AreaStatement design={d} />)
    render(<Checklist design={d} focusedLineId={null} onFocusFinding={noop} />)
  }
  const stepProps = {
    mode: 'roads' as const, mapReady: true, drawCorners: null, metrics: { area: 1, perimeter: 1, corners: 4, edgeLengths: input.plot.map(() => 10) },
    ring: [...input.plot] as Pt[], roads: new Map(input.roads.map((r) => [r.edgeIndex, { widthM: r.rowWidthM, origin: 'typed' as const, hint: null }])),
    isDemo: false, moveNote: null, gate: 'ready' as const, buildingType: input.buildingType, zone, heights: null, defaults: null,
    suggestions: [{ edge: 8, name: 'Sukhumvit Road', widthM: 31 }], onSuggest: noop,
    replacedCount: 2, siteStatus: { state: 'idle' as const }, buildingCount: 3, onDraw: noop, onDemo: noop, onClear: noop, onMode: noop,
    onToggleRoad: noop, onWidth: noop, onBuildingType: noop, onHeights: noop, station: null, stationOverride: null, nearStation: false, onNearStation: noop,
  }
  render(<PlotStep {...stepProps} />)
  render(<RoadStep {...stepProps} />)
  render(<BuildingStep {...stepProps} />)

  const facts = buildFacts({ input, result: analyze(input), costs })
  if (facts) lines.push(...ruleBased(facts, true).sections.flatMap((s) => [s.title, ...s.paragraphs]))
  if (result?.status === 'ok') {
    const b = result.budgets
    lines.push(...summaryText({ zoneLabel: zone.label, plotAreaM2: b.plotAreaM2, allowedM2: b.maxGfaM2, fitsM2: b.envelopeAreaM2, buildableM2: b.achievableGfaM2, limitedBy: '', accessNote: null, design: designs[0] ?? null }).split('\n'))
  }

  test('renders the case it is meant to', () => {
    const all = lines.join('\n')
    expect(lines.length).toBeGreaterThan(20)
    if (name === 'publicLand') expect(all).toContain('Public and institutional land S (2013 plan) is not modelled')
    if (name === 'outsideMap') expect(all).toContain('outside the traced zone map')
    if (name === 'demo') expect(all).toContain('Bangkok Building Control Bylaw 2001, section 49')
  })

  test('no Thai script, rule codes or maths symbols', () => {
    expect(offenders(lines)).toEqual([])
  })
})

test('every rule name, note and source line is plain English, whichever rules fire', () => {
  const lines = RULE_IDS.flatMap((id) => [RULES[id].label, RULES[id].appliesTo, ('statusNote' in RULES[id] ? RULES[id].statusNote : '') as string, sourceLine(id)!])
  expect(offenders(lines)).toEqual([])
})

test('the glossary copy is plain English', () => {
  expect(offenders(glossaryRaw.split('\n'))).toEqual([])
})

test('the app shell and map strings carry no Thai or maths signs', () => {
  for (const file of ['App.tsx', 'Inputs.tsx', 'mapLayers.ts', 'Summary.tsx', 'Results.tsx', 'design-ui/Checklist.tsx', 'design-ui/DesignCards.tsx', 'design-ui/AreaStatement.tsx']) {
    const code = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(code.split('\n').filter((l) => THAI.test(l) || /[≤≥÷×฿]/.test(l)), file).toEqual([])
  }
})
