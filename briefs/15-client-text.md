# Brief 15: Client-text accuracy pass (engine side)

**Source:** `reports/R5-legal-audit.md` (gm-researcher's audit). Do every engine-side item. App-side items go to gm-builder-2, listed at the end.
**Owner:** a fresh engine subagent, started AFTER brief 09 merges. Branch `client-text` from the main that includes 09. Writes `engine/` only.

## Rulings (orchestrator)
- Client-facing strings (labels, statusNotes, check-line labels, area-statement definitions and notes, market source strings) must never name internal files or IDs: no `RULES.md`, `research/…`, `(RULES C5)`, `ASSUMPTION (ruling, …)`, `P3b`, `A1`. Keep rule IDs in a separate `id` field. The app shows them small.
- Fix the citation: PK1 is `ข้อ ๕ (๑๐๑)`, not `ข้อ ๒ (๑๐๑)`.
- GFA text must match the ruling "every roofed floor counts". Remove the "after any exemptions" and "basement parking doesn't count" wording. Parking is shown as a separate assumption and labelled unsourced.
- Unmeasured legal requirements show as their own `NOT_CHECKED` lines, never silently N/A or omitted:
  - M33-3: the 6 m carriageway around every high-rise
  - M33-2: the road continues to another road of the same width
  - M33-2: the 12 m vacant strip
- M33-1 lines are measured classifications, so they are PASS/INFO, never "Not checked".
- M55-45/46: the status reflects that the min-over-all-roads choice is UNVERIFIED (RULES C5), stricter than MR 55.
- P4: the 500 m measure is CONFIRMED (ข้อ ๓๗); the พ.5 rows are cited to gazette ข้อ ๒๒. Add the office-small band (≤ 10,000 m²) from RULES P5, CONFIRMED. Add a line saying the size band uses above-ground area, while the law says operating area.
- B50: the exemption text is CONFIRMED (bylaw art. 50). State the conflict in plain words: "MR 55 has no such exemption; we apply the stricter where both bind", and match the actual engine behaviour.
- Parking: condo tests each unit against 60 m², not the average. With a single unit mix, say so. Commercial: state the 1/60 m² assumption, and that a department store would be 1/20.
- Labels: M33-1 adds "or any one floor"; M33-2 says "right of way 10 m"; M33-4 appliesTo says "whole building".
- Plain language: spell out FAR, OSR and GFA at first use in labels. Avoid "binding", "height plane" and "envelope" in client strings, or explain them.

## Tests
- A test that walks every client-facing string produced by analyze/check/generateDesigns on 5 fixtures and fails on `/RULES|research\/|\.md|\.ts|\.json|ASSUMPTION \(|\bA\d\b|\bP3b\b/`.
- Tests for the new NOT_CHECKED lines and the PK1 citation.
- engine `npm test` and the eval stay green. Report the new counts.

## App-side items (gm-builder-2, routed separately)
- Results.tsx leads with the plain label, with the ID small beside the clause; "Switch off <plain name>".
- DesignCards says "Passes every measured check" and lists the unmeasured items on hover.
- The Rules list maps raw CONFIRMED/UNVERIFIED badges to words, as the Checklist does.
- Station toggle text: platform boundary (ข้อ ๓๗) plus distance plus the MRT approximation (partly done in 288007c).

## Report
`reports/15-client-text.md`: the before and after strings for each item, test counts, SHA.

## Added from QA P2 batch 1
- Engine notes and check lines must name edges by LETTER (A, B, … as the app shows, index 0 → A) and volumes by name ("tower", "podium", "slab 1"), never "edge 10" or "volume 0". Add this to the client-string test.
- Unmodelled zone: when the plot's zone has no rows in rules.json (e.g. ส), analyze() returns a refusal {kind:'zone-not-modelled', zone, note}. No FAR, no envelope, no designs. The app shows the note.
- **With both FAR rules switched off, areaStatement.farAllowed is null (shown as 'No cap'), never the zone value** — consistency with maxGfaM2 = Infinity — n/a.

## Added after brief 09 (read reports/09-hardening.md first)
- **Checker INFO lines:** for any line with result INFO / NOT_CHECKED, set `pass` to a value the app can't misread (prefer `pass: null`, typed `boolean | null`). Then update the one app consumer only if tsc forces it. Coordinate by telling the orchestrator the exact change; gm-builder-2 owns app/.
- **Eval honesty:** don't change pre-registered expected values. Fix the eval HARNESS id mapping for "B52(6) + B53" (cases 6d and 8 use a spaced id). For the 1b, 6 and 8 rows that fail because of rulings 2 and B50-strict, add an `eval/RULINGS.md` note that explains each one, with the ruling and its source, so the report shows them as "expected to differ by ruling", not hidden.
- **Low-rise-only plots:** still emit the M33-2 eligibility line (FAIL with the reason), so the eligibility panel and the regime agree.

## Phase 2: designs that fit the demo plot (after the text items pass)
Tower-on-podium and courtyard don't fit the demo plot (a 9–15 m wide footprint inside the 6 m M33-4 setback). Reviewers load the demo first. Make the generators adapt instead of giving up:
- Tower: try a slender floor plate (≥ the 3 m usable width, sensible ≥ 12 m depth if possible) aligned to the long axis of the buildable area; the podium follows the low-rise setbacks.
- Courtyard: if a ring can't fit, try a U or L shape around open space (name it "Courtyard (U-shape)").
- Every result still passes the independent checker, or comes back as `fits:false` with a reason. Target: on the demo plot (I=31, condo) at least 3 of 4 typologies fit and pass, with no volume outside the plot.
