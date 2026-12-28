# Phase 3 Performance Improvements — Release Notes

Phase 3 transitions **Teddington Weir Pool** from a monolithic eager-loaded scene to a bounded-window streaming architecture so adding new river reaches no longer grows GPU memory, boot scenery downloads, or boot field computation at existing locations.

## Key Changes

- **Single-Owner Reach Lifecycle, Safe Disposal & 160-Layer Rolling `fieldTiles` Pool (`src/reach-builder.js`, `src/water-field.js`, `src/water.js`, `src/util.js`, `src/main.js`):**
  - Replaced the monolithic growing `fieldTiles` array texture with a fixed **160-layer** rolling pool (`claimReach`/`releaseReach` with immediate GPU allocation and bidirectional neighbour border refresh), removing the 256-layer WebGL 2 ceiling.
  - Added `util.disposeObject` (disposing all 3 foliage LOD geometries, `InstancedMesh` buffers, `SkinnedMesh` skeletons, and non-shared materials/textures while protecting shared assets tagged with `userData.shared = true`), lazy per-reach tidal water surfaces, and eviction (`EVICT_RADIUS = fog.far + 900 m`).
  - Upgraded `travelTo` to a **Prepare → Commit → Rollback** flow with a non-supersedable Commit lock, managed Retry/Cancel UI on Prepare failure, and `originPose` preservation on `webglcontextlost`.
- **Decoupled Per-Reach Ground Painting & Bank Tracing (`src/landscape.js`, `src/reach-scenery.js`, `src/banks.js`, `src/ground.js`, `src/reaches.js`):**
  - Removed the global `painting` array and boot-time lower-reach bank tracing from `src/landscape.js`. Each reach now builds independently using reach-local `isWater`, `banks.joinAtCut`, and `ground.seamLayersFor` flattened in strict river order.
- **Per-Reach Lazy Pre-Baked Clearance & River-Flow Fields (`src/baked-fields.js`, `src/baked-fields/*.js`, `src/tiled-field.js`, `src/clearance-field.js`, `src/world.js`, `src/river-flow.js`, `src/dynamics.js`, `src/birdsong.js`, `src/wildlife.js`, `tools/bake-fields.html`):**
  - Added per-reach pre-baked clearance, as-if-last planting clearance, and 100-cumec current files with a compact `manifest.js` (`1.4 KB`) validated at boot via a ~6 ms canvas recorder scan covering both clearance and flow inputs.
  - Reaches decode on demand (~10–15 ms) and fall back transparently to runtime solving if stale or missing, with per-cut soft barriers (`world.barrierAt`) protecting unready reaches.
- **Zero-Build Lazy Per-Reach `<script>` Loading (`index.html`, `src/reach-manifest.js`, `src/reach-loader.js`, `tools/world-check.js`):**
  - Moved ~65 lower-reach scenery scripts out of `index.html` into `REACH_MANIFEST`, loaded on demand via dynamic `<script>` tags (preserving zero-build development and `file://` offline execution). Split memoized code loading (`loadScript`) from reloadable data loading (`loadDataScript`) so evicted bake payloads re-execute cleanly from browser cache on revisit.
- **Web Worker Procedural Reach Builder (`src/reach-worker.js`, `src/reach-hydrate.js`, `src/ground.js`, `src/layered-scenery.js`, `src/plant-batches.js`, `src/petersham-meadows.js`, `src/planting.js`, `src/richmond-bridge.js`, `src/richmond-boathouses.js`):**
  - Offloaded procedural lower-reach building (ground painting, banks, planting, `mergeParts`, and `layeredScenery` packing) to a classic Web Worker using `OffscreenCanvas` and zero-copy transferable `ArrayBuffer`s, with automatic main-thread fallback on `file://` and main-thread mounting for `richmond`'s animated actors.

## Measured Results (Headless Chromium 1280×720 SwiftShader)

| Metric | Before (Phase 2) | After (Phase 3) | Change |
| --- | :---: | :---: | :---: |
| `weir-afternoon` GPU geometry memory | 123.3 MB | **70.1 MB** | **-43%** |
| `weir-afternoon` GPU texture memory | 285.0 MB | **174.0 MB** | **-39%** |
| `richmond-lock` GPU geometry / texture | 127.2 / 306.3 MB | **99.8 / 231.3 MB** | **-22% / -24%** |
| `richmond-lock` deep-link boot time | 33.3 s | **25.8 s** | **-23%** |
| `fieldTiles` GPU layers | 130 (grows linearly) | **44–130 / 160 rolling pool** | **Bounded** |
| Compiled WebGL shader programs | 97 | **91–97** | **+0** |

## Verification Summary

- **`./lfc.sh && git diff --check`:** Passed cleanly with zero errors/warnings across all 36 touched/added files.
- **`tools/world-check.html` (34 sections):** `bakedFields.sources` reports `"baked"` for `coarse` and all 7 reaches; all Clearance, Routes, Autopilot, Places, Structures, Moored boats, and Plants (all 26,324 plants) match bit-for-bit; current within `0.0012 m/s` (target `<= 0.003 m/s`), chop within `0.0006` (target `<= 0.002`), and `94,399 / 94,400` ground samples identical.
- **Eviction & leak loop (`weir → richmond-lock → weir → richmond-lock → weir`):** `geometries` (`293 → 377 → 293`), `textures` (`95 → 107 → 95`), and `fieldTiles` slots (`93 → 86 → 93`) returned identically to baseline with zero leaks; revisited `richmond-riverside` reported `"baked"` on revisit.
- **Web Worker builds (`reachBuilder.workerStats()`):** Confirmed off-thread Worker completion with `fallbacks: []` and zero console exceptions for `radnor` (`built: ["radnor"]`), `petersham` (`built: ["radnor", "petersham"]`), and `richmond` (`built: ["eel-pie", "richmond"]`).
- **Resilience, scoping & `file://` checks:** Verified failed `travelTo` Prepare preserves origin state, malformed `baked.leaving` is rejected before installing tiles (`"worked out (stale)"`), area-scoped clearance fingerprints isolate a Richmond edit from `weir` and `radnor` while a Radnor edit inside `weir.join` invalidates `weir`, flow-only upstream edit (`ROUGH_WATER`) triggers `firstStaleIndex === 0` fallback on `?place=richmond-bridge`, cold `?place=richmond-bridge` builds finite Ham House `pottering()` routes with `radnor` unloaded, and `file://` boots cleanly via main-thread fallback.
- **Visual inspection:** Matched before/after screenshots across `weir-afternoon`, `seam-weir-radnor`, `seam-eel-pie`, `seam-ham-house`, `richmond-bridge-golden`, and `richmond-lock-afternoon` show zero visual regressions.
- **Remaining hardware sign-off:** Final 60 fps & `< 25 ms` streaming-window verification on a HiDPI integrated-GPU laptop is pending manual measurement on target hardware.
