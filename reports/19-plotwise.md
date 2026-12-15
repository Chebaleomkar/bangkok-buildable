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
