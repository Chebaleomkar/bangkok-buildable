# Decisions

One line per call: **what we chose** — why — what we'd do with more time.

- **BRIEF.md leaves out the access key and the personal PDF link** — this folder will probably become the public repo, and the PDF link contains the key — nothing more needed; the key lives only in the session transcript and with Omkar.
- **Submission field `bangalore_hybrid` = "Yes, would relocate"** — Omkar's answer on 14 Dec — n/a.
- **Stack: Vite + React + TypeScript, MapLibre (map + drawing), three.js or deck.gl (3D), Turf/Clipper (geometry), OSM site data, Vercel static hosting** — no backend needed, all in-browser, Omkar approved — revisit 3D layer choice once the skeleton shows performance on real building density.
- **Research runs in its own session, separate from this orchestrator session** — keeps this context lean, and gives Part 4 a clean raw research transcript — n/a.
- **This session acts as orchestrator: it writes briefs and decisions, other sessions do research and code** — Omkar's call, so parallel work doesn't collide — n/a.
- **Sessions coordinate through files in the repo (`briefs/` in, `reports/` and `research/` out)** — no hand-offs lost, each session writes only its own paths — a small CLI to check brief status.
- **Site data is free and open only: OSM via Overpass, OpenFreeMap tiles** — no keys to leak or bill while reviewers test it — photoreal 3D tiles for a client mode.
- **Repo is public at github.com/Chebaleomkar/bangkok-buildable; `main` auto-deploys to Vercel** — Omkar approved pushes and deploys without asking — staging URL gate.
- **Building types are condo plus 2 more, picked by what the zone permits** — the type switch has to visibly change the rules — every permitted type.
- **Designs are parametric typologies plus one max-floor-area optimiser variant** — typologies stay exact and live, the optimiser shows the ceiling — a smarter search over mixed typologies.
- **The UI looks like an architect's studio (light, line work, translucent envelope)** — reads as a feasibility study for a client — a print/PDF export.
- **The in-app AI is a core feature, but the rule engine owns every number** — Omkar wants AI front and centre; letting an LLM compute compliance would make the numbers untrustworthy — evals on the AI's answers.
- **3D: MapLibre fill-extrusion for neighbours, three.js custom layer for the envelope and designs** — extrusions are cheap for hundreds of buildings, three.js handles sloped or stepped envelopes — measure it in the skeleton, and swap if it's slow.
