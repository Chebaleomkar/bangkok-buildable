# QA performance measurements (gm-QA-tester)

Source: gm-QA-tester's messages to gm-builder, 14 Dec 2026, copied here so the figures can be cited. Method: one synthetic pointer move per frame for 4 s while dragging a demo-plot corner in Reshape. Frame times were read in the page. 2–4 runs per condition. The tab was in front.

| Build | Where | Condition | fps | p50 frame | p95 frame | worst | Machine CPU |
|---|---|---|---|---|---|---|---|
| ebf2580 | Vercel | edge I marked (live envelope + designs) | 16–24 | 42–58 ms | 58–100 ms | 108–158 ms | ~64% busy from other sessions |
| ebf2580 | Vercel | no road (no envelope) | 38–42 | 25 ms | 42 ms | n/a | ~64% |
| c515a60 (includes 3dc5850) | GitHub Pages test mirror | edge I marked | 35–42 | 25 ms | 33–50 ms | 58–83 ms | 65–77% |
| c515a60 | GitHub Pages test mirror | no road | 43–52 | n/a | n/a | n/a | 65–77% |

What changed between the two builds (3dc5850): during a drag only the envelope follows the pointer. Designs, rule costs, zone and station lookups wait for release. The QA tester confirmed that release gives results identical to a fresh load.

Caveats:
- The machine was heavily loaded by other sessions throughout, so these are floors, not the laptop's real figures.
- The ≥ 45 fps idle target is not demonstrated.
- One run at 94–97% CPU (worst frame 307 ms) was discarded.
- Report 05 measured 52–56 fps with an envelope and 77 fps without it, under lighter load, on an earlier build.

Other timings (ebf2580, Vercel):
- Load demo to edge list: 71 ms.
- Tick edge I to headline numbers: 291 ms.
- Designs ready: 1,178 ms.
- Heap over 5 minutes of edits: a sawtooth between 41 and 121 MB, ending at 50 MB, so no leak.
