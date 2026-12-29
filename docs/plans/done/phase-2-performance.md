# Phase 2 Performance Improvements: Integrated-GPU 60 FPS Overhaul

**Status:** Done.

Implementation design and plan for Phase 2 of [docs/reviews/performance-architecture-review.md](../../reviews/performance-architecture-review.md), building on the completed Phase 1 baseline ([docs/plans/done/phase-1-performance.md](phase-1-performance.md)).

## Goals & Scope

Phase 1 eliminated `getImageData` GPU→CPU readback stalls, bounded background reach building to the view horizon, fixed frustum + fog culling, restored Early-Z on `layeredScenery`, baked sky clouds, and capped wake catch-up. However, per-frame GPU load on integrated-GPU laptops is still dominated by **1.26–1.44M triangles/frame** in main + reflection passes (mostly full-density foliage cards with zero LOD), expensive planar reflections, oversized `512×512` `layeredScenery` texture arrays, a single-lever resolution scaler in `adaptQuality()`, and remaining 70–320 ms single-step build hitches.

Phase 2 targets smooth **60 fps** on high-end non-gaming (HiDPI integrated-GPU) laptops and eliminates the remaining background-build hitches, **without regressing visual realism, river physics, or `tools/world-check.html` baselines**:

| # | Workstream | Primary Targets | Expected Impact |
| --- | --- | --- | --- |
| 2.1 | 3-tier foliage LOD with 150 m spatial cells | `src/planting.js`, `src/plant-batches.js`, `src/landscape.js`, `src/reach-scenery.js`, `src/main.js`, `src/util.js` | Cuts visible foliage triangles and alpha-test overdraw by ~70–85% |
| 2.2 | Simplified planar reflection pass | `src/water.js`, `src/main.js` | Cuts reflection pass triangles by >80% (LOD 2 trees) and pixels by 36% (`512 px` cap) |
| 2.3 | Tiered `adaptQuality()` | `src/main.js`, `src/water.js`, `src/sky.js` | Degrades reflection cadence/res, shadow res/cadence, and LOD distance before lowering viewport resolution |
| 2.4 | Resolution-bucketed `layeredScenery` textures (`256` & `512`) | `src/layered-scenery.js` | Cuts reach scenery texture VRAM and upload/mipmap cost by ~60–75% with zero extra draw calls |
| 2.5 | Fine-grained reach-builder yields & paced GPU uploads | `src/ground.js`, `src/layered-scenery.js`, `src/radnor.js`, `src/richmond-riverside.js`, `src/main.js`, `src/reach-builder.js` | Eliminates remaining 70–320 ms single-step CPU stalls and reach-reveal GPU hitches |

### Explicitly Out of Scope (Deferred to Phase 3)

Phase 3 ("True O(1) World Architecture") is intentionally kept as a separate design doc to be authored after Phase 2 lands, because it builds on Phase 2's refactored `layered-scenery.js`, `plant-batches.js`, `water.js`, and `reach-builder.js` and integrates with existing plans ([pre-baked-fields.md](../pre-baked-fields.md), [tiled-world.md](../tiled-world.md)):

- Reach unloading (`dispose()`) and rolling `fieldTiles` slot pool (48–64 layers).
- Decoupling per-reach ground painting & bank tracing (removing global `painting` array).
- Per-reach pre-baked clearance & river-flow fields.
- Lazy per-reach script/chunk loading and production bundling (`esbuild`).
- Web Worker procedural reach builder.
- Cross-reach sharing of `ordinary-buildings` / `building-kit` textures (would either break PRNG determinism or couple reaches together and complicate Phase 3 per-reach disposal).

---

## Detailed Design

### 2.1 Three-Tier Foliage LOD (`src/planting.js`, `src/plant-batches.js`, `src/landscape.js`, `src/reach-scenery.js`, `src/main.js`, `src/util.js`)

#### Root Cause
- Trees in `src/planting.js` use 46–190 crossed alpha-tested foliage cards (`oak`: 88 cards / ~580 verts, `ash`: 80 cards, `poplar`: 84 cards, `willow`: 80 cards, `cedar`: 190 cards / ~1,160 verts). Every tree renders at full card count all the way out to `fog.far` (~1,050 m) in both the main pass and the planar reflection pass.
- `plantBatches.gather()` groups plants into coarse cells (`300 m` in `weir`, `quarterAt` ≈ `450 m` quadrants in lower reaches). A 450 m batch cannot switch LOD tightly because near and far trees share one bounding sphere.

#### Design

1. **Generate LOD 1 and LOD 2 models per species (`src/planting.js`):**
   - Keep `createSpecies(chance)`'s existing LOD 0 `model` construction **100% unchanged** so `chance()` draws remain identical and `tools/world-check.html` (`Plants` & `Banks` hashes) stays bit-for-bit identical.
   - After constructing the species map with `chance`, attach `lod1` and `lod2` `BufferGeometry`s to each species' `model.userData.lods = [lod1, lod2]` using a **separate deterministic PRNG** (`util.seededRandom(773)`).
   - **LOD 1 (mid-range, 150–380 m, and nearby planar reflections < 200 m):** ~14–26 larger cards matching each species' exact `centre`, `radius`, `tall`, `taper`, `lumps`, and `tile` (plus a single open-ended 4-sided trunk rod where applicable — passing `openEnded = true` to avoid wasted cap triangles, ~24 verts instead of 48), cutting vertex count & overdraw by ~78–85% while remaining visually indistinguishable from LOD 0 beyond 150 m:
     - `oak`: 18 cards (`size: 0.48`), 1 open-ended trunk rod (~132 verts vs ~580)
     - `ash`: 16 cards (`size: 0.44`, `TILE.twigs`), 1 open-ended trunk rod (~120 verts vs ~530)
     - `poplar`: 16 tall narrow cards (`size: 0.28`, `radius: 0.105`, `tall: 0.47`), 1 open-ended trunk rod (~120 verts vs ~520)
     - `pine`: 12 high crown cards (`size: 0.44`, `centre: 0.78`, `tall: 0.2`, `TILE.twigs`), 1 tall open-ended trunk rod (~96 verts vs ~320)
     - `willow`: 8 crown cards (`size: 0.52`) + 10 hanging `TILE.strands` cards (`width: 0.42`) + 1 open-ended trunk rod (~132 verts vs ~530)
     - `cedar`: 26 tapered cards (`size: 0.40`, `taper: 0.5`, `TILE.twigs`), 1 open-ended trunk rod (~180 verts vs ~1,160)
     - `distant`: 8 cards (`size: 0.68`), 1 open-ended trunk rod (~72 verts vs ~140)
     - `shrub`: 8 cards (`size: 0.82`, `TILE.twigs`) (~48 verts vs ~144)
     - `reeds`: reuse LOD 0 (5 cards = 30 verts; already tiny)
   - **LOD 2 (far range > 380 m, and far planar reflections >= 200 m):** 3 crossed vertical cards at 0°/60°/120° + 1 top cap card (4 cards = 24 verts = 8 triangles) plus 1 open-ended 3-sided trunk rod (where applicable, +18 verts = 42 verts total) using the existing foliage atlas (`TILE.leaves` / `TILE.twigs` / `TILE.strands`), preserving each species' silhouette, height/breadth proportions, vertical lighting gradient, and colour tinting:
     - `oak`, `ash`, `poplar`, `pine`, `cedar`, `distant`: 3 crossed crown cards + 1 cap card (+ 1 open-ended 3-sided trunk rod for trees with visible trunks, notably `pine`, `oak`, `ash`) = 24–42 verts (~93–97% reduction from LOD 0).
     - `willow`: 3 crossed `TILE.strands` curtain cards + 1 top `TILE.leaves` crown card = 24 verts.
     - `shrub`, `reeds`: 2 crossed cards = 12 verts (4 triangles).
   - Because LOD 1 and LOD 2 reuse the existing foliage atlas and `plantBatches` shader, this adds **zero new textures** and **zero new WebGL shader programs**.

2. **Zero-extra-draw-call geometry-swapping LOD in `src/plant-batches.js`:**
   - Collect all unique LOD 0 `models` from `meshes`. For each model `m`, resolve its 3-tier list `[m, m.userData.lods?.[0] ?? m, m.userData.lods?.[1] ?? m]`.
   - Pack all unique geometries across all 3 LODs into the single `createModelTexture()` `DataTexture` (the texture grows modestly from ~200 KB to ~240 KB).
   - In `createBatch()`, instead of one `BufferGeometry`, build **`lodGeometries = [geom0, geom1, geom2]`**:
     - Each `geomL` has its own dummy `position` attribute of length `maxCornersAtLodL` (so WebGL only launches `maxCornersAtLodL` vertices per instance!) and its own `plantModel` `InstancedBufferAttribute` pointing to each plant's LOD `L` `(startVertex, cornerCount, isShadowed)` in the shared `models` texture.
     - All three `lodGeometries` are attached to the **same `InstancedMesh`** (`mesh.geometry = lodGeometries[0]`), sharing `mesh.instanceMatrix`, `mesh.instanceColor`, `mesh.boundingSphere`, `mesh.material`, and `mesh.customDepthMaterial`.
     - Store `mesh.userData.plantLod = { geometries: lodGeometries, current: 0 }` on the batch `InstancedMesh`.
   - Export `plantBatches.setLod(mesh, lod)` (no-op if `mesh.geometry === geometries[lod]`) to swap `mesh.geometry`.
   - **Tighter spatial cells (150 m) with string `"col:row"` keys:**
     - `plantBatches.gather` interpolates `cellAt(x, z)` into a string key (`${cellAt(...)}:${sizeClass}`), so returning `` `${Math.floor(x / 150)}:${Math.floor(z / 150)}` `` eliminates magic stride constants (`WEIR_PLANT_STRIDE`) and prevents negative-column collisions if a plant sits slightly outside `bounds.minX`.
     - Use this 150 m grid helper in `src/landscape.js` (replacing `WEIR_PLANT_CELL = 300` and `() => 0` in `addStubPlants`) and in `src/reach-scenery.js` (replacing `quarterAt` for `plantBatches.gather`).
     - A 150 m cell has bounding radius ~106 m, keeping LOD transitions sharp while adding only ~4–8 visible draw calls per frame (well within budget).

3. **Release CPU arrays on all LOD geometries (`src/util.js`):**
   - Update `util.releaseGeometry(mesh)` so that if `mesh.userData.plantLod?.geometries` exists, it iterates every geometry `g` in `geometries`, ensures `if (!g.boundingSphere) g.computeBoundingSphere()`, and attaches `onUpload(dropArray)` to every static attribute on `g` (not just the currently active `mesh.geometry`). Because `onUpload` fires lazily after each geometry is first uploaded to WebGL, none of the LOD buffers are dropped prematurely.

4. **FOV-scaled distance + hysteresis LOD selection (`src/main.js`):**
   - In `findHazyScenery()`, record `plantLod: piece.userData.plantLod ?? null` on each piece entry.
   - Define base thresholds (calibrated for the default `50°` vertical FOV):
     - `LOD1_ENTER = 150`, `LOD1_EXIT = 135` (15 m hysteresis)
     - `LOD2_ENTER = 380`, `LOD2_EXIT = 360` (20 m hysteresis)
     - `REFLECTION_LOD2_DISTANCE = 200` (reflection batches closer than 200 m effective distance use LOD 1 so overhanging willows/ashes/cedars keep dense reflections; batches >= 200 m use LOD 2).
   - **Zoomed-camera protection (`src/cameras.js` 3.5° gantry & trackside cameras):** Copy `camera.fov = viewer.fov` onto the mirrored reflection camera in `src/water.js` (`reflection.update()`) before calling `beforeRender(camera)`. Compute `fovScale = Math.tan(THREE.MathUtils.degToRad(viewCamera.fov * 0.5)) / Math.tan(THREE.MathUtils.degToRad(25))` once per `hideHazyScenery` call (equals `1.0` at `50°`, `~0.066` at `3.5°`) and evaluate thresholds against `effectiveDist = dist * fovScale`. Zoomed-in telephoto views automatically keep distant framed trees at LOD 0/1 in both the main and reflection passes instead of dropping to 4-card impostors.
   - Scale thresholds by the active quality tier's `lodScale` (default `1.0`).
   - During `hideHazyScenery(viewCamera, maxDistance, shadowFocus, { isReflection = false } = {})`:
     - When `piece.visible && plantLod`:
       - Compute surface distance `dist = Math.max(0, viewCamera.position.distanceTo(extent.center) - extent.radius)` and `effectiveDist = dist * fovScale`.
       - If `isReflection`, call `plantBatches.setLod(piece, effectiveDist < REFLECTION_LOD2_DISTANCE * lodScale ? 1 : 2)` without mutating `plantLod.current`.
       - Otherwise (main pass), update `plantLod.current` using the hysteresis thresholds (`0 ↔ 1` and `1 ↔ 2`) against `effectiveDist`, then call `plantBatches.setLod(piece, plantLod.current)`.
     - Shadow casters within `SHADOW_REACH = 48 m` of the boat have `dist` near 0, so they naturally draw at LOD 0 (or LOD 1 if camera is far away on a high view, which is also visually appropriate).

---

### 2.2 Simplified Planar Reflection Pass (`src/water.js`, `src/main.js`)

#### Root Cause
The planar reflection pass renders 80–160 draw calls and 0.85–1.07M triangles every frame into a `640 px` `HalfFloatType` target, even though `water.js` distorts reflections with wave normals and smears them vertically (`spread = vec2(0.0015, 0.009) * smear`).

*Important architectural constraint:* We must **not** use `scene.overrideMaterial` for reflections, because `layeredScenery`, `plantBatches`, and `sky` dome rely on custom `onBeforeCompile` / `ShaderMaterial` shaders that would render untextured/broken under a generic override material.

#### Design
1. **LOD 1/2 foliage in reflections (`src/main.js`):**
   - In `water.update({ ..., beforeReflection })`, pass `{ isReflection: true }` to `hideHazyScenery(reflectionCamera, scene.fog.far * REFLECTION_HAZE_SHARE, null, { isReflection: true })`.
   - Reflection batches within `200 m` use LOD 1 (keeping overhanging riverside willows, ashes, and cedars lush in the water) and batches beyond `200 m` use LOD 2 — cutting reflection foliage triangles by ~85–90%.
2. **Tighter default reflection resolution & cull distance (`src/water.js`, `src/main.js`):**
   - Lower default `MAX_REFLECTION_EDGE` in `src/water.js` from `640` to `512` (36% fewer reflection pixels; indistinguishable after wave ripple distortion + 3-tap vertical smear).
   - Lower `REFLECTION_HAZE_SHARE` in `src/main.js` from `0.85` to `0.75` (still ~790 m in afternoon conditions, where distant reflections have already faded into horizon fog).
   - Add `pontoonWatcher.mesh` to `unreflectedActors` in `src/main.js` (a tiny single figure on the pontoon, matching `footbridgePeople` and `lockPeople`). Keep `lifeboat`, `traffic`, `wildlife`, and all buildings/banks/trees reflected.
3. **Shadow-map safety in `reflection.update()` (`src/water.js`):**
   - In Three.js r159, `WebGLShadowMap.render` runs if `autoUpdate || needsUpdate`. Currently `reflection.update()` only saves/clears `renderer.shadowMap.autoUpdate`. Save, clear, and restore **both** `renderer.shadowMap.autoUpdate` and `renderer.shadowMap.needsUpdate` around the reflection render so a pending main-pass shadow update never executes inside the reflection pass (where `shadowFocus` is `null` and trees are at reflection LOD).
4. **Configurable reflection quality & motion-aware cadence (`src/water.js`):**
   - Cache `lastWidth`, `lastHeight`, `lastQuality` in `water.resize()` so `water.setReflectionQuality({ maxEdge, interval })` can re-apply `reflection.target.setSize(...)` (guarded by `lastWidth > 0`) without requiring a full main-canvas `resize()`.
   - Whenever `reflection.target.setSize()` runs (including inside `setReflectionQuality`), mark `reflectionDirty = true` because Three.js reallocates and blanks the render target.
   - **Motion-aware freshness when `interval > 1`:** Initialize `reflectionDirty = true` on startup and track `lastReflectionPos` (`Vector3`), `lastReflectionQuat` (`Quaternion`), `lastReflectionFov`, `framesSinceReflection`, and `water.invalidateReflection()` (called on `sky.apply`, `showMove()`, `resize()`, and `addReachNow()`).
     - Compare full 3D camera orientation (yaw, pitch, **and** roll — important for `mountOnHull` in `src/cameras.js` which tilts `camera.up` with boat roll) by reusing `viewer.getWorldQuaternion(viewerRotation)`:
       - When `framesSinceReflection < interval`, skip re-rendering the reflection **only if** `!reflectionDirty`, `Math.abs(viewer.fov - lastReflectionFov) <= Math.max(0.15, lastReflectionFov * 0.02)` (absorbing continuous chase-camera FOV damping while catching zooms and 3.5° gantry switches), camera moved `< 1.5 m`, and `Math.abs(lastReflectionQuat.dot(viewerRotation)) > 0.99987` (~1.8° total rotation across any axis).
     - *Moving reflected objects:* At `interval = 2` (Tier 1+ under GPU load only), a 1-frame (16–33 ms) lag on reflected craft is visually masked by ripple distortion and the 3-tap vertical smear; Tier 0 and `#fixed` always render reflections every frame (`interval = 1`).
     - When skipping, keep `reflection.matrix` unchanged (matching the cached reflection image's camera pose).
     - If any threshold is exceeded, render the reflection immediately, update `lastReflectionPos`/`Quat`/`Fov`, and reset `framesSinceReflection = 0`.

---

### 2.3 Tiered `adaptQuality()` (`src/main.js`, `src/water.js`, `src/sky.js`)

#### Root Cause
`adaptQuality()` currently has only one lever: scaling main viewport resolution down by 15% per step. On a laptop that needs 20–30% GPU relief, it immediately blurs the entire viewport even though halving reflection/shadow cost would hold 60 fps at full native sharpness.

#### Design
1. **Shadow quality controls (`src/sky.js`):**
   - Replace `const SHADOW_PIXELS = 2048;` with mutable `let shadowPixels = 2048;`.
   - Update `aimShadows(focus)` to compute `const grid = (SHADOW_REACH * 2) / shadowPixels;` so texel snapping stays exact at both `2048` and `1024`.
   - Expose `sky.setShadowResolution(pixels)`: if `pixels !== shadowPixels`, set `shadowPixels = pixels`, `sun.shadow.mapSize.set(pixels, pixels)`, dispose `sun.shadow.map`, and set `sun.shadow.map = null`.
   - **Timing safety:** `main.js` records `pendingShadowPixels` inside `applyTier()` and applies `sky.setShadowResolution(pendingShadowPixels)` right **after** `water.update()` and right **before** `renderer.render(scene, camera)` (setting `renderer.shadowMap.needsUpdate = true` there). That way `sun.shadow.map` is never `null` during the reflection pass!
2. **Shadow cadence control (`src/main.js`):**
   - Track `shadowInterval` (`1` or `2`), `framesSinceShadow`, `shadowDirty`, and `lastShadowFocus` (`Vector2`).
   - When `shadowInterval === 1` (Tier 0, Tier 1, `#fixed`): keep `renderer.shadowMap.autoUpdate = true` (current behaviour).
   - When `shadowInterval === 2` (Tier 2+): set `renderer.shadowMap.autoUpdate = false`, and right before `renderer.render(scene, camera)` (after `water.update()`) set `renderer.shadowMap.needsUpdate = true` if `framesSinceShadow >= 2 || boatMoved >= 3.0 || shadowDirty` (a `3.0 m` threshold allows 30 Hz shadows to actually save work at 10–12 m/s cruising speed on 25–30 fps laptops, while `showMove()`, sky changes, and shadow resolution changes set `shadowDirty = true`).
3. **Discrete quality tiers (`src/main.js`):**
   Define `QUALITY_TIERS` ordered from highest (`0`) to lowest (`5`):

   | Tier | Reflection `maxEdge` | Reflection `interval` | Shadow `pixels` | Shadow `interval` | Plant `lodScale` | Viewport `scale` |
   | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
   | **0** (default & `#fixed`) | 512 | 1 | 2048 | 1 | 1.00 | 1.00 |
   | **1** | 512 | 2 | 2048 | 1 | 0.85 | 1.00 |
   | **2** | 384 | 2 | 1024 | 2 | 0.70 | 1.00 |
   | **3** | 384 | 2 | 1024 | 2 | 0.70 | 0.85 |
   | **4** | 384 | 2 | 1024 | 2 | 0.60 | 0.70 |
   | **5** | 320 | 2 | 1024 | 2 | 0.55 | 0.55 (0.45 non-HiDPI) |

   - **Effective DPR floor preserved:** On `isHiDpi` (`devicePixelRatio >= 2`, where 4× MSAA is off), `applyTier(tierIndex)` clamps `viewportScale` to `Math.max(tier.scale, 1 / baseRatio)` so effective DPR never drops below `1.0` without MSAA. (On 2× DPR, `1 / 2 = 0.5`, so Tiers 3–5 still provide meaningful fill-rate relief down to 1.0× native CSS resolution.)
   - **Targeted buffer updates:** Switching between Tier 0 and Tier 1 does **not** call `resize()` (zero canvas flash or framebuffer reallocation). Only when `viewportScale` changes does `applyTier()` call `resize()`; reflection `maxEdge` changes only resize the reflection target; shadow `pixels` changes only reallocate the shadow map.
   - **Split downshift thresholds & preserved anti-oscillation / 30 fps cap detection:**
     - Check every `2.5 s` after the `5 s` warm-up (`WARM_UP_SECONDS`), skipping frames where `didBuildLastFrame` was true.
     - Use two downshift thresholds so the controller chases **60 fps** (the hardware acceptance target) using the full-sharpness tiers while deliberately preserving native sharpness between `18.5 ms` and `24 ms` at Tier 2 rather than blurring the viewport:
       - **Full-sharpness tiers (`tierIndex < 2`, i.e., Tier 0 → 1 → 2):** downshift when `frameAverage > slowFrameFull` (default **`18.5 ms`**, ~54 fps).
       - **Viewport-scaling tiers (`tierIndex >= 2`, i.e., Tier 2 → 3 → 4 → 5):** downshift when `frameAverage > slowFrameBlur` (default **`24 ms`**, ~42 fps), avoiding viewport blur for minor dips.
     - Step up (`tierIndex - 1`) when `frameAverage < 13.5 ms` (headroom on high-refresh displays).
     - `bestAllowedTier` (analogous to `qualityCeiling`): if stepping up to a better tier proves too slow on a subsequent check, clamp `bestAllowedTier` so it won't oscillate.
     - `descent` (30 fps cap detector): only infer a platform frame-rate cap once viewport scaling has actually been tried (`quality <= descent.quality - 0.25`, so fill-rate-bound GPUs always try Tiers 3–5 before restoring). If that yields `< 10%` frame-time reduction (`frameAverage > descent.frameAverage * 0.9`), restore `descent.tierIndex` and raise both `slowFrameFull` and `slowFrameBlur` to `Math.max(threshold, descent.frameAverage * 1.3)`.

---

### 2.4 Resolution-Bucketed `layeredScenery` Textures (`src/layered-scenery.js`)

#### Root Cause
In `src/layered-scenery.js`, `gatherInSteps(objects, { size = 512 })` packs **all** textures `<= 512 px` into a single `512×512` `DataArrayTexture`. Most reach textures are `128×128` or `256×256` (`ordinary-buildings.js` facades & roofs, `banks.js` mud, `building-kit.js` brick/render/slate/plaster/boards, `petersham-coffee.js`, `river-lane.js`). Tiling a `256×256` texture into a `512×512` layer uses **4× VRAM** (1.33 MB vs 341 KB with mipmaps) and **4× pixel-copy & mipmap-upload time**.

#### Design
1. **Two resolution buckets inside the same `layeredScenery` shader (zero extra draw calls):**
   - Define `SMALL_LAYER_SIZE = 256` (and default `size = 512`), computing `const smallSize = Math.min(SMALL_LAYER_SIZE, size);` so callers passing `size < 256` never upscale.
   - Partition unique `images` in `gatherInSteps` into:
     - `smallImages`: `Math.max(image.width, image.height) <= smallSize` (packed into `layersSmall`, `smallSize × smallSize` `DataArrayTexture`).
     - `largeImages`: `Math.max(image.width, image.height) > smallSize` (packed into `layersLarge`, `size × size` `DataArrayTexture`).
   - Guard `if (smallImages.length + largeImages.length >= MOST_LAYERS) throw ...;` (same 255-texture limit since layer `0` is untextured).
   - **Shared 1×1×1 dummy texture for empty buckets:** Create one module-level `DUMMY_LAYER = new THREE.DataArrayTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 1); DUMMY_LAYER.needsUpdate = true;` (`LinearFilter`, `generateMipmaps = false`, **no** `releaseAfterUpload`, and **excluded** from `material.userData.textures`). When `images.length === 0`, `createLayers` returns `DUMMY_LAYER` directly instead of creating a zero-depth `DataArrayTexture`.
   - **Layer index encoding in `tint.w` (0..255):**
     - `0`: untextured (shader skips texture lookup completely — no wasted white layer!).
     - `1 .. smallCount`: sample `layersSmall` at slice `layer - 1.0`.
     - `smallCount + 1 .. smallCount + largeCount`: sample `layers` at slice `layer - 1.0 - smallCount`.
   - **UV scaling in `describeSurface()`:**
     - Scale UVs by `map.image.width / bucketSize` and `map.image.height / bucketSize`, where `bucketSize` is `smallSize` (256) for `smallImages` and `size` (512) for `largeImages`.
     - `createLayers(images, bucketSize)` tiles smaller images (e.g. `128×128` or `256×128`) into `bucketSize × bucketSize` just as before, without prepending a dummy white layer.
   - **Shader & program cache key in `createMaterial` / `readLayers`:**
     - Set `material.customProgramCacheKey = () => (isBucketed ? "layered-bucketed" : "layered-single");` so Three.js r159 never collides the single-sampler ground shader with the bucketed scenery shader (even if `settings` match, e.g. `alphaTest: 0.5`).
     - For `createGroundMesh()` (`isBucketed: false`): unchanged single `sampler2DArray layers` lookup (`diffuseColor *= texture(layers, vec3(vLayer.xy, floor(vLayer.z + 0.5)));`), zero extra uniform or branch.
     - For `gatherInSteps()` (`isBucketed: true`): bind `layersSmall`, `layers`, and `uniform float smallCount;`. Compute screen-space UV derivatives **outside** the divergent `if` branches (in uniform control flow) and use `textureGrad()` inside the branches to prevent mipmap-selection artifacts at material seams:
       ```glsl
       float layer = floor(vLayer.z + 0.5);
       vec2 dUdx = dFdx(vLayer.xy);
       vec2 dUdy = dFdy(vLayer.xy);
       if (layer > 0.5) {
         if (layer <= smallCount + 0.5) {
           diffuseColor *= textureGrad(layersSmall, vec3(vLayer.xy, layer - 1.0), dUdx, dUdy);
         } else {
           diffuseColor *= textureGrad(layers, vec3(vLayer.xy, layer - 1.0 - smallCount), dUdx, dUdy);
         }
       }
       ```
   - **Why this beats cross-reach global texture sharing:**
     - Cuts reach scenery texture VRAM and GPU mipmap upload time by **~60–75%**.
     - Adds **zero extra draw calls** and **zero extra WebGL shader programs** (1 shared bucketed shader for all reaches).
     - Preserves 100% per-reach self-containment so Phase 3 can `dispose()` any unloaded reach cleanly.
     - Preserves PRNG streams and `tools/world-check.html` hashes 100%.

---

### 2.5 Fine-Grained Reach-Builder Yields & Paced GPU Uploads (`src/ground.js`, `src/layered-scenery.js`, `src/radnor.js`, `src/richmond-riverside.js`, `src/main.js`, `src/reach-builder.js`)

#### Root Cause
Even after Phase 1 removed `getImageData` stalls, four synchronous bottlenecks remain during background reach streaming:
1. `createPlainSquares()` in `src/ground.js` runs up to **319 ms** (`petersham`) in one un-yielded call.
2. `findCopies()` / `toGeometry()` in `src/layered-scenery.js` run **140–181 ms** per reach in one un-yielded step.
3. `radnor.js` (83 ms) and `richmond-riverside.js` (69 ms) return an array from `buildLandmarks` instead of yielding per landmark / sub-section.
4. `addReach(scenery)` uploads all textures (including `generateMipmaps` for ground + scenery + plant `DataArrayTexture`s) and compiles all shaders for an entire reach in a single frame.

#### Design
1. **Chunked & faster `createPlainSquaresInSteps` (`src/ground.js`):**
   - Convert `createPlainSquares(squares, bounds, painting)` into a generator `createPlainSquaresInSteps(squares, bounds, painting)` that yields after `sampleColors(bounds, painting)` and yields every **8 squares** while building the mesh arrays.
   - Also optimize `sampleColors()` by precomputing a 256-entry sRGB→linear `Float32Array` LUT (eliminating 16 `THREE.Color` / `subarray` / `setRGB` calls per vertex), writing directly into `colors`, and calling `releaseCanvas(canvas)` right after `getImageData` (cutting total CPU time on `petersham` from ~319 ms to ~30 ms on top of chunked yielding).
   - Use `yield* createPlainSquaresInSteps(...)` in `layBatchedGround()`.
   - Keep `createPlainSquares` as a thin `util.finishSteps(createPlainSquaresInSteps(...))` wrapper for `layGround()` (`world-check.html`).
2. **Chunked `findCopiesInSteps` & `toGeometryInSteps` (`src/layered-scenery.js`):**
   - Convert `findCopies(corners)` into `function* findCopiesInSteps(corners)` yielding every **20,000 corners** (`CORNERS_PER_STEP = 20000`) inside the deduplication loop.
   - Convert `toGeometry(corners)` into `function* toGeometryInSteps(corners)` calling `yield* findCopiesInSteps(corners)` and yielding after packing each attribute (`position`, `normal`, `uv`, `tint`, `finish`, `index`).
   - Call `yield* toGeometryInSteps(corners)` inside `gatherInSteps()`.
   - `gather()` continues calling `finishSteps(gatherInSteps(...))` transparently.
3. **Generator `buildLandmarks` (`src/radnor.js`, `src/richmond-riverside.js`):**
   - `src/radnor.js`: change `buildLandmarks: () => [...]` to `*buildLandmarks()` yielding each of the 6 landmark builders one at a time.
   - `src/richmond-riverside.js`: change `function buildFront()` to `function* buildFront()` yielding `undefined` across both halves of `buildFront()` (1–2 yields among the 13 building calls in lines 804–818, plus after `promenade(bridge, ...)`, `lawnVisitors()`, `promenade(pier, ...)`, the `villas` loop, `twickenhamDetails(kit)`, `richmondApproaches.build(kit)`, `cholmondeley.build(kit)`, `richmondBackChannel.build(kit)`, `kit.addMeshes()`) and finally `yield kit.group`.
   - `src/reach-scenery.js` already iterates `for (const landmark of design.buildLandmarks()) { if (landmark) built.push(landmark); yield; }`, so yielding `undefined` between sections works out of the box.
4. **Paced GPU texture upload & shader compile queue (`src/main.js`, `src/reach-builder.js`):**
   - *Scope note:* `renderer.initTexture()` uploads textures and runs `generateMipmaps` (the dominant GPU hitch per reach), and `renderer.compile()` compiles shaders; Three.js still uploads VBO/IBO `bufferData` lazily on the first rendered frame (to be measured in the streaming-window gate rather than assumed negligible). Staging textures + shader compiles spreads the heaviest GPU upload work while keeping reach reveal atomic.
   - Update `reachBuilder` so `addScenery(scenery, { immediate })` tells `main.js` whether the reach was finished synchronously (`finishNear` / `finishAll`, wrapping `isImmediate = true` in `try { ... } finally { isImmediate = false; }`) or incrementally via `work()` (`immediate = false`).
   - When `immediate = true`: call `addReachNow(scenery)` (adds to `scene`, compiles, flushes, updates `hazyScenery`, calls `water.invalidateReflection?.()`, releases geometry).
   - When `immediate = false`: push a staging entry `{ scenery, textures, meshes, texIndex: 0, meshIndex: 0 }` onto `pendingUploads`:
     - Collect unique GPU textures on `scenery` (checking `material.map` and `material.userData.textures` set by `layeredScenery` & `plantBatches`), filtering out any texture already recorded in a `WeakSet` (`uploadedTextures`) so shared textures like `foliage.map` are never re-queued.
     - Deduplicate `meshes` by unique `material` (keeping 1 representative mesh per unique material, ~4–8 per reach instead of compiling 40+ plant batches that share the same material).
     - In `buildReachesAhead(elapsed)`:
       - **Always process `pendingUploads` first**, *before* checking `reachBuilder.isFinished()` (so the last reach is never abandoned when `reachBuilder.isFinished()` flips `true`!).
       - Upload **1 texture per frame** via `renderer.initTexture(tex)` (recording it in `uploadedTextures`), OR once textures are uploaded, compile up to **2 representative meshes per frame** via `renderer.compile(mesh, camera, scene)` for `[reflectionStandIn, null]`, followed by `renderer.setRenderTarget(null)` and `renderer.getContext().flush()`.
       - When all textures and representative meshes of that staging entry are uploaded/compiled, add `scenery` to `scene` + `hazyScenery` atomically in one frame, call `water.invalidateReflection?.()`, and call `releaseGeometry`.
       - Dispose `reflectionStandIn` (and null-guard it) **only** when `reachBuilder.isFinished() && !pendingUploads.length`.
     - **Synchronous flush on sight / teleport:**
       - In `finishReachesInSight()`, also check whether any `pendingUploads` entry's `scenery.userData.bounds` is within `buildingReach()` of `boat` and flush it immediately (returning `true` so `didBuildLastFrame` is set).
       - In `travelTo(place)`, flush `pendingUploads` before calling `goTo(place)` so the player never teleports into a staged-but-unadded reach.

---

## Implementation Order

Each step is independently runnable and testable at every commit:

1. **Step 1 (2.4):** Resolution-bucketed `layeredScenery` textures (`src/layered-scenery.js`) + `material.userData.textures` tagging.
2. **Step 2 (2.5):** Chunked `createPlainSquaresInSteps` (`src/ground.js`), `findCopiesInSteps`/`toGeometryInSteps` (`src/layered-scenery.js`), generator `buildLandmarks` (`src/radnor.js`, `src/richmond-riverside.js`), and paced GPU upload queue (`src/reach-builder.js`, `src/main.js`, guarding `water.invalidateReflection?.()` until Step 4 adds it).
3. **Step 3 (2.1):** 3-tier foliage LOD (`src/planting.js`, `src/plant-batches.js`, `src/landscape.js`, `src/reach-scenery.js`, `src/util.js`, `src/main.js`).
4. **Step 4 (2.2):** Simplified planar reflection pass (`src/water.js`, `src/main.js`, exposing `water.invalidateReflection()`).
5. **Step 5 (2.3):** Tiered `adaptQuality()` (`src/sky.js`, `src/water.js`, `src/main.js`).

---

## Verification & Acceptance Criteria

### Automated & Regression Checks
1. **Lint, format & type check:** `./lfc.sh` passes with zero warnings/errors on all modified files; `git diff --check` is clean.
2. **Plant-parity check & `tools/world-check.html`:**
   - All non-plant sections (32/34, including `Banks`, `Ground`, `Structures`, `Routes`, and `Clearance`) must match the Phase 1 baseline bit-for-bit.
   - Because `world-check.js` runs `createLandscape({ isBatched: false })` which still batches lower-reach and stub plants via `plantBatches.gather()`, switching those cells from `quarterAt` to a 150 m grid changes `max(corners)` of some lower-reach batch dummy geometries, producing an expected diff in `"Plants of each kind"` and `"Plants"` for lower-reach blocks only.
   - **Pre-rebaseline parity gate:** Before accepting the re-baseline of those two sections, run an automated check comparing every individual plant instance across all reaches by `(stable species/LOD0 model geometry hash, 16-element matrix, RGB color)` sorted canonically before vs after the 150 m grid change — total count and every transform/color/species must match 100%.

### Automated Headless Benchmarks (Chromium 1280×720 SwiftShader)
Run a reproducible Playwright/Chromium measurement script across `weir`, `eel-pie`, `ham-house`, `richmond-bridge`, and `richmond-lock` (in `afternoon`, `overcast`, and `golden-hour`):
- **Triangles/frame (main + reflection combined, excl. shadows):** Cut combined triangles by **~40–50%** across viewpoints (measured: `weir-afternoon` `2.10M → 1.12M` `-47%`, `eel-pie-afternoon` `1.34M → 731k` `-46%`, `richmond-bridge-golden` `1.15M → 580k` `-50%`, `richmond-lock-afternoon` `624k → 381k` `-39%`; note close-up weir structures, moored boats, and `< 150 m` LOD 0 trees form a ~600–750k floor at `weir-afternoon`).
- **Reflection pass triangles & pixels:** Cut reflection triangles by **~45–60%** (measured: `weir-afternoon` `861k → 365k` `-58%`, `eel-pie-afternoon` `335k → 161k` `-52%`, `richmond-bridge-golden` `256k → 137k` `-47%`) and pixels by **36%** (`640×289 → 512×231`).
- **Reflection caching on moving chase camera (Tier 1+):** Verified `15` reflection renders across `30` moving autopilot frames (`0.50` ratio).
- **Tiered `adaptQuality()` controller:** Verified both (a) a fill-rate GPU bottleneck (`34 → 33 → 32 ms` across Tiers 0–2) continues to Tier 3 (`scale = 0.85`) without falsely inferring a 30 fps cap, and (b) a genuine 30 fps cap (`33.3 ms` across Tiers 0–4) restores Tier 0 after trying viewport scaling.
- **Shader programs:** Zero new compiled WebGL shader programs (`99 → 99`).

### Real-Hardware & Moving-Camera Verification Gate
Because headless SwiftShader is a software rasterizer and static stills cannot catch LOD popping or reflection lag, final sign-off requires a live pass on a **non-gaming HiDPI integrated-GPU laptop** (e.g. Apple Silicon / Intel Iris Xe / AMD iGPU at 2× DPR, default settings without `#fixed`):
- **Frame rate:** Steady **60 fps** (`<= 16.7 ms` median frame time, `p95 <= 20 ms`) while cruising from Teddington Weir through Radnor and Eel Pie, without dropping below full native viewport sharpness (Tier 0–2).
- **Streaming-window smoothness:** Measure max frame time across the *entire* reach-streaming window (from first staging/`initTexture` frame through first visible draw, including lazy VBO/IBO upload) when approaching a newly streamed reach — no multi-frame freeze (target `< 25 ms` worst frame across the window).
- **Moving-camera & special-view checks:**
  - Cruise past wooded banks (`weir` → `radnor` → `eel-pie`) checking for zero distracting LOD 0↔1↔2 pop.
  - Switch to the **`weir` 3.5° gantry camera** and confirm distant zoomed-in trees remain crisp in both the main view and water reflections (LOD 0/1, not 4-card impostors).
  - Switch to the **hull-mounted camera** in chop at Tier 1+ (`interval = 2`) and confirm reflections do not lag or shear under boat roll.

### Static Visual Quality Checks (No Regression in Look & Realism)
Capture and visually inspect matched before/after screenshots at:
- `weir-afternoon` (close-up oaks/willows at LOD 0, mid-range trees at LOD 1, distant treeline at LOD 2, river reflections)
- `eel-pie-afternoon` & `ham-house-afternoon` (long wooded avenues testing LOD 0→1→2 transitions, willow silhouettes, `layeredScenery` `256`/`512` building facades)
- `richmond-bridge-golden` (golden-hour shadows — also verify Tier 2 `1024` shadow resolution for shadow acne and confirm whether `normalBias` needs scaling, reflections of bridge + riverside facades, poplar & cedar silhouettes)
- `weir-overcast` (muted lighting & reflections)
- Verify no UV seam/tiling regression on `256` vs `512` `layeredScenery` textures.
