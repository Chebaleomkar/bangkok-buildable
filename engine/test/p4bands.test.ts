import { describe, expect, it } from 'vitest';
import { analyze, check, type BuildingType, type EngineInput, type ZoneId } from '../src';
import { box, RECT_40x60, rectangle, ring } from './fixtures';

// RULES.md P4, re-read from gazette clauses 15 to 17 (research/corrections.md entry 28).
// A 120 × 120 m plot on a 6 m road, not near a station: every condition fails, so the line shows
// which cell the size fell in. One storey of 100 m × (area / 100) m gives the floor area exactly.
const plot = ring(rectangle(0, 0, 120, 120));
const cellOf = (zone: ZoneId, buildingType: BuildingType, areaM2: number, hotelRooms?: number) => {
  const result = check({ plot, roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone, buildingType, hotelRooms, volumes: [{ ...box(10, 10, 110, 10 + areaM2 / 100, 0, 3), floors: 1 }] });
  if (result.status !== 'checked') throw new Error('not checked');
  const line = result.lines.find((l) => l.ruleId === 'P4')!;
  const condition = /condition (\d)$/.exec(line.label)?.[1];
  return condition ? Number(condition) : line.result === 'PASS' ? 'allowed' : line.result === 'FAIL' ? 'not-allowed' : line.result;
};

describe('P4 size bands in the residential zones (2013 plan, clauses 15 to 17)', () => {
  const cases: [ZoneId, BuildingType, number, ReturnType<typeof cellOf>][] = [
    ['ย.10', 'commercial', 4999, 'allowed'], ['ย.10', 'commercial', 5001, 1], ['ย.10', 'commercial', 9999, 1], ['ย.10', 'commercial', 10001, 2],
    ['ย.9', 'commercial', 4999, 'allowed'], ['ย.9', 'commercial', 5001, 1], ['ย.9', 'commercial', 9999, 1], ['ย.9', 'commercial', 10001, 2],
    ['ย.8', 'commercial', 4999, 'allowed'], ['ย.8', 'commercial', 5001, 2], ['ย.8', 'commercial', 9999, 2], ['ย.8', 'commercial', 10001, 3],
    ['ย.10', 'office', 9999, 'allowed'], ['ย.10', 'office', 10001, 1],
    ['ย.9', 'office', 9999, 'allowed'], ['ย.9', 'office', 10001, 2],
    ['ย.8', 'office', 999, 'allowed'], ['ย.8', 'office', 1001, 1],
    ['ย.8', 'office', 1999, 1], ['ย.8', 'office', 2001, 2],
    ['ย.8', 'office', 4999, 2], ['ย.8', 'office', 5001, 3],
    ['ย.8', 'office', 9999, 3], ['ย.8', 'office', 10001, 'not-allowed'],
    // พ.5 is unchanged.
    ['พ.5', 'commercial', 9999, 'allowed'], ['พ.5', 'commercial', 10001, 2],
    ['พ.5', 'office', 9999, 'allowed'], ['พ.5', 'office', 10001, 1],
  ];
  for (const [zone, buildingType, areaM2, expected] of cases) {
    it(`${buildingType} of ${areaM2.toLocaleString('en-US')} m² in ${zone}: ${expected}`, () => {
      expect(cellOf(zone, buildingType, areaM2)).toBe(expected);
    });
  }

  it('a hotel in ย.8 is allowed up to 50 rooms and needs condition 2 above', () => {
    expect(cellOf('ย.8', 'hotel', 2000, 50)).toBe('allowed');
    expect(cellOf('ย.8', 'hotel', 2000, 51)).toBe(2);
    expect(cellOf('ย.8', 'hotel', 2000, 81)).toBe(2);
  });

  it('a hotel in ย.10 and ย.9 keeps the 80-room split', () => {
    for (const zone of ['ย.10', 'ย.9'] as const) {
      expect([cellOf(zone, 'hotel', 2000, 80), cellOf(zone, 'hotel', 2000, 81)], zone).toEqual(['allowed', 1]);
    }
  });

  it('a hotel with no room count takes the largest band', () => {
    expect(cellOf('ย.8', 'hotel', 2000)).toBe(2);
    expect(cellOf('ย.10', 'hotel', 2000)).toBe(1);
  });

  it('analyze reads the same bands, and names the band in its finding', () => {
    const p4 = (input: Partial<EngineInput>) => {
      const r = analyze({ ...RECT_40x60, plot: ring(rectangle(0, 0, 20, 30)), roads: [{ edgeIndex: 0, rowWidthM: 10 }], ...input });
      if (r.status !== 'ok') throw new Error(r.status);
      return r.eligibility.find((l) => l.ruleId === 'P4')!;
    };
    // 20 × 30 m at FAR 8 is at most 4,800 m².
    expect(p4({ zone: 'ย.10', buildingType: 'commercial' })).toMatchObject({ result: 'PASS', unverifiedAllowed: false });
    expect(p4({ zone: 'ย.10', buildingType: 'commercial' }).finding).toContain('The size band (up to 5,000 m²)');
    expect(p4({ zone: 'ย.9', buildingType: 'office' })).toMatchObject({ result: 'PASS', unverifiedAllowed: false });
    // FAR 6 in ย.8 is at most 3,600 m²: the office band over 2,000 and up to 5,000 m², condition 2.
    expect(p4({ zone: 'ย.8', buildingType: 'office' })).toMatchObject({ result: 'FAIL', requirement: 'Condition 2: road right of way at least 16 m, or within 500 m of a mass-transit station' });
    expect(p4({ zone: 'ย.8', buildingType: 'office' }).finding).toContain('The size band (over 2,000 and up to 5,000 m²)');
    expect(p4({ zone: 'ย.8', buildingType: 'hotel', hotelRooms: 60 })).toMatchObject({ result: 'FAIL', requirement: expect.stringContaining('Condition 2') });
    expect(p4({ zone: 'ย.8', buildingType: 'hotel', hotelRooms: 50 })).toMatchObject({ result: 'PASS', finding: 'Allowed' });
  });
});
