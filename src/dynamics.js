/* Boat handling, collisions with banks and other craft, and the autopilot's route. */

/**
 * Create the lifeboat's handling.
 * @param {object[]} [craft] Other craft on the river, as listed by createRiverTraffic, to steer clear of and bump into.
 * @param {object} [launch] The launch from the slipway, from createLaunch, which carries and then guides the boat.
 */
WeirPool.createDynamics = (craft = [], launch = WeirPool.createLaunch()) => {
  const { world, util, lockContact, footbridgeBeach, riverFlow } = WeirPool;
  const { clamp, lerp, smoothstep, wrapAngle } = util;

  const TOP_SPEED = 12.86;
  const THRUST = 5.4;
  const REVERSE_THRUST = 0.22;
  const IDLE_STEERING = 0.2;
  const TURN_RATE = 0.8;
  const HULL_RADIUS = 1.7;
  const HULL_HALF_BEAM = 1.03;
  const HULL_REACHES = [1.9, 0, -1.7];
  /** How quickly the water takes hold of the hull sideways and, with the engine idling, along its length, per second. */
  const SIDE_DRAG = 3.1;
  const IDLE_DRAG = 0.42;
  const MAX_PUSH = 0.25;
  /** Share of its closing speed that the hull bounces back from a bank with, and how fast the shallows off a beach soak it up, per second. */
  const BOUNCE = 0.35;
  const SHALLOWS_DRAG = 6;
  const ROUTE_SPACING = 3;
  const MAX_PLACING_SHIFT = 50;
  const PLACING_GAP = 3;
  /**
   * Between a lock's walls and another craft: passes of pushing the hull clear, the overlap in metres that counts as
   * settled, the most allowed before the hull is held, and the speed and turn it keeps then, in m/s and rad/s.
   */
  const SQUEEZE = { passes: 8, settled: 0.005, most: 0.04, speed: 0.5, turn: 0.2 };
  const KNOTS_PER_MS = 1.94384;

  const WAYPOINTS = [
    [-105, 3],
    [-62, 14],
    [-30, 33],
    [-2, 45],
    [22, 42],
    [45, 30],
    [66, 22],
    [87, 30],
    [97, 49],
    [90, 69],
    [69, 77],
    [50, 69],
    [36, 49],
    [24, 25],
    [8, 8],
    [-18, 0],
    [-58, -1],
    [-105, -4],
    [-146, -20],
    [-190, -44],
    [-238, -66],
    [-272, -92],
    [-306, -132],
    [-352, -168],
    [-398, -210],
    [-436, -256],
    [-468, -283],
    [-470, -306],
    [-455, -319],
    [-435, -311],
    [-418, -284],
    [-392, -243],
    [-345, -188],
    [-300, -138],
    [-268, -98],
    [-232, -68],
    [-186, -46],
    [-146, -20],
  ];

  /** Turn the waypoints into an even loop, eased away from banks, pontoons and the weir. */
  function createRoute() {
    const curve = new THREE.CatmullRomCurve3(
      WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      "centripetal",
    );
    const count = Math.round(curve.getLength() / ROUTE_SPACING);
    let route = curve
      .getSpacedPoints(count)
      .slice(0, count)
      .map(({ x, z }) => ({ x, z }));
    for (let pass = 0; pass < 175; pass++) {
      const push = pass < 160 ? 0.16 : 0;
      route = route.map((point, i) => {
        const before = route[(i + count - 2) % count];
        const after = route[(i + 2) % count];
        let x = lerp(point.x, (before.x + after.x) / 2, 0.12);
        let z = lerp(point.z, (before.z + after.z) / 2, 0.12);
        const shortfall = 9 - world.clearance(x, z);
        if (shortfall > 0) {
          const direction = world.clearanceDirection(x, z);
          x += direction.x * Math.min(shortfall, 4) * push;
          z += direction.z * Math.min(shortfall, 4) * push;
        }
        return { x, z };
      });
    }
    return route;
  }

  const route = createRoute();
  /**
   * The boat's state. Its velocity is over the ground, its speed is through the water ahead, and its headway is over the ground ahead. The current
   * is that of the water around it, also over the ground. Speeds are in m/s.
   */
  const boat = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    velocityX: 0,
    velocityZ: 0,
    velocityY: 0,
    yawRate: 0,
    pitchRate: 0,
    rollRate: 0,
    currentX: 0,
    currentZ: 0,
    speed: 0,
    headway: 0,
    slide: 0,
    throttle: 0,
    steering: 0,
    contact: 1,
    impact: 0,
    engineTilt: 0,
  };
  /** How the hull would ride the waves where it is, while the trailer still holds it up. */
  const floating = { y: 0, pitch: 0, roll: 0, velocityY: 0, pitchRate: 0, rollRate: 0 };
  let time = 0;

  /** Set the boat down level at a position and heading, moving ahead at the given speed with its controls centred. */
  function setDown({ x, z, heading }, speed = 0) {
    Object.assign(boat, {
      x,
      y: 0.05,
      z,
      heading,
      pitch: 0,
      roll: 0,
      velocityX: Math.sin(heading) * speed,
      velocityZ: Math.cos(heading) * speed,
      velocityY: 0,
      yawRate: 0,
      pitchRate: 0,
      rollRate: 0,
      currentX: 0,
      currentZ: 0,
      speed,
      headway: speed,
      slide: 0,
      throttle: 0,
      steering: 0,
      contact: 1,
      impact: 0,
      engineTilt: 0,
    });
  }

  /** Find the position of a route point and the heading along the route there. */
  function routePose(index) {
    const here = route[index];
    const ahead = route[(index + 2) % route.length];
    return { x: here.x, z: here.z, heading: Math.atan2(ahead.x - here.x, ahead.z - here.z) };
  }

  /** Place the boat on the route, pointing along it. */
  function placeOnRoute(index, speed = 0) {
    autopilot.follow(index);
    setDown(routePose(index), speed);
  }

  /** Find the nearest route point to a position, preferring those that run the way it faces if it has a heading. */
  function nearestRouteIndex({ x, z, heading } = boat) {
    let best = 0;
    let bestScore = Infinity;
    route.forEach((point, i) => {
      const next = route[(i + 1) % route.length];
      const direction = Math.atan2(next.x - point.x, next.z - point.z);
      const misalignment = Math.abs(wrapAngle(direction - (heading ?? direction)));
      const score = Math.hypot(point.x - x, point.z - z) + misalignment * 9;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }

  /** Distance from the slipway's ramp and the way off it, less so many metres that it gives. */
  function slipwayRoom(x, z, give = 0) {
    const { top, bottom, width } = world.SLIPWAY;
    const { along, length } = world.slipwayPosition(x, z);
    const t = clamp(along / length, 0, 1);
    const acrossX = x - lerp(top[0], bottom[0], t);
    const acrossZ = z - lerp(top[1], bottom[1], t);
    const offCentre = Math.hypot(acrossX, acrossZ) || 1e-6;
    return {
      distance: offCentre - width / 2 + give,
      away: () => ({ x: acrossX / offCentre, z: acrossZ / offCentre }),
    };
  }

  /** Distance from the moorings of the boat test reach, eased so that only the hull's true beam has to fit between them. */
  function testReachRoom(x, z) {
    const room = world.testReachRoom(x, z);
    return {
      distance: room.distance + HULL_RADIUS - HULL_HALF_BEAM,
      away: () => ({ x: room.x, z: room.z }),
    };
  }

  /** Distance from the quays, and from what others can land on but the lifeboat cannot, and the way off them. */
  function lifeboatStopRoom(x, z) {
    const { distance, ...wayOff } = world.lifeboatStopRoom(x, z);
    return { distance, away: () => wayOff };
  }

  /**
   * Open water around a point of the river, counting the slipways, the boat test moorings and the downstream end of the
   * playable reach as banks. The banks give way towards the locks by the relief, whose walls are then measured separately, and
   * the slipway by its own give.
   */
  function room(x, z, { relief = lockContact.relief(x, z), slipGive = 0 } = {}) {
    const barrier = world.barrierAt(x, z);
    return [
      {
        distance: world.clearance(x, z) + relief,
        away: () => world.clearanceDirection(x, z),
      },
      { distance: world.limitRoom(x, z), away: () => world.wayOffLimit },
      ...(barrier.away ? [{ distance: barrier.distance, away: () => barrier.away }] : []),
      slipwayRoom(x, z, slipGive),
      testReachRoom(x, z),
      lifeboatStopRoom(x, z),
    ].reduce((nearest, bank) => (bank.distance < nearest.distance ? bank : nearest));
  }

  /** Metres of open water around a point, in the river or the locks, eased among walls so that only the hull's true beam has to fit. */
  const roomAt = (x, z) =>
    Math.min(room(x, z).distance, lockContact.roomAt(x, z) + HULL_RADIUS - HULL_HALF_BEAM);

  /** Metres of open water around a point, counting the locks as shut. */
  const roomOutsideLocks = (x, z) => room(x, z, { relief: 0 }).distance;

  /**
   * Measure how far the hull overlaps a bank at a distance ahead of its middle, and the way off that bank.
   * @param {{x: number, z: number, heading: number}} pose Where the hull is, or might be.
   * @param {number} reach Metres ahead of its middle.
   * @param {(x: number, z: number) => {distance: number, away: Function}} [roomFrom] What measures the bank.
   */
  function hullOverlap({ x, z, heading }, reach, roomFrom = room) {
    const { distance, away } = roomFrom(
      x + Math.sin(heading) * reach,
      z + Math.cos(heading) * reach,
    );
    return { overlap: HULL_RADIUS * (reach > 0 ? 0.7 : 1) - distance, away };
  }

  const fixtures = WeirPool.richmondBackChannel?.obstacles ?? [];
  const contact = WeirPool.createCraftContact([...craft, ...fixtures]);

  /** Test whether the whole hull would float clear of banks, pontoons, the weir and other craft. */
  const isAfloat = (pose) =>
    world.isOnMap(pose.x, pose.z) &&
    contact.isClear(pose, PLACING_GAP) &&
    lockContact.gapAt(pose) > 0 &&
    HULL_REACHES.every((reach) => hullOverlap(pose, reach).overlap <= 0);

  /**
   * Search outwards in metre-wide rings for the nearest position with room for the hull, if there is one close enough. Water that is
   * shut in does not count, as the boat could never leave it.
   */
  function nearestAfloat({ x, z, heading }) {
    for (let radius = 0; radius <= MAX_PLACING_SHIFT; radius++) {
      const count = Math.max(1, Math.ceil(radius * Math.PI * 2));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const pose = { x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius, heading };
        if (isAfloat(pose) && !WeirPool.isShutIn(pose, roomAt)) return pose;
      }
    }
    return null;
  }

  /**
   * Put the boat at rest at a map position, or in the nearest clear water to it.
   * @param {{x: number, z: number, heading: (number|undefined)}} pose Position in metres and heading in radians.
   *   Without a heading, the boat faces along the nearest part of the route, or out towards the river if it is in a lock.
   * @returns {boolean} False if there is no clear water nearby, in which case the boat has not moved.
   */
  function place({
    x,
    z,
    heading = lockContact.wayOutHeading(x, z) ?? routePose(nearestRouteIndex({ x, z })).heading,
  }) {
    const pose = nearestAfloat({ x, z, heading });
    if (pose) {
      launch.cancel();
      setDown(pose);
    }
    return Boolean(pose);
  }

  /** Put the boat on the trailer at the top of the slipway and begin her launch. */
  function startLaunch() {
    launch.start();
    setDown({ x: 0, z: 0, heading: 0 });
    launch.carry(boat, floating);
    Object.assign(floating, { y: 0, pitch: 0, roll: 0, velocityY: 0, pitchRate: 0, rollRate: 0 });
    launch.carry(boat, floating);
  }

  /** Find the point on the hull's centre line some metres ahead of its middle. */
  const pointOnHull = (reach) => [
    boat.x + Math.sin(boat.heading) * reach,
    boat.z + Math.cos(boat.heading) * reach,
  ];

  /** Take the way off the hull as its ends run into the shallows off the footbridge beach, leaving it free to back away. */
  function dragInShallows(dt) {
    for (const reach of HULL_REACHES) {
      const [x, z] = pointOnHull(reach);
      const shallows = footbridgeBeach.shallowsAt(x, z);
      if (!shallows) continue;
      const away = world.clearanceDirection(x, z);
      const closing = boat.velocityX * away.x + boat.velocityZ * away.z;
      if (closing >= 0) continue;
      const soaked = closing * Math.min(1, shallows * SHALLOWS_DRAG * dt);
      boat.velocityX -= away.x * soaked;
      boat.velocityZ -= away.z * soaked;
    }
  }

  /** Push the hull out of banks and pontoons, losing speed on contact. The slipway may still be giving way after a launch. */
  function collide() {
    const slipGive = launch.slipGive();
    const roomNow = slipGive ? (x, z) => room(x, z, { slipGive }) : room;
    boat.impact = 0;
    for (const reach of HULL_REACHES) {
      const { overlap, away: awayFromBank } = hullOverlap(boat, reach, roomNow);
      if (overlap <= 0) continue;
      const away = awayFromBank();
      boat.x += away.x * Math.min(overlap, MAX_PUSH);
      boat.z += away.z * Math.min(overlap, MAX_PUSH);
      const closing = boat.velocityX * away.x + boat.velocityZ * away.z;
      if (closing >= 0) continue;
      const bounce = BOUNCE * (1 - footbridgeBeach.shallowsAt(...pointOnHull(reach)));
      boat.velocityX -= away.x * closing * (1 + bounce);
      boat.velocityZ -= away.z * closing * (1 + bounce);
      const turn = Math.cos(boat.heading) * away.x - Math.sin(boat.heading) * away.z;
      boat.yawRate = clamp(
        boat.yawRate + turn * reach * Math.min(5, -closing) * 0.12,
        -TURN_RATE * 1.8,
        TURN_RATE * 1.8,
      );
      boat.impact = Math.max(boat.impact, -closing);
    }
  }

  const currentPose = () => ({ x: boat.x, z: boat.z, heading: boat.heading });

  /** Find how far a pose overlaps the walls of a lock or another craft, in metres; 0 or less if it is clear. */
  const depthAt = (pose) => Math.max(contact.depthAt(pose), -lockContact.gapAt(pose));

  /**
   * Keep the boat out of the walls of the locks and other craft, after it has moved. Between the two, about the locks, it
   * may take a few passes to settle; if they still leave it deeper in than it was, it is held where it was, with only
   * enough way on it to come out again.
   * @param {{x: number, z: number, heading: number}} before Where the boat was before this step.
   * @param {number} dt Length of the step in seconds.
   */
  function keepClear(before, dt) {
    const passes = lockContact.relief(boat.x, boat.z) ? SQUEEZE.passes : 1;
    for (let pass = 0; pass < passes; pass++) {
      if (pass && depthAt(boat) < SQUEEZE.settled) return;
      lockContact.collide(boat, dt);
      contact.collide(boat, dt);
    }
    if (passes === 1) return;
    const depth = depthAt(boat);
    if (depth < SQUEEZE.most || depth <= depthAt(before)) return;
    const slowed = Math.min(1, SQUEEZE.speed / Math.hypot(boat.velocityX, boat.velocityZ));
    Object.assign(boat, before, {
      velocityX: boat.velocityX * slowed,
      velocityZ: boat.velocityZ * slowed,
      yawRate: clamp(boat.yawRate, -SQUEEZE.turn, SQUEEZE.turn),
    });
  }

  /** Bob, trim and bank the hull on its springs in response to waves, speed and turning. */
  function ride(dt) {
    const chop = riverFlow.chopAt(boat.x, boat.z);
    const forward = [Math.sin(boat.heading), Math.cos(boat.heading)];
    const heightAt = (ahead, side) =>
      world.waveHeight(
        boat.x + forward[0] * ahead + forward[1] * side,
        boat.z + forward[1] * ahead - forward[0] * side,
        time,
        chop,
      );
    const bow = heightAt(1.7, 0);
    const stern = heightAt(-1.7, 0);
    const port = heightAt(0, 0.9);
    const starboard = heightAt(0, -0.9);
    const pace = clamp(Math.abs(boat.speed) / TOP_SPEED, 0, 1);
    const hump = smoothstep(0.12, 0.38, pace) * (1 - smoothstep(0.45, 0.8, pace) * 0.62);
    const slap = pace * pace * (0.55 + 0.45 * chop);
    const jolt = Math.sin(time * 11.3) * Math.sin(time * 4.1 + 1) * slap;

    const restHeight = (bow + stern + port + starboard) / 4 + pace * 0.1 + hump * 0.04;
    boat.velocityY += ((restHeight - boat.y) * 62 - boat.velocityY * 7 + jolt * 2.6) * dt;
    boat.y += boat.velocityY * dt;
    boat.contact = clamp(1 - (boat.y - restHeight) * 5, 0.25, 1);

    const trim = -hump * 0.17 - pace * 0.025 - (bow - stern) / 3.4 - jolt * 0.03;
    boat.pitchRate += ((trim - boat.pitch) * 48 - boat.pitchRate * 7) * dt;
    boat.pitch += boat.pitchRate * dt;

    const bank = clamp(-boat.yawRate * boat.speed * 0.042, -0.42, 0.42) + (port - starboard) / 1.8;
    boat.rollRate += ((bank - boat.roll) * 40 - boat.rollRate * 7.5) * dt;
    boat.roll += boat.rollRate * dt;
  }

  /** Carry the boat on the trailer for a step, while working out how she would ride if she were afloat. */
  function rideTrailer(dt) {
    Object.assign(boat, floating);
    ride(dt);
    for (const name of Object.keys(floating)) floating[name] = boat[name];
    launch.carry(boat, floating);
  }

  /** Keep the boat off the banks and between the hoops of the launching trailer, and other craft off both, after it has moved. */
  function touch(before, dt) {
    if (launch.isGuiding()) boat.impact = 0;
    else {
      dragInShallows(dt);
      collide();
    }
    keepClear(before, dt);
    launch.guide(boat);
    if (launch.slipGive())
      launch.noteSlipOverlap(
        Math.max(...HULL_REACHES.map((reach) => hullOverlap(boat, reach, slipwayRoom).overlap)),
      );
  }

  /**
   * Feel the river along the hull. Where it runs harder at one end than the other, as when coming out from behind a
   * pontoon, it swings the boat round.
   * @returns {{ahead: number, aside: number, swing: number}} The speed of the water in m/s, the way the boat faces and to
   *   port, and the turn that it gives the hull in radians a second.
   */
  function feelCurrent() {
    const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
    const [bow, middle, stern] = HULL_REACHES.map((reach) =>
      riverFlow.currentAt(...pointOnHull(reach)),
    );
    boat.currentX = (bow.x + middle.x + stern.x) / 3;
    boat.currentZ = (bow.z + middle.z + stern.z) / 3;
    const [bowReach, , sternReach] = HULL_REACHES;
    return {
      ahead: boat.currentX * sin + boat.currentZ * cos,
      aside: boat.currentX * cos - boat.currentZ * sin,
      swing: ((bow.x - stern.x) * cos - (bow.z - stern.z) * sin) / (bowReach - sternReach),
    };
  }

  /** Advance the boat by one small step with the given throttle and steering, which do nothing while the trailer carries it. */
  function step(controls, dt) {
    const before = currentPose();
    time += dt;
    launch.advance(boat, dt);
    if (launch.isCarrying()) {
      rideTrailer(dt);
      return;
    }
    boat.throttle = THREE.MathUtils.damp(boat.throttle, controls.throttle, 5, dt);
    boat.steering = THREE.MathUtils.damp(boat.steering, controls.steering, 7, dt);

    const sin = Math.sin(boat.heading);
    const cos = Math.cos(boat.heading);
    let surge = boat.velocityX * sin + boat.velocityZ * cos;
    let sway = boat.velocityX * cos - boat.velocityZ * sin;
    const current = feelCurrent();
    const push =
      boat.throttle > 0 ? boat.throttle * THRUST : boat.throttle * THRUST * REVERSE_THRUST;
    const past = surge - current.ahead;
    const drag =
      (THRUST / TOP_SPEED ** 2) * past * Math.abs(past) +
      (1 - Math.abs(boat.throttle)) * past * IDLE_DRAG;
    surge += (push - drag) * dt;
    sway -= (sway - current.aside) * SIDE_DRAG * dt;
    boat.velocityX = surge * sin + sway * cos;
    boat.velocityZ = surge * cos - sway * sin;

    boat.speed = surge - current.ahead;
    boat.headway = surge;
    boat.slide = clamp(Math.abs(sway - current.aside) / 4, 0, 1);

    const grip = clamp(boat.speed / 4.5, -1, 1);
    const jet =
      (boat.throttle * 0.25 + (1 - Math.abs(boat.throttle)) * IDLE_STEERING) * (1 - Math.abs(grip));
    boat.yawRate = THREE.MathUtils.damp(
      boat.yawRate,
      boat.steering * TURN_RATE * (grip + jet) + current.swing,
      5,
      dt,
    );
    boat.heading = wrapAngle(boat.heading + boat.yawRate * dt);

    boat.x += boat.velocityX * dt;
    boat.z += boat.velocityZ * dt;
    touch(before, dt);
    ride(dt);
  }

  const autopilot = WeirPool.createAutopilot({
    boat,
    craft,
    route,
    spacing: ROUTE_SPACING,
    roomAt,
    roomOutsideLocks,
    locks: lockContact,
    contact,
    turnRate: TURN_RATE,
    topSpeed: TOP_SPEED,
  });

  /** Find the nearest route point that has no other craft on it. */
  function clearRouteIndex() {
    const nearest = nearestRouteIndex();
    const offset = route.findIndex((_, i) =>
      contact.isClear(routePose((nearest + i) % route.length), PLACING_GAP),
    );
    return (nearest + Math.max(0, offset)) % route.length;
  }

  /**
   * Run the autopilot for a step. If it cannot work the boat free of a bank, the boat is put back on its route.
   * @param {number} dt Length of the step in seconds.
   * @returns {boolean} Whether the boat was moved to its route.
   */
  function autopilotStep(dt) {
    step(autopilot.controls(dt), dt);
    if (!autopilot.hasGivenUp()) return false;
    placeOnRoute(clearRouteIndex(), 3);
    return true;
  }

  /** Put the boat at rest on the nearest clear part of its route, calling off any launch. */
  function reset() {
    launch.cancel();
    placeOnRoute(clearRouteIndex());
  }

  placeOnRoute(0, 9);

  return {
    boat,
    route,
    step,
    autopilotStep,
    start: routePose(0),
    place,
    startLaunch,
    rejoinRoute: () => autopilot.join(nearestRouteIndex()),
    reset,
    autopilotStatus: autopilot.status,
    /** Speed over the ground in knots, as a satellite plotter shows it. */
    knots: () => Math.hypot(boat.velocityX, boat.velocityZ) * KNOTS_PER_MS,
  };
};
