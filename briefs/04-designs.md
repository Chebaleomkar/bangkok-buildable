# Brief 04: Concept designs and area statement (engine side)

GOAL
Add `generateDesigns(input, analysis)` to `engine/`. It returns 4 genuinely different concept designs for any plot: tower on podium, twin slabs, courtyard block, and a max-floor-area optimiser. Each design carries its volumes, a Silicon-Bricks-style area statement, and the independent checker's verdict.

SCOPE
- Write only `engine/` and `reports/04-designs.md`.
- Use your own worktree on branch `designs`. Fast-forward `main` only when green (merge `origin/main` into your branch first if `main` moved).
- Don't touch `app/`, `research/`, `briefs/`, `DECISIONS.md`, `PLAN.md` or `RULES.md`.

CONTEXT
- Read `reports/03-engine.md` (the engine API and its choices), `PLAN.md` §6, and `RULES.md`.
- The engine entry point is `engine/src/index.ts`. The checker is `engine/src/checker/`. Keep it isolated: generators may call `analyze`, and the checker still never imports envelope or generator code.
- **Ruling 1 (orch): M33-4 is building-wide.** RULES says "every outermost part of the building". Once any part of a building is ≥ 23 m (or the project is ≥ 10,000 m²), the 6 m applies to the whole building, podium included. Fix both the envelope and the checker. Remove the "Open question" note, and update the tests that assumed per-storey classing. Do this first, as its own commit.
- **Ruling 2 (orch):** keep the 3 m minimum usable width, but name it as an ASSUMPTION constant that the UI can show. It isn't law.
- Designs (PLAN §6):
  1. **Tower on podium.** A 2–4 storey podium along the road edge, plus one slender tower (a floor plate of about 600–1,200 m², an assumption) placed where the B49 slope allows the most height.
  2. **Twin slabs.** Two parallel slabs, at least 6 m apart (M33-3, and M55-48 where it applies), lower than the tower.
  3. **Courtyard block.** A perimeter ring of 8–12 floors around an open yard (the yard counts as open space).
  4. **Max floor area.** A search over simple massing parameters for the highest GFA that passes every rule. This shows the ceiling ("what actually fits" vs the FAR cap).
- Each generator builds volumes that fit inside `analysis.slabs`, aiming at min(maxGfa, what fits). It must never hide a failure. If a typology can't fit (a small plot, or a narrow road failing M33-2), still return it, and let the checker's FAIL lines explain why.
- Volumes must not overlap in 3D, and must have outer rings only (the checker's contract).
- **Area statement for each design:**
  - plot area
  - FAR allowed vs used
  - coverage (footprint ÷ plot)
  - built-up area
  - GFA
  - saleable area (GFA × efficiency)
  - unit yield (saleable ÷ average unit size, for condo; keys for hotel; NLA for office)
  - parking spaces required
  - first cost range (low/high rate × GFA, plus basement parking if needed)
  - the assumptions list
  
  Market inputs (efficiency, unit size, cost/m², parking ratio) come from `research/assumptions.md` and `research/rules.json` if they exist on `main` when you integrate. Otherwise use clearly named placeholder constants marked `source: "PENDING research"`, so the UI shows "assumption, source pending". Never present one as law, and never invent a citation.
- Speed: all 4 designs plus their checks in under 150 ms for a 12-vertex plot, measured in a test (it runs in a Web Worker).

ACCEPTANCE (vitest)
1. The 40×60 พ.5 (2013 plan) rectangle with a 12 m road gives 4 designs. Designs 1–3 PASS every geometric line (setbacks, B49, M33-3 spacing). Design 4's GFA is ≥ each of the others and ≤ maxGfa.
2. The L- and U-shaped plots from brief 03 give 4 designs, and the checker never reports a geometric FAIL on a design the generator marked "fits".
3. On a plot too small for a tower, design 1 is returned with FAIL lines, not dropped.
4. Area statement arithmetic: saleable = GFA × efficiency, FAR used = GFA ÷ plot, and the cost range is consistent, asserted for one design.
5. Ruling 1 test: a podium under a ≥ 23 m tower must be ≥ 6 m from the side edges, in both the envelope and the checker.
6. The performance test passes.
7. All brief 03 tests are still green, or updated for Ruling 1 with the reason in the commit message.

VERIFY
`cd engine && npx vitest run && npx tsc --noEmit`. Paste the summary into the report.

TIMEBOX
4 hours.

FORBIDDEN
- Numbers not in RULES.md (for law), or not labelled ASSUMPTION (for market inputs).
- UI code.
- Writing outside SCOPE.
- Force-pushing.
- `Co-Authored-By` trailers.

REPORT
Write `reports/04-designs.md` with: status, branch and head SHA, test summary, the API (`generateDesigns` signature and the `Design` and `AreaStatement` types), how each typology is placed, the GFA per design on the พ.5 test plot, decisions (what, why, what with more time), and gaps.

STANDING
Read `briefs/STANDING.md` in full first.
