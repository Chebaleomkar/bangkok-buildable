# R1 research report (with R2 section)

From: gm-researcher. Research only; no app code. Every claim has a link in the file named. Status labels are those in `RULES.md` (CONFIRMED, SINGLE-SOURCE, UNVERIFIED).

## 1. What changed for the build (read this first)

1. **The demo zone is พ.5 (2013 plan), not ย.10.** FAR 10, OSR 3% of total floor area, no setback or height cap in the plan. Condo of any size has no road or station condition. (RULES P1–P5, `research/zone.geojson`.)
2. **Open space needs three numbers, plus a fourth.** Plan OSR 3% × FAR 10 = 30% of land, which ties with bylaw art. 52 (30% of land, residential). **New: at least 50% of the required open space must be permeable planting** (P2b).
3. **The plan has FAR bonuses (up to +20%)** that I earlier said it did not. Not modelled; the UI must say so (P6).
4. **Parking is read** (PK1–PK3): condo 1 car per unit of 60 m² or more; every tower is a "large building" (> 2,000 m²), so 1 car per 120 m² or the sum by use, whichever is greater. Office 1 per 60 m²; hotel 10 + 1 per 5 rooms, then 1 per 10 beyond 100 rooms.
5. **500 m from a station is measured from the platform boundary** (gazette ข้อ ๓๗, CONFIRMED). **Update R3:** the road condition behind codes 1/2/3 also needs frontage, joining roads and a depth limit (P7, ข้อ ๓๖).
6. **Sukhumvit Road ROW at Asok is 30 m**, from BMA's Public Works director as quoted in a newspaper; keep it an editable input.

## 2. R1 items

| # | Item | Result | Files |
|---|---|---|---|
| 1 | Zone boundary, ย.10 vs พ.5, demo plot | พ.5 confirmed from the official BMA 1:15,000 sheets, traced and georeferenced on the printed UTM grid. Error about ±20 m at zone edges. Demo plot: the Robinson footprint on Sukhumvit, 2,492 m², 13 vertices, 230 m from the nearest zone edge. | `research/zone.geojson`, `research/demo-plot.geojson` |
| 2 | OSM site data, ±700 m | 1,588 buildings (125 with `height`, 769 with `building:levels`), 1,123 roads (91 with `lanes`, 1 with `width`). Ways only; OSM relations excluded. | `research/site/buildings.geojson`, `research/site/roads.geojson` |
| 3 | Close gaps | See §4. Still open: MR 33 Thai text; which stations count for the 500 m; floors that count toward FAR. | `RULES.md` |
| 4 | `rules.json` | 33 rules. IDs match `RULES.md` rule IDs (the L1–L3 status facts and C1–C5 conflicts are text only). | `research/rules.json` |
| 5 | `corrections.md` | 21 entries: research answers, map-method mistakes, process. | `research/corrections.md` |

**Georeference method (item 1).** The sheets are vector PDFs with a printed UTM grid. I fitted the grid labels linearly to WGS84 UTM 47N (fit residual ≤ 1 m). Datum test: BTS Nana and Asok landed within about 100 m of the real stations under WGS84 and about 600 m off under Indian 1975. Zone colours came from a 200 dpi raster (the PDF's vector fills did not line up with the rendered sheet), cleaned and vectorised. Zone edges follow OSM roads to a median of about 17 m. Sheets: https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1039.pdf (Watthana) and `.../1033.pdf` (Khlong Toei); read through Wayback copies because BMA hosts reset connections from here.

**Caveats on the demo plot (also in the file).** It is a department-store footprint from OSM, not a surveyed parcel; there is a service lane between the plot and the Sukhumvit carriageway; the east side has an OSM split artefact. It is irregular and large enough, and it is inside พ.5 with room to spare.

## 3. Zone sheets: ย.10 around the edges

The ±700 m box also contains ย.10 (brown) to the east of the Asok–Din Daeng road and ส (blue) blocks. Brown merges ย.8–ย.10 by colour, so those polygons are labelled by the printed block (ย.10-4, ย.10-6, ย.10-7). Only พ.5 matters for the demo.

## 4. Gaps closed or narrowed

| Gap | Outcome | Where |
|---|---|---|
| Bylaw art. 52–55 clean text | Closed earlier; art. 54 is 9 m (OCR said 8) | RULES B52–B55 |
| Station 500 m: how measured | From the platform boundary; CONFIRMED (gazette ข้อ ๓๗ and BMA manual) | RULES P5 |
| What counts toward FAR | Plan lists no exemptions; only the art. 54 bonus parking is exempt; nothing found that exempts parking or basements | RULES P3b |
| MR 33 Thai text | **Found (R3)**, amended through MR 69 (2021). M33-1 to M33-7 now CONFIRMED; new M33-8 | RULES §3 |
| Plan extension basis (L3) | Still UNVERIFIED | RULES L3 |
| "Road width" in B49/B50 = ROW or carriageway | Still UNVERIFIED; v1 treats the input as ROW | RULES §2 |

## 5. R2: Silicon Bricks and market numbers

**Silicon Bricks** (`research/silicon-bricks.md`). The concept page promises, per option: built-up and saleable area, a first cost range, a bye-law check, 3D, and a shadow of the chosen scheme. The blog post lists five pitfalls (FAR as the answer, exempt areas, parking forcing basements, mixed-up area terms, a single cost rate) and says to give unit yield and parking count per option, with assumptions stated. The post is about India; the structure carries over, no number does. The mapping to Bangkok sources is in section 3 of that file.

**Market assumptions** (`research/assumptions.md`; none is law, each has a source):

| Item | Range | Suggested default | Source |
|---|---|---|---|
| Saleable ÷ construction area, high-rise condo | 53–61% | 55% | 60-project Bangkok study (KKBS Journal 2021); two TU theses |
| Unit size, condo near Asok | 26–45 m² for 1–2 bed units; mean 42–50 m² in the study (11–40 floors) | mix chosen per option | same study; Noble, DDproperty launch data |
| Cars per unit in built towers | 0.56–0.64 (11–40 floors) | legal minimum is in PK1–PK3 | same study |
| Area per car with aisles | 25–28 m² | 27 m² | same study |
| Condo, high-rise, average standard | THB 24,650–29,500/m² of construction area | 25,000–30,000 | One Solution Asia, Q1 2024 |
| Condo, high-end | THB 34,900–39,700/m² | 35,000–40,000 | same |
| Office, high-rise | THB 29,500–39,500/m² | 30,000–40,000 | same |
| City hotel 3 star to luxury 5 star | THB 37,000–65,000/m² | 37,000–60,000 | same |
| Basement car park | THB 20,000–25,200/m² | | same |
| Above-ground car park | THB 7,500–8,500/m² | | same |

The cost source is Q1 2024, excludes basements (unless stated), external works, fees and land. I did not verify that the publisher is a quantity surveyor; it uses the QS convention (construction floor area, tender averages). I found no 2026 Bangkok table. Not found: hotel/office efficiency, hotel/office unit sizes.

## 6. Still open (not hidden in the UI)

- Which floors count toward plan FAR (parking, basements, cores) and toward the parking-area base (P3b, PK3).
- Which stations count for the 500 m rule in general (moot at Asok); whether the measure uses the nearest point of the plot.
- Whether OSR is recomputed on bonus floor area (P6).
- Which of the demo uses are "public buildings" for P6 art. 53–54.
- Basis for the 2013 plan still being in force (L3); no number depends on it.
- ROW of Sukhumvit at the plot: 30 m is a secondary quote.

## 7. Questions for Omkar (calls I cannot make from sources)

1. **Demo plot.** Is a department-store footprint acceptable as the demo "plot", or should it be a different irregular site (even if less well fitted)? It is the only OSM polygon I found that is irregular, 2,000–4,000 m² and fronts a ROW ≥ 12 m inside พ.5.
2. **FAR counting in v1.** Count every roofed floor, parking included, and say so in the UI? That is the cautious reading. If BMA excludes parking in practice, results will understate the allowed floor area.
3. **Bonus FAR.** Show base FAR 10 only with a "+up to 20% not modelled" note, or offer a toggle for the water-retention and energy bonuses (the only two that need no "public building" test)?

## 8. Proposed `DECISIONS.md` lines

- **Demo zone is พ.5 (2013 plan) at Asok** — traced from the official BMA 1:15,000 sheets, which show พ.5-3 and พ.5-4 at Asok — my first answer ย.10 was wrong (corrections.md #1); keep the zone a config value.
- **Zone polygon is traced, with ±20 m error at edges** — the BMA services are unreachable from here — compare with the BMA layer if reachable.
- **Required open space = the largest of plan OSR, bylaw 30% of land, and 30% of largest floor; ≥ 50% of it must be permeable planting** — the gazette itself says the plan OSR may not fall below the building-control minimum (P2), and adds the permeable-area rule (P2b) — confirm the "which open space" reading with an architect.
- **v1 counts every roofed floor toward FAR, parking included, and says so** — no exemption found in the plan or the bylaw definition (P3b) — confirm with a BMA permit officer.
- **FAR bonuses (up to +20%) are named in the UI and not applied** — the plan has them (P6) but they need documents (certification, water tank) a concept stage does not have.
- **Parking is shown as a required count per option, using PK1–PK3** — it decides basement depth and cost (Silicon Bricks pitfall 3) — stall and ramp standards are not modelled.
- **Station condition measured from the platform boundary, nearest point of the plot, with a user toggle** — BMA manual wording, single source (P5) — confirm with BMA.
- **Market numbers are labelled assumptions, with a source and an editable range** — none of them is law (assumptions.md) — replace with a local QS quote.
- **Sukhumvit ROW default 31 m, editable** — BMA road tables, 2023 and 2022 (RULES §4); the press figure is 30 m. Soi Sukhumvit 17 (the plot's long edge): ROW not found, user input (R4).
