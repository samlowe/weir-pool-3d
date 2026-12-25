/*
 * The main-channel side of Eel Pie Island, which faces the Ham bank: the houses along the water from the bungalow by the island's wild
 * upstream tip down to the big boarded boathouse, their low walls and timber piling, and the slip and shed past it. They are after three
 * photographs taken from the Ham bank. Footprints are from OpenStreetMap: which house is which was found by matching the photographs'
 * views to the map, and is surest for the boathouse. Heights are judged by eye, and what the photographs do not show is plain.
 */

/** Ids in OpenStreetMap of the island's small houses that this file builds, in place of the boarded chalets that the others are. */
WeirPool.EEL_PIE_HAM_SIDE_IDS = [
  813719220, 813719221, 813719223, 813719224, 813719226, 813719228, 813726257, 813726258, 813726261,
  813726262, 813726263,
];

/**
 * Build the houses, the walls before them and what is fixed to those.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieHamSide = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addPanel } = kit;
  const { addDeck, addMass, addBar, addBrace, addOpening, addTallPanes, addPatch, addHedge } = kit;
  const { addGabledRange, addSlopedRoof, addRailing, addChimney } = kit;
  const { eelPieMoorings } = WeirPool;
  const [GLASS, WHITE, BLACK] = [0x2a3237, 0xf0efe9, 0x24211f];
  const [SLATE, RED_TILE, BROWN_TILE, CHALET_TILE] = [0x5b636d, 0xa5553c, 0x6b5646, 0x87503c];
  const [HONEY, ORANGE, BRICK, BLUE_GREY] = [0xc88f48, 0xa1573a, 0x9a7058, 0x8494a0];
  const [CONCRETE, PILING, EARTH, DARK_BOARDS] = [0xb5a57f, 0x6f604b, 0x7b7a52, 0x3d3b3a];
  const RIVER_BED = -5;
  const { lerp } = WeirPool.util;
  /** The flats behind the boathouse and those across the back channel, by their mapped outline or river front, and their floors. */
  const FLATS = {
    outline: [
      [-352.7, -1687.5],
      [-343.3, -1692.6],
      [-344.6, -1694.9],
      [-326, -1705],
      [-320, -1693.9],
      [-338.5, -1683.8],
      [-337.3, -1681.6],
      [-346.7, -1676.5],
    ],
    floors: 3,
  };
  const BANDED_TERRACE = {
    river: [
      [-672.3, -1536.5],
      [-659.2, -1564.4],
      [-629.4, -1605.3],
      [-607.5, -1627.3],
    ],
    floors: 4,
  };

  /** Raise a range with its ridge along the river, by its [u0, u1, v0, v1]: gabled at both ends. */
  function addLongRange(frame, [u0, u1, v0, v1], options) {
    const [ox, , oz] = frame.at(u1, 0, v0);
    const [ex, , ez] = frame.at(u1, 0, v0 + 1);
    const sideways = createFrame([ox, oz], [ex - ox, ez - oz]);
    addGabledRange(sideways, { from: 0, width: v1 - v0, front: 0, depth: u1 - u0, ...options });
  }

  /** Stand posts in a row along the front of a veranda, between two places, under a beam. */
  function addPosts(frame, [u0, u1], v, height, count, color) {
    const half = 0.07;
    for (let i = 0; i < count; i++) {
      const u = u0 + ((u1 - u0) * i) / (count - 1);
      const post = [u - half, u + half, v - half, v + half];
      addMass(frame, post, [0, height], surfaces.plain, color);
    }
    const beam = [u0 - half, u1 + half, v - half, v + half];
    addMass(frame, beam, [height - 0.18, height], surfaces.plain, color);
  }

  /** Glaze a pointed gable on a wall between raking bars, by its [along, height] corners and where its upright bars stand. */
  function addGableGlass(wall, corners, uprights, color) {
    clad(wall, corners, surfaces.plain, GLASS, 0.03);
    corners.forEach((corner, i) =>
      addBrace(wall, corner, corners[(i + 1) % corners.length], color, 0.14),
    );
    for (const [s, foot, top] of uprights) addBrace(wall, [s, foot], [s, top], color, 0.1);
  }

  /** The boathouse's place, from its corner upstream at the water's edge, and heights above the ground. */
  const BOATHOUSE = {
    frame: createFrame([-373.8, -1633.5], [17.2, -5.8]),
    width: 18.1,
    depth: 8.6,
    floor: 0.7,
    eaves: 4,
    ridge: 6.9,
    dock: [12.9, 16.9],
  };

  /** Build the boarded boathouse on its high concrete wall out of the river, over the open wet dock at its downstream end. */
  function addBoathouse() {
    const { frame, width, depth, floor, eaves, ridge, dock } = BOATHOUSE;
    const rect = [0, width, 0, depth];
    addMass(frame, rect, [RIVER_BED, floor], surfaces.render, CONCRETE);
    addMass(frame, rect, [floor, eaves], surfaces.timber, DARK_BOARDS);
    addSlopedRoof(frame, [-0.35, width + 0.35, -0.5, depth + 0.4], {
      eaves: eaves - 0.05,
      crown: ridge,
      inset: depth / 2 + 0.44,
      color: BROWN_TILE,
    });
    const { front, right } = wallsOf(frame, rect);
    const [from, to] = dock;
    addPatch(front, [from, RIVER_BED, to - from, 5.2], surfaces.plain, 0x121517, 0.02);
    addBar(front, [from - 0.1, to + 0.1], [0.2, 0.42], [0, 0.18], BROWN_TILE, surfaces.timber);
    addBar(front, [from, to], [floor - 0.12, floor + 0.3], [0, 0.22], 0x8d3f33);
    addPatch(right, [0.9, RIVER_BED, 5.4, 5.2], surfaces.plain, 0x121517, 0.02);
    addBoathouseFront(front);
    addBoathouseDormer(frame);
    for (const wall of [right, wallsOf(frame, rect).left])
      for (const s of [1.6, 5]) addOpening(wall, "sash", [s, floor + 1, 1, 1.5]);
  }

  /** Trim the boathouse's river front in white: posts with fretted brackets under the eaves, doors and windows. */
  function addBoathouseFront(front) {
    const { width, floor, eaves } = BOATHOUSE;
    addBar(front, [0, width], [floor, floor + 0.14], [0, 0.08], WHITE);
    addBar(front, [0, width], [eaves - 0.3, eaves - 0.12], [0, 0.1], WHITE);
    for (const s of [0.1, 3.75, 7, 9.7, 12.35, 14.9, width - 0.1]) {
      addBar(front, [s - 0.08, s + 0.08], [floor, eaves - 0.12], [0, 0.12], WHITE);
      for (const side of [-1, 1]) {
        const reach = s + side * 0.85;
        if (reach < 0 || reach > width) continue;
        addBrace(front, [s, eaves - 1.25], [reach, eaves - 0.35], WHITE, 0.12);
        addBrace(front, [s, eaves - 0.75], [s + side * 0.5, eaves - 0.35], WHITE, 0.09);
        addBrace(front, [s, eaves - 1.25], [s + side * 0.12, eaves - 0.35], WHITE, 0.08);
      }
    }
    for (const s of [1.5, 4.5]) {
      addPatch(front, [s, floor + 0.14, 1.5, 2.3], surfaces.plain, WHITE, 0.04);
      addBar(front, [s + 0.72, s + 0.78], [floor + 0.14, floor + 2.4], [0.04, 0.07], 0xb9bab4);
    }
    addTallPanes(front, [7.55, floor + 1.1, 1.2, 0.95], 2);
    addTallPanes(front, [10.4, floor + 0.2, 1.3, 2.2], 2);
    addTallPanes(front, [13, floor + 0.4, 1.4, 2], 2);
    addTallPanes(front, [15.4, floor + 0.4, 1.4, 2], 2);
  }

  /** Set the wide white dormer in the middle of the boathouse's roof, and a rooflight each side of it. */
  function addBoathouseDormer(frame) {
    const [from, to, v, foot, top] = [8.3, 11.4, 1.3, 5.05, 6.6];
    addMass(frame, [from, to, v, 4], [foot, top], surfaces.plain, WHITE, 0x7d8084);
    const face = createWall(frame, [from, v], [to, v]);
    addTallPanes(face, [0.2, foot + 0.35, to - from - 0.4, 0.95], 4);
    for (const u of [5.2, 12.7]) addRiverRooflight(frame, [u, u + 1.4], [1.5, 2.6]);
  }

  /** Lay a rooflight on the slope of the boathouse's roof that faces the river, by its spans along the roof and inland. */
  function addRiverRooflight(frame, [from, to], [near, far]) {
    const { eaves, ridge, depth } = BOATHOUSE;
    const climb = (ridge - eaves + 0.05) / (depth / 2 + 0.45);
    const heightAt = (v) => eaves + 0.03 + (v + 0.5) * climb;
    const corners = [
      frame.at(from, heightAt(near), near),
      frame.at(to, heightAt(near), near),
      frame.at(to, heightAt(far), far),
      frame.at(from, heightAt(far), far),
    ];
    const uvs = [
      [from, near],
      [to, near],
      [to, far],
      [from, far],
    ];
    addPanel(surfaces.plain, corners, uvs, 0x8fa0aa);
  }

  /** Build the pale grey shed past the boathouse, gable on to the river, with a white window high in it. */
  function addShed() {
    const frame = createFrame([-356.9, -1663.4], [5.1, -1.6]);
    const [width, depth] = [5.8, 13.8];
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth,
      eaves: 3.1,
      ridge: 5.4,
      surface: surfaces.timber,
      color: 0xaeb4b6,
      roof: 0x8b9194,
      trim: WHITE,
    });
    const front = createWall(frame, [0, 0], [width, 0]);
    addTallPanes(front, [2.2, 3, 1.4, 0.9], 2);
    addPatch(front, [1.4, 0, 3, 2.6], surfaces.timber, 0x8f979b, 0.03);
  }

  /** Build the wide bungalow: orange-red timber and glass under a hipped slate roof with a raised lantern, and a veranda all round. */
  function addLanternBungalow() {
    const frame = createFrame([-399.4, -1636.3], [12.3, -3.2]);
    const [width, depth, eaves] = [13.2, 13, 2.7];
    const rect = [0, width, 0, depth];
    addMass(frame, rect, [0, eaves], surfaces.timber, ORANGE);
    addSlopedRoof(frame, [-1.9, width + 1.9, -2, depth + 1.4], {
      eaves,
      crown: 4.7,
      inset: 5.2,
      color: SLATE,
    });
    const lantern = [4.2, 9.2, 3.6, 9];
    addMass(frame, lantern, [4.6, 5.5], surfaces.timber, ORANGE);
    addSlopedRoof(frame, [3.7, 9.7, 3.1, 9.5], {
      eaves: 5.5,
      crown: 6.3,
      inset: 2.6,
      color: SLATE,
    });
    const { front: lanternFront, left: lanternLeft } = wallsOf(frame, lantern);
    addTallPanes(lanternFront, [0.3, 4.85, 4.4, 0.5], 5, ORANGE);
    addTallPanes(lanternLeft, [0.3, 4.85, 4.8, 0.5], 5, ORANGE);
    addChimney(frame, [7.9, 8.8, 5.2, 6.3], [5, 7.1], {
      pots: 2,
      color: BRICK,
      potColor: 0xb5573a,
    });
    const { front, left, right } = wallsOf(frame, rect);
    for (let s = 0.5; s < width - 2; s += 2.6) addTallPanes(front, [s, 0.15, 2, 2.1], 2, ORANGE);
    for (const wall of [left, right])
      for (const s of [1.5, 5.2, 8.9]) addTallPanes(wall, [s, 0.7, 2, 1.5], 2, ORANGE);
    addPosts(frame, [-1.6, width + 1.6], -1.7, eaves, 7, 0x8a4a30);
    addMass(frame, [-1.9, width + 1.9, -2, 0], [0, 0.12], surfaces.timber, 0x8b7a62);
  }

  /** Build the low dark-roofed house between the bungalow and the chalet, end on to the river. */
  function addLowHouse() {
    const frame = createFrame([-411.4, -1635.2], [4.9, -1.4]);
    const [width, eaves] = [6, 2.4];
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth: 18,
      eaves,
      ridge: 4.3,
      surface: surfaces.timber,
      color: 0x9a6a45,
      roof: 0x4d545b,
      trim: 0x3a3f43,
    });
    const front = createWall(frame, [0, 0], [width, 0]);
    addTallPanes(front, [0.5, 0.2, 2.6, 1.9], 3, 0x5a4634);
    addTallPanes(front, [3.7, 0.9, 1.7, 1.2], 2, 0x5a4634);
    addPosts(frame, [0.1, width - 0.1], -1.4, 2.25, 4, 0x5a4634);
    addMass(frame, [-0.2, width + 0.2, -1.6, 0], [2.25, 2.38], surfaces.plain, 0x4d545b);
  }

  /** Build the brick chalet, whose steep red-brown roof comes low at the sides of a big glazed gable. */
  function addGlazedChalet() {
    const frame = createFrame([-423.4, -1627.3], [9.2, -2]);
    const [width, eaves, ridge] = [9.4, 2.6, 7.5];
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth: 14.5,
      eaves,
      ridge,
      surface: surfaces.brick,
      color: BRICK,
      roof: CHALET_TILE,
      trim: ORANGE,
    });
    const front = createWall(frame, [0, 0], [width, 0]);
    const middle = width / 2;
    const gable = [
      [middle - 2.1, 3.1],
      [middle + 2.1, 3.1],
      [middle + 2.1, 4.5],
      [middle, 6.7],
      [middle - 2.1, 4.5],
    ];
    const uprights = [
      [middle - 0.75, 3.1, 5.9],
      [middle + 0.75, 3.1, 5.9],
    ];
    addGableGlass(front, gable, uprights, 0xe6e2d6);
    addBrace(front, [middle - 2.1, 4.5], [middle + 2.1, 4.5], 0xe6e2d6, 0.1);
    addTallPanes(front, [0.8, 0.2, 3.2, 2], 3);
    addTallPanes(front, [5.4, 0.7, 2.6, 1.4], 3);
    addMass(frame, [middle - 2.4, middle + 2.4, -1.1, 0], [2.75, 2.9], surfaces.timber, ORANGE);
    addRailing(
      frame,
      [
        [middle - 2.4, 0],
        [middle - 2.4, -1.05],
        [middle + 2.4, -1.05],
        [middle + 2.4, 0],
      ],
      2.9,
      ORANGE,
    );
  }

  /** Build the dark slate house behind the chalet, with a white line under its eaves. */
  function addSlateHouse() {
    const frame = createFrame([-431.4, -1627.3], [1, 0]);
    const rect = [0, 6.6, 0, 9.2];
    addLongRange(frame, rect, {
      eaves: 5.2,
      ridge: 7.9,
      surface: surfaces.timber,
      color: 0x4b5157,
      roof: SLATE,
      trim: WHITE,
    });
    const { front } = wallsOf(frame, rect);
    addBar(front, [0, 6.6], [4.95, 5.2], [0, 0.12], WHITE);
    for (const s of [0.5, 2.6, 4.7]) addTallPanes(front, [s, 3, 1.4, 1.4], 2);
    addTallPanes(front, [0.7, 0.3, 3.4, 1.9], 3);
  }

  /** Build the white house with a red-tiled roof, a glazed upper floor behind a balcony, and greenery hanging from that. */
  function addBalconyHouse() {
    const frame = createFrame([-441.2, -1619.8], [1, -0.06]);
    const [width, floor, eaves] = [8.8, 2.7, 5.4];
    const rect = [0, width, 0, 13];
    addMass(frame, rect, [0, eaves], surfaces.render, WHITE);
    addLongRange(frame, [-0.2, width + 0.2, -0.4, 7.6], {
      eaves,
      ridge: 7.2,
      color: WHITE,
      roof: RED_TILE,
      trim: WHITE,
    });
    addDeck(
      frame,
      [
        [0, 7.6],
        [width, 7.6],
        [width, 13],
        [0, 13],
      ],
      eaves + 0.02,
      COLOR.slate,
    );
    const front = createWall(frame, [0, -0.4], [width, -0.4]);
    addTallPanes(front, [0.6, floor + 0.2, 7.6, 2], 6);
    addTallPanes(front, [3.4, 0.1, 2.4, 2.2], 2, BLACK);
    addOpening(front, "sash", [1, 0.9, 1, 1.3]);
    addMass(frame, [0, width, -1.9, -0.4], [floor - 0.2, floor], surfaces.plain, WHITE);
    addPosts(frame, [0.1, width - 0.1], -1.8, floor - 0.2, 4, WHITE);
    addRailing(
      frame,
      [
        [0.05, -0.4],
        [0.05, -1.85],
        [width - 0.05, -1.85],
        [width - 0.05, -0.4],
      ],
      floor,
      0x6c7376,
    );
    const edge = createWall(frame, [0, -1.9], [width, -1.9]);
    for (let s = 0; s < width - 0.3; s += 0.7) {
      const hang = 0.4 + 0.5 * Math.abs(Math.sin(s * 3.7));
      const leaves = [
        [s, floor - hang],
        [s + 0.72, floor - hang * 0.7],
        [s + 0.72, floor + 0.25],
        [s, floor + 0.2],
      ];
      clad(edge, leaves, surfaces.foliage, 0x55753a, 0.08);
    }
  }

  /** Build the honey-coloured timber cabin: a wide low gable under red tiles, and a veranda in its upstream half. */
  function addCabin() {
    const frame = createFrame([-474, -1611.6], [15.4, -3.6]);
    const [width, depth, apex, peak] = [15, 9.5, 5.4, 4.4];
    const [low, high] = [2.6, 2.3];
    const outline = [
      [0, 0],
      [width, 0],
      [width, high],
      [apex, peak],
      [0, low],
    ];
    const mirrored = outline.map(([s, y]) => [width - s, y]).reverse();
    const { front, back, left, right } = wallsOf(frame, [0, width, 0, depth]);
    clad(front, outline, surfaces.timber, HONEY);
    clad(back, mirrored, surfaces.timber, HONEY);
    cladStrip(left, [0, low], surfaces.timber, HONEY);
    cladStrip(right, [0, high], surfaces.timber, HONEY);
    const [eave, near, far] = [0.5, -1.7, depth + 0.4];
    for (const [[u0, y0], [u1, y1]] of [
      [
        [-eave, low - 0.16],
        [apex, peak + 0.08],
      ],
      [
        [apex, peak + 0.08],
        [width + eave, high - 0.1],
      ],
    ]) {
      const slope = Math.hypot(u1 - u0, y1 - y0);
      addPanel(
        surfaces.roof,
        [
          frame.at(u0, y0, near),
          frame.at(u1, y1, near),
          frame.at(u1, y1, far),
          frame.at(u0, y0, far),
        ],
        [
          [0, 0],
          [0, slope],
          [far - near, slope],
          [far - near, 0],
        ],
        RED_TILE,
      );
      const verge = createWall(frame, [0, near], [width, near]);
      addBrace(verge, [u0, y0 - 0.1], [u1, y1 - 0.1], 0xdab878, 0.2);
    }
    addMass(frame, [0, width, near, 0], [0, 0.2], surfaces.timber, 0xa67c48);
    addPosts(frame, [0.1, 7.2], near + 0.15, 2.5, 4, HONEY);
    addTallPanes(front, [1, 0.25, 2.2, 2], 2, 0xe6cf9d);
    addTallPanes(front, [4.4, 0.8, 1.6, 1.3], 2, 0xe6cf9d);
    for (const s of [8.4, 10.7, 13]) addTallPanes(front, [s, 0.85, 1.2, 1.1], 2, 0xe6cf9d);
  }

  /** Build the white house with a steep lopsided gable, a brick chimney, and a balcony before its dark middle window. */
  function addLopsidedHouse() {
    const frame = createFrame([-485.8, -1606.2], [0.91, -0.41]);
    const [width, depth, apex, peak, low, high] = [11.4, 15, 6.4, 6.3, 2, 2.7];
    const outline = [
      [0, 0],
      [width, 0],
      [width, high],
      [apex, peak],
      [0, low],
    ];
    const mirrored = outline.map(([s, y]) => [width - s, y]).reverse();
    const { front, back, left, right } = wallsOf(frame, [0, width, 0, depth]);
    clad(front, outline, surfaces.render, WHITE);
    clad(back, mirrored, surfaces.render, WHITE);
    cladStrip(left, [0, low], surfaces.render, WHITE);
    cladStrip(right, [0, high], surfaces.render, WHITE);
    for (const [[u0, y0], [u1, y1]] of [
      [
        [-0.3, low - 0.1],
        [apex, peak + 0.1],
      ],
      [
        [apex, peak + 0.1],
        [width + 0.3, high - 0.1],
      ],
    ]) {
      const slope = Math.hypot(u1 - u0, y1 - y0);
      addPanel(
        surfaces.roof,
        [
          frame.at(u0, y0, -0.25),
          frame.at(u1, y1, -0.25),
          frame.at(u1, y1, depth + 0.2),
          frame.at(u0, y0, depth + 0.2),
        ],
        [
          [0, 0],
          [0, slope],
          [depth, slope],
          [depth, 0],
        ],
        CHALET_TILE,
      );
      const verge = createWall(frame, [0, -0.25], [width, -0.25]);
      addBrace(verge, [u0, y0 - 0.08], [u1, y1 - 0.08], WHITE, 0.2);
    }
    addTallPanes(front, [5.3, 2.75, 1.4, 1.9], 2, BLACK);
    addMass(frame, [4.8, 7.2, -0.9, 0], [2.55, 2.7], surfaces.plain, WHITE);
    addRailing(
      frame,
      [
        [4.85, 0],
        [4.85, -0.85],
        [7.15, -0.85],
        [7.15, 0],
      ],
      2.7,
      BLACK,
      0.9,
    );
    addTallPanes(front, [1.6, 0.4, 2.2, 1.4], 2);
    addTallPanes(front, [5, 0.1, 1.8, 2], 2);
    addTallPanes(front, [8.4, 0.5, 2.4, 1.5], 3);
    addChimney(frame, [10, 10.9, 3, 4.2], [2.6, 6.6], {
      pots: 2,
      color: BRICK,
      potColor: 0xb5573a,
    });
  }

  /** Build the low blue-grey bungalow by the wild tip: wide glazing, and white posts under a shallow gabled porch. */
  function addPorchBungalow() {
    const frame = createFrame([-497, -1594.8], [0.833, -0.553]);
    const [width, eaves] = [11.8, 2.6];
    const main = [0, width, 0, 12];
    addLongRange(frame, [-0.4, width + 0.4, 0.4, 12], {
      eaves,
      ridge: 4.5,
      surface: surfaces.timber,
      color: BLUE_GREY,
      roof: 0x7b8893,
      trim: WHITE,
    });
    const wing = [-8.3, 0, 10.4, 15.2];
    addLongRange(frame, wing, {
      eaves: 2.4,
      ridge: 3.6,
      surface: surfaces.timber,
      color: BLUE_GREY,
      roof: 0x7b8893,
      trim: WHITE,
    });
    const wingFront = wallsOf(frame, wing).front;
    for (const s of [0.6, 3.2, 5.8]) addTallPanes(wingFront, [s, 0.6, 2, 1.5], 2);
    const front = createWall(frame, [main[0], 0.4], [main[1], 0.4]);
    for (const s of [0.4, 2.9, 5.4, 7.9]) addTallPanes(front, [s, 0.15, 2.1, 2.1], 3);
    const porch = { from: 1.6, width: 7, front: -1.8, depth: 6.4, eaves, ridge: 4.2 };
    const face = createWall(
      frame,
      [porch.from, porch.front],
      [porch.from + porch.width, porch.front],
    );
    const peak = [
      [0, eaves],
      [porch.width, eaves],
      [porch.width / 2, porch.ridge],
    ];
    clad(face, peak, surfaces.timber, BLUE_GREY, 0.02);
    for (const side of [-1, 1]) {
      const middle = porch.from + porch.width / 2;
      const eave = middle + side * (porch.width / 2 + 0.4);
      const [near, far] = [porch.front - 0.25, porch.front + porch.depth];
      const corners = [
        frame.at(eave, eaves - 0.15, near),
        frame.at(middle, porch.ridge + 0.1, near),
        frame.at(middle, porch.ridge + 0.1, far),
        frame.at(eave, eaves - 0.15, far),
      ];
      const uvs = [
        [0, 0],
        [0, 4.2],
        [porch.depth, 4.2],
        [porch.depth, 0],
      ];
      addPanel(
        surfaces.roof,
        side < 0 ? corners : corners.reverse(),
        side < 0 ? uvs : uvs.reverse(),
        0x7b8893,
      );
      const s = porch.width / 2;
      addBrace(face, [s, porch.ridge], [s + side * (s + 0.3), eaves - 0.1], WHITE, 0.2);
    }
    addPosts(frame, [0.1, width - 0.1], porch.front + 0.1, eaves, 6, WHITE);
    addMass(frame, [0, width, porch.front, 0.4], [0, 0.15], surfaces.timber, 0x8b8170);
    addDeck(
      frame,
      [
        [-0.2, porch.front - 0.1],
        [width + 0.2, porch.front - 0.1],
        [width + 0.2, 0.6],
        [-0.2, 0.6],
      ],
      eaves,
      0x7b8893,
    );
  }

  const onMap = createFrame([0, 0], [1, 0]);
  /** List the walls along a line on the map, facing the water when it runs downstream. */
  const wallsAlong = (line) =>
    line
      .slice(1)
      .map(([x, z], i) => createWall(onMap, [line[i][0], -line[i][1]], [x, -z]))
      .filter(({ length }) => length > 0);

  /** Lay the ground behind a low wall back to where the bank's slope comes up through it. */
  function addLedge(wall, top, back, color) {
    const corners = [
      wall.at(0, top, 0),
      wall.at(wall.length, top, 0),
      wall.at(wall.length, top + 0.05, -back),
      wall.at(0, top + 0.05, -back),
    ];
    const uvs = [
      [0, 0],
      [wall.length, 0],
      [wall.length, back],
      [0, back],
    ];
    addPanel(surfaces.plain, corners, uvs, color);
  }

  /** Drive a row of timber piling along a line, up to a height above the ground's, with a waling along it. */
  function addPiling(line, top) {
    for (const wall of wallsAlong(line)) {
      const count = Math.max(1, Math.round(wall.length / 0.34));
      const each = wall.length / count;
      for (let i = 0; i < count; i++) {
        const out = i % 2 ? 0.5 : 0.42;
        const head = top + (i % 3) * 0.06 - 0.06;
        const span = [i * each + 0.02, (i + 1) * each - 0.02];
        addBar(wall, span, [RIVER_BED, head], [-0.1, out], PILING, surfaces.timber);
      }
      addBar(
        wall,
        [0, wall.length],
        [top - 0.75, top - 0.5],
        [0.4, 0.6],
        0x5a4d3c,
        surfaces.timber,
      );
      addLedge(wall, top - 0.1, 1, EARTH);
    }
  }

  /** Build a low wall along a line in stretches of concrete, brick and old stone, up to a height above the ground's. */
  function addMixedWall(line, top) {
    const kinds = [
      [surfaces.render, 0xa79e88],
      [surfaces.brick, 0x9a8468],
      [surfaces.render, 0x8f8a76],
      [surfaces.brick, 0x857a66],
    ];
    for (const wall of wallsAlong(line)) {
      const count = Math.max(1, Math.round(wall.length / 5.5));
      for (let i = 0; i < count; i++) {
        const span = [(wall.length * i) / count, (wall.length * (i + 1)) / count];
        const [surface, color] = kinds[i % kinds.length];
        addBar(wall, span, [RIVER_BED, top + (i % 2) * 0.12], [-0.2, 0.5], color, surface);
      }
      addLedge(wall, top - 0.02, 1.4, EARTH);
    }
  }

  /** Hang a lifebuoy on a wall: a white ring with red bands. */
  function addLifebuoy(wall, [s, y]) {
    const [outer, inner, count] = [0.4, 0.22, 16];
    const at = (i, radius) => {
      const angle = (i / count) * Math.PI * 2;
      return [s + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
    };
    for (let i = 0; i < count; i++) {
      const piece = [at(i, outer), at(i + 1, outer), at(i + 1, inner), at(i, inner)];
      clad(wall, piece, surfaces.plain, i % 4 ? WHITE : 0xc2392c, 0.06);
    }
  }

  const { HAM_WALLS, HAM_DECK } = eelPieMoorings;

  /** Build the walls, piling and flat deck over a mooring along the water, and the terrace wall with its lifebuoys. */
  function addWaterside() {
    addPiling(HAM_WALLS.tipPiling, -1.35);
    addMixedWall(HAM_WALLS.gardens, -0.95);
    addPiling(HAM_WALLS.boathousePiling, -1.3);
    addPiling(HAM_WALLS.shedPiling, -1.2);
    const [gardens] = wallsAlong(HAM_WALLS.gardens.slice(-2));
    const deckAlong = [HAM_DECK.from, HAM_DECK.to];
    addBar(gardens, deckAlong, [-0.3, -0.12], [-1.4, HAM_DECK.out], 0x9b948a, surfaces.timber);
    addPatch(
      gardens,
      [HAM_DECK.from, -4, HAM_DECK.to - HAM_DECK.from, 3.7],
      surfaces.plain,
      BLACK,
      0.52,
    );
    for (let s = HAM_DECK.from; s <= HAM_DECK.to + 0.01; s += (HAM_DECK.to - HAM_DECK.from) / 4)
      addBar(
        gardens,
        [s - 0.1, s + 0.1],
        [RIVER_BED, -0.3],
        [HAM_DECK.out - 0.25, HAM_DECK.out],
        PILING,
      );
    const terrace = createFrame([-433.6, -1613.6], [0.943, -0.334]);
    addMass(terrace, [0, 11, 0, 0.35], [-1.2, 0.75], surfaces.brick, 0x8d7e68);
    addMass(terrace, [3.6, 4, -0.1, 0.4], [-1.2, 1.1], surfaces.brick, 0x8d7e68);
    const face = createWall(terrace, [0, 0], [11, 0]);
    for (const s of [2, 8.6]) addLifebuoy(face, [s, 0.15]);
    const hedge = createFrame([-449, -1609], [0.943, -0.334]);
    addHedge(hedge, [0, 8.6], [0, 1.3], 1.9, 0xc2c95a);
  }

  /** Lay the footbridge with white rails behind the timbered mouth of the little dock by the lopsided house. */
  function addDockBridge() {
    const frame = createFrame([-482.8, -1594.9], [0.91, -0.41]);
    const [length, deck] = [9.2, 0.15];
    addMass(frame, [0, length, 0, 1.3], [deck - 0.2, deck], surfaces.timber, 0x8b8170);
    for (const v of [0.04, 1.26]) {
      const rail = [
        [0, v],
        [length, v],
      ];
      addRailing(frame, rail, deck, WHITE);
    }
    const [mouth] = wallsAlong(HAM_WALLS.dockMouth);
    addPatch(mouth, [0, RIVER_BED, mouth.length, 4.95], surfaces.plain, 0x14181a, -0.1);
    for (const [from, to] of [
      [0, 1.1],
      [mouth.length - 0.9, mouth.length],
    ])
      addBar(mouth, [from, to], [RIVER_BED, -0.1], [-0.4, 0.4], PILING, surfaces.timber);
    addBar(mouth, [0, mouth.length], [-0.4, -0.1], [-0.4, 0.45], PILING, surfaces.timber);
  }

  /** Grow a climber over part of a wall, by its spans along and up, thinning out to a ragged edge at the top and sides. */
  function addClimber(wall, [from, to], [low, high], color = 0x47602f) {
    const count = Math.max(4, Math.round((to - from) / 0.45));
    const topAt = (i) => {
      const edge = Math.min(1, (Math.min(i, count - i) / count) * 5 + 0.25);
      return lerp(low, high, edge * (0.72 + 0.28 * Math.sin(i * 2.7) * Math.cos(i * 1.3)));
    };
    for (let i = 0; i < count; i++) {
      const [s0, s1] = [i, i + 1].map((step) => from + ((to - from) * step) / count);
      const leaves = [
        [s0, low],
        [s1, low],
        [s1, topAt(i + 1)],
        [s0, topAt(i)],
      ];
      clad(wall, leaves, surfaces.foliage, color, 0.1 + (i % 3) * 0.03);
    }
  }

  /** Grow ivy and climbers on the walls that show them in the photographs, and on a few of the plainer ones. */
  function addClimbers() {
    const chalet = createFrame([-423.4, -1627.3], [9.2, -2]);
    addClimber(createWall(chalet, [0, 0], [9.4, 0]), [8, 9.4], [0, 2.9]);
    addClimber(createWall(chalet, [9.4, 0], [9.4, 14.5]), [0, 7], [0, 2.4], 0x51692f);
    const balcony = createFrame([-441.2, -1619.8], [1, -0.06]);
    addClimber(createWall(balcony, [0, 13], [0, 0]), [6, 13], [0, 4.6]);
    addClimber(createWall(balcony, [0, 0], [8.8, 0]), [0, 1], [0, 3.6], 0x5b7436);
    const lopsided = createFrame([-485.8, -1606.2], [0.91, -0.41]);
    addClimber(createWall(lopsided, [0, 0], [11.4, 0]), [0, 1.5], [0, 1.9], 0x51692f);
    const { frame, width, depth } = BOATHOUSE;
    addClimber(createWall(frame, [0, depth], [0, 0]), [2.4, depth], [0, 3.2]);
    addClimber(createWall(frame, [width, 0], [width, depth]), [5.6, depth], [0, 2.8], 0x3d5429);
    const [, gardens] = wallsAlong(HAM_WALLS.gardens);
    addClimber(gardens, [27.5, 34], [-2.2, -0.7], 0x3d5429);
    addClimber(gardens, [36.5, 42], [-1.9, -0.75], 0x51692f);
    const [cabinWall] = wallsAlong(HAM_WALLS.gardens);
    addClimber(cabinWall, [13, 21], [-2.1, -0.75], 0x3d5429);
  }

  /** List the walls round a mapped outline, facing out. */
  function wallsRound(outline) {
    const area = outline.reduce((sum, [x, z], i) => {
      const [nextX, nextZ] = outline[(i + 1) % outline.length];
      return sum + x * nextZ - nextX * z;
    }, 0);
    const loop = area > 0 ? [...outline].reverse() : outline;
    return wallsAlong([...loop, loop[0]]);
  }

  /**
   * Refit the block of flats behind the boathouse, which is one of the ordinary mapped ones, over its own walls: brick below, two white
   * floors above, wide windows, and white balconies along its longer sides.
   */
  function addFlats() {
    const STOREY = 2.9;
    const { outline, floors } = FLATS;
    const top = floors * STOREY;
    const brickTop = (floors - 2) * STOREY + 0.2;
    for (const wall of wallsRound(outline)) {
      const { length } = wall;
      const span = [-0.2, length + 0.2];
      addBar(wall, span, [-0.2, brickTop], [-0.1, 0.2], 0xa4664a, surfaces.brick);
      addBar(wall, span, [brickTop, top + 0.7], [-0.1, 0.2], 0xeceae4, surfaces.render);
      addBar(wall, span, [top + 0.7, top + 0.84], [-0.3, 0.28], 0x8b9094);
      if (length < 4) continue;
      const bays = Math.max(1, Math.round(length / 4.2));
      for (let floor = 0; floor < floors; floor++)
        for (let bay = 0; bay < bays; bay++) {
          const s = ((bay + 0.5) * length) / bays - 1.3;
          const foot = floor * STOREY;
          const isBalcony = floor > 0 && length > 9 && bay % 2 === 0;
          const window = isBalcony ? [s, foot + 0.15, 2.6, 2.2] : [s, foot + 0.9, 2.6, 1.4];
          addPatch(wall, window, surfaces.plain, WHITE, 0.22);
          const [left, sill, wide, tall] = window;
          for (const pane of [0, 1])
            addPatch(
              wall,
              [left + 0.08 + (pane * wide) / 2, sill + 0.08, wide / 2 - 0.16, tall - 0.16],
              surfaces.plain,
              0x4d5c64,
              0.25,
            );
          if (!isBalcony) continue;
          addBar(wall, [s - 0.5, s + 3.1], [foot - 0.1, foot + 0.06], [0.2, 1.5], WHITE);
          addBar(wall, [s - 0.5, s + 3.1], [foot + 0.06, foot + 1], [1.42, 1.48], 0xc9d3d6);
          addBar(wall, [s - 0.5, s + 3.1], [foot + 1, foot + 1.07], [1.38, 1.52], WHITE);
        }
    }
  }

  /** Refit the river front of the long flats across the water behind the wild tip: brick with white bands and rows of white windows. */
  function addBandedTerrace() {
    const { river, floors } = BANDED_TERRACE;
    const STOREY = 2.9;
    for (const wall of wallsAlong(river)) {
      const { length } = wall;
      const top = floors * STOREY;
      addBar(wall, [-0.1, length + 0.1], [-0.2, top + 0.5], [-0.1, 1.65], 0x9a6a50, surfaces.brick);
      for (let floor = 1; floor <= floors; floor++) {
        const low = floor * STOREY - 0.35;
        addBar(wall, [-0.15, length + 0.15], [low, low + 0.85], [1.6, 1.8], WHITE);
      }
      const bays = Math.round(length / 3.6);
      for (let floor = 0; floor < floors; floor++)
        for (let bay = 0; bay < bays; bay++) {
          const s = ((bay + 0.5) * length) / bays - 1.1;
          addPatch(wall, [s, floor * STOREY + 0.75, 2.2, 1.5], surfaces.plain, WHITE, 1.68);
          addPatch(wall, [s + 0.1, floor * STOREY + 0.85, 2, 1.3], surfaces.plain, 0x46555d, 1.71);
        }
    }
  }

  addBoathouse();
  addShed();
  addLanternBungalow();
  addLowHouse();
  addGlazedChalet();
  addSlateHouse();
  addBalconyHouse();
  addCabin();
  addLopsidedHouse();
  addPorchBungalow();
  addWaterside();
  addDockBridge();
  addClimbers();
  addFlats();
  addBandedTerrace();
};

/** The loose things on that side of the island, and where nothing grows there by itself. */
WeirPool.eelPieHamSide = (() => {
  const { world, util, houseboats, pontoons, eelPieMoorings } = WeirPool;
  const { boxAt, rodBetween, gangwayParts } = util;
  const { ground: GROUND } = world.LEVELS;
  const [RUST, WHITE, TARPAULIN] = [0x7a4a30, 0xeceee9, 0x2f6fb0];

  /** Turn a boat's or thing's parts and put them at a place and height. */
  const placed = (parts, { x, z, angle }, y) =>
    parts.map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(x, y, z),
      color,
    }));

  /** Haul the rusty flat hull half out of the water in the gap past the boathouse. */
  function rustyHullParts() {
    const { length } = eelPieMoorings.RUSTY_HULL;
    const parts = [
      { geometry: boxAt(3.2, 0.9, length, 0, 0, 0), color: RUST },
      { geometry: boxAt(3.3, 0.1, length + 0.1, 0, 0.48, 0), color: 0x5d3a28 },
      { geometry: boxAt(2.8, 0.06, length - 0.6, 0, 0.52, 0), color: 0x8a6b52 },
      ...[-1, 1].map((side) => ({
        geometry: boxAt(0.1, 0.22, length, side * 1.55, 0.6, 0),
        color: 0x935a38,
      })),
    ].map(({ geometry, color }) => ({ geometry: geometry.rotateX(-0.2), color }));
    return placed(parts, eelPieMoorings.RUSTY_HULL, 0.75);
  }

  /** Lay up boats ashore about the shed, one of them under a blue sheet. */
  function boatsAshoreParts() {
    const white = { kind: "covered", length: 7.4, color: 0xe7e6df, roof: 0xb9bdbb };
    const sheeted = { kind: "covered", length: 5.6, color: 0x5b6063, roof: TARPAULIN };
    return [
      ...placed(houseboats.partsOf(white), { x: -350.5, z: -1658.5, angle: 0.35 }, GROUND + 0.9),
      ...placed(houseboats.partsOf(sheeted), { x: -354.6, z: -1658.8, angle: 0.3 }, GROUND + 0.7),
      ...[
        [-350.5, -1658.5],
        [-354.6, -1658.8],
      ].map(([x, z]) => ({ geometry: boxAt(1.6, 0.7, 2.4, x, GROUND + 0.35, z), color: 0x4d4136 })),
    ];
  }

  /** Build the two small pontoons, each with a ramp to the bank: a plain one by the boathouse, and one with white rails by the dock. */
  function pontoonAndRampParts() {
    const { HAM_PONTOONS, HAM_PONTOON_HALF } = eelPieMoorings;
    const { boathouse, dock } = HAM_PONTOONS;
    const deck = pontoons.DECK_HEIGHT + 0.08;
    const ramp = (from, to, options) =>
      gangwayParts([from[0], deck, from[1]], [to[0], GROUND + 0.05, to[1]], options);
    return [
      ...[boathouse, dock].flatMap((line) => pontoons.pontoonAlong(line, HAM_PONTOON_HALF)),
      ...ramp(boathouse[1], [-379.6, -1635], {
        width: 1.3,
        railColor: 0x9b9184,
        isLatticed: false,
      }),
      ...ramp(dock[1], [-460.4, -1604.4], { width: 1.2, railColor: WHITE }),
    ];
  }

  /** Stand the rust-stained timber block at the barge's downstream end. */
  function mooringBlockParts() {
    const [x, z] = eelPieMoorings.HAM_BLOCK;
    return [-0.5, 0, 0.5].map((along) => ({
      geometry: rodBetween([x + along, -3, z], [x + along, 1.5, z], 0.24, 6),
      color: 0x7c4f33,
    }));
  }

  /** Ground about there that nothing grows on by itself: the wild tip, which is planted by hand, and the gardens along the water. */
  const BUILT_OVER = [
    [
      [-570, -1549],
      [-552, -1550],
      [-512, -1570],
      [-512, -1601],
      [-518, -1617],
      [-532, -1622],
    ],
    [
      [-512, -1570],
      [-496, -1580],
      [-470, -1592],
      [-414, -1613],
      [-372, -1629],
      [-336, -1643],
      [-336, -1662],
      [-346, -1662],
      [-374, -1645],
      [-400, -1636],
      [-414, -1634],
      [-440, -1623],
      [-480, -1611],
      [-512, -1601],
    ],
  ];

  /** List all of the loose things as parts to merge. */
  const listParts = () => [
    ...rustyHullParts(),
    ...boatsAshoreParts(),
    ...pontoonAndRampParts(),
    ...mooringBlockParts(),
  ];

  return { BUILT_OVER, listParts };
})();
