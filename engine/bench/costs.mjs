// The app's costs job, before and after everyRuleCost: the demo plot with 0 to 3 geometric rules switched off.
// Run: cd eval && npx tsx ../engine/bench/costs.mjs [--passes 9]
// "old" prices each switched-off rule with its own ruleCosts call, as app/src/engineBridge.ts did up to b070833.
// The side that runs first swaps every pass, so warm-up and background load favour neither; with no rule
// off both do the same work, so that case is the control. Each pass also checks both sides agree.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { analyze, everyRuleCost, generateDesigns, GEOMETRIC_RULE_IDS, RULE_IDS, ruleCosts } from '../src/index.ts';

const passes = Number(process.argv[process.argv.indexOf('--passes') + 1] || 9);
const demo = JSON.parse(readFileSync(new URL('../../research/demo-plot.geojson', import.meta.url), 'utf8'));
const DEMO = { plot: demo.features[0].geometry.coordinates[0], roads: [{ edgeIndex: 8, rowWidthM: 31 }], zone: 'พ.5', buildingType: 'condo', nearStation: true };

const old = (input) => {
  const enabled = input.enabledRules ?? RULE_IDS;
  return [
    ...ruleCosts(input),
    ...GEOMETRIC_RULE_IDS.filter((id) => !enabled.includes(id)).map((id) => ruleCosts({ ...input, enabledRules: [...enabled, id] }).find((c) => c.ruleId === id)),
  ];
};
const sorted = (costs) => [...costs].sort((a, b) => a.ruleId.localeCompare(b.ruleId));
const time = (f) => {
  const t = performance.now();
  const out = f();
  return [performance.now() - t, out];
};
const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return `median ${s[s.length >> 1].toFixed(1)} ms, range ${s[0].toFixed(1)} to ${s[s.length - 1].toFixed(1)}`;
};

const cases = [[], ['B49'], ['B49', 'M33-4'], ['B49', 'M33-4', 'B55']];
let mismatches = 0;
for (let i = 0; i < 3; i++) for (const f of [() => old(DEMO), () => everyRuleCost(DEMO), () => analyze(DEMO)]) f(); // warm up the JIT on both paths
for (const off of cases) {
  const input = { ...DEMO, enabledRules: RULE_IDS.filter((id) => !off.includes(id)) };
  const t = { old: [], new: [], analyze: [], designs: [] };
  for (let i = 0; i < passes; i++) {
    const oldFirst = i % 2 === 0;
    const first = time(oldFirst ? () => old(input) : () => everyRuleCost(input));
    const second = time(oldFirst ? () => everyRuleCost(input) : () => old(input));
    const [[a, before], [b, after]] = oldFirst ? [first, second] : [second, first];
    if (after.length !== GEOMETRIC_RULE_IDS.length || !isDeepStrictEqual(sorted(before), sorted(after))) mismatches++;
    t.old.push(a);
    t.new.push(b);
    const [c, analysis] = time(() => analyze(input));
    t.analyze.push(c);
    t.designs.push(time(() => generateDesigns(input, analysis))[0]);
  }
  console.log(`${off.length} off (${off.join(', ') || 'none'}):`);
  console.log(`  rule costs  old ${stats(t.old)}`);
  console.log(`  rule costs  new ${stats(t.new)}`);
  console.log(`  analyze         ${stats(t.analyze)}`);
  console.log(`  designs         ${stats(t.designs)}`);
}
console.log(`${passes} passes per case. Old and new disagreed on ${mismatches} of ${cases.length * passes} runs.`);
process.exitCode = mismatches ? 1 : 0;
