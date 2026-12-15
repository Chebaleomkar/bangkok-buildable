# Plotwise · Bangkok

Plotwise shows what can be built on a Bangkok plot. It applies the 2013 Bangkok Comprehensive Plan and the building law, with the demo at Asok (Commercial zone P.5). The user picks a block of open land on the map, or draws one. Plotwise finds the road sides from the map's roads, assumes a condominium, and shows the answer at once:
- one floor-area figure, with the envelope's height and storeys;
- one line of inputs under it (plot, building type, road sides), each part editable in place;
- four concept designs as cards, each with a pass tick or a fail cross;
- behind "Details", the reasons, the rules with links to their official sources and archived copies, each design's checklist, and the settings;
- a Share menu with a PDF report and a plain-text summary.

Road widths are never guessed. A road side with a sourced width (Sukhumvit Road, 31 m) is filled in. Any other side asks "Road width?", and the answer waits until a width is set. Everything updates live, with no reload. Every number comes from a deterministic rule engine. The app is in English only. Rule names, sources and zone names are written out in words, with no rule codes, Thai text or maths signs.

The repo and the live URL keep the project's first name, bangkok-buildable.

**Live:** https://plotwise-bangkok.vercel.app (also https://bangkok-buildable-delta.vercel.app)

## Try it in 60 seconds

1. Open the live link. The landing page sits over the 3D city, which turns slowly behind it. It has one line, "See what you can build on any Bangkok plot in 30 seconds.", a big **Pick a plot** button, a small **Try an example** and a **How it works** link.
2. Press **Try an example**. This loads a real OSM footprint near Asok (2,492 m², 13 edges, concave, labelled illustrative). It marks the side on Sukhumvit Road at its sourced 31 m and assumes a condominium. About 2 seconds later the answer shows 24,918 m² you can build.
3. Read the line under the number: "2,492 m² plot · Condo · Sukhumvit Road 31 m · + Soi Sukhumvit 17". Each part opens a small card:
   - the building type switches between Condo, Hotel and Office;
   - a road opens one row of widths (6, 8, 10, 12, 18, 30 m and Other) and "Remove this road side";
   - "+ Soi Sukhumvit 17" adds a side the map shows but which has no sourced width;
   - the plot part edits the outline (step 7).
4. Add Soi 17. Its card opens on the width row, and no number shows until a width is set; a light skeleton of the number and cards waits instead. At 10 m the answer is 13,404 m² (62.1 m, 19 storeys). Remove it and the answer is 24,918 m² again.
5. Below the line, the four design cards all show a pass tick. Picking a card shows that design on the map, and picking it again takes it off.
6. Open **Details**. It opens above the cards, with four tabs:
   - **Why** shows Allowed (24,918 m², from the floor area ratio of 10) against Fits (50,128 m² in the envelope, 71 storeys), what limits the answer, the explanation and the floor table.
   - **Rules** lists each rule with its cost and links to its official source and an archived copy. Switch off the road height plane (the 2:1 height-to-road rule), and the envelope grows by the cost shown. Switch it back on.
   - **Design checks** has each design's area statement and pass/fail checklist.
   - **Settings** holds the station distance (58 m to BTS Asok, inside the plan's 500 m) and the floor heights.
7. Press the plot part of the line to edit the outline. The camera looks straight down, with corner handles. Dragging a corner onto a building or across a road is refused. Press **Done editing the outline** on the map.
8. Open **Share**. **Copy link** copies an address that opens this same answer on any device. **Download PDF report** saves a client-ready PDF, **Download 3D model (.glb)** saves the envelope, the design, the plot and the buildings within 150 m for Blender, and **Copy summary** copies the headline and sources as plain text.
9. In **Details › Rules**, press **Show on the model** beside a rule. Its marker on the 3D model lights up and the camera frames it: a clearance line on the ground, the tilted road height plane, a height ceiling or the open space. The binding rules show their markers from the start; a click on a marker's label opens its rule.
10. Press **View from a floor** among the chips under the number. The camera stands at eye height on that storey, facing the widest road, with "Looking out from floor 20 (62 m)" and − and + to change floor. Drag to look round. **Exit** puts the view back exactly as it was.
11. Press **New plot** and then **Pick a plot**. Open land shows in the accent colour, and the block under the pointer lights up. A click makes it the plot and opens the answer. **Draw it yourself** draws corner by corner instead.
12. Try the search box ("Search a place, road or station…"), the map buttons, a term with a dotted underline, the "?" help sheet and **How it works**. Then try the sun button (**Back to now**, **Play the day**), **Hide the controls** and **Full screen**.

To break it, follow `reports/11-retest-checklist.md`, the QA tester's re-test with expected values.

## What the product does

- **Brand.** "Plotwise" with a small "Bangkok" tag. The mark is a plot outline with a block rising from it. It appears in the header, the browser tab, the favicon and the share image.
- **A drawing-sheet voice.** The number and headings are set in Fraunces, the number in tangerine italic, with small capital eyebrows. A "Fig. 1" caption on the map gives the summary line ("2,492 m² plot · Zone P.5 · up to 24,918 m² · 71 storeys") above the note "Indicative study from the 2013 plan and city bylaws. Not a permit review." A breadcrumb under the logo shows where you are: Plot · Answer · Design · Floor.
- **Loading.** A static loader in `index.html` draws the plot, the streets and the blocks in a line before any script runs, with a progress bar that never sticks, and the site data loads alongside the code.
- **Colour.** Warm sand and off-white surfaces, charcoal text and one tangerine accent: `#C2410C` for buttons and text (it passes AA with white text) and a brighter `#F26A1B` for the plot, envelope and road edges. The designs are a deep burnt orange. Tangerine was chosen over emerald because the rail lines and station pills are already green.
- **Open-land picking.** Open land is the city blocks bounded by OpenStreetMap roads, minus the building footprints, baked for the demo area (`research/site/open-land.geojson`, built by `engine/src/land/`). Pieces under 200 m² and strips narrower than 8 m are not offered. A drawn or edited outline must stay on open land. One that reaches onto a building is refused with "Plots must be on open land. That outline reaches onto a building", and the point is marked "On a building". One that crosses a road gets its own message, "That outline crosses a road". The example is a building footprint, so it skips the check.
- **Answer first.** The number is on top, then the input line, then the design cards. Everything legal sits behind **Details**.
- **Road widths.** Road sides on the same road share one width chip, and unnamed roads read "Unnamed road". Typed widths and floor heights use a − and + stepper with the unit inside, and typing and the arrow keys still work.
- **Share.** **Copy link**, **Download PDF report**, **Download 3D model (.glb)** and **Copy summary**. The PDF report is written in the browser by a small built-in PDF writer, with no new dependency, loaded on the first click. It holds the date, a map snapshot, the plot, the number, each design with pass or fail, the rules with English source lines and links, what the tool does not check, and the disclaimer "This is a feasibility study, not a permit review" (`app/src/report/`). The 3D model is a GLB in local metres, Y up, with named nodes (the envelope, the design, the plot and the buildings within 150 m), written without a dependency (`app/src/export/`).
- **Shareable link.** While an answer shows, the address holds the plot outline, the road sides and widths, the building type, the selected design and the floor view, for example `#/1/p/<outline>/r/8-31,10-x/t/condo/d/courtyard/f/20`. The outline is stored to about 1 cm in about 4 characters a corner, so a 120-corner plot stays under 2,000 characters. The example plot is `/x/1` in place of an outline, and it always opens the app's own demo plot. Any other outline must pass the open-land check, or the landing page says "This link's plot is not on open land." A damaged or old link says why, for example "This link could not be opened: a road width is outside 1 to 200 m." The address holds no names, times or identifiers (`app/src/share/urlState.ts`).
- **Rules on the model.** Each rule that shapes the envelope is drawn on the 3D model with an English label: clearance lines on the ground (such as "6 m clearance"), the road height plane as a tilted surface, a height ceiling, and the open space kept free. The binding rules show by default and the others only while shown from Rules with **Show on the model**. A label opens its rule in Details (`engine/src/ruleGeometry/`).
- **View from a floor.** The camera stands 1.6 m above the floor of the chosen storey, facing the widest marked road, with a "Looking out from floor N (H m)" card, − and + for the floor, and **Exit**. Dragging turns the view where the eye stands. Labels, markers and the envelope are hidden inside it. The floor is kept in a shared link (`/f/N`).
- **Search.** An offline list of 214 places (stations, major roads, districts and landmarks in the covered area, from OpenStreetMap, `research/site/places.geojson`). It tolerates spelling: "Lumpini" finds Lumphini and "Prom Pong" finds Phrom Phong. No geocoding service is called.
- **How it works.** A full page over the map with the data sources, the method, accuracy, limits, the stated assumptions and credits (`app/src/about/`, text in `research/how-it-works.md`). "Back to the map" or Escape closes it.
- **Map controls.** One column of 40 px buttons: zoom in and out; the 3D/top switch and the 360° turn; then turn 45° left, turn 45° right, face north (a needle that turns with the map) and sun and shadows (with presets for 21 March, 21 June, 21 September and 21 December). Mouse and touch still rotate freely. The 360° turn stops on any click or key. A third group holds **Hide the controls**, which leaves only the 3D model (Escape or **Show the controls** brings the rest back), and **Full screen**.
- **Sun.** The sun starts at the real Bangkok time (held between 07:00 and 18:00). Its card has the date presets, **Back to now**, and **Play the day**, which runs 07:00 to 18:00 in 12 seconds (off under reduced motion).
- **Help.** A term with a dotted underline shows its first sentence on hover or focus. "?" opens a side sheet with a search box.
- **Panel.** The header holds **New plot** and "?". A ⋯ menu hides or widens the panel; the `[` key also hides it (not while typing in a field).
- **Phone.** A bottom sheet with large touch targets, the landing page laid out for the screen, and the plot centred above the sheet.
- **A site model.** The ground looks like an architect's model in warm grey, with only major roads and districts labelled, in English. Neighbouring buildings are matte clay, lit by the sun for the chosen date and time, and they cast shadows. Building edges are warm-ink roof outlines, with vertical lines only at corners that turn by more than 20°.
- **Errors.** If the app or the map fails, a backstop shows "Something went wrong. Reload the plot." with **Reload**, which keeps the address.
- **Calm wording.** A rule whose reading is not settled is marked "not yet confirmed" in a quiet grey, never as a pass.

## Repo map

| Path | What it is |
|---|---|
| `engine/` | The rule engine in TypeScript: plot checks, eligibility, road-access class, the envelope, rule costs, designs and the checker. It computes every number. `engine/src/land/` finds open land and the road sides of a plot, and `engine/src/ruleGeometry/` turns an analysis into the labelled 3D markers for each rule. |
| `app/` | The Plotwise front end, in Vite + React: MapLibre + Terra Draw for the map and drawing, deck.gl for 3D, the explanation, glossary, search, PDF report (`app/src/report/`), 3D model export (`app/src/export/`), shareable link (`app/src/share/`) and How it works page (`app/src/about/`). The engine runs in Web Workers, imported as source (`@engine` alias). |
| `api/` | `explain.ts`: the optional AI wording for the explanation. It is off unless a key is set (see "AI wording"). |
| `eval/` | An independent accuracy eval. Expected values were committed before the engine was run (`355036e`), and the eval never imports it. `RULINGS.md` lists checks that differ by a recorded legal ruling. |
| `research/` | `rules.json` (each rule with its clause, links and status), `check-links.mjs` and its report `link-check.md`, `gaps.md` (what the tool doesn't model), `how-it-works.md` (the How it works text), `glossary.md`, `assumptions.md`, `corrections.md`, the traced zone, the demo plot, baked OSM data (`site/`, including `open-land.geojson` and the `places.geojson` search list). |
| `RULES.md` | The rule stack with sources. UNVERIFIED readings are marked. |
| `PLAN.md` | The build plan: geometry, designs, break cases. |
| `DECISIONS.md` | One line per decision: what was chosen, why, and what would come next. |
| `briefs/`, `reports/` | Work orders to each agent lane and their reports, with measurements. `R5-legal-audit.md` checks client-facing text against the law. |
| `tools/transcripts/` | Renders Claude Code session logs to HTML/MD, with redaction. |

## How the envelope is computed

- **Units.** All geometry is in metres in UTM 47N (EPSG:32647, via proj4), never in degrees.
- **Setbacks per edge.** Each edge's required distance is the strictest rule that applies to it. Its forbidden zone is a round-cap buffer of that edge segment. Footprint = plot − union of buffers (clipper2-ts), which is exact on concave plots.
- **Per storey.** Setbacks change with height (9 m, 23 m), so each storey gets its own footprint, and the envelope is a stack of storey slabs.
- **The 2:1 road rule is also a setback.** At height z, a storey must be at least z/2 − ROW from the road edge segment. The same buffer operation covers every rule.
- **Caps on top.** Road access sets the building class in three tiers. If the best road is under 10 m wide, only a low-rise building is allowed (under 23 m and under 10,000 m²). A road of 10 to 18 m allows at most 30,000 m². A road of 18 m or more sets no access cap. FAR, open space and the high-rise rules then cap the total. A rule's cost is the whole analysis re-run with that rule off, class included.
- **Permitted use by size.** The plan's use table is a set of size bands for each zone and use, from clauses 15–17 of the plan. In zones Y.8 to Y.10, commercial splits at 5,000 and 10,000 m². Office is allowed up to 10,000 m² in Y.9 and Y.10, and Y.8 office has bands at 1,000, 2,000, 5,000 and 10,000 m². A Y.8 hotel is allowed up to 50 rooms. P.5 is unchanged.

## Rule sources

Every rule in `research/rules.json` carries its links. The app shows the official source as the rule's source line (for example "Bangkok Building Control Bylaw 2001, section 49") and a small "archived copy" link to a Wayback Machine copy of the same file and page. `node research/check-links.mjs` checks every link:
- the address must answer as a PDF or a web page;
- `#page=N` must be inside the PDF;
- a text pointer must match text on the page;
- an archived copy must match the live file's page count.

The last run (`research/link-check.md`) passed 66 of 75 links and failed none. The other 9 are government pages that refuse automated requests. Each is accepted because its archived copy passed.

## How correctness is checked

- **Engine tests.** `cd engine && npx vitest run`: 259 tests in 13 files. **App tests.** `cd app && npx vitest run`: 218 tests in 26 files, including the English guard on the PDF report and the How it works page.
- **Drawing check.** `cd app && npx tsx scripts/check-draw.mts` drives Terra Draw headlessly and prints 10 "ok" lines: corners are kept when the outline closes on the first corner, on Enter and on a double-click (including a 4.3 m edge), the corner counter follows each click, and a reshape that crosses itself is put back, idempotently.
- **Checker isolation.** The pass/fail checker measures finished volumes from scratch. `engine/test/isolation.test.ts` asserts it never loads the envelope code, so a generator bug shows up as FAIL. A design's verdict is the checker's, not the generator's.
- **Independent eval.** A separate agent on a different model wrote expected values from `RULES.md` alone and committed them before running the engine. Now 133 of 140 checks pass. The other 7 differ by a recorded legal ruling (`eval/RULINGS.md`), and none fail (`cd eval && npm test`).
- **QA.** A tester session attacks the live app in a real browser and re-runs `reports/11-retest-checklist.md` on each deploy. Its findings drove the 2:1 fix on concave plots, input validation, the road-access classes and honest rule costs (see `DECISIONS.md`).
- **Legal audit.** `reports/R5-legal-audit.md` compares every client-facing string with the law. A check the tool doesn't run shows as grey "Not checked", never green.

## AI wording

The explanation on the **Why** tab under Details is rule-based. It restates the engine's numbers and invents none. An optional AI path (`api/explain.ts`) can reword it. It is off by default, and off on the live site.

- **To turn it on,** set `EXPLAIN_PROVIDER=groq` and `EXPLAIN_API_KEY` (the provider key) on the server. `EXPLAIN_MODEL` changes the model, and `EXPLAIN_ALLOWED_ORIGINS` lists the sites allowed to call the endpoint. The key stays on the server and never reaches the browser.
- **Checks on the reply.** The app shows the AI text only if every number in it is one the engine produced, and only if it changed the wording alone, in plain English. Otherwise it shows the plain text with a note.
- **Server-side checks.** Calls from other sites are refused (403). The body is capped at 64 KB, the text to reword at 8 KB and the facts at 16 KB (413). The text must have the explanation's own section headings, or it is refused (400). The server runs the same number and wording guard on the reply as the browser does, and returns 422 with no text if it fails.
- **Rate limits and timeouts.** 10 requests per address per 10 minutes (an IPv6 address counts by its /64) and 500 a day in total, each returning 429. The model call is cut off after 25 seconds (504), inside the function's 30-second limit. The counts are kept in memory in each function instance, so they are best effort, not a spend cap.
- **Before turning it on,** follow the go-live checklist in `api/README.md`: set a spend cap on the provider key (the only hard limit on cost), set the key for production only, and check that `GET` reports it on and a forged localhost `POST` gets 403.

`api/README.md` has the details and a local test.

## Run locally

```
cd engine && npm ci && npx vitest run
cd ../app && npm ci && npx vitest run
npm run build && npm run preview   # production build
npm run dev                        # http://localhost:5173
npx tsx scripts/check-draw.mts     # drawing check, 10 ok lines
cd ../eval && npm ci && npm test
cd .. && node research/check-links.mjs   # checks every rule link
```

If the dev server shows a blank map (MapLibre's tile worker failing to load), use the production build with `preview`.

## Data

- **Neighbours:** OpenStreetMap buildings (1,588) and roads (1,123) within about 700 m of the demo plot, baked into the repo. Outside that area they are fetched live.
- **Heights:** the `height` tag, else `building:levels` × 3.2 m, else a 9 m default drawn lighter as "estimated".
- **Zone:** hand-traced from the official BMA 1:15,000 sheets, accurate to about ±20 m. A plot in a zone the tool doesn't model is refused, with no envelope or designs.
- **Stations:** rail platform outlines from OSM, measured from the platform boundary as the plan says (clause 37).
- **Base map:** OpenFreeMap, restyled in `app/src/mapStyle.ts`. No paid keys.
- **Open land:** city blocks bounded by OSM roads, minus building footprints, baked for the area around the demo plot.
- **Places:** 214 stations, roads, districts and landmarks from OSM in the covered area, for the offline search.

## Known limits

The full list, sorted by which way each gap errs, is `research/gaps.md`. The ones that could **overstate** what is allowed come first:

- **Fire road and basement** (A1, A2). The paved fire road round a high-rise is not checked. The basement is assumed, not placed, though the law keeps it 6 m back below ground too.
- **Road access beyond the frontage** (A3, A4). Connecting roads, the vacant 12 m strip and distance-to-road tests are shown as "Not checked".
- **Fire and life-safety space** (A6). Fire-engine and ambulance bays, roof clear area and refuge rooms are not modelled, and they take floor area.
- **Parking and size bands** (A7–A9). Parking tests the average unit size, not each unit, and treats commercial as 1 car per 60 m². Plan size bands use above-ground area.
- **Station and use coverage** (A5, A10). Which rail lines count as "mass transit" is not settled in law. The app offers condominium, hotel and office. The engine assesses those plus commercial, in Y.8–Y.10 and P.5 only.

Other limits:

- **Market assumptions.** Efficiency, unit size and cost per m² come from sourced but dated Bangkok figures (`research/assumptions.md`), labelled ASSUMPTION. Hotel and office efficiency and commercial cost have no source and are left blank.
- **Design proportions.** Plate size, a 3-storey podium, slab depth, wing and yard widths are the tool's own choices (`DESIGN_ASSUMPTIONS`), not law. "Max floor area" is the best of a few candidates, not a true optimum.
- **Plot and zone accuracy.** The demo plot is a building footprint, not land-title lines. The zone edge is good to about ±20 m. Soi 17 (edge K) has no sourced width, so the user types it.
- **UNVERIFIED readings.** These include which of two road-setback rules takes precedence and whether basements count towards FAR. Every roofed floor is counted, the cautious reading.
- **Hosting.** Vercel's free tier rate-limits deploys, so only `main` deploys and branch previews are off.
- **Speed.** Dragging a corner keeps only the envelope live; costs and designs run on release. Under heavy CPU load QA measured 35–42 fps. Analysis and designs take 32 ms median and 163 ms worst on 400 random plots (`reports/09-hardening.md`).
