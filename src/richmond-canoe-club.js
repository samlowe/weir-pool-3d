/*
 * The people on Richmond Canoe Club's pontoons, as one moving mesh: two carry a racing kayak to and fro, one strolls along the bank
 * side, and two stand chatting with their paddles. Places are by metres along a pontoon and towards the bank, as
 * src/richmond-boathouses.js lays them out.
 */
WeirPool.richmondCanoeClub = (() => {
  const { util, richmondMoorings: moorings, racingKayaks } = WeirPool;
  const { lerp, smoothstep } = util;

  const [RED_TOP, BLUE_TOP] = [0xc4261c, 0x1f55a8];
  const HIP_HEIGHT = 0.93;
  /** Where the carried kayak's middle is on the upstream pontoon, and its keel's height above the deck. */
  const CARRIED = { along: 10.5, across: -0.45, height: 0.66 };

  /** Each by pontoon, metres along and towards the bank, quarter turns from facing downstream, top and what they do. */
  const PEOPLE = [
    ["canoeClub", CARRIED.along - 1.3, CARRIED.across + 0.36, 0, RED_TOP, "carrying"],
    ["canoeClub", CARRIED.along + 1.3, CARRIED.across + 0.36, 0, BLUE_TOP, "carrying"],
    ["canoeClub", 7.4, 1.05, -1, BLUE_TOP, "paddle"],
    ["canoeClub", 17.5, 1.15, 0, RED_TOP, "strolling"],
    ["canoeClubBeyond", 3, 1.05, -1, RED_TOP, "paddle"],
  ];

  /**
   * The walk there and back that carriers and strollers make, as [seconds, share of the way, share of half a turn] at the end of
   * each leg: stand, walk, stand, turn about, walk back, stand, turn again.
   */
  const ROUND = [
    [0, 0, 0],
    [3, 0, 0],
    [7.5, 1, 0],
    [9, 1, 0],
    [10.5, 1, 1],
    [11.5, 1, 1],
    [16, 0, 1],
    [17.5, 0, 1],
    [19, 0, 0],
    [21, 0, 0],
  ];
  /** Metres each way from their place that carriers and strollers go. */
  const REACH = { carrying: 1.3, strolling: 2.2 };

  /** Where each hand grips, the left first, from the middle of a figure's feet. */
  const GRIPS = {
    carrying: [
      [0.24, 0.84, 0.06],
      [-0.3, 0.86, 0.04],
    ],
    paddle: [
      [0.24, 0.84, 0.06],
      [-0.34, 1.2, 0.2],
    ],
    strolling: [
      [0.25, 0.84, 0.05],
      [-0.25, 0.84, 0.05],
    ],
  };

  /**
   * Describe the axes of a front running from one map point to another at a height.
   * @returns {{angle: number, at: function(number, number, number): number[]}} at() turns metres along the front, up from the
   *   base and back from the front into a world position.
   */
  function frontBetween([ax, az], [bx, bz], base) {
    const length = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
    return {
      angle: Math.atan2(dx, dz),
      at: (u, y, v = 0) => [ax + dx * u + dz * v, base + y, az + dz * u - dx * v],
    };
  }

  /** Find how far along the round's walk and turn people are, and whether their feet are moving. */
  function roundAt(time) {
    const t = time % ROUND.at(-1)[0];
    const next = ROUND.findIndex(([end]) => end > t);
    const [[start, way0, turn0], [end, way1, turn1]] = [ROUND[next - 1], ROUND[next]];
    const share = (t - start) / (end - start);
    const eased = smoothstep(0, 1, share);
    const isMoving = way0 !== way1 || turn0 !== turn1;
    return {
      way: lerp(way0, way1, eased),
      turn: lerp(turn0, turn1, eased),
      stepping: isMoving ? Math.min(1, share * 5, (1 - share) * 5) : 0,
    };
  }

  /** Lay the feet for a gait, given the metres walked and how much they are stepping, from 0 to 1. */
  function step(person, walked, stepping) {
    const { ankle } = WeirPool.figures.BODY;
    person.pose.feet.forEach((foot, i) => {
      const side = i ? -1 : 1;
      const phase = (walked / 1.1) * Math.PI * 2 + i * Math.PI;
      const lift = Math.max(0, Math.cos(phase)) * 0.08 * stepping;
      const reach = lerp(side * 0.05, Math.sin(phase) * 0.22, stepping);
      foot.ankle.set(side * 0.13, ankle + lift, reach);
      foot.knee.set(side * 0.18, 0.1, 1);
    });
  }

  /** Put the hands where they grip, mirrored by the share of a half turn made while carrying. */
  function grip(person, turned = 0) {
    const grips = GRIPS[person.doing];
    person.pose.hands.forEach((hand, i) => {
      const [x, y, z] = grips[1 - i];
      const mirrored = [-x, y, z];
      hand.grip.set(...grips[i].map((value, k) => lerp(value, mirrored[k], turned)));
    });
  }

  /** Walk a carrier or stroller along the pontoon and turn them about at each end. */
  function walk(person, { way, turn, stepping }) {
    const reach = REACH[person.doing];
    const travelled = way * reach * 2;
    person.place(person.along - reach + travelled, turn * Math.PI);
    const walked = travelled + turn * 1.1;
    step(person, walked, stepping);
    person.pose.hips.set(
      0,
      HIP_HEIGHT + Math.abs(Math.sin((walked / 1.1) * Math.PI * 2)) * 0.015 * stepping,
      0,
    );
    if (person.doing === "carrying") grip(person, turn);
    else
      person.pose.hands.forEach((hand, i) => {
        const swing = Math.sin((walked / 1.1) * Math.PI * 2 + (i ? 0 : Math.PI)) * 0.2 * stepping;
        hand.grip.z = GRIPS.strolling[i][2] + swing;
      });
  }

  /** Keep someone with a paddle shifting their weight, looking about and waving their free hand as they talk. */
  function chat(person, time) {
    const { drift, shiftWeight } = WeirPool.figures;
    shiftWeight(person, time, 7, person.seed);
    person.pose.turn = drift(time, 9, person.seed + 2) * 0.7;
    person.pose.tilt = drift(time, 4, person.seed) * 0.08;
    const talk = smoothstep(0.2, 0.9, drift(time, 11, person.seed + 4));
    const flourish = Math.sin(time * 4.2 + person.seed) * 0.08 * talk;
    const [x, y, z] = GRIPS.paddle[0];
    person.pose.hands[0].grip.set(x + talk * 0.1, y + talk * 0.32 + flourish, z + talk * 0.24);
  }

  /** Add an upright paddle where a figure's right hand is, on a bone of its own, and return that. */
  function addPaddle(rig) {
    const bone = rig.addBone();
    const shaft = util.rodBetween([-0.37, 0, 0.22], [-0.37, 1.75, 0.22], 0.018, 6);
    rig.addPart(shaft, bone, 0x1d1f22);
    rig.addPart(
      new THREE.BoxGeometry(0.19, 0.46, 0.025).translate(-0.37, 1.95, 0.22),
      bone,
      0xf2efe6,
    );
    return bone;
  }

  /**
   * Build the club's people and the kayak that two of them carry.
   * @returns {THREE.SkinnedMesh} One mesh, which moves itself each time it is drawn.
   */
  function build() {
    const { createRig, addFigure, hangHand, settle } = WeirPool.figures;
    const deck = WeirPool.world.LEVELS.tidal + moorings.CLUB_DECK;
    const rig = createRig();
    const [centreX, centreZ] = moorings.stages.canoeClub.line[1];
    const frontOf = (stage) => {
      const [from, to] = moorings.stages[stage].line;
      return frontBetween(to, from, deck);
    };
    const standAt = (matrix, front, along, across, angle) => {
      const [x, y, z] = front.at(along, 0, across);
      return matrix.makeRotationY(angle).setPosition(x - centreX, y, z - centreZ);
    };

    const paddles = [];
    const people = PEOPLE.map(([stage, along, across, turns, top, doing], i) => {
      const front = frontOf(stage);
      const angle = front.angle + (turns * Math.PI) / 2;
      const base = standAt(new THREE.Matrix4(), front, along, across, angle);
      const person = addFigure(rig, {
        base,
        look: { top, sleeve: 0.55, bottoms: 0x23272e, leg: 1, vest: null },
      });
      if (doing === "paddle") paddles.push({ base, bone: addPaddle(rig) });
      const place = (at, turned) => standAt(base, front, at, across, angle + turned);
      return Object.assign(person, { doing, along, place, seed: i * 1.7 });
    });

    const front = frontOf("canoeClub");
    const kayak = { bone: rig.addBone(), base: new THREE.Matrix4() };
    for (const { geometry, color } of racingKayaks.parts({ y: CARRIED.height, livery: "red" }))
      rig.addPart(geometry, kayak.bone, color);

    const mesh = rig.finish(28);
    const axes = [0, 1, 2].map((i) => new THREE.Vector3().setComponent(i, 1));
    const origin = new THREE.Vector3();
    for (const person of people) {
      settle(person, { y: HIP_HEIGHT });
      step(person, 0, 0);
      grip(person);
      person.pose.hands.forEach((hand, i) => {
        hand.elbow.set(i ? -0.6 : 0.6, -0.2, -0.6);
        hangHand(hand, i);
      });
    }

    /** Move everyone, and the kayak with its carriers, to where they are at a time in seconds. */
    function pose(time) {
      const round = roundAt(time);
      for (const person of people) {
        if (person.doing === "paddle") chat(person, time);
        else walk(person, person.doing === "carrying" ? round : roundAt(time + 8));
        person.solve();
      }
      const along = CARRIED.along + (round.way * 2 - 1) * REACH.carrying;
      standAt(kayak.base, front, along, CARRIED.across, front.angle);
      rig.placeBone(kayak.bone, kayak.base, origin, ...axes);
      for (const { bone, base } of paddles) rig.placeBone(bone, base, origin, ...axes);
      rig.commit();
    }
    pose(0);

    mesh.onBeforeRender = () => pose(performance.now() / 1000);
    mesh.position.set(centreX, 0, centreZ);
    mesh.name = "richmond-paddlers";
    mesh.userData.staysApart = true;
    return mesh;
  }

  return { CARRIED, build };
})();
