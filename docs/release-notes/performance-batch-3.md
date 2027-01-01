# Performance Batch 3 — Release Notes

**Teddington Weir Pool** now does more to keep up on slower devices. Where the game already runs smoothly, it looks the same as before. This batch follows the [v0.3 performance review](../reviews/performance-review-v0.3.md#3-outcome).

## Smoother on Slower Devices

The game lowers its quality a step at a time when the frame rate drops. The first step used to save very little. It now makes three more savings, none of which blurs the picture:

- **Simpler reflections.** The edges of reflections in the river are no longer smoothed, which also uses less graphics memory. Ripples hide most of the difference.
- **Simpler trees in reflections.** Reflected trees more than 250 m away use the simplest model, instead of those more than 700 m away.
- **Flatter walls.** Brick, stone and concrete lose their fine bumpiness, which cost the most close to walls. This used to happen only at the second step.

On a laptop with integrated graphics, the first step saved 0.2–0.6 ms of graphics time a frame in the barge lock, and made no measurable difference at the weir. It has not been measured on phones.

**To see it:** open the game with `#place=barge-lock&fixed` at the end of its address, which stops it from changing quality by itself. In the browser's console, run `WeirPool.debug.applyTier(1)` for the first step down and `WeirPool.debug.applyTier(0)` for full quality, and watch the stone wall and the reflections.
