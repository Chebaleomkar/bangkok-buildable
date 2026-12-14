# Eval rows that differ by ruling

The expected values in `expected.mjs` were written before the engine ran and are never edited. After they were committed, the orchestrator made rulings that change what the engine should return for seven of them. Those rows still fail against the committed values. This file lists each one, so a reader can tell a row that differs by ruling from a defect.

`run.mjs` reads the table below. A failing row listed here, with the actual value recorded here, is printed as `RULING` and counted apart. A row that fails with a different value, or a listed row that passes, is printed as `FAIL` or `STALE` and the run exits with an error. Nothing is hidden: the summary line gives all three counts.

| Case | Check | Committed | Actual | Ruling | Source |
|---|---|---|---|---|---|
| 1b | road edge demand, storey 1 | 1.2 | 2 | The clear space round a building (B55) is set by the height of the whole building. This building is over 15 m, so every storey keeps 2 m, which is more than the 1.2 m road setback (B50) the case expected. | Brief 09, ruling 2; `reports/09-hardening.md` |
| 1b | road edge demand names B50 | yes | no | Same cause: B55 sets the distance on the road edge, not B50. | Brief 09, ruling 2 |
| 6 | storey 1 footprint | 360 | 264 | The side distance (M55-50, B54) is set by the height of the whole building. The building is 20.5 m tall, so storey 1 keeps 3 m from the sides, not 2 m: 6 × 44 = 264. Case 10 expects 264 and passes. | Brief 09, ruling 2 |
| 6 | M33-2 does not fail the envelope | not-fail | fail | A plot whose roads rule out a high-rise still lists the access rule (M33-2) as a failing line with the reason, so the eligibility list agrees with the low-rise limit shown. The building shown is under 23 m and 10,000 m² and does not itself break the rule. | Brief 15, "Low-rise-only plots"; `DECISIONS.md` access ruling |
| 8 | B50 not failed (small-building exemption) | not-FAIL | FAIL | The small-residential exemption is read strictly: at most 3 floors and at most 10 m and at most 1,000 m². The building is 10.9 m tall, so it is not exempt and the road setback fails. The bylaw text says "3 floors or 10 m"; the strict reading is the tool's choice. | `DECISIONS.md` "The B50 small-building exemption applies only if…" |
| 8 | overall pass | true | false | Follows from the row above. | Same |
| 13 | M33-2 does not fail | not-fail | fail | Same as case 6: the low-rise-only plot lists M33-2 as a failing line with the reason. | Brief 15, "Low-rise-only plots" |

## Harness fix

Cases 6d and 8 look one rule up as `B52(6) + B53`. The engine's id is `B52(6)+B53`, so both rows read "absent" and failed. `run.mjs` now maps the spaced id to the engine's id, in the lookups and in the list of rules a case leaves enabled. Both rows pass with their committed expected values (FAIL and PASS). No other row changed.
