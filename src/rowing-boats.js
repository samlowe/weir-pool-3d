/* Rowing boats with working crews, and the launch their coach follows in. Local axes: +Z forward, +X port, +Y up, waterline at Y = 0. */
(() => {
  const { clamp, lerp, smoothstep, mergeParts, boxAt, rodBetween, seededRandom } = WeirPool.util;
  const { damp, degToRad } = THREE.MathUtils;

  const DEFAULT_COLORS = {
    hull: 0xf1ecdc,
    trim: 0x23405f,
    kit: 0x2f6a8f,
    shorts: 0x18222f,
    blade: 0xf3efe4,
    bladeTip: 0x2f6a8f,
  };
  const METAL = 0xb4babd;
  const DARK = 0x1b1d20;
  const SKINS = [0xd9a283, 0xc98e6b, 0xe0b092, 0x8d5a3c, 0xd49a78, 0x6b4430];
  const HAIR = [0x3a281c, 0x6b4a2c, 0x17120f, 0xa9824f, 0x4a3222, 0x7a3f22];

  /** Shared heights above the water, in metres. The floor is high enough to hide the water's surface below it. */
  const FLOOR = 0.055;
  const SEAT = 0.21;
  const HIPS = SEAT + 0.09;
  const PIN = 0.365;

  /** Dimensions of each kind of boat, in metres. */
  const HULLS = {
    1: { length: 8.1, halfBeam: 0.165, depth: 0.1, sheer: 0.17 },
    2: { length: 10, halfBeam: 0.2, depth: 0.12, sheer: 0.18 },
    4: { length: 13.3, halfBeam: 0.265, depth: 0.15, sheer: 0.2 },
    8: { length: 17.6, halfBeam: 0.295, depth: 0.17, sheer: 0.21 },
  };
  const SEAT_SPACING = 1.35;
  const COX_GAP = 1.36;

  /**
   * How each kind of oar is rigged, in metres: span is the pin's distance from the centreline, pinAlong its distance
   * towards the stern from the rower's ankles, and grips the distance from the pin to each hand.
   */
  const SWEEP = {
    span: 0.84,
    pinAlong: -0.31,
    inboard: 1.14,
    outboard: 2.58,
    grips: [1.07, 0.83],
    blade: [0.55, 0.25],
  };
  const SCULL = {
    span: 0.8,
    pinAlong: -0.2,
    inboard: 0.88,
    outboard: 2,
    grips: [0.82],
    blade: [0.44, 0.21],
  };

  /** The stroke runs from 0 (catch) through DRIVE_END (finish) and back to 1. Crews rest with their hands away. */
  const DRIVE_END = 0.5;
  const REST_PHASE = 0.67;
  const BLADE_HEIGHTS = { buried: -0.105, clear: 0.155, resting: 0.02 };
  const SLIDE = { finish: -0.8, catch: -0.335 };
  const LEAN = { catch: degToRad(31), finish: degToRad(-23) };
  const FOOT = { ball: [0.157, 0.146], pitch: degToRad(42), lift: degToRad(16) };

  let glossMaterial = null;

  /** The shiny vertex-coloured material shared by every hull. */
  const getGlossMaterial = () =>
    (glossMaterial ??= new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.32,
      envMapIntensity: 0.8,
      side: THREE.DoubleSide,
    }));

  /** Merge fixed parts into one mesh and add it to a craft. */
  function addFixedParts(root, parts) {
    const mesh = new THREE.Mesh(mergeParts(parts), getGlossMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }

  /** Create a smooth surface through rows of [x, y, z] points. */
  function skinOver(rows) {
    const width = rows[0].length;
    const index = [];
    for (let row = 0; row < rows.length - 1; row++) {
      for (let i = 0; i < width - 1; i++) {
        const a = row * width + i;
        index.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(rows.flat(2), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /* ---------- Stroke ---------- */

  /**
   * Describe the crew at a point in the stroke. On the drive the legs push, then the backs swing, then the arms draw; the
   * recovery undoes them in reverse.
   * @param {number} phase From 0 to 1.
   * @param {object} state Receives slide (1 when compressed at the catch), lean (1 forward, 0 laid back), draw (1 with the
   *   hands at the body), blade (height of its middle) and feather (1 when flat).
   */
  function describeStroke(phase, state) {
    const { buried, clear } = BLADE_HEIGHTS;
    if (phase < DRIVE_END) {
      const drive = phase / DRIVE_END;
      state.slide = 1 - smoothstep(0, 0.7, drive);
      state.lean = 1 - smoothstep(0.25, 0.88, drive);
      state.draw = smoothstep(0.58, 1, drive);
    } else {
      const recovery = (phase - DRIVE_END) / (1 - DRIVE_END);
      state.draw = 1 - smoothstep(0, 0.3, recovery);
      state.lean = smoothstep(0.14, 0.52, recovery);
      state.slide = smoothstep(0.34, 1, recovery);
    }
    const sinceCatch = phase > 0.9 ? phase - 1 : phase;
    const depth = smoothstep(-0.035, 0.03, sinceCatch) * (1 - smoothstep(0.465, 0.525, sinceCatch));
    state.blade = lerp(clear, buried, depth);
    state.feather = smoothstep(0.515, 0.585, phase) * (1 - smoothstep(0.85, 0.945, phase));
  }

  /**
   * Keep a crew's place in the stroke. The rate follows the effort, the time in the water follows the boat's speed, and a
   * crew told to stop finishes its stroke and settles with hands away.
   */
  function createStroke({ outboard }) {
    const bladeTravel = outboard * 1.25;
    let phase = REST_PHASE;
    let pace = 0;
    let settled = 1;
    let keenness = 0;

    /** Advance by dt seconds and set the state's phase, and how settled the crew is: 0 when rowing, 1 at easy oars. */
    function advance(dt, speed, effort, state) {
      const isRowing = effort > 0.02;
      if (isRowing) keenness = damp(keenness, effort, 1.5, dt);
      const cycle = 60 / lerp(18, 34, keenness);
      const drive = clamp(bladeTravel / Math.max(speed, 0.1), 0.7, Math.min(1.25, cycle * 0.44));
      const half = phase < DRIVE_END ? drive / DRIVE_END : (cycle - drive) / (1 - DRIVE_END);
      const remaining = (REST_PHASE - phase + 1) % 1;
      const isHolding = !isRowing && (remaining < 0.03 || remaining > 0.999);
      pace = damp(pace, isHolding ? 0 : 1, 2.5, dt);
      let step = (pace * dt) / half;
      if (!isRowing) step = Math.min(step, remaining * (1 - Math.exp(-5 * dt)));
      phase = (phase + step) % 1;
      settled = damp(settled, isHolding ? 1 : 0, isHolding ? 2.5 : 6, dt);
      state.phase = phase;
      state.settled = settled;
    }

    return advance;
  }

  /* ---------- Rowing boat ---------- */

  /** Build the hull, decks and open cockpit. */
  function hullParts({ length, halfBeam, depth, sheer }, [cockpitStern, cockpitBow], colors) {
    const outside = [];
    const inside = [];
    const isOpen = (z) => z >= cockpitStern && z <= cockpitBow;
    const edges = [cockpitStern - 0.001, cockpitStern, cockpitBow, cockpitBow + 0.001];
    const stations = Array.from({ length: 33 }, (_, i) => (i / 16 - 1) * (length / 2));
    for (const z of [...stations, ...edges].sort((a, b) => a - b)) {
      const share = Math.abs(z) / (length / 2);
      const beam = 0.012 + halfBeam * Math.pow(1 - Math.pow(share, 3.2), 0.75);
      const top = sheer - 0.05 * Math.pow(share, 4);
      const keel = -depth * (1 - Math.pow(share, 7)) + 0.03 * Math.pow(share, 7);
      const section = Array.from({ length: 11 }, (_, i) => {
        const angle = (i / 10) * Math.PI;
        return [beam * Math.cos(angle), top - (top - keel) * Math.pow(Math.sin(angle), 0.75), z];
      });
      outside.push(section);
      const lip = Math.max(beam - 0.02, 0.01);
      inside.push(
        isOpen(z)
          ? [
              [-beam, top, z],
              [-lip, top + 0.012, z],
              [-lip * 0.93, FLOOR + 0.02, z],
              [0, FLOOR, z],
              [lip * 0.93, FLOOR + 0.02, z],
              [lip, top + 0.012, z],
              [beam, top, z],
            ]
          : [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map((across) => [
              across * beam,
              top + 0.05 * (1 - across * across) * (1 - share * share * 0.5),
              z,
            ]),
      );
    }
    const line = (side) =>
      skinOver(
        outside.map((section) => {
          const [x, y, z] = section[0];
          return [y - 0.002, y - 0.024].map((height) => [side * (Math.abs(x) + 0.007), height, z]);
        }),
      );
    return [
      { geometry: skinOver(outside), color: colors.hull },
      { geometry: skinOver(inside), color: 0xd8d6cc },
      { geometry: line(1), color: colors.trim },
      { geometry: line(-1), color: colors.trim },
      {
        geometry: new THREE.SphereGeometry(0.022, 8, 6).translate(0, sheer - 0.045, length / 2),
        color: 0xf7f7f4,
      },
    ];
  }

  /** Build the frame that holds one oar's pin out from the hull. */
  function riggerParts(side, z, span, { halfBeam, sheer }) {
    const pin = [side * span, PIN - 0.05, z];
    const rod = (from, to, radius) => ({
      geometry: rodBetween(from, to, radius, 5),
      color: METAL,
    });
    const gunwale = side * (halfBeam - 0.01);
    return [
      rod([gunwale, sheer, z - 0.3], pin, 0.013),
      rod([gunwale, sheer, z + 0.3], pin, 0.013),
      rod([gunwale, sheer - 0.08, z], pin, 0.011),
      rod([gunwale, sheer, z + 0.62], [side * span, PIN + 0.06, z], 0.008),
      rod(pin, [side * span, PIN + 0.07, z], 0.009),
    ];
  }

  /** Build one rower's foot stretcher and slide rails, around the point below their ankles. */
  function stationParts(z) {
    const board = new THREE.BoxGeometry(0.26, 0.02, 0.28)
      .rotateX(FOOT.pitch)
      .translate(0, 0.094, z - 0.108);
    const rails = [-0.1, 0.1].map((x) => ({
      geometry: boxAt(0.02, 0.03, 0.78, x, SEAT - 0.065, z + 0.56),
      color: METAL,
    }));
    return [{ geometry: board, color: 0x34383c }, ...rails];
  }

  /**
   * Add an oar to a rig, modelled pointing inboard along +X from its pin, with the blade square.
   * @returns {number} Its bone.
   */
  function addOar(rig, side, { inboard, outboard, blade }, colors) {
    const bone = rig.addBone();
    const rod = (from, to, start, end, color) =>
      rig.addPart(rodBetween([from, 0, 0], [to, 0, 0], start, 8, end), bone, color);
    const [length, height] = blade;
    const neck = -outboard + length;
    rod(neck - 0.12, inboard - 0.4, 0.016, 0.021, 0x2b2e32);
    rod(inboard - 0.4, inboard, 0.019, 0.019, 0xc7a06a);
    rod(-0.09, 0.07, 0.027, 0.027, 0x15171a);
    rod(0.07, 0.095, 0.045, 0.045, 0x3f78a8);
    const curl = side * 0.05;
    for (const [from, to, color] of [
      [0, 0.72, colors.blade],
      [0.72, 1, colors.bladeTip],
    ]) {
      const geometry = new THREE.BoxGeometry(1, 1, 0.012, 4, 1, 1);
      const { position } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const along = lerp(from, to, 0.5 - position.getX(i));
        const spread = height * lerp(0.4, 1, smoothstep(0, 0.55, along));
        position.setXYZ(
          i,
          neck - along * length,
          position.getY(i) * spread,
          position.getZ(i) - curl * along * along,
        );
      }
      geometry.computeVertexNormals();
      rig.addPart(geometry, bone, color);
    }
    return bone;
  }

  /** Choose a varied but repeatable appearance for one member of a crew. */
  function createLook(random, colors) {
    const pick = (choices) => choices[Math.floor(random() * choices.length)];
    return {
      skin: pick(SKINS),
      hair: pick(HAIR),
      hasPonytail: random() < 0.35,
      cap: random() < 0.3 ? pick([0xf0f0ea, colors.kit, colors.shorts]) : null,
      sleeve: pick([0, 0.5, 0.5, 1.9]),
      top: colors.kit,
      bottoms: colors.shorts,
      leg: pick([0.5, 0.5, 0.6, 2]),
      shoes: DARK,
    };
  }

  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);

  /**
   * Create a rowing boat and its crew. Eights and sweep fours have a cox; sculling boats of up to four seats do not.
   * Rowers face the stern while the boat travels towards +Z.
   *
   * @param {object} [options]
   * @param {number} [options.seats] 1, 2, 4 or 8 rowers. A boat with one is always sculled.
   * @param {boolean} [options.isSculling] Two sculls each, instead of one oar each on alternate sides.
   * @param {object} [options.colors] Overrides for hull, trim, kit, shorts, blade and bladeTip.
   * @returns {{root: THREE.Group, animate: Function}} The model, and animate({ time, dt, speed, effort }), with the speed in
   *   metres per second and the effort from 0 (easy oars) to 1 (racing). Left out, the effort follows the speed.
   */
  WeirPool.createRowingBoat = ({
    seats = 8,
    isSculling = seats === 1,
    colors: colorOptions = {},
  } = {}) => {
    const { createRig, addFigure, BODY, REACH } = WeirPool.figures;
    const colors = { ...DEFAULT_COLORS, ...colorOptions };
    const usesSculls = isSculling || seats === 1;
    const hasCox = seats === 8 || (seats === 4 && !usesSculls);
    const size = HULLS[seats];
    const rigging = usesSculls ? SCULL : SWEEP;
    const bladeReach = rigging.outboard - rigging.blade[0] / 2;
    const random = seededRandom(seats * 97 + (usesSculls ? 11 : 0));
    const root = new THREE.Group();
    const rig = createRig();
    const crewLength = (seats - 1) * SEAT_SPACING + 0.7 + (hasCox ? COX_GAP : 0);
    const strokeZ = -crewLength / 2 + (hasCox ? COX_GAP : 0);
    const fixedParts = hullParts(
      size,
      [strokeZ - (hasCox ? COX_GAP + 0.3 : 0.5), strokeZ + (seats - 1) * SEAT_SPACING + 1.08],
      colors,
    );
    const rowers = Array.from({ length: seats }, (_, i) => addRower(i));
    const cox = hasCox ? addCox() : null;
    addFixedParts(root, fixedParts);
    root.add(rig.finish(size.length / 2 + 1.5));

    const advance = createStroke(rigging);
    const state = {
      slide: 0,
      lean: 0,
      draw: 0,
      blade: 0,
      feather: 0,
      angle: 0.3,
      phase: 0,
      settled: 1,
    };
    const [inward, upright, facing] = [0, 1, 2].map(() => new THREE.Vector3());
    const pin = new THREE.Vector3();
    const seatPosition = new THREE.Vector3();

    /** Add a rower, counting from the stern, with their seat, oars and rigger. */
    function addRower(i) {
      const z = strokeZ + i * SEAT_SPACING;
      const base = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, z);
      const figure = addFigure(rig, { base, look: createLook(random, colors) });
      const seat = rig.addBone();
      rig.addPart(new THREE.BoxGeometry(0.29, 0.03, 0.23), seat, 0x24272a);
      fixedParts.push(...stationParts(z));
      /** Sides are the figure's own, facing the stern, so its left (+1) is the boat's starboard. */
      const sides = usesSculls ? [1, -1] : [i % 2 ? 1 : -1];
      const oars = sides.map((side) => {
        fixedParts.push(...riggerParts(-side, z - rigging.pinAlong, rigging.span, size));
        const [near, far] = side > 0 ? [0, 1] : [1, 0];
        const hands = usesSculls ? [near] : [far, near];
        return { side, hands, bone: addOar(rig, side, rigging, colors) };
      });
      return { figure, base, seat, oars, seed: random() * 40 };
    }

    /** Add the cox, sitting in the stern facing the crew. */
    function addCox() {
      const base = new THREE.Matrix4().setPosition(0, 0, strokeZ - COX_GAP);
      const look = {
        ...createLook(random, colors),
        cap: colors.shorts,
        sleeve: 1.9,
        leg: 2,
        socks: null,
        vest: 0xd8452a,
      };
      const figure = addFigure(rig, { base, look });
      fixedParts.push({
        geometry: boxAt(0.32, 0.03, 0.26, 0, HIPS - 0.13, strokeZ - COX_GAP - 0.02),
        color: 0x24272a,
      });
      return figure;
    }

    /** Set a rower's legs and trunk from the state of the stroke. */
    function poseBody({ pose }, side) {
      const { ball, pitch, lift } = FOOT;
      const { slide, lean, angle, draw } = state;
      pose.hips.set(0, HIPS, lerp(SLIDE.finish, SLIDE.catch, slide));
      pose.pitch = lerp(LEAN.finish, LEAN.catch, lean);
      pose.curve = degToRad(lerp(5, 11, lean));
      pose.twist = usesSculls ? 0 : side * angle * 0.38;
      pose.sway = usesSculls ? 0 : side * 0.05 * (1 - draw);
      const footPitch = pitch - lift * smoothstep(0.45, 1, slide);
      for (let i = 0; i < 2; i++) {
        const foot = pose.feet[i];
        const across = i ? -1 : 1;
        foot.pitch = footPitch;
        foot.ankle.set(
          across * 0.075,
          ball[0] - Math.sin(footPitch) * 0.12 + Math.cos(footPitch) * 0.085,
          ball[1] - Math.cos(footPitch) * 0.12 - Math.sin(footPitch) * 0.085,
        );
        foot.knee.set(across * 0.13, 0.9, 0.5);
      }
    }

    /** Point an oar inward from its pin, along the line its handle follows. */
    function aimOar(side, angle) {
      const dip = Math.asin((PIN - state.blade) / bladeReach);
      return inward.set(
        -side * Math.cos(angle) * Math.cos(dip),
        Math.sin(dip),
        Math.sin(angle) * Math.cos(dip),
      );
    }

    /** Find the oar angle that suits the reach of the crew's arms, by closing in on it from the last frame's. */
    function settleOarAngle({ figure, oars: [{ side }] }) {
      const { pose, shoulders, solveTorso } = figure;
      const [grip] = rigging.grips;
      const outer = shoulders[usesSculls === side > 0 ? 0 : 1];
      const straight = REACH * (usesSculls ? 0.95 : 0.963) + BODY.grip * 0.9;
      for (let i = 0; i < 6; i++) {
        poseBody(figure, side);
        solveTorso();
        aimOar(side, state.angle);
        const across = side * rigging.span + inward.x * grip - outer.x;
        const down = PIN + inward.y * grip - outer.y;
        const reach = Math.sqrt(
          Math.max(straight * straight - across * across - down * down, 0.01),
        );
        const chest = pose.hips.z + Math.sin(pose.pitch) * 0.24 + 0.215;
        const target = lerp(outer.z + reach, chest, state.draw) - rigging.pinAlong;
        const level = Math.hypot(inward.x, inward.z);
        const angle = Math.asin(clamp(target / (grip * level), -0.95, 0.95));
        state.angle = lerp(state.angle, angle, 0.8);
      }
    }

    /** Lay an oar on its pin and put the hands that hold it on its handle. */
    function placeOar({ side, hands, bone }, { base, figure: { pose } }) {
      const stagger = usesSculls ? side * 0.03 : 0;
      pin.set(side * rigging.span, PIN + (usesSculls ? side * 0.014 : 0), rigging.pinAlong);
      aimOar(side, state.angle + stagger);
      facing.crossVectors(inward, Y_AXIS).normalize();
      upright.crossVectors(facing, inward);
      for (let i = 0; i < hands.length; i++) {
        const index = hands[i];
        const hand = pose.hands[index];
        const across = index ? -1 : 1;
        hand.grip.copy(pin).addScaledVector(inward, rigging.grips[i]);
        hand.bar.copy(inward).multiplyScalar(-side);
        hand.elbow.set(across * lerp(0.35, 0.75, state.draw), -0.8, -0.1);
      }
      const roll = side * state.feather * degToRad(86);
      facing.applyAxisAngle(inward, roll);
      upright.applyAxisAngle(inward, roll);
      rig.placeBone(bone, base, pin, inward, upright, facing);
    }

    /** Let the cox rock with the surge of each stroke and look about. */
    function poseCox({ pose, solve }, time, phase, settled) {
      const surge = Math.cos((phase - 0.05) * Math.PI * 2) * (1 - settled);
      pose.hips.set(0, HIPS - 0.03, 0);
      pose.pitch = 0.02 + surge * 0.06;
      pose.curve = 0.16;
      pose.turn = Math.sin(time * 0.43) * Math.sin(time * 0.17) * 0.6;
      pose.tilt = 0.03;
      pose.hands.forEach((hand, i) => {
        const across = i ? -1 : 1;
        hand.grip.set(across * 0.22, 0.3, 0.27);
        hand.bar
          .set(0.35, 0, -across * 0.94)
          .multiplyScalar(across)
          .normalize();
        hand.elbow.set(across * 0.8, -0.4, -0.5);
        pose.feet[i].ankle.set(across * 0.09, 0.17, 0.58);
        pose.feet[i].pitch = 0.55;
        pose.feet[i].knee.set(across * 0.12, 1, 0.3);
      });
      solve();
    }

    /** Move the crew and oars; see createRowingBoat. */
    function animate({ time, dt, speed = 0, effort = clamp(speed / 5, 0, 1) }) {
      advance(Math.min(dt, 0.1), speed, effort, state);
      const { phase, settled } = state;
      describeStroke(phase, state);
      state.blade = lerp(state.blade, BLADE_HEIGHTS.resting, settled);
      state.feather = lerp(state.feather, 1, settled);
      state.lean += settled * Math.sin(time * 1.1) * 0.02;
      settleOarAngle(rowers[0]);
      for (const rower of rowers) {
        const { figure, base, seat, oars, seed } = rower;
        const { pose } = figure;
        poseBody(figure, oars[0].side);
        const glance = Math.sin(time * 0.31 + seed) * Math.sin(time * 0.13 + seed * 2);
        pose.turn = pose.twist * 0.5 + glance * lerp(0.15, 0.8, settled);
        pose.tilt = -0.08;
        for (const oar of oars) placeOar(oar, rower);
        figure.solve();
        seatPosition.set(0, SEAT - 0.015, pose.hips.z);
        rig.placeBone(seat, base, seatPosition, X_AXIS, Y_AXIS, Z_AXIS);
      }
      if (cox) poseCox(cox, time, phase, settled);
      rig.commit();
    }

    animate({ time: 0, dt: 0, effort: 0 });
    return { root, animate };
  };

  /* ---------- Coach's launch ---------- */

  const LAUNCH = { length: 5.2, deck: 0.3, hullSpread: 0.62 };
  const COACH = [0.02, LAUNCH.deck + 0.53, -0.72];
  const WHEEL = { at: [0.14, LAUNCH.deck + 0.74, -0.23], radius: 0.15, tilt: 0.6 };

  /** Height of the megaphone's horn above its handle, in metres. */
  const MEGAPHONE_RISE = 0.095;

  /** Build one slim hull of the catamaran. */
  function launchHull(side) {
    const rows = Array.from({ length: 17 }, (_, i) => {
      const along = i / 16;
      const beam = 0.23 * Math.pow(1 - Math.pow(along, 3), 0.8) + 0.012;
      const top = LAUNCH.deck + 0.12 * Math.pow(along, 3);
      const keel = lerp(-0.2, 0.12, Math.pow(along, 4));
      return Array.from({ length: 9 }, (_unused, j) => {
        const angle = (j / 8) * Math.PI;
        return [
          side * LAUNCH.hullSpread + beam * Math.cos(angle),
          top - (top - keel) * Math.pow(Math.sin(angle), 0.65),
          (along - 0.5) * LAUNCH.length,
        ];
      });
    });
    const transom = new THREE.Shape(rows[0].map(([x, y]) => new THREE.Vector2(x, y)));
    const lid = rows.map((row) => [row[0], row[row.length - 1]]);
    return [
      { geometry: skinOver(rows), color: 0xe9ebe8 },
      { geometry: skinOver(lid), color: 0x9aa09f },
      {
        geometry: new THREE.ShapeGeometry(transom).translate(0, 0, -LAUNCH.length / 2),
        color: 0xe9ebe8,
      },
    ];
  }

  /** Build the deck, seat, console and rails. */
  function launchFittings() {
    const { deck } = LAUNCH;
    const rail = (points) =>
      points.slice(1).map((point, i) => ({
        geometry: rodBetween(points[i], point, 0.018, 6),
        color: METAL,
      }));
    const parts = [
      { geometry: boxAt(1.62, 0.06, 3.9, 0, deck + 0.02, -0.6), color: 0x868d8e },
      { geometry: boxAt(1.7, 0.09, 0.07, 0, deck + 0.05, 1.36), color: 0xe9ebe8 },
      { geometry: boxAt(0.8, 0.34, 0.42, 0, deck + 0.21, -0.75), color: 0xe1e4e1 },
      { geometry: boxAt(0.82, 0.06, 0.44, 0, deck + 0.41, -0.75), color: 0x2a3a4c },
      { geometry: boxAt(0.8, 0.36, 0.06, 0, deck + 0.66, -0.99), color: 0x2a3a4c },
      { geometry: boxAt(0.62, 0.62, 0.28, 0.12, deck + 0.35, 0.12), color: 0xe1e4e1 },
      {
        geometry: new THREE.BoxGeometry(0.6, 0.025, 0.3)
          .rotateX(0.5)
          .translate(0.12, deck + 0.69, 0.08),
        color: DARK,
      },
      { geometry: boxAt(0.34, 0.26, 0.24, -0.45, deck + 0.18, -1.75), color: 0xb5281f },
      { geometry: boxAt(1.3, 0.3, 0.07, 0, deck + 0.12, -2.52), color: 0xe1e4e1 },
      {
        geometry: new THREE.TorusGeometry(0.15, 0.014, 6, 16)
          .rotateX(WHEEL.tilt)
          .translate(...WHEEL.at),
        color: DARK,
      },
      {
        geometry: rodBetween(WHEEL.at, [WHEEL.at[0], deck + 0.62, 0.02], 0.02, 6),
        color: DARK,
      },
      {
        geometry: boxAt(0.27, 0.02, 0.025, ...WHEEL.at),
        color: DARK,
      },
    ];
    for (const side of [1, -1])
      parts.push(
        ...rail([
          [side * 0.79, deck + 0.04, 1.2],
          [side * 0.79, deck + 0.42, 1.05],
          [side * 0.79, deck + 0.42, -2.2],
          [side * 0.79, deck + 0.04, -2.35],
        ]),
        ...rail([
          [side * 0.79, deck + 0.04, -0.6],
          [side * 0.79, deck + 0.42, -0.6],
        ]),
      );
    return parts;
  }

  /** Add the small outboard, which turns with the wheel. */
  function addLaunchOutboard(rig) {
    const { blob, loft } = WeirPool.figures;
    const bone = rig.addBone();
    const cowl = [
      [0.36, 0.05, 0.09],
      [0.33, 0.1, 0.16],
      [0.2, 0.125, 0.2],
      [0.06, 0.12, 0.19],
      [0, 0.09, 0.14],
    ].map(([y, rx, rz], i) => ({ y, rx, rz, z: -0.04, color: i > 2 ? 0x8d9396 : 0x2b2f34 }));
    const leg = [
      [0.02, 0.07, 0.1],
      [-0.35, 0.045, 0.085],
      [-0.75, 0.025, 0.07],
    ].map(([y, rx, rz]) => ({ y, rx, rz, z: -0.05, color: 0x2b2f34 }));
    rig.addPart(loft(cowl, 12), bone);
    rig.addPart(loft(leg, 8), bone);
    rig.addPart(blob([0, -0.72, -0.08], [0.04, 0.045, 0.17]), bone, 0x2b2f34);
    rig.addPart(boxAt(0.18, 0.22, 0.12, 0, -0.03, 0.09), bone, 0x2b2f34);
    return { bone, place: new THREE.Vector3(0, 0.46, -2.68) };
  }

  /** Add the megaphone, modelled with its handle at the origin and pointing along +Z. */
  function addMegaphone(rig) {
    const { loft } = WeirPool.figures;
    const bone = rig.addBone();
    const horn = [
      [0.29, 0.1],
      [0.28, 0.1],
      [0.14, 0.055],
      [-0.02, 0.036],
      [-0.09, 0.038],
    ].map(([y, radius], i) => ({
      y,
      rx: radius,
      rz: radius,
      color: i < 2 ? 0x2a2d30 : 0xf0f0ea,
    }));
    rig.addPart(
      loft(horn, 14)
        .rotateX(Math.PI / 2)
        .translate(0, MEGAPHONE_RISE, 0),
      bone,
    );
    rig.addPart(rodBetween([0, 0.07, 0], [0, -0.06, 0], 0.016, 8), bone, 0x2a2d30);
    return bone;
  }

  /**
   * Create a coach's launch: a small low-wash catamaran with an outboard, driven from a seat by a coach in a lifejacket who
   * raises a megaphone from time to time.
   * @returns {{root: THREE.Group, animate: Function}} The model, and animate({ time, dt, speed }) with the speed in metres per
   *   second.
   */
  WeirPool.createCoachLaunch = () => {
    const { createRig, addFigure } = WeirPool.figures;
    const root = new THREE.Group();
    const rig = createRig();
    const coachBase = new THREE.Matrix4().setPosition(...COACH);
    const coach = addFigure(rig, {
      base: coachBase,
      look: {
        cap: 0x24405c,
        top: 0x3b4c5c,
        sleeve: 1.9,
        bottoms: 0x2b2d33,
        leg: 2,
        socks: null,
        shoes: 0x4b3a2c,
        vest: 0xc92a24,
      },
    });
    const outboard = addLaunchOutboard(rig);
    const megaphone = addMegaphone(rig);
    addFixedParts(root, [...launchHull(1), ...launchHull(-1), ...launchFittings()]);
    root.add(rig.finish(LAUNCH.length / 2 + 1.2));

    const [across, upward, forward, mouth, held] = Array.from(
      { length: 5 },
      () => new THREE.Vector3(),
    );
    const turn = new THREE.Quaternion();
    const gaze = new THREE.Euler(0, 0, 0, "YXZ");
    const lowered = {
      at: new THREE.Vector3(-0.2, 0.17, 0.3),
      turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0.5, 0)),
    };
    const craftSpace = new THREE.Matrix4();
    let throttle = 0;
    sitCoach(coach.pose);

    /** Seat the coach with feet on the deck and the left hand on the wheel's rim. */
    function sitCoach(pose) {
      const {
        hands: [left, right],
        feet,
      } = pose;
      pose.pitch = 0.07;
      pose.curve = 0.1;
      feet.forEach((foot, i) => {
        const side = i ? -1 : 1;
        foot.ankle.set(side * 0.12, -0.385, 0.42);
        foot.knee.set(side * 0.25, 0.6, 0.8);
      });
      left.grip.set(...WHEEL.at).sub(across.set(...COACH));
      left.grip.x += WHEEL.radius;
      left.bar.set(0, -Math.cos(WHEEL.tilt), -Math.sin(WHEEL.tilt));
      left.elbow.set(0.5, -0.9, -0.1);
      right.elbow.set(-0.7, -0.7, -0.2);
    }

    /** How far up the megaphone is: down for most of a cycle, then held at the mouth for a few seconds. */
    function raiseAt(time) {
      const cycle = (time / 17) % 1;
      return smoothstep(0.5, 0.58, cycle) * (1 - smoothstep(0.88, 0.97, cycle));
    }

    /** Set the working axes from a rotation. */
    function setAxes(rotation) {
      across.copy(X_AXIS).applyQuaternion(rotation);
      upward.copy(Y_AXIS).applyQuaternion(rotation);
      forward.copy(Z_AXIS).applyQuaternion(rotation);
    }

    /** Look about, and carry the megaphone between the lap and the mouth. */
    function poseCoach(time) {
      const { pose, headCentre } = coach;
      const raise = raiseAt(time);
      pose.turn = lerp(Math.sin(time * 0.37) * 0.5, -0.35 + Math.sin(time * 0.8) * 0.12, raise);
      pose.tilt = 0.04 * raise;
      pose.twist = -0.12 * raise;
      coach.solveTorso();
      turn.setFromEuler(gaze.set(-pose.tilt, pose.turn, 0));
      setAxes(turn);
      mouth
        .copy(headCentre)
        .addScaledVector(upward, -0.06 - MEGAPHONE_RISE)
        .addScaledVector(forward, 0.215);
      held.lerpVectors(lowered.at, mouth, raise);
      held.x -= Math.sin(raise * Math.PI) * 0.08;
      held.z += Math.sin(raise * Math.PI) * 0.08;
      turn.slerp(lowered.turn, 1 - raise);
      setAxes(turn);
      rig.placeBone(megaphone, coachBase, held, across, upward, forward);
      pose.hands[1].grip.copy(held);
      pose.hands[1].bar.copy(upward);
      coach.solve();
    }

    /** Turn the engine to steer, shaking slightly as it runs. */
    function placeOutboard(time) {
      const steering = Math.sin(time * 0.6) * 0.06 + Math.sin(time * 0.23) * 0.05;
      turn.setFromAxisAngle(Y_AXIS, steering + Math.sin(time * 47) * 0.004 * throttle);
      setAxes(turn);
      rig.placeBone(outboard.bone, craftSpace, outboard.place, across, upward, forward);
    }

    /** Move the coach, megaphone and engine; see createCoachLaunch. */
    function animate({ time, dt, speed = 0 }) {
      throttle = damp(throttle, clamp(speed / 3, 0.2, 1), 2, Math.min(dt, 0.1));
      poseCoach(time);
      placeOutboard(time);
      rig.commit();
    }

    animate({ time: 0, dt: 0 });
    return { root, animate };
  };
})();
