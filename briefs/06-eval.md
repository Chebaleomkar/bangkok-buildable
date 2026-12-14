# Brief 06: Independent accuracy eval of the tool

GOAL
A small, rerunnable accuracy eval. 6–8 plots, each with answers computed by hand from `RULES.md` alone, compared against the engine's public API, with a results table the submission doc can cite. You are the independent check: derive the expected numbers without reading the engine's implementation.

SCOPE
- Write only `eval/` (its own package.json, or plain `node --test` scripts) and `reports/06-eval.md`.
- Use your own worktree on branch `eval`. Fast-forward `main` when done (merge `origin/main` first if `main` moved).
- Never edit `engine/`, `app/`, `research/`, `briefs/`, `DECISIONS.md`, `PLAN.md` or `RULES.md`.

CONTEXT
- `RULES.md` is the law contract. `PLAN.md` §5 describes the intended geometry method.
- The public API is in `engine/src/index.ts`: `analyze`, `check`, and soon `generateDesigns`.
- **Independence rule:** you may read `engine/src/index.ts` and the exported TYPES only. Do NOT read the envelope, generator or checker implementation files before your expected values are written and committed. Commit the expected values first, as their own commit, so the history proves they came before the comparison.
- Cases (zone พ.5 (2013 plan) unless stated; vary the building type):
  1. Rectangle 40×60 m, one road edge at 12 m ROW, condo. Check: max GFA, per-storey footprint for low and high storeys, the storey where B49 starts cutting, envelope height, open space under all three definitions.
  2. The same plot, road at 30 m ROW. Check how B50 and B49 change.
  3. The same plot, ย.10 (2013 plan). FAR 8 vs 10.
  4. Corner plot, two road edges with different ROW. Check the minimum over roads (RULES C5).
  5. L-shaped plot. Check per-edge setbacks on a concave corner: the area by hand (decompose into rectangles).
  6. Narrow plot (12 m wide) on a 6 m road. Expect M33-2 to fail for a high-rise, and B50 to be measured from the centre line.
  7. Self-intersecting and sliver plots. Expect the correct rejection or "no buildable area" output.
  8. (optional) Small plot under 1,000 m², 3 floors. Check the small-building regime.
- For each check, record: expected (with the hand derivation in a comment, naming the rule IDs), actual, the absolute and relative error, and PASS within tolerance (0.5 m² for areas, 0.05 m for distances and heights, exact for categorical results).
- Wherever the engine disagrees with you, decide who is wrong by re-reading RULES.md, and say which, with reasoning. Don't silently adjust expectations after seeing the actuals. If you correct your own expectation, keep the original and note why it was wrong.

ACCEPTANCE
- `cd eval && npm test` (or `node --test`) prints a results table and exits 0 or 1 honestly.
- `reports/06-eval.md` contains: the table (case, check, expected, actual, error, verdict), a pass rate, each disagreement with a verdict (engine bug, eval error, or a RULES ambiguity), and the commit SHA of the expected values.
- Engine bugs you find are listed with a minimal repro, for the orchestrator to route. Don't fix the engine.

TIMEBOX
3 hours.

FORBIDDEN
- Reading engine implementation files before committing your expected values.
- Editing outside SCOPE.
- Force-pushing.
- `Co-Authored-By` trailers.

REPORT
Write `reports/06-eval.md` as above, plus your branch and head SHA.

STANDING
Read `briefs/STANDING.md` in full first.
