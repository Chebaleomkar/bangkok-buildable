# Report 07: design presentation layer

## Status

Done, not mounted. The module lives in `app/src/design-ui/` and has a dev demo page fed by fixtures from the real engine checker. All six components render, and sun shadows work in the same interleaved `MapboxOverlay` mode that `MapView.tsx` uses.

- Branch: `design-ui`, pushed, not merged. The head SHA is in the hand-back message, since this file cannot name its own commit.
- Scope: only `app/src/design-ui/` and `reports/07-*` were written.
- Brief 04's `Design` and `AreaStatement` types were not on `origin/designs` at 8dc0f90 (that head only carries Ruling 1). The adapter mirrors them from the field list in `briefs/04-designs.md`. See Gaps 1.

## What I ran

```
cd app && npx tsc -p tsconfig.app.json --noEmit   → clean
cd app && npx tsc -b                              → clean
cd app && npx vite build                          → built (chunk-size warning only, pre-existing)
cd app && npx oxlint src/design-ui                → 0 errors, 4 react(only-export-components) warnings in sun.tsx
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

## Screenshots

Taken with the kimi-webbridge skill in a new tab on the local Vite server. No sign-in, no Playwright.

- `reports/07-overview.png`: the comparison sheet with twin slabs selected, its three FAIL pins, and the 21 Dec 15:00 shadows from the design and the context blocks.
- `reports/07-finding-focus.png`: the B49 line clicked. The row is highlighted, its note is shown, the pin is filled and enlarged, and the map eases to it.
- `reports/07-tower-area-statement.png`: tower on podium selected, the binding M33-4 pin in ink, the area statement with the hover definition open on "Plot area", and the assumption badges.
- `reports/07-shadow-times.jpg`: shadows at 21 Jun 10:00, 21 Jun 13:00, 21 Mar 15:00 and 21 Dec 09:00. Evidence for Gaps 4.

To view the demo: `cd app && npx vite`, then open `/src/design-ui/demo.html`. It is a second HTML entry inside the module, so `main.tsx` and `index.html` stay untouched. The production build does not include it.

## Mount instructions

Everything comes from one import. `index.ts` also imports `design-ui.css`, which is scoped under `.dui` and reuses the app's `--paper`, `--ink`, `--muted`, `--rule` and `--accent` variables.

```tsx
import {
  toDesignView, DesignCards, AreaStatement, Checklist,
  designLayers, useSunShadow, shadowReceiver, SunControl,
} from './design-ui'
```

**1. Adapt once, in `App.tsx`.** `site` is the same plot and roads the engine got, in lon/lat.

```tsx
const site = { plot: plotLonLat, roads }            // roads: { edgeIndex, rowWidthM }[]
const views = useMemo(() => designs.map((d) => toDesignView(d, site)), [designs, plotLonLat, roads])
const [selectedId, setSelectedId] = useState<string | null>(null)
const [focusedLineId, setFocusedLineId] = useState<string | null>(null)
const selected = views.find((v) => v.id === selectedId) ?? views[0]
const sun = useSunShadow()                          // defaults to 21 Dec, 15:00 Bangkok time
```

`toDesignView` needs each design's `check` to be the checker's verdict on exactly `design.volumes`, in the same order, because pins read volume indices out of the checker's notes.

**2. Panel, top to bottom, in `.panel`:**

```tsx
<DesignCards designs={views} selectedId={selected.id} onSelect={(id) => { setSelectedId(id); setFocusedLineId(null) }} />
<AreaStatement design={selected} />
<Checklist design={selected} focusedLineId={focusedLineId} onFocusFinding={setFocusedLineId} />
```

The comparison sheet needs about 520 px for three or four options. In today's 340 px panel it scrolls sideways. I suggest widening `.app`'s first column to 560 px once designs exist.

**3. Map, in `MapView.tsx`.** Pass three new props (`designLayers` output, `sun.effects`, the plot centre) and extend the existing `overlay.current?.setProps` call:

```tsx
overlay.current?.setProps({
  effects: sunEffects,
  layers: [
    shadowReceiver(plotCentre),        // lowest layer: shadows land only on deck layers, not the basemap
    /* existing site-buildings and envelope-volume layers, unchanged */
    ...designLayers(selected, focusedLineId),   // accent volumes + finding pins, same `placement`/beforeId
  ],
})
```

Spread the same `placement` (`beforeId`) onto the receiver and the design layers if MapView keeps using it. The context buildings already cast shadows, because deck.gl layers cast by default. Hide or dim the envelope while a design is shown, so the translucent volume does not cover the solid one.

**4. Sun control,** positioned over the map (bottom left in the demo):

```tsx
<SunControl moment={sun.moment} onChange={sun.setMoment} />
```

**5. Optional, as in the demo:** on `onFocusFinding`, look up `selected.pins.find((p) => p.lineId === id)` and call `map.easeTo({ center: [p.position[0], p.position[1]] })`.

## Dependencies needed

None. The module uses React, `@deck.gl/core`, `@deck.gl/layers`, `@deck.gl/mapbox` and `maplibre-gl`, which `app/package.json` already has. `tsx` is used through `npx` only to regenerate fixtures, and it is not a dependency.

## What is in the module

| File | Role |
|---|---|
| `types.ts` | `DesignView`, `AreaView`, `FindingLine`, `Pin`, `Checklist`. The UI's own shapes |
| `adapter.ts` | `toDesignView(design, site)`. The only file that knows engine shapes. Mirrors of `Design`, `AreaStatement`, `CheckLine`, `CheckResult`, `Volume` |
| `locate.ts` | Pin positions and the street elevation. Display geometry only |
| `DesignCards.tsx` | Comparison sheet: one column per option, a shared-scale street elevation, GFA, FAR used / allowed, saleable, yield, parking, cost, "n/m checks pass" |
| `AreaStatement.tsx` | Allowed beside used, a hover or focus definition for each term, assumption badges with "source pending" |
| `Checklist.tsx` | One row per check line: rule ID, label, required, measured, result, status, source link. FAIL first, then lines at their limit. Click or Enter calls `onFocusFinding(lineId)` |
| `layers.ts` | `designLayers(design, selectedFindingId)` and `findingPins(design, selectedFindingId)` |
| `sun.tsx` | `useSunShadow`, `shadowReceiver`, `SunControl` |
| `Demo.tsx`, `demo.html`, `demo-main.tsx`, `demo.css` | Dev demo |
| `fixtures/build-fixtures.mjs`, `fixtures/designs.json` | Fixtures from `engine` `analyze` and `check` on the 40 × 60 m พ.5 (2013 plan) plot |

## Decisions

| What | Why | With more time |
|---|---|---|
| Cards are one comparison sheet, options as columns with shared row labels | Numbers line up across options the way a printed schedule does, which a row of separate boxes cannot do. Every elevation uses one scale, so a 78 m slab looks taller than a 65 m tower | A plan view beside the elevation |
| The engine shapes are mirrored structurally in `adapter.ts`, not imported | Importing `engine/src/checker/check.ts` type-checks it under the app's `noUnusedLocals`, and it fails on an unused `sideEdges` at line 287. Brief 05 will hit the same error if the app imports engine source. See Gaps 2 | Import the types once the engine is clean under the app flags, or ship engine `.d.ts` files |
| Pin locations come from the checker's notes ("volume 1 (top 78.1 m) to edge 1", "buildings holding volumes 0 and 1") | `CheckLine` has no location. The notes already name the worst volume and edge, so the pin lands on the case the checker measured. The rule threshold is never recomputed | Have the checker return `where: { volumeIndex, edgeIndex, otherVolumeIndex }` and drop the regex |
| Pin geometry, by rule: setbacks and B52(6) + B53 use the point on the volume closest to the named edge, at its top. B49 uses the volume vertex nearest the road line, at its top. M33-3 and M55-48 use the midpoint of the closest pair between the two named volumes. PLOT uses the vertex farthest outside the plot. P1, M33-5 and M33-1 use the top centre of the tallest volume. M33-2 uses the middle of the widest road edge | These are where an architect would point. For B49 the volume top is flat, so the vertex nearest the road is exactly where the plane bites first | |
| A PASS line counts as binding when it has slack ≤ 0.05 m (lengths) or ≤ 0.5% (areas, ratios), or when its rule is in `design.bindingRuleIds`. Zero limits (PLOT, B51) never count | The brief asks for pins on binding rules, and `CheckLine` has no binding flag. This compares two numbers the engine gave, and does no rule maths | Have the generator mark binding lines |
| Pass count is per check line with a PASS or FAIL result. INFO and N/A lines are excluded | M33-2 has two lines, and INFO lines such as M33-1 thresholds are not pass or fail | |
| Shadows use deck.gl `LightingEffect` + `_SunLight` with `_shadow: true`, in interleaved mode | Verified in a spike before building, then in the demo. No fallback polygon layer was needed | |
| `LightingEffect.shadowColor` is `[0.11, 0.106, 0.102, 0.34]` | It takes 0–1 fractions, unlike layer colours. 0–255 values turn every lit surface white. That cost one debugging round, so the code comment states it | |
| A translucent ground plane (300 m half side, alpha 90 of 255) catches shadows | deck.gl shadows land only on deck layers, never on the MapLibre basemap | Clip the receiver to the view, or fade it at the edges |
| Sun time is built with `Date.UTC` at UTC+7 | The machine's own time zone must not move the sun | |
| Market figures show "Assumption, source pending" whenever the source starts with "PENDING" | STANDING 1 and brief 04's placeholder convention. The fixture uses placeholder values only, and every one is labelled | |
| Typography uses the system serif for names, the system sans with tabular numbers for everything else, sentence-case labels, hairline rules, and the accent only for failures and the selected option | STANDING 9, and the app's existing tokens | A licensed text face, if the app adopts one |

## Gaps

1. **Brief 04 types are mirrored, not imported.** When `Design` and `AreaStatement` land, swap the mirror interfaces in `adapter.ts` for imports and adjust field names there. Nothing else in the module touches engine shapes. Field names I assumed: `unitYield: { count, label }`, `costLowThb`, `costHighThb`, `basementParking`, `footprintM2`, `assumptions[].source` (a citation, or a string starting "PENDING"), and `bindingRuleIds` on the design.
2. **`engine/src/checker/check.ts:287` has an unused local, `sideEdges`.** It breaks `tsc` under the app's flags the moment the app imports engine source. This belongs to the engine owner or brief 05, so I did not touch it.
3. **Pins depend on the wording of the checker notes.** If the note text changes, pins disappear and the lines go to `unpinned` (they do not crash). Never-pinned lines: P2, B52(1)/(2), M33-6, M55-33 (open-space budgets, no single spot), and P4 (eligibility). None of these fail in the fixtures.
4. **Shadows at high sun.** With the sun high (21 Jun at 13:00, 21 Mar at 15:00) the whole ground plane and the buildings render darker, and cast shadows are faint. The 21 Dec 15:00 default and low-sun times look right. Evidence: `reports/07-shadow-times.jpg`. My unverified guess is that deck.gl's experimental shadow map fits poorly when the sun is near overhead.
5. **Pin labels overlap** when two findings sit close together, as M33-3 and B49 do on the twin slabs.
6. **The street elevation shows one side only**, seen from the first road edge.
7. **The checklist links `sourceUrl` only.** The document, the clause and the Thai text are in `RULES` (the engine's rule records), not in `CheckLine`. A source column with clause numbers needs either `RULES` passed in, or more fields on `CheckLine`.
8. **Fixture area numbers** (saleable, yield, parking, cost) come from placeholder arithmetic in the fixture script, standing in for brief 04. The module itself does no arithmetic on them.
9. **Lint warnings:** four `only-export-components` warnings in `sun.tsx`, because the hook and the control share a file. They affect hot reload only.

## Not done from the poteto-mode playbook

I owned the diff directly instead of delegating to a subagent, because the module is one coupled unit and the timebox was 4 hours. I also skipped the separate `architect`, `deslop`, `no-comments` and `interrogate` passes. Before submitting I asked one independent reviewer to check the work.
