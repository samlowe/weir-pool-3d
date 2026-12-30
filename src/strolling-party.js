/*
 * A party of people out by the river, as one moving mesh: those who stroll to and fro along straight lanes and stop at each end to
 * look at the water, and any others standing about. All watch the lifeboat go by and some wave to it. Richmond's riverside and the
 * walk by the weir are both peopled this way.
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

  return { create, RIVERWARD };
})();
