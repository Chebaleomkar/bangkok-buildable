# corrections.md — first answers that turned out wrong, and how each was caught

Raw material only. No write-up. Newest at the bottom of each group. Dates are 14 Dec 2026 unless stated.

## A. Research answers

| # | First answer | What was right | How it was caught | Effect |
|---|---|---|---|---|
| 1 | The Asok core is zone ย.10 (2013 plan). I proposed it from a secondary source and from the area's density, and the plan was approved by the team. I had flagged "may be พ.5" as a risk but had no map. | The Asok core is **พ.5** (red block พ.๕-๓ north of Sukhumvit, พ.๕-๔ south). ย.10 starts east of the Asok–Din Daeng road. | Found the official BMA 1:15,000 district sheets (Watthana 1039, Khlong Toei 1033) through a Wayback copy, because bangkok.go.th hosts were unreachable. Read the printed UTM grid and the colour fills, georeferenced them, and tested the Sukhumvit/Asok Montri junction against the polygons. It sat inside the red block; BTS Asok was 5 m from red on the second sheet. | FAR 10 and OSR 3 instead of FAR 8 and OSR 4. The use table changes: hotel > 80 rooms needs ROW ≥ 12 m, not the ย.10 reading. Rules were already a config value, so no code change. |
| 2 | Bylaw art. 54: openings must be ≥ 2 m for up to 2 floors or **8 m**, ≥ 3 m above. | **9 m** (same as MR 55 cl. 50). | The first copy was an OCR scrape with damaged digits. I fetched a clean text layer from a second host (ASA copy) and read articles 47–59 in full. | Removed a fake conflict (C2) between MR 55 (9 m) and the bylaw (8 m). |
| 3 | The "permeable planting ≥ 50% of the open space" rule did not exist in my rule list. | It is in the last paragraph of every zone clause in the gazette: `ให้มีพื้นที่น้ำซึมผ่านได้เพื่อปลูกต้นไม้ไม่น้อยกว่าร้อยละห้าสิบของพื้นที่ว่าง`. | I had only read the summary table. Reading the full gazette text clause for พ.5 (ข้อ ๒๒) showed it. | New rule P2b. Also the gazette says the OSR must not be lower than the building-control minimum, which settles the C1 open-space conflict. |
| 4 | Commercial and office size bands in the zone table are in GFA. | They are in `พื้นที่ประกอบการ` (operating area, defined in ข้อ ๔, can include areas outside a building and below ground). Only condo uses total floor area; hotel uses rooms. | Read the definitions clause. | The tool's GFA is a stand-in. Recorded in P5. |
| 5 | MR 55 cl. 50: I read the OCR text with the `�` lines filtered out, thinking they were junk. | The `�` lines were the correct text layer; the clean-looking lines were the OCR duplicates. | The advisor questioned the filter. I re-read with both layers and cross-checked three other copies. | Numbers unchanged (2 m / 3 m), but the first pass could have dropped real clauses. |

## B. Method mistakes in the map work (each one nearly produced a wrong zone)

| # | Mistake | How it was caught | Fix |
|---|---|---|---|
| 7 | Treated the PDF's vector fills as the zone polygons. The extracted shapes were mirrored and put Asok outside every zone. | Plotted the polygons next to OSM roads and next to the rendered sheet; the shapes did not match the picture. | Switched to a colour-classified raster of the rendered sheet, georeferenced on the printed grid. |
| 8 | Mixed the page frame: the text spans are in the unrotated frame, the drawings in the rotated one. A first road-match test gave a 2 km median error. | The error was far too big to be real. Converting the drawings into the text frame brought it to 17 m. | Derotate drawings before applying the grid fit. |
| 9 | Merged every red polygon within 70 m, which pulled in the พ.3 market block as if it were พ.5. | Printed the zone labels per polygon. The merge had 18 parts; only the ones near the พ.5-3 and พ.5-4 labels are พ.5. | Restricted the output to the box around the plot, where the only red labels are พ.5-3 and พ.5-4. |
| 10 | Eroded the zone by 40 m to keep the plot away from the edge. That removed every plot fronting Sukhumvit, because the Watthana sheet ends at the Sukhumvit centreline (a sheet seam, not a zone edge). | Candidate list was empty along Sukhumvit; the overlay showed the seam. | Merged the two sheets' red blocks across the road before measuring edge distance. |
| 11 | Assumed the sheet grid was Indian 1975 UTM, then WGS84. | Computed both for the BTS Nana and Asok labels: WGS84 landed within about 100 m, Indian 1975 about 600 m off. | Datum = WGS84 UTM 47N. |

## C. Process

| # | What | How it was caught |
|---|---|---|
| 12 | Firecrawl ran out of credits partway through. | Switched to Exa fetch, curl and Wayback. Primary-source reading was not delayed. |

## D. R2 additions

| # | First answer | What was right | How it was caught |
|---|---|---|---|
| 13 | "FAR bonuses are not part of the 2013 plan table; the draft plan adds them. Out of scope." (RULES §7, PLAN) | The 2013 plan has seven bonus clauses, ข้อ ๕๑–๕๗: low-income housing, public open space, public parking near stations, water retention (+5% up to +20%), energy certification (+5 to +20%); total ≤ +20%. Water retention and energy apply to any building, so a condo can legally exceed FAR 10. | Read the gazette text of ข้อ ๕๑–๕๗ while looking for the only FAR-exempt floor area. New rule P6. |
| 14 | "Parking: MR 7 says 1 car per condo unit." (RULES §7) | Only for units of **60 m² or more** (bylaw art. 83 (3)). Smaller units fall under the **large building** rule: 1 car per 120 m² or the sum by use, whichever is greater (art. 84 (16), 85). Large building means over 2,000 m², so every tower in the tool is caught. | Read the bylaw parking chapter (art. 83–85). New rules PK1–PK3. |
| 15 | First note on "large building" in PK3 used 10,000 m² (MR 33 extra-large). | Large building is over 2,000 m² (or ≥ 15 m high and over 1,000 m²) in bylaw art. 2 (101). 10,000 m² is extra-large (art. 2 (102)). | Searched for the definition before sending the report; both definitions appear in the BMA bylaw copy and MR 55. |
| 16 | "How the 500 m station distance is measured is unknown." | BMA's own explainer says measure from the platform boundary (`แนวเขตชานชาลา`). It does not say straight-line in words. | Found in the BMA City Planning manual while reading the plan's road-condition table. |
| 17 | "How the 500 m is measured: not defined in the gazette text I read; the BMA manual says platform boundary (single source)." (entry 16, R2) | It **is** in the gazette: **ข้อ ๓๗** says to measure from the platform boundary (`แนวเขตชานชาลา`). My first read covered only the zone clauses and the definitions, not the general articles. Status raised to CONFIRMED. | Searching for "which stations count" returned the gazette article, not the manual. |
| 18 | "Condition 1/2/3 means the road has ROW ≥ 12/16/30 m." (P4, P5, PLAN, report) | Gazette **ข้อ ๓๖** also needs a plot side ≥ N m on that road, joining roads of ≥ N and ≥ 8/12/16 m at the two ends, and the plot within 200/300/500 m of the road edge. New rule P7. Condo in พ.5 is not affected; hotel > 80 rooms, large office or commercial are. | Read ข้อ ๓๖ while checking what "road" means for the station alternative. |
| 19 | "B50 exemption: residential ≤ 3 floors or ≤ 10 m and ≤ 1,000 m²", shown as the same in the bylaw and MR 55 (row M55-41 "same numbers"). | The exemption is **only in the bylaw**; MR 55 art. 41 has none. The words are "floors **or** height, **and** area". | Builder's evaluation found the engine ignored the exemption; I read the Thai of both clauses side by side. |
| 20 | MR 33 rows labelled UNVERIFIED (English translation only). | Thai text exists and has been amended as late as **MR 69 (2021)**, which my note said might not exist. Every number in M33-1 to M33-7 matches the translation. New: M33-8 (fire-service space). Extra-large in MR 33 is total **or any one floor**; the bylaw says total only. | Searched for the Thai title and found the amended text at BSA, a Senate copy and an ASA `upd69` file. |
| 21 | Definitions cited as "bylaw art. 2 (101)/(102)/(62)". | They are in **art. 5** of the bylaw (art. 2 is the commencement clause). | Read the opening of the ASA copy. |
