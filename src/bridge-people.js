/*
 * What the people on the bridges have in common: how they are placed and dressed, and how they walk.
 *
 * Positions on a bridge are given as [x, y, z], with x metres across the deck from its middle, y the height above the datum and
 * z metres along it. Each figure has its own space, with its origin on the deck between its feet, facing +Z with +X to its left.
 */
WeirPool.bridgePeople = (() => {
  const { clamp, lerp, smoothstep } = WeirPool.util;

  const UP = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1);
  const SIDES = [1, -1];
  const HAND_THICKNESS = 0.016;
  const COLORS = { lens: 0x15181b, strap: 0x2a2d30 };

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

  /** Create a place for a hand, laid out as in a figure's pose, with whether it is on the parapet. */
  const createHold = () => ({
    grip: new THREE.Vector3(),
    bar: new THREE.Vector3(1, 0, 0),
    wrist: new THREE.Vector3(0, 1, 0),
    elbow: new THREE.Vector3(),
    isOnParapet: false,
  });

  /** Turn a hand palm down, its fingers pointing a way in the figure's space and sloping down by an angle. */
  function layHand(hand, heading, slope = 0) {
    const flat = Math.cos(slope);
    hand.wrist.set(-Math.sin(heading) * flat, Math.sin(slope), -Math.cos(heading) * flat);
    hand.bar.set(Math.cos(heading), 0, -Math.sin(heading));
  }

  /**
   * Prepare to put people on a bridge.
   * @param {object} options
   * @param {object} options.rig From WeirPool.figures.createRig, not yet finished.
   * @param {(z: number) => number} options.footingAt Height of the walking surface at a distance along the bridge.
   * @param {number} options.parapetAt Metres from the middle of the deck to where hands rest on a parapet.
   * @param {(z: number) => number} options.parapetTopAt Height of the top of the parapets.
   * @returns {object} Functions to add people, place them and dress them.
   */
  function createCast({ rig, footingAt, parapetAt, parapetTopAt }) {
    const { addFigure, blob, shell, BODY } = WeirPool.figures;
    const HEAD_RISE = BODY.waist + BODY.neckRise + BODY.neck;
    const turned = new THREE.Quaternion();
    const scaled = new THREE.Vector3();
    const spot = new THREE.Vector3();

    /** Height of the deck under a shoe, which stands on the higher of two bays where it crosses from one to the next. */
    const footingUnder = (z) => Math.max(footingAt(z - 0.12), footingAt(z + 0.12));

    /** Turn a figure's space on the bridge by an angle from the way the person usually faces, a step across from their usual place. */
    function face(person, turn, step = 0) {
      const { x, y, z, facing, scale } = person;
      turned.setFromAxisAngle(UP, facing + turn);
      person.base.compose(spot.set(x + step, y, z), turned, scaled.copy(ONE).multiplyScalar(scale));
      person.inverse.copy(person.base).invert();
    }

    /** Put a figure's space on the bridge, usually facing a way measured from +Z towards +X. */
    function stand(person, x, y, z, facing) {
      Object.assign(person, { x, y, z, facing });
      face(person, 0);
    }

    /**
     * Add a person.
     * @param {{x: number, z: number, facing: number, scale: number, look: object}} details Where they stand, the way they
     *   face, their size against a height of 1.72 m, and what they wear.
     * @returns {object} The person, with the figure's pose, its bones, and where its head is turned; and holds and stands, where
     *   the hands and feet are when they are not waving or turned to the boat.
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
      person.holds = SIDES.map(createHold);
      person.stands = SIDES.map(() => ({
        ankle: new THREE.Vector3(),
        pitch: 0,
        yaw: 0,
        knee: new THREE.Vector3(),
      }));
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

    /** Make a jacket into a waterproof one: a high collar, a hood folded down behind the neck, and a zip up the chest. */
    function addRainHood(person, color, zipColor) {
      const collar = [
        [0.535, 0.074, 0.07, -0.01],
        [0.5, 0.084, 0.08, -0.01],
        [0.455, 0.11, 0.092, -0.01],
        [0.45, 0.08, 0.07, -0.01],
      ];
      wear(person, shell(collar), "chest", color);
      wear(person, blob([0, 0.475, -0.092], [0.112, 0.058, 0.062], 10, 6), "chest", color);
      wear(person, blob([0, 0.415, -0.122], [0.07, 0.06, 0.04], 8, 5), "chest", color);
      const zip = [
        [0.52, 0.055],
        [0.45, 0.085],
        [0.4, 0.108],
        [0.3, 0.135],
        [0.17, 0.147],
        [0.05, 0.151],
      ].map(([y, z]) => new THREE.Vector3(0, y, z));
      const route = new THREE.CatmullRomCurve3(zip);
      wear(person, new THREE.TubeGeometry(route, 8, 0.007, 4), "chest", zipColor);
    }

    /** Carry short hair down the back of the head to the nape. */
    function addBackHair(person, color) {
      wear(person, blob([0, -0.012, -0.04], [0.078, 0.082, 0.07], 9, 6), "head", color);
    }

    /** Add long hair falling behind the shoulders. */
    function addLongHair(person, color) {
      const rows = [
        [0.05, 0.05, 0.03, -0.075],
        [0.03, 0.09, 0.062, -0.052],
        [-0.05, 0.095, 0.066, -0.048],
        [-0.13, 0.09, 0.058, -0.056],
        [-0.19, 0.066, 0.036, -0.068],
      ];
      wear(person, shell(rows, 10), "head", color);
    }

    /** Add hair pinned up in a bun. */
    function addBun(person, color) {
      wear(person, blob([0, 0.045, -0.04], [0.108, 0.1, 0.105], 10, 7), "head", color);
      wear(person, blob([0, 0.13, -0.075], [0.06, 0.052, 0.058], 8, 5), "head", color);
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

    /** Add a long full skirt. */
    function addSkirt(person, color) {
      const skirt = [
        [0.13, 0.13, 0.095, 0],
        [0.12, 0.146, 0.112, 0],
        [0.02, 0.172, 0.132, -0.006],
        [-0.1, 0.188, 0.15, -0.012],
        [-0.35, 0.212, 0.178, -0.006],
        [-0.58, 0.24, 0.205, 0],
        [-0.585, 0.2, 0.17, 0],
      ];
      wear(person, shell(skirt, 14), "pelvis", color);
    }

    /** Add a bag at the hip on a strap across the chest. */
    function addShoulderBag(person, strapColor, bagColor) {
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
      rig.addPart(bagStrap, person.bones.pelvis, strapColor, {
        bone: person.bones.chest,
        weightAt: (_, y) => smoothstep(0, 0.22, y),
      });
      wear(person, blob([0.205, -0.08, 0], [0.04, 0.08, 0.1], 8, 6), "pelvis", bagColor);
    }

    /** Add a rucksack and its straps. */
    function addRucksack(person, color = 0x2f6f73, pocketColor = 0x265a5e) {
      const pack = [
        [0.47, 0.08, 0.035, -0.165],
        [0.44, 0.125, 0.07, -0.185],
        [0.3, 0.145, 0.088, -0.195],
        [0.1, 0.15, 0.096, -0.2],
        [0.04, 0.115, 0.06, -0.185],
      ];
      wear(person, shell(pack), "chest", color);
      wear(person, blob([0, 0.16, -0.285], [0.1, 0.075, 0.03], 8, 5), "chest", pocketColor);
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

    /** Move a foot to a place in the figure's space, flat on the deck, with its toes turned out by an angle. */
    function plantFoot(person, i, x, z, splay = 0.16) {
      const foot = person.stands[i];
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

    return {
      footingAt,
      footingUnder,
      face,
      stand,
      addPerson,
      wear,
      addCollar,
      addRainHood,
      addBackHair,
      addLongHair,
      addBun,
      addFlatCap,
      addGlasses,
      addSkirt,
      addShoulderBag,
      addRucksack,
      plantFoot,
      parapetPoint,
    };
  }

  /* ---------- Walking ---------- */

  const STRIDE = 1.3;
  const STANCE = 0.3;
  const RAMP = 1.5;
  const EASE_SECONDS = 0.7;

  /** Distance covered by time t when speeding up from rest to 1 and slowing to rest again over a total time. */
  function easedTravel(t, total, ramp) {
    if (t < ramp) return (t * t) / (2 * ramp);
    if (t > total - ramp) return total - ramp - (total - t) ** 2 / (2 * ramp);
    return t - ramp / 2;
  }

  /**
   * Time a walk to and fro between two places along a bridge, with a pause at each end. It is counted in cycles of two steps.
   * A foot rests on the deck for STANCE of a cycle either side of the moment it is under the body.
   * @param {object} options
   * @param {number[]} options.ends Distances along the bridge of the two places.
   * @param {number} options.cyclesPerSecond Pace.
   * @param {number} options.pauseSeconds How long the walker stands at each end.
   * @param {number} options.startSeconds How far into the walk they are when time starts.
   * @returns {object} legCycles and movingCycles in each leg; cyclesAt(time); isAtEnd(time); and legAt(cycles, target),
   *   which fills in legs walked, isReturning, z, striding, and how far they have got with leaving and arriving.
   */
  function createWalk({ ends, cyclesPerSecond, pauseSeconds, startSeconds }) {
    const legCycles = Math.round((ends[1] - ends[0]) / STRIDE + RAMP + 0.5);
    const movingCycles = legCycles - 0.5;
    const legSeconds = legCycles / cyclesPerSecond + EASE_SECONDS;
    const spell = legSeconds + pauseSeconds;

    /** Count the cycles walked by a time, standing still during each pause with both feet on the deck. */
    function cyclesAt(time) {
      const elapsed = time + startSeconds;
      const legs = Math.floor(elapsed / spell);
      const walking = Math.min(elapsed - legs * spell, legSeconds);
      return (
        legs * legCycles + 0.25 + easedTravel(walking, legSeconds, EASE_SECONDS) * cyclesPerSecond
      );
    }

    /** Tell whether a walker is in the pause at an end of the bridge at a time. */
    const isAtEnd = (time) => (time + startSeconds) % spell > legSeconds;

    /** Find how a walker is getting on after a number of cycles. */
    function legAt(cycles, target) {
      const legs = Math.floor((cycles - 0.25) / legCycles);
      const moved = clamp(cycles - 0.25 - legs * legCycles - 0.25, 0, movingCycles);
      const isReturning = Math.abs(legs % 2) === 1;
      const from = isReturning ? 1 : 0;
      const share = easedTravel(moved, movingCycles, RAMP) / (movingCycles - RAMP);
      target.legs = legs;
      target.isReturning = isReturning;
      target.leaving = smoothstep(0, 2.2, moved);
      target.arriving = smoothstep(movingCycles - 2.2, movingCycles, moved);
      target.z = lerp(ends[from], ends[1 - from], share);
      target.striding =
        smoothstep(0, 1.5, moved) * (1 - smoothstep(movingCycles - 1.5, movingCycles, moved));
      return target;
    }

    return { legCycles, movingCycles, cyclesAt, isAtEnd, legAt };
  }

  /**
   * Walk a person's legs and arms.
   * @param {object} person From addPerson.
   * @param {Function} footingUnder Height of the deck under a shoe at a distance along the bridge.
   * @returns {object} placeFeet(cycles, body, printAt), swingHand(i, cycles, striding) and swayHips(cycles, striding, aside).
   */
  function createGait(person, footingUnder) {
    const { soleDepth, hangHand, BODY } = WeirPool.figures;
    const step = { position: new THREE.Vector3(), facing: 0, pitch: 0, footing: 0 };
    const lifted = { position: new THREE.Vector3(), facing: 0, pitch: 0, footing: 0 };
    const { pose, holds, stands } = person;

    /**
     * Find an ankle while its foot is on the deck. The shoe turns about its heel as it lands and its toes as it leaves.
     * @param {{x: number, z: number, facing: number}} print Where the body is when it is over the foot.
     * @param {number} i Which foot.
     * @param {number} phase Cycles since then, from -STANCE to STANCE.
     * @param {number} striding How much of a full stride is being taken.
     * @param {{position: THREE.Vector3, facing: number, pitch: number, footing: number}} target Where to put the answer.
     */
    function footOnDeck(print, i, phase, striding, target) {
      const { scale } = person;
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

    /** Move one foot: planted while it carries the body, and otherwise swinging to where it will land next. */
    function placeFoot(i, cycles, body, printAt) {
      const count = cycles - i * 0.5;
      const landed = Math.round(count);
      const phase = count - landed;
      const { striding } = body;
      if (Math.abs(phase) <= STANCE)
        footOnDeck(printAt(landed + i * 0.5), i, phase, striding, step);
      else {
        const left = phase > 0 ? landed : landed - 1;
        const swing = (count - left - STANCE) / (1 - 2 * STANCE);
        footOnDeck(printAt(left + i * 0.5), i, STANCE, striding, step);
        footOnDeck(printAt(left + 1 + i * 0.5), i, -STANCE, striding, lifted);
        const eased = lerp(swing, smoothstep(0, 1, swing), 0.7);
        step.position.lerp(lifted.position, eased);
        step.position.y += Math.sin(swing * Math.PI) * lerp(0.035, 0.045, striding);
        step.facing = lerp(step.facing, lifted.facing, eased);
        step.pitch = lerp(step.pitch, lifted.pitch, eased);
        const footing = lerp(step.footing, lifted.footing, eased);
        const lowest = footing + soleDepth(step.pitch) * person.scale;
        step.position.y = Math.max(step.position.y, lowest);
      }
      const foot = stands[i];
      foot.ankle.copy(step.position).applyMatrix4(person.inverse);
      foot.pitch = step.pitch;
      foot.yaw = step.facing - body.facing;
      foot.knee.set(SIDES[i] * 0.12, 0.1, 1);
    }

    /**
     * Move both feet.
     * @param {number} cycles Cycles walked.
     * @param {{facing: number, striding: number}} body The way the body faces now, and how much it is striding out.
     * @param {(cycles: number) => {x: number, z: number, facing: number}} printAt Where the body is after a number of cycles.
     */
    function placeFeet(cycles, body, printAt) {
      for (let i = 0; i < 2; i++) placeFoot(i, cycles, body, printAt);
    }

    /** Hold a hand where it swings, against its leg. */
    function swingHand(i, cycles, striding) {
      const side = SIDES[i];
      const hand = holds[i];
      const swing = Math.sin(cycles * Math.PI * 2) * side * (0.06 + 0.36 * striding);
      const reach = 0.565 - 0.02 * Math.abs(swing);
      const shoulder = person.shoulders[i];
      hangHand(hand, i);
      hand.grip.set(
        shoulder.x + side * 0.055,
        shoulder.y - Math.cos(swing) * reach,
        shoulder.z + Math.sin(swing) * reach + 0.03,
      );
      hand.elbow.set(side * 0.3, -0.2, -1);
    }

    /** Carry the hips over each foot in turn, dipping as the legs part, or some way aside. */
    function swayHips(cycles, striding, aside = 0) {
      const beat = cycles * Math.PI * 2;
      pose.hips.set(
        0.014 * Math.cos(beat) * striding + aside,
        lerp(0.93, 0.888 + 0.02 * Math.cos(beat * 2), striding),
        0,
      );
    }

    return { placeFeet, swingHand, swayHips };
  }

  /* ---------- Strolling ---------- */

  /**
   * Work out the look of someone from the clothes listed for them, in long sleeves and trousers unless they say otherwise.
   * @param {{look: object, torso: string}} details What they wear, as addFigure takes it, and the cut of their top: JACKET, FITTED_TOP
   *   or SHIRT.
   * @returns {object} The look, for addPerson.
   */
  function lookOf({ look, torso = "JACKET" }) {
    const [rows, hem] = {
      JACKET: [JACKET, -0.112],
      FITTED_TOP: [FITTED_TOP, -0.062],
      SHIRT: [WeirPool.figures.SHIRT, -0.072],
    }[torso];
    return {
      sleeve: 2,
      looseSleeves: 0.006,
      leg: 2,
      looseLegs: 0.008,
      socks: null,
      torso: rows,
      hem,
      hasOpenHands: true,
      ...look,
    };
  }

  /**
   * Add someone in the clothes listed for them, with their extras.
   * @param {object} cast From createCast.
   * @param {{scale: number, look: object, torso: string, extras: Array[]}} details Their size, clothes as lookOf takes them, and
   *   extras, each the name of one of the cast's functions that dress a person followed by its colours.
   * @param {{x: number, z: number, facing: number}} [place] Where they stand, as cast.addPerson takes it.
   * @returns {object} The person.
   */
  function addDressed(cast, details, place = {}) {
    const person = cast.addPerson({ ...place, scale: details.scale, look: lookOf(details) });
    for (const [extra, ...colors] of details.extras) cast[extra](person, ...colors);
    return person;
  }

  /** Hold a hand where it hangs at rest by a person's side, given 0 for the left hand or 1 for the right. */
  function hangHold(person, i) {
    const side = SIDES[i];
    const hand = person.holds[i];
    hand.grip.copy(person.shoulders[i]);
    hand.grip.x += side * 0.055;
    hand.grip.y -= 0.565;
    hand.grip.z += 0.03;
    WeirPool.figures.hangHand(hand, i);
    hand.elbow.set(side * 0.3, -0.2, -1);
  }

  /**
   * Set someone strolling to and fro in a straight lane, stopping at each end to look out over the water, and waving as they go.
   * @param {object} options
   * @param {object} options.cast From createCast.
   * @param {object} options.person From addPerson.
   * @param {object} options.greeter From WeirPool.footbridgeGreeting.createGreeter, for someone who is walking.
   * @param {object} options.lifeboat Where the boat is and how it got there, as the greeter takes it.
   * @param {Function} options.watchBoat Turns the person's head, given them, their greeter, the turn of their head at rest and the
   *   seconds since the last frame.
   * @param {number} options.seed Sets how they look about apart from other people.
   * @param {object} options.walk The ends, pace, pauses and head start of their walk, for createWalk.
   * @param {number} options.lane Metres across to their lane.
   * @param {number} options.outward The way they face at each end, a quarter turn either way from +Z.
   * @returns {(time: number, dt: number) => void} Moves them.
   */
  function createStroller({
    cast,
    person,
    greeter,
    lifeboat,
    watchBoat,
    seed,
    walk: walkOptions,
    lane,
    outward,
  }) {
    const { drift } = WeirPool.figures;
    const walk = createWalk(walkOptions);
    const gait = createGait(person, cast.footingUnder);
    const body = { x: lane, z: 0, facing: 0, striding: 0 };
    const print = { ...body };

    /** Find where the body is after a number of cycles, facing outward while it stands at an end. */
    function walkerAt(cycles, target) {
      const { isReturning, leaving, arriving } = walk.legAt(cycles, target);
      const turning = leaving * (1 - arriving);
      target.x = lane;
      target.facing = outward + (isReturning ? 1 : -1) * outward * turning;
      return target;
    }

    const printAt = (cycles) => walkerAt(cycles, print);

    return (time, dt) => {
      const cycles = walk.cyclesAt(time);
      walkerAt(cycles, body);
      cast.stand(person, body.x, cast.footingAt(body.z), body.z, body.facing);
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

  return {
    createCast,
    createWalk,
    createGait,
    createStroller,
    lookOf,
    addDressed,
    hangHold,
    layHand,
    JACKET,
    FITTED_TOP,
    RAMP,
    EASE_SECONDS,
  };
})();
