/* Herons that stand on posts watching the water for fish, and fly off when the lifeboat comes near. */

/**
 * Create the herons of some roosts. Each keeps to its own roost: when alarmed it flies to another perch there that is clear of the
 * boat, or else away out of sight until the boat has gone.
 * @param {object} options
 * @param {Array<{name: string, herons: number, perches: Array<{x: number, y: number, z: number}>}>} options.roosts Where they stand, as
 *   listed by src/heron-roosts.js. Roosts off the map are left out.
 * @param {Function} [options.random] Source of chance, from 0 to 1.
 * @returns {{group: THREE.Group, update: Function, debug: object}} What to add to the scene, and a function to call every frame.
 */
WeirPool.createHerons = ({ roosts, random = Math.random }) => {
  const { world, util, reaches } = WeirPool;
  const { clamp, lerp, smoothstep, wrapAngle } = util;
  const { damp } = THREE.MathUtils;

  /**
   * Distances in metres, speeds in metres per second. A heron is alarmed when the lifeboat is within base + perSpeed x its speed, up
   * to limit, and grows wary at waryShare times that.
   */
  const ALARM = { base: 12, perSpeed: 2, limit: 34, waryShare: 1.9 };
  /** Metres that the boat must be from a perch for a heron to move to it, or come back to it from out of sight. */
  const CLEAR_OF_BOAT = { moving: 42, returning: 65 };
  const SHORTEST_MOVE = 15;
  const AWAY_SECONDS = [25, 70];
  const FLIGHT = {
    speed: 8.5,
    acceleration: 4,
    braking: 2.6,
    landingSpeed: 0.9,
    beatsPerSecond: 2.3,
  };
  /** How a flight that goes out of sight climbs: metres from the perch, and height above it. */
  const WAY_OUT = [
    [4, 0.7],
    [28, 8],
    [70, 21],
    [200, 32],
    [380, 36],
  ];
  /** Farthest open water that counts towards choosing a direction to fly in. */
  const LONGEST_RUN = 90;
  const DRAWN_WITHIN = 320;
  const HEIGHT = 0.95;
  /** How long a calm heron keeps up each thing it does, in seconds. */
  const ACTS = { watch: [9, 28], peer: [5, 12], look: [3, 7] };

  const models = WeirPool.createWildlifeModels();
  const between = (low, high) => lerp(low, high, random());
  const flocks = roosts
    .filter(({ perches: [first] }) => reaches.at(first.x, first.z))
    .map(({ name, herons: count, perches }) => ({
      name,
      count: Math.min(count, perches.length),
      reachId: reaches.at(perches[0].x, perches[0].z).id,
      perches: perches.map((perch) => ({ ...perch, heron: null })),
    }));
  const birds = flocks.flatMap((flock) => Array.from({ length: flock.count }, () => hatch(flock)));
  const herds = models.createHerons(Math.max(birds.length, 1));
  const group = new THREE.Group();
  group.name = "herons";
  group.add(...herds.map(({ mesh }) => mesh));
  const now = { time: 0, dt: 0, boat: null, camera: null };

  /** Pick one of a list by chance. */
  function pick(list) {
    return list[Math.floor(random() * list.length)];
  }

  /** Create a heron standing on a free perch of its roost. */
  function hatch(flock) {
    const perch = pick(flock.perches.filter(({ heron }) => !heron));
    const bird = {
      flock,
      perch,
      phase: "perched",
      position: new THREE.Vector3(perch.x, perch.y, perch.z),
      heading: 0,
      facing: null,
      flight: null,
      speed: 0,
      returnsAt: 0,
      act: { kind: "watch", until: between(...ACTS.watch) },
      gaze: 0,
      headTurn: 0,
      headTilt: 0,
      bank: 0,
      beat: random() * 6,
      size: between(0.94, 1.06),
      nerve: between(0.85, 1.15),
      isDetailed: false,
      pose: { alert: 0, peer: 0, spread: 0, stance: 1 },
    };
    perch.heron = bird;
    return bird;
  }

  /* ---------- Choosing where to go ---------- */

  const distanceBetween = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const bearingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

  /** Metres of open water in a direction from a perch, starting just clear of it. Lone posts on the way do not count. */
  function openRun({ x, z }, heading) {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    let run = 0;
    for (let out = 3; out <= LONGEST_RUN; out += 3) {
      if (world.clearance(x + sin * out, z + cos * out) < -1) break;
      run = out;
    }
    return run;
  }

  /**
   * Choose the direction to leave or reach a perch by: over open water, away from the boat, and towards a place if one is given.
   */
  function chooseHeading(perch, towards) {
    let best = { heading: 0, score: -Infinity };
    for (let i = 0; i < 24; i++) {
      const heading = (i / 24) * Math.PI * 2;
      const passed = { x: perch.x + Math.sin(heading) * 25, z: perch.z + Math.cos(heading) * 25 };
      const score =
        openRun(perch, heading) +
        Math.min(distanceBetween(passed, now.boat), 60) * 1.5 +
        (towards ? Math.cos(heading - bearingTo(perch, towards)) * 70 : 0) +
        random() * 10;
      if (score > best.score) best = { heading, score };
    }
    return best.heading;
  }

  /** Find a free perch in a roost that the boat is far enough from. */
  function findPerch({ perches }, clearOfBoat, isSuitable = () => true) {
    const free = perches.filter(
      (perch) =>
        !perch.heron && distanceBetween(perch, now.boat) > clearOfBoat && isSuitable(perch),
    );
    return free.length ? pick(free) : null;
  }

  /** Tell whether there is open water all the way from one perch to another. */
  const isOverWater = (from, to) =>
    openRun(from, bearingTo(from, to)) >= Math.min(distanceBetween(from, to) - 6, LONGEST_RUN);

  /* ---------- Flying ---------- */

  /** Find the point so many metres out from a perch in a direction, and so far above it. */
  const pointFrom = ({ x, y, z }, heading, out, up) =>
    new THREE.Vector3(x + Math.sin(heading) * out, y + up, z + Math.cos(heading) * out);

  /** Set a heron off along a curve through some points. */
  function launch(bird, points, perch) {
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    if (bird.perch) bird.perch.heron = null;
    if (perch) perch.heron = bird;
    Object.assign(bird, {
      phase: "flying",
      perch,
      flight: { curve, length: curve.getLength(), flown: 0 },
    });
  }

  /** Fly low over the water from one perch to another. */
  function moveTo(bird, perch) {
    const from = bird.perch;
    const out = Math.min(18, distanceBetween(from, perch) * 0.3);
    const up = 0.8 + out * 0.12;
    launch(
      bird,
      [
        bird.position.clone(),
        pointFrom(from, chooseHeading(from, perch), out, up),
        pointFrom(perch, chooseHeading(perch, from), out, up),
        new THREE.Vector3(perch.x, perch.y, perch.z),
      ],
      perch,
    );
    bird.speed = 1;
  }

  /** List the points of a flight between a perch and somewhere out of sight, starting at the perch. */
  function wayOut(perch) {
    const heading = chooseHeading(perch);
    return [
      new THREE.Vector3(perch.x, perch.y, perch.z),
      ...WAY_OUT.map(([out, up]) => pointFrom(perch, heading, out, up)),
    ];
  }

  /** Get away from the boat, to another perch if there is a good one. */
  function flee(bird) {
    const { flock, perch: from } = bird;
    const refuge = findPerch(
      flock,
      CLEAR_OF_BOAT.moving,
      (perch) => distanceBetween(from, perch) > SHORTEST_MOVE && isOverWater(from, perch),
    );
    if (refuge) return moveTo(bird, refuge);
    launch(bird, wayOut(from), null);
    bird.speed = 1;
  }

  /** Bring back a heron that has been out of sight, once there is a perch well clear of the boat. */
  function comeBack(bird) {
    if (now.time < bird.returnsAt) return;
    const perch = findPerch(bird.flock, CLEAR_OF_BOAT.returning);
    if (!perch) {
      bird.returnsAt = now.time + 5;
      return;
    }
    const points = wayOut(perch).reverse();
    bird.position.copy(points[0]);
    bird.heading = bearingTo(points[0], points[1]);
    launch(bird, points, perch);
    Object.assign(bird.pose, { alert: 0, peer: 0, spread: 1, stance: 0 });
    bird.speed = FLIGHT.speed;
  }

  /** End a flight, on a perch or out of sight. */
  function finishFlight(bird) {
    bird.flight = null;
    bird.speed = 0;
    if (bird.perch) {
      bird.phase = "perched";
      bird.facing = null;
      bird.act = { kind: "look", until: now.time + between(...ACTS.look) };
      return;
    }
    bird.phase = "away";
    bird.returnsAt = now.time + between(...AWAY_SECONDS);
  }

  const tangent = new THREE.Vector3();

  /** Carry a heron along its flight, slowing to land if it ends at a perch. */
  function fly(bird) {
    const { dt } = now;
    const { flight, perch, pose } = bird;
    const left = flight.length - flight.flown;
    const landing = Math.sqrt(2 * FLIGHT.braking * left) + FLIGHT.landingSpeed;
    const fastest = perch ? Math.min(FLIGHT.speed, landing) : FLIGHT.speed;
    bird.speed = Math.min(bird.speed + FLIGHT.acceleration * dt, fastest);
    flight.flown = Math.min(flight.flown + bird.speed * dt, flight.length);
    const share = flight.flown / flight.length;
    flight.curve.getPointAt(share, bird.position);
    flight.curve.getTangentAt(share, tangent);
    const turn = wrapAngle(Math.atan2(tangent.x, tangent.z) - bird.heading);
    const turned = turn * (1 - Math.exp(-5 * dt));
    bird.heading += turned;
    bird.bank = damp(bird.bank, clamp((-turned / dt) * 0.5, -0.5, 0.5), 4, dt);
    const isLanding = perch !== null && left < 5;
    pose.stance = damp(pose.stance, isLanding ? 1 : 0, isLanding ? 4 : 2.5, dt);
    if (flight.flown >= flight.length) finishFlight(bird);
  }

  /* ---------- Standing ---------- */

  /** Judge how alarming the lifeboat is to a heron on its perch: from 1 up it takes off. */
  function alarmAt({ perch, nerve }) {
    const { boat } = now;
    const speed = Math.abs(boat.speed);
    const distance = Math.max(distanceBetween(perch, boat), 0.1);
    const way = Math.cos(bearingTo(boat, perch) - boat.heading) * Math.sign(boat.speed);
    const closing = way > 0 ? speed : 0;
    const range = Math.min(ALARM.base + ALARM.perSpeed * closing, ALARM.limit);
    return (range * nerve) / distance;
  }

  /** Choose what a calm heron does next. It mostly keeps still and watches the water. */
  function chooseAct(bird) {
    const roll = random();
    const wasWatching = bird.act.kind === "watch";
    const kind = !wasWatching ? "watch" : roll < 0.65 ? "peer" : "look";
    bird.act = { kind, until: now.time + between(...ACTS[kind]) };
    bird.gaze = kind === "look" ? between(-1, 1) : between(-0.35, 0.35);
    if (kind === "watch" && roll < 0.3) bird.facing += between(-0.6, 0.6);
  }

  /** Stand on a perch, facing the open water, and keep an eye on the boat if it is near. */
  function stand(bird) {
    const { dt, time, boat } = now;
    const { perch, pose } = bird;
    const alarm = alarmAt(bird);
    if (alarm >= 1) return flee(bird);
    if (bird.facing === null) bird.facing = chooseHeading(perch) + between(-0.5, 0.5);
    if (time > bird.act.until) chooseAct(bird);
    const isWary = alarm * ALARM.waryShare > 1;
    const { kind } = bird.act;
    const gaze = isWary
      ? clamp(wrapAngle(bearingTo(perch, boat) - bird.heading), -1.3, 1.3)
      : bird.gaze;
    const tilt = isWary ? 0 : { watch: -0.45, peer: -0.85, look: -0.05 }[kind];
    bird.heading += wrapAngle(bird.facing - bird.heading) * (1 - Math.exp(-1.2 * dt));
    bird.headTurn = damp(bird.headTurn, gaze, isWary ? 4 : 1.8, dt);
    bird.headTilt = damp(bird.headTilt, tilt, 2, dt);
    bird.bank = damp(bird.bank, 0, 5, dt);
    pose.alert = damp(pose.alert, isWary ? 1 : kind === "look" ? 0.55 : 0, isWary ? 3 : 1.4, dt);
    pose.peer = damp(pose.peer, kind === "peer" && !isWary ? 1 : 0, 1.4, dt);
    pose.stance = damp(pose.stance, 1, 8, dt);
  }

  /** Ease the parts of a heron's pose that follow from whether it is flying. */
  function easeFlightPose(bird) {
    const { dt } = now;
    const { pose } = bird;
    const isFlying = bird.phase === "flying";
    pose.spread = damp(pose.spread, isFlying ? 1 : 0, isFlying ? 9 : 4, dt);
    if (pose.spread > 0.02) bird.beat += dt * FLIGHT.beatsPerSecond * Math.PI * 2;
    if (!isFlying) return;
    pose.alert = damp(pose.alert, 0, 2, dt);
    pose.peer = damp(pose.peer, 0, 4, dt);
    bird.headTurn = damp(bird.headTurn, 0, 4, dt);
    bird.headTilt = damp(bird.headTilt, 0, 3, dt);
  }

  /* ---------- Drawing ---------- */

  const neckBlends = { alert: 0, peer: 0, flight: 0 };
  const placement = new THREE.Object3D();
  placement.rotation.order = "YXZ";

  /** Draw a heron in a slot of a herd. */
  function drawBird(bird, herd, slot) {
    const { pose, position, size } = bird;
    const { lean, legLength } = herd.layout;
    const beating = Math.sin(bird.beat);
    const noseUp = lerp(0.06, lean, pose.stance);
    const lift = legLength * size - beating * 0.05 * pose.spread * (1 - pose.stance);
    placement.position.set(position.x, position.y + lift, position.z);
    placement.rotation.set(-noseUp, bird.heading, bird.bank);
    placement.scale.setScalar(size);
    placement.updateMatrix();
    herd.mesh.setMatrixAt(slot, placement.matrix);
    neckBlends.alert = pose.alert;
    neckBlends.peer = pose.peer;
    neckBlends.flight = smoothstep(0, 1, 1 - pose.stance);
    models.writeNeck(herd, slot, neckBlends, bird.headTilt - noseUp, bird.headTurn);
    herd.wingPose.set(
      [pose.spread, 0.14 + beating * 0.6, beating * 0.35 + Math.sin(bird.beat - 1) * 0.5 - 0.18],
      slot * 3,
    );
    herd.legSwing[slot] = lerp(-1.5, -noseUp, pose.stance);
  }

  const frustum = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const outline = new THREE.Sphere();

  /** Draw every heron near enough to the camera and in the picture, allowing for reflections just inside its edge. */
  function drawBirds() {
    const { camera } = now;
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewMatrix);
    for (const herd of herds) herd.drawn = 0;
    for (const bird of birds) {
      if (bird.phase === "away" || !world.isReachReady(bird.flock.reachId)) continue;
      outline.center.copy(bird.position);
      outline.radius = 1.6 + bird.position.y * 2;
      const distance = outline.center.distanceTo(camera.position);
      if (distance > DRAWN_WITHIN || !frustum.intersectsSphere(outline)) continue;
      const height = HEIGHT * bird.size;
      const { isDetailed } = bird;
      bird.isDetailed = models.needsDetail(camera, { height, distance, isDetailed });
      const herd = herds[bird.isDetailed ? 0 : 1];
      drawBird(bird, herd, herd.drawn++);
    }
    for (const herd of herds) herd.commit(herd.drawn);
  }

  /* ---------- Frame ---------- */

  /** Decide what a heron does this frame. */
  function updateBird(bird) {
    if (bird.phase === "perched") stand(bird);
    else if (bird.phase === "flying") fly(bird);
    else comeBack(bird);
    easeFlightPose(bird);
  }

  /**
   * Move and pose the herons for a frame. Call it after the cameras have been updated.
   * @param {object} frame
   * @param {number} frame.time Seconds the scene has run.
   * @param {number} frame.dt Seconds since the last frame; 0 while paused.
   * @param {{x: number, z: number, heading: number, speed: number}} frame.boat The lifeboat.
   * @param {THREE.PerspectiveCamera} frame.camera The camera in use.
   */
  function update({ time, dt, boat, camera }) {
    Object.assign(now, { time, dt, boat, camera });
    if (dt > 0)
      for (const bird of birds) if (world.isReachReady(bird.flock.reachId)) updateBird(bird);
    drawBirds();
  }

  return {
    group,
    update,
    /** The live state of the herons, for development and tests. */
    debug: { birds, flocks, herds },
  };
};
