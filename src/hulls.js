/* Distances between hulls, each treated as a bar with rounded ends along its centre line. */
WeirPool.hulls = (() => {
  const { clamp } = WeirPool.util;

  /** The lifeboat's size as a rounded bar, in metres. */
  const LIFEBOAT = { halfLength: 2.45, halfWidth: 1.03 };

  const createLine = () => ({ x: 0, z: 0, sin: 0, cos: 1, reach: 0 });
  const firstLine = createLine();
  const secondLine = createLine();
  const nearest = { distance: 0, normalX: 0, normalZ: 0, x: 0, z: 0 };

  /** Set a line to the middle of a hull, which may lie some metres ahead of the craft's own middle. */
  function setLine(line, { x, z, heading }, { halfLength, halfWidth, ahead = 0 }) {
    line.sin = Math.sin(heading);
    line.cos = Math.cos(heading);
    line.x = x + line.sin * ahead;
    line.z = z + line.cos * ahead;
    line.reach = Math.max(0, halfLength - halfWidth);
  }

  /** Note a pair of points on the two lines if they are the closest yet. The normal runs from the second to the first. */
  function consider(ax, az, bx, bz) {
    const distance = Math.hypot(ax - bx, az - bz);
    if (distance >= nearest.distance) return;
    nearest.distance = distance;
    nearest.normalX = (ax - bx) / (distance || 1);
    nearest.normalZ = (az - bz) / (distance || 1);
    nearest.x = bx;
    nearest.z = bz;
  }

  /** How far along a line, from -reach to reach, its closest point to a position lies. */
  const alongLine = (line, x, z) =>
    clamp((x - line.x) * line.sin + (z - line.z) * line.cos, -line.reach, line.reach);

  /** Test whether two lines cross. */
  function areCrossing(a, b) {
    const cross = a.sin * b.cos - a.cos * b.sin;
    if (Math.abs(cross) < 1e-6) return false;
    const rx = b.x - a.x;
    const rz = b.z - a.z;
    return (
      Math.abs(rx * b.cos - rz * b.sin) <= Math.abs(cross) * a.reach &&
      Math.abs(rx * a.cos - rz * a.sin) <= Math.abs(cross) * b.reach
    );
  }

  /**
   * Find where the centre lines of two hulls come closest.
   * @param {{x: number, z: number, heading: number}} pose Where the first craft is, or might be.
   * @param {{halfLength: number, halfWidth: number, ahead: (number|undefined)}} hull Its size in metres, and how far
   *   the hull lies ahead of the craft's middle.
   * @param {{x: number, z: number, heading: number}} otherPose Where the second craft is, or might be.
   * @param {{halfLength: number, halfWidth: number, ahead: (number|undefined)}} other Its size, likewise.
   * @returns {{distance: number, normalX: number, normalZ: number, x: number, z: number}} Metres between the lines,
   *   the unit direction from the second to the first, and the point on the second. If the lines cross, the direction is out
   *   of the second hull's nearer side. The same object is reused by the next call.
   */
  function closestApproach(pose, hull, otherPose, other) {
    const [a, b] = [firstLine, secondLine];
    setLine(a, pose, hull);
    setLine(b, otherPose, other);
    nearest.distance = Infinity;
    for (let end = -1; end <= 1; end += 2) {
      const ax = a.x + a.sin * a.reach * end;
      const az = a.z + a.cos * a.reach * end;
      const alongB = alongLine(b, ax, az);
      consider(ax, az, b.x + b.sin * alongB, b.z + b.cos * alongB);
      const bx = b.x + b.sin * b.reach * end;
      const bz = b.z + b.cos * b.reach * end;
      const alongA = alongLine(a, bx, bz);
      consider(a.x + a.sin * alongA, a.z + a.cos * alongA, bx, bz);
    }
    if (!areCrossing(a, b)) return nearest;
    const side = (a.x - b.x) * b.cos - (a.z - b.z) * b.sin < 0 ? -1 : 1;
    nearest.distance = 0;
    nearest.normalX = b.cos * side;
    nearest.normalZ = -b.sin * side;
    return nearest;
  }

  /**
   * Measure the water between two hulls, given as for closestApproach.
   * @returns {number} Metres apart, negative where they overlap.
   */
  const gapBetween = (pose, hull, otherPose, other) =>
    closestApproach(pose, hull, otherPose, other).distance - hull.halfWidth - other.halfWidth;

  return { LIFEBOAT, closestApproach, gapBetween };
})();
