# Brief 02: Deployed skeleton (hour-4 checkpoint)

**Start:** in a fresh Claude Code session in `D:\research\gm-assignment`, say: "Read briefs/STANDING.md and briefs/02-skeleton.md, then do the brief." This can run in parallel with brief 01. It does not depend on which zone research picks.

GOAL
Have a public Vercel URL where a user can draw any polygon plot on a Bangkok map and see it in 3D among the real OSM buildings around it. A three.js mesh must render aligned to the map, to prove the 3D pipeline that later envelope work will use.

SCOPE
- Write `app/` (the Vite project root), `vercel.json` if needed, `README.md`, and `reports/02-skeleton.md`.
- Work on branch `skeleton`, and merge to `main` only when acceptance passes.
- Do not touch `research/`, `briefs/` or `DECISIONS.md`.

CONTEXT
- Stack: Vite + React + TypeScript; MapLibre GL JS with free OpenFreeMap vector tiles (https://tiles.openfreemap.org/styles/positron is a good fit for the studio look); terra-draw (or maplibre-gl-draw if terra-draw fights you) for polygon drawing; three.js as a MapLibre custom layer for our own meshes; Turf for area.
- Context buildings: fetch from Overpass (https://overpass-api.de/api/interpreter) for a bbox around the plot (plot bbox plus 300 m). Height is the `height` tag, else `building:levels` × 3.2 m, else 9 m (a placeholder; research will refine it). Render them as MapLibre `fill-extrusion` in soft grey. Cache per bbox and debounce.
- Default camera: central Bangkok (lng 100.5600, lat 13.7370), pitched 55°.
- The look is "architect's studio" (see STANDING item 9). It's a skeleton, but don't make it ugly.

ACCEPTANCE
- The URL opens in an incognito window, so no sign-in is needed.
- Drawing a concave polygon works: it shows the plot outline and area in m² (Turf), and editing a vertex updates the area live.
- OSM buildings within 300 m of the plot render extruded with plausible heights, with no reload.
- A three.js prism (plot polygon × 30 m, translucent) sits exactly on the drawn plot. It rotates and pitches with the map, and doesn't drift when you zoom.
- Panning and rotating stay smooth (subjectively) on this laptop. Give the building count rendered.
- `npm run build` passes with no TypeScript errors.
- The GitHub repo is connected to Vercel so pushes to `main` deploy to production. Report the production URL.

VERIFY
- Run `npm run build`.
- Deploy, then `curl -sI <prod-url>`, which must return 200.
- Open it via the `run` skill or claude-in-chrome. Draw a polygon, take a screenshot into `reports/02-skeleton-*.png`, and check the console for errors.
- No Playwright E2E.

TIMEBOX
3.5 hours, until about 21:45 IST on 14 Dec.

FORBIDDEN
- No rule logic.
- No paid map keys.
- No force-push to `main`.
- Don't edit `DECISIONS.md` or `briefs/`.

REPORT
Write `reports/02-skeleton.md` with: status, the prod URL, the branch and head SHA, screenshots, building count and smoothness notes, decisions (what, why, what with more time), deviations, and known issues.

STANDING
See `briefs/STANDING.md` (read it in full first).
