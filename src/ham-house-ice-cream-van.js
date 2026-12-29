/*
 * The ice cream van that stands between the towpath and the car park by Ham House, after a photograph: cream above and pale blue below,
 * with a red band round its roof and bright panels about a big serving window. The pictures of lollies are invented, as are the cornets on
 * its roof and the people waiting. Nothing on it can be read.
 */
WeirPool.hamHouseIceCreamVan = (() => {
  const { util, world, figures, hamHouseSlip } = WeirPool;
  const { boxAt, rodBetween, seededRandom } = util;
  const { standParts } = hamHouseSlip;
  const { ground: GROUND } = world.LEVELS;
  const COLOR = {
    cream: 0xf4ecd6,
    red: 0xc8262b,
    blue: 0x8fc6dc,
    white: 0xf7f5ee,
    pink: 0xef9db4,
    glass: 0x27323a,
    dark: 0x24262a,
    chrome: 0xb9bfc2,
    wafer: 0xd9a35c,
  };
  const LOLLIES = [0xe5383b, 0xf6a02d, 0x6abf4b, 0x7b4a2d, 0xf26d9c, 0x3aa0d8, 0xfadf4b, 0x8a4fa3];
  /** Where the van stands, heading downstream with its serving window to the river. */
  const SPOT = { x: 120.6, z: -1728.1, angle: Math.PI / 2 + 0.07 };
  /** Half the van's width, and the serving window's back and front ends, sill and top, in metres. */
  const HALF = 1.02;
  const WINDOW = { back: -1.55, front: 0.45, sill: 1.32, top: 2.12 };

  /** Extrude a profile of [metres ahead, height] pairs across the van, so far to each side. */
  function across(profile, half, color) {
    const shape = new THREE.Shape(profile.map(([ahead, y]) => new THREE.Vector2(ahead, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: half * 2 - 0.08,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelOffset: -0.04,
      bevelSegments: 1,
    })
      .rotateY(-Math.PI / 2)
      .translate(half - 0.04, 0, 0);
    return { geometry, color };
  }

  /** Build the bodywork: skirt, bonnet, windscreen, sides and roof. */
  function bodyParts() {
    const box = (rect, color) => across(rect, HALF, color);
    const slab = ([back, front], [low, high]) => [
      [back, low],
      [front, low],
      [front, high],
      [back, high],
    ];
    return [
      box(slab([-2.6, 2.55], [0.34, 0.98]), COLOR.blue),
      box(
        [
          [-2.6, 0.98],
          [2.5, 0.98],
          [2.42, 1.16],
          [1.72, 1.32],
          [1.15, 2.24],
          [-2.6, 2.24],
        ],
        COLOR.cream,
      ),
      across(slab([-2.64, 1.2], [2.24, 2.56]), HALF + 0.05, COLOR.red),
      across(slab([-2.55, 1.05], [2.54, 2.66]), HALF - 0.04, COLOR.white),
      across(slab([-2.63, 2.58], [0.93, 1.0]), HALF + 0.02, COLOR.red),
      across(slab([-2.66, 2.62], [0.32, 0.46]), HALF - 0.06, COLOR.chrome),
    ];
  }

  /** Glaze the cab, and fit the lamps and grille. */
  function cabParts() {
    const sideGlass = new THREE.Shape(
      [
        [0.72, 1.36],
        [1.6, 1.36],
        [1.12, 2.12],
        [0.72, 2.12],
      ].map(([ahead, y]) => new THREE.Vector2(ahead, y)),
    );
    const glass = [-1, 1].map((side) =>
      new THREE.ExtrudeGeometry(sideGlass, { depth: 0.03, bevelEnabled: false })
        .rotateY(-Math.PI / 2)
        .translate(side * HALF + 0.015, 0, 0),
    );
    const lean = Math.atan2(1.72 - 1.15, 2.24 - 1.32);
    const screen = new THREE.BoxGeometry(1.72, 0.92, 0.03).rotateX(-lean).translate(0, 1.79, 1.46);
    return [
      ...[...glass, screen].map((geometry) => ({ geometry, color: COLOR.glass })),
      { geometry: boxAt(1, 0.24, 0.04, 0, 0.78, 2.56), color: COLOR.dark },
      ...[-0.76, 0.76].flatMap((x) => [
        { geometry: boxAt(0.3, 0.2, 0.05, x, 0.8, 2.56), color: COLOR.white },
        { geometry: boxAt(0.14, 0.34, 0.04, x * 1.2, 1.26, -2.6), color: COLOR.red },
      ]),
      ...[-1, 1].map((side) => ({
        geometry: boxAt(0.12, 0.24, 0.08, side * (HALF + 0.12), 1.5, 1.6),
        color: COLOR.dark,
      })),
    ];
  }

  /** Fit the wheels, with pale hubs. */
  const wheelParts = () =>
    [-1.65, 1.6].flatMap((ahead) =>
      [-1, 1].flatMap((side) => {
        const wheel = (radius, wide, x) =>
          new THREE.CylinderGeometry(radius, radius, wide, 14)
            .rotateZ(Math.PI / 2)
            .translate(side * x, 0.35, ahead);
        return [
          { geometry: wheel(0.44, 0.03, HALF), color: 0x4f7685 },
          { geometry: wheel(0.35, 0.22, HALF - 0.06), color: COLOR.dark },
          { geometry: wheel(0.19, 0.03, HALF + 0.06), color: COLOR.chrome },
        ];
      }),
    );

  /** Open the serving window, with a lit counter and machine inside it, a shelf below and a striped flap propped up over it. */
  function windowParts() {
    const { back, front, sill, top } = WINDOW;
    const [middle, wide, high] = [(back + front) / 2, front - back, top - sill];
    const onSide = (thick, tall, long, y, ahead, color, out = 0) => ({
      geometry: boxAt(thick, tall, long, HALF + out, y, ahead),
      color,
    });
    const stripes = Array.from({ length: 10 }, (_, i) => ({
      geometry: new THREE.BoxGeometry(0.62, 0.035, wide / 10)
        .rotateZ(0.3)
        .translate(HALF + 0.33, top + 0.13, back + ((i + 0.5) * wide) / 10),
      color: i % 2 ? COLOR.white : COLOR.red,
    }));
    const cornets = [-0.42, -0.22, -0.02].map((ahead) => ({
      geometry: new THREE.ConeGeometry(0.06, 0.24, 7)
        .rotateX(Math.PI)
        .translate(HALF + 0.05, sill + 0.62, middle + ahead),
      color: COLOR.wafer,
    }));
    return [
      onSide(0.03, high, wide, (sill + top) / 2, middle, 0x6b5a4a),
      onSide(0.03, 0.3, wide - 0.1, top - 0.2, middle, 0xf6dfa6, 0.01),
      onSide(0.06, 0.52, 0.46, sill + 0.28, back + 0.42, COLOR.chrome, 0.02),
      onSide(0.05, 0.12, 0.3, sill + 0.44, back + 0.42, COLOR.pink, 0.05),
      ...cornets,
      ...[back - 0.04, front + 0.04].map((ahead) =>
        onSide(0.09, high + 0.16, 0.08, (sill + top) / 2, ahead, COLOR.white),
      ),
      onSide(0.09, 0.07, wide + 0.16, top + 0.03, middle, COLOR.white),
      onSide(0.36, 0.06, wide + 0.2, sill - 0.03, middle, COLOR.white, 0.16),
      ...stripes,
      ...[back + 0.05, front - 0.05].map((ahead) => ({
        geometry: rodBetween([HALF, top - 0.2, ahead], [HALF + 0.6, top + 0.2, ahead], 0.014, 4),
        color: COLOR.chrome,
      })),
    ];
  }

  /**
   * Build a pale panel with rows of lollies on it, standing in the plane of X and Y and facing +Z.
   * @param {number} width Metres across.
   * @param {number} height Metres high.
   * @param {number[]} grid How many lollies there are across and down.
   * @param {number} first Which colour of lolly comes first.
   * @returns {object[]} Parts, about the panel's middle.
   */
  function lollyPanel(width, height, [columns, rows], first = 0) {
    const [wide, high] = [width / columns, height / rows];
    const lollies = Array.from({ length: columns * rows }, (_, i) => {
      const x = ((i % columns) + 0.5) * wide - width / 2;
      const y = (Math.floor(i / columns) + 0.5) * high - height / 2;
      const size = Math.min(wide * 0.5, high * 0.36);
      return [
        {
          geometry: new THREE.CylinderGeometry(size / 2, size / 2, 0.03, 8, 1)
            .rotateX(Math.PI / 2)
            .translate(x, y + high * 0.2, 0.02),
          color: LOLLIES[(i * 3 + first) % LOLLIES.length],
        },
        {
          geometry: boxAt(size, high * 0.34, 0.03, x, y + high * 0.04, 0.02),
          color: LOLLIES[(i * 3 + first) % LOLLIES.length],
        },
        {
          geometry: boxAt(size * 0.24, high * 0.3, 0.02, x, y - high * 0.26, 0.018),
          color: COLOR.wafer,
        },
      ];
    }).flat();
    return [{ geometry: boxAt(width, height, 0.02, 0, 0, 0), color: COLOR.white }, ...lollies];
  }

  /** Fix the bright panels beside and below the serving window, and round the window at the back. */
  function pictureParts() {
    const onLeft = (parts, y, ahead) =>
      standParts(parts, { x: HALF + 0.02, y, z: ahead, angle: Math.PI / 2 });
    const onBack = (parts, x, y) => standParts(parts, { x, y, z: -2.62, angle: Math.PI });
    const { back } = WINDOW;
    return [
      ...onLeft(lollyPanel(0.72, 0.98, [2, 2]), 1.66, back - 0.5),
      ...onLeft(lollyPanel(2, 0.24, [9, 1], 2), 1.14, -0.55),
      ...onBack(lollyPanel(1.3, 0.34, [6, 1], 4), 0, 1.24),
      { geometry: boxAt(1.36, 0.6, 0.04, 0, 1.8, -2.6), color: COLOR.glass },
      ...[-0.42, 0, 0.42].map((x, i) => ({
        geometry: boxAt(0.3, 0.42, 0.03, x, 1.78, -2.63),
        color: [LOLLIES[1], COLOR.pink, LOLLIES[5]][i],
      })),
    ];
  }

  /** Stand a giant cornet on the roof: a wafer cone, a swirl of ice cream and a chocolate flake. */
  function cornetParts(x, ahead) {
    const swirl = [
      [0.2, 0.62],
      [0.155, 0.76],
      [0.1, 0.88],
      [0.045, 0.98],
    ];
    const parts = [
      { geometry: new THREE.CylinderGeometry(0.19, 0.07, 0.56, 10), color: COLOR.wafer, y: 0.28 },
      ...swirl.map(([radius, y]) => ({
        geometry: new THREE.SphereGeometry(radius, 10, 6).scale(1, 0.55, 1),
        color: COLOR.white,
        y,
      })),
      {
        geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.36, 6).rotateZ(0.5),
        color: 0x4f2f1e,
        y: 0.88,
      },
    ];
    return parts.map(({ geometry, color, y }, i) => ({
      geometry: geometry.translate(x + (i === parts.length - 1 ? -0.12 : 0), 2.64 + y, ahead),
      color,
    }));
  }

  /** List the van's parts where it stands. */
  const listParts = (spot = SPOT) =>
    standParts(
      [
        ...bodyParts(),
        ...cabParts(),
        ...wheelParts(),
        ...windowParts(),
        ...pictureParts(),
        ...[-0.62, 0.62].flatMap((x) => cornetParts(x, 0.62)),
      ],
      spot,
    );

  /** Those waiting: metres ahead of the van's middle and out from its side, the way they face from facing it, size and clothes. */
  const QUEUE = [
    {
      ahead: -0.6,
      out: 0.95,
      turn: 0,
      size: 1,
      look: { top: 0x2f6f8f, bottoms: 0x3b4252, hair: 0x5a3a22, leg: 2, hasPonytail: true },
    },
    {
      ahead: -1.15,
      out: 1.15,
      turn: 0.5,
      size: 0.68,
      look: { top: 0xf0c53a, bottoms: 0x4a74a8, hair: 0x8a5a30, headSize: 1.2, cap: 0xc93a3a },
    },
    {
      ahead: -2.35,
      out: 1.3,
      turn: 1.25,
      size: 1.03,
      look: { top: 0xb34a3c, bottoms: 0xb9a883, hair: 0x2a211c, skin: 0x9a6544 },
    },
    {
      ahead: -3.3,
      out: 1.55,
      turn: 1.05,
      size: 0.96,
      look: { top: 0xe8e3d6, bottoms: 0x54705a, hair: 0xb8b4ac, leg: 1.4 },
    },
  ];

  /** Stand a figure at ease, with its arms at its sides. */
  function standAtEase({ pose, solve }, random) {
    const lean = random() * 0.05 - 0.025;
    pose.hips.set(lean, 0.925, 0);
    pose.sway = -lean;
    pose.turn = random() * 0.5 - 0.25;
    pose.feet.forEach((foot, i) => {
      const side = i ? -1 : 1;
      foot.ankle.set(side * 0.11, figures.BODY.ankle, 0.04 * side);
      foot.yaw = side * 0.2;
      foot.knee.set(side * 0.2, 0.1, 1);
    });
    pose.hands.forEach((hand, i) => {
      const side = i ? -1 : 1;
      hand.grip.set(side * 0.27, 0.8, 0.06 + random() * 0.05);
      hand.elbow.set(side * 0.6, 0, -0.8);
      figures.hangHand(hand, i);
    });
    solve();
  }

  /** Set a rig's mesh in the pose that its bones are in, as geometry that needs them no more. */
  function castInPose({ geometry, skeleton: { boneMatrices } }) {
    const { position, normal, color, skinIndex, skinWeight } = geometry.attributes;
    const bones = Array.from({ length: boneMatrices.length / 16 }, (_, i) =>
      new THREE.Matrix4().fromArray(boneMatrices, i * 16),
    );
    const [point, moved, sum] = Array.from({ length: 3 }, () => new THREE.Vector3());
    const blend = (move) => (attribute, i) => {
      sum.set(0, 0, 0);
      for (const [bone, weight] of [
        [skinIndex.getX(i), skinWeight.getX(i)],
        [skinIndex.getY(i), skinWeight.getY(i)],
      ])
        if (weight)
          sum.addScaledVector(
            move(moved.copy(point.fromBufferAttribute(attribute, i)), bones[bone]),
            weight,
          );
      return sum.toArray();
    };
    const posed = new THREE.BufferGeometry();
    const vertices = [...Array(position.count).keys()];
    const placed = blend((vector, bone) => vector.applyMatrix4(bone));
    const turned = blend((vector, bone) => vector.transformDirection(bone));
    const set = (name, values) =>
      posed.setAttribute(name, new THREE.Float32BufferAttribute(values.flat(), 3));
    set(
      "position",
      vertices.map((i) => placed(position, i)),
    );
    set(
      "normal",
      vertices.map((i) => turned(normal, i)),
    );
    posed.setAttribute("color", color);
    posed.setIndex(geometry.index);
    return posed;
  }

  /** Build the people waiting at the window. They keep still, so that they can be drawn with the rest of the scenery. */
  function buildQueue(spot = SPOT) {
    const random = seededRandom(1957);
    const rig = figures.createRig();
    const van = new THREE.Matrix4().makeRotationY(spot.angle).setPosition(spot.x, GROUND, spot.z);
    const people = QUEUE.map(({ ahead, out, turn, size, look }) => {
      const base = new THREE.Matrix4()
        .makeRotationY(-Math.PI / 2 + turn)
        .scale(new THREE.Vector3(size, size, size))
        .setPosition(HALF + out, 0, ahead)
        .premultiply(van);
      return figures.addFigure(rig, { base, look: { ...look, hasOpenHands: true } });
    });
    const skinned = rig.finish(1);
    for (const person of people) standAtEase(person, random);
    const mesh = new THREE.Mesh(
      castInPose(skinned),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
    );
    mesh.name = "ice-cream-queue";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  return { listParts, buildQueue };
})();
