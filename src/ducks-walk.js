/*
 * The houses at the end of Ducks Walk in Twickenham, across from the White Cross, as seen from Richmond between Corporation Island and the
 * first of the Flowerpots: from upstream, flats with white balconies, a box clad in dark timber, two narrow houses under mansard roofs, two
 * pairs of brick houses with glazed gables, and low bungalows by the inlet. They stand where OpenStreetMap has them; their fronts and
 * planting are after a photograph from the quay, and their other sides are made up.
 */
WeirPool.ducksWalk = (() => {
  const { util } = WeirPool;
  const PAINT = {
    brick: 0x6f4a3b,
    brownBrick: 0x7a5846,
    tile: 0x6f5145,
    darkTile: 0x3b3636,
    boards: 0x5a4d42,
    fence: 0x6a5646,
    white: 0xf0f0ea,
    pane: 0x8fa9a6,
    darkGlass: 0x2a3338,
    paleRoof: 0xc9cac6,
    lead: 0x8f9596,
    paleBlue: 0x9fb2bd,
    bark: 0x453a32,
  };
  /** The mapped buildings that are built by hand here, by their OpenStreetMap ids. */
  const REPLACED_BUILDINGS = new Set(
    [318, 320, 321, 322, 323, 324, 325, 326, 327, 328].map((end) => `478058${end}`),
  );
  /** Each front by its upstream corner, and the way that it runs downstream, as [x, z]. */
  const FRONTS = {
    flats: [
      [673, -3108],
      [-12, -11],
    ],
    timberBox: [
      [656, -3141],
      [-7, -6],
    ],
    paleHouse: [
      [645, -3144],
      [-4, -4],
    ],
    brickHouse: [
      [639, -3148],
      [-4, -3],
    ],
    upperPair: [
      [627, -3162],
      [-10, -8],
    ],
    lowerPair: [
      [609, -3175],
      [-11, -8],
    ],
    inletBungalow: [
      [579, -3197],
      [-0.75, -0.66],
    ],
    lastBungalow: [
      [565, -3200],
      [-12, -9],
    ],
  };
  /** The river's edge before the gardens, going downstream, and the ground that chance is to leave unplanted. */
  const SHORE = [
    [671, -3151],
    [645.8, -3164.1],
    [607.3, -3198.1],
  ];
  const GROUNDS = [
    ...SHORE,
    [585.7, -3174.3],
    [598, -3160],
    [612, -3146],
    [628, -3134],
    [645, -3121],
    [659, -3124],
    [673, -3108],
    [686, -3128],
  ];
  const FENCE = { inland: 4.2, top: 1.15 };

  /** Glaze a run of wall with white-framed panes side by side, standing out from whatever covers the wall by a given distance. */
  function addRibbon(kit, wall, [from, foot, width, height], panes, out = 0) {
    const { plain } = kit.surfaces;
    const [to, top] = [from + width, foot + height];
    kit.addBar(wall, [from, to], [foot, top], [0, out + 0.04], PAINT.darkGlass);
    for (const y of [foot, top - 0.08])
      kit.addBar(wall, [from, to], [y, y + 0.08], [out + 0.04, out + 0.1], PAINT.white, plain);
    for (let i = 0; i <= panes; i++) {
      const s = from + (width * i) / panes;
      kit.addBar(
        wall,
        [s - 0.045, s + 0.045],
        [foot, top],
        [out + 0.04, out + 0.1],
        PAINT.white,
        plain,
      );
    }
  }

  /** Build the brick flats, with three white balconies one over another at their downstream end. */
  function addFlats(kit) {
    const frame = kit.createFrame(...FRONTS.flats);
    const { brick, render } = kit.surfaces;
    const [width, depth, eaves] = [16, 10, 8.4];
    kit.addMass(frame, [0, width, 0, depth], [-0.2, eaves], brick, PAINT.brick);
    kit.addSlopedRoof(frame, [0, width, 0, depth], {
      eaves,
      crown: 10,
      inset: 3.4,
      color: PAINT.darkTile,
    });
    const front = kit.createWall(frame, [0, 0], [width, 0]);
    for (const floor of [0, 2.8, 5.6]) {
      for (const middle of [2, 5, 8]) kit.addPanedSash(front, [middle, floor + 0.8, 1.5, 1.5]);
      kit.addBar(front, [10.4, 15.8], [floor + 0.1, floor + 2.6], [0, 0.05], PAINT.darkGlass);
      for (const edge of [10.3, 15.7])
        kit.addBar(front, [edge, edge + 0.2], [floor, floor + 2.8], [0, 1.6], PAINT.white, render);
      kit.addBar(front, [10.3, 15.9], [floor + 2.6, floor + 2.8], [0, 1.6], PAINT.white, render);
      kit.addBar(front, [10.3, 15.9], [floor, floor + 1.05], [1.5, 1.6], PAINT.white, render);
    }
  }

  /** Build the plain box clad in dark boards, under a flat roof with a thin white edge. */
  function addTimberBox(kit) {
    const frame = kit.createFrame(...FRONTS.timberBox);
    const rect = [0, 9.2, 0, 18];
    kit.addMass(frame, rect, [-0.2, 6.3], kit.surfaces.timber, PAINT.boards);
    kit.addMass(
      frame,
      [-0.4, 9.6, -0.6, 18.3],
      [6.3, 6.52],
      kit.surfaces.plain,
      PAINT.white,
      PAINT.lead,
    );
    const { front, right, left } = kit.wallsOf(frame, rect);
    kit.addBar(front, [0.7, 8.5], [0.1, 2.5], [0, 0.04], PAINT.darkGlass);
    for (const s of [0.7, 3.3, 5.9, 8.5])
      kit.addBar(front, [s - 0.05, s + 0.05], [0.1, 2.5], [0.04, 0.1], PAINT.bark);
    kit.addBar(front, [5.4, 8.2], [3.7, 5.4], [0, 0.04], PAINT.darkGlass);
    for (const wall of [left, right])
      for (const s of [4, 9, 14])
        kit.addBar(wall, [s, s + 1], [3.6, 5.4], [0, 0.04], PAINT.darkGlass);
  }

  /**
   * Roof a narrow house with a mansard: four steep slopes, a shallow top, and a white dormer to the river.
   * @param {object} kit The reach's building kit.
   * @param {{at: Function}} frame The house's frame.
   * @param {number[]} rect Its walls, as [u0, u1, v0, v1].
   * @param {{eaves: number, crown: number, color: number, dormer: number}} roof Its heights, colour and the dormer's width.
   */
  function addMansard(kit, frame, rect, { eaves, crown, color, dormer }) {
    const [u0, u1, v0, v1] = rect;
    const inset = 0.95;
    const top = [u0 + inset, u1 - inset, v0 + inset, v1 - inset];
    kit.addSlopedRoof(frame, rect, { eaves, crown, inset, color });
    kit.addSlopedRoof(frame, top, { eaves: crown - 0.05, crown: crown + 0.7, inset: 1.6, color });
    const middle = (u0 + u1) / 2;
    const box = [middle - dormer / 2, middle + dormer / 2, v0 + 0.1, v0 + 2];
    kit.addMass(
      frame,
      box,
      [eaves + 0.5, eaves + 2.35],
      kit.surfaces.render,
      PAINT.white,
      PAINT.lead,
    );
    const face = kit.wallsOf(frame, box).front;
    addRibbon(kit, face, [0.18, eaves + 0.75, dormer - 0.36, 1.35], Math.round(dormer / 0.65));
  }

  /** Build the pale house, its garden front all glass under two white awnings. */
  function addPaleHouse(kit) {
    const frame = kit.createFrame(...FRONTS.paleHouse);
    const rect = [0, 5.7, 0, 12];
    kit.addMass(frame, rect, [-0.2, 3.5], kit.surfaces.render, PAINT.paleBlue);
    addMansard(kit, frame, rect, { eaves: 3.5, crown: 6.1, color: PAINT.darkTile, dormer: 1.6 });
    const { front } = kit.wallsOf(frame, rect);
    addRibbon(kit, front, [0.4, 0.1, 4.9, 2.3], 6);
    for (const from of [0.3, 3]) {
      const corners = [
        front.at(from, 2.55, 1.6),
        front.at(from + 2.4, 2.55, 1.6),
        front.at(from + 2.4, 3.1, 0.05),
        front.at(from, 3.1, 0.05),
      ];
      const uvs = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
      kit.addPanel(kit.surfaces.plain, corners, uvs, PAINT.white);
      kit.addPanel(kit.surfaces.plain, corners.toReversed(), uvs, PAINT.white);
    }
    kit.addParasol(frame, [7.6, -5], PAINT.white);
  }

  /** Build the narrow brick house next door, between its two chimneys. */
  function addBrickHouse(kit) {
    const frame = kit.createFrame(...FRONTS.brickHouse);
    const rect = [0, 6, 0, 10.5];
    kit.addMass(frame, rect, [-0.2, 3.7], kit.surfaces.brick, PAINT.brick);
    addMansard(kit, frame, rect, { eaves: 3.7, crown: 6.3, color: PAINT.tile, dormer: 2.4 });
    addRibbon(kit, kit.wallsOf(frame, rect).front, [0.6, 0.5, 4.8, 2.2], 7);
    for (const u of [-0.1, 5.3])
      kit.addChimney(frame, [u, u + 0.8, 3.6, 4.8], [-0.2, 8.1], {
        pots: 2,
        color: PAINT.brownBrick,
        potColor: kit.COLOR.tile,
      });
  }

  /**
   * Fill a gable end with glass in a white timber frame, from its foot to the bargeboards.
   * @param {object} kit The reach's building kit.
   * @param {object} wall The gable's wall.
   * @param {{foot: number, eaves: number, ridge: number}} heights Where the glass starts, and the heights of the gable.
   */
  function addGlazedGable(kit, wall, { foot, eaves, ridge }) {
    const { plain } = kit.surfaces;
    const [edge, half] = [0.45, wall.length / 2];
    const topAt = (s) => eaves - 0.35 + (ridge - eaves) * (1 - Math.abs(s - half) / half);
    const [from, to] = [edge, wall.length - edge];
    kit.clad(
      wall,
      [
        [from, foot],
        [to, foot],
        [to, topAt(to)],
        [half, topAt(half)],
        [from, topAt(from)],
      ],
      plain,
      PAINT.pane,
      0.03,
    );
    const lights = 6;
    for (let i = 0; i <= lights; i++) {
      const s = util.lerp(from, to, i / lights);
      kit.addBar(wall, [s - 0.07, s + 0.07], [foot, topAt(s)], [0.03, 0.12], PAINT.white);
    }
    for (const y of [foot, 2.7, 4, 5.4, 6.5]) {
      const reach = Math.min(to - half, half * (1 - (y + 0.4 - eaves) / (ridge - eaves)));
      if (reach < 0.3) continue;
      kit.addBar(wall, [half - reach, half + reach], [y, y + 0.16], [0.03, 0.13], PAINT.white);
    }
  }

  /** Finish a gable end with a white panel under the roof, lit by a row of panes, over two floors of windows in the brick. */
  function addPanelledGable(kit, wall, { eaves, ridge }) {
    const [foot, half, panelOut] = [4.3, wall.length / 2, 0.04];
    const slope = (ridge - eaves) / half;
    const shoulder = eaves - 0.35;
    kit.clad(
      wall,
      [
        [0.1, foot],
        [wall.length - 0.1, foot],
        [wall.length - 0.1, shoulder],
        [half, shoulder + slope * half],
        [0.1, shoulder],
      ],
      kit.surfaces.render,
      PAINT.white,
      panelOut,
    );
    kit.addBar(wall, [0, wall.length], [foot - 0.12, foot + 0.06], [0, 0.14], PAINT.bark);
    addRibbon(kit, wall, [half - 1.3, 5, 2.6, 1.3], 4, panelOut);
    addRibbon(kit, wall, [0.8, 2.75, wall.length - 1.6, 1.2], 6);
    addRibbon(kit, wall, [0.8, 0.1, wall.length - 1.6, 2.1], 5);
  }

  /** Raise one steep gabled house of a pair, its end to the river finished by a function that takes the kit, the wall and its heights. */
  function addGabledHouse(kit, frame, [from, width], finishGable) {
    const range = { from, width, front: 0, depth: 17, eaves: 5, ridge: 8.6 };
    kit.addGabledRange(frame, {
      ...range,
      base: -0.2,
      surface: kit.surfaces.brick,
      color: PAINT.brownBrick,
      roof: PAINT.tile,
      trim: PAINT.bark,
    });
    const wall = kit.createWall(frame, [from, 0], [from + width, 0]);
    finishGable(kit, wall, { ...range, foot: 0.2 });
  }

  /** Raise the brick wing beside a gable, with a long band of windows on each floor, flat-roofed or under tiles. */
  function addWing(kit, frame, [from, to], isFlat) {
    const rect = [from, to, 0.9, 16];
    const eaves = isFlat ? 7.2 : 5.3;
    kit.addMass(frame, rect, [-0.2, eaves], kit.surfaces.brick, PAINT.brownBrick, PAINT.lead);
    const { front } = kit.wallsOf(frame, rect);
    const across = to - from - 1.4;
    kit.addBar(front, [0.7, 0.7 + across], [0.2, 2.3], [0, 0.04], PAINT.darkGlass);
    addRibbon(kit, front, [0.7, 3.3, across, 1.25], 7);
    if (isFlat) {
      addRibbon(kit, front, [0.4, 5.6, across + 0.6, 1.15], 8);
      kit.addBar(front, [-0.1, to - from + 0.15], [7, 7.25], [0, 0.3], PAINT.bark);
      return;
    }
    kit.addSlopedRoof(frame, rect, { eaves, crown: 7.7, inset: 2.7, color: PAINT.tile });
    const box = [from + 1.6, to - 0.4, 1.4, 4.2];
    kit.addMass(frame, box, [5.4, 7], kit.surfaces.timber, PAINT.white, PAINT.lead);
    const face = kit.wallsOf(frame, box).front;
    addRibbon(kit, face, [0.1, 5.7, face.length - 0.2, 1.1], 6);
  }

  /** Build both pairs, whose gables stand next to each other. */
  function addPairs(kit) {
    const upper = kit.createFrame(...FRONTS.upperPair);
    addWing(kit, upper, [0, 6.2], false);
    addGabledHouse(kit, upper, [6.2, 6.6], addGlazedGable);
    const lower = kit.createFrame(...FRONTS.lowerPair);
    addGabledHouse(kit, lower, [0, 6.6], addPanelledGable);
    addWing(kit, lower, [6.6, 13.4], true);
  }

  /** Build the low bungalows with pale roofs about the inlet. */
  function addBungalows(kit) {
    for (const [name, rect] of [
      ["inletBungalow", [-5, 0, 0.5, 15]],
      ["inletBungalow", [0, 7, 6, 13]],
      ["lastBungalow", [0, 15, 0, 10.5]],
    ]) {
      const frame = kit.createFrame(...FRONTS[name]);
      kit.addMass(frame, rect, [-0.2, 2.7], kit.surfaces.render, PAINT.white);
      const roof = { eaves: 2.7, crown: 4.1, inset: 2.4, color: PAINT.paleRoof };
      kit.addSlopedRoof(frame, rect, roof);
      const { front } = kit.wallsOf(frame, rect);
      for (let s = 1.4; s < front.length - 1; s += 2.6) kit.addPanedSash(front, [s, 0.8, 1.6, 1.3]);
    }
  }

  /** Stand the dark timber wall that holds up the gardens, set back behind a ledge of grass. */
  function addGardenWall(kit) {
    SHORE.slice(1).forEach((end, i) => {
      const start = SHORE[i];
      const span = [end[0] - start[0], end[1] - start[1]];
      const frame = kit.createFrame(start, span);
      const length = Math.hypot(...span);
      const { inland, top } = FENCE;
      const rect = [-1.4, length + 1.4, inland, inland + 0.25];
      kit.addMass(frame, rect, [-0.3, top], kit.surfaces.timber, PAINT.fence);
      const front = kit.createWall(frame, [-1.4, inland], [length + 1.4, inland]);
      kit.addBar(front, [0, front.length], [top, top + 0.08], [-0.3, 0.06], PAINT.bark);
      for (let s = 0.2; s < front.length; s += 2.4)
        kit.addBar(front, [s, s + 0.16], [-0.3, top], [0, 0.12], PAINT.bark);
    });
  }

  /**
   * Build the houses and their garden wall.
   * @param {object} kit The reach's building kit.
   */
  function build(kit) {
    addFlats(kit);
    addTimberBox(kit);
    addPaleHouse(kit);
    addBrickHouse(kit);
    addPairs(kit);
    addBungalows(kit);
    addGardenWall(kit);
  }

  /** Tell whether a plant that chance has placed would hide the houses. */
  const isInTheWay = ({ x, z }) => util.pointInPolygon(x, z, GROUNDS);

  /**
   * List the trees between and behind the houses, and the shrubs along the garden wall.
   * @returns {object[]} Plants, as src/eel-pie-greenery.js grows them.
   */
  function listPlants() {
    const random = util.seededRandom(1911);
    const y = WeirPool.world.LEVELS.ground - 0.1;
    const trees = [
      ["ash", 667, -3139, 9.5, 8],
      ["ash", 644, -3155, 6, 4],
      ["oak", 628, -3151, 8, 6],
      ["oak", 621, -3144, 9.5, 8],
      ["shrub", 632, -3157, 3.2, 4],
      ["ash", 629, -3172, 4.5, 3],
      ["ash", 605, -3187, 4.5, 3],
      ["poplar", 597, -3187, 6.5, 2.4],
      ["oak", 603, -3154, 11, 9],
      ["oak", 594, -3161, 12, 9],
      ["shrub", 600, -3191, 3.6, 5],
      ["shrub", 596, -3184, 3.4, 5],
      ["shrub", 590, -3177, 3.8, 6],
    ];
    const shrubs = SHORE.slice(1).flatMap((end, i) => {
      const run = util.frameBetween(SHORE[i], end);
      return Array.from({ length: Math.floor(run.length / 2.3) }, (_, k) => {
        const [x, , z] = run.at(-FENCE.inland - 1 - random() * 1.6, 0, 1 + k * 2.3);
        return ["shrub", x, z, 1.5 + random() * 1.1, 1.9 + random()];
      });
    });
    return [...trees, ...shrubs].map((plant) => WeirPool.eelPieGreenery.grow([...plant, y]));
  }

  return { replacedBuildings: REPLACED_BUILDINGS, build, isInTheWay, listPlants };
})();
