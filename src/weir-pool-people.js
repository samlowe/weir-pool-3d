/*
 * The people around the weir pool: those out on the walk along its southern side, some strolling and others standing to watch the
 * river, and the customers at the tables of the Anglers, the Boathouse and the Wharf. Each party or terrace is one moving mesh,
 * which holds still while out of view or far away. All notice the lifeboat when it comes near.
 *
 * The scenery says where people are, in its userData: walkSpots, map positions [x, z] on the walk; lawnSpots, as createResident
 * takes, for the man who waves from the lawn of Quay West; and patrons, each with at (the
 * world matrix of their space, on the floor they are over and facing +Z), seat (a name in SEATS, or none for someone standing),
 * table (the same object for all at one table) and look (the colours of their clothes and hair).
 */
WeirPool.createWeirPoolPeople = (scenery) => {
  const { createRig, drift, watch, settle, shiftWeight, BODY, REACH } = WeirPool.figures;
  const { createCast, addDressed, hangHold, layHand } = WeirPool.bridgePeople;
  const { RIVERWARD } = WeirPool.strollingParty;
  const { seededRandom, clamp, lerp, smoothstep } = WeirPool.util;

  const SIDES = [1, -1];
  const RIGHT = 1;
  const CUP_COLOR = 0xe8e4da;
  /** Metres from the camera within which a party or a terrace moves. */
  const MOVING_WITHIN = 160;

  /**
   * What each kind of seat puts someone at, in metres above the scenery's ground: the floor under their feet, the seat, the table
   * top, and how far in front of their hips their hands rest on it.
   */
  const SEATS = {
    cafe: { floor: 0.06, seat: 0.45, top: 0.76, reach: 0.34 },
    bench: { floor: 0.05, seat: 0.46, top: 0.76, reach: 0.38 },
    wicker: { floor: 0.05, seat: 0.525, top: 0.8, reach: 0.38 },
  };
  /** Metres from the floor to the hips of someone standing at ease, and above a seat to those of someone sitting on it. */
  const HIPS = { standing: 0.93, sitting: 0.085 };

  const TORSOS = ["SHIRT", "FITTED_TOP", "SHIRT", "JACKET", "FITTED_TOP"];
  const SKINS = [0xd9a07c, 0xe6b497, 0xc98d68, 0x8a5a3d, 0xdca285, 0x6b4430];
  const TROUSERS = [0x343a48, 0x3f5877, 0x5d6266, 0xa8956f, 0x23272e, 0x6c6455, 0xd8d3c6];
  const SHOES = [0x2d2a28, 0xe8e5dc, 0x59483a, 0x3b2a24];
  /** Ways of wearing the hair and other extras, each a list of the cast's dressing functions; true stands for the hair's colour. */
  const STYLES = [
    [["addBackHair", true]],
    [["addLongHair", true]],
    [["addBun", true]],
    [["addBackHair", true], ["addGlasses"]],
    [],
  ];

  /* ---------- The walk by the weir ---------- */

  const SHORT_SLEEVES = { sleeve: 0.62, looseSleeves: 0.012 };
  const SHORTS = { leg: 0.86, looseLegs: 0.016 };

  /** Someone on the walk, from their size, clothes and extras, with the cut of their top. */
  const walker = (scale, torso, look, ...extras) => ({ scale, torso, look, extras });

  /**
   * Those standing on the walk, one for each spot in order: which way they are turned from facing the river, whether they wave,
   * and how they look.
   */
  const STANDING = [
    {
      turned: -0.5,
      waves: true,
      ...walker(
        1.02,
        "SHIRT",
        { skin: 0xd9a07c, hair: 0x5a3b22, top: 0xa33a2c, bottoms: 0x2c3140, ...SHORT_SLEEVES },
        ["addBackHair", 0x5a3b22],
      ),
    },
    {
      turned: 0.55,
      ...walker(
        0.95,
        "FITTED_TOP",
        { skin: 0xe6b497, hair: 0xb9854a, top: 0x2b4f73, bottoms: 0x5a5348 },
        ["addLongHair", 0xb9854a],
        ["addShoulderBag", 0x6b4530, 0x7c4f35],
      ),
    },
    {
      turned: 0.15,
      ...walker(
        1,
        "JACKET",
        { skin: 0xc98d68, hair: 0x2b1d15, top: 0x4f6b3a, bottoms: 0x2c3140 },
        ["addCollar", 0x435c31, 0xe6e0d2],
        ["addBackHair", 0x2b1d15],
      ),
    },
    {
      turned: -0.2,
      ...walker(
        0.97,
        "JACKET",
        { skin: 0xe0b092, hair: 0xd2cfc8, top: 0xd0b060, bottoms: 0x5a5348 },
        ["addBackHair", 0xd2cfc8],
        ["addFlatCap", 0x77705c],
      ),
    },
    {
      turned: 0.35,
      waves: true,
      ...walker(
        1.04,
        "SHIRT",
        {
          skin: 0x8a5a3d,
          hair: 0x17110f,
          top: 0xd8d8d2,
          bottoms: 0x46505a,
          ...SHORT_SLEEVES,
          ...SHORTS,
        },
        ["addRucksack", 0x37475c, 0x2c394a],
      ),
    },
    {
      turned: -0.4,
      ...walker(
        0.94,
        "FITTED_TOP",
        { skin: 0xdca285, hair: 0x7a3f22, top: 0x6a4a70, bottoms: 0x23272e, ...SHORT_SLEEVES },
        ["addBun", 0x7a3f22],
      ),
    },
    {
      turned: 0.6,
      ...walker(
        1.03,
        "SHIRT",
        { skin: 0xc98d68, hair: 0x8d8a84, top: 0x9fb9cc, bottoms: 0x5d6266, ...SHORT_SLEEVES },
        ["addBackHair", 0x8d8a84],
        ["addGlasses"],
      ),
    },
    {
      turned: -0.6,
      ...walker(
        0.96,
        "JACKET",
        { skin: 0x6b4430, hair: 0x1d1512, top: 0x8a2f3c, bottoms: 0x2f3d52 },
        ["addBun", 0x1d1512],
      ),
    },
    {
      turned: 0.1,
      ...walker(
        1.01,
        "SHIRT",
        {
          skin: 0xd49a78,
          hair: 0x4a3222,
          cap: 0x2d3e5c,
          top: 0x3c6b57,
          bottoms: 0xa8956f,
          ...SHORT_SLEEVES,
          ...SHORTS,
        },
        ["addBackHair", 0x4a3222],
      ),
    },
  ];

  /**
   * The two straight stretches of the walk, each with those who stroll along it in a lane clear of the standers, lamps and
   * benches, and the walk spots, counted from the upstream end, that belong to it.
   */
  const STRETCHES = [
    {
      corner: [75.2, 89.8],
      along: [-50.2, -15.7],
      middle: 28,
      spots: [0, 1, 2],
      strollers: [
        {
          lane: 3.2,
          walk: { ends: [5, 46], cyclesPerSecond: 0.84, pauseSeconds: 9, startSeconds: 20 },
          waves: true,
          ...walker(
            0.98,
            "FITTED_TOP",
            { skin: 0xe6b497, hair: 0x3b2a20, top: 0xc7583f, bottoms: 0x2c3444, ...SHORT_SLEEVES },
            ["addLongHair", 0x3b2a20],
            ["addRucksack"],
          ),
        },
      ],
    },
    {
      corner: [0.4, 66.3],
      along: [-55.8, -21.1],
      middle: 55,
      spots: [3, 4, 5, 6, 7, 8],
      strollers: [
        {
          lane: 2.9,
          walk: { ends: [4, 52], cyclesPerSecond: 0.78, pauseSeconds: 12, startSeconds: 6 },
          ...walker(
            1.04,
            "SHIRT",
            { skin: 0x7a4d33, hair: 0x17110f, top: 0x47525c, bottoms: 0x23272e, ...SHORT_SLEEVES },
            ["addBackHair", 0x17110f],
          ),
        },
        {
          lane: 3.55,
          walk: { ends: [4, 52], cyclesPerSecond: 0.78, pauseSeconds: 12, startSeconds: 5.7 },
          waves: true,
          ...walker(
            0.95,
            "FITTED_TOP",
            { skin: 0x8a5a3d, hair: 0x1d1512, top: 0xd6a63f, bottoms: 0x3a3a3c, ...SHORT_SLEEVES },
            ["addBun", 0x1d1512],
          ),
        },
      ],
    },
  ];

  /** How those who wave to the lifeboat go about it, and those who only look at it. */
  const MANNERS = {
    waving: { notice: [45, 75], bout: [2, 3.6], gap: [2, 5] },
    watching: { notice: [0.5, 1], bout: [2, 3.6], gap: [2, 5] },
  };

  /**
   * Stand someone by the river, who shifts their weight, looks about and may wave.
   * @param {object} party What strollingParty.create gives to addOthers. They stand on its level named walk.
   * @param {{x: number, z: number, details: object}} stander Where they are in the party's space, and how they are turned and look,
   *   whether they wave, and optionally the manner of it.
   * @param {number} seed Sets their idle movements apart from others'.
   * @returns {(time: number, dt: number) => void} Moves them.
   */
  function addStander({ casts, lifeboat, greet, watchBoat }, { x, z, details }, seed) {
    const cast = casts.walk;
    const person = addDressed(cast, details, { x, z, facing: RIVERWARD + details.turned });
    settle(person, { y: HIPS.standing + 0.007, pitch: 0.03, curve: 0.02 });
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

  /**
   * People the walk: strollers in their lanes, and others standing where the scenery marks, who shift their weight, look about
   * and in some cases wave.
   * @param {Array<number[]>} walkSpots Map positions [x, z], from the upstream end.
   * @returns {object[]} A mesh and update(moment, camera) for each stretch.
   */
  function createWalkParties(walkSpots) {
    let standingCount = 0;
    return STRETCHES.map(({ corner, along, middle, spots, strollers }, stretch) => {
      const length = Math.hypot(...along);
      const [dx, dz] = along.map((part) => part / length);
      const standers = spots
        .filter((spot) => walkSpots[spot])
        .map((spot) => {
          const [x, z] = walkSpots[spot].map((value, i) => value - corner[i]);
          return {
            x: x * dz - z * dx,
            z: x * dx + z * dz - middle,
            details: STANDING[standingCount++ % STANDING.length],
          };
        });
      const ground = WeirPool.world.LEVELS.ground;
      const party = WeirPool.strollingParty.create({
        name: "weir-walk-people",
        corner,
        along,
        middle,
        radius: 70,
        levels: { walk: ground },
        strollers: strollers.map((details) => ({ level: "walk", ...details })),
        addOthers: (party) =>
          standers.map((stander, i) => addStander(party, stander, i * 2 + stretch * 7)),
        seed: 1967 + stretch,
      });
      return {
        mesh: party.mesh,
        update: (moment, isSeen) => party.update(moment, () => isSeen),
      };
    });
  }

  /** The man in a dark rain jacket on the lawn before Quay West, who waves whenever the lifeboat comes by. */
  const RESIDENT = {
    turned: 0.1,
    waves: true,
    manner: { notice: [66, 78], bout: [4, 7], gap: [1.2, 2.5], linger: [1.5, 4] },
    ...walker(
      1.03,
      "JACKET",
      {
        skin: 0xd9a07c,
        hair: 0x4c443c,
        top: 0x1f2a36,
        bottoms: 0x24262a,
        shoes: 0x1c1a19,
        looseSleeves: 0.014,
      },
      ["addBackHair", 0x4c443c],
      ["addRainHood", 0x1f2a36, 0x5a636b],
    ),
  };

  /**
   * Stand the resident on his lawn.
   * @param {{at: number[], along: number[], height: number}} spot His map position [x, z], the way along the front of the flats
   *   behind him with the river on its right, and the height of the grass.
   * @returns {{mesh: THREE.SkinnedMesh, update: Function}} One mesh, and update(moment, isSeen).
   */
  function createResident({ at, along, height }) {
    const { mesh, update } = WeirPool.strollingParty.create({
      name: "quay-west-resident",
      corner: at,
      along,
      middle: 0,
      radius: 7,
      levels: { walk: height },
      strollers: [],
      addOthers: (party) => [addStander(party, { x: 0, z: 0, details: RESIDENT }, 3)],
      seed: 1972,
    });
    return { mesh, update: (moment, isSeen) => update(moment, () => isSeen) };
  }

  /* ---------- Terraces ---------- */

  const toHead = new THREE.Vector3();
  const goal = {
    grip: new THREE.Vector3(),
    wrist: new THREE.Vector3(),
    bar: new THREE.Vector3(),
    elbow: new THREE.Vector3(),
  };

  /** Move a hand part of the way to the goal, keeping its grip square to its wrist. */
  function moveTowardsGoal(hand, amount) {
    if (amount === 0) return;
    hand.grip.lerp(goal.grip, amount);
    hand.wrist.lerp(goal.wrist, amount).normalize();
    hand.bar.lerp(goal.bar, amount);
    hand.bar.addScaledVector(hand.wrist, -hand.bar.dot(hand.wrist)).normalize();
    hand.elbow.lerp(goal.elbow, amount);
  }

  /** A share that rises to 1, stays and falls again, over a spell of seconds that comes round every so often. */
  function spell(time, period, seconds) {
    const since = ((time % period) + period) % period;
    return smoothstep(0, 0.9, since) * (1 - smoothstep(seconds - 0.9, seconds, since));
  }

  /** Put a cup in a person's right hand. */
  function addCup(rig, person) {
    const rest = [-BODY.shoulderSpread, BODY.waist + BODY.shoulderRise - REACH - BODY.grip, 0];
    const cup = new THREE.CylinderGeometry(0.034, 0.028, 0.1, 7).rotateZ(-Math.PI / 2);
    rig.addPart(cup.translate(...rest), person.bones.sides[RIGHT].hand, CUP_COLOR);
  }

  /**
   * Seat someone at a table, with their hands on it or in their lap, to chat, drink and look about.
   * @returns {(time: number, dt: number, target: THREE.Vector3) => void} Moves them, given the lifeboat in the rig's space.
   */
  function createSitter(rig, person, { seat, companions, place, random }) {
    const { floor, seat: seatTop, top, reach } = SEATS[seat];
    const { pose, shoulders, headCentre, scale } = person;
    const hips = (seatTop - floor + HIPS.sitting) / scale;
    const lean = 0.02 + 0.14 * random();
    settle(person, { y: hips, z: -0.02, pitch: lean, curve: 0.04 });
    pose.feet.forEach((foot, i) => {
      foot.ankle.set(SIDES[i] * (0.1 + 0.04 * random()), BODY.ankle, 0.34 + 0.12 * random());
      foot.yaw = SIDES[i] * 0.2;
      foot.knee.set(SIDES[i] * 0.2, 0.6, 1);
    });
    const isHolding = random() < 0.55;
    if (isHolding) addCup(rig, person);
    const onTable = [isHolding || random() < 0.6, isHolding || random() < 0.8];
    const [phase, drinkEvery, gazeSeconds] = [random() * 60, 11 + 9 * random(), 14 + 9 * random()];
    const bearings = companions.map((other) => {
      toHead.setFromMatrixPosition(other.base).applyMatrix4(person.inverse);
      return clamp(Math.atan2(toHead.x, toHead.z), -1.1, 1.1);
    });
    const talkers = companions.length + 1;

    /** Put a hand at rest, on the table or on the thigh. */
    function restHand(i) {
      const side = SIDES[i];
      const hand = pose.hands[i];
      if (onTable[i]) {
        hand.grip.set(side * 0.13, (top - floor) / scale + 0.04, reach / scale);
        if (i === RIGHT && isHolding) {
          hand.wrist.set(-0.3, 0, -1).normalize();
          hand.bar.set(0, 1, 0);
        } else layHand(hand, -side * 0.4, 0.2);
        hand.elbow.set(side, -0.6, -0.3);
        return;
      }
      hand.grip.set(side * 0.1, hips + 0.1, 0.2);
      layHand(hand, -side * 0.25, 0.5);
      hand.elbow.set(side * 0.7, -0.2, -1);
    }

    /** Lift the right hand's cup to the mouth. */
    function drink(amount) {
      goal.grip.copy(headCentre).add(toHead.set(-0.025, -0.085, 0.125));
      goal.wrist.set(-0.75, -0.35, -0.55).normalize();
      goal.bar.set(0, 0.8, -0.6);
      goal.elbow.set(-0.6, -1, 0.1);
      moveTowardsGoal(pose.hands[RIGHT], amount);
    }

    /** Gesture with a hand while talking. */
    function gesture(i, amount, time) {
      const side = SIDES[i];
      const wag = Math.sin(time * 3.7 + phase);
      goal.grip.set(
        side * (0.2 + 0.05 * Math.sin(time * 1.9 + phase)),
        shoulders[i].y - 0.17 + 0.05 * wag,
        shoulders[i].z + 0.32,
      );
      goal.wrist.set(-side * 0.1, -0.35, -1).normalize();
      goal.bar.set(side, -0.3, -side * 0.1).normalize();
      goal.elbow.set(side * 0.8, -1, -0.2);
      moveTowardsGoal(pose.hands[i], amount);
    }

    return (time, dt, target) => {
      const turnTaken = (time + place.phase) / 5.5;
      const speaker = Math.floor(turnTaken) % talkers;
      const isTalking = companions.length > 0 && speaker === place.index;
      const attention = speaker - (speaker > place.index ? 1 : 0);
      const listening = isTalking
        ? bearings[Math.floor(turnTaken / talkers) % bearings.length]
        : bearings[attention];
      const idle = 0.6 * drift(time, gazeSeconds, phase);
      watch(person, target, {
        turn: listening === undefined ? idle : lerp(listening, idle, 0.15),
        tilt: -0.06,
        range: 45,
        dt,
      });
      const drinking = isHolding ? spell(time + phase, drinkEvery, 3.2) : 0;
      pose.curve = person.rest.curve + 0.008 * Math.sin(time * 1.5 + phase);
      pose.sway = 0.025 * drift(time, 23, phase);
      pose.twist = pose.turn * 0.22;
      pose.tilt += 0.18 * drinking;
      person.solveTorso();
      for (let i = 0; i < 2; i++) restHand(i);
      const talking = isTalking
        ? spell(turnTaken * 5.5, 5.5, 5.2) * (1 - person.interest) * (1 - drinking)
        : 0;
      gesture(isHolding ? 0 : Math.floor(phase) % 2, talking, time);
      drink(drinking);
      person.solve();
    };
  }

  /** Stand someone on a terrace, shifting their weight and looking about. */
  function createIdler(person, random) {
    const phase = random() * 60;
    settle(person, { y: HIPS.standing, pitch: 0.02 });
    person.pose.feet.forEach((foot, i) => {
      foot.ankle.set(SIDES[i] * 0.11, BODY.ankle, SIDES[i] * 0.035);
      foot.yaw = SIDES[i] * 0.18;
      foot.knee.set(SIDES[i] * 0.2, 0.1, 1);
    });
    return (time, dt, target) => {
      watch(person, target, {
        turn: 0.55 * drift(time, 19, phase),
        tilt: -0.05,
        range: 45,
        dt,
      });
      shiftWeight(person, time, 25, phase);
      person.solveTorso();
      for (let i = 0; i < 2; i++) {
        hangHold(person, i);
        const hand = person.pose.hands[i];
        const { grip, wrist, bar, elbow } = person.holds[i];
        hand.grip.copy(grip);
        hand.wrist.copy(wrist);
        hand.bar.copy(bar);
        hand.elbow.copy(elbow);
      }
      person.solve();
    };
  }

  /** Choose how a patron looks and what size they are, keeping the colours that the scenery gave them. */
  function describePatron(look, random) {
    const pick = (list) => list[Math.floor(random() * list.length)];
    const hair = look.hair;
    const isShortSleeved = random() < 0.6;
    return {
      scale: 0.93 + 0.11 * random(),
      torso: pick(TORSOS),
      look: {
        skin: pick(SKINS),
        bottoms: pick(TROUSERS),
        shoes: pick(SHOES),
        ...(isShortSleeved && SHORT_SLEEVES),
        ...look,
      },
      extras: pick(STYLES).map(([extra, isHair]) => (isHair ? [extra, hair] : [extra])),
    };
  }

  /** Find the companions of each patron: the others at the same table, and the patron's own turn among them. */
  function groupByTable(patrons) {
    const tables = new Map();
    for (const patron of patrons) {
      if (!patron.table) continue;
      if (!tables.has(patron.table)) tables.set(patron.table, []);
      tables.get(patron.table).push(patron);
    }
    return tables;
  }

  /**
   * People a terrace's tables.
   * @param {object[]} patrons As described above.
   * @param {number} seed Seed of the terrace's own random numbers.
   * @returns {{mesh: THREE.SkinnedMesh, update: Function}} One mesh, and update(moment, isSeen).
   */
  function createTerrace(patrons, seed) {
    const random = seededRandom(seed);
    const rig = createRig({ isCoarse: true });
    const centre = new THREE.Box3()
      .setFromPoints(patrons.map(({ at }) => new THREE.Vector3().setFromMatrixPosition(at)))
      .getCenter(new THREE.Vector3());
    const offset = new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z);
    const flat = () => 0;
    const cast = createCast({ rig, footingAt: flat, parapetAt: 0, parapetTopAt: flat });
    const people = new Map(
      patrons.map((patron) => {
        const person = addDressed(cast, describePatron(patron.look, random));
        const floor = patron.seat ? SEATS[patron.seat].floor : SEATS.bench.floor;
        const size = new THREE.Vector3().setScalar(person.scale);
        person.base
          .multiplyMatrices(offset, patron.at)
          .multiply(new THREE.Matrix4().makeTranslation(0, floor, 0))
          .scale(size);
        person.inverse.copy(person.base).invert();
        return [patron, person];
      }),
    );
    const tables = groupByTable(patrons);
    const tablePhases = new Map([...tables.keys()].map((table) => [table, random() * 40]));
    const animations = patrons.map((patron) => {
      const person = people.get(patron);
      if (!patron.seat) return createIdler(person, random);
      const table = tables.get(patron.table);
      return createSitter(rig, person, {
        seat: patron.seat,
        companions: table.filter((other) => other !== patron).map((other) => people.get(other)),
        place: { index: table.indexOf(patron), phase: tablePhases.get(patron.table) },
        random,
      });
    });

    const radius = Math.max(
      ...patrons.map(({ at }) => toHead.setFromMatrixPosition(at).distanceTo(centre)),
    );
    const mesh = rig.finish(radius + 2);
    mesh.position.copy(centre);
    mesh.name = "weir-terrace-people";
    const target = new THREE.Vector3();

    /** Move everyone, if the terrace is in sight. */
    function update({ time, dt, boat }, isSeen) {
      if (!isSeen) return;
      target.set(boat.x, boat.y + 0.8, boat.z).sub(centre);
      for (const animate of animations) animate(time, dt, target);
      rig.commit();
    }

    update({ time: 0, dt: 0, boat: { x: 1e4, y: 0, z: 1e4 } }, true);
    return { mesh, update };
  }

  /* ---------- Assembly ---------- */

  const walkSpots = scenery.flatMap(({ userData }) => userData.walkSpots ?? []);
  const terraces = scenery.map(({ userData }) => userData.patrons).filter(Boolean);
  const lawnSpots = scenery.flatMap(({ userData }) => userData.lawnSpots ?? []);
  const crowds = [
    ...createWalkParties(walkSpots),
    ...lawnSpots.map(createResident),
    ...terraces.map((patrons, i) => createTerrace(patrons, 1971 + i)),
  ];
  const group = new THREE.Group();
  group.add(...crowds.map(({ mesh }) => mesh));

  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const bounds = new THREE.Sphere();

  /**
   * Move everyone who is in sight.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}, camera: THREE.Camera}} moment Seconds since the
   *   start and since the last frame, the lifeboat's position and the camera that the scene is seen through.
   */
  function update(moment) {
    const { camera } = moment;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const { mesh, update: move } of crowds) {
      bounds.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
      const distance = camera.position.distanceTo(bounds.center) - bounds.radius;
      move(moment, mesh.visible && distance < MOVING_WITHIN && frustum.intersectsSphere(bounds));
    }
  }

  return { group, update };
};
