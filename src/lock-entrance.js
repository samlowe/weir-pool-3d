/*
 * The river entrance to the barge lock, matched to photographs taken beside it: the walls either side and the posts between
 * them, the nose of the lock island, the quay on the Ham bank and the walkway for waiting boats below it.
 */

/** Tell whether a plant standing at a point would foul the quay and walkway below the barge lock. */
WeirPool.isClearedForLockEntrance = (() => {
  const { world, util } = WeirPool;
  const { hamQuay, walkway } = world.LOCK_ENTRANCE;
  const CLEARINGS = [
    { line: hamQuay, low: 2.6, tall: 6 },
    { line: walkway.centre, low: 2.2, tall: 7 },
    { line: walkway.link, low: 1.8, tall: 5 },
  ];
  const LOW_SPECIES = ["shrub", "reeds"];
  return (species, x, z) =>
    CLEARINGS.some(
      ({ line, low, tall }) =>
        util.closestOnPolyline(x, z, line).distance < (LOW_SPECIES.includes(species) ? low : tall),
    );
})();

/**
 * List the growth spilling over the island's nose, and the hedge behind the walkway, for the landscape to draw with its own foliage.
 * @returns {Array<{species: string, x: number, y: number, z: number, height: number, staysGreen: boolean}>} Plants with their
 *   heights in metres.
 */
WeirPool.lockEntrancePlants = () => {
  const { world, util } = WeirPool;
  const { islandWall, walkway } = world.LOCK_ENTRANCE;
  const random = util.seededRandom(311);
  const nose = islandWall.slice(2, 6);
  const [middleX, middleZ] = [-398, -262];

  /** Plant a row along a line, set back from it by some metres in the direction found for each spot. */
  const plantRow = (line, { species, spacing, back, heights: [least, most], sunk }, wayBack) =>
    util.walkPolyline(line, spacing, spacing / 2).map((spot) => {
      const [dx, dz] = wayBack(spot);
      const setBack = back + (random() - 0.5) * 0.5;
      return {
        species,
        x: spot.x + dx * setBack,
        z: spot.z + dz * setBack,
        y: world.LEVELS.ground - sunk,
        height: util.lerp(least, most, random()),
        staysGreen: true,
      };
    });
  const ontoIsland = ({ x, z }) => {
    const distance = Math.hypot(middleX - x, middleZ - z);
    return [(middleX - x) / distance, (middleZ - z) / distance];
  };
  const [[startX, startZ], ...others] = walkway.centre;
  const [endX, endZ] = others[others.length - 1];
  const length = Math.hypot(endX - startX, endZ - startZ);
  const ontoHamBank = () => [(startZ - endZ) / length, (endX - startX) / length];
  const rows = [
    { species: "shrub", spacing: 0.65, back: 0.15, heights: [0.6, 1], sunk: 0.35 },
    { species: "shrub", spacing: 0.8, back: 1.1, heights: [0.7, 1.2], sunk: 0.1 },
    { species: "reeds", spacing: 0.5, back: 2, heights: [0.8, 1.4], sunk: 0 },
  ].flatMap((row) => plantRow(nose, row, ontoIsland));
  const hedge = [
    { species: "shrub", spacing: 1.7, back: 2.9, heights: [2, 3], sunk: 0.4 },
    { species: "shrub", spacing: 2.3, back: 3.9, heights: [2.8, 4], sunk: 0.2 },
  ]
    .flatMap((row) => plantRow(walkway.centre, row, ontoHamBank))
    .filter(({ x, z }) => util.closestOnPolyline(x, z, walkway.link).distance > 2.4);
  return [...rows, ...hedge];
};

/**
 * Build the entrance, adding to the lock island's shared surfaces and solids.
 * @param {object} kit Drawing helpers, surfaces and colours from createLockIslands.
 */
WeirPool.addLockEntrance = ({
  surfaces,
  addPanel,
  createFrame,
  frameBetween,
  island,
  addBox,
  addRod,
  addTurned,
  addRailing,
  addLeaves,
  COLOR,
}) => {
  const { world, util } = WeirPool;
  const { LEVELS, LOCK_POSTS, LOCK_ENTRANCE } = world;
  const { islandWall, hamQuay, cornerPost, quayRail, walkway } = LOCK_ENTRANCE;
  const GROUND = LEVELS.ground;
  const random = util.seededRandom(59);
  /** Axes that take map positions as they are, with heights above the ground. */
  const map = createFrame([0, 0], [1, 0]);

  /**
   * The upright planks in the lower half of the lock chambers' artwork: heights up it of the wall's foot, the waterline and
   * the top, and how many metres of wall it is stretched along, which makes the planks broad ones.
   */
  const PLANKS = { rows: [0.002, 0.14, 0.498], footing: 1.2, span: 26, tint: 0xb3aa9c };
  const COPING = { breadth: 0.42, height: 0.22, color: 0xa8a191 };
  const DECK = { top: 0.12, thick: 0.1, fascia: 0.3 };
  const WALKWAY_POST = { width: 0.28, height: 1.15, spacing: 5.8 };

  /* ---------- Walls ---------- */

  /** Create axes along a line whose across axis points out over the river, going by the side that is wet so many metres off it. */
  function frameOverWater(start, end, reach = 0.1) {
    const frame = frameBetween(start, end);
    const [x, , z] = frame.at(frame.length / 2, 0, reach);
    return util.pointInPolygon(x, z, world.tidalWater) ? frame : frameBetween(end, start);
  }

  /** Face a wall with broad planks from the ground down past the waterline. */
  function addPlanking(frame, offset = 0) {
    const heights = [LEVELS.tidal - PLANKS.footing, LEVELS.tidal, GROUND].map((y) => y - GROUND);
    const [left, right] = [offset, offset + frame.length].map((along) => along / PLANKS.span);
    for (const low of [0, 1]) {
      const [bottom, top] = [heights[low], heights[low + 1]];
      const [from, to] = [PLANKS.rows[low], PLANKS.rows[low + 1]];
      addPanel(
        surfaces.chambers,
        [frame.at(0, bottom, 0), frame.at(frame.length, bottom, 0)].concat([
          frame.at(frame.length, top, 0),
          frame.at(0, top, 0),
        ]),
        [
          [left, from],
          [right, from],
          [right, to],
          [left, to],
        ],
        PLANKS.tint,
      );
    }
  }

  /** Wall a line of the river's edge, with stone along the top. */
  function addWall(line) {
    let offset = 0;
    for (let i = 1; i < line.length; i++) {
      const frame = frameOverWater(line[i - 1], line[i]);
      addPlanking(frame, offset);
      offset += frame.length;
      addBox(
        frame,
        [frame.length + 0.14, COPING.height, COPING.breadth],
        [frame.length / 2, 0.03, 0.05 - COPING.breadth / 2],
        COPING.color,
      );
    }
  }

  /** Close the downstream end of the quay, where the bank below it slopes away. */
  function addQuayEnd() {
    const [corner] = hamQuay;
    const [[startX, startZ], [nextX, nextZ]] = walkway.centre;
    const length = Math.hypot(nextX - startX, nextZ - startZ);
    const inland = [(startZ - nextZ) / length, (nextX - startX) / length];
    addPlanking(frameBetween([corner[0] + inland[0] * 2.6, corner[1] + inland[1] * 2.6], corner));
  }

  /* ---------- River posts ---------- */

  /** Stand the square timber posts in the river off the island's nose, dark and weedy below the tide line. */
  function addRiverPosts() {
    const { places, halfWidth } = LOCK_POSTS;
    const [bed, damp, cap] = [-3, 0.7, 0.07];
    const breadth = halfWidth * 2;
    const row = frameBetween(places[1], places[0], 0);
    places.forEach((place, i) => {
      const top = place[2];
      const along = i ? 0 : row.length;
      for (const [low, high, color] of [
        [bed, damp, COLOR.wetGate],
        [damp, top, COLOR.wetTimber],
      ])
        addBox(row, [breadth, high - low, breadth], [along, (low + high) / 2, 0], color);
      addBox(row, [breadth - 0.05, cap, breadth - 0.05], [along, top + cap / 2, 0], COLOR.timber);
    });
  }

  /* ---------- Ham bank ---------- */

  /** Stand the stout post at the corner of the quay, and rail the grass off from there to the towpath. */
  function addQuayRailing() {
    const [x, z] = cornerPost;
    addBox(map, [0.32, 2.3, 0.32], [x, 0.55, z], COLOR.timber, 0.7);
    addRailing(
      map,
      [cornerPost, ...quayRail].map(([px, pz]) => [px, 0, pz]),
      COLOR.steel,
      { heights: [0.55, 1.08], spacing: 1.9, radius: 0.036 },
    );
  }

  /** Lay a boarded deck along a frame between two distances, edged with timber. */
  function addDeck(frame, [from, to], halfWidth) {
    const [length, middle] = [to - from, (from + to) / 2];
    addBox(
      frame,
      [length, DECK.thick, halfWidth * 2],
      [middle, DECK.top - DECK.thick / 2, 0],
      COLOR.deck,
    );
    for (const side of [-1, 1])
      addBox(
        frame,
        [length, DECK.fascia, 0.12],
        [middle, DECK.top - DECK.fascia / 2, side * halfWidth],
        COLOR.greyTimber,
      );
    for (let along = from + 0.6; along < to; along += 0.6)
      addBox(frame, [0.03, 0.01, halfWidth * 2 - 0.14], [along, DECK.top + 0.004, 0], COLOR.mesh);
  }

  /** Build the fixed walkway along the bank, with timber posts on its river side for boats to lie against and a railing behind. */
  function addWalkway() {
    const { centre, halfWidth, link } = walkway;
    const { width, height, spacing } = WALKWAY_POST;
    const heights = [0.55, 1.08].map((rail) => rail + DECK.top);
    centre.slice(1).forEach((end, i) => {
      const frame = frameOverWater(centre[i], end, halfWidth + 0.5);
      const riverside = halfWidth + width / 2;
      const count = Math.max(1, Math.round(frame.length / spacing));
      addDeck(frame, [0, frame.length], halfWidth);
      for (let post = 0; post < count; post++) {
        const along = ((post + 0.5) * frame.length) / count;
        const damp = 0.7 - GROUND;
        for (const [low, high, color] of [
          [-3 - GROUND, damp, COLOR.wetGate],
          [damp, height + random() * 0.12, COLOR.timber],
        ])
          addBox(frame, [width, high - low, width], [along, (low + high) / 2, riverside], color);
      }
      const landside = 0.1 - halfWidth;
      const isFirst = i === 0;
      const isReversed = frame.at(0, 0, 0)[0] !== centre[i][0];
      const gap = 1.9;
      const [from, to] = [
        isFirst && !isReversed ? gap : 0,
        frame.length - (isFirst && isReversed ? gap : 0),
      ];
      addRailing(
        frame,
        [
          [from, 0, landside],
          [to, 0, landside],
        ],
        COLOR.steel,
        { heights, spacing: 2.3 },
      );
      if (isFirst) {
        const near = isReversed ? frame.length : 0;
        const [riverX, , riverZ] = frame.at(near, 0, halfWidth - 0.05);
        addRailing(
          map,
          [
            [cornerPost[0], 0, cornerPost[1]],
            [riverX, 0, riverZ],
          ],
          COLOR.steel,
          { heights, spacing: 3 },
        );
      }
    });
    const ashore = frameBetween(...link);
    addDeck(ashore, [0.3, ashore.length], walkway.linkHalfWidth);
    for (const side of [-1, 1])
      addRailing(
        ashore,
        [
          [1.2, 0, side * (walkway.linkHalfWidth - 0.08)],
          [ashore.length, 0, side * (walkway.linkHalfWidth - 0.08)],
        ],
        COLOR.steel,
        { heights, spacing: 1.8 },
      );
  }

  /* ---------- The island's nose ---------- */

  /** Stand the tall column on the lawn, thicker towards its foot. */
  function addColumn(along, across) {
    const green = 0x46524a;
    addRod(island, [along, 0, across], [along, 1.35, across], 0.17, green, 10, 0.15);
    addRod(island, [along, 1.35, across], [along, 6.3, across], 0.11, green, 10, 0.08);
    addTurned(
      island,
      new THREE.CylinderGeometry(0.2, 0.12, 0.12, 10),
      [along, 6.36, across],
      green,
    );
    addRod(island, [along, 6.4, across], [along, 7.3, across], 0.012, COLOR.steel, 4);
  }

  /** Stand a notice for boats coming up the river, white in front and blue behind. */
  function addNotice(along, across) {
    addBox(island, [0.08, 1.9, 0.08], [along, 0.95, across], COLOR.steel);
    addBox(island, [0.05, 0.95, 0.62], [along - 0.05, 1.75, across], 0x2d5f86);
    addBox(island, [0.02, 0.87, 0.54], [along - 0.085, 1.75, across], COLOR.white);
  }

  /** Stand the lock's traffic light, facing down the river. */
  function addSignal(along, across) {
    addRod(island, [along, 0, across], [along, 2.1, across], 0.06, COLOR.dark, 7);
    addBox(island, [0.3, 0.85, 0.36], [along, 2.45, across], COLOR.dark);
    addBox(island, [0.02, 0.2, 0.2], [along + 0.16, 2.6, across], COLOR.yellow);
    for (const [y, color] of [
      [2.65, COLOR.red],
      [2.27, COLOR.green],
    ])
      addBox(island, [0.02, 0.22, 0.22], [along - 0.16, y, across], color);
  }

  /** Grow a thicket of red-stemmed dogwood beside a low evergreen bush. */
  function addNoseShrubs() {
    const [along, across] = [-10.8, 4.4];
    for (let stem = 0; stem < 44; stem++) {
      const turn = stem * 2.4;
      const reach = 0.75 * Math.sqrt(random());
      const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
      addRod(
        island,
        [along + dx * reach * 0.6, 0, across + dz * reach * 0.6],
        [along + dx * reach * 1.6, 1 + random() * 0.8, across + dz * reach * 1.6],
        0.016,
        stem % 3 ? 0xa8482a : 0xc7772f,
        3,
      );
    }
    for (const [ahead, aside, radius] of [
      [-1.9, -0.2, 0.7],
      [-2.6, 0.5, 0.6],
      [-1.8, 0.8, 0.55],
    ])
      addLeaves(island, [along + ahead, 0.25, across + aside], radius, 0x4f7434);
  }

  addWall(islandWall);
  addWall(hamQuay);
  addQuayEnd();
  addRiverPosts();
  addQuayRailing();
  addWalkway();
  addColumn(-4.4, 6.6);
  addNotice(-16, 7.4);
  addNotice(-16.6, 6.1);
  addSignal(-13.1, 9.3);
  addNoseShrubs();
};
