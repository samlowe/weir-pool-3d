# Phase 1 Performance Improvements: Immediate Startup, Stutter & Frame-Rate Relief

**Status:** Done.

Implementation design and plan for Phase 1 of [docs/reviews/performance-architecture-review.md](../../reviews/performance-architecture-review.md).

## Goals & Scope

Phase 1 delivers the highest-impact, lowest-risk performance wins across startup time, gameplay stutters, and integrated-GPU frame rate **without changing visual fidelity, river physics, or `tools/world-check.html` baselines**:

| # | Workstream | Primary Targets | Expected Impact |
| --- | --- | --- | --- |
| 1.1 | Eliminate `getImageData` GPU→CPU readback stalls | `src/ground.js`, `src/layered-scenery.js`, `src/util.js`, `src/landscape.js`, `src/reach-scenery.js`, `src/petersham-meadows.js` | Removes ~15 s of synchronous GPU→CPU readbacks, including 6.3 s (`radnor`) and 3.5 s (`eel-pie`) stalls |
| 1.2 | On-demand reach building within view horizon & unblock `adaptQuality()` | `src/reach-builder.js`, `src/main.js` | Stops eager building of far reaches at `weir-start`; enables quality adaptation from frame 1 |
| 1.3 | Disable 4× hardware MSAA on 2× HiDPI displays (`devicePixelRatio >= 2`) with a `>= 1.0` effective DPR floor | `src/main.js` | Cuts Retina / 4K integrated-GPU framebuffer bandwidth & fill-rate by ~2–3× without sub-1× aliasing |
| 1.4 | Hierarchical frustum + fog culling in `hideHazyScenery()` (with reflection & shadow safety) | `src/main.js`, `src/water.js` | Cuts visible meshes from ~225/342 down to ~50–70 without popping shadows or reflections |
| 1.5 | Split `FrontSide` vs `DoubleSide` in `layeredScenery` to remove `discard` | `src/layered-scenery.js` | Restores hardware Early-Z / Hi-Z depth rejection across all merged static scenery |
| 1.6 | Bake procedural sky clouds to a low-res RGBA8 render target updated at 4 Hz | `src/sky.js` | Eliminates 10-octave per-pixel FBM noise on every sky pixel every frame while keeping the sun disc crisp |
| 1.7 | Cap wake simulation catch-up & render opaque water after opaque scenery | `src/water.js`, `src/main.js` | Breaks low-FPS wake death spiral; lets Early-Z skip occluded water fragments |

### Explicitly Out of Scope (Deferred to Phases 2 & 3)

- Tree LODs / impostors and simplified reflection geometry/materials (Phase 2).
- Tiered `adaptQuality()` levers beyond resolution scaling (Phase 2).
- Reach unloading (`dispose()`), rolling `fieldTiles` slot pool, lazy script/chunk loading, production bundling, pre-baked clearance/flow fields, and Web Worker geometry building (Phase 3).

---

## Detailed Design

### 1.1 Eliminate `getImageData` GPU→CPU Readbacks

#### Root Cause
Currently, ground tile batching takes a three-hop path that triggers 257 synchronous GPU→CPU readbacks (15.17 s measured in headless Chromium):
1. `ground.paintSheet()` paints each reach onto a GPU-backed `<canvas>` (`getContext("2d")` without `{ willReadFrequently: true }`).
2. `ground.createTile()` creates 15–35 *additional* GPU-backed `<canvas>`es (336×336) via `util.canvasTexture()` and copies slices of `sheet` onto them.
3. `layeredScenery.gatherGroundInSteps()` copies each of those GPU-backed tile canvases onto a CPU-backed scratch canvas and calls `context.getImageData(0, 0, 336, 336)`. Every `drawImage(gpuCanvas)` + `getImageData()` forces a full GPU pipeline flush.
4. Similarly, `layeredScenery.createLayers()` for reach scenery calls `getImageData()` on procedural `CanvasTexture`s (≤ 512 px) created without `{ willReadFrequently: true }`, and `src/petersham-meadows.js` (`createRaster()`) creates a GPU-backed canvas that `ground.paint()` draws onto the ground sheet.

#### Design
1. **Direct CPU-sheet slicing for batched ground (`src/ground.js` + `src/layered-scenery.js`):**
   - Depends on **1.5** (raw layer index in `tint.w`), so implement **1.5 before 1.1**.
   - In `src/ground.js`, update `paintSheet()` to request `canvas.getContext("2d", { willReadFrequently: true })` so the 2D canvas stays in CPU memory with zero GPU readback.
   - Add a helper `extractTilePixels(sheetPixels, sheetWidth, sheetHeight, offsetX, offsetY, tileSize, target, targetOffset)` in `src/ground.js` that copies one `336×336` tile directly from `sheet`'s `ImageData.data` (`Uint8ClampedArray`) into a `Uint8Array` layer buffer, applying:
     - **Edge clamping** identical to `copyFromSheet()` (clamping source `x` to `[0, sheetWidth - 1]` and source `y` to `[0, sheetHeight - 1]`).
     - **Vertical row flip** (`destRow = tileSize - 1 - srcRow`) matching WebGL `DataArrayTexture` orientation in `layeredScenery.createLayers()`.
   - Expose `layeredScenery.createGroundMesh(tiles, layerData, tileSize, name)` that builds the single indexed `BufferGeometry` (4 vertices / 2 triangles per tile) and attaches the `DataArrayTexture` directly — **zero intermediate tile `<canvas>`es, zero `CanvasTexture`s, and only one `getImageData()` call per reach sheet (on a CPU-backed canvas)**. Exact mesh & texture contract:
     - Guard `if (!tiles.length) return null;`.
     - Layers start at index `0` (ground has no untextured triangles, saving an unused white layer 0 / ~451 KB per reach).
     - `DataArrayTexture`: `SRGBColorSpace`, `ClampToEdgeWrapping` (matching `createTile`), `LinearMipmapLinearFilter` / `LinearFilter`, `generateMipmaps = true`, `anisotropy = 8`, wrapped with `util.releaseAfterUpload(texture)`.
     - Material: `layeredScenery` material with `side: THREE.FrontSide`, `alphaTest: 0.5`.
     - Mesh: `castShadow = false`, `receiveShadow = true`.
     - Vertex attributes (exact 32-byte `layeredScenery` layout): `normal = [0, 127, 0, 0]`, `tint = [255, 255, 255, layerIndex]`, `finish = [255, 0, Math.round(0.4 * 255), 255]` (`roughness = 1`, `metalness = 0`, `envMapIntensity = 0.4`, `receiveShadow = 1`), CCW winding viewed from `+Y`: `(NW, SW, NE), (SW, SE, NE)`.
   - Yield once per tile during pixel extraction so each yield step takes < 1 ms.
   - Keep the existing `layGround()` / `createTile()` path intact when `isBatched: false` (used by `tools/world-check.js` to sample per-tile `CanvasTexture`s), with `{ willReadFrequently: true }` on `createTile`'s canvas as well.
   - Both `src/landscape.js` (`addGround`) and `src/reach-scenery.js` (`build`) use the batched path when `isBatched` is true.

2. **CPU-backed small procedural textures (`src/util.js` + `src/petersham-meadows.js`):**
   - In `util.canvasTexture(width, height, draw, options)`: pass `{ willReadFrequently: true }` to `canvas.getContext("2d", ...)` whenever `Math.max(width, height) <= 512` (the exact maximum layer size accepted by `layeredScenery.gatherInSteps`).
   - All textures that `layeredScenery` can ingest are now CPU-backed from birth, eliminating GPU→CPU readbacks in `layeredScenery.createLayers()` without modifying any of the ~50 call sites. Larger standalone textures (1024×1024, 2048×1024) are never ingested by `layeredScenery` and remain GPU-backed.
   - In `src/petersham-meadows.js` (`createRaster`), pass `{ willReadFrequently: true }` to `canvas.getContext("2d", { willReadFrequently: true })` so drawing it onto the CPU-backed ground sheet does not trigger a GPU→CPU readback.
   - *Note:* Do **not** share `ordinary-buildings` materials across lower reaches in Phase 1 — doing so skips PRNG draws before the building loop and changes lower-reach building geometry hashes in `tools/world-check.html`, while saving zero GPU VRAM (since `layeredScenery` copies them per reach anyway). Cross-reach texture sharing belongs in Phase 2 (Item 2.4).

---

### 1.2 On-Demand Reach Building & Unblocking `adaptQuality()`

#### Root Cause
- `main.js` calls `reachBuilder.work(boat, budget)` every frame until *all 6 lower reaches* are built, even if the player stays at Teddington Weir. This burns ~8.5 s of CPU and ~100 MB of VRAM on reaches 1.5–3.5 km away.
- `main.js` guards `adaptQuality()` with `&& reachBuilder.isFinished()`, so resolution adaptation is completely disabled for the first 15–40 seconds while distant reaches are being built.

#### Design
1. **Distance-bounded background building (`src/reach-builder.js` & `src/main.js`):**
   - Update `reachBuilder.work(place, milliseconds, maxDistance = Infinity)` so that inside **every** `while` iteration it recomputes `const near = listNear(place, maxDistance); if (!near.length) break;`, picks the nearest job in `near`, steps it, and removes it from `jobs` if `done`. Return a boolean (`didWork`) indicating whether at least one step ran.
   - In `src/main.js`:
     - Define `PRELOAD_MARGIN = 450` (metres beyond `scene.fog.far`, i.e., 300 m ahead of `BUILDING_MARGIN = 150` where `finishReachesInSight()` forces a synchronous finish).
     - `const preloadReach = () => scene.fog.far + PRELOAD_MARGIN;`
     - In `buildReachesAhead(elapsed)`: call `reachBuilder.work(boat, budget, preloadReach())` and return whether work ran.
     - Keep `reflectionStandIn` (a 1×1 render target, negligible memory) until `reachBuilder.isFinished()` is true, disposing it only when no jobs remain.
   - At `weir-start`, only `radnor` is within `preloadReach()`, so `eel-pie`, `ham-house`, `petersham`, `richmond`, and `richmond-riverside` are never built until the boat approaches them (or the user teleports via "Go to…").
   - Note: `options.has("fixed") || skip > 0` continues calling `reachBuilder.finishAll()` as before so automated checks and `#fixed` screenshots are unaffected.

2. **Unblock `adaptQuality()` (`src/main.js`):**
   - Track `let didBuildLastFrame = false;` in `main.js`.
   - Have `finishReachesInSight()` return `true` when it synchronously builds any reach (e.g., after fast travel or switching sky from Overcast `fog.far = 850` to Afternoon `fog.far = 1050`), and `false` otherwise.
   - In `frame(now)`:
     - Run `if (!options.has("fixed") && !didBuildLastFrame) adaptQuality(elapsed, elapsed / 1000);`
     - Capture `const didFinishInSight = finishReachesInSight();`
     - Set `didBuildLastFrame = didFinishInSight || buildReachesAhead(elapsed);` at the end of the frame.
   - Normal gameplay frames now feed `adaptQuality()` immediately after the 5 s warm-up, while any frame that performed synchronous or incremental reach-building work is excluded from the frame-time average so build time never falsely lowers render resolution.

---

### 1.3 Disable 4× Hardware MSAA on HiDPI Displays

#### Root Cause
`src/main.js` unconditionally passes `antialias: true` to `THREE.WebGLRenderer` while allowing `MAX_PIXEL_RATIO = 2` on desktop. On a 2× Retina/HiDPI laptop (e.g. `2880×1800` or `3456×2234`), 4× hardware MSAA multiplies colour/depth bandwidth and fill-rate by ~4× on integrated GPUs for minimal visual gain.

#### Design
- In `src/main.js`:
  ```js
  const isHiDpi = window.devicePixelRatio >= 2;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isHiDpi,
    powerPreference: "high-performance",
  });
  ```
- In `adaptQuality()`, clamp `quality` to at least `minQuality = isHiDpi ? Math.min(1, Math.max(0.45, 1 / baseRatio)) : 0.45` so effective pixel ratio never drops below `1.0` when hardware MSAA is off.
- Keep `MAX_PIXEL_RATIO = window.matchMedia("(pointer: coarse)").matches ? 1.5 : 2`.
- Displays with `devicePixelRatio < 2` (1080p and 1.5× laptops) retain 4× MSAA; 2×+ HiDPI displays (Retina laptops, 4K monitors, modern phones) render sharp native pixels without the 4× MSAA tax and never drop below 1× effective resolution.

---

### 1.4 Fix `hideHazyScenery()` With Frustum + Fog + Reach-Level Culling

#### Root Cause
`hideHazyScenery()` in `src/main.js` only checks `extent.center.dot(cameraAhead) - extent.radius < limit`. Every mesh *behind* the camera has a negative dot product, passes the check, and remains `visible = true`. As a result, 220–238 of 342 meshes stay visible at every viewpoint, forcing Three.js to traverse and test them across all passes.

#### Design
1. **Group `hazyScenery` by top-level container with a coarse bounding sphere:**
   - Change `findHazyScenery(scenery)` to return an array of `{ extent: THREE.Sphere, pieces: Array<{ piece, extent, castsShadow }> }` — one group entry per top-level scenery group (each reach group, `structures`, etc.), where the group's `extent` is the union of its pieces' bounding spheres.
   - Pre-compute `castsShadow = Boolean(piece.castShadow)` once when indexing.

2. **Exact frustum + forward-fog culling with reflection & shadow safety (`src/main.js` & `src/water.js`):**
   - Hoist scratch objects in `main.js`:
     - `const cameraAhead = new THREE.Vector3();`
     - `const viewProjection = new THREE.Matrix4();`
     - `const viewFrustum = new THREE.Frustum();`
   - Define `SHADOW_KEEP_RADIUS = 140` (covers `sun.shadow.camera`'s 130 m reach toward the sun from `boat`, ensuring long `golden-hour` 11° shadows and tall `afternoon` structures behind the camera never pop).
   - Update `hideHazyScenery(viewCamera, maxDistance = scene.fog.far, shadowFocus = null)`:
     1. Ensure `viewCamera.updateMatrixWorld()` and compute `viewProjection.multiplyMatrices(viewCamera.projectionMatrix, viewCamera.matrixWorldInverse)` and `viewFrustum.setFromProjectionMatrix(viewProjection)`.
     2. Compute `viewCamera.getWorldDirection(cameraAhead)` and `limit = maxDistance + viewCamera.position.dot(cameraAhead)`.
     3. For each top-level group:
        - Test whether the group is wholly outside the forward fog plane (`group.extent.center.dot(cameraAhead) - group.extent.radius >= limit`) OR wholly outside `viewFrustum` (and, if `shadowFocus` is set, outside `SHADOW_KEEP_RADIUS + group.extent.radius` of `shadowFocus` in XZ).
        - If the whole group is culled: if `!group.wasHidden`, set `piece.visible = false` for its pieces and set `group.wasHidden = true` (zero work on distant reaches on subsequent frames).
        - Otherwise, set `group.wasHidden = false` and test each piece:
          - `inFog = piece.extent.center.dot(cameraAhead) - piece.extent.radius < limit`
          - `inView = inFog && viewFrustum.intersectsSphere(piece.extent)`
          - `inShadow = shadowFocus !== null && piece.castsShadow && distSqXZ(piece.extent.center, shadowFocus) < (SHADOW_KEEP_RADIUS + piece.extent.radius) ** 2`
          - `piece.visible = inView || inShadow`
     - *Note:* `createLandscape()`'s top-level group includes `createSurround()` (spanning the full map), so that group's union sphere always passes the coarse check and falls through to its ~30–50 per-piece checks as expected; all reach groups (`radnor-reach`, `eel-pie-reach`, etc.) have tight bounds and skip in 1 check when out of view.
   - **Reflection pass integration (`src/water.js`):**
     - In `reflection.update(scene, viewer, hidden, beforeRender)`: invoke `beforeRender?.(camera)` right after `camera.updateMatrixWorld()` and `camera.projectionMatrix.copy(viewer.projectionMatrix)`, and **before** `clipBelowSurface()`. Calling it before `clipBelowSurface()` avoids extracting a severely tilted oblique far plane from the clipped projection matrix (Three.js still applies the oblique near/far clip per mesh during `renderer.render()`).
     - In `water.update({ scene, camera, boat, time, hidden, beforeReflection })`: forward `beforeReflection` to `reflection.update(...)`.
     - In `src/main.js` `frame()`:
       ```js
       water.update({
         scene,
         camera,
         boat,
         time,
         hidden: unreflected,
         beforeReflection: (reflectionCamera) =>
           hideHazyScenery(reflectionCamera, scene.fog.far * REFLECTION_HAZE_SHARE),
       });
       hideHazyScenery(camera, scene.fog.far, boat);
       renderer.render(scene, camera);
       ```
     - Because the reflection pass culls against the actual mirrored `reflectionCamera` (with `shadowFocus = null`, since `shadowMap.autoUpdate` is false during reflections), tall objects above the main camera's top edge are never wrongly clipped from reflections, and objects behind the camera are culled in both passes while shadows behind the camera within 140 m of the boat remain intact!
   - **Note on `boat` as `Vector3`:** `boat` is a plain `{ x, y, z }` object, so compute `const dx = c.x - shadowFocus.x; const dz = c.z - shadowFocus.z; dx * dx + dz * dz < r * r` in 2D XZ (even faster and avoids any `Vector3` allocation).

---

### 1.5 Remove `discard` From `layeredScenery` to Restore Early-Z

#### Root Cause
`src/layered-scenery.js` merges `FrontSide` and `DoubleSide` meshes into one `DoubleSide` material and packs a 1-bit `isFrontOnly` flag into `tint.w`, then executes `if (vLayer.w > 0.5 && !gl_FrontFacing) discard;` in the fragment shader. Any `discard` in a fragment shader forces the GPU to disable Early-Z / Hi-Z depth rejection for the entire mesh.

#### Design
In `src/layered-scenery.js`:
1. **Separate `FrontSide` and `DoubleSide` pieces:**
   - In `describeSurface()`, store `layer: map ? images.indexOf(map.image) + 1 : 0` (no `* 2 + sideBit` encoding) and `isTwoSided: material.side === THREE.DoubleSide`.
   - Raise `MOST_LAYERS` from `128` to `255` (since `tint.w` now uses all 8 bits for the layer index).
   - In `gatherInSteps()`, key `pieces` by `${baseKey}:${surface.isTwoSided ? "double" : "front"}` (recording `isTwoSided` and `castsShadow` alongside each `corners` buffer).
   - Create `frontMaterial = createMaterial(layers, { side: THREE.FrontSide, shadowSide: THREE.DoubleSide, ...settings })` (preserving double-sided shadow casting for open single-sided surfaces facing the sun while keeping `FrontSide` and Early-Z in the colour pass), and only create `doubleMaterial = createMaterial(layers, { side: THREE.DoubleSide, ...settings })` if any piece has `isTwoSided === true`. Both materials share the exact same `DataArrayTexture` `layers`.
2. **Simplify `readLayers(shader)`:**
   - Vertex shader:
     ```glsl
     vFinish = finish;
     vLayer = vec3(uv, floor(tint.w * 255.0 + 0.5));
     ```
   - Fragment shader (`map_fragment`):
     ```glsl
     diffuseColor *= texture(layers, vec3(vLayer.xy, floor(vLayer.z + 0.5)));
     ```
   - Zero `discard` instructions in all non-`alphaTest` (non-ground) `layeredScenery` shaders! (Ground meshes keep `alphaTest: 0.5` for river cutouts.)
   - Draw-call impact: at most 1–2 extra draw calls per reach (only for pieces that actually contain `DoubleSide` triangles), while restoring Early-Z across 100% of static scenery.

---

### 1.6 Bake Procedural Sky Clouds to an Equirectangular Texture

#### Root Cause
`src/sky.js` evaluates `clouds(p)` (5-octave 2D value noise) three times per pixel (`clouds(p)` for density, `clouds(p)` again and `clouds(p + sunward)` for relief = 15 noise octaves total!) for every sky pixel on every frame, even though clouds drift at `time * 0.006`.

#### Design
In `src/sky.js`:
1. **Bake only the clouds, keep `skyColor(dir)` analytic per pixel:**
   - `skyColor(dir)` is only 4 cheap ALU ops, whereas baking the `pow(sun, 900.0)` sun disc into a `512 × 256` texture would cause visible pixelation under zoomed cameras (`trackside` 7° FOV, `weir` gantry 3.5° FOV).
   - Keeping `skyColor(dir)` in the dome shader preserves an infinite-resolution sun disc, glow, and horizon gradient while baking 100% of the expensive procedural cloud FBM.
2. **Cloud render target (`512 × 256`, `UnsignedByteType` RGBA8 — 0.5 MB VRAM):**
   - Create a `THREE.WebGLRenderTarget(512, 256, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })`.
   - Set `cloudTarget.texture.wrapS = THREE.RepeatWrapping`, `cloudTarget.texture.wrapT = THREE.ClampToEdgeWrapping`.
3. **Cloud bake pass:**
   - Render a fullscreen quad (`cloudBakeScene` + `cloudBakeCamera`) mapping `vUv` to the cloud-bearing upper hemisphere:
     - `float azimuth = vUv.x * 6.2831853;` (`0` to `2π`)
     - `float elevation = mix(0.015, 1.5707963, vUv.y);`
     - `vec3 dir = vec3(cos(elevation) * sin(azimuth), sin(elevation), cos(elevation) * cos(azimuth));`
   - Cache `float c = clouds(p);` so `clouds` is evaluated twice instead of three times:
     ```glsl
     float c = clouds(p);
     float density = smoothstep(cloudEdges.x, cloudEdges.y, c);
     vec2 sunward = normalize(sunDirection.xz) * 0.206;
     float lit = clamp(0.62 + (c - clouds(p + sunward)) * cloudRelief, 0.3, 1.15);
     float alpha = density * smoothstep(0.015, 0.2, dir.y) * 0.9;
     gl_FragColor = vec4(lit / 1.2, alpha, 0.0, 1.0);
     ```
   - Define `CLOUD_BAKE_INTERVAL = 0.25` (seconds — 4 Hz refresh; at drift `0.006`, 0.25 s shifts cloud coordinates by `0.0015`, sub-pixel).
   - In `apply(condition)`: bake at `time = 0` before calling `refreshEnvironment()`, then set `lastBakeTime = -Infinity` so the next `update(camera, focus, time)` always bakes at the live `time` even when `time < 0.25`.
   - In `update(camera, focus, time)`: re-bake whenever `Math.abs(time - lastBakeTime) >= CLOUD_BAKE_INTERVAL`, saving and restoring `renderer.getRenderTarget()` around the bake.
4. **Dome shader:**
   - Evaluates `vec3 color = skyColor(dir);` analytically, then when `dir.y > 0.015`:
     ```glsl
     float u = fract(atan(dir.x, dir.z) / 6.2831853);
     float v = clamp((asin(clamp(dir.y, -1.0, 1.0)) - 0.015) / 1.5557963, 0.0, 1.0);
     vec2 cloud = texture2D(cloudMap, vec2(u, v)).rg;
     color = mix(color, cloudColor * (cloud.r * 1.2), cloud.g);
     ```
   - Applies `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` identically to before.
   - `environmentScene` uses a clone of this dome, so `PMREMGenerator.fromScene(environmentScene, ...)` works identically and faster. `sky.glsl` (`skyColor(dir)`) is unchanged.

---

### 1.7 Cap Wake Catch-Up & Render Opaque Water After Opaque Scenery

#### Root Cause
1. In `src/water.js`, `wake.update(boat, dt, craft)` clamps `pending` to `SIM_STEP * 4` and runs up to **4 consecutive `640×640` HalfFloat passes** in a single frame when frame rate drops, creating a GPU death spiral on slower laptops.
2. Tidal and calm water meshes are added to the scene before all scenery (`main.js:112`), so Three.js can draw water *before* opaque banks, piers, bridges, and hulls, causing the heavy water fragment shader to shade pixels that are later occluded.

#### Design
1. **Cap wake steps (`src/water.js`):**
   - In `wake.update(boat, dt, craft, { maxSteps = 2 } = {})`:
     ```js
     pending += dt;
     const steps = Math.min(Math.floor(pending / SIM_STEP), maxSteps);
     if (!steps) return;
     pending = Math.min(pending - steps * SIM_STEP, SIM_STEP * 0.99);
     ```
   - Clamping only the *leftover* remainder (rather than clamping `pending` before `Math.floor`) preserves exact 60 Hz simulation under slight rAF jitter and full real-time wake speed down to 30 fps, while capping severe < 20 fps frames at 2 steps instead of 4.
2. **Draw opaque water after opaque scenery (`src/water.js`):**
   - Set `mesh.renderOrder = 1` inside both `createTidalSurface()` and `createFlatSurface()` (Three.js does not inherit `renderOrder` from a `Group` to its child `Mesh`es), covering all opaque water surfaces (`tidal` reach meshes, `beyondWater`, `upperWater`, and calm `lockPools`).
   - Keep `createCascade()` at `renderOrder = 1` (it has `transparent: true`, so Three.js always renders it in the transparent pass *after* all opaque objects including water).
   - All opaque scenery (`renderOrder = 0`: ground, banks, bridges, buildings, boats, trees) now renders first and populates the depth buffer, allowing hardware Early-Z to skip water fragment shading behind occluded geometry.

---

## Implementation Order

Implement and verify each workstream cleanly in sequence so any regression is immediately isolated:

1. **1.5 (`layered-scenery.js`)** — Split `FrontSide` vs `DoubleSide` meshes and remove `discard` from `readLayers` (must land before 1.1 so `tint.w` holds raw layer indices).
2. **1.1 (`ground.js`, `layered-scenery.js`, `util.js`, `landscape.js`, `reach-scenery.js`, `petersham-meadows.js`)** — Direct CPU-sheet ground batching and `willReadFrequently` for ≤ 512 px `canvasTexture` & `petersham-meadows` raster.
3. **1.2 (`reach-builder.js`, `main.js`)** — Distance-bounded `work()`, `PRELOAD_MARGIN`, unblock `adaptQuality()`.
4. **1.3 (`main.js`)** — Disable 4× MSAA when `devicePixelRatio >= 1.5`.
5. **1.4 (`main.js`, `water.js`)** — Frustum + fog + reach-level culling with `beforeReflection` callback (before `clipBelowSurface()`) and 140 m `shadowFocus` keep-zone.
6. **1.6 (`sky.js`)** — Equirectangular 512×256 RGBA8 cloud bake target refreshed at 4 Hz with per-pixel analytic `skyColor(dir)`.
7. **1.7 (`water.js`, `main.js`)** — Cap wake catch-up steps and set opaque water `renderOrder = 1`.

---

## Verification Plan

1. **Lint, format, and type check:** Run `./lfc.sh` on all modified files.
2. **Regression check (`tools/world-check.html`):** Run the world check in headless Chromium and confirm zero unexpected diffs in clearance, current, ground (`isBatched: false`), plants, and routes.
3. **Visual fidelity check:** Capture screenshots at `weir-start`, `swan-island`, `eel-pie`, `ham-house`, `richmond-bridge`, and `richmond-lock` across all 3 sky conditions (sunny, overcast, dusk) before and after Phase 1:
   - Verify no seams or vertical-flip artefacts on ground tiles.
   - Verify no missing shadows from objects behind the camera near the boat.
   - Verify no clipped reflections of tall buildings/trees in the water.
   - Verify sky dome, sun disc/glow, clouds, and water reflections match visually.
4. **Performance verification (re-run Chromium profiler):**
   - Confirm `getImageData` total time drops from **8.74 s → 134 ms** at boot (**-98.5%**) and **11.33 s → 328 ms** across all 7 reaches (**-97.1%**).
   - Confirm `radnor-ground` and `eel-pie-ground` single-step spikes drop from **6.26 s / 3.53 s** to **< 10 ms**.
   - Confirm at `weir-start`, only `radnor` is built (not `eel-pie`..`richmond-riverside`), and `adaptQuality()` is active.
   - Confirm visible meshes drop from **220–238 / 342** down to **< 80** at every viewpoint.
   - Confirm zero `discard` instructions in non-`alphaTest` (non-ground) `layeredScenery` shaders.
   - Confirm frame rate improvement on a real HiDPI laptop browser (measuring FPS at `weir-start`, `swan-island`, and `richmond-bridge`).
