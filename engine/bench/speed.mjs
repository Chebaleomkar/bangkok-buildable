// Speed of analyze + generateDesigns over 400 random plots (brief 09 item 4).
// Run: cd eval && npx tsx ../engine/bench/speed.mjs [--json out.json] [--passes 5] [--slow 10] [--only 165,261]
// --only times just those plots, for profiling: node --cpu-prof --import tsx ../engine/bench/speed.mjs --only 165 --passes 50
// Each plot is timed once per pass. The distribution is over each plot's median across passes, so
// one pass that another process interrupted does not set a plot's time. The seed is fixed.
import { writeFileSync } from 'node:fs';
import proj4 from 'proj4';
import { analyze, generateDesigns, ZONES } from '../src/index.ts';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const PLOTS = 400;
const PASSES = Number(arg('passes', 5));
const SLOW = Number(arg('slow', 10));
const ONLY = arg('only', null)?.split(',').map(Number) ?? null;

const UTM_47N = '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs';
const [E0, N0] = proj4('WGS84', UTM_47N, [100.5603, 13.737]);
const toLonLat = ([x, y]) => proj4(UTM_47N, 'WGS84', [E0 + x, N0 + y]);

let seed = 20261214;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const zones = Object.keys(ZONES);
const types = ['condo', 'condo', 'hotel', 'office', 'commercial'];

// Star-shaped plots, 4 to 12 vertices, jagged, 1 to 3 road edges: the generator of the fuzz test.
const inputs = Array.from({ length: PLOTS }, () => {
  const vertices = 4 + Math.floor(random() * 9);
  const scale = 12 + random() * 60;
  const points = Array.from({ length: vertices }, (_, i) => {
    const angle = ((i + random() * 0.6) / vertices) * 2 * Math.PI;
    const radius = scale * (0.45 + random() * 0.55);
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const roadCount = 1 + Math.floor(random() * 3);
  const roads = Array.from({ length: roadCount }, (_, i) => ({ edgeIndex: (i * 2) % vertices, rowWidthM: 4 + Math.floor(random() * 30) }))
    .filter((road, i, all) => all.findIndex((o) => o.edgeIndex === road.edgeIndex) === i);
  return { plot: points.map(toLonLat), roads, zone: zones[Math.floor(random() * zones.length)], buildingType: types[Math.floor(random() * types.length)] };
});

const times = inputs.map(() => []);
const split = inputs.map(() => ({ analyze: [], designs: [] }));
const digest = inputs.map(() => null);
const outcome = { ok: 0, 'no-buildable-area': 0, invalid: 0, threw: 0, designs: 0, maxAreaPass: 0 };
for (let pass = -1; pass < PASSES; pass++) {
  inputs.forEach((input, i) => {
    if (ONLY && !ONLY.includes(i)) return;
    const t0 = performance.now();
    let analysis;
    let designs = [];
    let threw = false;
    let t1 = t0;
    try {
      analysis = analyze(input);
      t1 = performance.now();
      designs = generateDesigns(input, analysis);
    } catch {
      threw = true;
    }
    const t2 = performance.now();
    if (pass < 0) return;
    times[i].push(t2 - t0);
    split[i].analyze.push(t1 - t0);
    split[i].designs.push(t2 - t1);
    if (pass === 0) {
      if (threw) outcome.threw++;
      else outcome[analysis.status]++;
      outcome.designs += designs.length;
      if (designs[3]?.check.summary.pass) outcome.maxAreaPass++;
      // What was computed, so two runs can be shown to have done the same work and got the same answers.
      digest[i] = threw ? 'threw' : [analysis.status, analysis.budgets?.envelopeAreaM2.toFixed(3), analysis.slabs?.length, ...designs.map((d) => `${d.id}:${d.check.summary.gfaM2.toFixed(3)}:${d.check.summary.groundCoverageM2.toFixed(3)}:${d.check.summary.pass}:${d.check.summary.failedRuleIds.join('+')}`)].join('|');
    }
  });
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const perPlot = times.filter((t) => t.length > 0).map(median);
const sorted = [...perPlot].sort((a, b) => a - b);
const q = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
const stats = {
  plots: perPlot.length,
  passes: PASSES,
  outcome,
  ms: { p50: q(0.5), p90: q(0.9), p95: q(0.95), p99: q(0.99), max: sorted[sorted.length - 1], mean: perPlot.reduce((s, t) => s + t, 0) / perPlot.length },
  over150: perPlot.filter((t) => t > 150).length,
  over100: perPlot.filter((t) => t > 100).length,
  histogram: Object.fromEntries([[0, 10], [10, 25], [25, 50], [50, 100], [100, 150], [150, 300], [300, Infinity]].map(([lo, hi]) => [`${lo}-${hi === Infinity ? '' : hi}ms`, perPlot.filter((t) => t >= lo && t < hi).length])),
  slowest: times.map((t, i) => ({ t: t.length > 0 ? median(t) : -1, i })).filter((x) => x.t >= 0).map(({ t, i }) => ({ plot: i, ms: +t.toFixed(1), analyzeMs: +median(split[i].analyze).toFixed(1), designsMs: +median(split[i].designs).toFixed(1), vertices: inputs[i].plot.length, roads: inputs[i].roads.length, type: inputs[i].buildingType, zone: inputs[i].zone, rangeMs: [Math.min(...times[i]), Math.max(...times[i])].map((x) => +x.toFixed(1)) }))
    .sort((a, b) => b.ms - a.ms).slice(0, SLOW),
};
for (const k of Object.keys(stats.ms)) stats.ms[k] = +stats.ms[k].toFixed(1);
console.log(JSON.stringify(stats, null, 1));
const out = arg('json', null);
if (out) writeFileSync(out, JSON.stringify({ ...stats, perPlot: perPlot.map((t) => +t.toFixed(2)), digest }));
