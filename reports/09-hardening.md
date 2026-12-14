# Report 09: engine hardening

## Status

Done, with the gaps listed at the end. Branch `hardening`. The code head is `b007084`; the commit that adds this report follows it. `main` was fast-forwarded to `01fbf1f` with the two P0 fixes (designs outside the plot, B49 on concave plots) after the engine tests, the eval and an unmodified app build passed on the merged tree.

Scope written: `engine/`, `eval/` (new cases only) and this file. Nothing in `app/` or `research/` was edited.

## Tests

- `cd engine && npx vitest run`: 8 files, 138 tests, all pass. `npx tsc --noEmit`: clean. Before this brief: 7 files, 107 tests.
- `cd app && npx tsc -b && npx vite build` on the merged tree, with no app edits: both pass. Playwright was not run.
- `cd eval && npm test`: 117 of 124 checks pass (94.4%). Before this brief: 94 of 98. No committed expected value was changed (`git diff origin/main -- eval/expected.*` has 0 removed lines). 26 new checks, ids 9 to 12b, all pass.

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
| Final tree, run 1 | 27.3 | 58.3 | 71.9 | 87.9 | 116.3 | 30.9 | 0 | 2 |
| Final tree, run 2 | 29.7 | 60.9 | 71.9 | 93.0 | 147.4 | 33.1 | 0 | 1 |
| Final tree, one raw pass | 29.6 | 65.7 | 77.9 | 111.0 | 145.4 | 34.3 | 0 | 6 |

Histogram, plots per band (0–10, 10–25, 25–50, 50–100, 100–150, 150–300 ms): before 38, 200, 114, 37, 6, 5; final run 1: 44, 128, 165, 61, 2, 0.

The target, p99 under 150 ms, is met: 88 to 93 ms, 111 ms on a single raw pass. All 400 plots return, none throws, 1,600 designs.

- **Cause of the outliers.** A CPU profile of the slowest plots put 51% of the time in the checker's `unionArea`: every pair of edges tested, and every edge scanned for every strip. The max-area design hands it up to 27 nested rings of 100 or more vertices. It now sweeps in x order with the same strips and the same arithmetic. All 400 result digests were identical before and after that change.
- **Why the median rose afterwards.** The final tree does more work per plot: each typology is tried in up to three frames, and the envelope computes a stack per height band. That costs about 9 ms at the median and is the price of the P0 fix.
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
- Removed: building class `'small-residential'`, `sizeRegime.b50Exempt`, `stoppedBy: 'small-building-limit'`. New: `stoppedBy: 'height-band'`.
- `GEOMETRIC_CHECK_IDS` includes `M55-41`.

## Gaps

- **App text is stale.** `app/src/Results.tsx` line 228 still says the road is taken as a straight line and "errs on the strict side" on a concave plot. That is no longer true. I could not edit `app/`. The engine holds no such text.
- **Checker P7 lines keep `pass: true`.** Their `result` is INFO. A UI that colours by `pass` alone will still show them as passing; it should read `result`.
- **Tower and courtyard never fit the demo plot.** They say so. Reviewers will see two "does not fit" cards on the first plot they load.
- **Simplification can move the boundary outwards.** Douglas-Peucker drops corners on either side, so a simplified outline can lie up to the stated tolerance outside the drawn one. The warning gives the tolerance and both areas.
- **Speed margin.** The worst plot is 116 to 147 ms across runs, close to 150 ms. The p99 has room; the maximum does not.
- **Random-plot bench only.** No timing of the worker round trip in the browser.
- **Deployment not checked.** I did not load the deployed site after the push to `main`.
- **Timebox.** The brief set 3.5 h. Four rulings and QA findings arrived mid-task; I did not track the elapsed time.
- `eval/run.mjs` lists `B52(6) + B53` in its rule list for cases that switch rules off. I left it, since changing the runner could change committed outcomes.
