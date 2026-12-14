# Report 06: independent accuracy eval

## Status

Done. Of the 97 checks pre-registered in the expected-values commit, 94 pass (96.9%), over 19 runs on 8 cases. With the one post-hoc check (8b) added after the first run, 94 of 98 pass (95.9%).

There are two disagreements. The first is a known deviation of the engine from RULES.md: B50's small-residential exemption is not encoded, so the checker fails buildings RULES.md exempts. Reports/03-engine.md records this as a deliberate decision. It produces three failed rows (8 twice, 8b once). The second is an eval tolerance error. A 0.09 m² arc-discretisation difference per storey adds up across the storeys that keep the arc. Every other number, including every footprint, height, GFA, open-space budget and categorical result, matches the hand derivation to 4 decimals.

- Branch `eval`. Expected values were committed in `355036e815731be678d834082d5a0a9629d9cb2d` before the engine was run or any implementation file was read.
- The engine under test is the `engine/` tree at `b9ab1de`, which is also the engine on `origin/main` at `a0f0695` (merged before the final run).

## What I ran

- `cd eval && npm install && npm test` (tsx runs `eval/run.mjs`). It prints the table and exits 1 because three rows fail. `npx tsx run.mjs --md` prints the markdown table below.
- `engine/` needs `npm ci` first. The engine is TS source with extensionless imports, so plain `node --test` cannot load it. That is why the runner uses tsx.
- Plots are written in local metres from an origin at UTM 47N (EPSG:32647) E 665000, N 1518000, and inverse-projected to lon/lat with proj4. PLAN §5 fixes UTM 47N as the engine's frame, so areas round-trip exactly. Plot area is the first check of the cases that test areas.

## How the expected values were derived

`eval/expected.mjs` holds every case, its input, the expected value, the tolerance and a one-line derivation naming the rule IDs. Closed-form formulas compute the per-storey values: axis-aligned rectangles cut by B49 planes, plus an exact quarter-disc integral for the L-shape's reflex corner. `eval/expected.json` is the literal snapshot from that commit. The file imports nothing from the engine and does not use the exported `RULES` or `ZONES`. Every law number is typed from RULES.md.

Modelling choices I pinned before running (none of them are law):

- Floors are 4.5 m ground and 3.2 m typical. Storey k's top is z_k = 4.5 + 3.2(k − 1), and setbacks and the B49 plane are judged at z_k (PLAN §5).
- A storey is usable when a 3 m circle fits and it has at least 30 m². The first unusable storey ends the envelope.
- The `sizeRegime` assumption is pinned to `extra-large` where FAR × plot ≥ 10,000 m² (cases 1 to 5), so M33-4's 6 m applies on every edge at every storey. It is pinned to `standard` in case 6. Case 1c checks separately that `auto` resolves to extra-large.
- Side distances follow PLAN §5's per-height-class steps (2 / 3 / 6 m). B50 is applied per building. Its exemption is judged on the whole building.
- Case 1's road is on the 40 m edge.
- P2 multiplies the GFA cap. In cases 1 to 5 the envelope exceeds the cap, so this choice changes nothing.
- B49 uses `2 × (distance to the plot road edge + ROW)`. C5 takes the minimum over road edges.

## Results

| case | check | expected | actual | abs | rel | verdict |
|---|---|---|---|---|---|---|
| 1 | plot area | 2400 | 2400 | 0.0000 | 0.000% | PASS |
| 1 | status | ok | ok |  |  | PASS |
| 1 | max GFA | 24000 | 24000 | 0.0000 | 0.000% | PASS |
| 1 | FAR cap (P1) | 24000 | 24000 | 0.0000 | 0.000% | PASS |
| 1 | storey 1 footprint | 1344 | 1344 | 0.0000 | 0.000% | PASS |
| 1 | storey 20 footprint | 933.8 | 933.8 | 0.0000 | 0.000% | PASS |
| 1 | storey 38 footprint | 127.4 | 127.4 | 0.0000 | 0.000% | PASS |
| 1 | B49 first cutting storey | 11 | 11 | 0.0000 | 0.000% | PASS |
| 1 | envelope height | 122.9 | 122.9 | 0.0000 | 0.000% | PASS |
| 1 | storey count | 38 | 38 | 0.0000 | 0.000% | PASS |
| 1 | envelope floor area (sum of slabs) | 33941.6 | 33941.6 | 0.0000 | 0.000% | PASS |
| 1 | achievable GFA | 24000 | 24000 | 0.0000 | 0.000% | PASS |
| 1 | storey reaching cap | 20 | 20 | 0.0000 | 0.000% | PASS |
| 1 | open space P2 | 720 | 720 | 0.0000 | 0.000% | PASS |
| 1 | open space B52(1)/(2) | 720 | 720 | 0.0000 | 0.000% | PASS |
| 1 | open space M55-33 | 403.2 | 403.2 | 0.0000 | 0.000% | PASS |
| 1 | required open space | 720 | 720 | 0.0000 | 0.000% | PASS |
| 1 | max ground coverage | 1680 | 1680 | 0.0000 | 0.000% | PASS |
| 1 | road edge demand, storey 1 | 6 | 6 | 0.0000 | 0.000% | PASS |
| 1 | extra-large regime | true | true |  |  | PASS |
| 1b | road edge demand, storey 1 | 1.2 | 1.2 | 0.0000 | 0.000% | PASS |
| 1b | road edge demand names B50 | yes | yes |  |  | PASS |
| 1c | auto resolves to extra-large | true | true |  |  | PASS |
| 1c | storey 1 footprint | 1344 | 1344 | 0.0000 | 0.000% | PASS |
| 2 | storey 1 footprint | 1344 | 1344 | 0.0000 | 0.000% | PASS |
| 2 | B49 first cutting storey | 23 | 23 | 0.0000 | 0.000% | PASS |
| 2 | storey 30 footprint | 989.8 | 989.8 | 0.0000 | 0.000% | PASS |
| 2 | envelope height | 161.3 | 161.3 | 0.0000 | 0.000% | PASS |
| 2 | envelope floor area (sum of slabs) | 49128.8 | 49128.8 | 0.0000 | 0.000% | PASS |
| 2 | max GFA | 24000 | 24000 | 0.0000 | 0.000% | PASS |
| 2 | storey reaching cap | 18 | 18 | 0.0000 | 0.000% | PASS |
| 2 | road edge demand, storey 1 | 6 | 6 | 0.0000 | 0.000% | PASS |
| 2b | road edge demand, storey 1 | 2 | 2 | 0.0000 | 0.000% | PASS |
| 3 | max GFA | 19200 | 19200 | 0.0000 | 0.000% | PASS |
| 3 | GFA binding rule is P1 only | P1 | P1 |  |  | PASS |
| 3 | storey 1 footprint | 1344 | 1344 | 0.0000 | 0.000% | PASS |
| 3 | envelope height | 122.9 | 122.9 | 0.0000 | 0.000% | PASS |
| 3 | storey reaching cap | 15 | 15 | 0.0000 | 0.000% | PASS |
| 3 | open space P2 | 768 | 768 | 0.0000 | 0.000% | PASS |
| 3 | required open space | 768 | 768 | 0.0000 | 0.000% | PASS |
| 3 | open space binding | P2 | P2 |  |  | PASS |
| 3 | max ground coverage | 1632 | 1632 | 0.0000 | 0.000% | PASS |
| 3 | P4 condo | pass | pass |  |  | PASS |
| 3b | P4 commercial > 10,000 m2 | fail | fail |  |  | PASS |
| 3c | P4 hotel > 80 rooms | pass | pass |  |  | PASS |
| 4 | storey 1 footprint | 1344 | 1344 | 0.0000 | 0.000% | PASS |
| 4 | B49 first cutting storey | 11 | 11 | 0.0000 | 0.000% | PASS |
| 4 | storey 15 footprint | 1157.8 | 1157.8 | 0.0000 | 0.000% | PASS |
| 4 | storey 25 footprint | 439.8225 | 439.8225 | 0.0000 | 0.000% | PASS |
| 4 | envelope height | 106.9 | 106.9 | 0.0000 | 0.000% | PASS |
| 4 | envelope floor area (sum of slabs) | 29209.3375 | 29209.3375 | 0.0000 | 0.000% | PASS |
| 4 | road edge 3 demand, storey 1 | 6 | 6 | 0.0000 | 0.000% | PASS |
| 5 | plot area | 2700 | 2700 | 0.0000 | 0.000% | PASS |
| 5 | max GFA | 27000 | 27000 | 0.0000 | 0.000% | PASS |
| 5 | storey 1 footprint (reflex arc) | 1411.7257 | 1411.6346 | 0.0911 | 0.006% | PASS |
| 5 | storey 11 footprint | 1399.7257 | 1399.6346 | 0.0911 | 0.007% | PASS |
| 5 | storey 23 footprint (B49 inside the arc band) | 516.8085 | 516.7605 | 0.0480 | 0.009% | PASS |
| 5 | storey 30 footprint | 312.3 | 312.3 | 0.0000 | 0.000% | PASS |
| 5 | envelope height | 122.9 | 122.9 | 0.0000 | 0.000% | PASS |
| 5 | envelope floor area (sum of slabs) | 30615.2835 | 30613.1882 | 2.0953 | 0.007% | FAIL |
| 5 | required open space | 810 | 810 | 0.0000 | 0.000% | PASS |
| 6 | max GFA | 6000 | 6000 | 0.0000 | 0.000% | PASS |
| 6 | road edge demand, storey 1 | 3 | 3 | 0.0000 | 0.000% | PASS |
| 6 | road edge demand names B50 | yes | yes |  |  | PASS |
| 6 | storey 1 footprint | 360 | 360 | 0.0000 | 0.000% | PASS |
| 6 | storey 3 footprint | 264 | 264 | 0.0000 | 0.000% | PASS |
| 6 | storey 6 footprint | 256.5 | 256.5 | 0.0000 | 0.000% | PASS |
| 6 | storey count | 6 | 6 | 0.0000 | 0.000% | PASS |
| 6 | envelope height | 20.5 | 20.5 | 0.0000 | 0.000% | PASS |
| 6 | M33-2 does not fail the envelope | not-fail | not-fail |  |  | PASS |
| 6b | high-rise | true | true |  |  | PASS |
| 6b | M33-2 result | FAIL | FAIL |  |  | PASS |
| 6b | M33-4 result | FAIL | FAIL |  |  | PASS |
| 6c | B50 result | FAIL | FAIL |  |  | PASS |
| 6d | B50 result | PASS | PASS |  |  | PASS |
| 6d | M55-50 result | PASS | PASS |  |  | PASS |
| 6d | B52(6) + B53 result | FAIL | FAIL |  |  | PASS |
| 6d | GFA | 1110 | 1110 | 0.0000 | 0.000% | PASS |
| 7 | status | invalid | invalid |  |  | PASS |
| 7 | error code | self-intersection | self-intersection |  |  | PASS |
| 7b | status | no-buildable-area | no-buildable-area |  |  | PASS |
| 7c | status | invalid | invalid |  |  | PASS |
| 7c | error code | too-few-points | too-few-points |  |  | PASS |
| 7d | status | invalid | invalid |  |  | PASS |
| 7d | error code | no-road-edge | no-road-edge |  |  | PASS |
| 8 | GFA | 966 | 966 | 0.0000 | 0.000% | PASS |
| 8 | FAR | 1.61 | 1.61 | 0.0000 | 0.000% | PASS |
| 8 | height | 10.9 | 10.9 | 0.0000 | 0.000% | PASS |
| 8 | high-rise | false | false |  |  | PASS |
| 8 | open space provided | 278 | 278 | 0.0000 | 0.000% | PASS |
| 8 | open space required | 180 | 180 | 0.0000 | 0.000% | PASS |
| 8 | open space binding includes B52(1)/(2) | yes | yes |  |  | PASS |
| 8 | B50 not failed (small-building exemption) | not-FAIL | FAIL |  |  | FAIL |
| 8 | M55-50 result | PASS | PASS |  |  | PASS |
| 8 | B52(6) + B53 result | PASS | PASS |  |  | PASS |
| 8 | M33-2 not failed | not-FAIL | not-FAIL |  |  | PASS |
| 8 | overall pass | true | false |  |  | FAIL |
| 8b | B50 not failed (exempt under both readings) | not-FAIL | FAIL |  |  | FAIL |

94/98 checks pass (95.9%)

`abs` and `rel` are the absolute and relative error. The tolerances are 0.5 m² for areas, 0.05 m for distances and heights, 0.001 for FAR, exact for storey numbers and categories.

## Disagreements and verdicts

### 1. Cases 8 and 8b: B50 exemption not encoded (known engine deviation from RULES.md; 3 rows)

Case 8 is a 20 × 30 m plot on an 8 m road in ย.10 (2013 plan). The building is a condo of 3 floors, 10.9 m and 966 m², placed 1.5 m from the road line. RULES.md B50 reads: "Exempt: residential buildings ≤ 3 floors or ≤ 10 m **and** ≤ 1,000 m²." The checker reports `B50 FAIL required 2 measured 1.5`, using the < 10 m band (6 m from the centre line), and `summary.pass` is false. Every other line passes.

Case 8's building is exempt only through the "≤ 3 floors" limb, because it is 10.9 m. RULES.md B54 resolves a floors-or-metres "or" the stricter way, and under that reading case 8 is not exempt and the engine is right. So I added case 8b after the first run, labelled POST-HOC in `expected.mjs`. It uses the same footprint at 9.6 m with 3 floors, which is exempt under either reading. The engine still reports B50 FAIL (required 2, measured 1.5). That settles it: the engine does not apply the exemption at all.

Verdict: engine bug against RULES.md, and a known one. Reports/03-engine.md lines 163 and 190 record "The exemption for small residential buildings is not applied" as a deliberate stricter choice. Its reason is that "the three building types here are all in the list of buildings B50 covers", but the exemption is about small residential buildings, which a condo is. `engine/src/rules.ts:91` carries the same note as a statusNote. The error is conservative, because it never passes an illegal building, but it fails a legal small condo. One ambiguity remains. RULES.md quotes no Thai text for the exemption, so whether "residential" covers อาคารอยู่อาศัยรวม (condo) is not settled by a primary source.

Minimal repro (case 8b; lon/lat are the UTM 47N metres above, inverse-projected):

```js
check({
  plot: [[100.525959456,13.726496684],[100.526144374,13.726495541],[100.526146128,13.72676671],[100.525961209,13.726767853]],
  roads: [{ edgeIndex: 0, rowWidthM: 8 }], zone: 'ย.10', buildingType: 'condo',
  volumes: [{ polygon: [[100.525987281,13.726510071],[100.526116724,13.726509271],[100.526118069,13.726717168],[100.525988626,13.726717968]],
    baseZ: 0, topZ: 9.6, floors: 3 }] })
// lines: B50 FAIL required 2 measured 1.5. RULES.md B50: residential, 3 floors, 9.6 m, 966 m2, so exempt.
```

Or run `cd eval && npm test` and read rows 8 and 8b.

### 2. Case 5: L-shape envelope floor area off by 2.10 m² (eval tolerance error; 1 row)

Expected 30,615.28 m², got 30,613.19 m² (`budgets.envelopeAreaM2`). Every storey's footprint is within tolerance. Storeys 1 to 22 keep the full quarter arc at the reflex vertex (radius 6 m round (30,30)), and each is 0.0911 m² low (storey 1: 1,411.7257 expected, 1,411.6346 actual). On storeys 23 to 25, B49 cuts into the arc band, so less arc is left and the shortfall is smaller (storey 23: 0.048 m²). From storey 26 the arc is gone and the areas are exact. 22 × 0.0911 plus the three partial storeys accounts for the whole 2.10 m².

The cause is confirmed in code. `engine/src/envelope/footprint.ts` draws each round cap with `CAP_SEGMENTS = 16` per semicircle, circumscribed. That is 8 segments per quadrant, and a circumscribed 8-segment quarter arc of radius 6 has 36 × (8 tan(π/32) − π/4) = 0.0911 m² more area than the true arc. That is exactly the per-storey shortfall, in the safe direction. My error was applying the per-area tolerance (0.5 m²) unchanged to a sum of 38 storeys. I have not changed the expected value or the tolerance in `expected.mjs`. The row stays FAIL, and this is the explanation.

Repro: L ring in local metres (0,0) (60,0) (60,30) (30,30) (30,60) (0,60), which is lon/lat [[100.525959456,13.726496684],[100.526514211,13.726493255],[100.526515965,13.726764424],[100.526238587,13.726766139],[100.526240341,13.727037308],[100.525962963,13.727039022]]. Road `{ edgeIndex: 0, rowWidthM: 12 }`, zone พ.5, condo, `assumptions.sizeRegime: 'extra-large'`. Then `analyze(...).budgets.envelopeAreaM2` is 30,613.19, against an exact 30,615.28.

### Agreements worth noting

The engine matches the hand derivation exactly on all of these:

- The B49 start storey (11 at 12 m ROW, 23 at 30 m ROW).
- The envelope heights (122.9, 161.3, 106.9, 20.5 m).
- C5's minimum over two roads.
- B50 measured from the centre line on a 6 m road (3 m from the plot line, with the 2.5 m volume failing and the 3.0 m volume passing).
- The B50 bands with M33-4 off (1.2 m at 12 m ROW, 2 m at 30 m ROW).
- The three open-space denominators and their tie in พ.5 (2013 plan) at full FAR.
- The P4 bands in ย.10 (2013 plan).
- M33-2 failing a high-rise on a 6 m road, and not applying to the narrow plot's 20.5 m envelope.
- The four rejection paths.

## Decisions made

- Rule edges were pinned through `sizeRegime` rather than left on `auto`, so the expectations rest on RULES.md and not on the engine's regime logic. One case (1c) tests `auto` directly.
- The case 5 FAIL stays in the table instead of being retuned after the actuals were seen. The brief forbids silent adjustment. With more time I would add a per-storey-count tolerance for summed areas, committed separately and labelled as a post-hoc correction.
- Case 8 runs through `check()` instead of `analyze()`, because the exemption is a whole-building question and `check()` takes a finished building. The brief asks for 3 floors, and `check()` gives that building directly.

## Deviations and disclosure

- My command that pulled the exported types out of the engine (an awk script over `analyze.ts`, `eligibility.ts`, `envelope/distances.ts` and `checker/*.ts`) also printed a few non-exported lines. These were the checker's measuring tolerances (`LENGTH_TOL_M` and others), the private `Solid` and `Resolved` interfaces, `TIE_M2`, and the names and signatures of exported helper functions. I saw no function bodies. None of those lines bears on an expected value.
- After the expected-values commit, I read the engine only to explain disagreements. That meant a grep of `engine/src/rules.ts` for "exempt", a grep of `engine/src/envelope/footprint.ts` for the cap segment count, and the exemption lines of `reports/03-engine.md`.
- Case 8b was added after the first run and is labelled POST-HOC in `expected.mjs`. Pass rates are given both with and without it.

## Open questions

- B50 exemption scope (disagreement 1): does "residential" include condos (อาคารอยู่อาศัยรวม)? This needs the Thai text of bylaw art. 50's exemption clause.
- B50 per storey versus per building. I applied it to the whole building. The engine agrees on every case here, but no case separates the two readings for the envelope.

## Follow-ups for the orchestrator

1. Route disagreement 1 to the engine owner. Either encode the B50 exemption in `check()`, or report the line as "exemption not modelled" rather than FAIL. Whether `analyze()` is affected for small plots was not tested here.
2. Optionally have the eval scale its area tolerance by the number of storeys summed.
