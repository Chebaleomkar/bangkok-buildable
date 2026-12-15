# Brief 17: Redesign: map-first, floating panels, step-by-step wizard

## Omkar's feedback (14 Dec, night)
"The UI experience and the ease of using the application are not as good as it looks easy… whenever someone comes on the site for the first time, he will get educated and also find it easy to use. Currently I am also not able to understand how I can operate it fully… The UI components, the text formatting, the colors, everything is really low quality… a very common type of website… does not give it a modern feel."

## Omkar's decisions
- **Look: map-first, floating panels.** The 3D map fills the whole screen. Inputs and the answer float on top in clean cards, with one bold accent colour and a modern sans font, so it feels like a modern proptech product.
- **Onboarding: a step-by-step wizard.** A welcome screen with "Try the demo" and "Draw my own plot". Then one step at a time: 1 plot → 2 road edges (+ width, station) → 3 building type → the answer. Back and Next, and a short plain explanation per step. After the answer, the full results (Rules, Designs, Explain) are reachable, and the user can jump back to any step.

## Owner
gm-builder-2 (owns app/). Branch design-ui. Skills: `frontend-design:frontend-design` (direction), `make-interfaces-feel-better` (detail polish), `pstack:principle-experience-first`. Work in small commits, and push design-ui freely (branch previews are off, so no Vercel quota is used). DON'T push main; I merge after QA review on the Pages mirror.

## Must keep (QA-verified; regressions block the merge)
- Every number and behaviour in `reports/11-retest-checklist.md`: the headline values, floor table = Fits, rule-cost toggles, the station prefill, input validation, the reshape revert, drag performance (designs and costs paused during the drag), the unmodelled-zone gate, the Explain panel, the glossary, Copy summary, keyboard access.
- The engine is untouched, and the numbers come only from the engine.

## Design spec (decide the details yourself; keep it coherent)
- **Type:** one modern sans (e.g. Inter or Geist, self-hosted via @fontsource so there's no external CDN), plus tabular numerals for every figure. A clear scale: the answer figure is big (32–40 px), labels small caps or muted.
- **Colour:** a neutral light UI, one strong accent (e.g. a deep blue or an emerald, your pick, used consistently for the envelope, primary buttons and the active step), plus semantic pass/fail/unverified colours meeting WCAG AA. The 3D envelope colour matches the accent.
- **Layout:** the map is full-bleed. On the left, a floating card stack (~400 px wide at 1366, with a margin from the edges, rounded 12–16 px, a soft shadow, translucent or solid white). The answer card is pinned at the top once computed. Results open in a larger floating sheet (tabs: Answer · Rules · Designs · Explain) that can expand. On mobile, a bottom sheet.
- **Components:** consistent buttons (primary, secondary, ghost), segmented controls for building type, toggle switches for rules, number inputs with units inside, chips for status (Confirmed / Our reading / Not checked), skeleton loaders instead of plain "Measuring…" text, subtle transitions (150–200 ms).
- **Map chrome:** custom-styled zoom and compass controls, plot edge labels as small pills, the road edge highlighted in the accent with a "road 31 m" pill.
- **The answer card:** "You can build 24,918 m²" (the biggest number), then "Fits 50,128 m² · Limited by the zone's floor area ratio", then a single bar or gauge for allowed vs fits, then a "Why?" link that opens Explain.
- **Copy:** short, second person, no jargon at first use (the glossary links stay).

## Process
1. Write a 1-page design direction note in `reports/17-redesign.md` (tokens, layout sketch in words, components), then implement.
2. Build the wizard and the layout first, then the components and polish.
3. Self-check at 1366×768 and 1920×1080 with whatever browser access you have. QA reviews on the mirror: hand me SHAs at sensible checkpoints, and I trigger the mirror deploy.
4. Keep tsc, build, oxlint, vitest and check-draw green at every push.

## Done when
QA's re-test checklist passes on the mirror, plus a QA "first-time user" walkthrough (with no prior knowledge, can they get an answer in under 60 s and understand it?). Then I merge to main in ONE push (Vercel quota).
