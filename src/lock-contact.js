/*
 * The lifeboat inside the launch and barge locks: the room between their walls, and soft bumps against them.
 *
 * The clearance field stops at the locks' open gates and is too coarse for their walls, so near and inside the locks the
 * hull is measured exactly against each stretch of wall. The field gives way to that gradually on the way in, and again
 * around the timber posts outside the barge lock, where the hull only just fits between them and the island's wall.
 */
WeirPool.lockContact = (() => {
  const { world, util, hulls } = WeirPool;
  const { clamp, pointInPolygon, closestOnPolyline, wrapAngle } = util;

  /** The lifeboat's outline against a wall, in metres, from the bow to the back of the outboard. */
  const HULL = { halfLength: 2.6, halfWidth: 1.03 };
  /** The half beam of a moored cruiser, as a share of its length. */
  const CRUISER_HALF_BEAM = 0.17;
  /**
   * Metres from the open gates within which the clearance field no longer counts, how far beyond that it takes to count in
   * full, and the room added to it to make it give way.
   */
  const ENTRANCE = { near: 5, fade: 12, relief: 4 };
  /** The same distances from the posts outside the barge lock, short enough for the field to keep the hull off the walkway nearby. */
  const POSTS_APPROACH = { near: 3, fade: 4 };
  const SHORE_REACH = 20;
  /** Metres that the banks give where they start to be measured exactly, so that they do not suddenly push the hull off. */
  const FIRST_GIVE = 0.7;
  /** How close to the line of the gates counts as being in them, so that no gap is left between river and lock. */
  const THRESHOLD = 0.3;
  /** Share of the closing speed given back on contact: 0 stops the hull dead, 1 bounces it off. */
  const BOUNCE = 0.15;
  /** Most that one physics step moves the hull clear, in metres. */
  const MAX_PUSH = 0.12;
  /** Square of the hull's radius of gyration in m², which shares an impact between stopping and turning it. */
  const GYRATION = 2.35;
  const MAX_YAW_RATE = 1.2;
  /** Share of an impact with a bank that a bump at the same speed sounds and splashes like. */
  const SOFTNESS = 0.6;
  /** Share of its speed that the hull loses each second while rubbing along a wall. */
  const SCRAPE = 0.5;
  const POINT = { halfLength: 0, halfWidth: 0 };
  /** Straight sides of a lock, by their least half length, which show the way out along it. */
  const LONG_WALL = 5;
  /**
   * Turning round: open water needed around the middle of the hull, how far off to look for it, in what
   * steps, how far either side of the hull, and how far along the lock it has to extend each way, in metres.
   */
  const TURNING = { room: 3, reach: 14, step: 1, across: 4, spread: 2 };

  /** Describe a stretch of wall as a bar without width, for the functions that measure between hulls. */
  const createWall = ([ax, az], [bx, bz]) => ({
    x: (ax + bx) / 2,
    z: (az + bz) / 2,
    heading: Math.atan2(bx - ax, bz - az),
    halfLength: Math.hypot(bx - ax, bz - az) / 2,
    halfWidth: 0,
  });

  /** Describe a moored cruiser as an obstacle. */
  const createObstacle = ({ x, z, angle, length }) => ({
    x,
    z,
    heading: angle,
    halfLength: length / 2,
    halfWidth: length * CRUISER_HALF_BEAM,
  });

  /** Describe one of the posts outside the barge lock as an obstacle. */
  const createPost = ([x, z]) => ({
    x,
    z,
    heading: 0,
    halfLength: world.LOCK_POSTS.halfWidth,
    halfWidth: world.LOCK_POSTS.halfWidth,
  });

  /**
   * Describe a tidal lock: its walls and shut gates, the river banks beside its entrance, anything moored inside, and any
   * posts standing in the river outside.
   */
  function createChamber({ outline, gate, posts = [] }) {
    const isAtGate = ([x, z]) => gate.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 0.1);
    const walls = outline
      .map((start, i) => [start, outline[(i + 1) % outline.length]])
      .filter((ends) => !ends.every(isAtGate));
    const banks = world.tidalShores.filter(
      (ends) =>
        closestOnPolyline(...gate[1], ends).distance < SHORE_REACH ||
        posts.some(([x, z]) => closestOnPolyline(x, z, ends).distance < SHORE_REACH),
    );
    const moored = world.cruisersAtLocks.filter(({ x, z }) => pointInPolygon(x, z, outline));
    const wallBars = walls.map((ends) => createWall(...ends));
    const [xs, zs] = [0, 1].map((axis) => [...outline, ...posts].map((corner) => corner[axis]));
    return {
      outline,
      gate,
      hasPosts: posts.length > 0,
      obstacles: [
        ...wallBars,
        ...banks.map((ends) => createWall(...ends)),
        ...moored.map(createObstacle),
        ...posts.map(createPost),
      ],
      sides: wallBars.filter(({ halfLength }) => halfLength > LONG_WALL),
      west: Math.min(...xs) - SHORE_REACH,
      east: Math.max(...xs) + SHORE_REACH,
      north: Math.min(...zs) - SHORE_REACH,
      south: Math.max(...zs) + SHORE_REACH,
    };
  }

  const [launchChamber, bargeChamber] = world.tidalChambers;
  const chambers = [launchChamber, { ...bargeChamber, posts: world.LOCK_POSTS.places }].map(
    createChamber,
  );
  const [, bargeLock] = chambers;

  /** Find the lock that a point is in or near, if any. */
  const chamberNear = (x, z) =>
    chambers.find(({ west, east, north, south }) => x > west && x < east && z > north && z < south);

  const isWithin = ({ outline, gate }, x, z, margin = THRESHOLD) =>
    pointInPolygon(x, z, outline) || closestOnPolyline(x, z, gate).distance < margin;

  /** Tell whether a point is on the water inside either tidal lock. */
  function isInside(x, z) {
    const chamber = chamberNear(x, z);
    return Boolean(chamber) && isWithin(chamber, x, z);
  }

  /** Tell whether a point is inside the barge lock, or within some metres of its open gates. */
  const isInBargeLock = (x, z, margin) => isWithin(bargeLock, x, z, margin);

  /**
   * Find how much the clearance field should give way at a point.
   * @returns {number} Metres to add to the field: none away from the locks, more towards their entrances and the posts, unlimited inside.
   */
  function relief(x, z) {
    const chamber = chamberNear(x, z);
    if (!chamber) return 0;
    if (isWithin(chamber, x, z)) return Infinity;
    const shareOf = ({ near, fade }, distance) => clamp((near + fade - distance) / fade, 0, 1);
    const share = Math.max(
      shareOf(ENTRANCE, closestOnPolyline(x, z, chamber.gate).distance),
      chamber.hasPosts ? shareOf(POSTS_APPROACH, world.lockPostRoom(x, z)) : 0,
    );
    return share && pointInPolygon(x, z, world.tidalWater) ? ENTRANCE.relief * share : 0;
  }

  /** Find the lock whose walls count at a point: the one it is in, or whose entrance it is near enough for relief. */
  const chamberAbout = (x, z) => (relief(x, z) ? chamberNear(x, z) : undefined);

  /** Find how many metres the walls and banks give at a point: none inside or in the entrance, more out in the river. */
  const giveAt = (x, z) => FIRST_GIVE * (1 - Math.min(1, relief(x, z) / ENTRANCE.relief));

  /**
   * Find the water between a hull and the nearest wall, bank or moored boat about the locks.
   * @param {{x: number, z: number, heading: number}} pose Where the hull is, or might be.
   * @param {{halfLength: number, halfWidth: number}} [hull] Its size; the lifeboat's by default.
   * @returns {number} Metres apart, negative where they overlap; Infinity away from the locks.
   */
  function gapAt(pose, hull = HULL) {
    const chamber = chamberAbout(pose.x, pose.z);
    if (!chamber) return Infinity;
    const gap = chamber.obstacles.reduce(
      (least, obstacle) => Math.min(least, hulls.gapBetween(pose, hull, obstacle, obstacle)),
      Infinity,
    );
    return gap + giveAt(pose.x, pose.z);
  }

  /** Find the water around a point about the locks, in metres; Infinity away from them. */
  const roomAt = (x, z) => gapAt({ x, z, heading: 0 }, POINT);

  /** Metres of open water around a point, in the river or inside the tidal locks; negative on land. */
  const clearance = (x, z) => Math.min(world.clearance(x, z) + relief(x, z), roomAt(x, z));

  /**
   * Find the heading along a lock's chamber, out towards the river.
   * @returns {number|undefined} Radians, or undefined outside the locks.
   */
  function wayOutHeading(x, z) {
    const chamber = chamberNear(x, z);
    if (!chamber || !isWithin(chamber, x, z)) return undefined;
    const [first, , last] = chamber.gate;
    const [middleX, middleZ] = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2];
    const out = Math.atan2(middleX - x, middleZ - z);
    const distanceTo = (wall) => hulls.gapBetween({ x, z, heading: 0 }, POINT, wall, wall);
    const nearest = chamber.sides.reduce((best, wall) =>
      distanceTo(wall) < distanceTo(best) ? wall : best,
    );
    const isOutward = Math.abs(wrapAngle(nearest.heading - out)) < Math.PI / 2;
    return isOutward ? nearest.heading : wrapAngle(nearest.heading + Math.PI);
  }

  /** Tell whether the lifeboat could turn right round somewhere between the walls either side of a point in a lock. */
  function isWideAt(x, z, heading) {
    const { room, across, step } = TURNING;
    for (let aside = -across; aside <= across; aside += step / 2) {
      const [px, pz] = [x + Math.cos(heading) * aside, z - Math.sin(heading) * aside];
      if (isInside(px, pz) && roomAt(px, pz) >= room) return true;
    }
    return false;
  }

  /**
   * Find how far along a lock the lifeboat has to go for the room to turn round, past anything moored there.
   * @returns {number} Metres towards the river, or away from it if negative; 0 if it can turn here, or nowhere near.
   */
  function metresToTurn(x, z) {
    const heading = wayOutHeading(x, z);
    if (heading === undefined) return 0;
    const { reach, step, spread } = TURNING;
    const isWide = (along) => {
      const place = [x + Math.sin(heading) * along, z + Math.cos(heading) * along];
      return (along > 0 && !isInside(...place)) || isWideAt(...place, heading);
    };
    for (let metres = 0; metres <= reach; metres += step)
      for (const along of [metres, -metres])
        if ([0, spread, -spread].every((extra) => isWide(along + extra))) return along;
    return 0;
  }

  /** Stop the hull closing on a wall, sharing the impact between its way and its turn. */
  function bump(boat, { normalX, normalZ, x, z }) {
    const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
    const most = HULL.halfLength - HULL.halfWidth;
    const reach = clamp((x - boat.x) * sin + (z - boat.z) * cos, -most, most);
    const lever = reach * (cos * normalX - sin * normalZ);
    const closing = () =>
      -(boat.velocityX * normalX + boat.velocityZ * normalZ + boat.yawRate * lever);
    const impact = closing();
    if (impact <= 0) return;
    const push = (impact * (1 + BOUNCE)) / (1 + (lever * lever) / GYRATION);
    boat.velocityX += normalX * push;
    boat.velocityZ += normalZ * push;
    boat.yawRate = clamp(boat.yawRate + (lever * push) / GYRATION, -MAX_YAW_RATE, MAX_YAW_RATE);
    const rest = Math.max(0, closing());
    boat.velocityX += normalX * rest;
    boat.velocityZ += normalZ * rest;
    boat.impact = Math.max(boat.impact, impact * SOFTNESS);
  }

  /**
   * Keep the lifeboat off the walls of the locks for one physics step, after it has moved.
   * @param {object} boat The lifeboat's state, from dynamics.
   * @param {number} dt Length of the step in seconds.
   */
  function collide(boat, dt) {
    const chamber = chamberAbout(boat.x, boat.z);
    if (!chamber) return;
    const give = giveAt(boat.x, boat.z);
    for (const obstacle of chamber.obstacles) {
      const reach = obstacle.halfLength + obstacle.halfWidth + HULL.halfLength;
      if (Math.hypot(obstacle.x - boat.x, obstacle.z - boat.z) > reach) continue;
      const nearest = hulls.closestApproach(boat, HULL, obstacle, obstacle);
      const overlap = HULL.halfWidth + obstacle.halfWidth - nearest.distance - give;
      if (overlap <= 0) continue;
      const push = Math.min(overlap, MAX_PUSH);
      boat.x += nearest.normalX * push;
      boat.z += nearest.normalZ * push;
      const scrape = 1 - SCRAPE * dt;
      boat.velocityX *= scrape;
      boat.velocityZ *= scrape;
      bump(boat, nearest);
    }
  }

  return {
    isInside,
    isInBargeLock,
    relief,
    gapAt,
    roomAt,
    clearance,
    wayOutHeading,
    metresToTurn,
    collide,
  };
})();
