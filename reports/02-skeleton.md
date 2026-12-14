# Report 02: Deployed skeleton

## Status

PARTIAL. The app is built and verified end to end on a local production build. It is NOT deployed: the `vercel` CLI on this machine is logged out (`vercel whoami` reports "Logged out"; the first run said the stored token is not valid). I cannot log in non-interactively, and the browser bridge directive forbids signing in. Because the acceptance item "production URL opens with no sign-in" cannot pass, I did not merge to `main`. The branch `skeleton` is pushed and fast-forwardable.

Prod URL: none yet.

To finish (needs one human step, then about 2 minutes):
1. `vercel login` (Omkar).
2. From the repo root: `vercel link --yes --project bangkok-buildable`, then in the Vercel project settings set Root Directory to `app` (or leave it unset: the repo-root `vercel.json` builds `app/` and outputs `app/dist`). Connect the GitHub repo `Chebaleomkar/bangkok-buildable` for production branch `main`.
3. `git checkout main && git merge --ff-only skeleton && git push origin main`.
4. `curl -sI <prod-url>` should return 200. Open it in a private window.

## Branch

`skeleton`, head SHA in the final message (the report commit is the head).

## What I ran and results

- `npm run build` in `app/`: `tsc -b` plus `vite build`, zero TypeScript errors. Bundle is 2.4 MB (688 kB gzip), mostly maplibre and deck.gl.
- Served the production build with `vite preview` and drove it in a real Chrome through the kimi-webbridge skill (new tab only, nothing signed in or submitted). Console and map errors were read from the Vite log.
- Drew an L-shaped, concave plot with real mouse clicks (six corners, closed on the first corner): area 7,026.4 m², perimeter 403.7 m, 6 corners, test volume 30 m and 210,792 m³.
- Dragged one corner with the mouse: area changed live to 7,389.0 m², volume to 221,669 m³, no reload.
- Panel area is the shoelace area in UTM 47N (EPSG:32647), not Turf and not spherical.
- Buildings: 394 OSM buildings in the plot bbox plus 300 m around Asok at the initial load (208 of them on the 9 m default, so 186 have `height` or `building:levels`). The cache accumulates, so it grows as the plot moves (564 after the camera wandered elsewhere).
- Smoothness, measured with a requestAnimationFrame probe on this laptop (120 Hz display, tab in front, 394 neighbours, one plot): idle 120 fps, panning 119 fps (p95 frame 8.5 ms), pitch plus zoom 120 fps, 180 degree rotation 97 fps (p95 16.8 ms, worst frame 41.6 ms). Smooth. First attempt in a background tab was meaningless because the browser throttles hidden tabs to 1 Hz.
- Exact fit of volume on plot: the volume ring is the plot ring round-tripped through proj4 (UTM and back, sub-millimetre) fed to the same deck.gl camera as the base map (interleaved `MapboxOverlay`). Checked visually at pitch 0, pitch 55 and pitch 62 with bearing 130: the volume walls rise from the Terra Draw corner handles in every view.

## Screenshots

- `reports/02-skeleton-1-L-plot.png`: L-shaped plot just drawn.
- `reports/02-skeleton-2-vertex-dragged.png`: after dragging a corner (area 7,389.0 m²).
- `reports/02-skeleton-3-top-down-fit.png`: pitch 0, plot fitted. Tall volumes lean outward by perspective, base corners sit on the handles.
- `reports/02-skeleton-4-pitched-rotated.png`: pitch 62, bearing 130.

## Decisions

1. **Buildings: three-way race, not a baked file.** `research/site/buildings.geojson` did not exist, so I load at runtime. `overpass-api.de` has permanently banned this machine's IP, and the public mirrors I tried returned database errors. So the loader races `overpass-api.de`, `overpass.private.coffee` and the OSM API (`api.openstreetmap.org/api/0.6/map.json`, CORS enabled), and the first success wins. In practice the OSM API won here. Why: the demo must not die on one mirror. With more time: use the baked GeoJSON from research and keep the race only as the moved-plot fallback. The OSM API route does not return multipolygon relations, so a few large buildings with courtyards are missing.
2. **Heights.** `height` tag, else `building:levels` x 3.2 m, else 9 m. Only the 9 m default counts as "estimated" and is drawn lighter (PLAN.md line 36). Levels-derived heights draw as tagged. With more time: split levels-derived into its own shade.
3. **Neighbours in one deck.gl `PolygonLayer`**, not `fill-extrusion`. I did not run a head-to-head; deck.gl gave 97 to 120 fps at 394 buildings, which is already smooth, and the same engine draws the volume. The base map's own flat building layer is hidden once ours load.
4. **Layer order.** Deck layers are inserted below Terra Draw's layers (`beforeId: 'td-polygon'`), otherwise tall neighbours hid the corner handles.
5. **Self-intersection** is rejected by Terra Draw's `ValidateNotSelfIntersecting`, in both draw and edit mode, with a one-line message in the panel. That covers the PLAN.md section 7 first row in spirit. It does not show the crossing point. With more time: draw the crossing point.
6. **Engine seam.** `computeEnvelope({plot})` in `app/src/engineBridge.ts` takes the plot ring in UTM metres and returns `Slab[]` (`ring`, `z0`, `z1`). It runs in `envelope.worker.ts`; `envelopeClient.ts` coalesces calls to one per animation frame and drops stale answers, so dragging stays responsive when the real engine is slow.
7. **Accent and look.** One accent (burnt orange `#c2410c`), paper-white panel, serif title, mono figures, soft grey neighbours, translucent volume with crisp wireframe.
8. **Vercel config.** A repo-root `vercel.json` builds `app/` so deployment works with or without the Root Directory setting.
9. **maplibre-gl pinned to 5.x.** I started on 6.x. The blank map I saw there turned out to be a hidden-tab throttling problem plus a dev-server worker issue, not the version, but I downgraded while chasing it and 5.x works with deck.gl 9.4, so I left it.

## Deviations

- No deployment, no merge to `main`, no prod `curl -sI` (Vercel login missing, see Status).
- Verified on the local production build, not the live URL.
- I used no Playwright. The first browser I tried (claude-in-chrome) was not connected, so after Omkar's directive I drove the real browser with kimi-webbridge. I briefly launched a headless Chrome of my own before the directive arrived and killed it unused.
- No `research/site` import, since the file did not exist.

## Known issues

- `npm run dev` leaves MapLibre's tile worker failing to load ("Worker failed to load") in this setup, so the map is blank in dev. The production build and `vite preview` work. Not fixed (no time, and prod is what ships). A likely fix is `optimizeDeps.exclude: ['maplibre-gl']`, untested.
- The existing real buildings on the plot are still drawn inside the test volume. Intended for now.
- Relations (multipolygon buildings) are not loaded.
- Dragging a corner onto a crossing is silently snapped back apart from the panel message.
- The 2.4 MB bundle is one chunk. Splitting maplibre and deck.gl would help first load.
- `window.__gm` exposes the map and draw instance for browser checks.

## Open questions

- Who runs `vercel login`? Everything else is ready.
- Do you want the 3D neighbours to exclude buildings that stand on the plot?

## Follow-ups

- Recommend `/run-skill-generator`: the browser-driving recipe (hidden-tab focus emulation, CSS-pixel clicks at DPR 1.25, preview not dev) took real trial and error and would save the next session time.
- Swap in the baked `buildings.geojson` when research delivers it.
