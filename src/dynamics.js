/* Boat handling, collisions with banks, and the full-speed autopilot. */
WeirPool.createDynamics = () => {
  const { world, util } = WeirPool;
  const { clamp, lerp, smoothstep, wrapAngle } = util;

  const TOP_SPEED = 12.86;
  const THRUST = 5.4;
  const REVERSE_THRUST = 0.22;
  const IDLE_STEERING = 0.2;
  const DOWNSTREAM_LIMIT = -480;
  const TURN_RATE = 0.8;
  const HULL_RADIUS = 1.7;
  const HULL_HALF_BEAM = 1.03;
  const MAX_PUSH = 0.25;
  const STUCK_SECONDS = 4;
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
    const count = Math.round(curve.getLength() / 3);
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
    speed: 0,
    slide: 0,
    throttle: 0,
    steering: 0,
    contact: 1,
    impact: 0,
  };
  let routeIndex = 0;
  let stuckFor = 0;
  let time = 0;

  /** Place the boat on the route, pointing along it. */
  function placeOnRoute(index, speed = 0) {
    const here = route[index % route.length];
    const ahead = route[(index + 2) % route.length];
    routeIndex = index % route.length;
    const heading = Math.atan2(ahead.x - here.x, ahead.z - here.z);
    Object.assign(boat, {
      x: here.x,
      y: 0.05,
      z: here.z,
      heading,
      pitch: 0,
      roll: 0,
      velocityY: 0,
      yawRate: 0,
      pitchRate: 0,
      rollRate: 0,
      speed,
    });
    boat.velocityX = Math.sin(heading) * speed;
    boat.velocityZ = Math.cos(heading) * speed;
    stuckFor = 0;
  }

  /** Find the nearest route point, preferring those that run the way the boat is facing. */
  function nearestRouteIndex() {
    let best = 0;
    let bestScore = Infinity;
    route.forEach((point, i) => {
      const next = route[(i + 1) % route.length];
      const misalignment = Math.abs(
        wrapAngle(Math.atan2(next.x - point.x, next.z - point.z) - boat.heading),
      );
      const score = Math.hypot(point.x - boat.x, point.z - boat.z) + misalignment * 9;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }

  /** Steer towards a point ahead on the route, keeping the throttle wide open. */
  function autopilotControls() {
    for (let i = 0; i < 12; i++) {
      const next = route[(routeIndex + 1) % route.length];
      const here = route[routeIndex];
      if (
        Math.hypot(next.x - boat.x, next.z - boat.z) > Math.hypot(here.x - boat.x, here.z - boat.z)
      )
        break;
      routeIndex = (routeIndex + 1) % route.length;
    }
    const lookAhead = 6 + Math.max(0, boat.speed) * 0.62;
    const target = route[(routeIndex + Math.round(lookAhead / 3)) % route.length];
    const distance = Math.hypot(target.x - boat.x, target.z - boat.z);
    const error = wrapAngle(Math.atan2(target.x - boat.x, target.z - boat.z) - boat.heading);
    const wantedRate =
      (2 * Math.max(3, boat.speed) * Math.sin(clamp(error, -1.5, 1.5))) / Math.max(5, distance);
    return { throttle: 1, steering: clamp((wantedRate * 1.12) / TURN_RATE, -1, 1) };
  }

  /** Distance from the slipway's ramp, and the way off it. */
  function slipwayRoom(x, z) {
    const { top, bottom, width } = world.SLIPWAY;
    const { along, length } = world.slipwayPosition(x, z);
    const t = clamp(along / length, 0, 1);
    const acrossX = x - lerp(top[0], bottom[0], t);
    const acrossZ = z - lerp(top[1], bottom[1], t);
    const offCentre = Math.hypot(acrossX, acrossZ) || 1e-6;
    return {
      distance: offCentre - width / 2,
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

  /** Open water around a point, counting the slipway, the boat test moorings and the downstream end of the playable reach as banks. */
  function room(x, z) {
    return [
      { distance: world.clearance(x, z), away: () => world.clearanceDirection(x, z) },
      { distance: z - DOWNSTREAM_LIMIT, away: () => ({ x: 0, z: 1 }) },
      slipwayRoom(x, z),
      testReachRoom(x, z),
    ].reduce((nearest, bank) => (bank.distance < nearest.distance ? bank : nearest));
  }

  /** Push the hull out of banks and pontoons, losing speed on contact. */
  function collide() {
    boat.impact = 0;
    for (const reach of [1.9, 0, -1.7]) {
      const x = boat.x + Math.sin(boat.heading) * reach;
      const z = boat.z + Math.cos(boat.heading) * reach;
      const { distance, away: awayFromBank } = room(x, z);
      const overlap = HULL_RADIUS * (reach > 0 ? 0.7 : 1) - distance;
      if (overlap <= 0) continue;
      const away = awayFromBank();
      boat.x += away.x * Math.min(overlap, MAX_PUSH);
      boat.z += away.z * Math.min(overlap, MAX_PUSH);
      const closing = boat.velocityX * away.x + boat.velocityZ * away.z;
      if (closing >= 0) continue;
      boat.velocityX -= away.x * closing * 1.35;
      boat.velocityZ -= away.z * closing * 1.35;
      const turn = Math.cos(boat.heading) * away.x - Math.sin(boat.heading) * away.z;
      boat.yawRate = clamp(
        boat.yawRate + turn * reach * Math.min(5, -closing) * 0.12,
        -TURN_RATE * 1.8,
        TURN_RATE * 1.8,
      );
      boat.impact = Math.max(boat.impact, -closing);
    }
  }

  /** Bob, trim and bank the hull on its springs in response to waves, speed and turning. */
  function ride(dt) {
    const chop = world.turbulence(boat.x, boat.z).chop;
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

  /** Advance the boat by one small step with the given throttle and steering. */
  function step(controls, dt) {
    time += dt;
    boat.throttle = THREE.MathUtils.damp(boat.throttle, controls.throttle, 5, dt);
    boat.steering = THREE.MathUtils.damp(boat.steering, controls.steering, 7, dt);

    const sin = Math.sin(boat.heading);
    const cos = Math.cos(boat.heading);
    let surge = boat.velocityX * sin + boat.velocityZ * cos;
    let sway = boat.velocityX * cos - boat.velocityZ * sin;
    const push =
      boat.throttle > 0 ? boat.throttle * THRUST : boat.throttle * THRUST * REVERSE_THRUST;
    const drag =
      (THRUST / TOP_SPEED ** 2) * surge * Math.abs(surge) +
      (1 - Math.abs(boat.throttle)) * surge * 0.42;
    surge += (push - drag) * dt;
    sway -= sway * 3.1 * dt;
    boat.velocityX = surge * sin + sway * cos;
    boat.velocityZ = surge * cos - sway * sin;

    const grip = clamp(surge / 4.5, -1, 1);
    const jet =
      (boat.throttle * 0.25 + (1 - Math.abs(boat.throttle)) * IDLE_STEERING) * (1 - Math.abs(grip));
    boat.yawRate = THREE.MathUtils.damp(
      boat.yawRate,
      boat.steering * TURN_RATE * (grip + jet),
      5,
      dt,
    );
    boat.heading = wrapAngle(boat.heading + boat.yawRate * dt);

    const current = world.turbulence(boat.x, boat.z);
    boat.x += (boat.velocityX + current.flowX * 0.25) * dt;
    boat.z += (boat.velocityZ + current.flowZ * 0.25) * dt;
    boat.speed = surge;
    boat.slide = clamp(Math.abs(sway) / 4, 0, 1);
    collide();
    ride(dt);
  }

  /** Run the autopilot for a step, returning the boat to its route if it gets wedged. */
  function autopilotStep(dt) {
    step(autopilotControls(), dt);
    stuckFor = Math.abs(boat.speed) < 2 ? stuckFor + dt : 0;
    if (stuckFor > STUCK_SECONDS) placeOnRoute(nearestRouteIndex(), 3);
  }

  placeOnRoute(0, 9);

  return {
    boat,
    route,
    step,
    autopilotStep,
    rejoinRoute: () => (routeIndex = nearestRouteIndex()),
    reset: () => placeOnRoute(nearestRouteIndex()),
    knots: () => Math.abs(boat.speed) * KNOTS_PER_MS,
  };
};
