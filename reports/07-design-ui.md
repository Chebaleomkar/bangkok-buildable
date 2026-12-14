# Report 07: design presentation layer

## Status

Done, not mounted. The module lives in `app/src/design-ui/` and has a dev demo page fed by fixtures from the real engine checker. Every component renders. Sun shadows use the brief's fallback, a projected shadow polygon layer, because deck.gl's own shadows proved unreliable in interleaved mode (evidence below).

- Branch: `design-ui`, pushed, not merged. The head SHA is in the hand-back message, since this file cannot name its own commit.
- Scope: only `app/src/design-ui/` and `reports/07-*` were written.
- Brief 04's `Design` and `AreaStatement` types were not on `origin/designs` at 8dc0f90 (that head only carries Ruling 1). The adapter mirrors them from the field list in `briefs/04-designs.md`. See Gaps 1.

## What I ran

```
cd app && npx tsc -p tsconfig.app.json --noEmit   → clean
cd app && npx tsc -b                              → clean
cd app && npx vite build                          → built (chunk-size warning only, pre-existing)
cd app && npx oxlint src/design-ui                → clean
cd engine && npx tsx ../app/src/design-ui/fixtures/build-fixtures.mjs
  tower-podium GFA 15912 FAR 6.63 fails none
  twin-slabs   GFA 17920 FAR 7.47 fails M33-4 B49 M33-3
```

The brief says `npx tsc --noEmit` in `app/`. `app/tsconfig.json` is a solution file with `files: []`, so that command checks nothing. I ran `-p tsconfig.app.json` and `tsc -b`, which do check `src/design-ui`.

Pins derived from the fixtures, through `toDesignView`:

| Design | Checks passing | Pins | Unpinned |
|---|---|---|---|
| Tower on podium | 16 of 16 | M33-4 (binding: 6.00 m against 6 m) | none |
| Twin slabs | 14 of 17 | M33-4, B49, M33-3 (all FAIL) | none |

Solar position check (`sunPosition`, Asok): 21 Dec 12:15 gives altitude 52.8°, azimuth 179.7°. By hand, noon altitude is 90 − 13.74 − 23.44 = 52.8°. 21 Dec 15:00 gives 35.3° from 227.6° (south-west). 21 Jun 12:30 gives 80.0° from 346° (north).

## Screenshots

Taken with the kimi-webbridge skill in a new tab on the local Vite server. No sign-in, no Playwright. The basemap tiles sometimes had not loaded when a shot was taken. That is tile timing, not the module.

- `07-overview.png`: the comparison sheet with twin slabs selected, its three FAIL pins, and the 21 Dec 15:00 projected shadows from the design and the context blocks.
- `07-finding-focus.png`: the B49 line clicked. The row is highlighted, its note is shown, the pin is filled and enlarged, and the map eases to it.
- `07-tower-area-statement.png`: tower on podium selected, the binding M33-4 pin in ink, and the area statement with the hover definition open and the assumption badges.
- `07-four-options-340px.png`: four options (the fixtures repeated) in today's 340 px panel. Everything scrolls sideways and nothing is clipped. See Mount step 2.
- `07-projected-shadow-times.jpg`: projected shadows at 21 Jun 10:00, 21 Jun 13:00, 21 Mar 15:00 and 21 Dec 09:00. Each points away from the sun.
- `07-projected-shadow-bearings.jpg`: 21 Dec 15:00 from bearings −28° and 150°. Stable.
- `07-deckgl-shadow-bearings.jpg` and `07-deckgl-shadow-times.jpg`: evidence for dropping deck.gl shadows. The same 21 Dec 15:00 scene greys out at bearings 150° and 240°, and the whole scene greys out at mid-sky sun times.

To view the demo, run `cd app && npx vite`, then open `/src/design-ui/demo.html`. Add `?options=4` to repeat the fixtures as four options, and `?panel=340` to set the panel width. The demo is a second HTML entry inside the module, so `main.tsx` and `index.html` stay untouched, and the production build does not include it.

## Mount instructions

Everything comes from one import. `index.ts` also imports `design-ui.css`, which is scoped under `.dui` and reuses the app's `--paper`, `--ink`, `--muted`, `--rule` and `--accent` variables.

```tsx
import {
  toDesignView, DesignCards, AreaStatement, Checklist,
  designLayers, useSunShadow, sunShadowLayer, SunControl,
} from './design-ui'
```

**1. Adapt once, in `App.tsx`.** `site` is the same plot and roads the engine got, in lon/lat.

```tsx
const site = { plot: plotLonLat, roads }            // roads: { edgeIndex, rowWidthM }[]
const views = useMemo(() => designs.map((d) => toDesignView(d, site)), [designs, plotLonLat, roads])
const [selectedId, setSelectedId] = useState<string | null>(null)
const [focusedLineId, setFocusedLineId] = useState<string | null>(null)
const selected = views.find((v) => v.id === selectedId) ?? views[0]
const sun = useSunShadow()                          // 21 Dec, 15:00 Bangkok time by default
```

`toDesignView` needs each design's `check` to be the checker's verdict on exactly `design.volumes`, in the same order, because pins read volume indices out of the checker's notes.

**2. Panel, top to bottom, in `.panel`:**

```tsx
<DesignCards designs={views} selectedId={selected.id} onSelect={(id) => { setSelectedId(id); setFocusedLineId(null) }} />
<AreaStatement design={selected} />
<Checklist design={selected} focusedLineId={focusedLineId} onFocusFinding={setFocusedLineId} />
```

These widths are measured. At a 560 px panel (488 px of content), the area statement and the checklist fit exactly. Four options need 721 px and scroll sideways, and three need about 570 px. At today's 340 px (268 px of content), the checklist needs 413 px, the area statement 291 px and four options 721 px. All of them scroll sideways and nothing is clipped. I suggest a 560 px first column in `.app` once designs show.

**3. Map, in `MapView.tsx`.** Pass three new props: the selected `DesignView`, `focusedLineId` and `sun` (`moment` and `effects`). Then extend the existing `overlay.current?.setProps` call:

```tsx
const placement = { beforeId }                     // the same placement MapView already uses
const casters = [
  ...buildings.map((b) => ({ polygon: b.ring, baseZ: 0, topZ: b.height })),
  ...(design?.volumes ?? []),
]
overlay.current?.setProps({
  effects: sun.effects,                            // face shading only; no deck.gl shadow map
  layers: [
    sunShadowLayer(casters, sun.moment, placement),  // first, so it sits on the ground under everything
    /* existing site-buildings and envelope-volume layers, unchanged */
    ...(design ? designLayers(design, focusedLineId, placement) : []),
  ],
})
```

`designLayers`, `findingPins` and `sunShadowLayer` all take that placement argument, because a layer's props cannot be changed after the layer is built. The demo places every layer before the first symbol layer of the Positron style, which is the same kind of draw path as MapView's `td-polygon`. Hide or dim the envelope while a design is shown, so the translucent volume does not cover the solid one.

**4. Sun control,** positioned over the map (bottom left in the demo):

```tsx
<SunControl moment={sun.moment} onChange={sun.setMoment} />
```

**5. Optional, as in the demo:** on `onFocusFinding`, look up `selected.pins.find((p) => p.lineId === id)` and call `map.easeTo({ center: [p.position[0], p.position[1]] })`.

## Dependencies needed

None. The module uses React, `@deck.gl/core`, `@deck.gl/layers`, `@deck.gl/mapbox`, `maplibre-gl` and `@turf/turf` (for the shadow union), and `app/package.json` already lists all of them. `tsx` is used through `npx` only to regenerate fixtures, and it is not a dependency.

## What is in the module

| File | Role |
|---|---|
| `types.ts` | `DesignView`, `AreaView`, `FindingLine`, `Pin`, `Checklist`. The UI's own shapes |
| `adapter.ts` | `toDesignView(design, site)`. The only file that knows engine shapes. Mirrors of `Design`, `AreaStatement`, `CheckLine`, `CheckResult`, `Volume` |
| `locate.ts` | Pin positions and the street elevation. Display geometry only |
| `DesignCards.tsx` | Comparison sheet: one column per option, a shared-scale street elevation, GFA, FAR used / allowed, saleable, yield, parking, cost, "n/m checks pass" |
| `AreaStatement.tsx` | Allowed beside used, a hover or focus definition for each term, assumption badges with "source pending" |
| `Checklist.tsx` | One row per check line: rule ID, label, required, measured, result, status, source link. FAIL first, then lines at their limit. Click or Enter calls `onFocusFinding(lineId)` |
| `layers.ts` | `designLayers(design, selectedFindingId, placement)` and `findingPins(...)` |
| `sun.ts` | `useSunShadow`, `sunShadowLayer`, `sunPosition` |
| `SunControl.tsx` | Date, time and the two solstice presets |
| `Demo.tsx`, `demo.html`, `demo-main.tsx`, `demo.css` | Dev demo |
| `fixtures/build-fixtures.mjs`, `fixtures/designs.json` | Fixtures from the engine's `analyze` and `check` on the 40 × 60 m พ.5 (2013 plan) plot |

## Decisions

| What | Why | With more time |
|---|---|---|
| Cards are one comparison sheet, options as columns with shared row labels | Numbers line up across options the way a printed schedule does, which a row of separate boxes cannot do. Every elevation uses one scale, so a 78 m slab looks taller than a 65 m tower | A plan view beside the elevation |
| Shadows are projected polygons, not deck.gl's `_SunLight` shadow map | deck.gl shadows did render in interleaved mode, so the first spike passed. In the demo, though, they grey out the scene depending on camera bearing and sun height (`07-deckgl-shadow-*.jpg`), which makes them unfit for a feasibility view. The brief names this fallback | Shade walls and roofs that fall in shadow too, by clipping shadows against other buildings |
| Each prism's shadow is its footprint at the base and top offsets plus one quad per wall, merged with turf `union` | The union is the exact ground shadow of a prism, convex or not. Without the merge, overlapping pieces darken twice. A depth-test trick I tried instead mottled | |
| The sun position is computed in-module (NOAA low-precision formulae) | `sunShadowLayer` needs altitude and azimuth, and deck.gl does not export its own. Checked by hand at the December solstice noon | |
| `LightingEffect` with `_SunLight` stays, without `_shadow` | It shades building faces by sun direction, and that does not depend on the camera | |
| The engine shapes are mirrored structurally in `adapter.ts`, not imported | Importing `engine/src/checker/check.ts` type-checks it under the app's `noUnusedLocals`, and it fails on an unused `sideEdges` at line 287. See Gaps 2 | Import the types once the engine is clean under the app flags |
| Pin locations come from the checker's notes ("volume 1 (top 78.1 m) to edge 1", "buildings holding volumes 0 and 1") | `CheckLine` has no location. The notes already name the worst volume and edge, so the pin lands on the case the checker measured. No rule threshold is recomputed | Have the checker return `where: { volumeIndex, edgeIndex, otherVolumeIndex }` and drop the regex |
| Pin geometry, by rule: setbacks and B52(6) + B53 use the point on the volume closest to the named edge, at its top. B49 uses the volume vertex nearest the road line, at its top. M33-3 and M55-48 use the midpoint of the closest pair between the two named volumes. PLOT uses the vertex farthest outside the plot. P1, M33-5 and M33-1 use the top centre of the tallest volume. M33-2 uses the middle of the widest road edge | These are where an architect would point. For B49 the volume top is flat, so the vertex nearest the road is exactly where the plane bites first | |
| A PASS line counts as binding when its slack is ≤ 0.05 m (lengths) or ≤ 0.5% (areas, ratios), or when its rule is in `design.bindingRuleIds`. Zero limits (PLOT, B51) never count | The brief asks for pins on binding rules, and `CheckLine` has no binding flag. This compares two numbers the engine gave, and does no rule maths | Have the generator mark binding lines |
| Pass count is per check line with a PASS or FAIL result. INFO and N/A lines are excluded | M33-2 has two lines, and INFO lines such as the M33-1 thresholds are not pass or fail | |
| Sun time is built with `Date.UTC` at UTC+7 | The machine's own time zone must not move the sun | |
| Market figures show "Assumption, source pending" whenever the source starts with "PENDING" | STANDING 1 and brief 04's placeholder convention. The fixture uses placeholder values only, and every one is labelled | |
| Term definitions are neutral about exemptions | Brief 04 gives built-up area and GFA as separate fields, with basement parking, so wording such as "equal to GFA here" would turn false | |
| Typography: the system serif for names, the system sans with tabular numbers for everything else, sentence-case labels, hairline rules, and the accent only for failures and the selected option | STANDING 9, and the app's existing tokens | A licensed text face, if the app adopts one |

## Gaps

1. **Brief 04 types are mirrored, not imported.** When `Design` and `AreaStatement` land, swap the mirror interfaces in `adapter.ts` for imports and adjust field names there. Nothing else touches engine shapes. Field names I assumed: `unitYield: { count, label }`, `costLowThb`, `costHighThb`, `basementParking`, `footprintM2`, `assumptions[].source` (a citation, or a string starting "PENDING"), and `bindingRuleIds` on the design.
2. **`engine/src/checker/check.ts:287` has an unused local, `sideEdges`.** It breaks `tsc` under the app's flags the moment the app imports engine source. That belongs to the engine owner or brief 05, so I did not touch it.
3. **Pins depend on the wording of the checker notes.** If the note text changes, pins disappear and the lines go to `unpinned` (they do not crash). Never-pinned lines: P2, B52(1)/(2), M33-6, M55-33 (open-space budgets, with no single spot), and P4 (eligibility). None of these fail in the fixtures.
4. **The M33-3 and M55-48 pins can land on the wrong spot for multi-volume buildings.** The note names the first volume of each building ("buildings holding volumes 0 and 1"), not the closest pair, and the pin uses those two volumes. A podium-and-tower building facing another building can therefore put the pin between the wrong pair.
5. **Shadows fall on the ground only.** A building in another building's shadow is not darkened. Below 2° of sun altitude no shadow is drawn.
6. **Pin labels overlap** when two findings sit close together, as M33-3 and B49 do on the twin slabs.
7. **The street elevation shows one side only**, seen from the first road edge.
8. **The checklist links `sourceUrl` only.** The document, the clause and the Thai text live in `RULES` (the engine's rule records), not in `CheckLine`. A source column with clause numbers needs either `RULES` passed in, or more fields on `CheckLine`.
9. **Fixture area numbers** (saleable, yield, parking, cost) come from placeholder arithmetic in the fixture script, standing in for brief 04. The module itself does no arithmetic on them.

## Not done from the poteto-mode playbook

I owned the diff directly instead of delegating to a subagent, because the module is one coupled unit and the timebox was 4 hours. I skipped the separate `architect`, `deslop`, `no-comments` and `interrogate` passes. One reviewer pass found the problems behind the shadow fallback, the placement argument, the width figures and the neutral definitions, and all four are fixed above. No independent code review of the final diff has run.
