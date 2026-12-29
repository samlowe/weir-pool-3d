/* Sit-on-top and racing kayaks with their paddlers. Local axes: +Z forward, +X port, +Y up, waterline at Y = 0. */

/**
 * Create an adult in a buoyancy aid paddling a kayak.
 * @param {object} [options]
 * @param {string} [options.livery] A racing kayak livery; omit for a sit-on-top kayak.
 * @param {object} [options.colors] Overrides for hull, blade, vest, top, bottoms, skin, hair and cap (null for none) colours, and
 *   hasPonytail.
 * @returns {{root: THREE.Group, animate: Function}} The model, and animate({ time, dt, speed, wobble }): the speed in metres per second
 *   sets the paddling rate, with the paddle at rest across the lap when stopped, and wobble from 0 to 1 rocks the boat.
 */
WeirPool.createKayak = ({ colors: colorOptions = {}, livery } = {}) => {
  const { clamp, lerp, rodBetween, boxAt } = WeirPool.util;
  const { damp } = THREE.MathUtils;
  const { createRig, addFigure, blob } = WeirPool.figures;
  const colors = {
    hull: 0xe07b1c,
    blade: 0xf0d23c,
    vest: 0xc92a24,
    top: 0x2f4a5c,
    bottoms: 0x22262c,
    skin: 0xd49a78,
    hair: 0x4a3222,
    hasPonytail: false,
    cap: null,
    ...colorOptions,
  };
  const HULL = { length: 3.1, halfBeam: 0.37, deck: 0.17, keel: -0.08, rise: 0.13 };
  const HIPS = livery ? [0, 0.2, -0.36] : [0, 0.27, -0.32];
  /** The paddle, in metres from its middle: to each hand, and to the tip of each blade. Then its middle at work and at rest, from the hips. */
  const PADDLE = { hand: 0.33, tip: 1.07, blade: 0.42 };
  const WORKING = [0, 0.36, 0.42];
  const RESTING = [0, 0.16, 0.36];
  /** Furthest that the paddle dips to each side and swings forward and back, in radians, and strokes a second at a stand and at speed. */
  const STROKE = { dip: 0.72, swing: 0.55, rates: [0.4, 0.62], speed: 1.5 };
  const SIDES = [1, -1];

  const root = new THREE.Group();
  const rig = createRig();
  const craftSpace = new THREE.Matrix4();
  const seat = new THREE.Matrix4();
  const hull = rig.addBone();
  const paddle = rig.addBone();
  const paddler = addFigure(rig, {
    base: seat,
    look: { ...colors, sleeve: 0.6, leg: 0.8, socks: null, shoes: 0x2a2d31 },
  });
  addHull();
  addPaddle();
  root.add(rig.finish(livery ? 3 : 2.4));

  /** Create the hull's closed skin, pointed and turned up at both ends. */
  function hullGeometry() {
    const [stations, sides] = [22, 14];
    const position = [];
    const index = [];
    for (let i = 0; i <= stations; i++) {
      const along = -Math.cos((i / stations) * Math.PI);
      const beam = HULL.halfBeam * Math.pow(Math.max(0, 1 - Math.abs(along) ** 2.4), 0.75);
      const rise = HULL.rise * Math.abs(along) ** 3;
      for (let j = 0; j <= sides; j++) {
        const angle = (j / sides) * Math.PI * 2;
        const height = Math.sin(angle);
        const [top, bottom] = [
          HULL.deck + rise,
          HULL.keel + rise * 1.6 + 0.12 * Math.abs(along) ** 14,
        ];
        const middle = lerp(bottom, top, 0.62);
        position.push(
          beam * Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.7,
          height > 0
            ? middle + (top - middle) * height ** 0.6
            : middle + (middle - bottom) * height,
          (along * HULL.length) / 2,
        );
      }
    }
    for (let i = 0; i < stations; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * (sides + 1) + j;
        const b = a + sides + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Add the hull, its seat and backrest, foot wells, and a hatch and carrying handles. */
  function addHull() {
    if (livery) {
      for (const { geometry, color } of WeirPool.racingKayaks.parts({ y: -0.08, livery }))
        rig.addPart(geometry, hull, color);
      return;
    }
    const { deck, length, rise } = HULL;
    rig.addPart(hullGeometry(), hull, colors.hull);
    rig.addPart(boxAt(0.42, 0.03, 0.4, 0, deck + 0.012, HIPS[2]), hull, 0x2a2e33);
    rig.addPart(
      new THREE.BoxGeometry(0.4, 0.27, 0.04)
        .rotateX(-0.2)
        .translate(0, deck + 0.14, HIPS[2] - 0.22),
      hull,
      0x2a2e33,
    );
    for (const side of SIDES)
      rig.addPart(boxAt(0.12, 0.012, 0.75, side * 0.13, deck + 0.004, 0.25), hull, 0x3a3f45);
    rig.addPart(
      new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14).translate(0, deck + 0.02, 0.92),
      hull,
      0x24272b,
    );
    for (const side of SIDES)
      rig.addPart(
        rodBetween(
          [-0.05, deck + rise + 0.02, side * (length / 2 - 0.16)],
          [0.05, deck + rise + 0.02, side * (length / 2 - 0.16)],
          0.014,
          6,
        ),
        hull,
        0x24272b,
      );
  }

  /** Add the double-bladed paddle, modelled along X with its middle at the origin. */
  function addPaddle() {
    const { tip, blade } = PADDLE;
    rig.addPart(rodBetween([-tip + blade, 0, 0], [tip - blade, 0, 0], 0.0145, 8), paddle, 0x23272c);
    for (const side of SIDES)
      rig.addPart(
        blob([side * (tip - blade / 2), 0, 0], [blade / 2, 0.085, 0.012], 10, 8),
        paddle,
        colors.blade,
      );
  }

  /** Sit with the legs forward and the knees a little up. */
  function sit() {
    paddler.pose.feet.forEach((foot, i) => {
      foot.ankle.set(SIDES[i] * (livery ? 0.08 : 0.13), livery ? -0.14 : -0.02, 0.74);
      foot.pitch = 0.75;
      foot.knee.set(SIDES[i] * 0.25, 1, 0.1);
    });
    paddler.pose.hands.forEach((hand, i) => hand.elbow.set(SIDES[i] * 0.7, -0.7, -0.1));
  }

  const state = { phase: 0, working: 0, wobble: 0 };
  const [across, upward, forward, middle] = Array.from({ length: 4 }, () => new THREE.Vector3());
  const tilt = new THREE.Quaternion();
  const angles = new THREE.Euler();

  /** Rock the hull, with the paddler on it. */
  function rock(time) {
    const amount = 0.12 + state.wobble * 0.88;
    const roll = amount * (Math.sin(time * 2.3) * 0.09 + Math.sin(time * 3.9 + 1) * 0.04);
    tilt.setFromEuler(angles.set(amount * Math.sin(time * 1.7) * 0.02, 0, roll));
    across.set(1, 0, 0).applyQuaternion(tilt);
    upward.set(0, 1, 0).applyQuaternion(tilt);
    forward.set(0, 0, 1).applyQuaternion(tilt);
    rig.placeBone(hull, craftSpace, middle.set(0, 0, 0), across, upward, forward);
    seat.makeRotationFromQuaternion(tilt).setPosition(middle.set(...HIPS).applyQuaternion(tilt));
    paddler.pose.sway = roll;
  }

  /** Dip one blade and draw it back, then the other, leaning into each stroke. */
  function stroke(time) {
    const { phase, working } = state;
    const dip = Math.sin(phase) * STROKE.dip * working;
    const swing = -Math.cos(phase) * STROKE.swing * working;
    across.set(Math.cos(swing) * Math.cos(dip), -Math.sin(dip), -Math.sin(swing) * Math.cos(dip));
    forward.set(0, 0, 1).addScaledVector(across, -across.z).normalize();
    upward.crossVectors(forward, across);
    middle.set(0, lerp(RESTING[1], WORKING[1], working), lerp(RESTING[2], WORKING[2], working));
    middle.x += Math.sin(phase) * 0.1 * working;
    rig.placeBone(paddle, seat, middle, across, upward, forward);
    const { pose } = paddler;
    pose.pitch = 0.1 * working - 0.04;
    pose.curve = 0.12;
    pose.twist = swing * 0.5;
    pose.turn = Math.sin(time * 0.31) * Math.sin(time * 0.19 + 1) * 0.6;
    pose.hands.forEach((hand, i) => {
      hand.grip.copy(middle).addScaledVector(across, SIDES[i] * PADDLE.hand);
      hand.bar.copy(across);
    });
    paddler.solve();
  }

  /** Move the kayak, paddler and paddle; see createKayak. */
  function animate({ time, dt, speed = 0, wobble = 0 }) {
    const elapsed = Math.min(dt, 0.1);
    const pace = Math.abs(speed);
    state.working = damp(state.working, pace > 0.08 ? 1 : 0, 2.5, elapsed);
    state.wobble = damp(state.wobble, clamp(wobble, 0, 1), 3, elapsed);
    const rate = lerp(...STROKE.rates, clamp(pace / STROKE.speed, 0, 1)) * state.working;
    state.phase += rate * elapsed * Math.PI * 2 * (speed < 0 ? -1 : 1);
    rock(time);
    stroke(time);
    rig.commit();
  }

  sit();
  animate({ time: 0, dt: 0 });
  return { root, animate };
};
