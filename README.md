# Bangkok Buildable

Plot-feasibility tool for Bangkok. Draw a plot or load the demo plot near Asok, then mark which edges face a road and how wide each road is. The app shows what the 2013 Bangkok plan and building law allow: the buildable envelope in 3D, storey by storey, among the real neighbouring buildings. Beside it are the rules that shaped it, what each rule costs, the floor-area budget and a floor-by-floor table.

Live: https://bangkok-buildable-delta.vercel.app

## Run

```
cd engine && npm ci
cd ../app && npm ci
npm run dev        # http://localhost:5173
npm run build      # tsc -b plus production build to app/dist
```

## How it fits together

- `engine/` is the deterministic rule engine. It computes every number. The app imports it as source through the `@engine` alias (`app/vite.config.ts`, `app/tsconfig.app.json`) and never does rule maths itself.
- `app/src/engine.worker.ts` runs `analyze` and `ruleCosts` off the main thread. `workerClient.ts` keeps one job in flight per worker, and the newest pending job replaces older ones.
- `app/src/plotModel.ts` holds the plot outline and the road marks. Each road mark is an edge index with a right-of-way width. The tool never guesses a road. A width is prefilled only from a sourced figure (Sukhumvit Road, 30 m, RULES §4) or a labelled OSM lanes estimate on a two-way road.
- `app/src/zone.ts` reads the zone from `research/zone.geojson`, traced from the BMA 2013 sheets to about ±20 m.
- `app/src/designs.ts` is the seam for concept designs. It calls the engine's `generateDesigns` once that is exported.

## Data

OpenStreetMap buildings and roads for about 700 m around the demo plot are baked into `app/public/site/` (from `research/site/`). Outside that area the app fetches live from Overpass or the OSM API. A building's height is its `height` tag, else `building:levels` × 3.2 m, else a 9 m default drawn lighter. Buildings standing on the plot are hidden. Base map: OpenFreeMap positron. No paid keys.

## Deploy

Vercel builds from the repo-root `vercel.json`, which installs `engine/` and `app/` and serves `app/dist`. Pushes to `main` deploy to production.

## Debug handle

`window.__gm` exposes the MapLibre map, the Terra Draw instance and the deck.gl overlay for browser-driven checks.
