# Silicon Bricks: what the reference product shows

Read on 14 Dec 2026. Two pages: the concept product page and one blog post. Quotes are exact. Nothing here is a rule about Bangkok.

## 1. Concept product page

URL: https://siliconbricks.co/lifecycle/concept (page title: "Concept design checked against bye-laws")

> "Two or three design concepts on your plot, each checked against the local bye-laws, with its saleable area and a first cost."

> "You send: The plot location and what you want to build. You get: The permitted size, three building options and a first budget for each."

What you send (list on the page):
- "The plot boundary: a survey, site plan or coordinates"
- "The applicable zoning or master plan"
- "What you want to build: homes, shops, offices or a mix"

What you get (list on the page):
- "Two or three design concepts in 3D"
- "A bye-law check for each concept"
- "Built-up and saleable area for each"
- "A first cost range for each"

Benefits it states:
- "You pick a concept knowing its saleable area and first cost."
- "Every option is checked against FSI, setbacks and height before it is drawn in detail."
- "The concept becomes the starting model for design, so nothing is redrawn."

Demo shown: "A hotel over retail on Ratchadamri Road, Bangkok." Three panels: "What the law permits on the plot", "Three options inside the budget", "The chosen scheme, with its shadow".

Per-concept fields to copy: built-up area, saleable area, first cost **range** (low to high), bye-law check, 3D, shadow of the chosen scheme. The page itself does not show unit yield, parking count or assumptions; the blog below does.

## 2. Blog post: "What a plot can hold before you buy it"

URL: https://siliconbricks.co/blog/what-a-plot-can-hold-before-you-buy-it (dated 13 November 2026). Also listed at https://siliconbricks.co/blog and https://siliconbricks.co/llms.txt.

It is written for **India** (FSI, MBBL 2016, RERA). The structure carries over; no number does.

**Controls it lists** (section "The rules that shape a plot"): FAR, ground coverage, setbacks, height, parking ("Required spaces per unit or per area, which often decide basement depth and cost"), and "Fire and access".

**Outputs it says a good study produces** (section "Outputs worth asking for"):
- "Massing options in 3D. Two or three ways to arrange the permitted area on the plot, each within setbacks and height."
- "Area statement per option. Plot area, permissible and proposed FAR, ground coverage, built-up area, GFA, and an estimate of saleable or carpet area."
- "Unit yield. How many units of the intended mix each option supports."
- "Parking count and strategy. Surface, stilt or basement, and how many levels."
- "First cost. An order-of-magnitude construction cost per option, with the assumptions stated."
- "Assumptions and risks. Which rules were interpreted, which inputs were missing."

**The five pitfalls** (section "Where early estimates go wrong"), verbatim:
1. "Treating FAR as the answer. Permissible FAR is a ceiling. Setbacks, height limits and ground coverage can prevent a plot from using all of it, especially on narrow or irregular sites."
2. "Ignoring exempted areas. What counts toward FAR and what does not (staircases, lift wells, services, balconies, parking) differs by regulation. Getting this wrong shifts saleable area significantly."
3. "Underestimating parking. On dense urban plots, parking requirements can add basement levels, which change both cost and programme."
4. "Mixing up area terms. Built-up area, GFA, super built-up area and carpet area are different measures."
5. "Using a single cost rate. A per-square-foot rate hides the difference between a mid-rise with no basement and a high-rise with two. A first cost should at least separate substructure, superstructure and services."

**Worked example in the post:** a rectangular plot on a 12 m road; Option A is one slab block at full height that "may reach the permitted FAR but need a second basement for parking"; Option B is two shorter blocks with a larger court that "may fall short of full FAR but avoid the second basement". "The study shows the area, units and first cost of each side by side."

## 3. What this means for our tool (research view, not a decision)

| Pitfall | What Bangkok sources say | Where it lives |
|---|---|---|
| FAR is a ceiling | Open space (P2/B52), setbacks (B50/M33-4), height plane (B49) and the 6 m ring can leave the plot below FAR 10. | RULES.md §1–§3 |
| Exempt areas | The 2013 plan's FAR definition lists no exemptions. Only bonus public parking (art. 54) is exempt. Nothing else found. | RULES.md P3b, P6 |
| Parking forces basements | Bangkok bylaw art. 83–85: condo 1 car per unit of 60 m² or more; "large building" alternative 1 car per 120 m²; office 1 per 60 m²; hotel 10 + 1 per 5 rooms then 1 per 10. | RULES.md PK1–PK3 |
| Area terms | Plan FAR uses `พื้นที่อาคารรวม`; commercial/office size bands use `พื้นที่ประกอบการ`; parking uses a subset. Saleable area comes from an efficiency ratio. | RULES.md P5, `assumptions.md` A1 |
| Single cost rate | QS cost tables list basements and car parks as separate lines. | `assumptions.md` A5–A6 |
