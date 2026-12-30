# Performance & Architecture Review

> **Historical snapshot (7-reach build on `feature/extend-to-richmond-three`).** All three roadmap phases have since been completed and merged to `main` — see [Phase 1](../plans/done/phase-1-performance.md) ([notes](../release-notes/phase-1-performance.md)), [Phase 2](../plans/done/phase-2-performance.md) ([notes](../release-notes/phase-2-performance.md)), and [Phase 3](../plans/done/phase-3-performance.md) ([notes](../release-notes/phase-3-performance.md)).

A deep performance review of **Teddington Weir Pool** (`weir-pool-3d`) on the current 7-reach build (`feature/extend-to-richmond-three`), comparing it against `main` (1 reach) and the earlier 5-reach review ([docs/reviews/performance-review.md](./performance-review.md)).

## Executive Summary

The game has outgrown its original single-reach architecture. While incremental optimizations from the 5-reach review (CPU texture release, `weir` plant batching, reflection capping, water shader trimming, vertex quantization/indexing) bought temporary headroom, extending the river to 7 reaches (`weir` → `radnor` → `eel-pie` → `ham-house` → `petersham` → `richmond` → `richmond-riverside`) exposed four structural problems:

1. **Adding new river area violates O(1) scaling.** Every new reach currently adds startup download/parse cost, synchronous clearance computation, global ground-painting work, permanent VRAM/geometry bloat, background-build stutters, and per-frame scene traversal — even when the player never leaves Teddington Weir.
2. **Startup is blocked by 161 synchronous scripts + eager computation + a 6.3 s `getImageData` stall.** In headless Chromium, time to first frame is **17.0 seconds** (with `weir-ground` taking **2.85 s** and `radnor-ground` taking **6.32 s** synchronously before frame 1).
3. **Gameplay stutters are caused by GPU→CPU readbacks and coarse work steps.** The background `reachBuilder` asks for a 5 ms budget per frame, but individual un-yielded steps routinely block the main thread for **50–320 ms**, with multi-second stalls (**3.53 s** on `eel-pie-ground`, **6.26 s** on `radnor-ground`) caused by **257 synchronous `CanvasRenderingContext2D.getImageData` calls** totaling **15.17 seconds**.
4. **Frame rate is too low on high-end non-gaming laptops (even on `main`).** Integrated GPUs (Apple Silicon, Intel Iris/Arc, AMD Radeon iGPU) on HiDPI (`devicePixelRatio = 2`) screens are severely bandwidth- and fill-rate-bound. Running **4× hardware MSAA at 2× DPR**, rendering **2.0–2.5M triangles/frame** with **zero LOD** across three passes (shadow + planar reflection + main), using `discard` in `layeredScenery` (killing hardware Early-Z), and evaluating 10-octave procedural cloud FBM per sky pixel every frame overwhelms integrated GPUs.

**The core architectural invariant going forward:**
> *Adding a new reach of river must add **zero** startup time, **zero** per-frame CPU/GPU cost, **zero** steady-state VRAM, and **zero** stutters at any existing point on the river.*

---

## Measured Baseline (7-Reach Build)

Measured in headless Chromium (`1280×720`, SwiftShader WebGL 2) against `feature/extend-to-richmond-three` (`896bc1c`). CPU timings, call counts, draw calls, triangle counts, and buffer sizes are exact.

### 1. Growth vs `main`

| Metric | `main` (1 reach) | 5-reach review | Current (7 reaches) |
| --- | :---: | :---: | :---: |
| `<script>` tags in `index.html` | **61** | 127 (3.32 MB) | **161** (**3.9 MB** `src/` + 660 KB `vendor/`) |
| Total meshes in scene | ~180 | 402 → 286 | **342** (105 instanced, 20 skinned) |
| Shadow-casting meshes | — | 249 → 193 | **225** |
| Total scene triangles (all reaches) | — | — | **4,864,546** |
| `fieldTiles` `DataArrayTexture` layers | N/A | 96 / 256 | **130 / 256** (26.0 MB GPU HalfFloat) |
| Compiled WebGL shader programs | — | 93 | **93** |
| Geometry GPU memory | — | 145.6 → 95 MB | **124.2 MB** (+68.2 MB CPU not yet uploaded) |

### 2. Startup Breakdown (Normal Boot, Before First Frame)

| Phase | Measured | Notes |
| --- | ---: | --- |
| Script load + `world.js` (7× `clearanceField.create` + coarse grid) | **440 ms** | `clearanceField.create` runs all 7 reaches synchronously (**344 ms**); 161 HTTP requests add network waterfall on real connections |
| `riverFlow.js` (`weir` PDE solve) | **269 ms** | Synchronous at script parse |
| `createWater` + `createSky` + `createSpray` | **227 ms** | Includes `createWaterField` + 1024² foam render + ripple texture |
| `createLifeboat` + `createRiverTraffic` + `createWildlife` | **909 ms** | `createRiverTraffic` **474 ms**, `createLifeboat` **382 ms** |
| Weir fixed scenery (15 modules) | **~780 ms** | `ferry-road` 116 ms, `lock-islands` 106 ms, `footbridge-beach` 100 ms, `slipway` 95 ms, `ferry-slipway` 90 ms |
| `createLandscape` (`weir` ground + banks + plants + stub) | **3,148 ms** | **`weir-ground` `gatherGround` alone is 2,846 ms** (GPU→CPU `getImageData` readbacks) |
| `finishReachesInSight()` on frame 1 (`radnor` is within `fog.far + 150 m`) | **~6,900 ms** | **`radnor-ground` `gatherGroundInSteps` alone is 6,316 ms** (single step **6,255 ms**) |
| First frame WebGL compile & render (SwiftShader) | **~4,300 ms** | 93 shader programs + initial texture/buffer uploads |
| **Total wall time to first frame** | **16,976 ms** | Even on a hardware GPU, JS + readback stalls alone are **~12 s** |

### 3. Background Build & Stutter Profile (`reachBuilder.work(boat, 5)`)

Stepping the remaining 5 reaches after frame 1 with `main.js`'s 5 ms per-frame budget:

| Metric | Measured |
| --- | ---: |
| Total CPU time spent in `reachBuilder.work()` | **8,493 ms** across 378 calls |
| Calls exceeding **16 ms** (dropped 60 fps frame) | **56 frames** |
| Calls exceeding **50 ms** (noticeable hitch) | **14 frames** |
| Calls exceeding **100 ms** (hard freeze) | **8 frames** |
| Calls exceeding **250 ms** (severe stall) | **4 frames** |
| Worst single-frame CPU spikes | **3,344 ms**, **298 ms**, **276 ms**, **257 ms**, **170 ms**, **133 ms**, **130 ms** |
| Total time in `CanvasRenderingContext2D.getImageData` (257 calls) | **15,168 ms** (boot + background combined) |

Specific single-step offenders identified by instrumentation:
- `radnor-ground` (`gatherGroundInSteps`): **6,255 ms** max step
- `eel-pie-ground` (`gatherGroundInSteps`): **3,528 ms** max step
- `petersham` `createPlainSquares` (`ground.js`): **319 ms**
- `ham-house-ground` / `richmond-riverside-ground` (`gatherGroundInSteps`): **265 ms** / **262 ms**
- `layeredScenery.gatherInSteps` (`toGeometry` / `findCopies` deduplication): **181 ms** (`petersham`), **154 ms** (`radnor`), **143 ms** (`eel-pie`), **141 ms** (`richmond-riverside`)
- Non-generator `buildLandmarks`: `radnor` **83 ms** (returns array), `richmond-riverside` **69 ms** (returns array), `ham-house` `ice-cream-queue` **62 ms**

### 4. Per-Viewpoint Rendering Load (All 7 Reaches Loaded, 1280×720)

| Viewpoint | Visible Meshes (of 342) | Reflection Pass (`640×289`) | Main Pass (`1280×720`) | Combined Tris/Frame (excl. Shadows) |
| --- | :---: | :---: | :---: | ---: |
| `weir-start` | **227** | 132 calls / **0.99M tris** | 149 calls / **1.35M tris** | **2.34M tris** |
| `swan-island` | **238** | 160 calls / **1.07M tris** | 180 calls / **1.44M tris** | **2.51M tris** |
| `eel-pie` | **220** | 103 calls / **0.91M tris** | 120 calls / **1.25M tris** | **2.16M tris** |
| `ham-house` | **220** | 91 calls / **0.87M tris** | 108 calls / **1.29M tris** | **2.15M tris** |
| `richmond-bridge` | **221** | 84 calls / **0.91M tris** | 96 calls / **1.17M tris** | **2.08M tris** |
| `richmond-lock` | **221** | 78 calls / **0.85M tris** | 73 calls / **1.04M tris** | **1.89M tris** |

Per-reach scene footprint:
- `eel-pie-reach`: 21 meshes, **645k tris**, 14.1 MB geom
- `richmond-riverside-reach`: 24 meshes, **639k tris**, 16.1 MB geom
- `ham-house-reach`: 17 meshes, **615k tris**, 5.1 MB geom
- `petersham-reach`: 16 meshes, **526k tris**, 3.6 MB geom
- `radnor-reach`: 17 meshes, **482k tris**, 5.6 MB geom
- `richmond-reach`: 22 meshes, **445k tris**, 13.4 MB geom

---

## Root Cause Analysis

### 1. Why Adding New River Area Slows Everything Down

| Mechanism | Where | Why It Scales Linearly (or Worse) With River Length |
| --- | --- | --- |
| **All scripts loaded upfront** | `index.html` (161 `<script>` tags) | Every new reach adds 10–20 JS files + map data parsed synchronously before frame 1, even 3.5 km away from the start. |
| **All clearance fields computed at boot** | `src/world.js` (`listMeasuredReaches`) | Runs 1 m rasterisation + distance transform for all 7 reaches synchronously at script load, and holds all 7 rasters in RAM until `riverFlow` drains them. |
| **Global ground painting & bank tracing** | `src/landscape.js` (`describeGround`, `traceBanks`) | Traces banks and builds ground layers for *every* reach before frame 1, concatenating all grass patches/paths/cuts into one giant global `painting` array scanned by every tile. |
| **Eager background building, zero unloading** | `src/main.js` (`buildReachesAhead`), `src/reach-builder.js` | Builds *every* reach in the river even if the player never leaves the weir, and **never disposes** reaches left behind. `adaptQuality()` is also disabled until all reaches finish building. |
| **Monolithic `fieldTiles` texture** | `src/water-field.js` | Pre-allocates a single `DataArrayTexture` for all reaches at once (already **130 / 256 layers**). Adding a few more reaches will hit the WebGL 2 256-layer minimum guarantee. |
| **Broken behind-camera culling** | `src/main.js` (`hideHazyScenery`) | Only tests `extent.center.dot(cameraAhead) - extent.radius < limit`. Anything *behind* the camera has a negative dot product, so it passes the test and stays `visible = true`! That is why **220–238 of 342 meshes** stay visible at every viewpoint, including at `richmond-lock`. |
| **Un-gated per-frame world updates** | `src/main.js`, `src/river-traffic.js`, `src/wildlife.js` | Every reach's animated actors and traffic routes remain wired into the global `frame()` loop. |

### 2. Why Frame Rate Is Poor on High-End Non-Gaming Laptops (Even on `main`)

Non-gaming laptops (MacBook Pro/Air, ThinkPad/XPS with Intel Iris Xe / Arc / AMD iGPU) have **high-DPI screens (2× DPR)** paired with **unified memory and limited GPU fill-rate / memory bandwidth**. The current renderer hits every weakness of an integrated GPU simultaneously:

1. **4× Hardware MSAA at `devicePixelRatio = 2` (`src/main.js`):**
   - `antialias: true` + `MAX_PIXEL_RATIO = 2` renders up to `2880×1800`–`3840×2160` at 4× MSAA (**20–33 million subpixel samples/frame**). At 2× DPR, 4× MSAA adds massive bandwidth cost for barely perceptible visual gain (and does nothing for alpha-tested foliage).
2. **2.0–2.5M triangles/frame with ZERO Level of Detail (LOD):**
   - Trees have up to ~800 vertices (88+ crossed alpha-tested foliage cards per oak) and render at full density out to ~1,050 m in both the main pass and the reflection pass.
   - Hand-built landmarks (railings, mullions, café furniture, moored boats, bollards) render every tiny triangle even at 600 m away and inside rippled reflections.
   - Alpha-tested foliage cards break Early-Z rejection and create heavy pixel overdraw.
3. **`discard` in `layeredScenery` kills hardware Early-Z for all static scenery (`src/layered-scenery.js:55`):**
   - `if (vLayer.w > 0.5 && !gl_FrontFacing) discard;` runs on *every* merged static scenery mesh in all lower reaches. Because the fragment shader contains `discard`, the GPU cannot use Early-Z / Hi-Z culling on any building, wall, or bank!
4. **Planar reflection pass duplicates ~75% of the main pass (`src/water.js`):**
   - Re-renders 80–160 draw calls / **0.85–1.07M triangles** with full PBR shaders, environment maps, and full-detail trees every frame into a `HalfFloatType` target, only to distort it with wave normals and blur it with a 3-tap vertical smear.
5. **Procedural 10-octave cloud FBM on every sky pixel, every frame (`src/sky.js:64-73`):**
   - `clouds(p)` runs 5 octaves of value noise and is called **twice** per fragment (`clouds(p)` and `clouds(p + sunward)`). Clouds drift at `time * 0.006` (imperceptible frame-to-frame) yet are recomputed for millions of pixels at 60 Hz.
6. **Wake simulation death spiral (`src/water.js:480-509`):**
   - Runs a `640×640` HalfFloat ping-pong shader at 60 Hz. When frame rate drops below 60 fps, `steps = Math.floor(pending / SIM_STEP)` executes **2, 3, or 4 full-screen HalfFloat passes in a single frame**, making slow frames even slower.
7. **Heavy water fragment shader without depth pre-pass / front-to-back ordering:**
   - Tidal water covers 40–60% of the screen. If drawn before opaque banks/boats/bridges, GPUs shade occluded water pixels (evaluating `fieldAt`, `rippleSlope`, `mirroredScene`, `driftingFroth`, and noise) only to overwrite them later.
8. **2048×2048 `PCFSoftShadowMap` updated every frame against 225 casters:**
   - Every shadow-casting mesh (including alpha-tested plant batches) is re-tested and rasterised every frame, even when the boat is stationary or moving slowly.

### 3. Why There Are Stutters

1. **GPU→CPU `getImageData` stalls (`15.17 s` total, single spikes of `6.26 s` and `3.53 s`):**
   - `src/ground.js` paints each reach onto a GPU-backed `<canvas>`, copies slices into 15–35 *more* GPU-backed `<canvas>`es (`canvasTexture` without `{ willReadFrequently: true }`), and then `src/layered-scenery.js` (`gatherGroundInSteps` → `createLayers`) draws each one onto a CPU canvas and calls `getImageData()`. Every call stalls the GPU command queue for synchronous readback.
   - The same happens in `layeredScenery.createLayers` for every `CanvasTexture` created by landmarks and `ordinary-buildings.js`.
2. **Coarse generator steps in `reachBuilder`:**
   - `reachBuilder.work()` cannot interrupt a step once started. `createPlainSquares` (319 ms), `toGeometry`/`findCopies` (140–180 ms), and non-generator `buildLandmarks` (70–85 ms) blow right through the 5 ms frame budget.
3. **All-at-once GPU uploads on reach completion (`addReach` → `addToScene`):**
   - Uploading a reach's `DataArrayTexture` (generating mipmaps for 20–40 `512×512` layers in one frame) + 5–16 MB of geometry + `renderer.compile()` × 2 + `gl.flush()` causes a GPU-side frame hitch even when JS time looks small.
4. **`adaptQuality()` pauses during background builds:**
   - While `reachBuilder` is burning CPU and GPU memory, `adaptQuality` is turned off, leaving the GPU overloaded until every reach in the river finishes building.

---

## The Grown-Up Architecture

To make the game fast to open, smooth at 60 fps on integrated-GPU laptops, stutter-free, and able to grow indefinitely down the Thames without slowing down, the engine needs to move from a **monolithic eager scene** to a **streaming, LOD-aware, off-thread architecture**.

### Pillar A: True O(1) World Scaling (Reach Streaming & Unloading)

1. **Active-window streaming (`current reach ± 1`):**
   - Never eagerly build the whole river in the background! Only keep reaches within `preloadRadius` (~1,200 m, i.e., current reach + immediate upstream/downstream neighbour) loaded, and **unload + `dispose()`** any reach beyond `unloadRadius` (~1,600 m).
   - Moving from Teddington Weir to Richmond Lock keeps steady-state VRAM, mesh count, and draw calls flat (equivalent to ~2–3 reaches instead of 7, 15, or 30).
   - For "Go to…" teleports (`travelTo`), show the brief loading overlay while streaming the target reach + its neighbour and unloading the old window.
2. **Lazy per-reach code & data loading:**
   - Split the 161 scripts into a **small core bundle** (~250–350 KB gzipped: engine, water, sky, lifeboat, UI, physics) plus **one lazy chunk per reach** (map data + reach design + landmarks + moorings), loaded on demand via dynamic `<script>` or ES module `import()` when approaching a reach.
   - Keep a zero-build dev mode if desired, and add a lightweight `esbuild` production bundle step (e.g. `npm run build` for deployment) so visitors download **2–3 files** instead of **161**.
3. **Rolling `fieldTiles` slot pool:**
   - Replace the global `162×162×N` `DataArrayTexture` with a fixed-size pool of **48–64 layers** (enough for the active 2–3 reach window, ~10–13 MB GPU forever — never approaching WebGL 2's 256-layer cap).
   - When a reach enters the active window, claim free slots, upload via `texSubImage3D`, and update the tiny `tileIndex` texture; when a reach unloads, return its slots to the free list.
4. **Decouple ground painting & bank tracing per reach:**
   - Eliminate the global `painting` array in `src/landscape.js`. Each reach should only describe its own ground layers plus a thin overlap strip (`BORDER = 4 m`) from its immediate neighbours' shared seam data.
   - Do not call `traceBanks()` or `describeLayers()` for reaches outside the active window.

### Pillar B: Fast Startup & Zero Stutters (Pre-Baking + Workers + No Readbacks)

5. **Eliminate `getImageData` GPU→CPU readbacks completely (Biggest immediate win):**
   - In `src/ground.js`: create `sheet` with `{ willReadFrequently: true }`, paint it on the CPU once, call `getImageData` **once** (or per-tile directly from the CPU-backed `sheet`), and copy pixels straight into the `DataArrayTexture` `Uint8Array` (flipping rows in JS). Do **not** create 35 intermediate `<canvas>`es and `CanvasTexture`s only to read them back!
   - In `src/util.js` (`canvasTexture`): accept a `{ cpuBacked: true }` option (setting `{ willReadFrequently: true }` on the 2D context) for any procedural texture destined for `layeredScenery`, or share common textures (ordinary buildings, bank materials, brick/wood/slate) once across all reaches instead of regenerating and reading them back per reach.
   - Expected impact: **eliminates ~15 seconds of `getImageData` stalls** and removes the 3.5–6.3 s freezes completely.
6. **Pre-bake static clearance & river-flow fields per reach:**
   - The river geometry, static obstacles, and 100-cumec flow pattern are completely deterministic between releases. Implement the pre-baked fields plan ([docs/plans/done/pre-baked-fields.md](../plans/done/pre-baked-fields.md)), **split per reach** so each reach loads its own ~100 KB gzipped field data on demand alongside its chunk.
   - Eliminates all runtime distance transforms, `clearanceAsLast` recomputation, and conjugate-gradient PDE solving.
7. **Move procedural reach building to Web Workers:**
   - Building ordinary buildings, tracing banks, placing trees, running `mergeParts`, and running `layeredScenery` vertex packing + `findCopies()` deduplication are pure math on typed arrays — they do not need the DOM or WebGL.
   - Run reach construction in a Web Worker and transfer the finished `ArrayBuffer`s (`position`, `normal`, `uv`, `tint`, `finish`, `index`, and `InstancedMesh` matrices) back to the main thread with zero-copy `postMessage(..., [buffers])`.
   - The main thread only wraps those buffers into `THREE.BufferGeometry` and uploads **one mesh or texture slice per frame** to prevent GPU upload hitches.
8. **Fix coarse synchronous steps (even before Workers):**
   - Convert `radnor` and `richmond-riverside` `buildLandmarks` to generators yielding per landmark.
   - Yield inside `createPlainSquares`, `findCopies` (chunked by 25k vertices), and `toGeometry`.
   - Spread GPU uploads across frames instead of calling `addToScene` on an entire reach at once.

### Pillar C: Smooth 60 FPS on Integrated-GPU HiDPI Laptops

9. **HiDPI & Anti-Aliasing strategy:**
   - Disable hardware 4× MSAA when `window.devicePixelRatio >= 1.5` (or cap effective pixel ratio to `1.5` on integrated/high-DPR displays, or use a cheap post-process FXAA pass if needed).
   - On a 2× Retina laptop, turning off 4× MSAA at native resolution (or capping DPR to `1.5` with MSAA) immediately cuts GPU fill-rate and memory bandwidth by **2–3×** while staying crisp.
10. **Fix `hideHazyScenery()` and add hierarchical frustum + distance culling:**
    - First cull at the **reach group** level (1 sphere/AABB check skips an entire reach).
    - Fix the plane test: test **radial distance** (`camera.position.distanceToSquared(extent.center) <= (maxDistance + extent.radius) ** 2` — or better, a proper frustum + forward-fog-plane check!) so meshes **behind** the camera are hidden instead of staying `visible = true`!
    - Note: The previous review worried radial distance would clip wide-angle side scenery at `fog.far`, because linear fog uses view-space Z (`dot(ahead)`). The exact solution is a **3-plane/frustum + forward-fog check**: use `THREE.Frustum.setFromProjectionMatrix` (which Three.js already has!) *combined* with the forward fog plane! That culls everything behind and beside the camera with **zero visual change** and cuts visible meshes from ~225 down to ~40–70.
11. **Remove `discard` from `layeredScenery` to restore Early-Z:**
    - Instead of packing a front-side bit into `tint.w` and running `if (vLayer.w > 0.5 && !gl_FrontFacing) discard;` on a `DoubleSide` material, split single-sided (`FrontSide`, no `discard`) and double-sided (`DoubleSide`, no `discard`) geometry into two meshes per piece.
    - Restores hardware Early-Z / Hi-Z depth rejection across all static scenery in all reaches.
12. **Introduce 3-Tier LOD for Foliage & Detail Culling for Props:**
    - **Trees & shrubs** are the single largest triangle and overdraw contributor:
      - **LOD 0 (< 150 m):** Current full card-based trees (`plantBatches`).
      - **LOD 1 (150–400 m):** Simplified 12–16 card crown (cuts triangles ~80% and overdraw dramatically).
      - **LOD 2 (> 400 m):** 2-card crossed billboard / pre-baked tree impostor (4 triangles per tree!).
    - **Architectural & riverside detail layer:** Tag fine props (railings, bollards, café tables/chairs, moored small craft fittings, people, signage) as a separate detail pass that culls at **250–350 m** and is **excluded from reflections and shadows**.
    - **Preserve instancing:** Stop un-instancing repeated `InstancedMesh`es (piles, bollards, moored hulls, windows) inside `layeredScenery`.
13. **Overhaul the Planar Reflection Pass:**
    - Reflections are distorted by ripples and smeared vertically — they do **not** need full PBR lighting, full-detail trees, or 1M triangles:
      - Exclude fine detail meshes and use **LOD 2 tree impostors** (or simplified silhouettes) in the reflection pass.
      - Use a lightweight override material (or disable IBL/specular/normal maps in reflections) and cap reflection resolution at `512 px` longest edge (or `384 px` on integrated GPUs).
      - Optionally update reflections at **30 Hz** (every 2nd frame) when camera angular speed is low, or amortize reflection + shadow updates on alternating frames.
    - Target: drop reflection cost from **~1.0M tris / 130 calls** down to **<150k tris / 30 calls** (an **80%+** reduction in reflection GPU time).
14. **Bake Sky Clouds & Fix Water / Wake Bottlenecks:**
    - **Sky dome (`src/sky.js`):** Render the procedural sky + clouds into a low-res equirectangular or cubemap texture (`512×256` or `256×256×6`), updated only when conditions change or every ~10–15 frames for slow cloud drift. Eliminates 10 octaves of per-pixel FBM noise every frame!
    - **Wake simulation (`src/water.js`):** Break the catch-up death spiral by capping `steps` to **1 per frame** (or running wake at 30 Hz on a `512×512` grid with `dt = 1/30`). When a frame takes 33 ms, running 2–4 wake passes makes recovery impossible.
    - **Render order / Early-Z for water:** Set water's `renderOrder` after opaque scenery (ground, banks, bridges, boats) so hardware Early-Z skips shading water fragments occluded by banks, piers, and hulls.
15. **Consolidate Shader Programs & Upgrade `adaptQuality()`:**
    - Audit why the scene compiles **93 WebGL shader programs** (mostly minor `MeshStandardMaterial` permutations in `weir`-reach modules). Standardizing material flags can cut this to ~20–30 programs, speeding up boot and reducing WebGL state switches.
    - Enable `adaptQuality()` immediately (never block it on background reach loading) and make it **tiered**:
      1. Tier 1: Reflection cadence (every 2nd frame) & resolution (`512 → 384 px`)
      2. Tier 2: Shadow map resolution (`2048 → 1024`) & shadow update cadence
      3. Tier 3: Tree LOD transition distances & wake sim resolution (`640 → 512`)
      4. Tier 4 (last resort): Main viewport resolution scaling

---

## Prioritized Implementation Roadmap

Ordered to deliver the fastest visible relief first, then build the O(1) streaming architecture cleanly.

### Phase 1 — Immediate Relief (High Impact, Small–Medium Effort)
*Fixes the worst startup/stutter bugs and gives an immediate FPS boost on both `main` and the 7-reach branch.*

| # | Change | Impact | Effort | Fixes |
| --- | --- | :---: | :---: | --- |
| 1.1 | **Kill `getImageData` GPU→CPU readbacks** (`willReadFrequently: true` CPU sheet in `ground.js`, slice directly into `DataArrayTexture` without intermediate tile canvases; cache shared `ordinary-buildings` textures) | **Massive** | S | **~15 s** of boot + stutter stalls eliminated |
| 1.2 | **Stop eager background building of far reaches** (only build reaches within `fog.far + 250 m` of the boat, not the whole river; unblock `adaptQuality()`) | **Very High** | S | Eliminates unnecessary work & stutters at `weir-start` |
| 1.3 | **Disable 4× MSAA at HiDPI** (`antialias: window.devicePixelRatio < 1.5`, or cap DPR cleanly) | **High** | XS | **2–3×** fill-rate relief on Retina / 4K laptops |
| 1.4 | **Fix `hideHazyScenery()` culling** (frustum + forward fog plane + reach-level check) | **High** | S | Cuts visible meshes from ~225 → ~50–70 |
| 1.5 | **Split `discard` out of `layeredScenery`** (separate `FrontSide` vs `DoubleSide` meshes) | **Medium–High** | S | Restores hardware Early-Z on all static scenery |
| 1.6 | **Bake sky clouds to a texture** (refresh periodically instead of 10-octave FBM per pixel/frame) | **Medium–High** | S | Cuts sky fragment cost by >95% |
| 1.7 | **Cap wake sim catch-up** (max 1–2 steps/frame, or 30 Hz `512×512`) + draw water after opaque scenery | **Medium** | XS | Stops FPS death spiral; Early-Z skips occluded water |

### Phase 2 — Integrated-GPU 60 FPS Overhaul (High Impact, Medium Effort)
*Brings per-frame triangle count from ~2.3M down to <500k and makes reflections & shadows cheap.*

| # | Change | Impact | Effort | Fixes |
| --- | --- | :---: | :---: | --- |
| 2.1 | **3-tier tree LOD** (full cards <150 m → simple cards 150–400 m → 2-card impostor >400 m) | **Very High** | M | Cuts foliage tris & alpha-test overdraw by 70–85% |
| 2.2 | **Simplify planar reflection pass** (use tree impostors, skip fine props/railings/people, lower res cap, optional 30 Hz update) | **High** | M | Cuts reflection GPU cost by >75% |
| 2.3 | **Tiered `adaptQuality()`** (degrade reflection → shadows → LOD distances before blurring viewport) | **Medium–High** | S–M | Keeps crisp resolution while holding 60 fps |
| 2.4 | **Share & resolution-bucket `layeredScenery` textures** (don't upscale 128²/256² textures to 512²; share common textures across reaches) | **Medium–High** | S–M | Cuts texture VRAM & upload hitches by >50% |
| 2.5 | **Yield fine-grained steps** (generator `buildLandmarks` for `radnor` & `richmond-riverside`, chunked `findCopies`/`createPlainSquares`, 1-mesh/frame GPU upload) | **Medium** | S | Eliminates remaining 50–300 ms build hitches |

### Phase 3 — True O(1) World Architecture (Very High Impact, Medium–Large Effort)
*Makes the river scale to Richmond Lock, Kew, Putney, or beyond with constant startup time, memory, and frame rate.*

| # | Change | Impact | Effort | Fixes |
| --- | --- | :---: | :---: | --- |
| 3.1 | **Reach unloading (`dispose()`) + rolling `fieldTiles` slot pool (48–64 layers)** | **Very High** | M–L | Constant VRAM; removes 256-layer WebGL 2 ceiling |
| 3.2 | **Decouple per-reach ground & bank data** (remove global `painting` array and boot-time `traceBanks` of all reaches) | **High** | M | True reach independence; faster `createLandscape` |
| 3.3 | **Per-reach pre-baked clearance & flow fields** (loaded on demand with each reach) | **High** | M | Eliminates all boot/stream CPU field computation |
| 3.4 | **Lazy per-reach script/chunk loading + production bundling** (`esbuild` core bundle + per-reach chunks, keeping zero-build dev) | **High** | M | 161 requests → 2–3; constant cold-start download |
| 3.5 | **Web Worker reach builder** (offload geometry generation, `mergeParts`, `findCopies`, and packing to a Worker with transferable buffers) | **High** | L | Zero main-thread CPU cost when streaming new reaches |

---

## Summary of Expected Gains

- **Time to first interactive frame:** **~17 s (headless) / ~10–12 s (real laptop)** → **< 1.5–2 s** (Phase 1 + Phase 3.3/3.4).
- **Gameplay stutters:** **15+ s of `getImageData` stalls & 3–6 s freezes** → **zero multi-frame stalls** (Phase 1.1/1.2 + Phase 2.5 + Phase 3.5).
- **Frame rate on high-end non-gaming laptops (HiDPI iGPU):** **~2.3M tris/frame at 2× DPR + 4× MSAA** → **< 500k tris/frame without MSAA/Early-Z/FBM overhead** — comfortably hitting **60 fps** at native sharpness (Phase 1 + Phase 2).
- **Cost of adding Reach #8, #9, #10…:** **Linearly worse everywhere** → **O(1) constant** at every existing point on the river (Phase 3).
