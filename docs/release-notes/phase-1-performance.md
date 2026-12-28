# Release Notes: Phase 1 Performance Improvements

## Faster Startup and Stutter-Free Sailing

We eliminated a major bottleneck where ground tiles and small procedural textures were read back from the GPU to the CPU (`getImageData`) hundreds of times during startup and while sailing downstream. Ground tiles are now sliced directly from a CPU-backed sheet into WebGL texture arrays with zero intermediate tile canvases, cutting `createLandscape` by ~9× and reducing total `getImageData` overhead by >97% (from >11 seconds down to ~0.3 seconds across all seven reaches).

Additionally, the game no longer builds distant reaches kilometres downstream while you are still at Teddington Weir. Upcoming reaches are now pre-built incrementally only as you approach within the preload horizon, and automatic quality adaptation is active from the start instead of waiting for the entire river to finish building.

## Higher Frame Rates on High-DPI Laptops

To make the game noticeably smoother on high-DPI laptops with integrated GPUs (such as Retina MacBooks and 4K/QHD ultrabooks) without sacrificing visual fidelity:

- **Smarter HiDPI anti-aliasing:** Hardware 4× MSAA is disabled on 2×+ HiDPI displays (`devicePixelRatio >= 2`), paired with a `>= 1.0` effective pixel-ratio floor in adaptive quality so resolution never drops below 1× without MSAA.
- **Full frustum and reach-level culling:** Scenery behind and outside the camera's view is now properly culled in both the main and planar reflection passes (cutting visible meshes by 36–65% and draw calls by 41–66% across the river) while preserving nearby shadows and tall-object reflections.
- **Restored Early-Z depth rejection:** Merged static scenery splits single-sided and double-sided meshes instead of using shader `discard` (while preserving double-sided shadow casting for open surfaces), and opaque water surfaces now render after opaque scenery so occluded water pixels are skipped by the GPU.
- **Baked sky clouds & wake pacing:** Procedural clouds are baked into a low-resolution texture refreshed at 4 Hz (keeping the analytic sun disc and horizon gradient razor-sharp at every zoom level), and wake simulation catch-up is capped at 2 steps per frame (preserving full real-time speed down to 30 fps while preventing severe low-FPS spirals).

## How to Verify

- Open `index.html` on a high-DPI laptop and sail from Teddington Weir through Swan Island, Eel Pie Island, Ham House, and Richmond Bridge; startup should be noticeably faster with no multi-second stutters.
- Switch sky conditions (`Afternoon`, `Overcast`, `Golden hour`) and camera views to confirm clouds, sun disc, water reflections, and shadows look identical to before.
- Run `tools/world-check.html` or `./lfc.sh` to verify simulation determinism and code checks.
