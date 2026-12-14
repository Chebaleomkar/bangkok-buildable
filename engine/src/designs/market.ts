// Market inputs for the area statement, from research/assumptions.md. None of these is law. Each is
// an ASSUMPTION with a source and a range, and the caller can override any of them. Where the
// research found no Bangkok figure the default is null and the statement leaves the line empty:
// nothing is invented.
import type { BuildingType } from '../types';

export type YieldKind = 'units' | 'keys' | 'nla-m2';

export const YIELD_KIND: Readonly<Record<BuildingType, YieldKind>> = {
  condo: 'units',
  hotel: 'keys',
  office: 'nla-m2',
  commercial: 'nla-m2',
};

export interface MarketInputs {
  /** Saleable or lettable area as a share of GFA. */
  efficiency: number | null;
  /** Average condo unit or hotel key, m² of saleable area. Unused where the yield is lettable area. */
  unitSizeM2: number | null;
  /** Construction cost, THB per m² of floor area. */
  costLowPerM2: number | null;
  costHighPerM2: number | null;
  /** Floor area of one parking space with its share of aisle and ramp. */
  parkingAreaPerSpaceM2: number | null;
  /** Basement car park, THB per m². */
  basementCostLowPerM2: number | null;
  basementCostHighPerM2: number | null;
}

export interface AssumptionValue {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  /** Always 'ASSUMPTION': shown as an assumption, never as law. */
  kind: 'ASSUMPTION';
  /** Where the value comes from, or that it has no source. */
  source: string;
  /** The range the source gives, or null. */
  range: readonly [number, number] | null;
  note?: string;
}

type Sourced = Omit<AssumptionValue, 'key' | 'label' | 'unit' | 'kind'>;

const A1 = 'research/assumptions.md A1: Vaisiriroj and Ussavadilokrit, KKBS Journal 2021, table 1, 60 Bangkok condo projects (https://so04.tci-thaijo.org/index.php/kkbsjournal/article/download/247752/175680/968808)';
const A2 = 'research/assumptions.md A2: journal table 1 and unit sizes of condos near Asok (suggested mean 35–45 m²)';
const A3 = 'research/assumptions.md A3: same journal, 25.3–27.7 m² per car, aisles included';
const A5 = 'research/assumptions.md A5: One Solution Asia, Construction Cost Data Asia Q1-2024, Bangkok, THB 36.20 per USD (https://onesolutionasia.com/wp-content/uploads/2024/06/Construction-Cost-Data_OSA_Q1-2024_21062024.pdf)';
const A6 = 'research/assumptions.md A6: same cost table, basement car park up to 3 levels';
const NOT_SOURCED = 'Not sourced (research/assumptions.md A4, A7): no Bangkok figure found. A user input.';
const Q1_2024 = 'Q1 2024 prices, not escalated. Excludes land, fees, external works and finance.';

const missing: Sourced = { value: null, range: null, source: NOT_SOURCED };
const PARKING: Pick<Record<keyof MarketInputs, Sourced>, 'parkingAreaPerSpaceM2' | 'basementCostLowPerM2' | 'basementCostHighPerM2'> = {
  parkingAreaPerSpaceM2: { value: 27, range: [25.3, 27.7], source: A3 },
  basementCostLowPerM2: { value: 20000, range: [20000, 25200], source: A6, note: Q1_2024 },
  basementCostHighPerM2: { value: 25200, range: [20000, 25200], source: A6, note: Q1_2024 },
};

export const MARKET_DEFAULTS: Readonly<Record<BuildingType, Readonly<Record<keyof MarketInputs, Sourced>>>> = {
  condo: {
    ...PARKING,
    efficiency: { value: 0.55, range: [0.53, 0.61], source: A1, note: 'The source measures against construction area with parking floors in it. Here it is applied to the GFA above ground.' },
    unitSizeM2: { value: 40, range: [35, 45], source: A2 },
    costLowPerM2: { value: 25000, range: [24650, 39700], source: A5, note: `Residential high rise, average standard. ${Q1_2024}` },
    costHighPerM2: { value: 30000, range: [24650, 39700], source: A5, note: `Residential high rise, average standard. ${Q1_2024}` },
  },
  hotel: {
    ...PARKING,
    efficiency: missing,
    unitSizeM2: missing,
    costLowPerM2: { value: 37000, range: [37000, 65000], source: A5, note: `City hotel, 3 star to business. ${Q1_2024}` },
    costHighPerM2: { value: 60000, range: [37000, 65000], source: A5, note: `City hotel, 3 star to business. ${Q1_2024}` },
  },
  office: {
    ...PARKING,
    efficiency: missing,
    unitSizeM2: missing,
    costLowPerM2: { value: 30000, range: [29500, 39500], source: A5, note: `Office high rise. ${Q1_2024}` },
    costHighPerM2: { value: 40000, range: [29500, 39500], source: A5, note: `Office high rise. ${Q1_2024}` },
  },
  commercial: { ...PARKING, efficiency: missing, unitSizeM2: missing, costLowPerM2: missing, costHighPerM2: missing },
};

const LABELS: Readonly<Record<keyof MarketInputs, { label: string; unit: string }>> = {
  efficiency: { label: 'Efficiency (saleable ÷ GFA)', unit: 'ratio' },
  unitSizeM2: { label: 'Average unit or key size', unit: 'm²' },
  costLowPerM2: { label: 'Construction cost, low', unit: 'THB/m²' },
  costHighPerM2: { label: 'Construction cost, high', unit: 'THB/m²' },
  parkingAreaPerSpaceM2: { label: 'Floor area per parking space, aisles included', unit: 'm²' },
  basementCostLowPerM2: { label: 'Basement car park cost, low', unit: 'THB/m²' },
  basementCostHighPerM2: { label: 'Basement car park cost, high', unit: 'THB/m²' },
};

/** The inputs in force for one building type, each with its label, source and range. A caller's override is marked as such. */
export function resolveMarket(buildingType: BuildingType, overrides: Partial<MarketInputs> = {}): { inputs: MarketInputs; assumptions: AssumptionValue[] } {
  const defaults = MARKET_DEFAULTS[buildingType];
  const inputs = {} as MarketInputs;
  const assumptions = (Object.keys(LABELS) as (keyof MarketInputs)[]).map((key): AssumptionValue => {
    const override = overrides[key];
    const sourced: Sourced = override === undefined || override === null ? defaults[key] : { ...defaults[key], value: override, source: `Set by the user. Default: ${defaults[key].source}` };
    inputs[key] = sourced.value;
    return { key, ...LABELS[key], kind: 'ASSUMPTION', ...sourced };
  });
  return { inputs, assumptions };
}
