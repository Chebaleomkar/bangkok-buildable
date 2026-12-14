# RULES.md — Bangkok rule stack (v1, written 14 Dec 2026)

Every rule has an ID, the Thai clause, a translation, a source link and a status.
Rule IDs are meant to be used as-is in code (`P2`, `B50`, `M33-4`), in the UI and in the checklist.

**Status labels**

| Label | Meaning |
|---|---|
| CONFIRMED | Clean text read, and the same number seen in a second independent copy. |
| SINGLE-SOURCE | Read in one copy only, and that copy had OCR damage. The numbers look right but are not cross-checked. |
| UNVERIFIED | Not read in primary text, or only seen in a secondary summary. Do not present as law. |

**Plan year rule.** Zone codes are only meaningful with the plan year. All codes here are **2013 plan (B.E. 2556)**. The 2026 draft renumbers them (its ย.6–ย.10 means medium density), so never write a bare "ย.10" in the UI. Write "ย.10 (2013 plan)".

**Precedence rule (decided by the orchestrator, 14 Dec).** Where two rules cover the same thing, apply the stricter one, and show both in the checklist. This is the tool's policy. It is not a legal ruling.

---

## 0. Which plan is in force

| ID | Fact | Status |
|---|---|---|
| L1 | The 2013 plan is the Ministerial Regulation enforcing the Bangkok Comprehensive Plan B.E. 2556, Royal Gazette vol. 130, part 41ก, 16 May 2013. Its clause 1 says it applies for five years. | CONFIRMED |
| L2 | The draft "Bangkok Comprehensive Plan (4th revision)" had its 90-day public notice from 10 Aug to 9 Nov 2026. It is **not law yet**. A consultancy blog says enforcement is expected in late 2027 (secondary source). | CONFIRMED (draft status), UNVERIFIED (2027 date) |
| L3 | Why the 2013 plan is still in force: Town Planning Act B.E. 2562 (2019) §111 keeps gazetted plan regulations in force until a new notification or local ordinance enforces a plan for the same area. BMA's own manual says the term could be extended twice, one year each. **UNVERIFIED:** I have not found the extension gazettes. §111 only helps if the regulation was still alive on 24 Nov 2019, which needs the second extension. It does not change any number in this file. | UNVERIFIED (basis) |

- L1: Thai text `ข้อ ๑ กฎกระทรวงนี้ให้ใช้บังคับได้มีกำหนดห้าปี`. Source: https://webportal.bangkok.go.th/public/user_files_editor/76/law/y10.pdf (BMA-hosted gazette text).
- L2: BMA project page https://policy.bangkok.go.th/disabled/site/projectview?ID=60017 and summary of public hearings https://webportal.bangkok.go.th/cpud/page/sub/32304. Blog (secondary): https://www.lad.co.th/en/post/what-changes-in-the-draft-bangkok-comprehensive-plan-2026-10-key-issues-to-review-before-the-90-day
- L3: Act text https://gov.bangkok.go.th/LegalDetail?id=da385b9a-0a61-4c8e-9efc-9fa303717b20 (§111). BMA manual https://3d-cpd.bangkok.go.th/bmaall/BangkokMasterPlan.pdf ("ขยายระยะเวลาการบังคับใช้ต่อไปได้อีก ๒ ครั้ง ครั้งละไม่เกิน ๑ ปี").

---

## 1. Plan layer (2013 plan, zone table)

Source for every row in this section: the BMA summary table of the Ministerial Regulation (`สรุปข้อกำหนดการใช้ประโยชน์ที่ดิน`), read earlier from a copy at feasyonline.com that has since gone offline (HTTP 404 on 14 Dec 2026), and the gazette itself. Every number used here is also in the gazette clauses, so each rule now links to its gazette page: https://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF (archived: https://web.archive.org/web/20211229144443/http://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF); gazette page number = PDF page number. Page map: definitions p. 1–2 (ข้อ ๔); ข้อ ๗ p. 4; ย.๑๐ (ข้อ ๑๗) p. 35–37; พ.๕ (ข้อ ๒๒) p. 48–50, FAR/OSR on p. 50; ข้อ ๓๖–๓๗ p. 72–73; bonus (ข้อ ๕๑–๕๗) p. 77–79. I did **not** re-read the per-type annex clauses. **Zone values re-checked in the clause text (14 Dec):** all nine FAR and OSR pairs in P1/P2 match the last paragraph of each zone clause in the gazette: ย.๕ ข้อ ๑๒ (4, 7.5), ย.๖ ข้อ ๑๓ (4.5, 6.5), ย.๗ ข้อ ๑๔ (5, 6), ย.๘ ข้อ ๑๕ (6, 5), ย.๙ ข้อ ๑๖ (7, 4.5), ย.๑๐ ข้อ ๑๗ (8, 4), พ.๓ ข้อ ๒๐ (7, 4.5), พ.๔ ข้อ ๒๑ (8, 4), พ.๕ ข้อ ๒๒ (10, 3). The gazette writes the OSR percentages in words. None of the clauses for these nine zones (gazette pages 20–50) mentions a setback, a maximum height or front/side open space, so P3 holds from the clause text, not only from the summary table.

### P1 / P2: FAR and OSR by zone

| Zone (2013) | FAR (ratio to 1) | OSR (% of total floor area) |
|---|---|---|
| ย.5 | 4 | 7.5 |
| ย.6 | 4.5 | 6.5 |
| ย.7 | 5 | 6 |
| ย.8 | 6 | 5 |
| ย.9 | 7 | 4.5 |
| **ย.10** | **8** | **4** |
| พ.3 | 7 | 4.5 |
| พ.4 | 8 | 4 |
| พ.5 | 10 | 3 |

Status: CONFIRMED (BMA table, and the same numbers on a second site, https://www.andersonlandspecialist.com/guide/far-osr).

- **P1 FAR.** `อัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดิน` = floor area of all floors of all buildings ÷ the land used as the building site. Max GFA = FAR × plot area. (Footnote ก of the table.)
- **P2 OSR.** `อัตราส่วนของที่ว่างต่อพื้นที่อาคารรวม` = roofless open space ÷ total floor area of all floors of all buildings on the plot. Min open space = OSR × GFA. **The denominator is floor area, not plot area.** (Footnote ข.)
- **P3 Setbacks and max height in the table.** The rows `ที่ว่างด้านหน้า/ด้านข้าง/ด้านหลังอาคาร` and `ความสูงสูงสุด` have values only for ย.1, ย.2 and the ก zones. They are blank for ย.5–ย.10 and พ.x. So **the plan sets no setback and no height cap for ย.10**; building-control rules decide. CONFIRMED (blank cells).
- **P3b What counts as floor area for FAR** (parking floors, balconies, basements, stair cores). UNVERIFIED. v1 counts every roofed floor, including parking, and takes the balcony rule from M33-1. Say so in the UI. What I found (R2): (a) the plan's FAR definition lists no exempt floors; (b) the only exemption in the whole plan is in art. 54: extra public parking provided for the FAR bonus `ได้รับการยกเว้นไม่ต้องนำมาพิจารณาอัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดินและอัตราส่วนของที่ว่างต่อพื้นที่อาคารรวม` (see P6); (c) the bylaw defines `พื้นที่อาคาร` (art. 5 (62)) as the floor area of all floors people can enter or use, inside the outer edge of beams or walls, `รวมถึงเฉลียงหรือระเบียงด้วย` (balconies included), so unusable shafts or voids are not floors; (d) BMA's permit calculation sheet has separate lines for roof deck, outside stairs and plant-room areas, with a column "used for FAR": https://gov.bangkok.go.th/Uploads/download/65ff8de9-1360-44bf-8a26-63c1342f3309/2026/09/5540aadba2ae4d81ac44175bf87e1416.pdf. Sources for (c): https://webportal.bangkok.go.th/public/user_files_editor/75/basic_info/Laws/03_Yota/Legis_Building_2544.pdf and https://www.bsa.or.th/ (bylaw copy). I found **no source that exempts parking, basements or cores from plan FAR**, and none that says they count.

### P4: Which uses are allowed in ย.10, and which road or transit condition applies

Blank = allowed with no condition. The conditions are:

| Cond. | Text | Meaning |
|---|---|---|
| 1 | Road with `เขตทาง` (right of way) ≥ 12 m, **or** within 500 m of a mass-transit station | |
| 2 | ROW ≥ 16 m, or within 500 m of a station | |
| 3 | ROW ≥ 30 m, or within 500 m of a station | |

Reading of the use lists in the gazette clauses ข้อ ๑๕ (ย.๘), ข้อ ๑๖ (ย.๙) and ข้อ ๑๗ (ย.๑๐), re-read in the Thai text on 14 Dec (gazette pages 30–37). CONFIRMED. The earlier version of this table came from the summary table and was too strict in the small bands (marked **changed**):

| Building type and size | ย.10 | ย.9 | ย.8 |
|---|---|---|---|
| Condo / multi-unit residential, any size | allowed | allowed | allowed |
| Hotel ≤ 50 rooms | allowed | allowed | **allowed (changed)** |
| Hotel 51–80 rooms | allowed | allowed | cond. 2 |
| Hotel > 80 rooms | cond. 1 | cond. 1 | cond. 2 |
| Commercial ≤ 5,000 m² (operating area) | **allowed (changed)** | **allowed (changed)** | **allowed (changed)** |
| Commercial 5,000–10,000 m² | cond. 1 | cond. 1 | cond. 2 |
| Commercial > 10,000 m² | cond. 2 | cond. 2 | cond. 3 |
| Office ≤ 10,000 m² | allowed | allowed | banded: ≤ 1,000 allowed; 1,000–2,000 cond. 1; 2,000–5,000 cond. 2; 5,000–10,000 cond. 3 |
| Office > 10,000 m² | cond. 1 | **cond. 2** | not allowed |
| Convention / exhibition centre | cond. 2 | cond. 2 | cond. 3 |

Sources: ข้อ ๑๗ (๘) (๙) (๑๐) (๑๓) on gazette pages 36–37; ข้อ ๑๖ (๘) (๙) (๑๐) (๑๓); ข้อ ๑๕ (๘) (๑๑) (๑๒) (๑๕). Many other uses in these clauses (markets, bus stations, universities, amusement parks, warehouses) are not modelled.

Open points (UNVERIFIED): which stations count (open or also planned), and whether "road" means the road the plot touches or any road within some distance. **How the 500 m is measured: answered, see "Station measure" under P5.** v1: the user sets "ROW of the road the plot faces" and a "within 500 m of a station" toggle.

Thai source for the legend: `1 = เงื่อนไขตั้งอยู่ริมถนนที่มีเขตทางไม่น้อยกว่า 12 ม./หรืออยู่ในระยะ 500 ม. จากสถานีรถไฟฟ้าขนส่งมวลชน` (same for 16 and 30).

### P5: The demo zone, พ.5 (2013 plan), gazette clause ข้อ ๒๒

**Why this zone.** The official BMA 1:15,000 sheets put the Asok core in the red block พ.๕-๓ (and พ.๕-๔ south of Sukhumvit), not in ย.10 (see `research/zone.geojson`, `research/corrections.md`). Zone map sheets: Watthana https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1039.pdf and Khlong Toei https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1033.pdf. Purpose clause (ข้อ ๗ (๔)(จ)): `ที่ดินประเภท พ. ๕ มีวัตถุประสงค์เพื่อให้ใช้ประโยชน์เป็นศูนย์พาณิชยกรรมหลัก … จำแนกเป็นบริเวณ พ. ๕ - ๑ ถึง พ. ๕ - ๗` (main commercial centre; blocks พ.5-1 to พ.5-7).

Source for P5 (Thai text of the gazette, read in full): the Royal Gazette file https://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF (vol. 130 part 41ก, 16 May 2013, pages 48–50; archived copy https://web.archive.org/web/20211229144443/http://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF). The clause lists what is **prohibited**, then the exceptions. Anything not listed is allowed.

| Use in พ.5 | Allowed? | Gazette text (ข้อ ๒๒) | Table code | Status |
|---|---|---|---|---|
| Condo / multi-unit residential (`อาคารอยู่อาศัยรวม`), any size | **Yes, no road or station condition** | Not in the prohibited list | blank | CONFIRMED (clause and table agree) |
| Hotel ≤ 80 rooms | Yes, no condition | Only hotels `เกิน ๘๐ ห้อง` are prohibited | blank | CONFIRMED |
| Hotel > 80 rooms | Only if ROW ≥ **12 m** or within 500 m of a station | `(๘) โรงแรม … เกิน ๘๐ ห้อง เว้นแต่ที่ตั้งอยู่ริมถนนสาธารณะที่มีขนาดเขตทางไม่น้อยกว่า ๑๒ เมตร หรือตั้งอยู่ภายในระยะ ๕๐๐ เมตร จากบริเวณโดยรอบสถานีรถไฟฟ้าขนส่งมวลชน` | 1 | CONFIRMED |
| Commercial (`พาณิชยกรรม`) ≤ 10,000 m² operating area | Yes, no condition | Only operating area `เกิน ๑๐,๐๐๐ ตารางเมตร` is prohibited | blank | CONFIRMED |
| Commercial > 10,000 m² | Only if ROW ≥ **16 m** or within 500 m of a station | `(๙) … เว้นแต่ … ไม่น้อยกว่า ๑๖ เมตร หรือ … ๕๐๐ เมตร …` | 2 | CONFIRMED |
| Office ≤ 10,000 m² operating area | Yes, no condition | Only `เกิน ๑๐,๐๐๐` is prohibited | blank | CONFIRMED |
| Office > 10,000 m² | Only if ROW ≥ **12 m** or within 500 m of a station | `(๑๐) สำนักงาน … เกิน ๑๐,๐๐๐ ตารางเมตร เว้นแต่ … ไม่น้อยกว่า ๑๒ เมตร หรือ … ๕๐๐ เมตร …` | 1 | CONFIRMED |
| Convention / exhibition centre | Only if ROW ≥ 16 m or within 500 m of a station | `(๑๓)` | 2 | CONFIRMED |

Rules in the same clause for พ.5 (the second paragraph of ข้อ ๒๒):

- **P1 (FAR ≤ 10 : 1)** `มีอัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดินไม่เกิน ๑๐ : ๑`. If a plot already used is later split, the FAR of all the split plots together must stay ≤ 10 : 1. CONFIRMED.
- **P2 (OSR ≥ 3% of total floor area)** `มีอัตราส่วนของที่ว่างต่อพื้นที่อาคารรวมไม่น้อยกว่าร้อยละสาม แต่อัตราส่วนของที่ว่างต้องไม่ต่ำกว่าเกณฑ์ขั้นต่ำของที่ว่างอันปราศจากสิ่งปกคลุมตามกฎหมายว่าด้วยการควบคุมอาคาร`. Meaning: 3% of total floor area, **but never below the open-space minimum of the building control law**. So the gazette itself says to take the larger one. This is the basis for the C1 decision. CONFIRMED. At FAR 10 the 3% rule gives 30% of land, which equals B52(1)'s 30% of land. They tie for residential.
- **P2b (permeable planted area)** `และให้มีพื้นที่น้ำซึมผ่านได้เพื่อปลูกต้นไม้ไม่น้อยกว่าร้อยละห้าสิบของพื้นที่ว่าง`: at least **50% of the open space** must be permeable ground for planting. This is not in any earlier list of mine. It applies to every zone in the table. CONFIRMED (gazette text). Reading "open space" as the open space that P2 requires (not all open space) is UNVERIFIED; v1 checks it against the larger of the required open space.
- **Station wording.** The exact words are `ตั้งอยู่ภายในระยะ ๕๐๐ เมตร จากบริเวณโดยรอบสถานีรถไฟฟ้าขนส่งมวลชน`, "within 500 m of the area surrounding the mass-transit station". How to measure it is in ข้อ ๓๗ (platform boundary, see "Station measure" below). UNVERIFIED which stations count. The demo plot's nearest edge is **57.8 m** from the BTS Asok platform boundary (OSM platform polygon, straight line, `research/site/stations.geojson`).
- **Station measure.** The gazette itself says how: **ข้อ ๓๗** `การใช้ประโยชน์ที่ดินที่ตั้งอยู่ภายในระยะ ๕๐๐ เมตร จากบริเวณโดยรอบสถานีรถไฟฟ้าขนส่งมวลชน ให้วัดระยะจากแนวเขตชานชาลาสถานีรถไฟฟ้าขนส่งมวลชน` = "land use within 500 m around the station: measure the distance **from the boundary line of the station platform**" (`แนวเขตชานชาลา`). Sources: gazette text https://lawplayer.com/th/article/pythainlp_65c00507d91ad439/p0-0038 (from the Council of State system), a second copy https://www.bsa.or.th/ (กฎกระทรวง ให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. ๒๕๕๖, ข้อ ๓๗) and BMA's own explainer https://3d-cpd.bangkok.go.th/bmaall/BangkokMasterPlan.pdf (chapter 1, section 5). **CONFIRMED.** (My first read of the gazette only covered the zone clauses and missed ข้อ ๓๗; see corrections.md.) The text says "measure from the platform boundary" and nothing about roads, so the natural reading is a straight line from the platform edge; "straight line" is my reading, not the words. Which plot point counts (any part of the plot, or the building) is not stated; v1: nearest point of the plot, with a user toggle. BMA runs a public checker for it: the "Check ผังเมือง กทม." app (https://cityplangis.bangkok.go.th/cpdPortal/index.php/news_220223-002/).
- **Which stations count.** The gazette does not define `สถานีรถไฟฟ้าขนส่งมวลชน`. Art. 54 names extra suburban stations separately for the bonus (Thailand Cultural Centre, On Nut, Lat Krabang, Hua Mak, Bang Bamru, Taling Chan, Udom Suk, Bearing). Whether planned stations count is not stated (the plan map's legend draws both existing and project lines). **For the Asok demo this does not matter:** BTS Asok and MRT Sukhumvit are both open. UNVERIFIED in general.
- **Size basis.** For commercial and office the bands use `พื้นที่ประกอบการ` (operating area), defined in ข้อ ๔ as `พื้นที่ที่ใช้ประกอบกิจการบนพื้นดิน เหนือพื้นดิน หรือใต้พื้นดิน และให้หมายความรวมถึงพื้นที่ที่มีการใช้ประโยชน์ต่อเนื่องของกิจการไม่ว่าจะอยู่ภายในอาคารหรือนอกอาคาร`. For condo it uses `พื้นที่อาคารรวม` (total floor area). Hotel uses room count. The tool's GFA stands in for operating area; UNVERIFIED how BMA treats parking inside an office building.
- **Definitions** (ข้อ ๔): FAR = `อัตราส่วนพื้นที่อาคารรวมทุกชั้นของอาคารทุกหลังต่อพื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร`; OSR = `อัตราส่วนของที่ว่างอันปราศจากสิ่งปกคลุมของพื้นที่ดินที่ใช้เป็นที่ตั้งอาคารต่อพื้นที่อาคารรวมทุกชั้นของอาคารทุกหลัง`. The gazette lists **no exempt floors** in these definitions (so P3b stays open: exemptions, if any, are in the building control law).
- The plan sets **no setback and no height cap for พ.5**: the table rows are blank for พ.x (P3).

### P7: The road condition behind codes 1, 2 and 3 (gazette ข้อ ๓๖). It is more than "ROW ≥ N".

The use table says "ROW ≥ 12 m" (code 1), "≥ 16 m" (code 2) and "≥ 30 m" (code 3). The gazette defines what that means in **ข้อ ๓๖** (applies to the exempted uses of ข้อ ๘–๓๓, which includes พ.5's ข้อ ๒๒). Source: https://lawplayer.com/th/article/pythainlp_65c00507d91ad439/p0-0037 (Council of State system text); same numbers in BMA's manual table https://3d-cpd.bangkok.go.th/bmaall/BangkokMasterPlan.pdf. CONFIRMED (two sources agree).

| Code | Public road ROW | Plot side on that road | Road continues until it joins other public roads: one end ≥ , other end ≥ | Plot no farther than |
|---|---|---|---|---|
| 1 | ≥ 12 m | **≥ 12 m wide** | ≥ 12 m and ≥ 8 m | **200 m** from the road's edge |
| 2 | ≥ 16 m | ≥ 16 m | ≥ 16 m and ≥ 12 m | 300 m |
| 3 | ≥ 30 m | ≥ 30 m | ≥ 30 m and ≥ 16 m | 500 m |

(Tier ROW ≥ 10 m also exists for lower-density zones: side 12 m, joining roads ≥ 10 m and ≥ 8 m, within 200 m.)

Thai (code 1): `ตั้งอยู่บนที่ดินแปลงใดแปลงหนึ่งซึ่งมีด้านใดด้านหนึ่งกว้างไม่น้อยกว่า ๑๒ เมตร ติดถนนสาธารณะซึ่งใช้เป็นทางเข้าออกที่มีขนาดเขตทางไม่น้อยกว่า ๑๒ เมตร ยาวต่อเนื่องกันโดยตลอดจนไปเชื่อมต่อกับถนนสาธารณะอื่น โดยด้านหนึ่งต้องมีขนาดเขตทางไม่น้อยกว่า ๑๒ เมตร และอีกด้านหนึ่งต้องมีขนาดเขตทางไม่น้อยกว่า ๘ เมตร และที่ดินแปลงนั้นตั้งอยู่ในระยะไม่เกิน ๒๐๐ เมตร จากริมเขตทางนั้น`

- **Reading.** (a) The plot must have a side at least N m wide that touches the road (the plot's frontage, not the building's). (b) That road must be at least N m ROW all along, until it meets other public roads; "one side/other side" = the two directions along the road, so it must reach a road of ≥ N m ROW one way and ≥ M m the other. (c) The whole plot lies within 200/300/500 m of the road's edge (a depth limit for deep plots). The "side" and "within X m" wording is mine; the text does not say "frontage" or "depth".
- **Alternative:** being within 500 m of a station (ข้อ ๓๗, see P5) satisfies the condition on its own; none of (a)–(c) is needed then.
- **Widened roads.** ข้อ ๓๖ last paragraph: roads A and B (12 m and 16 m) that are widenings of existing roads count at their **widened** ROW line, "for building lines and distances under building control law". The tool should use the widened line if the road is on the plan's list (not checked for Sukhumvit; its ROW is already 30 m).
- **What the tool needs:** the plot's frontage length on the road, the ROW of that road, the ROWs at both ends, and the plot depth from the road. v1 simplification (UNVERIFIED as a simplification): ask only for the ROW and frontage ≥ N. Condo and small hotel, shop and office uses in พ.5 need none of this; only hotel > 80 rooms, commercial > 10,000 m², office > 10,000 m² and convention halls do.
- **Demo plot (corrected R4).** Edge I (34.4 m, faces SW) lies beside Sukhumvit Road (OSM ways 156985385 at 15.0 m and 301188263 at 27.8 m, with service lane 758872758 in between): frontage 34.4 m, which passes the ≥ 12 m test and the ROW is about 31 m. The long edge K (87.6 m, faces W) lies beside **Soi Sukhumvit 17** (OSM way 156261416 at 16.0 m, service lane 758872761 in between): ROW not found, so a user input. Neither edge touches a public road in OSM, so which edge counts as the front depends on the land lines, which a footprint does not give. For P7, only edge I can use Sukhumvit; BTS Asok's platform boundary is **57.8 m** from the plot edge (OSM platform polygons, straight line, `research/site/stations.geojson`), well inside 500 m, so the station alternative (ข้อ ๓๗) applies if BTS counts as a mass-transit station (it does by any reading).

### P6: FAR bonus measures (2013 plan, ข้อ ๕๑–๕๗). Not modelled in v1.

**Correction to my earlier note:** I first wrote that FAR bonuses are not part of the 2013 plan. They are: the plan has seven bonus clauses. Sources: BMA-hosted gazette https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf and a clean copy https://www.bsa.or.th/ (กฎกระทรวง ให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. ๒๕๕๖). Status CONFIRMED (two copies agree).

| Clause | Bonus | Condition | Applies to |
|---|---|---|---|
| ข้อ ๕๒ | FAR up to **+20%** | Low-income or below-market housing, or housing for former residents, in the project; extra floor area ≤ 4 × that housing | residential |
| ข้อ ๕๓ | up to **+20%** | In ย.8–ย.10 and พ.2–พ.5, a **public building** (building-control definition) that provides public open space or park on the plot; extra floor area ≤ 5 × that open area; it must not be the open space the building law already requires | public buildings |
| ข้อ ๕๔ | up to **+20%** | Public building within 500 m of a mass-transit station (and the listed suburban stations) that adds public car parking; extra floor area ≤ 30 m² per added car. **That added parking is exempt from FAR and OSR**: `พื้นที่จอดรถยนต์ที่เพิ่มขึ้นให้ได้รับการยกเว้นไม่ต้องนำมาพิจารณาอัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดินและอัตราส่วนของที่ว่างต่อพื้นที่อาคารรวม` | public buildings |
| ข้อ ๕๕ | **+5%** for water retention of ≥ 1 m³ per 50 m² of land, more in proportion, up to **+20%** | A detention pond or tank on the plot | **any building** `ประเภทอาคารตามกฎหมายว่าด้วยการควบคุมอาคาร` |
| ข้อ ๕๖ | **+5 / +10 / +15 / +20%** for energy-conservation certification level 1 / 2 / 3 / 4 (Thai Green Building Institute or equivalent approved by the Town Planning Board) | Certified building | any building |
| ข้อ ๕๗ | **Total of all bonuses ≤ +20%** of FAR | | |

- Reading: `เพิ่มได้ไม่เกินร้อยละยี่สิบ` is a percentage of the FAR, so พ.5 could go from 10 to 12 with the full bonus. Not stated in the gazette: whether OSR is recomputed on the bonus floor area (the text exempts OSR only for the art. 54 parking). UNVERIFIED.
- Which of the demo uses count as a "public building" (art. 53–54) was not checked. Art. 55 and 56 do not need that.
- **v1:** show FAR 10 as the base cap, and say in the UI that up to +20% is possible with documented bonuses that the tool does not model. Do not apply them silently.

---

## 2. Bangkok building bylaw (BMA bylaw on building control B.E. 2544) and MR 55 (B.E. 2543)

Bangkok bylaw 2544 is issued under the Building Control Act 1979. MR 55 is the national regulation. In Bangkok both apply, so I list both.

Sources:
- Bylaw, BMA-hosted PDF: https://webportal.bangkok.go.th/public/user_files_editor/75/basic_info/Laws/03_Yota/Legis_Building_2544.pdf
- Bylaw, ASA copy: https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf
- Bylaw, article 50 on LawPlayer: https://lawplayer.com/th/article/pythainlp_913eb25903dfb0d1/p0-0051
- MR 55 updated through MR 68 (2020): https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf

### Height and road

| ID | Rule | Thai clause | Status |
|---|---|---|---|
| **B49** | Height at any point ≤ **2 ×** the horizontal distance from that point, measured perpendicular, to the **opposite boundary** of the **nearest public road**. If the building is within 100 m of a public road ≥ 80 m wide and has a ≥ 12 m access to it, height is taken from the widest road. | `ความสูงของอาคารไม่ว่าจากจุดหนึ่งจุดใด ต้องไม่เกิน ๒ เท่าของระยะราบ วัดจากจุดนั้นไปตั้งฉากกับแนวถนนด้านตรงข้ามของถนนสาธารณะที่อยู่ใกล้อาคารนั้นที่สุด` | CONFIRMED (bylaw copies from ASA, BSA, BMA, and MR 55 cl. 44 say the same) |
| M55-44 | Same 2:1 rule. Cl. 44 para 3 (added by MR 68, 2020): equipment structures on the roof do not count toward height. Height is measured from road level or ground level to the highest part. | `ความสูงของอาคารไม่ว่าจากจุดหนึ่งจุดใด ต้องไม่เกินสองเท่าของระยะราบ…` | CONFIRMED |
| M55-45/46 | One building between two parallel roads of different width (≤ 60 m apart, building ≤ 60 m wide along the wider road), or on a corner of two unequal roads: height uses the nearer horizontal distance to the opposite boundary of the **wider** road. On a corner, length along the narrower road ≤ 60 m. | `ข้อ ๔๕`, `ข้อ ๔๖` | CONFIRMED for MR 55. **UNVERIFIED** whether the bylaw has an equal clause. v1 takes the stricter reading: the minimum over all road edges. |
| **B50** | Setback from the road. Road < 6 m wide: building line ≥ 3 m from the **road centre line**. Buildings over 2 floors or 8 m, large buildings, commercial, factories, public buildings, warehouses: road < 10 m wide → ≥ **6 m from the centre line**; 10–20 m wide → ≥ **1/10 of the road width from the road boundary**; > 20 m wide → ≥ **2 m from the road boundary**. **Exempt (bylaw only):** residential buildings `สูงไม่เกิน ๓ ชั้นหรือไม่เกิน ๑๐ เมตร และพื้นที่ไม่เกิน ๑,๐๐๐ ตารางเมตร`. | `ข้อ ๕๐ … (๑) ถ้าถนนสาธารณะนั้นมีความกว้างน้อยกว่า ๑๐ เมตร ให้ร่นแนวอาคารห่างจากกึ่งกลางถนนสาธารณะอย่างน้อย ๖ เมตร (๒) … ตั้งแต่ ๑๐ เมตรขึ้นไป แต่ไม่เกิน ๒๐ เมตร … ๑ ใน ๑๐ ของความกว้างของถนนสาธารณะ (๓) … เกิน ๒๐ เมตรขึ้นไป … อย่างน้อย ๒ เมตร` | CONFIRMED (four copies) |
| M55-41 | The same setback numbers as B50 in the national regulation, **without the small-residential exemption**: MR 55 art. 41 lists the buildings the rule covers (over 2 floors or 8 m, shop-houses, commercial, factories, public buildings, signs, warehouses) and has no exception for residential. The exemption sits only in the Bangkok bylaw. | `ข้อ ๔๑` | CONFIRMED (MR 55 text read in ASA, BMA-hosted and ThaiLAW copies) |
| **B51** | Corner plot where the roads are 3–8 m wide and the corner angle is < 135°: fence or wall must be cut back at the corner by ≥ 4 m, with equal angles to both roads. No building part may enter the cut-off land. | `ข้อ ๕๑ ที่ดินที่อยู่มุมถนนสาธารณะที่กว้างตั้งแต่ ๓ เมตรขึ้นไปแต่ไม่เกิน ๘ เมตร และมีมุมหักน้อยกว่า ๑๓๕ องศา รั้วหรือกำแพงกั้นเขตต้องปาดมุมมีระยะไม่น้อยกว่า ๔ เมตร` | CONFIRMED |

**B50 exemption, Thai text (R3).** Bylaw art. 50, whole sentence: `อาคารที่สูงเกิน ๒ ชั้นหรือเกิน ๘ เมตร อาคารขนาดใหญ่ ห้องแถว ตึกแถว อาคารพาณิชย์ โรงงาน อาคารสาธารณะ คลังสินค้า ป้ายหรือสิ่งที่สร้างขึ้นสำหรับติดหรือตั้งป้าย ยกเว้นอาคารอยู่อาศัยสูงไม่เกิน ๓ ชั้นหรือไม่เกิน ๑๐ เมตร และพื้นที่ไม่เกิน ๑,๐๐๐ ตารางเมตร ที่ก่อสร้างหรือดัดแปลงใกล้ถนนสาธารณะ ต้องมีระยะร่นดังต่อไปนี้ (๑)…(๓)`. Source: https://lawplayer.com/th/article/pythainlp_913eb25903dfb0d1/p0-0051 (BMA bylaw, from the official gazette dataset); the same words appear in the other bylaw copies listed above. CONFIRMED.
- It exempts only from the three bands (๑)–(๓). The first rule (road narrower than 6 m: 3 m from the centre line) is a separate sentence and has no exemption.
- **Grammar.** The words are "≤ 3 floors **or** ≤ 10 m, **and** ≤ 1,000 m²", so the clause itself offers floors or height as alternatives, then adds the area test. `พื้นที่` is not said to be total floor area or footprint. The engine's strict reading (residential AND ≤ 3 floors AND ≤ 10 m AND ≤ 1,000 m²) is stricter than the words, which is the safe side; it makes no difference for any tower, which has more than 3 floors, is taller than 10 m and is over 1,000 m².
- **Only the bylaw has it.** MR 55 art. 41 has no such exemption (M55-41), so under "stricter wins" the exemption would not apply in Bangkok where MR 55 binds. UNVERIFIED which prevails; moot for towers.

Open points for B49, B50 (UNVERIFIED): "road width" is probably the right-of-way (`เขตทาง`), but art. 49 and 50 say `ความกว้างของถนนสาธารณะ`, while the bylaw defines `เขตทาง` separately in art. 5 (4) as "the total width of the way between the land lines on both sides, including carriageway, footpath, planting strip and drain" and uses `เขตทาง` elsewhere (the plan and MR 33 also say `เขตทาง`). So the drafters used a different term in art. 49–50, and I found no definition of "width of a public road". v1 treats the user's road-width input as ROW and labels it that way. Whether the 1/10 is measured from the plot line or from the legal road boundary when they differ is also not settled. Plan art. 36 says the widened line of "road A/B" projects counts as the ROW line for building lines.

### Boundary distances and open space

| ID | Rule | Thai clause | Status |
|---|---|---|---|
| **M55-50** | Walls or balconies with openings must be ≥ **2 m** from the plot boundary if the building is ≤ 9 m high, ≥ **3 m** if 9–23 m. A wall closer than that must be solid, ≥ 0.5 m from the boundary, and may sit on the boundary only if the building is ≤ 15 m and the neighbour consents in writing. Above 23 m, M33-4 (6 m) takes over. | `ข้อ ๕๐ … (๑) อาคารที่มีความสูงไม่เกิน ๙ เมตร … ไม่น้อยกว่า ๒ เมตร (๒) อาคารที่มีความสูงเกิน ๙ เมตร แต่ไม่ถึง ๒๓ เมตร … ไม่น้อยกว่า ๓ เมตร` | CONFIRMED (ASA text plus two other copies of the same numbers) |
| M55-48 | Several buildings on one owner's land, all < 23 m: windowed walls facing each other ≥ 6 m apart (9–23 m both), 5 m (≤ 9 m facing 9–23 m), 4 m (both ≤ 9 m). Solid wall against windowed wall: 2 to 3.5 m depending on heights. | `ข้อ ๔๘` (as replaced by MR 61, 2007) | CONFIRMED |
| M55-33 | Residential buildings: open space ≥ 30% of the **largest single floor** (non-residential 10%). The weakest of the three open-space rules, so it never binds. | `ข้อ ๓๓ (๑) … ไม่น้อยกว่า ๓๐ ใน ๑๐๐ ส่วนของพื้นที่ชั้นใดชั้นหนึ่งที่มากที่สุดของอาคาร` | CONFIRMED |
| **B52(1)/(2)** | Residential: open space ≥ **30% of the land area**; non-residential ≥ 10%; if both, 30%. | `ข้อ ๕๒ (๑) อาคารอยู่อาศัย ต้องมีที่ว่างไม่น้อยกว่า ๓๐ ใน ๑๐๐ ส่วนของพื้นที่ที่ดิน` | CONFIRMED (clean ASA copy of art. 52 read in full; the OCR copy and M33-6 say the same). |
| **B52(6)+B53** | Buildings over 2 floors or 8 m (except residential ≤ 3 floors not on a public road): front open space ≥ 6 m wide, **≥ 12 m if over 3 floors**, continuous length ≥ **1/6 of the building perimeter**, connected by an internal road ≥ 6 m wide to the public road (headroom 5 m if it goes under the building). **Alternative (B53):** if the building sits on a public road, the frontage must be longer than **1/8 of the perimeter** and the front line within 20 m of the road. | `ข้อ ๕๒ (๖) … ถ้าสูงเกิน ๓ ชั้น ให้มีที่ว่างกว้างไม่น้อยกว่า ๑๒ เมตร … ๑ ใน ๖ ของความยาวเส้นรอบรูปภายนอกอาคาร`; `ข้อ ๕๓ … ๑ ใน ๘ ส่วน … ไม่เกิน ๒๐ เมตร` | CONFIRMED (clean ASA copy of art. 52 and 53 read in full; DPT webboard, Real Plus summary and the OCR scrape agree). |
| B54 | Openings, doors, windows or balcony edges facing a private boundary: ≥ 2 m for up to 2 floors or 9 m high, ≥ 3 m for 3 floors or more, or over 9 m. Same numbers as M55-50. | `ข้อ 54 … ชั้น 2 ลงมาหรือสูงไม่เกิน 9 เมตร ต้องอยู่ห่างเขตที่ดินไม่น้อยกว่า 2 เมตร และสำหรับชั้น 3 ขึ้นไปหรือสูงเกิน 9 เมตร ต้องห่างไม่น้อยกว่า 3 เมตร` | CONFIRMED (clean ASA copy). The OCR scrape had misread 9 m as 8 m. The "or" between floors and metres is as written; v1 applies whichever is stricter. |
| B55 | Clear space round the building: ≥ 1 m if ≤ 15 m high, ≥ 2 m if over 15 m. May not be shared with another low building, but may be shared with a high-rise. | `ข้อ ๕๕` | CONFIRMED (clean ASA copy). Always smaller than M33-4 for high-rise. |

### Parking (bylaw art. 83–85; MR 7 B.E. 2517 as amended)

Sources: bylaw, BMA-hosted PDF https://webportal.bangkok.go.th/public/user_files_editor/75/basic_info/Laws/03_Yota/Legis_Building_2544.pdf (art. 83–85, OCR with doubled spacing but the numbers are legible); art. 83 in clean text at https://www.bsa.or.th/ (bylaw copy); the same ratios in a secondary summary https://win-architect.com/building-laws/. Older national rule: MR 7 B.E. 2517 as amended by MR 64 (2012), https://download.asa.or.th/03media/04law/cba/mr/mr17-07-upd64.pdf. In Bangkok both exist; the numbers for the central area match. Status CONFIRMED (two or more copies agree) unless stated.

| ID | Rule | Thai clause | Status |
|---|---|---|---|
| **PK1** | **Which buildings need parking** (art. 83): hotel (any size); condo or multi-unit residential **where each unit is ≥ 60 m²**; restaurant with ≥ 150 m² of tables; department store ≥ 300 m² of sales floor; **office with ≥ 300 m² of work rooms**; shop-house; commercial building with ≥ 300 m² of commercial use; **large building** (art. 83 (16)); hotel lobby, restaurant or large-building hall (17). The area for (4)–(18) counts all rooms of the same use **excluding toilets, lifts, vaults, document stores nobody uses**. | `(๓) อาคารอยู่อาศัยรวมหรืออาคารชุด ที่มีพื้นที่ห้องชุดแต่ละห้องชุดตั้งแต่ ๖๐ ตารางเมตรขึ้นไป` … `(๖) สำนักงานที่มีพื้นที่ห้องทำงานรวมตั้งแต่ ๓๐๐ ตารางเมตรขึ้นไป` | CONFIRMED |
| **PK2** | **Number of cars** (art. 84): **condo 1 car per unit** (units ≥ 60 m²). **Hotel** ≤ 100 rooms: **10 cars for the first 30 rooms, then 1 car per 5 rooms** over 30; **> 100 rooms**: the same for the first 100 (= 24 cars), then **1 per 10 rooms** over 100. **Hotel hall 1 per 10 m²**, restaurant 10 for the first 150 m² then 1 per 20 m². **Department store 1 per 20 m²**, **office 1 per 60 m²** of building area, **commercial building 1 per 60 m²**. | `(๓) … ให้มีที่จอดรถ ๑ คันต่อ ๑ ห้องชุด` · `(๒) โรงแรมที่มีห้องพักไม่เกิน ๑๐๐ ห้อง ให้มีที่จอดรถไม่น้อยกว่า ๑๐ คัน สำหรับห้องพัก ๓๐ ห้องแรก ส่วนที่เกิน ๓๐ ห้องให้มีที่จอดรถ ๑ คันต่อจำนวนห้องพัก ๕ ห้อง` · `(๖) สำนักงาน ให้มีที่จอดรถ ๑ คันต่อพื้นที่อาคาร ๖๐ ตารางเมตร` | CONFIRMED |
| **PK3** | **Large building and the "greater of" rule** (art. 84 (16), art. 85): a **large building** (`อาคารขนาดใหญ่`) must have **1 car per 120 m² of building area, or the sum by each use, whichever is greater**. Definition, bylaw art. 5 (101): total floor area of all floors in one building **over 2,000 m²**, or height ≥ 15 m and over 1,000 m²: `อาคารที่มีพื้นที่รวมกันทุกชั้นในหลังเดียวกันเกิน ๒,๐๐๐ ตารางเมตร หรืออาคารที่มีความสูงตั้งแต่ ๑๕ เมตรขึ้นไป และมีพื้นที่อาคารรวมกันทุกชั้นในหลังเดียวกันเกิน ๑,๐๐๐ ตารางเมตร` (same wording in MR 55 art. 1; BMA bylaw copy https://webportal.bangkok.go.th/public/user_files_editor/97/ITA/2568/O1/Law/03/1%E0%B8%82%E0%B9%89%E0%B8%AD%E0%B8%9A%E0%B8%B1%E0%B8%8D%E0%B8%8D%E0%B8%B1%E0%B8%95%E0%B8%B4%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3%20%E0%B9%80%E0%B8%A3%E0%B8%B7%E0%B9%88%E0%B8%AD%E0%B8%87%20%E0%B8%84%E0%B8%A7%E0%B8%9A%E0%B8%84%E0%B8%B8%E0%B8%A1%E0%B8%AD%E0%B8%B2%E0%B8%84%E0%B8%B2%E0%B8%A3%20%E0%B8%9E.%E0%B8%A8.%202544.pdf, MR 55 https://webportal.bangkok.go.th/public/user_files_editor/426/mr43-55-upd68.pdf). Every tower in this tool is a large building. "Extra-large" (`อาคารขนาดใหญ่พิเศษ`, art. 5 (102)) is total floor area of all floors in one building **≥ 10,000 m²**. Art. 85: compute by combined use or by building type and use the **larger** total; **a fraction counts as one car for each type**. So a high-rise condo of small units (< 60 m²) is not caught by PK1 but is caught here: 1 car per 120 m². | `(๑๖) อาคารขนาดใหญ่ ให้มีที่จอดรถ ๑ คันต่อพื้นที่อาคาร ๑๒๐ ตารางเมตร หรือให้มีที่จอดรถตามจำนวนที่กำหนดของแต่ละประเภทของอาคารที่ใช้เป็นที่ประกอบกิจการในอาคารขนาดใหญ่นั้นรวมกัน ทั้งนี้ให้ถือที่จอดรถจำนวนที่มากกว่าเป็นเกณฑ์บังคับ` | CONFIRMED (text); UNVERIFIED which floors count in the `พื้นที่อาคาร` base (BMA's permit sheet has a separate "area used to compute parking" column) |

- **Example (illustrative numbers):** a condo tower of 30,000 m² total floor area with 400 units of 35 m²: PK1 does not apply (units < 60 m²); PK3 gives 30,000 ÷ 120 = **250 cars**. The same 30,000 m² as 400 units of 60 m² or more gives 400 cars under PK2, which is greater, so 400.
- Parking is **not** capped by the plan; where the cars go (basement, podium) is the design's choice. Parking floors above ground probably count in FAR (P3b).
- Parking standards for stalls, ramps and aisles (art. 92–107 etc.) were not read.

---

## 3. MR 33 (B.E. 2535 / 1992, amended by MR 42, MR 50 and MR 69), high-rise and extra-large buildings

**Thai text now read (R3).** Clean Thai text of MR 33 as amended through **MR 69 (B.E. 2564, 2021)**: https://www.bsa.or.th/ (page "กฎกระทรวง ฉบับที่ 33 พศ 2535", every article marked with the amending regulation), a second copy of the same text at http://www.apsthailand.com/ , an older text of art. 3 at the Senate site, and the ASA file `mr35-33-upd69.pdf` (https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf, found, not opened). Earlier I had only the JICA English translation (https://www.iibh.org/kijun/pdf/Thai_02_MRs.pdf, 2007–08). The Thai text and the translation agree on every number below, so these rows are now CONFIRMED. **Amendments after 2008 exist:** MR 69 (2021) changed the fire and lift articles (see M33-8). A condo on พ.5 or ย.10 will be high-rise, so everything below applies to the main designs.

| ID | Rule (Thai text read) | Thai clause | Status |
|---|---|---|---|
| **M33-1** | **High-rise** (`อาคารสูง`) = people can enter it to live or use it, height ≥ **23.00 m**, measured from the ground at construction to the roof deck (to the wall top of the highest floor for gable or hip roofs). **Extra-large** (`อาคารขนาดใหญ่พิเศษ`) = total floor area of all floors **or of any one floor** in one building ≥ **10,000 m²**. (The Bangkok bylaw's own definition, art. 5 (102), says only the total; MR 33 adds "any one floor".) `พื้นที่อาคาร` includes balconies and verandas and **excludes the roof deck floor and outside stairs on the roof**. `พื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร` = the plot(s) submitted for the permit, one or several deeds, if contiguous. `ที่ว่าง` includes structures ≤ 1.20 m high with no cover above, and outdoor parking. | `ข้อ ๑` | CONFIRMED |
| **M33-2** | Plot access. Total floor area **≤ 30,000 m²**: a side of the plot **≥ 12.00 m long** must touch a public road with **`เขตทาง` (ROW) ≥ 10.00 m**, continuous until it joins another public road with ROW ≥ 10 m. **> 30,000 m²: ROW ≥ 18.00 m** (on the joining road too). The plot side on the road must be **≥ 12 m wide continuously up to the building**, and that land must be kept **vacant** so fire engines can pass. The access strip may be another owner's land (Ashton Asoke: the 13 m strip was MRTA land; a court revoked that permit at first instance in 2021, final outcome not traced; https://www.khaosod.co.th/newspaper/newspaper-inside-pages/news_6545197). | `ข้อ ๒` (as replaced by MR 50) `ที่ดินที่ใช้เป็นที่ตั้งของอาคารสูงหรืออาคารขนาดใหญ่พิเศษที่มีพื้นที่อาคารรวมกันทุกชั้นไม่เกิน ๓๐,๐๐๐ ตารางเมตร ต้องมีด้านหนึ่งด้านใดของที่ดินนั้นยาวไม่น้อยกว่า ๑๒.๐๐ เมตร ติดถนนสาธารณะที่มีเขตทางกว้างไม่น้อยกว่า ๑๐.๐๐ เมตร` | CONFIRMED |
| **M33-3** | A road with a **carriageway (`ผิวการจราจร`) ≥ 6.00 m wide**, without any cover, must run **all round** the building so fire engines can enter and leave. It may lie inside a no-build strip set by local law. Where a local law sets a road-widening line, count the 6 m from that line. | `ข้อ ๓` (as replaced by MR 50) | CONFIRMED |
| **M33-4** | The outermost part of the building, **above or below ground**, must be ≥ **6.00 m** from the land of other people **or the public road**. **Foundations are excluded.** | `ข้อ ๔` (MR 50) `ต้องห่างจากเขตที่ดินของผู้อื่นหรือถนนสาธารณะไม่น้อยกว่า ๖.๐๐ เมตร ทั้งนี้ ไม่รวมถึงส่วนที่เป็นฐานรากของอาคาร` | CONFIRMED |
| **M33-5** | FAR of **all buildings on the plot together** ≤ **10 : 1**; if there are other buildings or new ones on the same plot, they count too. | `ข้อ ๕` (MR 50) `ไม่เกิน ๑๐ ต่อ ๑` | CONFIRMED |
| **M33-6** | Open space ≥ **30%** of the plot for residential; ≥ **10%** for commercial, factory, public and other non-residential; **30%** if there is any residential use. | `ข้อ ๖` (MR 50) | CONFIRMED |
| **M33-7** | **No residential use below ground.** A building with floors below ground also needs ventilation and sewage systems separate from those above. A basement from the 3rd level down, or 7 m or more below the road, also needs a lift system and a pressurised fire stair (art. 8). | `ข้อ ๗` `พื้นของอาคารที่ต่ำกว่าระดับพื้นดินตามวรรคหนึ่ง ห้ามใช้เป็นที่อยู่อาศัย` | CONFIRMED |
| M33-8 | **(new, MR 69 of 2021)** Fire-service space: at least 1 fire-engine space (3.00 m × 10.00 m, open, not under a link bridge, near the hydrant) and 1 ambulance space (2.40 m × 7.00 m, 2.85 m headroom), within 60 m walk of the fire lift or fire stair exit. Roof deck: a clear 10 m × 10 m area for aerial escape (art. 29). Not modelled in v1. | `ข้อ ๒๙/๑`, `ข้อ ๒๙` | CONFIRMED (text); not modelled |

Source for every row: https://www.bsa.or.th/ (กฎกระทรวง ฉบับที่ 33 พ.ศ. 2535, text amended through MR 42, 50 and 69). Only the BSA copy was read clean in full; the numbers match the English translation and the Senate and ASA snippets.

---

## 4. Rules that depend on the road the plot faces

| Road property | Rules |
|---|---|
| Road width / ROW | B50 (setback, 3 bands: < 10 m, 10–20 m, > 20 m), B49 and M55-44 (height slope), M33-2 (≥ 10 m, or ≥ 18 m if GFA > 30,000 m²), P4 conditions 1/2/3 (12 / 16 / 30 m) |
| Frontage length | M33-2 (a side ≥ 12 m long on the road), B52(6)/B53 (frontage 1/6 or 1/8 of building perimeter) |
| Corner plot | B51 (3–8 m roads), M55-45/46 (two roads; height and length limits) |
| Which edge is the road | Edges on the road get B50 and the 2:1 plane. Every other edge gets M55-50 / M33-4. |
| Distance to a station | P4, P5 (500 m alternative to the road-width conditions), measured from the platform boundary (P5 "Station measure") |
| ROW of Sukhumvit Road at Asok | **31.00 m** in two BMA tables (road segment from the Chong Nonsi railway to Soi 52; carriageway 22.10 m, 6 lanes, 4.40 m footpath each side): the Planning Department road report 2023 (https://webportal.bangkok.go.th/public/user_files_editor/354/%E0%B8%B7study/67/3.%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%81%E0%B8%B2%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%9E%E0%B8%96%E0%B8%99%E0%B8%99%E0%B9%83%E0%B8%99%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3%20.pdf) and the Khlong Toei district plan 2565 (https://webportal.bangkok.go.th/public/user_files_editor/45/Other/plan2565.pdf, row 10: 7,200 m, 31.00 m). Same road further east (Soi 52 to Soi 101/1): 30.00 m. Press: 30.00 m, BMA Public Works director in Khaosod (4 Aug 2021) https://www.khaosod.co.th/newspaper/newspaper-inside-pages/news_6545197. These are road-segment records, not a survey of this frontage; I did not see a separate Watthana-side row. **Default 31 m, editable** (was 30 m; the 1 m changes the 2:1 slope allowance by 2 m). |

## 5. Rules that depend on building type or size class

| Property | Rules |
|---|---|
| Residential vs other | M33-6 and B52 (30% vs 10% open land), M55-33, P4 (allowed or not, and size bands) |
| Height class (< 9 m, 9–23 m, ≥ 23 m) | M55-50 (2 m / 3 m), M55-48 (inter-building spacing), M33 regime starts at 23 m |
| Floor area (≤ 10,000 m², > 10,000 m², > 30,000 m²) | P4 size bands, M33-1 extra-large, M33-2 road width |
| Floors (≤ 2, 3, > 3) | B50 exemption (≤ 3 floors or ≤ 10 m and ≤ 1,000 m²), B52(6) front space 6 m vs 12 m |
| Hotel rooms (≤ 50, ≤ 80, > 80) | P4 |

---

## 6. Conflicts and how v1 resolves them

| # | Conflict | v1 decision |
|---|---|---|
| C1 | Three open-space denominators: plan OSR (% of total floor area), B52/M33-6 (30% of land area), M55-33 (30% of largest floor). | Compute and show **all three**. Required open space = the largest of them. For ย.10 at full FAR 8, OSR 4% × 8 = 32% of land, just above 30%. For **พ.5 at full FAR 10, OSR 3% × 10 = 30% of land**, exactly equal to B52(1). The gazette itself (P2) says to take the larger of the plan OSR and the building-control minimum. P2b adds: ≥ 50% of the open space must be permeable planting. |
| C2 | Side distance: M55-50 and B54 both use 2 m up to 9 m and 3 m above (B54 also breaks at 3 floors). No numeric conflict once the clean copy was read. | Stricter of the two. Above 23 m, M33-4 = 6 m governs. |
| C3 | Road side for high-rise: B50 gives 2 m (road > 20 m) or 1/10 of width, M33-4 gives 6 m. | **6 m** for anything ≥ 23 m or ≥ 10,000 m². |
| C4 | FAR: zone cap vs M33-5 (10:1). | Zone cap, since ย.10 = 8 < 10. For พ.5 both are 10. |
| C5 | M55-45/46 vs bylaw (single road only). | Minimum over all road edges (stricter). Marked UNVERIFIED. |

## 7. Left out of v1 (state this in the UI, do not hide it)

- **FAR bonus measures.** The 2013 plan has them (art. 51–57, **P6**), total up to +20%. Not modelled in v1; the UI must say so. TOD measures are in the draft plan only.
- **Parking** is now read (PK1–PK3). Stall, aisle and ramp standards (art. 92–107) are not.
- **Environmental impact assessment** thresholds for condos, **fire code details**, **airport height limits**, **heritage areas**, **ground-level flood or drainage rules**.
- **Hotel / commercial / office floor-area splits** beyond the P4 eligibility check.
- Which areas count toward FAR (P3b).
- Thai text of MR 33 (bylaw articles 47–56 have now been read in a clean copy).
