# Brief 08: Put the design UI on the real engine types, then mount it in the live app

GOAL
The live app (https://bangkok-buildable-delta.vercel.app) shows the four concept designs with cards, area statement, checklist (with clause and Thai text), 3D volumes, finding pins at exact locations, and the sun-shadow view, all live as the plot, road or type changes.

PHASE A: in `app/src/design-ui/` only. Start now.
- Fetch `origin/main` and merge it into `design-ui`. The engine now exports the real `Design`, `AreaStatement`, `CheckLine` (with `clause`, `thaiQuote`, `where`), `CheckWhere` and `generateDesigns` (see `reports/04-designs.md`).
- Swap the adapter mirrors for real imports, in `adapter.ts` only.
- Pins come from `CheckLine.where` (point, segment or gap; the `z` gives the height). Drop the note parsing.
- The checklist shows the clause and the Thai quote, collapsed under each line.
- Stretch, if quick: fix the label overlap (gap 7), and pin open space and P4 at the plot centroid (gap 5).
- Area statement: `firstCost` and the market fields may be `null` for hotel and office, because there's no sourced number. Show "no sourced figure" rather than 0 or "–".
- `fits` is not the verdict. Show `check.summary.pass`.

PHASE B: mount. Start only after the orchestrator messages "05 is closed", because the brief 05 worker may still be editing `app/`.
- Follow your own mount instructions from `reports/07-design-ui.md`. Replace the brief 05 designs seam (`app/src/designs.ts` plus its panel section) with your components. You may edit `App.tsx`, `MapView.tsx`, the panel CSS, and the designs seam files. Read `reports/05-integrate.md` first: it explains why the envelope layer must not be re-created every frame, and how edge-picking runs on MapLibre's click.
- The panel must stay usable at laptop width (1366 px). Choose a layout, e.g. a tab or step between "Rules and envelope" and "Designs", or a resizable panel. The envelope and the selected design must never visually fight: dim the envelope when a design is selected.
- Shadows include the context buildings and the selected design.

ACCEPTANCE
- On production, load the demo plot, mark the road edge, and pick condo. Four design cards appear with area statements. Selecting one shows its volumes plus pins at real failing or tightest spots, and clicking a checklist line focuses its pin.
- Changing the road width or building type updates the designs live.
- `tsc -b`, `vite build` and oxlint are clean.
- Production returns 200 for `/site/buildings.geojson`. Verify against bangkok-buildable-delta, NOT bangkok-buildable.vercel.app, which is a different app.
- Report the drag fps with the designs on.
- Screenshots go to `reports/08-*.png`, taken with kimi-webbridge in new tabs only. No Playwright.

TIMEBOX
Phase A 1.5 h. Phase B 3 h.

FORBIDDEN
- Editing `engine/`.
- Rule maths in the app.
- Force-pushing.
- `Co-Authored-By` trailers.
- Signing in through the browser.

REPORT
Write `reports/08-mount.md` with: status, branch and head SHA, screenshots, fps, decisions (what, why, what with more time), and gaps.

STANDING
Read `briefs/STANDING.md` in full first.
