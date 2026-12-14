// Brief 09: the two rulings of 14 Dec, measured through the checker and the envelope.
import { describe, expect, it } from 'vitest';
import { analyze, check, type CheckInput } from '../src';
import { box, RECT_40x60, slabVolumes } from './fixtures';

const checked = (r: ReturnType<typeof check>) => {
  if (r.status !== 'checked') throw new Error('not checked');
  return r;
};
const line = (input: CheckInput, id: string) => checked(check(input)).lines.find((l) => l.ruleId === id)!;

describe('ruling 2: M55-50, B54 and B55 read the height of the whole building', () => {
  // 40 × 60 m plot, 12 m road on y = 0. A 2-storey podium (top 7.7 m) 2.5 m from the side edge
  // x = 0 and 1.5 m from the road. On its own it is a building under 9 m: sides 2 m, B55 1 m.
  const podium = box(2.5, 1.5, 20, 30, 0, 7.7);
  // A tower on the podium, 10 m from the side, from 7.7 m to 20.5 m (storeys 3 to 6). One building
  // of 20.5 m and 6 floors: sides 3 m (M55-50, B54), B55 2 m, on every part of it.
  const tower = box(10, 10, 20, 30, 7.7, 20.5);

  it('the podium alone is held to the bands of a low building', () => {
    const input = { ...RECT_40x60, volumes: [podium] };
    expect(line(input, 'M55-50')).toMatchObject({ result: 'PASS', required: 2 });
    expect(line(input, 'B54')).toMatchObject({ result: 'PASS', required: 2 });
    expect(line(input, 'B55')).toMatchObject({ result: 'PASS', required: 1 });
  });

  it('under a tower the same podium is held to the bands of the whole building', () => {
    const input = { ...RECT_40x60, volumes: [podium, tower] };
    const m5550 = line(input, 'M55-50');
    expect(m5550).toMatchObject({ result: 'FAIL', required: 3 });
    expect(m5550.measured).toBeCloseTo(2.5, 3);
    expect(m5550.where?.volumeIndex).toEqual([0]);
    expect(line(input, 'B54')).toMatchObject({ result: 'FAIL', required: 3 });
    const b55 = line(input, 'B55');
    expect(b55).toMatchObject({ result: 'FAIL', required: 2 });
    expect(b55.measured).toBeCloseTo(1.5, 3);
  });

  it('a separate low building beside a tall one keeps its own bands', () => {
    const apart = box(30, 40, 38, 55, 0, 7.7);
    const tall = box(8, 8, 20, 30, 0, 20.5);
    const result = checked(check({ ...RECT_40x60, volumes: [tall, apart] }));
    expect(result.summary.buildingCount).toBe(2);
    expect(result.lines.find((l) => l.ruleId === 'M55-50')).toMatchObject({ result: 'PASS', required: 2 });
    expect(result.lines.find((l) => l.ruleId === 'M55-50')!.measured).toBeCloseTo(2, 3);
  });

  it('B54 counts the floors of the whole building: 3 floors under 9 m still need 3 m', () => {
    const input = { ...RECT_40x60, volumes: [{ ...box(2.5, 10, 20, 30, 0, 8.8), floors: 3 }] };
    expect(line(input, 'M55-50')).toMatchObject({ result: 'PASS', required: 2 });
    expect(line(input, 'B54')).toMatchObject({ result: 'FAIL', required: 3 });
  });

  it('the envelope of each height band passes the checker as one building, at every height it can be built to', () => {
    for (const rowWidthM of [6, 12, 30]) {
      const input = { ...RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM }] };
      const r = analyze({ ...input, assumptions: { sizeRegime: 'standard' } });
      if (r.status !== 'ok') throw new Error(r.status);
      for (let storeys = r.slabs.length; storeys >= 1; storeys--) {
        // Over the cap the checker measures an extra-large building, which is another class.
        if (!r.floorTable[storeys - 1]!.withinGfaCap) continue;
        const failed = checked(check({ ...input, volumes: slabVolumes(r.slabs.slice(0, storeys)) })).lines.filter((l) => ['PLOT', 'B49', 'B50', 'M55-41', 'M55-50', 'B54', 'B55', 'M33-4'].includes(l.ruleId) && !l.pass);
        expect(failed.map((l) => `${l.ruleId} at ${storeys} storeys, road ${rowWidthM} m`)).toEqual([]);
      }
    }
  });
});
