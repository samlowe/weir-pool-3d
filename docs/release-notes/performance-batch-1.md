# Performance Batch 1 — Release Notes

**Teddington Weir Pool** starts sooner, does less work in each frame and looks the same. This batch follows the [v0.3 performance review](../reviews/performance-review-v0.3.md).

## Faster Start-Up

- **The weir no longer waits for the next reach.** At the usual start, Radnor Gardens is out of sight, so it is now built in the background after the first frame. **To see it:** open the page and run `WeirPool.debug.reachBuilder.workerStats()` in the console a few seconds later. `built` lists `radnor`, and `fallbacks` is empty.
- **Places downstream are built off the main thread.** Opening a link such as `?place=richmond-bridge`, or choosing a place from the menu, now has the Web Worker build the scenery behind the loading screen. The page no longer downloads a second copy of the scenery scripts, and scripts download in parallel.
- **Less to work out at the start.** The water, grass and people are prepared with less repeated work, and the clouds are painted once instead of twice.

## Less Work in Each Frame

- **Reflections** leave out fine surface detail and grass blades, which were too small to show in them.
- **Grass and people out of range are skipped.** Grass blades are drawn only for patches near enough to show them, and the people and slipway at the weir are skipped as a group when out of view.
- **Clouds** are repainted over four frames instead of all in one, which spreads out a regular spike. **To see it:** watch the sky for about ten seconds in the `Afternoon` conditions; the clouds should drift without a hitch.

## Fixes

- **Trees and banks downstream are now the same however they are built.** Scenery built in the background had slightly different trees and bank textures from scenery built on the page. Some trees downstream will look different from v0.3.1 when cruising there.
- **If background building fails**, whether the Worker crashes, stalls or never starts, the page takes over and builds the scenery itself.
- **If a place cannot be reached**, the boat stays where it was, with a message and the choice to try again.

## Measured Results

Production build, 1280×720, headless Chromium with software rendering. Times are from single runs and vary from one to the next; counts are exact.

| Metric | v0.3.1 | Now |
| --- | ---: | ---: |
| Script work before the first frame, usual start | 10.3 s | **4.1 s** |
| Lower reaches built before the first frame, usual start | 1 | **0** |
| Grass patches drawn in reflections | 29 | **0** |
| Grass patches drawn in the main view | 29 | **4** |
| Scenery bundles loaded on the page as well as in the Worker | All | **None** |
