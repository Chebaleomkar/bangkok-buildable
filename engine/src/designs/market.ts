// Market inputs for the area statement. None of these is a regulation value and none has a source
// yet: research/assumptions.md was not on main when this was written. Every value is a placeholder
// the UI must show as "assumption, source pending", and every one can be overridden by the caller.
import type { BuildingType } from '../types';

export const PENDING_SOURCE = 'PENDING research';

export type YieldKind = 'units' | 'keys' | 'nla-m2';

export interface MarketInputs {
  /** Saleable or lettable area as a share of GFA. */
  efficiency: number;
  /** Average condo unit or hotel key, in m² of saleable area. Not used where the yield is lettable area. */
  unitSizeM2: number;
  costLowPerM2: number;
  costHighPerM2: number;
  /** Parking spaces per condo unit or hotel key, or per 100 m² of GFA for office and commercial. A planning ratio, not the legal minimum. */
  parkingRatio: number;
  /** Area of one parking space with its share of aisle and ramp. */
  parkingAreaPerSpaceM2: number;
  /** Share of the open space that can hold surface parking. The rest of the parking goes in a basement. */
  surfaceParkingShare: number;
  basementCostLowPerM2: number;
  basementCostHighPerM2: number;
}

export const YIELD_KIND: Readonly<Record<BuildingType, YieldKind>> = {
  condo: 'units',
  hotel: 'keys',
  office: 'nla-m2',
  commercial: 'nla-m2',
};

const SHARED = { parkingAreaPerSpaceM2: 30, surfaceParkingShare: 0.5, basementCostLowPerM2: 18000, basementCostHighPerM2: 25000 };

/** PLACEHOLDERS, source pending. Costs are THB per m². */
export const DEFAULT_MARKET: Readonly<Record<BuildingType, MarketInputs>> = {
  condo: { ...SHARED, efficiency: 0.7, unitSizeM2: 35, costLowPerM2: 30000, costHighPerM2: 45000, parkingRatio: 0.5 },
  hotel: { ...SHARED, efficiency: 0.65, unitSizeM2: 35, costLowPerM2: 40000, costHighPerM2: 60000, parkingRatio: 0.2 },
  office: { ...SHARED, efficiency: 0.8, unitSizeM2: 0, costLowPerM2: 28000, costHighPerM2: 40000, parkingRatio: 1 },
  commercial: { ...SHARED, efficiency: 0.75, unitSizeM2: 0, costLowPerM2: 25000, costHighPerM2: 38000, parkingRatio: 1.5 },
};

export const MARKET_LABELS: Readonly<Record<keyof MarketInputs, { label: string; unit: string }>> = {
  efficiency: { label: 'Efficiency (saleable ÷ GFA)', unit: 'ratio' },
  unitSizeM2: { label: 'Average unit or key size', unit: 'm²' },
  costLowPerM2: { label: 'Construction cost, low', unit: 'THB/m²' },
  costHighPerM2: { label: 'Construction cost, high', unit: 'THB/m²' },
  parkingRatio: { label: 'Parking ratio (per unit or key; per 100 m² GFA for office and commercial)', unit: 'spaces' },
  parkingAreaPerSpaceM2: { label: 'Area per parking space, aisles included', unit: 'm²' },
  surfaceParkingShare: { label: 'Share of open space usable for surface parking', unit: 'ratio' },
  basementCostLowPerM2: { label: 'Basement construction cost, low', unit: 'THB/m²' },
  basementCostHighPerM2: { label: 'Basement construction cost, high', unit: 'THB/m²' },
};
