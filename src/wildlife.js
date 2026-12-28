/* Wildlife: swans and ducks that keep out of the lifeboat's way, and a seal that now and then comes up for a look. */
WeirPool.createWildlife = ({ random = Math.random } = {}) => {
  const { world, util, reaches, riverFlow } = WeirPool;
  const { clamp, lerp, smoothstep, wrapAngle } = util;
  const damp = THREE.MathUtils.damp;
  const { swimRoom, wayOffBank, chopAt, isClearWay } = createHabitat();

  /** Half the length and half the width of the lifeboat, in metres. */
  const LIFEBOAT = { halfLength: 2.6, halfWidth: 1.1 };

  /** Where each flock starts, near the banks. Counts are of adults, then cygnets; ducks are drakes, then hens. */
  const FLOCKS = [
    { kind: "swan", x: -104, z: 21, counts: [2, 0] },
    { kind: "swan", x: -285, z: -88, counts: [2, 2] },
    { kind: "swan", x: -478, z: -350, counts: [3, 0] },
    { kind: "duck", x: -30, z: 50, counts: [2, 2] },
    { kind: "duck", x: -195, z: -75, counts: [2, 1] },
    { kind: "duck", x: -350, z: -128, counts: [2, 2] },
    { kind: "duck", x: -258, z: -109, counts: [1, 3] },
    { kind: "duck", x: -512, z: -310, counts: [3, 1] },
    { kind: "swan", x: -742, z: -961, counts: [2, 2] },
    { kind: "duck", x: -712, z: -1120, counts: [2, 2] },
    { kind: "duck", x: -796, z: -1235, counts: [2, 1] },
    { kind: "swan", x: -457, z: -1745, counts: [2, 1] },
    { kind: "duck", x: -478, z: -1737, counts: [3, 2] },
    { kind: "duck", x: -330, z: -1610, counts: [2, 2] },
    { kind: "swan", x: -150, z: -1845, counts: [2, 0] },
    { kind: "duck", x: 130, z: -1752, counts: [2, 2] },
    { kind: "swan", x: 190, z: -1826, counts: [2, 0] },
    { kind: "duck", x: 530, z: -1858, counts: [2, 1] },
  ].filter(({ x, z }) => reaches.at(x, z));

  /**
   * How each kind of bird behaves. Speeds are in metres per second, sizes and distances in metres and times in seconds.
   * Birds are alarmed when the hull is within alarmBase + alarmPerSpeed x its speed, up to alarmLimit.
   */
  const BIRDS = {
    swan: {
      idleSpeed: 0.3,
      hurrySpeed: 1.3,
      rushSpeed: 5.5,
      height: 0.95,
      bodyRadius: 0.68,
      bankRoom: 1.1,
      hullGap: 1,
      alarmBase: 5,
      alarmPerSpeed: 2.2,
      alarmLimit: 32,
      flockSpread: 3.6,
      beatsPerSecond: 3.2,
      upendShare: 0.22,
      ripple: { radius: 1.5, seconds: 2.6, strength: 0.34, spacing: 0.4 },
    },
    duck: {
      idleSpeed: 0.25,
      hurrySpeed: 1.05,
      rushSpeed: 4.5,
      height: 0.32,
      bodyRadius: 0.34,
      bankRoom: 0.7,
      hullGap: 0.7,
      alarmBase: 5,
      alarmPerSpeed: 2.5,
      alarmLimit: 34,
      flockSpread: 2.6,
      beatsPerSecond: 7.5,
      upendShare: 0.4,
      ripple: { radius: 0.9, seconds: 2.1, strength: 0.3, spacing: 0.3 },
    },
  };

  /** When a boat this fast will pass this close, this soon, swans rush over the water and ducks may take off. */
  const RUSH = { boatSpeed: 4, passWithin: 4.5, seconds: 2.6 };
  const FLIGHT = {
    boatSpeed: 5.5,
    passWithin: 14,
    seconds: 2.8,
    chance: 0.75,
    restSeconds: 75,
    speed: 12,
    acceleration: 11,
    braking: 5,
    height: 1.9,
    shortest: 40,
    longest: 120,
    boatRoom: 7,
  };

  /** Farthest a bird is drawn from the camera, and farthest its ripples are. */
  const DRAWN_WITHIN = 260;
  /** Share of the picture's height a bird must fill to be drawn in full detail, a little less to stay so. */
  const FULL_DETAIL = { from: 0.055, until: 0.045 };
  const RIPPLES_WITHIN = 50;

  /**
   * When and where the seal shows itself. Once the boat has kept below calmSpeed for calmSeconds, there is a chance
   * every chanceEvery seconds. It never comes up within craftRoom of other craft. It keeps away for a time between awaySeconds after every visit.
   * Ranges for still apply when the boat is at rest, easing to those for moving at calmSpeed. Room is measured from the
   * side of the hull: the seal comes up at least surfaceRoom off the boat's course, and leaves if that falls below courseRoom,
   * if the boat is within nearest, or if its speed jumps by speedJump.
   */
  const SEAL = {
    calmSpeed: 3 / 1.94384,
    calmSeconds: 15,
    chance: 0.18,
    chanceEvery: 5,
    awaySeconds: [150, 270],
    visitSeconds: { still: [13, 20], moving: [8, 13] },
    distance: { still: [9, 10.5], moving: [12, 16] },
    nearest: 5.8,
    surfaceRoom: 6,
    courseRoom: 3.6,
    speedJump: 0.45,
    bearing: [0.55, 2.3],
    closingTurn: 0.35,
    waterRoom: 3,
    craftRoom: 30,
    craftNearest: 15,
    headHeight: 0.62,
    minimumHeightOnScreen: 0.023,
    openWaterBeyond: 50,
    riseSeconds: 1.7,
    diveSeconds: 2.2,
    alarmedDiveSeconds: 0.5,
    scale: 1.4,
  };

  /** Share of the surface current that carries things along, matching the lifeboat in dynamics.js. */

  const models = WeirPool.createWildlifeModels();
  const ripples = models.createRipples();
  const count = (kind, column) =>
    FLOCKS.reduce((sum, flock) => sum + (flock.kind === kind ? flock.counts[column] : 0), 0);
  const herds = {
    swan: models.createSwans(count("swan", 0) + count("swan", 1)),
    drake: models.createDrakes(count("duck", 0)),
    hen: models.createHens(count("duck", 1)),
    seal: models.createSeal(),
  };
  for (const { mesh } of herds.swan)
    for (let slot = 0; slot < mesh.count; slot++) mesh.setColorAt(slot, new THREE.Color(0xffffff));
  const group = new THREE.Group();
  group.name = "wildlife";
  group.add(
    ripples.mesh,
    ...Object.values(herds)
      .flat()
      .map(({ mesh }) => mesh),
  );

  const between = (low, high) => lerp(low, high, random());
  const now = { time: 0, dt: 0, boat: null, camera: null };
  /** Every vessel afloat this frame, the lifeboat first. */
  const hulls = [createHull()];
  let hullCount = 1;
  const lastBoat = { x: NaN, z: NaN };
  const flocks = FLOCKS.map(createFlock);
  const birds = flocks.flatMap((flock) => flock.members);
  const seal = {
    phase: "away",
    age: 0,
    calmFor: 0,
    usualSpeed: 0,
    nextChance: 0,
    restUntil: 0,
    isSummoned: false,
    x: 0,
    z: 0,
    heading: 0,
    visitFor: 0,
    diveFor: 1,
    isRolling: true,
    startBearing: 0,
    height: 0,
    headTurn: 0,
    headTilt: 0,
    gazeTurn: 0,
    gazeTilt: 0,
    isWatchingBoat: true,
    nextGaze: 0,
    nextRipple: 0,
  };
  const tally = { sealVisits: 0, longestShove: 0, takeOffs: 0 };

  /* ---------- Water that suits them ---------- */

  /** Describe where animals can swim: clear of land, moorings, the slipway and the weir's rough water. */
  function createHabitat() {
    const WEIR_ROOM = 50;
    /** Metres short of the lifeboat's limit downstream that animals keep. */
    const LIMIT_MARGIN = 6;
    const { SLIPWAY, turbulenceField, weir, locks } = world;
    const LOCK_AREA = { minX: -390, maxX: -210, minZ: -272, maxZ: -100 };

    /** Metres from a point to the weir. */
    const weirDistance = (x, z) => util.closestOnPolyline(x, z, weir).distance;

    /** Metres from a point to the lifeboat station's slipway. */
    function slipwayDistance(x, z) {
      const { along, across, length } = world.slipwayPosition(x, z);
      return Math.hypot(
        Math.max(-along, along - length, 0),
        Math.max(Math.abs(across) - SLIPWAY.width / 2, 0),
      );
    }

    /** Tell whether a point is inside a lock, which is no place to meet a boat. */
    function isInLock(x, z) {
      const { minX, maxX, minZ, maxZ } = LOCK_AREA;
      if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
      return locks.some((outline) => util.pointInPolygon(x, z, outline));
    }

    /** Metres of water an animal has around a point; zero or less where it cannot swim. */
    function room(x, z) {
      if (isInLock(x, z)) return -1;
      let metres = Math.min(
        world.clearance(x, z),
        world.limitRoom(x, z) - LIMIT_MARGIN,
        world.lockPostRoom(x, z),
        world.quayRoom(x, z),
      );
      if (x > -130) metres = Math.min(metres, weirDistance(x, z) - WEIR_ROOM);
      if (Math.hypot(x - SLIPWAY.bottom[0], z - SLIPWAY.bottom[1]) < 45)
        metres = Math.min(metres, slipwayDistance(x, z));
      if (x < -540 && z < -370) metres = Math.min(metres, world.testReachRoom(x, z).distance);
      return metres;
    }

    /** Unit direction in which the room to swim grows fastest. */
    function wayOff(x, z) {
      const dx = room(x + 1, z) - room(x - 1, z);
      const dz = room(x, z + 1) - room(x, z - 1);
      const length = Math.hypot(dx, dz) || 1;
      return { x: dx / length, z: dz / length };
    }

    /** Wave height multiplier at a point, from the map the water is drawn with. */
    function chop(x, z) {
      const { minX, minZ, cell, columns, rows, values } = turbulenceField;
      const column = clamp(Math.floor((x - minX) / cell), 0, columns - 1);
      const row = clamp(Math.floor((z - minZ) / cell), 0, rows - 1);
      return riverFlow.chopAt(x, z, values[(row * columns + column) * 4 + 1]);
    }

    /** Test whether a straight line between two points keeps at least so many metres of room. */
    function isClear(ax, az, bx, bz, needed) {
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let i = 1; i <= steps; i++)
        if (room(lerp(ax, bx, i / steps), lerp(az, bz, i / steps)) < needed) return false;
      return true;
    }

    return { swimRoom: room, wayOffBank: wayOff, chopAt: chop, isClearWay: isClear };
  }

  /** Move a point off the bank until it has the room asked for. */
  function settle(x, z, needed) {
    for (let i = 0; i < 80 && swimRoom(x, z) < needed; i++) {
      const off = wayOffBank(x, z);
      x += off.x * 0.5;
      z += off.z * 0.5;
    }
    return { x, z };
  }

  /* ---------- Vessels, as animals see them ---------- */

  /** Describe a vessel by a line along its middle and the distance out from that line, in metres. */
  function createHull() {
    return { x: 0, z: 0, heading: 0, speed: 0, sin: 0, cos: 1, halfSpine: 0, radius: 0 };
  }

  /** Copy a vessel's position and size into a slot of the list. */
  function noteHull(slot, { x, z, heading, speed }, { halfLength, halfWidth }) {
    const hull = (hulls[slot] ??= createHull());
    hull.x = x;
    hull.z = z;
    hull.heading = heading;
    hull.speed = speed;
    hull.sin = Math.sin(heading);
    hull.cos = Math.cos(heading);
    hull.radius = halfWidth;
    hull.halfSpine = Math.max(halfLength - halfWidth, 0);
  }

  /** List the vessels that are out on the river this frame. */
  function noteHulls(boat, craft) {
    noteHull(0, boat, LIFEBOAT);
    hullCount = 1;
    for (const vessel of craft) if (vessel.isPresent) noteHull(hullCount++, vessel, vessel);
  }

  /** Metres from a point to one vessel, some seconds from now if it holds its course. */
  function distanceTo(hull, x, z, seconds = 0) {
    const [dx, dz] = [x - hull.x, z - hull.z];
    const along = dx * hull.sin + dz * hull.cos - hull.speed * seconds;
    const across = dx * hull.cos - dz * hull.sin;
    return Math.hypot(Math.max(Math.abs(along) - hull.halfSpine, 0), across) - hull.radius;
  }

  /** Metres from a point to the nearest vessel, some seconds from now if they hold their courses. */
  function hullDistance(x, z, seconds = 0) {
    let nearest = Infinity;
    for (let i = 0; i < hullCount; i++)
      nearest = Math.min(nearest, distanceTo(hulls[i], x, z, seconds));
    return nearest;
  }

  /** Metres from a point to the nearest vessel other than the lifeboat, some seconds from now. */
  function craftDistance(x, z, seconds = 0) {
    let nearest = Infinity;
    for (let i = 1; i < hullCount; i++)
      nearest = Math.min(nearest, distanceTo(hulls[i], x, z, seconds));
    return nearest;
  }

  /**
   * Judge how a vessel will pass a point.
   * @returns {{seconds: number, miss: number}} Time until it draws level, infinite if it is going away, and
   *   how far off the side of the hull will be.
   */
  function passing(hull, x, z) {
    const ahead = ((x - hull.x) * hull.sin + (z - hull.z) * hull.cos) * Math.sign(hull.speed);
    const across = (x - hull.x) * hull.cos - (z - hull.z) * hull.sin;
    return {
      seconds: ahead > -hull.halfSpine ? Math.max(ahead, 0) / Math.abs(hull.speed) : Infinity,
      miss: Math.abs(across) - hull.radius,
    };
  }

  /** Bearing of a point from the lifeboat's bow, positive to port. */
  const bearingFromBow = (x, z) =>
    wrapAngle(Math.atan2(x - now.boat.x, z - now.boat.z) - now.boat.heading);

  /** Tell whether the lifeboat has been moved to a new place rather than driven there. */
  function hasBoatJumped() {
    const { boat, dt } = now;
    const moved = Math.hypot(boat.x - lastBoat.x, boat.z - lastBoat.z);
    Object.assign(lastBoat, { x: boat.x, z: boat.z });
    return !(moved < 2 + Math.abs(boat.speed) * dt * 2);
  }

  /* ---------- Flocks ---------- */

  /** Create a flock with its members scattered round its starting place, deferring exact settling for unloaded reaches. */
  function createFlock({ kind, x, z, counts: [first, second] }) {
    const nature = BIRDS[kind];
    const reachId = reaches.at(x, z)?.id ?? "weir";
    const isSettled = world.isReachReady(reachId);
    const anchor = isSettled ? settle(x, z, 2.6) : { x, z };
    const flock = {
      kind,
      reachId,
      origin: { x, z },
      isSettled,
      anchor,
      movesOnAt: between(20, 70),
      fliesAgainAt: 0,
      members: [],
    };
    for (let i = 0; i < first + second; i++) {
      const isSecond = i >= first;
      const isCygnet = kind === "swan" && isSecond;
      const angle = (i / (first + second)) * Math.PI * 2 + random();
      const rawX = flock.anchor.x + Math.sin(angle) * nature.flockSpread * 0.55;
      const rawZ = flock.anchor.z + Math.cos(angle) * nature.flockSpread * 0.55;
      const spot = isSettled ? settle(rawX, rawZ, nature.bankRoom + 0.2) : { x: rawX, z: rawZ };
      const size = isCygnet ? between(0.8, 0.86) : between(0.95, 1.05);
      flock.members.push({
        flock,
        nature,
        models: kind === "swan" ? herds.swan : isSecond ? herds.hen : herds.drake,
        tint: new THREE.Color(isCygnet ? 0x8d8276 : 0xffffff),
        size,
        x: spot.x,
        y: 0,
        z: spot.z,
        heading: random() * Math.PI * 2,
        speed: 0,
        goal: { ...spot, until: between(0, 8) },
        act: { kind: "none", until: between(2, 14) },
        escape: { heading: 0, until: 0, isRush: false },
        flight: null,
        threat: null,
        isDetailed: false,
        beat: random() * 6,
        phase: random() * 6,
        headTurn: 0,
        rippleRoom: 0,
        underUntil: 0,
        sunk: 0,
        pose: { alert: 0, dip: 0, upend: 0, spread: 0, rear: 0, look: 0 },
      });
    }
    return flock;
  }

  /** Move a bird if there is water there and it takes it no nearer the hull than it may go. */
  function tryMove(bird, x, z) {
    const { bankRoom, hullGap } = bird.nature;
    const room = swimRoom(x, z);
    if (room < bankRoom && room <= swimRoom(bird.x, bird.z)) return false;
    const gap = hullDistance(x, z);
    if (gap < hullGap && gap < hullDistance(bird.x, bird.z)) return false;
    bird.x = x;
    bird.z = z;
    return true;
  }

  /** Find the nearest open water to a point that is a given distance from the hull, or nothing if there is none close. */
  function nearestRefuge(x, z, needed, gap, reach) {
    let nearest = hulls[0];
    for (let i = 1; i < hullCount; i++)
      if (distanceTo(hulls[i], x, z) < distanceTo(nearest, x, z)) nearest = hulls[i];
    for (let radius = 0.25; radius <= reach; radius += Math.max(0.25, radius * 0.12)) {
      const start = Math.atan2(x - nearest.x, z - nearest.z);
      for (let i = 0; i < 24; i++) {
        const angle = start + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
        const [px, pz] = [x + Math.sin(angle) * radius, z + Math.cos(angle) * radius];
        if (swimRoom(px, pz) >= needed && hullDistance(px, pz) >= gap) return { x: px, z: pz };
      }
    }
    return null;
  }

  /** Get birds out from under a lifeboat that has just been put down among them. */
  function scatterFromJump() {
    for (const bird of birds) {
      if (bird.flight || hullDistance(bird.x, bird.z) > 8) continue;
      const refuge = nearestRefuge(bird.x, bird.z, bird.nature.bankRoom + 0.3, 10, 90);
      if (refuge) Object.assign(bird, refuge, { speed: 0, goal: { ...refuge, until: 0 } });
    }
  }

  /** Let a flock drift along the bank now and then, and follow its members if they have been driven off. */
  function moveFlockOn(flock) {
    if (now.time < flock.movesOnAt) return;
    flock.movesOnAt = now.time + between(35, 90);
    const { anchor, members } = flock;
    const strays = members.filter((bird) => Math.hypot(bird.x - anchor.x, bird.z - anchor.z) > 14);
    if (strays.length * 2 >= members.length)
      Object.assign(anchor, settle(strays[0].x, strays[0].z, 2));
    for (let i = 0; i < 8; i++) {
      const angle = random() * Math.PI * 2;
      const reach = between(4, 12);
      const [x, z] = [anchor.x + Math.sin(angle) * reach, anchor.z + Math.cos(angle) * reach];
      const room = swimRoom(x, z);
      if (room < 2 || room > 6 || !isClearWay(anchor.x, anchor.z, x, z, 1.2)) continue;
      Object.assign(anchor, { x, z });
      return;
    }
  }

  /** Choose somewhere near the flock for a bird to paddle to, or near itself if it cannot swim straight there. */
  function chooseGoal(bird) {
    const { flock, nature } = bird;
    bird.goal.until = now.time + between(9, 26);
    for (let i = 0; i < 10; i++) {
      const centre = i < 6 ? flock.anchor : bird;
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * nature.flockSpread;
      const [x, z] = [centre.x + Math.sin(angle) * reach, centre.z + Math.cos(angle) * reach];
      if (!isClearWay(bird.x, bird.z, x, z, nature.bankRoom + 0.2)) continue;
      Object.assign(bird.goal, { x, z });
      return;
    }
    Object.assign(bird.goal, { x: bird.x, z: bird.z });
  }

  /** Choose what a calm bird does next: feed, look about, or rear up and flap. */
  function chooseAct(bird) {
    const { act, nature, pose } = bird;
    if (act.kind !== "none") {
      act.kind = "none";
      act.until = now.time + between(3, 16);
      return;
    }
    const roll = random();
    pose.look = between(-1, 1);
    if (roll < nature.upendShare)
      Object.assign(act, { kind: "upend", until: now.time + between(3.5, 7) });
    else if (roll < 0.68) Object.assign(act, { kind: "dip", until: now.time + between(1.6, 4) });
    else if (roll < 0.94) Object.assign(act, { kind: "look", until: now.time + between(1.5, 4) });
    else Object.assign(act, { kind: "rear", until: now.time + 1.7 });
  }

  /* ---------- Swimming ---------- */

  /** Turn towards a heading and paddle, keeping off the bank ahead. */
  function swim(bird, heading, speed, turnRate) {
    const { dt } = now;
    const { bankRoom } = bird.nature;
    const reach = 0.8 + speed * 0.5;
    const [aheadX, aheadZ] = [
      bird.x + Math.sin(heading) * reach,
      bird.z + Math.cos(heading) * reach,
    ];
    if (speed > 0.05 && swimRoom(aheadX, aheadZ) < bankRoom + 0.15) {
      const off = wayOffBank(bird.x, bird.z);
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      const into = Math.min(0, sin * off.x + cos * off.z) - 0.25;
      heading = Math.atan2(sin - off.x * into, cos - off.z * into);
    }
    const turn = wrapAngle(heading - bird.heading);
    if (speed > 0.02) bird.heading += clamp(turn, -turnRate * dt, turnRate * dt);
    bird.speed = damp(bird.speed, speed * Math.max(0.25, Math.cos(turn)), 2.5 + speed, dt);
    const [x, z] = [
      bird.x + Math.sin(bird.heading) * bird.speed * dt,
      bird.z + Math.cos(bird.heading) * bird.speed * dt,
    ];
    if (!tryMove(bird, x, z)) bird.speed *= Math.exp(-6 * dt);
  }

  /** Paddle about calmly with the flock, feeding now and then. */
  function idle(bird) {
    const { act, goal, nature, phase } = bird;
    if (now.time > act.until) chooseAct(bird);
    if (now.time > goal.until) chooseGoal(bird);
    const [dx, dz] = [goal.x - bird.x, goal.z - bird.z];
    const distance = Math.hypot(dx, dz);
    const isStill = distance < 0.4 || ["upend", "rear"].includes(act.kind);
    const pace = nature.idleSpeed * clamp(distance / 4, 0.7, 2.4) * (act.kind === "dip" ? 0.3 : 1);
    if (isStill) swim(bird, bird.heading + Math.sin(now.time * 0.3 + phase) * 0.3, 0.03, 0.12);
    else swim(bird, Math.atan2(dx, dz), pace, 0.9);
  }

  /** Pick the direction that will leave a bird farthest from the hull over the next couple of seconds. */
  function chooseEscape(bird, speed) {
    const { nature } = bird;
    let best = { score: -Infinity, gap: 0, heading: bird.heading };
    for (let i = 0; i < 16; i++) {
      const heading = (i / 16) * Math.PI * 2;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      let gap = Infinity;
      let score = Math.cos(heading - bird.heading) * 0.5;
      for (const seconds of [0.4, 0.8, 1.3, 2, 2.8]) {
        const [x, z] = [bird.x + sin * speed * seconds, bird.z + cos * speed * seconds];
        if (swimRoom(x, z) < nature.bankRoom) {
          score -= 5 / seconds;
          break;
        }
        gap = Math.min(gap, hullDistance(x, z, seconds));
      }
      if (gap === Infinity) gap = -1;
      score += Math.min(gap, 14);
      if (score > best.score) best = { score, gap, heading };
    }
    return best;
  }

  /** Find the nearest vessel that is close enough, and coming close enough, to worry a bird, if there is one. */
  function findThreat({ x, z, nature }) {
    const { alarmBase, alarmPerSpeed, alarmLimit } = nature;
    let threat = null;
    let nearest = Infinity;
    for (let i = 0; i < hullCount; i++) {
      const hull = hulls[i];
      const distance = distanceTo(hull, x, z);
      const speed = Math.abs(hull.speed);
      if (distance > Math.min(alarmBase + alarmPerSpeed * speed, alarmLimit)) continue;
      const isComing = speed > 0.5 && passing(hull, x, z).seconds < Infinity;
      if (distance >= nearest || (distance > alarmBase * 0.7 && !isComing)) continue;
      nearest = distance;
      threat = hull;
    }
    return threat;
  }

  /** Get out of a vessel's way: paddle, rush over the water with wings beating, or take off. */
  function flee(bird) {
    const { nature, escape, act, threat } = bird;
    act.kind = "none";
    act.until = now.time + between(2, 6);
    if (now.time > escape.until) {
      const speed = Math.abs(threat.speed);
      const { seconds, miss } = passing(threat, bird.x, bird.z);
      const isRush = speed > RUSH.boatSpeed && miss < RUSH.passWithin && seconds < RUSH.seconds;
      const isFlight =
        bird.flock.kind === "duck" &&
        speed > FLIGHT.boatSpeed &&
        miss < FLIGHT.passWithin &&
        seconds < FLIGHT.seconds;
      if (isFlight && startleFlock(bird.flock) && bird.flight) return;
      escape.isRush = isRush;
      escape.heading = chooseEscape(bird, isRush ? nature.rushSpeed : nature.hurrySpeed).heading;
      escape.until = now.time + 0.3;
    }
    swim(
      bird,
      escape.heading,
      escape.isRush ? nature.rushSpeed : nature.hurrySpeed,
      escape.isRush ? 7 : 2.4,
    );
    bird.goal.until = Math.min(bird.goal.until, now.time + 3);
  }

  /** How a duck that is about to be run over ducks under: for how long, and how far off the hull it comes up. */
  const DUCKING = { from: 0.3, seconds: 0.9, clearOf: 2.5, depth: 0.45 };

  /** Keep a duck that has gone under there until the hull is clear, then let it bob up. */
  function comeUp(bird) {
    if (now.time < bird.underUntil) return;
    if (bird.sunk === 1) {
      if (!bird.flight && hullDistance(bird.x, bird.z) < DUCKING.clearOf) return;
      splash(bird, 1.1, 0.7);
    }
    bird.sunk = Math.max(0, bird.sunk - now.dt * 4);
  }

  /** As a last resort, slide a bird aside so that the hull cannot run through it. A duck with far to go does so under water. */
  function giveWayToHull(bird) {
    const { hullGap, bankRoom } = bird.nature;
    if (hullDistance(bird.x, bird.z) >= hullGap) return;
    const refuge =
      nearestRefuge(bird.x, bird.z, bankRoom, hullGap, 12) ??
      nearestRefuge(bird.x, bird.z, bankRoom, hullGap, 60);
    if (!refuge) return;
    const shove = Math.hypot(refuge.x - bird.x, refuge.z - bird.z);
    if (bird.flock.kind === "duck" && bird.sunk === 0 && shove > DUCKING.from) {
      splash(bird, 1.3, 0.9);
      bird.sunk = 1;
      bird.underUntil = now.time + DUCKING.seconds;
    }
    if (bird.sunk < 1) tally.longestShove = Math.max(tally.longestShove, shove);
    Object.assign(bird, refuge);
  }

  /** Ease apart birds that are too close together. */
  function keepApart() {
    for (let i = 0; i < birds.length; i++) {
      for (let j = i + 1; j < birds.length; j++) {
        const [a, b] = [birds[i], birds[j]];
        if (a.flight || b.flight) continue;
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const needed = a.nature.bodyRadius + b.nature.bodyRadius;
        const distance = Math.hypot(dx, dz);
        if (distance > needed) continue;
        const step = (Math.min(needed - distance, 0.5) * 1.6 * now.dt) / (distance || 1);
        tryMove(a, a.x - dx * step, a.z - dz * step);
        tryMove(b, b.x + dx * step, b.z + dz * step);
      }
    }
  }

  /* ---------- Flying ---------- */

  /** Test whether a duck flying straight in a direction stays clear of every vessel's course. */
  function isFlightClearOfBoat(x, z, sin, cos) {
    for (let seconds = 0.5; seconds < 8; seconds += 0.5) {
      const flown = Math.max(0, seconds - 0.5) * FLIGHT.speed * 0.9;
      if (hullDistance(x + sin * flown, z + cos * flown, seconds) < FLIGHT.boatRoom * 0.6)
        return false;
    }
    return true;
  }

  /** Find quiet water near a bank that can be reached by flying straight there over open water. */
  function chooseLanding(flock, { x, z }) {
    let best = null;
    for (let i = 0; i < 40; i++) {
      const heading = (i / 40) * Math.PI * 2;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      let isBoatClear;
      for (let reach = 2; reach <= FLIGHT.longest; reach += 2) {
        const [px, pz] = [x + sin * reach, z + cos * reach];
        const room = swimRoom(px, pz);
        if (room < (reach < 8 ? 0.6 : 1.8)) break;
        if (reach < FLIGHT.shortest || reach % 6 || room < 2 || room > 7) continue;
        isBoatClear ??= isFlightClearOfBoat(x, z, sin, cos);
        if (!isBoatClear) break;
        if (flocks.some(({ anchor }) => Math.hypot(anchor.x - px, anchor.z - pz) < 18)) continue;
        const { seconds, miss } = passing(hulls[0], px, pz);
        const score =
          Math.min(hullDistance(px, pz), 90) * 0.5 +
          (seconds === Infinity ? 45 : Math.min(miss, 25)) +
          random() * 12;
        if (!best || score > best.score) best = { x: px, z: pz, score };
      }
    }
    if (best) Object.assign(flock.anchor, { x: best.x, z: best.z });
    return best;
  }

  /**
   * Give a flock of ducks the chance to take off together.
   * @returns {boolean} Whether any of them did.
   */
  function startleFlock(flock) {
    if (now.time < flock.fliesAgainAt) return false;
    flock.fliesAgainAt = now.time + (random() < FLIGHT.chance ? FLIGHT.restSeconds : 6);
    if (flock.fliesAgainAt < now.time + FLIGHT.restSeconds) return false;
    const landing = chooseLanding(flock, flock.members[0]);
    if (!landing) return false;
    flock.movesOnAt = now.time + between(40, 90);
    return flock.members.map((bird) => takeOff(bird, landing)).some(Boolean);
  }

  /** Send a duck up towards a landing place, if it has a clear run to a spot there. */
  function takeOff(bird, landing) {
    for (let i = 0; i < 6; i++) {
      const [x, z] = [landing.x + between(-3, 3), landing.z + between(-3, 3)];
      if (swimRoom(x, z) < 1 || !isClearWay(bird.x, bird.z, x, z, 0.6)) continue;
      const length = Math.hypot(x - bird.x, z - bird.z);
      const [dirX, dirZ] = [(x - bird.x) / length, (z - bird.z) / length];
      if (!isFlightClearOfBoat(bird.x, bird.z, dirX, dirZ)) continue;
      bird.flight = { dirX, dirZ, length, flown: 0, delay: random() * 0.45, climb: 0 };
      tally.takeOffs++;
      return true;
    }
    return false;
  }

  /** Carry a duck along its flight, low over the water, and set it down at the end. */
  function fly(bird) {
    const { dt } = now;
    const { flight } = bird;
    flight.delay -= dt;
    if (flight.delay > 0) return;
    if (!flight.flown) splash(bird, 1.5, 0.75);
    const left = flight.length - flight.flown;
    const fastest = Math.min(FLIGHT.speed, Math.sqrt(2 * FLIGHT.braking * Math.max(left, 0)) + 0.8);
    bird.speed = Math.min(bird.speed + FLIGHT.acceleration * dt, fastest);
    const step = Math.min(bird.speed * dt, left);
    flight.flown += step;
    bird.x += flight.dirX * step;
    bird.z += flight.dirZ * step;
    const heading = Math.atan2(flight.dirX, flight.dirZ);
    bird.heading += wrapAngle(heading - bird.heading) * (1 - Math.exp(-7 * dt));
    const overBoat = hullDistance(bird.x, bird.z) < 3 ? 2.6 : 0;
    const wanted = Math.min(FLIGHT.height, 0.25 + flight.flown * 0.4, left * 0.2) + overBoat;
    flight.climb = damp(flight.climb, wanted, 5, dt);
    if (left - step > 0.01) return;
    bird.flight = null;
    bird.speed = 1.2;
    bird.pose.alert = 1;
    Object.assign(bird.goal, { x: bird.x, z: bird.z, until: now.time + between(2, 8) });
    splash(bird, 1.6, 0.8);
  }

  /* ---------- Posing birds ---------- */

  /** Spread a ring over the water at a point. */
  const splash = ({ x, z }, radius, strength, seconds = 2.4, delay = 0) =>
    ripples.spread({ x, z, time: now.time + delay, radius, seconds, strength, chop: chopAt(x, z) });

  /** Leave a trail of small ripples behind a swimming bird. */
  function trailRipples(bird) {
    const { radius, seconds, strength, spacing } = bird.nature.ripple;
    if (bird.flight || bird.sunk > 0 || bird.speed < 0.08) return;
    bird.rippleRoom -= bird.speed * now.dt;
    if (bird.rippleRoom > 0) return;
    const haste = smoothstep(0.2, 1.5, bird.speed);
    bird.rippleRoom = spacing * (1 + smoothstep(1.5, 5, bird.speed) * 1.5);
    splash(bird, radius * (0.7 + haste * 0.5), strength * (0.45 + haste * 0.8), seconds);
  }

  /** Ease a bird's pose towards what it is doing. */
  function easePose(bird, isWorried) {
    const { pose, act, flight, escape } = bird;
    const { dt } = now;
    const isAirborne = Boolean(flight && flight.delay <= 0);
    const isRushing = isWorried && escape.isRush && !flight;
    const isRearing = act.kind === "rear" && !isWorried;
    const ease = (name, target, rate) => (pose[name] = damp(pose[name], target, rate, dt));
    ease("alert", isWorried || flight ? 1 : act.kind === "look" ? 0.6 : 0, 4);
    ease("dip", act.kind === "dip" && !isWorried ? 1 : 0, 4);
    ease("upend", act.kind === "upend" && !isWorried ? 1 : 0, isWorried ? 8 : 3);
    ease("spread", isAirborne || isRushing || isRearing ? 1 : 0, isAirborne ? 14 : 7);
    ease("rear", isRearing ? 1 : 0, 5);
    const watching = isWorried ? wrapAngle(bearingTo(bird, bird.threat) - bird.heading) * 0.5 : 0;
    const look = act.kind === "look" ? pose.look * 1.2 : watching;
    bird.headTurn = damp(bird.headTurn, clamp(look, -1.1, 1.1), 4, dt);
    if (pose.spread > 0.02) bird.beat += dt * bird.nature.beatsPerSecond * Math.PI * 2;
  }

  /** Direction from one thing to another, as a heading. */
  const bearingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

  /** Write the curve of an animal's neck, blended from named poses, and the turn of its head. */
  function writeNeck(herd, slot, blends, tilt, turn) {
    const { necks } = herd.layout;
    for (let i = 0; i < 6; i++) {
      let value = necks.rest[i];
      for (const name in blends) value = lerp(value, necks[name][i], blends[name]);
      if (i < 4) herd.neckBend[slot * 4 + i] = value;
      else herd.headPose[slot * 4 + i - 4] = value;
    }
    herd.headPose[slot * 4 + 2] = tilt;
    herd.headPose[slot * 4 + 3] = turn;
  }

  const neckBlends = { alert: 0, dip: 0, flight: 0 };
  const placement = new THREE.Object3D();
  placement.rotation.order = "YXZ";

  /** Draw a bird in a slot of a herd. */
  function drawBird(bird, herd, slot) {
    const { pose, flight, size, nature } = bird;
    const chop = chopAt(bird.x, bird.z);
    const reach = nature.bodyRadius * 0.7;
    const [sin, cos] = [Math.sin(bird.heading), Math.cos(bird.heading)];
    const waveAt = (along, across) =>
      world.waveHeight(
        bird.x + sin * along + cos * across,
        bird.z + cos * along - sin * across,
        now.time,
        chop,
      );
    const afloat = 1 - clamp((flight?.climb ?? 0) * 4, 0, 1);
    const [bow, stern] = [waveAt(reach, 0), waveAt(-reach, 0)];
    const isAirborne = Boolean(flight && flight.delay <= 0);
    const lift = isAirborne
      ? flight.climb
      : bird.speed > 1.6
        ? smoothstep(1.6, 4, bird.speed) * reach * 0.25
        : 0;
    const climbing = isAirborne ? clamp((bird.speed - FLIGHT.speed) * 0.045, -0.5, 0) : 0;
    const beating = Math.sin(bird.beat);
    bird.y =
      ((bow + stern) / 2) * afloat +
      lift -
      beating * 0.02 * pose.spread * afloat -
      bird.sunk * DUCKING.depth;
    placement.position.set(bird.x, bird.y + pose.rear * reach * 0.35, bird.z);
    placement.rotation.set(
      ((stern - bow) / (2 * reach)) * afloat +
        pose.upend * (1.32 + Math.sin(now.time * 2.6 + bird.phase) * 0.07) -
        pose.rear * 0.85 +
        climbing,
      bird.heading,
      ((waveAt(0, -reach) - waveAt(0, reach)) / (2 * reach)) * -afloat +
        Math.sin(now.time * 1.3 + bird.phase) * 0.02,
    );
    placement.scale.setScalar(size);
    placement.updateMatrix();
    herd.mesh.setMatrixAt(slot, placement.matrix);
    if (herd.mesh.instanceColor) herd.mesh.setColorAt(slot, bird.tint);
    neckBlends.alert = pose.alert;
    neckBlends.dip = pose.dip;
    neckBlends.flight = Math.max(pose.upend, isAirborne ? pose.spread : 0);
    const nibble = Math.sin(now.time * 5 + bird.phase) * 0.12 * pose.dip;
    writeNeck(
      herd,
      slot,
      neckBlends,
      -0.1 * (1 - pose.spread) - pose.dip * 1.25 + nibble + pose.rear * 0.5 - climbing * 0.8,
      bird.headTurn * (1 - pose.dip) * (1 - pose.upend),
    );
    const angle = 0.18 + beating * 0.75;
    herd.wingPose.set([pose.spread, angle, angle * 0.6 + Math.sin(bird.beat - 1) * 0.55], slot * 3);
  }

  const birdHerds = [...herds.swan, ...herds.drake, ...herds.hen];
  const frustum = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const outline = new THREE.Sphere();

  /** Choose the level of detail for a bird so far from the camera, keeping what it has if it is borderline. */
  function chooseDetail(bird, distance) {
    const lens = now.camera.projectionMatrix.elements[5];
    const share = (bird.nature.height * bird.size * lens) / (2 * Math.max(distance, 0.1));
    bird.isDetailed = share > (bird.isDetailed ? FULL_DETAIL.until : FULL_DETAIL.from);
    return bird.models[bird.isDetailed ? 0 : 1];
  }

  /** Draw every bird that is near enough to the camera and in the picture, allowing for reflections just inside its edge. */
  function drawBirds() {
    const { camera } = now;
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewMatrix);
    for (const herd of birdHerds) herd.drawn = 0;
    for (const bird of birds) {
      if (bird.sunk === 1) continue;
      const height = bird.flight?.climb ?? 0;
      outline.center.set(bird.x, height, bird.z);
      outline.radius = 1.6 + height * 2;
      const distance = outline.center.distanceTo(camera.position);
      if (distance < RIPPLES_WITHIN) trailRipples(bird);
      if (distance > DRAWN_WITHIN || !frustum.intersectsSphere(outline)) continue;
      const herd = chooseDetail(bird, distance);
      drawBird(bird, herd, herd.drawn++);
    }
    for (const herd of birdHerds) {
      herd.commit(herd.drawn);
      if (herd.mesh.instanceColor) herd.mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Decide what a bird does this frame. */
  function updateBird(bird) {
    bird.threat = bird.flight ? null : findThreat(bird);
    const isWorried = bird.threat !== null;
    if (bird.flight) fly(bird);
    else if (isWorried) flee(bird);
    else idle(bird);
    if (!bird.flight) giveWayToHull(bird);
    if (bird.sunk > 0) comeUp(bird);
    easePose(bird, isWorried);
  }

  /* ---------- Seal ---------- */

  const sightline = new THREE.Vector3();

  /** Test whether banks, moored boats or the lifeboat itself hide a point just above the water from the camera. */
  function isHidden(x, z) {
    const { boat, camera } = now;
    const eye = camera.position;
    const range = Math.hypot(x - eye.x, z - eye.z);
    for (let along = 5; along < range; along += 1.5) {
      const t = along / range;
      const height = lerp(eye.y, 0.2, t);
      const [px, pz] = [lerp(eye.x, x, t), lerp(eye.z, z, t)];
      if (height < 3 && world.clearance(px, pz) < -0.4) return true;
      if (height < 1.7 && Math.hypot(px - boat.x, pz - boat.z) < 2.8) return true;
    }
    return false;
  }

  /**
   * Test whether a seal's head at a point would be comfortably in the picture and large enough to make out.
   * If so, its place in the picture is left in sightline.
   */
  function isInView(x, z) {
    const { camera } = now;
    const distance = camera.position.distanceTo(sightline.set(x, 0.2, z));
    const height = (SEAL.headHeight * camera.projectionMatrix.elements[5]) / (2 * distance);
    if (height < SEAL.minimumHeightOnScreen) return false;
    sightline.project(camera);
    if (Math.abs(sightline.z) > 1 || Math.abs(sightline.x) > 0.8 || Math.abs(sightline.y) > 0.75)
      return false;
    return !isHidden(x, z);
  }

  /** Metres between the side of the lifeboat's hull and a point, once the boat has drawn level with it on its present heading. */
  const roomBesideCourse = (x, z) =>
    Math.abs((x - now.boat.x) * hulls[0].cos - (z - now.boat.z) * hulls[0].sin) - hulls[0].radius;

  /** Pick a value from one of the seal's ranges to suit the lifeboat's speed. */
  function suitSpeed({ still, moving }) {
    const haste = clamp(Math.abs(now.boat.speed) / SEAL.calmSpeed, 0, 1);
    return between(lerp(still[0], moving[0], haste), lerp(still[1], moving[1], haste));
  }

  /** Metres of open water behind a point as the camera sees it, up to a limit. Banks closer than that are mirrored round the seal. */
  function openWaterBehind(x, z) {
    const eye = now.camera.position;
    const range = Math.hypot(x - eye.x, z - eye.z) || 1;
    for (let beyond = 3; beyond < SEAL.openWaterBeyond; beyond += 3)
      if (
        world.clearance(x + ((x - eye.x) / range) * beyond, z + ((z - eye.z) / range) * beyond) < 0
      )
        return beyond;
    return SEAL.openWaterBeyond;
  }

  /** Score how hard the seal would be to notice at a point that isInView has just placed in sightline; lower is better. */
  function awkwardnessAt(x, z) {
    const eye = now.camera.position;
    const offCentre = Math.abs(sightline.x);
    const framing = Math.max(0.35 - offCentre, 0) + Math.max(offCentre - 0.62, 0);
    const clutter = 1 - openWaterBehind(x, z) / SEAL.openWaterBeyond;
    return Math.hypot(x - eye.x, z - eye.z) + framing * 14 + clutter * 3;
  }

  /** Look for the place off one side of the lifeboat's course where the seal would be easiest to see. */
  function findSealSpot() {
    const { boat } = now;
    let best = null;
    for (let i = 0; i < 40; i++) {
      const bearing = between(...SEAL.bearing) * (random() < 0.5 ? -1 : 1);
      const distance = suitSpeed(SEAL.distance);
      const x = boat.x + Math.sin(boat.heading + bearing) * distance;
      const z = boat.z + Math.cos(boat.heading + bearing) * distance;
      if (roomBesideCourse(x, z) < SEAL.surfaceRoom) continue;
      if (swimRoom(x, z) < SEAL.waterRoom || !isInView(x, z)) continue;
      if (birds.some((bird) => Math.hypot(bird.x - x, bird.z - z) < 4)) continue;
      if ([0, 5, 10].some((seconds) => craftDistance(x, z, seconds) < SEAL.craftRoom)) continue;
      const awkwardness = awkwardnessAt(x, z);
      if (!best || awkwardness < best.awkwardness) best = { x, z, bearing, awkwardness };
    }
    return best;
  }

  /** Bring the seal up if there is a good place for it. */
  function surfaceSeal() {
    const spot = findSealSpot();
    if (!spot) return;
    Object.assign(seal, {
      phase: "rising",
      age: 0,
      x: spot.x,
      z: spot.z,
      startBearing: spot.bearing,
      heading: bearingTo(spot, now.boat) + between(-0.7, 0.7),
      visitFor: suitSpeed(SEAL.visitSeconds),
      isSummoned: false,
      height: 0,
      headTurn: 0,
      headTilt: 0.6,
      isWatchingBoat: true,
      nextGaze: now.time + between(2.5, 4.5),
    });
    tally.sealVisits++;
    splash(seal, 1.4, 0.45, 3, 0.7);
  }

  /** Send the seal under: at leisure, or in a hurry if it has been alarmed. */
  function diveSeal(isAlarm) {
    Object.assign(seal, {
      phase: "diving",
      age: 0,
      diveFor: isAlarm ? SEAL.alarmedDiveSeconds : SEAL.diveSeconds,
      isRolling: !isAlarm && random() < 0.6,
    });
    const delay = seal.diveFor * 0.55;
    splash(seal, isAlarm ? 2.6 : 2, isAlarm ? 0.85 : 0.6, 4.5, delay);
    splash(seal, isAlarm ? 1.8 : 1.3, 0.5, 4, delay + 0.5);
  }

  /** Tell whether the lifeboat is going too fast for the seal, or has just changed speed sharply. */
  const isSealWary = () =>
    Math.abs(now.boat.speed) >= SEAL.calmSpeed ||
    Math.abs(now.boat.speed - seal.usualSpeed) > SEAL.speedJump;

  /** Tell whether the lifeboat or another vessel has given the seal a reason to leave. */
  function isSealAlarmed() {
    const bearing = bearingFromBow(seal.x, seal.z);
    return (
      isSealWary() ||
      distanceTo(hulls[0], seal.x, seal.z) < SEAL.nearest ||
      craftDistance(seal.x, seal.z) < SEAL.craftNearest ||
      (Math.abs(bearing) < Math.PI / 2 && roomBesideCourse(seal.x, seal.z) < SEAL.courseRoom) ||
      Math.abs(bearing) < Math.abs(seal.startBearing) - SEAL.closingTurn
    );
  }

  /** Decide whether the seal comes up, now that the river is quiet. */
  function awaitSeal() {
    if (isSealWary()) return;
    if (seal.isSummoned) return surfaceSeal();
    if (seal.calmFor < SEAL.calmSeconds || now.time < seal.restUntil) return;
    if (now.time < seal.nextChance) return;
    seal.nextChance = now.time + SEAL.chanceEvery;
    if (random() < SEAL.chance) surfaceSeal();
  }

  /** Turn the seal's head to watch the boat, with glances up and down the river. */
  function lookAround() {
    const { dt, time } = now;
    if (time > seal.nextGaze) {
      seal.isWatchingBoat = !seal.isWatchingBoat;
      seal.nextGaze = time + (seal.isWatchingBoat ? between(3, 6) : between(1.3, 2.8));
      seal.gazeTurn = between(0.6, 1.3) * (random() < 0.5 ? -1 : 1);
      seal.gazeTilt = between(-0.05, 0.22);
    }
    const toBoat = wrapAngle(bearingTo(seal, now.boat) - seal.heading);
    const turn = seal.isWatchingBoat ? toBoat : seal.gazeTurn;
    seal.headTurn = damp(seal.headTurn, clamp(turn, -1.25, 1.25), 3.2, dt);
    seal.headTilt = damp(seal.headTilt, seal.isWatchingBoat ? 0.08 : seal.gazeTilt, 2.5, dt);
    seal.heading += clamp(toBoat, -1, 1) * 0.12 * dt;
  }

  /** Let the seal drift with the river at the same rate as the lifeboat, unless that would take it on to the bank. */
  function driftSeal() {
    const current = riverFlow.currentAt(seal.x, seal.z);
    const x = seal.x + current.x * now.dt;
    const z = seal.z + current.z * now.dt;
    if (swimRoom(x, z) < 1) return;
    seal.x = x;
    seal.z = z;
  }

  /** Move the seal through its visit. */
  function updateSeal() {
    const { dt, time, boat } = now;
    seal.calmFor = Math.abs(boat.speed) < SEAL.calmSpeed ? seal.calmFor + dt : 0;
    seal.usualSpeed = damp(seal.usualSpeed, boat.speed, 0.8, dt);
    if (seal.phase === "away") return awaitSeal();
    seal.age += dt;
    driftSeal();
    if (seal.phase !== "diving" && isSealAlarmed()) return diveSeal(true);
    if (seal.phase === "rising") {
      seal.height = smoothstep(0, SEAL.riseSeconds, seal.age);
      seal.headTilt = damp(seal.headTilt, 0.1, 1.6, dt);
      if (seal.age >= SEAL.riseSeconds) Object.assign(seal, { phase: "watching", age: 0 });
    } else if (seal.phase === "watching") {
      lookAround();
      if (time > seal.nextRipple) {
        seal.nextRipple = time + between(1.1, 1.8);
        splash(seal, 1.7, 0.6, 2.6);
        splash(seal, 0.75, 0.9, 1.7);
      }
      if (seal.age > seal.visitFor) diveSeal(false);
    } else if (seal.age >= seal.diveFor) dismissSeal(time);
  }

  /** End the seal's visit. */
  function dismissSeal(time) {
    seal.phase = "away";
    seal.restUntil = time + between(...SEAL.awaySeconds);
  }

  const sealBlends = { sunk: 0, stretched: 0, diving: 0 };

  /** Draw the seal, if it is up. */
  function drawSeal() {
    const herd = herds.seal;
    if (seal.phase === "away") return herd.commit(0);
    const { time } = now;
    const dive = seal.phase === "diving" ? clamp(seal.age / seal.diveFor, 0, 1) : 0;
    const roll = seal.isRolling ? smoothstep(0, 0.6, dive) : 0;
    const sink = seal.isRolling
      ? smoothstep(0.5, 1, dive) * 0.9 - smoothstep(0, 0.45, dive) * 0.09
      : dive * dive * 0.75;
    const glide = roll * 0.7;
    const wave = world.waveHeight(seal.x, seal.z, time, chopAt(seal.x, seal.z));
    const bob = Math.sin(time * 1.15) * 0.018 + Math.sin(time * 0.47) * 0.012;
    placement.position.set(
      seal.x + Math.sin(seal.heading) * glide,
      wave + bob - (1 - seal.height) * 0.5 - sink,
      seal.z + Math.cos(seal.heading) * glide,
    );
    placement.rotation.set(roll * 0.12 - 0.04, seal.heading, Math.sin(time * 0.7) * 0.03);
    placement.scale.setScalar(SEAL.scale);
    placement.updateMatrix();
    herd.mesh.setMatrixAt(0, placement.matrix);
    sealBlends.sunk = 1 - seal.height;
    sealBlends.stretched =
      seal.phase === "watching"
        ? smoothstep(0, 2.5, seal.age) * (0.75 + 0.25 * Math.sin(seal.age * 0.5))
        : 0;
    sealBlends.diving = roll;
    const tilt = seal.isRolling
      ? lerp(seal.headTilt, -1, roll)
      : seal.headTilt + smoothstep(0, 0.6, dive) * 0.7;
    writeNeck(herd, 0, sealBlends, tilt, seal.headTurn * (1 - dive));
    herd.commit(1);
  }

  /* ---------- Frame ---------- */

  const NO_CRAFT = [];

  /**
   * Move and pose the animals for a frame. Call it after the cameras have been updated.
   * @param {object} frame
   * @param {number} frame.time Seconds the scene has run, as used by the water.
   * @param {number} frame.dt Seconds since the last frame; 0 while paused.
   * @param {{x: number, z: number, heading: number, speed: number}} frame.boat The lifeboat.
   * @param {THREE.PerspectiveCamera} frame.camera The camera in use, which decides where the seal can be seen.
   * @param {object[]} [frame.craft] Other craft, as given by createRiverTraffic. Those with isPresent set are avoided,
   *   by their x, z, heading, speed, halfLength and halfWidth.
   */
  function update({ time, dt, boat, camera, craft = NO_CRAFT }) {
    Object.assign(now, { time, dt, boat, camera });
    noteHulls(boat, craft);
    if (hasBoatJumped()) {
      scatterFromJump();
      seal.calmFor = 0;
      if (seal.phase !== "away") dismissSeal(time);
    }
    if (dt > 0) {
      for (const flock of flocks) {
        if (!world.isReachReady(flock.reachId)) continue;
        if (!flock.isSettled) {
          flock.anchor = settle(flock.origin.x, flock.origin.z, 2.6);
          for (const bird of flock.members) {
            const spot = settle(bird.x, bird.z, bird.nature.bankRoom + 0.2);
            bird.x = spot.x;
            bird.z = spot.z;
          }
          flock.isSettled = true;
        }
        moveFlockOn(flock);
      }
      for (const bird of birds) {
        if (world.isReachReady(bird.flock.reachId)) updateBird(bird);
      }
      keepApart();
      updateSeal();
    }
    drawBirds();
    drawSeal();
    ripples.update(time);
  }

  return {
    group,
    update,
    /** Bring the seal up as soon as the lifeboat is slow and there is clear water in view, for development. */
    summonSeal: () => (seal.isSummoned = true),
    /** The live state of the animals, for development and tests. */
    debug: { birds, flocks, seal, tally, herds, hullDistance, craftDistance, swimRoom, SEAL },
  };
};
