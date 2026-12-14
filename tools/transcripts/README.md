# Transcript export (Part 4 raw material)

Turns Claude Code session files (JSONL) into readable, faithful HTML and Markdown. Nothing here publishes or uploads anything. Output stays on disk under `transcripts-out/`, which is git-ignored.

Requires Node 18 or newer. No dependencies.

## 1. List the candidate sessions

```
node tools/transcripts/list.mjs
```

Shows title, session id, project folder, UTC time span, file size, user and assistant record count, subagent transcript count and the first user message. By default it reads `~/.claude/projects` folders whose name contains `gm-assignment` or `generalmachines`. Use `--all` for every project or `--project <substring>` to pick one. Set `CLAUDE_PROJECTS_DIR` to read a different location.

Sessions are named by the title you gave them (gm-builder, gm-researcher, gm-orchestrator and so on). Files for a session that is still running keep growing, so render after the session ends.

## 2. Set up redaction (once, locally)

The transcripts contain the 32-character assignment access key and a phone number. The tool never stores them. Put the exact strings in a git-ignored file, one per line:

```
# tools/transcripts/redact.local.txt
access key=<the 32-character key>
phone number=+91 <digits>
```

The text before `=` becomes the label in the output (`[REDACTED: access key]`). A bare line without `=` is labelled `secret`. Lines starting with `#` are comments. Matching is case-insensitive. A value that looks like a phone number also matches when the digits are separated by spaces, dashes or dots.

Alternative to the file: set `TRANSCRIPT_REDACT` to the same entries separated by `;`.

`tools/transcripts/.gitignore` already ignores `redact.local.txt`. Add other personal strings (email, address) the same way if you want them removed.

## 3. Render a session

```
node tools/transcripts/render.mjs "<path to session.jsonl>"
```

Writes `transcripts-out/<title>-<id8>.html` and `.md`.

| Option | Effect |
| --- | --- |
| (default) | Redaction on. Exact strings from the file or env var, plus any standalone 32-character hex string. |
| `--redact` | Same as the default, for explicitness. |
| `--no-redact` | Verbatim output. File names end in `.UNREDACTED`, and the banner says so. Do not publish these. |
| `--full-harness` | Also render bookkeeping records (API requests, snapshots, mode flags) as raw JSON. Large. |
| `--collapse <n>` | Collapse tool calls, tool results and injected context longer than `n` characters (default 1500). |
| `--out <dir>` | Output directory. |

A subagent transcript (`<session>/subagents/agent-*.jsonl`) renders the same way.

## What is in the output

- Every user and assistant record, in file order, numbered, with a UTC timestamp. Assistant text, user text, tool calls (name, id, every input field) and tool results are rendered in full.
- Long tool calls, tool results and harness-injected text sit in collapsed `<details>` blocks that hold the complete text. Nothing is truncated.
- Harness events (hook output, system reminders, queued cross-session prompts, system notices) appear as small collapsed entries between messages. They are not counted as messages.
- Thinking blocks are shown as a note when the transcript holds only a signature. The text was never stored.
- Images are embedded in the HTML. The Markdown names them but does not embed them.
- HTML has inline CSS only and works offline. Markdown puts all message text inside fenced blocks so nothing is reinterpreted.
- Bookkeeping records with no conversational content are skipped, and the banner lists each type and count. The banner also states what was redacted and how many times.

## Checks the tool runs

After writing, it reads both files back and compares them with the JSONL:

- user plus assistant record count
- tool call count and tool result count

It prints `counts: MATCH` or `counts: MISMATCH` (exit code 3). A call without a matching result is normal when a session was interrupted, or for the advisor call, whose result arrives inside the same assistant record.

It refuses to write if a configured redact string survives into the output (exit code 2). It then scans both files for secret-shaped strings (32-hex, `sk-` keys, GitHub, Slack, AWS and Google keys, JWTs, private key blocks) and warns. Base64 image data is excluded from that scan.

## Limits to know before publishing

- Redaction is exact-string plus 32-hex. A secret in some other shape is not caught unless you add it to `redact.local.txt`. Read the output before you publish.
- Embedded images cannot be redacted. The banner counts them.
- The 32-hex rule also replaces harmless hashes. Each is tagged `[REDACTED: 32-hex string]`.
