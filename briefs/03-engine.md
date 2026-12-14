# Brief 03: Rule engine, envelope and independent checker

GOAL
A pure TypeScript package in `engine/` that takes (plot polygon, road edges with ROW widths, zone, building type, enabled rules, assumptions) and returns the rules that apply, the buildable envelope as storey slabs, and a floor-area table. It also provides a separate checker that measures any set of volumes against the rules. Unit tests prove both against hand-computed answers.

SCOPE
- Write only `engine/` (its own package.json, tsconfig and vitest) and `reports/03-engine.md`.
- Work in your own git worktree on branch `engine`. Merge to `main` (fast-forward) when acceptance passes.
- Don't touch `app/`, `research/`, `briefs/`, `DECISIONS.md`, `PLAN.md` or `RULES.md`.

CONTEXT
Read `PLAN.md` §3–§7 and all of `RULES.md`. They are the contract, and the rule IDs must match. Key points:
- Every computation happens in UTM 47N metres. Input and output are lon/lat GeoJSON, converted with proj4 at the boundary only.
- **Per-edge setback, concave-safe.** allowed(z) = plot − ∪ buffer(edge_i, d_i(z)), using round-cap segment buffers. Never offset the whole polygon by one distance. d_i(z) depends on the edge kind (road or side/rear) and the height class at storey top z (< 9 m, 9–23 m, ≥ 23 m), and also on whether the project is extra-large (≥ 10,000 m² GFA).
- **B49 slope as another per-edge distance.** For road edge i with ROW W_i, the condition height ≤ 2 × (distance to the road's far boundary) means a storey with top z needs distance from the road edge line ≥ z/2 − W_i. So for every storey, d_i(z) = max(setback rules, z/2 − W_i) on road edges. Treat the road as the infinite line through that edge, or the segment. Pick one, document it in your report, and test it. Over multiple road edges, take the minimum height over all of them (RULES C5), i.e. apply every road edge's constraint.
- **Storey slabs.** Ground floor is 4.5 m, typical floors 3.2 m (user-editable assumptions). Slab k is allowed(z_k top). Stop when the slab is empty, or below a minimum usable area (say 30 m², a named constant).
- **Rules are data.** Each rule is a record {id, label, kind: footprint-offset | height-plane | area-budget | eligibility | flag, params, appliesTo, status, source}. Load from `research/rules.json` if it exists by the time you integrate. Until then, keep a local `engine/src/rules.ts` table mirroring RULES.md, with the same IDs and the same status labels. The zone table P1/P2/P4 is data for ย.8–ย.10 and พ.3–พ.5 (2013 plan). The zone is a parameter.
- **Toggles.** `enabledRules: Set<RuleId>`. Disabling a footprint-offset or height-plane rule removes it from the geometry. Expose a function that returns the envelope volume (m³) and footprint delta for each rule toggled off, so the UI can show "this rule costs N m²".
- **Budgets.** max GFA = min(FAR × plot area, M33-5 10 × plot area). Open space is computed under all three denominators (RULES C1), and the required value is the largest. Report the binding one.
- **Eligibility.** P4 conditions come from ROW and the "within 500 m of a station" flag, by type and size band. M33-2 is the frontage check: a road edge ≥ 12 m long on ROW ≥ 10 m (≥ 18 m if GFA > 30,000 m²).
- **Checker, in a separate module `engine/src/checker/`.** It must not import anything from the envelope code (enforce this with a test that scans the imports). Input is (plot, roads, zone, type, volumes[] {polygon lon/lat, baseZ, topZ}). It measures from scratch:
  - the min distance from each volume to each plot edge
  - height against the B49 plane at every vertex plus sampled interior points
  - the gap between volumes (M33-3 6 m fire road, M55-48)
  - total GFA, FAR and open space under all three definitions
  - the 23 m and 10,000 m² thresholds
  - frontage
  - eligibility
  
  Its output is a list of {ruleId, label, required, measured, pass, status, sourceUrl}.
- Validation at the boundary (PLAN §7): reject self-intersecting plots (and return the crossing point), plots with fewer than 3 distinct points, and zero area. Warn on sliver or tiny plots. Return "no buildable area", plus which rule emptied it, instead of throwing.
- Performance budget: under 50 ms for a 12-vertex plot and 60 storeys, measured in a test. It runs in a Web Worker in the app.
- Pick the clipping library on evidence. Clipper2 (WASM or JS port) or polygon-clipping are the candidates. Note accuracy and speed in the report.

ACCEPTANCE (all as vitest tests)
1. Rectangle 40 × 60 m, one road edge (ROW 12 m), ย.10 (2013 plan), condo. Compute the per-storey footprints, height cutoff, max GFA and open space by hand in the test comments, and assert the engine matches within 0.5 m².
2. An L-shaped plot and a U-shaped (concave) plot. The setbacks follow every edge, and no slab vertex is closer than d_i to edge i (checked by the checker, not the envelope).
3. Sliver plot (5 × 80 m): returns "no buildable area", naming the rule.
4. Self-intersecting plot: rejected with the crossing point.
5. Toggling B49 off makes the envelope taller, and toggling M33-4 off makes it wider. Both deltas are > 0.
6. The checker FAILs a deliberately bad volume (1 m from a side edge, 200 m tall), with the right rule IDs.
7. The checker PASSes the envelope's own slabs.
8. The import-isolation test for the checker passes.
9. The performance test is under 50 ms.

VERIFY
`cd engine && npm test` must be green, and `npx tsc --noEmit` clean. Paste the test summary into the report.

TIMEBOX
5 hours. On expiry, push the green subset, list what's missing, and stop.

FORBIDDEN
- Any number not in RULES.md.
- UI code.
- Editing files outside SCOPE.
- Force-pushing `main`.
- `Co-Authored-By` trailers.

REPORT
Write `reports/03-engine.md` with: status, branch and head SHA, the test summary, the public API (types and signatures), the clipping-library choice with evidence, the road-line interpretation, decisions (what, why, what with more time), any rule you couldn't encode and why, and follow-ups.

STANDING
Read `briefs/STANDING.md` in full first. It binds you.
