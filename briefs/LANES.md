# Lanes: who writes what

The orchestrator (gm-builder) owns this file. One writer per path. A worker writes only its own row's paths, in its own worktree, on its own branch.

| Brief | Owner | Branch | Writes only | Status |
|---|---|---|---|---|
| 01 research | gm-researcher | (main) | `PLAN.md`, `RULES.md`, `research/` | R1/R2 running: demo plot, zone trace, site bake, พ.5 use table, market assumptions |
| 02 skeleton | subagent | `skeleton` | `app/` | DONE, merged, live |
| 03 engine | subagent | `engine` | `engine/` | DONE, merged (63/63 tests) |
| 04 designs | subagent (Fable) | `designs` | `engine/` | running |
| 05 integrate | subagent (Opus) | `integrate` | `app/` except `app/src/design-ui/` | running |
| 06 eval | subagent (Opus) | `eval` | `eval/` | running |
| 07 design UI | gm-builder-2 | `design-ui` | `app/src/design-ui/` | running (no merge; orchestrator mounts it) |

Next up (unassigned):
- 08 mount the design UI plus findings, and the polish pass
- 09 break-it hardening
- 10 transcript export for Part 4
