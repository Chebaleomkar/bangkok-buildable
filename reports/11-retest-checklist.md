# Re-test checklist (from gm-QA-tester)

Run this on every production deploy. It takes about 30 minutes by hand. Expected values are from c515a60 and 2ce854a. Screen wording follows the release candidate on design-ui (c51e45d), brief 20 included. If a number moves, treat it as a regression unless a commit says why. The QA harness scripts live outside the repo, in the tester's own folder.

The screens:
- a landing page over the turning city, with **Pick a plot**, **Try an example** and **How it works**;
- picking: open land in the accent colour, the block under the pointer lit, and **Draw it yourself**;
- the answer screen: one number with height and storeys, one input line ("2,492 m² plot · Condo · Sukhumvit Road 31 m · + Soi Sukhumvit 17") whose parts open small cards, the design cards, **Details**, **Share** and, in the header, **New plot** and "?".

Details opens above the cards with four tabs: Why (Allowed against Fits, the limiting rule, the explanation, the floor table), Rules, Design checks and Settings (station and floor heights). All text is in English, with no rule codes, Thai text or maths signs. The zone reads "Commercial zone P.5 (2013 plan)", and a source reads, for example, "Bangkok Building Control Bylaw 2001, section 49". Road sides are filled in from the map's roads, and a width comes only from a source. Any other side asks "Road width?".

**Tester note: the open-land switch.** Steps 6–9, 12–14 and 16 draw hand-made plots (rectangles, a bow-tie, a circle, plots in other zones) that cross buildings or roads, so the open-land check refuses them. Run those steps on a QA build:

```
cd app && VITE_QA=1 npm run build && npm run preview
```

Then open the preview with `?anyplot=1` in the address. A "QA: open-land check off" badge shows, and drawing and reshaping skip the open-land check. Every other rule and number is unchanged. Run all other steps, and the open-land refusals in steps 13 and 23, without the switch. On the live site `?anyplot=1` must do nothing: no badge, and an outline onto a building is still refused. The switch is QA-only and is not in production builds.

0. Identity: the URL is plotwise-bangkok.vercel.app (or bangkok-buildable-delta.vercel.app), never bangkok-buildable.vercel.app or plotwise.vercel.app, which are other apps. /site/buildings.geojson returns 200. Note the assets/index-*.js hash. The tab title starts "Plotwise · Bangkok". Keep the tab in front: a hidden tab gives a blank map, which is not a bug.
1. First run:
   - The landing page shows "See what you can build on any Bangkok plot in 30 seconds.", with **Pick a plot** and **Try an example**. Both stay grey until the map loads ("Loading the city…").
   - The city turns slowly behind it; with reduced motion turned on in the OS, it stays still.
   - The map controls are hidden until a plot is being picked.
   - No console errors.
2. **Try an example**:
   - The demo plot loads: 2,491.8 m², 277.1 m, 13 corners.
   - The Sukhumvit Road side is marked at 31 m and Condo is assumed. 24,918 m² shows about 2 s after the click, with no other input.
   - The input line ends with "+ Soi Sukhumvit 17", unmarked and with no width.
3. Demo with Sukhumvit Road at 31 m (the example's default):
   - The answer screen shows 24,918 m², with the height and storeys under it.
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
    - Circle (QA build with `?anyplot=1`): a 120-corner circle of radius 40 centred at UTM 668100,1519100, which is zone Y.10 (floor area ratio 8), gives 5,024.3 m², and budgets use 5,024.3.
    - Mark edges A–G at 30 m through Details › Settings, "Show all 120 edges", not by tapping the 2 m edges on the map. The outline simplifies from 120 to 27 corners; Allowed is 40,194 m² (8 × 5,024.3), with 62 storeys and 199.7 m; the 14.7 m frontage passes. (50,243 m² is the figure for the same circle in P.5, at a ratio of 10: in general, Allowed = floor area ratio × plot area.)
    - Deleting corners stops at 3; a further delete is refused.
13. Reshape:
    - On the 40×60 plot, drag (40,60)→(20,−30): the message reads "That move would make edges cross, so the plot was put back as it was.", on the answer screen too, and the plot really reads 2,400.0 m² / 38 storeys (never a silent 854 m²).
    - A normal drag (40,60)→(45,65) gives 2,650.0 m².
    - Drag a demo corner and return it to exactly where it was: the result is identical to step 3.
    - From the answer: press the plot part of the input line ("2,492 m² plot"). The camera goes top-down with corner handles, all edge letters show, and a "Done editing the outline" pill appears on the map. The answer updates on each release. Press the pill: the answer screen returns with the new outline, and the road sides and building type are kept.
    - While editing from the answer, dragging a corner onto a building is refused and put back, with the point marked "On a building". Dragging it across a road is refused with "That outline crosses a road".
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
    - The number, the input line and the first design card are above the fold.
    - The designs list is one card per row and doesn't scroll sideways; names fit on one line.
    - The panel is 408 px on the plot screen and 480 px on the answer; the wide option in the ⋯ menu makes it 680 px.
    - The help sheet opens from "?" with the right entry found by its search box.
21. Public build: no AI switch. Unsettled rules read "not yet confirmed" in quiet grey, never "UNVERIFIED" and never as a pass.
22. Map controls (one column of 40 px buttons, each with an accent focus ring and a tooltip):
    - Zoom in and out; the 3D/top switch and the 360° turn; then turn 45° left, turn 45° right, face north and sun and shadows.
    - Face north is a needle that turns with the map, and it keeps the tilt.
    - Sun and shadows shows pressed while its card is open; presets 21 March, 21 June, 21 September and 21 December.
    - The 360° turn goes slowly round the plot. Any click stops it, and any key except Enter or Space (which toggle it) while its button has focus.
    - Right-drag, Ctrl + drag, and two-finger twist on touch still turn the view.
23. Picking and drawing:
    - **Pick a plot** shows open land in the accent colour; the block under the pointer lights up; a click makes it the plot, marks the road sides and opens the answer.
    - No piece under 200 m², and no strip narrower than 8 m, is offered.
    - **Draw it yourself** eases the camera to straight down, with buildings laid flat; a corner lands exactly where the click is; closing the outline opens the answer.
    - A drawn outline onto a building is refused with "Plots must be on open land. That outline reaches onto a building, marked on the map.", and the point is marked "On a building".
    - A drawn outline across a road is refused with "Plots must be on open land. That outline crosses a road, marked on the map."
    - The example plot (a building footprint) is not refused.
24. Panel:
    - The header shows **New plot** and "?". The ⋯ menu hides and widens the panel, each with a name and tooltip.
    - The `[` key hides and shows the panel; `[` typed in a text field does nothing to it.
    - When hidden, a pill shows the headline, and the map pans to use the freed space.
    - **New plot** also floats on the map (on a phone, only in the header, and only on the answer screen).
25. Rule links:
    - Each rule on the Rules tab and in each design's checklist links to its official source, plus a small "archived copy" link where the rule has one.
    - Clicking a link in a checklist row opens it without toggling the row.
    - `node research/check-links.mjs` reports 0 fail.
26. Road widths:
    - On the demo, press "+ Soi Sukhumvit 17": its card opens on the width row (6, 8, 10, 12, 18, 30 m and Other). No number shows; a light skeleton of the number and cards waits.
    - Pick 10 m: 13,404 m², 62.1 m, 19 storeys. "Remove this road side": 24,918 m² again.
    - Other opens a − / + stepper with "m" inside and no browser spinner arrows; typing and the arrow keys work, and it refuses the inputs in step 11.
    - Edges on the same road share one width; unnamed roads read "Unnamed road".
    - No side ever gets a width that no source gives (a lanes count is not a width).
    - Tapping a plot edge on the map adds or removes that road side. Only road sides carry edge letters, except while editing the outline.
27. Building type: the Condo part of the line switches Condo, Hotel and Office, and the answer follows live, with no stale numbers.
28. Share:
    - **Copy summary** carries the date, the headline, the selected design's area statement and the rule sources.
    - **Download PDF report** shows "Preparing the PDF…" and saves Plotwise-report-YYYY-MM-DD.pdf. It opens in a PDF viewer with: the Plotwise header and date, the map snapshot, the plot facts, 24,918 m² with Allowed / Fits / storeys / height, four designs marked Pass, the rules with source lines and working "Official source" and "Archived copy" links, what is not checked, and the disclaimer. No rule codes, Thai text or maths signs.
29. Search: "Asok" flies to Asok; "Lumpini" finds Lumphini and "Prom Pong" finds Phrom Phong; each result shows its kind. No request goes to a geocoding service.
30. How it works: opens from the landing page and the ⋯ menu as a full page; "Back to the map" and Escape close it; every link opens in a new tab.
31. Help: a term with a dotted underline shows its first sentence on hover and on keyboard focus.
32. Phone, 390 wide: the landing page fits, with a full-width button; the answer is a bottom sheet with large touch targets; the plot sits centred above the sheet; the header fits on one line, with the city tag hidden under 420 px.
33. Rule markers (demo, Sukhumvit 31 m):
    - Only the binding rules' markers show by default, each with an English label (for example "6 m clearance"), never a rule code.
    - In Details › Rules, **Show on the model** on another rule lights its marker and frames it; it fades again when no longer shown.
    - A 6 m clearance line lies 6 m from the plot boundary (measure it against the outline). The road height plane rises from the far side of the road at 2:1.
    - Clicking a marker's label opens that rule in Details.
34. Shareable link:
    - On the answer screen the address ends in `#/1/...`. Share › **Copy link** says "Link copied: it opens this same answer on any device."
    - Open the copied link in a new private window and on a phone: the same plot, road sides and widths, type, design and floor, and the same numbers.
    - The example's link holds `/x/1` and no outline. Edit the address to add a different outline after `/x/1`: the demo plot still opens.
    - A link whose outline sits on a building (draw one in the QA build, copy its link, open it in the normal build): the landing page says "This link's plot is not on open land."
    - Damage the link (cut it short, change `/t/condo` to `/t/castle`, change a width to 500, change `/1/` to `/2/`): the landing page says why, starting "This link could not be opened", within about 2 s of the page loading.
    - The address holds no names, times or identifiers.
35. View from a floor:
    - **View from a floor** among the chips: the card reads "Looking out from floor N (H m)", facing the widest marked road; − and + change the floor, and the height follows the floor heights in Settings.
    - Dragging turns the view in place (no panning); the 45° and 360° buttons turn in place too.
    - Labels, markers and the envelope are hidden; the floating **New plot** hides under the card.
    - **Exit** restores the exact camera from before. A changed plot leaves the floor view.
    - Copy the link while in the floor view: it holds `/f/N`, and opening it lands in the same floor view.
36. Download 3D model: Share › **Download 3D model (.glb)** saves Plotwise-model-YYYY-MM-DD.glb. It opens in Blender (or any glTF viewer) in metres, Y up, with nodes named for the envelope, the design (for example "design: Tower on podium"), the plot and the buildings within 150 m.
37. Loader: on a cold load the loader draws the plot, the streets and the blocks in a line before the app script runs; the bar never stops moving; the loader leaves as soon as the map is ready. Under reduced motion the drawing is still.
38. Sun: the sun starts at the current Bangkok time (UTC+7), held between 07:00 and 18:00. **Back to now** returns to it after a preset. **Play the day** runs 07:00 to 18:00 in about 12 s, shadows sweeping west to east; with reduced motion turned on, Play the day is off.
39. Clean view: **Hide the controls** leaves only the 3D model (no panel, buttons, search, labels or markers); Escape or **Show the controls** brings them back. **Full screen** toggles the browser's full screen and its button shows the state.
40. Breadcrumb: under the logo it reads "Plot · Answer", then "· Design: <name>" once a design is picked and "· Floor N" in the floor view; it follows every change.
41. Drawing-sheet voice: the number and headings are in Fraunces, the number in tangerine italic. The "Fig. 1" caption sits bottom left on a solid backing with "2,492 m² plot · Zone P.5 · up to 24,918 m² · 71 storeys" and the note "Indicative study from the 2013 plan and city bylaws. Not a permit review." It is hidden on phones.
42. Building edges: neighbouring buildings show warm-ink roof outlines and vertical lines only at corners that turn by more than 20°; no wireframe. Design pins and their labels draw on top of the envelope and the edges (for example "The fire road" reads whole).
43. Error backstop: in a development build, `?crash=1` shows "Something went wrong. Reload the plot." with **Reload**, which keeps the address. In the production build `?crash=1` does nothing.
44. Popovers and help: Escape closes the help sheet and any open card from anywhere; a card closes when focus moves elsewhere; the road and type cards stay inside the panel from their first frame, even with a long road name.
