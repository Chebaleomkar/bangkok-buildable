# Known legal gaps

Every rule or requirement the tool does not model, or only approximates. One line each: what the tool does, what that means for a client, and the source. "Rule" IDs refer to `RULES.md`, where each source is quoted. **Effect** says which way the tool errs: **may overstate** what is allowed (dangerous), **stricter** than the law (may turn away a legal design), or **neutral** (a check the client must do elsewhere).

Read the first section first. Those are the gaps that could mislead a client into thinking a design is allowed.

## A. The tool may overstate what is allowed

| # | Gap | What the tool does | Effect for a client | Source |
|---|---|---|---|---|
| A1 | Fire road all round a high-rise (M33-3) | Checks only that separate buildings are 6 m apart; shows "not checked" for the paved road itself. | A tower can pass with no road of 6 m carriageway round it. The permit needs one. | MR 33 ข้อ ๓ |
| A2 | Basement (M33-4, M33-7) | Assumes the car park is in a basement and counts only its area and cost. It does not place it. | The law holds the building 6 m from neighbours and the road **below ground as well** (foundations excepted), so the basement may not fit the plot's full footprint. No residential below ground. | MR 33 ข้อ ๔, ข้อ ๗ |
| A3 | Access road for tall or extra-large buildings (M33-2) | Checks right of way and a 12 m frontage. | Not checked: the road must run on to join another public road of the same width, and a 12 m strip must stay vacant up to the building. Access across another owner's land has already caused a court case (Ashton Asoke). | MR 33 ข้อ ๒; https://www.khaosod.co.th/newspaper/newspaper-inside-pages/news_6545197 |
| A4 | Road condition for hotels over 80 rooms, offices and shops over 10,000 m², convention halls (P7) | Checks right of way and a frontage of the same length; the station option bypasses it. | Not checked: the road's connecting roads (e.g. 16 m with 12 m at the ends) and the plot's distance from the road (200, 300 or 500 m). | Plan gazette ข้อ ๓๖ |
| A5 | Which stations count for the 500 m option | Prefills from open BTS stations' platform shapes. | The law does not define "mass-transit station". The Airport Rail Link, planned lines and conventional rail are not settled. MRT platforms are underground and approximated by a hull of station nodes and entrances. | Plan gazette ข้อ ๒๒, ข้อ ๓๗; RULES P5; `research/site/stations.geojson` |
| A6 | Fire and life-safety details | M33-8 shows a reminder only. | Not modelled: fire-engine bay 3 × 10 m and ambulance bay 2.4 × 7 m, a clear 10 × 10 m on the roof, refuge room of 6 m² on every high-rise floor, fire lift, exit stairs, pressurised stairs for deep basements. These take floor area and shape. | MR 33 ข้อ ๒๘, ๒๙, ๒๙/๑, ๔๔ (as amended by MR 69, 2021); ข้อ ๘ |
| A7 | Parking by unit (PK1) | Tests the average unit size against 60 m². | Law tests each unit. A mix with some units of 60 m² or more needs a car each for those units. | Bylaw section 83 (3) |
| A8 | Parking for shops (PK2) | 1 car per 60 m² for "commercial". | A department-store type use is 1 per 20 m², three times as many. | Bylaw section 84 |
| A9 | Plan size bands (P4) | Uses above-ground floor area. | The law counts operating area, including below-ground and outdoor use. A large basement could move a shop or office over 10,000 m². | Plan gazette ข้อ ๔, ข้อ ๒๒ |
| A10 | Other uses and zones | Use table for condo, hotel, office, commercial in ย.8–ย.10 and พ.5 only. Other cases say "not in the rule table". | Serviced apartments, retail, mixed use, schools and the other zones are not assessed. | RULES P4, P5 |

## B. The tool is stricter than the law, or reads a point conservatively

| # | Gap | What the tool does | Effect | Source |
|---|---|---|---|---|
| B1 | Walls without openings | Assumes every wall has windows. | Law allows a solid wall closer (down to 0.5 m), and on the boundary if the building is 15 m or less and the neighbour agrees in writing. The tool will reject some legal low buildings. | MR 55 ข้อ ๕๐ |
| B2 | Two roads | Takes the strictest of all road edges' height planes. | MR 55 lets a building between two roads use the wider road. Whether the bylaw agrees is unverified. Tool may lose height. | MR 55 ข้อ ๔๕, ๔๖; RULES C5 |
| B3 | Height next to a very wide road | Does not apply the "within 100 m of a road 80 m wide or more" clause. | Law may allow more height from the widest road near the building. | Bylaw section 49 |
| B4 | Roof equipment | Height is to the top of the highest volume. | Law does not count equipment structures on the roof toward height, so the tool may lose a little. | MR 55 ข้อ ๔๔ (added by MR 68, 2020) |
| B5 | Small homes | Exemption from the road setback applies only if a home meets floors, height **and** area limits. | The words say "floors or height, and area", so some small homes are shown stricter than the law. No effect on towers. | Bylaw section 50 |
| B6 | Zone straddling | If a plot crosses a zone edge, the tool uses the stricter zone for the whole plot. | The law may treat the parts separately. Zone edges are also traced to ±20 m. | RULES §1; plan zone sheets |
| B7 | Concave plots and the 2:1 plane | **Fixed 14 Dec:** the plane is now measured to the edge segment, not an infinite line. Kept here so the history is clear. | None now. | Bylaw section 49 |

## C. Approximated, with a note shown

| # | Gap | What the tool does | Effect | Source |
|---|---|---|---|---|
| C1 | Which floors count toward FAR (P3b) | Every roofed floor counts, parking included. | Assumption, not a finding: the plan's definition lists no exempt floors and no source was found either way for a basement car park. If the city excludes some floors, a design can be larger than the tool shows. The only exemption found is public parking added for the FAR bonus. | Plan gazette ข้อ ๔, ๕๔ |
| C2 | FAR bonus up to +20% (P6) | Named, not applied. | Water retention, energy certification and some public-benefit measures can add floor area. The tool's cap is the base cap. | Plan gazette ข้อ ๕๑–๕๗ |
| C3 | Permeable planting (P2b) | Shows the area required, never pass or fail. | Half of the required open space must be planted soil. Open space the tool counts as satisfied may be paved. | Plan gazette ข้อ ๒๒ |
| C4 | Right of way versus "road width" | The input is right of way. | Bylaw sections 49–50 say "road width", not right of way, and define neither. If a court or the city reads it as carriageway, setbacks and the height plane change. | Bylaw section 5 (4), 49, 50 |
| C5 | Front open space (B52(6), B53) | Tests the arithmetic: frontage against one sixth or eighth of the perimeter. | The 6 m internal road, headroom and whether the building sits on a public road are not tested. | Bylaw section 52 (6), 53 |
| C6 | Existing buildings, trees, utilities | Hides OSM buildings on the plot. | Demolition, easements, drains and neighbours' rights are not assessed. | Not a rule; a limit of the tool |
| C7 | Demo plot | An OSM building footprint, not a surveyed lot. | Its frontage on Sukhumvit Road or Soi 17 depends on land lines that are not available. Soi 17's right of way was not found (user input). | RULES §4 |
| C8 | Road width defaults | Sukhumvit Road 31 m from the city's tables for the road segment. | A segment record, not a survey of this frontage. Press says 30 m for the same road further east. | https://webportal.bangkok.go.th/public/user_files_editor/354/%E0%B8%B7study/67/3.%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%81%E0%B8%B2%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%9E%E0%B8%96%E0%B8%99%E0%B8%99%E0%B9%83%E0%B8%99%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3%20.pdf |
| C9 | Hotel size when no room count is given | Treated as over 80 rooms. | Stricter band shown until a count is entered. | Plan gazette ข้อ ๒๒ (๘) |
| C10 | Hotel as non-residential | Open-space shares for non-residential use (10%). | If the city treats a hotel as residential, the share is 30%. Not found either way. | Bylaw section 52; MR 33 ข้อ ๖ |

## D. Not modelled at all (the client must check elsewhere)

| # | Gap | Consequence | Source |
|---|---|---|---|
| D1 | Basic legal basis of the 2013 plan | The plan's own clause 1 says it applies for five years. Why it is still in force (Town Planning Act 2019 §111 and extensions) is not confirmed: the extension gazettes were not found. No number in the tool depends on it, but a different answer would. | RULES L1, L3 |
| D2 | The draft 4th revision of the plan | Public notice ran 10 August to 9 November 2026. It is not law. If it takes effect, FAR, zones and transit measures will change. | RULES L2; https://policy.bangkok.go.th/disabled/site/projectview?ID=60017 |
| D3 | Environmental impact assessment | Condos and other large projects may need one. Thresholds not read. | Not read |
| D4 | Airport height limits, heritage areas, flood and drainage rules | Not assessed. | Not read |
| D5 | Stall, aisle and ramp standards for car parks (sections 92–107) | The 27 m² per car basement area is a market figure, not a legal one. | Bylaw sections 92–107 (not read); assumptions A3 |
| D6 | Lifts, stairs, corridors, ventilation, daylight, structure, plumbing and the rest of the building-control technical rules | A design that passes here is not a design that passes permit review. | Bylaw; MR 33, MR 55 (not modelled beyond the rules listed) |
| D7 | Land title, covenants, neighbours' rights, utilities, permits other than building | Not assessed. | Not a planning rule |
| D8 | Construction cost and sales figures | Cost per m² is Q1 2024, not escalated. Hotel and office efficiency and unit sizes have no Bangkok source (left blank). Commercial cost has none. Land price is not estimated. | `research/assumptions.md` A1–A7 |

## In one paragraph

The tool checks the geometry rules that shape a building on one plot in พ.5 (2013 plan) and the nearby ย.10: floor area, open space, setbacks, the 2:1 height plane and the high-rise and extra-large distances. It does not replace permit review. The gaps most likely to flatter a design are the fire road and basement setback (A1, A2), road access conditions it cannot see (A3, A4), fire and life-safety space (A6) and the choice to count every floor (C1). Each is labelled in the app where it applies.
