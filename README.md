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

The ocean scene creates five widely spaced islands using varied mixes of sand/grass
patches, rocks and palms. They are scaled up and their sizes vary on scene startup;
fixed repeated meshes use Three.js `InstancedMesh` and sit above the configured wave
crests. Palm trees are placed on patches, and the boat collides with islands. The
colliders follow each model's oriented bounds instead of enclosing each island in a
large circle. Six stationary ship models are spread across the ocean; they bob and
tilt with the waves and use matching oriented collision bounds. The supplied models
are credited to Kenney.nl; its asset pages are CC0:
https://kenney.nl/support.
