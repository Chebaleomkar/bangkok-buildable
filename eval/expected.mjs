// Expected values for the accuracy eval, derived by hand from RULES.md and PLAN.md §5.
// This file never imports the engine. It was committed before the engine was run.
//
// Frame. Plots are written in local metres, x east and y north, from an origin at
// UTM 47N (EPSG:32647) E 665000, N 1518000 in Bangkok. The runner inverse-projects them
// to lon/lat. PLAN §5 fixes UTM 47N as the engine's metric frame, so these are grid metres.
//
// Rings are counter-clockwise. Edge i runs from vertex i to vertex i+1 (RoadEdge.edgeIndex).
//
// Law numbers used, each from RULES.md:
//   P1 FAR and P2 OSR: พ.5 FAR 10, OSR 3 %; ย.10 FAR 8, OSR 4 % (section 1 table).
//   M33-5 FAR <= 10. M33-1 extra-large >= 10,000 m2, high-rise >= 23 m.
//   B50: road < 10 m -> 6 m from the centre line; 10-20 m -> 1/10 of width from the boundary;
//        > 20 m -> 2 m from the boundary. Exempt: residential <= 3 floors or <= 10 m, and <= 1,000 m2.
//   B49: height <= 2 x (distance to the far side of the road) = 2 x (d_to_plot_road_edge + W).
//   M55-50 / B54: 2 m up to 9 m, 3 m for 9-23 m (or 3 floors). M33-4: 6 m from every boundary
//        and the road for high-rise or extra-large (C3: 6 m on the road side too).
//   B52(1)/(2) and M33-6: 30 % of land (residential). M55-33: 30 % of the largest floor.
//   C1: required open space = max of the three. C5: B49 takes the minimum over road edges.
//
// Modelling choices (not law), pinned so expectations do not depend on engine defaults:
//   Floor heights 4.5 m ground, 3.2 m typical (PLAN §5). Storey k top z_k = 4.5 + 3.2 (k - 1).
//   A storey is usable when a 3 m circle fits and it has >= 30 m2; the first unusable storey
//   ends the envelope. For a rectangle a 3 m circle fits iff both sides are >= 3 m.
//   Setbacks and the B49 plane are judged at the storey top z_k (PLAN §5 "A_k").
//   Per-edge distances follow PLAN §5's height classes (<= 9, 9-23, >= 23 m), except when the
//   project is extra-large, where M33-4's 6 m applies to every storey.
//   sizeRegime is pinned: 'extra-large' where FAR x plot >= 10,000 m2 (cases 1-5), since a
//   maximum-floor-area project there is extra-large under M33-1; 'standard' in case 6.
//   Envelope height = top of the last usable storey.
//   P2 multiplies the GFA cap. In cases 1-5 the envelope exceeds the cap, so the cap and the
//   achievable GFA are the same number and the choice does not matter.
//   Road ROW input is taken as the road width (RULES B49/B50 open point).

export const ORIGIN_UTM47N = [665000, 1518000];

export const ASSUME_XL = {
  groundFloorHeightM: 4.5, typicalFloorHeightM: 3.2, minUsableAreaM2: 30, minUsableWidthM: 3,
  maxStoreys: 100, sizeRegime: 'extra-large',
};
export const ASSUME_STD = { ...ASSUME_XL, sizeRegime: 'standard' };

const AREA_TOL = 0.5;
const DIST_TOL = 0.05;
const zTop = (k) => 4.5 + 3.2 * (k - 1);
const r2 = (v) => Math.round(v * 1e4) / 1e4;

// Axis-aligned rectangle [0,W]x[0,D], road A on edge 0 (y = 0, width WA), optional road B on
// edge 3 (x = 0, width WB). setback(k) gives {road, side} distances for storey k.
// Footprint_k = x in [max(dB, z/2 - WB), W - dSide], y in [max(dA, z/2 - WA), D - dSide].
function rectEnvelope({ W, D, WA, WB = null, setback }) {
  const storeys = [];
  for (let k = 1; k <= 100; k++) {
    const z = zTop(k);
    const s = setback(k, z);
    const y0 = Math.max(s.road, z / 2 - WA);
    const x0 = WB === null ? s.side : Math.max(s.road, z / 2 - WB);
    const w = W - s.side - x0;
    const d = D - s.side - y0;
    if (w < 3 || d < 3 || w * d < 30) break;
    storeys.push({ k, z, w, d, area: w * d, b49Cut: y0 > s.road || (WB !== null && x0 > s.road) });
  }
  return storeys;
}

function cumulativeReach(storeys, cap) {
  let sum = 0;
  for (const s of storeys) { sum += s.area; if (sum >= cap - 1e-9) return s.k; }
  return null;
}

const XL6 = () => ({ road: 6, side: 6 }); // M33-4 6 m on every edge, every storey (extra-large).

// Case 1: 40 x 60, road on the 40 m edge (edge 0), ROW 12, พ.5, condo.
// Chose the short edge as the road so the B49 plane runs over the 60 m depth.
const c1 = rectEnvelope({ W: 40, D: 60, WA: 12, setback: XL6 });
// Case 2: same, ROW 30.
const c2 = rectEnvelope({ W: 40, D: 60, WA: 30, setback: XL6 });
// Case 4: corner. Road A edge 0 (40 m) ROW 12, road B edge 3 (60 m, x = 0) ROW 24.
// Both ROWs are outside 3-8 m, so B51 does not apply.
const c4 = rectEnvelope({ W: 40, D: 60, WA: 12, WB: 24, setback: XL6 });

// Case 6: 12 x 50, road on edge 0 (12 m), ROW 6, พ.5, condo, standard regime
// (FAR 10 x 600 = 6,000 < 10,000).
// Road edge: B50 road < 10 m -> 6 m from the centre line = 6 - 6/2 = 3 m from the plot line.
//   The building is over 3 floors, so the B50 exemption does not apply. >= 23 m: M33-4 6 m (C3).
// Other edges: M55-50/B54 2 m (top <= 9 m), 3 m (9-23 m), M33-4 6 m (>= 23 m).
const c6 = rectEnvelope({
  W: 12, D: 50, WA: 6,
  setback: (k, z) => (z >= 23 ? { road: 6, side: 6 } : z <= 9 ? { road: 3, side: 2 } : { road: 3, side: 3 }),
});

// Case 5: L-shape. Ring (0,0) (60,0) (60,30) (30,30) (30,60) (0,60); reflex vertex (30,30).
// Road on edge 0 (y = 0, 60 m), ROW 12, พ.5, condo, extra-large, 6 m on every edge.
// Allowed region, d = 6 (round caps, PLAN §5): points at least 6 m from every edge segment.
//   A = {6<=x<=30, 6<=y<=30} minus the quarter disc r 6 round (30,30)
//       (for x<30, y<30 the nearest point of edges 2 and 3 is the vertex itself)
//   B = {30<=x<=54, 6<=y<=24}   C = {6<=x<=24, 30<=y<=54}
// Ground: 24*24 - 9*pi + 24*18 + 18*24 = 576 - 28.2743 + 432 + 432 = 1411.7257 m2.
// Check: mitred inner L 48*18 + 18*48 - 18*18 = 1404, plus the corner square 6*6 less the
// quarter disc, 36 - 9*pi = 7.7257. B49 cuts with y >= ym = max(6, z/2 - 12).
function lArea(ym) {
  const circ = (h) => (h * Math.sqrt(36 - h * h) + 36 * Math.asin(h / 6)) / 2; // ∫0^h sqrt(36-t^2)
  let a = 0;
  if (ym <= 24) a += 24 * (30 - ym) - 9 * Math.PI + 24 * (24 - ym);
  else if (ym <= 30) a += 24 * (30 - ym) - circ(30 - ym);
  a += 18 * (54 - Math.max(ym, 30));
  return a;
}
const c5 = [];
for (let k = 1; k <= 100; k++) {
  const z = zTop(k);
  const ym = Math.max(6, z / 2 - 12);
  // Usable while the left wing (18 m wide) keeps >= 3 m of depth: 54 - ym >= 3.
  if (54 - ym < 3) break;
  c5.push({ k, z, ym, area: lArea(ym) });
}

const sum = (arr) => arr.reduce((s, x) => s + x.area, 0);
const firstCut = (arr) => arr.find((s) => s.b49Cut)?.k ?? null;
const at = (arr, k) => arr.find((s) => s.k === k);

// ---- accessors into the public API result (EngineResult / CheckResult types only) ----
const ok = (r) => r.status === 'ok' ? r : null;
const slab = (k) => (r) => r.slabs?.find((s) => s.storey === k)?.areaM2;
const firstShrink = (r) => {
  const g = r.slabs?.[0]?.areaM2;
  return r.slabs?.find((s) => s.areaM2 < g - AREA_TOL)?.storey ?? null;
};
const osr = (id) => (r) => r.budgets?.openSpace?.byRule?.find((b) => b.ruleId === id)?.requiredM2;
const roadDemand = (edge, k = 1) => (r) =>
  r.slabs?.find((s) => s.storey === k)?.setbacks?.find((e) => e.edgeIndex === edge)?.distanceM;
const roadDemandRules = (edge, k = 1) => (r) =>
  r.slabs?.find((s) => s.storey === k)?.setbacks?.find((e) => e.edgeIndex === edge)?.ruleIds ?? [];
const elig = (id) => (r) => {
  const line = r.eligibility?.find((l) => l.ruleId === id);
  return line ? (line.pass ? 'pass' : 'fail') : 'absent';
};
const notFail = (id) => (r) => (elig(id)(r) === 'fail' ? 'fail' : 'not-fail');
const chk = (id) => (r) => r.lines?.find((l) => l.ruleId === id)?.result ?? 'absent';
const chkNotFail = (id) => (r) => (r.lines?.some((l) => l.ruleId === id && l.result === 'FAIL') ? 'FAIL' : 'not-FAIL');
const includes = (getArr, id) => (r) => (getArr(r) ?? []).includes(id) ? 'yes' : 'no';

const num = (name, expected, get, why, tol = AREA_TOL) => ({ name, kind: 'number', expected: r2(expected), tol, get, why });
const cat = (name, expected, get, why) => ({ name, kind: 'category', expected, get, why });

const RECT_40x60 = [[0, 0], [40, 0], [40, 60], [0, 60]];

const c1Env = sum(c1);
const c2Env = sum(c2);
const c4Env = sum(c4);
const c5Env = sum(c5);

export const CASES = [
  {
    id: 1, title: 'Rect 40x60, road 12 m on the 40 m edge, พ.5 (2013 plan), condo',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('plot area', 2400, (r) => r.plot?.areaM2, '40 x 60'),
      cat('status', 'ok', (r) => r.status, 'valid rectangle with a road'),
      num('max GFA', 24000, (r) => r.budgets?.maxGfaM2, 'P1 10 x 2400 = 24,000; M33-5 10 x 2400 = 24,000'),
      num('FAR cap (P1)', 24000, (r) => r.budgets?.farCapM2, 'P1 พ.5 FAR 10'),
      num('storey 1 footprint', at(c1, 1).area, slab(1), 'M33-4 6 m all edges (XL): 28 x 48 = 1,344'),
      num('storey 20 footprint', at(c1, 20).area, slab(20), `B49 y >= z/2 - 12, z20 = ${r2(zTop(20))}: 28 x (54 - ${r2(zTop(20) / 2 - 12)})`),
      num('storey 38 footprint', at(c1, 38).area, slab(38), `z38 = ${r2(zTop(38))}: 28 x ${r2(at(c1, 38).d)}`),
      num('B49 first cutting storey', firstCut(c1), firstShrink, 'z/2 - 12 > 6 -> z > 36 -> k = 11 (z 36.5)', 0),
      num('envelope height', c1.at(-1).z, (r) => r.envelopeHeightM, 'depth 66 - z/2 >= 3 -> z <= 126 -> k = 38, z = 122.9', DIST_TOL),
      num('storey count', c1.length, (r) => r.slabs?.length, '38 storeys', 0),
      num('envelope floor area (sum of slabs)', c1Env, (r) => r.budgets?.envelopeAreaM2, '10 x 1344 + sum k=11..38 of 28 x (66 - z_k/2)'),
      num('achievable GFA', 24000, (r) => r.budgets?.achievableGfaM2, 'min(envelope, 24,000)'),
      num('storey reaching cap', cumulativeReach(c1, 24000), (r) => r.budgets?.storeyReachingCap, 'running sum of slabs >= 24,000', 0),
      num('open space P2', 720, osr('P2'), 'P2 3 % x 24,000 GFA'),
      num('open space B52(1)/(2)', 720, osr('B52(1)/(2)'), 'B52(1) 30 % x 2,400 land'),
      num('open space M55-33', 403.2, osr('M55-33'), 'M55-33 30 % x largest floor 1,344'),
      num('required open space', 720, (r) => r.budgets?.openSpace?.requiredM2, 'C1 max(720, 720, 403.2); P2 and B52 tie'),
      num('max ground coverage', 1680, (r) => r.budgets?.openSpace?.maxGroundCoverageM2, '2,400 - 720'),
      num('road edge demand, storey 1', 6, roadDemand(0), 'C3: max(B50 1.2, M33-4 6) = 6', DIST_TOL),
      cat('extra-large regime', true, (r) => r.sizeRegime?.extraLarge, 'pinned; 24,000 >= 10,000 (M33-1)'),
    ],
  },
  {
    id: '1b', title: 'Case 1 with M33-4 switched off: B50 on the road edge',
    api: 'analyze', disable: ['M33-4'],
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('road edge demand, storey 1', 1.2, roadDemand(0), 'B50 road 10-20 m: 12 / 10 = 1.2 m from the road boundary', DIST_TOL),
      cat('road edge demand names B50', 'yes', includes(roadDemandRules(0), 'B50'), 'B50 sets it'),
    ],
  },
  {
    id: '1c', title: 'Case 1 with sizeRegime auto',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: { ...ASSUME_XL, sizeRegime: 'auto' } },
    checks: [
      cat('auto resolves to extra-large', true, (r) => r.sizeRegime?.extraLarge, 'a max-floor-area project is 24,000 m2 >= 10,000 (M33-1)'),
      num('storey 1 footprint', at(c1, 1).area, slab(1), 'same as case 1'),
    ],
  },
  {
    id: 2, title: 'Rect 40x60, road 30 m, พ.5 (2013 plan), condo',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 30 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('storey 1 footprint', at(c2, 1).area, slab(1), 'M33-4 6 m still governs the road side (B50 2 m < 6)'),
      num('B49 first cutting storey', firstCut(c2), firstShrink, 'z/2 - 30 > 6 -> z > 72 -> k = 23 (z 74.9)', 0),
      num('storey 30 footprint', at(c2, 30).area, slab(30), `z30 = ${r2(zTop(30))}: 28 x (54 - (z/2 - 30))`),
      num('envelope height', c2.at(-1).z, (r) => r.envelopeHeightM, '84 - z/2 >= 3 -> z <= 162 -> k = 50, z = 161.3', DIST_TOL),
      num('envelope floor area (sum of slabs)', c2Env, (r) => r.budgets?.envelopeAreaM2, '22 x 1344 + sum k=23..50 of 28 x (84 - z_k/2)'),
      num('max GFA', 24000, (r) => r.budgets?.maxGfaM2, 'P1 unchanged by road width'),
      num('storey reaching cap', cumulativeReach(c2, 24000), (r) => r.budgets?.storeyReachingCap, '1344 k >= 24,000 -> k = 18', 0),
      num('road edge demand, storey 1', 6, roadDemand(0), 'C3 6 m', DIST_TOL),
    ],
  },
  {
    id: '2b', title: 'Case 2 with M33-4 switched off: B50 band > 20 m',
    api: 'analyze', disable: ['M33-4'],
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 30 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('road edge demand, storey 1', 2, roadDemand(0), 'B50 road > 20 m: 2 m from the road boundary', DIST_TOL),
    ],
  },
  {
    id: 3, title: 'Rect 40x60, road 12 m, ย.10 (2013 plan), condo',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('max GFA', 19200, (r) => r.budgets?.maxGfaM2, 'P1 ย.10 FAR 8 x 2,400; M33-5 24,000 is looser (C4)'),
      cat('GFA binding rule is P1 only', 'P1', (r) => (r.budgets?.gfaBindingRuleIds ?? []).join(','), '19,200 < 24,000'),
      num('storey 1 footprint', at(c1, 1).area, slab(1), 'geometry identical to case 1'),
      num('envelope height', c1.at(-1).z, (r) => r.envelopeHeightM, 'same as case 1', DIST_TOL),
      num('storey reaching cap', cumulativeReach(c1, 19200), (r) => r.budgets?.storeyReachingCap, 'running sum >= 19,200', 0),
      num('open space P2', 768, osr('P2'), 'P2 4 % x 19,200'),
      num('required open space', 768, (r) => r.budgets?.openSpace?.requiredM2, 'C1 max(768, 720, 403.2)'),
      cat('open space binding', 'P2', (r) => (r.budgets?.openSpace?.bindingRuleIds ?? []).join(','), 'P2 alone, 768 > 720'),
      num('max ground coverage', 1632, (r) => r.budgets?.openSpace?.maxGroundCoverageM2, '2,400 - 768'),
      cat('P4 condo', 'pass', elig('P4'), 'P4 ย.10 condo: allowed, no condition'),
    ],
  },
  {
    id: '3b', title: 'ย.10 (2013 plan), road 12 m, commercial (GFA > 10,000)',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'commercial', assumptions: ASSUME_XL },
    checks: [
      cat('P4 commercial > 10,000 m2', 'fail', elig('P4'), 'P4 ย.10 commercial > 10,000 needs cond. 2: ROW >= 16 m or station; road is 12 m'),
    ],
  },
  {
    id: '3c', title: 'ย.10 (2013 plan), road 12 m, hotel 100 rooms',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'ย.10', buildingType: 'hotel', hotelRooms: 100, assumptions: ASSUME_XL },
    checks: [
      cat('P4 hotel > 80 rooms', 'pass', elig('P4'), 'P4 ย.10 hotel > 80 rooms: cond. 1, ROW >= 12 m met'),
    ],
  },
  {
    id: 4, title: 'Corner 40x60, roads 12 m (edge 0) and 24 m (edge 3), พ.5 (2013 plan), condo',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }, { edgeIndex: 3, rowWidthM: 24 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('storey 1 footprint', at(c4, 1).area, slab(1), 'M33-4 6 m all edges: 1,344'),
      num('B49 first cutting storey', firstCut(c4), firstShrink, 'narrow road cuts first: z > 36 -> k = 11', 0),
      num('storey 15 footprint', at(c4, 15).area, slab(15), `z15 = ${r2(zTop(15))}: only the 12 m road cuts; 28 x (66 - z/2)`),
      num('storey 25 footprint', at(c4, 25).area, slab(25), `z25 = ${r2(zTop(25))}: both planes cut; (58 - z/2) x (66 - z/2)`),
      num('envelope height', c4.at(-1).z, (r) => r.envelopeHeightM, 'width 58 - z/2 >= 3 -> z <= 110 -> k = 33, z = 106.9 (C5 minimum over roads)', DIST_TOL),
      num('envelope floor area (sum of slabs)', c4Env, (r) => r.budgets?.envelopeAreaM2, 'sum over k of the two-plane rectangle'),
      num('road edge 3 demand, storey 1', 6, roadDemand(3), 'C3 6 m (B50 24 m road: 2 m)', DIST_TOL),
    ],
  },
  {
    id: 5, title: 'L-shape 60x60 less a 30x30 notch, road 12 m on edge 0, พ.5 (2013 plan), condo',
    api: 'analyze',
    input: { ring: [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]], roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      num('plot area', 2700, (r) => r.plot?.areaM2, '3600 - 900'),
      num('max GFA', 27000, (r) => r.budgets?.maxGfaM2, 'P1 10 x 2,700'),
      num('storey 1 footprint (reflex arc)', at(c5, 1).area, slab(1), '576 - 9 pi + 432 + 432 = 1,411.73 (mitred 1,404 + 7.73 corner)'),
      num('storey 11 footprint', at(c5, 11).area, slab(11), 'B49 ym = 6.25: 1,411.73 - 48 x 0.25'),
      num('storey 23 footprint (B49 inside the arc band)', at(c5, 23).area, slab(23), `ym = ${r2(at(c5, 23).ym)}: 24 h - ∫0^h sqrt(36 - t^2) dt + 432, h = 30 - ym`),
      num('storey 30 footprint', at(c5, 30).area, slab(30), `ym = ${r2(at(c5, 30).ym)}: left wing only, 18 x (54 - ym)`),
      num('envelope height', c5.at(-1).z, (r) => r.envelopeHeightM, 'left wing depth 54 - ym >= 3 -> k = 38, z = 122.9', DIST_TOL),
      num('envelope floor area (sum of slabs)', c5Env, (r) => r.budgets?.envelopeAreaM2, 'sum of lArea over 38 storeys'),
      num('required open space', 810, (r) => r.budgets?.openSpace?.requiredM2, 'P2 3 % x 27,000 = 810 = B52 30 % x 2,700'),
    ],
  },
  {
    id: 6, title: 'Narrow 12x50, road 6 m on the 12 m edge, พ.5 (2013 plan), condo',
    api: 'analyze',
    input: { ring: [[0, 0], [12, 0], [12, 50], [0, 50]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_STD },
    checks: [
      num('max GFA', 6000, (r) => r.budgets?.maxGfaM2, 'P1 10 x 600'),
      num('road edge demand, storey 1', 3, roadDemand(0), 'B50 road < 10 m: 6 m from the centre line = 6 - 3 = 3 m from the plot line', DIST_TOL),
      cat('road edge demand names B50', 'yes', includes(roadDemandRules(0), 'B50'), 'B50 sets it'),
      num('storey 1 footprint', at(c6, 1).area, slab(1), 'sides and rear 2 m (<= 9 m), road 3 m: 8 x 45 = 360'),
      num('storey 3 footprint', at(c6, 3).area, slab(3), 'sides and rear 3 m (9-23 m): 6 x 44 = 264'),
      num('storey 6 footprint', at(c6, 6).area, slab(6), 'B49 y >= 20.5/2 - 6 = 4.25: 6 x (47 - 4.25) = 256.5'),
      num('storey count', c6.length, (r) => r.slabs?.length, 'storey 7 (23.7 m) needs 6 m from both sides of a 12 m plot: width 0', 0),
      num('envelope height', c6.at(-1).z, (r) => r.envelopeHeightM, 'top of storey 6 = 20.5 m, below the 23 m high-rise line', DIST_TOL),
      cat('M33-2 does not fail the envelope', 'not-fail', notFail('M33-2'), 'envelope is 20.5 m and 6,000 m2: not high-rise, not extra-large, so M33-2 does not apply'),
    ],
  },
  {
    id: '6b', title: 'Narrow plot, checker: 8-storey high-rise volume on the 6 m road',
    api: 'check',
    input: { ring: [[0, 0], [12, 0], [12, 50], [0, 50]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[3, 6], [9, 6], [9, 40], [3, 40]], baseZ: 0, topZ: zTop(8), floors: 8 }] },
    checks: [
      cat('high-rise', true, (r) => r.summary?.highRise, `${r2(zTop(8))} m >= 23 m (M33-1)`),
      cat('M33-2 result', 'FAIL', chk('M33-2'), 'M33-2 needs a 12 m frontage on a road >= 10 m; the road is 6 m'),
      cat('M33-4 result', 'FAIL', chk('M33-4'), 'sides 3 m < 6 m'),
    ],
  },
  {
    id: '6c', title: 'Narrow plot, checker: 5-storey volume 2.5 m from the road line',
    api: 'check',
    input: { ring: [[0, 0], [12, 0], [12, 50], [0, 50]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[3, 2.5], [9, 2.5], [9, 40], [3, 40]], baseZ: 0, topZ: zTop(5), floors: 5 }] },
    checks: [
      cat('B50 result', 'FAIL', chk('B50'), 'B50: 2.5 + 3 = 5.5 m from the centre line < 6 m'),
    ],
  },
  {
    id: '6d', title: 'Narrow plot, checker: 5-storey volume 3.0 m from the road line',
    api: 'check',
    input: { ring: [[0, 0], [12, 0], [12, 50], [0, 50]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[3, 3], [9, 3], [9, 40], [3, 40]], baseZ: 0, topZ: zTop(5), floors: 5 }] },
    checks: [
      cat('B50 result', 'PASS', chk('B50'), 'B50: 3 + 3 = 6 m from the centre line'),
      cat('M55-50 result', 'PASS', chk('M55-50'), '17.3 m is 9-23 m: 3 m sides, measured 3'),
      cat('B52(6) + B53 result', 'FAIL', chk('B52(6) + B53'), 'B53 frontage 6 m <= 1/8 x 86 = 10.75; B52(6) front space only 3 m deep < 12 m'),
      num('GFA', 6 * 37 * 5, (r) => r.summary?.gfaM2, '6 x 37 x 5 floors'),
    ],
  },
  {
    id: 7, title: 'Self-intersecting bowtie',
    api: 'analyze',
    input: { ring: [[0, 0], [40, 40], [40, 0], [0, 40]], roads: [{ edgeIndex: 1, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      cat('status', 'invalid', (r) => r.status, 'PLAN §7: reject self-intersection'),
      cat('error code', 'self-intersection', (r) => r.errors?.[0]?.code, 'PLAN §7'),
    ],
  },
  {
    id: '7b', title: 'Sliver 100 x 2 m, road 12 m on the long edge',
    api: 'analyze',
    input: { ring: [[0, 0], [100, 0], [100, 2], [0, 2]], roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_STD },
    checks: [
      cat('status', 'no-buildable-area', (r) => r.status, 'B50 1.2 m + M55-50 2 m > 2 m depth; PLAN §7 "no buildable area"'),
    ],
  },
  {
    id: '7c', title: 'Two points only',
    api: 'analyze',
    input: { ring: [[0, 0], [40, 0]], roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      cat('status', 'invalid', (r) => r.status, 'PLAN §7: fewer than 3 points'),
      cat('error code', 'too-few-points', (r) => r.errors?.[0]?.code, 'PLAN §7'),
    ],
  },
  {
    id: '7d', title: 'No road edge',
    api: 'analyze',
    input: { ring: RECT_40x60, roads: [], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      cat('status', 'invalid', (r) => r.status, 'PLAN §7: block the result, do not guess a road'),
      cat('error code', 'no-road-edge', (r) => r.errors?.[0]?.code, 'PLAN §7'),
    ],
  },
  {
    id: 8, title: 'Small 20x30 plot, road 8 m, ย.10 (2013 plan), checker: 3-floor 966 m2 condo',
    api: 'check',
    input: { ring: [[0, 0], [20, 0], [20, 30], [0, 30]], roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.10', buildingType: 'condo',
      volumes: [{ ring: [[3, 1.5], [17, 1.5], [17, 24.5], [3, 24.5]], baseZ: 0, topZ: zTop(3), floors: 3 }] },
    checks: [
      num('GFA', 966, (r) => r.summary?.gfaM2, '14 x 23 x 3'),
      num('FAR', 1.61, (r) => r.summary?.far, '966 / 600', 0.001),
      num('height', zTop(3), (r) => r.summary?.heightM, '4.5 + 3.2 + 3.2', DIST_TOL),
      cat('high-rise', false, (r) => r.summary?.highRise, '10.9 < 23'),
      num('open space provided', 278, (r) => r.summary?.openSpaceM2, '600 - 322'),
      num('open space required', 180, (r) => r.summary?.requiredOpenSpaceM2, 'C1 max(P2 4 % x 966 = 38.64, B52 30 % x 600 = 180, M55-33 30 % x 322 = 96.6)'),
      cat('open space binding includes B52(1)/(2)', 'yes', includes((r) => r.summary?.openSpaceBindingRuleIds, 'B52(1)/(2)'), '180 is the largest'),
      cat('B50 not failed (small-building exemption)', 'not-FAIL', chkNotFail('B50'), 'residential, 3 floors, 966 <= 1,000 m2: B50 exempt; without it 8 m road needs 2 m > 1.5 m'),
      cat('M55-50 result', 'PASS', chk('M55-50'), '10.9 m is 9-23 m: 3 m sides, measured 3; rear 5.5'),
      cat('B52(6) + B53 result', 'PASS', chk('B52(6) + B53'), 'B53: frontage 14 > 1/8 x 74 = 9.25 and front line 1.5 m <= 20 m from the road'),
      cat('M33-2 not failed', 'not-FAIL', chkNotFail('M33-2'), 'not high-rise, not extra-large'),
      cat('overall pass', true, (r) => r.summary?.pass, 'every rule above met'),
    ],
  },
  {
    // Added after the first run (post-hoc). Case 8's 10.9 m building is exempt only through the
    // "<= 3 floors" limb. This one is <= 3 floors and <= 10 m, so it is exempt under either reading of "or".
    id: '8b', title: 'POST-HOC: case 8 with the volume at 9.6 m, 3 floors',
    api: 'check',
    input: { ring: [[0, 0], [20, 0], [20, 30], [0, 30]], roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.10', buildingType: 'condo',
      volumes: [{ ring: [[3, 1.5], [17, 1.5], [17, 24.5], [3, 24.5]], baseZ: 0, topZ: 9.6, floors: 3 }] },
    checks: [
      cat('B50 not failed (exempt under both readings)', 'not-FAIL', chkNotFail('B50'), 'residential, 3 floors, 9.6 m, 966 m2: B50 exempt'),
    ],
  },
  // ---- Added with brief 09 (orchestrator rulings of 14 Dec). New ids only; nothing above is changed. ----
  {
    // Ruling 1: B50 and M55-41 both apply and the stricter wins. M55-41 has B50's distances and no
    // exemption, so the small residential building of case 8b is held to the distance by M55-41.
    id: 9, title: 'Ruling 1: case 8b, B50 exempt and M55-41 binding',
    api: 'check',
    input: { ring: [[0, 0], [20, 0], [20, 30], [0, 30]], roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.10', buildingType: 'condo',
      volumes: [{ ring: [[3, 1.5], [17, 1.5], [17, 24.5], [3, 24.5]], baseZ: 0, topZ: 9.6, floors: 3 }] },
    checks: [
      cat('B50 result', 'INFO', chk('B50'), 'residential, 3 floors, 9.6 m, 966 m2: B50 exempt, shown as information'),
      cat('M55-41 result', 'FAIL', chk('M55-41'), 'road 8 m < 10 m: 6 m from the centre line = 6 - 4 = 2 m from the plot line; the volume is 1.5 m back'),
      num('M55-41 required', 2, (r) => r.lines?.find((l) => l.ruleId === 'M55-41')?.required, '6 - 8 / 2', DIST_TOL),
      num('M55-41 measured', 1.5, (r) => r.lines?.find((l) => l.ruleId === 'M55-41')?.measured, 'volume front at y = 1.5', DIST_TOL),
      cat('M55-41 status', 'UNVERIFIED', (r) => r.lines?.find((l) => l.ruleId === 'M55-41')?.status, 'the bylaw exemption may override the national rule; not settled'),
      cat('overall pass', false, (r) => r.summary?.pass, 'M55-41 fails'),
    ],
  },
  {
    id: '9b', title: 'Ruling 1: the same building 2.0 m from the road line',
    api: 'check',
    input: { ring: [[0, 0], [20, 0], [20, 30], [0, 30]], roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.10', buildingType: 'condo',
      volumes: [{ ring: [[3, 2], [17, 2], [17, 25], [3, 25]], baseZ: 0, topZ: 9.6, floors: 3 }] },
    checks: [
      num('GFA', 966, (r) => r.summary?.gfaM2, '14 x 23 x 3'),
      cat('B50 result', 'INFO', chk('B50'), 'still exempt'),
      cat('M55-41 result', 'PASS', chk('M55-41'), '2 + 4 = 6 m from the centre line'),
      cat('M55-41 status', 'UNVERIFIED', (r) => r.lines?.find((l) => l.ruleId === 'M55-41')?.status, 'the line binds only because B50 exempts; not settled'),
    ],
  },
  {
    // Ruling 2: M55-50, B54 and B55 read the height of the whole building. Case 6's envelope is
    // 20.5 m tall (9 to 23 m), so every storey keeps 3 m from the sides and rear, storey 1 included.
    id: 10, title: 'Ruling 2: case 6, side distances from the height of the whole building',
    api: 'analyze',
    input: { ring: [[0, 0], [12, 0], [12, 50], [0, 50]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_STD },
    checks: [
      num('storey 1 footprint', 264, slab(1), 'sides and rear 3 m (building 20.5 m), road 3 m: 6 x 44 = 264'),
      num('storey 2 footprint', 264, slab(2), 'same'),
      num('side edge demand, storey 1', 3, roadDemand(1), 'M55-50 band 9-23 m at the building top', DIST_TOL),
      num('storey 6 footprint', 256.5, slab(6), 'unchanged from case 6'),
      num('storey count', 6, (r) => r.slabs?.length, 'unchanged from case 6', 0),
    ],
  },
  {
    id: '10b', title: 'Ruling 2, checker: a 2 m podium side is judged at the tower height',
    api: 'check',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [
        { ring: [[2, 10], [30, 10], [30, 40], [2, 40]], baseZ: 0, topZ: zTop(2), floors: 2 },
        { ring: [[8, 10], [30, 10], [30, 40], [8, 40]], baseZ: zTop(2), topZ: zTop(5), floors: 3 },
      ] },
    checks: [
      cat('M55-50 result', 'FAIL', chk('M55-50'), 'one building 17.3 m tall: 3 m from the side, the podium is 2 m'),
      num('M55-50 required', 3, (r) => r.lines?.find((l) => l.ruleId === 'M55-50')?.required, 'band 9-23 m', DIST_TOL),
      num('M55-50 measured', 2, (r) => r.lines?.find((l) => l.ruleId === 'M55-50')?.measured, 'podium at x = 2', DIST_TOL),
    ],
  },
  {
    id: '10c', title: 'Ruling 2, checker: the same podium alone',
    api: 'check',
    input: { ring: RECT_40x60, roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[2, 10], [30, 10], [30, 40], [2, 40]], baseZ: 0, topZ: zTop(2), floors: 2 }] },
    checks: [
      cat('M55-50 result', 'PASS', chk('M55-50'), '7.7 m tall, at most 9 m: 2 m from the side'),
    ],
  },
  {
    // Ruling 3 (B49): the distance is to the road edge segment, never negative. L-shaped plot, the
    // road on the inner edge (40,20) -> (20,20). The box stands behind the line through that edge.
    id: 11, title: 'B49 ruling: a volume behind the line through the road edge',
    api: 'check',
    input: { ring: [[0, 0], [40, 0], [40, 20], [20, 20], [20, 60], [0, 60]], roads: [{ edgeIndex: 2, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[5, 40], [15, 40], [15, 55], [5, 55]], baseZ: 0, topZ: 65, floors: 20 }] },
    checks: [
      cat('B49 result', 'PASS', chk('B49'), 'nearest point of the road edge is its end (20,20): sqrt(5^2 + 20^2) = 20.616 m; 2 x (20.616 + 12) = 65.23 m >= 65'),
      num('B49 allowed height', 2 * (Math.hypot(5, 20) + 12), (r) => r.lines?.find((l) => l.ruleId === 'B49')?.required, '2 x (20.616 + 12)', DIST_TOL),
    ],
  },
  {
    id: '11b', title: 'B49 ruling: the same volume 1 m taller',
    api: 'check',
    input: { ring: [[0, 0], [40, 0], [40, 20], [20, 20], [20, 60], [0, 60]], roads: [{ edgeIndex: 2, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[5, 40], [15, 40], [15, 55], [5, 55]], baseZ: 0, topZ: 66, floors: 20 }] },
    checks: [
      cat('B49 result', 'FAIL', chk('B49'), '66 > 65.23'),
    ],
  },
  {
    id: '11c', title: 'B49 ruling, envelope: the L with the road on its inner edge',
    api: 'analyze',
    input: { ring: [[0, 0], [40, 0], [40, 20], [20, 20], [20, 60], [0, 60]], roads: [{ edgeIndex: 2, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo', assumptions: ASSUME_XL },
    checks: [
      // 6 m from every edge (M33-4): the base 28 x 8 = 224, the arm 8 x 40 = 320 above it, and at the
      // reflex corner (20,20) the 6 m quarter disc takes pi x 36 / 4 from the 6 x 6 square: + 36 - 9 pi.
      num('storey 1 footprint', 224 + 320 + 36 - 9 * Math.PI, slab(1), '6 m from every edge, round at the reflex corner'),
      num('storey 10 footprint', 224 + 320 + 36 - 9 * Math.PI, slab(10), 'top 33.3 m: 33.3 / 2 - 12 = 4.65 m < 6 m, so B49 cuts nothing, on either side of the line'),
    ],
  },
  {
    // The rule id is 'B52(6)+B53' in the engine. Cases 6d and 8 look it up with spaces and read "absent".
    id: 12, title: 'B52(6)+B53 by its engine id: case 6d',
    api: 'check',
    input: { ring: [[0, 0], [12, 0], [12, 50], [0, 50]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'พ.5', buildingType: 'condo',
      volumes: [{ ring: [[3, 3], [9, 3], [9, 40], [3, 40]], baseZ: 0, topZ: zTop(5), floors: 5 }] },
    checks: [
      cat('B52(6)+B53 result', 'FAIL', chk('B52(6)+B53'), 'as case 6d: B53 frontage 6 m <= 1/8 x 86 = 10.75; front space 3 m deep < 12 m'),
    ],
  },
  {
    id: '12b', title: 'B52(6)+B53 by its engine id: case 8',
    api: 'check',
    input: { ring: [[0, 0], [20, 0], [20, 30], [0, 30]], roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.10', buildingType: 'condo',
      volumes: [{ ring: [[3, 1.5], [17, 1.5], [17, 24.5], [3, 24.5]], baseZ: 0, topZ: zTop(3), floors: 3 }] },
    checks: [
      cat('B52(6)+B53 result', 'PASS', chk('B52(6)+B53'), 'as case 8: frontage 14 > 1/8 x 74 = 9.25 and the front line is 1.5 m from the road'),
    ],
  },
  {
    // Ruling (access caps the class): no road of 10 m or more, so M33-2 fails for any high-rise or
    // extra-large building and the plot is analysed as the largest building under 23 m and 10,000 m².
    id: 13, title: 'Access ruling: 26x80, road 6 m on the 26 m edge, ย.10 (2013 plan), condo',
    api: 'analyze',
    input: { ring: [[0, 0], [26, 0], [26, 80], [0, 80]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo' },
    checks: [
      cat('regime', 'low-rise-only', (r) => r.regime?.kind ?? 'none', 'widest road 6 m < 10 m (M33-2)'),
      num('storey count', 6, (r) => r.slabs?.length, 'storey 7 tops at 23.7 m >= 23 m', 0),
      num('envelope height', zTop(6), (r) => r.envelopeHeightM, '4.5 + 5 x 3.2 = 20.5 m', DIST_TOL),
      num('storey 1 footprint', 20 * 74, slab(1), 'building 20.5 m: sides and rear 3 m; road 6 - 3 = 3 m (B50): 20 x 74'),
      num('storey 6 footprint', 20 * (77 - 4.25), slab(6), 'B49: 20.5 / 2 - 6 = 4.25 m from the road: 20 x 72.75'),
      num('buildable floor area', 5 * 1480 + 1455, (r) => r.budgets?.achievableGfaM2, 'five floors of 1,480 and one of 1,455 = 8,855, under FAR 8 x 2,080 = 16,640 and under 10,000'),
      cat('extra-large', false, (r) => r.sizeRegime?.extraLarge, '8,855 < 10,000'),
      cat('M33-2 does not fail', 'not-fail', notFail('M33-2'), 'the building shown is neither a high-rise nor extra-large'),
    ],
  },
  {
    id: '13b', title: 'Access ruling, checker: a 7-storey volume on the same plot',
    api: 'check',
    input: { ring: [[0, 0], [26, 0], [26, 80], [0, 80]], roads: [{ edgeIndex: 0, rowWidthM: 6 }], zone: 'ย.10', buildingType: 'condo',
      volumes: [{ ring: [[6, 6], [20, 6], [20, 74], [6, 74]], baseZ: 0, topZ: zTop(7), floors: 7 }] },
    checks: [
      cat('high-rise', true, (r) => r.summary?.highRise, '23.7 m >= 23 m'),
      cat('M33-2 result', 'FAIL', chk('M33-2'), 'a high-rise needs a road >= 10 m; the road is 6 m'),
    ],
  },
  {
    // Access ruling, second tier: over 30,000 m2 needs a road of 18 m (M33-2). FAR 10 x 62,500 = 625,000.
    id: 14, title: 'Access ruling: 250x250, road 12 m, พ.5 (2013 plan), condo',
    api: 'analyze',
    input: { ring: [[0, 0], [250, 0], [250, 250], [0, 250]], roads: [{ edgeIndex: 0, rowWidthM: 12 }], zone: 'พ.5', buildingType: 'condo' },
    checks: [
      cat('regime', 'gfa-capped', (r) => r.regime?.kind ?? 'none', 'road 12 m: at least 10 m, under 18 m'),
      num('max GFA', 30000, (r) => r.budgets?.maxGfaM2, 'M33-2: over 30,000 m2 needs an 18 m road'),
      num('buildable floor area', 30000, (r) => r.budgets?.achievableGfaM2, 'the envelope holds far more'),
      cat('M33-2 does not fail', 'not-fail', notFail('M33-2'), '30,000 m2 on a 12 m road is allowed'),
    ],
  },
  {
    id: '14b', title: 'Access ruling: the same plot on a 30 m road',
    api: 'analyze',
    input: { ring: [[0, 0], [250, 0], [250, 250], [0, 250]], roads: [{ edgeIndex: 0, rowWidthM: 30 }], zone: 'พ.5', buildingType: 'condo' },
    checks: [
      cat('regime', 'none', (r) => r.regime?.kind ?? 'none', 'road 30 m >= 18 m'),
      num('max GFA', 625000, (r) => r.budgets?.maxGfaM2, 'P1: FAR 10 x 62,500'),
    ],
  },
];
