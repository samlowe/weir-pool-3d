/*
 * The grounds before Ham House: its forecourt with a statue of a river god, the gates and railings, and the drive to them from the towpath
 * between rows of limes. Places are measured from a photograph taken on the drive, set against the paths and the house in OpenStreetMap.
 * The gap down the drive is wider than in the photograph, where trees hide more of the house, so that it can be seen from the river. The
 * marquee in the photograph is left out. The house is in src/ham-house-front.js.
 */
WeirPool.hamHouseEstate = (() => {
  const { world, util, hamHouseFront } = WeirPool;
  const { boxAt, rodBetween } = util;
  const { ground: GROUND } = world.LEVELS;
  const { origin, right } = hamHouseFront.PLACE;
  const { STONE, BRICK } = hamHouseFront;
  const [IRON, GATE_STONE, STATUE, YEW] = [0x1f2224, 0x6f6b62, 0xb9b1a0, 0x2f4526];

  /** Turn metres to the right of the middle of the house, as seen from the river, and inland of its front into [x, z]. */
  const placeAt = ([u, v]) => [
    origin[0] + right[0] * u + right[1] * v,
    origin[1] + right[1] * u - right[0] * v,
  ];
  const outlineAt = (points) => points.map(placeAt);
  /** How far to the right of the house's middle the drive and the gates are, and how far out from its front the gates stand. */
  const [DRIVE_AT, GATES_AT] = [1.5, -64];
  /** Half the width of the forecourt, which is as wide as the house's front. */
  const COURT_HALF = 17.4;
  const LAWN = { middle: [0.9, -35], radius: 12.9 };

  /** What trees keep off, so that the house shows down the drive from the river. */
  const DRIVE = outlineAt([
    [15, -222],
    [12.5, -150],
    [12, -97],
    [14, -66],
    [-14, -66],
    [-12, -97],
    [-12.5, -150],
    [-15, -222],
  ]);
  const FORECOURT = outlineAt([
    [COURT_HALF, GATES_AT],
    [-COURT_HALF, GATES_AT],
    [-COURT_HALF, 0],
    [COURT_HALF, 0],
  ]);

  /** Stand a part that is built about the house's middle, with x to the right, y up from the ground and z towards the river. */
  const stand = ({ geometry, color }) => ({
    geometry: geometry
      .rotateY(Math.atan2(-right[1], right[0]))
      .translate(origin[0], GROUND, origin[1]),
    color,
  });

  /** Build a round-edged lump by its middle, half its size each way, and its lean. */
  const lump = ([x, y, z], [across, tall, deep], lean = 0, color = STATUE) => ({
    geometry: new THREE.IcosahedronGeometry(1, 1)
      .scale(across, tall, deep)
      .rotateZ(lean)
      .translate(x, y, z),
    color,
  });
  /** Build a limb from one place to another, thinner at its end. */
  const limb = (from, to, thickness, end = thickness * 0.75) => ({
    geometry: rodBetween(from, to, thickness, 7, end),
    color: STATUE,
  });

  /** Build the river god: a bearded figure lying back on rocks with his arm on an urn and one knee raised, on a stepped plinth. */
  function statueParts() {
    const [x, z] = [LAWN.middle[0], -LAWN.middle[1]];
    const plinth = [
      [3.5, 0.18, 2.1, 0.09],
      [3, 0.5, 1.6, 0.43],
      [3.2, 0.12, 1.8, 0.74],
    ].map(([across, tall, deep, y]) => ({
      geometry: boxAt(across, tall, deep, 0, y, 0),
      color: STONE,
    }));
    const figure = [
      lump([-0.55, 0.98, -0.05], [0.95, 0.38, 0.62], 0.1),
      lump([0.7, 0.92, 0], [0.85, 0.24, 0.55]),
      lump([-0.42, 1.62, 0.05], [0.33, 0.5, 0.26], 0.42),
      lump([-0.1, 1.24, 0.08], [0.38, 0.26, 0.28]),
      lump([-0.62, 2.2, 0.08], [0.17, 0.22, 0.18], 0.1),
      lump([-0.55, 2.05, 0.2], [0.11, 0.18, 0.1]),
      lump([-1.08, 1.35, 0.14], [0.26, 0.2, 0.2], 0.3),
      limb([-0.72, 1.92, 0.14], [-1.12, 1.58, 0.24], 0.1),
      limb([-1.12, 1.58, 0.24], [-0.9, 1.42, 0.38], 0.08),
      limb([-0.3, 1.92, 0.14], [0.12, 1.62, 0.3], 0.1),
      limb([0.12, 1.62, 0.3], [0.5, 1.68, 0.34], 0.08),
      limb([0.02, 1.24, 0.16], [0.68, 1.66, 0.22], 0.17),
      limb([0.68, 1.66, 0.22], [0.86, 1.12, 0.26], 0.13),
      limb([0.02, 1.2, 0], [0.82, 1.22, -0.06], 0.17),
      limb([0.82, 1.22, -0.06], [1.42, 1.12, -0.02], 0.12),
    ];
    return [...plinth, ...figure].map(({ geometry, color }) => ({
      geometry: geometry.translate(x, 0, z),
      color,
    }));
  }

  /** Clip yews into cones about the forecourt, and low hedges behind its railings. */
  function topiaryParts() {
    const cones = [
      [-15.8, -12.6],
      [-13.4, -12.6],
      [-7.2, -8.4],
      [-4.2, -3.6],
      [4.2, -3.6],
      [7.2, -8.4],
      [11.2, -12.6],
      [13.4, -12.6],
      [15.8, -12.6],
    ].map(([u, v], i) => {
      const height = 1.75 + (i % 3) * 0.12;
      return {
        geometry: new THREE.ConeGeometry(0.52, height, 9).translate(u, height / 2, -v),
        color: YEW,
      };
    });
    const hedges = [-1, 1].map((side) => ({
      geometry: boxAt(9.4, 1.15, 0.8, DRIVE_AT + side * 10, 0.57, -GATES_AT - 2.2),
      color: 0x34482a,
    }));
    return [...cones, ...hedges];
  }

  /** Raise the black lamp posts on either side of the drive before the gates, each with a tapered lantern. */
  const lampParts = () =>
    [-2.85, 2.85].flatMap((aside) => {
      const [x, z] = [DRIVE_AT + 0.35 + aside, 80];
      const lantern = (low, high, radius, top, color) => ({
        geometry: new THREE.CylinderGeometry(top, radius, high - low, 6).translate(
          x,
          (low + high) / 2,
          z,
        ),
        color,
      });
      return [
        lantern(0, 0.7, 0.13, 0.1, IRON),
        lantern(0.7, 2.75, 0.055, 0.045, IRON),
        lantern(2.75, 3.12, 0.1, 0.19, 0xd9d6c4),
        lantern(3.12, 3.32, 0.22, 0.04, IRON),
      ];
    });

  /** Set out plain park benches of slats, facing the drive, by [right, inland, half turns]. */
  const benchParts = () =>
    [
      [-15.5, -70.5, 0],
      [16.8, -70.5, 0],
      [-9.4, -118, 0.5],
      [10.6, -146, -0.5],
    ].flatMap(([u, v, turns]) =>
      [
        ...[-0.16, 0, 0.16].map((z) => boxAt(1.6, 0.04, 0.12, 0, 0.45, z)),
        ...[0.62, 0.8].map((y) => boxAt(1.6, 0.12, 0.04, 0, y, -0.27)),
        ...[-0.7, 0.7].flatMap((x) => [
          boxAt(0.06, 0.45, 0.45, x, 0.22, 0),
          boxAt(0.06, 0.45, 0.06, x, 0.65, -0.3),
        ]),
      ].map((geometry) => ({
        geometry: geometry.rotateY(turns * Math.PI).translate(u, 0, -v),
        color: 0x4b4034,
      })),
    );

  /** Raise the flagpole over the middle of the house's roof. */
  const flagpolePart = () => ({
    geometry: rodBetween([0.2, 13.6, -10], [0.2, 20.1, -10], 0.06, 6, 0.035),
    color: 0xd8d8d2,
  });

  /**
   * Build the forecourt's brick walls with their niches, and its gates between stone piers with railings on either side.
   * @param {object} kit From createBuildingKit.
   */
  function addForecourt(kit) {
    const { surfaces, createFrame, createWall, addMass, addRailing } = kit;
    const frame = createFrame(origin, right);
    const [HEIGHT, THICKNESS] = [2.6, 0.45];
    /** The gap in each side wall for the service road that crosses just inside the gates. */
    const [wallFrom, wallTo] = [-53.4, -8];

    /** Raise a square pier with a flat cap and a ball on it. */
    function addPier([u, v], half, height, surface, color) {
      const square = (size) => [u - size, u + size, v - size, v + size];
      addMass(frame, square(half), [0, height], surface, color);
      addMass(frame, square(half + 0.08), [0, 0.45], surfaces.plain, GATE_STONE);
      addMass(frame, square(half + 0.16), [height, height + 0.22], surfaces.plain, GATE_STONE);
      addMass(frame, square(half * 0.6), [height + 0.22, height + 0.5], surfaces.plain, GATE_STONE);
    }

    /** Raise a side wall of the forecourt with its coping, a pier at its end, and niches facing in. */
    function addSideWall(side) {
      const [inner, outer] = [side * COURT_HALF, side * (COURT_HALF + THICKNESS)].sort(
        (a, b) => a - b,
      );
      addMass(frame, [inner, outer, wallFrom, wallTo], [0, HEIGHT], surfaces.brick, BRICK);
      addMass(
        frame,
        [inner - 0.08, outer + 0.08, wallFrom, wallTo],
        [HEIGHT, HEIGHT + 0.14],
        surfaces.plain,
        STONE,
      );
      addPier([(inner + outer) / 2, wallFrom], 0.55, 3, surfaces.brick, BRICK);
      const [near, far] = [
        [side * COURT_HALF, wallTo],
        [side * COURT_HALF, wallFrom],
      ];
      const face = side < 0 ? createWall(frame, far, near) : createWall(frame, near, far);
      const count = Math.round(face.length / 3.4);
      for (let i = 0; i < count; i++)
        hamHouseFront.addNiche(kit, face, [((i + 0.5) / count) * face.length, 1.6], [0.36, 0.5]);
    }

    /** Hang one iron gate, open inwards from its pier, and run the railing on from the pier to the forecourt's corner. */
    function addGateSide(side) {
      const [opening, pier] = [2.4, 0.55];
      const hinge = DRIVE_AT + side * opening;
      const outside = hinge + side * pier * 2;
      addPier([hinge + side * pier, GATES_AT], pier, 4.3, surfaces.render, GATE_STONE);
      const leaf = [
        [hinge, GATES_AT + 0.4],
        [hinge - side * 0.7, GATES_AT + 2.6],
      ];
      for (const [low, tall] of [
        [0.1, 1.7],
        [1.75, 1.9],
      ])
        addRailing(frame, leaf, low, IRON, tall);
      const corner = side * COURT_HALF;
      const [from, to] = [outside, corner].sort((a, b) => a - b);
      addMass(frame, [from, to, GATES_AT - 0.2, GATES_AT + 0.2], [0, 0.35], surfaces.plain, STONE);
      addRailing(
        frame,
        [
          [from, GATES_AT],
          [to, GATES_AT],
        ],
        0.35,
        IRON,
        1.5,
      );
      addPier([corner, GATES_AT], 0.4, 2.1, surfaces.render, GATE_STONE);
    }

    for (const side of [-1, 1]) {
      addSideWall(side);
      addGateSide(side);
    }
  }

  /** Build the house and forecourt, with one mesh for each material that is used. */
  function buildLandmarks() {
    const kit = WeirPool.createBuildingKit({ name: "ham-house", seed: 1610 });
    hamHouseFront.addTo(kit);
    addForecourt(kit);
    kit.addMeshes();
    const unused = kit.group.children.filter(
      ({ geometry }) => geometry.attributes.position.count === 0,
    );
    kit.group.remove(...unused);
    return [kit.group];
  }

  /**
   * List the limes: those before the gates in the photograph, set further apart than there, and a row along each side of the drive down to
   * the river, which are made up.
   */
  function listLimes() {
    const lime = [0.255, 0.4, 0.27];
    const nearGates = [
      ["oak", -16.2, -77, 23, 14.5],
      ["oak", -21, -67.5, 17, 12],
      ["oak", 16.4, -80, 23.5, 14],
      ["ash", 13.6, -70.6, 8.5, 6.5],
      ["ash", -13, -86, 7, 5],
      ["ash", 27, -76, 20, 18],
      ["ash", -32, -73, 21, 18],
    ];
    const rows = Array.from({ length: 8 }, (_, i) => -106 - i * 13.5).flatMap((v, i) =>
      [-1, 1].map((side) => {
        const isBroad = (i + side) % 3 !== 0;
        const height = 17 + ((i * 7 + side) % 5);
        return [
          isBroad ? "oak" : "ash",
          side * (17.4 + (i % 3) * 0.4),
          v,
          height,
          isBroad ? 13 : 15,
        ];
      }),
    );
    return [...nearGates, ...rows].map(([species, u, v, height, breadth]) => {
      const [x, z] = placeAt([u, v]);
      return {
        species,
        x,
        z,
        y: GROUND - 0.1,
        height,
        breadth,
        tint: lime,
        staysGreen: true,
      };
    });
  }

  /** Paint the gravel forecourt with its round lawn, the dry grass before the gates, and the drive. */
  function describeCover({ area, line }) {
    const [x, y] = LAWN.middle;
    const lawn = Array.from({ length: 28 }, (_, i) => {
      const angle = (i / 28) * Math.PI * 2;
      return [x + Math.cos(angle) * LAWN.radius, y + Math.sin(angle) * LAWN.radius];
    });
    const verge = (side) =>
      outlineAt([
        [DRIVE_AT + side * 2.2, GATES_AT - 1],
        [DRIVE_AT + side * 30, GATES_AT - 1],
        [DRIVE_AT + side * 30, -95],
        [DRIVE_AT + side * 2.6, -95],
      ]);
    return [
      ...[-1, 1].map((side) => area(verge(side), "#8d8a55")),
      line(
        outlineAt([
          [1.6, -66],
          [1.1, -110],
          [0.9, -205],
        ]),
        "#7d7b75",
        4.6,
      ),
      area(FORECOURT, "#b7a988"),
      area(outlineAt(lawn), "#6f8447"),
    ];
  }

  return {
    /** Ids in OpenStreetMap of the buildings that this file builds in full, which are otherwise plain blocks. */
    builds: [hamHouseFront.ID],
    keepClear: [DRIVE, FORECOURT],
    groundCuts: [],
    isBankBuiltAt: () => false,
    listOvergrowth: () => [],
    listPlants: listLimes,
    describeCover,
    listParts: () =>
      [...statueParts(), ...topiaryParts(), ...lampParts(), ...benchParts(), flagpolePart()].map(
        stand,
      ),
    buildLandmarks,
  };
})();
