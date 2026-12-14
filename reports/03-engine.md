# Report 03: rule engine, envelope and independent checker

## Status

Done. All nine acceptance tests pass, plus the พ.5 (2013 plan) test the coordinator added on 14 Dec. `npx tsc --noEmit` is clean.

- Branch: `engine`, merged to `main` by fast-forward. The head SHA is in the hand-back message, since this file cannot name its own commit.
- Scope: only `engine/` and `reports/03-engine.md` were written.

## What I ran

```
cd engine && npx tsc --noEmit      → clean, no output
cd engine && npm test

 Test Files  4 passed (4)
      Tests  63 passed (63)
   Duration  1.41s

analyze, 12 vertices, 60 storeys: median 14.1 ms, min 11.5 ms, max 15.9 ms
```

| File | Tests | Covers |
|---|---|---|
| `test/acceptance.test.ts` | 34 | Acceptance 1–7, and 10 (พ.5) |
| `test/isolation.test.ts` | 3 | Acceptance 8 |
| `test/performance.test.ts` | 1 | Acceptance 9 |
| `test/breakcases.test.ts` | 25 | Validation, B50 bands, two roads, B51, P4, M33-2, rule table, union area, 60-plot fuzz |

Mutation check, run by hand and reverted. Each one made the suite fail, so the checker and the tests see real geometry errors.

| Mutation in the envelope code | Tests that failed |
|---|---|
| Cap arcs inscribed instead of circumscribed | 9, including the L and U checker tests and the fuzz |
| B49 line 0.2 m too lenient | 11, including hand areas, checker B49 rows and the fuzz |
| M55-50 and B54 applied to the wrong edge kind | 10 |

## Hand-computed results the tests assert

Rectangle 40 × 60 m, road on a 40 m edge, ROW 12 m, condo. Full working is in the test comments.

| Quantity | ย.10 (2013 plan) | พ.5 (2013 plan) |
|---|---|---|
| Max GFA | 19,200 m², P1 binds | 24,000 m², P1 and M33-5 both bind |
| Size regime | extra-large, M33-4 6 m on every storey | same |
| Storeys 1–10 | 1,344 m² each | same |
| Storey 11 / 15 | 1,337.0 / 1,157.8 m² | same |
| Envelope | 38 storeys, 122.9 m, 33,941.6 m² | same |
| Storey reaching the cap | 15 | 20 |
| Open space required | 768 m², P2 binds (B52 720, M55-33 403.2) | 720 m², P2 and B52 tie |

## Public API

`engine/src/index.ts`. Input and output coordinates are lon/lat. All computation is in UTM 47N metres, translated to an origin at the plot.

```ts
analyze(input: EngineInput): EngineResult
ruleCosts(input: EngineInput): RuleCost[]
check(input: CheckInput): CheckResult
RULES: Record<RuleId, RuleRecord>     ZONES: Record<ZoneId, Zone>
P4_TABLE, RULE_IDS, GEOMETRIC_RULE_IDS, DEFAULT_ASSUMPTIONS

interface EngineInput {
  plot: readonly LonLat[];                 // closing point optional
  roads: readonly { edgeIndex: number; rowWidthM: number }[];
  zone: ZoneId;                            // 'ย.5'…'ย.10', 'พ.3'…'พ.5'
  buildingType: 'condo' | 'hotel' | 'office' | 'commercial';
  enabledRules?: Iterable<RuleId>;         // default: all
  assumptions?: Partial<Assumptions>;
  nearStation?: boolean;
  hotelRooms?: number;
}

type EngineResult =
  | { status: 'invalid'; errors: PlotError[] }          // self-intersection carries `at: LonLat`
  | { status: 'ok' } & AnalysisBase
  | { status: 'no-buildable-area'; emptiedBy: RuleId[]; message: string } & AnalysisBase

AnalysisBase = {
  zone; buildingType; plot: { areaM2, perimeterM, edges[] }; warnings; assumptions;
  sizeRegime: { extraLarge, gfaHeldBelowExtraLarge, explanation };
  appliedRules: { rule: RuleRecord; enabled: boolean; applies: boolean }[];
  slabs: { storey, baseZ, topZ, heightClass, areaM2, polygons: MultiPolygonCoords,
           setbacks: { edgeIndex, distanceM, ruleIds }[] }[];
  envelopeHeightM; envelopeVolumeM3; stoppedBy: 'no-usable-floor' | 'max-storeys';
  floorTable: { storey, topZ, areaM2, cumulativeAreaM2, withinGfaCap }[];
  budgets: { plotAreaM2, farCapM2, m33_5CapM2, maxGfaM2, gfaBindingRuleIds: RuleId[],
             envelopeAreaM2, achievableGfaM2, storeyReachingCap,
             openSpace: { byRule[], requiredM2, bindingRuleIds: RuleId[],
                          providedAtFullCoverageM2, maxGroundCoverageM2 } };
  eligibility: { ruleId, pass, unverifiedAllowed, requirement, finding }[];
}

RuleCost = { ruleId, volumeDeltaM3, footprintDeltaM2, floorAreaDeltaM2, heightDeltaM, unbounded }

interface CheckInput {
  plot; roads; zone; buildingType;
  volumes: { polygon: readonly LonLat[]; baseZ: number; topZ: number; floors?: number }[];
  nearStation?; hotelRooms?;
  assumptions?: { groundFloorHeightM?, typicalFloorHeightM? };
}
type CheckResult =
  | { status: 'invalid'; errors: PlotError[] }
  | { status: 'checked'; lines: CheckLine[]; summary: CheckSummary }

CheckLine = { ruleId: RuleId | 'PLOT'; label; required: number | null; measured: number | null;
              unit: 'm' | 'm²' | 'ratio' | ''; comparison: '>=' | '<=' | 'none';
              result: 'PASS' | 'FAIL' | 'N/A' | 'INFO'; pass: boolean;
              status: RuleStatus | 'ENGINE'; sourceUrl: string | null; note: string }
CheckSummary = { pass, failedRuleIds, heightM, floors, gfaM2, far, highRise, extraLarge, buildingCount,
                 groundCoverageM2, openSpaceM2, requiredOpenSpaceM2, openSpaceBindingRuleIds }

RuleRecord = { id, label, kind, params, appliesTo, status, statusNote?, sameAs?,
               source: { document, clause, url, thai: string | null } }
```

Notes for the app:
- `Assumptions` are `groundFloorHeightM` 4.5, `typicalFloorHeightM` 3.2, `minUsableAreaM2` 30, `minUsableWidthM` 3, `maxStoreys` 100, `sizeRegime` 'auto'. None is a regulation value.
- `edgeIndex` always means the edge from input vertex i to i+1. The engine keeps that index through de-duplication and through reversing a clockwise ring.
- `pass` is false only on FAIL. Show `status` beside every line. `'ENGINE'` marks the one line that is not a regulation (`PLOT`, containment).
- Checker input contract, for the generator brief: volumes must not overlap in 3D, because floor area is summed per volume and an overlap counts twice. Footprints are outer rings only, with no holes. A courtyard block must be sent as several volumes that touch.
- B49 treats the road as an infinite line. On a concave plot, a part of the plot behind a road edge's line is limited as if the road ran past it. This errs toward the rule. The UI should say so.
- `sameAs` marks M55-44 (same as B49) and M55-41 (same as B50). They are listed, not applied twice.

## Clipping library: clipper2-ts 3.0.0

Evidence from `engine/bench/clip-bakeoff.mjs`. The workload is a 12-vertex concave plot, 60 storeys, 12 round-capped buffers plus two half-planes per storey, with no caching.

| Library | Median per 60 storeys | Sum of areas, m² | Degenerate case (exact 1,337) |
|---|---|---|---|
| polygon-clipping 0.15 | 166.0 ms | 25,476.5049 | 1,337.000000 |
| polyclip-ts 0.16.8 | 1,708.3 ms | 25,476.5049 | 1,337.000000 |
| clipper2-ts 3.0.0 | 14.8 ms | 25,476.4752 | 1,337.000000 |
| clipper2-js 1.2.4 | 39.4 ms | 25,476.5113 | not run |

- clipper2-ts is 11 times faster than polygon-clipping on this workload. Its area differs by at most 0.003 m² per storey, which is the 0.1 mm integer grid.
- It is pure TypeScript with no dependencies, so it needs no async WASM start-up in the Web Worker. It was last published on 2 Dec 2026. clipper2-wasm was not benchmarked for that start-up reason.
- The degenerate case subtracts rectangles that share whole edges with the plot and with each other. All three libraries tested returned the exact area.
- The engine does not use the library's offsetting. It builds its own buffer polygons, so the arcs can be circumscribed.
- With the per-height-class cache, the real engine takes 14.1 ms for `analyze` on a 12-vertex, 60-storey plot (measured, median of 9 after warm-up). That includes the second, eroded pass for the usable-width test.

## Road-line interpretation for B49

The road is the infinite line through the road edge, so B49 is a half-plane. A storey with top z must keep `z/2 − W` inside that line.

- Reason: the clause measures "perpendicular to the opposite road boundary", which is a distance to a line. It is also the stricter reading, since a half-plane removes at least as much as a segment buffer.
- The setback rules on the same edge (B50, M33-4, B55) are segment buffers with round caps, as the brief says.
- The checker uses the same reading, coded separately: allowed height at a point = 2 × max(0, signed inward distance to the edge line + W).
- Tested by hand numbers (storey 15: 28 × 41.35 m), by the two-road case (634.72 m²), and by the checker on every slab.
- Consequence on concave plots: a part of the plot that lies behind a road edge's line is limited as if the road ran past it.

## Decisions

| What | Why | With more time |
|---|---|---|
| Forbidden zone per edge is a segment buffer whose cap arcs are circumscribed (16 segments per half circle) | An inscribed arc lets a slab vertex sit closer than d at a reflex corner. Circumscribed errs toward the rule by at most 0.5% of d, 2.9 cm at 6 m, and only at reflex corners. Straight runs are exact | Exact arcs |
| Size regime is explicit: `sizeRegime` in the result | The brief makes d depend on "extra-large", which depends on the GFA the envelope allows. Auto mode computes the standard envelope first. If a full build reaches 10,000 m², it recomputes with M33-4 on every storey. If only the standard envelope reaches it, the envelope stays standard and max GFA is held under 10,000 m² (`maxGfaM2` 10,000 is then an exclusive limit), reported as bound by M33-1 | Let the UI show both envelopes side by side |
| Minimum usable width of 3 m, an assumption beside the 30 m² minimum | The 5 × 80 m sliver leaves a strip 1 m wide and 77 m² in area, which passes a pure area test. The test is exact: the same cut pushed in by half the width must leave something | Make the default a product decision |
| "Which rule emptied it" is found by ablation: the smallest set of geometric rules, up to three, whose removal gives a usable ground floor | The brief asks for the rule and the toggle that restores it. For the sliver the answer is M55-50 and B54 together, because each asks the same 2 m | |
| B54 and B55 are their own toggleable rules. M55-41 and M55-44 are listed as `sameAs` | RULES C2 says to apply the stricter of M55-50 and B54, and B54 has an extra break at the third floor. With M33-4 off the envelope then falls back to 3 m or 2 m, not to nothing. M55-41 and M55-44 have no number of their own | |
| B55 applies to every edge, road edges included | "Clear space round the building". On a 10–20 m road it exceeds B50 above 15 m (2 m against W/10) | Confirm against the Thai clause |
| M55-50 keeps its 3 m band from 23 m up when M33-4 is switched off | The rule has no band there. Holding 3 m makes the M33-4 toggle show M33-4's cost alone | |
| B50 applies to every storey. The exemption for small residential buildings is not applied | Stricter, and the three building types here are all in the list of buildings B50 covers | Encode the exemption |
| The checker has its own geometry and no clipping library | Otherwise acceptance 7 would be circular. Coverage area uses an exact vertical-strip method. The isolation test walks the import graph from `src/checker/` and allows only the plot parser, the projection, the rule data and the types, with `proj4` as the only package | |
| The checker groups volumes that touch or overlap in plan into one building | Stacked slabs have zero gap. M33-3 and M55-48 are measured only between separate buildings | |
| The checker has a `PLOT` containment line | Distances to plot edges say nothing about a volume that sits outside the plot | |
| Floors per volume: the `floors` field, or else counted from the floor-height assumptions | GFA needs a floor count. A 200 m volume from the ground counts 62 floors | |
| Tied bindings are lists: `gfaBindingRuleIds`, `bindingRuleIds` | For พ.5 (2013 plan), FAR 10 equals the M33-5 cap, and P2 ties with B52 at 720 m² on the test plot | |
| A zone and type with no sourced P4 row is "allowed, UNVERIFIED": `unverifiedAllowed: true` in `analyze`, an INFO line in `check` | Coordinator's ruling of 14 Dec for พ.5. The same treatment covers office up to 10,000 m², which RULES.md P4 does not list | Load `research/rules.json` when it exists |
| P4 status is UNVERIFIED in the table | RULES.md says confirmed against the table but unverified against the annex. The weaker label is the safe one to show | |
| Frontage for M33-2 joins consecutive road edges of the same width that bend less than 15° | A hand-drawn frontage along one road is often several segments. 15° is an engine constant | |
| `maxStoreys` 100 ends the envelope when no rule does | With B49 off nothing bounds the height. `stoppedBy: 'max-storeys'` and `RuleCost.unbounded` say so, so the UI can label the delta a lower bound | |
| No road edge returns `invalid` with `no-road-edge` | PLAN §7: do not guess a road | |

## Deviations and open questions

1. **Per-storey height class against M33-4's wording.** The brief sets d by the class of each storey top, so a podium below 23 m can sit at 3 m under a tower at 6 m. RULES.md M33-4 says "every outermost part of the building". I followed the brief. The checker classes each volume by its own top, and adds an "Open question" note to the M33-4 line when a lower volume of a high-rise is closer than 6 m. This arises only when the project is not extra-large: an extra-large project gets 6 m on every storey. On ย.10 or พ.5 (2013 plan) that is any plot over about 1,250 or 1,000 m². A ruling is needed. Making the checker building-wide is a small change.
2. **Acceptance 7 is asserted on the geometric rows for the full envelope.** The full envelope holds 33,941.6 m², so P1, M33-5, P2 and M33-2 (over 30,000 m² needs an 18 m road) fail, correctly. The test asserts exactly those four fail. A second test builds the envelope up to the floor-area cap and asserts every row passes.
3. **Acceptance 3 passes because of the minimum-width assumption**, not the 30 m² constant. See Decisions.
4. **Hotel, office and commercial are treated as non-residential** for B52, M33-6 and M55-33 (10% open space). RULES.md does not say which class a hotel is in.
5. **Clause numbers for MR 33** are not in RULES.md, so the `source.clause` field for M33-x reads "Translation, page 44 onward".

## Rules not encoded, or encoded in part

| Rule | State | Why |
|---|---|---|
| B52(6) + B53 | Checker only, arithmetic only | It tests B53 (frontage over 1/8 of the perimeter, within 20 m of the road) or B52(6) (front space 6 or 12 m, along 1/6 of the perimeter). Frontage is the width of the building's largest ground volume along the nearest road edge. The 6 m internal road and the 5 m headroom are not modelled. Not in the envelope |
| B49 second sentence (road 80 m or wider within 100 m) | Not encoded | Needs roads beyond the plot's own edges |
| M55-45/46 limits (60 m apart, 60 m along the narrower road) | Not encoded | v1 takes the minimum over all road edges, per RULES C5 |
| B50 exemption, and the 3 m rule for roads under 6 m | Not encoded | The 6 m from centre rule is applied to all buildings, which is stricter |
| B51 | Encoded when both roads at the corner are 3–8 m wide | The clause does not say what happens when only one is. Open point |
| M55-50 solid-wall cases (0.5 m, on the boundary with consent) | Not encoded | Every wall is assumed to have openings |
| M55-48 solid-wall distances (2 to 3.5 m) | Not encoded | Same assumption. The larger distances are used |
| M33-3 | Checker: 6 m gap between separate buildings | The road all round toward the boundary is covered by M33-4's 6 m. "Without cover" is not checked |
| M33-2 | Width and 12 m frontage only | "Along its whole length until it joins another such road" needs the road network |
| M33-7, P3b | Not measured | No use-by-floor data. Every floor counts toward FAR |
| P4 for พ.3–พ.5 (2013 plan), office up to 10,000 m², hotel 50-room band | Not in RULES.md | Reported as allowed, UNVERIFIED |
| B49 height datum and rooftop equipment | Top of volume is the height | M55-44 para 3 is not applied |

## Follow-ups

- Rule on point 1 above (podium under a tower).
- At merge time `research/rules.json` did not exist on `main`, so the local table stands. The app build (`vercel.json`, `app/tsconfig.app.json`) reads only `app/`, so `engine/` does not enter the production build until the app imports it.
- Swap `engine/src/rules.ts` for `research/rules.json` when it lands. The table shape is `RuleRecord`, `ZONES` and `P4_TABLE`.
- The app should run `analyze` and `ruleCosts` in the Worker. `ruleCosts` recomputes the envelope once per enabled geometric rule, seven times by default.
- Not done from the poteto-mode playbook: the separate `architect`, `deslop` and `no-comments` passes. I owned the diff directly as a delegate and reviewed it myself, within the timebox.
- `bench/clip-bakeoff.mjs` needs `polygon-clipping`, `polyclip-ts` and `clipper2-js` installed to rerun. They are not dependencies.
