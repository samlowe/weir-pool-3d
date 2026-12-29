/*
 * Water Lane in Richmond, the narrow street of setts that runs inland from the slip beside the White Cross: a yellow-brick building
 * with arched windows on the pub's side, and behind that a row with balconies and a battlemented tower of flint and pale stone. The houses
 * across from it are in src/water-lane-fronts.js. After street-level photographs; how far back each stands is judged.
 *
 * Places are [u, v]: metres upstream along the quay from its corner by the bridge, so mostly less than nought, and inland from it.
 */
WeirPool.waterLane = (() => {
  const { carModels, util } = WeirPool;
  const CORNER = [840, -3180];
  const UPSTREAM = [107, 61];
  const PAINT = {
    yellow: 0xa88d58,
    redArch: 0xa8513a,
    plinth: 0x2f3439,
    row: 0x927a5c,
    tower: 0xe4e0d4,
    cedar: 0xb08a66,
    steel: 0x9aa4a8,
    coping: 0x8d7a58,
    lead: 0x8c9196,
    flint: 0x857f74,
    bin: 0xc23a2c,
    van: 0xeceeee,
    setts: "#8f8573",
  };

  const size = Math.hypot(...UPSTREAM);
  const [alongX, alongZ] = UPSTREAM.map((part) => part / size);
  /** Turn a place into [x, z] on the map. */
  const onMap = ([u, v]) => [
    CORNER[0] + alongX * u + alongZ * v,
    CORNER[1] + alongZ * u - alongX * v,
  ];

  /** The middle of the lane, from the head of the slip to where the mapped road carries on. */
  const line = [
    [-25, 15],
    [-23, 24],
    [-22.4, 44],
    [-17, 52],
    [-6, 55],
  ].map(onMap);

  /** The paved ground before the White Cross and the row upstream of it, and up Water Lane between them. */
  const APRON = [
    [768.9, -3222.8],
    [806, -3199],
    [840, -3180],
    [860, -3170.8],
    [870, -3184.2],
    [833.5, -3205],
    [839.2, -3215],
    [828.6, -3221],
    [820.2, -3222],
    [812.7, -3212.8],
    [775.3, -3234.1],
  ];

  /**
   * Describe the paving of the quay and the lane, for each reach that they lie in to paint.
   * @param {{area: Function, line: Function}} ground From src/ground.js.
   * @returns {object[]} What to paint, in order.
   */
  const describePaving = ({ area, line: stroke }) => [
    area(APRON, "#a59a86"),
    stroke(line.slice(0, 3), "#a59a86", 10.6, "butt"),
    stroke(line, PAINT.setts, 6.4, "butt"),
  ];

  /** Build the low yellow-brick building across the lane, with broad windows under red arches over slatted screens and planters. */
  function addArchedStore(kit, frame) {
    const { surfaces, COLOR } = kit;
    const rect = [-37.5, -28, 24, 34];
    const taller = [-37.5, -29.4, 26.5, 34];
    kit.addMass(frame, rect, [-0.1, 5.6], surfaces.brick, PAINT.yellow, COLOR.slate);
    kit.addMass(frame, taller, [5.5, 9.2], surfaces.brick, PAINT.yellow, COLOR.slate);
    const { front, right } = kit.wallsOf(frame, rect);
    const upper = kit.wallsOf(frame, taller);
    const look = { frame: PAINT.steel, sill: COLOR.white };
    for (const wall of [front, right]) {
      kit.addBar(wall, [-0.1, wall.length + 0.1], [5.5, 5.7], [-0.3, 0.12], PAINT.coping);
      for (const s of [2.6, wall.length - 2.6]) {
        const head = kit.crownOf(s, 4.45, 1.05, 0.36);
        const foot = [
          [s - 0.95, 4.2],
          [s + 0.95, 4.2],
        ];
        kit.clad(wall, [...foot, ...head], surfaces.brick, PAINT.redArch, 0.03);
        kit.clad(wall, kit.crownOf(s, 4.24, 0.85, 0.2), surfaces.plain, PAINT.steel, 0.07);
        kit.addPanedSash(wall, [s, 1.9, 1.7, 2.35], { ...look, panes: [5, 6] });
      }
    }
    for (const wall of [upper.front, upper.right]) {
      kit.addBar(wall, [-0.1, wall.length + 0.1], [9.1, 9.3], [-0.3, 0.12], PAINT.coping);
      for (const s of [wall.length * 0.28, wall.length * 0.72])
        kit.addPanedSash(wall, [s, 6.3, 1.7, 1.7], { ...look, panes: [4, 4] });
    }
    addScreen(kit, front);
  }

  /** Stand a slatted cedar screen between dark posts before a wall, with planters of herbs along its foot. */
  function addScreen(kit, wall) {
    const { surfaces, COLOR } = kit;
    const [from, panel, count] = [1, 1.27, 6];
    const to = from + panel * count;
    kit.addBar(wall, [from, to], [0.15, 1.6], [0.1, 0.5], PAINT.plinth);
    for (let y = 0.2; y < 1.55; y += 0.17)
      kit.addBar(wall, [from + 0.05, to - 0.05], [y, y + 0.12], [0.5, 0.56], PAINT.cedar);
    for (let i = 0; i <= count; i++) {
      const s = from + panel * i;
      kit.addBar(wall, [s - 0.05, s + 0.05], [0, 1.62], [0.45, 0.61], PAINT.plinth);
    }
    kit.addBar(wall, [from - 0.1, to + 0.1], [1.6, 1.7], [0.05, 0.7], PAINT.plinth);
    for (const s of [2.4, 4.1, 5.8]) {
      kit.addBar(wall, [s - 0.75, s + 0.75], [0, 0.5], [0.9, 1.35], PAINT.cedar, surfaces.timber);
      for (const ds of [-0.5, -0.05, 0.4])
        kit.addTopiary(wall.at(s + ds, 0.42, 1.12), 0.19 + (ds + 0.5) * 0.06, COLOR.box);
    }
  }

  /** Build the brick row further up the lane, with grey dormers, pale window heads and black iron balconies. */
  function addRow(kit, frame) {
    const { surfaces, COLOR } = kit;
    const rect = [-37, -27.6, 34.5, 58];
    kit.addMass(frame, rect, [-0.1, 9.4], surfaces.brick, PAINT.row);
    kit.addSlopedRoof(frame, rect, { eaves: 9.4, crown: 12, inset: 3, color: COLOR.slate });
    const { right } = kit.wallsOf(frame, rect);
    const floors = [0.8, 3.7, 6.5];
    for (const s of [1.6, 3.8, 6, 12, 14.2, 16.4, 22])
      for (const foot of floors) {
        kit.addPanedSash(right, [s, foot, 1, 1.9], { sill: COLOR.offWhite });
        kit.addBar(
          right,
          [s - 0.62, s + 0.62],
          [foot + 1.9, foot + 2.12],
          [0, 0.08],
          COLOR.offWhite,
        );
      }
    for (const s of [8, 10, 18.2, 20]) {
      for (const foot of floors)
        kit.addTallPanes(right, [s - 0.5, foot - 0.2, 1, 2.2], 2, 0x3b3f42);
      for (const foot of floors.slice(1)) {
        const y = foot - 0.2;
        kit.addBar(right, [s - 0.8, s + 0.8], [y - 0.12, y], [0, 0.75], COLOR.black);
        const [u, v] = [rect[1] + 0.72, rect[2] + s];
        const rail = [
          [rect[1], v - 0.78],
          [u, v - 0.78],
          [u, v + 0.78],
          [rect[1], v + 0.78],
        ];
        kit.addRailing(frame, rail, y, COLOR.black);
      }
    }
    kit.addBar(right, [0, right.length], [9.2, 9.45], [0, 0.25], COLOR.offWhite);
    for (const v of [37.3, 41, 44.7, 48.4, 52.1, 55.6]) {
      const dormer = [-30.4, -28, v - 0.75, v + 0.75];
      kit.addMass(frame, dormer, [9.4, 11.2], surfaces.plain, PAINT.lead);
      const face = kit.wallsOf(frame, dormer).right;
      kit.addPanedSash(face, [0.75, 9.75, 1, 1.25], { panes: [2, 4] });
    }
  }

  /** Raise the battlemented tower that shows over the row: flint panels between pale stone corners and bands. */
  function addTower(kit, frame) {
    const { surfaces } = kit;
    const tower = [-33, -27, 61, 67];
    kit.addMass(frame, tower, [-0.1, 16.5], surfaces.render, PAINT.tower);
    for (const wall of Object.values(kit.wallsOf(frame, tower))) {
      for (const [foot, height] of [
        [0.4, 5.2],
        [6.2, 4.6],
        [11.6, 4.2],
      ]) {
        kit.addPatch(wall, [0.8, foot, 4.4, height], surfaces.brick, PAINT.flint, 0.04);
        kit.addBar(
          wall,
          [-0.1, 6.1],
          [foot + height + 0.2, foot + height + 0.42],
          [0, 0.14],
          PAINT.tower,
        );
      }
      kit.addPatch(wall, [1.9, 12.2, 2.2, 2.6], surfaces.render, PAINT.tower, 0.08);
      kit.addPanedSash(wall, [3, 12.5, 1.5, 2], { panes: [4, 4] });
      for (let s = 0; s < 6; s += 0.9)
        kit.addBar(wall, [s, s + 0.5], [16.5, 17.15], [-0.3, 0.12], PAINT.tower, surfaces.render);
    }
  }

  /** Set out bollards along the lane's pub side, the red bins on the quay and the bicycle hoops beside them. */
  function addStreetFurniture(kit, frame) {
    const { surfaces, COLOR } = kit;
    /** Stand a square post or box on the ground, by its middle and half its sides. */
    const stand = ([u, v], [across, deep], height, color) =>
      kit.addMass(
        frame,
        [u - across, u + across, v - deep, v + deep],
        [0, height],
        surfaces.plain,
        color,
      );
    for (const place of [
      [-34.5, 21.6],
      [-31.7, 21.6],
      [-28.9, 21.6],
      [-26.6, 23.8],
      [-26.6, 27],
    ])
      stand(place, [0.09, 0.09], 1, COLOR.black);
    for (const u of [-10.6, -9.4]) {
      stand([u, 14.6], [0.46, 0.38], 1, PAINT.bin);
      const lid = [u - 0.52, u + 0.52, 14.14, 15.04];
      kit.addMass(frame, lid, [1, 1.12], surfaces.plain, 0xd2493a);
    }
    for (const u of [-7, -5.8]) {
      for (const v of [11.5, 12.3]) stand([u, v], [0.03, 0.03], 0.8, COLOR.black);
      kit.addMass(
        frame,
        [u - 0.03, u + 0.03, 11.5, 12.3],
        [0.76, 0.82],
        surfaces.plain,
        COLOR.black,
      );
    }
  }

  /**
   * Build the lane's houses and what stands in it.
   * @param {object} kit From createBuildingKit.
   */
  function build(kit) {
    const frame = kit.createFrame(CORNER, UPSTREAM);
    WeirPool.waterLaneFronts.build(kit, frame);
    addArchedStore(kit, frame);
    addRow(kit, frame);
    addTower(kit, frame);
    addStreetFurniture(kit, frame);
  }

  /**
   * List the white van parked up the lane, facing the river.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function listParts() {
    const [from, to] = [onMap([-25, 31]), onMap([-25, 26])];
    const [x, z] = from;
    return carModels.parts({
      position: [x, WeirPool.world.LEVELS.ground + 0.03, z],
      angle: util.frameBetween(from, to).angle,
      paint: PAINT.van,
      kind: "van",
    });
  }

  /**
   * List the climber that rambles up the White Cross at its corner by the beer garden, thinning out below the top floor.
   * @returns {object[]} Plants, for createPlants of src/planting.js.
   */
  const listPlants = () =>
    [
      [-52.1, 0, 2.6, 1.5],
      [-51.7, 1.7, 2.6, 1.7],
      [-52.2, 3.2, 2.6, 1.9],
      [-51.5, 4.4, 2.6, 2.1],
      [-52, 5.7, 2.4, 1.8],
      [-52.2, 7.1, 2.2, 1.2],
      [-52, 8.4, 1.8, 0.8],
    ].map(([u, up, height, breadth]) => {
      const [x, z] = onMap([u, 14.9]);
      const y = WeirPool.world.LEVELS.ground + up;
      return WeirPool.eelPieGreenery.grow(["shrub", x, z, height, breadth, y, [0.21, 0.42, 0.27]]);
    });

  return { describePaving, build, listParts, listPlants };
})();
