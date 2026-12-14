# Report 04: concept designs

## Status

Done. `generateDesigns` returns four designs for any valid plot. Rulings 1 and 2, the coordinator's additions (B50 exemption, reflex arcs, P2b, P3b, P6, P7, M33-8, parking, market inputs) and the three design-UI items (unused local, `where`, `clause`/`thaiQuote`) are in.

- Branch: `designs`. The head SHA is in the hand-back message, because this file is part of the last commit.
- Verify: `cd engine && npx vitest run && npx tsc --noEmit`

```
 Test Files  7 passed (7)
      Tests  107 passed (107)
tsc --noEmit: no output
analyze, 12 vertices, 60 storeys: median 13.4 ms
generateDesigns, 12 vertices: median 46.6 ms with 60 m roads, 57.9 ms with 18 m roads
```

- The app on main imports engine source. With this branch merged over `origin/main` (256319a), `cd app && npx tsc -b` and `npx vite build` both pass. I did not edit `app/`.
- Baseline before my work was 63 tests. Brief 03's tests are all still green. Four were updated, each for a ruling: the forced-standard envelope now stops below 23 m (Ruling 1), พ.5 (2013 plan) condo is now a sourced "Allowed" (the พ.5 (2013 plan) use row came from rules.json), M33-4 is CONFIRMED (R3), and the rule-table test now also asks for Thai text.

## The API

```ts
generateDesigns(input: EngineInput, analysis: EngineResult, options?: { market?: Partial<MarketInputs> }): Design[]
```

It returns `[]` when the analysis is `invalid`, and exactly four designs otherwise, in this order: `tower-podium`, `twin-slabs`, `courtyard`, `max-area`.

```ts
interface Design {
  id: 'tower-podium' | 'twin-slabs' | 'courtyard' | 'max-area';
  name: string;
  summary: string;
  fits: boolean;                       // the generator's claim that the typology was placed at or above its minimum size
  notes: string[];                     // how it was placed, what was cut back, or why it does not fit
  parameters: Record<string, number>;  // storeys, plateM2, gapM, wingDepthM and so on
  volumes: DesignVolume[];             // Volume + floors + role ('podium'|'tower'|'slab'|'wing'|'tier') + footprintM2
  check: { lines: CheckLine[]; summary: CheckSummary };
  areaStatement: AreaStatement;
}

interface AreaStatement {
  plotAreaM2: number; farAllowed: number; farUsed: number; maxGfaM2: number;
  footprintM2: number; coverage: number;
  openSpaceM2: number; openSpaceRequiredM2: number; permeablePlantingRequiredM2: number;
  floors: number; heightM: number;
  gfaM2: number; builtUpAreaM2: number;               // built-up = GFA + basement car park
  efficiency: number | null; saleableAreaM2: number | null;   // GFA × efficiency
  yield: { kind: 'units' | 'keys' | 'nla'; value: number | null; label: string };
  parking: { requiredSpaces: number; byUseSpaces: number | null; largeBuildingSpaces: number | null; ruleIds: RuleId[]; basis: string; basementAreaM2: number | null };
  firstCost: { lowTHB; highTHB; aboveGroundLowTHB; aboveGroundHighTHB; basementLowTHB; basementHighTHB };  // each number | null
  assumptions: AssumptionValue[];      // { key, label, value, unit, kind: 'ASSUMPTION', source, range, note? }
  notes: string[];                     // P3b basis, P6 bonus note, parking basis, P2b
}
```

`CheckLine` gained three fields:

```ts
clause: string | null;       // the clause cited in the rule table
thaiQuote: string | null;    // the Thai text, where the table quotes it
where?: { kind: 'point' | 'segment' | 'gap'; lonLat: LonLat[]; z?: number; volumeIndex?: number[]; edgeIndex?: number };
```

- Setback lines (B50, M55-50, B54, B55, M33-4): `segment`, from the nearest point of the volume to the nearest point of the edge. `z` is the volume's base.
- B49: `point`, the sampled spot with the least height to spare. `z` is the volume's top.
- M33-3 and M55-48: `gap`, the nearest pair of points of the two buildings.
- PLOT: `point`, where a volume reaches furthest outside. Only present on a FAIL.
- `where` is the tightest case, so it is present on PASS lines too. It is absent on lines that measure no place (FAR, open space, access, use).

Also exported from `engine/src/index.ts`: `DESIGN_ASSUMPTIONS`, `TYPOLOGY_ASSUMPTIONS`, `GEOMETRIC_CHECK_IDS`, `MARKET_DEFAULTS`, `resolveMarket`, `parkingRequired`, `ASSUMPTION_INFO`, `MIN_USABLE_WIDTH_M_ASSUMPTION`, `FLOOR_AREA_BASIS_NOTE`, `FAR_BONUS_NOTE`, and the types `DesignVolume`, `DesignOptions`, `MarketInputs`, `AssumptionValue`, `ParkingRequirement`, `CheckWhere`, `BuildingClass`.

`fits` is not the verdict. The verdict is `check.summary.pass`. A design can fit and still fail a non-geometric line. Example: on a 6 m road all three typologies fit and fail only `M33-2`.

## Floor area per design, พ.5 (2013 plan) test plot

40 × 60 m, 12 m road on the 40 m side, condo. Plot 2,400 m², FAR 10, so the cap is 24,000 m².

| Design | GFA m² | Floors | Height m | Volumes | Coverage | Checker |
|---|---|---|---|---|---|---|
| Tower on podium | 20,034 | 21 | 68.5 | 2 | 56% | PASS |
| Twin slabs | 15,401 | 19 | 62.1 | 2 | 34% | PASS |
| Courtyard block | 12,996 | 12 | 39.7 | 4 | 45% | PASS |
| Max floor area | 24,000 | 20 | 65.3 | 11 | 56% | PASS |

Design 4 lands on the FAR cap, because the envelope holds 33,941.6 m² and the cap is lower.

## How each typology is placed

All placement runs in a frame aligned to the main road (the widest road, then the longest). A storey's slab is the allowed footprint at that storey's top, and slabs only shrink with height. So a part that tops out at storey N fits when its footprint lies inside slab N. Rectangles are found on a grid of cells that lie wholly inside the slab, which keeps every candidate inside a concave shape.

The generators use their own envelope with every rule switched on, whatever the user toggled off, because a design is a candidate for a permit.

1. **Tower on podium.** For a spread of storey counts from the first storey at or over 23 m, take the best rectangle in that storey's slab, trim it to at most 1,200 m² and an aspect of 2, and push it to the rear, where B49 allows the most height. Reject it under 600 m². The podium is the largest rectangle of the 3-storey slab that overlaps the plate (2 storeys if 3 does not work), cut back from the rear until the open-space rules are met. The tower runs from the ground and the podium is emitted as the pieces around it, so volumes never overlap. The storey count with the most floor area under the limit wins.
2. **Twin slabs.** Two equal bars cut from one rectangle, either along the road one behind the other, or at right angles to it side by side. The gap comes from `RULES['M33-3']` for a high-rise pair and from `RULES['M55-48']` for a pair under 23 m, never a literal. A high-rise pair is kept lower than the tower. Bars at right angles are kept no longer than three times their width, so each has enough frontage for B53.
3. **Courtyard block.** A ring of four touching wings, 8 to 12 storeys, wings 10 m deep (8 m at least) round a yard at least 6 m wide. The ring is shortened from the rear to meet coverage and the floor-area limit. The yard is open to the sky, so the checker counts it as open space.
4. **Max floor area.** The envelope itself, stacked storey by storey up to a floor-area limit, with the top storey trimmed to land on the limit. Candidates are one stack per limit a rule sets: the cap; 30,000 m² (over that, M33-2 asks an 18 m road); just under 23 m and 10,000 m² (where M33-4 and M33-2 stop applying); and the small residential class that B50 exempts. Each is held back from the road as far as open space needs. The three typologies that pass are candidates too. The winner is the one with the most floor area that the real `check()` passes. If only B52(6)+B53 fails, one retry limits the depth. If nothing passes, the largest is returned with its FAIL lines.

A typology that does not fit is returned at its smallest size, centred on the largest buildable rectangle, with `fits: false`. The checker then says which rules stop it. It is never returned empty, because an empty volume list passes the checker.

## Decisions

| What | Why | With more time |
|---|---|---|
| Ruling 1 through three building classes (`wide`, `low`, `small-residential`). `analyze` reports the class that holds the most floor area. | M33-4 is a property of the whole building, so one envelope cannot serve both a tower and a 6-storey block. | Let the UI show all three envelopes side by side. |
| `fits` is a separate flag from the checker's verdict, and is set before checking. | The brief asks that the checker never fails geometry on a design the generator says fits. That needs two independent claims. | |
| Design 4 is chosen by running the real checker, in order of floor area. | The generator's own arithmetic could agree with itself and be wrong. | Search between the rule thresholds, not only at them. |
| Design 4 may reuse a typology's massing when no stepped stack with more area passes. | The brief requires design 4's floor area to be at least each of the others. | |
| Market inputs are `null` where `research/assumptions.md` has no figure: hotel and office efficiency, and everything for commercial. | STANDING 1. No invented numbers. | Source them. |
| Parking is the legal minimum (PK1 to PK3) and is assumed to sit in a basement outside the GFA. | The plan does not cap parking, and where the cars go is a design choice. | Model podium parking, which counts toward FAR under P3b. |
| `rules.json` is not loaded as the rule data. `rules.ts` stays the table, and a test keeps IDs, status words, Thai text, numbers and the พ.5 (2013 plan) and ย.10 (2013 plan) use rows in step with it. | Its params are nested and partly free text, so they do not fit the typed `RuleRecord` the engine computes with. | Agree a typed schema with research and generate `rules.ts` from it. |
| Rule ID `B52(6) + B53` renamed to `B52(6)+B53`. | It now matches RULES.md and rules.json (STANDING 14). The app did not reference the old spelling. | |
| Reflex corners use 64 segments per half-circle, convex corners 16. | 64 everywhere pushed `analyze` to 65 ms against a 50 ms limit. Reflex corners are the only ones whose arc survives in the footprint. L-plot total is within 0.5 m² of exact. | |
| `where` is computed only for the case that ends up on each line. | A closest-pair search for every volume and edge would cost more than the check itself. | |

## Gaps and open questions

- **B50 against M55-41.** R3 says the small-building exemption is bylaw-only and M55-41 has none. The engine models the bylaw B50 only. If M55-41 asks the same distances with no exemption, the exemption has no effect in practice. This needs a ruling.
- **Basement and FAR.** P3b counts every roofed floor. The statement keeps the basement car park outside the GFA and says so in a note. RULES.md says above-ground parking "probably" counts and is silent on basements. UNVERIFIED.
- **Only M33-4 is building-wide.** M55-50, B54 and B55 are still classed by each volume's own top. That was the only ruling given.
- **P4 status.** The engine labels P4 `UNVERIFIED`. rules.json says CONFIRMED for the table. The engine has only the พ.5 (2013 plan) and ย.10 (2013 plan) rows, so I kept the weaker label. Office up to 10,000 m² has no band in the table and is reported as allowed, unverified.
- **When nothing passes.** In a 400-plot random run, design 4 passed on 374. The other 26 were plots with no buildable area, or hotel, office and commercial cases where every candidate failed a use or access line (P4, P7). Design 4 then returns the largest candidate, so it can show FAIL lines, such as M33-2, that a lower massing would avoid.
- **Design 4 can hold less floor area than a typology that fails.** On the test plot with a 6 m road, design 4 is 9,571 m² and passes. The tower is 17,002 m² and fails M33-2. The brief's "at least each of the others" holds against designs that pass.
- **A checker rejection throws.** If `check()` ever returned `invalid` for a generated design, `generateDesigns` throws and all four are lost. It did not happen in 430 random plots. The app calls it inside a try, in its worker.
- **Speed outside the test plot.** The 150 ms limit holds on the brief's 12-vertex plot (47 and 58 ms). In the 400 random plots, 12 took over 150 ms on a second run, the worst 550 ms. All 12 had 11 or 12 vertices and jagged outlines. Their volume counts were low (at most 27), so the tiers are not the cause. I did not profile it. The likely cost is the rectangle search repeated per storey count.
- **Design 4 is not a true optimum.** It is the best of a handful of candidates at rule thresholds. A footprint with a hole is dropped from a stepped tier, because the checker takes outer rings only.
- **Typologies are rectangles in the road frame.** On a plot with no edge near parallel to the main road they waste area. The U-shaped test plot shows it: no tower and no ring fits its arms, so those two come back with FAIL lines.
- **Typology assumptions are mine.** Plate 600 to 1,200 m², podium 3 storeys, slab depth 8 to 22 m, wings 10 m, yard 6 m. All are in `DESIGN_ASSUMPTIONS`, labelled ASSUMPTION. None is law.
- **Demo plot.** `research/demo-plot.geojson` is run in a test with Sukhumvit at 30 m on its long edge and the station toggle on. The 30 m default itself lives in the app.
- **Process.** I skipped the poteto review passes (architect, deslop, no-comments, thermo) to finish inside the time. The code has had no independent review. The generator files are new and untested by anyone but me.
