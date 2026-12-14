# Standing orders

Every session reads this file in full before starting work. The orchestrator session is the only writer. Rulings from Omkar are marked (Omkar). Everything else is the orchestrator's interpretation, marked (orch).

1. (orch) Never state a Thai regulation value from memory. Every number used for FAR, OSR, setbacks, height, road width or anything else cites its source: document name, clause, URL, and the original Thai text. Unsourced numbers are bugs.
2. (brief) The write-up is Omkar's. Agents never draft the one-pager (Part 3), the transcript note (Part 4), the setup answers (Part 5) or the About-you section (Part 7). Raw material for him is fine, prose for the doc is not.
3. (orch) Never write the access key or the personal PDF link into any file, commit, log or report. The repo is public.
4. (Omkar, CLAUDE.md) No `Co-Authored-By` trailers in commits. Do not run Playwright E2E tests.
5. (Omkar, 14 Dec) Session gm-builder is the only orchestrator. It owns `DECISIONS.md` and `briefs/`, and only it writes them. gm-researcher owns `PLAN.md`, `RULES.md` and `research/`. Each worker writes only the paths its brief lists. Put your decisions in your report file, and the orchestrator copies them over.
6. (orch) Every report goes to `reports/<brief-name>.md`: status, what you ran, results, decisions made (what, why, what with more time), deviations, open questions, and follow-ups.
7. (Omkar) Free and open data only for the map and site: OSM via Overpass, free vector tiles. No paid map keys. The in-app AI feature's server-side key is the one exception.
8. (orch) A deterministic rule engine computes every number. AI features explain, cite and help with input. They never produce a compliance value.
9. (Omkar) Look and feel is "architect's studio": a light, calm UI on paper white with crisp line work. Neighbours are soft grey, the allowed space is a translucent volume, and designs use a single accent colour. It has to look like a feasibility study.
10. (Omkar) Use pstack skills: route work through `pstack:poteto-mode` and follow its playbook for your task.
11. (Omkar) Building types are condo plus two more, chosen to fit what the zone permits. Designs are parametric typologies, plus one optimiser variant that maximises floor area.
12. (orch, server time_left) Deadline: 2026-12-16T12:21:22Z, which is 17:51 IST. This machine's `date -u` reads 5h30m early. Trust `time_left`, not `date`. First submission at 08:21Z (13:51 IST) on 16 Dec. Stop adding features at 04:21Z (09:51 IST) on 16 Dec.
13. (Omkar) Push to `main` and to branches of `github.com/Chebaleomkar/bangkok-buildable` without asking. Never force-push `main` and never delete branches you didn't create. `main` auto-deploys to Vercel production, so merge only a build you have verified.
14. (orch) `PLAN.md` and `RULES.md` are the design and rule contract. Rule IDs (`B49`, `B50`, `M55-50`, `M33-4`, `P1`...) appear unchanged in the code, the UI and the checklist. Anything marked UNVERIFIED there is shown with an "unverified" label in the UI, never as law.
15. (orch) Zone codes always carry the plan year: write "ย.10 (2013 plan)", never a bare "ย.10".
16. (orch) The pass/fail checker is separate code. It measures finished volumes and never imports the envelope or generator code.
17. (Omkar, 14 Dec) Use the `kimi-webbridge` skill for real browser control and visual checks (screenshots) when you need them. The daemon is at 127.0.0.1:10086. Check it with `~/.kimi-webbridge/bin/kimi-webbridge.exe status` and wait for `extension_connected:true`. If the skill isn't listed, read `~/.claude/skills/kimi-webbridge/SKILL.md`. It drives Omkar's real browser with his logins, so open new tabs only, and never sign in, post or submit anything through it. Playwright E2E stays off.
