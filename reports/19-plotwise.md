# 19 · Plotwise

Brief 19 renames the app Plotwise and makes it friendlier: warm colours, a landing page over the city, one big number, and less text. This report covers it checkpoint by checkpoint. Engine numbers are unchanged, and the demo still gives 24,918 m².

## Checkpoint A: brand, colour, hero and answer

| Before (checkpoint 5) | After (checkpoint A) |
| --- | --- |
| ![The answer screen in indigo, with tabs](17-after-model.jpg) | ![The Plotwise answer screen: one number, chips and design cards](19-a-answer.jpg) |

![The Plotwise landing page over the turning city, 1440 by 900](19-a-hero.jpg)

![Phone, 390 wide: the landing page and the answer; and the share image](19-a-mobile.jpg)

### What changed

- **Name and mark:**
  - "Plotwise" with a small "Bangkok" tag;
  - the mark is a plot outline with a block rising from it, in three shades of the accent (`Logo.tsx`, `public/favicon.svg`);
  - the tab title, description, theme colour and share tags are in `index.html`;
  - the share image is `public/og.jpg`, the landing page at 1200 by 630.
- **Colour:**
  - warm sand and off-white surfaces with charcoal text;
  - one tangerine accent: `#C2410C` for buttons and text, which passes AA with white text, and a brighter `#F26A1B` for the plot, envelope and road edges on the clay city;
  - the designs are a deep burnt orange;
  - tangerine rather than emerald, because the rail lines and BTS/MRT pills are already green;
  - indigo is gone; the tokens are in `index.css` and `theme.ts`.
- **Landing page:**
  - full screen over the 3D city, which turns slowly behind it; under reduced motion it stays still;
  - one line, "See what you can build on any Bangkok plot in 30 seconds.", one big "Pick a plot" button and a small "Try an example";
  - the map controls stay hidden until a plot is being picked;
  - on a phone, the words sit at the bottom and the button is full width.
- **Answer:**
  - one big number, with the envelope's height and storeys as chips;
  - then the designs as cards, each with a pass tick or a fail cross; picking a card shows it on the map, and picking it again takes it off;
  - "Details" opens three tabs: Why (Allowed against Fits, the limiting rule, the explanation and the floor table), Rules, and Design checks;
  - with no number to show (measuring, rejected, nothing buildable), the outcome shows in the open, as checkpoint 7 made it.

### Still to do (later checkpoints)

- B: the 3-control map bar with a View menu, and the auto-fill flow (road sides detected, Condo assumed, the answer at once, chips to change).
- C: open land.
- D: search, the PDF report and How it works, and the phone answer view. At 390 wide the map zooms right out to fit a 228 m envelope above the sheet.

## Checkpoint B: map controls and the auto-fill flow

![The example's answer: Condo chip, Sukhumvit 31 m marked, Soi 17 offered](19-b-answer.jpg)

![A road side with no sourced width: "Road width?" and the quick picks](19-b-roadwidth.jpg)

![The View menu: turn left, turn right, face north](19-b-viewmenu.jpg)

- **Map controls:**
  - visible: zoom in and out, the 3D/top switch, and the 360° play button;
  - a "View" menu (⋯) holds turn 45° left, turn 45° right and face north; face north keeps the tilt;
  - mouse and touch rotate freely, as before.
- **The flow:**
  - closing an outline goes straight to the answer;
  - the road sides come from `roadSidesFor` (gm-optimizer, `engine/src/land`), and Condo is assumed;
  - there is no stepper; the plot screen has "See the answer" and the answer screen has "New plot".
- **The example:**
  - "Try an example" marks the side with a sourced width (Sukhumvit Road, 31 m) and offers Soi Sukhumvit 17 as a chip;
  - 24,918 m² shows about 2 s after the click.
- **Chips on the answer screen:**
  - building type (Condo, Hotel, Office);
  - each road side with its width, a remove button, and a "+" chip for each road side the map shows but that isn't marked;
  - tapping a plot edge on the map still adds or removes a road side.
- **Road widths are never guessed:**
  - a side with no sourced width shows "Road width?" with 6, 8, 10, 12, 18 and 30 m, plus "Other…";
  - the answer waits until a width is picked; with Soi 17 at 10 m it is 13,404 m², and removing it gives 24,918 m² again;
  - the lanes estimate is no longer used as a width anywhere.
- **Details:** station and floor heights moved to a fourth tab, Settings, beside Why, Rules and Design checks.

## Checkpoint C: open land, and QA's fixes

![Picking: open land in the accent, the area under the pointer lit](19-c-picking.jpg)

![An outline onto a building is refused, with the point marked](19-c-refused.jpg)

![Sun and shadows from the View menu](19-c-sun.jpg)

![Phone, 390 wide: the plot centred above the sheet](19-c-fit-390.jpg)

- **Picking:**
  - "Pick a plot" shows open land, which gm-optimizer works out as city blocks minus buildings and bakes for the extract;
  - the area under the pointer lights up, and a click makes it the plot; the road sides are marked and the answer opens;
  - "Draw it yourself" is still there.
- **Open land only:** an outline drawn or reshaped onto a building is refused with "Plots must be on open land", and the point is marked "On a building". The example is a building footprint, so it skips the check.
- **Road chips:**
  - grouped by road: one width for every edge on the same road, and one chip for all unnamed roads;
  - the remove buttons say what they do ("Remove … from road sides");
  - the sourced widths come from the engine's single table.
- **QA's fixes:**
  - while its button has focus, the 360° turn now stops on any key except Enter or Space (which toggle it);
  - "Details" opens above the design cards and moves focus to its first tab;
  - the plot is centred in the free map, above the phone sheet too;
  - "Sun and shadows" is back, in the View menu.

Open: some open-land pieces are thin strips along the roads, such as verges and the station median. I've asked gm-optimizer to drop pieces narrower than about 8 m.

## Checkpoint E: Round 2 polish

![The answer first: the number, then one line of inputs](19-e-answer.jpg)

![A road side with no width: its card opens with the width row](19-e-width.jpg)

![Share: Download PDF report, Copy summary](19-e-share.jpg)

![Help as a side sheet with search](19-e-glossary.jpg)

![The map controls: zoom; 3D/top and 360°; turn left, turn right, north, sun](19-e-controls.jpg)

![Editing the outline from the answer screen](19-e-editing.jpg)

![Phone, 390 wide](19-e-390.jpg)

- **Answer first:**
  - the number is on top, and under it one line of inputs: "2,492 m² plot · Condo · Sukhumvit Road 31 m · + Soi Sukhumvit 17";
  - tapping a part opens a small card: the building type; a road's width as one segmented row (6, 8, 10, 12, 18, 30, Other) plus "Remove this road side";
  - the plot part edits the outline: top-down with corner handles and the open-land check, with a "Done editing the outline" pill on the map.
- **New plot:**
  - in the panel header, and as a floating button on the map (on a phone, the header one);
  - the footer link is gone.
- **Numbers:** a − and + stepper with the unit inside and no browser spinner arrows; typing and the arrow keys still work. It is used for Other widths and floor heights.
- **Help:**
  - an underlined term shows its first sentence on hover or focus;
  - "?" opens a compact side sheet with a search box.
- **Header:** "New plot" and "?" are visible; hiding the panel and widening it are in a ⋯ menu, all with names and tooltips.
- **Design cards:** one per row, a larger drawing, names on one line.
- **Edge letters:** only the road sides are labelled, unless you are editing the outline.
- **Share:** a menu holding Download PDF report (gm-orchestrator's writer, with a map snapshot) and Copy summary.
- **Waiting:** while a width is missing, a light skeleton of the number and the cards.
- **Map controls (Omkar):**
  - the View menu is gone; four buttons in their own group: turn 45° left, turn 45° right, face north, and sun and shadows;
  - face north is a needle that turns with the map; sun shows pressed while its card is open;
  - every button is a 40 px square with an accent focus ring.
- **Sun presets:** 21 Mar and 21 Sep added beside the solstices.
- **Search:**
  - over the 214 places in the offline gazetteer, each result with its kind;
  - spelling-tolerant: "Lumpini" finds Lumphini, and "Prom Pong" finds Phrom Phong.
- **Open land (gm-optimizer):**
  - strips narrower than 8 m are dropped;
  - an outline that crosses a road is refused with its own message ("That outline crosses a road");
  - an unnamed road reads "Unnamed road".

## Checkpoint D: How it works, and the phone

![How it works](19-d-about.jpg)

![Phone: picking a plot](19-d-pick-390.jpg)

- **How it works:**
  - gm-orchestrator's page, with gm-researcher's text, as a full page over the map with "Back to the map" (Escape too);
  - opened from "How it works" on the landing page and from the panel's ⋯ menu.
- **Search and the PDF report** shipped in checkpoint E.
- **Phone:**
  - "New plot" shows only on the answer screen;
  - the empty Area/Perimeter/Corners box is hidden until there is a plot;
  - the header fits on one line, with the city tag hidden under 420 px.
