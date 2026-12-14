// Eligibility as the envelope side reports it: may this type be built here, and does the plot
// have the road access a high-rise or extra-large building needs.
import type { Plot } from './plot';
import { P4_TABLE, RULES, ZONES, type P4Band } from './rules';
import type { BuildingType, RuleId, ZoneId } from './types';

export interface EligibilityLine {
  ruleId: RuleId;
  /**
   * What to show. 'NOT_CHECKED' is a part of a rule the engine does not compute: it is neither a
   * pass nor a fail. 'UNVERIFIED' is a use treated as allowed with no sourced table row.
   */
  result: 'PASS' | 'FAIL' | 'UNVERIFIED' | 'NOT_CHECKED';
  /** False only for 'FAIL'. It means "does not fail", so read `result` before showing a pass. */
  pass: boolean;
  /** True when there is no sourced row for this zone and type: the use is treated as allowed, and that is not verified. */
  unverifiedAllowed: boolean;
  requirement: string;
  finding: string;
  /** True exactly when result is 'NOT_CHECKED'. */
  notChecked?: boolean;
}

export interface EligibilityInput {
  plot: Plot;
  zone: ZoneId;
  buildingType: BuildingType;
  gfaM2: number;
  highRiseOrExtraLarge: boolean;
  /** The road access rules out a high-rise or extra-large building, and the building shown is kept under both. */
  lowRiseOnly?: boolean;
  nearStation: boolean;
  hotelRooms: number | undefined;
}

/** Consecutive road edges on the same road count as one frontage while the boundary bends less than this. */
const FRONTAGE_MAX_BEND_DEG = 15;

/** Longest continuous frontage on roads at least `minRowM` wide. */
export function longestFrontage(plot: Plot, minRowM: number): number {
  const n = plot.edges.length;
  const qualifies = plot.edges.map((e) => e.rowWidthM !== null && e.rowWidthM >= minRowM);
  const continues = plot.edges.map((e, i) => {
    const next = plot.edges[(i + 1) % n]!;
    if (!qualifies[i] || !qualifies[(i + 1) % n] || e.rowWidthM !== next.rowWidthM) return false;
    const cos = ((e.b[0] - e.a[0]) * (next.b[0] - next.a[0]) + (e.b[1] - e.a[1]) * (next.b[1] - next.a[1])) / (e.lengthM * next.lengthM);
    return cos >= Math.cos((FRONTAGE_MAX_BEND_DEG * Math.PI) / 180);
  });
  let best = 0;
  for (let start = 0; start < n; start++) {
    if (!qualifies[start]) continue;
    let run = 0;
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      run += plot.edges[i]!.lengthM;
      if (!continues[i]) break;
    }
    best = Math.max(best, run);
  }
  return best;
}

export function p4Band(buildingType: BuildingType, gfaM2: number, hotelRooms: number | undefined): P4Band {
  const p = RULES.P4.params;
  switch (buildingType) {
    case 'condo':
      return 'condo';
    case 'hotel':
      // Without a room count the stricter band applies.
      return hotelRooms !== undefined && hotelRooms <= p.hotelRoomBand ? 'hotel-small' : 'hotel-large';
    case 'commercial':
      return gfaM2 <= p.sizeBandM2 ? 'commercial-small' : 'commercial-large';
    case 'office':
      return gfaM2 > p.sizeBandM2 ? 'office-large' : 'office-small';
  }
}

export function evaluateEligibility(input: EligibilityInput): EligibilityLine[] {
  const { plot, zone, buildingType, gfaM2 } = input;
  const lines: EligibilityLine[] = [];
  const add = (line: Omit<EligibilityLine, 'result'>, notChecked = false) => lines.push({ ...line, ...(notChecked ? { notChecked } : {}), result: notChecked ? 'NOT_CHECKED' : !line.pass ? 'FAIL' : line.unverifiedAllowed ? 'UNVERIFIED' : 'PASS' });
  const widestRow = Math.max(0, ...plot.edges.map((e) => e.rowWidthM ?? 0));

  const p4 = RULES.P4.params;
  const band = p4Band(buildingType, gfaM2, input.hotelRooms);
  const cell = P4_TABLE[zone]?.[band];
  const zoneLabel = ZONES[zone].label;
  // The law sizes office and commercial by operating area. The engine has the floor area above ground only.
  const sizeBasis = buildingType === 'office' || buildingType === 'commercial'
    ? `. The size band (${gfaM2 > p4.sizeBandM2 ? 'over' : 'up to'} ${p4.sizeBandM2.toLocaleString('en-US')} m²) is taken on the floor area above ground. The law says operating area, which also counts space used below ground and outdoors`
    : '';
  if (cell === undefined) {
    add({ ruleId: 'P4', pass: true, unverifiedAllowed: true, requirement: `Use table for ${zoneLabel}`, finding: `UNVERIFIED: no sourced use-table row for ${buildingType} of this size in ${zoneLabel} yet. Treated as allowed${sizeBasis}` });
  } else if (cell === 'allowed') {
    add({ ruleId: 'P4', pass: true, unverifiedAllowed: false, requirement: `Allowed in ${zoneLabel} with no condition`, finding: `Allowed${sizeBasis}` });
  } else if (cell === 'not-allowed') {
    add({ ruleId: 'P4', pass: false, unverifiedAllowed: false, requirement: `Not allowed in ${zoneLabel}`, finding: 'Not allowed' });
  } else {
    const needRow = cell === 1 ? p4.cond1RowM : cell === 2 ? p4.cond2RowM : p4.cond3RowM;
    const pass = widestRow >= needRow || input.nearStation;
    add({
      ruleId: 'P4',
      pass,
      unverifiedAllowed: false,
      requirement: `Condition ${cell}: road right of way at least ${needRow} m, or within ${p4.stationRadiusM} m of a mass-transit station`,
      finding: `Widest road ${widestRow} m; ${input.nearStation ? 'within' : 'not within'} ${p4.stationRadiusM} m of a station${sizeBasis}`,
    });
    // P7 spells the road condition out. The station alternative replaces all of it.
    if (!input.nearStation) {
      const p7 = RULES.P7.params;
      const needFrontage = cell === 1 ? p7.cond1FrontageM : cell === 2 ? p7.cond2FrontageM : p7.cond3FrontageM;
      const within = cell === 1 ? p7.cond1WithinM : cell === 2 ? p7.cond2WithinM : p7.cond3WithinM;
      const frontage = longestFrontage(plot, needRow);
      add({ ruleId: 'P7', pass: frontage >= needFrontage, unverifiedAllowed: false, requirement: `A plot side ≥ ${needFrontage} m long on a road with right of way ≥ ${needRow} m`, finding: `${frontage.toFixed(1)} m of frontage on such a road` });
      add({ ruleId: 'P7', pass: true, unverifiedAllowed: false, requirement: 'The road runs on to join other public roads of the widths the clause sets', finding: 'Connecting roads: not checked' }, true);
      add({ ruleId: 'P7', pass: true, unverifiedAllowed: false, requirement: `The plot lies within ${within} m of the edge of that road`, finding: `Plot within ${within} m of road: not checked` }, true);
    }
  }

  const m = RULES['M33-2'].params;
  const found = (frontage: number, needRow: number) => (frontage > 0 ? `${frontage.toFixed(1)} m of plot side on a road with right of way of at least ${needRow} m` : `No road here has a right of way of at least ${needRow} m (widest ${widestRow} m)`);
  if (input.lowRiseOnly) {
    // The building shown is under both thresholds, so the rule does not bind it. The line says why nothing larger is shown.
    add({
      ruleId: 'M33-2',
      pass: false,
      unverifiedAllowed: false,
      requirement: `A high-rise or extra-large building needs a plot side at least ${m.minFrontageM} m long on a road with right of way of at least ${m.minRoadM} m`,
      finding: `${found(longestFrontage(plot, m.minRoadM), m.minRoadM)}. The building shown is kept under ${RULES['M33-1'].params.highRiseFromM} m and ${RULES['M33-1'].params.extraLargeFromM2.toLocaleString('en-US')} m², where this rule does not apply`,
    });
  } else if (input.highRiseOrExtraLarge) {
    const needRow = gfaM2 > m.largeProjectAboveM2 ? m.largeProjectRoadM : m.minRoadM;
    const frontage = longestFrontage(plot, needRow);
    add({
      ruleId: 'M33-2',
      pass: frontage >= m.minFrontageM,
      unverifiedAllowed: false,
      requirement: `A plot side at least ${m.minFrontageM} m long on a road with right of way of at least ${needRow} m`,
      finding: found(frontage, needRow),
    });
    // The rest of the clause, and the fire road, need a road network and a site layout the engine does not have.
    add({ ruleId: 'M33-2', pass: true, unverifiedAllowed: false, requirement: `That road runs on at ${needRow} m or more until it joins another public road at least ${needRow} m wide`, finding: 'Connecting road: not checked' }, true);
    add({ ruleId: 'M33-2', pass: true, unverifiedAllowed: false, requirement: `A strip at least ${m.vacantStripM} m wide stays vacant from the road to the building`, finding: `${m.vacantStripM} m vacant strip: not checked` }, true);
    add({ ruleId: 'M33-3', pass: true, unverifiedAllowed: false, requirement: `An uncovered road with a carriageway at least ${RULES['M33-3'].params.roadWidthM} m wide all round the building, for fire engines`, finding: `${RULES['M33-3'].params.roadWidthM} m fire road round the building: not checked. The ${RULES['M33-4'].params.distanceM} m kept from the plot boundary leaves room for it` }, true);
  }
  return lines;
}
