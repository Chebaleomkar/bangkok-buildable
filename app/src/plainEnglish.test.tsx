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
import { Reasons, Summary } from './Summary'
import { GlossaryProvider } from './Glossary'
import { AreaStatement, Checklist, DesignCards, toDesignView } from './design-ui'
import { BuildingStep, PlotStep, RoadStep } from './Inputs'
import { AnswerInputs } from './AnswerInputs'
import { readZone } from './zone'
import { edgesOf } from './mapLayers'
import { copySummaryText } from './summaryText'
import { fromUtm, toUtm, type Pt } from './geo'
import zoneRaw from '../../research/zone.geojson?raw'
import glossaryRaw from './content/glossary.md?raw'
import { readFileSync } from 'node:fs'
import { sourceLine } from './sources'

const THAI = /[฀-๿]/
// Rule ids, and the short forms of the laws: "MR 55", "art. 41", "BMA".
const CODE = /\b(P\d+b?|PK\d|M\d{2}-\d+|B\d{2}(?:\(\d\))?|MR ?\d+|BMA)\b|\bart\. ?\d/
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
  // QA's tiny plot: 6 m by 6 m in Y.10, edge A on a 12 m road. The answer must still say what happened.
  tiny: { plot: [[0, 0], [6, 0], [6, 6], [0, 6]].map(([x, y]) => fromUtm([668100 + x, 1519100 + y])), roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'condo', nearStation: false },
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

  // The answer screen as App mounts it: the headline, the outcome, the compact cards and the details' reasons.
  const answerTab = (
    <>
      <Summary result={result} costs={costs} zoneLabel={zone.label} design={designs[0] ?? null} detailsOpen={false} detailsId="d" onDetails={noop} onReport={null} />
      <Results part="answer" result={result} error={null} defaults={[]} costs={costs} enabled={new Set(input.enabledRules ?? RULE_IDS)} onToggleRule={noop} />
      <DesignCards compact designs={designs} selectedId={null} onSelect={noop} />
      <Reasons result={result} costs={costs} />
    </>
  )
  const answerLines = visible(renderToStaticMarkup(<GlossaryProvider>{answerTab}</GlossaryProvider>))
  lines.push(...answerLines)
  render(<Results part="rules" result={result} error={null} defaults={[]} costs={costs} enabled={new Set(input.enabledRules ?? RULE_IDS)} onToggleRule={noop} />)
  render(<DesignCards designs={designs} selectedId={designs[0]?.id ?? null} onSelect={noop} />)
  for (const d of designs) {
    render(<AreaStatement design={d} />)
    render(<Checklist design={d} focusedLineId={null} onFocusFinding={noop} />)
  }
  const stepProps = {
    mode: 'roads' as const, mapReady: true, drawCorners: null, metrics: { area: 1, perimeter: 1, corners: 4, edgeLengths: input.plot.map(() => 10) },
    ring: [...input.plot] as Pt[], roads: new Map(input.roads.map((r) => [r.edgeIndex, { widthM: r.rowWidthM, origin: 'typed' as const, hint: null }])),
    isDemo: false, moveNote: null, plotWarnings: result && result.status !== 'invalid' ? result.warnings : [], gate: 'ready' as const, buildingType: input.buildingType, zone, heights: null, defaults: null,
    suggestions: [{ edge: 8, name: 'Sukhumvit Road', widthM: 31 }], onSuggest: noop, onPick: noop,
    replacedCount: 2, siteStatus: { state: 'idle' as const }, buildingCount: 3, onDraw: noop, onDemo: noop, onClear: noop, onMode: noop,
    onToggleRoad: noop, onWidth: noop, onBuildingType: noop, onHeights: noop, station: null, stationOverride: null, nearStation: false, onNearStation: noop,
  }
  render(<AnswerInputs gate="no-width" roads={[...stepProps.roads, [99, { widthM: null, origin: 'empty' as const, hint: null }]]} offers={[{ edge: 3, name: 'Soi Sukhumvit 17' }]} buildingType={input.buildingType} onBuildingType={noop} onWidth={noop} onToggleRoad={noop} plotAreaM2={2492} onEditOutline={noop} />)
  render(<PlotStep {...stepProps} />)
  render(<RoadStep {...stepProps} />)
  render(<BuildingStep {...stepProps} />)

  const facts = buildFacts({ input, result: analyze(input), costs })
  if (facts) lines.push(...ruleBased(facts, true).sections.flatMap((s) => [s.title, ...s.paragraphs]))
  if (result?.status === 'ok') lines.push(...copySummaryText(result, costs, zone.label, designs[0] ?? null).split('\n'))

  // Text the map draws (deck.gl text layers): design pin labels and the plot's edge labels.
  lines.push(...designs.flatMap((d) => d.pins.map((p) => p.label)))
  lines.push(...edgesOf([...input.plot] as Pt[], new Map(input.roads.map((r) => [r.edgeIndex, { widthM: r.rowWidthM, origin: 'typed' as const, hint: null }]))).map((e) => e.label))

  test('renders the case it is meant to', () => {
    const all = lines.join('\n')
    expect(lines.length).toBeGreaterThan(20)
    if (name === 'publicLand') expect(all).toContain('Public and institutional land S (2013 plan) is not modelled')
    if (name === 'outsideMap') expect(all).toContain('outside the traced zone map')
    if (name === 'demo') expect(all).toContain('Bangkok Building Control Bylaw 2001, section 49')
    if (name === 'tiny') {
      // The answer tab is never blank: it shows the outcome and the tiny-plot warning.
      const answer = answerLines.join('\n')
      expect(answer).toMatch(/under 200 m²/)
      expect(answer).toMatch(/You can build|no buildable|No buildable/i)
    }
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
