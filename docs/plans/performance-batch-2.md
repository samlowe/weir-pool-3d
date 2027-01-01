# Performance Batch 2 — Batched, Indexed & Evictable Weir

**Status:** Outline. Needs a detailed design before it is implemented.

Follows [Batch 1](done/performance-batch-1.md). Covers item 2 and part of items 3, 4 and 8 of the [v0.3 performance review](../reviews/performance-review-v0.3.md), whose figures are quoted here. They were measured before Batch 1, so measure again first.

## Goal

Draw the weir in far fewer calls, and stop paying for it when the boat is far downstream, with no visible change.

## Why

- The weir's 16 fixed scenery groups make about 140 separate static draw calls, and their materials account for about 60 of the 105 compiled shader programs.
- `util.mergeParts()` drops indices, which leaves 693 unindexed geometries taking 83 MB.
- The weir is built at start-up even for a link to Richmond Bridge, 2.2 km away, and is never released. That costs over 2 s of CPU time and about 70 MB.

## Scope

1. **Index `util.mergeParts()`.** Keep indices, and leave out attributes that are not used. Do this first, as the rest builds on it.
2. **Batch the weir's static scenery** with `layeredScenery.gather()`. The review expects 70–85 draw calls in the main view instead of 209.
3. **Split `weir-terrace-people` by pub**, so that those out of view are culled, and hold a still pose past 160 m.
4. **Make the weir evictable** under `reachBuilder`, so that distant links skip building it and cruising downstream releases it.
5. **Keep moored boats instanced** in the lower reaches (`staysApart` in `cruisers.moor()`). Worthwhile only with indexed geometry, as small fleets otherwise add draw calls.

Related start-up work that could join this batch:

- Move `baked-fields/weir.js` and the lower reaches' map and boat data out of `core.js`.
- Bundle only the parts of three.js that are used.
- Skip updates for wildlife and traffic over 1.5 km away.

## Risks & Open Questions

- Much code assumes that the weir is always there: the launch, locks, actors, minimap, physics fields and the shared materials and plant models that `src/landscape.js` makes for every reach. List these before designing item 4, and consider shipping it on its own.
- The weir draws on one shared stream of random numbers. Building less of it, or in another order, must not change what is planted or painted.
- Animated materials and moving parts at the weir cannot be batched, and need to be told apart from static ones.
- Quantised normals or colours would not be exactly lossless. Leave them out, or compare them by eye.

## Verification

- `tools/world-check.html` unchanged, and screenshots of the weir identical in several conditions.
- Draw calls, triangles, shader programs and memory before and after, at the usual start and at Richmond Bridge.
- Memory level after repeated trips between the weir and Richmond, including a launch after the weir has been released.
