# api/explain

`POST /api/explain` rewords the engine's facts for the current plot with an LLM. `GET /api/explain` reports whether the AI path is on. The app always shows the plain, rule-based explanation. It offers "AI wording (beta)" only when `GET` returns `{ "enabled": true }`, and it shows the AI text only if every number in it is one the engine produced (`app/src/explain/ground.ts`).

With no key the endpoint answers `501 { "enabled": false }`, so the deployed site shows no AI option.

## Server environment variables

The key is read on the server only. It never reaches the browser bundle.

| Variable | Required | Meaning |
|---|---|---|
| `EXPLAIN_API_KEY` | yes | The provider key. Unset means the AI path is off. |
| `EXPLAIN_PROVIDER` | no | `anthropic` (default) or `openai-compatible`. |
| `EXPLAIN_MODEL` | for `openai-compatible` | Model ID. For `anthropic` it defaults to `claude-sonnet-5-5`. |
| `EXPLAIN_BASE_URL` | for `openai-compatible` | For example `https://api.openai.com/v1`. The function calls `<base>/chat/completions`. For `anthropic` it defaults to `https://api.anthropic.com/v1/messages`. |

## Test it locally

1. At the repo root, create a file named `.env` (not `.env.local`, which `vercel dev` did not load in testing) with one line: `EXPLAIN_API_KEY=<your Anthropic key>`. Files matching `.env*` are git-ignored.
2. At the repo root, run `npx vercel dev --local`. `--local` needs no login and does not link or create a Vercel project. It builds the app and serves it, with `/api/explain`, on http://localhost:3000.
3. In a second terminal, from `app/`, run `node scripts/explain-smoke.mts`. It posts the demo-plot facts and prints the reply, then `GROUNDED` or `REJECTED` with the numbers that were not in the facts.
4. Once the panel is mounted in the app, open http://localhost:3000, load the demo plot and mark the road. The "AI wording (beta)" switch appears in the "Explain this result" panel. `vercel dev` serves a production build, so restart it after app changes.

To switch the AI path off, delete the line from `.env` and restart `vercel dev`.

## Deploying

Do not add `EXPLAIN_API_KEY` to the Vercel project until Omkar decides to. Without it the function deploys and answers 501.

Before a key goes to production, note that `POST` forwards any JSON object up to 64 KB to the model on that key. It has no auth and no rate limit. Each call is capped at 8,000 output tokens. Add a rate limit (or a spend cap on the key) first. The time a real model call takes has not been measured against the function timeout.
