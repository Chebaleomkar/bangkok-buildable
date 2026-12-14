# PLAN.md — plan for the build session (v1, 14 Dec 2026)

Rules and sources are in `RULES.md`; rule IDs below (`B50`, `M33-4`, `P4`) point there.
Anything marked UNVERIFIED is not confirmed. Do not present it as law in the UI.

---

## 1. The problem and the judging, in my words

A developer owns a plot in Bangkok. Before paying an architect they want three answers: how much can I build, how tall, and roughly what would it look like. The answer comes from a stack of rules (zone table, building-control regulations, Bangkok bylaw) that is split over several documents, mostly in Thai.

We build a browser tool. The user draws a plot (any shape) on a map, picks the road edge(s) and the road width, and picks a building type. The tool shows:
1. the rules that apply, with their source;
2. the **allowed 3D space**, as the intersection of the rules, where each rule visibly changes it;
3. at least two different concept designs inside that space, each with a pass/fail checklist and floor areas that add up;
4. all of it in 3D among the real buildings and roads, updating live.

They judge four things: **thinking** (research depth and calls made where things are unclear), **working with AI** (transcripts from the first session), **execution** (accurate, real site, live, finished; "we will try to break it") and **decisions and writing** (specific, short). The one-pager is read as closely as the tool.

What wins: a tool whose numbers are right and traceable, a visible chain from rule to geometry, and honest labels on what we don't know.

## 2. The zone

**Decision (Omkar, 14 Dec, after my trace of the official sheets): the demo zone is พ.5 (2013 plan), around Asok, Sukhumvit.** My first answer (ย.10) was wrong; see `research/corrections.md` #1. One zone, done properly. Reasons:
- **Rules.** Clean primary text for พ.5 (gazette ข้อ ๒๒): FAR 10, OSR 3% of total floor area (never below the building-control minimum), ≥ 50% of the open space permeable planting (P2b), no setback or height cap in the plan, condo of any size allowed without road conditions, hotel > 80 rooms needs ROW ≥ 12 m or a station within 500 m (RULES P1–P5). High-rise and large-building rules apply on top (M33-x).
- **Site data.** OSM sample, 400 m radius around each spot (Overpass, 14 Dec 2026):

| Spot | Buildings | with `height` | with `building:levels` | Road width tags | Road lane tags |
|---|---|---|---|---|---|
| **Asok–Sukhumvit** | 463 | 10 (2%) | **209 (45%)** | 0 | 45 of 237 |
| Ari–Phahonyothin | 583 | 2 | 141 (24%) | 0 | 14 of 252 |
| Sathorn–Silom | 331 | 1 | 73 (22%) | 5 | 26 of 203 |
| Thonglor | 395 | 3 | 35 (9%) | 0 | 22 of 162 |
| Ratchada–Huai Khwang | 121 | 0 | 3 | 0 | 25 of 179 |

Verdict: OSM footprints are dense and good everywhere except Ratchada. **Heights come from `building:levels` × floor height** (Asok: ~45% tagged), with a default for the rest, drawn in a different shade and labelled "estimated". No road has a width tag, so **road width is a user input** with a default taken from `lanes` (about 3 m per lane + shoulders, labelled "estimate"). Overture was not sampled (decision 9: skip unless OSM heights are unusable).

**Zone finding (closed).** The official BMA 1:15,000 district sheets (Watthana 1039, Khlong Toei 1033, 2013 plan) put the Asok core in the red block พ.5-3 (north-east of Sukhumvit) and พ.5-4 (south-west). ย.10-4 begins east of the Asok–Din Daeng road. I georeferenced the sheets on their printed UTM 47N grid (WGS84; fit residual ≤ 1 m), traced the zones from a 200 dpi raster, and baked the result as `research/zone.geojson` (±700 m box). **Likely error ±20 m at zone edges** (edges follow OSM roads to a median of about 17 m). The demo plot is ≥ 230 m from any zone edge. The tool must still keep the zone as a config value and show the plan year with the code.
- Data: `research/zone.geojson`, `research/demo-plot.geojson`, `research/site/buildings.geojson`, `research/site/roads.geojson`. The BMA servers are still unreachable from this machine, so the sheets came through a Wayback copy.

## 3. Rule stack in one paragraph

Plan (FAR/OSR/eligibility) → bylaw 2544 (height 2:1, road setback by road width, open space, frontage) → MR 55 (boundary distances 2 m / 3 m, inter-building spacing) → MR 33 (≥ 23 m or ≥ 10,000 m²: 6 m all round, 12 m frontage on a ≥ 10 m road, FAR ≤ 10, 30% open land). Where rules overlap, the stricter wins and the checklist shows both (RULES §6). Every rule row has its Thai clause and a link.

## 4. Road-dependent and type-dependent rules

See RULES §4 and §5. The short version for the UI inputs:

| Input | Drives |
|---|---|
| Road edge(s) chosen, ROW width | B50 setback band, B49 slope, M33-2 access, P4 conditions 1/2/3 |
| Frontage length on that road | M33-2 (≥ 12 m), B52(6)/B53 (1/6 or 1/8 of perimeter) |
| Corner (two road edges) | B51 splay (roads 3–8 m), M55-45/46 |
| Within 500 m of a station (toggle) | P4 alternative to road width |
| Building type (condo, hotel, office) and size | P4 eligibility, M33-6 open land, M55-33 |
| Floors, height, GFA | 23 m and 10,000 m² thresholds (M33-1), 3-floor and 12 m frontage splits (B52(6)) |

## 5. Geometry

All computation in a local metric frame (UTM 47N, EPSG:32647, via proj4), so areas are in m². Convert to lon/lat only for drawing.

**Plot.** Polygon from the map, validated first (see §7). Edges are labelled `road` or `side/rear` by the user (click an edge).

**Per-edge setback, any shape, concave included.** For each edge `i` with required distance `d_i` (the max of every footprint rule that applies to that edge), the forbidden zone is `buffer(segment_i, d_i)` with round caps. Allowed footprint = `plot − ∪ forbidden_i`. This is "at least d from that boundary segment" exactly, and it is robust for concave plots. Use Clipper (WASM, `ClipperOffset` on open paths) or polygon-clipping plus manual buffers; **do not use turf.buffer on the whole polygon**, because it applies one distance to all edges.

**Per-edge distance `d_i`:**
- road edge: `max(B50 setback, M33-4 if the building is high-rise or extra-large)`. B50 for a road < 10 m is measured from the **centre line**, so `d = 6 − W/2` when the plot line is the road edge; when the plot line is further in, use the real distance.
- other edges: `M55-50` (2 m / 3 m) up to 23 m, M33-4 (6 m) from 23 m or from 10,000 m².
- since the distance depends on the height class, the footprint is computed per **height class** (below 9 m, 9–23 m, ≥ 23 m). That is a stepped envelope, not one solid.

**Sloped height (B49).** For each road edge with road width `W`, the maximum height at a point `p` is `2 × (distance from p to the road's near boundary + W)`. That is a plane per road edge; take the minimum over road edges. Render by **storey slabs**: for floor `k` with top height `z_k`, `A_k = allowed footprint(class of z_k) ∩ { p : planes(p) ≥ z_k }`. The envelope is the stack of `A_k`. Exact at storey resolution, no CSG, and Σ area(`A_k`) gives the maximum floor area under the envelope.

**Rules as toggleable constraints.** Each rule is an object `{id, label, kind, params, source}` with `kind` one of `footprint-offset`, `height-plane`, `area-budget`, `eligibility`. The envelope = intersection of the enabled geometric ones. The UI lists them with checkboxes; toggling recomputes the envelope and shows the delta in m² and m³. FAR and open-space rules are budgets drawn as numbers next to the envelope.

**Floor-area arithmetic (visible).** Show a table: per storey, footprint m², cumulative GFA, against FAR cap (P1), M33-5 cap, OSR open space (P2), 30% land (B52/M33-6). Open space = plot − building footprint at ground (and outdoor car park counts as vacant per M33-1). `GFA ≤ min(FAR × plot, 10 × plot)`.

**Assumptions to put on screen, user-editable:** floor-to-floor 3.2 m (residential), ground floor 4.5 m, roof deck as the height reference (M33-1), rooftop equipment not counted (M55-44 para 3, UNVERIFIED for the bylaw).

## 6. Concept designs and the checker

Three archetypes, genuinely different in form and in which rule binds:
1. **Tower on podium.** One slender tower, plus a 2–4 storey podium on the road edge. Binding rules: B49 slope, M33-4 setback, OSR.
2. **Twin slabs.** Two parallel slabs ≥ 6 m apart (fire road, M33-3), shorter than the tower. Binding: footprint after setbacks, inter-building spacing.
3. **Courtyard block (perimeter).** Ring around an open yard, 8–12 floors. Binding: B52(6) frontage, open space.

Generator: for each archetype, choose a footprint inside the allowed footprint of the right height class, then choose floors to hit as much of the FAR as the slope allows. It emits a list of volumes `{polygon, base z, top z}`.

**Checker is separate code.** It takes only `(plot, road edges with widths, type, volumes)` and measures from scratch: min distance from each volume to each boundary edge, height against the 2:1 plane at every vertex and at sampled points, GFA, open space under each of the three definitions, frontage length, 6 m between volumes, thresholds (23 m, 10,000 m²), eligibility. It never calls the envelope code. If the generator is wrong, the checklist must show a FAIL, and that is how we test both. Each line: rule ID, required, measured, PASS/FAIL, source link.

## 7. Break cases to build and test

| Case | Expected behaviour |
|---|---|
| Self-intersecting polygon | Reject on draw with a clear message; show the crossing point. |
| Sliver (very thin, or area under a minimum, e.g. < 200 m²) | Warn; compute anyway; "nothing fits" message if the allowed footprint is empty. |
| Fewer than 3 points, repeated points, zero area | Ignore the point or refuse; never crash. |
| Concave plot, plot with a notch | Per-edge buffer handles it. Test an L-shape and a U-shape. |
| Plot where setbacks leave nothing | "No buildable area", list which rule removed it, and the toggle that restores it. |
| No road edge chosen | Default to nothing selected → block the result and ask. Do not guess a road. |
| Road width missing | Use the lanes estimate, label it estimate; allow override. |
| Plot touches two roads | Corner logic (B51 splay, minimum over roads). |
| Plot outside the zone / outside the baked polygon | Show a banner: "outside พ.5 (2013 plan)"; keep drawing allowed, results disabled or greyed. Plot straddling two zones: use the more restrictive zone and say so. |
| Very large plot (> 30,000 m²) or very small (< 100 m²) | M33-2 wider road rule, or "below the size where this model applies". |
| Condo with road < 10 m (M33-2 fails) | Show that a high-rise is not allowed by access rules; designs that need it are marked FAIL, not hidden. |
| Rapid edits (dragging vertices) | Debounce geometry to animation frames; keep the previous result visible. |

## 8. Stack

| Part | Choice | Why |
|---|---|---|
| App | Vite + React + TypeScript, static hosting (Vercel) | Already decided in `DECISIONS.md`. No backend. |
| Map and drawing | MapLibre GL JS + Terra Draw | Free, no key, vector tiles, vertex editing. |
| Base tiles | OpenFreeMap or Protomaps (PMTiles) | No key, no quota on our side. |
| 3D | deck.gl on MapLibre (`MapboxOverlay`, interleaved) | Georeferenced; extruded `PolygonLayer` per storey slab, no CSG needed; handles thousands of extrusions. |
| Geometry | Clipper (WASM) for offsets and boolean ops, proj4 for UTM 47N, a small custom module for planes and sampling | Exact distances, concave-safe. |
| Site data | **Pre-baked GeoJSON** of OSM buildings and roads for a ~700 m box around the demo plot (Overpass, saved in the repo). Runtime Overpass call only as a fallback when the plot is moved. | Avoids rate limits and keeps the demo smooth offline. |
| Zone polygon | Baked GeoJSON (see §2) | BMA services are not reachable from here. |
| Smoothness | Geometry in a Web Worker; debounce; instanced layers; context buildings merged into one layer | "Runs smoothly on a normal laptop". |

## 9. Research still open

Each item stays UNVERIFIED in `RULES.md` until it is closed.

| # | Open question | Why it matters | How to close it |
|---|---|---|---|
| 1 | ~~Zone polygon, and the real 2013 zone at Asok~~ **Closed 14 Dec.** พ.5, traced from the official sheets (`research/zone.geojson`, ±20 m) | | Optional: compare with the BMA layer if someone can reach it |
| 2 | ~~Clean copy of bylaw articles 52–55~~ **Closed 14 Dec.** Read in full from the ASA copy; B52, B53, B55 confirmed, B54 corrected from 8 m to 9 m | | Optional: cross-check against the BMA-hosted PDF |
| 3 | ~~Thai text of MR 33~~ **Closed (R3):** read, amended through MR 69 (2021); M33-1 to M33-7 confirmed | Only an English translation read; M33-2 to M33-6 drive every high-rise result | Royal Gazette or Council of State text |
| 4 | Is "road width" in B49, B50 and M33-2 the right of way or the carriageway? | Changes setbacks and the height slope | Thai wording plus BMA permit practice |
| 5 | ~~How the 500 m station condition is measured~~ **Closed:** from the platform boundary, gazette ข้อ ๓๗. Which stations count is open but moot at Asok. The road condition itself is wider than ROW (RULES P7) | | RULES P5 "Station measure" |
| 6 | What counts toward FAR (parking, balconies, basements, stair cores) | Changes every floor-area total | **Narrowed:** the plan lists no exemptions; no source found that exempts parking or basements (RULES P3b). Needs a BMA permit officer or a worked permit example |
| 7 | Extension basis for the 2013 plan (RULES L3) | Legal status only; no numbers change | Extension gazettes |
| 8 | ~~Bylaw parking ratio~~ **Closed.** Read bylaw art. 83–85 (RULES PK1–PK3). Stall and ramp standards (art. 92–107) not read | | |
| 9 | FAR bonuses (RULES P6) are in the 2013 plan, up to +20% | The base FAR 10 may be exceeded legally | Not modelled; say so in the UI |

## 10. What I need from you (and what the build must not assume)

1. ~~Zone polygon~~ Done (`research/zone.geojson`).
2. ~~Demo plot~~ Done (`research/demo-plot.geojson`: the Robinson footprint on Sukhumvit, 2,492 m²; caveats in the file). Omkar may prefer another plot.
3. **ROW of Sukhumvit Road at the plot** stays a user input, default 30 m (RULES §4, secondary source).

## 11. Proposed lines for `DECISIONS.md`

- **Rules stack follows "stricter rule wins", shown in the checklist** — avoids guessing between overlapping Bangkok and national rules — a lawyer or architect should confirm the precedence.
- **Envelope is built per height class and per storey** — setbacks change at 9 m and 23 m and the slope plane changes with height, so one extrusion would be wrong — a true 3D intersection if time allows.
- **Road width is a user input, with a lanes-based estimate** — no OSM road in the sample has a width tag — measure from imagery or cadastral data.
- **Site heights = `building:levels` × 3.2 m, otherwise a default, drawn as "estimated"** — only 2% have a `height` tag, 45% have levels at Asok — Overture or imagery-based heights.
- **Zone data is baked in, not called live** — BMA servers reset connections from here and a live call would break the demo — refresh from the official layer.
