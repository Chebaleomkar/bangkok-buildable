# Bangkok Buildable

A plot-feasibility tool for one Bangkok zone (พ.5, the 2013 Bangkok Comprehensive Plan, around Asok). The user draws any plot shape on a map, marks which edges face a road and how wide each road is, and picks condo, hotel or office. The tool then shows:
- the rules that apply, each with its Thai source;
- the allowed 3D envelope, storey by storey, among the real neighbouring buildings;
- what each rule costs in floor area;
- four concept designs, each with an area statement and an independent pass/fail checklist.

Everything updates live, with no reload. Every number comes from a deterministic rule engine; no LLM computes compliance.

**Live:** https://bangkok-buildable-delta.vercel.app

## Try it in 60 seconds

1. Open the live link and wait for the map. The buttons stay grey until it loads.
2. **1 Plot** → **Load demo plot**. This is a real OSM footprint near Asok: 2,492 m², 13 edges, concave, labelled illustrative.
3. **2 Road edges** → tick **I** (Sukhumvit Road). The width prefills to 31 m, sourced from BMA road tables. The envelope appears.
4. **3 Building type** → **Condo**.
5. Open the **Designs** tab. It shows four options, each with an area statement, a checklist and failures pinned on the 3D model.
6. Back on **Rules and envelope**, switch **B49** (the 2:1 height-to-road rule) off. The envelope grows and the rule's cost in m² is shown. Switch it back on.

## Repo map

| Path | What it is |
|---|---|
| `engine/` | The rule engine in TypeScript: plot checks, eligibility, the envelope, designs and the checker. It computes every number. |
| `app/` | Vite + React app: MapLibre + Terra Draw for the map and drawing, deck.gl for 3D. It imports `engine/` as source (`@engine` alias), and the engine runs in Web Workers. |
| `eval/` | An independent accuracy eval. `expected.mjs` was committed before the engine was run (`355036e`) and never imports it. |
| `research/` | `rules.json` (each rule with its Thai clause, link and status), the traced zone, the demo plot, baked OSM data (`site/`), assumptions, `corrections.md`. |
| `RULES.md` | The rule stack with sources. UNVERIFIED items are marked. |
| `PLAN.md` | The build plan: geometry, designs, break cases. |
| `DECISIONS.md` | One line per decision: what was chosen, why, and what would come next. |
| `briefs/`, `reports/` | Work orders to each agent lane, and their reports, with measurements and screenshots. |
| `tools/transcripts/` | Renders Claude Code session logs to HTML/MD, with redaction. |

## How the envelope is computed

- **Units.** All geometry is in metres in UTM 47N (EPSG:32647, via proj4), never in degrees.
- **Setbacks per edge.** Each edge's required distance is the strictest rule that applies to it. The forbidden zone is a round-cap buffer of that edge at that distance. Footprint = plot − union of buffers (clipper2-ts), which is exact on concave plots.
- **Per storey.** Setbacks change with height (9 m, 23 m), so the footprint is recomputed for each storey. The envelope is a stack of storey slabs.
- **The 2:1 road rule (B49) is also a setback.** At storey height z, the distance to each road edge segment must be at least z/2 − ROW. One geometry path covers every rule.
- **Budgets on top.** FAR, open space (the largest of plan OSR, 30% of land and 30% of the largest floor) and the high-rise and extra-large rules (MR 33, applied building-wide) cap the total. Each rule can be switched off to show what it costs.

## How correctness is checked

- **Engine tests.** `cd engine && npm test` runs 107 tests in 7 files, all passing.
- **Checker isolation.** The pass/fail checker measures finished volumes from scratch. `engine/test/isolation.test.ts` asserts it never loads the envelope code, so a generator bug shows up as FAIL. A design's verdict is the checker's, not the generator's.
- **Independent eval.** A separate agent on a different model wrote the expected values from `RULES.md` alone, then committed them before running the engine. Result: 94 of 97 pre-registered checks pass (96.9%), or 94 of 98 with one check added afterwards (`cd eval && npm test`). Each disagreement is traced in `reports/06-eval.md`.
- **QA.** A tester session tries the break cases from `PLAN.md` §7 in a real browser. Fixes from it include B49 on concave plots and the rejection of road width 0 (`DECISIONS.md`).

## Run locally

```
cd engine && npm ci && npm test
cd ../app && npm ci
npm run build && npm run preview   # production build; the map works here
npm run dev                        # http://localhost:5173
cd ../eval && npm ci && npm test
```

The dev server can leave MapLibre's tile worker failing to load, which shows a blank map. The production build with `preview` works.

## Data

- **Neighbours:** OpenStreetMap buildings (1,588) and roads (1,123) within about 700 m of the demo plot, baked into the repo. Outside that area they are fetched live.
- **Heights:** the `height` tag, else `building:levels` × 3.2 m, else a 9 m default drawn lighter as "estimated".
- **Zone:** hand-traced from the official BMA 1:15,000 sheets, accurate to about ±20 m. The demo plot sits at least 30 m inside the edge.
- **Base map:** OpenFreeMap. No paid keys.

## Known limits

- **Plot and zone accuracy.** The plot is a building footprint, not land-title lines, and the zone edge is good to about ±20 m. Cadastral data and the official BMA layer would fix both.
- **Road edges.** B49 measures to the plot's road edge, not the real road centreline. Soi 17 (edge K) has no sourced width, so the user must type it.
- **Typologies.** They are rectangles aligned to the main road, so they waste area on oddly angled plots. "Max floor area" is the best of a few candidates, not a true optimum.
- **UNVERIFIED readings.** B50 vs M55-41 precedence, whether basements count towards FAR, and P4 status. Eval case 8 still disagrees on B50.
- **Not modelled.** FAR bonuses (named, not applied), the P7 connecting-road test, and M33-8 fire-service bays.
- **Speed.** Dragging with a live envelope runs at about 55 fps, not 120. Some jagged 11–12-vertex plots take up to 550 ms to analyse.
- **3D detail.** Shadows fall on the ground only, and pin labels can overlap.
- **Assumptions.** Market figures (efficiency, unit size, cost) are labelled ASSUMPTION or left blank when unsourced.
