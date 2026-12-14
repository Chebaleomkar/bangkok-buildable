# 17 · Redesign: design direction

Omkar's verdict on the current app: generic, low quality, hard to learn. His two decisions: map-first with floating panels, and a step-by-step wizard. This note fixes the visual system before any code changes.

## Subject, audience, job

- **Subject:** one plot of land in Bangkok and the largest building the 2013 plan and building law allow on it.
- **Audience:** a developer or architect deciding whether a plot is worth buying. They know buildings, not this tool.
- **Job:** a first-time user gets a trustworthy answer in under a minute, then digs into why.

## Direction: a site model on a survey table

The map is the table, and the envelope is a translucent block model standing on it. The interface is a set of white survey cards laid on the table: clean, with exact numbers, set in tabular figures. One colour, "plan indigo", marks everything that belongs to *your* proposal: the envelope, the road edge you marked, the active step and the primary button. Everything else is neutral, so the eye goes straight from the answer card to the indigo block on the map.

The bold element is the answer card. Its big figure ("You can build 24,918 m²") sits over a single bar that compares Allowed with Fits in the same indigo as the 3D envelope. Everything around it stays quiet.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--ink` | `#15171C` | text |
| `--muted` | `#596070` | secondary text (AA on white: 6.4 : 1) |
| `--line` | `#E3E6EB` | hairlines inside cards |
| `--surface` | `#FFFFFF` | cards |
| `--surface-2` | `#F4F5F7` | wells, inputs, table heads |
| `--accent` | `#3D2FD9` | plan indigo: envelope, road edge, active step, primary button (7.6 : 1 on white) |
| `--accent-wash` | `#EEECFD` | selected rows, binding rule |
| `--pass` / `--fail` / `--warn` | `#0B7A4B` / `#C0281F` / `#8A5A00` | check chips, text on 8% tints, all AA |

- **Type:** Geist Variable (self-hosted with @fontsource), with IBM Plex Sans Thai Looped as the fallback for Thai zone codes. Tabular numerals everywhere. Scale: 12 · 13 · 14 (body) · 16 · 20 · 40 (the answer figure). Labels are sentence case in muted text, never all caps.
- **Shape:** cards have a 16 px radius; controls inside them have 10 px (16 = 10 + 6 padding, concentric). A two-layer shadow (a 1 px contact line plus a soft 24 px ambient) sits on the map; no borders on cards.
- **Motion:** 160 ms ease-out on colour, transform and shadow only; never `transition: all`. Buttons press to `scale(0.97)`. Steps cross-fade (opacity plus a 4 px rise). Reduced motion turns all of it off.

## Layout (1366 × 768)

```
┌─────────────────────────────────────────────────────────────┐
│ ┌──────────────┐                                  [+][-][⦿] │
│ │ Bangkok Buildable  ? │                                     │
│ │ ① Plot ② Road ③ Type ④ Answer │      3D map, full bleed    │
│ │──────────────│                                            │
│ │ step body    │          indigo envelope                   │
│ │  (scrolls)   │                                            │
│ │──────────────│                                            │
│ │ Back    Next │                                            │
│ └──────────────┘                                            │
└─────────────────────────────────────────────────────────────┘
```

- **One floating column on the left:** 408 px wide, inset 16 px, full height minus the insets. Its header holds the name, the glossary button and the stepper; the body scrolls; the footer holds Back and Next. On the answer step the column can be widened to 640 px for Rules and Designs. The width changes only when the user asks, so it never jumps between tabs.
- **Welcome:** a centred card over the dimmed map, with "Try the demo" (primary) and "Draw my own plot", plus three lines on what you get. Until the map has loaded, the buttons wait with a "Loading the map" line.
- **Steps:** 1 Plot (draw or demo, reshape, area, zone) → 2 Road (edges, widths, station) → 3 Building (type, plus floor heights under "Fine-tune") → 4 Answer. Next unlocks only when the step's input is valid, and says why when it doesn't. The stepper lets you jump back to any step you have reached.
- **Answer:** the answer card is pinned at the top, followed by tabs: Answer (outcome, budget, floor table) · Rules (switches, costs, eligibility) · Designs · Explain. "Why?" on the card opens Explain.
- **Map chrome:** the zoom, pitch and compass controls are restyled as one white pill on the right. Edge letters are small pills; road edges are indigo with "I · road 31 m".
- **Mobile (under 760 px):** the column becomes a bottom sheet at 58% of the height, and the map stays full bleed above it.

## Components

- Buttons: primary (indigo), secondary (white with a hairline), ghost (text). All at least 40 px tall.
- Segmented control for the building type, toggle switches for rules, number fields with the unit inside.
- Status chips: Confirmed, Our reading, Not checked; Pass, Fail, Unverified on tints.
- Skeleton bars replace "Measuring…".

## What stays

Every number, every behaviour in `reports/11-retest-checklist.md`, the engine and its texts. The first-run "three inputs" list is replaced by the wizard itself; QA's step 1 needs rewording for that.

## Checkpoint 5: the site-model look

Omkar's call after checkpoint 4 was to drop the aerial photo. The clay blocks sitting on a satellite photo looked cheap. The map is now drawn as an architect's massing model, in the style that Autodesk Forma, Archistar and TestFit use.

The screenshots below show the demo answer at 1536×720, before and after.

| Before (checkpoint 4, aerial photo) | After (checkpoint 5, site model) |
| --- | --- |
| ![Checkpoint 4: cream blocks on the Esri aerial photo](17-before-satellite.jpg) | ![Checkpoint 5: clay massing model on a plain ground](17-after-model.jpg) |

### What changed

- **Ground (`mapStyle.ts`):**
  - a plain warm-grey base, with roads slightly lighter than the blocks;
  - sage parks and grey-blue water;
  - the rail lines in green.
- **Labels:**
  - only major road names and district names remain, small and in English;
  - every other basemap label is hidden.
- **Sky:** MapLibre's sky gradient covers the horizon when the view is tilted.
- **Photo removed:** the Esri imagery, its fallback and the Satellite/Map button are gone.
- **Buildings:**
  - one matte clay colour (#F0EDE7), with thin darker edges;
  - shading comes from the light only: an even ambient light, the sun from the shadow control, and a weak light from straight above, so roofs read lighter than walls;
  - blocks fade into the ground with distance from the plot (from 300 m, up to 55% of the way). The fade is measured on a 20 m grid, so it isn't recomputed on every drag frame.
- **Shadows:**
  - every building within 450 m of the plot, and the selected design, cast ground shadows along the sun ray, using the projected-polygon method from report 07;
  - the city's shadows rebuild only when the sun or the building set changes, and the design's only when the design changes;
  - the 450 m limit cut the shadow pieces from 12,128 to 4,107, so moving the sun slider stays smooth.
- **Why not deck.gl's own shadows:** I re-tested deck.gl's built-in shadow map (`_shadow: true`) on deck 9.4.2. It still turns the whole scene dark at bearings of 150° and 240°, as report 07 found. So shadows fall on the ground only and do not darken other buildings.
- **Hero:**
  - the plot outline is drawn in indigo, with a soft indigo glow;
  - the envelope's fill and edges are stronger;
  - faint edges of the envelope show through any building in front of it;
  - the concept designs are a darker indigo.
- **Stations:**
  - small pills with the line name from the data;
  - BTS and MRT are green;
  - the Airport Rail Link (Makkasan) is a neutral grey, because whether it counts for the 500 m rule is not settled.
- **Vignette:** a slight darkening at the map's edges, done in CSS.

### Plot step: top-down drawing

- **Drawing or reshaping:**
  - the camera eases to straight down, keeping the bearing;
  - buildings lie flat as outlined footprints, so a click lands exactly on the ground point under the cursor. In a real-click test, all four corners landed 0.00 m from the clicked ground points.
  - The view button under the turn controls switches between the top-down and 3D views. Buildings stay flat while the outline is being shaped, whichever view is chosen.
- **After the outline closes:**
  - the camera eases back to 3D;
  - buildings inside the plot are drawn as faint flat footprints, so they never hide the new building, and they cast no shadow;
  - the panel says: "Existing buildings inside your plot are shown faded; the tool assumes they will be replaced."

![The plot step: top-down view with flat footprints](17-plot-step-top-down.jpg)

### Collapsible panel

- **Hiding the panel:** a chevron button in the panel header, or the [ key, hides the panel. The key does nothing while you are typing in a field, or on the welcome card.
- **The pill:** what is left is a pill with the step and, on the answer step, the headline: "4 Answer · 24,918 m²".
- **Map:** it pans by half the freed width, and only when the panel is hidden or shown, so the plot doesn't jump. A change of step width doesn't pan, so the plot fit and the envelope zoom are left alone.
- **Focus:** keyboard focus moves to the pill when the panel hides, and back to the hide button when it opens.
- **State:**
  - the panel stays mounted, so inputs and the explanation keep their state;
  - the collapsed state lasts for the session.
- **Mobile:** the bottom sheet collapses to a 56 px bar.

![The panel collapsed to the step pill](17-panel-collapsed.jpg)

### Speed

These are time-per-frame figures while turning the camera for 3 seconds, on the demo answer at 1536×720 in the same browser.

| Version | Mean | 95th percentile |
| --- | --- | --- |
| Checkpoint 4 (photo) | 18.7 ms | 31.6 ms |
| Checkpoint 5, first run | 16.3 ms | 19.7 ms |
| Checkpoint 5, second run | 10.1 ms | 14.5 ms |

The runs are not strictly comparable, because other load on the machine differed. They show no regression. The demo still gives 24,918 m². I did not repeat the cold first-result timing.
