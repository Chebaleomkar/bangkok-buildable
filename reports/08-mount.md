# Report 08: Design UI mounted in the app

## Status

The work is merged and live. Some production checks are pending.

- Branch `design-ui`. Main was fast-forwarded to `fb578d8` and then to `a113868`, which adds the number-input fix.
- Production https://bangkok-buildable-delta.vercel.app: the deploy succeeded, `/` and `/site/buildings.geojson` both return 200, and the served bundle contains the new code ("BMA road report 2023").
- **Pending:** drag fps, production screenshots and the production click-through. Omkar's Chrome window is minimised (outer size 0×0, `visibilityState` hidden), so the map never fires `load` in a webbridge tab and animation frames are paused. Restoring the window means acting on his desktop, so I did not. The flow and the drag script are ready to run as soon as the window is visible.

## What the client sees

1. A tab bar under the inputs: **Rules and envelope** | **Designs (4)**.
   - It sticks to the top of the panel.
   - Switching tabs scrolls the panel so the tab bar is at the top.
   - On the Designs tab the panel widens to `clamp(430px, 44vw, 720px)`, which is 601 px at 1366 px, leaving the map 765 px.
2. **Designs tab.**
   - Comparison sheet: options as columns, a street elevation at a shared scale, and the checker's verdict ("Passes every check" / "Fails n of m checks", from `check.summary.pass`, not `fits`).
   - Below it, the area statement and checklist for the selected design, then the sun control.
   - Market figures the engine returns as null read "No sourced figure", for example hotel saleable area and yield.
   - Each checklist line shows its clause, with the Thai quote collapsed under it.
3. **Map.**
   - The selected design's volumes, with pins at each failing or binding line's `where` (point, segment or gap, with `z`).
   - Lines with no place pin at the plot centre. Road rules pin on the widest road edge.
   - Stacked labels are spaced apart.
   - Clicking a checklist line enlarges its pin.
   - The envelope dims and stops being pickable behind a selected design.
4. **Shadows**, on the Designs tab only. They come from the context buildings within about 200 m plus the selected design, at 21 Dec 15:00 by default. They are projected polygons drawn with a `min` blend, so overlaps shade once.
5. **Roads.**
   - Sukhumvit Road prefills 31 m, labelled "BMA road report 2023, editable" and linked to the report.
   - Soi Sukhumvit 17 has no default and asks for a width.
   - The demo plot notes that edge I faces Sukhumvit and edge K faces Soi 17, both behind service lanes, so which edge is the legal frontage depends on land lines we don't have.

## Acceptance, measured on the local dev server

Demo plot, condo, with kimi-webbridge in new tabs.

| Check | Result |
|---|---|
| Demo plot, edge I ticked | Width prefilled 31 m with the BMA note. Edge K ticked: "Soi Sukhumvit 17 … Enter its width" |
| Designs tab | 4 cards. Tower on podium and Courtyard block fail 5 of 17. Twin slabs and Max floor area pass |
| Select a design | Volumes and pins drawn, envelope dimmed (`reports/08-1-designs-tab-local.jpg`) |
| Click a checklist line | Pin layer `updateTriggers` switch to that line (`PLOT#0`), and the pin grows |
| Road 31 → 12 m | Designs recompute without a reload: Twin slabs 621 → 1,066 m², Max floor area 25 → 28 floors |
| Condo → hotel | Saleable and yield become "No sourced figure", first cost recomputed |
| `tsc -b`, `vite build`, `oxlint` | Clean |
| Production | Deploy OK, `/` 200, `/site/buildings.geojson` 200. Click-through pending (see Status) |

**Fps:** not measured, for the same reason. A local attempt ran while the window was hidden, so it recorded no frames. Because designs arrive with the costs job (180 ms after input settles), a drag does not regenerate designs: the design views, design layers and shadow layer are keyed on the worker's answer. Report 05's limit (about 55 fps with a live envelope) should still hold, but that is not measured.

## Decisions

| What | Why | With more time |
|---|---|---|
| Designs ride on the costs worker (`runDesigns` beside `ruleCosts`) | It is already debounced and latest-wins, so the drag path in the analysis worker stays as fast as before | A third worker, so designs don't wait for `ruleCosts` |
| Design views are keyed on the worker answer, and it carries the site it was made for | A reviewer found `designViews` keyed on the live input, which rebuilt every design layer and the shadows on each drag frame, and paired old volumes with a new outline | Dim the Designs pane while a newer answer is pending |
| Tabs, not one long panel | 1366 px wide: the comparison sheet needs about 720 px for four options. The tab widens the panel only while designs are shown | A collapsible inputs block |
| Shadows only on the Designs tab, and only with a design selected | They answer a design question. On the Rules tab they would clutter the envelope | Shadow hours as a small study (9, 12, 15 h) |
| `min` blend at opacity 1, not a turf union | `@turf/turf` left the app dependencies. The blend is exact for overlaps and cheap. deck's default opacity 0.8 made the shade invisible over the basemap (`reports/08-3-shadow-geometry-debug.jpg` shows the pieces in red) | |
| Casters are buildings whose first vertex is within 0.002° of the design | Bounds the shadow work to about 120 buildings instead of 1,588 | A real distance test |
| A focused checklist line belongs to one set of designs | After a recompute, line ids like `M33-2#0` can point at a different line | |
| Number fields commit `null` for any entry outside [min, max]: road widths block with the width prompt, and floor heights block with a new `bad-height` gate | QA P0: an invalid entry kept the last valid value in force while the field showed the new text. Each field now shows its range and marks invalid entries | |

## Gaps

- Fps, production screenshots and the production click-through: pending until the browser window is visible.
- The engine finds that designs on the concave demo plot escape it. Tower on podium reaches 1.36 m outside (PLOT FAIL), and M55-50 fails. Twin slabs is only 621 m². These were routed to the engine owner. The app shows the checker's verdict as it is.
- Max floor area gets taller on a narrower road (25 → 28 floors from 31 → 12 m). This is engine output and has not been investigated here.
- Designs appear about 180 ms plus one `ruleCosts` run after an input settles. During a drag the last designs stay on screen.
