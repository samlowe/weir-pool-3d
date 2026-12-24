/* People on the suspension footbridge: some watching the river, two talking, one taking photos and one walking across. */

/**
 * Create the people on the footbridge. They are a single mesh.
 *
 * Positions on the bridge are given as [x, y, z], with x metres from the middle of the deck towards the downstream
 * parapet, y the height above the datum and z metres along the bridge from the Ferry Road end. Each figure has its own space,
 * with its origin on the deck between its feet, facing +Z with +X to its left.
 *
 * @param {object} footbridge From createStructures: the bridge's frame, parapets and walking surface.
 * @returns {{group: THREE.Group, update: Function}} The people, and update({ time, dt, boat }), to be called every frame.
 */
WeirPool.createFootbridgePeople = ({ frame, parapetAt, footingAt, parapetTopAt }) => {
  const { clamp, lerp, smoothstep } = WeirPool.util;
  const { createRig, addFigure, blob, loft, soleDepth, BODY } = WeirPool.figures;
  const { damp } = THREE.MathUtils;

  const UP = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1);
  const LEFT = 0;
  const RIGHT = 1;
  const SIDES = [1, -1];
  const DOWNSTREAM = Math.PI / 2;
  const UPSTREAM = -DOWNSTREAM;
  const HEAD_RISE = BODY.waist + BODY.neckRise + BODY.neck;
  const PARAPET_HEIGHT = 1.17;
  const HAND_THICKNESS = 0.016;
  /** How far a head can turn from straight ahead, and how far round the boat can be before a person stops trying. */
  const NECK_LIMIT = 1.2;
  const NOTICE_LIMIT = 1.9;

  const COLORS = {
    lens: 0x15181b,
    phone: 0x17191c,
    cup: 0xe9e2d2,
    cupLid: 0x3a2f28,
    strap: 0x2a2d30,
  };

  /* Clothes as rows of [height above the hip joints, half width, half depth, centre z], from the neck down. */
  const JACKET = [
    [0.478, 0.082, 0.07, -0.012],
    [0.445, 0.162, 0.092, -0.01],
    [0.4, 0.196, 0.113, -0.006],
    [0.3, 0.192, 0.134, 0],
    [0.17, 0.182, 0.138, 0.008],
    [0.04, 0.188, 0.146, 0.004],
    [-0.11, 0.204, 0.166, 0.004],
    [-0.115, 0.15, 0.11, -0.01],
  ];
  const SHIRT = [
    [0.475, 0.075, 0.064, -0.012],
    [0.445, 0.156, 0.088, -0.01],
    [0.4, 0.19, 0.106, -0.006],
    [0.31, 0.184, 0.126, 0],
    [0.18, 0.166, 0.12, 0.002],
    [0.05, 0.172, 0.13, 0],
    [-0.07, 0.19, 0.152, 0],
    [-0.075, 0.15, 0.115, -0.014],
  ];
  const FITTED_TOP = [
    [0.475, 0.068, 0.058, -0.012],
    [0.445, 0.142, 0.08, -0.01],
    [0.4, 0.174, 0.098, -0.004],
    [0.3, 0.156, 0.128, 0.012],
    [0.2, 0.137, 0.106, 0.004],
    [0.12, 0.136, 0.1, 0],
    [0.02, 0.166, 0.128, -0.004],
    [-0.06, 0.192, 0.157, -0.002],
    [-0.065, 0.15, 0.11, -0.01],
  ];

  const [origin, mooring] = [frame.at(0, 0, 0), new THREE.Matrix4()];
  const group = new THREE.Group();
  group.position.set(...origin);
  group.rotation.y = frame.angle;
  group.updateMatrix();
  mooring.copy(group.matrix).invert();

  const rig = createRig();
  const boatPosition = new THREE.Vector3();
  const sight = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  const scaled = new THREE.Vector3();
  const spot = new THREE.Vector3();

  /* ---------- Building people ---------- */

  /** Put a figure's space on the bridge, facing a way measured from +Z towards +X. */
  function stand(person, x, y, z, facing) {
    person.facing = facing;
    turned.setFromAxisAngle(UP, facing);
    person.base.compose(spot.set(x, y, z), turned, scaled.copy(ONE).multiplyScalar(person.scale));
    person.inverse.copy(person.base).invert();
  }

  /**
   * Add a person.
   * @param {{x: number, z: number, facing: number, scale: number, look: object}} details Where they stand, the way they
   *   face, their size against a height of 1.72 m, and what they wear.
   * @returns {object} The person, with the figure's pose, its bones, and where its head is turned.
   */
  function addPerson({ x = 0, z = 0, facing = 0, scale, look }) {
    const person = {
      scale,
      facing,
      base: new THREE.Matrix4(),
      inverse: new THREE.Matrix4(),
      gaze: null,
      interest: 0,
      distance: Infinity,
      headSize: look.headSize ?? 1,
    };
    stand(person, x, footingAt(z), z, facing);
    Object.assign(person, addFigure(rig, { base: person.base, look }));
    for (const hand of person.pose.hands) hand.wrist = new THREE.Vector3(0, 1, 0);
    return person;
  }

  /** Dress a person in an extra part of one colour, moved by a bone and placed from their hips, or their head's middle. */
  function wear(person, geometry, bone, color) {
    if (bone === "head") {
      const { headSize } = person;
      geometry.scale(headSize, headSize, headSize).translate(0, HEAD_RISE, 0);
    }
    rig.addPart(geometry, person.bones[bone], color);
  }

  /** Create a closed shape of one colour from rows like those of the clothes. */
  const shell = (rows, sides = 10) =>
    loft(
      rows.map(([y, rx, rz, z = 0]) => ({ y, rx, rz, z, color: 0xffffff })),
      sides,
    );

  /** Add a turned-down collar, and the front of a shirt showing in the opening of a jacket. */
  function addCollar(person, color, shirtColor) {
    const rows = [
      [0.515, 0.066, 0.062, -0.008],
      [0.5, 0.078, 0.074, -0.008],
      [0.462, 0.1, 0.09, -0.008],
      [0.455, 0.08, 0.07, -0.008],
    ];
    wear(person, shell(rows), "chest", color);
    if (shirtColor !== undefined)
      wear(person, blob([0, 0.41, 0.076], [0.036, 0.085, 0.036], 6, 5), "chest", shirtColor);
  }

  /** Carry short hair down the back of the head to the nape. */
  function addBackHair(person, color) {
    wear(person, blob([0, -0.012, -0.04], [0.078, 0.082, 0.07], 9, 6), "head", color);
  }

  /** Add a flat cloth cap with a short peak. */
  function addFlatCap(person, color) {
    const dome = blob([0, 0, 0], [0.094, 0.045, 0.12], 10, 6).rotateX(0.16);
    wear(person, dome.translate(0, 0.076, 0.002), "head", color);
    wear(
      person,
      blob([0, 0, 0], [0.06, 0.008, 0.042], 8, 4).rotateX(0.3).translate(0, 0.052, 0.112),
      "head",
      color,
    );
  }

  /** Add spectacles. */
  function addGlasses(person) {
    for (const side of SIDES)
      wear(
        person,
        new THREE.TorusGeometry(0.018, 0.0028, 3, 8).translate(side * 0.028, 0.008, 0.095),
        "head",
        COLORS.lens,
      );
  }

  /** Height of the deck under a shoe, which stands on the higher of two bays where it crosses from one to the next. */
  const footingUnder = (z) => Math.max(footingAt(z - 0.12), footingAt(z + 0.12));

  /** Move a foot to a place in the figure's space, flat on the deck, with its toes turned out by an angle. */
  function plantFoot(person, i, x, z, splay = 0.16) {
    const foot = person.pose.feet[i];
    spot.set(x, 0, z).applyMatrix4(person.base);
    spot.y = footingUnder(spot.z);
    foot.ankle.copy(spot.applyMatrix4(person.inverse));
    foot.ankle.y += BODY.ankle;
    foot.yaw = SIDES[i] * splay;
    foot.knee.set(SIDES[i] * 0.2, 0.1, 1);
  }

  /** Find the point in a figure's space above the top of the nearer parapet, a distance along the bridge from the person. */
  function parapetPoint(person, target, { ahead, inward = 0, above = HAND_THICKNESS }) {
    spot.setFromMatrixPosition(person.base);
    const z = spot.z + ahead;
    return target
      .set(Math.sign(spot.x) * (parapetAt - inward), parapetTopAt(z) + above, z)
      .applyMatrix4(person.inverse);
  }

  /** Turn a hand palm down, its fingers pointing a way in the figure's space and sloping down by an angle. */
  function layHand(hand, heading, slope = 0) {
    const flat = Math.cos(slope);
    hand.wrist.set(-Math.sin(heading) * flat, Math.sin(slope), -Math.cos(heading) * flat);
    hand.bar.set(Math.cos(heading), 0, -Math.sin(heading));
  }

  /** Turn a hand to hang from the wrist with its palm towards the body. */
  function hangHand(hand, i) {
    hand.wrist.set(0, 1, 0);
    hand.bar.set(0, 0, -SIDES[i]);
  }

  /** Turn a hand thumb up, as if round a cup, its fingers pointing a way in the figure's space. */
  function cupHand(hand, i, heading) {
    hand.wrist.set(-Math.sin(heading), 0, -Math.cos(heading));
    hand.bar.set(0, -SIDES[i], 0);
  }

  /* ---------- Behaviour ---------- */

  /** A slow drift between -1 and 1 that lingers at each end, different for each seed. */
  const drift = (time, seconds, seed) =>
    Math.tanh(
      2.2 * Math.sin((time / seconds) * Math.PI * 2 + seed) +
        0.7 * Math.sin((time / seconds) * 4.4 + seed * 3),
    );

  /**
   * Turn a person's head after the lifeboat while it is near and not behind them, and otherwise where they would look.
   * @param {object} person
   * @param {number} restTurn Way they look when the boat is of no interest, in the figure's space.
   * @param {number} restTilt How far up they look then.
   * @param {number} range Metres within which they notice the boat.
   * @param {number} dt Seconds since the last frame.
   */
  function watch(person, restTurn, restTilt, range, dt) {
    const { pose, headCentre } = person;
    sight.copy(boatPosition).applyMatrix4(person.inverse).sub(headCentre);
    const bearing = Math.atan2(sight.x, sight.z);
    const flat = Math.hypot(sight.x, sight.z);
    person.distance = flat * person.scale;
    const isNoticed = person.distance < range && Math.abs(bearing) < NOTICE_LIMIT;
    const interest = isNoticed ? 1 : 0;
    const turn = isNoticed ? clamp(bearing, -NECK_LIMIT, NECK_LIMIT) : restTurn;
    const tilt = isNoticed ? clamp(Math.atan2(sight.y, flat), -0.7, 0.2) : restTilt;
    if (person.gaze === null) {
      person.gaze = { turn, tilt };
      person.interest = interest;
    }
    person.gaze.turn = damp(person.gaze.turn, turn, 2.6, dt);
    person.gaze.tilt = damp(person.gaze.tilt, tilt, 2.6, dt);
    person.interest = damp(person.interest, interest, 2, dt);
    pose.turn = person.gaze.turn;
    pose.tilt = person.gaze.tilt;
  }

  /** Rest a person's weight on one leg and then the other, with a slight sway of breathing. */
  function shiftWeight(person, time, seconds, seed) {
    const { pose, rest } = person;
    const lean = drift(time, seconds, seed);
    const breath = Math.sin(time * 1.5 + seed);
    pose.hips.set(rest.x + lean * 0.028, rest.y - 0.004 + 0.003 * breath, rest.z);
    pose.sway = rest.sway - lean * 0.045;
    pose.curve = rest.curve + breath * 0.007;
  }

  /** Remember how a person stands, for shiftWeight. */
  function settle(person, { x = 0, y, z = 0, pitch = 0, curve = 0, sway = 0 }) {
    person.rest = { x, y, z, sway, curve };
    person.pose.pitch = pitch;
    person.pose.hips.set(x, y, z);
  }

  /** An older man with his arms folded on the upstream parapet, watching the river. */
  function createGrandfather() {
    const z = 20.42;
    const person = addPerson({
      x: -0.955,
      z,
      facing: UPSTREAM,
      scale: 1.04,
      look: {
        skin: 0xdca285,
        hair: 0xc9c6bf,
        top: 0x4d5a3e,
        sleeve: 2,
        looseSleeves: 0.007,
        bottoms: 0x9b8a6b,
        leg: 2,
        looseLegs: 0.014,
        socks: null,
        shoes: 0x4a3222,
        torso: JACKET,
        hem: -0.112,
        hasOpenHands: true,
      },
    });
    addCollar(person, 0x5b4a35, 0xd9d3c4);
    addBackHair(person, 0xc9c6bf);
    addFlatCap(person, 0x6f6a58);
    addGlasses(person);
    settle(person, { y: 0.925, z: -0.05, pitch: 0.2, curve: 0.12 });
    plantFoot(person, LEFT, 0.12, -0.12);
    plantFoot(person, RIGHT, -0.13, 0.03, 0.25);
    person.pose.hands.forEach((hand, i) => {
      const side = SIDES[i];
      parapetPoint(person, hand.grip, {
        ahead: side * -0.075,
        inward: i ? 0.03 : -0.02,
        above: i ? 0.066 : 0.03,
      });
      layHand(hand, -side * 1.45, 0.05);
      hand.elbow.set(side, -0.15, 0.35);
    });
    return (time, dt) => {
      watch(person, 0.25 * drift(time, 31, 1), -0.16, 90, dt);
      shiftWeight(person, time, 37, 0.4);
      person.solve();
    };
  }

  /** A girl beside him, holding on to the parapet, who waves when the lifeboat comes close. */
  function createGranddaughter() {
    const z = 19.45;
    const person = addPerson({
      x: -1.0,
      z,
      facing: UPSTREAM,
      scale: 0.83,
      look: {
        skin: 0xe2ac8d,
        hair: 0x7a4a26,
        hasPonytail: true,
        headSize: 1.13,
        top: 0xe0a21f,
        sleeve: 2,
        looseSleeves: 0.008,
        bottoms: 0x3b4a78,
        leg: 2,
        looseLegs: 0.004,
        socks: null,
        shoes: 0xc4473f,
        torso: JACKET,
        hem: -0.112,
        hasOpenHands: true,
      },
    });
    wear(person, blob([0, 0.46, -0.1], [0.1, 0.06, 0.06], 8, 5), "chest", 0xc88c14);
    settle(person, { y: 0.937, z: -0.02, pitch: 0.06, curve: 0.02 });
    plantFoot(person, LEFT, 0.09, -0.05);
    plantFoot(person, RIGHT, -0.1, 0.02);
    const holding = SIDES.map((side) =>
      parapetPoint(person, new THREE.Vector3(), { ahead: side * 0.16, inward: 0.015 }),
    );
    const raised = new THREE.Vector3(-0.31, 1.83, 0.13);
    let greeting = 0;

    /** Hold the parapet with one hand and wave with the other, by an amount from 0 to 1. */
    function moveHands(time, amount) {
      const [left, right] = person.pose.hands;
      left.grip.copy(holding[LEFT]);
      layHand(left, -0.15, 0.1);
      left.elbow.set(0.6, -1, -0.2);
      const swing = Math.sin(time * 7.5) * amount;
      right.grip.lerpVectors(holding[RIGHT], raised, amount);
      right.grip.x += swing * 0.085;
      right.grip.z -= Math.sin(amount * Math.PI) * 0.1;
      const upward = (amount * Math.PI) / 2;
      layHand(right, 0.15 * (1 - amount), 0.1 - upward - 0.1 * amount);
      right.wrist.x -= swing * 0.35;
      right.wrist.normalize();
      right.bar.set(1, 0, 0).addScaledVector(right.wrist, -right.wrist.x).normalize();
      right.elbow.set(-1, -0.5, -0.6);
    }

    return (time, dt) => {
      watch(person, 0.35 * drift(time, 17, 4), -0.12, 90, dt);
      shiftWeight(person, time, 19, 2);
      const isWaving = person.interest > 0.5 && person.distance < 48 && time % 16 < 9;
      greeting = damp(greeting, isWaving ? 1 : 0, 4, dt);
      moveHands(time, greeting);
      person.solve();
    };
  }

  /** A man on the downstream side, one hand on the parapet, talking to the woman beside him. */
  function createTalker() {
    const z = 16.95;
    const person = addPerson({
      x: 0.86,
      z,
      facing: 0.42,
      scale: 1.05,
      look: {
        skin: 0xa8714c,
        hair: 0x1c1613,
        top: 0x8fb0c9,
        sleeve: 1.15,
        looseSleeves: 0.007,
        bottoms: 0x28324a,
        leg: 2,
        looseLegs: 0.012,
        socks: null,
        shoes: 0x8a6a48,
        torso: SHIRT,
        hem: -0.072,
        hasOpenHands: true,
      },
    });
    wear(person, blob([0, -0.077, 0.03], [0.062, 0.05, 0.067], 9, 6), "head", 0x1c1613);
    addBackHair(person, 0x1c1613);
    addCollar(person, 0x9dbbd1);
    settle(person, { y: 0.937, pitch: 0.02, sway: 0.03 });
    plantFoot(person, LEFT, 0.12, 0.05, 0.3);
    plantFoot(person, RIGHT, -0.11, -0.04, 0.2);
    const [left, right] = person.pose.hands;
    parapetPoint(person, left.grip, { ahead: 0.27 });
    layHand(left, 0.55, 0.12);
    left.elbow.set(0.5, -1, -0.5);
    const pocket = new THREE.Vector3(-0.155, 0.85, 0.035);
    const gesture = new THREE.Vector3(-0.17, 1.16, 0.33);
    return (time, dt) => {
      watch(person, 0.05 + 0.1 * drift(time, 13, 1), -0.05, 45, dt);
      shiftWeight(person, time, 29, 3);
      const speaking = smoothstep(0.25, 0.8, Math.sin(time * 0.42)) * (1 - person.interest);
      person.pose.tilt += speaking * 0.05 * Math.sin(time * 3.1);
      right.grip.lerpVectors(pocket, gesture, speaking);
      right.grip.y += speaking * 0.035 * Math.sin(time * 4.3);
      right.grip.x -= speaking * 0.03 * Math.sin(time * 2.9);
      hangHand(right, RIGHT);
      right.wrist.set(-0.25 * speaking, 1 - speaking, -speaking).normalize();
      right.bar.set(0, speaking, 1 - speaking).normalize();
      right.bar.addScaledVector(right.wrist, -right.bar.dot(right.wrist)).normalize();
      right.elbow.set(-1, -0.4, -0.7);
      person.solve();
    };
  }

  /** The woman he is talking to, in a long skirt, with a forearm on the parapet and a cup in her other hand. */
  function createListener() {
    const z = 17.97;
    const person = addPerson({
      x: 0.9,
      z,
      facing: Math.PI - 0.55,
      scale: 0.965,
      look: {
        skin: 0x6b4430,
        hair: 0x17110f,
        top: 0xb5452f,
        sleeve: 2,
        looseSleeves: 0.004,
        bottoms: 0x2f4d49,
        leg: 1,
        socks: null,
        shoes: 0x3b2a24,
        torso: [
          ...FITTED_TOP.slice(0, 6),
          [0.02, 0.152, 0.112, -0.004],
          [-0.06, 0.16, 0.12, -0.01],
        ],
        hem: 0.1,
        hasOpenHands: true,
      },
    });
    const skirt = [
      [0.13, 0.13, 0.095, 0],
      [0.12, 0.146, 0.112, 0],
      [0.02, 0.172, 0.132, -0.006],
      [-0.1, 0.188, 0.15, -0.012],
      [-0.35, 0.212, 0.178, -0.006],
      [-0.58, 0.24, 0.205, 0],
      [-0.585, 0.2, 0.17, 0],
    ];
    wear(person, shell(skirt, 14), "pelvis", 0x2f4d49);
    wear(person, blob([0, 0.045, -0.04], [0.108, 0.1, 0.105], 10, 7), "head", 0x17110f);
    wear(person, blob([0, 0.13, -0.075], [0.06, 0.052, 0.058], 8, 5), "head", 0x17110f);
    settle(person, { x: -0.03, y: 0.937, pitch: 0.03, sway: -0.07 });
    plantFoot(person, LEFT, 0.07, 0.02);
    plantFoot(person, RIGHT, -0.09, 0.05);
    const [left, right] = person.pose.hands;
    parapetPoint(person, right.grip, { ahead: -0.3, inward: 0.02 });
    layHand(right, -0.45, 0.12);
    right.elbow.set(0.1, -1, -0.5);
    const cup = rig.addBone();
    const cupPlace = new THREE.Vector3();
    const [cupX, cupY, cupZ] = [new THREE.Vector3(1, 0, 0), UP, new THREE.Vector3(0, 0, 1)];
    rig.addPart(new THREE.CylinderGeometry(0.04, 0.03, 0.1, 8), cup, COLORS.cup);
    rig.addPart(
      new THREE.CylinderGeometry(0.036, 0.042, 0.014, 8).translate(0, 0.056, 0),
      cup,
      COLORS.cupLid,
    );
    return (time, dt) => {
      watch(person, 0.02 + 0.08 * drift(time, 11, 5), 0.06, 45, dt);
      shiftWeight(person, time, 41, 5);
      person.pose.tilt += 0.03 * Math.sin(time * 2.3) * smoothstep(0.4, 0.9, Math.sin(time * 0.31));
      cupPlace.set(0.1, 1.14 + 0.012 * Math.sin(time * 0.9), 0.3);
      left.grip.copy(cupPlace);
      left.grip.x += 0.052;
      left.grip.z -= 0.012;
      cupHand(left, LEFT, -0.35);
      left.elbow.set(0.7, -1, -0.3);
      person.solve();
      rig.placeBone(cup, person.base, cupPlace, cupX, cupY, cupZ);
    };
  }

  /** A young woman on the upstream side who raises her phone to photograph the lifeboat as it passes. */
  function createPhotographer() {
    const z = 23.35;
    const person = addPerson({
      x: -0.9,
      z,
      facing: UPSTREAM + 0.12,
      scale: 0.985,
      look: {
        skin: 0xe6b497,
        hair: 0xa9632f,
        top: 0x5f86ab,
        sleeve: 1.8,
        looseSleeves: 0.007,
        bottoms: 0x202227,
        leg: 2,
        looseLegs: 0.003,
        socks: null,
        shoes: 0xe8e5dc,
        torso: FITTED_TOP.map(([y, rx, rz, centre]) => [y, rx * 1.06, rz * 1.07, centre]),
        hem: -0.062,
        hasOpenHands: true,
      },
    });
    addCollar(person, 0x54799c, 0xf0ede6);
    wear(
      person,
      shell(
        [
          [0.05, 0.05, 0.03, -0.075],
          [0.03, 0.09, 0.062, -0.052],
          [-0.05, 0.095, 0.066, -0.048],
          [-0.13, 0.09, 0.058, -0.056],
          [-0.19, 0.066, 0.036, -0.068],
        ],
        10,
      ),
      "head",
      0xa9632f,
    );
    const bagStrap = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        [
          [-0.1, 0.48, -0.02],
          [-0.06, 0.4, 0.115],
          [0.05, 0.22, 0.128],
          [0.16, 0.06, 0.07],
          [0.19, -0.02, 0],
        ].map((point) => new THREE.Vector3(...point)),
      ),
      8,
      0.009,
      4,
    );
    rig.addPart(bagStrap, person.bones.pelvis, 0x6d4a2e, {
      bone: person.bones.chest,
      weightAt: (_, y) => smoothstep(0, 0.22, y),
    });
    wear(person, blob([0.205, -0.08, 0], [0.04, 0.08, 0.1], 8, 6), "pelvis", 0x7d5636);
    settle(person, { y: 0.937 });
    plantFoot(person, LEFT, 0.11, 0.05);
    plantFoot(person, RIGHT, -0.11, -0.06, 0.25);

    const phone = rig.addBone();
    rig.addPart(new THREE.BoxGeometry(0.152, 0.074, 0.009), phone, COLORS.phone);
    rig.addPart(
      new THREE.BoxGeometry(0.026, 0.026, 0.004).translate(0.055, 0.018, 0.006),
      phone,
      0x4a4f55,
    );
    const place = new THREE.Vector3();
    const [across, upward, outward] = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];

    /** Hold the phone up to the eyes, or down at the chest, aimed the way she looks, with a hand at each end. */
    function holdPhone(raised) {
      const { pose, headCentre } = person;
      const turn = pose.turn * lerp(0.4, 1, raised);
      const pitch = lerp(-0.75, pose.tilt, raised);
      across.set(Math.cos(turn), 0, -Math.sin(turn));
      outward.set(
        Math.sin(turn) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(turn) * Math.cos(pitch),
      );
      upward.crossVectors(outward, across);
      place.copy(headCentre).addScaledVector(outward, lerp(0.3, 0.37, raised));
      place.y -= lerp(0.17, 0.02, raised);
      for (let i = 0; i < 2; i++) {
        const side = SIDES[i];
        const { grip, wrist, bar, elbow } = pose.hands[i];
        grip
          .copy(place)
          .addScaledVector(across, side * 0.09)
          .addScaledVector(upward, -0.035);
        wrist
          .copy(across)
          .multiplyScalar(side * 0.35)
          .addScaledVector(upward, -1)
          .normalize();
        bar.copy(outward).multiplyScalar(side);
        elbow.set(side * 0.45, -1, 0);
      }
      person.solve();
      rig.placeBone(phone, person.base, place, across, upward, outward);
    }

    return (time, dt) => {
      watch(person, 0.45 * drift(time, 23, 2), -0.1, 75, dt);
      shiftWeight(person, time, 33, 1);
      person.pose.twist = person.gaze.turn * 0.62;
      person.solveTorso();
      holdPhone(smoothstep(0.15, 0.9, person.interest));
    };
  }

  /* ---------- Walking ---------- */

  /**
   * The walk is counted in cycles of two steps. Each lap goes to the far end of the bridge and back, with a pause at the
   * parapet at both ends. A foot rests on the deck for STANCE of a cycle either side of the moment it is under the body.
   */
  const WALK = {
    ends: [5.2, 60.6],
    cyclesPerSecond: 0.88,
    pauseSeconds: 17,
    startSeconds: 21,
    lane: 0.02,
    restAt: 0.95,
  };
  const STRIDE = 1.3;
  const STANCE = 0.3;
  const RAMP = 1.5;
  const WALK_LENGTH = WALK.ends[1] - WALK.ends[0];
  const LEG_CYCLES = Math.round(WALK_LENGTH / STRIDE + RAMP + 0.5);
  const MOVING_CYCLES = LEG_CYCLES - 0.5;
  const EASE_SECONDS = 0.7;
  const LEG_SECONDS = LEG_CYCLES / WALK.cyclesPerSecond + EASE_SECONDS;

  /** Distance covered by time t when speeding up from rest to 1 and slowing to rest again over a total time. */
  function easedTravel(t, total, ramp) {
    if (t < ramp) return (t * t) / (2 * ramp);
    if (t > total - ramp) return total - ramp - (total - t) ** 2 / (2 * ramp);
    return t - ramp / 2;
  }

  /** Count the cycles walked by a time, standing still during each pause with both feet on the deck. */
  function cyclesAt(time) {
    const spell = LEG_SECONDS + WALK.pauseSeconds;
    const elapsed = time + WALK.startSeconds;
    const legs = Math.floor(elapsed / spell);
    const walking = Math.min(elapsed - legs * spell, LEG_SECONDS);
    return (
      legs * LEG_CYCLES +
      0.25 +
      easedTravel(walking, LEG_SECONDS, EASE_SECONDS) * WALK.cyclesPerSecond
    );
  }

  /** Find where a walking body is after a number of cycles: x, z, the way it faces, and how much it is striding out. */
  function walkerAt(cycles, target) {
    const legs = Math.floor((cycles - 0.25) / LEG_CYCLES);
    const moved = clamp(cycles - 0.25 - legs * LEG_CYCLES - 0.25, 0, MOVING_CYCLES);
    const isReturning = Math.abs(legs % 2) === 1;
    const from = isReturning ? 1 : 0;
    const side = isReturning ? 1 : -1;
    const share = easedTravel(moved, MOVING_CYCLES, RAMP) / (MOVING_CYCLES - RAMP);
    const leaving = smoothstep(0, 2.2, moved);
    const arriving = smoothstep(MOVING_CYCLES - 2.2, MOVING_CYCLES, moved);
    target.x = side * WALK.restAt * (1 - leaving) - side * WALK.restAt * arriving;
    target.x += WALK.lane * leaving * (1 - arriving);
    target.z = lerp(WALK.ends[from], WALK.ends[1 - from], share);
    target.facing = UPSTREAM + Math.PI * legs + (leaving + arriving) * DOWNSTREAM;
    target.striding =
      smoothstep(0, 1.5, moved) * (1 - smoothstep(MOVING_CYCLES - 1.5, MOVING_CYCLES, moved));
    return target;
  }

  const print = { x: 0, z: 0, facing: 0, striding: 0 };

  /**
   * Find an ankle while its foot is on the deck. The shoe turns about its heel as it lands and its toes as it leaves.
   * @param {number} landed The cycle count at which the body is over the foot.
   * @param {number} i Which foot.
   * @param {number} phase Cycles since then, from -STANCE to STANCE.
   * @param {number} striding How much of a full stride is being taken.
   * @param {number} scale The person's size.
   * @param {{position: THREE.Vector3, facing: number, pitch: number, footing: number}} target Where to put the answer.
   */
  function footOnDeck(landed, i, phase, striding, scale, target) {
    walkerAt(landed, print);
    const heel = 0.3 * (1 - smoothstep(-STANCE, -0.17, phase));
    const toe = 0.52 * smoothstep(0.05, STANCE, phase);
    const pitch = (heel - toe) * striding;
    const pivot = pitch > 0 ? -0.03 : 0.135;
    const [sine, cosine] = [Math.sin(pitch), Math.cos(pitch)];
    const ahead = (pivot - pivot * cosine - BODY.ankle * sine) * scale;
    const rise = (soleDepth(pitch) + 0.002) * scale;
    const facing = print.facing + SIDES[i] * 0.09;
    const aside = SIDES[i] * 0.085 * scale;
    const x = print.x + Math.cos(print.facing) * aside;
    const z = print.z - Math.sin(print.facing) * aside;
    target.footing = footingUnder(z);
    target.position.set(
      x + Math.sin(facing) * ahead,
      target.footing + rise,
      z + Math.cos(facing) * ahead,
    );
    target.facing = facing;
    target.pitch = pitch;
  }

  /** A man with a rucksack who strolls across the bridge and back, stopping to look at the river at each end. */
  function createWalker() {
    const person = addPerson({
      scale: 1.01,
      look: {
        skin: 0xc98d68,
        hair: 0x5a3b22,
        top: 0x6d3f52,
        sleeve: 0.72,
        looseSleeves: 0.012,
        bottoms: 0x6b6a55,
        leg: 0.88,
        looseLegs: 0.018,
        socks: 0x4b4f55,
        shoes: 0x3c5f73,
        torso: SHIRT,
        hem: -0.072,
        hasOpenHands: true,
      },
    });
    addRucksack(person);
    addBackHair(person, 0x5a3b22);
    const body = { x: 0, z: 0, facing: 0, striding: 0 };
    const step = { position: new THREE.Vector3(), facing: 0, pitch: 0, footing: 0 };
    const lifted = { position: new THREE.Vector3(), facing: 0, pitch: 0, footing: 0 };
    const onParapet = new THREE.Vector3();
    const { pose } = person;

    /** Move one foot: planted while it carries the body, and otherwise swinging to where it will land next. */
    function placeFoot(i, cycles) {
      const count = cycles - i * 0.5;
      const landed = Math.round(count);
      const phase = count - landed;
      const { striding } = body;
      if (Math.abs(phase) <= STANCE)
        footOnDeck(landed + i * 0.5, i, phase, striding, person.scale, step);
      else {
        const left = phase > 0 ? landed : landed - 1;
        const swing = (count - left - STANCE) / (1 - 2 * STANCE);
        footOnDeck(left + i * 0.5, i, STANCE, striding, person.scale, step);
        footOnDeck(left + 1 + i * 0.5, i, -STANCE, striding, person.scale, lifted);
        const eased = lerp(swing, smoothstep(0, 1, swing), 0.7);
        step.position.lerp(lifted.position, eased);
        step.position.y += Math.sin(swing * Math.PI) * lerp(0.035, 0.045, striding);
        step.facing = lerp(step.facing, lifted.facing, eased);
        step.pitch = lerp(step.pitch, lifted.pitch, eased);
        const footing = lerp(step.footing, lifted.footing, eased);
        const lowest = footing + soleDepth(step.pitch) * person.scale;
        step.position.y = Math.max(step.position.y, lowest);
      }
      const foot = pose.feet[i];
      foot.ankle.copy(step.position).applyMatrix4(person.inverse);
      foot.pitch = step.pitch;
      foot.yaw = step.facing - body.facing;
      foot.knee.set(SIDES[i] * 0.12, 0.1, 1);
    }

    /** Swing each arm against its leg, or lay the hands on the parapet, by a share from 0 to 1. */
    function placeHand(i, cycles, resting) {
      const side = SIDES[i];
      const hand = pose.hands[i];
      const swing = Math.sin(cycles * Math.PI * 2) * side * (0.06 + 0.36 * body.striding);
      const reach = 0.565 - 0.02 * Math.abs(swing);
      const shoulder = person.shoulders[i];
      hangHand(hand, i);
      hand.grip.set(
        shoulder.x + side * 0.055,
        shoulder.y - Math.cos(swing) * reach,
        shoulder.z + Math.sin(swing) * reach + 0.03,
      );
      hand.elbow.set(side * 0.3, -0.2, -1);
      if (resting === 0) return;
      parapetPoint(person, onParapet, { ahead: -Math.sign(body.x) * side * 0.21 });
      const raised = smoothstep(0, 0.65, resting);
      const reached = smoothstep(0.5, 1, resting);
      hand.grip.set(
        lerp(hand.grip.x, onParapet.x, raised),
        lerp(hand.grip.y, onParapet.y + 0.07 * (1 - reached), raised),
        lerp(lerp(hand.grip.z, 0.16, raised), onParapet.z, reached),
      );
      const slope = ((1 - resting) * Math.PI) / 2 + 0.1 * resting;
      const roll = resting * DOWNSTREAM;
      hand.wrist.set(0, Math.sin(slope), -Math.cos(slope));
      hand.bar
        .set(Math.sin(roll), 0, -side * Math.cos(roll))
        .addScaledVector(hand.wrist, -hand.bar.dot(hand.wrist))
        .normalize();
    }

    return (time, dt) => {
      const cycles = cyclesAt(time);
      walkerAt(cycles, body);
      stand(person, body.x, parapetTopAt(body.z) - PARAPET_HEIGHT, body.z, body.facing);
      const { striding } = body;
      const beat = cycles * Math.PI * 2;
      const legs = Math.floor((cycles - 0.25) / LEG_CYCLES);
      const sinceRest = cycles - 0.25 - legs * LEG_CYCLES;
      const fromRest = Math.min(sinceRest, LEG_CYCLES - sinceRest);
      const resting = 1 - smoothstep(0, 0.8, fromRest);
      pose.hips.set(
        0.014 * Math.cos(beat) * striding + 0.02 * drift(time, 15, 2) * resting,
        lerp(0.93, 0.888 + 0.02 * Math.cos(beat * 2), striding),
        0,
      );
      pose.pitch = lerp(0.03, 0.07, striding) + 0.05 * resting;
      pose.twist = -0.11 * Math.sin(beat) * striding;
      pose.curve = 0.006 * Math.sin(time * 1.6);
      watch(person, 0.18 * drift(time, 21, 3), -0.06, 55, dt);
      person.solveTorso();
      for (let i = 0; i < 2; i++) {
        placeHand(i, cycles, resting);
        placeFoot(i, cycles);
      }
      person.solve();
    };
  }

  /** Add a rucksack and its straps. */
  function addRucksack(person) {
    const pack = [
      [0.47, 0.08, 0.035, -0.165],
      [0.44, 0.125, 0.07, -0.185],
      [0.3, 0.145, 0.088, -0.195],
      [0.1, 0.15, 0.096, -0.2],
      [0.04, 0.115, 0.06, -0.185],
    ];
    wear(person, shell(pack), "chest", 0x2f6f73);
    wear(person, blob([0, 0.16, -0.285], [0.1, 0.075, 0.03], 8, 5), "chest", 0x265a5e);
    for (const side of SIDES) {
      const route = [
        [0.09, 0.44, -0.14],
        [0.105, 0.468, -0.02],
        [0.115, 0.4, 0.105],
        [0.12, 0.27, 0.125],
        [0.165, 0.14, 0.03],
        [0.13, 0.08, -0.14],
      ].map(([x, y, z]) => new THREE.Vector3(side * x, y, z));
      const strap = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(route), 10, 0.016, 4);
      wear(person, strap, "chest", COLORS.strap);
    }
  }

  const animations = [
    createGrandfather(),
    createGranddaughter(),
    createTalker(),
    createListener(),
    createPhotographer(),
    createWalker(),
  ];
  const mesh = rig.finish(frame.length);
  group.add(mesh);

  /**
   * Move everyone.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update({ time, dt, boat }) {
    boatPosition.set(boat.x, boat.y + 0.8, boat.z).applyMatrix4(mooring);
    for (const animate of animations) animate(time, dt);
    rig.commit();
  }

  return { group, update };
};
