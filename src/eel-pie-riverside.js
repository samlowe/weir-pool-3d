/*
 * The Twickenham bank from the White Swan down to the end of the Eel Pie reach: riverside gardens above a stained wall, with their
 * houses, a deck of sailing dinghies and the trees over them. The wall's line and the landing stages are from OpenStreetMap, which has
 * none of the houses. Those are after a photograph taken from mid-river, whose view was matched to the wall's corners, the stages and
 * the buildings that are mapped upstream: directions are good to a metre or two, but how far back each house stands is judged from
 * its size. Whatever faces away from the river is made up and kept plain.
 */

/**
 * Build the houses, the deck for dinghies and the copings, hedge and rails along the bank.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieRiverside = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addPanel } = kit;
  const { addDeck, addMass, addBar, addBrace, addOpening, addPatch, addTallPanes } = kit;
  const { addGabledRange, addSlopedRoof, addChimney, addHedge, addRailing } = kit;
  const [BLACK, WHITE, DARK_GLASS] = [0x201f1e, 0xf2f3f0, 0x262d33];
  const [PALE_SLATE, RUSTY_TILE, BROWN_TILE, RED_TILE] = [0xa7b4bb, 0x8a5c4c, 0x7d5a4c, 0xb4604a];
  const [POT_RED, OLD_TIMBER, COPING] = [0xb5573a, 0x6a5e4d, 0x8d8776];

  /** Turn a frame by a quarter so that a gabled range in it has its ridge across, by the [u0, u1, v0] of the range in the first frame. */
  function acrossOf(frame, [u0, u1, v0]) {
    const [[ax, , az], [bx, , bz]] = [frame.at(u1, 0, v0), frame.at(u1, 0, v0 + 1)];
    return { frame: createFrame([ax, az], [bx - ax, bz - az]), depth: u1 - u0 };
  }

  /** Raise a gabled range whose ridge runs across a frame, over [u0, u1, v0, v1]. */
  function addCrossRange(frame, [u0, u1, v0, v1], shape) {
    const { frame: turned, depth } = acrossOf(frame, [u0, u1, v0]);
    addGabledRange(turned, { from: 0, width: v1 - v0, front: 0, depth, ...shape });
  }

  /** Fix black timbers to a white gable: upright ones, and a rail at its foot. */
  function timberGable(wall, { eaves, ridge, every = 0.62 }) {
    const half = wall.length / 2;
    addBar(wall, [0, wall.length], [eaves - 0.1, eaves + 0.1], [0, 0.07], BLACK);
    for (let s = every; s < wall.length - 0.3; s += every) {
      const top = ridge - (Math.abs(s - half) / half) * (ridge - eaves) - 0.12;
      if (top > eaves + 0.25) addBrace(wall, [s, eaves], [s, top], BLACK, 0.17);
    }
  }

  /** Build the black-and-white house: a timbered gable to the river over dark glazing, and another to the island at its side. */
  function addTimberedHouse() {
    const frame = createFrame([-41.6, -1853.6], [0.956, 0.293]);
    const [width, eaves, ridge] = [4.8, 4.8, 7.4];
    const looks = { roof: RUSTY_TILE, trim: BLACK, color: WHITE };
    addGabledRange(frame, { from: 0, width, front: 0, depth: 9.5, eaves, ridge, ...looks });
    const cross = [-0.5, 6.6, 4.4, 9.6];
    addCrossRange(frame, cross, { eaves: 4.6, ridge: 7.3, ...looks });
    const front = createWall(frame, [0, 0], [width, 0]);
    timberGable(front, { eaves, ridge });
    const side = createWall(frame, [cross[0], cross[3]], [cross[0], cross[2]]);
    timberGable(side, { eaves: 4.6, ridge: 7.3 });
    for (const s of [0.7, 3.1]) addOpening(side, "casement", [s, 2.9, 1.4, 1.3]);
    addTallPanes(front, [0.55, 2.85, 3.7, 1.85], 4, BLACK);
    addMass(frame, [0, width, -0.7, 0], [2.2, 2.75], surfaces.plain, WHITE);
    addPatch(front, [0.7, 0.05, 3.4, 2.1], surfaces.plain, DARK_GLASS, 0.04);
    for (const s of [0.05, 2.35, 4.6]) addBar(front, [s, s + 0.16], [0, 2.2], [0.5, 0.66], WHITE);
    const east = createWall(frame, [width, 4.4], [6.6, 4.4]);
    addOpening(east, "sash", [0.5, 2.9, 0.8, 1.4]);
    const stack = { color: WHITE, potColor: POT_RED, surface: surfaces.render };
    addChimney(frame, [4.6, 6.1, 6.3, 7.1], [5, 9.1], { ...stack, pots: 2 });
    addChimney(frame, [-0.35, 0.25, 6.7, 7.3], [5, 8.7], { ...stack, pots: 1 });
  }

  /** Slope a lean-to roof up from its front edge to the wall behind, by its [u0, u1, v0, v1] and the heights of its two edges. */
  function addLeanTo(frame, [u0, u1, v0, v1], [low, high], color) {
    const run = Math.hypot(v1 - v0, high - low);
    const slope = [
      frame.at(u0, low, v0),
      frame.at(u1, low, v0),
      frame.at(u1, high, v1),
      frame.at(u0, high, v1),
    ];
    const uvs = [
      [0, 0],
      [u1 - u0, 0],
      [u1 - u0, run],
      [0, run],
    ];
    addPanel(surfaces.roof, slope, uvs, color);
    const edge = createWall(frame, [u0, v0], [u1, v0]);
    addBar(edge, [0, u1 - u0], [low - 0.14, low], [-0.1, 0.03], WHITE);
  }

  /** Build the white house on the lawn: a wide gable under pale slates with a bay in its middle, and a low wing with glazed doors. */
  function addLawnHouse() {
    const frame = createFrame([-31.97, -1854.9], [0.956, 0.293]);
    const [width, eaves, ridge] = [7.4, 4.9, 7.6];
    const looks = { roof: PALE_SLATE, trim: PALE_SLATE, color: WHITE };
    addGabledRange(frame, { from: 0, width, front: 0, depth: 10, eaves, ridge, ...looks });
    const front = createWall(frame, [0, 0], [width, 0]);
    const triangle = (from, foot, top) => [
      [from, foot],
      [width - from, foot],
      [width / 2, top],
    ];
    clad(front, triangle(0, eaves, ridge), surfaces.roof, PALE_SLATE, 0.08);
    clad(front, triangle(1.9, eaves + 0.85, ridge - 0.65), surfaces.plain, WHITE, 0.14);
    addLeanTo(frame, [-0.3, width + 0.3, -0.5, 0], [eaves - 0.12, eaves + 0.35], PALE_SLATE);
    addTallPanes(front, [0.45, 3, 1.25, 1.35], 2);
    addMass(frame, [2.75, 5.15, -0.35, 0], [2.85, 4.75], surfaces.plain, WHITE);
    addTallPanes(createWall(frame, [2.75, -0.35], [5.15, -0.35]), [0.12, 3.1, 2.15, 1.4], 3);
    addTallPanes(front, [0.45, 0.75, 1.25, 1.55], 2);
    const bay = [1.95, 6.1, -1.1, 0];
    addMass(frame, bay, [0, 2.45], surfaces.render, WHITE);
    addLeanTo(frame, [1.75, 6.3, -1.3, 0], [2.42, 3.05], PALE_SLATE);
    const bayFront = createWall(frame, [bay[0], bay[2]], [bay[1], bay[2]]);
    addTallPanes(bayFront, [0.3, 0.1, 0.75, 2.1], 1);
    addTallPanes(bayFront, [1.25, 0.1, 1.75, 2.1], 3);
    addTallPanes(bayFront, [3.2, 0.1, 0.7, 2.1], 1);
    const right = createWall(frame, [width, 0], [width, 3.2]);
    addOpening(right, "sash", [1.1, 3, 0.9, 1.4]);
    addLawnWing(frame, width);
    const stack = { color: WHITE, potColor: POT_RED, surface: surfaces.render, pots: 1 };
    addChimney(frame, [1.2, 1.8, 4.6, 5.2], [5, 8.9], stack);
    addChimney(frame, [width - 0.2, width + 0.45, 3.2, 3.9], [2, 8.7], stack);
    addChimney(frame, [0.1, 0.8, 7, 7.7], [5, 8.4], { ...stack, color: 0x8a6650 });
  }

  /** Build the white house's low wing: three pairs of glazed doors under a lean-to roof, with a floor above set back at one end. */
  function addLawnWing(frame, from) {
    const [to, near, far] = [from + 9.4, 3.2, 8.4];
    addMass(frame, [from, to, near, far], [0, 2.6], surfaces.render, WHITE);
    addLeanTo(frame, [from, to + 0.2, near - 0.3, 5.4], [2.55, 3.75], PALE_SLATE);
    addMass(frame, [from, to, 5.4, far], [2.6, 3.75], surfaces.render, WHITE, PALE_SLATE);
    addMass(frame, [from, from + 3.6, 5.6, far], [3.7, 5.2], surfaces.render, WHITE);
    addSlopedRoof(frame, [from, from + 3.6, 5.6, far], {
      eaves: 5.2,
      crown: 6.3,
      inset: 1.35,
      color: PALE_SLATE,
    });
    addTallPanes(createWall(frame, [from, 5.6], [from + 3.6, 5.6]), [0.9, 3.95, 1.6, 0.95], 3);
    const front = createWall(frame, [from, near], [to, near]);
    for (const s of [0.6, 3.1, 6.3]) addTallPanes(front, [s, 0.08, 1.7, 2], 2);
    addPatch(front, [8.45, 0.05, 0.75, 2], surfaces.plain, DARK_GLASS, 0.03);
  }

  /** Glaze a point under a gable between raking bars, by its two feet, its apex and where its upright bars stand. */
  function addGableGlass(wall, [from, to], [foot, apexAt, top], uprights) {
    const points = [
      [from, foot],
      [to, foot],
      [apexAt, top],
    ];
    clad(wall, points, surfaces.plain, 0x4d6464, 0.05);
    for (const s of uprights) {
      const share = s < apexAt ? (s - from) / (apexAt - from) : (to - s) / (to - apexAt);
      addBrace(wall, [s, foot], [s, foot + (top - foot) * share], 0x2f4640, 0.09);
    }
  }

  /** Build the modern house, whose steep gable to the river is all glass, under red tiles. */
  function addGlassHouse() {
    const frame = createFrame([7.1, -1847.4], [0.993, -0.12]);
    const [width, eaves, ridge] = [5, 4.9, 8.5];
    const [CREAM, GREY] = [0xe6dfc6, 0xb9bdba];
    const looks = { surface: surfaces.render, color: CREAM, roof: RED_TILE, trim: WHITE };
    addGabledRange(frame, { from: 0, width, front: 0, depth: 13, eaves, ridge, ...looks });
    const front = createWall(frame, [0, 0], [width, 0]);
    addPatch(front, [4.15, 0, 0.85, eaves], surfaces.render, GREY, 0.02);
    addTallPanes(front, [0.65, 0.1, 3.5, 4.6], 4, 0x2f4640);
    addBar(front, [0.6, 4.2], [2.35, 2.6], [0.02, 0.1], 0x3a4d49);
    addBar(front, [0.35, 4.65], [4.7, 4.95], [0.02, 0.12], 0x3a4d49);
    addGableGlass(front, [0.5, 4.5], [4.95, 2.5, 7.85], [1.3, 2.1, 2.9, 3.7]);
    const [side, far] = [
      createWall(frame, [0, 13], [0, 0]),
      createWall(frame, [width, 0], [width, 13]),
    ];
    for (const wall of [side, far])
      for (const s of [2, 5.5, 9]) addOpening(wall, "casement", [s, 2.9, 1.7, 1.2]);
    addOpening(side, "doors", [8.8, 0.05, 2, 2.2]);
    addChimney(frame, [2.4, 3, 1.4, 2], [8, 9], { pots: 1, color: 0xa8503c, potColor: POT_RED });
  }

  /** Build the low house among the trees: dark hipped slates and tawny pots over a pale upper floor that shows above the shrubs. */
  function addSlateHouse() {
    const frame = createFrame([14.2, -1859.6], [1, -0.03]);
    const rect = [0, 11, 0, 8];
    const eaves = 4.7;
    addMass(frame, rect, [0, eaves], surfaces.render, 0xcfcabb);
    addSlopedRoof(frame, rect, { eaves, crown: 6.9, inset: 3.2, color: 0x5b5d66 });
    const { front } = wallsOf(frame, rect);
    for (const s of [0.9, 3.4, 5.9, 8.4]) addOpening(front, "casement", [s, 3, 1.5, 1.2]);
    for (const [u, v] of [
      [2.2, 3.6],
      [6.9, 4],
    ])
      addChimney(frame, [u, u + 0.7, v, v + 0.7], [5.5, 7.2], {
        pots: 1,
        color: 0xa07050,
        potColor: 0xc9774a,
      });
  }

  /** Build one of the white villas across the road: two timber-framed bays under small gables, before a brown roof with a dormer. */
  function addVilla(frame) {
    const [width, depth, eaves, ridge] = [9, 7, 5.6, 9];
    const looks = { roof: BROWN_TILE, trim: WHITE, color: WHITE };
    addCrossRange(frame, [0, width, 0, depth], { eaves, ridge, ...looks });
    for (const from of [0.5, 5.4]) {
      addGabledRange(frame, {
        from,
        width: 3.1,
        front: -1,
        depth: 2,
        eaves: 5.3,
        ridge: 7,
        ...looks,
      });
      const bay = createWall(frame, [from, -1], [from + 3.1, -1]);
      for (const foot of [0.7, 3.4]) addTallPanes(bay, [0.35, foot, 2.4, 1.5], 4);
      addBrace(bay, [1.55, 5.3], [1.55, 6.8], 0x75808a, 0.12);
    }
    addPatch(createWall(frame, [0, 0], [width, 0]), [3.95, 0, 1.1, 2.2], surfaces.plain, 0x3c4a55);
    addMass(frame, [3.5, 5.7, 0.9, 3], [6.3, 7.7], surfaces.plain, WHITE, BROWN_TILE);
    addTallPanes(createWall(frame, [3.5, 0.9], [5.7, 0.9]), [0.2, 6.75, 1.8, 0.75], 4);
    addChimney(frame, [width - 0.5, width + 0.1, 2.6, 3.9], [6, 10], {
      pots: 3,
      color: 0x8a5a48,
      potColor: POT_RED,
    });
  }

  /** Build the taller end of the white house next door to the White Swan: a third floor, a three-sided bay and tall white chimneys. */
  function addSwanTower() {
    const frame = createFrame([-79.2, -1897.6], [0.947, -0.321]);
    const [rect, eaves] = [[0, 9, 0, 7.4], 10.4];
    addMass(frame, rect, [0, eaves], surfaces.render, WHITE);
    addSlopedRoof(frame, rect, { eaves, crown: 12.7, inset: 3.3, color: 0x8f7a74 });
    const { front } = wallsOf(frame, rect);
    addBar(front, [0, 9], [eaves - 0.2, eaves], [0, 0.18], WHITE);
    const bay = [
      [2.7, 0],
      [3.8, -1.2],
      [6.2, -1.2],
      [7.3, 0],
    ];
    for (const [i, corner] of bay.slice(1).entries()) {
      const face = createWall(frame, bay[i], corner);
      cladStrip(face, [0, eaves - 0.2], surfaces.render, WHITE);
      for (const foot of [1, 4.2, 7.6])
        addOpening(face, "sash", [face.length / 2 - 0.5, foot, 1, 1.7]);
    }
    addDeck(frame, [...bay].reverse(), eaves - 0.2, 0x8f7a74);
    for (const foot of [1, 4.2, 7.6]) addOpening(front, "sash", [1, foot, 0.9, 1.7]);
    const stack = { color: WHITE, potColor: POT_RED, surface: surfaces.render, pots: 1 };
    addChimney(frame, [7.4, 8.1, 1.4, 2.1], [eaves, 14.4], stack);
    addChimney(frame, [8.4, 9, 4, 4.7], [8, 12.9], stack);
  }

  /** The map itself as a frame, whose [u, v] are [x, -z]. */
  const onMap = createFrame([0, 0], [1, 0]);
  const wallBetween = ([ax, az], [bx, bz]) => createWall(onMap, [ax, -az], [bx, -bz]);

  /** Cap the river wall with weathered stone, and stand the pale screen along its upstream end. */
  function addCopings() {
    for (const line of WeirPool.eelPieRiverside.WALLS)
      for (const [i, end] of line.slice(1).entries()) {
        const wall = wallBetween(line[i], end);
        addBar(wall, [-0.05, wall.length + 0.05], [-0.2, 0.05], [-0.38, 0.05], COPING);
      }
    const screen = wallBetween([-41.6, -1844.3], [-31.6, -1841.24]);
    addBar(screen, [0, screen.length], [0.05, 1.15], [-0.22, -0.1], 0xa3ad9b);
    for (let s = 0; s <= screen.length; s += 2)
      addBar(screen, [s - 0.05, s + 0.05], [0.05, 1.2], [-0.26, -0.06], 0x8b9484);
    addRailing(
      onMap,
      [
        [-41.7, 1844.8],
        [-42.6, 1852.6],
      ],
      0,
      COLOR.offWhite,
    );
  }

  /** Build the timber deck that the dinghies stand on, with its posts, a ladder down to the stage, and a dark frame with a blank board. */
  function addDinghyDeck() {
    const { frame: place, width, depth, out } = WeirPool.eelPieRiverside.DECK;
    const frame = createFrame(place.origin, place.right);
    addMass(frame, [0, width, -out, depth], [-0.22, 0.07], surfaces.timber, OLD_TIMBER, 0x7c705e);
    const edge = createWall(frame, [0, -out], [width, -out]);
    for (let s = 0.1; s < width; s += 1.72)
      addBar(edge, [s, s + 0.2], [-3, -0.22], [-0.25, -0.05], 0x4c4438, surfaces.timber);
    for (const s of [1.3, 1.72]) addBar(edge, [s, s + 0.06], [-2.3, 0.7], [0.03, 0.1], 0xb5764a);
    for (let y = -2.1; y < 0; y += 0.32)
      addBar(edge, [1.3, 1.78], [y, y + 0.05], [0.03, 0.09], 0xb5764a);
    const board = createWall(frame, [width - 2.7, 0.1], [width + 0.2, 0.1]);
    for (const s of [0, 1.45, 2.78]) addBar(board, [s, s + 0.12], [0, 2.25], [-0.12, 0], BLACK);
    addBar(board, [-0.1, 3], [2.15, 2.3], [-0.5, 0.05], BLACK);
    addPatch(board, [0, 0, 2.9, 2.15], surfaces.timber, 0x4b443d, -0.1);
    addBar(board, [0.95, 2.45], [0.35, 1.45], [0, 0.06], 0xf4f4f1);
  }

  /** Clip the hedge that stands behind the landing stage upstream. */
  function addClippedHedge() {
    const hedge = createFrame([-66.4, -1853.4], [0.937, 0.349]);
    addHedge(hedge, [0, 10.6], [0, 1.7], 2.5, 0x4f7034);
  }

  addSwanTower();
  addClippedHedge();
  addTimberedHouse();
  addLawnHouse();
  addGlassHouse();
  addSlateHouse();
  for (const x of [-45.4, -35.6, -25.8, -16]) addVilla(createFrame([x, -1884.4], [1, 0.03]));
  addCopings();
  addDinghyDeck();
};

/** What else there is along that bank: the river wall, boats, dinghies, trees and shrubs. */
WeirPool.eelPieRiverside = (() => {
  const { world, util, planting, marinersEntrance, eelPieGreenery } = WeirPool;
  const { houseboats, sailingDinghies, eelPieRiversideMoorings } = WeirPool;
  const { boxAt, rodBetween, distanceToPolyline } = util;
  const { ground: GROUND, tidal: RIVER } = world.LEVELS;
  const { grow } = eelPieGreenery;

  /** The river's edge that is walled, running downstream round the little docks in it, with the water on the right. */
  const WALLS = [
    [
      [-64.4, -1850.3],
      [-62.7, -1849.3],
      [-60.5, -1849.1],
      [-50.1, -1845],
      [-51.1, -1852.9],
      [-52.6, -1865.8],
    ],
    [
      [-44.1, -1866.4],
      [-42.5, -1851.8],
      [-41.6, -1844.3],
      [-19.7, -1837.6],
      [-17.1, -1836.8],
      [-17.2, -1842],
      [-15.3, -1841.9],
      [-14.8, -1836.7],
      [-7.5, -1833.7],
      [-7.8, -1839.9],
      [-5.5, -1839.6],
      [-4.7, -1833.8],
      [5.1, -1832.3],
      [6.4, -1832.1],
      [19.8, -1830.8],
      [30.1, -1829.9],
    ],
  ];
  /** Tell whether the wall at a point on the river's edge is built here. */
  const isBankBuiltAt = (x, z) => WALLS.some((line) => distanceToPolyline(x, z, line) < 0.05);

  /** Build the wall, dark with damp. */
  const buildWalls = () =>
    marinersEntrance.buildWalls(
      WALLS.flatMap((line) => line.slice(1).map((end, i) => [line[i], end, GROUND])),
      0xa89f8c,
    );

  /** Ground that nothing grows on by itself: the gardens as far as the road, and the villas across it. */
  const BUILT_OVER = [
    [
      [-66.4, -1851],
      [-50, -1844],
      [-41, -1843.4],
      [-15, -1835],
      [40, -1828],
      [40, -1869],
      [20, -1870],
      [-66.4, -1874],
    ],
    [
      [-47, -1880],
      [-5, -1878],
      [-5, -1893],
      [-49, -1893],
    ],
  ];

  /** The dinghies' deck: its frame along the wall, its width, metres back from there, and how far it stands out over the water. */
  const DECK = {
    frame: { origin: [-5.6, -1833.93], right: [0.9885, 0.1512] },
    width: 5.9,
    depth: 5.2,
    out: 0.35,
  };
  /** Turn metres along the deck and back from its edge into a place on the map. */
  function onDeck(u, v) {
    const { origin, right } = DECK.frame;
    return [origin[0] + right[0] * u + right[1] * v, origin[1] + right[1] * u - right[0] * v];
  }

  /** Lay up the dinghies on the deck, side by side and all leaning the same way, with their masts up and blue covers on. */
  function dinghyParts() {
    const boats = [
      [-0.2, 3.9, 3.7, 0xe8e6de, 0x3a86c8],
      [0.3, 1.9, 3.8, 0xdfe3e4, 0x2b7fc4],
      [0.9, 4, 3.7, 0xe9e8e2, 0x2f8fd0],
      [1.4, 1.9, 4, 0xcfd6da, undefined],
      [2, 4, 3.6, 0xe8e6de, 0x2f9ab8],
      [2.5, 1.9, 3.8, 0xf0ede4, 0x2f6fb8],
      [3.1, 4.1, 4, 0xdadcd8, 0x2560a8],
      [3.7, 2, 4.1, 0xeceae4, 0x2a62b4],
    ];
    return boats.flatMap(([u, v, length, color, cover], i) => {
      const [x, z] = onDeck(u, v);
      return sailingDinghies.partsOf({ length, color, cover }).map((part) => ({
        geometry: part.geometry
          .rotateZ(0.23 + (i % 3) * 0.02)
          .rotateY(2.72 + (i % 2) * 0.1)
          .translate(x, GROUND + 0.38, z),
        color: part.color,
      }));
    });
  }

  /** Build flat four-sided faces from their corners, to be seen from both sides. */
  function facesOf(quads) {
    const geometry = new THREE.BufferGeometry();
    const corners = quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d, a, c, b, a, d, c]).flat();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  /**
   * Loft a boat's topsides and deck, with its bow along +Z.
   * @param {{share: number, half: number, side: number}[]} stations From stern to bow: the share of the length, half the beam there and
   *   the height of the side.
   * @param {object} looks The boat's length, how far the stem rakes, and the colours of its hull, of the line at its waterline and of its deck.
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  function hullParts(stations, { length, rake, hull, line, deck }) {
    const bands = [
      [-0.35, 0.62, line],
      [0.12, 0.8, hull],
      [1, 1, hull],
    ];
    const ringAt = ({ share, half, side }, [level, wide]) => {
      const y = level < 0.5 ? level : side;
      return [half * wide, y, (share - 0.5) * length - rake * share ** 6 * (1 - y / side)];
    };
    const parts = bands.slice(1).map((upper, k) => {
      const quads = stations.slice(1).flatMap((to, i) => {
        const [a, b] = [stations[i], to].map((station) => ringAt(station, bands[k]));
        const [c, d] = [to, stations[i]].map((station) => ringAt(station, upper));
        return [-1, 1].map((way) => [a, b, c, d].map(([x, y, z]) => [x * way, y, z]));
      });
      const [low, high] = [bands[k], upper].map((band) => ringAt(stations[0], band));
      quads.push([low, [-low[0], low[1], low[2]], [-high[0], high[1], high[2]], high]);
      return { geometry: facesOf(quads), color: k ? hull : line };
    });
    const planks = stations.slice(1).map((to, i) => {
      const [[a, ya, za], [b, yb, zb]] = [stations[i], to].map((at) => ringAt(at, bands[2]));
      return [
        [-a, ya - 0.04, za],
        [a, ya - 0.04, za],
        [b, yb - 0.04, zb],
        [-b, yb - 0.04, zb],
      ];
    });
    return [...parts, { geometry: facesOf(planks), color: deck }];
  }

  /** Cut a piece of a boat to a side view of [metres forward, height] corners, so many metres across. */
  function sidePart(corners, across, color) {
    const outline = new THREE.Shape(corners.map(([z, y]) => new THREE.Vector2(-z, y)));
    const geometry = new THREE.ExtrudeGeometry(outline, { depth: across, bevelEnabled: false })
      .translate(0, 0, -across / 2)
      .rotateY(Math.PI / 2);
    return { geometry, color };
  }

  /** Build the sleek cruiser: a dark blue hull with a raked stem, a low white cabin, and dark canopies over its open stern. */
  function cruiserParts({ length }) {
    const [NAVY, WHITE, GLASS, CANVAS] = [0x1b2547, 0xf3f3ef, 0x2a3440, 0x2b3350];
    const stations = [
      [0, 1.3, 0.92],
      [0.3, 1.5, 0.95],
      [0.6, 1.4, 1.06],
      [0.8, 0.98, 1.2],
      [0.92, 0.48, 1.3],
      [1, 0.03, 1.38],
    ].map(([share, half, side]) => ({ share, half, side }));
    const cabin = [
      [3, 1.2],
      [2.1, 1.62],
      [0.4, 1.78],
      [-1.6, 1.72],
      [-3.4, 1],
      [-3.4, 0.9],
      [3, 0.95],
    ];
    const windows = [
      [1.9, 1.32],
      [1.7, 1.54],
      [0.4, 1.64],
      [-1.1, 1.62],
      [-1.5, 1.34],
    ];
    const canopy = [
      [-0.6, 1.72],
      [-1.5, 2.28],
      [-3, 2.2],
      [-4.5, 1.42],
      [-4.7, 0.95],
      [-3.2, 0.95],
      [-2.2, 1.55],
    ];
    const rails = [-1, 1].flatMap((side) => {
      const path = [
        [side * 1.15, 1.6, 1.4],
        [side * 0.8, 1.85, 3.2],
        [side * 0.12, 1.98, 4.85],
      ];
      return path.slice(1).map((end, i) => ({
        geometry: rodBetween(path[i], end, 0.022, 4),
        color: 0xc9ced0,
      }));
    });
    return [
      ...hullParts(stations, { length, rake: 0.9, hull: NAVY, line: 0xd9d6cc, deck: WHITE }),
      sidePart(cabin, 2.05, WHITE),
      sidePart(windows, 2.09, GLASS),
      sidePart(canopy, 2.3, CANVAS),
      ...rails,
      { geometry: boxAt(2.75, 0.08, length * 0.62, 0, 1.0, -1.6), color: 0xb9bcbc },
    ];
  }

  /** Build the long low boat with varnished sides, under a green cover drawn over a ridge pole for most of its length. */
  function coveredBoatParts({ length }) {
    const [VARNISH, GREEN] = [0x6d3a28, 0x1f6b52];
    const stations = [
      [0, 0.6, 0.5],
      [0.35, 0.92, 0.48],
      [0.7, 0.75, 0.55],
      [1, 0.03, 0.78],
    ].map(([share, half, side]) => ({ share, half, side }));
    const folds = [
      [-0.46, 0.66, 0.62],
      [-0.25, 0.94, 1.15],
      [0.05, 0.96, 1.28],
      [0.26, 0.72, 0.7],
    ].map(([share, half, top]) => ({ z: share * length, half, top }));
    const cover = folds.slice(1).flatMap((to, i) =>
      [-1, 1].map((side) => [
        [0, folds[i].top, folds[i].z],
        [0, to.top, to.z],
        [side * to.half, 0.5, to.z],
        [side * folds[i].half, 0.5, folds[i].z],
      ]),
    );
    const looks = { length, rake: 0.4, hull: VARNISH, line: 0xc9c3b4, deck: 0x8b6a4a };
    return [...hullParts(stations, looks), { geometry: facesOf(cover), color: GREEN }];
  }

  /** Float the boats along the bank, with fenders between the two nearest downstream and their stages. */
  function boatParts() {
    const { workboat, tender, covered, cruiser } = eelPieRiversideMoorings;
    const afloat = (parts, { x, z, angle }) =>
      parts.map(({ geometry, color }) => ({
        geometry: geometry.rotateY(angle).translate(x, RIVER, z),
        color,
      }));
    const fendersOf = ({ length, beam }) =>
      [-0.3, 0, 0.25].flatMap((share) =>
        [-1, 1].map((side) => ({
          geometry: new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8).translate(
            side * (beam / 2 + 0.06),
            0.36,
            share * length,
          ),
          color: 0xe9e7dd,
        })),
      );
    const { partsOf } = houseboats;
    const orange = { ...workboat, kind: "launch", color: 0xe2643c, roof: 0xb9bcbc };
    return [
      ...afloat(partsOf(orange), workboat),
      ...afloat(partsOf({ ...tender, kind: "dinghy", color: 0xeeece4, roof: 0xa9a59a }), tender),
      ...afloat([...coveredBoatParts(covered), ...fendersOf(covered)], covered),
      ...afloat([...cruiserParts(cruiser), ...fendersOf(cruiser)], cruiser),
    ];
  }

  /** Where the great conifer stands. */
  const CONIFER = [31, -1846];

  /** Raise the great conifer's trunk, red-brown and forked, with the boughs that its layers of leaves are on. */
  function coniferParts() {
    const [x, z] = CONIFER;
    const BARK = [0x74594a, 0x6a5243];
    const boughs = Array.from({ length: 11 }, (_, i) => {
      const [turn, y] = [i * 2.4, GROUND + 9 + i * 1.5];
      const reach = 7.6 - i * 0.42;
      const tip = [x + Math.cos(turn) * reach, y + 1.4, z + Math.sin(turn) * reach];
      return { geometry: rodBetween([x, y, z], tip, 0.2, 5, 0.06), color: BARK[1] };
    });
    return [
      {
        geometry: rodBetween([x, GROUND - 0.4, z], [x + 0.1, GROUND + 9, z], 0.95, 9, 0.66),
        color: BARK[0],
      },
      {
        geometry: rodBetween([x + 0.1, GROUND + 9, z], [x - 0.3, GROUND + 28, z], 0.66, 7, 0.12),
        color: BARK[0],
      },
      {
        geometry: rodBetween(
          [x + 0.3, GROUND + 3, z],
          [x + 3.4, GROUND + 14, z + 0.6],
          0.55,
          7,
          0.2,
        ),
        color: BARK[1],
      },
      ...boughs,
    ];
  }

  /** Colours of leaves as hue, saturation and lightness. */
  const TINT = {
    conifer: [0.29, 0.26, 0.19],
    dark: [0.27, 0.36, 0.2],
    laurel: [0.26, 0.46, 0.27],
    lime: [0.215, 0.56, 0.38],
    grey: [0.24, 0.2, 0.36],
    ivy: [0.29, 0.42, 0.21],
  };

  /** Layer the great conifer's leaves: broad flat shelves that shrink towards its top, with sky between them on the river's side. */
  function coniferLeaves() {
    const [x, z] = CONIFER;
    const shelves = Array.from({ length: 11 }, (_, i) => {
      const [turn, reach] = [i * 2.4, 5.6 - i * 0.32];
      const size = 8 - i * 0.36;
      return ["cedar", x + Math.cos(turn) * reach, z + Math.sin(turn) * reach, i, size];
    }).map(([species, leafX, leafZ, i, size]) =>
      grow([species, leafX, leafZ, 4.6, size, GROUND + 7.6 + i * 1.5, TINT.conifer]),
    );
    const crown = [
      [0, 17.5, 8, 7.4],
      [-0.6, 21.5, 9, 6],
      [-6.6, 11, 3.8, 6.4],
      [3.4, 7.4, 4.6, 7],
      [-2.6, 6, 3.8, 5.6],
    ].map(([aside, up, height, breadth]) =>
      grow(["cedar", x + aside, z, height, breadth, GROUND + up, TINT.conifer]),
    );
    return [...shelves, ...crown];
  }

  /** Trees, bushes and hedges set by hand, but for four trees that src/eel-pie.js lists. */
  const TREES = [
    ["oak", -54, -1849.6, 4.6, 5.6, GROUND - 0.7, TINT.dark],
    ["oak", -53.6, -1855.6, 6, 6.6, GROUND - 0.8, TINT.laurel],
    ["oak", -54.6, -1863.4, 7.2, 7.4, GROUND, TINT.dark],
    ["ash", -39.6, -1847.6, 2, 3.4, GROUND, TINT.grey],
    ["ash", -16.4, -1846.8, 4.6, 3.6, GROUND, TINT.lime],
    ["oak", -21.5, -1904, 17, 12, GROUND, TINT.dark],
    ["pine", -12.5, -1906, 19, 12, GROUND, TINT.dark],
    ["oak", -7.6, -1899, 14, 12, GROUND, TINT.dark],
    ["oak", -1.6, -1853, 9, 9, GROUND, TINT.laurel],
    ["oak", 4.6, -1862, 11, 10],
    ["ash", 9, -1880, 13, 12],
    ["oak", 23, -1881, 14, 13, GROUND, TINT.dark],
    ["oak", 15.8, -1853.4, 4.6, 6, GROUND, TINT.lime],
    ["oak", 26, -1853, 11, 10, GROUND, TINT.laurel],
    ["oak", 36.4, -1846.6, 17, 14, GROUND, TINT.dark],
    ["oak", 33.6, -1838, 7, 9, GROUND, TINT.laurel],
    ["ash", 37.6, -1836.6, 9, 8, GROUND, TINT.lime],
  ].map(grow);

  /** Rows of shrubs along lines that run downstream, with what planting.plantRow takes, how broad they are and their colours. */
  const ROWS = [
    {
      line: WALLS[0].slice(0, 4),
      row: { every: 0.32, aside: [-0.9, 0.9], foot: [0.6, 1.9], height: [1.1, 2.1] },
      tints: [TINT.grey, TINT.laurel, TINT.grey],
    },
    {
      line: WALLS[0].slice(3),
      row: { every: 0.7, aside: [-1.8, 0.9], foot: [1.4, 2.6], height: [1.6, 3.4] },
      tints: [TINT.dark, TINT.laurel],
    },
    {
      line: [
        [-29.8, -1855.3],
        [-23.6, -1852.9],
      ],
      row: { every: 0.8, aside: [0.8, 1.3], foot: [2.5, 2.7], height: [0.3, 0.6] },
      tints: [TINT.laurel, TINT.lime],
    },
    {
      line: [
        [-14.6, -1836.6],
        [-7.6, -1833.7],
      ],
      row: { every: 0.3, aside: [-1, 0.5], foot: [0.7, 2.4], height: [0.9, 1.9] },
      tints: [TINT.ivy, TINT.laurel],
    },
    {
      line: [
        [-4.6, -1833.8],
        [3.8, -1832.5],
      ],
      row: { every: 0.5, aside: [0.1, 0.5], foot: [0.5, 0.9], height: [0.8, 1.35] },
      tints: [TINT.ivy, TINT.grey],
    },
    {
      line: [
        [4.4, -1832.4],
        [12, -1831.5],
      ],
      row: { every: 0.3, aside: [-3.4, 0.5], foot: [1.9, 2.6], height: [1.2, 2.7] },
      tints: [TINT.laurel, TINT.lime, TINT.ivy, TINT.laurel],
    },
    {
      line: [
        [4.4, -1840],
        [13, -1840],
      ],
      row: { every: 0.45, aside: [-2, 2], foot: [2.5, 2.7], height: [1.4, 2.6] },
      tints: [TINT.laurel, TINT.lime, TINT.grey],
    },
    {
      line: [
        [12, -1831.5],
        [39, -1829.1],
      ],
      row: { every: 0.42, aside: [-2.6, -0.5], foot: [2.4, 2.7], height: [0.9, 1.9] },
      tints: [TINT.laurel, TINT.ivy, TINT.laurel, TINT.lime],
    },
    {
      line: [
        [12.6, -1843],
        [26, -1842],
      ],
      row: { every: 0.6, aside: [-3, 2], foot: [2.5, 2.7], height: [2.2, 4.2] },
      tints: [TINT.lime, TINT.laurel, TINT.dark],
    },
  ];

  /** Set the rows of shrubs, a few alike together. */
  function shrubs() {
    const random = util.seededRandom(1846);
    return ROWS.flatMap(({ line, row, tints }) =>
      planting.plantRow(line, random, { species: "shrub", ...row }).map((plant) => ({
        ...plant,
        breadth: plant.height * (1.1 + random() * 0.6),
        tint: tints[Math.floor(random() * tints.length)],
        staysGreen: true,
      })),
    );
  }

  /** List what is planted by hand here, for createPlants of src/planting.js. */
  const listPlants = () => [...TREES, ...coniferLeaves(), ...shrubs()];

  /** List the boats, the dinghies and the conifer's trunk as parts to merge. */
  const listParts = () => [...boatParts(), ...dinghyParts(), ...coniferParts()];

  return { WALLS, DECK, BUILT_OVER, isBankBuiltAt, buildWalls, listParts, listPlants };
})();
