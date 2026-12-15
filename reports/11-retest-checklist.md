# Re-test checklist (from gm-QA-tester)

Run this on every production deploy. It takes about 30 minutes by hand. Expected values are from c515a60 and 2ce854a. Screen wording follows Plotwise checkpoint B on design-ui (34185b9). If a number moves, treat it as a regression unless a commit says why. The QA harness scripts live outside the repo, in the tester's own folder.

The screens:
- a landing page over the turning city, with **Pick a plot** and **Try an example**;
- the plot screen, with **See the answer**;
- the answer screen: one number, height and storeys chips, building and road chips, the design cards, **Details** and **New plot**.

Details has four tabs: Why (Allowed against Fits, the limiting rule, the explanation, the floor table), Rules, Design checks and Settings (station and floor heights). All text is in English, with no rule codes, Thai text or maths signs. The zone reads "Commercial zone P.5 (2013 plan)", and a source reads, for example, "Bangkok Building Control Bylaw 2001, section 49". Road sides are filled in from the map's roads, and a width comes only from a source: any other side asks "Road width?".

0. Identity: the URL is bangkok-buildable-delta.vercel.app, never bangkok-buildable.vercel.app. /site/buildings.geojson returns 200. Note the assets/index-*.js hash. The tab title starts "Plotwise · Bangkok". Keep the tab in front: a hidden tab gives a blank map, which is not a bug.
1. First run:
   - The landing page shows "See what you can build on any Bangkok plot in 30 seconds.", with **Pick a plot** and **Try an example**. Both stay grey until the map loads ("Loading the city…").
   - The city turns slowly behind it; with reduced motion turned on in the OS, it stays still.
   - The map controls are hidden until a plot is being picked.
   - No console errors.
2. **Try an example**:
   - The demo plot loads: 2,491.8 m², 277.1 m, 13 corners.
   - The Sukhumvit Road side is marked at 31 m and Condo is assumed. 24,918 m² shows about 2 s after the click, with no other input.
   - A "+" chip offers Soi Sukhumvit 17, unmarked and with no width.
3. Demo with Sukhumvit Road at 31 m (the example's default):
   - The answer screen shows 24,918 m², with the height and storeys chips.
   - Details, Why: Allowed 24,918, Fits 50,128, 71 storeys, 228.5 m, cap reached at storey 25.
   - "Limited by" names the floor area ratio of 10, in words, with no rule code.
   - Details, Rules: the road height plane costs 51,597 m² / 92.8 m; the high-rise setback costs 32,733 m² / 9.6 m.
   - Details, Settings: station auto, 58 m to Asok, ticked.
   - Design cards: Tower on podium (slender) 10,022 m² / 30 floors / 97.3 m; Twin slabs 15,442 / 29 / 94.1 m; Courtyard (L-shape) 8,822 / 12 / 39.7 m; Max floor area 24,918 / 25 / 81.3 m. All four show a pass tick.
   - Details, Design checks: all four read "Passes the N checks we measure". Every volume is inside the plot and ≥ 6.0 m from the boundary (design PLOT row: 0.00 m, Pass). Σ plate × storeys = card GFA.
   - Picking a card shows that design on the map; picking it again takes it off.
   - The camera shows the whole envelope.
4. Explanation on the Why tab (demo): the same numbers as step 3; open space 748; ground coverage ≤ 1,744; the not-checked list has no duplicates; sentences are capitalised; no first person; no rule codes or Thai text.
3b. Other demo roads: K only at 12 m gives 21 storeys / 68.5 m / 14,708 m², designs 4,360 / 6,733 / 7,995 / 14,708. A only at 12 m gives 52 / 167.7 m / 29,028, designs 8,428 / 9,242 / 8,442 / 24,697. All pass; all inside the plot.
5. Corner plot, I = 31 and K = 12: 21 storeys, 68.5 m, 14,708 m².
6. Hand checks:
   - 40×60 plot, 12 m road on a 40 m edge: 2,400.0 m², 38 storeys, 122.9 m, 33,942 m². Storeys 1/20/38 = 1,344/934/127 m². Open space 720/720/403.
   - Office, 30 m road on the long edge: 37 storeys, 119.7 m, 40,620 m².
7. Low-rise: 26×80 plot in Y.10 (UTM 668100,1519100), 6 m road on the short edge.
   - "Low-rise only"; Allowed 10,000 (capped by road access; the floor area ratio alone gives 16,640); Fits 8,855; 6 storeys; 20.5 m; limited by the road setback.
   - The road setback off gives 8,942 (+87, as its cost says). The road height plane costs 25.
8. Access tiers: 250×250 plot in P.5.
   - 12 m road: Allowed 30,000, "Capped by road access".
   - 30 m road: 625,000; road access passes on the 18 m tier.
9. Rule-cost honesty: 20×30 plot in Y.10, 8 m road. Every "Costs X m²" equals the change when you switch that rule off, within 1–3 m² of rounding.
10. Both floor-area-ratio rules off (demo):
    - On the Why tab, Allowed reads "No floor-area cap".
    - No ∞, NaN, Infinity or undefined anywhere.
    - Cards say "No cap (FAR rules off)".
    - Max floor area grows to 49,462 and shows "Fails 2 of the 18 checks" plus the note that both floor-area-ratio rules are switched off.
    - Tower and Courtyard show "Doesn't fit this plot well" (20% / 18% of 50,128) once each. Twin slabs shows "No cap (FAR rules off)".
11. Inputs:
    - Road width "", abc, −5, 0.1, 1000 and 0 are all refused, and no stale width is kept.
    - Floor heights outside 2.5–8 m (ground) and 2.5–6 m (typical) are refused with a message.
12. Drawing:
    - A bow-tie is refused.
    - Clicking the same corner twice drops the duplicate (4 corners).
    - A 120-corner circle of radius 40 gives 5,024.3 m², simplified to 27 corners once A–G are marked; budgets use 5,024.3; with A–G marked at 30 m, Allowed is 50,243 (14.7 m frontage passes).
    - Deleting corners stops at 3; a further delete is refused.
13. Reshape:
    - On the 40×60 plot, drag (40,60)→(20,−30): the plot is "put back", and really reads 2,400.0 m² / 38 storeys.
    - A normal drag (40,60)→(45,65) gives 2,650.0 m².
    - Drag a demo corner and return it to exactly where it was: the result is identical to step 3.
14. Zones:
    - A plot in ส (UTM 668300,1518700): the plot screen shows "Zone not modelled"; **See the answer** is disabled with "This zone is not modelled, so there is no answer for this plot."; no explanation and no station block.
    - A plot straddling Y.10 and another zone shows a warning.
    - A plot outside Bangkok is greyed and the station reads "Not set".
15. Station: the distance is filled in automatically; manual untick, tick and undo all work; a far plot is not counted as within 500 m.
16. Tiny 6×6 plot: "No buildable area" and the < 200 m² warning, but no "very thin" warning.
17. Fast edits: 36 mixed edits 15 ms apart (widths, type, rule toggles for the road height plane and the road setback) settle to the same values as a slow re-entry.
18. Sun on 21 Dec: shadows fall NW at 09:00 and NE at 16:00, shortest at noon.
19. Performance (tab in front; record CPU %):
    - Dragging with I marked: ≥ 35 fps on a busy machine (target ≥ 45 idle), no frame over 100 ms.
    - Road to envelope < 0.5 s; designs < 1.5 s.
    - Heap is a sawtooth with no growth over 5 minutes.
20. Layout at 1366×768:
    - The headline is above the fold.
    - The station label fits on one line.
    - The designs list doesn't scroll sideways.
    - The panel is 408 px on the plot screen and 480 px on the answer; the wide toggle makes it 680 px.
    - The number, the chips and the first design card are above the fold.
    - The glossary opens with the right entry highlighted.
21. Public build: no AI switch. Copy summary carries the date and the rule sources.
22. Map controls:
    - Visible: zoom in and out, the 3D/top switch and the 360° button. Nothing else.
    - The View menu (⋯) holds turn 45° left, turn 45° right and face north. Face north keeps the tilt.
    - The 360° button turns the camera slowly round the plot; any click or key stops it.
    - Right-drag, or Ctrl + drag, and two-finger twist on touch still turn the view.
23. Top-down drawing:
    - **Pick a plot**, **New plot**, or reshaping a plot, eases the camera to straight down, with buildings laid flat.
    - Closing an outline goes straight to the answer.
    - A corner lands exactly where the click is.
    - The view button switches between top-down and 3D, and back.
24. Collapsible panel:
    - The header chevron and the `[` key hide and show the panel.
    - `[` typed in a text field does nothing to the panel.
    - When hidden, a pill shows the step and the headline, and the map pans to use the freed space.
    - The state is kept when moving between the plot and answer screens.
25. Rule links:
    - Each rule on the Rules tab and in each design's checklist (Details) links to its official source, plus a small "archived copy" link where the rule has one.
    - Clicking a link in a checklist row opens it without toggling the row.
    - `node research/check-links.mjs` reports 0 fail.
26. Road chips and widths:
    - On the demo, add Soi 17 from its "+" chip: it shows "Road width?" with 6, 8, 10, 12, 18 and 30 m and "Other…". No number shows and the answer waits.
    - Pick 10 m: the answer is 13,404 m². Remove the chip: 24,918 m² again.
    - "Other…" accepts a typed width and refuses the inputs in step 11.
    - No side ever gets a width that no source gives (a lanes count is not a width).
    - Tapping a plot edge on the map adds or removes that road side.
27. Building chips: Condo, Hotel and Office switch the answer live, with no stale numbers left from the previous type.
28. Not on the site yet (checkpoints C and D): open-land picking, place search, the PDF report, the How it works page and the phone layout. Skip these until a commit says they shipped.
