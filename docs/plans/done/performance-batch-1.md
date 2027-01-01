# Performance Batch 1 — Lossless Reflection, Culling, Start-Up & Boot CPU Plan

**Status:** Done — see the [release notes](../../release-notes/performance-batch-1.md).

**Differences from the plan, and results:**
- Worker timeouts count only seconds in which the page could respond, as a long first frame otherwise used up the 8 s in which the Worker has to start.
- After a jump in time, such as `?skip=`, the clouds are repainted in one go instead of over four frames.
- The Worker planted trees and painted banks differently from the page. It now uses the same clearance and bank pictures, so it builds the same plants, tufts, ground and banks. Faint differences remain in the contact shading beside animated figures at Richmond, which the page used to shade as if they were solid.
- **CPU targets not met:** `createLifeboat` takes about 230 ms when first run (target 180 ms), and `createTufts` is about 20–40% faster depending on the run (target at least 40%). `createWaterField` took 29–45 ms when run alone (target 40 ms), but 90–220 ms in single full starts. Going further would change the models or the picture.
- From 45 m up in the free-orbit view, a faint line about two pixels tall at the horizon changes as Radnor Gardens arrives after the first frame. Nothing changes from the other cameras.

## Goal

Deliver the highest-impact **strictly lossless** runtime GPU, VRAM, and start-up speed improvements from [performance-review-v0.3.md](../../reviews/performance-review-v0.3.md) with **zero visible quality reduction** and **zero simulation/determinism drift** (`tools/world-check.html` parity preserved).

Delivered in **two independently shippable milestones** so low-risk rendering/CPU wins land and verify before touching the streaming/Worker lifecycle:
- **Milestone A (Steps 1–3):** Reflection & culling cleanup, shader uniform hoisting, `sharpClouds` boot/rebake fix, and boot CPU hotspots (`water-field.js`, `ground.js`, `grass.js`, `people.js`).
- **Milestone B (Step 4):** Parallel script preloading, batched Worker `importScripts`, Worker scenery deduplication, timeout-guarded async Worker builds (`finishNearAsync`), usual-start non-blocking reveal horizon, and `docs/streaming-and-reaches.md` update.

### Scope & Non-Goals

**In Scope (Batch 1):**
1. **Lossless reflection, culling & shader cleanup (Milestone A):**
   - Suppress `surfaceRelief` and `grassDetail` during planar reflection passes (leaving `weathering` active so the waterline damp/algae band matches its reflection).
   - Distance-cull `grass-tufts` in `hideHazyScenery` and hide them before reflection renders (keeping `TUFT_CELL = 80` to preserve `tools/world-check.html` baseline and low near-field draw calls).
   - Add group-level frustum/fog/shadow culling for `footbridgePeople`, `lockPeople`, `pontoonWatcher`, and `slipway` using explicit `boundingSphere` unions (never mutating child mesh `.visible` flags).
   - Hoist two frame-constant `skyColor(...)` calls in `src/water.js` to uniforms, eliminate the duplicate `2048×512` `sharpClouds` boot bake, and slice periodic 8-second `sharpClouds` rebakes across 4 frames via a ping-pong buffer.
2. **Zero-loss boot CPU fixes (Milestone A):**
   - Fast branchless LUT `Float32`→`HalfFloat` batch converter + exact per-tile `footbridgeBeach.region` bounds early-out in `src/water-field.js`.
   - Allocation-free colour sampling and packing in `src/ground.js` and `src/grass.js`.
   - Allocation-free SDF sampling/gradients in `src/people.js` (`Frame.place`, `vestShape`, `bootShape`, `gradient`, `meshShape`).
3. **Parallel start-up, Worker deduplication & non-blocking usual-start reveal (Milestone B):**
   - Preload reach script lists in parallel via `<link rel="preload" as="script">` while keeping strict sequential execution order in `src/reach-loader.js` (immune to out-of-order execution on transient errors).
   - Batch missing reach scripts into a single `importScripts(...missing)` call inside `src/reach-worker.js` so the Worker downloads reach chunks in parallel.
   - Skip main-thread scenery chunk downloads (`includeScenery: false`) when the Web Worker is active, moving `RICHMOND_BRIDGE`'s road profile/placement helpers into `src/reaches.js` (plus a shared `CLUB_DECK` in `src/richmond-moorings.js` and a local `frontBetween` in `src/richmond-canoe-club.js`) so Richmond's animated actors mount without loading scenery scripts on the main thread.
   - Support timeout-guarded async Worker builds during `start()` and `travelTo()` (`finishNearAsync`), pause scene rendering while `isTravelPaused` is true during `travelTo`, and use `BOOT_REVEAL_RADIUS = 820 m` / `BOOT_SIMULATE_RADIUS = 860 m` **only for the usual start and Launch** (keeping full `buildingReach()` / `simulateReach()` for deep links, `#fixed`, `?skip=`, and `travelTo()`).

**Explicitly Out of Scope (Deferred to Batch 2 / Batch 3):**
- **Reflection MSAA (`samples: 4` → `2`/`0`), shadow foliage LOD, procedural-to-texture noise swaps, and oversized `CanvasTexture` resizing:** Require side-by-side A/B visual inspection (Batch 3).
- **Indexing `util.mergeParts()`, batching `weir` scenery through `layeredScenery`, splitting `weir-terrace-people`, and making `weir` evictable:** Larger architectural pass (Batch 2).
- **Keeping `cruisers.moor()` instanced (`staysApart = true`) in lower reaches:** Deferred to Batch 2 alongside indexed `mergeParts()`; without indexing, small 1–2 boat fleets (`style:livery` × 2 finishes) add draw calls without net VRAM savings.
- **Shrinking `POOL_LAYERS` in `src/water-field.js`:** Verified against all 7 reaches' tile footprints that `eel-pie`'s S-bend brings all 7 reaches within `PRELOAD_RADIUS = 1,600 m` (**130 active layers**). Keeping `POOL_LAYERS = 160` prevents pool exhaustion and eviction thrashing.
- **Shrinking `TUFT_CELL` (`80 → 40`) in `src/grass.js`:** `tools/world-check.js` hashes every `grass-tufts` mesh's local blade triangles once per cell mesh into `Banks["-40, -60"]`, and halving `TUFT_CELL` triples near-field draw calls. Keeping `TUFT_CELL = 80` preserves `world-check` parity and low draw calls while distance/reflection culling removes all out-of-range and reflection tuft work.
- **Caching `ordinary-buildings.js` textures across reaches:** Saves only ~5–8 ms of 2D canvas painting per reach (not GPU VRAM, since `layeredScenery` still packs layers per reach) while changing roof/wall speckle noise and requiring 14,400 dummy PRNG draws to preserve building determinism. Deferred until Batch 2/3 when cross-reach shared `DataArrayTexture`s can also save VRAM.

---

## Success Criteria (Targets)

All measurements taken against the `dist/` production build at `1280×720` in headless Chromium (`Step 0` baseline vs post-change):

| Metric | Baseline (v0.3.1 `dist/`) | Target |
| --- | ---: | ---: |
| `grass-tufts` draw setups in reflection pass (`weir-start`) | 31 | **0** |
| `grass-tufts` visible meshes in main pass (`weir-start`) | 31 (172k tris) | **≤ 12** (only cells `< 125 m`) |
| Un-culled weir actors visible at `?place=richmond-bridge` | 4 groups (~35k+ tris) | **0** |
| `createWaterField` CPU time (`weir`) | ~174 ms | **≤ 40 ms** |
| `grass.createTufts` CPU time (`weir`, single call; ~206 ms across `weir` + `radnor`) | ~133 ms (Step 0 baseline) | **≥ 40% reduction vs Step 0** |
| `createLifeboat` CPU time (`people.js` SDF meshing) | ~360 ms | **≤ 180 ms** |
| Usual-start (`index.html`, no `#fixed`) synchronous lower-reach build before Frame 1 | `radnor` built on main thread (~1,130 ms) + `ham-house` fetched | **0 lower reaches built before Frame 1; ≥ 1.2 s faster JS boot; `radnor` built in Worker (`fallbacks: []`)** |
| Usual-start / Richmond Bridge main-thread scenery chunk downloads (Worker active) | Duplicated on main thread + Worker | **0 scenery chunks loaded on main thread** |
| `tools/world-check.html` (all 34 sections) | Pass | **100% identical to Step 0 baseline** |
| Visual regression screenshots (incl. aerial reflection, waterline tidelines, `sharpClouds` rebake) | Baseline | **Zero visible quality reduction** |

---

## Detailed Design

### Step 0 — Capture Pre-Change Baselines (Before First Edit)

Capture and store baseline references (in scratch / local artifacts, not committed) before editing any source file:
1. Run `tools/world-check.html` and save the full baseline snapshot.
2. Run a deterministic Node script against `src/people.js` (`createPerson` for all 3 lifeboat crew poses) recording exact vertex, normal, and triangle-index hashes for `meshShape` bit-for-bit verification.
3. Run the headless Chromium profiler on `dist/` at usual start (both normal and `#fixed`), `?place=richmond-bridge`, `?place=mallard-place`, and `?place=marble-hill` to record exact pre-change boot timings, request counts, draw calls, and triangle counts.
4. Capture before-screenshots for `weir-afternoon`, `weir-golden-hour`, `weir-overcast`, `seam-weir-radnor`, `richmond-bridge-golden`, `richmond-lock-afternoon`, an elevated/aerial reflection view, and a close-up waterline tideline reflection view.

---

### Milestone A — Reflection, Culling, Shaders & Boot CPU Wins (Steps 1–3)

#### 1.1 Suppress Invisible Detail Shaders During Planar Reflections
- **Files:** [src/effects.js](../../../src/effects.js), [src/water.js](../../../src/water.js)
- **Design:**
  - `surfaceRelief` tilts surface normals by micro-bump gradients and adds close-up micro-grain (`roughenSurface` fades out at `pixel = 0.014 m`), and `grassDetail` adds fine grass noise on flat ground. Neither is perceptible beneath half-resolution rippled reflections blurred by a 3-tap vertical smear.
  - **`weathering` stays enabled in reflections** because `weatherSurface()` paints the dark damp tideline and green algae band at `place.y - TIDE_LEVEL < 1.6`, which sits directly against its water reflection; disabling it would brighten reflected walls right at the waterline.
  - Inside `reflection.update()` in `src/water.js`, wrap the render-target switch, `hidden` visibility toggle, `shadowMap` flags, and `surfaceRelief`/`grassDetail` uniform suppression in a single `try/finally` block so all state is guaranteed to restore even on WebGL context loss:
    ```js
    const { surfaceRelief, grassDetail } = WeirPool.effects.uniforms;
    const savedRelief = surfaceRelief.value;
    const savedGrass = grassDetail.value;
    const visibility = hidden.map((object) => object.visible);
    const shadowsAuto = renderer.shadowMap.autoUpdate;
    const shadowsNeeded = renderer.shadowMap.needsUpdate;
    surfaceRelief.value = 0;
    grassDetail.value = 0;
    hidden.forEach((object) => (object.visible = false));
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    try {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadowsAuto;
      renderer.shadowMap.needsUpdate = shadowsNeeded;
      hidden.forEach((object, i) => (object.visible = visibility[i]));
      surfaceRelief.value = savedRelief;
      grassDetail.value = savedGrass;
    }
    ```
  - **Shader impact:** Zero new shader programs (both shaders already branch dynamically on these shared uniforms).
  - **Visual check:** Spot-check the elevated/aerial reflection screenshot to confirm `grassDetail`'s 11 m `dryness` layer creates no visible albedo mismatch on reflected lawns (if any is noticeable, suppress `surfaceRelief` only).

#### 1.2 Distance-Cull `grass-tufts` & Hide Before Reflections
- **Files:** [src/grass.js](../../../src/grass.js), [src/main.js](../../../src/main.js)
- **Design:**
  - Currently `hideHazyScenery()` keeps `grass-tufts` meshes visible out to `scene.fog.far` (`1,050 m`), while `limitTufts()` runs inside `onBeforeRender` and sets `geometry.instanceCount = 0` for reflections and cells past `125 m` — still paying Three.js draw setup for ~31 tuft meshes in both passes.
  - Export `isTuftCellInRange(camera, sphere)` from `WeirPool.grass`:
    ```js
    /** Tell whether a tuft cell bounding sphere is near enough to draw at least one tuft, accounting for camera FOV. */
    const isTuftCellInRange = (camera, sphere) =>
      ((camera.position.distanceTo(sphere.center) - sphere.radius) * USUAL_FOCUS) /
        camera.projectionMatrix.elements[5] <
      TUFTS_END.last;
    ```
  - In `findHazyScenery()` ([src/main.js](../../../src/main.js)), tag each piece with `isGrassTufts: Boolean(piece.userData.grassTufts)`.
  - In `hideHazyScenery()` ([src/main.js](../../../src/main.js)):
    - When `isGrassTufts` is true:
      - If `isReflection` or `!WeirPool.effects.isActive("grassTufts")`: set `piece.visible = false` immediately (zero draw setups in reflections).
      - Otherwise: require `inView && WeirPool.grass.isTuftCellInRange(viewCamera, extent)` (tufts never cast shadows, so `inShadow` is false).
  - Keep `limitTufts()`'s `isReflection` guard as a defensive fallback for any renders outside `hideHazyScenery`.

#### 1.3 Group-Level Culling for Un-Culled Weir Actors & Slipway
- **Files:** [src/main.js](../../../src/main.js)
- **Design:**
  - `footbridgePeople.group` (15k tris), `lockPeople.group` (20k tris), `pontoonWatcher.mesh`, and `slipway.group` are currently omitted from `hazyScenery`, so they remain `visible = true` even 2.2 km away at Richmond Bridge.
  - Two constraints must be respected:
    1. `slipway.js` toggles `hullPads.visible = launch.isCarrying()` internally and moves `rig` during launches — we must **only** set `group.visible` at the container level, never mutating child mesh `.visible` flags.
    2. `footbridgePeople.group`, `lockPeople.group`, and `pontoonWatcher.mesh` are `THREE.SkinnedMesh` objects created by `rig.finish(radius)` whose raw geometry sits at local `(0, 0, 0)` and whose true world extents live on their explicit `mesh.boundingSphere` (not `Box3.setFromObject`, which would collapse them to ~2 m and falsely cull people standing 30–120 m along the footbridge or lock island).
  - Add a helper `measureGroupExtent(object, pad = 0)` that mirrors `findHazyScenery`'s sphere logic: traverses meshes, unions `piece.boundingSphere.clone().applyMatrix4(piece.matrixWorld)` when `piece.boundingSphere && !piece.boundingSphere.isEmpty()`, falls back to `Box3.setFromObject(piece)` for non-skinned meshes without a bounding sphere, and adds `pad` to `radius`.
  - Build a 4-entry `cullableGroups` list after `scene.updateMatrixWorld()`:
    - `footbridgePeople.group` (`pad = 4`, `castsShadow: true`, `isReflected: false`)
    - `lockPeople.group` (`pad = 4`, `castsShadow: true`, `isReflected: false`)
    - `pontoonWatcher.mesh` (`pad = 2`, `castsShadow: true`, `isReflected: false`)
    - `slipway.group` (`pad = 30` covering full tractor/trailer launch travel, `castsShadow: true`, `isReflected: true`, `alwaysVisible: () => launch.isRunning()`)
  - In `hideHazyScenery()`:
    - Skip entries with `!isReflected` when `isReflection === true` (`water.update()`'s `unreflected` list already hides them and restores their pre-reflection `.visible`).
    - Otherwise set `object.visible = Boolean(alwaysVisible?.()) || inView || inShadow` (where `inShadow = shadowFocus !== null && castsShadow && isWithinShadowRange(extent, shadowFocus)`).

#### 1.4 Hoist Frame-Constant `skyColor` Uniforms, Eliminate Double Boot Cloud Bake & Slice `sharpClouds` Rebakes
- **Files:** [src/water.js](../../../src/water.js), [src/sky.js](../../../src/sky.js)
- **Design:**
  - **Hoisted water shader uniforms (`src/sky.js`, `src/water.js`):**
    - Add `zenithSky: { value: new THREE.Color() }` and `sunOpenSkyLuma: { value: 1 }` to `sky.uniforms`, recomputed inside `sky.apply(condition)` using the exact CPU formula matching `skyColor(dir)`:
      - `evalSkyColor(dir, target)`: `up = Math.max(dir.y, 0)`, `mix(skyHorizon, skyZenith, up ** 0.45) + sunGlow * max(dot, 0) ** sunGlowFocus + sunDisc * max(dot, 0) ** 900`.
      - `zenithSky`: `evalSkyColor((0, 1, 0))`.
      - `sunOpenSkyLuma`: `const s = evalSkyColor(normalize(sunDirection + (0, 0.2, 0))); (s.r + s.g + s.b) * 0.333`.
    - In `src/water.js` fragment shader, declare `uniform vec3 zenithSky; uniform float sunOpenSkyLuma;` and replace the two per-pixel `skyColor(...)` calls at [src/water.js:879](../../../src/water.js#L879) and [src/water.js:893](../../../src/water.js#L893) with `zenithSky` and `sunOpenSkyLuma`.
  - **Eliminate double boot bake & slice periodic `sharpClouds` rebakes (`src/sky.js`):**
    - **Format:** Only R (`lit / 1.2`) and G (`c`) channels are read. Use `const cloudFormat = renderer.extensions.has("EXT_color_buffer_float") ? THREE.RGFormat : THREE.RGBAFormat;` with `THREE.HalfFloatType`. With `RGFormat`, two `2048×512` ping-pong targets use **8.4 MB total** (identical to today's single `RGBAFormat` target).
    - **Shared target factory:** `createCloudTarget(width, height)` creates a `WebGLRenderTarget` with `format: cloudFormat, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false` and sets `wrapS = THREE.RepeatWrapping`, `wrapT = THREE.ClampToEdgeWrapping`.
    - **Eliminate throwaway boot resize & double `2048×512` boot bake:**
      - Initialize `settings = effects.isActive("sharpClouds") ? CLOUD_BAKES.sharp : CLOUD_BAKES.plain` and construct `front = createCloudTarget(settings.width, settings.height)` at the right size from the start (no initial `512×256` → `2048×512` resize).
      - Track `hasAppliedOnce = false` in `apply(condition)`: on boot (`!hasAppliedOnce`), `refreshEnvironment()`'s `cloudBaker.bake(0)` leaves `lastBakeTime = 0` (skipping `cloudBaker.invalidate()`) so Frame 1 (`time = 0`) reuses that exact `2048×512` bake instead of immediately baking it a second time synchronously on boot. On subsequent mid-game condition changes (`hasAppliedOnce === true`), call `cloudBaker.invalidate()` so the new condition snaps to live `time` on the next `update(time)`.
    - **4-frame ping-pong sliced rebake (`SLICES = 4`):**
      - Maintain `front`, lazy `back` (allocated on demand when `sharpClouds` starts its first periodic rebake), `cloudMap = { value: front.texture }` (bound by both the main dome and `environmentScene` dome), `sliceIndex = -1`, and `sliceTime = 0`.
      - Inside `bake(time)`: set `sliceIndex = -1`, `front.scissorTest = false`, render full-screen into `front`, set `lastBakeTime = time`, `sinceBake.value = 0`.
      - Inside `invalidate()`: set `lastBakeTime = -Infinity`, `sliceIndex = -1`.
      - Inside `adaptToEffects()`: when switching `settings`, reset `sliceIndex = -1`, resize `front`, and dispose + null `back` (`back?.dispose(); back = null;`) so low-end devices dropping to Tier 3 (`plain`) immediately free `back`'s 4.2 MB VRAM.
      - Inside `update(time)`:
        - If `lastBakeTime === -Infinity` or `settings !== CLOUD_BAKES.sharp`: run full `bake(time)` when `Math.abs(time - lastBakeTime) >= settings.interval`.
        - Else (`sharpClouds` live drift):
          - If `sliceIndex < 0 && Math.abs(time - lastBakeTime) >= settings.interval`: allocate `back ??= createCloudTarget(settings.width, settings.height)`, set `sliceIndex = 0`, `sliceTime = time`.
          - If `sliceIndex >= 0`: render one horizontal strip (`stripHeight = settings.height / SLICES`) into `back` with `back.scissor.set(0, sliceIndex * stripHeight, settings.width, stripHeight)`, `back.scissorTest = true`, `material.uniforms.time.value = sliceTime`, and increment `sliceIndex`.
          - When `sliceIndex === SLICES`: set `back.scissorTest = false`, swap `[front, back] = [back, front]`, set `cloudMap.value = front.texture`, `lastBakeTime = sliceTime`, `sliceIndex = -1`.
        - Always update `sinceBake.value = time - lastBakeTime`.

#### 2.1 Fast `toHalfFloat` LUT & Exact Per-Tile `footbridgeBeach` Bounds Check
- **Files:** [src/water-field.js](../../../src/water-field.js), [src/footbridge-beach.js](../../../src/footbridge-beach.js)
- **Design:**
  - **Exact per-tile `footbridgeBeach` early-out:**
    - Export `region: REGION` on `WeirPool.footbridgeBeach` ([src/footbridge-beach.js](../../../src/footbridge-beach.js)).
    - In `createCellWriter(tile)` ([src/water-field.js](../../../src/water-field.js)), test the 1-cell-padded tile bounds against `footbridgeBeach.region`:
      ```js
      const hasBeach =
        minX - 1 < beachRegion.maxX &&
        maxX + 1 > beachRegion.minX &&
        minZ - 1 < beachRegion.maxZ &&
        maxZ + 1 > beachRegion.minZ;
      ```
    - Pass `hasBeach` to both the plain interior cell path and `writePlace(place, x, z, hasBeach)`, writing `0` directly for channel 1 (`shallows`) on the ~97% of tiles that do not overlap `footbridgeBeach.region`.
  - **Branchless IEEE-754 binary16 batch converter:**
    - Precompute the standard 512-entry `HALF_BASE` (`Uint16Array(512)`) and `HALF_SHIFT` (`Uint8Array(512)`) tables once at init, plus reusable `layerFloats = new Float32Array(LAYER_LENGTH)`, `layerBits = new Uint32Array(layerFloats.buffer)`, and `patchOrigin = new THREE.Vector3()`.
    - Write cell values directly into `layerFloats` inside `writeLayer(tile, values)` (eliminating `new Float64Array(CHANNELS)` per tile), then convert in one branchless loop:
      ```js
      for (let i = 0; i < LAYER_LENGTH; i++) {
        const bits = layerBits[i];
        const e = (bits >>> 23) & 0x1ff;
        values[i] = HALF_BASE[e] + ((bits & 0x007fffff) >>> HALF_SHIFT[e]);
      }
      ```
    - *(Note: `HALF_BASE[0] = 0`, `HALF_BASE[0x100] = 0x8000`, `HALF_SHIFT = 24` handle `±0` branchlessly; values in `water-field` are bounded in `[-500, 500]`, well inside `±65504` where the LUT matches `THREE.DataUtils.toHalfFloat` bit-for-bit.)*

#### 2.2 Allocation-Free `grass.createTufts` & `ground.createColorReader`
- **Files:** [src/ground.js](../../../src/ground.js), [src/grass.js](../../../src/grass.js)
- **Design:**
  - In [src/ground.js](../../../src/ground.js) (`createColorReader`): reuse a 4-element `colorOut = [0, 0, 0, 0]` array populated in place from `pixels[offset..offset+3]` instead of allocating `Array.from(pixels.subarray(...))` on every tuft candidate. Document in the docstring that the returned array is reused across calls.
  - In [src/grass.js](../../../src/grass.js):
    - Rewrite `chooseColor(painted, isRough, random, out)` to compute and write the 3 RGB bytes directly without allocating `painted.slice(0, 3)` or two intermediate `.map()` arrays (eliminating ~150,000 short-lived arrays across resident reaches).
    - Rewrite `packTufts(tufts)` to allocate `places = new Float32Array(tufts.length * 4)` and `looks = new Uint8Array(tufts.length * 4)` directly and expand `box` using a single hoisted `scratchPoint = new THREE.Vector3()`, removing `flatMap` and per-tuft `new THREE.Vector3` allocations.
    - **Determinism:** Zero change to `random()` calls or output byte values.

#### 2.3 Allocation-Free SDF Meshing in `src/people.js`
- **File:** [src/people.js](../../../src/people.js)
- **Design:**
  - Eliminate hot-loop heap allocations inside `createPerson`'s 3D Surface Nets mesher while keeping every vertex position, normal, and triangle **bit-for-bit identical**:
    - `Frame.place(shape)`: compute `lx, ly, lz` as 3 scalar locals directly from `this.position` and `this.axes` and invoke `shape(lx, ly, lz)` with zero array allocation or spread.
    - `vestShape` (`src/people.js:791`) and `bootShape` (`src/people.js:866`): add a `Frame.inInto(x, y, z, out)` helper writing into a scratch array so neither allocates `[x, y, z]` on every SDF sample.
    - `gradient(shape, x, y, z, out)`: evaluate the 4 tetrahedral samples as scalar locals `a, b, c, d`, normalize using **`Math.hypot(gx, gy, gz) || 1`** (preserving exact ULP rounding vs `Math.sqrt`), and write into `out ?? [0, 0, 0]`. In `settle(shape, vertex, cell)`: pass a module-scoped `settleScratch = [0, 0, 0]` to the **first** `gradient()` call only, and let the **second** `gradient()` call return a fresh `[nx, ny, nz]` (preventing normal array aliasing across vertices).
    - `meshShape()`: reuse a module-scoped `cellValues = new Float32Array(8)` instead of `offsets.map(...)`; accumulate `sumX, sumY, sumZ` as scalar floats; and replace `const quad = [...].map(...)` with explicit boundary-safe scalar lookups:
      ```js
      const v0 = lookup[base];
      const v1 = base >= s1 ? lookup[base - s1] : -1;
      const v2 = base >= s1 + s2 ? lookup[base - s1 - s2] : -1;
      const v3 = base >= s2 ? lookup[base - s2] : -1;
      if ((v0 | v1 | v2 | v3) < 0) continue;
      if (cellValues[0] < 0) triangles.push([v0, v1, v2], [v0, v2, v3]);
      else triangles.push([v3, v2, v1], [v3, v1, v0]);
      ```
      *(Preserves exact original boundary behavior without `Int32Array` coercing `undefined` to `0`.)*

---

### Milestone B — Parallel Start-Up, Worker Deduplication & Usual-Start Horizon (Step 4)

#### 3.1 Parallel HTTP/2 Preloading & Batched Worker `importScripts`
- **Files:** [src/reach-loader.js](../../../src/reach-loader.js), [src/reach-worker.js](../../../src/reach-worker.js)
- **Design:**
  - **Main thread (`src/reach-loader.js`):**
    - Keep sequential `<script>` injection inside `loadScripts(urls)` and issue `<link rel="preload" as="script">` hints upfront for all uncached URLs in `urls` (skipped on `location.protocol === "file:"`).
    - Maintain `preloadedUrls = new Set()` to avoid duplicate `<link>` elements.
    - Export `preloadScripts(urls)` so `reachBuilder.prepareAssetsNear()` can preload `bakedField` and `mainThreadActors` URLs for all targeted reaches concurrently in 1 HTTP/2 burst before awaiting them.
    - Gives full HTTP/2 parallel downloading while guaranteeing strict dependency execution order even under transient errors, retries, or concurrent overlapping `loadReachCode` calls.
  - **Web Worker (`src/reach-worker.js`):**
    - Currently `handleBuild()` calls `importOnce(url)` in a `for` loop (`src/reach-worker.js:314`), issuing one blocking network request per chunk.
    - Add `importBatch(urls)` that filters to URLs not yet in `loadedScripts`, converts them to Worker-relative paths, invokes a **single** `importScripts(...missingRelUrls)` call (so the browser downloads all missing reach chunks in parallel and executes them in order), and adds them to `loadedScripts` **only after** `importScripts` succeeds (so a transient error never marks unloaded scripts as loaded).
    - Use `importBatch` in both `handleInit()` (for `WORKER_SCENERY_SCRIPTS` + `SHARED_SCENERY_SCRIPTS`) and `handleBuild()` (for `[...deps, ...scripts]`).

#### 3.2 Move Richmond Bridge Profile Helpers to `src/reaches.js` & Decouple Worker Scenery
- **Files:** [src/reaches.js](../../../src/reaches.js), [src/richmond-moorings.js](../../../src/richmond-moorings.js), [src/richmond-bridge.js](../../../src/richmond-bridge.js), [src/richmond-boathouses.js](../../../src/richmond-boathouses.js), [src/richmond-canoe-club.js](../../../src/richmond-canoe-club.js), [src/reach-hydrate.js](../../../src/reach-hydrate.js)
- **Design:**
  - Currently [src/reach-hydrate.js:184-188](../../../src/reach-hydrate.js#L184-L188) calls `WeirPool.richmondBridge?.buildAnimatedActors?.()` and `WeirPool.richmondBoathouses?.buildAnimatedActors?.()`, which live in scenery chunks rather than `richmond.mainThreadActors`.
  - **Richmond Bridge:** Move `ROAD_PROFILE` (`[-48, 2.7]` to `[202, 6.7]`, covering the bus's full `-36..185 m` run), `ROUNDING = 6`, `PAVEMENT_RISE = 0.14`, `roadAt(s)`, `pavementAt(s)`, and `placement()` onto `WeirPool.RICHMOND_BRIDGE` in [src/reaches.js](../../../src/reaches.js) (which is already loaded in both the main thread and Worker, after `three.min.js` and `util.js`). Implement `roadAt`, `pavementAt`, and `placement` as **closures** (never referencing `this`), since `richmondBus.build` and `richmondBridgePeople.build` call them as unbound function references. Update `src/richmond-bridge.js` to read them from `WeirPool.RICHMOND_BRIDGE`.
  - **Richmond Canoe Club:** Export a single shared `CLUB_DECK = 0.34` from [src/richmond-moorings.js](../../../src/richmond-moorings.js) (already loaded in both threads, keeping pontoon/ramp and paddlers in sync), and define the 7-line `frontBetween` helper inside [src/richmond-canoe-club.js](../../../src/richmond-canoe-club.js) so `WeirPool.richmondCanoeClub.build()` works with no arguments and zero dependency on `richmond-boathouses.js`. Update `src/richmond-boathouses.js` to read `CLUB_DECK` from `WeirPool.richmondMoorings` and call `WeirPool.richmondCanoeClub.build()`.
  - **Hydration (`src/reach-hydrate.js`):** When `id === "richmond"`, mount `richmondBridgePeople.build(bridge, bridge.pavementAt)`, `richmondBus.build(bridge.placement(), bridge.roadAt)`, and `richmondCanoeClub.build()` directly from `richmond.mainThreadActors` + `WeirPool.RICHMOND_BRIDGE` + `WeirPool.richmondMoorings` — **zero `actorMeta` serialization and zero dependency on `richmondBridge` / `richmondBoathouses` scenery scripts on the main thread**.

#### 3.3 Timeout-Guarded Worker Lifecycle, Scenery Deduplication & Async `finishNearAsync`
- **Files:** [src/reach-builder.js](../../../src/reach-builder.js), [src/main.js](../../../src/main.js), [docs/streaming-and-reaches.md](../../streaming-and-reaches.md)
- **Design:**
  - **Worker readiness with post-boot timeout (`src/reach-builder.js`):**
    - Constants: `WORKER_READY_TIMEOUT_MS = 8000`, `WORKER_BUILD_TIMEOUT_MS = 15000`.
    - Initialize `let workerReadyPromise = Promise.resolve(false);` and resolve it to `true` on `{ type: "ready" }` or `false` on `worker.onerror`.
    - Do **not** start the `WORKER_READY_TIMEOUT_MS` timer inside `initWorker()` (which runs partway through synchronous boot, where a slow device could exceed 8 s before the event loop handles an already-queued `"ready"` message). Instead, expose `waitForWorkerReady()` (called once synchronous boot has finished: by `start()` **without awaiting it**, so the usual start never waits for the Worker, and awaited only in step 5 of `finishNearAsync()`) that starts the `WORKER_READY_TIMEOUT_MS` timeout only if `!workerReady && worker`, terminating the stalled Worker and resolving `false` if it expires.
    - Define `canUseWorkerFor = (entry) => Boolean(worker && !entry.useMainThread && WeirPool.REACH_MANIFEST?.[entry.id])`.
  - **Conditional `includeScenery` (`src/reach-builder.js`):**
    - In `loadAssetsFor(entry, { includeScenery = !canUseWorkerFor(entry) } = {})`: preload URLs upfront, then `await Promise.all([reachLoader.loadReachCode(entry.id, { includeScenery, includeMainActors: true }), reachLoader.loadReachBake(entry.id)])`, followed by any stale-current predecessor bakes.
    - In `prepareAssetsNear(place, metres, { includeScenery } = {})`: preload all target URLs upfront and load reaches concurrently via `await Promise.all(wanted.map(...))`.
  - **Race-free `prepare(entry)` & `work()` (`src/reach-builder.js`):**
    - Never silently transition to `"resident"` when `entry.sceneryFactory` exists.
    - In `work()`, exclude entries waiting for Worker boot (`entry.state === "fields-ready" && canUseWorkerFor(entry) && !workerReady`) from `candidates` so the 5 ms budget loop never busy-spins.
    - In `prepare(entry)` after `prepareFields`:
      - If `!entry.sceneryFactory`: `entry.state = "resident"; return;`.
      - If `!isImmediate && canUseWorkerFor(entry)`: if `!workerReady || !workerShared`, leave `entry.state = "fields-ready"` and return; else `dispatchWorkerBuild(entry)` and return.
      - On the main-thread path (`isImmediate` or `!canUseWorkerFor(entry)`): if `!WeirPool.reachDesigns[entry.id]`, throw if `isImmediate`, else set `entry.state = "loading"` and lazily load `reachLoader.loadReachCode(entry.id, { includeScenery: true, includeMainActors: false })` → `"fields-ready"` (or `"failed"` on error, guarded by `gen`).
  - **Deadlock-safe, queue-aware timeout-guarded `finishNearAsync(place, metres, options)` (`src/reach-builder.js`):**
    - Store `{ entry, gen, resolve }` in `inFlightWorker` (preserving FIFO insertion order) and attach `entry.workerPromise` to any in-flight Worker build (whether started by `work()` or `finishNearAsync`).
    - Maintain a **single front-of-queue build timer** (`activeBuildTimer` for the first item in `inFlightWorker`, restarted whenever the front build completes or is evicted and cleared when `inFlightWorker` empties). Because the Worker processes one reach at a time, timing only the active front build prevents a multi-reach queue (4–5 reaches at Richmond Bridge) from falsely timing out later queued reaches.
    - On `WORKER_BUILD_TIMEOUT_MS` expiry: terminate the stalled Worker (`worker = null`, `workerReady = false`), mark **every** queued entry in `inFlightWorker` with `useMainThread = true`, settle **every** pending promise in `inFlightWorker`, and clear `inFlightWorker` so callers immediately fall back to the main thread with zero dangling promises.
    - Likewise settle pending promises cleanly on `"built"`, `"error"`, hydration throw, `worker.onerror`, and `evict(id)`.
    - `async finishNearAsync(place, metres, { simulateRadius = metres + 200, evictRadius = Infinity, isCancelled = () => false } = {})`:
      1. `evictFar(place, evictRadius)` and `ensureWeirClaimed(place, simulateRadius)`.
      2. Compute `wanted = listPendingNear(place, metres)`.
      3. Run `prepareFields` synchronously for all reaches within `Math.max(metres, simulateRadius)` (~10–15 ms/reach from baked fields).
      4. If `wanted.length === 0` or `isCancelled()`: return immediately (at usual start this **never waits on `waitForWorkerReady()`**).
      5. If `worker`: `await waitForWorkerReady()`. If `isCancelled()`: return.
      6. For each `entry` in `wanted` not yet `"resident"` or `"staging"`: if `canUseWorkerFor(entry) && workerReady && workerShared`, reuse existing `entry.workerPromise` or call `dispatchWorkerBuild(entry)`.
      7. Await all dispatched `workerPromise`s (`Promise.allSettled`). If `isCancelled()`: dispose any unmounted hydrated groups and return.
      8. For any `entry` in `wanted` still not `"staging"`/`"resident"` (Worker unavailable, errored, or timed out): `await reachLoader.loadReachCode(entry.id, { includeScenery: true, includeMainActors: false })`, verify `!isCancelled()`, and finish synchronously via `finish([entry], place, simulateRadius)`.
  - **Caller updates in `src/main.js`:**
    - **Usual-start reveal horizon:**
      ```js
      /** Metres within which reaches must be built before Frame 1 at the usual start (radnor is ~926 m behind locks/bend). */
      const BOOT_REVEAL_RADIUS = 820;
      /** Metres within which reaches must be fields-ready before Frame 1 at the usual start. */
      const BOOT_SIMULATE_RADIUS = 860;
      ```
      - In `start()`:
        - Use `BOOT_REVEAL_RADIUS` and `BOOT_SIMULATE_RADIUS` **only** for the usual start (`(!addressedPlace || addressedPlace.id === "start" || addressedPlace.isLaunch) && !options.has("fixed") && !(skip > 0)`), where `radnor` (`~926 m`) is occluded behind the locks and wooded bend (~86% fog) and builds off-thread in the Worker right after Frame 1.
        - For **all deep links** (`?place=...`, `?lat=...`), `#fixed`, and `?skip=`: keep the full `buildingReach()` and `simulateReach()` so no sightline reach at `844–855 m` (`richmond-riverside → ham-house`, `swan-island → ham-house`, `twickenham-yacht-club → petersham`) can pop in.
        - Use `await reachBuilder.finishNearAsync(...)` (keeping `prepareAssetsNear(target, Infinity, { includeScenery: true })` + `finishAll()` for `?allReaches`).
    - **`travelTo()` Commit safety & Launch fix:**
      - In `frame(now)`: when `isTravelPaused` is true, return immediately after updating `lastFrame = now` (skipping `water.update`, `renderer.render`, and `buildReachesAhead` while the opaque `#loading` screen covers the canvas — prevents rendering a half-evicted scene or contending with the Worker during Commit).
      - Keep `await reachBuilder.finishNearAsync(...)` strictly inside `travelTo()`'s `isCommitting = true` Commit block with `isCancelled: () => renderer.getContext().isContextLost()`, followed by `flushPendingUploads()`.
      - Convert `restoreOrigin()` to `await reachBuilder.finishNearAsync(...)`.
      - For `place.isLaunch`: call `finishNear(dynamics.start, BOOT_REVEAL_RADIUS, { simulateRadius: BOOT_SIMULATE_RADIUS, evictRadius: evictReach() })` explicitly (so `simulateRadius` is `860 m` rather than defaulting to `820 + 200 = 1,020 m`, which would pull `radnor` back in without its scripts/bake loaded).
    - **Update [docs/streaming-and-reaches.md](../../streaming-and-reaches.md):** Document `BOOT_REVEAL_RADIUS`/`BOOT_SIMULATE_RADIUS`, async Worker-backed Commit (with paused rendering), `RICHMOND_BRIDGE` shared profile helpers, and batched Worker `importScripts`.

---

## Implementation Order & Verification Plan

### Milestone A — Steps 0–3 (Ship & Verify First)
- **Step 0:** Capture `world-check` baseline, `people.js` `meshShape` hashes, `dist/` profile numbers, and before-screenshots.
- **Step 1:** `src/sky.js` (`zenithSky`/`sunOpenSkyLuma`, eliminate double boot bake, `RGFormat`/fallback 4-frame ping-pong sliced `sharpClouds` rebake) and `src/water.js` (`try/finally` reflection uniform suppression & state restore, hoisted sky uniforms).
- **Step 2:** `src/grass.js` (`isTuftCellInRange`, allocation-free `chooseColor`/`packTufts`), `src/ground.js` (allocation-free `createColorReader`), and `src/main.js` (`grass-tufts` culling, `measureGroupExtent`, `cullableGroups`).
- **Step 3:** `src/footbridge-beach.js` (`region` export), `src/water-field.js` (branchless LUT `toHalfFloat`, `hasBeach` check, hoisted `patchOrigin`), and `src/people.js` (allocation-free `Frame.place`, `vestShape`, `bootShape`, `gradient` with `Math.hypot`, boundary-safe `meshShape`).
- **Verify Milestone A:** `./lfc.sh`, `npm run build`, `tools/world-check.html` (34/34 identical), Node `toHalfFloat` & `meshShape` bit-for-bit parity checks, visual screenshot diff (including aerial reflection, tidelines, and `sharpClouds` 8 s rebake), and `?place=launch` check.

### Milestone B — Step 4 (Ship & Verify Second)
- **Step 4a:** `src/reaches.js`, `src/richmond-moorings.js`, `src/richmond-bridge.js`, `src/richmond-boathouses.js`, `src/richmond-canoe-club.js`, `src/reach-hydrate.js` (shared closure-based `RICHMOND_BRIDGE` road profile/placement, shared `CLUB_DECK` in `richmond-moorings.js`, standalone `richmondCanoeClub.build()`).
- **Step 4b:** `src/reach-loader.js` (`<link rel="preload" as="script">` upfront) and `src/reach-worker.js` (batched `importScripts(...missing)`).
- **Step 4c:** `src/reach-builder.js` (`waitForWorkerReady()` post-boot timeout, `includeScenery: false`, race-free `prepare()`/`work()`, deadlock-safe `finishNearAsync` with front-of-queue build timer), `src/main.js` (usual-start `BOOT_REVEAL_RADIUS`/`BOOT_SIMULATE_RADIUS`, `isTravelPaused` render skip, `finishNearAsync` in `start()`/`travelTo()`/`restoreOrigin()`, `place.isLaunch` explicit `BOOT_SIMULATE_RADIUS`), and `docs/streaming-and-reaches.md`.
- **Verify Milestone B:** `./lfc.sh`, `npm run build`, `tools/world-check.html`, and headless Chromium checks on both `src/` and `dist/`:
  - Usual start (`index.html`): `weir` reveals with 0 lower reaches built synchronously, `radnor` finishes off-thread in Worker (`fallbacks: []`), 0 main-thread scenery chunk downloads. Capture screenshots just before and right after `radnor` mounts (including a downstream-facing camera view) to confirm zero visible pop-in; if any change is visible, fall back to full `buildingReach()` for usual start too.
  - Deep links (`?place=richmond-bridge`, `?place=richmond-riverside`, `?place=swan-island`, `?place=mallard-place`, `?place=marble-hill`): full fog horizon + Richmond Bridge people, bus, and Canoe Club paddlers visible on Frame 1 with zero pop-in and `fallbacks: []`.
  - Failure & resilience: forced Worker error, stalled Worker timeout, Worker crash mid-`travelTo`, and `file://` boot all fall back cleanly with zero deadlocks.
  - Eviction & launch loop (`weir` → `richmond-lock` → `launch` → `richmond-lock` → `weir`): zero geometry/texture leaks and clean `launch` when `radnor` was evicted.
  - Before/after performance delta against Step 0 baselines and Success Criteria table.
