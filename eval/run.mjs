import proj4 from 'proj4';
import { analyze, check } from '../engine/src/index.ts';
import { CASES, ORIGIN_UTM47N } from './expected.mjs';

const ALL_RULES = ['P1', 'P2', 'P3', 'P4', 'B49', 'M55-44', 'M55-45/46', 'B50', 'M55-41', 'B51', 'M55-50', 'M55-48',
  'M55-33', 'B52(1)/(2)', 'B52(6) + B53', 'B54', 'B55', 'M33-1', 'M33-2', 'M33-3', 'M33-4', 'M33-5', 'M33-6', 'M33-7'];
const UTM47N = '+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs';
const toLonLat = (ring) => ring.map(([x, y]) => proj4(UTM47N, 'WGS84', [ORIGIN_UTM47N[0] + x, ORIGIN_UTM47N[1] + y]));

function run(c) {
  const { ring, volumes, ...rest } = c.input;
  if (c.api === 'check') {
    return check({ ...rest, plot: toLonLat(ring), volumes: volumes.map(({ ring: vr, ...v }) => ({ ...v, polygon: toLonLat(vr) })) });
  }
  const input = { ...rest, plot: toLonLat(ring) };
  if (c.disable) input.enabledRules = ALL_RULES.filter((id) => !c.disable.includes(id));
  return analyze(input);
}

const rows = [];
for (const c of CASES) {
  let result, crash = null;
  try { result = run(c); } catch (e) { crash = e; }
  for (const k of c.checks) {
    let actual;
    try { actual = crash ? `CRASH ${crash.message}` : k.get(result); } catch (e) { actual = `ERROR ${e.message}`; }
    let pass, abs = '', rel = '';
    if (k.kind === 'number' && typeof actual === 'number') {
      const d = Math.abs(actual - k.expected);
      abs = d.toFixed(4);
      rel = k.expected === 0 ? '' : (d / Math.abs(k.expected) * 100).toFixed(3) + '%';
      pass = d <= k.tol + 1e-9;
      actual = Math.round(actual * 1e4) / 1e4;
    } else {
      pass = actual === k.expected;
    }
    rows.push({ case: String(c.id), check: k.name, expected: String(k.expected), actual: String(actual), abs, rel, verdict: pass ? 'PASS' : 'FAIL' });
  }
}

const cols = ['case', 'check', 'expected', 'actual', 'abs', 'rel', 'verdict'];
const md = process.argv.includes('--md');
if (md) {
  console.log(`| ${cols.join(' | ')} |\n|${cols.map(() => '---').join('|')}|`);
  for (const r of rows) console.log(`| ${cols.map((c) => r[c]).join(' | ')} |`);
} else {
  const w = cols.map((c) => Math.min(48, Math.max(c.length, ...rows.map((r) => r[c].length))));
  const line = (r) => cols.map((c, i) => r[c].slice(0, w[i]).padEnd(w[i])).join('  ');
  console.log(line(Object.fromEntries(cols.map((c) => [c, c]))));
  for (const r of rows) console.log(line(r));
}
const passed = rows.filter((r) => r.verdict === 'PASS').length;
console.log(`\n${passed}/${rows.length} checks pass (${(passed / rows.length * 100).toFixed(1)}%)`);
process.exitCode = passed === rows.length ? 0 : 1;
