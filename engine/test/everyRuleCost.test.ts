import { describe, expect, it } from 'vitest';
import { analyze, everyRuleCost, GEOMETRIC_RULE_IDS, ruleCosts, RULE_IDS, type EngineInput, type RuleId } from '../src';
import { RECT_40x60, rectangle, ring } from './fixtures';

// The app used to price a switched-off rule by running ruleCosts again with that rule switched on.
const reference = (input: EngineInput) => {
  const enabled = [...(input.enabledRules ?? RULE_IDS)];
  const switchedOff = GEOMETRIC_RULE_IDS.filter((id) => !enabled.includes(id));
  return [
    ...ruleCosts(input),
    ...switchedOff.map((id) => ruleCosts({ ...input, enabledRules: [...enabled, id] }).find((c) => c.ruleId === id)!),
  ];
};
const byRule = (costs: { ruleId: RuleId }[]) => [...costs].sort((a, b) => a.ruleId.localeCompare(b.ruleId));
const without = (...ids: RuleId[]) => RULE_IDS.filter((id) => !ids.includes(id));

const NARROW_ROAD: EngineInput = {
  plot: ring(rectangle(0, 0, 18, 45)),
  roads: [{ edgeIndex: 0, rowWidthM: 6 }],
  zone: 'ย.5',
  buildingType: 'condo',
};
// A valid input, so an empty cost list cannot pass by accident.
if (analyze(NARROW_ROAD).status === 'invalid') throw new Error('NARROW_ROAD is not a valid plot');

const switchedOff: RuleId[][] = [
  ...GEOMETRIC_RULE_IDS.map((id) => [id]),
  ['B49', 'M33-4'],
  ['B50', 'B51', 'M55-50'],
  [...GEOMETRIC_RULE_IDS],
  ['P1', 'M33-5', 'B49'],
];

describe('everyRuleCost', () => {
  it('matches ruleCosts when every rule is on', () => {
    expect(everyRuleCost(RECT_40x60)).toEqual(ruleCosts(RECT_40x60));
  });

  for (const [name, input] of [['40 x 60 rectangle', RECT_40x60], ['narrow plot on a 6 m road', NARROW_ROAD]] as const) {
    for (const off of switchedOff) {
      it(`${name}, ${off.join(' + ')} off: same figures as pricing each switched-off rule separately`, () => {
        const switched = { ...input, enabledRules: without(...off) };
        const costs = everyRuleCost(switched);
        expect(costs.map((c) => c.ruleId).sort()).toEqual([...GEOMETRIC_RULE_IDS].sort());
        expect(byRule(costs)).toEqual(byRule(reference(switched)));
      });
    }
  }
});
