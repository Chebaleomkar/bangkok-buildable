// Regenerates designs.json from the real engine: `npx tsx ../app/src/design-ui/fixtures/build-fixtures.mjs`
// from engine/. The four designs are generateDesigns() output on the brief 04 test plot, with an
// 8 m road so that three designs fail M33-2 and the demo shows failure pins.
import { writeFileSync } from 'node:fs'
import { analyze, generateDesigns, ZONES } from '../../../../engine/src/index.ts'
import { rectangle, ring } from '../../../../engine/test/fixtures.ts'

const site = {
  plot: ring(rectangle(0, 0, 40, 60)),
  roads: [{ edgeIndex: 0, rowWidthM: Number(process.argv[2] ?? 8) }],
  zone: 'พ.5',
  buildingType: 'condo',
}

const analysis = analyze(site)
if (analysis.status !== 'ok') throw new Error(`analyze: ${analysis.status}`)
const designs = generateDesigns(site, analysis)

const out = new URL('./designs.json', import.meta.url)
writeFileSync(out, JSON.stringify({ site: { plot: site.plot, roads: site.roads, zoneLabel: ZONES[site.zone].label }, designs }))
for (const d of designs) {
  const fails = d.check.lines.filter((l) => l.result === 'FAIL').map((l) => l.ruleId)
  console.log(d.id, 'GFA', d.areaStatement.gfaM2.toFixed(0), 'pass', d.check.summary.pass, 'fails', fails.join(' ') || 'none')
}
