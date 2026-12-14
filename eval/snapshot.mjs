import { writeFileSync } from 'node:fs';
import { CASES } from './expected.mjs';
const out = CASES.map((c) => ({ id: c.id, title: c.title, checks: c.checks.map(({ name, kind, expected, tol, why }) => ({ name, kind, expected, tol, why })) }));
writeFileSync(new URL('./expected.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
for (const c of out) for (const k of c.checks) console.log(`${c.id}\t${k.name}\t${k.expected}`);
