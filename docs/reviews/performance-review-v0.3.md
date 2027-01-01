# Performance Review (v0.3 — Post-Realism & Bundling)

> Batch 1 of these recommendations has been implemented: see the [plan](../plans/done/performance-batch-1.md) and [release notes](../release-notes/performance-batch-1.md). Batch 2 was [prototyped and cancelled](#batch-2-results-cancelled). Batch 3 was [tested on hardware](#batch-3-hardware-test-results) and cut down to [three changes to the lower quality tiers](#3-outcome): see the [release notes](../release-notes/performance-batch-3.md).

A follow-up performance review of **Teddington Weir Pool** (`weir-pool-3d`) on `main` (`0e450c4`, v0.3.1), following completion of [Phases 1–3](../plans/done/phase-3-performance.md), production bundling ([`tools/build-dist.mjs`](../../tools/build-dist.mjs)), and the realism pass (`surfaceEffects`, `ambientOcclusion`, `waterShadows`, `sharpClouds`, `grassDetail`, `grassTufts`, detailed moored boats, and skinned crowds).

Focused on two goals **without reducing visible visual quality**:
1. **Lowering hardware requirements to run smoothly** (GPU fill-rate, vertex/triangle throughput, draw calls, and VRAM on integrated-GPU laptops and mobile devices)
2. **Faster start-up time** (time from navigation to first interactive frame, at both Teddington Weir and deep-linked downstream places)

Recommendations are ordered by **impact descending**.

---

## Measured Baseline (Production `dist/`, 1280×720)

Measured in headless Chromium (`1280×720`, SwiftShader WebGL 2) against the built `dist/` bundle (`#fixed` at Teddington Weir, and `?place=richmond-bridge#fixed` at Richmond Bridge). Draw calls, triangle counts, shader program counts, request waterfalls, CPU timings, and buffer/texture sizes are exact.

### 1. Per-Frame Rendering Load

| Metric | `weir-start` (`#fixed`) | `?place=richmond-bridge#fixed` | Notes |
| --- | ---: | ---: | --- |
| **Shadow pass** (`2048²` PCFSoft) | **69 calls / 667k tris** | **26 calls / 611k tris** | Full LOD 0 foliage + skinned crowds + moored boats every frame |
| **Reflection pass** (`640×289`, **`4× MSAA` HalfFloat**) | **191 calls / 1.08M tris** | **38 calls / 603k tris** | Scales up to `768 px` edge at Tier 0; runs `surfaceEffects` + `grassDetail` per pixel |
| **Main pass** (`1280×577`) | **209 calls / 1.74M tris** | **45 calls / 765k tris** | Includes `172k` grass-tuft tris & `532k` LOD 0 plant tris at `weir-start` |
| **Combined per frame** | **469 calls / 3.49M tris** | **109 calls / 1.98M tris** | Up from **1.12M** combined (excl. shadows) after Phase 2 |
| **Compiled WebGL shader programs** | **105** | **108** | ~60 come from unbatched `weir` materials compiled twice (reflection + screen) |

### 2. Main-Pass Triangle & Draw-Call Breakdown (`weir-start`)

| Category | Visible Draws | Triangles | Notes |
| --- | ---: | ---: | --- |
| Unbatched `weir` static meshes | **140** | **597,924** | Bypasses `layeredScenery`; 693 non-indexed geometries (**83.2 MB** VRAM) |
| `plantBatches` (all at **LOD 0**) | **68** | **531,988** | `LOD_THRESHOLDS` at `700 m` keeps 100% of visible trees at LOD 0 |
| Other instanced meshes (moored boats) | **32** | **327,687** | 5,000–6,561 tris/boat; all `castShadow = true` |
| Skinned people (`SkinnedMesh`) | **16** | **282,652** | `weir-terrace-people` alone = **138,074 tris / 1,755 bones / 8.0 MB** |
| `grass-tufts` | **31** | **172,200** | Culled at `fog.far` (`1,050 m`) instead of `TUFTS_END.last` (`125 m`) |
| `layeredScenery` (`radnor`) | **4** | **166,391** | `radnor-scenery-unshadowed-double` alone is **17.3 MB** (un-instanced boats) |
| Tidal water | **3** | **85,784** | `weir-water`, `radnor-water`, `ham-house-water` |

### 3. Resident Memory & Start-Up Footprint

| Metric | `weir-start` (`#fixed`) | `?place=richmond-bridge#fixed` | Notes |
| --- | ---: | ---: | --- |
| **Initial download before Frame 1** | **4.85 MB** (25 reqs) | **6.34 MB** (31 reqs) | `core.js` alone is **1.98 MB** minified (`three.min.js` +652 KB) |
| **Reaches loaded before Frame 1** | `weir` + `radnor` + `ham-house` | `weir` (fixed!) + **5 lower reaches** | `simulateReach` (`1,450 m`) & `buildingReach` (`1,300 m`) pull across S-bend |
| **Geometry GPU memory** | **137.2 MB** | — | **83.2 MB** is non-indexed (`mergeParts`); `radnor-reach` = 32.3 MB |
| **Texture GPU memory (est., excl. FBOs)** | **192.4 MB** | — | `fieldTiles` (`160` layers = 33.6 MB; only `58` used), `weir-ground` (21.1 MB), 6× `1024²` opening atlases (33.5 MB), 2× `2048×1024` sign sheets (22.4 MB) |
| **Top boot CPU hotspots (JS)** | `createLandscape` **602 ms**, `createLifeboat` **360 ms**, `ground.createBatchedGround` **321 ms**, `occlusion.shade` **285 ms**, `createWater` **253 ms** (`createWaterField` **174 ms**), `grass.createTufts` **206 ms**, `createStructures` **179 ms**, `createWeirPoolPeople` **121 ms**, synchronous `finishNear(radnor)` **1,129 ms** | Same `weir` boot wasted (~2+ s) + 5 lower reaches built synchronously |

---

## Prioritized Summary Matrix

Ordered by **impact descending**. **Quality Risk** indicates whether a change is strictly pixel-identical (`None`) or needs an A/B visual check before landing (`Verify A/B`).

| # | Recommendation | Impact | Effort | Hardware / FPS | Start-up | VRAM | Quality Risk |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | Strip invisible work from the planar reflection pass | **Very High** | S | **+++** | — | **++** | None (shaders/tufts) / Verify A/B (MSAA & LOD) |
| 2 | Batch `weir` scenery through `layeredScenery`, index `mergeParts`, make `weir` evictable | **Very High** | M–L | **+++** | **+++** | **+++** | **None** |
| 3 | Fix startup waterfalls, async Worker handoff, duplicate downloads & boot CPU hotspots | **Very High** | S–M | — | **+++** | **+** | **None** |
| 4 | Cut main & shadow triangle load (tuft culling, instanced boats, shadow foliage LOD, split crowds) | **High** | S–M | **+++** | + | **++** | **None** (culling/instancing/crowds) / Verify A/B (shadow LOD) |
| 5 | Replace per-pixel 3D/2D ALU noise in `surfaceEffects` & `grassDetail` with pre-baked noise textures | **High** | S–M | **+++** | — | — | Verify A/B (visually matched) |
| 6 | Right-size oversized `CanvasTexture`s, cache `ordinary-buildings` textures, trim `fieldTiles` pool | **Med–High** | S | + | + | **+++** | **None** (cache/pool) / Verify A/B (resizes) |
| 7 | Improve `QUALITY_TIERS` non-blurring levers & cap wake catch-up | **Med–High** | S | **++** | — | — | **None** at Tier 0 |
| 8 | Tree-shake `three.min.js` in `dist/` & distance-gate distant actor updates | **Medium** | S–M | + | **++** | + | **None** |

---

## Detailed Recommendations (Impact Descending)

### 1. Strip Invisible Work from the Planar Reflection Pass
- **Impact:** Very High (GPU fill-rate, memory bandwidth, FBO VRAM) · **Effort:** Small (S)
- **Where:** `src/water.js` (`createReflection`, `update`), `src/main.js` (`LOD_THRESHOLDS`, `QUALITY_TIERS`, `hideHazyScenery`), `src/surface-effects.js`, `src/grass.js` (`limitTufts`)
- **Finding:** Every frame, `reflection.update()` renders **191 draw calls / 1.08M triangles** (at `weir-start`) into a `HalfFloatType` render target with **`samples: 4` (4× hardware MSAA)** up to `768 px` longest edge (`QUALITY_TIERS[0]`). Every reflected pixel also executes full `surfaceRelief` (2 extra `textureGrad` taps + 16 3D hashes), `weathering` (up to 40 3D hashes), and `grassDetail` (24 2D hashes), plus `grass-tufts` submits 31 wasted draw setups (`instanceCount = 0` inside `onBeforeRender`) and reflected trees stay at LOD 1 out to `700 m`.
- **Recommendations:**
  1. **Strictly lossless:** Temporarily set `surfaceRelief`, `weathering` (or micro-grain/streaks), and `grassDetail` uniforms to `0` during `reflection.update()` and restore them before the main pass (zero new shaders — they already branch on shared uniforms). Hide `grass-tufts` meshes before the reflection render instead of setting `instanceCount = 0` inside `onBeforeRender`.
  2. **A/B verify on calm water:** Test lowering reflection render-target `samples` from `4` → `2` or `0` (`src/water.js:526`) — wave-normal distortion and the 3-tap vertical smear mask sub-pixel aliasing, and dropping 4× MSAA on RGBA16F cuts reflection bandwidth and FBO VRAM by up to 4×. Also test tightening `LOD_THRESHOLDS.reflection2` from `700` m → `200–300` m on calm vs rippled water.

---

### 2. Batch `weir` Static Scenery Through `layeredScenery`, Index `mergeParts`, and Make `weir` Evictable
- **Impact:** Very High (Draw calls, VRAM, shader compile time, deep-link startup) · **Effort:** Medium–Large (M–L)
- **Where:** `src/main.js` (`fixedScenery`, `hazyScenery`), `src/util.js` (`mergeParts`), `src/layered-scenery.js`, `src/reach-builder.js`
- **Finding:**
  - `weir`'s 16 fixed scenery groups emit **140 unbatched static draw calls / 598k triangles** and **693 non-indexed geometries (83.2 MB VRAM)** because `util.mergeParts()` always un-indexes every geometry and allocates 44-byte Float32 `position`/`normal`/`uv`/`color` buffers.
  - Those unbatched materials account for **~60 of the 105 compiled WebGL shader programs** (each compiled twice for reflection + screen).
  - `weir` is built synchronously even when deep-linking 2.2 km away (`?place=richmond-bridge`), wasting >2 s of CPU and ~70+ MB of VRAM, and never evicts.
  - `footbridgePeople` (15k tris), `lockPeople` (20k tris), `pontoonWatcher`, and `slipway` are missing from `hazyScenery` (`src/main.js:230`), so they stay `visible = true` even from Richmond Bridge.
- **Recommendations (strictly lossless):**
  - **Immediate quick fix:** Add `footbridgePeople.group`, `lockPeople.group`, `pontoonWatcher.mesh`, and `slipway.group` to `hazyScenery` (or reach-level distance culling).
  - **Index `util.mergeParts()`:** Preserve indices when merging indexed parts (emitting `Uint16Array`/`Uint32Array` index buffers and omitting unused `uv`/`color` or quantizing `normal` to `Int8` / `color` to `Uint8`). Cuts non-layered geometry VRAM by ~45–60% with identical triangles.
  - **Batch `weir` static scenery via `layeredScenery.gather()`** and place `weir` under `reachBuilder` lifecycle ownership so deep links skip building `weir` and cruising downstream evicts it. Cuts `weir` main draw calls from `209` → `~70–85` and shader programs from `105` → `~45–55`.

---

### 3. Eliminate Startup Waterfalls, Duplicate Worker Downloads, Synchronous Reach Builds & Boot CPU Hotspots
- **Impact:** Very High (Start-up time) · **Effort:** Small–Medium (S–M)
- **Where:** `src/main.js` (`start`), `src/reach-builder.js` (`loadAssetsFor`, `prepareAssetsNear`, `finishNear`, `initWorker`), `src/reach-loader.js` (`loadScripts`), `src/people.js` (`meshShape`, `Frame.in`), `src/water-field.js` (`writeLayer`), `src/ground.js` (`createColorReader`), `src/grass.js` (`createTufts`, `packTufts`), `tools/build-dist.mjs`
- **Finding:**
  - **Serial script waterfalls:** `prepareAssetsNear()` awaits each reach sequentially, and `loadScripts()` awaits each chunk URL one by one (`for (const url of urls) await loadScript(url)`).
  - **Duplicate scenery loading:** `loadAssetsFor()` passes `includeScenery: true` on the main thread even when the Web Worker is active, so both the main thread and Worker download, parse, and retain every reach's scenery chunks.
  - **Synchronous main-thread reach builds before Frame 1:** `finishNear()` sets `isImmediate = true`, bypassing the Web Worker and building `radnor` synchronously on the main thread (**1,129 ms**) at `weir-start`, and building **5 reaches synchronously** at `?place=richmond-bridge` (`6.34 MB` downloaded).
  - **Oversized `core.js` (`1.98 MB` minified):** Inlines `src/baked-fields/weir.js` (576 KB raw / 228 KB gz), all 7 reaches' `map-data/*.js` (~300 KB), and all moored-boat model modules.
  - **Boot CPU hotspots:**
    - `createLifeboat` (**360 ms**): runs a 3D SDF Surface Nets mesher (`meshShape`) at startup for 3 crew members with millions of temporary array allocations in `Frame.in` and `gradient`.
    - `grass.createTufts` (**206 ms**): allocates `Array.from(pixels.subarray(...))` per candidate tuft (`src/ground.js:455`) and `new THREE.Vector3` per tuft in `packTufts()`.
    - `createWaterField` (**174 ms**): runs **6.1M** `THREE.DataUtils.toHalfFloat()` calls for `weir`.
- **Recommendations (100% strictly lossless):**
  - Fetch chunk lists in parallel with `script.async = false` (maintaining strict execution order) and `Promise.all` across reaches + bakes + actors.
  - Skip `includeScenery` on the main thread when the Web Worker is enabled (load lazily only on Worker fallback).
  - Reveal Frame 1 once the starting reach (and any reach within a tight immediate-sight threshold, e.g. `< 450 m`) is ready, dispatching `radnor` (926 m away) and neighbouring reaches to the Web Worker immediately in parallel.
  - Replace `THREE.DataUtils.toHalfFloat()` with a fast shared-`ArrayBuffer` `Float32Array`/`Uint32Array` bit-packing helper (skipping zero/inland cells), eliminate per-tuft array/`Vector3` allocations in `createColorReader`/`packTufts`, and remove temporary array allocations in `people.js` `Frame.in`/`gradient` (or pre-bake the 3 static rest-pose crew meshes).
  - Move `baked-fields/weir.js` and lower-reach boat/map data out of `core.js` so cold start downloads far less JS.

---

### 4. Cut Main-Pass & Shadow-Pass Triangle Load Without Visual Loss
- **Impact:** High (Runtime GPU vertex & raster cost) · **Effort:** Small–Medium (S–M)
- **Where:** `src/grass.js` (`TUFT_CELL`, `limitTufts`), `src/main.js` (`hideHazyScenery`), `src/cruisers.js`, `src/layered-scenery.js` (`placedGeometries`), `src/table-company.js`, `src/plant-batches.js` (`limitShadows`)
- **Finding:**
  - **`grass-tufts` (31 visible meshes, 172k tris at `weir-start`):** Kept visible out to `fog.far` (`1,050 m`) even though tufts shrink to zero at `125 m`. Large `80 m` cells also force ~1,500 degenerate zero-height tufts through the vertex shader whenever any corner of the cell is close.
  - **Moored boats un-instanced in lower reaches:** `cruisers.moor()` does not set `userData.staysApart = true`, so `layeredScenery` clones every 5,000–6,561-tri boat into world-space triangles (`radnor-scenery-unshadowed-double` = **17.3 MB / 236k vertices**).
  - **Monolithic skinned crowds (`283k` skinned tris):** `weir-terrace-people` packs all pubs into one `SkinnedMesh` (**138,074 tris, 1,755 bones, 8.0 MB, `castShadow: true`**), skinning every bone and vertex every frame whenever any pub is in the frustum—even beyond `AWAKE = 160 m` where animation stops.
  - **Shadow pass renders LOD 0 trees (`667k` shadow tris at `weir-start`):** Full 88–190-card LOD 0 crowns render into the soft `2048²` `PCFSoftShadowMap`.
- **Recommendations:**
  - **Strictly lossless:**
    - Distance-cull `grass-tufts` in `hideHazyScenery` at `TUFTS_END.last / fovScale` (~125 m) and shrink `TUFT_CELL` from `80 m` → `40 m`.
    - Keep `cruisers.moor()` instanced (`userData.staysApart = true`) so lower reaches stop cloning moored boats into multi-MB meshes (and index the shared cruiser geometries).
    - Split `weir-terrace-people` into one `SkinnedMesh` per terrace so off-screen pubs frustum-cull cleanly, and disable bone matrix updates / swap to a static unskinned mesh beyond `AWAKE = 160 m`.
  - **A/B verify:**
    - Swap `plantBatches` to **LOD 1 inside `onBeforeShadow`** (restoring in `onAfterShadow`): soft PCF shadows mask fine card density while cutting shadow foliage triangles ~75%.
    - Split sub-centimetre moored-boat fittings (rails, fenders, ropes) into a detail mesh culled beyond ~200 m (and excluded from shadows/reflections).

---

### 5. Replace Per-Pixel Procedural Noise in Fragment Shaders with Pre-Baked Noise Textures
- **Impact:** High (Integrated & mobile GPU fragment ALU load) · **Effort:** Small–Medium (S–M)
- **Where:** `src/surface-effects.js`, `src/grass.js` (`addDetail`), `src/water.js` (`createWaterMaterial`), `src/sky.js` (`createCloudBaker`)
- **Finding:**
  - `surfaceEffects` executes up to **40 3D hashes** (`weatherSurface`) + **16 3D hashes** (`roughenSurface`) per fragment on every weathered building, wall, roof, and bank.
  - `grassDetail` executes up to **24 2D integer hashes** (6 octaves) per ground pixel out to 450 m.
  - `water.js` recomputes frame-constant `skyColor(vec3(0.0, 1.0, 0.0))` and `skyColor(normalize(sunDirection + vec3(0.0, 0.2, 0.0)))` with `pow()` on every water pixel.
  - `sharpClouds` bakes a `2048×512` `HalfFloatType` target (**8.4 MB**) with 18 octaves of `billows()` noise in a single pass every 8 s, causing periodic GPU hitches on weak GPUs.
- **Recommendations:**
  - **Strictly lossless:** Hoist the two frame-constant `skyColor(...)` evaluations in `src/water.js` (`L872`, `L885`) to uniforms. Slice `sharpClouds` periodic rebakes into 4 scissor strips across 4 frames (eliminating the 8-second hitch) and test `UnsignedByteType` (`RGBA8`) since both output channels are normalized to `[0, 1]` (halves VRAM to 4.2 MB).
  - **A/B verify:** Pre-bake 3D value noise into a tiny `32×32×32` `Data3DTexture` (128 KB, hardware trilinear filtering in WebGL 2) for `surfaceEffects`, and a `256×256` multi-octave tiling 2D texture for `grassDetail`. Replaces 40–56 ALU hashes with 2–4 texture lookups while matching the visual grain and weathering.

---

### 6. Right-Size Oversized Textures, Cache `ordinary-buildings` Textures & Trim `fieldTiles` Pool
- **Impact:** Medium–High (GPU VRAM & memory bandwidth) · **Effort:** Small (S)
- **Where:** `src/ordinary-buildings.js`, `src/water-field.js`, `src/lock-islands.js`, `src/wharf.js`, `src/ferry-road.js`, `src/people.js`, `src/util.js`, `src/layered-scenery.js`
- **Recommendations:**
  - **Strictly lossless:**
    - Cache `ordinary-buildings` facade & roof textures once and reuse them across all reaches instead of regenerating and duplicating them in every reach's `DataArrayTexture`.
    - Trim `POOL_LAYERS` in `src/water-field.js` from `160` → `112` (saving **~10 MB** of always-resident RGBA16F VRAM; `weir-start` uses 58 slots and peak S-bend stays well under 112).
  - **A/B verify:**
    - Audit & right-size oversized procedural `CanvasTexture`s: `lock-islands` ground (`4096×768`, 16.8 MB), `wharf-lettering` (`2048×1024`, 11.2 MB), `ferry-road` signs (`2048×1024`, 11.2 MB), 3× `1024²` lifeboat crew sheets (16.8 MB), and 6× `1024²` window-opening atlases (33.5 MB). Right-sizing to match actual on-screen texel density saves **~70–80 MB** of GPU VRAM.
    - Test `anisotropy = 4` (down from `8`) on vertical building/boat textures while keeping `8` on flat ground.

---

### 7. Improve Non-Blurring `QUALITY_TIERS` Levers & Cap Wake Catch-Up
- **Impact:** Medium–High (Smoothness at native sharpness on mid/low hardware) · **Effort:** Small (S)
- **Where:** `src/main.js` (`QUALITY_TIERS`, `adaptQuality`), `src/water.js` (`createWakeSimulation`)
- **Finding:** `reflectionInterval` is `1` on all 6 tiers (even Tier 5), and `wake.update()` runs up to `maxSteps = 2` (`640×640` HalfFloat × 2) whenever FPS dips below 60, doubling wake GPU work right when the GPU is struggling.
- **Recommendations:**
  - Keep Tier 0 untouched; in Tiers 1–3 add wake resolution scaling (`640 → 512`) and `maxSteps = 1` (or 30 Hz wake) and alternate shadow/reflection updates before dropping viewport `scale` below `1.0`.

---

### 8. Tree-Shake `three.min.js` in `dist/` & Distance-Gate Distant Actor Updates
- **Impact:** Medium (Cold-start download & parse time on mobile) · **Effort:** Small–Medium (S–M)
- **Where:** `tools/build-dist.mjs`, `src/wildlife.js`, `src/herons.js`, `src/river-traffic.js`
- **Recommendations (strictly lossless):**
  - Bundle only the used Three.js ESM exports with `esbuild` in `tools/build-dist.mjs` (keeping zero-build `vendor/three.min.js` for local dev), shrinking Three.js by ~45–55% (~300 KB raw saved on both main thread and Worker).
  - Skip per-frame simulation work for wildlife flocks, heron roosts, and traffic routes in unloaded reaches >1.5 km away.

---

## Proposed Batch 1 (Zero Visible Quality Reduction)

To deliver the largest immediate win for **both runtime smoothness and start-up speed** with **100% strictly lossless visual output** (no A/B visual trade-offs):

1. **Zero-loss reflection & culling pass (`src/water.js`, `src/main.js`, `src/grass.js`):**
   - Zero `surfaceRelief`, `weathering`, and `grassDetail` uniforms during the reflection pass and restore before the main pass.
   - Distance-cull `grass-tufts` at `TUFTS_END.last / fovScale` (~125 m) in `hideHazyScenery`, hide `grass-tufts` before the reflection render (eliminating 31 wasted reflection draw setups), and tighten `TUFT_CELL` from `80 m` → `40 m`.
   - Add `footbridgePeople`, `lockPeople`, `pontoonWatcher`, and `slipway` to `hazyScenery` so they cull properly out of view and downstream.
   - Hoist the two frame-constant `skyColor(...)` calls in `src/water.js` to uniforms, and slice `sharpClouds` periodic 8 s rebakes across 4 frames.
2. **Parallel startup & Worker deduplication (`src/reach-loader.js`, `src/reach-builder.js`, `src/main.js`):**
   - Load reach chunk `<script>` tags in parallel with `script.async = false` and fetch reaches/bakes/actors concurrently (`Promise.all`).
   - Stop loading scenery chunks (`includeScenery: false`) on the main thread when the Web Worker is enabled (load lazily only on fallback).
   - Stop blocking Frame 1 on synchronous main-thread `radnor` / far-reach building (`finishNear` only for reaches truly in immediate foreground, e.g. `< 450 m`; dispatch horizon reaches to the Web Worker immediately).
3. **Zero-loss boot CPU & memory fixes (`src/water-field.js`, `src/ground.js`, `src/grass.js`, `src/people.js`, `src/cruisers.js`, `src/ordinary-buildings.js`):**
   - Fast Float32-to-HalfFloat bit-packer in `createWaterField` (skipping zero/inland cells) + trim `POOL_LAYERS` from `160` → `112` (-10 MB VRAM).
   - Eliminate per-tuft `Array.from` / `Vector3` allocations in `createColorReader` & `packTufts`.
   - Eliminate per-sample array allocations in `people.js` `Frame.in` / `gradient` (cutting `createLifeboat` startup CPU).
   - Tag `cruisers.moor()` with `userData.staysApart = true` (eliminating un-instanced 17 MB boat duplication in lower reaches) and cache `ordinary-buildings` textures once across reaches.

### Follow-Up Batches
- **Batch 2 ([cancelled](#batch-2-results-cancelled)):** Preserve indices in `util.mergeParts()`, batch `weir` static scenery through `layeredScenery.gather()`, split `weir-terrace-people` per pub (with static pose past 160 m), and make `weir` streamable/evictable.
- **Batch 3 ([tested](#batch-3-hardware-test-results) and [closed](#3-outcome)):** Reflection `samples: 0`, `reflection2: 250 m` and no `surfaceRelief`, all from Tier 1 down. Everything else was dropped.

---

## Batch 2 Results (Cancelled)

Batch 2 was prototyped after Batch 1 and **cancelled, as it made no frames faster**. The prototype gathered the weir's plain scenery by group, joined the two finishes of each fleet of moored cruisers into one mesh, and split the Ferry Road customers into three clusters.

It did cut the draw calls, though by less than item 2 predicts (one frame at the usual start, `?sky=afternoon`):

| Draw calls (triangles) | After Batch 1 | Prototype |
| --- | ---: | ---: |
| Main view | 181 (1,326k) | 140 (1,394k) |
| Reflection | 170 (828k) | 127 (894k) |
| Shadows | 66 (740k) | 44 (735k) |
| **Total** | **417 (2,894k)** | **311 (3,023k)** |

But that did not help on an integrated AMD Radeon 880M, at 1280×720 and Tier 0. Each figure is the median of 240 frames:

| Round | Whole frame, after Batch 1 | Whole frame, prototype | Scene appears, after Batch 1 | Scene appears, prototype |
| --- | ---: | ---: | ---: | ---: |
| 1 | 8.4 ms | 9.4 ms | 5.8 s | 6.4 s |
| 2 | 6.9 ms | 8.1 ms | 5.9 s | 6.7 s |
| 3 (disturbed) | 7.6 ms | 11.5 ms | 6.0 s | 9.3 s |

These are rough, as the machine was doing other work and a repeat at 1920×1200 was not finished. They show no sign of a gain, and a later start.

Also found:

- **Batching the weir is not lossless.** Gathering clips colours brighter than 1, which would darken the grass at Manor Road Flats, and rounds normals and colours to bytes.
- **`util.mergeParts()` cannot simply keep indices.** Contact shading skips indexed meshes, and needs separate triangles to work on.
- **Customers already hold still** beyond 160 m.
- **Releasing the weir** far downstream would save memory and start-up time, but not frame time. It has [its own outline](../plans/weir-eviction.md).

**For later batches:** prototype on real graphics hardware before designing in detail. Draw calls are a poor guide to frame time here.

---

## Batch 3 Hardware Test Results

Each Batch 3 item was prototyped or upper-bound tested on the integrated **AMD Radeon 880M** (`ANGLE / radeonsi ACO`, headless Chromium) using hardware WebGL2 GPU timer queries (`EXT_disjoint_timer_query_webgl2`) per render pass, paused at exact spawn poses so every variant rendered the identical frame. Tests ran at **full power** and in **`power-saver`** mode (~25–28% slower GPU clocks, as a proxy for weaker/mobile GPUs), alongside a live WebGL texture and renderbuffer VRAM audit.

### 1. Per-Pass GPU Timings (Median ms, Tier 0 unless noted)

| Scene / Variant | Total GPU (full) | Total GPU (`power-saver`) | Main (`ps`) | Refl (`ps`) | Shadow (`ps`) | Wake (`ps`) | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **Weir 720p baseline** | 5.04 | — | — | — | — | — | Full power: Main 2.31, Refl 1.92, Shadow 0.71 |
| **Weir 1080p baseline** | **6.40** | **8.18** | 5.19 | 1.97 | 0.97 | 0.06 | 197/1632k M · 188/1078k R · 66/740k S |
| ↳ Item 1: no `surfaceEffects` | 6.20 | 8.05 | 5.05 | 1.96 | 0.97 | 0.06 | -0.13 ms (-1.6%) ceiling |
| ↳ Item 1: no `grassDetail` | 6.40 | 8.25 | 5.26 | 1.97 | 0.97 | 0.06 | 0.00 ms ceiling |
| ↳ Item 2: shadow tree LOD 1 / LOD 2 | 6.22 / 6.10 | 8.19 / 8.03 | 5.28 / 5.25 | 1.98 / 1.97 | 0.86 / 0.76 | 0.06 | Shadow tris 740k → 672k (-9%) / 655k |
| ↳ Item 3: refl `samples` 2 / **0** | 6.43 / **6.06** | 7.93 / **7.69** | 5.15 / 5.19 | 1.75 / **1.47** | 0.97 | 0.06 | `samples: 0` cuts refl 25% + frees ~14 MB |
| ↳ Item 3: **`samples: 0` + `LOD 250 m`** | **5.93** | **7.47** | 5.13 | **1.32** | 0.95 | 0.06 | **-0.65 ms (-33% refl / -9% frame)** |
| ↳ Item 4: `anisotropy = 4` | 6.54 | 8.12 | 5.15 | 1.96 | 0.95 | 0.06 | No measurable gain |
| ↳ Item 5: wake `512` (1x / 2x steps) | 6.60 / 6.77 | 8.14 / 8.18 | 5.16 / 5.19 | 1.97 / 1.95 | 0.97 | 0.04 / 0.08 | vs `640` wake 0.06 / 0.12 ms (-0.02/-0.04 ms) |
| ↳ Quality Tiers 1 / 2 / 3 | 6.29 / 5.61 / 4.39 | **8.11 / 7.25 / 5.82** | 5.24 / 5.07 / 3.88 | 1.85 / 1.68 / 1.56 | 0.96 / 0.24 / 0* | 0.06 | Tier 1 saves only 0.07–0.11 ms |
| **Weir 1440p baseline** | **8.18** | **10.40** | 7.29 | 2.03 | 0.99 | 0.06 | HiDPI / pixel-fill stress |
| ↳ Item 1: no `surfaceEffects` / no `grassDetail` | 8.13 / 8.21 | 9.93 / 10.47 | 6.91 / 7.36 | 1.98 / 2.02 | 0.98 / 0.99 | 0.06 | -0.47 ms (-4.5%) / 0.00 ms |
| ↳ Item 3: **`samples: 0` + `LOD 250 m`** | **7.75** | **9.70** | 7.25 | **1.37** | 0.99 | 0.06 | **-0.66 ms (-33% refl / -7% frame)** |
| **Radnor 1080p baseline** (tree-heavy) | **5.74** | **7.19** | 3.75 | 2.58 | 0.80 | 0.06 | Heaviest reflection & tree shadow reach |
| ↳ Item 1: no `surfaceEffects` / no `grassDetail` | 5.55 / 5.64 | 6.86 / 7.04 | 3.50 / 3.67 | 2.52 / 2.53 | 0.78 / 0.79 | 0.06 | -0.33 ms (-4.6%) / -0.15 ms (-2%) |
| ↳ Item 2: **shadow tree LOD 1** | 5.53 | **6.77** | 3.68 | 2.53 | **0.50** | 0.06 | Shadow tris 483k → 359k (-26%); -38% shadow |
| ↳ Item 3: **`samples: 0` + `LOD 250 m`** | **5.33** | **6.58** | 3.65 | **2.10** | 0.77 | 0.06 | **-0.48 ms (-19% refl / -8.5% frame)** |
| **Barge-lock 1080p baseline** (close walls) | **5.72** | **7.08** | 5.21 | 1.01 | 0.81 | 0.06 | Worst case for `surfaceEffects` |
| ↳ Item 1: **no `surfaceEffects`** | **4.05** | **5.01** | **3.20** | 0.93 | 0.82 | 0.06 | **-2.07 ms (-29% frame)**; `relief` -0.67, `weather` -0.97 (full) |
| ↳ Item 1: no `grassDetail` | 5.55 | 7.45 | 5.49 | 1.06 | 0.85 | 0.06 | 0.00 ms |
| ↳ Item 2: shadow tree LOD 1 | — | 6.97 | 5.27 | 1.02 | 0.62 | 0.06 | -0.19 ms (-23% shadow) |

*\*At Tier 3, `shadowInterval: 2` updates every other frame, so median shadow time is 0 ms.*

### 2. Live WebGL VRAM Audit (`1920×1080`, Tier 0)

- **`weir-start`:** **314.3 MB** (`278.8 MB` textures + `35.5 MB` renderbuffers), plus ~137 MB geometry — high enough to risk `webglcontextlost` or tab kills on phones.
  - 15× `1024×1024` `RGBA8+mip`: **80.0 MB**
  - Reach `336×336` `DataArrayTexture`s: **48.2 MB**
  - `162×162×160` `water-field` (`RGBA16F`): **32.0 MB**
  - `2048×2048` shadow map + depth renderbuffer: **32.0 MB**
  - `lock-islands` `4096×768` `RGBA8+mip`: **16.0 MB**
  - `768×432` `4× MSAA` reflection renderbuffers (`RGBA16F` 10.1 MB + depth 5.1 MB): **15.2 MB**
- **`richmond-bridge`:** **181.1 MB** (`145.6 MB` textures + `35.5 MB` renderbuffers) before weir textures upload; cruising from the weir accumulates both.

### 3. Outcome

Batch 3 is closed. Tier 0 keeps its full quality, and the three changes worth making apply from **Tier 1 down**, where a device is already struggling. They give Tier 1 a real step that does not blur the picture, as before it saved only 0.07–0.11 ms.

| Done | How |
| --- | --- |
| No smoothing of reflections (`samples: 0`) | `reflectionSamples` in `QUALITY_TIERS` |
| Simplest trees in reflections from 250 m instead of 700 m | `reflectionLodDistance` in `QUALITY_TIERS` |
| No `surfaceRelief` at Tier 1, as well as Tiers 2–5 | `lastTier` in `src/effects.js` |

Checked on the Radeon 880M at 1280×720 by switching between Tiers 0, 1 and 2 and back. From Tier 0 to Tier 1, GPU time in the barge lock fell from 4.9 to 4.3 ms, then from 4.7 to 4.5 ms when repeated. At the weir there was no measurable change. In still pictures the lock's stone is slightly flatter, and no change could be seen in the water. Shimmer in motion has not been checked.

| Dropped | Why |
| --- | --- |
| Smaller `CanvasTexture`s | No effect on frame time. The 60–80 MB saving is an estimate that needs nearly all the large sheets halved in width and height, and how that looks close up is untested. Textures are made before the quality tier is known, so Tier 0 would lose detail too. Worth another look if phones prove to run short of memory. |
| Shadow pass tree LOD 1 | Up to 0.30 ms at Radnor and about 0.1 ms at the weir, and shadows could jump as trees change. Swapping inside `plantBatches.limitShadows()` does nothing, as Three.js reads `object.geometry` before it calls `onBeforeShadow`, so it would need a swap before and after the whole pass. |
| Noise textures for `surfaceEffects` and `grassDetail` | At most 1.6–4.6% in normal views, and textures would recover only part of that. Close to lock walls, dropping `surfaceRelief` at Tier 1 is simpler. |
| `anisotropy: 8 → 4` | No measurable gain. |
| Wake at `512` | Saves 0.02 ms for each step. |
| Alternating reflections | `REFLECTION_MOVE_LIMIT_SQ` in `src/water.js` already forces a fresh reflection whenever the camera moves, to avoid jitter. |

**Reading the timings:** differences of 0.1 ms or so are within the noise, as some variants that do less work measured 0.1–0.4 ms slower. No phone was tested, so gains there are unknown.
