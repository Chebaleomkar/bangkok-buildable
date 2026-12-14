# Bangkok Buildable

Plot-feasibility tool for Bangkok. Draw a plot on the map and see the volume the rules allow, in 3D, among the real neighbouring buildings.

This is the deployed skeleton. It proves the 3D pipeline. It applies no rules yet: the "allowed volume" is a 30 m placeholder from `computeEnvelope` in `app/src/engineBridge.ts`, which runs in a Web Worker so the real rule engine can drop in behind the same signature.

## Run

```
cd app
npm ci
npm run dev        # http://localhost:5173
npm run build      # type-check + production build to app/dist
```

`npm run dev` can fail to start MapLibre's tile worker. If the map stays blank, use `npm run build && npx vite preview`.

## Stack

Vite, React, TypeScript. MapLibre GL JS with the free OpenFreeMap "positron" style. Terra Draw for polygon drawing and vertex editing. deck.gl (`MapboxOverlay`, interleaved) for the extruded neighbours and the test volume. proj4 for UTM 47N (EPSG:32647), so plot areas are planar m², not spherical. No paid keys.

## Data

Neighbouring buildings come from OpenStreetMap at runtime for the plot bounding box plus 300 m. Overpass mirrors and the OSM API race and the first answer wins. Height is the `height` tag, else `building:levels` x 3.2 m, else a 9 m default drawn lighter as "estimated".

## Deploy

Vercel, root directory `app/` (or the repo-root `vercel.json`, which builds `app/`). Pushes to `main` deploy to production.

## Debug handle

`window.__gm` exposes the MapLibre map and the Terra Draw instance for browser-driven checks.
