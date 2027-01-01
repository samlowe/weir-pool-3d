# Streaming Architecture, Dependencies & Adding New Reaches

Standing technical reference for how **Teddington Weir Pool** streams river reaches, manages script and Worker dependencies, validates pre-baked fields, and scales to new river areas without growing steady-state GPU memory or boot scenery cost.

---

## 1. Architecture Overview

The river is divided into **reaches** (`weir` plus downstream reaches `radnor`, `eel-pie`, `ham-house`, `petersham`, `richmond`, `richmond-riverside`, …) on a shared 160 m tile grid ([`src/tiles.js`](../src/tiles.js)).

### Core Invariant (Bounded Active Window)
- **Active-window GPU memory, WebGL 2 array layers (`fieldTiles`), draw calls, boot scenery scripts, and boot field computation stay bounded** as new reaches are added downstream.
- **Explicitly O(R) static metadata** stays loaded at boot so the minimap, "Go to…" menu, trackside cameras, and deep-link validation work across the whole river:
  - Reach definitions & cut/course metadata ([`src/reaches.js`](../src/reaches.js))
  - Lightweight map outlines (`src/map-data/<id>.js`) and obstacle/mooring descriptors
  - 10 m whole-river coarse clearance grid ([`src/baked-fields/coarse.js`](../src/baked-fields/coarse.js))
  - Compact bake manifest ([`src/baked-fields/manifest.js`](../src/baked-fields/manifest.js), ~1.4 KB)

### Single Lifecycle Owner
[`src/reach-builder.js`](../src/reach-builder.js) is the **single lifecycle owner** for all lower reaches (`radnor` …). All state transitions, `fieldTiles` rolling-pool reservations, tidal water surface creation/removal, CPU field loading/release, Worker dispatch/cancellation, and GPU disposal flow through `reachBuilder`:

| State | Meaning | Safe to Simulate? | Safe to Render? |
| --- | --- | :---: | :---: |
| `unloaded` | Metadata only; zero scenery, zero field tiles, zero GPU resources | No | No |
| `loading` | Dynamic `<script>` tags (`mainThreadActors`, `bakedField`, and `deps`/`scripts` only if the main thread is to build the reach) in flight | No | No |
| `ready-to-build` | Those scripts and optional bake payloads loaded; ready for field & scenery setup | No | No |
| `fields-ready` | Clearance + current loaded, `fieldTiles` pool slots claimed, tidal water mesh added, `world.setReachSimulated(id, true)` set, traffic notified | **Yes** | No |
| `building` | Procedural scenery building off-thread in [`src/reach-worker.js`](../src/reach-worker.js) (or main-thread generator fallback) | **Yes** | No |
| `staging` | Hydrated `THREE.Group` uploading GPU textures (1/frame) and compiling shaders (<= 2 materials/frame) via `pendingUploads` | **Yes** | No |
| `resident` | Added atomically to `scene` + `hazyScenery`, reach-local animated actors mounted | **Yes** | **Yes** |
| `failed` | Required scenery script load failed after retries; auto-retries on `window` `"online"` or explicit `travelTo` | No | No |

### Distance Radii & Hysteresis ([`src/main.js`](../src/main.js))
Measured from the boat to each reach's `bounds` box, scaling with `scene.fog.far` (~1,050 m afternoon, ~650 m overcast):
- **`REVEAL_RADIUS`** (`fog.far + 250 m`): target visual residency (paced `staging` only; cruising never runs an unbudgeted synchronous flush).
- **`SIMULATE_RADIUS`** (`fog.far + 400 m`): protected simulation window (`>= fields-ready`).
- **`PRELOAD_RADIUS`** (`fog.far + 550 m`): start async `loading` → `fields-ready` → `building` → `staging`.
- **`EVICT_RADIUS`** (`fog.far + 1000 m`): evict lower reaches (450 m hysteresis prevents thrashing) and reclaim `weir`'s 29 GPU `fieldTiles` slots when far downstream.

**Usual start and Launch:** Only reaches within `BOOT_REVEAL_RADIUS` (820 m) must be built, and only those within `BOOT_SIMULATE_RADIUS` (860 m) simulated, before the boat is shown. `radnor`, about 926 m off, is out of sight there behind the locks and the wooded bend, so the Worker builds it after the first frame. Deep links, `#fixed`, `?skip=` and other fast travel use the full radii above.

**Special rules:**
- **`weir` reach:** Scene geometry and CPU clearance/current tiles stay permanently resident; only its 29 GPU `fieldTiles` layers are reclaimed beyond `EVICT_RADIUS` and re-uploaded from CPU tiles on return.
- **Bidirectional cut barriers ([`src/world.js`](../src/world.js), [`src/dynamics.js`](../src/dynamics.js)):** `world.barrierAt(x, z)` holds the boat 8 m short of any cut leading into a reach whose `simulatedReaches` flag is false — in **both** downstream and reverse-upstream directions.
- **Fast travel (`travelTo`, [`src/main.js`](../src/main.js)):** Uses **Prepare → Commit → Rollback**. Prepare loads required code and resolves optional bakes (including predecessor bakes for fallback) without touching the origin window. Commit is locked (`isCommitting = true`, `#place` disabled), has the Worker build the scenery (`finishNearAsync`), and rolls back to `originPose` on failure or `goTo() === false`. Nothing is drawn while `isTravelPaused` is set, as the loading screen covers the canvas and reaches may be half evicted.

### Worker Builds & Falling Back to the Main Thread ([`src/reach-builder.js`](../src/reach-builder.js))
- **One copy of the scenery scripts:** While the Worker is expected to build a reach, the main thread loads only its `mainThreadActors` and `bakedField`. Its `deps` and `scripts` are loaded on the main thread only if the Worker turns out not to be able to build it.
- **Parallel downloads, ordered execution:** [`src/reach-loader.js`](../src/reach-loader.js) asks for all the scripts of a reach at once with `<link rel="preload">`, then runs them strictly in order. [`src/reach-worker.js`](../src/reach-worker.js) passes all those it lacks to a single `importScripts(...)`.
- **`finishNear` and `finishNearAsync`:** `finishNear` builds on the main thread, and throws if the scenery scripts are not loaded. `finishNearAsync` brings fields into place on the main thread, awaits the Worker's builds, and builds what is left on the main thread.
- **Timeouts:** The Worker has 8 s to start, counted from the end of the page's own start-up, and 15 s for each build, counted only for the build at the front of its queue. Only seconds in which the page could have heard from it count, so a long first frame cannot use them up. If either runs out, or the Worker crashes, it is stopped for good and every reach it had yet to build falls back to the main thread.

---

## 2. Code Map: Files Involved in Streaming

| Area | Files | Responsibility |
| --- | --- | --- |
| **Lifecycle & Frame Loop** | [`src/reach-builder.js`](../src/reach-builder.js), [`src/main.js`](../src/main.js) | Reach state machine, `prepareAssetsNear`, `finishNear`, `finishNearAsync`, `evict`, `work`, `pendingUploads`, `travelTo` Prepare/Commit/Rollback |
| **Lazy Script & Data Loading** | [`src/reach-manifest.js`](../src/reach-manifest.js), [`src/reach-loader.js`](../src/reach-loader.js), [`index.html`](../index.html) | `SHARED_SCENERY_SCRIPTS`, per-reach `deps`/`scripts`/`mainThreadActors`/`bakedField`, memoized `loadScript` vs reloadable `loadDataScript` |
| **Rolling Water-Field Pool & Surfaces** | [`src/water-field.js`](../src/water-field.js), [`src/water.js`](../src/water.js) | Fixed 160-layer HalfFloat `DataArrayTexture` pool (`claimReach`/`releaseReach`), `tileIndex`, bidirectional border refresh, lazy `addReachSurface`/`removeReachSurface` |
| **Safe GPU Disposal** | [`src/util.js`](../src/util.js), [`src/plant-batches.js`](../src/plant-batches.js), [`src/layered-scenery.js`](../src/layered-scenery.js), [`src/planting.js`](../src/planting.js), [`src/banks.js`](../src/banks.js), [`src/jointed-figures.js`](../src/jointed-figures.js) | `util.disposeObject` (all 3 LOD geometries, `InstancedMesh.dispose()`, `SkinnedMesh.skeleton.dispose()`, non-shared materials/textures); `userData.shared = true` protection |
| **Shared Richmond Helpers** | [`src/reaches.js`](../src/reaches.js), [`src/richmond-moorings.js`](../src/richmond-moorings.js) | `RICHMOND_BRIDGE` road profile, pavement and placement, and `CLUB_DECK`, which both the scenery in the Worker and the animated actors on the main thread stand on |
| **Decoupled Ground & Banks** | [`src/reaches.js`](../src/reaches.js), [`src/banks.js`](../src/banks.js), [`src/ground.js`](../src/ground.js), [`src/reach-scenery.js`](../src/reach-scenery.js), [`src/landscape.js`](../src/landscape.js) | Reach `seed` & `cutWalled`, `banks.joinAtCut`, `ground.seamLayersFor` + `flattenLayers` in strict river order, reach-local `isWater` (including `map.stub`) |
| **Pre-Baked Clearance & Flow** | [`src/baked-fields.js`](../src/baked-fields.js), `src/baked-fields/*.js`, [`src/tiled-field.js`](../src/tiled-field.js), [`src/clearance-field.js`](../src/clearance-field.js), [`src/world.js`](../src/world.js), [`src/river-flow.js`](../src/river-flow.js), [`tools/bake-fields.html`](../tools/bake-fields.html), [`tools/bake-fields.js`](../tools/bake-fields.js) | Exact signed-square clearance + 1/1024 m/s current codec, ~6 ms boot recorder scan against `BAKED_MANIFEST`, per-reach lazy `ensureReach`/`releaseReach`, single-reach fallback via compact `leaving` profiles |
| **Web Worker Reach Builder** | [`src/reach-worker.js`](../src/reach-worker.js), [`src/reach-hydrate.js`](../src/reach-hydrate.js), [`src/richmond-bridge.js`](../src/richmond-bridge.js), [`src/richmond-boathouses.js`](../src/richmond-boathouses.js), [`src/richmond-bridge-people.js`](../src/richmond-bridge-people.js) | `OffscreenCanvas` off-thread reach building, zero-copy transferable `ArrayBuffer`s, main-thread hydration + animated actor mounting, automatic `file://` main-thread fallback |
| **Reach-Aware Gameplay Systems** | [`src/river-traffic.js`](../src/river-traffic.js), [`src/wildlife.js`](../src/wildlife.js), [`src/birdsong.js`](../src/birdsong.js), [`src/dynamics.js`](../src/dynamics.js), [`tools/world-check.js`](../tools/world-check.js) | Deferred `ham-house` traffic + sticky route refreshes, deferred flock settling, lazy wood perches, bidirectional cut barriers, full-river baseline check |

---

## 3. Dependency Management Rules

### Rule 1: Boot Core (`index.html`) vs Lazy Scripts (`src/reach-manifest.js`)
- **Must stay in [`index.html`](../index.html):**
  - Every reach's outline file (`src/map-data/<id>.js`) and any data file read by `drawObstacles` or moorings at boot (e.g. `src/map-data/richmond-town.js`, because `src/richmond-moorings.js` reads `RICHMOND_TOWN.floating` at parse time).
  - All obstacle/mooring scripts (`src/*-moorings.js`, `src/richmond-crossings.js`, `src/peggy-jean.js`, `src/richmond-back-channel.js`) so [`src/world.js`](../src/world.js) and [`src/baked-fields.js`](../src/baked-fields.js) have 100% of obstacle inputs for the boot recorder scan.
  - All `weir`-reach scenery scripts and core libraries (`src/building-kit.js`, `src/pontoons.js`, `src/lock-gates.js`, etc.).
- **Must be lazy-loaded via [`src/reach-manifest.js`](../src/reach-manifest.js):**
  - Lower-reach landmark, bank, and design scripts (`src/<reach>-*.js`, `src/<reach>.js`) and scenery-only data (e.g. `src/map-data/richmond-hill.js`).
  - **Cross-reach dependencies:** Any script from Reach A that Reach B reads at parse time or build time **must** be listed in `REACH_MANIFEST[B].deps` (in exact dependency order!) or moved to `SHARED_SCENERY_SCRIPTS`. Never assume upstream reaches loaded first — deep links (`?place=...`) can load any reach cold.
  - **Code vs Data loading ([`src/reach-loader.js`](../src/reach-loader.js)):** Use `loadScript` / `loadScripts` for JS code (memoized once) and `loadDataScript` for reloadable data payloads (`src/baked-fields/<id>.js`), which re-execute from browser cache on revisit after eviction.

### Rule 2: Web Worker Compatibility ([`src/reach-worker.js`](../src/reach-worker.js))
- **No direct DOM calls in reach builders:** Always use `WeirPool.util.createCanvas(w, h)` and `WeirPool.util.releaseCanvas(canvas)` instead of `document.createElement("canvas")`.
- **Mirror shared core libraries:** If a new lower reach calls a helper defined in a core `index.html` script (like `pontoons.js` or `lock-gates.js`), add that script to `WORKER_SCENERY_SCRIPTS` in [`src/reach-worker.js`](../src/reach-worker.js).
- **Animated actors stay on the main thread:** `SkinnedMesh` rigs and `onBeforeRender` animated meshes cannot be serialized across `postMessage`. Guard them with `if (globalThis.IS_REACH_WORKER)` inside the landmark builder, list their scripts in `REACH_MANIFEST[id].mainThreadActors`, mount them in [`src/reach-hydrate.js`](../src/reach-hydrate.js), and add a `dispose()` cleanup hook in `removeReach(id)` ([`src/main.js`](../src/main.js)) if they register a frame-loop `update()` callback. They must not read anything from the landmark's own `deps` or `scripts`, which the main thread does not load: put what both need in a script that `index.html` and `WORKER_CORE_SCRIPTS` share.
- **Same clearance as the page:** Planting goes by `world.clearance`. The Worker's copy must give exactly what the page's does, or a reach is planted differently depending on where it was built. Places without a tile are read by `clearanceField.readUntiled` on both sides, from the plain data in `world.untiledWater`.
- **Same bank pictures as the page:** The bank textures are painted from the page's own random stream, so they are copied to the Worker at `init` (`banks.copyPictures`) instead of being painted again there.
- **Material settings:** A setting given to a mesh that stays apart reaches the page only if `serializeReachGroup` in [`src/reach-worker.js`](../src/reach-worker.js) lists it.
- **Static `staysApart` meshes:** Supported automatically by the Worker serializer/hydrator (preserves `InstancedMesh` matrices/colors, `polygonOffset`, and `CanvasTexture` pixels with `flipY = true`).

### Rule 3: Shared-Asset Disposal Safety ([`src/util.js`](../src/util.js))
- Any material or texture shared across reaches or with `weir` **must** set `userData.shared = true` so `util.disposeObject()` never disposes it when a reach unloads.
- When cloning a shared material to create a per-reach material (e.g. `foliage.clone()` in [`src/plant-batches.js`](../src/plant-batches.js)), explicitly `delete clone.userData.shared;` so the per-reach clone *is* disposed on eviction.

### Rule 4: Pre-Baked Fields Hygiene ([`src/baked-fields.js`](../src/baked-fields.js))
- Any change to river outlines, islands, piers, moored boats, `drawObstacles`, `weir` discharge, or flow-solver constants invalidates the affected reach(es) and downstream current chain via `BAKED_MANIFEST`.
- The game will always stay correct by falling back to runtime computation, but **always re-bake `src/baked-fields/` before merging to `main`** (via [`tools/bake-fields.html`](../tools/bake-fields.html)) so visitors get instant baked loads.
- If you change the *algorithm* in `clearance-field.js`, `reach-flow.js`, `tiled-field.js`, or `baked-fields.js`, bump `FORMAT` in [`src/baked-fields.js`](../src/baked-fields.js) and re-bake.

---

## 4. Checklist: Adding a New Reach Downstream

Follow these steps in order when extending the river with a new reach `<id>`:

1. **Generate map data (budget: `<= 40` water tiles per reach so `current ± 1 <= 120 < 160` rolling-pool slots):**
   - Run `tools/build_reach_data.py` to emit `src/map-data/<id>.js`.
   - Ensure the upstream cut matches the previous reach's downstream cut cleanly and no island crosses a cut.
2. **Register reach metadata in [`src/reaches.js`](../src/reaches.js):**
   - Call `WeirPool.defineReach({ id, seed, cutWalled: { upstream: [left, right], downstream: [left, right] }, limit, course, onward, narrows, drawObstacles, listQuays, listLifeboatStops })`.
   - Keep `seed` identical to `reachDesigns[id].seed` (used by `ground.seamLayersFor` for seamless `grassPatches` across cuts).
3. **Add boot-required obstacle & outline scripts to [`index.html`](../index.html) and [`tools/bake-fields.js`](../tools/bake-fields.js) and [`src/reach-worker.js`](../src/reach-worker.js):**
   - Add `src/map-data/<id>.js` and any `src/<id>-moorings.js` obstacle script to `index.html`, `CORE_SCRIPTS` in [`tools/bake-fields.js`](../tools/bake-fields.js), and `WORKER_CORE_SCRIPTS` in [`src/reach-worker.js`](../src/reach-worker.js).
   - Do **not** add `<id>`'s scenery/landmark scripts to `index.html`.
4. **Author reach design & scenery (`src/<id>.js` + `src/<id>-*.js`):**
   - Register `WeirPool.reachDesigns[id]` (with generator `*buildLandmarks()` yielding per landmark/section for smooth main-thread fallback).
   - Use `WeirPool.util.createCanvas` / `releaseCanvas` for any 2D canvas work.
   - If the reach has animated actors (`SkinnedMesh` / `onBeforeRender`), guard them with `globalThis.IS_REACH_WORKER`, wire main-thread mounting in [`src/reach-hydrate.js`](../src/reach-hydrate.js), and wire disposal in `removeReach(id)` in [`src/main.js`](../src/main.js).
5. **Register lazy scripts in [`src/reach-manifest.js`](../src/reach-manifest.js):**
   - Add `REACH_MANIFEST[id]` with `bakedField: "src/baked-fields/<id>.js"`, explicit `deps` (any scripts from other reaches used at parse/build time), `scripts`, and `mainThreadActors`.
6. **Wire navigation & ambient systems (as needed):**
   - Named destinations in [`src/places.js`](../src/places.js) and trackside camera spots in [`src/cameras.js`](../src/cameras.js).
   - Any new reach-local traffic in [`src/river-traffic.js`](../src/river-traffic.js) gated by `onReachReady(id)` / `onReachReleased(id)`.
   - Any new wildlife flocks in [`src/wildlife.js`](../src/wildlife.js) (automatically tagged by `reaches.at(x, z)` and settled lazily when `world.isReachReady(id)` becomes true).
   - Update `.oxfmtrc.json` only if adding a new generated directory (`src/baked-fields/` and `src/map-data/` are already ignored).
7. **Bake fields:**
   - Open [`tools/bake-fields.html`](../tools/bake-fields.html) (over HTTP), click **Bake all files**, and place the generated files into `src/baked-fields/` (always updating `manifest.js`, `coarse.js`, the previous last reach's `<prev>.js`, and the new `<id>.js`).
8. **Verify before merging:**
   - `./lfc.sh && git diff --check` passes with zero errors/warnings.
   - [`tools/world-check.html`](../tools/world-check.html) reports `"baked"` for `coarse` and every reach, with zero unintended regressions on upstream reaches.
   - **Cold deep-link test:** Open `index.html?place=<new-place>` directly (verifying all `deps` are declared and no upstream reach is needed).
   - **Confirmed Worker build:** Verify `WeirPool.debug.reachBuilder.workerStats()` reports `<id>` in `built` with `fallbacks: []`.
   - **Eviction & revisit leak check:** Teleport `weir → <new-place> → weir → <new-place> → weir` and confirm `renderer.info.memory` (`geometries`, `textures`), `water.activeSlotCount()`, and `bakedFields.sources[id]` (`"baked"`) stay flat with zero leaks.
   - **`file://` offline check:** Open `index.html` directly from disk and travel to `<new-place>`.

---

## 5. Production Bundling (`dist/`)

Local development and `file://` execution remain zero-build. For GitHub Pages (`weirpool.stream`), [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) runs `npm run build` ([`tools/build-dist.mjs`](../tools/build-dist.mjs)) to emit minified, content-hashed bundles into `dist/`.

Deploys are manual: pushing to `main` does not publish the site. Start one from the repository's Actions tab, or with `gh workflow run deploy-pages.yml`.

- **Automatic discovery:** `tools/build-dist.mjs` parses `index.html`, `src/reach-manifest.js`, and `src/reach-worker.js` directly — no separate bundle configuration needs updating when adding a new reach.
- **Smoke-test after reach changes:** Run `npm run build` to confirm all new scripts exist on disk, concatenate without top-level collisions, and pass DAG/parity checks.
