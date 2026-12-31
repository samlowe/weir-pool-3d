/*
 * A crowd on a bridge, as one moving mesh: some stand at the parapets watching the river and some stroll across, and they wave to the
 * lifeboat as it comes near. Richmond Bridge and the footbridge to Eel Pie Island are both peopled this way, with the same parts as
 * those on Teddington's footbridge.
 */
WeirPool.bridgeCrowd = (() => {
  /** Metres that the boat moves in a frame if it was put there. */
  const JUMP = 20;
  /** The way that people face to look downstream, measured from along the bridge. */
  const DOWNSTREAM = Math.PI / 2;
  const SIDES = [1, -1];
  /** Ranges of metres at which people start to notice the boat: those standing, and those strolling. */
  const NOTICE = [48, 82];
  const STROLLERS_NOTICE = [55, 85];

  /**
   * Gather a crowd.
   * @param {object} options
   * @param {string} options.name Name of the mesh.
   * @param {{along: number[], at: Function}} options.site The bridge's direction on the map as [x, z], with downstream a quarter turn
   *   to its left, and at(s), the map position of a distance along it.
   * @param {(s: number) => number} options.footingAlong Height of the walking surface at a distance along the bridge.
   * @param {number} options.middle Metres along the bridge to the middle of the crowd.
   * @param {number} options.radius Metres around that middle that everyone stays within.
   * @param {{at: number, height: number, standAt: number}} options.parapet Metres across to where hands rest on the parapets, how high
   *   those are above the walking surface, and metres across to where people stand at them.
   * @param {{half: number, under: number}} options.river Metres either side of the crowd's middle within which the river passes beneath,
   *   and how near the bridge the boat is when it is passing under.
   * @param {number} options.asleep How far off the boat may be, in metres, before everyone holds still.
   * @param {object[]} options.standing Those at a parapet: s (metres along the bridge), facing, scale, onParapet (which hands are on it, 0
   *   the left and 1 the right), manner of waving, and look, torso and extras as bridgePeople.addDressed takes.
   * @param {object[]} options.strolling Those who stroll: side of the bridge (1 downstream), lane (metres across), walk (ends in metres
   *   along the bridge, cyclesPerSecond, pauseSeconds and startSeconds), scale, look, torso and extras.
   * @param {number} options.seed Seed of the crowd's own random numbers.
   * @returns {{mesh: THREE.SkinnedMesh, update: Function}} One mesh, and update({ time, dt, boat }).
   */
  function create({
    name,
    site,
    footingAlong,
    middle,
    radius,
    parapet,
    river,
    asleep,
    standing,
    strolling,
    seed,
  }) {
    const { createRig, drift, watch, settle, shiftWeight } = WeirPool.figures;
    const { createCast, createStroller, layHand, addDressed, hangHold } = WeirPool.bridgePeople;
    const { createGreeter } = WeirPool.footbridgeGreeting;
    const { seededRandom } = WeirPool.util;
    const rig = createRig();
    const random = seededRandom(seed);
    const footingAt = (z) => footingAlong(z + middle);
    const parapetTopAt = (z) => footingAt(z) + parapet.height;
    const cast = createCast({ rig, footingAt, parapetAt: parapet.at, parapetTopAt });
    const lifeboat = { position: new THREE.Vector3(), hasJumped: false, isPassingUnder: false };
    const lastPosition = new THREE.Vector3(Infinity, 0, 0);
    const nobodyPassing = { z: Infinity, way: 0 };

    /** Let a person greet the boat in a manner of their own. */
    const greet = (person, manner) =>
      createGreeter(person, {
        manner: { notice: NOTICE, ...manner },
        random,
        face: cast.face,
        footingUnder: cast.footingUnder,
        walker: nobodyPassing,
      });

    /** Watch the boat, from further off while greeting it, or otherwise look a way given by a turn and tilt. */
    const watchBoat = (person, greeter, turn, dt) =>
      watch(person, lifeboat.position, {
        turn,
        tilt: -0.1,
        range: greeter.state.isEngaged ? 110 : 60,
        dt,
      });

    /** Someone at a parapet who shifts their weight, looks about and waves. */
    function createStander(details, order) {
      const { s, facing, onParapet, manner } = details;
      const person = addDressed(cast, details, {
        x: Math.sign(facing) * parapet.standAt,
        z: s - middle,
        facing,
      });
      settle(person, { y: 0.937, pitch: 0.04, curve: 0.02 });
      cast.plantFoot(person, 0, 0.11, 0.03);
      cast.plantFoot(person, 1, -0.11, -0.05, 0.22);
      person.solveTorso();
      person.holds.forEach((hand, i) => {
        const side = SIDES[i];
        hand.isOnParapet = onParapet.includes(i);
        if (hand.isOnParapet) {
          cast.parapetPoint(person, hand.grip, { ahead: side * 0.14, inward: 0.02 });
          layHand(hand, -side * 0.3, 0.1);
          hand.elbow.set(side * 0.7, -1, -0.4);
          return;
        }
        hangHold(person, i);
      });
      const greeter = greet(person, { turnLimit: 1.25, lean: 0.08, ...manner });
      return (time, dt) => {
        greeter.update(dt, lifeboat);
        watchBoat(person, greeter, 0.35 * drift(time, 17 + 3 * order, order), dt);
        shiftWeight(person, time, 19 + 4 * order, order);
        greeter.stand();
        greeter.wave();
        person.solve();
      };
    }

    /** Someone who strolls to and fro, stops to look over the parapet at each end, and waves as they go. */
    function addStroller(details, order) {
      const { side, lane } = details;
      const person = addDressed(cast, details);
      const greeter = greet(person, {
        notice: STROLLERS_NOTICE,
        waves: ["overhead", "broad"],
        bout: [2.4, 4.4],
        gap: [0.9, 2.2],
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
        seed: order,
        walk: { ...details.walk, ends: details.walk.ends.map((s) => s - middle) },
        lane: side * lane,
        outward: side * DOWNSTREAM,
      });
    }

    const animations = [
      ...standing.map(createStander),
      ...strolling.map((details, i) => addStroller(details, standing.length + i)),
    ];
    const crowd = rig.finish(radius);
    const [x, z] = site.at(middle);
    crowd.position.set(x, 0, z);
    crowd.rotation.y = Math.atan2(site.along[0], site.along[1]);
    crowd.updateMatrix();
    const mooring = crowd.matrix.clone().invert();

    /** Find the boat on the bridge's map, and tell whether it has been put there or is about to pass under. */
    function trackBoat(boat, dt) {
      const { position } = lifeboat;
      position.set(boat.x, boat.y + 0.8, boat.z).applyMatrix4(mooring);
      const moved = position.distanceTo(lastPosition);
      const closing = Math.abs(lastPosition.x) - Math.abs(position.x);
      lifeboat.hasJumped = moved > JUMP;
      const soon = lifeboat.hasJumped || dt === 0 ? 0 : (closing / dt) * 1.3;
      lifeboat.isPassingUnder =
        Math.abs(position.x) < river.under + Math.max(soon, 0) && Math.abs(position.z) < river.half;
      lastPosition.copy(position);
    }

    /** Move everyone. */
    function move(time, dt) {
      for (const animation of animations) animation(time, dt);
      rig.commit();
    }

    /** Follow the boat, and move everyone if it is near enough for them to be seen. */
    function update({ time, dt, boat }) {
      trackBoat(boat, dt);
      if (Math.hypot(lifeboat.position.x, lifeboat.position.z) < asleep) move(time, dt);
    }

    trackBoat({ x: crowd.position.x + asleep, y: 0, z: crowd.position.z }, 0);
    move(0, 0);
    crowd.name = name;
    crowd.userData.staysApart = true;
    return { mesh: crowd, update };
  }

  return { create, DOWNSTREAM, UPSTREAM: -DOWNSTREAM };
})();
