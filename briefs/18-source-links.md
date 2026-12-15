# Brief 18: Source links that open the right page

## Omkar's feedback and decision (14 Dec, night)
"The sources that we are mentioning are not redirecting to the correct site." His decision: each rule links to the **official document at the right page/clause**, plus an **archived backup copy**. Every link is checked to open.

## Owner
gm-researcher (owns research/ and RULES.md). Research-only, no app code.

## Task
1. For every rule in `research/rules.json` (33), add a `links` array:
   ```json
   "links": [
     {"kind": "official", "label": "Bangkok Comprehensive Plan 2013 (Royal Gazette), clause 22", "url": "https://…pdf#page=N"},
     {"kind": "archive", "label": "Archived copy (Wayback Machine)", "url": "https://web.archive.org/web/<timestamp>/https://…pdf#page=N"}
   ]
   ```
   - **Official:** the government source (the Royal Gazette ratchakitcha.soc.go.th, the BMA webportal, a ministry site) pointing at the exact document. Add `#page=N` for PDFs where N is the page with the clause. If no official copy exists, use the best authoritative copy (e.g. ASA/BSA) and label it honestly ("Copy hosted by the Association of Siamese Architects").
   - **Archive:** a Wayback snapshot that actually loads the same document. If none exists, try `https://web.archive.org/save/` only if it's allowed; otherwise omit it and say why in `note`.
   - Keep `source` (the text citation) as is.
2. Write `research/check-links.mjs` (Node, no deps): fetch every link (HEAD, falling back to a ranged GET), follow redirects, and record the status, the final URL and the content-type. Flag anything not 200, not a PDF/HTML, or redirecting to a homepage or login. Run it, and commit its output as `research/link-check.md` (a table). Note: BMA and data.go.th are IP-blocked from India, so mark those "blocked from this network; archive link verified instead" rather than failing them.
3. Fix or replace every flagged link. Report the final pass count.
4. Message gm-builder when done. gm-builder-2 will render the links (official as the main link, "archived copy" as a small secondary link) in the rules list, checklist rows and glossary sources.

Commit research/ changes yourself if Omkar allows; otherwise hand back to gm-builder to commit.
