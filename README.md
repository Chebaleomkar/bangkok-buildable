# Bangkok Buildable

A plot-feasibility tool for Bangkok, built for the 2013 Bangkok Comprehensive Plan with the demo at Asok (zone พ.5). The user draws any plot shape on a map, marks which edges face a road and how wide each road is, and picks condominium, hotel or office. The tool then shows:
- the rules that apply, each with its Thai source;
- the allowed 3D envelope, storey by storey, among the real neighbouring buildings;
- what each rule costs in floor area;
- four concept designs, each with an area statement and an independent pass/fail checklist.

Everything updates live, with no reload. Every number comes from a deterministic rule engine. The "Explain this result" panel is rule-based: it restates the engine's numbers and invents none.

**Live:** https://bangkok-buildable-delta.vercel.app

## Try it in 60 seconds

1. Open the live link and wait for the map. Buttons stay grey until it loads.
2. **1 Plot** → **Load demo plot**. This is a real OSM footprint near Asok: 2,492 m², 13 edges, concave, labelled illustrative.
3. **2 Road edges** → tick **I** (Sukhumvit Road). The width prefills to 31 m from BMA road tables. The 500 m station option fills in by itself: 58 m to BTS Asok.
4. **3 Building type** → **Condominium**. The headline reads 24,918 m² allowed (FAR 10), and the envelope holds 50,128 m² in 71 storeys.
5. Open the **Designs** tab. It shows four options, all passing the checks the tool measures, each with an area statement and pins on the 3D model.
6. Back on **Rules and envelope**, switch **B49** (the 2:1 height-to-road rule) off. The envelope grows by the cost shown beside the rule. Switch it back on.
7. Try **Explain this result**, the **glossary**, or **Copy summary** (it includes the date and the rule sources).

To break it, follow `reports/11-retest-checklist.md`, the QA tester's 21-step re-test with expected values.

## Repo map

| Path | What it is |
|---|---|
| `engine/` | The rule engine in TypeScript: plot checks, eligibility, road-access class, the envelope, rule costs, designs and the checker. It computes every number. |
| `app/` | Vite + React app: MapLibre + Terra Draw for the map and drawing, deck.gl for 3D, the Explain and glossary panels. The engine runs in Web Workers, imported as source (`@engine` alias). |
| `api/` | `explain.ts`: the optional LLM path for the Explain panel. It is off in production (see Known limits). |
| `eval/` | An independent accuracy eval. Expected values were committed before the engine was run (`355036e`), and the eval never imports it. `RULINGS.md` lists checks that differ by a recorded legal ruling. |
| `research/` | `rules.json` (each rule with its Thai clause, link and status), `gaps.md` (what the tool doesn't model), `glossary.md`, `assumptions.md`, `corrections.md`, the traced zone, the demo plot, baked OSM data (`site/`). |
| `RULES.md` | The rule stack with sources. UNVERIFIED readings are marked. |
| `PLAN.md` | The build plan: geometry, designs, break cases. |
| `DECISIONS.md` | One line per decision: what was chosen, why, and what would come next. |
| `briefs/`, `reports/` | Work orders to each agent lane and their reports, with measurements. `R5-legal-audit.md` checks client-facing text against the law. |
| `tools/transcripts/` | Renders Claude Code session logs to HTML/MD, with redaction. |

## How the envelope is computed

- **Units.** All geometry is in metres in UTM 47N (EPSG:32647, via proj4), never in degrees.
- **Setbacks per edge.** Each edge's required distance is the strictest rule that applies to it. Its forbidden zone is a round-cap buffer of that edge segment. Footprint = plot − union of buffers (clipper2-ts), which is exact on concave plots.
- **Per storey.** Setbacks change with height (9 m, 23 m), so each storey gets its own footprint, and the envelope is a stack of storey slabs.
- **The 2:1 road rule (B49) is also a setback.** At height z, a storey must be at least z/2 − ROW from the road edge segment. The same buffer operation covers every rule.
- **Caps on top.** Road access sets the building class in three tiers (MR 33 ข้อ ๒): best road under 10 m → low-rise only (< 23 m, < 10,000 m²); 10–18 m → at most 30,000 m²; 18 m or more → no access cap. FAR, open space and the high-rise rules then cap the total. A rule's cost is the whole analysis re-run with that rule off, class included.

## How correctness is checked

- **Engine tests.** `cd engine && npx vitest run`: 175 tests in 9 files. **App tests.** `cd app && npx vitest run`: 43 tests in 4 files, including the Explain panel's grounding guard.
- **Checker isolation.** The pass/fail checker measures finished volumes from scratch. `engine/test/isolation.test.ts` asserts it never loads the envelope code, so a generator bug shows up as FAIL. A design's verdict is the checker's, not the generator's.
- **Independent eval.** A separate agent on a different model wrote expected values from `RULES.md` alone and committed them before running the engine. Now: 133 of 140 checks pass. The other 7 differ by a recorded legal ruling (`eval/RULINGS.md`), and none fail (`cd eval && npm test`).
- **QA.** A tester session attacks the live app in a real browser and re-runs `reports/11-retest-checklist.md` on each deploy. Its findings drove the 2:1 fix on concave plots, input validation, the road-access classes and honest rule costs (see `DECISIONS.md`).
- **Legal audit.** `reports/R5-legal-audit.md` compares every client-facing string with the law. A check the tool doesn't run shows as grey "Not checked", never green.

## Run locally

```
cd engine && npm ci && npx vitest run
cd ../app && npm ci && npx vitest run
npm run build && npm run preview   # production build
npm run dev                        # http://localhost:5173
cd ../eval && npm ci && npm test
```

If the dev server shows a blank map (MapLibre's tile worker failing to load), use the production build with `preview`.

## Data

- **Neighbours:** OpenStreetMap buildings (1,588) and roads (1,123) within about 700 m of the demo plot, baked into the repo. Outside that area they are fetched live.
- **Heights:** the `height` tag, else `building:levels` × 3.2 m, else a 9 m default drawn lighter as "estimated".
- **Zone:** hand-traced from the official BMA 1:15,000 sheets, accurate to about ±20 m. A plot in a zone the tool doesn't model is refused, with no envelope or designs.
- **Stations:** BTS platform outlines from OSM, measured from the platform boundary as the plan says (ข้อ ๓๗).
- **Base map:** OpenFreeMap. No paid keys.

## Known limits

The full list, sorted by which way each gap errs, is `research/gaps.md`. The ones that could **overstate** what is allowed come first:

- **Fire road and basement** (A1, A2). The paved fire road round a high-rise is not checked. The basement is assumed, not placed, though the law keeps it 6 m back below ground too.
- **Road access beyond the frontage** (A3, A4). Connecting roads, the vacant 12 m strip and distance-to-road tests are shown as "Not checked".
- **Fire and life-safety space** (A6). Fire-engine and ambulance bays, roof clear area and refuge rooms are not modelled, and they take floor area.
- **Parking and size bands** (A7–A9). Parking tests the average unit size, not each unit, and treats commercial as 1 car per 60 m². Plan size bands use above-ground area.
- **Station and use coverage** (A5, A10). Which rail lines count as "mass transit" is not settled in law. The app offers condominium, hotel and office; the engine assesses those plus commercial, in ย.8–ย.10 and พ.5 only.

Other limits:

- **Market assumptions.** Efficiency, unit size and cost per m² come from sourced but dated Bangkok figures (`research/assumptions.md`), labelled ASSUMPTION. Hotel and office efficiency and commercial cost have no source and are left blank.
- **Design proportions.** Plate size, a 3-storey podium, slab depth, wing and yard widths are the tool's own choices (`DESIGN_ASSUMPTIONS`), not law. "Max floor area" is the best of a few candidates, not a true optimum.
- **Plot and zone accuracy.** The demo plot is a building footprint, not land-title lines. The zone edge is good to about ±20 m. Soi 17 (edge K) has no sourced width, so the user types it.
- **UNVERIFIED readings.** These include B50 vs M55-41 precedence and whether basements count towards FAR. Every roofed floor is counted, the cautious reading.
- **Hosting.** Vercel's free tier rate-limits deploys, so only `main` deploys and branch previews are off. The Explain panel's LLM path (`api/explain.ts`) stays off until it has auth, a per-IP rate limit and a spend cap.
- **Speed.** Dragging a corner keeps only the envelope live; costs and designs run on release. Under heavy CPU load QA measured 35–42 fps. Analysis + designs take 32 ms median and 163 ms worst on 400 random plots (`reports/09-hardening.md`).
