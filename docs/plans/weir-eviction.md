# Releasing the Weir When Far Downstream

**Status:** Outline. Needs a detailed design before it is implemented.

Split from Performance Batch 2, which was [cancelled](../reviews/performance-review-v0.3.md#batch-2-results-cancelled). This does not depend on it. Covers part of item 2 of the [v0.3 performance review](../reviews/performance-review-v0.3.md).

## Goal

Skip building the weir for links to distant places, and free its memory once the boat is far downstream.

## Why

- Building the weir's scenery takes about 1.5 s of processor time on the development machine, even for a link to Richmond Bridge, 2.2 km away.
- Its geometry and textures then stay on the graphics card for good.
- This does **not** speed up frames, as the haze already hides the weir. Its value is on phones, which have little memory, and for shared links.

## What Relies on the Weir

- **Shared assets.** `createLandscape()` makes the bank textures, foliage and plant models that every lower reach uses, from one stream of random numbers (`seededRandom(5)`) that also places the weir's trees. They must come out the same without the weir, by drawing the same numbers without building, or by making the assets ahead of time.
- **The river past the last reach.** `past-last-reach` is built with the weir's landscape but seen from Richmond, so it must be separate.
- **Ground shading.** The landscape uses the feet of walls gathered while the other groups are shaded, so it must be built after them.
- **People and machines.** The footbridge people need the footbridge, the customers need the pubs' tables, and the slipway, tractor and launch are updated every frame.
- **Physics, minimap and route.** These must work everywhere, and should stay. Only scenery should go.
- **Culling lists.** `flagged` and `cullableGroups` in `main.js` are made once. The weir would also have to join and leave `hazyScenery`, as lower reaches do.

## Questions for the Design

- Is the weir rebuilt in the Worker, or on the page in steps as the boat returns? Its scripts are not written for the Worker.
- How do travel and the launch wait for the weir, and what happens if rebuilding it fails?
- Could distant links build the weir later, in the background, without ever releasing it? That would give the faster start for much less risk, but save no memory.

## Verification

- `tools/world-check.html` unchanged, and lower reaches identical whether or not the weir was built first.
- Memory level after repeated trips, including a launch after the weir has been released.
- Start-up time and memory for a link to Richmond Bridge, before and after.
