# Brief 02: Deployed skeleton (hour-4 checkpoint), v2

GOAL
A public Vercel URL where a user draws any polygon plot on a Bangkok map (default view Asok) and sees it in 3D among real OSM buildings, with a deck.gl extruded test volume sitting exactly on the plot. This proves the 3D pipeline the envelope will use.

SCOPE
- Write only `app/` (the Vite project root), `vercel.json` at the repo root if needed, `README.md`, and `reports/02-skeleton.md`.
- Work in your own git worktree on branch `skeleton`. Merge to `main` (fast-forward) only after acceptance passes.
- Do not touch `engine/`, `research/`, `briefs/`, `DECISIONS.md`, `PLAN.md` or `RULES.md`.

CONTEXT
- Read `PLAN.md` §5 (geometry), §7 (break cases) and §8 (the stack).
- Stack: Vite + React + TypeScript, MapLibre GL JS with OpenFreeMap tiles (try `https://tiles.openfreemap.org/styles/positron` for the studio look), Terra Draw for polygon drawing and vertex editing, deck.gl via `MapboxOverlay` (interleaved) for our own volumes, proj4 for UTM 47N (EPSG:32647), Turf only for display helpers.
- A separate worker is building the rule engine in `engine/` right now. Don't build rule logic. Leave a clear seam: a function `computeEnvelope(input) => slabs[]` stubbed in `app/src/engineBridge.ts` that returns one test slab (the plot × 30 m). Call it from a Web Worker so the real engine drops in later.
- Site data: if `research/site/buildings.geojson` exists when you get there, import it (copy it into `app/public/site/`). Otherwise fetch from Overpass at runtime for the plot bbox plus 300 m, cached and debounced. Height comes from `height`, else `building:levels` × 3.2 m, else 9 m. Draw estimated heights in a lighter grey than tagged ones, as decided in PLAN.md. Neighbours go in one merged deck.gl `PolygonLayer` (extruded) or MapLibre `fill-extrusion`, whichever measures smoother.
- Default camera: Asok (lng 100.5604, lat 13.7378), pitch 55°.
- Look: STANDING item 9. It's a skeleton but should already look calm and deliberate: a paper-white panel on the left, the map on the right.
- Deployment: link the repo to Vercel so pushes to `main` deploy to production. Omkar pre-approved this (STANDING 13). Use the `vercel` CLI, already logged in. Set the root directory to `app/`.

ACCEPTANCE
- The production URL opens in an incognito/private window with no sign-in.
- You can draw a concave polygon. Its outline and area in m² (computed in UTM, not Turf's spherical area) show in the panel. Dragging a vertex updates the area and the test volume live, with no reload.
- OSM buildings near the plot render extruded, with tagged and estimated heights visually distinct.
- The deck.gl test volume sits exactly on the plot outline at all zooms, pitches and bearings.
- Report the building count, and whether panning and rotating stay smooth on this laptop.
- `npm run build` passes with zero TypeScript errors.

VERIFY
- Run `npm run build` in `app/`.
- Push, then check that `curl -sI <prod-url>` returns 200.
- Drive the live site with the `run` skill or claude-in-chrome. Draw an L-shaped plot, drag one vertex, and save screenshots to `reports/02-skeleton-*.png`. Read the console for errors. No Playwright E2E.

TIMEBOX
3 hours. On expiry, push what works, report the gaps and stop.

FORBIDDEN
- Rule logic.
- Paid map keys.
- Force-pushing `main`.
- Editing files outside SCOPE.
- `Co-Authored-By` trailers.

REPORT
Write `reports/02-skeleton.md` with: status, the prod URL, branch and head SHA, screenshots, building count and smoothness, decisions (what, why, what with more time), deviations and known issues.

STANDING
Read `briefs/STANDING.md` in full first. It binds you.
