# Frontend_digitalproducts

Vue 3 and Three.js power the scene; the ocean material and its TSL shader nodes are written in TypeScript.
Vue components remain JavaScript.

The WebGPU scene uses Three.js's procedural sky with subtle animated clouds, sun and moon
lighting, and an automatic five-minute day-night cycle. Ocean wave strength also varies
gradually over time.

## Development

- `npm run dev` starts the app.
- `npm run typecheck` checks the TypeScript water modules.
- `npm run build` creates the production build.

## Island props

The ocean scene creates five islands from varied, overlapping sand/grass patches,
rocks and palms. Island shapes and positions are configured in
`src/components/IslandLoader.js`; base-patch and rock geometry produces convex
top-down collision outlines, while palms are intentionally non-collidable. During
sailing, press C to show or hide the island outlines. Fixed repeated meshes use
Three.js `InstancedMesh` and sit above the configured wave crests. Six stationary
ship models are spread across the ocean; they bob and tilt with the waves and use
matching oriented collision bounds. The supplied models are credited to Kenney.nl;
its asset pages are CC0:
https://kenney.nl/support.
