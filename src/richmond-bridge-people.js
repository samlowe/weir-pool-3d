/*
 * The people on Richmond Bridge's pavements, as one moving mesh: some stand at the parapets watching the river and some stroll
 * across, and they wave to the lifeboat as it comes near. They are built from the same parts as those on the footbridge.
 */
WeirPool.richmondBridgePeople = (() => {
  const { lerp } = WeirPool.util;

  /** Metres along the bridge to the middle of the crowd, and how far off the boat may be before everyone holds still. */
  const MIDDLE = 77;
  const ASLEEP = 200;
  /** Metres that the boat moves in a frame if it was put there. */
  const JUMP = 20;
  /** Metres from the middle of the bridge along it within which the river passes beneath. */
  const RIVER_HALF = 47;
  /** How near the bridge the boat is, in metres, for it to be passing under. */
  const UNDER = 9;
  /** Metres across to where hands rest on the parapets, how high those are above the pavements, and where people stand. */
  const PARAPET_AT = 5.05;
  const PARAPET_HEIGHT = 1.02;
  const AT_PARAPET = 4.66;
  const [UPSTREAM, DOWNSTREAM] = [-Math.PI / 2, Math.PI / 2];
  const SIDES = [1, -1];

  const NOTICE = [48, 82];

  /**
   * Those who stand at a parapet: distance along the bridge, the way they face, size, which hands are on the parapet (0 the
   * left, 1 the right), how they wave, what they wear and what they carry.
   */
  const STANDING = [
    {
      s: 56.4,
      facing: UPSTREAM,
      scale: 1.03,
      onParapet: [0, 1],
      manner: { waves: ["broad", "small"], bout: [2.2, 4], gap: [1.4, 2.4], arm: 1 },
      look: { skin: 0xdca285, hair: 0xc9c6bf, top: 0x4d5a3e, bottoms: 0x9b8a6b, shoes: 0x4a3222 },
      extras: [
        ["addCollar", 0x5b4a35, 0xd9d3c4],
        ["addBackHair", 0xc9c6bf],
        ["addFlatCap", 0x6f6a58],
        ["addGlasses"],
      ],
    },
    {
      s: 57.4,
      facing: UPSTREAM - 0.15,
      scale: 0.8,
      onParapet: [0, 1],
      manner: { waves: ["eager", "high"], bout: [2.6, 5], gap: [0.6, 1.5], bothArms: 0.5 },
      look: {
        skin: 0xe2ac8d,
        hair: 0x7a4a26,
        hasPonytail: true,
        headSize: 1.13,
        top: 0xe0a21f,
        bottoms: 0x3b4a78,
        shoes: 0xc4473f,
      },
      extras: [],
    },
    {
      s: 80.3,
      facing: UPSTREAM + 0.2,
      scale: 0.98,
      onParapet: [0],
      manner: { waves: ["overhead", "broad"], bout: [1.8, 3], gap: [1.6, 2.8] },
      look: { skin: 0xe6b497, hair: 0xa9632f, top: 0x5f86ab, bottoms: 0x202227, shoes: 0xe8e5dc },
      torso: "FITTED_TOP",
      extras: [
        ["addCollar", 0x54799c, 0xf0ede6],
        ["addLongHair", 0xa9632f],
        ["addShoulderBag", 0x6d4a2e, 0x7d5636],
      ],
    },
    {
      s: 39.2,
      facing: DOWNSTREAM - 0.25,
      scale: 0.97,
      onParapet: [],
      manner: { waves: ["broad", "small"], bout: [2, 3.6], gap: [1.2, 2.4] },
      look: { skin: 0x6b4430, hair: 0x17110f, top: 0xd9d2c0, bottoms: 0x2f4d49, shoes: 0x3b2a24 },
      torso: "FITTED_TOP",
      extras: [
        ["addSkirt", 0x2f4d49],
        ["addBun", 0x17110f],
      ],
    },
    {
      s: 71.8,
      facing: DOWNSTREAM - 0.55,
      scale: 1.05,
      onParapet: [1],
      manner: { waves: ["overhead", "broad"], bout: [2, 4.2], gap: [1, 2.2], arm: 0 },
      look: { skin: 0xa8714c, hair: 0x1c1613, top: 0x8fb0c9, bottoms: 0x28324a, shoes: 0x8a6a48 },
      torso: "SHIRT",
      extras: [["addBackHair", 0x1c1613], ["addCollar", 0x9dbbd1], ["addGlasses"]],
    },
    {
      s: 73,
      facing: DOWNSTREAM + 0.55,
      scale: 0.95,
      onParapet: [0],
      manner: { waves: ["broad", "small"], bout: [1.8, 3.4], gap: [1.2, 2.4], arm: 1 },
      look: { skin: 0xd8a07e, hair: 0x2b1c12, top: 0xb5452f, bottoms: 0x2b2b30, shoes: 0x2a2d31 },
      extras: [["addBun", 0x2b1c12]],
    },
    {
      s: 98.5,
      facing: DOWNSTREAM + 0.1,
      scale: 1,
      onParapet: [0, 1],
      manner: { waves: ["high", "overhead"], bout: [2.4, 4], gap: [1, 2], bothArms: 0.3 },
      look: { skin: 0xc98d68, hair: 0x5a3b22, top: 0x2e6b4f, bottoms: 0x5b5f68, shoes: 0x2a2d31 },
      extras: [["addBackHair", 0x5a3b22]],
    },
  ];

  /**
   * Those who stroll: the side of the bridge (1 downstream), metres across from its middle, the ends of their walk, pace,
   * pauses and head start, size, what they wear and what they carry.
   */
  const STROLLING = [
    {
      side: -1,
      lane: 3.6,
      walk: { ends: [36, 118], cyclesPerSecond: 0.86, pauseSeconds: 9, startSeconds: 31 },
      scale: 1.01,
      look: { skin: 0xc98d68, hair: 0x5a3b22, top: 0x6d3f52, bottoms: 0x6b6a55, shoes: 0x3c5f73 },
      torso: "SHIRT",
      extras: [["addRucksack"], ["addBackHair", 0x5a3b22]],
    },
    {
      side: -1,
      lane: 4.05,
      walk: { ends: [62, 108], cyclesPerSecond: 0.8, pauseSeconds: 13, startSeconds: 12 },
      scale: 0.94,
      look: { skin: 0xe6b497, hair: 0xc8a050, top: 0x8a2f3c, bottoms: 0x2f3d52, shoes: 0x3b2a24 },
      torso: "FITTED_TOP",
      extras: [
        ["addLongHair", 0xc8a050],
        ["addShoulderBag", 0x2a2d30, 0x2f2a28],
      ],
    },
    {
      side: 1,
      lane: 3.6,
      walk: { ends: [34, 112], cyclesPerSecond: 0.92, pauseSeconds: 7, startSeconds: 64 },
      scale: 1.04,
      look: { skin: 0x7a4d33, hair: 0x17110f, top: 0x33415c, bottoms: 0x23272e, shoes: 0xe8e5dc },
      torso: "JACKET",
      extras: [["addCollar", 0x2a3650, 0xd9d3c4]],
    },
    {
      side: 1,
      lane: 4.05,
      walk: { ends: [46, 122], cyclesPerSecond: 0.82, pauseSeconds: 11, startSeconds: 5 },
      scale: 0.97,
      look: { skin: 0xdca285, hair: 0x8d8a84, top: 0xb08a4a, bottoms: 0x4a4038, shoes: 0x4a3222 },
      torso: "JACKET",
      extras: [
        ["addFlatCap", 0x44503c],
        ["addRucksack", 0x7a3b34, 0x66302a],
      ],
    },
  ];

  let animate = null;

  /** Dress someone in the clothes and extras listed for them. */
  function lookOf({ look, torso = "JACKET" }) {
    const { SHIRT } = WeirPool.figures;
    const { JACKET, FITTED_TOP } = WeirPool.bridgePeople;
    const [rows, hem] = {
      JACKET: [JACKET, -0.112],
      FITTED_TOP: [FITTED_TOP, -0.062],
      SHIRT: [SHIRT, -0.072],
    }[torso];
    return {
      ...look,
      sleeve: 2,
      looseSleeves: 0.006,
      leg: 2,
      looseLegs: 0.008,
      socks: null,
      torso: rows,
      hem,
      hasOpenHands: true,
    };
  }

  /**
   * Build the people.
   * @param {{start: number[], along: number[], at: Function}} site WeirPool.RICHMOND_BRIDGE.
   * @param {(s: number) => number} pavementAt Height of the pavements at a distance along the bridge.
   * @returns {THREE.SkinnedMesh} One mesh, which update moves.
   */
  function build(site, pavementAt) {
    const { createRig, drift, watch, settle, shiftWeight } = WeirPool.figures;
    const { createCast, createWalk, createGait, layHand } = WeirPool.bridgePeople;
    const { createGreeter } = WeirPool.footbridgeGreeting;
    const { seededRandom } = WeirPool.util;

    const rig = createRig();
    const random = seededRandom(1937);
    const footingAt = (z) => pavementAt(z + MIDDLE);
    const parapetTopAt = (z) => footingAt(z) + PARAPET_HEIGHT;
    const cast = createCast({ rig, footingAt, parapetAt: PARAPET_AT, parapetTopAt });
    const lifeboat = { position: new THREE.Vector3(), hasJumped: false, isPassingUnder: false };
    const lastPosition = new THREE.Vector3(Infinity, 0, 0);
    const nobodyPassing = { z: Infinity, way: 0 };

    /** Add someone with their extras. */
    function addPerson(details, place) {
      const person = cast.addPerson({ ...place, scale: details.scale, look: lookOf(details) });
      for (const [extra, ...colors] of details.extras) cast[extra](person, ...colors);
      return person;
    }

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
    function createStander(details, seed) {
      const { s, facing, onParapet, manner } = details;
      const person = addPerson(details, {
        x: Math.sign(facing) * AT_PARAPET,
        z: s - MIDDLE,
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
        hand.grip.copy(person.shoulders[i]);
        hand.grip.x += side * 0.055;
        hand.grip.y -= 0.565;
        hand.grip.z += 0.03;
        hand.wrist.set(0, 1, 0);
        hand.bar.set(0, 0, -side);
        hand.elbow.set(side * 0.3, -0.2, -1);
      });
      const greeter = greet(person, { turnLimit: 1.25, lean: 0.08, ...manner });
      return (time, dt) => {
        greeter.update(dt, lifeboat);
        watchBoat(person, greeter, 0.35 * drift(time, 17 + 3 * seed, seed), dt);
        shiftWeight(person, time, 19 + 4 * seed, seed);
        greeter.stand();
        greeter.wave();
        person.solve();
      };
    }

    /** Someone who strolls to and fro, stops to look over the parapet at each end, and waves as they go. */
    function createStroller(details, seed) {
      const { side, lane } = details;
      const walk = createWalk({
        ...details.walk,
        ends: details.walk.ends.map((s) => s - MIDDLE),
      });
      const centre = side * lane;
      const outward = side * DOWNSTREAM;
      const person = addPerson(details, {});
      const greeter = greet(person, {
        notice: [55, 85],
        waves: ["overhead", "broad"],
        bout: [2.4, 4.4],
        gap: [0.9, 2.2],
        isWalking: true,
        turnLimit: 0,
        sight: 2.3,
      });
      const gait = createGait(person, cast.footingUnder);
      const body = { x: centre, z: 0, facing: 0, striding: 0 };
      const print = { ...body };

      /** Find where the body is after a number of cycles, facing the parapet while it stands at an end. */
      function walkerAt(cycles, target) {
        const { isReturning, leaving, arriving } = walk.legAt(cycles, target);
        const turning = leaving * (1 - arriving);
        target.x = centre;
        target.facing = outward + (isReturning ? 1 : -1) * outward * turning;
        return target;
      }

      const printAt = (cycles) => walkerAt(cycles, print);

      return (time, dt) => {
        const cycles = walk.cyclesAt(time);
        walkerAt(cycles, body);
        cast.stand(person, body.x, footingAt(body.z), body.z, body.facing);
        gait.placeFeet(cycles, body, printAt);
        greeter.update(dt, lifeboat, false);
        const { striding } = body;
        const beat = cycles * Math.PI * 2;
        gait.swayHips(cycles, striding);
        person.pose.curve = 0.006 * Math.sin(time * 1.6 + seed);
        watchBoat(person, greeter, 0.2 * drift(time, 21, seed), dt);
        greeter.stand(-0.11 * Math.sin(beat) * striding, lerp(0.03, 0.07, striding));
        for (let i = 0; i < 2; i++) gait.swingHand(i, cycles, striding);
        greeter.wave();
        person.solve();
      };
    }

    const animations = [
      ...STANDING.map(createStander),
      ...STROLLING.map((details, i) => createStroller(details, STANDING.length + i)),
    ];
    const crowd = rig.finish(60);
    const [x, z] = site.at(MIDDLE);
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
        Math.abs(position.x) < UNDER + Math.max(soon, 0) && Math.abs(position.z) < RIVER_HALF;
      lastPosition.copy(position);
    }

    /** Move everyone. */
    function move(time, dt) {
      for (const animation of animations) animation(time, dt);
      rig.commit();
    }

    animate = ({ time, dt, boat }) => {
      trackBoat(boat, dt);
      if (Math.hypot(lifeboat.position.x, lifeboat.position.z) < ASLEEP) move(time, dt);
    };
    trackBoat({ x: crowd.position.x + ASLEEP, y: 0, z: crowd.position.z }, 0);
    move(0, 0);
    crowd.name = "richmond-bridge-people";
    crowd.userData.staysApart = true;
    return crowd;
  }

  /**
   * Move everyone, if they have been built and the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  const update = (moment) => animate?.(moment);

  /** Release the animation closure when the richmond reach is unloaded. */
  function dispose() {
    animate = null;
  }

  return { build, update, dispose };
})();
