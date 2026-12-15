# Brief 19: Plotwise, a friendlier and more professional front end

Omkar's decisions (interview, 15 Dec 2026). They override briefs 17 and the
checkpoint 1-7 visual choices where they conflict. Engine numbers do not change.

## Problem
The app still looks scary: too much text, too many controls, it looks like an
engineering tool rather than a product, and a first-time visitor can't tell what
to do first. It has no product name or branding. Plots can be drawn on top of
existing buildings.

## Decisions
1. **Name: Plotwise**, with "Bangkok" as a small city tag ("Plotwise · Bangkok").
   Logo: a plot outline with a rising block (SVG mark plus wordmark). Use it in
   the header, browser tab title, favicon, social share image (og:image), loading
   state and footer.
2. **Colour: warm earth + one bright accent.** Off-white/sand surfaces, deep
   charcoal text, one vivid accent (tangerine or emerald, pick the one with
   better contrast on the clay city) for the plot, envelope and primary buttons.
   Drop the default-SaaS indigo. One type scale, generous spacing, large rounded
   cards, soft shadows.
3. **Landing: full-screen hero over the 3D city.** App name, one line ("See what
   you can build on any Bangkok plot in 30 seconds"), one big button "Pick a
   plot", and a small "Try an example". The city slowly orbits behind. The panel
   appears only after.
4. **Plot picking: open-land blocks.** There's no free parcel map for Bangkok, so
   compute open land: city blocks bounded by OSM roads, minus existing building
   footprints (plus a small buffer). Hovering highlights an open area; a click
   makes it the plot; corners can then be adjusted. Free drawing stays possible,
   but **only on open land**: a corner or edge inside a building footprint is
   refused with "Plots must be on open land", and the outline can't cross a
   building. Very small slivers (under 200 m²) are not offered.
5. **Flow: auto-fill, then confirm.** Pick a plot → the app detects the road
   sides from the map roads → assumes Condo → shows the answer at once. Road and
   building type become chips on the answer screen to change. **Rule kept: the
   tool never guesses a road width.** Use sourced widths where known (Sukhumvit
   31 m); for any other road side, show a chip "Road width?" with quick picks
   (6 / 8 / 10 / 12 / 18 / 30 m) and the result marked provisional until set.
6. **Answer: one number + design cards.** A huge "You can build 24,918 m²" with
   height and storeys as chips, then the designs as visual cards with a clear
   pass tick or fail cross. Everything legal (rules, sources, checklist,
   explanation) sits behind "Details".
7. **Map controls: 3 visible + "View" menu.** Visible: zoom +/-, a 3D/top switch,
   a 360° play button. Turn left/right and the compass go into a small "View"
   menu. Mouse and touch still rotate freely.
8. **Less text everywhere.** Short labels and icons; one sentence maximum per
   help line; legal notes hidden until asked. English only (the guard stays).
9. **Extras:**
   - Download PDF report: one click, client-ready (map snapshot, the number,
     designs with pass/fail, rules with sources, date, a disclaimer).
   - Address/place search: type "Asok" or a road and the map flies there.
     Offline gazetteer (stations, major roads, districts, landmarks in the
     covered area); no external geocoding API.
   - Mobile-first polish: bottom sheet, big touch targets, the hero on phones.
   - A short "How it works" page: data sources, accuracy, limits, credits.

## Design skills to apply
`design-taste-frontend` (leonxlnx/taste-skill, installed globally),
`web-design-guidelines` (vercel-labs), `frontend-design:frontend-design`,
`make-interfaces-feel-better`. Read them before designing and run their checks
before handing back.

## Lanes (one writer per path)
- **gm-builder-2: brand + shell + flow + answer + controls + mobile**
  (app/src UI, CSS, index.html, public/ icons). Integrates the other lanes.
  Branch `design-ui`.
- **gm-optimizer: open land + road detection** (new module app/src/land/ or
  engine/src/land/, pure functions + tests). Branch `plotwise-land`. Exports
  `openLandAt(point, context) -> Polygon | null`, `openLandAreas(bbox, context)`,
  `isOnOpenLand(ring, context) -> {ok} | {ok:false, reason, at}`, and
  `roadSidesFor(ring, roads) -> {edgeIndex, roadName, widthM | null, source}[]`.
- **gm-orchestrator: PDF report + How it works page** (app/src/report/,
  app/src/about/). Branch `plotwise-report`. Client-side only, no server.
- **gm-researcher: gazetteer + about-page facts** (research/site/places.geojson:
  name in English, kind, point; sourced from OSM in the existing extract area)
  and the data-sources/accuracy text for the How it works page. Branch
  `research-links`.
- **gm-QA-tester:** first-time run under 30 s, the English scan, the full
  checklist, a visual critique against Airbnb/Apple Maps clean.

## Done when
- A first-time visitor gets a number in under 30 s with no instructions.
- No plot can be placed on a building; open-land click works on the demo area.
- All existing gates pass (engine 230, eval 133/140 0 fail, app tests, check-draw,
  plainEnglish guard), and the demo still gives 24,918 m².
- Screenshots before/after in reports/19-plotwise.md.

Deadline: submission 16 Dec 2026 12:21 UTC. Target all lanes merged and QA'd by
16 Dec 04:00 UTC. If time runs short, the order of priority is: 1, 3, 6, 7, 8,
2, 5, 4, 9 (search, PDF, about, mobile).

## Round 2 decisions: UI polish (Omkar, 15 Dec 2026 ~08:00 UTC)
Omkar's feedback:
- "New plot" sits at the bottom of the panel and is hard to find.
- Number inputs are the browser's default boxes, with up/down arrows that look bad.
- The "What do these mean?" dialog is too big to read.
- Every small UI detail needs care.
Decisions:
1. **Answer first.** The big number goes on top. Under it, one line of inputs you can edit:
   "Condo · Sukhumvit Road 31 m · + Soi Sukhumvit 17". Tapping a part opens a small popover
   to change it (building type, road width, remove the road side).
2. **New plot.** A clear "+ New plot" button in the panel header, plus the same action as a
   floating button on the map. Remove the old footer link.
3. **Numbers.** A − / + stepper with the unit inside and no browser spinner arrows; typing is still
   allowed. Use it for road width "Other", floor heights and station distance. The road widths
   become one segmented row (6 · 8 · 10 · 12 · 18 · 30 · Other).
4. **Help.** Key terms get a dotted underline, and hovering or tapping one shows a card of 1 to 2
   lines. "?" opens a compact side sheet with a search box and short entries, replacing the big dialog.
Also, from gm-builder's review:
5. Header icons (‹, ↔, ?) get tooltips and accessible names. Consider showing only "?" and
   "+ New plot", with collapse and widen in a ⋯ menu.
6. Design cards: one per row (or a horizontal carousel), each with a larger thumbnail and
   names that don't wrap. No cramped two-column grid.
7. Map edge letters: label only road-side edges by default. Show the other letters on hover or
   while editing.
8. A "Share" menu holds Copy summary and Download PDF.
9. The empty space below "Pick the road width to see the answer" gets a light placeholder
   (a skeleton of the number and cards).
10. Sun presets: add 21 Mar and 21 Sep next to the two solstices.
Run design-taste-frontend's checks and web-design-guidelines before handing back.
11. **Map controls, revised (Omkar, 15 Dec):** no ⋯ View menu. Show four icon buttons in the
    map control column: turn 45° left, turn 45° right, face north (the compass needle shows the
    heading) and sun and shadows (opens the sun card). Each has a tooltip and an aria-label. The
    column groups are zoom | 3D/top, 360° | the four view buttons. This replaces decision 7's menu.
