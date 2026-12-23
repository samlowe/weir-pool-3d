/* The lock-keeper's building at Teddington Lock: a long brick bungalow with a gabled entrance wing. */

/**
 * Add the lock-keeper's building to the lock island's shared surfaces, with its signs, flowers and yard furniture.
 * @param {object} kit Drawing helpers and surfaces from createLockIslands.
 * @returns {THREE.CanvasTexture} The sheet of windows, doors and signs used by the openings surface.
 */
WeirPool.addLockKeepersBuilding = ({
  surfaces,
  addPanel,
  createFrame,
  addBox,
  addRod,
  addTurned,
  addLeaves,
  addBench,
  addLifebuoy,
  random,
}) => {
  const { canvasTexture, toPoints } = WeirPool.util;
  const COLOR = {
    black: 0x17191a,
    white: 0xf1f1ec,
    plinth: 0xeceae3,
    chimney: 0xc8704c,
    ridge: 0xb5593a,
    pot: 0xbb5c3a,
    sill: 0xf4f4f0,
    red: 0xb5161d,
    timber: 0x7f694b,
    stump: 0x8d7a60,
    terracotta: 0xb4623f,
    urn: 0xb9b2a0,
    green: 0x1c6a43,
    steel: 0x9aa0a0,
    brick: 0xb4603f,
    teal: 0x2c5650,
    soil: 0x3f3324,
  };
  const BLOSSOM = {
    pink: [0xd92b8b, 0xe85aa8],
    pale: [0xffffff, 0xd9a6dc],
    white: [0xffffff, 0xf3ead8],
    hot: [0xd4202c, 0xf2c230],
    mixed: [0xd4202c, 0xffffff, 0xd92b8b],
  };

  /**
   * Plan in metres: x runs upstream and z runs south towards the launch lock, from the middle of the mapped footprint.
   * Roof planes share one pitch; the hip above the entrance stops at a half-timbered gablet.
   */
  const MAIN = { west: -6.6, east: 3.9, half: 3.15 };
  const WING = { east: 6.7, half: 2 };
  const EAVES = 3;
  const OVERHANG = 0.38;
  const PITCH = 0.7;
  const HIP_RUN = 1.95;
  const RIDGE = EAVES + (MAIN.half + OVERHANG) * PITCH;
  const WING_PITCH = 0.58;
  const WING_RIDGE = EAVES + (WING.half + OVERHANG) * WING_PITCH;

  const SHEET = 1024;
  /** Regions of the openings sheet, as [left, top, width, height] in pixels. */
  const REGIONS = {
    blinds: [190, 0, 200, 200],
    casement: [400, 0, 300, 230],
    slim: [710, 0, 100, 250],
    door: [820, 0, 130, 280],
    entrance: [0, 300, 160, 290],
    toplight: [170, 300, 110, 90],
    name: [0, 610, 700, 120],
    lock: [0, 740, 420, 190],
    notice: [300, 300, 220, 220],
    roundel: [540, 300, 100, 170],
    phone: [660, 300, 80, 120],
    cabinet: [760, 300, 110, 170],
    plaque: [440, 740, 300, 190],
    timbering: [760, 500, 240, 200],
  };

  /* The mapped footprint is a rectangle whose second corner is the north-west one. */
  const footprint = toPoints(
    MAP_DATA.buildings.find(({ landmark }) => landmark === "lockKeepers").points,
  );
  const [corner, next, opposite] = footprint.slice(1);
  const length = Math.hypot(next[0] - corner[0], next[1] - corner[1]);
  const house = createFrame(
    [(corner[0] + opposite[0]) / 2, (corner[1] + opposite[1]) / 2],
    [(next[0] - corner[0]) / length, (next[1] - corner[1]) / length],
  );

  /**
   * Describe an upright wall between two plan points, running left to right as seen from outside.
   * @returns {{length: number, at: (along: number, y: number, out?: number) => number[]}} at() gives a world position.
   */
  function createWall([x0, z0], [x1, z1]) {
    const run = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / run, (z1 - z0) / run];
    const plan = (along, y, out = 0) => [x0 + dx * along - dz * out, y, z0 + dz * along + dx * out];
    return {
      length: run,
      turn: Math.atan2(-dz, dx),
      plan,
      at: (...position) => house.at(...plan(...position)),
    };
  }

  /** Add a box against a wall, sized along, up and out from it. */
  const addWallBox = (wall, size, position, color) =>
    addBox(house, size, wall.plan(...position), color, wall.turn);

  /** Show one region of the openings sheet on a wall. */
  function addOpening(wall, region, centre, bottom, width, height, out = 0.03) {
    const [left, top, across, down] = REGIONS[region];
    const [u0, u1, v0, v1] = [
      left / SHEET,
      (left + across) / SHEET,
      1 - (top + down) / SHEET,
      1 - top / SHEET,
    ];
    const corners = [
      [centre - width / 2, bottom],
      [centre + width / 2, bottom],
      [centre + width / 2, bottom + height],
      [centre - width / 2, bottom + height],
    ];
    addPanel(
      surfaces.openings,
      corners.map(([along, y]) => wall.at(along, y, out)),
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
    );
  }

  /** Fit a window with a white sill and a course of brick on end above it. */
  function addWindow(wall, region, centre, bottom, width, height) {
    addOpening(wall, region, centre, bottom, width, height);
    addWallBox(wall, [width + 0.25, 0.12, 0.2], [centre, bottom - 0.06, 0.08], COLOR.sill);
    addWallBox(wall, [width + 0.3, 0.2, 0.06], [centre, bottom + height + 0.12, 0.03], COLOR.brick);
  }

  /** Build a brick wall with a whitewashed plinth, a corbelled band and a row of dentils under the eaves. */
  function buildWall(wall) {
    const corners = [
      [0, 0],
      [wall.length, 0],
      [wall.length, EAVES],
      [0, EAVES],
    ];
    addPanel(
      surfaces.brick,
      corners.map(([along, y]) => wall.at(along, y)),
      corners.map(([along, y]) => [along / 1.8, y / 1.8]),
    );
    addWallBox(wall, [wall.length + 0.12, 0.52, 0.1], [wall.length / 2, 0.26, 0.05], COLOR.plinth);
    addWallBox(
      wall,
      [wall.length + 0.1, 0.09, 0.08],
      [wall.length / 2, EAVES - 0.42, 0.04],
      COLOR.brick,
    );
    addWallBox(
      wall,
      [wall.length + 0.16, 0.16, 0.14],
      [wall.length / 2, EAVES - 0.1, 0.07],
      COLOR.brick,
    );
    for (let along = 0.1; along < wall.length; along += 0.24)
      addWallBox(wall, [0.11, 0.13, 0.1], [along, EAVES - 0.25, 0.05], COLOR.brick);
  }

  /** Thicken a wall into a shallow brick pier. */
  function addPier(wall, centre, width) {
    const [from, to, out, top] = [centre - width / 2, centre + width / 2, 0.09, EAVES - 0.38];
    for (const face of [
      [
        [from, 0.5, out],
        [to, 0.5, out],
        [to, top, out],
        [from, top, out],
      ],
      [
        [from, 0.5, 0],
        [from, 0.5, out],
        [from, top, out],
        [from, top, 0],
      ],
      [
        [to, 0.5, out],
        [to, 0.5, 0],
        [to, top, 0],
        [to, top, out],
      ],
    ]) {
      addPanel(
        surfaces.brick,
        face.map((position) => wall.at(...position)),
        face.map(([along, y, depth]) => [(along + depth) / 1.8, y / 1.8]),
      );
    }
    addWallBox(wall, [width + 0.1, 0.52, 0.18], [centre, 0.26, 0.09], COLOR.plinth);
  }

  /** Run a black downpipe from the gutter to the ground. */
  function addDownpipe(wall, along) {
    addRod(
      house,
      wall.plan(along, 0.15, 0.14),
      wall.plan(along, EAVES - 0.35, 0.14),
      0.05,
      COLOR.black,
      6,
    );
    addRod(
      house,
      wall.plan(along, EAVES - 0.35, 0.14),
      wall.plan(along, EAVES - 0.02, OVERHANG),
      0.05,
      COLOR.black,
      6,
    );
  }

  /** Lay a tiled slope from plan corners anticlockwise from above, the first two along the eaves. */
  function addSlope(corners) {
    const [a, b] = corners.map((position) => new THREE.Vector3(...position));
    const across = b.clone().sub(a).normalize();
    const uvs = corners.map((position) => {
      const offset = new THREE.Vector3(...position).sub(a);
      const along = offset.dot(across);
      return [along / 1.6, Math.sqrt(Math.max(0, offset.lengthSq() - along * along)) / 1.6];
    });
    addPanel(
      surfaces.tiles,
      corners.map((position) => house.at(...position)),
      uvs,
    );
  }

  /** Close a gable or gablet with white panels, black studs and black bargeboards. */
  function addTimberGable(x, base, apex, half, verge) {
    const face = [
      [x, base, half],
      [x, base, -half],
      [x, apex, 0],
    ];
    const [left, top, width, height] = REGIONS.timbering;
    const uvs = [
      [left, top + height],
      [left + width, top + height],
      [left + width / 2, top],
    ].map(([u, v]) => [u / SHEET, 1 - v / SHEET]);
    addPanel(
      surfaces.openings,
      face.map((position) => house.at(...position)),
      uvs,
    );
    addBox(house, [0.12, 0.2, half * 2], [x + 0.05, base + 0.08, 0], COLOR.black);
    const pitch = Math.atan2(apex - base, half);
    const slant = Math.hypot(apex - base, half) + 0.1;
    for (const side of [-1, 1]) {
      const board = new THREE.BoxGeometry(0.07, 0.26, slant)
        .rotateX(side * pitch)
        .translate(x + verge, (apex + base) / 2 - 0.05, side * half * 0.5);
      addTurned(house, board, [0, 0, 0], COLOR.black);
    }
  }

  /** Cap a roof edge with orange clay ridge tiles. */
  const addRidge = (from, to) => addRod(house, from, to, 0.11, COLOR.ridge, 6);

  /** Roof the main range, hipped at both ends, and the lower entrance wing. */
  function addRoofs() {
    const [west, east, eave] = [MAIN.west - OVERHANG, MAIN.east + OVERHANG, MAIN.half + OVERHANG];
    const westPeak = west + eave;
    const hipTop = east - HIP_RUN;
    const hipHeight = EAVES + HIP_RUN * PITCH;
    const gabletHalf = eave - HIP_RUN;
    const verge = 0.32;
    const reach = hipTop + verge;
    for (const side of [1, -1]) {
      const lower = [
        [west, EAVES, side * eave],
        [east, EAVES, side * eave],
        [hipTop, hipHeight, side * gabletHalf],
        [reach, hipHeight, side * gabletHalf],
        [reach, RIDGE, 0],
        [westPeak, RIDGE, 0],
      ];
      const parts = [
        [lower[0], lower[1], lower[2]],
        [lower[0], lower[2], lower[5]],
        [lower[2], lower[3], lower[4], lower[5]],
      ];
      for (const part of parts)
        addSlope(side > 0 ? part : [part[1], part[0], ...part.slice(2).reverse()]);
      addRidge([west, EAVES, side * eave], [westPeak, RIDGE, 0]);
      addRidge([east, EAVES, side * eave], [hipTop, hipHeight, side * gabletHalf]);
    }
    addSlope([
      [west, EAVES, -eave],
      [west, EAVES, eave],
      [westPeak, RIDGE, 0],
    ]);
    addSlope([
      [east, EAVES, eave],
      [east, EAVES, -eave],
      [hipTop, hipHeight, -gabletHalf],
      [hipTop, hipHeight, gabletHalf],
    ]);
    addTimberGable(hipTop, hipHeight, RIDGE - 0.02, gabletHalf, verge);
    addRidge([westPeak, RIDGE + 0.02, 0], [reach, RIDGE + 0.02, 0]);

    const [wingEave, wingEnd] = [WING.half + OVERHANG, WING.east + OVERHANG];
    const root = hipTop - 0.1;
    addSlope([
      [root, EAVES, wingEave],
      [wingEnd, EAVES, wingEave],
      [wingEnd, WING_RIDGE, 0],
      [root, WING_RIDGE, 0],
    ]);
    addSlope([
      [wingEnd, EAVES, -wingEave],
      [root, EAVES, -wingEave],
      [root, WING_RIDGE, 0],
      [wingEnd, WING_RIDGE, 0],
    ]);
    addTimberGable(WING.east + 0.04, EAVES, WING_RIDGE - 0.02, wingEave, OVERHANG - 0.02);
    addRidge([hipTop + 0.1, WING_RIDGE + 0.02, 0], [wingEnd, WING_RIDGE + 0.02, 0]);

    const soffit = EAVES - 0.03;
    addBox(house, [east - west, 0.05, eave * 2], [(east + west) / 2, soffit, 0], COLOR.black);
    addBox(
      house,
      [wingEnd - MAIN.east - 0.05, 0.05, wingEave * 2 - 0.05],
      [(wingEnd + MAIN.east) / 2, soffit, 0],
      COLOR.black,
    );
    for (const side of [-1, 1]) {
      addBox(
        house,
        [east - west + 0.12, 0.15, 0.12],
        [(east + west) / 2, EAVES - 0.03, side * (eave + 0.04)],
        COLOR.black,
      );
      addBox(
        house,
        [wingEnd - east, 0.15, 0.12],
        [(wingEnd + east) / 2, EAVES - 0.03, side * (wingEave + 0.04)],
        COLOR.black,
      );
      addBox(
        house,
        [0.12, 0.15, eave - wingEave],
        [east + 0.04, EAVES - 0.03, side * (eave + wingEave) * 0.5],
        COLOR.black,
      );
    }
    addBox(house, [0.12, 0.15, eave * 2], [west - 0.04, EAVES - 0.03, 0], COLOR.black);
  }

  /** Clad an upright square shaft in brick. */
  function addShaft([x, z], half, bottom, top) {
    const ring = [
      [-half, half],
      [half, half],
      [half, -half],
      [-half, -half],
      [-half, half],
    ].map(([dx, dz]) => [x + dx, z + dz]);
    for (let i = 1; i < ring.length; i++) {
      const wall = createWall(ring[i - 1], ring[i]);
      const corners = [
        [0, bottom],
        [wall.length, bottom],
        [wall.length, top],
        [0, top],
      ];
      addPanel(
        surfaces.brick,
        corners.map(([along, y]) => wall.at(along, y)),
        corners.map(([along, y]) => [along / 1.8, y / 1.8]),
        0xffe4d2,
      );
    }
  }

  /** Raise the paired chimney with corbelled heads and clay pots, and the aerials strapped to it. */
  function addChimney() {
    const [x, base] = [-0.1, RIDGE - 0.75];
    addShaft([x, 0], 0.62, base, RIDGE + 0.25);
    addBox(house, [1.34, 0.1, 1.34], [x, RIDGE + 0.26, 0], COLOR.chimney);
    for (const [dx, dz, top] of [
      [-0.3, -0.31, RIDGE + 1.3],
      [0.3, 0.31, RIDGE + 1.38],
    ]) {
      addShaft([x + dx, dz], 0.3, RIDGE + 0.2, top);
      [
        [0.36, 0.1, -0.12],
        [0.42, 0.14, 0],
        [0.36, 0.08, 0.1],
      ].forEach(([half, height, y]) =>
        addBox(house, [half * 2, height, half * 2], [x + dx, top + y, dz], COLOR.chimney),
      );
      for (const shift of dx > 0 ? [-0.14, 0.15] : [0])
        addTurned(
          house,
          new THREE.CylinderGeometry(0.11, 0.13, 0.5, 9),
          [x + dx + shift, top + 0.33, dz + shift],
          COLOR.pot,
        );
    }
    const mast = [x + 0.75, 0.42];
    addRod(
      house,
      [mast[0], RIDGE - 0.4, mast[1]],
      [mast[0], RIDGE + 2.7, mast[1]],
      0.03,
      COLOR.steel,
      5,
    );
    addRod(
      house,
      [mast[0], RIDGE + 1.9, mast[1]],
      [mast[0] + 1.5, RIDGE + 2.05, mast[1] - 0.2],
      0.018,
      COLOR.steel,
      4,
    );
    for (let i = 1; i < 8; i++)
      addRod(
        house,
        [mast[0] + i * 0.2, RIDGE + 1.77 + i * 0.02, mast[1]],
        [mast[0] + i * 0.2, RIDGE + 2.09 + i * 0.02, mast[1] - 0.04],
        0.01,
        COLOR.steel,
        3,
      );
    addBox(house, [0.24, 0.2, 0.16], [mast[0] - 0.05, RIDGE + 2.75, mast[1]], COLOR.white);
  }

  /** Hang a white box of flowers below a window. */
  function addWindowBox(wall, centre, bottom, width, blossom) {
    addWallBox(wall, [width, 0.26, 0.28], [centre, bottom, 0.2], COLOR.white);
    for (let along = -width / 2 + 0.15; along < width / 2; along += 0.3)
      addLeaves(
        house,
        wall.plan(centre + along, bottom + 0.2, 0.26),
        0.24 + random() * 0.05,
        0x7f9a4a,
        blossom,
      );
  }

  /** Hang a basket of flowers from a bracket. */
  function addHangingBasket(wall, along, y, blossom) {
    addRod(
      house,
      wall.plan(along, y + 0.45, 0.02),
      wall.plan(along, y + 0.5, 0.42),
      0.015,
      COLOR.black,
      4,
    );
    addLeaves(house, wall.plan(along, y, 0.4), 0.4, 0x7d9a45, [...blossom, ...blossom]);
    addLeaves(house, wall.plan(along + 0.1, y - 0.32, 0.36), 0.27, 0x86a24c, blossom);
  }

  /** Set out a bed of flowers edged with old lock timbers. */
  function addTimberBed([x, z], [long, deep], blossom) {
    for (const side of [-1, 1]) {
      addBox(house, [long, 0.34, 0.24], [x, 0.2, z + side * (deep / 2)], COLOR.timber);
      addBox(house, [0.24, 0.34, deep], [x + side * (long / 2), 0.2, z], COLOR.timber);
    }
    addBox(house, [long - 0.2, 0.2, deep - 0.2], [x, 0.16, z], COLOR.soil);
    for (let along = -long / 2 + 0.3; along < long / 2 - 0.1; along += 0.38)
      addLeaves(
        house,
        [x + along, 0.36, z + (random() - 0.5) * 0.35],
        0.27 + random() * 0.08,
        0x7d9a3f,
        blossom,
      );
  }

  /** Stand a planted pot on the ground. */
  function addPot([x, z], radius, color, blossom, foot = 0) {
    addTurned(
      house,
      new THREE.CylinderGeometry(radius, radius * 0.7, radius * 1.5, 10),
      [x, foot + radius * 0.75, z],
      color,
    );
    addLeaves(house, [x, foot + radius * 1.6, z], radius * 1.1, 0x73913f, blossom);
  }

  const south = createWall([MAIN.west, MAIN.half], [MAIN.east, MAIN.half]);
  const north = createWall([MAIN.east, -MAIN.half], [MAIN.west, -MAIN.half]);
  const west = createWall([MAIN.west, -MAIN.half], [MAIN.west, MAIN.half]);
  const shoulders = [
    createWall([MAIN.east, MAIN.half], [MAIN.east, WING.half]),
    createWall([MAIN.east, -WING.half], [MAIN.east, -MAIN.half]),
  ];
  const cheeks = [
    createWall([MAIN.east, WING.half], [WING.east, WING.half]),
    createWall([WING.east, -WING.half], [MAIN.east, -WING.half]),
  ];
  const front = createWall([WING.east, WING.half], [WING.east, -WING.half]);

  /** Fit out one long side; place converts metres from the upstream corner to metres along the wall. */
  function dressLongSide(wall, place, isLaunchSide) {
    addPier(wall, place(0.3), 0.6);
    addPier(wall, place(MAIN.east - MAIN.west - 0.25), 0.5);
    addDownpipe(wall, place(0.85));
    addDownpipe(wall, place(MAIN.east - MAIN.west - 0.55));
    addWindow(wall, "blinds", place(1.95), 0.98, 1.25, 1.35);
    addWindowBox(wall, place(1.95), 0.84, 1.45, isLaunchSide ? BLOSSOM.pale : BLOSSOM.white);
    addWallBox(wall, [2.35, 0.5, 0.07], [place(1.9), 2.67, 0.12], COLOR.white);
    addOpening(wall, "name", place(1.9), 2.44, 2.29, 0.46, 0.165);
    addWindow(wall, "slim", place(4.35), 0.95, 0.55, 1.45);
    addOpening(wall, "door", place(5.6), 0.12, 0.88, 2.2);
    addBox(house, [1.3, 0.14, 0.5], wall.plan(place(5.6), 0.07, 0.3), COLOR.plinth);
    const toplights = isLaunchSide ? [7.4, 8.05, 8.7, 9.35] : [7.6, 8.3, 9];
    for (const along of toplights) addOpening(wall, "toplight", place(along), 1.95, 0.52, 0.42);
    addHangingBasket(wall, place(0.62), 2.0, isLaunchSide ? BLOSSOM.pink : BLOSSOM.mixed);
    if (isLaunchSide) {
      addOpening(wall, "roundel", place(3.6), 1.45, 0.5, 0.85, 0.05);
      addOpening(wall, "roundel", place(6.75), 1.35, 0.5, 0.9, 0.05);
      addWallBox(wall, [0.75, 0.62, 0.5], [place(4.4), 0.35, 0.35], COLOR.green);
    } else {
      addOpening(wall, "plaque", place(6.8), 1.3, 1.05, 0.68, 0.05);
      addHangingBasket(wall, place(3.05), 1.75, BLOSSOM.pink);
    }
  }

  /** Fit out the gabled entrance wing and the short walls either side of it. */
  function dressEntrance() {
    cheeks.forEach((cheek, i) => {
      addWindow(cheek, "casement", cheek.length / 2 + (i ? 0.1 : -0.1), 0.98, 1.65, 1.35);
      addPier(cheek, i ? 0.22 : cheek.length - 0.22, 0.44);
    });
    shoulders.forEach((shoulder) =>
      addWindow(shoulder, "slim", shoulder.length / 2 + 0.05, 1, 0.5, 1.4),
    );
    const middle = front.length / 2;
    addOpening(front, "entrance", middle - 0.45, 0.16, 1, 2.05, 0.03);
    addWallBox(front, [1.7, 0.13, 0.9], [middle - 0.45, 0.07, 0.5], COLOR.brick);
    addWallBox(front, [0.95, 0.03, 0.5], [middle - 0.45, 0.15, 0.5], COLOR.black);
    addWallBox(front, [1.35, 0.5, 0.16], [middle - 0.5, 2.55, 0.09], COLOR.teal);
    addOpening(front, "lock", middle - 0.5, 2.31, 1.31, 0.47, 0.175);
    addWallBox(front, [1.15, 1.2, 0.16], [middle + 0.95, 1.85, 0.08], COLOR.green);
    addOpening(front, "notice", middle + 0.95, 1.29, 1.05, 1.1, 0.17);
    addOpening(front, "phone", middle - 1.35, 1.55, 0.22, 0.36, 0.04);
    for (const side of [middle - 1.4, middle + 0.55]) {
      addWallBox(front, [0.62, 0.78, 0.36], [side, 0.68, 0.24], COLOR.red);
      addOpening(front, "cabinet", side, 0.31, 0.58, 0.74, 0.43);
      addWindowBox(front, side, 1.2, 0.7, BLOSSOM.mixed);
    }
  }

  /** Set out beds, pots, seats and the ivy fence around the building. */
  function addYard() {
    addTimberBed([0.2, MAIN.half + 1.3], [2.7, 0.9], BLOSSOM.hot);
    addTimberBed([-0.6, -MAIN.half - 0.9], [2.6, 0.9], BLOSSOM.hot);
    addTurned(
      house,
      new THREE.CylinderGeometry(0.36, 0.4, 0.42, 9),
      [4.75, 0.26, MAIN.half + 0.55],
      COLOR.stump,
    );
    addPot([4.75, MAIN.half + 0.55], 0.38, COLOR.urn, BLOSSOM.white, 0.46);
    addPot([5.6, WING.half + 0.95], 0.3, COLOR.terracotta, BLOSSOM.mixed);
    addPot([6.3, WING.half + 0.75], 0.32, COLOR.terracotta, BLOSSOM.hot);
    addTurned(
      house,
      new THREE.CylinderGeometry(0.34, 0.27, 1, 10),
      [4.35, 0.5, -MAIN.half - 0.55],
      COLOR.teal,
    );
    addPot([4.35, -MAIN.half - 0.55], 0.3, COLOR.teal, BLOSSOM.pale, 0.95);
    addPot([5.5, -WING.half - 0.8], 0.32, COLOR.green, []);
    addRod(
      house,
      [5.5, 0.6, -WING.half - 0.8],
      [5.5, 1.3, -WING.half - 0.8],
      0.03,
      COLOR.timber,
      5,
    );
    addLeaves(house, [5.5, 1.6, -WING.half - 0.8], 0.42, 0x56752f);
    addTurned(
      house,
      new THREE.CylinderGeometry(0.3, 0.34, 0.75, 10),
      [-8.1, 0.38, -MAIN.half - 1],
      COLOR.stump,
    );
    addBench(house, [-7.9, -0.8], COLOR.green, 1);
    addBench(house, [-4, -MAIN.half - 3.3], COLOR.timber, -1);
    addBox(house, [0.08, 0.95, 4], [10.45, 0.48, -1.4], COLOR.timber);
    for (let i = 0; i < 26; i++)
      addLeaves(
        house,
        [10.45 + (random() - 0.5) * 0.5, 0.25 + random() * 0.9, 0.6 - (i / 25) * 4],
        0.3 + random() * 0.16,
        [0x6d8040, 0x7f8f48, 0x86603a][i % 5 ? i % 2 : 2],
      );
    addLifebuoy(house, [10.7, -3.9]);
  }

  /** Paint panes of dark glass that lighten towards the top. */
  function paintGlass(context, x, y, width, height) {
    const shade = context.createLinearGradient(0, y, 0, y + height);
    for (const [stop, color] of [
      [0, "#73858c"],
      [0.35, "#36434a"],
      [1, "#171d20"],
    ])
      shade.addColorStop(stop, color);
    context.fillStyle = shade;
    context.fillRect(x, y, width, height);
  }

  /** Paint every window, door, sign and notice on one sheet. */
  function createOpeningsTexture() {
    return canvasTexture(SHEET, SHEET, (context) => {
      const fill = (color, ...rectangle) => {
        context.fillStyle = color;
        context.fillRect(...rectangle);
      };
      const write = (text, color, font, x, y, limit, align = "center") => {
        [context.fillStyle, context.font, context.textAlign, context.textBaseline] = [
          color,
          `${font} Arial, Helvetica, sans-serif`,
          align,
          "middle",
        ];
        context.fillText(text, x, y, limit);
      };
      /** Paint a white frame and glaze it with panes given as fractions of the region. */
      const glaze = (region, panes) => {
        const [x, y, width, height] = REGIONS[region];
        fill("#f2f2ee", x, y, width, height);
        for (const [left, top, right, bottom] of panes)
          paintGlass(
            context,
            x + left * width + 7,
            y + top * height + 7,
            (right - left) * width - 14,
            (bottom - top) * height - 14,
          );
      };
      glaze("casement", [
        [0, 0, 0.5, 1],
        [0.5, 0, 1, 0.34],
        [0.5, 0.34, 1, 1],
      ]);
      glaze("slim", [
        [0, 0, 1, 0.32],
        [0, 0.32, 1, 1],
      ]);
      glaze("toplight", [[0, 0, 1, 1]]);
      glaze("blinds", [[0, 0, 1, 1]]);
      const [blindX, blindY, blindWidth, blindHeight] = REGIONS.blinds;
      for (let y = 12; y < blindHeight - 10; y += 7)
        fill("rgba(135,145,150,0.55)", blindX + 9, blindY + y, blindWidth - 18, 2);
      const [casementX, casementY] = REGIONS.casement;
      fill("#b9d3df", casementX + 30, casementY + 105, 62, 82);
      fill("#eef0ea", casementX + 38, casementY + 112, 46, 30);
      fill("#f0f0ea", casementX + 205, casementY + 130, 42, 56);
      fill("#d9e04a", casementX + 252, casementY + 165, 28, 40);

      const [doorX, doorY, doorWidth, doorHeight] = REGIONS.door;
      fill("#eceae4", doorX, doorY, doorWidth, doorHeight);
      fill("#24282b", doorX + 11, doorY + 11, doorWidth - 22, doorHeight - 11);
      const [entranceX, entranceY, entranceWidth, entranceHeight] = REGIONS.entrance;
      fill("#f2f2ee", entranceX, entranceY, entranceWidth, entranceHeight);
      fill("#1b1f21", entranceX + 12, entranceY + 12, entranceWidth - 24, entranceHeight - 12);
      fill("#f0f0ec", entranceX + 12, entranceY + 12, 44, entranceHeight - 12);
      paintGlass(context, entranceX + 20, entranceY + 26, 28, 120);

      const [nameX, nameY, nameWidth, nameHeight] = REGIONS.name;
      fill("#f2f2ec", nameX, nameY, nameWidth, nameHeight);
      fill("#121415", nameX + 8, nameY + 8, nameWidth - 16, nameHeight - 16);
      write(
        "TEDDINGTON",
        "#f6f6f0",
        "bold 84px",
        nameX + nameWidth / 2,
        nameY + nameHeight / 2 + 5,
        nameWidth - 60,
      );

      const [lockX, lockY, lockWidth, lockHeight] = REGIONS.lock;
      const blue = context.createLinearGradient(lockX, 0, lockX + lockWidth, 0);
      blue.addColorStop(0, "#0f4c81");
      blue.addColorStop(1, "#118294");
      fill(blue, lockX, lockY, lockWidth, lockHeight);
      write("Environment Agency", "#dfeef2", "24px", lockX + 78, lockY + 45, 300, "left");
      write(
        "Teddington Lock",
        "#ffffff",
        "bold 48px",
        lockX + 26,
        lockY + 128,
        lockWidth - 50,
        "left",
      );
      context.beginPath();
      context.arc(lockX + 48, lockY + 45, 17, 0, 7);
      context.fillStyle = "#e6f2f2";
      context.fill();

      const [plaqueX, plaqueY, plaqueWidth, plaqueHeight] = REGIONS.plaque;
      fill("#14508a", plaqueX, plaqueY, plaqueWidth, plaqueHeight);
      write("Welcome to", "#ffffff", "34px", plaqueX + plaqueWidth / 2, plaqueY + 60, 260);
      write(
        "Teddington Lock",
        "#ffffff",
        "bold 36px",
        plaqueX + plaqueWidth / 2,
        plaqueY + 118,
        270,
      );

      const [noticeX, noticeY, noticeWidth, noticeHeight] = REGIONS.notice;
      fill("#1c6a43", noticeX, noticeY, noticeWidth, noticeHeight);
      fill("#c9d4d2", noticeX + 14, noticeY + 14, noticeWidth - 28, noticeHeight - 28);
      for (const [x, y, width, height, color] of [
        [24, 24, 76, 100, "#fbfbf6"],
        [112, 28, 80, 62, "#e8f0f4"],
        [112, 100, 80, 92, "#fdfbee"],
        [24, 134, 76, 60, "#dcebdc"],
      ]) {
        fill(color, noticeX + x, noticeY + y, width, height);
        for (let row = 10; row < height - 6; row += 9)
          fill(
            "rgba(40,60,80,0.45)",
            noticeX + x + 7,
            noticeY + y + row,
            width * (0.55 + random() * 0.3),
            3,
          );
      }

      const [roundelX, roundelY, roundelWidth, roundelHeight] = REGIONS.roundel;
      fill("#17191a", roundelX, roundelY, roundelWidth, roundelHeight);
      context.beginPath();
      context.arc(roundelX + roundelWidth / 2, roundelY + roundelHeight * 0.62, 36, 0, 7);
      context.fillStyle = "#f4f4ee";
      context.fill();
      context.strokeStyle = "#17191a";
      context.lineWidth = 7;
      context.beginPath();
      context.moveTo(roundelX + 32, roundelY + roundelHeight * 0.52);
      context.lineTo(roundelX + 68, roundelY + roundelHeight * 0.72);
      context.stroke();
      write("HIGH", "#f4f4ee", "bold 19px", roundelX + roundelWidth / 2, roundelY + 20, 90);
      write("WATER", "#f4f4ee", "bold 19px", roundelX + roundelWidth / 2, roundelY + 42, 90);

      const [phoneX, phoneY, phoneWidth, phoneHeight] = REGIONS.phone;
      fill("#17518c", phoneX, phoneY, phoneWidth, phoneHeight);
      context.beginPath();
      context.arc(phoneX + phoneWidth / 2, phoneY + 45, 24, 0, 7);
      context.fillStyle = "#ffffff";
      context.fill();
      fill("#ffffff", phoneX + 14, phoneY + 88, phoneWidth - 28, 6);

      const [cabinetX, cabinetY, cabinetWidth, cabinetHeight] = REGIONS.cabinet;
      fill("#c01b22", cabinetX, cabinetY, cabinetWidth, cabinetHeight);
      context.strokeStyle = "#8d0f16";
      context.lineWidth = 5;
      context.strokeRect(cabinetX + 10, cabinetY + 10, cabinetWidth - 20, cabinetHeight - 20);
      fill("#f4f4f0", cabinetX + 40, cabinetY + 22, 30, 24);
      fill("#2a0a0c", cabinetX + cabinetWidth - 28, cabinetY + 80, 10, 26);

      const [timberX, timberY, timberWidth, timberHeight] = REGIONS.timbering;
      fill("#f1f0ea", timberX, timberY, timberWidth, timberHeight);
      for (const share of [0.22, 0.36, 0.5, 0.64, 0.78])
        fill("#17191a", timberX + share * timberWidth - 7, timberY, 14, timberHeight);
    });
  }

  [south, north, west, ...shoulders, ...cheeks, front].forEach(buildWall);
  dressLongSide(south, (fromCorner) => south.length - fromCorner, true);
  dressLongSide(north, (fromCorner) => fromCorner, false);
  dressEntrance();
  addRoofs();
  addChimney();
  addYard();
  return createOpeningsTexture();
};
