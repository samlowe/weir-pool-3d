/*
 * The two yacht clubs by Eel Pie Island: the Richmond Yacht Club, whose clubhouse looks over a lawn to the Ham side of the river, and the
 * Twickenham Yacht Club in the old boathouse of York House on the bank across from the island. Footprints are from OpenStreetMap. The
 * fronts are after a photograph of each, and heights are judged by eye from those; what they do not show is a plain guess.
 */

/** Ids in OpenStreetMap of the buildings that this file builds. */
WeirPool.EEL_PIE_CLUB_IDS = [506025256, 966774721, 893021805];

/**
 * Build the yacht clubs, and the white house further down the bank.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieClubs = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addPanel } = kit;
  const { addMass, addBar, addOpening, addGabledRange, addBrace, addSign, addDeck } = kit;
  const { crownOf, addVault, addTallPanes } = kit;
  const [CLUB_BRICK, CEDAR, GLASS, DARK] = [0x91614a, 0xa8714a, 0x3c4c52, 0x15181a];
  const [CREAM, PEBBLEDASH, WARM_TILE, COPPER] = [0xeee9d8, 0x7d7263, 0xb5714f, 0x9fd0b4];

  /** List the corners of a ring on a wall, as short quads, by its middle and outer and inner radius. */
  function ringOf([s, y], outer, inner, count = 14) {
    const at = (radius, i) => [
      s + Math.cos((i / count) * Math.PI * 2) * radius,
      y + Math.sin((i / count) * Math.PI * 2) * radius,
    ];
    return Array.from({ length: count }, (_, i) => [
      at(outer, i),
      at(outer, i + 1),
      at(inner, i + 1),
      at(inner, i),
    ]);
  }

  /** Hang a lifebuoy on a wall. */
  const addLifebuoy = (wall, place) =>
    ringOf(place, 0.38, 0.22, 12).forEach((quad, i) =>
      clad(wall, quad, surfaces.plain, i % 3 ? COLOR.white : 0xd2602c, 0.04),
    );

  /**
   * Build the Richmond Yacht Club: a long low brick clubhouse with a stepped parapet over its glazed front, and a raised timber veranda
   * under a flat white canopy, on brick piers.
   */
  function addRichmondClub() {
    const frame = createFrame([-224.8, -1716.7], [0.8, -0.6]);
    const [floor, canopy] = [0.75, 3.35];
    const body = [2.15, 11, 2, 20.4];
    addMass(frame, body, [0, 3.6], surfaces.brick, CLUB_BRICK, 0x4a4a48);
    const { front, left, right } = wallsOf(frame, body);
    const wide = front.length;
    cladStrip(front, [floor, canopy], surfaces.timber, CEDAR, 0.03);
    clad(
      front,
      [
        [1.6, floor],
        [wide - 0.9, floor],
        [wide - 0.9, 3],
        [1.6, 3],
      ],
      surfaces.plain,
      GLASS,
      0.05,
    );
    for (const s of [1.6, 3.1, 6.6, wide - 0.9])
      addBar(front, [s - 0.05, s + 0.05], [floor, 3.05], [0.04, 0.12], COLOR.white);
    addBar(front, [1.55, wide - 0.85], [2.98, 3.08], [0.04, 0.12], COLOR.white);
    for (const [from, to, top] of [
      [-0.3, wide + 0.3, 4.1],
      [0.5, wide - 0.5, 4.75],
      [2.4, wide - 2.4, 5.3],
    ]) {
      addBar(front, [from, to], [canopy, top], [-0.3, 0.06], CLUB_BRICK, surfaces.brick);
      addBar(front, [from - 0.06, to + 0.06], [top, top + 0.07], [-0.36, 0.12], 0x4d4844);
    }
    addSign(front, [2.7, 4.6, wide - 5.4, 0.56], "Richmond Yacht Club", {
      board: "#2b4c8c",
      ink: "#f2f2ee",
      font: "500 SIZE Helvetica, Arial, sans-serif",
    });
    for (const quad of ringOf([wide / 2, 4.02], 0.42, 0.34))
      clad(front, quad, surfaces.plain, COLOR.white, 0.1);
    clad(
      front,
      ringOf([wide / 2, 4.02], 0.35, 0.1).map(([corner]) => corner),
      surfaces.plain,
      GLASS,
      0.09,
    );
    for (const wall of [left, right])
      for (const s of [4, 9, 14]) addOpening(wall, "casement", [s, 1.5, 1, 1.1]);
    addVeranda(frame, floor, canopy);
  }

  /** Build the veranda round the front and one side of the Richmond Yacht Club, its canopy, rails and steps down to the lawn. */
  function addVeranda(frame, floor, canopy) {
    for (const rect of [
      [0, 11, 0, 2],
      [0, 2.15, 2, 9],
    ])
      addMass(frame, rect, [floor - 0.22, floor], surfaces.timber, 0x8a7a66, 0x9a8f80);
    addMass(
      frame,
      [-0.2, 11.2, -0.25, 2.1],
      [canopy, canopy + 0.3],
      surfaces.plain,
      COLOR.white,
      0x55534e,
    );
    for (const u of [0.35, 3.6, 7.2, 10.65])
      addMass(frame, [u - 0.35, u + 0.35, 0.1, 0.6], [-0.1, floor - 0.2], surfaces.brick, 0x9d5c49);
    const skirt = createWall(frame, [0, 0.12], [11, 0.12]);
    for (let s = 0.1; s < 10.8; s += 0.32) {
      addBrace(skirt, [s, 0], [s + 0.5, floor - 0.22], COLOR.white, 0.03);
      addBrace(skirt, [s + 0.5, 0], [s, floor - 0.22], COLOR.white, 0.03);
    }
    const edge = createWall(frame, [0, 0.06], [11, 0.06]);
    for (const u of [0.1, 3.1, 6.6, 8.9, 10.9])
      addBar(edge, [u - 0.04, u + 0.04], [floor, canopy], [-0.08, 0], COLOR.white);
    for (const [from, to] of [
      [0.1, 6.6],
      [8.9, 10.9],
    ]) {
      addBar(edge, [from, to], [floor + 0.95, floor + 1.03], [-0.08, 0.02], 0x7d5532);
      for (let s = from + 1; s < to; s += 1.5)
        addBar(edge, [s - 0.02, s + 0.02], [floor, floor + 0.95], [-0.05, -0.01], COLOR.white);
    }
    addLifebuoy(edge, [1.9, floor + 0.55]);
    addLifebuoy(edge, [4.9, floor + 0.55]);
    addLifebuoy(edge, [9.9, floor + 0.6]);
    addMass(frame, [-0.02, 0.06, 0, 9], [floor + 0.95, floor + 1.02], surfaces.plain, 0x7d5532);
    for (let step = 0; step < 4; step++)
      addMass(
        frame,
        [6.9, 8.6, -0.32 * (step + 1), -0.32 * step],
        [floor - 0.2 * (step + 1), floor - 0.2 * (step + 1) + 0.06],
        surfaces.timber,
        0x8a7a66,
      );
    for (const u of [6.8, 8.7]) {
      const side = createWall(frame, [u, 0], [u, -1.4]);
      addBrace(side, [0, floor + 0.95], [1.35, 0.85], COLOR.white, 0.08);
      for (const s of [0.05, 1.35])
        addBar(side, [s - 0.06, s + 0.06], [0, s ? 0.95 : 1.7], [-0.06, 0.06], COLOR.white);
    }
  }

  /**
   * Build the Twickenham Yacht Club: a timbered gable over the river, on a brick arch, with a deck on a steel edge in front, and under
   * that the dark mouth of the old wet dock. A lower tiled range beside it has a white lantern with a copper dome.
   */
  function addTwickenhamClub() {
    const frame = createFrame([-165.6, -1860.8], [8.6, -0.2]);
    const [width, eaves, ridge] = [8.6, 3.9, 8.7];
    const lower = { from: -5.2, width: 5.4, front: 7, depth: 16, eaves: 3.4, ridge: 5.9 };
    addGabledRange(frame, {
      ...lower,
      surface: surfaces.brick,
      color: CLUB_BRICK,
      roof: WARM_TILE,
    });
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth: 18.5,
      eaves,
      ridge,
      surface: surfaces.brick,
      color: CLUB_BRICK,
      roof: WARM_TILE,
      trim: COLOR.white,
      isOpenInFront: true,
    });
    addMass(frame, [3.7, 4.9, 15.2, 16.4], [6.7, 9.8], surfaces.brick, 0x9d5c49);
    const gable = createWall(frame, [0, 0], [width, 0]);
    addArchedPorch(frame, gable);
    addTimberedGable(gable, { width, eaves, ridge });
    addMass(
      frame,
      [width / 2 - 0.06, width / 2 + 0.06, -0.62, -0.5],
      [6.2, 12.4],
      surfaces.plain,
      COLOR.white,
    );
    addLantern(frame, [-1.3, 9.6], 5.3);
    addClubDeck(frame);
  }

  /** Height of the brick piers either side of the Twickenham Yacht Club's arch. */
  const PIER_TOP = 2.95;

  /** Build the Twickenham Yacht Club's lower front: a shallow arch between brick piers, with glazed doors set back in its shade. */
  function addArchedPorch(frame, wall) {
    const [width, depth, pier, half] = [wall.length, 1.5, 1.15, 2.9];
    const middle = width / 2;
    const crown = crownOf(middle, 1.75, half, 0.7);
    const upright = ([s0, s1], surface, color) =>
      clad(
        wall,
        [
          [s0, 0],
          [s1, 0],
          [s1, PIER_TOP],
          [s0, PIER_TOP],
        ],
        surface,
        color,
      );
    upright([0, pier], surfaces.brick, 0xb0694f);
    upright([width - pier, width], surfaces.brick, 0xb0694f);
    upright([pier, middle - half], surfaces.render, CREAM);
    upright([middle + half, width - pier], surfaces.render, CREAM);
    crown.slice(1).forEach(([s1, y1], i) => {
      const [s0, y0] = crown[i];
      const above = [
        [s1, y1],
        [s0, y0],
        [s0, PIER_TOP],
        [s1, PIER_TOP],
      ];
      clad(wall, above, surfaces.render, CREAM);
    });
    addVault(frame, crown, [0, depth], surfaces.plain, 0x6d5c4c);
    const [left, right] = [middle - half, middle + half];
    cladStrip(createWall(frame, [left, 0], [left, depth]), [0, 1.8], surfaces.render, 0x9a9182);
    cladStrip(createWall(frame, [right, depth], [right, 0]), [0, 1.8], surfaces.render, 0x9a9182);
    const inner = createWall(frame, [left, depth], [right, depth]);
    cladStrip(inner, [0, 2.6], surfaces.plain, 0x3a342e);
    addTallPanes(inner, [0.5, 0.05, inner.length - 1, 1.95], 6, 0x8d8a82);
    const floor = [
      [left, 0],
      [right, 0],
      [right, depth],
      [left, depth],
    ];
    addDeck(frame, floor, 0.01, 0x8a8074);
  }

  /** Dress the Twickenham Yacht Club's gable: cream timbers over dark pebbledash, a band of windows, and the name board below it. */
  function addTimberedGable(wall, { width, eaves, ridge }) {
    const middle = width / 2;
    const headAt = (s) => eaves + ((ridge - eaves) * (middle - Math.abs(s - middle))) / middle;
    clad(
      wall,
      [
        [0, PIER_TOP],
        [width, PIER_TOP],
        [width, eaves],
        [middle, ridge],
        [0, eaves],
      ],
      surfaces.render,
      PEBBLEDASH,
    );
    const beam = ([s0, s1], [low, high]) =>
      addBar(wall, [s0, s1], [low, high], [-0.02, 0.05], CREAM);
    const [band, sill, head] = [3.35, 4.4, 6.2];
    beam([0, width], [PIER_TOP, band]);
    beam([0.75, width - 0.75], [4.4, 4.58]);
    beam([2.4, width - 2.4], [head, head + 0.32]);
    for (const s of [0.13, 1.2, 2.22])
      for (const place of [s, width - s])
        beam([place - 0.12, place + 0.12], [band, headAt(s - 0.12) - 0.05]);
    for (const s of [2.95, 3.6, middle])
      for (const place of s === middle ? [s] : [s, width - s])
        beam([place - 0.1, place + 0.1], [head, headAt(s - 0.1) - 0.05]);
    addTallPanes(wall, [2.4, sill + 0.1, width - 4.8, head - sill - 0.15], 4);
    addNameBoard(wall, [middle - 1.9, 2.3, 3.8, 1.95]);
  }

  /** Hang the Twickenham Yacht Club's name board, white in a thin blue frame, over the top of its arch. */
  function addNameBoard(wall, [from, bottom, width, height]) {
    const BLUE = 0x3f6fa3;
    const edge = 0.05;
    const [to, top] = [from + width, bottom + height];
    addSign(wall, [from, bottom, width, height], "TWICKENHAM\nYACHT CLUB", {
      board: "#f2f4f3",
      ink: "#2f5f98",
      font: "700 SIZE Georgia, serif",
    });
    for (const [across, tall] of [
      [
        [from - edge, to + edge],
        [bottom - edge, bottom],
      ],
      [
        [from - edge, to + edge],
        [top, top + edge],
      ],
      [
        [from - edge, from],
        [bottom, top],
      ],
      [
        [to, to + edge],
        [bottom, top],
      ],
    ])
      addBar(wall, across, tall, [0, 0.09], BLUE);
  }

  /** Stand an eight-sided lantern on a roof, white with tall lights, a leaded foot and a copper dome. */
  function addLantern(frame, [u, v], foot) {
    const ringAt = (radius, y) =>
      Array.from({ length: 8 }, (_, i) => {
        const angle = ((i + 0.5) / 8) * Math.PI * 2;
        return frame.at(u + Math.cos(angle) * radius, y, v + Math.sin(angle) * radius);
      });
    const level = (offset) => foot + offset;
    for (const [[low, lowY], [high, highY], color] of [
      [[1.15, 0], [0.95, 0.7], 0x767a7c],
      [[0.9, 0.7], [0.9, 2.1], COLOR.white],
      [[0.94, 0.95], [0.94, 1.9], 0x5a6b72],
      [[1.2, 2.1], [1.05, 2.35], COPPER],
      [[1.05, 2.35], [0.66, 2.8], COPPER],
      [[0.66, 2.8], [0.08, 3.05], COPPER],
      [[0.08, 3.05], [0.04, 3.4], COPPER],
    ]) {
      const [from, to] = [ringAt(low, level(lowY)), ringAt(high, level(highY))];
      from.forEach((corner, i) => {
        const next = (i + 1) % 8;
        const quad = [corner, from[next], to[next], to[i]];
        const isLight = color === 0x5a6b72;
        const inset = (a, b, share) => a.map((value, k) => value + (b[k] - value) * share);
        const pane = [
          inset(quad[0], quad[1], 0.16),
          inset(quad[1], quad[0], 0.16),
          inset(quad[2], quad[3], 0.16),
          inset(quad[3], quad[2], 0.16),
        ];
        const uvs = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
        addPanel(surfaces.plain, isLight ? pane : quad, uvs, color);
      });
    }
  }

  /** Lay the deck over the river before the Twickenham Yacht Club, with clear panels between its posts, and shade the dock under it. */
  function addClubDeck(frame) {
    const rect = [-0.9, 9.4, -4, 0];
    addMass(frame, rect, [-0.28, 0], surfaces.plain, 0x7f8b93, 0x9a8f80);
    const posts = createWall(frame, [-0.9, -3.95], [9.4, -3.95]);
    for (let s = 0.1; s <= posts.length; s += 1.25) {
      addBar(posts, [s - 0.12, s + 0.12], [-0.02, 1.15], [-0.1, 0.02], 0xb4aa9b, surfaces.timber);
    }
    for (const line of [posts, createWall(frame, [-0.9, 0], [-0.9, -3.95])])
      addBar(line, [0, line.length], [1.12, 1.18], [-0.09, 0.03], 0x8e9698);
    for (const line of [posts, createWall(frame, [9.4, -3.95], [9.4, 0])])
      for (const y of [0.25, 0.7])
        addBar(line, [0, line.length], [y, y + 0.02], [-0.04, -0.02], 0x9fb2b8);
    const mouth = createWall(frame, [-0.6, -0.9], [10.7, -0.9]);
    cladStrip(mouth, [-4, -0.28], surfaces.render, 0x5d5a50);
    clad(
      mouth,
      [
        [1, -4],
        [7.9, -4],
        [7.9, -0.32],
        [1, -0.32],
      ],
      surfaces.plain,
      DARK,
      0.03,
    );
    for (const u of [-0.6, 10.7]) {
      const cheek =
        u < 0
          ? [
              [u, 1.4],
              [u, -0.9],
            ]
          : [
              [u, -0.9],
              [u, 1.4],
            ];
      cladStrip(createWall(frame, ...cheek), [-4, 0], surfaces.render, 0x5d5a50);
    }
    for (const u of [1, 4.2, 7.6])
      addMass(frame, [u - 0.12, u + 0.12, -3.9, -0.9], [-0.55, -0.28], surfaces.timber, 0x6c5b49);
  }

  /**
   * Build the low white house with a black timbered gable and red roof that a photograph shows down the bank from the Twickenham Yacht
   * Club. It is not in the map data: it stands here by the landing stages that are, behind its hedge, and its size is a guess.
   */
  function addTimberedHouse() {
    const frame = createFrame([8, -1845], [1, -0.13]);
    const across = createFrame([21, -1846.4], [-0.13, -1]);
    const RED_TILE = 0xb06a52;
    addGabledRange(across, {
      from: 0.4,
      width: 5.6,
      front: 0,
      depth: 14,
      eaves: 2.5,
      ridge: 5,
      roof: RED_TILE,
    });
    const shape = { from: 0, width: 6, front: -0.6, depth: 8, eaves: 2.6, ridge: 5.6 };
    addGabledRange(frame, { ...shape, roof: RED_TILE });
    const wall = createWall(frame, [0, -0.6], [6, -0.6]);
    addBar(wall, [0, 6], [2.5, 2.68], [0, 0.06], COLOR.black);
    for (let s = 0.75; s < 5.6; s += 0.75)
      addBrace(wall, [s, 2.6], [s, 5.4 - Math.abs(s - 3)], COLOR.black, 0.16);
    addOpening(wall, "casement", [0.7, 0.8, 1.8, 1.3]);
    addOpening(wall, "casement", [3.5, 0.8, 1.8, 1.3]);
    addMass(frame, [2.7, 3.3, 5, 5.6], [5, 6.8], surfaces.render, COLOR.white, 0x9d5c49);
    kit.addHedge(frame, [-20, 14], [-5.2, -3.8], 1.9, COLOR.box);
  }

  addRichmondClub();
  addTwickenhamClub();
  addTimberedHouse();
};
