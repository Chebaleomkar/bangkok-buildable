# Lanes: who writes what

The orchestrator (gm-builder) owns this file. One writer per path. A worker writes only its own row's paths, in its own worktree, on its own branch.

| Brief | Owner | Branch | Writes only | Status |
|---|---|---|---|---|
| 01 research | gm-researcher | (main) | `PLAN.md`, `RULES.md`, `research/` | DONE: R1–R3 plus primer |
| 02 skeleton | subagent | `skeleton` | `app/` | DONE, merged, live |
| 03 engine | subagent | `engine` | `engine/` | DONE, merged (63/63 tests) |
| 04 designs | subagent (Fable) | `designs` | `engine/` | DONE, merged (107 tests) |
| 05 integrate | subagent (Opus) | `integrate` | `app/` | DONE, merged, live |
| 06 eval | subagent (Opus) | `eval` | `eval/` | DONE: 94/97 |
| 07 design UI | gm-builder-2 | `design-ui` | `app/src/design-ui/` | DONE |
| 08 mount design UI | gm-builder-2 | `design-ui` | `app/` | running |
| 09 engine hardening | subagent (Fable) | `hardening` | `engine/`, `eval/` | running |
| 11 break-it QA | (new session, to be started by Omkar) | (main, reports only) | `reports/11-qa*` | ready |
| 10 transcripts | subagent (Sonnet) | `transcripts` | `tools/transcripts/` | running (local only, never publishes) |

Next up (unassigned):
- 13 fix round from the 11 QA findings (after 08)
- 12 raw-material pack for Omkar's doc (facts only, no prose), after 08 and 09
