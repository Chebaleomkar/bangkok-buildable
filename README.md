# Plotwise · Bangkok

Plotwise shows what can be built on a Bangkok plot. It applies the 2013 Bangkok Comprehensive Plan and the building law, with the demo at Asok (Commercial zone P.5). The user draws a plot on the map. Plotwise finds the road sides from the map's roads, assumes a condominium, and shows the answer at once:
- one floor-area figure, with the envelope's height and storeys;
- four concept designs as cards, each with a pass tick or a fail cross;
- behind "Details", the reasons, the rules with links to their official sources and archived copies, each design's checklist, and the settings.

Road widths are never guessed. A road side with a sourced width (Sukhumvit Road, 31 m) is filled in. Any other side asks "Road width?" and the answer waits until a width is picked. Everything updates live, with no reload. Every number comes from a deterministic rule engine. The app is in English only. Rule names, sources and zone names are written out in words, with no rule codes, Thai text or maths signs.

The repo and the live URL keep the project's first name, bangkok-buildable.

**Live:** https://bangkok-buildable-delta.vercel.app

## Try it in 60 seconds

1. Open the live link. The landing page sits over the 3D city, which turns slowly behind it. It has one line, "See what you can build on any Bangkok plot in 30 seconds.", a big **Pick a plot** button and a small **Try an example**. Both stay grey until the map loads.
2. Press **Try an example**. This loads a real OSM footprint near Asok (2,492 m², 13 edges, concave, labelled illustrative). It marks the side on Sukhumvit Road at its sourced 31 m and assumes a condominium. About 2 seconds later the answer shows 24,918 m² you can build.
3. Look at the chips above the number. The building chip switches between Condo, Hotel and Office. The Sukhumvit Road chip shows its width and a remove button. A "+" chip offers Soi Sukhumvit 17, which the map shows but which has no sourced width.
4. Add Soi 17. Its chip asks "Road width?" with quick picks of 6, 8, 10, 12, 18 and 30 m, plus "Other…". No number shows until a width is picked. At 10 m the answer is 13,404 m². Remove the chip and it is 24,918 m² again.
5. Below the number, the four design cards all show a pass tick. Picking a card shows that design on the map, and picking it again takes it off.
6. Open **Details**. It has four tabs.
   - **Why** shows Allowed (24,918 m², from the floor area ratio of 10) against Fits (50,128 m² in the envelope, 71 storeys), what limits the answer, the explanation and the floor table.
   - **Rules** lists each rule with its cost and links to its official source and an archived copy. Switch off the road height plane (the 2:1 height-to-road rule), and the envelope grows by the cost shown. Switch it back on.
   - **Design checks** has each design's area statement and pass/fail checklist.
   - **Settings** holds the station distance (58 m to BTS Asok, inside the plan's 500 m) and the floor heights.
7. Try the map controls: zoom, the 3D/top switch and the 360° button. The **View** menu (⋯) holds turn 45° left, turn 45° right and face north. Try **Copy summary** (it includes the date and the rule sources) and the glossary.
8. Press **New plot** and then **Pick a plot** to draw your own. Click each corner on the map; the camera looks straight down while drawing so a corner lands where the click is. Closing the outline goes straight to the answer.

To break it, follow `reports/11-retest-checklist.md`, the QA tester's re-test with expected values.

## What the screen looks like

- **Brand.** "Plotwise" with a small "Bangkok" tag. The mark is a plot outline with a block rising from it. It appears in the header, the browser tab, the favicon and the share image.
- **Colour.** Warm sand and off-white surfaces, charcoal text and one tangerine accent: `#C2410C` for buttons and text (it passes AA with white text) and a brighter `#F26A1B` for the plot, envelope and road edges. The designs are a deep burnt orange. Tangerine was chosen over emerald because the rail lines and station pills are already green.
- **A site model.** The ground looks like an architect's model in warm grey, with only major roads and districts labelled, in English. Neighbouring buildings are matte clay, lit by the sun for the chosen date and time, and they cast shadows.
- **One number first.** The answer screen shows the figure, the height and storeys chips, and the design cards. Everything legal sits behind **Details**.
- **Three map controls.** Zoom, the 3D/top switch and the 360° play button are visible. The View menu holds the turns and face north, which keeps the tilt. Mouse and touch still rotate freely.
- **Collapsible panel.** The chevron or the `[` key hides the panel (not while typing in a field). A small pill then shows the headline, and the map pans to use the freed space.

## Coming in the next checkpoints

These are planned for checkpoints C and D (`briefs/19-plotwise.md`) and are not on the live site yet:
- **Open-land picking (C).** Click an open block (a city block bounded by roads, minus existing buildings) to make it the plot, and refuse any outline that touches a building. The geometry is built and tested in `engine/src/land/` with `research/site/open-land.geojson`; the map does not use it yet.
- **Place search (D).** Type a station, road or district and the map flies there, from an offline list of places.
- **PDF report (D).** One click saves a client-ready PDF: the map, the number, the designs with pass or fail, the rules with sources, the date and a disclaimer. Built on branch `plotwise-report`.
- **How it works page (D).** Data sources, method, accuracy, limits and credits. Built on branch `plotwise-report`.
- **Phone layout (D).** A bottom sheet, large touch targets and the landing page on phones.

## Repo map

| Path | What it is |
|---|---|
| `engine/` | The rule engine in TypeScript: plot checks, eligibility, road-access class, the envelope, rule costs, designs and the checker. It computes every number. `engine/src/land/` finds open land and the road sides of a plot. |
| `app/` | The Plotwise front end, in Vite + React: MapLibre + Terra Draw for the map and drawing, deck.gl for 3D, the explanation and glossary panels. The engine runs in Web Workers, imported as source (`@engine` alias). |
| `api/` | `explain.ts`: the optional AI wording for the explanation. It is off unless a key is set (see "AI wording"). |
| `eval/` | An independent accuracy eval. Expected values were committed before the engine was run (`355036e`), and the eval never imports it. `RULINGS.md` lists checks that differ by a recorded legal ruling. |
| `research/` | `rules.json` (each rule with its clause, links and status), `check-links.mjs` and its report `link-check.md`, `gaps.md` (what the tool doesn't model), `glossary.md`, `assumptions.md`, `corrections.md`, the traced zone, the demo plot, baked OSM data (`site/`). |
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

- **Engine tests.** `cd engine && npx vitest run`: 245 tests in 12 files. **App tests.** `cd app && npx vitest run`: 137 tests in 15 files.
- **Checker isolation.** The pass/fail checker measures finished volumes from scratch. `engine/test/isolation.test.ts` asserts it never loads the envelope code, so a generator bug shows up as FAIL. A design's verdict is the checker's, not the generator's.
- **Independent eval.** A separate agent on a different model wrote expected values from `RULES.md` alone and committed them before running the engine. Now 133 of 140 checks pass. The other 7 differ by a recorded legal ruling (`eval/RULINGS.md`), and none fail (`cd eval && npm test`).
- **QA.** A tester session attacks the live app in a real browser and re-runs `reports/11-retest-checklist.md` on each deploy. Its findings drove the 2:1 fix on concave plots, input validation, the road-access classes and honest rule costs (see `DECISIONS.md`).
- **Legal audit.** `reports/R5-legal-audit.md` compares every client-facing string with the law. A check the tool doesn't run shows as grey "Not checked", never green.

## AI wording

The explanation on the **Why** tab under Details is rule-based. It restates the engine's numbers and invents none. An optional AI path (`api/explain.ts`) can reword it. It is off by default, and off on the live site.

- **To turn it on,** set `EXPLAIN_PROVIDER=groq` and `EXPLAIN_API_KEY` (the provider key) on the server. `EXPLAIN_MODEL` changes the model, and `EXPLAIN_ALLOWED_ORIGINS` lists the sites allowed to call the endpoint. The key stays on the server and never reaches the browser.
- **Checks on the reply.** The app shows the AI text only if every number in it is one the engine produced, and only if it changed the wording alone, in plain English. Otherwise it shows the plain text with a note.
- **Abuse limits.** Calls from other sites are refused, and there is a request limit per address and per day. The counts are kept in memory in each function instance, so the limits are best effort, not a spend cap. Set a spend limit on the provider key as well.

`api/README.md` has the details and a local test.

## Run locally

```
cd engine && npm ci && npx vitest run
cd ../app && npm ci && npx vitest run
npm run build && npm run preview   # production build
npm run dev                        # http://localhost:5173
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
