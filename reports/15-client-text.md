# Report 15: client text, and designs that fit the demo plot

## Status

Done, with the gaps at the end. Branch `client-text`. Phase 1 (text) is on `main` at `2bc5ee8`. Phase 2 (designs) is the commit that adds this report. Each push to `main` was a fast-forward after merging `origin/main` and running the engine tests, the eval and an unmodified app build. Nothing in `app/` was edited.

## Tests

- `cd engine && npx vitest run`: 9 files, 175 tests, all pass. `npx tsc --noEmit`: clean. Before this brief: 8 files, 148 tests.
- `cd eval && npm test`: 133 of 140 checks pass. 7 differ by ruling and are listed in `eval/RULINGS.md`. 0 fail without a ruling. No committed expected value changed.
- `cd app && npx tsc -b && npx vite build` on the merged tree, no app edits: both pass. Playwright not run.

## Phase 1: text, before and after

| Item | Before | After |
|---|---|---|
| PK1 clause | `ข้อ ๘๓; ข้อ ๒ (๑๐๑)` | `ข้อ ๘๓; ข้อ ๕ (๑๐๑)` |
| Floor area note | "ASSUMPTION (P3b, UNVERIFIED): FAR counts every roofed floor, parking floors included." | "Assumption, not yet confirmed: the floor area ratio (FAR) counts every roofed floor above ground, parking floors included. No exemption is taken." |
| Parking note | "ASSUMPTION: all required parking is in a basement, outside the GFA shown. Parking floors above ground would count toward FAR (P3b)." | "Assumption, unsourced: all required parking is in a basement, and that basement is left out of the floor area shown. No source says a basement car park is outside FAR. If it counts, or if the parking goes above ground, the floor area limit is reached sooner." |
| Bonus note | "FAR bonus (P6): up to +20% possible, not modelled. The cap shown is the base FAR." | "Bonus floor area: up to +20% is possible for public benefits, not modelled. The limit shown is the base FAR." |
| M33-3, one tower | N/A: "No pair of separate buildings…" | A line of its own, not checked: "6 m fire road all round the building: not checked". The gap line stays and is labelled "Gap between separate buildings, wide enough for the fire road". |
| M33-2 | Two measured lines, no caveat | Two more lines, not checked: "Access road continues to another public road: not checked" and "12 m vacant strip from the road to the building: not checked". The same three appear in `analyze().eligibility` as `NOT_CHECKED`. |
| M33-2 labels | "Access road width (up to 30000 m²)", "Plot frontage on a road ≥ 10 m wide" | "Right of way of the access road (project up to 30,000 m²)", "Plot side on a road with right of way ≥ 10 m" |
| M55-45/46 | CONFIRMED. "Two roads: the engine applies the 2:1 plane of every road edge" | UNVERIFIED. "Two roads: the height limit of every road is applied (stricter than the national rule)". The note says MR 55 art. 45 and 46 are confirmed and the tool does not use their allowance. |
| B50 note | "…RULES.md quotes no Thai text…", later "…M55-41 as the binding line." | "The exemption text is confirmed (bylaw art. 50)… MR 55 has no such exemption; we apply the stricter where both bind. So a small house is shown as exempt from the bylaw setback and is still held to the same distance by the national rule. Which of the two prevails is not settled." The exempt B50 line is now status CONFIRMED; the M55-41 line keeps UNVERIFIED. |
| P4 note | "Confirmed for the BMA summary table. UNVERIFIED against the annex text for ย.10 (2013 plan), and which stations count for the 500 m is not settled." | "The พ.5 (2013 plan) rows are confirmed in the plan text (ข้อ ๒๒). The rows of the other zones are read from the summary table and are UNVERIFIED against their own clauses. The 500 m is measured from the boundary of the station platform (ข้อ ๓๗, confirmed); which stations count is not defined. For office and commercial the size band is taken on the floor area above ground. The law says operating area…" |
| P4, office ≤ 10,000 m² in พ.5 | "UNVERIFIED: no sourced use-table row…" | PASS, "Allowed", from a new `office-small` band. Only พ.5 has the row: RULES.md sources no such row for the other zones, so they stay unverified. |
| Parking, condo | "PK1: units under 60 m² need no parking by use" | "By use: units under 60 m² need no parking. The test is per unit, and every unit is taken at the one size given (40 m²), so no unit counts" |
| Parking, commercial | "PK2: 1 per 60 m², taken on the whole GFA" | "By use: 1 per 60 m² of floor area, assuming a commercial building. A department store would need 1 per 20 m²" |
| M33-1 label | "…extra-large (10,000 m² or more) thresholds" | "…extra-large (10,000 m² or more in total, or on any one floor) thresholds" |
| M33-2 label | "Plot access: 12 m of frontage on a road 10 m wide (18 m over 30,000 m²)" | "Plot access: a 12 m plot side on a road with right of way 10 m (18 m over 30,000 m²)" |
| M33-4 appliesTo | "All edges; storeys from 23 m, or every storey of an extra-large project" | "All edges; the whole building, above and below ground, of a high-rise or extra-large project" |
| Check notes | "Tightest case: volume 0 (building top 30.0 m) to edge 2." | "Tightest case: tower (building top 30.0 m) to edge C." |
| Errors and warnings | "Road width on edge 2…", "Edge 0 has no length…", "Volume 0: …" | "Road width on edge C…", "Edge A has no length…", "Part 1: …" |
| Plain words | "height plane", "B49 plane", "envelope", "binding line" in notes | "height limit from the road", "the building", "the stricter applies". A test fails on "binding", "height plane" and "envelope". |
| FAR, OSR, GFA | "Floor area ratio (FAR) by zone", "Efficiency (saleable ÷ GFA)" | "Floor area ratio (FAR): total floor area ÷ plot area, by zone", "Open space ratio (OSR): open ground as a percent of total floor area", "Efficiency (saleable area ÷ gross floor area)" |

Other Phase 1 changes:

- **INFO lines.** `CheckLine.pass` is `boolean | null`: null for INFO, false for FAIL, true for PASS and N/A. A line for a requirement the checker does not measure also carries `notChecked: true`. The M33-1 lines are INFO with a measured value and no `notChecked`.
- **Unmodelled zone.** `analyze()` returns `{ status: 'invalid', errors: [unknown-zone], refusal: { kind: 'zone-not-modelled', zone, note } }`. For ส the note is "ส (2013 plan) is not modelled. This tool models zones ย.5, …, พ.5 of the 2013 plan, so it shows no floor area limit, no buildable volume and no designs for this plot." `generateDesigns` and `ruleCosts` return nothing.
- **No cap.** `areaStatement.farAllowed` and `budgets.farAllowed` are null when P1 and M33-5 are both off. With P1 off alone it is 10 (M33-5).
- **Low-rise-only plots** list one M33-2 line, FAIL, with the reason: "No road here has a right of way ≥ 10 m (widest 6 m). The building shown is kept under 23 m and 10,000 m², where this rule does not apply".
- **Volume names.** `Volume.name` is optional. Designs pass "tower", "podium 1", "slab 2", "wing 1", "tier 3". An unnamed volume is "part 1", "part 2".
- **Eval.** `run.mjs` maps the spaced id `B52(6) + B53` to the engine's; rows 6d and 8 now pass on their committed values and no other row moved. `RULINGS.md` holds the seven rows that differ by ruling, and `run.mjs` reads it: a listed row must fail with the recorded value, or the run exits with an error.

## Phase 2: the demo plot

`research/demo-plot.geojson`, พ.5 (2013 plan), condo, road on edge I at 31 m. Plot 2,492 m², cap 24,918 m².

| Typology | Fits | GFA, m² | Storeys | Pass | Outside the plot |
|---|---|---|---|---|---|
| Tower on podium (slender) | yes | 10,022 | 30 (97.3 m) | yes | 0 m |
| Twin slabs | yes | 15,442 | 29 (94.1 m) | yes | 0 m |
| Courtyard (L-shape) | yes | 8,822 | 12 (39.7 m) | yes | 0 m |
| Max floor area | yes | 24,918 | 25 (81.3 m) | yes | 0 m |

Before: the tower and the courtyard did not fit, twin slabs 16,544 m² at 35 storeys, max 24,918 m².

- **Tower.** Plate 29.6 × 9.9 m along edge K, with a 3-storey podium in two pieces. Roads on edge K at 12 m: 4,360 m², 11 storeys, passes. Edge A at 12 m: 8,428 m², 28 storeys, passes.
- **Courtyard.** A wing 76.6 × 8.8 m with a return wing reaching 7.1 m past one end. Edge K at 12 m: 7,995 m², 11 storeys. Edge A at 12 m: 8,442 m², 11 storeys. Both pass.
- **Twin slabs** dropped from 35 to 29 storeys because the typology is kept lower than the tower, and there is now a tower.

How the adapted forms work:

- They are tried only where the usual form fits in no frame. On the 400-plot bench no tower or courtyard that fitted before changed. 86 towers and 51 courtyards that did not fit now fit and pass. Twin slabs changed on 13 plots, for the reason above. No design has a volume outside its plot or a geometric FAIL.
- An adapted form that the checker fails is not drawn. It comes back with `fits: false`, no volumes and the reason, naming the failed lines. On the bench this was 5 designs, all failing the use rules (P4, P7), which no shape can fix.
- The slender plate is at least 12 m long, at least the 3 m usable width, and at most three times as long as it is wide. The tower is at most ten times as tall as its narrow side. All three are design assumptions, listed in `DESIGN_ASSUMPTIONS`.
- The open courtyard is a spine wing with a return at one end (L) or both (U). A return reaches at least 6 m past the spine. The design's `name` and `summary` say which shape it is; the id stays `courtyard`.

**Max floor area follows the budget (QA).** `generateDesigns` took its target from min(max GFA, zone FAR × plot). It now takes `budgets.maxGfaM2`, and what the envelope holds when that is infinite. Demo plot with P1 and M33-5 off: 49,462 m² on 71 storeys against an envelope of 50,128 m² (was 24,918). The open-space rules hold it under the envelope. The checker has no switches, so that design's checklist fails P1 and M33-5 and `summary.pass` is false. Its last note says so: "You switched off P1 and M33-5, so this design goes past those floor area limits. The checklist still tests every rule and shows the failure." With both off the tower and the courtyard read as a poor fit, since they hold under a quarter of 50,128 m².

**Speed.** Same bench as report 09, 5 passes, same machine and session: before p50 26.2, p99 92.7, max 110 ms; after p50 27.8, p99 94.3, max 122 ms. None over 150 ms. The demo plot is not in the bench; one cold call of `generateDesigns` on it took 200 to 250 ms, not measured warm. The first version of the L and U search took the p99 to 190 ms; it now tries the eight longest spines only.

## Decisions

| What | Why | With more time |
|---|---|---|
| Unmeasured checker lines are `result: 'INFO'` with `notChecked: true`, not a new `'NOT_CHECKED'` result | The app's `LineResult` has no such value, so a new one breaks `adapter.ts` | Add the result once the app's type has it |
| `EligibilityLine.pass` unchanged | `Results.tsx` reads `!e.pass` as fail, so null would show every unchecked line as a failure and still compile | Drop `pass` once the app reads `result` |
| The zone refusal rides on `status: 'invalid'` | A new status would break the app's narrowing | A status of its own |
| M55-45/46 is UNVERIFIED on the rule record | The row states the tool's choice, which RULES C5 marks unverified. `research/rules.json` says CONFIRMED for the MR text, so the status-sync test has one named exception | Split the row: the MR text, and the tool's choice |
| The podium stays 6 m from every boundary | The brief asked for the podium on the low-rise setbacks. A podium joined to a tower is one building, and M33-4 holds the whole of a high-rise to 6 m, so the checker fails it | none |
| With a cap switched off, the max floor area design goes past it and the checker's FAIL stands | QA asked for the target to follow the budget. Only the checker decides pass (DECISIONS), so the search accepts a design whose only failures are switched-off caps and leaves the verdict alone. The card will read as failing two checks | Give the checker the switches, so the line reads "switched off" |
| `npm test` in `eval/` exits 0 when every failing row is listed in `RULINGS.md` with its recorded value | So a new, unexplained failure is the only thing that turns the run red. The summary line still gives 133 of 140 and the 7 | none |
| Rule IDs stay in notes where they cite a rule, such as "(M33-4)" | The brief's test bans internal names and P3b, not rule IDs, and standing order 14 keeps IDs visible | Move every ID out of prose into a field |

## App changes needed (gm-builder-2)

None is needed for the build. These make the app show what the engine now says:

1. `design-ui/Checklist.tsx`: an INFO line with `notChecked` reads "Not checked"; an INFO line without it (M33-1, an exempt B50, a switched-off cap) reads "Info". `adapter.ts` must copy `notChecked` to `FindingLine`.
2. `Results.tsx`: when `result.status === 'invalid'` and `result.refusal` is set, show `refusal.note` as the zone message.
3. `design-ui/AreaStatement.tsx` line 8: the GFA definition still says "after any exemptions the rules allow". The engine takes none and its notes say so.
4. The cards can show `design.name` as is: it is now "Tower on podium (slender)" or "Courtyard (L-shape)" where the adapted form was used.

## Gaps

- **Two more eval rows differ by ruling.** Cases 6 and 13 expected "M33-2 does not fail" on a low-rise-only plot. The brief asks for a failing M33-2 line there, so both rows now fail and are in `RULINGS.md`. The pass count is 133 of 140, as before, because the two harness rows now pass.
- **The L on the demo plot is thin.** Its return wing is 8 m wide and reaches 7.1 m. It is an L by the rule set here, and a reviewer may read it as a bar.
- **The slender tower is close to a slab.** 29.6 × 9.9 m on 30 storeys. The slenderness limit of ten is my assumption, not a source.
- **Switched-off rules other than the two caps** are not honoured by the designs: they are placed against every setback.
- **Tiny tiers in the max floor area design.** With the road on edge K the stack has tiers of 0 to 7 m². They were there before this brief and pass the checker. Not fixed.
- **P4 for พ.5 cites one clause string** for the rule, "Use table and legend 1–3; ข้อ ๒๒ (๘) (๙) (๑๐) for พ.5". The Thai quote shown is still the legend, not the clause.
- **The open-courtyard search is bounded**: eight spines, six returns per end. Two bench plots that fitted an L under the full search do not under the bounded one.
- **Deployment not checked.** I did not load the deployed site after either push.
