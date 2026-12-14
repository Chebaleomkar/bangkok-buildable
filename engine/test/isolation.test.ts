import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const importsOf = (file: string) => [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);

/** Every module the checker loads, directly or through another module. */
function closure(entries: string[]): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [...entries];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    for (const spec of importsOf(file)) {
      if (spec.startsWith('.')) queue.push(`${resolve(dirname(file), spec)}.ts`);
      else packages.add(spec);
    }
  }
  return { files, packages };
}

describe('8. the checker is isolated from the envelope code', () => {
  const checkerDir = join(SRC, 'checker');
  const { files, packages } = closure(readdirSync(checkerDir).map((f) => join(checkerDir, f)));
  const loaded = [...files].map((f) => f.slice(SRC.length + 1).replaceAll('\\', '/')).sort();

  it('loads only the plot parser, the projection, the rule data and the types', () => {
    expect(loaded).toEqual(['checker/check.ts', 'checker/geom.ts', 'checker/index.ts', 'plot.ts', 'project.ts', 'rules.ts', 'types.ts']);
  });

  it('never reaches the envelope, the analysis entry point or the clipping library', () => {
    expect(loaded.filter((f) => f.startsWith('envelope/') || f === 'analyze.ts' || f === 'eligibility.ts')).toEqual([]);
    expect([...packages]).toEqual(['proj4']);
  });

  it('would notice an envelope import (the scan sees the envelope from the analysis entry point)', () => {
    const fromAnalyze = closure([join(SRC, 'analyze.ts')]);
    expect([...fromAnalyze.files].some((f) => f.includes('envelope'))).toBe(true);
    expect(fromAnalyze.packages.has('clipper2-ts')).toBe(true);
  });
});
