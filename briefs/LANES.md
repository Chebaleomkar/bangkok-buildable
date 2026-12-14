# Lanes: who writes what

The orchestrator (gm-builder) owns this file. One writer per path. Omkar granted full autonomy on 14 Dec, evening IST.

| Lane | Owner | Branch | Writes only | Status |
|---|---|---|---|---|
| 01 research (R1–R3, primer) | gm-researcher | main | `PLAN.md`, `RULES.md`, `research/` | DONE. Now: a read-only audit of the rules shown to clients (messages only) |
| 02 skeleton | subagent | skeleton | `app/` | DONE |
| 03 engine | subagent | engine | `engine/` | DONE (63 tests) |
| 04 designs | subagent | designs | `engine/` | DONE (107 tests) |
| 05 integrate | subagent | integrate | `app/` | DONE |
| 06 eval | subagent | eval | `eval/` | DONE (94/97) |
| 07+08 design UI, mounted | gm-builder-2 | design-ui | `app/` (current owner) | MERGED a113868. Next: production checks, app fixes from QA, polish (13) |
| 09 engine hardening + P0s | subagent (Fable) | hardening | `engine/`, `eval/` | running: designs escaping the plot, B49 on concave plots (segment distance), status notes, break cases, speed |
| 10 transcripts | subagent | transcripts | `tools/transcripts/` | DONE (local only) |
| 11 break-it QA | gm-QA-tester | none | nothing (messages only) | running |
| 12 doc fact sheet | gm-orchestrator | none | `D:\research\gm-doc\` (outside the repo) | running |

| 15 client-text accuracy + design fit (engine) | subagent | client-text | `engine/` | DONE 7a3d70d (175 tests; 4/4 designs fit the demo) |

| 16 explain panel (rule-based + LLM harness) | subagent | explain | `app/src/explain/`, `api/` | MERGED (43 tests); mount by gm-builder-2 |

Queued:
- 13 client-ready polish (gm-builder-2, after the QA fixes)
- final eval re-run, after 09
- submission rehearsal on Wed morning
