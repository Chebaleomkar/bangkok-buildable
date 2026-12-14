# Brief 16: "Explain this" panel (rule-based now, LLM-ready later)

## Omkar's decision (14 Dec, evening)
He wants a plain-language "Explain this" panel that works now with NO API key. Build the whole harness for an LLM path so that, at the end, Omkar can add a key locally and test it himself. Nothing that uses a key gets deployed until he says so.

## What the user sees
A panel (or tab section) titled "Explain this result" that answers, in plain English, for the CURRENT plot and choices:
1. **What you can build:** allowed, fits, and limited by, in one paragraph with the real numbers.
2. **Why this height and shape:** the 2–3 rules that shaped the envelope most (from the rule costs), each with its plain name, its effect in m² or m, and its source clause.
3. **What would change it:** concrete levers from the engine data, e.g. "a road of ≥ 18 m would lift the 30,000 m² access cap", "switching off B49 (if a variance were granted) adds X m²", "a wider soi frontage …". Only levers the engine can quantify.
4. **What this does not check:** the not-measured lines, plus the top gaps from research/gaps.md that apply.
5. **For each design** (when the Designs tab is active): why it passes or fails, and its main trade-off vs the others.

## Architecture
- `app/src/explain/facts.ts`: a pure function, engine outputs (analysis, ruleCosts, designs, checks, regime, inputs) → `ExplainFacts`, a small typed JSON object holding only the numbers and labels the engine produced, each with an id.
- `app/src/explain/ruleBased.ts`: `ExplainFacts` → `ExplainDoc` (sections with paragraphs). Deterministic templates. This is the default, and what ships.
- `app/src/explain/llm.ts`: the client for an optional LLM path. It calls `POST /api/explain` with `ExplainFacts` only. It never sends the plot coordinates or user data beyond the facts.
- `api/explain.ts`: a Vercel serverless function (root `api/` folder). It reads the provider and key from server env vars only (`EXPLAIN_PROVIDER` = `anthropic` | `openai-compatible`, `EXPLAIN_API_KEY`, `EXPLAIN_MODEL`, optional `EXPLAIN_BASE_URL`). With no key it returns 501 `{enabled:false}`. The key NEVER reaches the browser bundle. Check this: build, then grep dist/ for `EXPLAIN_API_KEY` and any `sk-` pattern.
  - Default model for anthropic: the current Claude Sonnet model ID (check with the `claude-api` skill; don't guess IDs).
  - The system prompt: "You explain zoning results to a Bangkok property developer. Use ONLY the facts JSON. Never introduce a number that isn't in the facts. Cite rule names as given. Plain English, short paragraphs."
- **Grounding guard** (the important part): `app/src/explain/ground.ts` extracts every number in the LLM reply, normalised (commas, m², %, decimals), and checks that each appears in `ExplainFacts` (with rounding tolerance) or is trivially safe (1–10 as list counts). Any ungrounded number → reject the LLM text, show the rule-based text, and add a small note "AI explanation withheld: it used a number the engine didn't produce". Unit-test it with good and bad replies.
- **UI switch:** "Plain explanation" (rule-based) is always on. A small "AI wording (beta)" toggle appears ONLY if `GET /api/explain` reports `{enabled:true}`. On the deployed site with no key, it never appears.
- **Local test path for Omkar:** `vercel dev` from the repo root, with `.env.local` holding `EXPLAIN_API_KEY=...` (.env* is already git-ignored). Document the exact steps in `api/README.md`. Add `scripts/explain-smoke.mts`, which posts a demo-plot facts JSON to the local endpoint and prints the grounded or rejected result.

## Lanes and ownership
- A fresh subagent builds this on branch `explain`, from current main. It writes ONLY `app/src/explain/**`, `api/**`, `app/scripts/explain-smoke.mts`, and tests under `app/src/explain/`. It does NOT edit Results.tsx, App.tsx or the design-ui files.
- It exports one component, `<ExplainPanel facts=... />`, plus a hook `useExplainFacts(state)`. gm-builder-2 mounts it (a one-line mount in Results, plus the Designs tab).
- The engine is read-only. If facts need an engine field that doesn't exist, derive it in facts.ts or report it.

## Tests
- Vitest in app (add vitest to the app devDependencies if missing; keep it small): facts snapshot on the demo plot; rule-based text contains the headline numbers; the grounding guard rejects an invented number and accepts a faithful paraphrase; the API returns 501 without a key (unit-test the handler with a fake env).
- `tsc -b`, `vite build`, oxlint clean. Grep dist for key leakage.

## Report
`reports/16-explain.md`: what was built, a screenshot-free sample of the rule-based text on the demo plot (I=31, condo), the test counts, the local LLM test steps, and the SHA.
