# Performance Batch 3 — Cheaper Shaders, Shadows, Reflections & Textures

**Status:** Outline. Needs a detailed design before it is implemented.

Follows [Batch 1](done/performance-batch-1.md), and does not depend on Batch 2, which was [cancelled](../reviews/performance-review-v0.3.md#batch-2-results-cancelled). Covers items 5 to 7 and the rest of items 1 and 4 of the [v0.3 performance review](../reviews/performance-review-v0.3.md), whose figures are quoted here. They were measured before Batch 1, so measure again first.

## Goal

Cut the work for each pixel and the memory for textures on integrated and mobile graphics. Unlike Batches 1 and 2, these changes can alter the picture, so each needs comparing side by side and is kept only if the difference cannot be seen in play.

## Scope

Each item stands alone and can be accepted or dropped separately.

1. **Noise from textures.** Replace the 40–56 hashes that `surfaceEffects` works out for each pixel, and up to 24 in `grassDetail`, with lookups in small ready-made noise textures.
2. **Simpler trees in shadows.** Use LOD 1 in the `plantBatches` shadow pass. The review expects about 75% fewer foliage triangles there.
3. **Cheaper reflections.** Try `samples` of 2 and 0 instead of 4, and bring `LOD_THRESHOLDS.reflection2` in from 700 m to 200–300 m. Judge both on calm water.
4. **Right-sized textures.** Shrink oversized `CanvasTexture`s to what shows on screen: the lock island ground, wharf lettering, Ferry Road signs, crew sheets and window atlases. The review expects to save 70–80 MB. Also try `anisotropy` of 4 on upright surfaces.
5. **Better quality tiers.** In the middle tiers, lower the wake's resolution and alternate shadow and reflection updates before lowering the viewport's `scale`. Leave Tier 0 as it is.

## Already Ruled Out

- **Shrinking `POOL_LAYERS`:** the bend at Eel Pie needs 130 layers, so 112 would run out.
- **Shrinking `TUFT_CELL`:** it triples the draw calls close by, and Batch 1 already skips grass that is out of range.

## Risks & Open Questions

- Gains depend on the graphics hardware, and software rendering cannot measure them. This batch needs a real laptop with integrated graphics, and ideally a phone.
- Simpler shadow trees could make shadows jump as trees change detail.
- Lower reflection samples may shimmer on calm water at dawn or dusk.

## Verification

- Before and after pictures, still and moving, of the weir, a tree-lined reach and Richmond Bridge, in calm, bright and low-sun conditions.
- Frame times on real hardware at a fixed quality tier.
- `tools/world-check.html` unchanged, as none of this should move anything.
