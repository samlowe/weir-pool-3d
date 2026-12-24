/* The white-haired man who stands on Mallard Place's pontoon, watching the river and pointing at the lifeboat. */

/**
 * Create the man. His mesh has its origin on the deck between his feet, with +Z towards the river. Within that his own space turns
 * as he does, facing +Z with +X to his left. Angles are from +Z towards +X, in radians.
 * @returns {{mesh: THREE.SkinnedMesh, update: Function}} The man, and update({ time, dt, boat }), to be called every frame.
 */
WeirPool.createPontoonWatcher = () => {
  const { world, util, pontoons } = WeirPool;
  const { createRig, addFigure, blob, shell, BODY, REACH } = WeirPool.figures;
  const { drift, settle, shiftWeight } = WeirPool.figures;
  const { clamp, lerp, smoothstep, wrapAngle } = util;
  const { damp } = THREE.MathUtils;

  const SIDES = [1, -1];
  const UP = new THREE.Vector3(0, 1, 0);
  const SCALE = 1.02;
  const HIP_HEIGHT = 0.935;
  const CHEST_HEIGHT = (HIP_HEIGHT + BODY.waist + BODY.shoulderRise) * SCALE;
  const HEAD_RISE = BODY.waist + BODY.neckRise + BODY.neck;
  const WHITE_HAIR = 0xf4f3ee;
  /** Metres from the pontoon's downstream end, and from its middle towards the river. */
  const STANCE = { along: 36, across: 0.25 };
  /** Metres within which he starts pointing at the lifeboat, beyond which he stops, and that it moves in a frame if it was put there. */
  const NOTICE = { from: 60, until: 70, jump: 20 };
  /** How far round the boat may be before he turns to it, and where that leaves it. */
  const TURNING = { limit: 1.15, comfort: 0.75, twist: 0.4 };
  const STEP = { seconds: 0.3, reach: 0.8, lift: 0.05, slack: 0.02 };
  /** How far each arm can point across the chest and outwards, where the other takes over, and how long before it can swap back. */
  const ARM = { across: -0.5, outward: 1.6, swapAt: 0.35, swapSeconds: 1.5, raiseSeconds: 0.8 };
  const NECK = 1.2;
  const FEET = [
    [0.12, 0.05],
    [-0.12, -0.02],
  ];

  const JACKET_COLORS = {
    cloth: 0x2b3f6b,
    collar: 0x374d7e,
    flap: 0x3b5184,
    zip: 0x141b2c,
    cuff: 0x20305a,
  };
  /** The jacket as rows of [height above the hip joints, half width, half depth, centre z], from the neck down. */
  const JACKET = [
    [0.478, 0.082, 0.07, -0.012],
    [0.445, 0.164, 0.094, -0.01],
    [0.4, 0.198, 0.115, -0.006],
    [0.3, 0.194, 0.136, 0],
    [0.17, 0.186, 0.14, 0.006],
    [0.04, 0.19, 0.147, 0.004],
    [-0.1, 0.204, 0.164, 0.002],
    [-0.165, 0.207, 0.168, 0.002],
    [-0.17, 0.15, 0.11, -0.01],
  ];
  const COLLAR = [
    [0.548, 0.076, 0.074, -0.004],
    [0.545, 0.088, 0.086, -0.004],
    [0.475, 0.101, 0.094, -0.008],
    [0.45, 0.092, 0.08, -0.008],
  ];
  const CUFF = [
    [0.062, 0.044, 0.044],
    [0.058, 0.051, 0.051],
    [0.012, 0.051, 0.051],
    [0.008, 0.044, 0.044],
  ];
  const LOOK = {
    skin: 0xdba488,
    hair: WHITE_HAIR,
    top: JACKET_COLORS.cloth,
    sleeve: 2,
    looseSleeves: 0.01,
    bottoms: 0xb09c78,
    leg: 2,
    looseLegs: 0.012,
    socks: null,
    shoes: 0x4a3222,
    torso: JACKET,
    hem: -0.172,
  };
  /** Where an index finger leaves the hand, below the wrist, and how far it curls when it is not pointing. */
  const KNUCKLE = { across: 0.022, down: 0.086, back: 0.01, curl: 2.7 };

  const rig = createRig();
  const base = new THREE.Matrix4();
  const person = addFigure(rig, { base, look: LOOK });
  const { pose, bones } = person;

  /* ---------- Hair and jacket ---------- */

  /** Create a strip down the front of the jacket between two distances to the left of its middle, standing proud of the cloth. */
  function frontStrip([right, left], proud) {
    const position = [];
    const index = [];
    const rows = JACKET.slice(1, -1);
    for (const [y, halfWidth, halfDepth, middle] of rows) {
      const surface = (x) => middle + halfDepth * (1 - (Math.abs(x) / halfWidth) * 0.268);
      for (const [x, lift] of [
        [right, -0.01],
        [right, proud],
        [left, proud],
        [left, -0.01],
      ])
        position.push(x, y, surface(x) + lift);
    }
    for (let row = 0; row < rows.length - 1; row++)
      for (let edge = 0; edge < 3; edge++) {
        const start = row * 4 + edge;
        index.push(start, start + 4, start + 5, start, start + 5, start + 1);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Add the back of his hair, and the jacket's collar, zip, storm flap and cuffs. */
  function dress() {
    const backHair = blob([0, -0.01, -0.038], [0.079, 0.08, 0.07], 9, 6);
    rig.addPart(backHair.translate(0, HEAD_RISE, 0), bones.head, WHITE_HAIR);
    rig.addPart(shell(COLLAR, 12), bones.chest, JACKET_COLORS.collar);
    const bend = { bone: bones.chest, weightAt: (_, y) => smoothstep(0, 0.22, y) };
    rig.addPart(frontStrip([-0.024, -0.008], 0.004), bones.pelvis, JACKET_COLORS.zip, bend);
    rig.addPart(frontStrip([-0.012, 0.042], 0.009), bones.pelvis, JACKET_COLORS.flap, bend);
    const wristHeight = BODY.waist + BODY.shoulderRise - REACH;
    SIDES.forEach((side, i) => {
      const cuff = shell(CUFF).translate(side * BODY.shoulderSpread, wristHeight, 0);
      rig.addPart(cuff, bones.sides[i].foreArm, JACKET_COLORS.cuff);
    });
  }

  dress();
  const fingers = SIDES.map(() => {
    const bone = rig.addBone();
    rig.addPart(blob([0, -0.04, 0], [0.011, 0.047, 0.011], 6, 5), bone, LOOK.skin);
    return bone;
  });
  settle(person, { y: HIP_HEIGHT, pitch: 0.02 });
  for (const hand of pose.hands) hand.wrist = new THREE.Vector3(0, 1, 0);

  /* ---------- Standing on the pontoon ---------- */

  const mesh = rig.finish(1.6);
  const { x, z, angle } = util.walkPolyline(world.MALLARD_PLACE.pontoon, Infinity, STANCE.along)[0];
  mesh.position.set(
    x + Math.cos(angle) * STANCE.across,
    pontoons.DECK_HEIGHT + 0.01,
    z - Math.sin(angle) * STANCE.across,
  );
  mesh.rotation.y = angle + Math.PI / 2;
  mesh.updateMatrix();
  mesh.name = "pontoon-watcher";
  const toOwnSpace = mesh.matrix.clone().invert();

  const sighted = { position: new THREE.Vector3(), bearing: 0, rise: 0, distance: Infinity };
  const lastSeen = new THREE.Vector3(Infinity, 0, 0);
  /** Which way his aim, stance and body are turned, without wrapping, so that he never spins round to keep up. */
  const state = { isPointing: false, aim: 0, rise: 0, stance: 0, turn: 0, arm: 0, sinceSwap: 0 };
  const raised = [0, 0];
  const footing = SIDES.map(() => ({ angle: 0, from: 0, to: 0, progress: 1 }));
  const outstretched = new THREE.Vector3();
  const resting = new THREE.Vector3();
  const knuckle = new THREE.Vector3();
  const backOfHand = new THREE.Vector3();
  const fingerAxis = new THREE.Vector3();
  const swing = new THREE.Quaternion();
  const partSwing = new THREE.Quaternion();
  const size = new THREE.Vector3(SCALE, SCALE, SCALE);

  /** Find the way to the lifeboat from his chest, and tell whether it has been put somewhere new. */
  function sightBoat(boat) {
    const { position } = sighted;
    position.set(boat.x, boat.y + 0.8, boat.z).applyMatrix4(toOwnSpace);
    sighted.distance = Math.hypot(position.x, position.z);
    sighted.bearing = Math.atan2(position.x, position.z);
    sighted.rise = clamp(Math.atan2(position.y - CHEST_HEIGHT, sighted.distance), -0.6, 0.2);
    const hasJumped = !(position.distanceTo(lastSeen) < NOTICE.jump);
    lastSeen.copy(position);
    return hasJumped;
  }

  /** Decide whether to point, follow the boat with his aim, and choose which way to stand for it. */
  function follow(dt) {
    state.isPointing = sighted.distance < (state.isPointing ? NOTICE.until : NOTICE.from);
    const offAim = wrapAngle(sighted.bearing - state.aim);
    const isIdle = !raised[0] && !raised[1];
    state.aim += isIdle ? offAim : offAim * (1 - Math.exp(-14 * dt));
    state.rise = isIdle ? sighted.rise : damp(state.rise, sighted.rise, 10, dt);
    if (!state.isPointing) {
      const facingRiver = Math.round(state.turn / (Math.PI * 2)) * Math.PI * 2;
      if (isIdle) state.stance = facingRiver;
      return;
    }
    if (isIdle) state.aim = state.turn + wrapAngle(state.aim - state.turn);
    const round = state.aim - state.stance;
    if (Math.abs(round) > TURNING.limit)
      state.stance = state.aim - Math.sign(round) * TURNING.comfort;
  }

  /** Point with the arm on the boat's side, keeping to it until the boat is well across to the other. */
  function chooseArm(dt) {
    state.sinceSwap += dt;
    const isIdle = !raised[0] && !raised[1];
    const outward = SIDES[state.arm] * (state.aim - (isIdle ? state.stance : state.turn));
    const isAcross = outward < (isIdle ? 0 : -ARM.swapAt);
    if (state.isPointing && isAcross && (isIdle || state.sinceSwap > ARM.swapSeconds))
      Object.assign(state, { arm: 1 - state.arm, sinceSwap: 0 });
    for (const i of [0, 1]) {
      const change = (state.isPointing && state.arm === i ? dt : -dt) / ARM.raiseSeconds;
      raised[i] = clamp(raised[i] + change, 0, 1);
    }
  }

  /** Step round towards the way he means to stand, one foot at a time, his body following his feet. */
  function stepRound(dt) {
    if (footing.every(({ progress }) => progress === 1)) {
      const lags = footing.map((foot) => state.stance - foot.angle);
      const next = Math.abs(lags[1]) > Math.abs(lags[0]) + 1e-6 ? 1 : 0;
      if (Math.abs(lags[next]) > STEP.slack) {
        const foot = footing[next];
        const reach = clamp(lags[next], -STEP.reach, STEP.reach);
        Object.assign(foot, { from: foot.angle, to: foot.angle + reach, progress: 0 });
      }
    }
    for (const foot of footing) {
      if (foot.progress === 1) continue;
      foot.progress = Math.min(1, foot.progress + dt / STEP.seconds);
      foot.angle = lerp(foot.from, foot.to, smoothstep(0, 1, foot.progress));
    }
    state.turn = damp(state.turn, (footing[0].angle + footing[1].angle) / 2, 9, dt);
  }

  /** Take up a stance and a pointing arm at once, for when the boat has been put nearby. */
  function settleAtOnce() {
    raised.fill(0);
    state.isPointing = false;
    follow(0);
    if (!state.isPointing) return;
    state.turn = state.stance;
    for (const foot of footing) Object.assign(foot, { angle: state.stance, progress: 1 });
    chooseArm(0);
    raised[state.arm] = 1;
    pose.turn = clamp(state.aim - state.turn, -NECK, NECK);
    pose.tilt = state.rise;
  }

  /** Put his feet where they stand on the deck, whichever way his body has turned since. */
  function placeFeet() {
    footing.forEach(({ angle: stood, progress }, i) => {
      const foot = pose.feet[i];
      const [footX, footZ] = FEET[i];
      const lift = Math.sin(progress * Math.PI) * STEP.lift;
      foot.ankle.set(footX, BODY.ankle + lift, footZ).applyAxisAngle(UP, stood - state.turn);
      foot.yaw = SIDES[i] * 0.2 + stood - state.turn;
      foot.knee.set(Math.sin(foot.yaw), 0.1, Math.cos(foot.yaw));
    });
  }

  /** Turn his head and chest towards the boat, or idly up and down the river. */
  function turnHead(time, dt) {
    const round = state.aim - state.turn;
    const { isPointing } = state;
    const turn = isPointing ? clamp(round, -NECK, NECK) : 0.5 * drift(time, 19, 2);
    pose.turn = damp(pose.turn, turn, isPointing ? 7 : 2.6, dt);
    pose.tilt = damp(pose.tilt, isPointing ? state.rise : -0.05, 5, dt);
    const twist = isPointing ? clamp(round * 0.35, -TURNING.twist, TURNING.twist) : 0;
    pose.twist = damp(pose.twist, twist, 5, dt);
  }

  /** Find the way from a shoulder to the boat, as near as the arm can get to it, keeping it clear of his chest until it is raised. */
  function pointFrom(i, amount, time) {
    const side = SIDES[i];
    const outward = side * (state.aim - state.turn - pose.twist);
    const bearing = side * clamp(outward, lerp(0.4, ARM.across, amount), ARM.outward) + pose.twist;
    const distance = Math.max(sighted.distance, 2) / SCALE;
    const wavering = 0.012 * Math.sin(time * 0.9) + 0.008 * Math.sin(time * 2.3);
    const rise = state.rise + 0.012 * Math.sin(time * 1.3);
    return outstretched
      .set(
        Math.sin(bearing + wavering) * distance,
        CHEST_HEIGHT / SCALE + Math.tan(rise) * distance,
        Math.cos(bearing + wavering) * distance,
      )
      .sub(person.shoulders[i])
      .normalize();
  }

  /** Swing an arm between hanging at his side and pointing, with the palm turning down and the index finger straightening. */
  function placeArm(i, time) {
    const side = SIDES[i];
    const hand = pose.hands[i];
    const amount = smoothstep(0, 1, raised[i]);
    resting
      .set(side * 0.142, -0.6, 0.05)
      .normalize()
      .applyAxisAngle(UP, pose.twist * 0.7);
    swing.setFromUnitVectors(resting, pointFrom(i, amount, time));
    resting.applyQuaternion(partSwing.identity().slerp(swing, amount));
    const length = (REACH + BODY.grip) * lerp(0.982, 0.992, amount);
    hand.grip.copy(person.shoulders[i]).addScaledVector(resting, length);
    hand.wrist.copy(resting).negate();
    backOfHand.set(side * (1 - amount), amount, 0);
    hand.bar.crossVectors(hand.wrist, backOfHand).normalize();
    hand.elbow.set(side * 0.3, lerp(-0.2, -1, amount), lerp(-1, -0.2, amount));
  }

  /** Place an index finger on its hand, curled into the palm or straight out. */
  function placeFinger(i) {
    const { grip, wrist, bar } = pose.hands[i];
    const curl = KNUCKLE.curl * (1 - smoothstep(0.4, 0.95, raised[i]));
    backOfHand.crossVectors(bar, wrist);
    knuckle
      .copy(grip)
      .addScaledVector(wrist, BODY.grip - KNUCKLE.down)
      .addScaledVector(bar, -SIDES[i] * KNUCKLE.across)
      .addScaledVector(backOfHand, KNUCKLE.back);
    fingerAxis
      .copy(wrist)
      .multiplyScalar(Math.cos(curl))
      .addScaledVector(backOfHand, Math.sin(curl));
    backOfHand.crossVectors(bar, fingerAxis);
    rig.placeBone(fingers[i], base, knuckle, bar, fingerAxis, backOfHand);
  }

  /**
   * Stand easy, looking up and down the river, or point at the lifeboat while it is near.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update({ time, dt, boat }) {
    if (sightBoat(boat)) settleAtOnce();
    follow(dt);
    chooseArm(dt);
    stepRound(dt);
    base.makeRotationY(state.turn).scale(size);
    turnHead(time, dt);
    shiftWeight(person, time, 27, 1);
    placeFeet();
    person.solveTorso();
    for (const i of [0, 1]) placeArm(i, time);
    person.solve();
    for (const i of [0, 1]) placeFinger(i);
    rig.commit();
  }

  return { mesh, update };
};
