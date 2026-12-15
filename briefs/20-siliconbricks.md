# Brief 20: Silicon Bricks-inspired features

Omkar's decision (15 Dec 2026, about 08:10 UTC). Silicon Bricks (siliconbricks.co, same organisation)
sells a "concept study" (what the law allows on a plot) and a "regulation check" (each finding
pinned to the exact place on the building, with the rule beside it). Their Aayra walkthrough is
one shareable link per tower/floor/flat (`#/B/6/A/inside`) that opens on any phone.
Omkar will reverse-engineer their site in a separate session, which will report to gm-builder.

## Release plan
1. Ship the current QA'd Plotwise build to main first, as the safe live version.
2. Build these four on top, QA them, then ship a second release.

## Features
1. **Rules pinned on the building.** Draw each rule that shapes the envelope in 3D, with a
   label: setback lines on the ground (6 m from the boundary, the road setback), the road
   height plane as a labelled tilted surface, the height cap as a labelled ceiling, and the open
   space as the ground area kept free. Clicking a rule in Rules highlights its marker and
   frames it; clicking a marker opens that rule. Off by default with too many markers? No: show
   the binding ones by default and the rest on hover. English labels only ("6 m clearance",
   "Height limit from the road", "Floor area limit").
2. **Shareable link.** The URL hash holds the plot ring (compact encoding), road sides and
   widths, building type, the selected design and the view, e.g. `#/p/<ring>/r/<edges>/t/condo/d/2`.
   Opening it restores the same answer on any device. "Copy link" goes in the Share menu.
   Bad or old links fail gracefully ("This link could not be opened"). No personal data in the URL.
3. **View from floor N.** Pick a storey (a stepper, or tap a floor on the envelope). The camera
   stands at that height inside the envelope (or the selected design), facing the main road, with a
   "Looking out from floor 20 (62 m)" caption and the 360° control turning in place. Exit returns
   to the normal view.
4. **Download 3D model (.glb).** One click exports the envelope and the selected design (plus the
   plot outline and, optionally, nearby buildings within 150 m) as a GLB in local metres, Y up,
   with named nodes ("envelope", "design: Tower on podium", "plot"). It opens in Blender. It goes
   in the Share menu.

Style notes from Silicon Bricks: short factual summary lines ("2,492 m² plot · Zone P.5 ·
up to 24,918 m² · 71 storeys"), figure-style captions, a loading bar with a percentage.

## Lanes (one writer per path)
- gm-optimizer: `engine/src/ruleGeometry/` (pure: analysis → labelled 3D primitives per rule,
  in UTM metres, with tests) and `app/src/export/glb.ts` (a pure GLB writer from slabs/rings,
  no new dependency, with a test that re-parses the file). Branch `sb-geometry`.
- gm-orchestrator: `app/src/share/urlState.ts` (encode/decode, round-trip tests, a size
  budget under 2,000 characters for a 120-corner plot, versioned). Branch `sb-link`.
- gm-builder-2: rendering the rule markers and their interactions, the floor view camera,
  wiring the link, the GLB and the share items; the summary line and loader style. Branch `design-ui`.
- gm-QA-tester: test each piece. An opened link must give the same numbers; the GLB must open
  (re-parse it); the markers must match the rule values (a 6 m line must be 6 m from the boundary).

## Done when
All four work on desktop and phone, every gate passes, QA passes, and the second release is live.
Target: 16 Dec 02:00 UTC.

## Addendum: patterns from the Aayra teardown (15 Dec, gm-builder)
Source: D:\research\silicon-bricks-arya\findings\REPORT.md (Omkar's reverse-engineering session).
Borrow the patterns, not their code, assets, copy or exact look. Our implementation, our wording.
Adopt in the second release (gm-builder-2 unless noted):
5. **Drawing-sheet voice.** A serif display face for the big number and the headings (pick our own,
   e.g. Fraunces or Newsreader; not their Cormorant), with an italic accent word in tangerine
   ("You can build *24,918 m²*"). Small uppercase letter-spaced eyebrows ("YOUR PLOT", "DESIGNS").
   "Fig. 1 · Your plot" style captions on the map. An honest note on the canvas:
   "Indicative study from the 2013 plan and city bylaws. Not a permit review."
6. **Instant loader.** A static HTML sheet in index.html (it shows before the JS): the Plotwise
   mark, the plot outline drawn in a line, and staged messages ("Reading the zone plan",
   "Setting out the plot", "Laying the roads", "Raising the city", "Shaping the envelope").
   Progress = eased toward max(real, creep), where creep = 0.4·(1−e^(−t/3200)), so it never sticks. Fade out over about 1.2 s.
   Preload the site JSON (`<link rel=preload as=fetch>`), so it downloads in parallel with the JS.
7. **Sun at the real Bangkok time** by default (Asia/Bangkok, clamped to daylight), with "Back to
   now" and a "Play the day" button that sweeps the sun from 07:00 to 18:00 in about 12 s (respect
   reduced motion).
8. **Clean view + full screen:** a "Hide the controls" toggle (panel, buttons and labels hidden,
   only the 3D remains, for screenshots and demos) and a Full screen button.
9. **Breadcrumb in the header** for where you are ("Plot · Answer · Design: Twin slabs ·
   Floor 20"), driven by the same URL state as the shareable link.
Skip: baked AO textures, a video loader, analytics/session replay (privacy), and an enquiry form.
