/* People about the locks: the keepers working the gate controls, visitors on the island and paddlers on the rollers' steps. */

/**
 * Create the people about the locks. They are two meshes: the keepers with their controls, and everyone else.
 *
 * Each figure has its own space, with its origin on the ground between its feet, facing +Z with +X to its left. Each
 * control pedestal has the same, with its operator on the -Z side.
 *
 * @returns {{group: THREE.Group, update: Function}} The people, and update({ time, dt, boat }), to be called every frame.
 */
WeirPool.createLockPeople = () => {
  const { world, util, lockIslandFrame, LOCK_CONTROL, LOCK_PORTAGE, lockRollerHeight } = WeirPool;
  const { createRig, addFigure, blob, shell, BODY, SHIRT } = WeirPool.figures;
  const { drift, watch, settle, shiftWeight, hangHand } = WeirPool.figures;
  const { lerp, smoothstep } = util;
  const GROUND = world.LEVELS.ground;

  const UP = new THREE.Vector3(0, 1, 0);
  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const LEFT = 0;
  const RIGHT = 1;
  const SIDES = [1, -1];
  const HEAD_RISE = BODY.waist + BODY.neckRise + BODY.neck;
  const HIP_HEIGHT = 0.935;
  /** How far the paving and lawns lie above the level of the ground. */
  const PAVING = 0.08;
  /** Metres from a control pedestal's middle back to its operator's hips. */
  const OPERATOR_STANCE = 0.55;

  const UNIFORM = {
    polo: 0x2b3f6b,
    collar: 0x38508a,
    button: 0x10162a,
    jacket: 0x1b2747,
    seam: 0x4d6390,
    webbing: 0x080b16,
    buckle: 0x8d949c,
    buckleCatch: 0x17191d,
    toggle: 0xc8382a,
    trousers: 0x181b23,
    shoes: 0x121316,
  };
  const CONTROL = {
    console: 0x3a4145,
    metal: 0xaab1b5,
    grip: 0x15171a,
    start: 0x2c8a4c,
    stop: 0xb8201f,
    lamp: 0xe0a21f,
  };

  /** The keepers, each at the pedestal nearest a map position. */
  const KEEPERS = [
    {
      post: [-285, -161.4],
      seed: 0.7,
      build: { width: 1.07, height: 1.04 },
      look: { skin: 0xc98d68, hair: 0x77695a },
      hasBeard: true,
    },
    {
      post: [-299.3, -202.4],
      seed: 3.9,
      build: { width: 0.93, height: 0.97 },
      look: { skin: 0x8a5a3c, hair: 0x17110f, hasPonytail: true },
      hasBeard: false,
    },
  ];
  /** Visitors, placed in metres along and across the island, facing an angle from along towards across. */
  const VISITORS = [
    { at: [36, 4.4], facing: -2.2, hands: "chat", top: 0xb8473a, bottoms: 0x3b4660 },
    { at: [35.5, 3.5], facing: 1.0, hands: "behind", top: 0xe4dfd2, bottoms: 0x6a5b48 },
    { at: [100, 3.9], facing: 1.6, hands: "behind", top: 0x4f6b3a, bottoms: 0x2c3140 },
    { at: [139.5, 3.4], facing: -1.6, hands: "hang", top: 0xd6b24a, bottoms: 0x3d5a80 },
    { at: [138.7, 2.6], facing: -1.3, hands: "hang", top: 0x7a4f86, bottoms: 0x25282e },
  ];
  const VISITOR_LOOKS = [
    { skin: 0xdca285, hair: 0x5a3b22 },
    { skin: 0xa8714c, hair: 0x1c1613, hasPonytail: true },
    { skin: 0xe6b497, hair: 0xc9c6bf },
    { skin: 0x6b4430, hair: 0x17110f },
    { skin: 0xe2ac8d, hair: 0xa9632f, hasPonytail: true },
  ];
  const PADDLERS = [
    { top: 0x2a2d31, vest: 0xe2502c, skin: 0xd49a78, hair: 0x6b4a2c },
    { top: 0x2a2d31, vest: 0x2a7a8c, skin: 0xb98060, hair: 0x201914, hasPonytail: true },
  ];

  const boatPosition = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const turned = new THREE.Quaternion();

  /* ---------- Crowds ---------- */

  /** Create a rig for the people around a map position, holding their space relative to it. */
  function createCrowd([x, z]) {
    return {
      rig: createRig(),
      origin: new THREE.Vector3(x, GROUND, z),
      target: new THREE.Vector3(),
      animations: [],
    };
  }

  /** Find the matrix that puts a space in a crowd at a map position, facing a map direction. */
  function placeIn(crowd, [x, y, z], [dx, dz], scale = new THREE.Vector3(1, 1, 1)) {
    turned.setFromAxisAngle(UP, Math.atan2(dx, dz));
    spot.set(x, y, z).sub(crowd.origin);
    return new THREE.Matrix4().compose(spot, turned, scale);
  }

  /**
   * Add a person to a crowd.
   * @param {object} crowd
   * @param {{at: number[], facing: number[], build: {width: number, height: number}, look: object}} details Where they
   *   stand as [x, y, z], the map direction they face, their size against a person 1.72 m tall, and what they wear.
   * @returns {object} The person, with the figure's pose and bones, and what watch needs.
   */
  function addPerson(crowd, { at, facing, build = { width: 1, height: 1 }, look }) {
    const scale = new THREE.Vector3(build.width, build.height, build.width);
    const base = placeIn(crowd, at, facing, scale);
    return {
      base,
      inverse: base.clone().invert(),
      scale: build.height,
      gaze: null,
      interest: 0,
      distance: Infinity,
      ...addFigure(crowd.rig, { base, look }),
    };
  }

  /** Stand a person with their feet at [x, z] places in their own space, flat on level ground. */
  function plantFeet(person, places) {
    places.forEach(([x, z, lift = 0], i) => {
      const foot = person.pose.feet[i];
      foot.ankle.set(x, BODY.ankle + lift, z);
      foot.yaw = SIDES[i] * 0.18;
      foot.knee.set(SIDES[i] * 0.2, 0.1, 1);
    });
  }

  /** Dress a person in a part of one colour, moved by a bone. */
  const wear = (crowd, person, bone, geometry, color) =>
    crowd.rig.addPart(geometry, person.bones[bone], color);

  /** Dress a person's torso in a part that bends at the waist just as the torso does. */
  const wearOnTorso = (crowd, person, geometry, color) =>
    crowd.rig.addPart(geometry, person.bones.pelvis, color, {
      bone: person.bones.chest,
      weightAt: (_, y) => smoothstep(0, 0.22, y),
    });

  /** Add a part placed from the middle of a person's head. */
  const wearOnHead = (crowd, person, geometry, color) =>
    wear(crowd, person, "head", geometry.translate(0, HEAD_RISE, 0), color);

  /** Carry hair down the back of the head, and grow a short beard if asked. */
  function addHair(crowd, person, color, hasBeard = false) {
    wearOnHead(crowd, person, blob([0, -0.008, -0.036], [0.078, 0.078, 0.07], 9, 6), color);
    if (hasBeard)
      wearOnHead(crowd, person, blob([0, -0.082, 0.04], [0.057, 0.038, 0.057], 9, 6), color);
  }

  /* ---------- Uniform ---------- */

  /** Create a closed triangular flap of a thickness, from three corners anticlockwise as seen from in front. */
  function flap(corners, thickness) {
    const front = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = front[1].clone().sub(front[0]).cross(front[2].clone().sub(front[0])).normalize();
    const back = front.map((corner) => corner.clone().addScaledVector(normal, -thickness));
    const faces = [front, [back[0], back[2], back[1]]];
    front.forEach((corner, i) => {
      const next = (i + 1) % 3;
      faces.push([corner, back[i], back[next]], [corner, back[next], front[next]]);
    });
    const geometry = new THREE.BufferGeometry().setFromPoints(faces.flat());
    geometry.setIndex([...Array(faces.length * 3).keys()]);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Add the polo shirt's collar, button placket and the ribbed bands of its short sleeves. */
  function addPoloShirt(crowd, person) {
    const stand = [
      [0.528, 0.064, 0.062, -0.006],
      [0.5, 0.072, 0.071, -0.006],
      [0.462, 0.09, 0.085, -0.008],
    ];
    wear(crowd, person, "chest", shell(stand, 12), UNIFORM.collar);
    for (const side of SIDES) {
      const corners = [
        [side * 0.006, 0.508, 0.077],
        [side * 0.04, 0.418, 0.128],
        [side * 0.086, 0.5, 0.066],
      ];
      wear(
        crowd,
        person,
        "chest",
        flap(side > 0 ? corners : corners.reverse(), 0.012),
        UNIFORM.collar,
      );
    }
    const placket = new THREE.BoxGeometry(0.026, 0.13, 0.008)
      .rotateX(-0.22)
      .translate(0, 0.375, 0.107);
    wearOnTorso(crowd, person, placket, UNIFORM.collar);
    for (const [y, z] of [
      [0.41, 0.105],
      [0.355, 0.118],
    ])
      wearOnTorso(crowd, person, blob([0, y, z], [0.006, 0.006, 0.004], 6, 4), UNIFORM.button);
    SIDES.forEach((side, i) => {
      const band = new THREE.CylinderGeometry(0.0545, 0.0535, 0.024, 8, 1, true).translate(
        side * BODY.shoulderSpread,
        BODY.waist + BODY.shoulderRise - 0.58 * BODY.upperArm,
        0,
      );
      crowd.rig.addPart(band, person.bones.sides[i].upperArm, UNIFORM.collar);
    });
  }

  /** The line of an inflatable lifejacket's left half, from the waist, over the shoulder to behind the neck. */
  const JACKET_LINE = [
    { at: [0.064, 0.082, 0.131], out: [0.25, 0, 1], width: 0.059, depth: 0.022 },
    { at: [0.073, 0.18, 0.126], out: [0.35, 0, 1], width: 0.065, depth: 0.026 },
    { at: [0.089, 0.31, 0.131], out: [0.35, 0.1, 1], width: 0.07, depth: 0.03 },
    { at: [0.108, 0.4, 0.108], out: [0.3, 0.5, 1], width: 0.061, depth: 0.028 },
    { at: [0.122, 0.462, 0.058], out: [0.25, 1, 0.7], width: 0.05, depth: 0.023 },
    { at: [0.118, 0.48, -0.012], out: [0.15, 1, 0], width: 0.047, depth: 0.02 },
    { at: [0.09, 0.47, -0.076], out: [0.2, 1, -0.7], width: 0.044, depth: 0.019 },
    { at: [0.046, 0.452, -0.105], out: [0.05, 0.5, -1], width: 0.045, depth: 0.018 },
  ];

  /** List the whole horseshoe of the lifejacket, from the left of the waist round the neck to the right. */
  function jacketStations() {
    const mirrored = JACKET_LINE.map(({ at: [x, y, z], out: [ox, oy, oz], ...size }) => ({
      at: [-x, y, z],
      out: [-ox, oy, oz],
      ...size,
    })).reverse();
    return [...JACKET_LINE, ...mirrored];
  }

  /**
   * Sample smooth frames along the lifejacket: a middle point, directions across and out from it, and its size there.
   * @param {number} count Samples wanted.
   */
  function sampleJacket(count) {
    const stations = jacketStations();
    const curveOf = (values) =>
      new THREE.CatmullRomCurve3(values.map((value) => new THREE.Vector3(...value)));
    const path = curveOf(stations.map(({ at }) => at));
    const outward = curveOf(stations.map(({ out }) => out));
    const sizes = curveOf(stations.map(({ width, depth }) => [width, depth, 0]));
    return Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      const tangent = path.getTangent(t);
      const out = outward.getPoint(t);
      out.addScaledVector(tangent, -out.dot(tangent)).normalize();
      const { x: width, y: depth } = sizes.getPoint(t);
      return { middle: path.getPoint(t), across: tangent.cross(out), out, width, depth };
    });
  }

  /** Create the padded tube of the lifejacket, flat towards the body and rounded off at both ends. */
  function jacketPadding(samples, sides = 10) {
    const ends = [0.55, 0.85];
    const position = [];
    const index = [];
    const squash = (value) => Math.sign(value) * Math.abs(value) ** 0.65;
    samples.forEach(({ middle, across, out, width, depth }, i) => {
      const size = ends[Math.min(i, samples.length - 1 - i)] ?? 1;
      for (let side = 0; side < sides; side++) {
        const turn = (side / sides) * Math.PI * 2;
        spot
          .copy(middle)
          .addScaledVector(across, squash(Math.cos(turn)) * width * size)
          .addScaledVector(out, squash(Math.sin(turn)) * depth * size);
        position.push(spot.x, spot.y, spot.z);
      }
    });
    const last = samples.length - 1;
    for (let ring = 0; ring < last; ring++)
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        const [a, b] = [ring * sides + side, ring * sides + next];
        index.push(a, a + sides, b + sides, a, b + sides, b);
      }
    for (const [ring, sample] of [
      [0, samples[0]],
      [last, samples[last]],
    ]) {
      const centre = position.length / 3;
      position.push(...sample.middle.toArray());
      for (let side = 0; side < sides; side++) {
        const edge = [ring * sides + side, ring * sides + ((side + 1) % sides)];
        index.push(centre, ...(ring ? edge : edge.reverse()));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Create a welt of stitching along one edge of the lifejacket's face, on the side given by 1 or -1. */
  function jacketSeam(samples, edge) {
    const points = samples.slice(1, -1).map(({ middle, across, out, width, depth }) =>
      middle
        .clone()
        .addScaledVector(across, edge * width * 0.72)
        .addScaledVector(out, depth * 0.88),
    );
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, 0.0045, 4);
  }

  /** Add a slim inflatable lifejacket with its waist belt, buckle and pull toggle. */
  function addLifejacket(crowd, person) {
    const samples = sampleJacket(41);
    wearOnTorso(crowd, person, jacketPadding(samples), UNIFORM.jacket);
    for (const edge of SIDES) wearOnTorso(crowd, person, jacketSeam(samples, edge), UNIFORM.seam);
    const belt = [
      [0.094, 0.181, 0.139, 0],
      [0.052, 0.183, 0.141, 0],
    ];
    wearOnTorso(crowd, person, shell(belt, 12), UNIFORM.webbing);
    const block = (size, at) => new THREE.BoxGeometry(...size).translate(...at);
    wearOnTorso(
      crowd,
      person,
      block([0.078, 0.052, 0.016], [0, 0.073, 0.152]),
      UNIFORM.buckleCatch,
    );
    wearOnTorso(crowd, person, block([0.038, 0.034, 0.008], [0, 0.073, 0.162]), UNIFORM.buckle);
    wearOnTorso(crowd, person, block([0.012, 0.045, 0.01], [-0.068, 0.045, 0.148]), UNIFORM.toggle);
  }

  /* ---------- Keepers and their controls ---------- */

  /** Add a turned button or lamp to a control desk. */
  const button = (radius, height, at) =>
    new THREE.CylinderGeometry(radius, radius, height, 10).translate(...at);

  /** Create a bar running across the desk, for a hand to close round. */
  const crossBar = (length, at, radius = 0.015) =>
    new THREE.CylinderGeometry(radius, radius, length, 8).rotateZ(Math.PI / 2).translate(...at);

  /**
   * Add the controls to the top of a pedestal: a desk with buttons, a grab rail and a lever.
   * @returns {{place: THREE.Matrix4, holds: THREE.Vector3, leverGrip: Function, setLever: Function}} The pedestal's space,
   *   where the rail is held, leverGrip(angle, target) to find the lever's handle, and setLever(angle) to move it.
   */
  function addControls(crowd, place) {
    const { rig } = crowd;
    const top = LOCK_CONTROL.top;
    const still = rig.addBone();
    const part = (geometry, color) => rig.addPart(geometry, still, color);
    part(new THREE.BoxGeometry(0.42, 0.05, 0.36).translate(0, top + 0.025, 0.02), CONTROL.console);
    part(crossBar(0.4, [0, top + 0.06, -0.225]), CONTROL.metal);
    for (const x of [-0.19, 0.19])
      part(new THREE.BoxGeometry(0.02, 0.07, 0.03).translate(x, top + 0.03, -0.228), CONTROL.metal);
    part(button(0.024, 0.026, [0.13, top + 0.06, -0.07]), CONTROL.start);
    part(button(0.024, 0.026, [0.06, top + 0.06, -0.07]), CONTROL.stop);
    part(button(0.014, 0.02, [0.13, top + 0.055, 0.05]), CONTROL.lamp);
    part(button(0.018, 0.018, [0.05, top + 0.055, 0.05]), CONTROL.metal);
    part(
      new THREE.BoxGeometry(0.05, 0.012, 0.1).translate(-0.11, top + 0.055, -0.06),
      CONTROL.grip,
    );

    const pivot = new THREE.Vector3(-0.11, top + 0.045, -0.06);
    const length = 0.095;
    const lever = rig.addBone(pivot.toArray());
    const stem = new THREE.CylinderGeometry(0.011, 0.014, length, 7);
    rig.addPart(stem.translate(pivot.x, pivot.y + length / 2, pivot.z), lever, CONTROL.metal);
    rig.addPart(crossBar(0.11, [pivot.x, pivot.y + length, pivot.z], 0.017), lever, CONTROL.grip);

    const [upward, forward] = [new THREE.Vector3(), new THREE.Vector3()];
    return {
      place,
      holds: new THREE.Vector3(0.13, top + 0.06, -0.225),
      /** Find the handle in the pedestal's space when the lever is tipped away from the operator by an angle. */
      leverGrip: (angle, target) =>
        target.set(pivot.x, pivot.y + Math.cos(angle) * length, pivot.z + Math.sin(angle) * length),
      /** Draw the still parts, and the lever tipped by an angle. */
      setLever(angle) {
        rig.placeBone(still, place, spot.set(0, 0, 0), X_AXIS, UP, Z_AXIS);
        upward.set(0, Math.cos(angle), Math.sin(angle));
        forward.set(0, -Math.sin(angle), Math.cos(angle));
        rig.placeBone(lever, place, pivot, X_AXIS, upward, forward);
      },
    };
  }

  /**
   * A lock-keeper working a gate's controls: one hand on the lever and one on the rail, looking from the desk to the gate,
   * and up at the lifeboat when it comes near.
   */
  function addKeeper(crowd, { post, seed, build, look, hasBeard }) {
    const distanceTo = ({ at: [x, z] }) => Math.hypot(x - post[0], z - post[1]);
    const { at, inboard } = WeirPool.lockControlPosts().reduce((best, candidate) =>
      distanceTo(candidate) < distanceTo(best) ? candidate : best,
    );
    const [ix, iz] = inboard;
    const person = addPerson(crowd, {
      at: [at[0] - ix * OPERATOR_STANCE, GROUND + PAVING, at[1] - iz * OPERATOR_STANCE],
      facing: inboard,
      build,
      look: {
        ...look,
        top: UNIFORM.polo,
        sleeve: 0.6,
        looseSleeves: 0.004,
        bottoms: UNIFORM.trousers,
        leg: 2,
        looseLegs: 0.011,
        socks: null,
        shoes: UNIFORM.shoes,
        hem: 0.04,
      },
    });
    addHair(crowd, person, look.hair, hasBeard);
    addPoloShirt(crowd, person);
    addLifejacket(crowd, person);
    const controls = addControls(crowd, placeIn(crowd, [at[0], GROUND, at[1]], inboard));
    const { pose } = person;
    settle(person, { y: HIP_HEIGHT, z: -0.015, pitch: 0.09, curve: 0.05 });
    plantFeet(person, [
      [0.13, 0.04],
      [-0.12, -0.07],
    ]);
    const handle = new THREE.Vector3();
    const [rail, lever] = pose.hands;
    const toPerson = (point) => point.applyMatrix4(controls.place).applyMatrix4(person.inverse);
    toPerson(rail.grip.copy(controls.holds));
    for (const [i, hand] of pose.hands.entries()) {
      hand.wrist = new THREE.Vector3(SIDES[i] * 0.12, 0.3, -1).normalize();
      hand.bar.set(1, 0, 0).addScaledVector(hand.wrist, -hand.wrist.x).normalize();
      hand.elbow.set(SIDES[i], -0.7, -0.4);
    }

    crowd.animations.push((time, dt) => {
      const lookingUp = smoothstep(0.1, 0.6, Math.sin(time * 0.37 + seed));
      watch(person, crowd.target, {
        turn: lerp(-0.12, 0.35 * drift(time, 19, seed), lookingUp),
        tilt: lerp(-0.62, -0.08, lookingUp),
        range: 60,
        dt,
      });
      shiftWeight(person, time, 27, seed);
      const attention = Math.max(lookingUp, person.interest);
      pose.pitch = lerp(0.1, 0.02, attention);
      pose.twist = pose.turn * 0.25;
      const angle = 0.42 * drift(time, 8, seed) * (1 - attention * 0.6);
      controls.leverGrip(angle, handle);
      toPerson(lever.grip.copy(handle));
      person.solve();
      controls.setLever(angle);
    });
  }

  /* ---------- Everyone else ---------- */

  /** Find the map direction of a facing angle measured from along the island towards across it. */
  function islandDirection(facing) {
    const [[x0, z0], [x1, z1]] = [
      lockIslandFrame.toWorld(0, 0),
      lockIslandFrame.toWorld(Math.cos(facing), Math.sin(facing)),
    ];
    return [x1 - x0, z1 - z0];
  }

  /** Where each way of standing puts a hand, from a person's shoulder, given 0 for the left or 1 for the right. */
  const ARM_POSES = {
    hang: (hand, i, shoulder) => {
      hand.grip.set(shoulder.x + SIDES[i] * 0.055, shoulder.y - 0.605, shoulder.z + 0.035);
      hand.elbow.set(SIDES[i] * 0.3, -0.2, -1);
    },
    behind: (hand, i, shoulder) => {
      hand.grip.set(SIDES[i] * 0.04, shoulder.y - 0.575, shoulder.z - 0.14);
      hand.elbow.set(SIDES[i] * 0.45, -0.2, -1);
    },
    chat: (hand, i, shoulder, time) => {
      ARM_POSES.hang(hand, i, shoulder);
      if (i === LEFT) return;
      const speaking = smoothstep(0.2, 0.8, Math.sin(time * 0.45));
      hand.grip.x += speaking * 0.08;
      hand.grip.y += speaking * (0.27 + 0.03 * Math.sin(time * 4.1));
      hand.grip.z += speaking * 0.26;
    },
  };

  /** A visitor standing about on the island, who turns to watch the lifeboat go by. */
  function addVisitor(crowd, { at: [along, across], facing, hands, top, bottoms }, i) {
    const [x, z] = lockIslandFrame.toWorld(along, across);
    const look = VISITOR_LOOKS[i];
    const height = 0.95 + ((i * 3) % 5) * 0.025;
    const person = addPerson(crowd, {
      at: [x, GROUND + PAVING, z],
      facing: islandDirection(facing),
      build: { width: 0.93 + ((i * 2) % 5) * 0.04, height },
      look: {
        ...look,
        top,
        bottoms,
        sleeve: i % 2 ? 2 : 0.65,
        leg: 2,
        looseLegs: 0.01,
        socks: null,
        torso: SHIRT,
        hem: -0.072,
        hasOpenHands: true,
      },
    });
    addHair(crowd, person, look.hair);
    settle(person, { y: HIP_HEIGHT, pitch: 0.02 });
    plantFeet(person, [
      [0.11, 0.04],
      [-0.11, -0.03],
    ]);
    crowd.animations.push((time, dt) => {
      watch(person, crowd.target, {
        turn: 0.45 * drift(time, 17 + i * 3, i),
        tilt: -0.05,
        range: 45,
        dt,
      });
      shiftWeight(person, time, 23 + i * 4, i * 2);
      person.solveTorso();
      person.pose.hands.forEach((hand, side) => {
        hangHand(hand, side);
        ARM_POSES[hands](hand, side, person.shoulders[side], time + i);
      });
      person.solve();
    });
  }

  /** A paddler stepping up beside the rollers with a kayak on their left shoulder. */
  function addPaddler(crowd, look, i) {
    const { origin, direction } = world.ROLLERS;
    const along = LOCK_PORTAGE.along[i];
    const [dx, dz] = direction;
    const base = lockRollerHeight(along) + 0.05;
    const person = addPerson(crowd, {
      at: [
        origin[0] + dx * along - dz * LOCK_PORTAGE.across,
        base,
        origin[1] + dz * along + dx * LOCK_PORTAGE.across,
      ],
      facing: direction,
      look: {
        ...look,
        sleeve: 0.6,
        bottoms: 0x1d2024,
        leg: 2,
        socks: null,
        hasOpenHands: true,
      },
    });
    addHair(crowd, person, look.hair);
    settle(person, { y: HIP_HEIGHT - 0.03, pitch: 0.05 });
    const stepUnder = (ahead) => lockRollerHeight(along + ahead) + 0.09 - base;
    const stride = i ? -1 : 1;
    plantFeet(
      person,
      SIDES.map((side) => {
        const ahead = side * stride * 0.17;
        return [side * 0.1, ahead, stepUnder(ahead)];
      }),
    );
    const [left, right] = person.pose.hands;
    left.grip.set(0.52, 1.39, 0.13);
    left.wrist = new THREE.Vector3(-0.1, -1, -0.15).normalize();
    left.bar.set(0, -0.15, 1).normalize();
    left.elbow.set(0.4, -1, -0.2);
    person.pose.sway = -0.04;
    crowd.animations.push((time) => {
      person.pose.curve = 0.008 * Math.sin(time * 1.8 + i * 2);
      person.pose.turn = 0.15 * drift(time, 13, i) - 0.1;
      person.pose.tilt = -0.12;
      person.solveTorso();
      hangHand(right, RIGHT);
      ARM_POSES.hang(right, RIGHT, person.shoulders[RIGHT]);
      person.solve();
    });
  }

  /* ---------- Assembly ---------- */

  const group = new THREE.Group();
  const keepers = createCrowd(lockIslandFrame.toWorld(125, 13));
  for (const keeper of KEEPERS) addKeeper(keepers, keeper);
  const others = createCrowd(lockIslandFrame.toWorld(95, 10));
  VISITORS.forEach((visitor, i) => addVisitor(others, visitor, i));
  PADDLERS.forEach((look, i) => addPaddler(others, look, i));

  const crowds = [
    [keepers, 50],
    [others, 130],
  ];
  for (const [crowd, radius] of crowds) {
    const mesh = crowd.rig.finish(radius);
    mesh.position.copy(crowd.origin);
    mesh.name = "lock-people";
    group.add(mesh);
  }

  /**
   * Move everyone.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update({ time, dt, boat }) {
    boatPosition.set(boat.x, boat.y + 0.8, boat.z);
    for (const [crowd] of crowds) {
      crowd.target.copy(boatPosition).sub(crowd.origin);
      for (const animate of crowd.animations) animate(time, dt);
      crowd.rig.commit();
    }
  }

  return { group, update };
};
