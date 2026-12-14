# Report 05: Engine wired into the app

## Status

DONE. Acceptance passes on production. The production URL in DECISIONS is wrong: see the first known issue.

- **Production is https://bangkok-buildable-delta.vercel.app.** That is the production alias Vercel assigns to this project (`vercel inspect` on the production deployment lists `bangkok-buildable-delta.vercel.app`, `bangkok-buildable-chebaleomkars-projects.vercel.app` and `…-git-main-…`). It returns 200 signed out.
- **https://bangkok-buildable.vercel.app is not this project.** It is not an alias in this Vercel team, and it serves a different bundle (`index-CaKurwRk.js`, no demo plot, `/site/buildings.geojson` 404). `curl -sI` on it returns 200, but that proves nothing about this app. DECISIONS ("Live URL is https://bangkok-buildable.vercel.app") and brief 05 should switch to the delta URL, or someone must attach the bare name to this project in Vercel, if it is ours to attach.

- Branch `integrate`. `main` was fast-forwarded to it (36f6489..256319a). The head SHA after this report is in the hand-back message.
- Prod URL: https://bangkok-buildable-delta.vercel.app (see above)
- Scope: only `app/`, `vercel.json`, `README.md` and this report were written. `engine/` was not touched. The app consumes `analyze`, `ruleCosts`, `RULES`, `RULE_IDS`, `GEOMETRIC_RULE_IDS`, `ZONES` and `DEFAULT_ASSUMPTIONS`.

## What the client sees

1. **Plot.** Draw it, or press "Load demo plot". That button loads the OSM footprint from `research/demo-plot.geojson`, labelled "Illustrative plot (OSM footprint), not a surveyed lot". Nothing is drawn on page load. "Reshape" edits corners. Area, perimeter and corners update live.
2. **Road edges.** Edges are lettered A, B, C… on the map and in the panel. In road mode, clicking an edge on the map, or ticking it in the panel, marks it as a road. Each road needs a right-of-way width.
   - The width is prefilled only in two cases, and always labelled. A road with a sourced width gets that figure: Sukhumvit Road gets 30 m, citing RULES §4 (Khaosod, 4 Aug 2021). A two-way OSM road with a `lanes` tag gets a lanes estimate of 3.2 m per lane plus 2 m.
   - A one-way carriageway gets no estimate. Its lanes are half a divided road.
   - Otherwise the field stays empty and the prompt asks for the width.
   - With no road, or a width missing, no envelope is computed and a prompt says why.
3. **Building type.** Condominium, hotel or office.
4. **Zone.** The plot is tested against `research/zone.geojson`.
   - Inside: "พ.5 (2013 plan), block พ.5-3 / พ.5-4, traced from BMA sheet (±20 m)", linked to the BMA sheet.
   - Straddling two zones: a warning, and the more restrictive zone by engine FAR is used.
   - Off the traced map, or in ส land: a banner, and the results are greyed out.
5. **Assumptions.** Floor-to-floor heights are editable. The usable-floor minimums and the storey limit are shown, all read from the engine. The context line notes that existing buildings on the plot are hidden.
6. **Results** (every number comes from `analyze` or `ruleCosts`):
   - Envelope height, storeys and volume, with the engine's size-regime explanation.
   - Floor-area card. Two bars compare the plan's cap with what fits in the envelope, the binding rule IDs are named, and a verdict says whether the cap or the envelope binds. Open space required is listed under P2, B52(1)/(2) and M55-33, with the binding row highlighted. A note says FAR counts parking and that P6 bonuses are not applied.
   - Rules list in four groups: shaping the envelope, budgets, conditions, and not triggered. Each rule shows its ID, label, status badge, the engine's value on this plot, its cost and its source link. The badge is solid for CONFIRMED, thin for SINGLE-SOURCE and dashed for UNVERIFIED, like hidden lines on a drawing. Values are per-edge setbacks from `slabs[].setbacks`, budgets, or eligibility findings. Hovering the link shows the Thai clause. Geometric and budget rules have switches. For a rule that is off, the cost shows what switching it back on would cost. An unbounded cost reads "at least".
   - Floor table, ordered as a section (top storey first). It has a cap line at `storeyReachingCap`, floors over the cap greyed, and a total row: `budgets.envelopeAreaM2` beside the last `cumulativeAreaM2`.
   - Eligibility lines: Pass, Fail or Unverified.
   - Concept designs seam (`app/src/designs.ts`). It calls `generateDesigns` if the engine exports it, else it shows "Designs coming".
7. **3D.**
   - Storey slabs are translucent extrusions in one ultramarine accent. Floors above the floor-area cap are fainter.
   - Hovering a slab shows its storey, base and top heights, and its floor-plate area.
   - Road edges are drawn thick in the accent colour, labelled with their width.
   - A self-intersecting outline, drawn or dragged, is refused, and the engine's `at` point is marked "Edges cross here".

## What I ran and results

- `npm run build` (`tsc -b && vite build`): clean, no warnings. `npx oxlint`: clean.
- `npm run dev` now works. I tried the skeleton report's `optimizeDeps.exclude: ['maplibre-gl']` and it broke dev ("maplibregl.Map is not a constructor"), so I removed it. The fix that worked is `server.fs.allow: ['..']` for the engine and research files. Verified with the demo flow on the dev server.
- Bundle split: `maplibre` 1.03 MB, `deck` 0.94 MB, `index` 0.84 MB and the engine worker 0.22 MB, down from one 2.4 MB chunk.
- Vercel install is `cd engine && npm ci && cd ../app && npm ci`. Proven by the production build of main at 481be05 (contains 256319a), whose log shows that install command, built in 14 s, Ready. `curl -sI https://bangkok-buildable-delta.vercel.app` gives 200, and `/site/buildings.geojson` gives 200.

### Acceptance, measured

All runs used the demo plot (2,491.8 m², 13 corners, concave), edge K (87.6 m) as the road, zone พ.5 (2013 plan), driven through kimi-webbridge in a new tab.

| Check | Result |
|---|---|
| K at 12 m, condo | 21 storeys, 68.5 m, 48,377 m³. Stepped by M33-4 (6 m all round, extra-large) and sloped by B49: storey 21 sits 22.3 m back from K |
| B49 off | 100 storeys, 321.3 m (engine storey limit, labelled). Cost "at least 87,013 m² and at least 252.8 m of height" |
| M33-4 off | Wider: 87,124 m³ vs 48,377 m³, the ground floor reaches edges J and E. Cost "11,699 m² and 9.6 m of height" |
| Condo → office | Open-space shares switch to 10% (B52 249 m², M55-33 102 m²) and P2 binds. No reload: a `window` marker survived |
| 12 m → 30 m road | 32 storeys, 103.7 m, 26,146 m² envelope, no reload |
| Floor table total = envelope area | 14,705 m² = 14,705 m² (12 m); 26,146 = 26,146 (30 m) |
| Budget card | Allowed 24,918 m² (P1 and M33-5) vs fits 14,705 m² |
| No road edge | Prompt, no envelope, no worker job |
| Width missing | "Enter the right-of-way width…", no envelope |
| Self-intersection | Drawn bowtie and dragged corner both refused, with the crossing marked |
| Map edge click | A real (CDP) mouse click on edge K toggles it on and off |
| Corner deleted at a road edge | The road mark survives: K stretches to 87.9 m and the envelope recomputes |

The same checks were repeated on **production** (https://bangkok-buildable-delta.vercel.app, a new tab via kimi-webbridge, signed out). Every figure matched the local build exactly: 68.5 m / 21 storeys / 14,705 m²; B49 off 321.3 m; M33-4 off 87,124 m³; office + 30 m 103.7 m and 26,146 m², with the total row equal. The window marker survived (no reload), and `console.error` and `window` errors were empty throughout. Edge K was marked with a real mouse click on the map. The crossing drag was refused and marked. The slab hover read "Storey 12, 36.5–39.7 m above ground, 729 m² floor plate".

I could not open a private window: kimi-webbridge drives the normal profile. The site needs no sign-in, and `curl` without cookies returns the app.

### Smoothness

I drove a corner drag from inside the page with one pointer event per animation frame, 4 s per run. That is a hand-speed drag. The tab was in front, on a 120 Hz display at DPR 1.25.

| Case | fps | p50 frame | p95 frame | worst | envelope redraws |
|---|---|---|---|---|---|
| Idle | 120.2 | | | | |
| Drag, no road (no envelope) | 77.5 | 16.5 ms | 16.7 ms | 41.8 ms | n/a |
| Drag, live envelope, 3 runs | 52.0 / 55.6 / 55.9 | 16.7 ms | 25 ms | 33–50 ms | 164 / 172 / 175 of 211–225 frames |

Later runs were taken with the CPU at 51% from other sessions and Chrome tabs. In that state the same drag measured 30–33 fps on production and 33 fps on the local build, with the same build and input. So production matches local, and the drop is machine load. Production rotation measured 87.6 fps (p95 16.7 ms).

- With a live envelope the map holds about 55 fps, and the envelope updates on about 78% of frames. The limit is main-thread work per pointer move. Terra Draw's own source update is part of it. The zone lookup is 1.3 ms p50, the hidden-building scan 0.2 ms, and a React render 1–3.4 ms (timed with temporary marks, since removed). The deck.gl envelope layer is rebuilt when a new result lands.
- One bug was found and fixed. With no envelope, `[]` was passed fresh on every render, which rebuilt the layer per frame and held the drag at 38 fps.
- A first attempt drove the drag through CDP round trips, which gave about 3.6 moves a second. That is not a real drag, so its 110 fps is not reported as the result.

### After merging the designs engine

My last merge of `main` brought the engine's designs and M33-4 changes. The acceptance was re-run against them:
- 12 m condo: 21 storeys, 68.5 m, 48,382 m³. The envelope and table total are both 14,706 m².
- B49 off: 321.3 m. M33-4 off: 87,126 m³.
- The designs seam now calls `generateDesigns` and lists "Tower on podium, Twin slabs, Courtyard block, Max floor area".
- The floor-area note now shows the engine's `FLOOR_AREA_BASIS_NOTE` and `FAR_BONUS_NOTE`.
- The engine's unused local is fixed, so `noUnusedLocals` and `noUnusedParameters` are back on in `app/tsconfig.app.json`, and `tsc -b` is clean.

The screenshots and the table above predate this merge, so their figures differ by under 0.01%.

## Screenshots

All from production except where noted:

- `reports/05-1-demo-plot-no-road.png`: the demo plot loaded, no road marked, the prompt, no envelope.
- `reports/05-2-road-marked-width-missing.png`: K marked by a map click, width empty, "enter width" and no envelope.
- `reports/05-3-envelope-12m-condo.png`: K at 12 m, condo. The envelope is stepped and sloped.
- `reports/05-4-B49-off-taller.png`: B49 off.
- `reports/05-5-M33-4-off-wider.png`: M33-4 off.
- `reports/05-6-office-30m-budget.png`: office, 30 m. The floor-area card and open space.
- `reports/05-7-floor-table.png`: the floor table with its total row.
- `reports/05-8-crossing-rejected.png`: a corner dragged across an edge, refused, with the crossing marked.
- `reports/05-9-slab-hover.png`: the slab hover readout.
- `reports/05-10-bowtie-local.png` (local build): a drawn bowtie refused, with the crossing marked.

## Decisions

| What | Why | With more time |
|---|---|---|
| Two engine workers, analysis and costs, each with one job in flight and the newest pending | `ruleCosts` is about seven envelopes. Sharing one worker would queue it behind every drag frame. Costs run 180 ms after input settles | Cancel costs mid-run |
| The in-flight answer is shown even if a newer input is pending | Otherwise nothing updates during a continuous drag. The newer job follows within one engine run | Tag results with their input and dim stale panels |
| The cost of a rule that is off = its cost from `ruleCosts` with it switched back on | `ruleCosts` returns enabled rules only, and the brief wants a cost on every toggle | An engine API for this |
| Road marks live in a reducer keyed by edge index, remapped when corners change | A midpoint insert or a corner delete shifts indices. A drag keeps them. A mark is stretched to the nearest surviving corners | |
| Road picking uses MapLibre's `click` plus `deck.pickObject` on the edge layer | deck's layer `onClick` does not fire in interleaved mode here, though `pickObject` finds the edge | Find out why |
| Crossing point for drags: the attempted outline is rebuilt from the pointer | Terra Draw's select mode refuses a crossing drag internally, before our validation runs, so the engine never saw the candidate. Draw mode does call the validation | |
| The self-intersection check runs `analyze` on the main thread with `roads: []` | `parsePlot` returns the crossing before any road check, and the invalid path is cheap | |
| Prefilled widths only from a sourced figure (Sukhumvit 30 m, RULES §4) or a two-way lanes estimate. Both are flagged in Inputs and at the top of Results | DECISIONS "Sukhumvit ROW defaults to 30 m" and brief 05's lanes rule. A one-way carriageway's lanes are half a divided road | A road-width register |
| Zone by traced polygon, with the most restrictive modelled zone (by engine FAR) on a straddle | PLAN §7 | |
| Baked `research/site` copied to `app/public/site/`. Live OSM is used only outside the baked extent | Coordinator's instruction | |
| Buildings with their centroid or most corners on the plot are hidden | Coordinator and DECISIONS. A string key keeps the neighbour layer from rebuilding per drag frame | A ghost outline toggle |
| `noUnusedLocals`/`noUnusedParameters` were turned off while the engine had an unused local, and turned back on once the engine fix landed | `tsc -b` type-checks imported engine source under app flags | |
| `@turf/turf` replaced by the three turf modules used | Smaller main chunk | |
| Look: paper #f6f6f3, ink #23262b, one ultramarine accent #2f45b4, IBM Plex Sans with Plex Sans Thai Looped, sentence-case headings, numbered steps only for the three inputs | STANDING 9. Loopless Thai made "พ.5" read as "w.5". Ultramarine reads as drafting blue and stays clear of the terracotta default | A print view |
| Buttons for "Draw plot" and "Load demo plot" stay disabled until the map has loaded | Found in testing: a click before MapLibre's `load` did nothing | |

## Deviations

- The zone label reads "block พ.5-3 / พ.5-4" (the traced polygon's own block field), not "block พ.5-3". The trace cannot tell the two blocks apart, so naming one would overstate it.
- **Demo-plot frontage.** OSM puts Sukhumvit Road alongside edge I (34.4 m), which prefills 30 m. The 87.6 m edge K runs along Soi Sukhumvit 17, 16 m away, and no Sukhumvit carriageway is parallel within 60 m of K's midpoint. `research/demo-plot.geojson` says the 87.6 m edge faces Sukhumvit. The acceptance runs used K at 12 m as the brief says. Research should re-check which edge fronts Sukhumvit.
- The engine still labels MR 33 rows UNVERIFIED. DECISIONS now says CONFIRMED, and the app shows whatever the engine's rule table says.
- I owned the diff directly as a delegate instead of spawning a code-writing subagent. I did run one independent reviewer (react-reviewer) on the diff. It found a worker exception that would freeze the panel, lost road marks on corner delete, number fields snapping back, the demo flag set on a failed load, and defaulted widths not flagged in Results. All five are fixed.

## Known issues

- **Wrong live URL in DECISIONS** (see Status). The bare `bangkok-buildable.vercel.app` serves something else.

- Drag frame rate is about 55 fps, not 120, with a live envelope (see Smoothness).
- The rule cost lines lag the headline by about 180 ms plus one costs run after an input changes.
- Area, perimeter and edge lengths in the inputs come from the app's UTM shoelace, the same projection as the engine. The engine's `plotAreaM2` is shown in the floor-area ledger.
- The crossing marker stays up to 6 s after the drag becomes valid again.
- `window.__gm` exposes map, draw and deck for browser checks.
- Design UI is not built. The seam lists the design names only, and `app/src/design-ui/` is left for the design-ui branch.
- The costs worker now also runs `generateDesigns`, so cost lines can arrive later after an input change.
