// Regenerates designs.json from the real engine: `npx tsx app/src/design-ui/fixtures/build-fixtures.mjs`
// from the repo root. Volumes are hand-drawn stand-ins for brief 04's generators. Every checklist
// line is the engine checker's own output. Market inputs are placeholders with no source.
import { writeFileSync } from 'node:fs'
import { analyze, check, ZONES } from '../../../../engine/src/index.ts'
import { box, rectangle, ring } from '../../../../engine/test/fixtures.ts'

const site = {
  plot: ring(rectangle(0, 0, 40, 60)),
  roads: [{ edgeIndex: 0, rowWidthM: 12 }],
  zone: 'พ.5',
  buildingType: 'condo',
}

const PENDING = 'PENDING research'
const assumptions = [
  { key: 'efficiency', label: 'Saleable efficiency', value: 0.75, unit: 'of GFA', source: PENDING },
  { key: 'unitSize', label: 'Average unit size', value: 35, unit: 'm²', source: PENDING },
  { key: 'parkingRatio', label: 'Floor area per parking space', value: 120, unit: 'm²', source: PENDING },
  { key: 'costLow', label: 'Construction cost, low', value: 32000, unit: 'THB/m²', source: PENDING },
  { key: 'costHigh', label: 'Construction cost, high', value: 42000, unit: 'THB/m²', source: PENDING },
]
const value = (k) => assumptions.find((a) => a.key === k).value

const analysis = analyze(site)
if (analysis.status !== 'ok') throw new Error(`analyze: ${analysis.status}`)

const floors = (n) => 4.5 + 3.2 * (n - 1)

const designs = [
  {
    id: 'tower-podium',
    name: 'Tower on podium',
    typology: 'tower-podium',
    volumes: [
      { ...box(6, 6, 34, 24, 0, floors(3)), floors: 3 },
      { ...box(8, 24, 32, 54, 0, floors(20)), floors: 20 },
    ],
  },
  {
    id: 'twin-slabs',
    name: 'Twin slabs',
    typology: 'twin-slabs',
    volumes: [
      { ...box(4, 6, 36, 20, 0, floors(16)), floors: 16 },
      { ...box(4, 24, 36, 38, 0, floors(24)), floors: 24 },
    ],
  },
].map((d) => {
  const result = check({ ...site, volumes: d.volumes })
  if (result.status !== 'checked') throw new Error(`check ${d.id}: ${JSON.stringify(result.errors)}`)
  const s = result.summary
  const gfa = s.gfaM2
  const saleable = gfa * value('efficiency')
  return {
    ...d,
    check: result,
    bindingRuleIds: gfa >= analysis.budgets.maxGfaM2 - 1 ? analysis.budgets.gfaBindingRuleIds : [],
    area: {
      plotAreaM2: analysis.budgets.plotAreaM2,
      farAllowed: ZONES[site.zone].far,
      farUsed: s.far,
      maxGfaM2: analysis.budgets.maxGfaM2,
      footprintM2: s.groundCoverageM2,
      coverage: s.groundCoverageM2 / analysis.budgets.plotAreaM2,
      builtUpM2: gfa,
      gfaM2: gfa,
      saleableM2: saleable,
      unitYield: { count: Math.floor(saleable / value('unitSize')), label: 'units' },
      parkingSpaces: Math.ceil(gfa / value('parkingRatio')),
      basementParking: false,
      costLowThb: gfa * value('costLow'),
      costHighThb: gfa * value('costHigh'),
      assumptions,
    },
  }
})

const out = new URL('./designs.json', import.meta.url)
writeFileSync(out, JSON.stringify({ site: { plot: site.plot, roads: site.roads, zoneLabel: ZONES[site.zone].label }, designs }, null, 1))
for (const d of designs) {
  const fails = d.check.lines.filter((l) => l.result === 'FAIL').map((l) => l.ruleId)
  console.log(d.id, 'GFA', d.area.gfaM2.toFixed(0), 'FAR', d.area.farUsed.toFixed(2), 'fails', fails.join(' ') || 'none')
}
