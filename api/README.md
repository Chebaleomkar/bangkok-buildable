# api/explain

`POST /api/explain` rewords the app's plain explanation for the current plot with an LLM. `GET /api/explain` reports whether the AI path is on. The app always shows the plain, rule-based explanation. It offers "AI wording (beta)" only when `GET` returns `{ "enabled": true }`.

With no key the endpoint answers `501 { "enabled": false }`, so the deployed site shows no AI option.

## What the model does

The model only rephrases. The browser sends `{ facts, source }`:

- `source` is the rule-based explanation (`app/src/explain/ruleBased.ts`) as text, with `## ` headings.
- `facts` is the engine's facts object (`app/src/explain/facts.ts`), sent for reference.

The prompt asks the model to rewrite `source` in warmer, clearer English. It must keep every number and rule name, and keep the same sections. It must add no claims, numbers or causes, and use no field names. The app is English only, so the reply must also leave out rule codes (such as `B49` or `M33-4`) and Thai text, and spell out the symbols ≤, ≥, ÷ and ×.

The server and the browser both check the reply with `checkRewrite` (`app/src/explain/ground.ts`). The server answers `422` with no text if a check fails. The browser shows a reply only if both checks pass:

1. Every number in the reply is one the engine produced (`ground` in `app/src/explain/ground.ts`).
2. The reply changed only the wording, in plain English (`wordingProblems` in the same file). It has no Thai characters, no rule codes matching `P1`, `M33-4`, `B49` or `MR 33`, and none of the symbols ≤, ≥, ÷ and ×. Any other rule ID in it, such as a gap ID like `A2`, appears in `source`. It has no camelCase or snake_case names, JSON keys or braces. Its `## ` headings are the same as the source's, in the same order.

If either check fails, the panel shows the plain text with a note.

These checks cannot catch every change of meaning. A sentence can keep all its numbers and IDs and still misread a rule. That is why the model gets the finished text to rephrase rather than the facts to interpret.

## Server environment variables

The key is read on the server only. It never reaches the browser bundle.

| Variable | Required | Meaning |
|---|---|---|
| `EXPLAIN_API_KEY` | yes | The provider key. Unset means the AI path is off. |
| `EXPLAIN_PROVIDER` | no | `anthropic` (the default), `groq` or `openai-compatible`. |
| `EXPLAIN_MODEL` | for `openai-compatible` | The model ID. The default for `anthropic` is `claude-sonnet-5-5`, and for `groq` it is `openai/gpt-oss-120b`. |
| `EXPLAIN_BASE_URL` | for `openai-compatible` | For example `https://api.openai.com/v1`. The function calls `<base>/chat/completions`. The default for `groq` is `https://api.groq.com/openai/v1`, and for `anthropic` it is `https://api.anthropic.com/v1/messages`. |
| `EXPLAIN_ALLOWED_ORIGINS` | no | A comma-separated list of origins allowed to `POST`, such as `https://bangkok-buildable-delta.vercel.app,https://my-preview.vercel.app`. It replaces the default, which is `https://plotwise-bangkok.vercel.app,https://bangkok-buildable-delta.vercel.app`. `localhost` and `127.0.0.1` on any port are allowed everywhere except production (`VERCEL_ENV=production`). |

For `groq` and `openai-compatible`, each call has `max_tokens` 2,000 and `temperature` 0.3. A rewrite of the demo text uses about 1,300 output tokens. For `groq`, gpt-oss models get `reasoning_effort: "low"` and `include_reasoning: false`, and `qwen/` models get `reasoning_effort: "none"`. Only `message.content` is used. A leading `<think>` block is removed, and a reasoning field is never read. A reply cut off at the token limit is treated as no reply.

### Groq

To turn the AI path on with Groq, set these on the server:

```
EXPLAIN_PROVIDER=groq
EXPLAIN_API_KEY=<the Groq key>
```

`EXPLAIN_MODEL=qwen/qwen3.8-27b` switches the model.

## Abuse protection

`POST` sends the server's key to a paid or rate-limited model, so the function limits who can call it, what it sends and how often. Every limit except the reply check returns before the model is called.

- **Origin allowlist.** A `POST` whose `Origin` header is missing or is not on the allowlist gets `403`. Browsers always send `Origin` on a `POST`, so this stops other websites from using the endpoint through their visitors' browsers. A script outside a browser can forge the header, so this check alone does not stop abuse. `localhost` is refused in production. `GET` is not checked.
- **Size.** A body over 64 KB gets `413`, as does a `source` over 8 KB or a `facts` object over 16 KB as JSON. All three are counted in UTF-8 bytes, so Thai text counts three times. A body without a facts object and a non-empty `source` string gets `400`.
- **Only the app's text.** The `## ` headings of `source` must be the explanation's four sections in order, optionally followed by "The designs". Anything else gets `400`. `SOURCE_HEADINGS` in `explain.ts` must match `SECTION_TITLES` in `app/src/explain/ruleBased.ts`, and a test checks this.
- **Rate limits.** A request that passes validation counts against two limits. The first is 10 requests per address per 10 minutes, as a sliding window. The address is the first entry of `x-forwarded-for`, which Vercel overwrites with the real client address, so a caller cannot fake it. An IPv6 address counts by its /64 prefix, because one user usually holds the whole /64. The second is 500 requests in total per UTC day. Either limit returns `429`.
- **The reply check.** The server runs the same guard as the browser on the model's reply. A number the facts do not hold, or any change beyond the wording, gets `422` with no text. A caller who skips the browser still gets only a checked rewrite of the app's text.
- **Time limit.** The call to the model is cut off after 25 seconds with `504`. The function's `maxDuration` is 30 seconds (`vercel.json`). The browser gives up after 35 seconds.

### Known limits

- **The rate limits are per function instance.** They are kept in memory, so each instance has its own counts and a cold start resets them. With several instances, the real totals can be several times the numbers above. A shared store such as Upstash Redis would fix this and is not built.
- **The checks bound abuse but do not end it.** A caller who forges `Origin` controls both `source` and `facts`. The checks still force the reply to keep the explanation's headings, use only numbers from the sent facts, and contain no code or JSON. Within that, the caller could get plain prose written for them, up to 2,000 output tokens a call (8,000 for `anthropic`).
- **The Anthropic request is untested against the real API.** The headers and fields it sends (`anthropic-version`, the server-side fallback beta, `output_config`) have not been checked against Anthropic's reference. Check them before switching `EXPLAIN_PROVIDER` to `anthropic`. Groq is the provider in use.

### Go-live checklist

1. Set a spend cap on the provider key, in the provider's console. It is the only hard limit on cost.
2. Set `EXPLAIN_API_KEY` (and `EXPLAIN_PROVIDER`) on the Vercel project, for production only.
3. Check `GET /api/explain` answers `{ "enabled": true }`, and a `POST` from `curl` with `Origin: http://localhost:3000` gets `403`.

Groq's free tier also limits tokens per minute. One call is about 4,300 input and 1,100 to 1,500 output tokens. In testing on 14 Dec, `openai/gpt-oss-120b` answered `429` to calls made seconds apart and accepted calls 65 seconds apart. `qwen/qwen3.8-27b` has a free-tier limit of 1,000 output tokens per minute, which is less than one rewrite, so it answered `429` to about half of the calls even 65 to 90 seconds apart. On the free tier, expect about one explanation per minute across all users. The app shows a failed call as "AI wording unavailable" next to the plain text.

## Test it locally

1. At the repo root, create a file named `.env` (not `.env.local`, which `vercel dev` did not load in testing). Put in it `EXPLAIN_PROVIDER=groq` and `EXPLAIN_API_KEY=<your Groq key>`, one per line. Files matching `.env*` are git-ignored.
2. At the repo root, run `npx vercel dev --local`. `--local` needs no login and does not link or create a Vercel project. It builds the app and serves it, with `/api/explain`, on http://localhost:3000.
3. In a second terminal, from `app/`, run `node scripts/explain-smoke.mts`. It posts the demo-plot facts and their rule-based text, with an `Origin` of `http://localhost:3000`. It prints the reply, then `GROUNDED` or `REJECTED` with the reason.
4. Open http://localhost:3000, load the demo plot and mark the road. The "AI wording (beta)" switch appears in the "Explain this result" panel. `vercel dev` serves a production build, so restart it after app changes.

To switch the AI path off, delete the key line from `.env` and restart `vercel dev`.

## Compare models

`app/scripts/explain-groq-eval.mts` calls Groq directly, without the endpoint or its limits. It rewrites four plots with each model and runs every reply through `checkReply`. It prints a table and saves the replies to a JSON file in the OS temp folder. `--rescore <file>` re-checks saved replies against the current guard without calling Groq. The four plots are the demo plot, edge K at 12 m, a 26 × 80 m plot in ย.10 (2013 plan) on a 6 m road, and the demo plot with both floor-area rules off. It reads `GROQ_API_KEY` from `.env.local` at the repo root, or from the file that `EXPLAIN_ENV_FILE` names. It spaces calls 65 seconds apart for the free tier's limit. Use `--dry` to print the four texts without calling Groq.

## Deploying

Do not add `EXPLAIN_API_KEY` to the Vercel project until Omkar decides to. Without it the function deploys and answers 501.
