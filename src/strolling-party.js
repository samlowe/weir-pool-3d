/*
 * A party of people out by the river, as one moving mesh: those who stroll to and fro along straight lanes and stop at each end to
 * look at the water, and any others standing about. All watch the lifeboat go by and some wave to it. Richmond's riverside, the
 * walk by the weir, Radnor Gardens and Twickenham's Embankment are all peopled this way.
 *
 * Places are given in metres along a straight front, measured from a corner of it, and inland from its line.
 */
WeirPool.strollingParty = (() => {
  /** Metres that the boat moves in a frame if it was put there. */
  const JUMP = 20;
  /** The way that people face to look at the river, measured from along the front and turning inland. */
  const RIVERWARD = -Math.PI / 2;
  const NOTICE = { waving: [45, 75], watching: [0.5, 1] };

  /**
   * Gather a party.
   * @param {object} options
   * @param {string} options.name Name of the mesh.
   * @param {number[]} options.corner Map position [x, z] that places are measured from.
   * @param {number[]} options.along Direction of the front on the map, as [x, z].
   * @param {number} options.middle Metres along the front to the middle of the party.
   * @param {number} options.radius Metres around that middle that everyone stays within.
   * @param {object} options.levels Height in metres of each surface that people are on, by name.
   * @param {object[]} options.strollers Those who stroll: level, lane (metres inland), walk (ends in metres along the front,
   *   cyclesPerSecond, pauseSeconds and startSeconds), scale, waves, and look, torso and extras as bridgePeople.addDressed takes.
   * @param {Function} [options.addOthers] Adds more people, given the party's rig, casts by level, lifeboat, greet(cast, person,
   *   manner) and watchBoat, and returns what moves each, as (time, dt).
   * @param {number} options.seed Seed of the party's own random numbers.
   * @returns {{mesh: THREE.SkinnedMesh, lifeboat: object, update: Function}} The mesh; the boat as last seen from the party; and
   *   update({ time, dt, boat }, isAwake), which follows the boat and moves everyone if the party is awake.
   */
  function create({
    name,
    corner,
    along,
    middle,
    radius,
    levels,
    strollers,
    addOthers = () => [],
    seed,
  }) {
    const { createRig, watch } = WeirPool.figures;
    const { createCast, createStroller, addDressed } = WeirPool.bridgePeople;
    const { createGreeter } = WeirPool.footbridgeGreeting;
    const rig = createRig();
    const random = WeirPool.util.seededRandom(seed);
    const nobodyPassing = { z: Infinity, way: 0 };
    const lifeboat = { position: new THREE.Vector3(), hasJumped: false, isPassingUnder: false };
    const lastPosition = new THREE.Vector3(Infinity, 0, 0);
    const casts = Object.fromEntries(
      Object.entries(levels).map(([level, height]) => {
        const footingAt = () => height;
        return [level, createCast({ rig, footingAt, parapetAt: 0, parapetTopAt: footingAt })];
      }),
    );

    /** Watch the boat while it is near, or otherwise look a way given by a turn. */
    const watchBoat = (person, greeter, turn, dt) =>
      watch(person, lifeboat.position, {
        turn,
        tilt: -0.08,
        range: greeter.state.isEngaged ? 100 : 45,
        dt,
      });

    /** Let a person on a cast's level greet the boat in a manner of their own. */
    const greet = (cast, person, manner) =>
      createGreeter(person, {
        manner,
        random,
        face: cast.face,
        footingUnder: cast.footingUnder,
        walker: nobodyPassing,
      });

    const animations = strollers.map((details, i) => {
      const cast = casts[details.level];
      const person = addDressed(cast, details);
      const greeter = greet(cast, person, {
        notice: details.waves ? NOTICE.waving : NOTICE.watching,
        waves: ["overhead", "broad"],
        bout: [2, 3.6],
        gap: [2, 5],
        isWalking: true,
        turnLimit: 0,
        sight: 2.3,
      });
      return createStroller({
        cast,
        person,
        greeter,
        lifeboat,
        watchBoat,
        seed: i,
        walk: { ...details.walk, ends: details.walk.ends.map((u) => u - middle) },
        lane: details.lane,
        outward: RIVERWARD,
      });
    });
    animations.push(...addOthers({ rig, casts, lifeboat, greet, watchBoat }));

    const mesh = rig.finish(radius);
    const length = Math.hypot(...along);
    const [x, z] = corner.map((from, i) => from + (along[i] / length) * middle);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.atan2(...along);
    mesh.updateMatrix();
    mesh.name = name;
    const mooring = mesh.matrix.clone().invert();

    /** Move everyone. */
    function move(time, dt) {
      for (const animation of animations) animation(time, dt);
      rig.commit();
    }

    /** Follow the boat, noting whether it has been put somewhere new, and move everyone if the party is awake. */
    function update({ time, dt, boat }, isAwake) {
      const { position } = lifeboat;
      position.set(boat.x, boat.y + 0.8, boat.z).applyMatrix4(mooring);
      lifeboat.hasJumped = position.distanceTo(lastPosition) > JUMP;
      lastPosition.copy(position);
      if (isAwake(position)) move(time, dt);
    }

    lifeboat.position.set(-radius * 10, 0, 0);
    move(0, 0);
    return { mesh, lifeboat, update };
  }

  /** How those who wave to the lifeboat go about it, and those who only look at it. */
  const MANNERS = {
    waving: { notice: [45, 75], bout: [2, 3.6], gap: [2, 5] },
    watching: { notice: [0.5, 1], bout: [2, 3.6], gap: [2, 5] },
  };

  /**
   * Stand someone by the river, who shifts their weight, looks about and may wave.
   * @param {object} party What create gives to addOthers. They stand on its level named walk.
   * @param {{x: number, z: number, details: object}} stander Where they are in the party's space, and how they are turned and look,
   *   whether they wave, and optionally the manner of it.
   * @param {number} seed Sets their idle movements apart from others'.
   * @returns {(time: number, dt: number) => void} Moves them.
   */
  function addStander({ casts, lifeboat, greet, watchBoat }, { x, z, details }, seed) {
    const { drift, settle, shiftWeight } = WeirPool.figures;
    const { addDressed, hangHold } = WeirPool.bridgePeople;
    const cast = casts.walk;
    const person = addDressed(cast, details, { x, z, facing: RIVERWARD + details.turned });
    settle(person, { y: 0.937, pitch: 0.03, curve: 0.02 });
    cast.plantFoot(person, 0, 0.11, 0.03);
    cast.plantFoot(person, 1, -0.11, -0.05, 0.22);
    person.solveTorso();
    for (const hand of [0, 1]) hangHold(person, hand);
    const greeter = greet(cast, person, {
      ...(details.manner ?? (details.waves ? MANNERS.waving : MANNERS.watching)),
      waves: ["overhead", "broad"],
      turnLimit: 1.25,
    });
    return (time, dt) => {
      greeter.update(dt, lifeboat);
      watchBoat(person, greeter, 0.45 * drift(time, 17 + seed, seed), dt);
      shiftWeight(person, time, 21 + seed, seed);
      greeter.stand();
      greeter.wave();
      person.solve();
    };
  }

  /** What people put down before they sit. */
  const LUGGAGE = ["addRucksack", "addShoulderBag"];

  /** Seat a person with their feet out before them and their hands in their lap. */
  function sitDown(person, { hips, pitch, curve, ankle, hand: lap }) {
    const { settle, BODY } = WeirPool.figures;
    const { scale } = person;
    settle(person, { y: hips.y / scale, z: hips.z / scale, pitch, curve });
    [1, -1].forEach((side, i) => {
      const foot = person.stands[i];
      foot.ankle.set(side * ankle.aside, BODY.ankle, ankle.z / scale);
      foot.yaw = side * 0.2;
      foot.knee.set(side * 0.15, 1, 0.5);
      const hand = person.holds[i];
      hand.grip.set(side * lap.aside, lap.y / scale, lap.z / scale);
      WeirPool.bridgePeople.layHand(hand, -side * 0.35, 0.2);
      hand.elbow.set(side * 0.9, -0.3, -0.5);
    });
  }

  /**
   * Seat someone by the river, who looks about, watches the boat and may wave to it.
   * @param {object} party What create gives to addOthers. They sit on its level named walk.
   * @param {{x: number, z: number, details: object, posture: object}} sitter Where they are in the party's space; how they are turned
   *   and look, and whether they wave; and how they sit: hips {y, z}, pitch, curve, ankle {aside, z} and hand {aside, y, z}, in metres
   *   from the ground under the middle of the seat and radians.
   * @param {number} seed Sets their idle movements apart from others'.
   * @returns {(time: number, dt: number) => void} Moves them.
   */
  function addSitter({ casts, lifeboat, greet, watchBoat }, { x, z, details, posture }, seed) {
    const { drift } = WeirPool.figures;
    const cast = casts.walk;
    const extras = details.extras.filter(([extra]) => !LUGGAGE.includes(extra));
    const place = { x, z, facing: RIVERWARD + details.turned };
    const person = WeirPool.bridgePeople.addDressed(cast, { ...details, extras }, place);
    sitDown(person, posture);
    const greeter = greet(cast, person, {
      ...(details.waves ? MANNERS.waving : MANNERS.watching),
      waves: ["overhead", "broad"],
      turnLimit: 0,
    });
    const { rest, pose } = person;
    return (time, dt) => {
      greeter.update(dt, lifeboat, false);
      watchBoat(person, greeter, 0.5 * drift(time, 19 + 3 * seed, seed), dt);
      pose.hips.set(rest.x, rest.y, rest.z);
      pose.curve = rest.curve + 0.008 * Math.sin(time * 1.4 + seed);
      greeter.stand();
      greeter.wave();
      person.solve();
    };
  }

  /**
   * Find a place on the map in a party's space.
   * @param {{corner: number[], along: number[], middle: number}} line As create takes.
   * @param {number[]} spot The place as [x, z].
   * @returns {{x: number, z: number}} Metres inland of the party's line, and metres along it from its middle.
   */
  function placeOn({ corner, along, middle }, [x, z]) {
    const [dirX, dirZ] = along.map((part) => part / Math.hypot(...along));
    const [dx, dz] = [x - corner[0], z - corner[1]];
    return { x: dx * dirZ - dz * dirX, z: dx * dirX + dz * dirZ - middle };
  }

  return { create, addStander, addSitter, placeOn, MANNERS, RIVERWARD };
})();
