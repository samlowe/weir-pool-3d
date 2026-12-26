/*
 * Hammerton's Ferry: a flat, open aluminium boat, after photographs of it at each landing. Its size is judged from them, and the ferryman
 * and passengers are made up. Local axes: +Z forward, +X port, +Y up, waterline at Y = 0.
 */
(() => {
  const { clamp, lerp, mergeParts, boxAt, rodBetween } = WeirPool.util;
  const { halfLength: HALF_LENGTH, halfWidth: HALF_BEAM } = WeirPool.HAMMERTONS_FERRY;
  const [ALUMINIUM, FLOOR_METAL, STEEL] = [0xa9afb0, 0x96968c, 0xa3a9ab];
  const [WHITE, DARK] = [0xf0f0ec, 0x1b1d20];
  const [ORANGE, AWNING] = [0xe2541f, 0x12382c];

  /** Heights above the water, in metres: the floor, the tops of the sides and benches, and the rails. */
  const [FLOOR, GUNWALE, BENCH, RAIL] = [0.2, 0.52, 0.6, 1.22];
  /** The hull from stern to bow, as [metres forward, half its width at the top, height of its bottom]: square ended, and ramped up at the bow. */
  const SECTIONS = [
    [-3.55, HALF_BEAM - 0.05, -0.25],
    [1.9, HALF_BEAM - 0.05, -0.25],
    [2.9, 1.2, -0.05],
    [HALF_LENGTH, 0.86, 0.3],
  ];
  const STERN = SECTIONS[0][0];
  /** Inner edge of the benches, and where they and the well between them start and end. */
  const WELL = { half: 0.8, stern: -2.75, bow: 2.75 };
  /** The steering box, by its middle, and the wheel on its after side. */
  const BOX = { z: -1.05, width: 0.6, depth: 0.5, height: 1 };
  const WHEEL = { at: [0, FLOOR + 0.78, BOX.z - BOX.depth / 2 - 0.09], radius: 0.17 };
  /** Gaps in the rails, for getting on and off, are left between these stretches, given as [from, to] metres forward. */
  const RAILS = [
    [-3.3, -1.2],
    [-1.2, 0.75],
    [1.75, 2.75],
  ];

  let material = null;

  /** The material of the hull and fittings. */
  const getMaterial = () =>
    (material ??= new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.1,
      side: THREE.DoubleSide,
      shadowSide: THREE.BackSide,
    }));

  /** Create a surface through four corners, in order round it. Level ones face up whichever way round they are given. */
  function quad(corners, color) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    const [[x0, , z0], [x1, , z1], [x2, , z2]] = corners;
    const isFacingDown = (z1 - z0) * (x2 - x1) - (x1 - x0) * (z2 - z1) < 0;
    const [a, b, c, d] = isFacingDown ? [...corners].reverse() : corners;
    [b, a, c, d].forEach((point, i) => geometry.attributes.position.setXYZ(i, ...point));
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Build the sides, bottom, ends and floor. */
  function hullParts() {
    const parts = [];
    for (let i = 1; i < SECTIONS.length; i++) {
      const [[z0, half0, keel0], [z1, half1, keel1]] = [SECTIONS[i - 1], SECTIONS[i]];
      for (const side of [1, -1])
        parts.push(
          quad(
            [
              [side * half0, GUNWALE, z0],
              [side * half0 * 0.94, keel0, z0],
              [side * half1 * 0.94, keel1, z1],
              [side * half1, GUNWALE, z1],
            ],
            ALUMINIUM,
          ),
        );
      parts.push(
        quad(
          [
            [half0 * 0.94, keel0, z0],
            [-half0 * 0.94, keel0, z0],
            [-half1 * 0.94, keel1, z1],
            [half1 * 0.94, keel1, z1],
          ],
          ALUMINIUM,
        ),
      );
    }
    for (const [z, half, keel] of [SECTIONS[0], SECTIONS[SECTIONS.length - 1]])
      parts.push(
        quad(
          [
            [half, GUNWALE, z],
            [half * 0.94, keel, z],
            [-half * 0.94, keel, z],
            [-half, GUNWALE, z],
          ],
          ALUMINIUM,
        ),
      );
    parts.push({
      geometry: boxAt(WELL.half * 2, 0.04, WELL.bow - WELL.stern, 0, FLOOR - 0.02, 0),
      color: FLOOR_METAL,
    });
    return parts;
  }

  /** Build the benches down the sides, the decks across the ends, and the floats at the corners of the stern. */
  function deckParts() {
    const { half, stern, bow } = WELL;
    const outer = HALF_BEAM - 0.05;
    const parts = [
      {
        geometry: boxAt(outer * 2, 0.34, stern - STERN, 0, 0.42, (stern + STERN) / 2),
        color: ALUMINIUM,
      },
      quad(
        [
          [1.24, GUNWALE + 0.02, bow],
          [-1.24, GUNWALE + 0.02, bow],
          [-0.86, GUNWALE + 0.02, HALF_LENGTH],
          [0.86, GUNWALE + 0.02, HALF_LENGTH],
        ],
        WHITE,
      ),
      { geometry: boxAt(half * 2, 0.36, 0.04, 0, FLOOR + 0.16, bow), color: ALUMINIUM },
    ];
    for (const side of [1, -1]) {
      const inner = side * half;
      parts.push(
        {
          geometry: boxAt(0.03, BENCH - FLOOR, bow - stern, inner, (BENCH + FLOOR) / 2, 0),
          color: ALUMINIUM,
        },
        quad(
          [
            [inner, BENCH, stern],
            [side * outer, BENCH, stern],
            [side * outer, BENCH, 1.9],
            [inner, BENCH, 1.9],
          ],
          WHITE,
        ),
        quad(
          [
            [inner, BENCH, 1.9],
            [side * outer, BENCH, 1.9],
            [side * 1.23, BENCH - 0.05, bow],
            [inner, BENCH - 0.05, bow],
          ],
          WHITE,
        ),
        {
          geometry: new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12, 1)
            .rotateX(Math.PI / 2)
            .translate(side * (outer - 0.22), 0.14, STERN),
          color: ALUMINIUM,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.09, 0.26, 3, 8).translate(
            side * (outer + 0.02),
            0.3,
            -3.2,
          ),
          color: WHITE,
        },
      );
    }
    return parts;
  }

  /** Build the steel rails with white panels between them. */
  function railParts() {
    const parts = [];
    const x = HALF_BEAM - 0.1;
    const rod = (from, to, radius = 0.022) =>
      parts.push({ geometry: rodBetween(from, to, radius, 6), color: STEEL });
    for (const side of [1, -1]) {
      for (const [from, to] of RAILS) {
        const taper = from > 1.8 || to > 2 ? 0.1 : 0;
        const [near, far] = [
          [side * x, from],
          [side * (x - taper), to],
        ];
        const at = (share, y) => [lerp(near[0], far[0], share), y, lerp(near[1], far[1], share)];
        rod(at(0, RAIL), at(1, RAIL));
        for (const share of [0, 0.5, 1]) rod(at(share, GUNWALE), at(share, RAIL));
        parts.push(
          quad(
            [
              at(0.02, BENCH + 0.04),
              at(0.98, BENCH + 0.04),
              at(0.98, RAIL - 0.08),
              at(0.02, RAIL - 0.08),
            ],
            WHITE,
          ),
        );
      }
      rod([side * x, RAIL, -3.3], [side * x * 0.55, GUNWALE + 0.1, -3.4]);
    }
    rod([x, RAIL, -3.3], [-x, RAIL, -3.3], 0.026);
    return parts;
  }

  /** Build the steering box with its wheel. */
  function steeringParts() {
    const { z, width, depth, height } = BOX;
    const ring = new THREE.TorusGeometry(WHEEL.radius, 0.017, 6, 18).translate(...WHEEL.at);
    const [x, y, wheelZ] = WHEEL.at;
    return [
      { geometry: boxAt(width, height, depth, 0, FLOOR + height / 2, z), color: WHITE },
      {
        geometry: boxAt(width + 0.16, 0.05, depth + 0.16, 0, FLOOR + height + 0.02, z),
        color: WHITE,
      },
      { geometry: ring, color: DARK },
      { geometry: rodBetween([x, y, wheelZ], [x, y, wheelZ + 0.12], 0.03, 6), color: DARK },
      ...[0, 1, 2].map((i) => {
        const angle = (i * Math.PI * 2) / 3 + Math.PI / 2;
        const rim = [
          x + Math.cos(angle) * WHEEL.radius,
          y + Math.sin(angle) * WHEEL.radius,
          wheelZ,
        ];
        return { geometry: rodBetween([x, y, wheelZ], rim, 0.013, 5), color: DARK };
      }),
    ];
  }

  /** Build the coil of orange float line on the bow, banded with white. */
  function floatLineParts() {
    const [middleY, middleZ, tube] = [GUNWALE + 0.11, 3.16, 0.085];
    const coils = [0.54, 0.36, 0.5, 0.33].map((radius, i) => ({
      radius,
      y: middleY + Math.floor(i / 2) * 0.15,
      turn: i * 0.7,
    }));
    const ring = ({ radius, y }, thickness, arc, turn, color) => ({
      geometry: new THREE.TorusGeometry(radius, thickness, 6, arc > 1 ? 20 : 2, arc)
        .rotateX(Math.PI / 2)
        .rotateY(turn)
        .translate(0, y, middleZ),
      color,
    });
    return coils.flatMap((coil) => [
      ring(coil, tube, Math.PI * 2, 0, ORANGE),
      ...[0, 1, 2, 3].map((band) =>
        ring(coil, tube + 0.006, 0.07 / coil.radius, coil.turn + (band * Math.PI) / 2, WHITE),
      ),
    ]);
  }

  /** Build the green canopy, folded on the hoop that stands across the boat over the helm. */
  function canopyParts() {
    const [half, height, z] = [HALF_BEAM - 0.12, 2.16, -1.9];
    const top = [
      [-half, height - 0.1, z],
      [-half * 0.86, height, z],
      [half * 0.86, height, z],
      [half, height - 0.1, z],
    ];
    const leg = (from, to) => ({ geometry: rodBetween(from, to, 0.02, 6), color: WHITE });
    return [
      ...top.slice(1).map((to, i) => ({
        geometry: rodBetween(top[i], to, 0.085, 8),
        color: AWNING,
      })),
      ...[-1, 1].flatMap((side) => [
        leg([side * half, height - 0.12, z], [side * half, RAIL, z + 0.65]),
        leg([side * half, height - 0.12, z], [side * half, RAIL, z - 0.75]),
      ]),
    ];
  }

  /** Build the orange float line, floats and fuel tank, and the canopy. */
  function gearParts() {
    return [
      ...floatLineParts(),
      ...canopyParts(),
      ...[-0.42, 0.42].map((x) => ({
        geometry: new THREE.CapsuleGeometry(0.13, 0.42, 3, 8)
          .rotateX(Math.PI / 2 - 0.35)
          .translate(x, FLOOR + 0.24, 2.4),
        color: ORANGE,
      })),
      { geometry: boxAt(0.5, 0.24, 0.34, 0.45, FLOOR + 0.12, -2.5), color: ORANGE },
    ];
  }

  /** Build the outboard, with its bracket at the origin. */
  function createOutboard() {
    const { loft, blob } = WeirPool.figures;
    const cowl = [
      [0.52, 0.06, 0.12],
      [0.48, 0.14, 0.23],
      [0.3, 0.17, 0.28],
      [0.1, 0.16, 0.25],
      [0.02, 0.1, 0.17],
    ].map(([y, rx, rz]) => ({ y, rx, rz, z: -0.12, color: 0x15171a }));
    const leg = [
      [0.04, 0.08, 0.12],
      [-0.4, 0.055, 0.1],
      [-0.85, 0.03, 0.08],
    ].map(([y, rx, rz]) => ({ y, rx, rz, z: -0.12, color: 0x24272b }));
    const parts = [
      { geometry: loft(cowl, 12), color: 0x15171a },
      { geometry: loft(leg, 8), color: 0x24272b },
      { geometry: blob([0, -0.82, -0.15], [0.05, 0.055, 0.2]), color: 0x24272b },
      { geometry: boxAt(0.24, 0.26, 0.14, 0, 0, 0.08), color: 0x24272b },
      { geometry: rodBetween([0.04, 0.16, 0.1], [0.12, 0.3, 0.62], 0.022, 6), color: 0x24272b },
    ];
    const engine = new THREE.Mesh(mergeParts(parts), getMaterial());
    engine.position.set(0, GUNWALE + 0.02, STERN - 0.1);
    engine.castShadow = true;
    return engine;
  }

  /** Those aboard besides the ferryman, by the side they sit on (1 for port), metres forward, and clothes. */
  const PASSENGERS = [
    { side: 1, z: 0.1, look: { top: 0x3f6f5a, sleeve: 2, bottoms: 0x2c3444, leg: 2, socks: null } },
    {
      side: 1,
      z: 0.72,
      look: {
        top: 0xb04a3c,
        sleeve: 2,
        bottoms: 0x55565c,
        leg: 2,
        socks: null,
        hair: 0x6b4a2c,
        hasPonytail: true,
      },
    },
    {
      side: -1,
      z: 1.25,
      look: {
        top: 0x4c5f86,
        sleeve: 2,
        bottoms: 0x8a7d66,
        leg: 2,
        socks: null,
        skin: 0x8d5a3c,
        hair: 0x17120f,
      },
    },
  ];

  /** Seat a passenger on a bench, facing across the boat with hands on knees. */
  function addPassenger(rig, { side, z, look }) {
    const base = new THREE.Matrix4()
      .makeRotationY((-side * Math.PI) / 2)
      .setPosition(side * 1.02, FLOOR + 0.53, z);
    const figure = WeirPool.figures.addFigure(rig, { base, look: { ...look, hasOpenHands: true } });
    const { pose } = figure;
    pose.pitch = 0.05;
    pose.curve = 0.12;
    pose.feet.forEach((foot, i) => {
      const aside = i ? -1 : 1;
      foot.ankle.set(aside * 0.1, -0.43, 0.43);
      foot.knee.set(aside * 0.12, 0.6, 0.8);
      pose.hands[i].grip.set(aside * 0.12, 0.13, 0.33);
      pose.hands[i].elbow.set(aside * 0.6, -0.7, -0.2);
    });
    return { figure, seed: z * 7 };
  }

  /** Stand the ferryman behind the steering box with his left hand on the wheel. */
  function addFerryman(rig) {
    const { BODY, addFigure, soleDepth, hangHand } = WeirPool.figures;
    const hips = BODY.thigh + BODY.shin + soleDepth(0) - 0.015;
    const place = [0.05, FLOOR + hips, WHEEL.at[2] - 0.42];
    const figure = addFigure(rig, {
      base: new THREE.Matrix4().setPosition(...place),
      look: {
        cap: 0x22303c,
        top: 0x27405a,
        sleeve: 2,
        bottoms: 0x3b3a36,
        leg: 2,
        socks: null,
        shoes: 0x2b2622,
      },
    });
    const { pose } = figure;
    pose.pitch = 0.06;
    pose.feet.forEach((foot, i) =>
      foot.ankle.set((i ? -1 : 1) * 0.13, -hips + soleDepth(0), i ? -0.06 : 0.05),
    );
    pose.hands[0].grip
      .set(...WHEEL.at)
      .sub(new THREE.Vector3(...place))
      .add(new THREE.Vector3(WHEEL.radius * 0.8, WHEEL.radius * 0.6, 0));
    pose.hands[0].elbow.set(0.5, -0.9, -0.1);
    hangHand(pose.hands[1], 1);
    pose.hands[1].grip.set(-0.26, -0.13, 0.05);
    return { figure, seed: 2 };
  }

  /**
   * Create Hammerton's Ferry.
   * @returns {{root: THREE.Group, animate: Function, setCrewed: function(boolean): void}} The model; animate({ time, speed }) with
   *   the speed in metres per second, less than zero astern; and a function to put the ferryman and passengers aboard or take them off.
   */
  WeirPool.createHammertonsFerry = () => {
    const root = new THREE.Group();
    const hull = new THREE.Mesh(
      mergeParts([
        ...hullParts(),
        ...deckParts(),
        ...railParts(),
        ...steeringParts(),
        ...gearParts(),
      ]),
      getMaterial(),
    );
    hull.castShadow = hull.receiveShadow = true;
    const engine = createOutboard();
    const rig = WeirPool.figures.createRig();
    const ferryman = addFerryman(rig);
    const passengers = PASSENGERS.map((passenger) => addPassenger(rig, passenger));
    const people = rig.finish(HALF_LENGTH);
    root.add(hull, engine, people);

    /** Have everyone look about, and turn the engine to steer. */
    function animate({ time, speed = 0 }) {
      const { drift } = WeirPool.figures;
      for (const { figure, seed } of [ferryman, ...passengers]) {
        figure.pose.turn = drift(time, 17 + seed, seed) * (figure === ferryman.figure ? 0.5 : 0.8);
        figure.pose.curve = 0.1 + Math.sin(time * 1.4 + seed) * 0.008;
        figure.solve();
      }
      engine.rotation.y = Math.sin(time * 0.5) * 0.12 * clamp(Math.abs(speed), 0.1, 1);
      rig.commit();
    }

    animate({ time: 0 });
    return { root, animate, setCrewed: (isCrewed) => (people.visible = isCrewed) };
  };
})();
