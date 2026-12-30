# Performance Review

> **Historical snapshot (5-reach build).** Most recommendations here (including pre-baked fields and reach streaming) have since been implemented across [Phases 1–3](../plans/done/phase-3-performance.md); see the follow-up [performance-architecture-review.md](./performance-architecture-review.md) and [release notes](../release-notes/phase-3-performance.md).

A performance review of **Teddington Weir Pool** (`weir-pool-3d`) as of the five-reach build (`weir`, `radnor`, `eel-pie`, `ham-house`, `petersham`), focused on three goals:

1. **Faster start-up** (time from navigation to first interactive frame)
2. **More headroom to expand the playable world** (Richmond, Richmond Lock, and beyond without hitting mobile memory or WebGL 2 limits)
3. **Smoother gameplay at higher resolutions** without reducing graphical fidelity

Recommendations are ordered by **impact** first and **size of work** second (highest-impact, lowest-effort wins at the top).

---

## Measured Baseline

Measured in headless Chromium (1280×720, `#fixed`) against the current five-reach build. CPU timings, memory counts, draw calls, and triangle counts are exact; GPU frame times are omitted where SwiftShader software rasterisation would skew them, and GPU memory is calculated from texture dimensions, formats, mipmaps, and vertex buffer byte lengths.

### Start-up Breakdown

| Metric | Measured | Notes |
| --- | --- | --- |
| Script tags loaded | **127 files** (**3.32 MB** unminified) | Synchronous `<script>` tags in `index.html`, parser-blocking |
| `clearanceField.create` (5 reaches) + `measureCoarsely` | **921 ms** | Distance transforms on CPU (`src/clearance-field.js`) |
| `clearanceAsLast` (3 extra distance transforms) | **236 ms** | Re-runs `clearanceField.create` for `radnor`, `eel-pie`, `ham-house` |
| `solveReachFlow` (5 reaches) | **1,170 ms** | Conjugate-gradient PDE solver per reach (`src/reach-flow.js`) |
| `createWater` (incl. `createWaterField` 286 ms) | **381 ms** | 10.08M `toHalfFloat()` conversions in JS + procedural textures |
| `createLifeboat` + `createRiverTraffic` + `createWildlife` | **733 ms** | `createLifeboat` alone is 332 ms; `createRiverTraffic` is 349 ms |
| Weir-reach fixed scenery (15 `create*` modules) | **~725 ms** | `structures`, `slipway`, `ferry-road`, `footbridge-beach`, `wharf*`, `lock-islands`, etc. |
| `createLandscape` (excl. `clearanceAsLast`) | **~1,666 ms** | `ground.createGround` 216 ms, `layeredScenery.gather` 513 ms, planting/banks/landmarks ~937 ms |
| Compiled WebGL shader programs | **93 programs** | Compiled synchronously via `addToScene` (called twice per group + `gl.flush()`) |
| **Total measured JS boot work (desktop CPU)** | **~5.8 s** | Plus network waterfall for 127 scripts and GPU shader compilation (2–3× slower on mobile) |

### Memory & World-Area Footprint

| Resource | CPU RAM | GPU VRAM (est.) | Notes |
| --- | --- | --- | --- |
| Geometry buffers (301 unique geometries) | **145.6 MB** | **~145.6 MB** | `eel-pie-reach` alone is **34.8 MB** (over its 25 MB budget) |
| `CanvasTexture`s (136 textures) | **159.4 MB** | **~224.2 MB** | Backing `<canvas>` elements retained in CPU RAM forever |
| `DataArrayTexture`s (10 textures) | **106.2 MB** | **~135.0 MB** | `fieldTiles` (20.2 MB, **96 / 256 layers**) + 9 `layeredScenery` arrays (86.1 MB CPU / ~115 MB GPU) |
| Render targets & shadow map | — | **~25–45 MB** | 2048² shadow map, 1024² foam, 2× 800² HalfFloat wake (10.2 MB), half-res HalfFloat reflection, PMREM, MSAA |
| **Total estimated footprint** | **~411 MB+** | **~530–550 MB** | On iOS Safari / unified-memory mobile devices this is already near tab-eviction limits |

### Runtime Rendering & Frame Costs

| Viewpoint | Reflection Pass | Main Pass | Wake Sim | Per-Frame JS (non-render) |
| --- | --- | --- | --- | --- |
| `weir-start` | **235 calls / 1.16M tris** | **241 calls / 1.27M tris** | 800×800 HalfFloat (1–4×/frame) | ~2.4 ms |
| `radnor-gardens` | **235 calls / 1.16M tris** | **239 calls / 1.25M tris** | 800×800 HalfFloat | ~2.4 ms |
| `eel-pie-bridge` | **184 calls / 0.96M tris** | **187 calls / 1.08M tris** | 800×800 HalfFloat | ~2.4 ms |
| `ham-house-slipway` | **159 calls / 0.97M tris** | **164 calls / 1.12M tris** | 800×800 HalfFloat | ~2.4 ms |

**Key takeaway:** Per-frame JS logic is already very lean (~2.4 ms). Runtime performance at higher resolutions is overwhelmingly **GPU fill-rate, triangle-throughput, and draw-call bound** (over 2.4M–3.0M triangles/frame across main + reflection + shadow passes, plus a heavy water shader and MSAA). Meanwhile, **start-up** is bound by synchronous CPU field generation + 127 unbundled scripts, and **world-area headroom** is bound by retained CPU texture buffers, duplicated `layeredScenery` texture arrays, un-indexed geometry bloat, and loading all reaches up front.

---

## Prioritized Summary Matrix

Ordered by **Impact** (High → Low), then **Size of Work** (XS → XL).

| # | Recommendation | Status | Impact | Size | Start-up | World Headroom | High-Res FPS |
| --- | --- | --- | --- | --- | :---: | :---: | :---: |
| 1 | Release CPU backing buffers after GPU texture upload | **Done** | **High** | **S** | — | **+++** | — |
| 2 | Optimize planar reflection pass (cap size, cull detail, tighten haze) | **Done** | **High** | **S–M** | — | — | **+++** |
| 3 | Batch `weir`-reach plants & ground tiles like lower reaches | **Done** | **High** | **S–M** | + | + | **+++** |
| 4 | Share common textures across reaches & stop upscaling small layers | Open | **High** | **S–M** | **++** | **+++** | + |
| 5 | Trim water fragment shader fetches & wake simulation cost | **Done** | **High** | **S–M** | — | — | **+++** |
| 6 | Speed up / offload or pre-bake `clearanceField` & `riverFlow` | Open | **High** | **M** | **+++** | **++** | — |
| 7 | Bundle & minify scripts for deployment (keep zero-build dev) | Open | **High** | **M** | **+++** | + | — |
| 8 | Keep geometry indexed, quantized & instanced in `layeredScenery` / `mergeParts` | Partial | **High** | **M–L** | **++** | **+++** | + |
| 9 | Stream reaches in/out on demand & use a rolling `fieldTiles` allocator | Part done: far reaches are built after the first picture (`src/reach-builder.js`), but never let go | **Very High** | **L–XL** | **+++** | **+++** | **++** |
| 10 | Right-size oversized procedural `CanvasTexture`s & dense static landmarks | Open | **Medium–High** | **S** | **++** | **++** | + |
| 11 | Smarter `adaptQuality` & high-DPI MSAA strategy | Open | **Medium–High** | **S–M** | — | — | **++** |
| 12 | Reduce shader program count & synchronous `gl.flush()` stalls at boot | **Closed**, no change | **Medium** | **S** | **++** | — | + |
| 13 | Optimize `spray.js` overdraw, buffer uploads & distant weir emission | **Done** | **Medium** | **S** | — | — | **++** |
| 14 | Tighten haze/radial culling & shadow-caster set | **Done**, in part | **Medium** | **S** | — | + | **++** |
| 15 | Per-frame micro-optimizations (allocations, minimap & DOM throttling) | **Done** | **Low** | **XS** | — | — | + |

---

## Detailed Findings & Recommendations

### Tier 1 — High Impact, Small-to-Medium Work (Do First)

#### 1. Release CPU Backing Buffers After GPU Texture Upload — **Done**
- **Impact:** High (World Headroom) · **Size:** Small (S) · **Status:** Implemented
- **Where:** `src/util.js` (`releaseAfterUpload`, `canvasTexture`), `src/layered-scenery.js` (`createLayers`, `gatherGround`), `src/water-field.js` (`createTileTexture`), `src/plant-batches.js` (`createModelTexture`), `src/water.js` (`gridTexture`)
- **Finding:** Every `CanvasTexture` (136 textures = **159.4 MB** CPU RAM) kept its `<canvas>` bitmap allocated in CPU memory indefinitely after Three.js uploaded it to WebGL. Likewise, all 10 `DataArrayTexture`s (**106.2 MB** CPU RAM) kept their `Uint8Array` / `Uint16Array` backing arrays alive forever. Together, **~265 MB of CPU RAM** sat idle after frame 1.
- **Implemented:** Added `WeirPool.util.releaseAfterUpload(texture)` (hooking `texture.onUpdate` to zero out `<canvas>` dimensions or null out typed-array `image.data` after first GPU upload), wired it into all static texture factories, and released temporary ground-tile and `layeredScenery` scratch canvases immediately after copying. Measured retained CPU texture memory after initial render dropped **~82%** (remaining ~52 MB are off-screen textures that free as soon as they enter view and upload).
- **Fidelity impact:** None.

---

#### 2. Optimize the Planar Reflection Pass Without Losing Visual Fidelity — **Done**
- **Impact:** High (High-Res FPS) · **Size:** Small–Medium (S–M) · **Status:** Implemented
- **Where:** `src/water.js` (`createReflection`, `resize`), `src/main.js` (`resize`, `hideHazyScenery`)
- **Finding:** Every frame, `reflection.update()` re-rendered the entire scene (**235 draw calls, 1.16M triangles** at `weir-start` and `radnor-gardens`) into a `HalfFloatType` render target sized at `width * ratio * 0.5 × height * ratio * 0.5` (up to **1920×1080 HalfFloat** at 4K/2× DPR), only for the water shader to distort it with wave normals and a 3-tap vertical smear.
- **Implemented:** Capped the reflection target's longest side to `640 px` (`MAX_REFLECTION_EDGE`) and constructed it at `(1, 1)` initially; excluded `footbridgePeople` and `lockPeople` from reflections (keeping `wildlife` and `pontoonWatcher` reflected for full fidelity); tightened reflection haze culling to `85%` of `scene.fog.far` (`REFLECTION_HAZE_SHARE`); and hoisted scratch vectors/quaternions in `reflection.update()` and `hideHazyScenery()`.
- **Fidelity impact:** Negligible; ripples and the 3-tap smear already mask sub-pixel reflection detail.

---

#### 3. Batch `weir`-Reach Plants & Ground Tiles Like the Lower Reaches — **Done**
- **Impact:** High (High-Res FPS, Start-up) · **Size:** Small–Medium (S–M) · **Status:** Implemented
- **Where:** `src/landscape.js` (`addGround`, `addVegetation`), `src/layered-scenery.js` (`gatherGround`), `src/reach-scenery.js`, `tools/world-check.js`
- **Finding:** Unlike the four lower reaches, the `weir` reach emitted **112 separate `InstancedMesh`es** for plants (75 shadow casters) and **37 separate ground-tile meshes**, causing `weir-start` to submit **241 main + 235 reflection draw calls/frame**.
- **Implemented:** Extracted shared `WeirPool.layeredScenery.gatherGround(meshes, name)` for both `weir` and lower reaches, batched `weir` vegetation with `plantBatches.gather()` into 300 m cells, fixed `findHazyScenery` to use `piece.boundingSphere` on batched plants, and added `{ isBatched = true }` on `createLandscape` so `tools/world-check.js` stays compatible. Total scene meshes dropped **402 → 286**, instanced meshes **165 → 83**, shadow casters **249 → 193**, and draw calls dropped **~33–49%** across all reaches (`weir-start`: `241 → 160` main, `235 → 129` reflection).
- **Fidelity impact:** None.

---

#### 4. Share Common Textures Across Reaches & Stop Upscaling Small Layers in `layeredScenery`
- **Impact:** High (World Headroom, Start-up) · **Size:** Small–Medium (S–M)
- **Where:** `src/ordinary-buildings.js` (`createWallMaterials`, `createRoofMaterial`), `src/layered-scenery.js` (`createLayers`), `src/reach-scenery.js`
- **Finding:**
  - `createOrdinaryBuildings()` regenerates 4 facade textures (`256×256`) and 1 roof texture (`128×128`) **from scratch for every reach** (5 times total).
  - `layeredScenery.createLayers(images, 512)` tiles every texture smaller than `512×512` up to a full `512×512` layer (**1 MB CPU + 1.33 MB GPU per layer**), and duplicates shared textures (`bankMaterials.wall`, `bankMaterials.earth`, plus the 5 ordinary-building textures) inside **every single reach's** `DataArrayTexture`. Across the 4 lower reaches, scenery `DataArrayTexture`s alone consume **56.6 MB CPU / ~75.5 MB GPU** (and ground `DataArrayTexture`s another **32.5 MB CPU / ~43.3 MB GPU**).
  - `layeredScenery.gather` also spends **513 ms** on startup doing `drawImage` + `getImageData` + row-flipping loops for all these redundant 512×512 layers.
- **Recommendation:**
  - Cache and reuse the `ordinary-buildings` materials/textures once across all reaches (preserving visual variety via vertex-color tinting, which it already uses).
  - Bucket `layeredScenery` textures by native resolution (e.g., one `256×256` array for 128/256 textures, one `512×512` array for 512 textures) — or pack small textures into a shared 2D atlas — so a `128×128` roof texture does not inflate 16× into a `512×512` layer.
  - Share a single common `DataArrayTexture` for textures used in every reach (`bankMaterials`, `ordinary-buildings`, common wood/brick/slate).
- **Fidelity impact:** None.

---

#### 5. Trim Water Fragment Shader Fetches & Wake Simulation Cost — **Done**
- **Impact:** High (High-Res FPS) · **Size:** Small–Medium (S–M) · **Status:** Implemented
- **Where:** `src/water.js` (`WAKE_AREA`, `tileSmoothly`, `createWakeSimulation`, `createWaterMaterial`)
- **Finding:** On high-resolution screens, tidal water covers 40–60% of pixels, and every pixel executed ~23 texture fetches (many with `anisotropy = 8`) plus an **800×800 HalfFloat** ping-pong wake pass at 60 Hz.
- **Implemented:**
  - Lowered `ripples` and `froth` anisotropy from `8` to `4`.
  - Reduced `wakeMap` sampling in the water fragment shader from 5 fetches to 3 (reusing centre `.r`/`.a` with forward-difference slope scaled by `WAKE_CELL`).
  - Guarded disturbed-water `ripples` (2 fetches) and `driftingFroth` (4 fetches) behind conservative thresholds using precomputed `dFdx(p)`/`dFdy(p)` and `textureGrad` (spec-compliant in WebGL 2, skipping 6 anisotropic fetches on calm open water), and compiled `carriedRipples` only under `#ifdef TIDAL`.
  - Reduced `WAKE_AREA.cells` from `800` to `640` (**-36%** wake pixels and VRAM, 10.2 MB → 6.55 MB), deriving `WAKE_STIFFNESS` from `RIPPLE_SPEED` / `PUSH_ACCELERATION` / `WAKE_CELL` and scaling the breaking-slope constant by `0.5 / WAKE_CELL` so physical ripple speed and breaking threshold remain unchanged.
- **Fidelity impact:** None to negligible.

---

#### 6. Speed Up, Offload, or Pre-Bake `clearanceField`, `riverFlow`, and `waterField`
- **Impact:** High (Start-up, World Headroom) · **Size:** Medium (M)
- **Where:** `src/clearance-field.js`, `src/river-flow.js`, `src/reach-flow.js`, `src/world.js` (`clearanceAsLast`), `src/water-field.js`
- **Finding:** **2.61 seconds** (~45% of all JS startup time on desktop; 5–8+ seconds on mobile) is spent computing completely deterministic, static fields from map data on every page load:
  - `clearanceField.create` (5 reaches): **908 ms**
  - `clearanceAsLast` (re-running distance transforms for `radnor`, `eel-pie`, `ham-house` just to keep planting deterministic): **236 ms**
  - `solveReachFlow` (5 reaches): **1,170 ms**
  - `createWaterField` (10.08M JS `THREE.DataUtils.toHalfFloat()` calls): **286 ms**
  Every new reach adds another ~450–550 ms synchronously on the main thread.
- **Recommendation (progressive options):**
  - **Quick CPU wins (S):**
    - Use `Float32Array` instead of `Float64Array` in `clearance-field.js` `distanceTo()` (halves memory bandwidth; squared distances up to ~2000² fit well within 24-bit mantissa precision for the 1 m grid, or use `Int32Array` for exact integer squared distances!).
    - In `createWaterField()`, replace `THREE.DataUtils.toHalfFloat` (which does branchy JS math per scalar) with a small lookup-table/DataView batch helper or only compute `writePlace` for tiles/cells that aren't deep inland.
    - Eliminate `clearanceAsLast()` recomputation at runtime by either pre-computing the small join-strip delta or storing each reach's planted tree list / seed-independent offsets.
  - **Medium-term architectural win (M):**
    - **Pre-bake** the static clearance tiles and reach-flow velocity tiles in `tools/build_reach_data.py` into compact binary files (e.g. quantized `Int16`/half-float tiles per reach, ~200–400 KB gzipped per reach) and fetch them in parallel with scripts, **OR** run `clearanceField` + `solveReachFlow` in parallel **Web Workers** (one per reach, using `OffscreenCanvas` or pure-JS polygon rasterisation) while the main thread builds scenery. Pre-baking cuts the entire 2.61 s to ~50 ms of decode + upload and scales to arbitrary river length!
- **Fidelity impact:** None.

---

#### 7. Bundle & Minify Scripts for Production (While Keeping Zero-Build Dev)
- **Impact:** High (Start-up on real networks) · **Size:** Medium (M)
- **Where:** `index.html`, `package.json`
- **Finding:** `index.html` loads **127 separate `<script>` tags** totaling **3.32 MB** of unminified JS (plus `vendor/three.min.js` at 653 KB). Even over HTTP/2 with CDN compression, 127 synchronous parser-blocking scripts incur significant request scheduling, parse, and compile overhead — especially on mobile networks and cold caches.
- **Recommendation:**
  - Keep the zero-build multi-script `index.html` for local development, and add a tiny deploy-time build step (e.g. concatenating & minifying the `src/` scripts into 1 core bundle + optional per-reach chunks, or using `esbuild` if a devDependency is acceptable).
  - Expected result: ~3.32 MB raw → **~1.3–1.6 MB minified / ~350–450 KB Brotli/gzip** in **1–2 requests** instead of 127, cutting cold-load network + parse time dramatically.
- **Fidelity impact:** None.

---

### Tier 2 — High Impact, Medium-to-Large Work (Architectural Headroom)

#### 8. Preserve Indexed, Quantized & Instanced Geometry in `layeredScenery` and `mergeParts` — **Partial**
- **Impact:** High (World Headroom, Start-up) · **Size:** Medium–Large (M–L)
- **Where:** `src/layered-scenery.js` (`placedGeometries`, `pushTriangle`, `toGeometry`), `src/util.js` (`mergeParts`)
- **Implemented so far:** `src/layered-scenery.js` stores normals, colours and layers in bytes. Each corner takes **32 bytes instead of 56** (not 60, as below), so the merged scenery fell from **86 MB to 49 MB** and all geometry from **154 MB to 117 MB**, on the graphics card and, until the step below, again in main memory.
  - Colours are stored as square roots. They are in linear light and go as low as 0.004, so plain bytes would show steps in the darks.
  - Each attribute is a multiple of 4 bytes, not 3 or 2 as suggested below, as some graphics cards are slow with anything else. The layer shares the colour's fourth byte, which leaves room for 127 textures in a reach.
  - No pixel of the scenery changed by more than 3 levels of 255 in six views.
- **Main-memory copy (done):** `releaseGeometry` in `src/util.js` lets go of each mesh's arrays as they are uploaded, so geometry is held once instead of twice. Main memory held for arrays of all kinds falls from **161 MB to 50 MB** once all the scenery has been drawn; pieces not seen yet keep theirs until they are. Geometry that changes while the game runs must be marked with `keepShape` first, as the two flags are.
- **Indexing the merged scenery (done):** `src/layered-scenery.js` keeps each different corner once, as 53% were exact copies. The merged scenery falls again from **49 MB to 27 MB**, and all geometry from **117 MB to 95 MB**, with every triangle the same as before, bit for bit. Finding the copies takes about 0.1 s, but corners are now written straight into their packed form, so gathering the scenery is quicker overall: about **0.6 s instead of 1.0 s** in headless Chromium.
- **Still open:** instancing, and `mergeParts`, whose shapes in the weir's reach, boats and people take 56 MB unindexed. About 27 MB of that is copies.
- **Finding:** Geometry buffers currently take **145.6 MB in CPU RAM + ~145.6 MB on the GPU (~291 MB total)**:
  - `eel-pie-reach`: **34.8 MB** (exceeds its 25 MB budget in `docs/plans/done/tiled-world.md`)
  - `radnor-reach`: **17.4 MB**, `ham-house-reach`: **16.2 MB**, `petersham-reach`: **16.3 MB**
  - Root causes:
    1. `layeredScenery.js` calls `geometry.toNonIndexed()` on every mesh, expanding indexed meshes by **1.5×–3×**.
    2. `layeredScenery.js` un-instances every `InstancedMesh` inside a reach (`placedGeometries` clones the full geometry for every instance!) unless `userData.staysApart` is set.
    3. Every vertex stores **60 bytes** (`position` 12B, `normal` 12B, `uv` 8B, `color` 12B, `finish` 4B, `layer` 8B) — all `Float32` except `finish`.
    4. `util.mergeParts()` also un-indexes every geometry and always allocates `uv` + `color` `Float32` buffers even when unused.
- **Recommendation:**
  - Keep geometries **indexed** through `mergeParts` and `layeredScenery.gather` (using `Uint16Array` / `Uint32Array` index buffers).
  - Quantize vertex attributes in `layeredScenery.toGeometry()` (and `mergeParts`):
    - `normal`: `Int8BufferAttribute(..., 3, true)` (3 B instead of 12 B — **75% smaller**)
    - `color`: `Uint8BufferAttribute(..., 3, true)` (3 B instead of 12 B — **75% smaller**)
    - `layer`: `Uint8BufferAttribute(..., 2, false)` (2 B instead of 8 B — **75% smaller**)
    - This cuts per-vertex size from **60 B → 28 B** (**53% reduction** before even counting indexing!).
  - Leave large `InstancedMesh`es (repeated bollards, piles, windows, moored boats, etc.) instanced rather than baking them into unique world-space triangles.
  - Combined savings: **~60–75% reduction in geometry memory** (~180–220 MB saved across CPU + GPU), plus faster `layeredScenery.gather` (currently 513 ms) and lower GPU vertex-fetch bandwidth.
- **Fidelity impact:** None (8-bit normalized normals/colours are standard for diffuse/PBR scenery).

---

#### 9. Stream Reaches In/Out On Demand & Use a Rolling `fieldTiles` Allocator
- **Impact:** Very High (Start-up, World Headroom, High-Res FPS) · **Size:** Large–XL (L–XL)
- **Where:** `src/reaches.js`, `src/landscape.js`, `src/reach-scenery.js`, `src/water-field.js`, `src/main.js`
- **Finding:** Everything in all 5 reaches is loaded, solved, built, and uploaded before the first frame renders. Extending to Richmond and Richmond Lock (+2 reaches, ~516 buildings) will:
  - Push `fieldTiles` from **96 layers** to ~135–145 layers (and any further extension hits WebGL 2's **256-layer minimum guarantee**).
  - Push total memory well past 700–800 MB, causing mobile browser crashes.
  - Linearly increase startup time with every reach added.
- **Recommendation:**
  - Implement Phase 8 from `docs/plans/done/tiled-world.md`: build only the starting reach and its immediate neighbour before revealing frame 1, then load reaches dynamically (via `<script>` / `fetch`, as `birdsong-recordings.js` already does) when the boat approaches within ~1200 m, and `dispose()` geometries, materials, and textures when >1500 m past them.
  - Replace the static `fieldTiles` `DataArrayTexture` with a fixed-capacity slot pool (e.g. 64–96 layers covering active reaches) updated via `gl.texSubImage3D` (or upgrade Three.js past r159 so `DataArrayTexture` supports partial layer updates).
  - Note: Implementing Items #1, #4, #6, and #8 first will already cut per-reach memory by ~60–70% and startup time by >50%, buying substantial headroom even *before* full streaming is needed.
- **Fidelity impact:** None (haze hides scenery beyond ~1050 m).

---

### Tier 3 — Medium Impact, Small-to-Medium Work

#### 10. Right-Size Oversized Procedural `CanvasTexture`s & Dense Static Landmarks
- **Impact:** Medium–High (World Headroom, Start-up) · **Size:** Small (S)
- **Where:** `src/lock-islands.js`, `src/ferry-road.js`, `src/wharf.js`, `src/lifeboat.js`, `src/slipway.js`
- **Finding:** Several individual `weir`-reach modules dominate both texture memory and startup build time:
  - `src/lock-islands.js` (`child_25_Group`): allocates a **4096×768** `CanvasTexture` (**16.8 MB GPU + 12.6 MB CPU**) plus a 1024×1024 texture and **6.70 MB** of geometry (93 ms build).
  - `src/ferry-road.js` (`child_14_Group`): **10.95 MB** of geometry (248,790 vertices!) + a **2048×1024** `CanvasTexture` (**11.2 MB GPU + 8.4 MB CPU**), 96 ms build.
  - `src/wharf.js` (`child_17_Group`): **2048×1024** `CanvasTexture` (**11.2 MB GPU + 8.4 MB CPU**), 3.88 MB geometry.
  - `src/lifeboat.js` (`child_6_Group`): takes **332 ms** to build, allocates **4 × 1024×1024** `CanvasTexture`s (**22.4 MB GPU + 16.8 MB CPU**) and **4.31 MB** of geometry (81,392 vertices).
  - `src/slipway.js` (`child_13_Group`): 3 × 1024×1024 / 512×2048 textures (**16.8 MB GPU + 12.6 MB CPU**), 101 ms build.
- **Recommendation:**
  - Audit whether `lock-islands` needs 4096×768 (likely 2048×512 or tiling 512×512 is indistinguishable from the water, saving 12+ MB GPU), and whether `ferry-road` / `wharf` need 2048×1024.
  - Check why `lifeboat` has 4 separate 1024×1024 textures (likely 1 boat atlas + 3 crew textures?) and why its build takes 332 ms (often high-segment `TubeGeometry` / `CylinderGeometry` or expensive canvas loops).
- **Fidelity impact:** None if sized to match viewing distance.

---

#### 11. Smarter `adaptQuality` & High-DPI Anti-Aliasing Strategy
- **Impact:** Medium–High (High-Res FPS) · **Size:** Small–Medium (S–M)
- **Where:** `src/main.js` (`renderer` init, `resize`, `adaptQuality`), `src/sky.js`, `src/water.js`
- **Finding:**
  - `WebGLRenderer` enables hardware MSAA (`antialias: true`, typically 4× MSAA) even at `devicePixelRatio = 2`. On 4K/Retina displays, 4× MSAA dramatically increases framebuffer bandwidth and memory while providing little benefit on high-DPI screens (and none on alpha-tested foliage).
  - `adaptQuality()` only scales down main canvas resolution (`quality` from `1.0` down to `0.45`), making the whole image blurry as the *first* reaction to a slow frame.
- **Recommendation:**
  - Consider disabling hardware MSAA when effective pixel ratio ≥ 1.75 (or offering/auto-selecting it based on DPR), freeing substantial fill-rate for native-resolution sharpness.
  - Add tiered quality degradation in `adaptQuality()` *before* dropping main viewport resolution:
    1. Reduce reflection resolution (and/or update reflections every 2nd frame when camera angular velocity is low).
    2. Step shadow map from `2048` → `1024` (or keep `2048` on desktop and `1024` on mobile).
    3. Only drop main viewport resolution as a last resort.
- **Fidelity impact:** Improves perceived sharpness at high resolution when GPU-constrained.

---

#### 12. Reduce Shader Program Count & Synchronous `gl.flush()` Stalls at Start-up — **Closed, no change needed**
- **Impact:** Medium (Start-up) · **Size:** Small (S)
- **Where:** `src/main.js` (`addToScene`), `src/layered-scenery.js`
- **Outcome:** Measured in headless Chromium, and there is no stall to remove. All 18 flushes take **1.1 ms** together, and asking for shader results about **14 ms**. The flushes are deliberate: they start the browser compiling while the scenery is being built, which batching to the end would lose. Compiling twice is needed too, as the reflection's programs have no tone mapping. The findings and recommendation below are kept for reference only.
- **Finding:**
  - The scene compiles **93 WebGL shader programs** synchronously during startup.
  - `addToScene()` calls `renderer.compile(object, camera, scene)` **twice** per group (once with `reflectionStandIn`, once with `null`) and calls `renderer.getContext().flush()` after *every single* `addToScene()` call (18+ flushes during boot!).
  - Furthermore, because `renderer.compile` is called before `scene.environment` or all lights/fog/material combinations are settled or for every minor material permutation (`roughness`, `DoubleSide`, `vertexColors`, `alphaTest`, `map`), program count balloons.
- **Recommendation:**
  - Batch all `scene.add(...)` calls and run `renderer.compile(scene, camera)` once (or once per render target) with a single `gl.flush()` instead of 18+ incremental flushes, OR use `renderer.compileAsync()` (available in newer Three.js / `KHR_parallel_shader_compile`) so shader compilation overlaps with JS scene building without stalling.
  - Audit material permutations in `weir`-reach modules (e.g., standardising `vertexColors` and `side` where possible) to shrink the 93 compiled programs.
- **Fidelity impact:** None.

---

#### 13. Optimize `spray.js` Overdraw, Buffer Uploads & Distant Weir Emission — **Done**
- **Impact:** Medium (High-Res FPS) · **Size:** Small (S) · **Status:** Implemented
- **Where:** `src/spray.js` (`createGrainTexture`, `createPool`, `emitWeirSpray`), `src/main.js` (`frame`, `skipAhead`)
- **Finding:** `spray.js` uploaded all 7,500 particles (180 KB) every frame even when empty/paused, rasterised dead particles, evaluated 2 procedural `noise()` calls per fragment (even on `droplets` and `mist` where `raggedness == 0`), and emitted 1,900 weir particles/sec even 2 km downstream.
- **Implemented:**
  - Pre-baked a `128×128` tiling `RedFormat` grain noise texture (24×24 periodic cells, 16 KB, freed after upload via `releaseAfterUpload`) and guarded grain sampling with `if (tear > 0.0)` so `droplets` and `mist` skip it completely.
  - Clipped dead particles in the vertex shader (`look.y <= 0.0`), tracked `activeCount` per pool to hide empty pools and skip buffer uploads, and short-circuited `update(0)` when paused.
  - Gated `emitWeirSpray` on boat/camera distance to the weir (`1100 m` beyond weir span) and moved `spray.update` after `cameras.update` in `main.js` so `camera.position` is never stale on load/cuts. Verified all 3 spray pools stay hidden (`[false, false, false]`) at Ham House.
- **Fidelity impact:** None.

---

#### 14. Tighten Haze/Radial Culling & Shadow-Caster Set — **Done, in part**
- **Impact:** Medium (High-Res FPS) · **Size:** Small (S)
- **Where:** `src/main.js` (`hideHazyScenery`), `src/sky.js`, `src/plant-batches.js`
- **Implemented:** In `src/plant-batches.js`, plants that cast no shadow are left out of the shadow pass, and the 20 largest trees have batches of their own, so that others are not padded to their size. Shadow triangles fell by **10% to 37%** at the four places measured, and plant corners by 6%, for 3 more meshes. The picture is pixel for pixel the same.
- **Not done, on purpose:** Culling by distance from the camera would be **wrong**. The haze goes by depth ahead of the camera, so scenery at the sides that is farther off than `fog.far` can still be in plain view. Culling by reach would save nothing: the whole loop takes about 4 µs a frame. Three.js already leaves shadow casters outside the shadow's area undrawn.
- **Finding:**
  - `hideHazyScenery()` iterates over all **401** fogged meshes every frame and only checks the forward plane (`extent.center.dot(ahead) - extent.radius < limit`). Meshes far *behind* or *beside* the camera stay `visible = true` and must be re-tested by Three.js in both the main pass and the reflection pass.
  - **249 meshes** have `castShadow = true` (including 75 unbatched `weir` plant meshes and distant scenery). Every frame Three.js traverses all 249 shadow casters against the 96×96 m shadow frustum.
  - In `plantBatches.js`, every instance in a batch executes `corners = Math.max(...models)` vertex shader invocations (collapsing extra vertices to index 0 for smaller species in the same batch).
- **Recommendation:**
  - Cull at the **reach-group level first** (5 coarse bounding-sphere checks skip whole reaches in one go), then check radial distance (`camera.position.distanceToSquared(extent.center) < (fog.far + extent.radius) ** 2`) in addition to the forward plane.
  - In `plantBatches.js`, consider a 3rd size bucket (or splitting `reeds` / `shrub` / `medium trees` / `large trees`) if vertex-count variance within a batch is large, and ensure distant-only meshes (`past-last-reach`, far trees) have `castShadow = false`.
- **Fidelity impact:** None.

---

### Tier 4 — Low Impact, Trivial Work (Polish)

#### 15. Per-Frame Micro-Optimizations (Allocations, Minimap & DOM Throttling) — **Done**
- **Impact:** Low (GC smoothness / CPU hygiene) · **Size:** Extra Small (XS)
- **Where:** `src/main.js` (`hideHazyScenery`, `frame`), `src/water.js` (`reflection.update`), `src/chart.js` (`draw`)
- **Finding:**
  - ~~`reflection.update()` and `hideHazyScenery()` allocated temporary `Vector3` / `Quaternion` objects every frame~~ *(Fixed as part of #2)*.
  - `chart.draw()` clears and blits the `468×372` 2D minimap canvas every frame (60–120 Hz) even when the boat is stationary or moving slowly.
  - `element("speed").textContent = Math.round(dynamics.knots())` writes to the DOM every frame even when the integer value hasn't changed.
- **Implemented:** The speed is only written when the whole number changes, and the minimap is drawn at most 20 times a second.
- **Fidelity impact:** None.

---

## Suggested Implementation Roadmap

| Phase | Items | Expected Outcome |
| --- | --- | --- |
| **Phase A — Quick Wins** | ~~#1 (Release CPU texture buffers)~~, ~~#13 (`spray.js`)~~, ~~#14 (Shadow pass and plant batches)~~, ~~#15 (Remaining micro-opts)~~ | ~~**~265 MB CPU RAM freed**~~; ~~less high-res spray overdraw~~; cleaner frame pacing |
| **Phase B — High-Res Smoothness** | ~~#2 (Reflection pass)~~, ~~#3 (Batch `weir` plants/ground)~~, ~~#5 (Water shader & wake)~~, #11 (Tiered `adaptQuality` & DPR MSAA) | **~40–60% GPU frame-time reduction at 1440p/4K** without dropping resolution or visual fidelity; draw calls cut 33–49%, wake sim -36% |
| **Phase C — Fast Start & Memory Headroom** | #4 (Share & bucket `layeredScenery` textures), #6 (Fast/pre-baked clearance & flow), #7 (Deploy bundle/minify), #8 (Indexed/quantized geometry), #10 (Right-size giant textures) | **>60% faster startup**, **~250–300 MB additional GPU+CPU memory saved**, comfortable headroom for Richmond & Richmond Lock |
| **Phase D — Unbounded River Expansion** | #9 (On-demand reach streaming + rolling `fieldTiles` layer pool) | Constant memory and startup time regardless of how many reaches are added downstream/upstream |
