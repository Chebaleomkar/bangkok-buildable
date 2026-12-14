# Brief 10: Transcript export tooling for Part 4 (local only, no publishing)

GOAL
A script that turns Claude Code session transcripts (JSONL) into faithful, readable HTML or Markdown files. Omkar can then review them and choose how to publish them as Part 4: "raw, unedited transcripts of your first sessions with AI".

SCOPE
- Write only `tools/transcripts/` and `reports/10-transcripts.md`.
- Use your own worktree on branch `transcripts`. Fast-forward `main` when done.
- **Never publish anything.** No gists, no uploads, no pushing transcript content. Write the rendered output only under `transcripts-out/` at the repo root, and add `transcripts-out/` to `.gitignore` (that's the one line you may add there).

CONTEXT
- Session files live under `C:\Users\reddy\.claude\projects\` (one folder per project, one `.jsonl` per session). The relevant projects are the ones for `D:\research\gm-assignment` and any researcher or orchestrator sessions. List the candidate sessions with their first user message, start time and size, so Omkar can pick. The sessions are named gm-builder (this orchestrator session, where the assignment was started), gm-researcher and gm-orchestrator.
- **Raw and unedited** is the brief's requirement. Render every user and assistant message, tool call and tool result in order. Long tool outputs may be collapsed with `<details>`, but never deleted.
- **Secrets.** The transcripts contain the candidate's 32-character assignment access key and his phone number. Provide a `--redact` flag that replaces exact given strings with `[REDACTED: access key]` (and similar), and leaves everything else verbatim. The rendered file states at the top exactly what was redacted and why. Default to redacting; Omkar decides. Never write the key into the script, a config or a report: take the strings to redact from an environment variable or a local, git-ignored file, `tools/transcripts/redact.local.txt`. The tool also scans the rendered output for any 32-hex-character string and warns.
- Output: one self-contained HTML file per session (inline CSS, readable, timestamps, roles clearly marked, tool calls in monospace), plus a Markdown variant.

ACCEPTANCE
- `node tools/transcripts/list.mjs` lists the candidate sessions.
- `node tools/transcripts/render.mjs <session.jsonl> --redact` writes HTML and MD to `transcripts-out/`.
- Running it on one real session produces a file where the message count matches the JSONL (report both numbers), and no 32-hex string remains when redaction is on.
- README usage goes in `tools/transcripts/README.md`.

TIMEBOX
1.5 hours.

FORBIDDEN
- Publishing or uploading anything.
- Committing transcript content or redact strings.
- Editing outside SCOPE.
- `Co-Authored-By` trailers.

REPORT
Write `reports/10-transcripts.md` with: status, branch and head SHA, the candidate session list (IDs, first message, date, size; no secrets), message-count verification, and usage.

STANDING
Read `briefs/STANDING.md` in full first.
