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

Source for every row in this section: the BMA summary table of the Ministerial Regulation (`สรุปข้อกำหนดการใช้ประโยชน์ที่ดิน`), https://www.feasyonline.com/assets/documents/landuse/1001.pdf (copy of BMA's table, which says the gazette governs if they differ), and the gazette itself at the BMA link above. I read the table. I did **not** re-read the per-type annex clauses.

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
- **P3b What counts as floor area for FAR** (parking floors, balconies, basements, stair cores). UNVERIFIED. v1 counts every roofed floor, including parking, and takes the balcony rule from M33-1. Say so in the UI.

### P4: Which uses are allowed in ย.10, and which road or transit condition applies

Blank = allowed with no condition. The conditions are:

| Cond. | Text | Meaning |
|---|---|---|
| 1 | Road with `เขตทาง` (right of way) ≥ 12 m, **or** within 500 m of a mass-transit station | |
| 2 | ROW ≥ 16 m, or within 500 m of a station | |
| 3 | ROW ≥ 30 m, or within 500 m of a station | |

Reading of the ย.10 column (CONFIRMED against the table, UNVERIFIED against the annex text):

| Building type and size | ย.10 | ย.9 | ย.8 |
|---|---|---|---|
| Condo / multi-unit residential (อาคารอยู่อาศัยรวม), any size up to and over 10,000 m² | allowed, no condition | allowed | allowed |
| Hotel ≤ 80 rooms | allowed | allowed | cond. 2 |
| Hotel > 80 rooms | **cond. 1** | cond. 1 | cond. 2 |
| Commercial ≤ 10,000 m² | **cond. 1** | cond. 1 | cond. 2 |
| Commercial > 10,000 m² | **cond. 2** | cond. 2 | cond. 3 |
| Office > 10,000 m² | **cond. 1** | cond. 2 | not allowed |

Open points (UNVERIFIED): how the 500 m is measured (radius from the station, or along the road), which stations count (open or also planned), and whether "road" means the road the plot touches or any road within some distance. v1: the user sets "ROW of the road the plot faces" and a "within 500 m of a station" toggle.

Thai source for the legend: `1 = เงื่อนไขตั้งอยู่ริมถนนที่มีเขตทางไม่น้อยกว่า 12 ม./หรืออยู่ในระยะ 500 ม. จากสถานีรถไฟฟ้าขนส่งมวลชน` (same for 16 and 30).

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
| **B50** | Setback from the road. Road < 6 m wide: building line ≥ 3 m from the **road centre line**. Buildings over 2 floors or 8 m, large buildings, commercial, factories, public buildings, warehouses: road < 10 m wide → ≥ **6 m from the centre line**; 10–20 m wide → ≥ **1/10 of the road width from the road boundary**; > 20 m wide → ≥ **2 m from the road boundary**. **Exempt:** residential buildings ≤ 3 floors or ≤ 10 m **and** ≤ 1,000 m². | `ข้อ ๕๐ … (๑) ถ้าถนนสาธารณะนั้นมีความกว้างน้อยกว่า ๑๐ เมตร ให้ร่นแนวอาคารห่างจากกึ่งกลางถนนสาธารณะอย่างน้อย ๖ เมตร (๒) … ตั้งแต่ ๑๐ เมตรขึ้นไป แต่ไม่เกิน ๒๐ เมตร … ๑ ใน ๑๐ ของความกว้างของถนนสาธารณะ (๓) … เกิน ๒๐ เมตรขึ้นไป … อย่างน้อย ๒ เมตร` | CONFIRMED (four copies) |
| M55-41 | The same numbers as B50 in the national regulation. | `ข้อ ๔๑` | CONFIRMED |
| **B51** | Corner plot where the roads are 3–8 m wide and the corner angle is < 135°: fence or wall must be cut back at the corner by ≥ 4 m, with equal angles to both roads. No building part may enter the cut-off land. | `ข้อ ๕๑ ที่ดินที่อยู่มุมถนนสาธารณะที่กว้างตั้งแต่ ๓ เมตรขึ้นไปแต่ไม่เกิน ๘ เมตร และมีมุมหักน้อยกว่า ๑๓๕ องศา รั้วหรือกำแพงกั้นเขตต้องปาดมุมมีระยะไม่น้อยกว่า ๔ เมตร` | CONFIRMED |

Open points for B49, B50 (UNVERIFIED): "road width" is probably the right-of-way (`เขตทาง`), but the clause says `ความกว้างของถนนสาธารณะ`. v1 treats the user's road-width input as ROW and labels it that way. Whether the 1/10 is measured from the plot line or from the legal road boundary when they differ is also not settled.

### Boundary distances and open space

| ID | Rule | Thai clause | Status |
|---|---|---|---|
| **M55-50** | Walls or balconies with openings must be ≥ **2 m** from the plot boundary if the building is ≤ 9 m high, ≥ **3 m** if 9–23 m. A wall closer than that must be solid, ≥ 0.5 m from the boundary, and may sit on the boundary only if the building is ≤ 15 m and the neighbour consents in writing. Above 23 m, M33-4 (6 m) takes over. | `ข้อ ๕๐ … (๑) อาคารที่มีความสูงไม่เกิน ๙ เมตร … ไม่น้อยกว่า ๒ เมตร (๒) อาคารที่มีความสูงเกิน ๙ เมตร แต่ไม่ถึง ๒๓ เมตร … ไม่น้อยกว่า ๓ เมตร` | CONFIRMED (ASA text plus two other copies of the same numbers) |
| M55-48 | Several buildings on one owner's land, all < 23 m: windowed walls facing each other ≥ 6 m apart (9–23 m both), 5 m (≤ 9 m facing 9–23 m), 4 m (both ≤ 9 m). Solid wall against windowed wall: 2 to 3.5 m depending on heights. | `ข้อ ๔๘` (as replaced by MR 61, 2007) | CONFIRMED |
| M55-33 | Residential buildings: open space ≥ 30% of the **largest single floor** (non-residential 10%). The weakest of the three open-space rules, so it never binds. | `ข้อ ๓๓ (๑) … ไม่น้อยกว่า ๓๐ ใน ๑๐๐ ส่วนของพื้นที่ชั้นใดชั้นหนึ่งที่มากที่สุดของอาคาร` | CONFIRMED |
| **B52(1)/(2)** | Residential: open space ≥ **30% of the land area**; non-residential ≥ 10%; if both, 30%. | `ข้อ ๕๒ (๑) อาคารอยู่อาศัย ต้องมีที่ว่างไม่น้อยกว่า ๓๐ ใน ๑๐๐ ส่วนของพื้นที่ที่ดิน` | CONFIRMED (clean ASA copy of art. 52 read in full; the OCR copy and M33-6 say the same). |
| **B52(6) + B53** | Buildings over 2 floors or 8 m (except residential ≤ 3 floors not on a public road): front open space ≥ 6 m wide, **≥ 12 m if over 3 floors**, continuous length ≥ **1/6 of the building perimeter**, connected by an internal road ≥ 6 m wide to the public road (headroom 5 m if it goes under the building). **Alternative (B53):** if the building sits on a public road, the frontage must be longer than **1/8 of the perimeter** and the front line within 20 m of the road. | `ข้อ ๕๒ (๖) … ถ้าสูงเกิน ๓ ชั้น ให้มีที่ว่างกว้างไม่น้อยกว่า ๑๒ เมตร … ๑ ใน ๖ ของความยาวเส้นรอบรูปภายนอกอาคาร`; `ข้อ ๕๓ … ๑ ใน ๘ ส่วน … ไม่เกิน ๒๐ เมตร` | CONFIRMED (clean ASA copy of art. 52 and 53 read in full; DPT webboard, Real Plus summary and the OCR scrape agree). |
| B54 | Openings, doors, windows or balcony edges facing a private boundary: ≥ 2 m for up to 2 floors or 9 m high, ≥ 3 m for 3 floors or more, or over 9 m. Same numbers as M55-50. | `ข้อ 54 … ชั้น 2 ลงมาหรือสูงไม่เกิน 9 เมตร ต้องอยู่ห่างเขตที่ดินไม่น้อยกว่า 2 เมตร และสำหรับชั้น 3 ขึ้นไปหรือสูงเกิน 9 เมตร ต้องห่างไม่น้อยกว่า 3 เมตร` | CONFIRMED (clean ASA copy). The OCR scrape had misread 9 m as 8 m. The "or" between floors and metres is as written; v1 applies whichever is stricter. |
| B55 | Clear space round the building: ≥ 1 m if ≤ 15 m high, ≥ 2 m if over 15 m. May not be shared with another low building, but may be shared with a high-rise. | `ข้อ ๕๕` | CONFIRMED (clean ASA copy). Always smaller than M33-4 for high-rise. |

---

## 3. MR 33 (B.E. 2535 / 1992, amended by MR 42 and MR 50), high-rise and extra-large buildings

Source: English translation by the JICA expert, https://www.iibh.org/kijun/pdf/Thai_02_MRs.pdf (page 44 onward of the text; the document is dated 2007–2008). Translation only; **the Thai text of MR 33 was not read**, and later amendments after 2008 are UNVERIFIED. A condo on ย.10 will be high-rise, so everything below applies to the main designs.

| ID | Rule | Status |
|---|---|---|
| **M33-1** | **High-rise** = people can enter it to live or use it, height ≥ **23 m** (measured from ground level to the roof deck). **Extra-large** = total floor area of all floors, or of any one floor, ≥ **10,000 m²**. Floor area includes verandas and balconies; it excludes the sundeck and outside stairs on the roof. "Vacant land" = no roof or construction; a structure ≤ 1.20 m high counts as vacant; an outdoor car park counts as vacant. | UNVERIFIED (translation only) |
| **M33-2** | Plot access. Total floor area ≤ 30,000 m²: a side of the plot **≥ 12 m long** must touch a public road with **≥ 10 m** of `passage area` along its whole length until it joins another such road. Over 30,000 m²: the road must be **≥ 18 m**. That 12 m strip must be kept vacant up to the building, for fire engines. | UNVERIFIED (translation only). I believe "passage area" is `เขตทาง` (ROW); not read in Thai. |
| **M33-3** | A road ≥ **6 m** wide, without cover, must run **all round** the building for fire engines. | UNVERIFIED (translation only) |
| **M33-4** | Every outermost part of the building, above or below ground (not foundations) must be ≥ **6 m** from the boundary of other people's land **and from the public road**. | UNVERIFIED (translation only) |
| **M33-5** | FAR of the whole plot (all buildings on it together) ≤ **10 : 1**. | UNVERIFIED (translation only) |
| **M33-6** | Vacant land ≥ **30% of the plot area** for a residential building; ≥ 10% for non-residential; 30% if mixed. | UNVERIFIED (translation only). Agrees with B52(1). |
| M33-7 | Space below ground may not be used for residential purposes. | UNVERIFIED (translation only) |

---

## 4. Rules that depend on the road the plot faces

| Road property | Rules |
|---|---|
| Road width / ROW | B50 (setback, 3 bands: < 10 m, 10–20 m, > 20 m), B49 and M55-44 (height slope), M33-2 (≥ 10 m, or ≥ 18 m if GFA > 30,000 m²), P4 conditions 1/2/3 (12 / 16 / 30 m) |
| Frontage length | M33-2 (a side ≥ 12 m long on the road), B52(6)/B53 (frontage 1/6 or 1/8 of building perimeter) |
| Corner plot | B51 (3–8 m roads), M55-45/46 (two roads; height and length limits) |
| Which edge is the road | Edges on the road get B50 and the 2:1 plane. Every other edge gets M55-50 / M33-4. |
| Distance to a station | P4 (500 m alternative to the road-width conditions) |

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
| C1 | Three open-space denominators: plan OSR (% of total floor area), B52/M33-6 (30% of land area), M55-33 (30% of largest floor). | Compute and show **all three**. Required open space = the largest of them. For ย.10 at full FAR 8, OSR 4% × 8 = 32% of land, just above 30%. |
| C2 | Side distance: M55-50 and B54 both use 2 m up to 9 m and 3 m above (B54 also breaks at 3 floors). No numeric conflict once the clean copy was read. | Stricter of the two. Above 23 m, M33-4 = 6 m governs. |
| C3 | Road side for high-rise: B50 gives 2 m (road > 20 m) or 1/10 of width, M33-4 gives 6 m. | **6 m** for anything ≥ 23 m or ≥ 10,000 m². |
| C4 | FAR: zone cap vs M33-5 (10:1). | Zone cap, since ย.10 = 8 < 10. For พ.5 both are 10. |
| C5 | M55-45/46 vs bylaw (single road only). | Minimum over all road edges (stricter). Marked UNVERIFIED. |

## 7. Left out of v1 (state this in the UI, do not hide it)

- **FAR bonus and TOD measures.** Not part of the 2013 plan table; the draft plan adds them. Out of scope.
- **Parking.** Bangkok bylaw parking ratios not read. The 1974 national regulation (MR 7) says 1 car per condo unit, but that text pre-dates the bylaw. UNVERIFIED, left out.
- **Environmental impact assessment** thresholds for condos, **fire code details**, **airport height limits**, **heritage areas**, **ground-level flood or drainage rules**.
- **Hotel / commercial / office floor-area splits** beyond the P4 eligibility check.
- Which areas count toward FAR (P3b).
- Thai text of MR 33 (bylaw articles 47–56 have now been read in a clean copy).
