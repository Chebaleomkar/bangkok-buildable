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
- **This session orchestrates and builds through subagents, and gm-orchestrator is retired** — Omkar's ruling, so there's one writer for plans and decisions — n/a.
- **Zone: ย.10 (2013 plan) around Asok is the working choice, pending a traced boundary** — best OSM height coverage of the 5 spots sampled (463 buildings, 45% with levels). Asok core may be พ.5, so the engine is data-driven over ย.8–10 and พ.3–5 — the official BMA layer once it's reachable.
- **The zone boundary is hand-traced from the official 2013 map sheet** — data.go.th returns Cloudflare "Access Denied" to this IP, BMA ArcGIS times out even via a remote fetcher, and Omkar chose tracing over a VPN — import LUP_POLYGON from a Thai network.
- **The 2013 plan (B.E. 2556) is the law in force; the 2026 draft is not** — the draft finished public notice 9 Nov 2026 and isn't gazetted (RULES L2) — a toggle to preview the draft plan's rules.
- **The 3D layer is deck.gl over MapLibre (replaces the three.js idea)** — the envelope is a stack of storey slabs, so extruded polygons suffice with no CSG, and deck.gl handles thousands of extrusions — real sloped faces if a client needs renders.
- **B49 (2:1 slope) is a per-storey extra setback from each road edge: d ≥ z/2 − ROW** — it turns the slope into the same per-edge buffer operation as every other setback, so it's one geometry path and exact at storey resolution — a continuous sloped mesh.
- **The pass/fail checker is separate code that measures finished volumes and never imports the envelope code** — if the generator is wrong the checklist must say FAIL, and this is how both get tested — property-based tests on random plots.
- **Site data is pre-baked from OSM into the repo, with a runtime Overpass fallback** — avoids rate limits and keeps the demo smooth — a scheduled refresh.
- **Stricter rule wins where Bangkok and national rules overlap, and the checklist shows both** — we can't get a legal ruling in 48 h — confirm precedence with a Thai architect.
- **Browser checks use Kimi WebBridge in Omkar's real browser** — Omkar's call, gives real-browser control with screenshots — n/a.
- **Each design option gets Silicon Bricks' area statement: plot area, FAR allowed vs used, coverage, built-up area, GFA, saleable estimate, unit yield, parking and a first cost range, with assumptions listed** — it's what their own product shows clients (siliconbricks.co/lifecycle/concept), and it avoids their named pitfall of "FAR is the answer" — cost from a model's quantities, as their BIM product does.
- **Market numbers (efficiency, unit size, cost/m²) are labelled ASSUMPTION with a source, and kept apart from law** — they aren't regulations and vary by project — let the user edit every one.
- **Rule findings are pinned to the spot on the 3D model, plus a sun-shadow view** — Silicon Bricks shows both, and pinning makes "which rule cut this" visible — a full sun study by date and time.
