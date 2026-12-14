# Brief 05: Wire the engine into the app (inputs, envelope, rules, checklist)

GOAL
On the live app, a user draws a plot, marks which edge(s) face a road and how wide each road is, and picks a building type. The real buildable envelope then appears in 3D. It's built from storey slabs, it updates live, and each rule can be switched off to show what it costs. The rules, the floor-area table, and the "allowed vs what fits" budget are visible, all client-ready.

SCOPE
- Write `app/`, `vercel.json`, `README.md` and `reports/05-integrate.md`.
- Use your own worktree on branch `integrate`. Fast-forward `main` when acceptance passes (merge `origin/main` into your branch first if `main` moved). `main` auto-deploys to https://bangkok-buildable-delta.vercel.app.
- Don't touch `engine/` (another worker is adding designs there now), `research/`, `briefs/`, `DECISIONS.md`, `PLAN.md` or `RULES.md`.

CONTEXT
- Read `reports/02-skeleton.md` (the app as built), `reports/03-engine.md` (the engine API; the entry point is `engine/src/index.ts`, with `analyze`, `ruleCosts` and `check`), and `PLAN.md` §4 and §7.
- **Import the engine as source.** Use a Vite/TS path alias (e.g. `@engine` pointing to `../engine/src`). Engine deps (`clipper2-ts`, `proj4`) must resolve on Vercel. Make the install command install both `engine/` and `app/` (update `vercel.json`), and prove it with a production deploy.
- Replace the stub in `app/src/engineBridge.ts`. The worker calls `analyze` and `ruleCosts`, with latest-wins coalescing (already there).
- **Inputs, in the left panel:**
  1. **Plot:** draw and edit (exists).
  2. **Road edges:** click a plot edge on the map to toggle it as a road. For each road, enter the ROW width in metres. Prefill it from OSM where a matched road has `lanes` (about 3.2 m per lane plus 2 m), labelled "estimate". Otherwise leave it empty, and say "enter road width". With no road edge selected, show a clear prompt and no envelope (PLAN §7). Never guess a road.
  3. **Building type:** condo, hotel or office (STANDING 11).
  4. **Zone:** show "พ.5 (2013 plan)" for the demo. If `research/zone.geojson` exists on `main`, test whether the plot is inside it. A plot outside shows a banner with results greyed out, and a plot straddling the edge gets a warning. If the file doesn't exist yet, show the zone as "assumed, map trace pending".
  5. **Assumptions:** floor-to-floor heights (editable). Shown, not hidden.
- **Outputs:**
  - **Envelope in 3D:** the slabs as translucent stacked extrusions in the single accent colour (STANDING 9). Hover a slab to see its storey, height and area.
  - **Rules list:** each applied rule shows its ID, plain-English label, value, status badge (CONFIRMED, SINGLE-SOURCE or UNVERIFIED, from RULES) and source link. It has a toggle, and shows its cost from `ruleCosts` ("costs 4,210 m² of floor area"). Toggling updates the 3D live.
  - **Budget card:** FAR cap vs what fits in the envelope (`budgets.achievableGfaM2`). Name the binding rule(s), and show the open space required under all three definitions, with the binding one highlighted.
  - **Floor table:** each storey's area and the cumulative GFA, with the cap line drawn where it's reached. The totals must add up on screen.
  - **Eligibility:** pass or "unverified" lines from the analysis.
  - **Errors and warnings:** self-intersection with the crossing point marked on the map (the engine returns `at`), "no buildable area" plus which rule emptied it, and sliver warnings.
- Leave a **Designs** section as a clearly marked seam (`app/src/designs.ts`) that calls `generateDesigns` if the engine exports it, and otherwise shows "Designs coming". Don't build design UI beyond that seam. That's the next brief.
- **Smooth:** dragging a vertex must keep the map fluid. Geometry stays in the worker, with deck.gl `updateTriggers` and no layer re-creation per frame. Fix `npm run dev` if it's quick (the skeleton report suggests `optimizeDeps.exclude: ['maplibre-gl']`). Split the 2.4 MB bundle if it's easy.
- **Look:** architect's studio (STANDING 9). Use the `frontend-design:frontend-design` skill for the panel. Keep it calm, typographic and precise, like a feasibility study. No dashboard clutter.

ACCEPTANCE
- On the production URL in a private window:
  - draw a ~3,000 m² irregular plot near Asok
  - mark one road edge at 12 m ROW, pick condo
  
  The envelope appears, stepped by setbacks and sloped by B49.
- Toggling B49 off makes it visibly taller, and toggling M33-4 off makes it visibly wider. Each shows a non-zero cost.
- Changing condo to office, or the road width from 12 to 30 m, updates everything with no reload.
- The floor table total equals the reported envelope area, and the budget card shows FAR cap vs fits.
- With no road edge selected, there's a prompt and no envelope. A self-intersecting plot is rejected with its crossing point marked.
- `npm run build` is clean, and `curl -sI https://bangkok-buildable-delta.vercel.app` returns 200 after your merge.
- Dragging a vertex stays smooth. Report fps the way the skeleton did.

VERIFY
- Build the app.
- Drive the production URL with the `kimi-webbridge` skill (STANDING 17), opening a new tab only. Save screenshots to `reports/05-*.png`, and check the console for errors.
- No Playwright.

TIMEBOX
5 hours. On expiry, merge only what passes, and report the gaps.

FORBIDDEN
- Rule maths in the app. All numbers come from the engine.
- Writing to `engine/`.
- Force-pushing.
- `Co-Authored-By` trailers.
- Signing in to anything via the browser.

REPORT
Write `reports/05-integrate.md` with: status, branch and head SHA, the prod URL, screenshots, fps, decisions (what, why, what with more time), deviations, and known issues.

STANDING
Read `briefs/STANDING.md` in full first.
