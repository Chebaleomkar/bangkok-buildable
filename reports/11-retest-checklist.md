# Re-test checklist (from gm-QA-tester)

Run this on every production deploy. It takes about 25 minutes by hand. Expected values are from c515a60 and 2ce854a. If a number moves, treat it as a regression unless a commit says why. The QA harness scripts live outside the repo, in the tester's own folder.

0. Identity: the URL is bangkok-buildable-delta.vercel.app, never bangkok-buildable.vercel.app. /site/buildings.geojson returns 200. Note the assets/index-*.js hash. Keep the tab in front: a hidden tab gives a blank map, which is not a bug.
1. First run: the 3-step guide shows; Road edges says "Draw a plot first"; no console errors.
2. Demo, no road: 2,491.8 m², 277.1 m, 13 corners; nothing is computed; the I/K note is visible.
3. Demo with edge I (Sukhumvit, default 31 m):
   - Allowed 24,918, Fits 50,128, 71 storeys, 228.5 m, cap reached at storey 25.
   - Limited by "Floor area ratio 10 : 1 (P1; also M33-5)".
   - B49 cost 51,597 m² / 92.8 m; M33-4 cost 32,733 m² / 9.6 m.
   - Station: auto, 58 m to Asok, ticked.
   - Designs: Tower on podium (slender) 10,022 m² / 30 floors / 97.3 m; Twin slabs 15,442 / 29 / 94.1 m; Courtyard (L-shape) 8,822 / 12 / 39.7 m; Max floor area 24,918 / 25 / 81.3 m.
   - All four read "Passes the N checks we measure". Every volume is inside the plot and ≥ 6.0 m from the boundary (design PLOT row: 0.00 m, Pass). Σ plate × storeys = card GFA.
   - The camera shows the whole envelope.
4. Explain this result (demo): the same numbers as step 3; open space 748; ground coverage ≤ 1,744; the not-checked list has no duplicates; sentences are capitalised; no first person.
3b. Other demo roads: K only at 12 m gives 21 storeys / 68.5 m / 14,708 m², designs 4,360 / 6,733 / 7,995 / 14,708. A only at 12 m gives 52 / 167.7 m / 29,028, designs 8,428 / 9,242 / 8,442 / 24,697. All pass; all inside the plot.
5. Corner plot, I = 31 and K = 12: 21 storeys, 68.5 m, 14,708 m².
6. Hand checks:
   - 40×60 plot, 12 m road on a 40 m edge: 2,400.0 m², 38 storeys, 122.9 m, 33,942 m². Storeys 1/20/38 = 1,344/934/127 m². Open space 720/720/403.
   - Office, 30 m road on the long edge: 37 storeys, 119.7 m, 40,620 m².
7. Low-rise: 26×80 plot in ย.10 (UTM 668100,1519100), 6 m road on the short edge.
   - "Low-rise only"; Allowed 10,000 (capped by road access; FAR alone gives 16,640); Fits 8,855; 6 storeys; 20.5 m; Limited by B50.
   - B50 off gives 8,942 (+87, as its cost says). B49 cost 25.
8. Access tiers: 250×250 plot in พ.5.
   - 12 m road: Allowed 30,000, "capped by road access".
   - 30 m road: 625,000; M33-2 passes on the 18 m tier.
9. Rule-cost honesty: 20×30 plot in ย.10, 8 m road. Every "Costs X m²" equals the change when you switch that rule off, within 1–3 m² of rounding.
10. Both FAR rules off (demo):
    - The headline says "No floor-area cap".
    - No ∞, NaN, Infinity or undefined anywhere.
    - Cards say "No cap (FAR rules off)".
    - Max floor area grows to 49,462 and shows "Fails 2 of the 18 checks" plus the "You switched off P1 and M33-5…" note.
    - Tower and Courtyard show "Doesn't fit this plot well" (20% / 18% of 50,128) once each. Twin slabs shows "No cap (FAR rules off)".
11. Inputs:
    - Road width "", abc, −5, 0.1, 1000 and 0 are all refused, and no stale width is kept.
    - Floor heights outside 2.5–8 m (ground) and 2.5–6 m (typical) are refused with a message.
12. Drawing:
    - A bow-tie is refused.
    - Clicking the same corner twice drops the duplicate (4 corners).
    - A 120-corner circle of radius 40 gives 5,024.3 m², simplified to 24 corners; budgets use 5,024.3; with A–G marked at 30 m, Allowed is 50,243 (14.7 m frontage passes).
    - Deleting corners stops at 3; a further delete is refused.
13. Reshape:
    - On the 40×60 plot, drag (40,60)→(20,−30): the plot is "put back", and really reads 2,400.0 m² / 38 storeys.
    - A normal drag (40,60)→(45,65) gives 2,650.0 m².
    - Drag a demo corner and return it to exactly where it was: the result is identical to step 3.
14. Zones:
    - A plot in ส (UTM 668300,1518700): "Zone not modelled", no results, no Explain, and the station label reads 555.9 m to BTS Asok.
    - A plot straddling ย.10 and another zone shows a warning.
    - A plot outside Bangkok is greyed and the station reads "Not set".
15. Station: the distance is filled in automatically; manual untick, tick and undo all work; a far plot is not counted as within 500 m.
16. Tiny 6×6 plot: "No buildable area" and the < 200 m² warning, but no "very thin" warning.
17. Fast edits: 36 mixed edits 15 ms apart (widths, type, B49/B50 toggles) settle to the same values as a slow re-entry.
18. Sun on 21 Dec: shadows fall NW at 09:00 and NE at 16:00, shortest at noon.
19. Performance (tab in front; record CPU %):
    - Dragging with I marked: ≥ 35 fps on a busy machine (target ≥ 45 idle), no frame over 100 ms.
    - Road to envelope < 0.5 s; designs < 1.5 s.
    - Heap is a sawtooth with no growth over 5 minutes.
20. Layout at 1366×768:
    - The headline is above the fold.
    - The station label fits on one line.
    - The designs list doesn't scroll sideways.
    - The panel keeps one width.
    - The glossary opens with the right entry highlighted.
21. Public build: no AI switch. Copy summary carries the date and the rule sources.
