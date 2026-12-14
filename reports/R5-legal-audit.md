# R5: legal-accuracy audit of what the tool tells clients

Read-only. Compared `engine/src/rules.ts`, `eligibility.ts`, `checker/check.ts`, `designs/statement.ts`, `designs/market.ts`, `analyze.ts` text, and the app strings (`Results.tsx`, `Inputs.tsx`, `zone.ts`, `plotModel.ts`, `design-ui/Checklist.tsx`, `AreaStatement.tsx`, `DesignCards.tsx`) against `RULES.md` and its sources. The deployed bundle at https://bangkok-buildable-delta.vercel.app carries the same strings (checked by searching the built JS). I could not drive the live app past its empty state: "Load demo plot" never enabled in the bridge browser tab (probably no map context there), so what follows is from source and the bundle, not from clicking through.

Severity: **wrong** = states something the law does not say; **misleading** = true-ish but a client would read it wrongly; **stale** = out of date after my R3/R4 work; **leak** = internal file or rule-ID text shown to a client; **jargon**; **fine** = checked, matches.

## Wrong

| # | Rule | Tool says | Law / source says | Fix |
|---|---|---|---|---|
| 1 | PK1 clause cite (`rules.ts` PK1) | `ข้อ ๘๓; ข้อ ๒ (๑๐๑)` | "Large building" is defined in bylaw **art. 5 (101)**, not art. 2 (art. 2 is the commencement clause). corrections.md #21. | Cite `ข้อ ๕ (๑๐๑)`. |

## Misleading

| # | Rule / place | Tool says | Law / source says | Fix |
|---|---|---|---|---|
| 2 | M33-3 line, single building (`check.ts` m333) | A tower alone on a plot gets "Not applicable: no pair of separate buildings…". | M33-3 binds every high-rise: an uncovered road with a carriageway ≥ 6 m **all round the building** (ข้อ ๓). With one building the line reads as "no requirement". | Show INFO "6 m paved fire road all round: not modelled" instead of N/A. The 6 m setback from M33-4 gives the space, not the road. |
| 3 | M33-2 lines | Frontage ≥ 12 m on a road with ROW ≥ 10 m (≥ 18 m over 30,000 m²). No caveat. | Also: the road must run on **continuously** to join another public road of that width, and a strip ≥ 12 m wide must stay vacant from the road to the building (ข้อ ๒). Neither is checked or disclosed, though P7 discloses its equivalent. | Add two INFO "not checked" lines like P7's. |
| 4 | `AreaStatement` definition of GFA | "the floor area that counts toward the FAR limit, **after any exemptions the rules allow**" | The tool applies no exemption. The ruling (and the plan's FAR definition) counts every roofed floor. I found no exemption in the plan except bonus public parking (P3b). | "Floor area of every roofed floor above ground. The tool takes no exemptions." |
| 5 | `AreaStatement` definition of built-up area, and `statement.ts` note | Basement car park is "a part that does not count toward GFA". Note: "all required parking is in a basement, outside the GFA shown." | No source says a basement car park is outside FAR. The plan's definition lists no exempt floors, and the ruling says every roofed floor counts, parking included. The tool's own FLOOR_AREA_BASIS_NOTE says the same thing, so the page contradicts itself. | Say it is an assumption (unsourced), and that if basements count the cap is reached sooner. Do not state it as fact in the definition. |
| 6 | `DesignCards` | "Passes every check" | Cards pass with checks marked INFO ("not checked": P2b planting, P7 connecting roads and distance, M33-8, M33-3 fire road, B52(6) internal road) and with rules labelled UNVERIFIED. | "Passes every measured check" and list the number not checked, as the Checklist caption already does. |
| 7 | M55-45/46 badge (`rules.ts`) | Status **CONFIRMED** for "the engine applies the 2:1 plane of every road edge". | MR 55 art. 45/46 are more lenient (use the wider road). Taking the minimum over all road edges is the engine's stricter choice, marked UNVERIFIED in RULES (C5). The badge hides that. | Status UNVERIFIED for the row, or label "stricter than MR 55 art. 45/46". |
| 8 | B50 exemption (`check.ts`, `rules.ts`) | Applies the exemption (less strict), says "MR 55 art. 41 has no such exemption; the engine applies the bylaw". | Disclosed, but this contradicts the "stricter wins" policy stated elsewhere. RULES: UNVERIFIED which prevails. Moot for towers. | Keep, but state the policy conflict in plain words, or default to MR 55 (no exemption). |
| 9 | Checklist verdict for INFO lines | M33-1 "High-rise threshold: high-rise" shows verdict "Not checked". | That line was measured; it is a classification. Only P2b, P7 and M33-8 are really unmeasured. | Show "Info" or the class itself for M33-1. |
| 10 | P4 size band | Commercial/office band uses GFA ≤ / > 10,000 m². | The law's size is **operating area** (`พื้นที่ประกอบการ`, ข้อ ๔), which includes below-ground and outdoor use. The tool's GFA is above ground only. A project with a big basement could be pushed over 10,000 m². RULES P5 "Size basis" says UNVERIFIED. | One line in the P4 note: "Size is taken as above-ground floor area." |
| 11 | Parking, condo (`statement.ts`) | PK1 test uses the **average** unit size (40 m² default): below 60 m², "units need no parking by use". | Art. 83 tests **each unit**: units of 60 m² or more need 1 car each. A mix of 35 m² and 70 m² units needs cars for the large ones. The large-building rule (1 per 120 m²) mostly covers it, but not always. | Note "average unit size stands in for each unit". |
| 12 | Parking, commercial (`statement.ts`) | 1 car per 60 m² for "commercial". | 1 per 60 m² is for commercial buildings; **department store is 1 per 20 m²** (art. 84). A retail podium of the department-store type needs three times as many. | State the 1-per-60 assumption in the basis line. |
| 13 | Station toggle text (`Inputs.tsx`) | "Set by you: the plot is within the station distance." and "Not set: check manually." | After the auto-prefill from `stations.geojson` the wording "Set by you" is wrong. The measure is the platform boundary (ข้อ ๓๗); say so, and show the distance (57.8 m at the demo plot) and that MRT platforms are approximated. | Reword once prefill ships. |
| 14 | Open space P2 line | Row "P2" uses the plan OSR on total floor area, then the largest of four. | Matches ข้อ ๒๒ ("never below the building-control minimum"). **Fine**, but the P2 note does not say the plan itself requires the larger; a client may think the tool chose to be strict. | Optional one-liner. |

## Stale (from before R3/R4)

| # | Where | Tool says | Now |
|---|---|---|---|
| 15 | `rules.ts` P4 statusNote and status | UNVERIFIED. "Not checked against the annex text. How the 500 m is measured is not settled." | The 500 m measure is CONFIRMED (ข้อ ๓๗, platform boundary). The พ.5 rows come from the gazette clause ข้อ ๒๒ (CONFIRMED in RULES P5). The "BMA summary table" label sits next to a feasyonline.com URL; RULES cites the same file as a copy of the gazette. |
| 16 | `rules.ts` B50 statusNote | "The small-residential exemption is UNVERIFIED: RULES.md quotes no Thai text for it." | Thai text found and quoted (bylaw art. 50): CONFIRMED in the bylaw; wording is "floors **or** height, and area"; MR 55 has none. |
| 17 | `check.ts` B50 line | "exempt (small residential), UNVERIFIED" | Same: the exemption text is verified. What is open is which of bylaw and MR 55 prevails. |
| 18 | `check.ts` P4 line for an office ≤ 10,000 m² | "UNVERIFIED: no sourced use-table row … Treated as allowed." | RULES P5 has the row: office ≤ 10,000 m² allowed, no condition, CONFIRMED (gazette ข้อ ๒๒ (๑๐)). The engine has no 'office-small' band, so a sourced case is shown as unsourced. Same for any band missing from `P4_TABLE`. |
| 19 | `rules.ts` PK1 Thai quote | Quotes ข้อ ๘๓ (๓) with clause `ข้อ ๘๓; ข้อ ๒ (๑๐๑)` | See #1. |
| 20 | `rules.ts` M33-1 label | "extra-large (10,000 m² or more)" | MR 33 says total of all floors **or any one floor**. The checker note says this correctly; the label does not. |
| 21 | `rules.ts` M33-4 appliesTo | "storeys from 23 m, or every storey of an extra-large project" | Behaviour is "every storey of a high-rise" (analyze.ts says "the podium included"), which is right: ข้อ ๔ covers the whole building above and below ground. Only the `appliesTo` text is out of date. |
| 22 | `rules.ts` M33-2 label | "road 10 m wide" | The text is ROW (`เขตทาง`); say "right of way". Same for B49/B50 labels "road width" (the input is labelled right of way, so fine there). |
| 23 | Sukhumvit ROW prefill | 31 m, "BMA road report 2023" | Matches my R4. It is a segment record (Chong Nonsi railway to Soi 52), not a survey of this frontage. Soi 17: no figure, "enter it". **Fine.** |

## Leaks: internal file names or rule IDs shown to a client

| # | Where | Text |
|---|---|---|
| 24 | `rules.ts` M55-45/46 statusNote | "(RULES C5)" |
| 25 | `rules.ts` B50 statusNote | "RULES.md quotes no Thai text for it" |
| 26 | `market.ts` every `source` string (shown under "market assumptions and their sources") | "research/assumptions.md A1: …", "A2", "A3", "A5", "A6"; `NOT_SOURCED`: "Not sourced (research/assumptions.md A4, A7)" |
| 27 | `rules.ts` P3b statusNote | "ASSUMPTION (ruling, 14 Dec)": a client cannot tell whose ruling; "14 Dec" is a date nobody explains |
| 28 | `check.ts` P1 note, `analyze.ts` | "(P3b UNVERIFIED)", "(RULES C1)" in comments only (not shown), but `FLOOR_AREA_BASIS_NOTE`: "ASSUMPTION (P3b, UNVERIFIED)" and `FAR_BONUS_NOTE`: "(P6)" are shown |
| 29 | `Results.tsx` | Every rule is headed by its internal ID (P1, P2b, M55-45/46, B52(6)+B53, M33-4, PK3) and "Switch off P2b" buttons use them. The ID next to the clause is useful for an architect, but a developer sees codes of mine |

## Jargon a developer client would not know

FAR (spelled "Floor area ratio" once in the statement, "FAR" elsewhere), OSR ("Open space ratio (OSR)"), GFA, "height plane", "B49 plane", "storey", "podium", "envelope", "binding", "right of way" (used correctly, never explained), "UNVERIFIED/CONFIRMED/SINGLE-SOURCE" (the Checklist maps them to words; the Rules list shows the raw uppercase badge), "ASSUMPTION" prefix, "extra-large", "high-rise" (23 m: defined in the line, not at first use). Suggest a short glossary tooltip, as the Area statement already does for six terms.

## Checked and fine

- Zone table (P1/P2): all nine FAR/OSR pairs match RULES.
- P2b "at least half of the open space permeable", INFO, never pass/fail: correct and honestly labelled.
- P6: "up to +20% possible, not modelled; cap shown is base": correct.
- P7: ROW and frontage ≥ N checked; connecting roads and distance shown as "not checked"; station bypass. Correct (ข้อ ๓๖, ข้อ ๓๗).
- B49 (2 × distance to the far road boundary), B50 bands (6 m from centre under 10 m; 1/10 for 10–20 m; 2 m over 20 m; 3 m from centre under 6 m, no exemption), B51 (3–8 m roads, < 135°, 4 m; re-read ข้อ ๕๑: it forbids fence, wall **or part of the building** in the cut-off, so the tool's building rule is right), M55-50, M55-48, M55-33, B52(1)/(2), B52(6)+B53 numbers, B54 (2 m up to 9 m or 2 floors, 3 m above), B55, M33-1…M33-7 numbers, PK2 rates, PK3 (1 per 120 m², greater of), large-building test (> 2,000 m², or ≥ 15 m and > 1,000 m²).
- Statuses match RULES for those rows except #7, #15, #16.
- Zone text: "plan year" always shown; "traced from BMA sheet (±20 m)". Cosmetic: the Thai code `ส` appears without its dot, and the message says "public or institutional land" for it. That is right for ส. but would be wrong for any other unmodelled code the map might contain (the traced map has only ย.10, ส and พ.5).
- Market numbers (condo 25,000–30,000, hotel 37,000–60,000, office 30,000–40,000 THB/m², 27 m² per car, 55% efficiency, 40 m² unit) match assumptions.md. Labelled ASSUMPTION with source and range. The "Q1 2024 prices, not escalated" note is shown.

## My own mistakes found while auditing

- RULES P7 demo bullet said BTS Asok was "about 250 m" away; measured 57.8 m (fixed, corrections.md #24).
- Nothing else in the audit contradicts RULES.md beyond the items above.
