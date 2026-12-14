# Brief 09: Engine hardening (rulings, statuses, speed outliers, break-it)

GOAL
Close the open engine gaps from reports 04, 05 and 06, so that reviewers who try to break the tool get correct, labelled answers fast.

SCOPE
- Write only `engine/`, `eval/` (add cases, never change committed expected values) and `reports/09-hardening.md`.
- Use your own worktree on branch `hardening`. Fast-forward `main` when green (merge `origin/main` first). `main` auto-deploys.

CONTEXT
- Read `reports/04-designs.md` (the Gaps section), `reports/05-integrate.md` (Known issues), `reports/06-eval.md`, `RULES.md` and `research/rules.json`.

WORK
1. **Ruling (orch): B50 vs M55-41.** Both apply in Bangkok, and the stricter wins (RULES precedence). M55-41 has the same distances and no exemption, so a small residential building still needs the M55-41 distance. The checklist should show B50 as "exempt (small residential)" and M55-41 as the binding line. Mark it UNVERIFIED with the note "the bylaw exemption may override the national rule; not settled". Add an eval case after the existing ones (new IDs only).
2. **Ruling (orch): M55-50, B54 and B55 are building-wide**, like M33-4. Their height bands use the building's total height, not each volume's own top. Update the envelope, the checker and the tests.
3. **Status sync.** M33-1 to M33-7 are CONFIRMED in RULES.md and rules.json, but the engine still says UNVERIFIED. Sync every status from rules.json, with a test that fails if any status differs.
4. **Speed outliers.** In a 400-plot random run, 12 plots took over 150 ms (the worst 550 ms, all with 11–12 vertices). Profile them, find the cause, and fix it, without approximating any number. Target: the p99 of analyze plus generateDesigns stays under 150 ms on the 400-plot run, measured and reported with the distribution.
5. **Break-it sweep.** Add tests for:
   - duplicate consecutive vertices
   - collinear vertices
   - clockwise vs counter-clockwise rings
   - a 2,000-vertex plot (it should stay responsive, or warn and simplify)
   - a plot crossing the antimeridian (not an issue in Bangkok, but don't crash)
   - a 1 m² plot
   - a 200,000 m² plot
   - a road on every edge
   - ROW 0 or negative
   - NaN coordinates
   
   Each must give a defined result, never a throw. Also have `generateDesigns` catch a checker rejection instead of throwing.

ACCEPTANCE
- `cd engine && npx vitest run && npx tsc --noEmit` is green.
- `cd eval && npm test` reports the pass rate (old cases unchanged, plus new ones).
- The speed distribution is in the report.

TIMEBOX
3.5 hours.

FORBIDDEN
- Editing `app/` or `research/`.
- Changing committed eval expectations.
- Force-pushing.
- `Co-Authored-By` trailers.

REPORT
Write `reports/09-hardening.md` with: status, branch and head SHA, test and eval summaries, the before/after speed distribution, decisions (what, why, what with more time), and gaps.

STANDING
Read `briefs/STANDING.md` in full first.
