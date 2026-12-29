# ClassKru Studio V5 local engine registry

The Architect may choose from these pinned browser engines when a lesson benefits from them. The Builder receives only the selected engine URLs and validates them before saving an artifact. The generated runtime is sandboxed and has `connect-src 'none'`, so engine lessons use inline or teacher-provided data. Do not add weather, geocoding, hosted map tiles, remote fonts, or other network-backed services.

| Engine | Version | Main use |
| --- | --- | --- |
| Three.js | 0.180.0 | 3D rendering |
| Rapier | 0.21.0 | 3D physics |
| Math.js | 15.3.0 | Scientific calculation |
| Chart.js | 4.6.4 | Charts |
| MapLibre GL JS | 6.23.1 | Offline maps with inline GeoJSON |
| CesiumJS | 1.148.1 | Offline globe and local geospatial data |
| Phaser | 4.3.0 | 2D learning games |
| Tone.js | 15.1.22 | Learner-initiated audio synthesis |
| Turf.js | 7.5.1 | GeoJSON analysis |
| satellite.js | 7.2.0 | Orbital calculation from supplied TLE/OMM inputs |

`public/vendor/engines` contains the browser files needed by these entries and their license notices. `npm run build` verifies the committed vendor manifest. To refresh the vendor bundle from the pinned Studio-Local dependency tree, set `V5_ENGINE_NODE_MODULES` to its `node_modules` path and run the build script, then review file size, licenses, import paths, and the engine browser smoke test before committing.

The runtime CSP permits `unsafe-eval` only for artifacts that select CesiumJS. Rapier may fetch its same-origin local WASM file. Other network connections remain blocked, and generated artifact code cannot use fetch or other network APIs. Existing artifacts without an `engine_ids` list continue to run with the original V5 sandbox policy.
