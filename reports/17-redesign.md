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
