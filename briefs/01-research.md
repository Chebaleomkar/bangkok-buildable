> **SUPERSEDED (14 Dec, 13:10Z).** gm-researcher delivered `PLAN.md` and `RULES.md`. Its follow-up (R1: zone tracing, pre-baked site data, rules.json, gaps) was sent by message and reports to `reports/R1-research.md`.

# Brief 01: Regulation and site-data research

**Start:** in a fresh Claude Code session in `D:\research\gm-assignment`, say: "Read briefs/STANDING.md and briefs/01-research.md, then do the brief." Keep this session to research only. Its raw transcript goes into the submission as Part 4.

GOAL
Produce a cited, machine-usable rule set for ONE Bangkok zone, and pick that zone on evidence, so a rule engine can compute the buildable envelope for condo plus two other building types.

SCOPE
- Write only to `research/` and `reports/01-research.md`.
- No app code.

CONTEXT
- `BRIEF.md` is the assignment, sections 2 and 3.
- The tool's inputs are a plot drawn on a map (any shape), its zone, the road it faces (which edge, and the road width), and a building type.
- Its outputs are FAR, open space, setbacks, height, the allowed 3D space, and 2+ designs with pass/fail checklists.
- Assume nothing about Thai law. The orchestrator's prior knowledge is treated as unverified, and so is yours.

WHAT TO FIND

A. Zone selection. Compare 3 candidate zones (land-use colour codes from the Bangkok Comprehensive Plan) where condos are a typical development. For each, check:
   1. Is a machine-readable boundary available (GeoJSON, shapefile, WMS, ArcGIS REST from the BMA or City Planning Department)? Give the URL, licence and format. If none exists, what is the fallback (digitising a known area by hand)?
   2. Do OSM buildings in a sample area of that zone have footprints, `height` or `building:levels` tags? Run real Overpass counts for one ~500 m bbox per candidate, and report the coverage percentage.
   3. How well documented are its rules (Thai primary text and English secondary sources)?
   Recommend one, with a runner-up.

B. Which plan is in force. As of Dec 2026, which Bangkok Comprehensive Plan governs: the 2013 (B.E. 2556) plan, or a revised one? Give the evidence and dates. If a revision is pending, note what changes for the chosen zone.

C. The rule families, for the chosen zone and each of: condo, plus two more types the zone permits (e.g., office, hotel).
   - The zone level: permitted and prohibited uses, FAR, OSR (open-space ratio), and any landscape or green requirements. Include conditions that depend on road width, frontage, or building size or area thresholds.
   - The national Building Control Act ministerial regulations:
     - setbacks from the road, plot boundaries and neighbours, including the openings and windows rules
     - the height rules, including any rule tied to road width or the distance to the opposite side of the road
     - minimum access-road width and frontage for high-rise, large or extra-large buildings
     - the definitions of high-rise building, large building and extra-large building, with their thresholds
   - Condo-specific rules: anything in the Condominium Act or EIA thresholds that changes what can be built, such as unit counts or floor area triggers. Record EIA as a flag, not a geometry rule.
   - Parking: does it constrain massing (podium parking)? Cite it, but mark it as "secondary".
   - How GFA (floor area) is defined, and what counts toward FAR: parking, balconies, basement?

D. For every rule, give: id, a plain-English statement, the parameters, the formula or condition, the building types it applies to, the source document, clause number, URL, the Thai original quote, an English cross-check source, and confidence (high, medium or low). Flag every place where sources disagree.

E. Site data recipe:
   - the exact Overpass query to get buildings (with height and levels) and roads (with width or lane tags) around a plot
   - the share of buildings in the sample with no height tag, and a proposed default
   - how to get road width when OSM has none

OUTPUT
- `research/rules.json`: an array of rule objects with the fields in D. This is the contract the rule engine will import.
- `research/rules.md`: a human-readable table of the same rules with links.
- `research/zone-choice.md`: candidates, evidence (with Overpass numbers), the recommendation and runner-up.
- `research/site-data.md`: queries, coverage numbers and defaults.
- `research/primer.md`: a 1-page plain-English explainer of how Bangkok decides what you can build. It's for Omkar to learn from, not for the submission doc.
- `research/corrections.md`: every time a first answer (yours, a search result's, or a secondary source's) turned out wrong, what was wrong, and how you caught it. This is raw material for Omkar's Part 4 note.

ACCEPTANCE
- Every number in `rules.json` has a URL and a clause.
- At least FAR, OSR, road setback, side/rear setback, the height rule(s), and the access-road width rule are present for the chosen zone.
- The zone choice includes real Overpass counts, not estimates.
- Disagreements are listed, not silently resolved.

VERIFY
- Validate that `rules.json` parses, and that every object has non-empty `source_url`, `clause` and `thai_quote` fields. Use a one-line `node -e` check, and report its output.

TIMEBOX
2.5 hours, until about 20:45 IST on 14 Dec. At the timebox, write what you have plus a list of the gaps, and stop.

FORBIDDEN
- No app code.
- No numbers from memory.
- Don't edit `DECISIONS.md` or `briefs/`.
- Don't write Omkar's write-up.

REPORT
Write `reports/01-research.md` with: status, the zone recommendation in one line, the rule count and its confidence mix, gaps, decisions (what, why, what with more time), and open questions that need a human ruling.

Suggested tools: the `anthropic-skills:deep-research` skill, the exa and parallel-search MCP tools for search and fetch, and curl for Overpass (https://overpass-api.de/api/interpreter).

STANDING
See `briefs/STANDING.md` (read it in full first).
