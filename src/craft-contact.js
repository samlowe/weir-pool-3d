/* Contact between the lifeboat and other craft: room to spare, and soft bumps against their hulls. */

/**
 * Create the lifeboat's dealings with other craft.
 * @param {object[]} craft Other craft, as listed by createRiverTraffic: each has a position, heading, speed, overall
 *   size, isPresent, its solid hulls, and optionally bump and brush functions to call when it is touched.
 * @returns {{gapBetween: Function, isClear: Function, depthAt: Function, collide: Function}} The water between the
 *   lifeboat and a craft, whether a pose is clear of them all, how far a pose overlaps their hulls, and a physics step
 *   that keeps the lifeboat out of them.
 */
WeirPool.createCraftContact = (craft) => {
  const { clamp } = WeirPool.util;
  const { LIFEBOAT, closestApproach } = WeirPool.hulls;

  /** Share of the closing speed given back on contact: 0 stops the hulls together, 1 bounces them apart. */
  const BOUNCE = 0.15;
  /** Most that one physics step moves the lifeboat clear, in metres. */
  const MAX_PUSH = 0.05;
  const TURN_PER_IMPACT = 0.12;
  const HARDEST_TURN = 4;
  const MAX_YAW_RATE = 1.2;
  /** Share of an impact with a bank that a bump at the same speed sounds and splashes like. */
  const SOFTNESS = 0.6;
  /** Share of its speed that the lifeboat loses each second while rubbing along a hull. */
  const SCRAPE = 0.5;
  /** Oars bend aside: the most they push the lifeboat away in m/s², and the share of its speed they take each second. */
  const OARS = { push: 1.8, drag: 0.5 };

  /**
   * Find the water between the lifeboat and another craft, counting its oars.
   * @param {{x: number, z: number, heading: number}} pose Where the lifeboat is, or might be.
   * @param {{x: number, z: number, heading: number}} otherPose Where the other craft is, or might be.
   * @param {{halfLength: number, halfWidth: number}} other The craft.
   * @returns {number} Metres apart, negative where they overlap.
   */
  const gapBetween = (pose, otherPose, other) =>
    WeirPool.hulls.gapBetween(pose, LIFEBOAT, otherPose, other);

  /** Test whether a pose for the lifeboat leaves some metres of water to every craft on the river. */
  const isClear = (pose, margin) =>
    craft.every((other) => !other.isPresent || gapBetween(pose, other, other) > margin);

  /** Find the most that the lifeboat would overlap any solid hull at a pose, in metres; 0 or less if it is clear. */
  function depthAt(pose) {
    let depth = -Infinity;
    for (const other of craft)
      if (other.isPresent)
        for (const hull of other.hulls)
          depth = Math.max(depth, -WeirPool.hulls.gapBetween(pose, LIFEBOAT, other, hull));
    return depth;
  }

  /** Stop the lifeboat against another hull, turning it aside, and knock the other craft a little. */
  function bump(boat, other, { normalX, normalZ, x, z }) {
    const otherX = Math.sin(other.heading) * other.speed;
    const otherZ = Math.cos(other.heading) * other.speed;
    const closing = (otherX - boat.velocityX) * normalX + (otherZ - boat.velocityZ) * normalZ;
    if (closing <= 0) return;
    boat.velocityX += normalX * closing * (1 + BOUNCE);
    boat.velocityZ += normalZ * closing * (1 + BOUNCE);
    const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
    const reach = clamp((x - boat.x) * sin + (z - boat.z) * cos, -2, 2);
    const turn = cos * normalX - sin * normalZ;
    boat.yawRate = clamp(
      boat.yawRate + turn * reach * Math.min(HARDEST_TURN, closing) * TURN_PER_IMPACT,
      -MAX_YAW_RATE,
      MAX_YAW_RATE,
    );
    boat.impact = Math.max(boat.impact, closing * SOFTNESS);
    other.bump?.({ closing, pushX: -normalX, pushZ: -normalZ });
  }

  /** Slow the lifeboat and ease it off as it brushes through oars. */
  function brushOars(boat, other, { normalX, normalZ }, depth, dt) {
    const drag = 1 - OARS.drag * depth * dt;
    boat.velocityX = boat.velocityX * drag + normalX * OARS.push * depth * dt;
    boat.velocityZ = boat.velocityZ * drag + normalZ * OARS.push * depth * dt;
    other.brush?.(depth);
  }

  /**
   * Keep the lifeboat out of other craft for one physics step, after it has moved.
   * @param {object} boat The lifeboat's state, from dynamics.
   * @param {number} dt Length of the step in seconds.
   */
  function collide(boat, dt) {
    for (const other of craft) {
      if (!other.isPresent) continue;
      const reach = other.halfLength + LIFEBOAT.halfLength;
      if (Math.hypot(other.x - boat.x, other.z - boat.z) > reach) continue;
      for (const hull of other.hulls) {
        const nearest = closestApproach(boat, LIFEBOAT, other, hull);
        const beam = LIFEBOAT.halfWidth + hull.halfWidth;
        const overlap = beam - nearest.distance;
        const oarReach = hull.oarReach ?? 0;
        if (overlap > 0) {
          const push = Math.min(overlap, MAX_PUSH);
          boat.x += nearest.normalX * push;
          boat.z += nearest.normalZ * push;
          const scrape = 1 - SCRAPE * dt;
          boat.velocityX *= scrape;
          boat.velocityZ *= scrape;
          bump(boat, other, nearest);
        } else if (overlap > -oarReach) brushOars(boat, other, nearest, 1 + overlap / oarReach, dt);
      }
    }
  }

  return { gapBetween, isClear, depthAt, collide };
};
