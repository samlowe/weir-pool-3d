# Phase 3 Performance Improvements: Bounded-Window Streaming World Architecture

**Status:** Done.

Implementation design and plan for Phase 3 of [docs/reviews/performance-architecture-review.md](../../reviews/performance-architecture-review.md), building on completed Phases 1 and 2 ([phase-1-performance.md](phase-1-performance.md), [phase-2-performance.md](phase-2-performance.md)) and superseding the single-file baked-field design in [pre-baked-fields.md](pre-baked-fields.md).

## Goals & Scope

Phases 1 and 2 eliminated `getImageData` readback stalls, bounded background reach building to the view horizon, fixed frustum + fog culling, restored Early-Z, added 3-tier foliage LOD, simplified reflections, bucketed `layeredScenery` textures, and paced GPU uploads. However, scaling the river from 7 reaches toward Kew, Putney, or beyond still violates the **bounded active-window scaling invariant**:

> *Adding a new reach of river must add **zero** per-frame rendering/GPU cost, **zero** steady-state GPU VRAM, **zero** boot scenery `<script>` tags, **zero** boot clearance/flow computation, and **zero** stutters at any existing point on the river.*

*(Explicitly growing O(R) static metadata: lightweight reach outlines in `src/map-data/<id>.js` (~8 KB gzipped/reach), the 10 m whole-river coarse clearance grid (`coarse.js`), the 1-byte/tile `tileIndex` texture, and the ~120 B/reach bake manifest (`manifest.js`) remain loaded at boot so the minimap, "Go to…" menu, camera spots, and deep-link validation work across the entire river.)*

Specifically, five structural bottlenecks remain:
1. **No reach unloading & monolithic `fieldTiles` texture:** Built reaches stay in GPU memory forever, and `src/water-field.js` pre-allocates one `DataArrayTexture` for all reaches at once (already 130 / 256 WebGL 2 layers).
2. **Global ground painting & boot-time bank tracing:** `src/landscape.js` traces banks and concatenates ground painting layers for every reach before frame 1.
3. **Eager boot-time clearance & flow computation:** `src/world.js` rasterises and distance-transforms all 7 reaches synchronously at script parse, and `src/river-flow.js` solves PDEs at runtime on approach.
4. **161 synchronous `<script>` tags in `index.html`:** Every lower reach's scenery scripts (~70 files, ~1.7 MB) are downloaded and parsed upfront even when the player never leaves Teddington Weir.
5. **Main-thread procedural reach building:** Even with chunked yields, building a large reach (e.g. `eel-pie`, `richmond-riverside`) competes with the 16.7 ms frame budget on the main thread.

Phase 3 resolves all five while preserving **zero-build development, direct `main` publishing, `file://` offline compatibility, visual realism, and `tools/world-check.html` parity**:

| # | Workstream | Primary Targets | Expected Impact |
| --- | --- | --- | --- |
| 3.1 | Reach lifecycle, unloading (`dispose()`) & rolling `fieldTiles` slot pool (160 layers) | `src/water-field.js`, `src/water.js`, `src/main.js`, `src/reach-builder.js`, `src/util.js`, `src/jointed-figures.js`, `src/richmond-bridge-people.js` | Bounded steady-state VRAM regardless of total river length; removes 256-layer WebGL 2 ceiling even across Thames bends |
| 3.2 | Decoupled per-reach ground painting & bank tracing | `src/landscape.js`, `src/reach-scenery.js`, `src/banks.js`, `src/ground.js`, `src/reaches.js` | Eliminates global `painting` array and boot-time lower-reach bank tracing; faster `createLandscape` |
| 3.3 | Per-reach lazy pre-baked clearance & flow fields | `src/baked-fields.js`, `src/baked-fields/*.js`, `src/tiled-field.js`, `src/clearance-field.js`, `src/world.js`, `src/river-flow.js`, `src/river-routes.js`, `src/river-traffic.js`, `src/wildlife.js`, `src/birdsong.js`, `tools/bake-fields.html` | Eliminates boot/stream clearance & PDE solve CPU cost (leaving only the ~6 ms all-reach recorder scan at boot) |
| 3.4 | Zero-build lazy per-reach `<script>` loading | `index.html`, `src/reach-manifest.js`, `src/reach-loader.js`, `tools/world-check.js` | Cuts boot scripts from 161 → ~90 and keeps boot constant as new reaches are added; preserves `file://` |
| 3.5 | Web Worker procedural reach builder with transferable buffers | `src/reach-worker.js`, `src/reach-hydrate.js`, `src/util.js`, `src/ground.js`, `src/layered-scenery.js`, `src/plant-batches.js`, `src/petersham-meadows.js`, `src/reach-builder.js`, `src/main.js` | Moves ground painting, bank meshing, planting, `mergeParts`, and `layeredScenery` packing off the main thread with automatic main-thread fallback on `file://` |

### Explicitly Out of Scope
- **Production JS bundler (`esbuild` / Rollup / Webpack):** Rejected to preserve the zero-build, zero-runtime-dependency, direct-from-`main` publishing workflow and `file://` offline execution.
- **Lazy-loading lightweight reach map outlines (`src/map-data/<reach>.js`):** The 6 reach outline files total ~50 KB gzipped and are required at boot by `reaches.js`, `places.js`, `chart.js` (minimap), `cameras.js`, and `world.isOnMap`. Heavy scenery-only data (`src/map-data/richmond-town.js`, `src/map-data/richmond-hill.js`) *are* lazy-loaded in 3.4.

---

## Reach Lifecycle, Readiness, Eviction & Seam Contract

All five workstreams share one explicit state machine managed by `src/reach-builder.js` and coordinated with `src/main.js`.

### 1. Single Lifecycle Owner & Reach States

`src/reach-builder.js` is the **single lifecycle owner** for every lower reach (`radnor` … `richmond-riverside`). All state transitions, `fieldTiles` slot reservations, tidal water surface creation/removal, CPU field loading/release, Worker request cancellation, and GPU disposal flow exclusively through `reachBuilder` — no subsystem (`waterField`, `main.js`, `world`) may unilaterally evict or mutate a reach's residency outside `reachBuilder`.

The `weir` reach's scene geometry and CPU clearance/current tiles remain permanently resident (only its 29 GPU `fieldTiles` slots are reclaimed and re-uploaded through `reachBuilder` when far downstream). Every lower reach moves through:

| State | Meaning | Safe to Simulate? | Safe to Render? |
| --- | --- | :---: | :---: |
| `unloaded` | Metadata only (`reaches.js` + `map-data/<id>.js`); zero scenery, zero field tiles, zero GPU resources | No | No |
| `loading` | Dynamic `<script>` tags for `baked-fields/<id>.js` and reach scenery scripts are in flight | No | No |
| `fields-ready` | Clearance + current tiles loaded in `world` & `riverFlow`, GPU `fieldTiles` slots claimed & uploaded, tidal water mesh created, reach traffic routes, wildlife flocks & birdsong perches populated | **Yes** | No |
| `building` | Procedural scenery build running in `reach-worker.js` (or main-thread generator fallback) | **Yes** | No |
| `staging` | Transferred buffers hydrated into Three.js objects; GPU textures & shaders uploading via `pendingUploads` | **Yes** | No |
| `resident` | Scenery added atomically to `scene` + `hazyScenery`, reach-local animated actors mounted | **Yes** | **Yes** |
| `failed` | Script load failed after retries; eligible for retry on reconnect or explicit `travelTo` | No | No |

### 2. Distance Radii, Hysteresis & Cruising Reveal Policy

All distances are measured from the boat (`x, z`) to the reach's axis-aligned `bounds` box (`distanceToBounds`). Distances scale with `scene.fog.far` (~1,050 m in afternoon, ~650 m in overcast):

| Threshold | Formula | Afternoon Value | Action |
| --- | --- | :---: | --- |
| `REVEAL_RADIUS` | `fog.far + 150` | ~1,200 m | Target visual readiness: paced `staging` (`1 texture` or `<= 2 materials` per frame) completes ~400 m before `fog.far`. **Never** run an unbudgeted synchronous flush during cruising. |
| `SIMULATE_RADIUS` | `fog.far + 350` | ~1,400 m | Protected simulation window: reach must be `>= fields-ready` (guarantees current reach + immediate upstream/downstream neighbours always have exact clearance, current, wake `fieldTiles`, and water mesh). |
| `PRELOAD_RADIUS` | `fog.far + 450` | ~1,500 m | Begin `loading` → `fields-ready` → `building` → `staging` asynchronously ahead of the boat. |
| `EVICT_RADIUS` | `fog.far + 900` | ~1,950 m | Evict any lower reach beyond this radius (`450 m` hysteresis past `PRELOAD_RADIUS` prevents thrashing when turning or cruising near a boundary). |

**Cruising reveal-deadline miss:** While cruising, `main.js` never runs a synchronous blocking build or unbudgeted `pendingUploads` flush (keeping every frame within the 25 ms hitch budget). If a reach misses `REVEAL_RADIUS` on a slow connection or device, paced `staging` continues at 1 texture/frame and the scenery appears once staging finishes (late pop-in is strictly preferable to a multi-frame freeze). If the boat actually approaches the upstream cut of a reach that is still `< fields-ready`, the per-cut soft barrier (`world.barrierAt`) holds the boat cleanly on the valid side with a non-blocking `"Loading ahead…"` indicator until `fields-ready` completes.

**Stub & `weir` rules:**
- `weir` scene geometry, CPU clearance tiles, and CPU current tiles remain permanently resident (avoiding any re-build of the 15 fixed weir modules). When `distanceToBounds(weir.bounds, boat) > EVICT_RADIUS`, `reachBuilder` reclaims its 29 GPU `fieldTiles` slots via `waterField.releaseReach("weir")`; when the boat returns within `SIMULATE_RADIUS`, `reachBuilder` re-uploads them from `weir`'s kept CPU tiles.
- The downstream `stub` (`past-last-reach`, attached to the final reach) stays lightweight and is culled by `hazyScenery`; its GPU `fieldTiles` slots (past `beyondCut`) are owned by the final reach and claimed/released alongside it.

### 3. Fast Travel (`travelTo`) & Deep-Link (`?place=...`) Contract (Prepare → Commit → Rollback)

`travelTo(place)` uses a strict **Prepare → Commit → Rollback** sequence governed by `reachBuilder` with a monotonic `travelId` and an `isCommitting` lock:

1. **Begin & supersede (Prepare phase only):** If `isCommitting` is true, ignore/queue new `travelTo` requests until Commit finishes (and disable `#place` during Commit). Otherwise, increment `travelId` (superseding any earlier in-flight Prepare), snapshot `originPose = { x: boat.x, z: boat.z, heading: boat.heading }`, pause boat simulation, and show the loading overlay (`"Getting <place.name> ready…"`).
2. **Prepare (cancellable, non-destructive — origin window stays 100% intact):**
   - Cancel any in-flight Worker builds for reaches outside `PRELOAD_RADIUS` of `place` (incrementing per-reach `generation` counters).
   - Separate **required scenery code** (`deps`, `scripts`, `mainThreadActors` via `loadScripts`) from **optional bake data** (`bakedField` via `loadDataScript`) for every reach within `SIMULATE_RADIUS` of `place`:
     - If any **required scenery script** fails, if `myId !== travelId`, or if `renderer.getContext().isContextLost()`, abort immediately — the origin window was never touched. On required-script failure, show a retryable overlay (`"Couldn't load <place.name>. Check your connection and try again."`) with Retry and Cancel buttons (Cancel dismisses the overlay and resumes at the intact origin).
     - If an **optional bake file** (`src/baked-fields/<id>.js`) is missing or fails validation, do **not** abort Prepare: walk backward during Prepare (fetching predecessor `<prev>.js` via `loadDataScript` as needed, falling back at worst to `weir`) and hand Commit a complete, local-only field recovery plan (either validated baked payloads or the exact validated predecessor `leaving` / runtime solve range).
   - Because scripts and bake data use zero `fieldTiles` slots and zero GPU textures, **nothing at the origin is evicted yet**.
3. **Commit (non-supersedable, 100% local-only, owned by `reachBuilder.commitTravel`):**
   - Set `isCommitting = true` and disable `#place`.
   - Track `let canResume = false;`.
   - Evict all reaches beyond `EVICT_RADIUS` of `place` via `reachBuilder.evict(id)` (and release `weir`'s `fieldTiles` slots if `weir` is beyond `EVICT_RADIUS`), freeing VRAM and `fieldTiles` slots.
   - Transition destination `SIMULATE_RADIUS` reaches to `fields-ready` (applying the local-only field plan from Prepare, claiming `fieldTiles` slots + tidal surfaces) and build/hydrate/flush destination `REVEAL_RADIUS` reaches to `resident`.
   - Call `const placed = goTo(place);`. If `placed` is true, set `canResume = true`.
   - **Rollback on post-eviction fault or `goTo() === false`:**
     - If `goTo(place)` returns `false` (e.g. coordinates outside clear water), try placing at the destination reach's nearest valid course point (`canResume = true` if that succeeds).
     - If that also fails or any build/hydration step throws during Commit (and `!renderer.getContext().isContextLost()`), `reachBuilder.commitTravel` evicts partial destination state and runs `prepareAt(originPose)` to restore the origin window (`canResume = true` only if origin restoration succeeds).
     - If origin restoration itself fails, leave `canResume = false` (stay paused with a recovery/reload overlay — never expose an unready state).
   - **Context-loss pose invariant:** `describeTrip()` reads `boat` (which remains at `originPose` throughout Prepare and Commit until `goTo(place)` succeeds), so `webglcontextlost` before `goTo()` saves `originPose` and after `goTo()` saves `place`. If `renderer.getContext().isContextLost()` is true, **do not** touch `#loading` (let `reloadAfterContextLoss` own the recovery overlay).
   - In `finally`, **only** set `isCommitting = false` and re-enable `#place`. Resume simulation and remove `#loading` **only** when `canResume && !renderer.getContext().isContextLost()`.

For URL deep-links (`?place=richmond-bridge` or `?lat=...&lon=...`) and `#fixed` / `?skip=...`:
- `main.js` awaits `reachBuilder.prepareAt(targetPlace)` before calling `revealFirstFrame` (inside an `async function start()`).
- `#fixed` and `?skip=` no longer force `finishAll()` for the whole river unless explicitly requested via `?allReaches` (used by benchmarks); instead they finish all reaches within `REVEAL_RADIUS` of the boat so startup stays bounded.

### 4. Failed Load & Offline Resilience Contract

- **Prevent boot-handler hijack (`index.html`):** Remove `window.addEventListener("error", showLoadingFailure, { capture: true, once: true })` once `main.js` boots (or ignore `<script data-lazy-reach>` in `showLoadingFailure`), so lazy reach script failures never trigger the full-page reload overlay.
- `reach-loader.js` tags dynamic scripts with `dataset.lazyReach = "1"` and retries failed loads up to **2 times** with backoff (`500 ms`, `1500 ms`) when `navigator.onLine` is true.
- If a reach enters `failed` during `travelTo`, keep the boat at its current valid position and show a clear retryable overlay message (`"Couldn't load <place.name>. Check your connection and try again."`) that retries `travelTo` without reloading the page.
- **Per-cut soft barrier (`src/world.js`, `src/dynamics.js`):** Keep `world.isOnMap(x, z)` based on static `reaches.at(x, z)` and the final `limitRoom` so `places.PLACES` retains all destinations at boot. Add `world.barrierAt(x, z)` returning `{ distance, away }` that checks the upstream cut segment and inward normal of any adjacent `< fields-ready` reach (respecting each cut's real orientation: south at `radnor`, west at `eel-pie`, east at `petersham`, NW at `richmond`). `dynamics.js` enforces `barrierAt(x, z)` alongside `limitRoom`, preventing the boat from ever entering water without clearance/current data, while displaying a non-blocking retry banner. When `window` fires `"online"`, any `failed` reaches within `PRELOAD_RADIUS` automatically reset to `unloaded` and retry.

---

## Detailed Design

### 3.1 Reach Unloading (`dispose()`) & Rolling `fieldTiles` Slot Pool

#### Rolling `fieldTiles` Pool (`src/water-field.js`)
- **Pool sizing (`POOL_LAYERS = 160`) & explicit tile ownership:** Because the Thames bends back in a large S-curve across Twickenham → Ham → Petersham → Richmond, Euclidean `REVEAL_RADIUS` (1,200 m) from `eel-pie` / `ham-house` encompasses all 7 current reaches simultaneously (**130 tiles**: `weir: 29`, `radnor: 15`, `eel-pie: 17`, `ham-house: 14`, `petersham: 18`, `richmond: 11`, `richmond-riverside: 21`, `beyondWater: 5`). Replace the monolithic growing `DataArrayTexture` with a fixed **160-layer** `HalfFloatType` `DataArrayTexture` (`162 × 162 × 4 × 2 × 160 ≈ 33.6 MB` GPU forever — well below WebGL 2's 256-layer minimum).
  - **Tile ownership:** Every grid tile `(col, row)` belongs to **exactly one** owning reach: `reaches.at(minX, minZ).id` for tiles inside reach bounds, or `lastReach.id` for `beyondWater` tiles past `beyondCut`. No two reaches ever share a slot.
  - **Capacity policy (governed solely by `reachBuilder`):** Authoring budget caps every reach at `<= 40` tiles, so the minimum required window (`[currentReach, immediateUpstream, immediateDownstream]`) is always `<= 120 < 160` slots. Before calling `waterField.claimReach(id)`, `reachBuilder` checks `waterField.freeSlotCount() < needed`. If short, `reachBuilder` first evicts claimed reaches beyond `SIMULATE_RADIUS` (farthest first) via `reachBuilder.evict(victimId)`. If `SIMULATE_RADIUS` demand on a future multi-loop river still exceeds 160 slots, `reachBuilder` shrinks the effective claim window toward `fog.far + 160 m` and evicts the farthest non-adjacent reach cleanly through `reachBuilder.evict(victimId)`. If a malformed map ever exceeded 160 slots even for the minimum 3-reach window, `waterField` logs a console error and leaves the farthest non-current reach unallocated (`NO_LAYER` in `tileIndex`, degrading gracefully to `outflow` in the water shader rather than crashing), rolling back any partial claim cleanly on cancellation.
- **GPU initialization before first render:** Call `renderer.initTexture(fieldTiles)` immediately after creating `fieldTiles` in `createWaterField`, so deep-link boots (`?place=richmond-bridge`) calling `copyTextureToTexture3D` before frame 1 always target an allocated WebGL texture.
- **Data structures:**
  - `freeSlots`: stack initialized `[159, 158, ..., 0]`.
  - `tileToSlot`: `Map<string, number>` mapping `"col:row"` to slot index `0..159`.
  - `reachTiles`: `Map<string, Array<{ column: number, row: number, key: string }>>` tracking tiles owned by each currently claimed reach.
  - `indexBytes`: `Uint8Array(across * down).fill(NO_LAYER)` backing `tileIndex` (`DataTexture`, `RedFormat`, `unpackAlignment = 1`).
  - `tileGrid` (`area` `Vector4`) covers the bounding tile grid of all defined reaches in `reaches.js` (~25 × 30 = 750 bytes for 7 reaches; even 50 reaches is < 10 KB).
- **Operations:**
  - `claimReach(id)` (generator yielding 1 layer per step):
    1. Compute tiles for `id` via `tiles.neededIn(reach.bounds, { waters: reachWaters })` (plus the 150 m `beyondWater` tiles when `id` is the last reach).
    2. Reuse one module-level `Uint16Array(LAYER_LENGTH)` scratch buffer and one `THREE.DataTexture` `patch` across calls. For each tile not already in `tileToSlot`: pop a slot from `freeSlots`, write its `162 × 162 × 4` HalfFloat layer via `writeLayer(tile, patchBuffer)`, upload via `renderer.copyTextureToTexture3D(corner, new THREE.Vector3(0, 0, slot), patch, fieldTiles)`, record `tileToSlot.set(key, slot)`, and set `indexBytes[idx] = slot`.
    3. Refresh border tiles of **both** upstream and downstream adjacent *already-claimed* reaches whose 1-cell border touches `reach.bounds` (preserving seamless interpolation regardless of load/reclaim order).
    4. Set `tileIndex.needsUpdate = true` and update `beyondCurrent` if `id` is the last reach.
  - `releaseReach(id)` (synchronous, < 0.2 ms):
    1. Look up `reachTiles.get(id)`. If none, return.
    2. For each tile `{ column, row, key }`: set `indexBytes[(row - first.row) * across + column - first.column] = NO_LAYER`, push its slot back onto `freeSlots`, and delete from `tileToSlot`.
    3. Delete `id` from `reachTiles` and set `tileIndex.needsUpdate = true`.

#### Per-Reach Tidal Water Mesh (`src/water.js`)
- At boot, build the tidal surface mesh for `weir` only (plus `beyondWater`, `upperWater`, `cascade`, and `lockPools`).
- Expose `water.addReachSurface(id)` (builds `createTidalSurface(reach.bounds, tidalMaterial)`, stores in `reachSurfaces.set(id, mesh)`, adds to `tidal` group) and `water.removeReachSurface(id)` (removes from `tidal`, calls `mesh.geometry.dispose()`, deletes from `reachSurfaces`).
- `addReachSurface(id)` runs once `id` reaches `fields-ready` (so `world.clearance(x, z)` is exact inside `createTidalSurface`).

#### Safe GPU Disposal (`src/util.js`, `src/jointed-figures.js`, `src/main.js`, `src/richmond-bridge-people.js`)
- **Shared-asset tagging:** Tag every shared texture/material that must **never** be disposed when a reach unloads with `userData.shared = true`:
  - `foliage` material and `foliage.map` (`src/planting.js`)
  - `layeredScenery.DUMMY_LAYER` (`src/layered-scenery.js`)
  - `bankMaterials` textures (`src/banks.js`)
  - `tidalMaterial` (`src/water.js`)
  - `getClothMaterial()` (`src/jointed-figures.js` — shared by `richmond-bridge-people`, `richmond-paddlers`, `footbridgePeople`, `lockPeople`, `pontoonWatcher`, and `lifeboat` crew!)
- **`util.disposeObject(root)`:** Traverses `root` and disposes:
  - Every `BufferGeometry` in `object.userData.plantLod?.geometries ?? (object.geometry ? [object.geometry] : [])`.
  - `if (object.isInstancedMesh) object.dispose();` (frees `instanceMatrix` / `instanceColor` GPU buffers).
  - `if (object.isSkinnedMesh) object.skeleton?.dispose();` (frees `boneTexture`).
  - Every `Material` in `[object.material, object.customDepthMaterial].flat().filter(Boolean)` where `!material.userData?.shared`.
  - Every `Texture` in `[material.map, ...(material.userData?.textures ?? [])]` where `!texture.userData?.shared`.
- **`evict(id)` in `reachBuilder` / `removeReach(id)` in `src/main.js` (handles ALL states cleanly):**
  1. Increment `generation[id]` to cancel any in-flight Worker build or `claimReach` generator (discarding any partial claim immediately).
  2. Remove any staged entry for `id` from `pendingUploads` and dispose its `scenery` via `util.disposeObject`.
  3. If `id` is in `residentReaches`: remove its `group` from `scene`, splice its entry out of `hazyScenery`, call `util.disposeObject(group)`, and unmount reach-local animated actors (e.g. `WeirPool.richmondBridgePeople?.dispose?.()` which sets `animate = null` when `id === "richmond"`).
  4. **Unconditionally (for `fields-ready`, `building`, `staging`, AND `resident`):** call `water.removeReachSurface(id)`, `water.releaseReach(id)`, `traffic.onReachReleased(id)`, `world.releaseReach(id)`, and `riverFlow.releaseReach(id)`.
  5. Delete `WeirPool.BAKED_FIELDS?.[id]` so evicted reach bake strings do not accumulate in RAM (browser HTTP cache serves the static script on revisit), reset state to `unloaded`, call `water.invalidateReflection()`, and set `shadowDirty = true`.
- **Keep `reflectionStandIn` alive:** Keep the 1×1 `reflectionStandIn` `WebGLRenderTarget` (4 bytes) permanently instead of disposing it when `reachBuilder.isFinished()`, since reaches can now unload and reload throughout a session.

---

### 3.2 Decoupled Per-Reach Ground Painting & Bank Tracing

#### Root Cause
In `src/landscape.js`:
- Lines 164–172 eagerly call `traceBanks()` on *every* lower reach at boot and call `joinReaches()` across the entire chain.
- Lines 217–223 eagerly call `describeLayers()` on *every* lower reach at boot and concatenate them into one giant global `painting` array scanned by every tile of every reach.
- `isWater(x, z)` tests every reach's water polygon and every island across the whole river on every bank step.

#### Design
1. **Localised `isWater` per reach (`src/reach-scenery.js`, `src/landscape.js`):**
   - For any reach `R`, define `neighbourReaches(R)` as `[upstreamNeighbour, R, downstreamNeighbour]` (at most 3 reaches, derived from `map.cuts` in `reaches.js`).
   - Build `isWaterFor(R)` checking only the water/lake/island polygons of `neighbourReaches(R)` **plus `R.map.stub`** (needed for **every** lower reach `R` because `traceBanksToPlant()` traces `R.map.stub.water` to keep planting invariant). Because a bank step only probes `LOOK_BEHIND = 1.2 m`, no other reach can ever affect it.
2. **Localised bank seam joining (`src/banks.js`, `src/reach-scenery.js`, `src/landscape.js`, `src/reaches.js`):**
   - Record each reach's 2 cut-endpoint bank kinds (`upstreamEnds: [leftKind, rightKind]`, `downstreamEnds: [leftKind, rightKind]`, each `"earth"` or `"wall"`) and `seed` in `src/reaches.js`.
   - Add `banks.joinAtCut(steps, neighbourOutline, { cuts, isWater, endKinds, cutPoints })` which traces only the neighbour's outline edges within `12 m` of `cutPoints` (2–4 edges instead of the whole neighbour reach) and calls `joinReaches(steps, boundarySteps)`. Any reach can now join its upstream and downstream bank endpoints accurately without loading or tracing its neighbours' designs.
   - `landscape.js` joins `weir`'s `downstreamBank` to `radnor`'s upstream cut using `joinAtCut` and traces `stubBanks` solely from `lastReach.map.stub`. It does **not** instantiate or trace any lower reach at boot.
3. **Localised ground painting with exact seam parity (`src/ground.js`, `src/reach-scenery.js`, `src/landscape.js`, `src/reaches.js`):**
   - **Why global `painting` existed:** `ground.paintSheet(bounds + BORDER)` paints a `4 m` border around `bounds`, and `grassPatches` (`radiusX` up to 25.5 m, `radiusZ` up to 13 m) plus boundary `groundCuts`/`cover` shapes (such as `strawberryValeBank.radnorGroundCuts`/`upstreamGroundCuts` on `weir ↔ radnor`, and `richmond` bridge cuts/promenade on `richmond ↔ richmond-riverside`) cross reach cuts.
   - **Per-reach painting with neighbour seam layers (`ground.seamLayersFor(reach, neighbour)`):**
     - `patches`: generate `neighbour`'s `grassPatches(neighbour.bounds, count, seededRandom(neighbour.seed))` (pure math from `{ bounds, seed }` in `reaches.js`, ~0.1 ms, zero scenery scripts!) and filter to only the few patches whose `box` overlaps `reach.bounds` expanded by `BORDER + OVERLAP`.
     - `cover` & `paths`: filter `neighbour`'s `woods`, `paths` (from `REACH_DATA[neighbour.id]` / `MAP_DATA.downstream`), and any explicit boundary `seamGround.cover`/`seamGround.paths` polygons declared in `reaches.js` to those overlapping the `8 m` cut strip.
     - `cuts`: include `neighbour`'s `water` (with `islands`), `lakes`, boundary bank `slopeOutlines` (from `joinAtCut`), and any explicit boundary `seamGround.cuts` polygons declared in `reaches.js` (e.g. `radnorGroundCuts`, `upstreamGroundCuts`, `richmond` bridge cuts) overlapping the `8 m` cut strip.
     - Each reach's `build()` assembles its own `localPainting` in **strict river order** (`[upstreamSeamLayers, ownLayers, downstreamSeamLayers]`, matching `src/landscape.js`'s global order) before flattening `["patches", "cover", "paths", "cuts"]`, so both sides of every cut always paint overlapping shapes in the exact same order regardless of which reach builds first or reloads after eviction. `weir`'s `addGround()` uses `[weirLayers, radnorSeamLayers]` in the same river order.
   - **`landscape.js` shared assets:** Export `{ group, shared: { bankMaterials, species, foliage } }` so lower reaches built on demand (or in the Worker) receive the exact `weir`-seeded `species` and `foliage`.

---

### 3.3 Per-Reach Lazy Pre-Baked Clearance & Flow Fields

Supersedes the single-file layout in [docs/plans/done/pre-baked-fields.md](pre-baked-fields.md) with a **per-reach, versioned, self-validating** layout that supports lazy loading and eviction while keeping `file://` offline compatibility.

#### File Layout & Format
```
src/baked-fields.js                    codec, canvas recorder, per-reach fingerprints, validator, sources map
src/baked-fields/manifest.js           tiny (~1 KB) versioned bake manifest (bakeId + all reaches' fingerprints & leavingHashes, loaded in index.html)
src/baked-fields/coarse.js             10 m whole-river coarse clearance grid (~18 KB gzipped, loaded in index.html)
src/baked-fields/weir.js               weir clearance + weir current + leaving profile (~100 KB gzipped, loaded in index.html)
src/baked-fields/<reach-id>.js         per-reach clearance, asLast, current, leaving, outflow (~80-130 KB gzipped each, lazy-loaded)
tools/bake-fields.html                 zero-dependency browser Bake & Check page
tools/bake-fields.js                   logic for bake-fields.html (individual or batch download + tile-by-tile Check)
```

`src/baked-fields/manifest.js` (generated alongside the reach files on every bake) pins all files to one coherent bake run:
```js
WeirPool.BAKED_MANIFEST = {
  format: 1,
  bakeId: "<hash of all reach fingerprints>",
  browser: "Chromium ...",
  coarseFingerprint: "<64-bit hex>",
  reaches: {
    weir: { clearance: "<hex>", flowInputs: "<hex>", current: "<hex>", leavingHash: "<hex>" },
    radnor: { clearance: "<hex>", flowInputs: "<hex>", asLast: "<hex>", current: "<hex>", leavingHash: "<hex>" },
    // ...
  },
};
```

Each per-reach script registers into `WeirPool.BAKED_FIELDS`:
```js
WeirPool.BAKED_FIELDS = WeirPool.BAKED_FIELDS || {};
WeirPool.BAKED_FIELDS["eel-pie"] = {
  format: 1,
  bakeId: "<matches BAKED_MANIFEST.bakeId>",
  reachId: "eel-pie",
  fingerprints: {
    clearance: "<64-bit hex>",      // recorder hash of water/islands/piers/drawObstacles in apron + bounds/tiles
    asLast: "<64-bit hex>",         // recorder hash of drawWaterAsIf + drawAllObstacles in nearNext (omitted on last reach)
    current: "<64-bit hex>",        // hash of clearance fingerprint + upstreamLeavingHash + solver constants + cuts
  },
  upstreamLeavingHash: "<64-bit hex>", // hash of upstream reach's leaving flow profile (proves seam continuity)
  leavingHash: "<64-bit hex>",         // hash of this reach's leaving flow profile (for downstream reach to verify)
  leaving: [[coord, flow], ...],       // compact ~100-entry outflow profile (~500 bytes) for single-reach runtime fallback
  clearance: { columns, rows, minX, minZ, tiles: [[col, row, "encoded"], ...] },
  asLast: { columns, rows, minX, minZ, tiles: [[col, row, "encoded"], ...] },
  current: { columns, rows, minX, minZ, tiles: [[col, row, "encoded"], ...] },
  outflow: { x, z },                   // only on last reach
};
```

#### Encoding, Deep-Link Validation & Bounded Fallback
- **Clearance:** Exact signed square (`Math.sign(v) * Math.round(v * v)` → `Math.fround(Math.sign(sq) * Math.sqrt(Math.abs(sq)))`), bit-for-bit identical so **zero trees move**.
- **Current:** Quantised to `1/1024 m/s` (worst error `<= 0.003 m/s` even at 600 cumecs; still water stays `0`).
- **Prediction & ASCII encoding:** `west + north - north-west` predictor + 89-character printable ASCII alphabet. Synchronous decoding takes **~10–15 ms per reach**.
- **Validating an arbitrary deep-linked reach without downloading upstream bakes:**
  1. All reach obstacle/mooring data (`reaches.js`, `map-data/<id>.js`, `*-moorings.js`, `richmond-crossings.js`, `peggy-jean.js`, `richmond-back-channel.js`) remains in `index.html`, so at boot `bakedFields` has 100% of obstacle and solver inputs.
  2. At boot, run the lightweight canvas recorder (~1 ms/reach, ~6 ms total, zero rasterisation or distance transforms) to compute **both** each reach's live `clearance` fingerprint AND its live `flowInputs` fingerprint (hashing `weir` line + `weirStrength`, `TEST_REACH_OBSTACLES`, solver constants `PATTERN_FLOW`, `OBSTACLE_MARGIN`, `INFLOW`, `ROUGH_WATER`, `LOWER_ACCURACY`, and the reach's `bounds`/`cuts`). Compare both against `BAKED_MANIFEST.reaches[k]`, recording `firstStaleIndex` (the earliest reach index where **either** live `clearance` or live `flowInputs` differs from the manifest, or `Infinity` if all match).
  3. When loading any reach `id` (even via `?place=richmond-bridge` with no upstream bakes loaded):
     - **Clearance valid** iff `baked.format === FORMAT`, `baked.bakeId === BAKED_MANIFEST.bakeId`, and `baked.fingerprints.clearance === liveClearanceFingerprint(id)`.
     - **Current valid** iff clearance is valid, `reachIndex(id) < firstStaleIndex` (proving every upstream reach `weir..id` matches both clearance and flow inputs that produced `BAKED_MANIFEST`), `baked.upstreamLeavingHash === BAKED_MANIFEST.reaches[prev].leavingHash`, and `baked.fingerprints.current === liveCurrentFingerprint(id)`.
- **Explicit fallback policy when missing or stale:**
  - **Only `id` is missing/stale (`reachIndex(id) < firstStaleIndex` or `firstStaleIndex === reachIndex(id)`):** Attempt to load `src/baked-fields/<prev>.js` via `loadDataScript` solely to read its validated compact `leaving` array (~500 bytes), lazily rasterize `id` via `world.takeRaster(id)`, and solve **only `id`** (~150–300 ms, logged clearly in console and `WeirPool.bakedFields.sources[id]`). If `<prev>.js` itself is missing or fails validation, walk backward to the nearest valid predecessor (at worst `weir`, which is always in `index.html`) and solve sequentially forward to `id`.
  - **An upstream reach `k < id` is stale (`firstStaleIndex < reachIndex(id)`):** Explicitly fall back to the slower sequential recovery path — start from the nearest valid predecessor before `k` (or `weir` if `k === 0`), rasterize and solve sequentially from `k` down to `id`, logging a console warning that baking is out of date.
- Once decoded into `tiled-field` tiles, release `WeirPool.BAKED_FIELDS[id]` on eviction (except when `WeirPool.bakedFields.keepRaw = true` for `world-check.js` / `bake-fields.js`) so visited reach strings never accumulate in RAM; on revisit, `loadDataScript` re-executes the cached script to repopulate `WeirPool.BAKED_FIELDS[id]`.

#### Lazy Field Lifecycle (`src/tiled-field.js`, `src/world.js`, `src/river-flow.js`, `src/river-routes.js`, `src/river-traffic.js`, `src/wildlife.js`, `src/birdsong.js`)
- **`src/tiled-field.js`:**
  - Add `addTiles(id, meta, decodedTiles)` to insert pre-baked tiles directly.
  - Tag each `part` with `id` and add `has(id)` and `remove(id)` for O(1) eviction and reload.
- **`src/world.js`:**
  - At boot, only load/compute `weir` clearance and `clearanceInland` (coarse 10 m grid) — **zero lower-reach rasterisation at boot**.
  - Expose `world.ensureReach(id)`, `world.releaseReach(id)`, `world.isReachReady(id)`, and `world.barrierAt(x, z)`.
  - Update `takeRaster(id)` to lazily rasterize `id` (with join if `weir`) when not already cached.
  - `world.clearanceAsLast(id)` decodes baked `asLast` tiles when valid, falling back to runtime `clearanceAsLast` otherwise.
- **`src/river-flow.js`:**
  - At boot, only load/solve `weir` current pattern.
  - Register the last reach with `reach.bounds` (never `EVERYWHERE`) so out-of-order reach insertion in `tiled-field.js` never shadows upstream reaches; past `beyondCut`, `water-field.js` and `streamAt` use `outflow`.
  - Expose `riverFlow.ensureReach(id)` (decodes baked current + mutates `Object.assign(outflow, baked.outflow)` on the last reach *before* `waterField.claimReach`, or falls back to solving `id` using upstream's `leaving`) and `riverFlow.releaseReach(id)`.
- **Boot-time clearance callers decoupled:**
  - **`src/river-routes.js` & `src/river-traffic.js`:** At boot, build `weir`-only routes (`rowing`, `lock` inside `weir`, `paddling` inside `weir`) and cap `usualStretch` at `weir` until `radnor` reaches `fields-ready`. Expose `traffic.onReachReady(id)` / `traffic.onReachReleased(id)` so:
    - `turning` / `paddling` / `lock` lazily probe bank offsets for each reach's segment of `centre` when `id` hits `fields-ready`.
    - `ferry` and `pottering` routes and craft activate when `ham-house` hits `fields-ready` and pause/hide when `ham-house` is evicted.
    - Visiting craft (`belle`, `coach`) turn back or pause cleanly before entering any evicted/unloaded reach.
  - **`src/wildlife.js`:** Tag each of the 18 flocks with its reach `id` (`reaches.at(x, z).id`). At boot, call `settle()` only for `weir` flocks. Defer `settle()` for lower-reach flocks until their reach first enters `fields-ready`, and skip `moveFlockOn`/`updateBird` (and hide meshes) for flocks whose reach is `< fields-ready` so unloaded flocks never probe the 10 m coarse grid or drift onto land.
  - **`src/birdsong.js`:** Compute wood perches for `weir` at boot; compute and cache perches for each lower reach lazily the first time `world.ensureReach(id)` completes.

---

### 3.4 Zero-Build Lazy Per-Reach `<script>` Loading

#### Manifest (`src/reach-manifest.js`)
Loaded in `index.html` right after `src/reaches.js`. Declares explicit dependencies so no cross-reach reference can fail regardless of visit/teleport order:
- `SHARED_SCENERY_SCRIPTS`: loaded once before any lower reach:
  - `src/building-kit.js`, `src/shaped-banks.js`, `src/car-models.js`, `src/standing-fowl.js`, `src/eel-pie-greenery.js` (used by `ham-house`, `petersham`, `richmond`, `richmond-riverside`).
- `REACH_MANIFEST[id]`:
  - `bakedField`: `"src/baked-fields/<id>.js"`
  - `deps`: explicit cross-reach script dependencies that must load before `scripts` (deduplicated by `reach-loader.js` and Worker `loadedScripts`):
    - `radnor`: `[]`
    - `eel-pie`: `["src/radnor-cross-deep.js", "src/mariners-entrance.js"]` (`SUNK`, `marinersEntrance` read at parse time)
    - `ham-house`: `[]`
    - `petersham`: `["src/ham-house-marble-hill.js", "src/map-data/richmond-hill.js", "src/richmond-hill.js"]` (`marbleHill.isBeforeCamera`, `richmondHill.isRaised`/`builtIds`/`heightAt`)
    - `richmond`: `["src/richmond-boathouses.js", "src/richmond-riverside.js"]` (`richmond.js:11` reads `reachDesigns["richmond-riverside"]` at parse time; `richmond-riverside.js` calls `richmondBoathouses.riversideParts()`)
    - `richmond-riverside`: `["src/richmond-boathouses.js"]`
  - `scripts`: ordered array of that reach's map-scenery data and landmark scripts.
  - `mainThreadActors`: scripts whose animated meshes (`SkinnedMesh` / `onBeforeRender`) must run on the main thread when the reach mounts:
    - `richmond`: `["src/richmond-bridge-people.js", "src/richmond-canoe-club.js", "src/richmond-bus.js"]`
- **Main-loop guard:** Update `src/main.js:936` to `WeirPool.richmondBridgePeople?.update({ time, dt, boat });` (and remove unused `WeirPool.createRadnor` reference).

#### Script Loader (`src/reach-loader.js`)
- Splits code loading from reloadable data loading so evicted bake payloads always re-execute cleanly on revisit:
  - `loadScript(url)` / `loadScripts(urls)`: for JS code modules (sequentially awaited to preserve dependency order). Memoized in a `loadedCode` `Map<string, Promise<void>>` so code executes at most once; failed promises are evicted for retry.
  - `loadDataScript(url)`: for reloadable data payloads (`src/baked-fields/<id>.js`). Deduplicates only *in-flight* loads (never memoizes completed loads); on revisit after eviction, injects a fresh `<script data-lazy-reach="1">` tag, removes the prior `<script>` element on load, and relies on browser HTTP cache so re-execution takes ~1 ms with zero network fetch.
- Retry policy: up to 2 automatic retries (`500 ms`, `1500 ms`) on network error when `navigator.onLine` is true.
- Works identically over `https://`, `http://localhost`, and `file://` with zero build step.

#### `index.html` & `tools/world-check.js`
- Remove ~70 lower-reach scenery `<script>` tags (plus `src/map-data/richmond-town.js`, `src/map-data/richmond-hill.js`, `src/richmond-bridge-people.js`, `src/richmond-canoe-club.js`, `src/richmond-bus.js`) from `index.html`.
- Add `src/baked-fields.js`, `src/baked-fields/manifest.js`, `src/baked-fields/coarse.js`, `src/baked-fields/weir.js`, `src/reach-manifest.js`, `src/reach-loader.js`, and `src/reach-hydrate.js`.
- Boot `<script>` count drops from **161 → ~90** and stays **O(1) constant** as new reaches are added downstream.
- `tools/world-check.js` loads `index.html` scripts **and** iterates `WeirPool.REACH_MANIFEST` (loading `SHARED_SCENERY_SCRIPTS` + all reach `deps`, `scripts`, `mainThreadActors`, and `bakedField`s) when running a full-river check.

---

### 3.5 Web Worker Procedural Reach Builder

#### DOM-Free Canvas Abstraction (`src/util.js` + 6 call sites)
1. Add `util.createCanvas(width, height)` in `src/util.js`: returns `document.createElement("canvas")` on main thread, or `new OffscreenCanvas(width, height)` in a Worker (`typeof document === "undefined"`).
2. Add `util.releaseCanvas(canvas)` in `src/util.js` (zeroes `width`/`height` for both `HTMLCanvasElement` and `OffscreenCanvas`) and guard `util.releaseAfterUpload`'s `instanceof HTMLCanvasElement` check with `typeof HTMLCanvasElement !== "undefined"`.
3. Replace `document.createElement("canvas")` with `WeirPool.util.createCanvas(...)` in `src/util.js`, `src/ground.js`, `src/layered-scenery.js`, `src/petersham-meadows.js`, `src/clearance-field.js`, and `src/planting.js`.

#### Serialization & Hydration Exports (`src/layered-scenery.js`, `src/plant-batches.js`)
- **`src/layered-scenery.js`:** Record `{ isBucketed, smallCount, layers, layersSmall }` on `material.userData` inside `createMaterial`, and export `createMaterial`, `createLayerTexture`, and `DUMMY_LAYER` so `reach-hydrate.js` constructs identical materials and shader programs (**zero new shader programs**).
- **`src/plant-batches.js`:** Export `createMaterials` and `limitShadows` so `reach-hydrate.js` reconstructs identical `InstancedMesh` batches with 3-tier `plantLod` and shadow limiting.

#### Worker Lifecycle & Protocol (`src/reach-worker.js`, `src/reach-hydrate.js`)
- **Capability check & `file://` fallback:**
  - `reachBuilder` checks `typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && location.protocol !== "file:"` (also catching any `new Worker("src/reach-worker.js")` SecurityError).
  - When unavailable (e.g. `file://`), `reachBuilder` transparently falls back to the main-thread generator builder (`createReachScenery().build()`), loading the reach's scripts via `reach-loader.js`.
- **Worker bootstrap (`init` message):**
  - `src/reach-worker.js` sets `self.window = self; self.IS_REACH_WORKER = true;` and calls `importScripts("../vendor/three.min.js", ...WORKER_CORE_SCRIPTS)` where `WORKER_CORE_SCRIPTS` includes all pure math/data/scenery modules (`util.js`, `tiles.js`, `map-data.js`, `map-data/<reach>.js`, moorings/crossings, `reaches.js`, `tiled-field.js`, `clearance-field.js`, `banks.js`, `ground.js`, `planting.js`, `plant-batches.js`, `layered-scenery.js`, `ordinary-buildings.js`, `cruisers.js`, `houseboats.js`, `sailing-dinghies.js`, `racing-kayaks.js`, `peggy-jean.js`, `people.js`, `jointed-figures.js`, `strawberry-vale.js`, `reach-scenery.js`, `reach-manifest.js`, plus `SHARED_SCENERY_SCRIPTS`).
  - `init` message transfers a lightweight `workerWorld` snapshot (`LEVELS`, `BANK_PROFILES`, `TRACKSIDE_SPOTS`, `weirBounds`, `speciesBuffers` for all 3 LODs built on main thread during `createLandscape`) so trees and banks are **bit-for-bit identical** to the main thread.
  - Inside the Worker, a lightweight `WeirPool.world` shim exposes `LEVELS`, `BANK_PROFILES`, `clearance(x, z)` (backed by the transferred reach clearance tiles), and `clearanceAsLast(id)` (backed by the transferred `asLast` tiles).
- **Per-reach build (`build` message):**
  1. Main thread ensures `id` is `fields-ready` and posts `{ type: "build", id, requestId, clearanceTiles, asLastTiles, seamData }`.
  2. Worker lazily calls `importScripts(...deps, ...scripts)` (deduplicated via a `loadedScripts` `Set`) and runs `createReachScenery(reach, isWater).build(...)` off the main thread. Animated actors (`richmond-bridge-people`, `richmond-canoe-club` paddlers, `richmond-bus`) are skipped when `self.IS_REACH_WORKER` is true.
  3. **Serialization & zero-copy transfer (`serializeReachGroup`):**
     Packs the built `THREE.Group` into plain descriptors + transferable `ArrayBuffer`s:
     - **Batched ground (`<id>-ground`):** geometry attribute/index buffers + `DataArrayTexture` `{ data: Uint8Array, width, height, depth }` + `plainLand` geometry buffers.
     - **`plantBatches`:** shared `models` `DataTexture` `{ data: Float32Array, width, height }` + per-batch `{ instanceMatrix, instanceColor, count, shadowedCount, boundingSphere, lodGeometries: [{ maxCorners, plantModel }] }`.
     - **`layeredScenery`:** per-piece `{ name, geometryBuffers, boundingSphere, side, shadowSide, alphaTest, castShadow, receiveShadow, isBucketed, smallCount }` + reach-shared `{ layersSmall, layersLarge }` (`{ data: Uint8Array, size, depth }` or `null` for `DUMMY_LAYER`).
     - **Static `staysApart` meshes** (2 static `InstancedMesh`es: `richmond-bridge` balusters and `ham-house-bank` butterbur): `{ name, count, instanceMatrix, instanceColor, matrix, castShadow, receiveShadow, geometryBuffers, materialProps, mapPixels }`.
     Transfers all `ArrayBuffer`s via `self.postMessage({ type: "built", id, requestId, payload }, transferables)` (zero copy).
  4. **Main-thread hydration (`src/reach-hydrate.js`):**
     - If `requestId` is stale (reach was cancelled/evicted while building), discard immediately.
     - Reconstructs the exact `THREE.Group` using `layeredScenery.createMaterial` / `createLayerTexture` and `plantBatches.createMaterials` / `limitShadows` (**zero new shader programs**).
     - If `REACH_MANIFEST[id].mainThreadActors` is non-empty (`richmond`), loads `richmond-bridge-people.js`, `richmond-canoe-club.js`, and `richmond-bus.js` via `reach-loader.js`, builds those 3 animated meshes on the main thread, and adds them to the reach group.
     - Hands the hydrated `THREE.Group` to `main.js`'s Phase 2 `pendingUploads` queue for paced 1-texture/frame GPU upload and atomic reveal.

---

## Implementation Order

Each step is independently runnable, testable, and verifiable via `./lfc.sh` and `tools/world-check.html`. Steps 1–4 land and verify the full lifecycle, eviction, decoupled ground/banks, baked fields, and lazy loading on the existing main-thread generator before Step 5 moves procedural building into the Web Worker:

1. **Step 1 (3.1 — Unloading & Rolling `fieldTiles` Pool):**
   - Implement 160-layer rolling pool (`claimReach`/`releaseReach` with `renderer.initTexture(fieldTiles)`, explicit tile ownership, and bidirectional border refresh) in `src/water-field.js`.
   - Add `addReachSurface`/`removeReachSurface` in `src/water.js`.
   - Tag shared assets (`foliage`, `DUMMY_LAYER`, `bankMaterials`, `tidalMaterial`, `getClothMaterial`), add `util.disposeObject` (including `InstancedMesh.dispose()` and `SkinnedMesh.skeleton.dispose()`), add `richmondBridgePeople.dispose()`, and make `reachBuilder` the single lifecycle owner for `EVICT_RADIUS` + `evict(id)` across all states (`fields-ready`, `building`, `staging`, `resident`) and Prepare → Commit → Rollback `travelTo`.
2. **Step 2 (3.2 — Decoupled Per-Reach Ground & Banks):**
   - Add `seed`, cut-endpoint bank kinds, and boundary `seamGround` cuts/cover to `src/reaches.js`; add `banks.joinAtCut` to `src/banks.js` and `ground.seamLayersFor` (including neighbour `grassPatches` overlapping the cut) to `src/ground.js`.
   - Remove global `painting` and boot-time lower-reach `traceBanks()` from `src/landscape.js`; switch `src/reach-scenery.js` to reach-local `isWater` (including `R.map.stub`), `joinAtCut`, and `localPainting`.
3. **Step 3 (3.3 — Per-Reach Lazy Pre-Baked Clearance & Flow Fields):**
   - Add `addTiles`/`has`/`remove` to `src/tiled-field.js`; remove `EVERYWHERE` from `src/river-flow.js`.
   - Implement `src/baked-fields.js`, `tools/bake-fields.html`, `tools/bake-fields.js`, and generate `src/baked-fields/{manifest,coarse,weir,radnor,eel-pie,ham-house,petersham,richmond,richmond-riverside}.js` (with `bakeId`, `leavingHash`, and compact `leaving` profiles).
   - Wire lazy `ensureReach`/`releaseReach`/`barrierAt` into `src/world.js`, `src/river-flow.js`, `src/dynamics.js`, `src/river-routes.js`, `src/river-traffic.js`, `src/wildlife.js`, `src/birdsong.js`, and `src/reach-builder.js`.
4. **Step 4 (3.4 — Zero-Build Lazy Per-Reach `<script>` Loading):**
   - Add `src/reach-manifest.js` (with explicit cross-reach `deps` and `mainThreadActors`) and `src/reach-loader.js`.
   - Remove ~70 lower-reach scenery `<script>` tags from `index.html`, remove/guard boot `showLoadingFailure` for lazy scripts, guard `WeirPool.richmondBridgePeople?.update` in `src/main.js`, and update `tools/world-check.js` and `src/reach-builder.js`.
5. **Step 5 (3.5 — Web Worker Reach Builder):**
   - Add `util.createCanvas`/`util.releaseCanvas` and update the 6 canvas call sites; export material/batch factories from `src/layered-scenery.js` and `src/plant-batches.js`.
   - Implement `src/reach-worker.js` and `src/reach-hydrate.js`; wire into `src/reach-builder.js` with `requestId` cancellation and automatic `file://` main-thread fallback.

---

## Verification & Acceptance Criteria

### 1. Automated Regression & Parity Checks
- **Lint, format & type check:** `./lfc.sh` and `git diff --check` pass cleanly on all modified and new files.
- **Full-river `tools/world-check.html` parity:**
  - All 34 sections match the Phase 2 baseline (clearances bit-for-bit, currents within `0.003 m/s`, chop within `0.002`, ground across reach cuts within tolerance `3`, plants 100% identical `(species/model hash, matrix, color)`).
  - Verify `WeirPool.bakedFields.sources` reports `"baked"` for `coarse` and all 7 reaches.
  - Verify staleness fallback: moving a mooring or changing `ROUGH_WATER` causes only the affected reach(es) (and downstream current chain) to log a warning and fall back to `"worked out"` with identical physics/clearance.
- **Worker vs main-thread parity check:** Build every lower reach both in `reach-worker.js` and on the main-thread fallback; assert identical mesh counts, triangle counts, plant instance hashes, and bounding spheres.

### 2. Bounded-Window Scaling, Memory & Resilience Verification (Headless Chromium)
- **Scaling with river length:**
  - Boot `<script>` count: `161 → ~90` (constant as more reaches are added).
  - Boot JS time to first frame at `weir-start` (headless Chromium): **< 1.5 s** (down from 17.0 s pre-Phase 1), with **zero** lower-reach clearance rasterisation, **zero** lower-reach bank tracing, and **zero** lower-reach scenery scripts loaded.
  - **Before/after river-extension check:** Temporarily register 2 synthetic downstream reaches past `richmond-riverside` in a test run and report **growing O(R) static metadata bytes** (`map-data`, `coarse`, `tileIndex`, `manifest`) separately from **bounded active-window metrics** (`weir-start` boot JS time, frame time, draw calls, triangle count, GPU memory bytes), verifying the active-window metrics stay flat within measurement noise.
- **Eviction & GPU byte-level leak verification (cruise + teleport loop):**
  - Teleport `weir → eel-pie → richmond-lock → weir → richmond-lock → weir` and measure `renderer.info.memory` (`geometries`, `textures`), **estimated GPU buffer + texture bytes** (summing attribute/index byte lengths and texture dimensions × format bytes across active scene objects), `waterField` active slot count, and `performance.memory` / JS heap after each hop:
    - Active `fieldTiles` slots stay **<= 130 / 160** on the 7-reach S-bend and drop when returning to `weir` or `richmond-lock` (never monotonic).
    - `geometries`, `textures`, and total GPU bytes return to within **±2%** of initial `weir` baseline after returning to `weir` (proving zero GPU resource leaks on `dispose()`, including `fields-ready`/`building`/`staging` partial-state eviction, and zero corruption of shared `weir` cloth/foliage materials).
    - **Revisit bake parity (`A → B → A`):** After `weir → richmond-lock → weir → richmond-lock`, assert `WeirPool.bakedFields.sources["richmond-riverside"]` still reports `"baked"` (confirming `loadDataScript` re-executes the cached bake script rather than silently falling back to runtime solving).
    - Compiled shader programs remain **99** (zero new programs from Worker hydration).
- **Failure, race, deep-link, context-loss & `file://` verification:**
  - **Deep-link validation (clean & flow-only edit):** `?place=richmond-bridge` boots cleanly with zero WebGL texture errors and reports `"baked"` for `richmond` without downloading `radnor`..`petersham` baked files. Then modify `ROUGH_WATER` (flow-only upstream edit) and deep-link to `?place=richmond-bridge`; confirm `richmond` detects `firstStaleIndex === 0` and falls back to `"worked out"`.
  - **Failed `travelTo` rollback (Prepare, post-eviction Commit & rollback failure):**
    - Simulate required-script failure during Prepare (`travelTo("richmond-bridge")` from `weir`); confirm Retry/Cancel UI appears (without `index.html` reload hijack) and clicking Cancel leaves `weir` intact.
    - Simulate travel to `richmond-bridge` when **both** `baked-fields/richmond.js` and its predecessor `baked-fields/petersham.js` are missing; confirm Prepare resolves the fallback chain and Commit completes locally with exact runtime-solved current.
    - Inject a Commit-phase fault *after origin eviction* (e.g. `goTo()` returning `false` or hydration throwing); confirm `reachBuilder.commitTravel` rolls back cleanly and restores a playable origin window with zero leaked resources.
    - Inject a **rollback failure** (origin restoration also throws); confirm simulation stays paused with recovery UI instead of resuming into an unready state.
  - **Ground seam order parity:** Build `weir` and `radnor` (and `eel-pie` / `ham-house`) in opposite orders and again after eviction + reload; confirm sampled pixels across every cut match identically.
  - **Overlapping `travelTo` & Commit lock:** Trigger `travelTo("eel-pie")` followed immediately by `travelTo("richmond-lock")` during Prepare (supersedes cleanly), and verify a second `travelTo` during Commit is ignored/queued until Commit completes.
  - **Context loss mid-travel:** Dispatch `webglcontextlost` during Prepare and during Commit (before `goTo()` succeeds); confirm travel aborts cleanly and `describeTrip()` saves the valid `originPose`.
  - **Cruising soft barrier:** Simulate network failure on `radnor` while cruising downstream from `weir`; confirm the boat is held cleanly at the `radnor` cut with no freeze and resumes automatically when online.
  - **`file://` offline run:** Open `index.html` via `file://` and confirm boot, `weir` gameplay, and `travelTo("richmond-bridge")` succeed cleanly via main-thread fallback and dynamic `<script>` loading.

### 3. Real-Hardware Smoothness & Visual Gate
On a HiDPI integrated-GPU laptop (2× DPR, default settings):
- **Steady-state FPS:** Hold **60 fps** (`<= 16.7 ms` median) across the entire river from `weir` to `richmond-lock`.
- **Streaming-window hitch budget:** Cruise continuously from `weir` through `radnor` → `eel-pie` → `ham-house` while recording every frame across each reach's full streaming window (script load → field decode → Worker build → `pendingUploads` texture staging → first visible draw → upstream eviction): **no frame > 25 ms** (zero perceptible hitch).
- **Visual seam inspection:** Matched before/after screenshots at every reach boundary (`weir↔radnor`, `radnor↔eel-pie`, `eel-pie↔ham-house`, `ham-house↔petersham`, `petersham↔richmond`, `richmond↔richmond-riverside`) confirming zero bank seams, zero ground UV seams, zero water/wake discontinuities, and all three `richmond` animated actors (`richmond-bridge-people`, `richmond-paddlers`, `richmond-bridge-bus`) intact after unload + reload.
