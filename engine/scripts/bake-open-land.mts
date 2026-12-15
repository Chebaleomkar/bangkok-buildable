// Bakes the open land for the bundled OSM extract, so the app can skip the half-second computation.
// Run from engine/: node scripts/bake-open-land.mts. Writes research/site/open-land.geojson and its copy
// in app/public/site/. A test fails when the bake is stale.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const { bundledSite, openLandFeatures } = (await runnerImport<typeof import('../test/landSite.ts')>(path('../test/landSite.ts'), { configFile: false })).module;
const { computeOpenLand } = (await runnerImport<typeof import('../src/index.ts')>(path('../src/index.ts'), { configFile: false })).module;

const json = JSON.stringify(openLandFeatures(computeOpenLand(bundledSite())));
for (const out of ['../../research/site/open-land.geojson', '../../app/public/site/open-land.geojson']) writeFileSync(path(out), json);
console.log(`${JSON.parse(json).features.length} open-land rings, ${(json.length / 1024).toFixed(0)} KB`);
