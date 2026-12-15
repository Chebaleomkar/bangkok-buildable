import { describe, expect, it } from 'vitest';
import { analyze, type EngineInput } from '../src';
import { ring, type XY } from './fixtures';
import { limitMs, limitNote, SLOW_TEST_TIMEOUT_MS } from './perfBudget';

describe('9. performance', () => {
  // A concave 12-vertex plot about 120 × 150 m with two road edges. The roads are wide enough
  // that B49 lets the envelope reach the 60-storey limit set here.
  const plot: XY[] = [[0, 0], [70, 0], [120, 5], [125, 60], [118, 110], [100, 150], [70, 145], [66, 100], [50, 98], [45, 148], [5, 140], [-4, 60]];
  const input: EngineInput = {
    plot: ring(plot),
    roads: [{ edgeIndex: 0, rowWidthM: 60 }, { edgeIndex: 1, rowWidthM: 60 }],
    zone: 'ย.10',
    buildingType: 'condo',
    assumptions: { maxStoreys: 60 },
  };

  it('computes a 12-vertex plot with 60 storeys in under 50 ms (median of 9 runs after warm-up)', () => {
    const first = analyze(input);
    expect(first.status).toBe('ok');
    if (first.status !== 'ok') return;
    expect(first.plot.edges).toHaveLength(12);
    expect(first.slabs).toHaveLength(60);
    for (let i = 0; i < 3; i++) analyze(input);
    const times: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t0 = performance.now();
      analyze(input);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    console.log(`analyze, 12 vertices, 60 storeys: median ${times[4]!.toFixed(1)} ms, min ${times[0]!.toFixed(1)} ms, max ${times[8]!.toFixed(1)} ms. ${limitNote(50)}`);
    expect(times[4]!).toBeLessThan(limitMs(50));
  }, SLOW_TEST_TIMEOUT_MS);
});
