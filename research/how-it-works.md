# How it works

Facts for the "How it works" page. Plain English, no rule codes, no Thai, no maths symbols. Dates are the dates of the data the tool uses. This page explains the tool; it is not legal advice.

## What Plotwise does

You choose a plot, the road it faces and a type of building. Plotwise shows how much floor area the Bangkok planning and building rules allow there, draws the largest legal building shape in 3D, and offers sample designs with a pass or fail tick against each rule it checks.

It covers one area of Bangkok: the commercial zone around Asok on Sukhumvit Road, from the 2013 city plan. A plot in any other zone is refused rather than guessed.

## Where the data comes from

- **2013 Bangkok city plan.** Sets the zone map, the floor area limit, the open-space share and which uses are allowed. Royal Gazette, volume 130, part 41, 16 May 2013. Official file: https://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF. Archived copy: https://web.archive.org/web/20211229144443id_/http://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF
- **Bangkok Building Control Bylaw, 2001.** Sets setbacks from the road, the height limit near a road, open land on the plot and parking. Copy from the Association of Siamese Architects: https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf
- **Ministerial Regulation No. 33 (1992), as amended to 2021.** Extra rules for tall buildings (23 m or more) and very large buildings (10,000 m² or more): clear space round the building, fire roads, access roads. https://www.bsa.or.th/%E0%B8%81%E0%B8%8E%E0%B8%AB%E0%B8%A1%E0%B8%B2%E0%B8%A2/%E0%B8%81%E0%B8%8E%E0%B8%81%E0%B8%A3%E0%B8%B0%E0%B8%97%E0%B8%A3%E0%B8%A7%E0%B8%87-%E0%B8%89%E0%B8%9A%E0%B8%B1%E0%B8%9A%E0%B8%97%E0%B8%B5%E0%B9%88-33-%E0%B8%9E%E0%B8%A8-2535.html
- **Ministerial Regulation No. 55 (2000), as amended to 2020.** National building rules: setbacks, distance from the plot boundary, open space. https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf
- **Zone map sheets.** The city's own 1:15,000 map sheets of the 2013 plan for Watthana (sheet 1039) and Khlong Toei (sheet 1033). The zone edge was traced by hand from these sheets. https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1039.pdf and https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1033.pdf. Archived copies: https://web.archive.org/web/20241118091023id_/https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1039.pdf and https://web.archive.org/web/20241118075112id_/https://webportal.bangkok.go.th/public/user_files_editor/354/DISTRICT_CPD/2556/1033.pdf
- **Buildings and roads.** OpenStreetMap, taken on 14 December 2026 for the area around the demo plot. Gives building outlines, heights where mapped, road lines and road names. https://www.openstreetmap.org/copyright
- **Road widths.** Sukhumvit Road is 31 m wide (right of way) in the Bangkok Metropolitan Administration's road study tables. For any other road the tool does not guess: you set the width. https://webportal.bangkok.go.th/public/user_files_editor/354/%E0%B8%B7study/67/3.%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%81%E0%B8%B2%E0%B8%A2%E0%B8%A0%E0%B8%B2%E0%B8%9E%E0%B8%96%E0%B8%99%E0%B8%99%E0%B9%83%E0%B8%99%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3%20.pdf
- **Stations.** BTS, MRT and Airport Rail Link stations from OpenStreetMap, 14 December 2026. A station counts as open if OpenStreetMap shows no sign it is closed or planned; this was not checked with the train operators. https://www.openstreetmap.org/copyright
- **Base map.** OpenFreeMap, which is built from OpenStreetMap data. https://openfreemap.org
- **Market figures for the sample designs.** These are assumptions, not law, and the app labels them so. Share of a building that can be sold: 55 per cent for a tall condo, from a study of 60 Bangkok condo projects (KKBS Journal, 2021). Construction cost: Construction Cost Data, Asia, Q1 2024, by One Solution Asia. Car parking: 27 m² of floor for each car, including aisles.

## How the answer is worked out

1. **Zone.** The tool checks which zone the plot is in. In the demo zone the floor area may be at most 10 times the plot area.
2. **Floor area.** Plot area times 10 gives the most floor area you can build. Every roofed floor counts, car parks included.
3. **Open space.** At least 3 per cent of the total floor area must be open ground, and never less than the building-control minimum. The tool applies the largest of the open-space rules that fit.
4. **Setbacks and height.** The road width sets how far the building stays back from the road. A building may rise twice as high as its flat distance from the far edge of the nearest road, so a wider road allows a taller building. Tall and very large buildings must also keep 6 m clear of neighbours and the road.
5. **Envelope.** These limits are cut out of the plot to give the largest legal 3D shape.
6. **Uses.** Whether your type of building is allowed depends on the road width, or on being within 500 m of a station, measured from the platform boundary.
7. **Designs.** Each sample design is fitted inside the envelope. A separate checker then tests the finished design against every rule, so a design cannot pass because the same code that built it said so.

## How accurate it is

- **Zone edge:** traced by hand from the city's map sheets, accurate to about 20 m. A plot close to the edge of a zone needs a check against the official map.
- **Plot outline:** the demo plot is the outline of an existing building, not a surveyed lot.
- **Building heights:** from the mapped height where OpenStreetMap has one. Otherwise the number of floors times 3.2 m. Otherwise an estimate of 9 m. The 3D city around the plot is for context only and does not change the result.
- **Road widths:** only as accurate as the source. Sukhumvit Road's 31 m is the figure for that stretch of road, not a survey of the frontage.
- **Station distance:** measured in a straight line from the platform boundary where OpenStreetMap has one. Underground MRT platforms are not mapped, so for those the tool uses an approximate area round the station.
- **Law:** the numbers come from the legal texts above. Every rule in the app links to the official document and an archived copy.

## What it does not do

The tool may show more than the law allows in these cases. Check them with an architect or the city before you rely on a result.

- **Fire road.** It does not check that a tall building has a 6 m paved fire road all the way round.
- **Basement.** It assumes the car park is in a basement but does not place it. The law keeps a basement 6 m from the road and neighbours too, so a basement may not fit the whole plot.
- **Access road.** For tall or very large buildings, the road must continue to join another public road, and a 12 m strip must stay clear up to the building. The tool checks only the right of way and a 12 m frontage.
- **Road conditions for hotels, offices and shops.** It does not check the roads connected to the plot or how far the plot is from the main road.
- **Which stations count.** The law does not say which stations are mass-transit stations for the 500 m option. The tool fills this in from open BTS stations. The Airport Rail Link, planned lines and ordinary railway stations are not settled, and the underground MRT platforms are approximated.
- **Fire and life safety.** Fire-engine bays, roof clearances, refuge rooms, fire lifts and stairs take floor area and shape and are not modelled.

It also does not assess these: other zones, the extra floor area (up to 20 per cent) the plan allows for water retention or energy measures, environmental impact reports, airport height limits, heritage and flood rules, land title and neighbours' rights, or the technical rules for lifts, stairs, ventilation and structure. A design that passes here has not passed permit review.

## Two assumptions the tool states

- Every roofed floor counts toward the floor area limit, including parking. No source says a basement car park is excluded, so the tool does not exclude it. If the city excludes some floors, a design could be larger than the tool shows.
- The plan was issued for five years in 2013. It is still treated as in force, and a draft fourth revision (public notice August to November 2026) is not law. If it takes effect, the numbers will change.

## Credits

- Map data from OpenStreetMap contributors, available under the Open Database Licence: https://www.openstreetmap.org/copyright
- Base map tiles and styles by OpenFreeMap, with data from OpenStreetMap: https://openfreemap.org
- Archived copies of the legal documents from the Internet Archive's Wayback Machine: https://web.archive.org
- Document copies of the bylaw and the two ministerial regulations from the Association of Siamese Architects (https://download.asa.or.th) and the Building Inspectors Association (https://www.bsa.or.th)
- Zone maps, the 2013 plan and road tables from the Bangkok Metropolitan Administration and the Royal Gazette.
- Place names for search from OpenStreetMap contributors.
