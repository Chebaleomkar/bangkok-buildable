# Brief 16: "Explain this" panel

## Status

Built on branch `explain`, from `origin/main` at `ebf2580`. The panel is not mounted: gm-builder-2 owns the app files. The AI path stays off until `EXPLAIN_API_KEY` is set on a server. No key is in any file.

## What was built

- `app/src/explain/facts.ts`. `buildFacts({ input, result, costs })` turns the engine's output into `ExplainFacts`. Every number is rounded once here and carries an id, a unit and the text the panel prints. The object holds the zone label with its plan year, the plot area, the road widths and lengths, the floor-area cap and the rules that set it, the envelope figures, the access regime and its what-if road, the three costliest shaping rules (`costs.byRule`), the open-space budget, the not-checked lines, the gaps that apply and the designs. It holds no plot coordinates (tested). Engine prose is passed through `prose()`, so "10000 m²" reads "10,000 m²". The gap rows are parsed from `research/gaps.md` (`?raw`), not retyped. `useExplainFacts` is the memoised hook.
- `app/src/explain/ruleBased.ts`. Fixed templates turn the facts into five sections: what you can build, why this height and shape, what would change it, what this does not check, and the designs. This is the default.
- `app/src/explain/ground.ts`. The grounding guard. It is described in its own section below.
- `app/src/explain/llm.ts`. `aiEnabled()` makes one `GET /api/explain` per page load. It counts as on only for a JSON `{ enabled: true }`, so `vite dev` and the static site read as off. `aiExplain()` posts `{ facts }` and nothing else, runs the guard, and parses the `## ` headings into sections.
- `app/src/explain/ExplainPanel.tsx` and `explain.css`. These hold the panel. The "AI wording (beta)" switch appears only when the server reports enabled. The AI call waits 800 ms after the last change and is cancelled when the facts change. Withheld text shows "AI explanation withheld: it used a number the engine didn't produce". The numbers that failed are in the note's tooltip.
- `app/src/explain/index.ts` exports `ExplainPanel`, `useExplainFacts` and the `ExplainFacts` type.
- `app/src/explain/demo/` holds a standalone page of the panel on the demo plot. To open it, run `npx vite src/explain/demo --config vite.config.ts` from `app/`, and add `?designs` to the URL for the designs section.
- `api/explain.ts` is the Vercel function. It has no npm dependencies and no imports from `app/` or `engine/`. It exports `GET` and `POST` as web-standard handlers, which the Vercel Node docs list as supported. Its pure core is `handle(method, body, env, fetch)`. Without a key it returns 501 `{ enabled: false }`.
- `api/README.md` gives the environment variables and the local test steps.
- `app/scripts/explain-smoke.mts` posts the demo facts (`src/explain/fixtures/demo-facts.json`, written by the snapshot test) to a running endpoint. It prints the reply, then GROUNDED or REJECTED.
- `app/package.json` gains `vitest ^5.1.2` (the engine's version) and the script `"test": "vitest run"`. `app/package-lock.json` is updated to match, because Vercel installs with `npm ci`.

## The grounding guard

`ground(reply, facts)` extracts every number in the reply and checks each one against every number in the facts.

- **Fact side.** The guard reads each typed `{ value, unit }` field and every number written inside the facts' strings: rule labels, sources, notes and gap text.
- **Reading numbers.** It reads thousands written with commas, thin spaces or plain spaces, and decimals. It reads Thai digits. It reads the multipliers `k`, `thousand` and `million`. It reads the units `m²`, `m2`, "sq m", "square metres", `m³`, `%`, "percent", `m`, "metres", "storeys", "floors" and "levels", including hyphenated forms such as "12-storey". A hyphen is never read as a minus sign. A unit's own digit, such as the 2 in `m2`, is not read as a number.
- **FAR.** A number after "FAR" or "floor area ratio", or before ":1", is read as a floor area ratio. It must match a FAR in the facts. The facts write ratios as "FAR 10.0" and "FAR 6.64" so they are read the same way.
- **Matching.** A reply number matches when the fact, rounded to the precision the reply wrote, equals it. "24,918" must match exactly. "25k" may match 24,918, but "30k" may not. Units must agree. A bare number matches only a bare fact, so "500 units" does not match the "500 m" station radius.
- **Small counts.** Bare whole numbers up to 10 pass without a fact ("three rules", "point 4"). "4 m", "9 storeys" and "FAR 8" do not.
- **Rule IDs.** These need no special case. "M33-4" passes because 33 and 4 are in the facts. "M55-48" is rejected when the facts never mention it. "33 storeys" is rejected because the 33 in the facts has no unit.
- **Spelled-out numbers.** Numbers above ten written as words ("twenty", "thousand") withhold the reply, because the guard cannot check them.

A reply is shown only if it has no ungrounded number. Otherwise the panel shows the rule-based text.

Known limit: numbers written as fractions ("a third", "half") are not checked.

## Sample: the rule-based text on the demo plot

The input is edge I at 31 m, condo, `nearStation: true` (Asok BTS is within 500 m), every rule on, and the designs tab active.

```
## What you can build
On this 2,492 m² plot in พ.5 (2013 plan), for a condo, the plan allows 24,918 m² of floor area, set by Floor area ratio (FAR) by zone (P1) and Floor area ratio of the whole plot ≤ 10 : 1 (M33-5). The envelope, the largest building the setbacks and height rules allow, holds 50,128 m² in 71 storeys, up to 228.5 m. So 24,918 m² can be built, and the floor-area cap is what limits it: the envelope holds more than the plan allows.
A full build reaches 10,000 m² or more, so the project is extra-large (M33-1) and M33-4 applies to every storey.
## Why this height and shape
The rules that shape the envelope most, by the floor area each one takes away:
Height at any point ≤ 2 × distance to the far side of the road (B49) costs at least 51,597 m² of envelope floor area and at least 92.8 m of height. Source: Bangkok bylaw on building control B.E. 2544, ข้อ ๔๙.
Every part of the building 6 m from other land and from the public road (M33-4) costs 32,733 m² of envelope floor area and 9.6 m of height. Source: Ministerial Regulation 33 (B.E. 2535), ข้อ ๔.
## What would change it
Switching off Height at any point ≤ 2 × distance to the far side of the road (B49), which only a variance could do, adds at least 51,597 m² to the envelope but no buildable floor area, because the floor-area cap still binds.
Switching off Every part of the building 6 m from other land and from the public road (M33-4), which only a variance could do, adds 32,733 m² to the envelope but no buildable floor area, because the floor-area cap still binds.
The floor-area cap binds, so a bigger envelope adds nothing on its own. The FAR bonus (P6) is the lever there; the tool names it but does not apply it.
To keep the open space required (748 m², set by Open space ratio (OSR), percent of total floor area (P2) and Open space as a share of the land area (B52(1)/(2))), ground coverage can be at most 1,744 m².
## What this does not check
ASSUMPTION (P3b, UNVERIFIED): FAR counts every roofed floor, parking floors included.
FAR bonus (P6): up to +20% possible, not modelled. The cap shown is the base FAR.
Fire road all round a high-rise (M33-3) (A1): A tower can pass with no road of 6 m carriageway round it. The permit needs one.
Basement (M33-4, M33-7) (A2): The law holds the building 6 m from neighbours and the road below ground as well (foundations excepted), so the basement may not fit the plot's full footprint. No residential below ground.
Access road for tall or extra-large buildings (M33-2) (A3): Not checked: the road must run on to join another public road of the same width, and a 12 m strip must stay vacant up to the building. Access across another owner's land has already caused a court case (Ashton Asoke).
Which stations count for the 500 m option (A5): The law does not define "mass-transit station". ...
Fire and life-safety details (A6): Not modelled: fire-engine bay 3 × 10 m and ambulance bay 2.4 × 7 m, ...
Parking by unit (PK1) (A7): Law tests each unit. A mix with some units of 60 m² or more needs a car each for those units.
This is a feasibility study, not a permit review.
## The designs
Tower on podium: does not fit this plot. No tower fits: no storey at or above 23 m has room for a 600 m² rectangular plate inside the setbacks. Nothing is drawn.
Twin slabs: passes every rule the checker measures. 16,544 m² of floor area in 35 storeys, 113.3 m high, FAR 6.64, 227 Condo units. Trade-off: less floor area than the largest, the tallest.
Courtyard block: does not fit this plot. No courtyard block fits: at 8 storeys there is no room for a rectangular ring of 8 m wings round a 6 m yard inside the setbacks. Nothing is drawn.
Max floor area: passes every rule the checker measures. 24,918 m² of floor area in 25 storeys, 81.3 m high, FAR 10.00, 342 Condo units. Trade-off: the most floor area of the set, the lowest.
```

## What I ran

- `npx vitest run` in `app/`: 43 tests in 4 files, all passing.
  - `facts.test.ts` (14 tests): the demo facts snapshot; no coordinates in the facts; the zone label carries its plan year; the gap rows are parsed. The rule-based text has its sections and states the headline numbers. It passes the guard and repeats no paragraph on the demo plot and on five other inputs: edge K at 12 m, hotel, two roads, a 6 m soi only (low-rise only), and zone ย.10 (2013 plan). The low-rise case states the access note once and names the 10.0 m road that would lift it. The inputs cover both limits, the floor-area cap and the envelope.
  - `ground.test.ts` (17 tests): number reading, then 4 groups of faithful replies accepted and 11 kinds of invented number rejected, including "The zone FAR is 8.", "FAR 12", "9:1" and "500 units".
  - `api.test.ts` (7 tests): 501 without a key on GET and POST, with no upstream call. The path stays off for an incomplete OpenAI-compatible setup. GET reports enabled without the key. Bad bodies are rejected before any call. The Anthropic request shape is checked. A refusal, `max_tokens` or an upstream error gives 502. The OpenAI-compatible path is tested.
  - `llm.test.ts` (5 tests): a faithful reply is kept and split into sections. An invented "45-storey" withholds the reply. The panel renders the plain text and no AI switch when the server has not said it is enabled.
- `npm run build` (`tsc -b && vite build`) passes. oxlint is clean.
- Key leak check. `grep -rlE "EXPLAIN_API_KEY|sk-ant|sk-[A-Za-z0-9]{20}|x-api-key" app/dist` finds nothing. The panel is not mounted in `main`'s app yet, so I also built the demo page (which bundles the panel and `llm.ts`). Its bundle contains `/api/explain` and none of `EXPLAIN_API_KEY`, `sk-ant`, `sk-…`, `x-api-key` or `anthropic`.
- End to end without a real model. I served the real `api/explain.ts` handlers on localhost and pointed `EXPLAIN_BASE_URL` at a fake Anthropic server, then ran the smoke script against them.
  - The handler sent `x-api-key`, `anthropic-version: 2026-10-21` and `claude-sonnet-5-5`.
  - A faithful reply printed `GROUNDED: all 7 numbers` (exit 0).
  - A reply with "26,000 m²" and "40-storey" printed `REJECTED: not in the facts: 26,000 m², 40-storey` (exit 2).
- `npx vercel dev --local` with a fake key in `.env` and `EXPLAIN_BASE_URL` pointed at a fake upstream. It served the built app at `/` and the function at `/api/explain`. The smoke script ran against it: `GET` returned `200 {"enabled":true,...}` and `POST` returned `GROUNDED`. With the key in `.env.local` instead, the function answered `{"enabled":false}`, so the README says `.env`. Both files are git-ignored and were deleted afterwards.
- `npx vercel build`. It succeeded locally and produced `functions/api/explain.func` (runtime `nodejs24.x`) beside the static app. Calling the compiled `GET` with no env returned `501 {"enabled":false}`. The static output's leak grep is also clean. `vercel.json` needs no `functions` key.

## Decisions

- **The model.** It is `claude-sonnet-5-5`, the current Sonnet from the claude-api skill's model table. The brief names Sonnet. Omkar can override it with `EXPLAIN_MODEL`.
- **The Anthropic call.** It uses plain `fetch`, as the orchestrator asked, so the function has no dependencies.
  - Adaptive thinking is left at its default, and `output_config.effort` is `medium`.
  - It sends `fallbacks: "default"` with the `server-side-fallback-2026-07-01` beta header, which the skill asks for by default on this model. On a refusal, the API re-runs the request on a fallback model.
  - `max_tokens` is 8000. The body cap is 64 KB.
  - Any stop other than `end_turn` gives no text.
- **Unit matching.** A reply number with a unit must match a fact with the same unit, which is stricter than the brief. Without this, "33 storeys" would pass because "M33" is in the facts.
- **Small numbers.** The brief made 1 to 10 safe. Here they are safe only with no unit, because "a 10 m road" must not pass on its own.
- **Spelled-out numbers.** Numbers above ten written as words withhold the reply, because the guard cannot check them.
- **Facts without designs.** When the designs section is hidden, the AI gets the facts with an empty design list, so it cannot write about the designs.
- **Gaps shown.** At most six gaps are shown, chosen by building class, building type, station and road count. Section A comes first.

With more time I would add these:

- Show the failing numbers in the withheld note, not only in its tooltip.
- Check fraction words.
- Run an eval of real model replies against the guard, to tune the prompt so that fewer replies are withheld.

## Deviations

- `app/src/explain/demo/` and `app/src/explain/fixtures/` are new folders inside the permitted path, plus `app/src/explain/.gitattributes`, which keeps the fixture's line endings as LF.
- `app/package-lock.json` changed with `package.json`. That was needed for `npm ci`.

## Open questions and follow-ups

- **Stray Vercel project, needs action.** Running `npx vercel build --yes` from the worktree created a new Vercel project named `agent-ab08beab4d2e8ce41` under chebaleomkars-projects, because the CLI was already logged in. It is connected to the GitHub repo: it posted a commit status on `f361053`. So it will probably try to build every push and use up the Hobby plan's build quota. Omkar should delete it, or disconnect its Git integration. I did not, because deleting it is his call. The local `.vercel/` folder is git-ignored.
- **The preview build did not run.** Vercel's status on `f361053` is "failure" for both projects, linking to `upgradeToPro=build-rate-limit`. That is the build rate limit, not this code. So routing of `/api/explain` on a real deployment is still unverified.
- **POST is open.** `POST` forwards any JSON object up to 64 KB to the model on the server's key. It has no auth and no rate limit. Put a rate limit or a spend cap in place before a key goes to production. The time a real model call takes is unmeasured against the function timeout.
- **Node 26.x.** The Vercel project settings say Node 26.x. The local `vercel build` rejected that ("invalid or discontinued") until I set 24.x in the local, ignored `.vercel/project.json`. Production deploys of `bangkok-buildable` work today, so this may be local-CLI only. Watch it if the function fails to deploy.
- **Not verified:**
  - routing of `/api/explain` on a real Vercel deployment;
  - a live model call: no key was used.
  - The panel in the real app, or in a browser: it is not mounted, and no screenshot was taken.

## How to mount (for gm-builder-2)

In `App.tsx`, call the hook beside the other derived state, and pass `costs` the same way `Results` gets it:

```tsx
import { ExplainPanel, useExplainFacts } from './explain'
const explainFacts = useExplainFacts({ input, result, costs: input ? costs : null })
```

Then mount it once. It can go above or below the tab content, or as one line in each tab:

```tsx
<ExplainPanel facts={explainFacts} showDesigns={tab === 'designs'} />
```

It renders nothing while the facts are null: no plot, a gate not ready, or an invalid plot.

## SHA

`f361053` is the first commit. The follow-up commit on `explain` tightens the guard (FAR, bare numbers), removes the repeated access note, adds the variant tests, and fixes the README's local steps.
