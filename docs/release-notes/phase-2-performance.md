# Release Notes — Phase 2 Performance Improvements

Phase 2 focuses on bringing integrated-GPU laptop frame rates toward 60 fps and smoothing out the remaining background reach-streaming hitches, while preserving the river's look, reflections, and physics.

## What Changed

### Three-Tier Foliage LOD
Trees, shrubs, and reeds now automatically step through three levels of detail (`LOD 0` full cards → `LOD 1` mid-range crowns → `LOD 2` crossed impostors) on a tighter 150 m spatial grid with hysteresis to prevent popping. LOD distances scale with camera FOV so telephoto views such as the 3.5° weir gantry camera keep distant framed trees crisp. All three tiers share the existing foliage atlas and instanced `plantBatches` shader, adding zero extra draw calls or WebGL shader programs.

### Simplified Planar Water Reflections
Water reflections now render nearby trees (`< 200 m`) at `LOD 1` and distant trees (`>= 200 m`) at `LOD 2`, cap reflection resolution at `512 px` (36% fewer pixels, indistinguishable beneath wave ripple distortion and vertical smear), and tighten the reflection fog cull horizon to `75%` of `fog.far`. Under GPU load (Tier 1+), reflections refresh at 30 Hz with full 3D orientation (yaw, pitch, and roll) and FOV checks so hull-mounted camera roll and fast turns stay responsive.

### Tiered Adaptive Quality
Adaptive quality now steps through six discrete tiers rather than blurring the main viewport at the first sign of load. Tiers 1–2 engage above `18.5 ms` frame times by stepping down reflection cadence/resolution, shadow resolution (`2048 → 1024`) and cadence, and foliage LOD distances while keeping full native viewport sharpness. Viewport resolution scaling (Tiers 3–5) only engages above `24 ms` and continues respecting the `>= 1.0×` effective DPR floor on 2× HiDPI displays.

### Resolution-Bucketed Scenery Textures
Static reach scenery now packs `<= 256 px` textures (ordinary building facades, roofs, brick/render/slate surfaces, bank mud) into a `256×256` `DataArrayTexture` alongside the `512×512` bucket inside the same shader (using `textureGrad` in uniform control flow and skipping texture sampling for untextured surfaces). This avoids 4× upscaling in VRAM and speeds up mipmap generation with zero extra draw calls.

### Finer Streaming Yields & Paced GPU Uploads
Background reach building now yields inside `createPlainSquares` (also sped up with a precomputed sRGB→linear LUT), `layeredScenery` vertex deduplication and attribute packing, and `radnor` / `richmond-riverside` landmark builders. Finished background reaches stage texture uploads (`initTexture`) and deduplicated shader compiles across frames before appearing atomically in the scene.

## Measured Results (Headless Chromium 1280×720)

| Metric | Before Phase 2 (Post-Phase 1) | After Phase 2 | Change |
| --- | ---: | ---: | :---: |
| `weir-afternoon` triangles (reflection + screen) | 861k + 1.24M (**2.10M**) | 365k + 756k (**1.12M**) | **-47%** |
| `weir-afternoon` reflection triangles | 860,839 | 365,437 | **-58%** |
| `eel-pie-afternoon` triangles (same-view) | 335k + 1.01M (**1.34M**) | 161k + 569k (**731k**) | **-46%** |
| `richmond-bridge-golden` triangles (same-view) | 256k + 897k (**1.15M**) | 137k + 443k (**580k**) | **-50%** |
| `richmond-lock-afternoon` triangles (chase) | 257k + 366k (**624k**) | 164k + 217k (**381k**) | **-39%** |
| Reflection render target size | `640×289` | `512×231` | **-36% pixels** |
| Moving chase-camera reflections (Tier 1, 30 frames) | 30 / 30 (100%) | 15 / 30 (50%) | **-50% passes** |
| Adaptive quality controller (fill-rate vs 30 fps cap) | — | Fill-rate → Tier 3; 30 fps cap → restores Tier 0 | **Verified** |
| Compiled WebGL shader programs | 99 | 99 | **+0** |
| Plant parity across all 7 reaches | 26,324 plants (`35ddad81:3816d6e2`) | 26,324 plants (`35ddad81:3816d6e2`) | **100% match** |

*Note:* Headless SwiftShader verifies triangle/draw-call/shader/parity/controller behavior; real-hardware HiDPI laptop frame rates and full streaming-window frame times should be verified locally on target laptop hardware.

## How to Verify
- Open `index.html` on a HiDPI integrated-GPU laptop and cruise from Teddington Weir through Radnor, Eel Pie, and Ham House to verify smooth frame pacing and invisible LOD transitions.
- Switch to the **Weir** (`weir` gantry) 3.5° camera to confirm distant framed trees and their reflections stay crisp.
- Switch to the **Helm / Hull** camera in chop to verify reflections stay aligned under boat roll, and open `tools/world-check.html` to inspect deterministic world checks.
