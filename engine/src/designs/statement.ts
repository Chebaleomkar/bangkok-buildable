// The area statement of one design. Areas and heights are the checker's measurements, so the
// statement and the checklist can never disagree. Market lines are assumptions (market.ts).
import type { Budgets } from '../analyze';
import type { CheckSummary } from '../checker';
import { RULES } from '../rules';
import type { BuildingType, RuleId, Zone } from '../types';
import { YIELD_KIND, type AssumptionValue, type MarketInputs, type YieldKind } from './market';

export interface ParkingRequirement {
  /** The legal minimum: the larger of the two figures below. */
  requiredSpaces: number;
  /** PK2, by use. Null when it needs a unit or room count the statement does not have. */
  byUseSpaces: number | null;
  /** PK3, for a large building. Null when the building is not large. */
  largeBuildingSpaces: number | null;
  ruleIds: RuleId[];
  basis: string;
}

export interface AreaStatement {
  plotAreaM2: number;
  /** Zone FAR (P1). The base cap: the P6 bonus is not applied. */
  farAllowed: number;
  /** GFA ÷ plot area. */
  farUsed: number;
  /** The most floor area the analysis allows on this plot. */
  maxGfaM2: number;
  /** Ground covered by the building, and that as a share of the plot. */
  footprintM2: number;
  coverage: number;
  openSpaceM2: number;
  openSpaceRequiredM2: number;
  /** P2b: this much of the required open space as permeable planting. Not modelled. */
  permeablePlantingRequiredM2: number;
  floors: number;
  heightM: number;
  /** Every roofed floor above ground. This is the area FAR counts (P3b). */
  gfaM2: number;
  /** Everything built: GFA plus the basement car park. */
  builtUpAreaM2: number;
  efficiency: number | null;
  /** GFA × efficiency. Null when the efficiency has no source and no user value. */
  saleableAreaM2: number | null;
  /** Condo units, hotel keys, or net lettable area for office and commercial. */
  yield: { kind: YieldKind; value: number | null; label: string };
  parking: ParkingRequirement & {
    /** Required spaces × area per space. Assumed to be a basement, outside the GFA. */
    basementAreaM2: number | null;
  };
  /** THB. Above-ground rate × GFA, plus the basement car park. Null where the rate has no source. */
  firstCost: {
    lowTHB: number | null;
    highTHB: number | null;
    aboveGroundLowTHB: number | null;
    aboveGroundHighTHB: number | null;
    basementLowTHB: number | null;
    basementHighTHB: number | null;
  };
  /** Every assumption behind the market lines, with source and range. */
  assumptions: AssumptionValue[];
  /** What the statement leaves out or assumes, for the UI to show. */
  notes: string[];
}

/** PK1 to PK3: car spaces the bylaw requires. A fraction of a car counts as one. */
export function parkingRequired(p: { buildingType: BuildingType; gfaM2: number; heightM: number; unitsOrKeys: number | null; unitSizeM2: number | null }): ParkingRequirement {
  const pk1 = RULES.PK1.params;
  const pk2 = RULES.PK2.params;
  const isLarge = p.gfaM2 > pk1.largeBuildingAboveM2 || (p.heightM >= pk1.largeBuildingFromHeightM && p.gfaM2 > pk1.largeBuildingTallAboveM2);
  const largeBuildingSpaces = isLarge ? Math.ceil(p.gfaM2 / RULES.PK3.params.largeBuildingM2PerCar) : null;

  let byUseSpaces: number | null;
  let byUse: string;
  switch (p.buildingType) {
    case 'condo':
      if (p.unitsOrKeys === null || p.unitSizeM2 === null) {
        byUseSpaces = null;
        byUse = 'PK2 needs a unit count';
      } else if (p.unitSizeM2 >= pk1.condoUnitMinM2) {
        byUseSpaces = Math.ceil(p.unitsOrKeys * pk2.condoCarsPerUnit);
        byUse = `PK2: ${pk2.condoCarsPerUnit} per unit, ${p.unitsOrKeys} units of ${pk1.condoUnitMinM2} m² or more`;
      } else {
        byUseSpaces = 0;
        byUse = `PK1: units under ${pk1.condoUnitMinM2} m² need no parking by use`;
      }
      break;
    case 'hotel': {
      const rooms = p.unitsOrKeys;
      if (rooms === null) {
        byUseSpaces = null;
        byUse = 'PK2 needs a room count';
      } else {
        const upTo100 = (n: number) => pk2.hotelFirstCars + Math.ceil(Math.max(0, n - pk2.hotelFirstRooms) / pk2.hotelRoomsPerCar);
        byUseSpaces = rooms <= pk2.hotelLargeAboveRooms ? upTo100(rooms) : upTo100(pk2.hotelLargeAboveRooms) + Math.ceil((rooms - pk2.hotelLargeAboveRooms) / pk2.hotelLargeRoomsPerCar);
        byUse = `PK2: ${pk2.hotelFirstCars} for the first ${pk2.hotelFirstRooms} rooms, 1 per ${pk2.hotelRoomsPerCar} rooms to ${pk2.hotelLargeAboveRooms}, then 1 per ${pk2.hotelLargeRoomsPerCar}; ${rooms} rooms`;
      }
      break;
    }
    case 'office':
    case 'commercial': {
      const [minM2, perCar] = p.buildingType === 'office' ? [pk1.officeMinM2, pk2.officeM2PerCar] : [pk1.commercialMinM2, pk2.commercialM2PerCar];
      byUseSpaces = p.gfaM2 >= minM2 ? Math.ceil(p.gfaM2 / perCar) : 0;
      byUse = `PK2: 1 per ${perCar} m², taken on the whole GFA`;
      break;
    }
  }
  const large = largeBuildingSpaces === null ? 'not a large building' : `PK3: 1 per ${RULES.PK3.params.largeBuildingM2PerCar} m² of GFA = ${largeBuildingSpaces}`;
  return {
    requiredSpaces: Math.max(byUseSpaces ?? 0, largeBuildingSpaces ?? 0),
    byUseSpaces,
    largeBuildingSpaces,
    ruleIds: ['PK1', 'PK2', 'PK3'],
    basis: `${byUse}${byUseSpaces === null ? '' : ` = ${byUseSpaces}`}; ${large}. The larger applies.`,
  };
}

const YIELD_LABEL: Readonly<Record<YieldKind, string>> = { units: 'Condo units', keys: 'Hotel keys', 'nla-m2': 'Net lettable area, m²' };

export function areaStatement(p: {
  summary: CheckSummary;
  budgets: Budgets;
  zone: Zone;
  buildingType: BuildingType;
  market: MarketInputs;
  assumptions: AssumptionValue[];
  /** A room count the user gave. It stands in for hotel keys when the key size has no value. */
  hotelRooms?: number;
}): AreaStatement {
  const { summary, budgets, market: m } = p;
  const gfaM2 = summary.gfaM2;
  const kind = YIELD_KIND[p.buildingType];
  const saleableAreaM2 = m.efficiency === null ? null : gfaM2 * m.efficiency;
  const counted = saleableAreaM2 === null || m.unitSizeM2 === null || m.unitSizeM2 <= 0 ? null : Math.floor(saleableAreaM2 / m.unitSizeM2);
  const yieldValue = kind === 'nla-m2' ? saleableAreaM2 : kind === 'keys' ? (counted ?? p.hotelRooms ?? null) : counted;

  const parking = parkingRequired({ buildingType: p.buildingType, gfaM2, heightM: summary.heightM, unitsOrKeys: kind === 'nla-m2' ? null : yieldValue, unitSizeM2: m.unitSizeM2 });
  const basementAreaM2 = m.parkingAreaPerSpaceM2 === null ? null : parking.requiredSpaces * m.parkingAreaPerSpaceM2;
  const times = (area: number | null, rate: number | null) => (area === null || rate === null ? null : area * rate);
  const sum = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
  const aboveGroundLowTHB = times(gfaM2, m.costLowPerM2);
  const aboveGroundHighTHB = times(gfaM2, m.costHighPerM2);
  const basementLowTHB = times(basementAreaM2, m.basementCostLowPerM2);
  const basementHighTHB = times(basementAreaM2, m.basementCostHighPerM2);

  return {
    plotAreaM2: budgets.plotAreaM2,
    farAllowed: p.zone.far,
    farUsed: gfaM2 / budgets.plotAreaM2,
    maxGfaM2: budgets.maxGfaM2,
    footprintM2: summary.groundCoverageM2,
    coverage: summary.groundCoverageM2 / budgets.plotAreaM2,
    openSpaceM2: summary.openSpaceM2,
    openSpaceRequiredM2: summary.requiredOpenSpaceM2,
    permeablePlantingRequiredM2: RULES.P2b.params.permeableShare * summary.requiredOpenSpaceM2,
    floors: summary.floors,
    heightM: summary.heightM,
    gfaM2,
    builtUpAreaM2: gfaM2 + (basementAreaM2 ?? 0),
    efficiency: m.efficiency,
    saleableAreaM2,
    yield: { kind, value: yieldValue, label: YIELD_LABEL[kind] },
    parking: { ...parking, basementAreaM2 },
    firstCost: { lowTHB: sum(aboveGroundLowTHB, basementLowTHB), highTHB: sum(aboveGroundHighTHB, basementHighTHB), aboveGroundLowTHB, aboveGroundHighTHB, basementLowTHB, basementHighTHB },
    assumptions: p.assumptions,
    notes: [
      budgets.floorAreaBasisNote,
      budgets.farBonusNote,
      'ASSUMPTION: all required parking is in a basement, outside the GFA shown. Parking floors above ground would count toward FAR (P3b).',
      'Parking is the legal minimum (PK1 to PK3), not a market ratio.',
      `P2b: ${RULES.P2b.params.permeableShare * 100}% of the required open space must be permeable planted ground. Not modelled.`,
    ],
  };
}
