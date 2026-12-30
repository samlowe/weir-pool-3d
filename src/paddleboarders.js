/* Stand-up paddleboarders on inflatable boards. Local axes: +Z forward, +X port, +Y up, waterline at Y = 0. */

/** Inflatable SUP shared by the paddlers and the boards ashore. */
WeirPool.paddleboard = (() => {
  const { clamp, rodBetween } = WeirPool.util;
  const BOARD = { length: 3.25, halfWidth: 0.4, bottom: -0.045, deck: 0.085 };

  /** Half the width of the board at a share of the way from tail (0) to nose (1). */
  function halfWidthAt(along) {
    const tail = Math.pow(clamp(1 - Math.pow(1 - along / 0.45, 3), 0, 1), along < 0.45 ? 0.5 : 0);
    const nose = along > 0.5 ? Math.pow(1 - Math.pow((along - 0.5) / 0.5, 2.6), 0.6) : 1;
    return BOARD.halfWidth * Math.min(tail, nose);
  }

  /** Create one skin of the board: a strip around its outline between two [height, inset] edges. */
  function boardGeometry(edges) {
    const stations = 30;
    const position = [];
    const index = [];
    for (let i = 0; i <= stations; i++) {
      const along = (1 - Math.cos((i / stations) * Math.PI)) / 2;
      const rocker = 0.12 * Math.pow(Math.max(along - 0.6, 0) / 0.4, 2);
      for (const [across, height] of edges) {
        const beam = halfWidthAt(along);
        const inset = Math.min(1 - Math.abs(across), 1) * BOARD.halfWidth;
        const x = Math.sign(across) * Math.max(beam - inset, 0);
        position.push(x, height + rocker, (along - 0.5) * BOARD.length);
      }
    }
    const width = edges.length;
    for (let row = 0; row < stations; row++) {
      for (let i = 0; i < width - 1; i++) {
        const a = row * width + i;
        index.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Add the board, its rounded rails, deck pad, bungee, valve and fin. */
  function parts(colors) {
    const result = [];
    /** Collect plain geometry for either a rig or a static mesh. */
    const add = (geometry, color) => result.push({ geometry, color });
    const { deck, bottom } = BOARD;
    const middle = (deck + bottom) / 2;
    const bulge = [1, 0.7, 0, -0.7, -1].map((turn) => {
      const angle = (turn * Math.PI) / 2;
      return [1 - 0.13 * (1 - Math.cos(angle)), middle + Math.sin(angle) * (deck - middle)];
    });
    add(boardGeometry([...bulge].reverse()), colors.rail);
    add(boardGeometry(bulge.map(([across, y]) => [-across, y])), colors.rail);
    add(
      boardGeometry([
        [0.88, deck],
        [0.4, deck + 0.004],
        [0, deck + 0.004],
        [-0.4, deck + 0.004],
        [-0.88, deck],
      ]),
      colors.board,
    );
    add(new THREE.BoxGeometry(0.58, 0.01, 1.55).translate(0, deck + 0.004, -0.2), colors.pad);
    const cords = [
      [-0.2, 0.75, 0.2, 1.05],
      [0.2, 0.75, -0.2, 1.05],
      [-0.2, 0.75, 0.2, 0.75],
      [-0.2, 1.05, 0.2, 1.05],
    ];
    const riseAt = (z) =>
      deck + 0.013 + 0.12 * Math.pow(Math.max(z / BOARD.length - 0.1, 0) / 0.4, 2);
    for (const [x0, z0, x1, z1] of cords)
      add(rodBetween([x0, riseAt(z0), z0], [x1, riseAt(z1), z1], 0.006, 4), 0x202327);
    add(new THREE.BoxGeometry(0.012, 0.2, 0.16).translate(0, bottom - 0.09, -1.25), 0x24272b);
    return result;
  }

  return { size: BOARD, parts };
})();

/**
 * Create an adult in a buoyancy aid on an inflatable board, with a paddle and an ankle leash.
 *
 * @param {object} [options]
 * @param {object} [options.colors] Overrides for board, pad, rail, vest, top, bottoms, skin, hair and cap (null for none) colours,
 *   and hasPonytail.
 * @returns {{root: THREE.Group, animate: Function}} The model, and animate({ time, dt, speed, wobble, isKneeling }): the
 *   speed in metres per second sets the paddling rate, with a rest when stopped; wobble from 0 to 1 rocks the board and
 *   makes its rider balance; isKneeling is reached and left smoothly in about a second.
 */
WeirPool.createPaddleboarder = ({ colors: colorOptions = {} } = {}) => {
  const { clamp, lerp, smoothstep, rodBetween } = WeirPool.util;
  const { damp, degToRad } = THREE.MathUtils;
  const { createRig, addFigure, blob, BODY, REACH } = WeirPool.figures;

  const colors = {
    board: 0x1f9aa8,
    pad: 0x39424a,
    rail: 0xf1f1ec,
    vest: 0xe8641e,
    top: 0x31475c,
    bottoms: 0x20242b,
    skin: 0xd49a78,
    hair: 0x4a3222,
    hasPonytail: false,
    cap: null,
    ...colorOptions,
  };
  const BOARD = WeirPool.paddleboard.size;
  const STANCE = 0.17;

  /** Paddle measurements in metres, from the top grip along the shaft. */
  const PADDLE = { length: 1.98, blade: 0.42, lowGrip: 0.66 };
  /** Strokes made on one side before changing hands, and how long the change takes, measured in strokes. */
  const STROKES_PER_SIDE = 4;
  const CHANGE_LENGTH = 1.1;
  const SIDE_LENGTH = STROKES_PER_SIDE + CHANGE_LENGTH;
  const ARM_LIMIT = REACH;
  const CRUISING_SPEED = 1.3;

  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);

  const root = new THREE.Group();
  const rig = createRig();
  const craftSpace = new THREE.Matrix4();
  const board = rig.addBone();
  const paddle = rig.addBone();
  const leashEnds = [0, 1].map(() => rig.addBone());
  const { pose, shoulders, solveTorso, solve } = addFigure(rig, {
    base: craftSpace,
    look: {
      skin: colors.skin,
      hair: colors.hair,
      hasPonytail: colors.hasPonytail,
      cap: colors.cap,
      top: colors.top,
      sleeve: 0.6,
      bottoms: colors.bottoms,
      leg: 1.45,
      socks: null,
      shoes: colors.skin,
      vest: colors.vest,
    },
  });
  for (const { geometry, color } of WeirPool.paddleboard.parts(colors))
    rig.addPart(geometry, board, color);
  addPaddle();
  addLeash();
  root.add(rig.finish(2.6));

  /** Add the paddle, modelled hanging down from its top grip, with its blade facing forward and back. */
  function addPaddle() {
    const { length, blade } = PADDLE;
    rig.addPart(rodBetween([0, -0.02, 0], [0, -length + blade, 0], 0.0145, 8), paddle, 0x23272c);
    rig.addPart(rodBetween([-0.055, 0, 0], [0.055, 0, 0], 0.016, 6), paddle, 0x23272c);
    rig.addPart(
      blob([0, -length + blade / 2, 0], [0.105, blade / 2, 0.011], 10, 8),
      paddle,
      colors.board,
    );
  }

  /**
   * Add the coiled ankle leash. All of it rests at the origin, held by a bone at each end that every point is shared
   * between, so moving those bones apart stretches it out.
   */
  function addLeash() {
    const turns = 13;
    const steps = turns * 6;
    const path = new THREE.CatmullRomCurve3(
      Array.from({ length: steps + 1 }, (_, i) => {
        const along = i / steps;
        const angle = along * turns * Math.PI * 2;
        const size = 0.024 * smoothstep(0, 0.1, along) * (1 - smoothstep(0.9, 1, along));
        return new THREE.Vector3(Math.cos(angle) * size, Math.sin(angle) * size, along * 1.3);
      }),
    );
    const geometry = new THREE.TubeGeometry(path, steps, 0.0055, 3);
    const { position } = geometry.attributes;
    const shares = Array.from({ length: position.count }, (_, i) => position.getZ(i) / 1.3);
    for (let i = 0; i < position.count; i++) position.setZ(i, 0);
    const [ankle, tail] = leashEnds;
    rig.addPart(geometry, ankle, 0x2c3238, { bone: tail, weightAt: (x, y, z, i) => shares[i] });
    rig.addPart(blob([0, 0, 0.045], [0.05, 0.022, 0.05], 8, 4), ankle, 0x1b1d20);
  }

  /* ---------- Movement ---------- */

  const progress = { strokes: 0, pace: 0, resting: 1, kneeling: 0, wobble: 0 };
  const hold = { top: new THREE.Vector3(), aim: new THREE.Vector3(), feather: 0, side: 1 };
  /** Distances along the paddle of the hands [left, right], and how far each is lifted off it while changing. */
  const grips = [0, 0];
  const lifts = [0, 0];
  const [across, upward, forward, restAim, place] = Array.from(
    { length: 5 },
    () => new THREE.Vector3(),
  );
  const tilt = new THREE.Quaternion();
  const tiltAngles = new THREE.Euler();
  const TAIL_RING = new THREE.Vector3(0, BOARD.deck + 0.03, -1.38);

  /** Advance the count of strokes, stopping only with the paddle clear of the water between strokes. */
  function advanceStrokes(dt, speed) {
    const isPaddling = speed > 0.08;
    const local = progress.strokes % SIDE_LENGTH;
    const end = local < STROKES_PER_SIDE ? Math.ceil(local - 1e-4) : SIDE_LENGTH;
    const remaining = Math.max(end - local, 0);
    const isResting = !isPaddling && remaining < 0.02;
    progress.pace = damp(progress.pace, isResting ? 0 : 1, 3, dt);
    const rate = lerp(0.42, 0.8, clamp(speed / CRUISING_SPEED, 0, 1));
    let step = rate * progress.pace * dt;
    if (!isPaddling) step = Math.min(step, remaining * (1 - Math.exp(-6 * dt)));
    progress.strokes = (progress.strokes + step) % (SIDE_LENGTH * 2);
    progress.resting = damp(progress.resting, isResting ? 1 : 0, 3, dt);
  }

  /** Aim the paddle: its blade a height above the water, and swung forward and out to the side by angles in degrees. */
  function aimPaddle(x, z, bladeHeight, ahead, aside) {
    hold.aim.set(Math.tan(degToRad(aside)), -1, Math.tan(degToRad(ahead))).normalize();
    hold.top.set(x, bladeHeight - hold.aim.y * PADDLE.length, z);
  }

  /** Hold the paddle for a stroke: in at the front, back to the feet, out to the side and forward again. */
  function holdForStroke(side, stroke) {
    const pull = smoothstep(0.08, 0.54, stroke) * (1 - smoothstep(0.62, 1, stroke));
    const entry = smoothstep(0, 0.13, stroke);
    const exit = smoothstep(0.47, 0.62, stroke);
    const depth = entry * (1 - exit);
    const swing =
      lerp(32, 9, depth) + 7 * Math.sin(exit * Math.PI * (1 - smoothstep(0.62, 1, stroke)));
    aimPaddle(
      side * 0.23,
      lerp(0.16, 0.42, pull),
      lerp(0.08, -0.38, depth),
      lerp(28, -17, pull),
      side * swing,
    );
    hold.feather = 0.6 * exit * (1 - smoothstep(0.8, 1, stroke));
    hold.side = side;
    const low = side > 0 ? 0 : 1;
    const high = 1 - low;
    grips[low] = PADDLE.lowGrip;
    grips[high] = 0;
    lifts[0] = lifts[1] = 0;
  }

  /**
   * Swing the paddle across the nose of the board and change hands. The upper hand lets go and takes hold below the lower
   * one, which then slides up to the top, so one hand always has the paddle.
   */
  function holdForChange(side, change) {
    const lean = Math.cos(smoothstep(0.1, 0.9, change) * Math.PI);
    const middle = Math.sin(change * Math.PI) ** 2;
    aimPaddle(
      side * lean * 0.23,
      0.16,
      lerp(0.08, 0.32, middle),
      lerp(28, 44, middle),
      side * lean * 32,
    );
    hold.feather = 0;
    hold.side = side * lean;
    const low = side > 0 ? 0 : 1;
    const high = 1 - low;
    const reaching = smoothstep(0.12, 0.45, change);
    const crossing = 0.42;
    const gathered = lerp(PADDLE.lowGrip, crossing, smoothstep(0, 0.4, change));
    grips[low] = lerp(gathered, 0, smoothstep(0.5, 0.85, change));
    grips[high] = lerp(0, crossing + 0.12, reaching);
    grips[high] = lerp(grips[high], PADDLE.lowGrip, smoothstep(0.6, 1, change));
    lifts[low] = 0;
    lifts[high] = Math.sin(reaching * Math.PI) * 0.09;
  }

  /** Lower the paddle to rest across the body, held in both hands. */
  function settlePaddle(kneel) {
    const { resting } = progress;
    hold.top.x = lerp(hold.top.x, -hold.side * 0.72, resting);
    hold.top.y = lerp(hold.top.y, 1.09 - 0.4 * kneel, resting);
    hold.top.z = lerp(hold.top.z, 0.34, resting);
    hold.aim.lerp(restAim.set(hold.side, -0.12, 0.08), resting).normalize();
    hold.feather *= 1 - resting;
    for (let i = 0; i < 2; i++) {
      const lowness = 0.5 + 0.5 * (i ? -hold.side : hold.side);
      const working = grips[i] + kneel * lerp(0.36, 0.2, lowness);
      grips[i] = lerp(working, lerp(0.46, 0.98, lowness), resting);
    }
  }

  /** Rock the board and return its roll in radians, positive when its port side drops. */
  function rockBoard(time) {
    const amount = 0.06 + progress.wobble * 0.94;
    const roll = amount * (Math.sin(time * 2.7) * 0.085 + Math.sin(time * 4.4 + 1) * 0.045);
    const pitch = amount * Math.sin(time * 1.9 + 0.5) * 0.025;
    tilt.setFromEuler(tiltAngles.set(pitch, 0, -roll));
    setAxes(tilt);
    rig.placeBone(board, craftSpace, place.set(0, 0, 0), across, upward, forward);
    place.copy(TAIL_RING).applyQuaternion(tilt);
    rig.placeBone(leashEnds[1], craftSpace, place, X_AXIS, Y_AXIS, Z_AXIS);
    return roll;
  }

  /** Set the working axes from a rotation. */
  function setAxes(rotation) {
    across.copy(X_AXIS).applyQuaternion(rotation);
    upward.copy(Y_AXIS).applyQuaternion(rotation);
    forward.copy(Z_AXIS).applyQuaternion(rotation);
  }

  /** Stand or kneel on the board, one leg after the other, with the feet moving as it rocks. */
  function placeLegs() {
    const { kneeling } = progress;
    for (let i = 0; i < 2; i++) {
      const foot = pose.feet[i];
      const side = i ? -1 : 1;
      const down = smoothstep(i ? 0.3 : 0, i ? 1 : 0.7, kneeling);
      const lift = Math.sin(down * Math.PI) * 0.1;
      foot.ankle.set(
        side * STANCE,
        BOARD.deck + lerp(BODY.ankle + 0.005, 0.05, down) + lift,
        lerp(0, -0.24, down),
      );
      foot.ankle.applyQuaternion(tilt);
      foot.pitch = -2.85 * down;
      foot.knee.set(side * lerp(0.3, 0.1, down), lerp(0.1, -0.2, down), 1);
    }
    place.copy(pose.feet[1].ankle);
    rig.placeBone(leashEnds[0], craftSpace, place, X_AXIS, Y_AXIS, Z_AXIS);
  }

  /** Balance the body over the board and lean and twist it into each stroke. */
  function placeBody(time, roll, kneel) {
    const reach = clamp(hold.aim.z * 2, -1, 1) * (1 - progress.resting);
    const crouch = progress.wobble * 0.1 * (1 - kneel);
    const breath = Math.sin(time * 1.5) * 0.004;
    pose.hips.set(
      -roll * lerp(0.75, 0.3, kneel) + hold.side * 0.02 * (1 - progress.resting),
      lerp(BOARD.deck + BODY.ankle + 0.8 - crouch, BOARD.deck + 0.475, kneel) + breath,
      lerp(-0.05 - crouch * 0.8, 0.05, kneel),
    );
    pose.pitch = 0.16 + reach * 0.18 + crouch * 2.2;
    pose.curve = 0.08 + Math.max(reach, 0) * 0.08;
    pose.twist = -hold.side * reach * 0.36;
    pose.sway = roll * 1.5 + hold.side * 0.05 * (1 - progress.resting);
    pose.turn =
      Math.sin(time * 0.33) * Math.sin(time * 0.21 + 1) * 0.6 * (1 - progress.wobble * 0.8);
    pose.tilt = -0.05 - progress.wobble * 0.15;
  }

  /** Move the paddle just far enough towards the shoulders for both hands to stay on it. */
  function bringWithinReach() {
    solveTorso();
    for (let i = 0; i < 12; i++) {
      const hand = i % 2;
      place.copy(hold.top).addScaledVector(hold.aim, grips[hand]).sub(shoulders[hand]);
      place.z -= lifts[hand];
      const excess = place.length() - ARM_LIMIT;
      if (excess > 0) hold.top.addScaledVector(place.normalize(), -excess);
    }
  }

  /** Put the paddle where it is aimed and the hands on it. */
  function placePaddle() {
    upward.copy(hold.aim).negate();
    forward.copy(Z_AXIS).addScaledVector(upward, -upward.z).normalize();
    forward.applyAxisAngle(upward, hold.side * hold.feather);
    across.crossVectors(upward, forward);
    rig.placeBone(paddle, craftSpace, hold.top, across, upward, forward);
    for (let i = 0; i < 2; i++) {
      const hand = pose.hands[i];
      const side = i ? -1 : 1;
      hand.grip.copy(hold.top).addScaledVector(hold.aim, grips[i]);
      hand.grip.z -= lifts[i];
      const onShaft = smoothstep(0.02, 0.16, grips[i]);
      hand.bar
        .copy(across)
        .multiplyScalar(1 - onShaft)
        .addScaledVector(hold.aim, side * onShaft)
        .normalize();
      const isLow = smoothstep(0.1, 0.4, grips[i]);
      hand.elbow.set(side * 0.5, lerp(-0.6, -0.8, isLow), lerp(0.6, -0.3, isLow));
    }
  }

  /** Move the rider, paddle, board and leash; see createPaddleboarder. */
  function animate({ time, dt, speed = 0, wobble = 0, isKneeling = false }) {
    const elapsed = Math.min(dt, 0.1);
    progress.wobble = damp(progress.wobble, clamp(wobble, 0, 1), 3, elapsed);
    progress.kneeling = clamp(progress.kneeling + (isKneeling ? elapsed : -elapsed) / 1.1, 0, 1);
    advanceStrokes(elapsed, speed);
    const local = progress.strokes % SIDE_LENGTH;
    const side = progress.strokes < SIDE_LENGTH ? 1 : -1;
    if (local < STROKES_PER_SIDE) holdForStroke(side, local % 1);
    else holdForChange(side, (local - STROKES_PER_SIDE) / CHANGE_LENGTH);
    const kneel = smoothstep(0, 1, progress.kneeling);
    settlePaddle(kneel);
    const roll = rockBoard(time);
    placeLegs();
    placeBody(time, roll, kneel);
    bringWithinReach();
    placePaddle();
    solve();
    rig.commit();
  }

  animate({ time: 0, dt: 0 });
  return { root, animate };
};
