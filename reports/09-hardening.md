# Report 09: engine hardening

## Status

Done, with the gaps listed at the end. Branch `hardening`. The last code commit is `941ae30`; the commit that adds this report follows it, and `main` is fast-forwarded to the same head. Each fast-forward of `main` followed a merge of `origin/main`, the engine tests, the eval and an unmodified app build on the merged tree. `main` was never force-pushed.

Besides the five brief items, ten rulings and QA findings arrived mid-task and are all in: designs outside the plot, B49 on concave plots, status-note language, P7 not-checked lines, poor-fit designs, access regime (two tiers), rule costs, the thin-plot warning, a corner on another edge, and plot area as drawn.

Scope written: `engine/`, `eval/` (new cases only) and this file. Nothing in `app/` or `research/` was edited.

## Tests

- `cd engine && npx vitest run`: 8 files, 148 tests, all pass. `npx tsc --noEmit`: clean. Before this brief: 7 files, 107 tests.
- `cd app && npx tsc -b && npx vite build` on the merged tree, with no app edits: both pass. Playwright was not run.
- `cd eval && npm test`: 133 of 140 checks pass (95.0%). Before this brief: 94 of 98. No committed expected value was changed (the diff of `eval/expected.*` against the starting commit has 0 removed lines). 42 new checks, ids 9 to 14b, all pass.

The seven failing rows, all on committed cases:

| Case | Check | Expected | Actual | Why |
|---|---|---|---|---|
| 1b | road edge demand, storey 1 | 1.2 | 2 | New, ruling 2. The envelope is over 9 m, so B55 asks 2 m on every storey and now governs the road edge ahead of B50's 1.2 m. |
| 1b | road edge demand names B50 | yes | no | Same cause. |
| 6 | storey 1 footprint | 360 | 264 | New, ruling 2. The building is 20.5 m tall, so storey 1 keeps 3 m from the sides, not 2 m. New case 10 expects 264 and passes. |
| 6d | B52(6) + B53 result | FAIL | absent | Failed before this brief. The case looks the rule up as `B52(6) + B53`; the engine id is `B52(6)+B53`. New case 12 asks by the engine id and gets FAIL. |
| 8 | B52(6) + B53 result | PASS | absent | Same. New case 12b gets PASS. |
| 8 | B50 not failed | not-FAIL | FAIL | Failed before this brief. The exemption is read strictly (3 floors and 10 m and 1,000 m²); the case is 10.9 m tall. |
| 8 | overall pass | true | false | Follows from the row above. |

## The two P0s

**Designs outside the plot.** Cause: a typology that found no fit was still drawn, at a nominal size centred on an anchor point, whether or not that stayed inside the plot. On the demo plot that put the tower 1.36 m and the courtyard 0.05 m outside. Fix, at the cause: a typology that does not fit returns no volumes, `fits: false`, the reason in `notes[0]`, and one failing `PLOT` line labelled "does not fit on this plot", so an empty design never reads as a pass. A checker rejection takes the same path; `generateDesigns` no longer throws.

Twin slabs collapsed because rectangles were tried only in the frame of the main road, and the demo plot's 87 m sides are skew to its short road edge. Typologies are now tried in up to three frames (main road, then the longest edges at a different angle), and twin slabs may also stand end to end.

Demo plot (`research/demo-plot.geojson`, พ.5 (2013 plan), condo), measured after the fix:

| Road | Tower on podium | Twin slabs | Courtyard | Max floor area |
|---|---|---|---|---|
| Edge I, 31 m | does not fit | 16,544 m², pass | does not fit | 24,918 m², pass |
| Edge K, 12 m | does not fit | 6,733 m², pass | does not fit | 14,708 m², pass |
| Edge A, 12 m | does not fit | 8,534 m², pass | does not fit | 24,697 m², pass |

The tower and the courtyard do not fit because the footprint 6 m inside the boundary (M33-4) is 9 to 15 m wide: the widest rectangle with a short side that large is 15.3 × 13.2 m. Regression tests cover edge I only, edge K only, and both together: no `PLOT` line with a measured intrusion, no geometric FAIL on any placed design.

**Poor fit (ruling).** A typology holding under 25% of min(max GFA, envelope floor area) keeps its volumes and its real check, and comes back with `fits: false` and a first note starting "Doesn't fit this plot well:" with its floor area and share.

**B49 (ruling).** The distance is now to the road edge segment, never negative. The envelope folds it into the per-edge round-capped buffers at max(setback, top ÷ 2 − road width). The checker measures point to segment. QA's two repros are regression tests: with a 12 m road on edge A the first ten storeys keep 1,017 m² (was 902, 867, 829); with a road on every edge the ground floor is 1,017 m² (was 306). At 36.5 m with every edge a road the engine gives 965 m² against 967 m² from QA's independent grid model. QA's "2,166 m²" assumed a 1.2 m setback; under ruling 2 that class keeps 2 m (1,956 m²), and the envelope shown is the 6 m class.

## Later rulings

**Access caps the building (M33-2).** `analyze()` returns `regime` when the roads limit the building, and nothing otherwise.

| Best road with a 12 m plot side on it | `regime.kind` | Limit | `highRiseIfAccess.roadWidthM` |
|---|---|---|---|
| under 10 m | `low-rise-only` | under 23 m and under 10,000 m² | 10 |
| 10 m to under 18 m | `gfa-capped` | 30,000 m² | 18 |
| 18 m or more | absent | none | |

- QA repro, 26 × 80 m in ย.10 (2013 plan) on a 6 m road: 6 storeys, 20.5 m, 8,855 m² buildable (was 47 storeys, 151.7 m, 16,640 m²). Hand check: five floors of 20 × 74 m and one of 20 × 72.75 m. The max floor-area design is 6,839 m², as QA expected.
- QA repro, 250 × 250 m in พ.5 (2013 plan): 30,000 m² on a 12 m road (was 625,000 m²), 625,000 m² on a 30 m road.
- `gfa-capped` is reported only where it takes floor area away. A plot whose own cap is under 30,000 m² gets no regime.
- The cap overrides a user's "extra-large" setting. Switching M33-2 off lifts it.
- Designs follow the regime. On a low-rise-only plot the tower and the 8-storey courtyard say "needs a high-rise, and this plot cannot have one". The checker already failed M33-2 on any volume over the tier; tests now pin that.
- A floor area held under a threshold is shown as 9,999.99 m² (it was 10,000 with a flag).
- `highRiseIfAccess` is computed with the narrow roads widened to the tier's width, so B49 and B50 are those of the wider road. It is omitted when no road side is 12 m long.

**Rule costs.** `ruleCosts` now runs the whole regime choice with each rule off, so the class can change. `RuleCost.buildableDeltaM2` is new. A sweep over ten plots holds |actual − stated| under 1 m² for every rule, for envelope area, buildable area, ground floor and height. QA's three repros: with B49 off the plot stays low-rise only, so B49's stated cost (3.5, 17.1 and 58.4 m²) is what switching it off gives. Cost: 4 to 15 ms per plot on the rectangles I timed; not timed on 12-corner plots.

**Thin-plot warning.** It used area ÷ half the perimeter, which called a 6 × 6 m square 3.0 m wide. It now uses the narrowest width across the plot (smallest extent over every direction through two corners), compared at 0.1 m.

**Plot area as drawn.** Simplifying a many-cornered outline shapes the envelope only. The plot area and every area budget use the outline as drawn. QA's 120-corner circle of radius 40 m: 5,024.3 m² (was 4,950.7 m²). `Plot.outlineAreaM2` holds the simplified area for the geometry. The thresholds in engine text are written "10,000".

**Corner on another edge.** Corners under 0.05 m apart are merged, so a very short edge is not misread. A corner within 0.05 m of an edge it does not belong to is refused: "A corner sits on another edge; move it off the edge." The error keeps the code `self-intersection` and carries the corner's position, so the app's existing marker works. QA's repro and three other shapes are tested.

**QA's designs-hang lead.** I could not run `one.ts` as QA did, since its arguments are not recorded. I swept 1,920 rectangles (5 zones, 4 uses, 12 sizes from 5 × 80 m to 400 × 500 m, 8 road widths): the slowest took 73 ms and none hung.

## Brief items

1. **B50 against M55-41.** The checker adds an M55-41 line with B50's bands and no exemption. A small residential building shows B50 as INFO "exempt (small residential)" and M55-41 as the binding line, status UNVERIFIED, with the note "the bylaw exemption may override the national rule; not settled". The envelope keeps the distance, so the small-residential envelope class is removed. Eval cases 9 and 9b.
2. **M55-50, B54, B55 building-wide.** Height bands come from the building's total height and floor count. The envelope builds one stack per height band and keeps the band with the most floor area. The checker classes each volume by the building it belongs to. Eval cases 10, 10b, 10c.
3. **Status sync.** One test compares every rule's status with `research/rules.json`. Only P4 differed. Status notes are rewritten in client language; a test walks every string the engine returns (exports, and results for eight inputs) and fails on internal file names, briefs or rulings. The B50 note now says the exemption text is confirmed and the precedence is not settled.
4. **Speed.** See below.
5. **Break-it sweep.** Each of these returns a defined result and is tested: duplicate consecutive vertices, collinear vertices, clockwise rings, 2,000 vertices, antimeridian and other far coordinates, 1 m², 200,000 m², a road on every edge, right of way 0, negative, NaN or infinite, NaN or missing coordinates, a null road entry, floor heights or a storey limit that would loop, an unknown building type, a volume the checker cannot measure.
   - Coordinates outside 93–105°E, 0–30°N are refused with the reason. This is an engine limit: the projection is not a usable ruler outside it.
   - An outline of more than 32 corners is simplified (Douglas-Peucker, road edges kept) with a warning giving the tolerance and the area change. 2,000 corners: about 0.3 s for analyze, designs, costs and a check; unsimplified, 120 jagged corners took 3.6 s in the designs alone.
6. **P7 (QA).** Eligibility lines carry `result`: PASS, FAIL, UNVERIFIED or NOT_CHECKED. The uncomputed parts of P7 are NOT_CHECKED in `analyze` and INFO in `check`. A condo has no P7 line in any modelled zone; tested.

## Speed

Bench: `cd eval && npx tsx ../engine/bench/speed.mjs`. 400 random star-shaped plots, fixed seed, 4 to 12 vertices, 1 to 3 roads. Time is analyze + generateDesigns per plot, the median of 5 passes. One machine, 12 logical CPUs, shared with other sessions, so runs differ by about 10%.

| ms | p50 | p90 | p95 | p99 | max | mean | over 150 | over 100 |
|---|---|---|---|---|---|---|---|---|
| Before, run 1 | 19.4 | 52.1 | 69.3 | 154.2 | 255.8 | 27.3 | 6 | not recorded |
| Before, run 2 | 22.0 | 57.7 | 74.8 | 164.3 | 247.9 | 30.1 | 5 | 11 |
| After the checker fix only | 18.6 | 41.6 | 50.7 | 70.7 | 111.1 | 22.6 | 0 | 1 |
| Final tree, run 1 | 26.9 | 60.8 | 71.6 | 94.8 | 111.3 | 30.2 | 0 | 4 |
| Final tree, run 2 | 32.4 | 76.4 | 87.9 | 112.9 | 163.3 | 36.8 | 1 | 10 |
| Final tree, one raw pass | 30.4 | 69.8 | 90.5 | 106.4 | 150.8 | 34.0 | 1 | 7 |

Histogram, plots per band (0–10, 10–25, 25–50, 50–100, 100–150, 150–300 ms): before 38, 200, 114, 37, 6, 5; final run 1: 74, 109, 156, 57, 4, 0; final run 2: 57, 93, 155, 85, 9, 1.

The target, p99 under 150 ms, is met: 95 and 113 ms on two runs, 106 ms on a single raw pass. All 400 plots return, none throws, 1,600 designs. The maximum is not safely under 150 ms: one 12-corner, three-road plot took 163 ms in run 2 and 151 ms in the raw pass.

The final runs were taken with nothing else of mine running, on the tree before the last code commit (plot area as drawn, 5 cm corner merge), which changes no hot path. Other sessions held the machine at 54 to 70% total CPU during them (six 5-second samples), which is why run 2 is slower than run 1 across the whole distribution. Runs taken while my own tests were running gave a p99 up to 128 ms and are not reported.

- **Cause of the outliers.** A CPU profile of the slowest plots put 51% of the time in the checker's `unionArea`: every pair of edges tested, and every edge scanned for every strip. The max-area design hands it up to 27 nested rings of 100 or more vertices. It now sweeps in x order with the same strips and the same arithmetic. All 400 result digests were identical before and after that change.
- **Why the median rose afterwards.** The final tree does more work per plot: each typology is tried in up to three frames, and the envelope computes a stack per height band. The access ruling adds a second regime pick on narrow-road plots for the what-if figures. Together that costs about 8 to 14 ms at the median.
- **Second fix.** B49 as a buffer made every storey a full clip of all edges. Each storey is now cut from its band's base footprint by the road buffers that grew. analyze on the 12-vertex, 60-storey test plot went from about 20 ms to about 10 ms.
- The brief's baseline (12 plots over 150 ms, worst 550 ms) did not reproduce with my generator: I measured 5 to 6 over 150 ms and a worst of 248 to 256 ms. The plot generator is mine, so the two sets differ.

## Decisions

| What | Why | With more time |
|---|---|---|
| M55-41 stays a non-toggleable line tied to B50 (`sameAs`) | The app iterates the toggleable rule list; a new toggle would change the UI under another worker | Make it a rule of its own with its own toggle |
| UNVERIFIED sits on the M55-41 checklist line, not on the rule record | The rule text is confirmed; the outcome is what is not settled. The status sync test stays strict | none |
| A design that does not fit has no volumes | The alternative, a nominal shape, is what left the plot | Fit non-rectangular shapes (L, bar with a bend) to narrow plots |
| Frames along the longest edges, at most three | Covers plots skew to their road at a bounded cost | Search angles, or fit to the footprint's own long axis |
| Simplify above 32 corners | Measured: the designs take over 1 s at 48 jagged corners | Make the rectangle search scale, then raise the limit |
| Eligibility keeps `pass` (false only for FAIL) and adds `result` | Setting `pass` to null would show Fail in the deployed app | Drop `pass` once the app reads `result` |

## Changes other workers should know

- `Design`: `fits: false` with `volumes: []` means "does not fit"; `fits: false` with volumes means a poor fit.
- `EligibilityLine.result` is new; `notChecked` is kept.
- New error code `bad-input`; new warning code `simplified-outline`.
- `analyze().regime` (optional), `RuleCost.buildableDeltaM2`, and `budgets.gfaBindingRuleIds` can now be `['M33-2']`.
- On a low-rise-only plot the eligibility list has no M33-2 line: the building shown is not one the rule applies to. The reason is in `regime.note`.
- Removed: building class `'small-residential'`, `sizeRegime.b50Exempt`, `stoppedBy: 'small-building-limit'`. New: `stoppedBy: 'height-band'`.
- `GEOMETRIC_CHECK_IDS` includes `M55-41`.

## Gaps

- **App text is stale.** `app/src/Results.tsx` line 228 still says the road is taken as a straight line and "errs on the strict side" on a concave plot. That is no longer true. I could not edit `app/`. The engine holds no such text.
- **A second plot side on a wide road is not required to be the same side as the frontage rule's.** The tier uses the longest continuous frontage on roads of that width, as the eligibility line always did.
- **Checker P7 lines keep `pass: true`.** Their `result` is INFO. A UI that colours by `pass` alone will still show them as passing; it should read `result`.
- **Tower and courtyard never fit the demo plot.** They say so. Reviewers will see two "does not fit" cards on the first plot they load.
- **Simplification can move the boundary outwards.** The ruling on plot area assumes simplifying errs inward. It does not always: Douglas-Peucker drops corners on either side, so on a concave stretch the simplified outline can lie up to the stated tolerance outside the drawn one. The warning gives the tolerance and both areas. A fix is to add the tolerance to every setback when an outline is simplified; not done.
- **Rule costs cover the rules that shape the envelope.** The budget switches in the app (P1 and the like) and M33-2 have no stated cost. M33-2 is not switchable in the app.
- **Speed margin.** The p99 is 95 to 113 ms. The worst plot is 111 to 163 ms across runs on a shared machine, so the maximum is not under 150 ms. The time is in generateDesigns (125 to 135 ms of it). The next lever is the what-if regime pick, which the ruling called optional, then the rectangle search in three frames.
- **Random-plot bench only.** No timing of the worker round trip in the browser.
- **Deployment not checked.** I did not load the deployed site after the push to `main`.
- **Timebox.** The brief set 3.5 h. Ten rulings and QA findings arrived mid-task; I did not track the elapsed time.
- `eval/run.mjs` lists `B52(6) + B53` in its rule list for cases that switch rules off. I left it, since changing the runner could change committed outcomes.
