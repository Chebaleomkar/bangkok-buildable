# Brief 07: Design presentation layer (cards, checklist, area statement, 3D, pins, shadow)

GOAL
Build a self-contained UI module that presents concept designs the way Silicon Bricks does. For each design it shows a card with the area statement, a pass/fail checklist with sources, the design's volumes in 3D, findings pinned to the spot on the model, and a sun-shadow view. Brief 05's integration then needs only a few lines to mount it.

SCOPE
- Write ONLY `app/src/design-ui/` (new directory) and `reports/07-design-ui.md`.
- Use your own git worktree on branch `design-ui`. Do NOT merge to `main`: the orchestrator mounts it after brief 05 lands. Push your branch.
- Other workers are writing `app/` (brief 05, everything outside `app/src/design-ui/`) and `engine/` (brief 04) right now. Never edit their files. If you need a dependency, list it in your report rather than editing `app/package.json`. deck.gl, React and MapLibre are already there.

CONTEXT
- Read `briefs/STANDING.md`, `briefs/04-designs.md` (what designs contain), `reports/03-engine.md` (the `CheckResult` and `CheckLine` types), `PLAN.md` §6 and `DECISIONS.md` (the Silicon Bricks lines).
- Silicon Bricks shows clients three things: "What the law permits on the plot", "Three options inside the budget", and "The chosen scheme, with its shadow". For each option it gives built-up and saleable area, a first cost range and a bye-law check. Their named pitfalls: treating FAR as the answer, exempt areas, parking forcing basements, mixed-up area terms, and a single cost rate.
- **The design types are owned by brief 04's worker on branch `designs`.** Fetch `origin/designs` and code against its exported `Design` and `AreaStatement` types. Until they exist, define a local `DesignView` interface in `app/src/design-ui/types.ts` mirroring brief 04's area-statement fields, plus `CheckResult` from the engine, and keep a single adapter function `toDesignView(design)` as the only place that touches engine types.
- **Components:**
  1. `DesignCards`: a compare view of 3–4 options side by side, with the selected one highlighted. Each card shows the typology name, a mini silhouette (an SVG elevation or plan), GFA, FAR used vs allowed, saleable, units, parking, the cost range, and a pass count ("27/29 rules pass").
  2. `AreaStatement`: a precise table with unambiguous terms. Define each term in a hover note (GFA, built-up, saleable, coverage). Show allowed vs used side by side, so FAR is never "the answer". Market numbers carry an "assumption" badge and their source, or "source pending".
  3. `Checklist`: one line per rule, showing the rule ID, the plain label, required, measured, PASS/FAIL/INFO/N/A, the status badge (CONFIRMED, SINGLE-SOURCE or UNVERIFIED) and the source link. Failures sort first. Clicking a line emits `onFocusFinding(lineId)`.
  4. `designLayers(design, selectedFindingId)`: a function returning deck.gl layers. Volumes are extruded in the accent colour, more solid than the envelope's translucency.
  5. `findingPins`: for each FAIL line, and for each binding rule, a marker at the measured spot. Examples: the closest point to the edge that failed a setback, the vertex that breaks B49, the gap between slabs. Each pin is labelled with its rule ID. If the CheckLine has no location, derive one from the geometry in this module, documented, or omit the pin and list it in the report.
  6. `useSunShadow`: deck.gl `LightingEffect` with `_SunLight` and shadows for a chosen date and time in Bangkok, with a small control (default 21 Dec, 15:00, the worst-case long shadow). The context buildings and design volumes cast shadows. If shadows in interleaved MapboxOverlay mode don't work, report it with evidence and fall back to a projected-shadow polygon layer.
- **Look:** architect's studio (STANDING 9). Use the `frontend-design:frontend-design` skill. Precise typography, hairlines, numerals aligned in columns. It must feel like a printed feasibility report, not a dashboard.
- Add a dev-only demo page (`app/src/design-ui/Demo.tsx`) that renders all components with fixture data (two designs, one with failures), so it can be reviewed before integration.

ACCEPTANCE
- `npx tsc --noEmit` passes in `app/` with your files.
- The demo page renders all components with fixtures. Save screenshots to `reports/07-*.png`, using the `kimi-webbridge` skill (STANDING 17) or a local preview; no Playwright.
- Shadows render on the demo, or the fallback is documented with evidence.
- The report gives exact mount instructions: the imports, the props, and where each component goes in the panel and on the map.

TIMEBOX
4 hours.

FORBIDDEN
- Editing anything outside `app/src/design-ui/` and `reports/07-*`.
- Merging to `main`.
- Rule maths. All numbers come from the engine or the design objects.
- `Co-Authored-By` trailers.
- Signing in to anything in the browser.

REPORT
Write `reports/07-design-ui.md` with: status, branch and head SHA, screenshots, mount instructions, the dependencies needed, decisions (what, why, what with more time), and gaps.

STANDING
Read `briefs/STANDING.md` in full first.
