# Plotwise · Bangkok

You own a plot of land in Bangkok. What are you allowed to build on it?

Normally you'd pay an architect to read through Thai building law and tell you. Plotwise gives you a first answer in seconds. Pick a plot on the map and it shows how much you can build, how tall it can go, and four building designs that could fit, in 3D among the real buildings around it.

**Try it: https://plotwise-bangkok.vercel.app**

**Watch the demo (75 seconds):**

[![Watch the 75-second Plotwise demo video](reports/demo-video.jpg)](https://plotwise-bangkok.vercel.app/plotwise-demo.mp4)

![Plotwise showing 24,918 m² on the example plot, with four designs listed beside the 3D map](reports/19-e-answer.jpg)

It covers one part of Bangkok: the commercial area around Asok, on Sukhumvit Road. It's an early study to help you decide, not a building permit.

## Try it in a minute

1. Open the link and press **Try an example**. You'll see that you can build **24,918 m²** on a 2,492 m² plot.
2. Click one of the four designs to see it standing on the plot.
3. Press **+ Soi Sukhumvit 17** to tell it the plot also faces that side street, and set the width to 10 m. The answer drops to **13,404 m²**. One narrow street nearly halves the building.
4. Open **Details**, then **Rules**. Switch a rule off to see how much floor area it costs you. Each rule links to the law it comes from.
5. Press **New plot** and pick your own piece of land, or draw one.

You can also look out from any floor, watch the shadows move through the day, and share the result as a link, a PDF or a 3D model.

## How it works

1. **It starts with your plot.** It uses the exact outline, however odd the shape.
2. **It cuts away what the law doesn't allow.** Buildings must stay back from roads and neighbours, and can only rise so high next to a narrow road. What's left is the space you can build in.
3. **It caps the total floor area.** In this area, that's 10 times the size of the plot. Small roads can lower the cap.
4. **It fits four designs into that space.** Separate code then checks each finished design, so the code that draws a building never marks its own work.

No AI is involved in the numbers. They come from fixed rules, so the same plot always gives the same answer.

If it doesn't know something, it says so. If it has no trusted source for a road's width, it asks you. If it can't check a rule, it says "Not checked" instead of showing a green tick.

## What it can't do yet

These gaps matter most, because they could make the answer **too generous**:

- **Fire safety space.** It doesn't check the fire road around a tall building, or leave room for things like fire-engine bays and refuge floors.
- **Basements.** It assumes the parking fits underground, but doesn't check that it does.
- **The wider road network.** It looks at the road outside your plot, not the roads that one connects to.
- **Train stations.** Being near a station can change what you may build, but the law doesn't say exactly which stations count.

Also good to know:

- It handles condos, hotels and offices only.
- We traced the zone border by hand from the city's maps, so it can be off by about 20 m.
- The example plot is the outline of an existing building, not a surveyed piece of land.
- Some parts of the law can be read in more than one way. Those are marked "not yet confirmed".

The full list is in [research/gaps.md](research/gaps.md).

## Can you trust the numbers?

- **Independent check.** A separate AI agent worked out the expected answers from the written rules before running our code. Of 140 checks, 133 match. The other 7 differ because we later settled on a different reading of the law, and [each one is explained](eval/RULINGS.md).
- **Automated tests.** There are 477, and all of them pass.
- **Sources.** Every rule links to its source, and we [checked the links](research/link-check.md).

## Run it yourself

You'll need Node.js. The app uses the code in `engine`, so install both:

```
cd engine
npm ci
cd ../app
npm ci
npm run dev
```

Then open http://localhost:5173. If the map is blank, run `npm run build` and then `npm run preview`, and open the address it prints.

To run the tests, use `npx vitest run` in `engine` or `app`. For the independent check, run `npm ci` and then `npm test` in `eval`.

## Where things are

| Folder or file | What's in it |
|---|---|
| `app/` | The website: map, 3D view and panels. Built with React, MapLibre and deck.gl. |
| `engine/` | The rules and the maths. Every number comes from here. |
| `eval/` | The independent check. |
| `research/` | The laws, map data and sources behind the rules. |
| `api/` | Optional AI rewording of the explanations. It's switched off on the live site. [Setup notes](api/README.md). |
| `briefs/`, `reports/` | The instructions we gave our AI agents, and what they reported back. |
| [RULES.md](RULES.md) | Every building rule we used, with its source. |
| [DECISIONS.md](DECISIONS.md) | The choices we made, and why. |
| [PLAN.md](PLAN.md) | The original build plan. |

Buildings and roads come from [OpenStreetMap](https://www.openstreetmap.org/copyright), and the base map from [OpenFreeMap](https://openfreemap.org).
