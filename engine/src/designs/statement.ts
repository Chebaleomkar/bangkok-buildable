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
  /** The floor area ratio the enabled rules allow: the zone FAR (P1), base cap with no P6 bonus. Null when P1 and M33-5 are both switched off: no cap. */
  farAllowed: number | null;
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
  /** Everything built: GFA plus the car park, which is assumed to be a basement (unsourced). */
  builtUpAreaM2: number;
  efficiency: number | null;
  /** GFA × efficiency. Null when the efficiency has no source and no user value. */
  saleableAreaM2: number | null;
  /** Condo units, hotel keys, or net lettable area for office and commercial. */
  yield: { kind: YieldKind; value: number | null; label: string };
  parking: ParkingRequirement & {
    /** Required spaces × area per space. Assumed to be a basement and shown apart from the GFA. No source says a basement car park is outside FAR. */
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
      // The bylaw tests each unit against 60 m². The statement has one unit size, which stands in for every unit.
      const oneSize = `The test is per unit, and every unit is taken at the one size given (${p.unitSizeM2 ?? '?'} m²)`;
      if (p.unitsOrKeys === null || p.unitSizeM2 === null) {
        byUseSpaces = null;
        byUse = 'By use: needs a unit count';
      } else if (p.unitSizeM2 >= pk1.condoUnitMinM2) {
        byUseSpaces = Math.ceil(p.unitsOrKeys * pk2.condoCarsPerUnit);
        byUse = `By use: ${pk2.condoCarsPerUnit} per unit of ${pk1.condoUnitMinM2} m² or more. ${oneSize}, so all ${p.unitsOrKeys} units count`;
      } else {
        byUseSpaces = 0;
        byUse = `By use: units under ${pk1.condoUnitMinM2} m² need no parking. ${oneSize}, so no unit counts`;
      }
      break;
    case 'hotel': {
      const rooms = p.unitsOrKeys;
      if (rooms === null) {
        byUseSpaces = null;
        byUse = 'By use: needs a room count';
      } else {
        const upTo100 = (n: number) => pk2.hotelFirstCars + Math.ceil(Math.max(0, n - pk2.hotelFirstRooms) / pk2.hotelRoomsPerCar);
        byUseSpaces = rooms <= pk2.hotelLargeAboveRooms ? upTo100(rooms) : upTo100(pk2.hotelLargeAboveRooms) + Math.ceil((rooms - pk2.hotelLargeAboveRooms) / pk2.hotelLargeRoomsPerCar);
        byUse = `By use: ${pk2.hotelFirstCars} for the first ${pk2.hotelFirstRooms} rooms, 1 per ${pk2.hotelRoomsPerCar} rooms to ${pk2.hotelLargeAboveRooms}, then 1 per ${pk2.hotelLargeRoomsPerCar}; ${rooms} rooms`;
      }
      break;
    }
    case 'office':
    case 'commercial': {
      const [minM2, perCar] = p.buildingType === 'office' ? [pk1.officeMinM2, pk2.officeM2PerCar] : [pk1.commercialMinM2, pk2.commercialM2PerCar];
      byUseSpaces = p.gfaM2 >= minM2 ? Math.ceil(p.gfaM2 / perCar) : 0;
      byUse = p.buildingType === 'office'
        ? `By use: 1 per ${perCar} m² of floor area`
        : `By use: 1 per ${perCar} m² of floor area, assuming a commercial building. A department store would need 1 per ${pk2.departmentStoreM2PerCar} m²`;
      break;
    }
  }
  const large = largeBuildingSpaces === null ? 'not a large building' : `large building: 1 per ${RULES.PK3.params.largeBuildingM2PerCar} m² of floor area = ${largeBuildingSpaces}`;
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
    farAllowed: budgets.farAllowed,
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
      'Assumption, unsourced: all required parking is in a basement, and that basement is left out of the floor area shown. No source says a basement car park is outside FAR. If it counts, or if the parking goes above ground, the floor area limit is reached sooner.',
      'Parking is the legal minimum, not a market ratio.',
      `${RULES.P2b.params.permeableShare * 100}% of the required open space must be permeable planted ground. Not modelled.`,
    ],
  };
}
