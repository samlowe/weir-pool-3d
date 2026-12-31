/*
 * The customers at a terrace's tables, as one moving mesh: they chat in turn, drink and look about, and notice the lifeboat when it comes
 * near. The terraces by Teddington's weir pool and the cafe by Richmond Bridge and
 * the White Cross are peopled this way.
 *
 * Each patron has at (the world matrix of their space, on the ground they are over and facing +Z), seat (a name in SEATS, or none for
 * someone standing), table (the same object for all at one table) and look (the colours of their clothes and hair).
 */
WeirPool.tableCompany = (() => {
  const { createRig, drift, watch, settle, shiftWeight, BODY, REACH } = WeirPool.figures;
  const { createCast, addDressed, hangHold, layHand } = WeirPool.bridgePeople;
  const { seededRandom, clamp, lerp, smoothstep } = WeirPool.util;

  /** How near the boat has to be, in metres, for customers who come and go with their reach to move. */
  const AWAKE = 160;
  const SIDES = [1, -1];
  const RIGHT = 1;
  const CUP_COLOR = 0xe8e4da;

  /**
   * What each kind of seat puts someone at, in metres above the scenery's ground: the floor under their feet, the seat, the table
   * top, and how far in front of their hips their hands rest on it.
   */
  const SEATS = {
    cafe: { floor: 0.06, seat: 0.45, top: 0.76, reach: 0.34 },
    bench: { floor: 0.05, seat: 0.46, top: 0.76, reach: 0.38 },
    wicker: { floor: 0.05, seat: 0.525, top: 0.8, reach: 0.38 },
    beerTable: { floor: 0, seat: 0.46, top: 0.8, reach: 0.42 },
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

  const SHORT_SLEEVES = { sleeve: 0.62, looseSleeves: 0.012 };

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
   * @param {{name: string, seed: number}} options Name of the mesh, and seed of the terrace's own random numbers.
   * @returns {{mesh: THREE.SkinnedMesh, update: Function}} One mesh, and update(moment, isSeen).
   */
  function create(patrons, { name, seed }) {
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
    mesh.name = name;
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

  /** Colours of tops and hair, for each customer in turn. */
  const CLOTHES = [
    { top: 0x9b4834, hair: 0x3b2a20 },
    { top: 0xe4dac7, hair: 0x8d8a84 },
    { top: 0x345774, hair: 0x5a3b22 },
    { top: 0x426854, hair: 0x17110f },
    { top: 0xd19349, hair: 0x7a3f22 },
    { top: 0x8fa9b2, hair: 0x2a1d16 },
    { top: 0xb23a48, hair: 0xb59862 },
  ];

  /**
   * Place customers at rows of tables, as create takes them.
   * @param {object} terrace
   * @param {number[]} terrace.corner The place on the map that others are measured from, as [x, z].
   * @param {number[]} terrace.along The way that the tables run, with their far side to its left on the map, as [x, z].
   * @param {number} terrace.height Metres that the floor stands above the ground.
   * @param {number[][]} terrace.tables The middle of each table, as [metres along, metres back].
   * @param {number} terrace.seatAt Metres from the middle of a table to its seats.
   * @param {Array<{table: number, u: number, side: number}>} terrace.seats Who sits where: the table, how far along, and on its near side
   *   (-1) or its far one (1).
   * @returns {object[]} Patrons.
   */
  function placePatrons({ corner, along, height, tables, seatAt, seats }) {
    const [dirX, dirZ] = along.map((part) => part / Math.hypot(...along));
    const y = WeirPool.world.LEVELS.ground + height;
    const placeAt = (u, v, side) =>
      new THREE.Matrix4()
        .makeRotationY(Math.atan2(-side * dirZ, side * dirX))
        .setPosition(corner[0] + dirX * u + dirZ * v, y, corner[1] + dirZ * u - dirX * v);
    return seats.map(({ table, u, side }, i) => ({
      seat: "beerTable",
      table: tables[table],
      at: placeAt(u, tables[table][1] + side * seatAt, side),
      look: CLOTHES[i % CLOTHES.length],
    }));
  }

  /**
   * Describe a terrace's customers who come and go with their reach.
   * @param {{name: string, seed: number, listPatrons: () => object[]}} options As create takes, and what lists the patrons.
   * @returns {{build: () => THREE.SkinnedMesh, update: Function, dispose: () => void}} build gives one mesh, which update({ time, dt,
   *   boat }) moves while the boat is near enough to see them, and dispose lets it go.
   */
  function createCustomers({ name, seed, listPatrons }) {
    let company = null;
    return {
      build() {
        company = create(listPatrons(), { name, seed });
        company.mesh.userData.staysApart = true;
        return company.mesh;
      },
      update(moment) {
        if (!company) return;
        const { x, z } = company.mesh.position;
        company.update(moment, Math.hypot(moment.boat.x - x, moment.boat.z - z) < AWAKE);
      },
      dispose() {
        company = null;
      },
    };
  }

  return { create, placePatrons, createCustomers, SHORT_SLEEVES };
})();
