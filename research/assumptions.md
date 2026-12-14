# assumptions.md: market numbers for the concept designs

**None of these is law.** Each is an ASSUMPTION with a source, a range, and a suggested default. The UI should label them as assumptions and let the user change them. Law is in `RULES.md` and `rules.json`.

Exchange rate used for conversions: THB 36.20 per USD, the rate printed in the cost source (A5). Convert again if you want a different date.

## A1. Saleable area as a share of construction area (efficiency)

| Item | Value | Source |
|---|---|---|
| 11–20 floors | **52.97%** | Vaisiriroj and Ussavadilokrit, "Factors Affecting the Salable Area of Residential Condominium Project", KKBS Journal 2021, table 1 (60 Bangkok-area high-rise and extra-large condo projects approved 2014–2018, from EIA reports). https://so04.tci-thaijo.org/index.php/kkbsjournal/article/download/247752/175680/968808 |
| 21–30 floors | 55.10% | same |
| 31–40 floors | 56.59% | same |
| 41+ floors | 53.77% | same |
| "Standard" quoted in a feasibility thesis | 55–60% of construction area | Kaoian, TU thesis 2014. http://ethesisarchive.library.tu.ac.th/thesis/2014/TU_2014_5602034471_548_506.pdf |
| Worked example in that thesis (18 floors, ย.7, FAR 5) | 61.29% (29,840 / 48,688 m²) | same |
| Worked example, 8 floors, FAR 5 | 59.0% (7,541.80 / 12,791.67 m²) | Sukto, TU thesis 2018. http://ethesisarchive.library.tu.ac.th/thesis/2018/TU_2018_6002034319_9387_9689.pdf |

- **Range 53–61%. Suggested default 55%** for a high-rise condo.
- **What the base is.** "Construction area" (CFA) includes parking floors. In the journal data, parking is 17.8–18.6% of CFA and corridors, lifts, stairs and clubhouse are 23–26%. If the tool's GFA leaves out parking, saleable ÷ GFA is higher than these figures. Which floors count in the plan's FAR is open (RULES P3b), so say which base the tool uses.
- **Not found:** an efficiency figure for hotel or office in Bangkok.

## A2. Unit sizes (condo near Asok)

| Item | Value | Source |
|---|---|---|
| Average unit, 11–20 / 21–30 / 31–40 / 41+ floors | 41.6 / 44.6 / 50.4 / 63.9 m² | journal table 1 (A1) |
| 1-bed condos launched in Bangkok in 2014 (86 projects) | 22–35 m² (48%), 36–49 m² (44%), 50–63 m² (8%); mean 34.94 m² | Asian Journal of Architecture, https://so01.tci-thaijo.org/index.php/AJA/article/download/125929/117984 |
| Nue Epic Asok–Rama 9, Asok–Din Daeng Road (3,116 units) | 1-bed M 26 m², 1-bed L 30.2 m², 1-bed plus 35–42 m², 2-bed 45 m² (+ 2-bed plus 45–54, 3-bed 70–103) | Noble sale kit, https://www.noblehome.com/cms-v2/uploads/Salekit_Nue_Epic_vertical_Final_2_compressed_bc28103c9d.pdf |
| MUNIQ Sukhumvit 23, 36 floors, 201 units (2016 launch) | 1BR 35–42.5, 2BR 57–98, collection 88.5–187 m² | DDproperty, https://www.ddproperty.com/en/new-property-launch/reviews/new-project-preview-muniq-sukhumvit-23-156789 |
| Feasibility thesis, Sukhumvit 60/1 (238 units) | studio 26, 1BR 28.75–34.93, 2BR 46.66 m² | Sukto 2018 (A1) |

- **Suggested default mix** (ASSUMPTION): studio / 1-bed 26–35 m² for most units, 2-bed 45–60 m² for a minority, mean about 35–45 m² for a tower aimed at investors near BTS. Pick the mix per concept option.
- **Link to the law.** Bylaw art. 83(3) only requires parking per unit for units of **60 m² or more** (PK1). Small units fall under the large-building ratio (PK3).

## A3. Parking assumption for design (not the legal minimum)

- Built condo towers in the journal sample: **0.56–0.64 cars per unit** for 11–40 floors; 0.86 at 41+ floors. Area per car including aisles 25.3–27.7 m². Same source as A1.
- Legal minimum is in RULES.md PK1–PK3 (not an assumption).
- **Default (ASSUMPTION): 27 m² of floor per car, aisles included**, the median of the journal's range.

## A4. Hotel and office

Not found for Bangkok: rooms per m² of GFA, efficiency, typical room size. Leave as user inputs; do not invent.

## A5. Construction cost per m² of construction floor area, Bangkok

Source: One Solution Asia, "Construction Cost Data, Asia, Q1-2024" (cost per m² Construction Floor Area, USD, Bangkok column, rate THB 36.20/USD). https://onesolutionasia.com/wp-content/uploads/2024/06/Construction-Cost-Data_OSA_Q1-2024_21062024.pdf. I take it to be a quantity-surveying cost consultancy table, because it uses the CFA convention and tender-price averages, but I did not verify the firm's status.

| Building | Low (USD/m²) | High (USD/m²) | Low (THB/m²) | High (THB/m²) |
|---|---|---|---|---|
| Residential high rise (13+ floors), average standard | 681 | 815 | 24,650 | 29,500 |
| Residential high rise, high-end | 964 | 1,097 | 34,900 | 39,700 |
| Office high rise, average standard | 815 | 912 | 29,500 | 33,000 |
| Office high rise, prestige | 925 | 1,091 | 33,500 | 39,500 |
| City hotel, 3 star | 1,021 | 1,138 | 37,000 | 41,200 |
| City hotel, business 4/5 star | 1,367 | 1,671 | 49,500 | 60,500 |
| City hotel, luxury 5 star | 1,616 | 1,796 | 58,500 | 65,000 |

THB columns are USD × 36.20, rounded to the nearest 50 or 100.

**Scope notes printed in the source:** costs are tender averages; CFA "including lift shafts, stairwells, balconies, plant rooms, water tanks"; "All buildings are assumed to have no basements (except otherwise stated)"; excludes "site formation works, external works, OS&E, land cost, professional fees, finance, pre-opening expenses and legal expenses".

**Cross-check (secondary).** A contractor blog quoting the Valuers foundation's Sept–Dec 2024 rates gives residential 16–25 floors THB 18,500–30,100/m² and 26–35 floors THB 20,900–33,800/m². https://vkb.co.th/update-%E0%B8%A5%E0%B9%88%E0%B8%B2%E0%B8%AA%E0%B8%B8%E0%B8%94-2025-%E0%B8%AA%E0%B8%A3%E0%B9%89%E0%B8%B2%E0%B8%87%E0%B8%84%E0%B8%AD%E0%B8%99%E0%B9%82%E0%B8%94-8-%E0%B8%8A%E0%B8%B1%E0%B9%89%E0%B8%99/. It overlaps A5 at the low end; the primary Thai table was not read.

**Not used:** a Thailand "benchmarks" web page (baanlyy.com) that gives round bands with no method; it cites DPT and the Ministry of Commerce without a rate copied from them.

- **Suggested defaults (ASSUMPTION), then escalate to 2026 yourself:** condo THB 25,000–30,000/m² (standard) or 35,000–40,000/m² (premium); office THB 30,000–40,000/m²; hotel THB 37,000–60,000/m². These are Q1 2024 prices; I found no 2026 table.
- Show a low–high range, as the reference product does (silicon-bricks.md).

## A6. Parking and basement cost (same source, same notes)

| Item | Low (USD/m²) | High (USD/m²) | Low (THB/m²) | High (THB/m²) |
|---|---|---|---|---|
| Basement car park (up to 3 levels) | 552 | 695 | 20,000 | 25,200 |
| Multi-storey car park above ground (up to 4 levels) | 207 | 235 | 7,500 | 8,500 |

- Basement cost per m² is about 70–85% of the condo's own rate above. The source's car-park rate covers the car-park structure only.
- **Use:** parking count (PK1–PK3) × area per car (A3) × floor rate. A cost estimate that uses a single rate hides this (silicon-bricks.md pitfall 5).

## A7. What I could not source

- A 2026 QS table for Bangkok (only Q1 2024 found).
- Hotel and office efficiency or unit sizes.
- Land price for the demo plot.
- Whether Bangkok practice excludes parking floors from plan FAR (RULES P3b).
