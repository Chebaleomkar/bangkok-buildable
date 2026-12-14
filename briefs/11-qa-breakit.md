# Brief 11: Break-it QA on the live app (read-only, report bugs)

GOAL
Act as the General Machines reviewer who "will try to break it". Find every way the live tool gives a wrong number, crashes, freezes, misleads, or looks unfinished, and write a prioritised, reproducible bug list. You do NOT fix code.

SCOPE
- Write ONLY `reports/11-qa.md` and `reports/11-qa-*.png`. Commit and push them straight to `main`: report files only, no code.
- Never edit `app/`, `engine/`, `research/`, `briefs/` or `DECISIONS.md`.

CONTEXT
- Live app: **https://bangkok-buildable-delta.vercel.app**. NOT bangkok-buildable.vercel.app, which is someone else's app.
- Read `BRIEF.md` §3–4 (what "done" means and how they judge), `reports/05-integrate.md` (the app as built, plus its manual test guide), `PLAN.md` §7 (the break cases), and skim `RULES.md` so you can spot wrong numbers.
- The design cards, checklist, pins and shadow are being added by another session right now (brief 08). Test what's live, and re-test after `main` moves (check `git log origin/main`). Note the commit SHA you tested in every finding.
- Use the `kimi-webbridge` skill for browser control and screenshots (STANDING 17): new tabs only, never sign in. No Playwright.

WHAT TO TRY (at least)
- **Plots:**
  - concave, L, U and star shapes
  - very thin slivers
  - huge (> 50,000 m²) and tiny (< 50 m²) plots
  - 3-vertex triangles
  - 100+ vertices
  - plots drawn across a zone boundary, and fully outside Bangkok
  - plots on water or a park
- **Editing:**
  - drag fast
  - delete corners down to 2
  - undo or redo if it exists
  - redraw repeatedly
  - clear mid-drag
- **Roads:**
  - none, all edges, or two roads with very different widths
  - width 0, negative, 0.1, 1000, blank, or text
  - switching the road edge while results show
- **Types and rules:**
  - every type × road width combination
  - switch every rule off, then on again
  - check whether the floor table still adds up and the budget card stays consistent
- **Numbers:** pick 2 cases and verify by hand against RULES.md: plot area (compare with an independent calculation), FAR cap = FAR × area, open space, and the 6 m setback visibly respected.
- **Performance:** fps while dragging, and time to first envelope, on this laptop. Watch for memory growth after 5 minutes of editing.
- **Finish:**
  - the console is free of errors and warnings
  - layout at 1366×768 and 1920×1080
  - text overflow, typos, jargon a developer client wouldn't understand
  - any "UNVERIFIED" or "assumption" label that's missing where it should be
  - loading states
  - what a first-time user sees

OUTPUT: `reports/11-qa.md`
- Severity P0 (wrong number, crash or freeze), P1 (misleading or broken flow), P2 (polish).
- For each finding: title, commit SHA, steps to reproduce, expected vs actual, a screenshot, and a suggested owner area (app UI, engine, or research).
- Add a short "what works well" section, so fixes don't regress it.

TIMEBOX
2.5 hours. Push the report every 45 minutes, so findings can be routed while you continue.

FORBIDDEN
- Code edits.
- Signing in anywhere.
- Playwright.
- `Co-Authored-By` trailers.

STANDING
Read `briefs/STANDING.md` in full first.
