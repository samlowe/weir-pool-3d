/*
 * Marble Hill House over its lawn, after a photograph from the riverside path: a white villa of five bays and three floors, the middle
 * three bays forward under a pediment, with a slate roof, two dormers and white chimneys. It stands on its outline in OpenStreetMap, and
 * heights are scaled from its width. Its sides are taken to be plainer versions of the front, and its back, out of sight, is left blank.
 */

/** Where the house stands: the left end of its river front as seen from there, the way to its right, and its width and depth. */
WeirPool.MARBLE_HILL_PLOT = {
  origin: [456.6, -2155],
  right: [20.1, -9],
  width: 22,
  depth: 13.9,
};

/**
 * Build Marble Hill House.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addMarbleHillHouse = (kit) => {
  const { surfaces, createFrame, createWall, wallsOf, clad, addPanel, addDeck, addMass } = kit;
  const { addBar, addPatch, archOf } = kit;
  const { plain } = surfaces;
  const { origin, right, width: WIDTH, depth: DEPTH } = WeirPool.MARBLE_HILL_PLOT;
  const [WHITE, SHADE, STONE] = [0xf6f5f0, 0xd3d2cb, 0xe6e4dc];
  const [GLASS, DARK_GLASS, BLIND, SLATE, LEAD] = [
    0x55606a, 0x3b444c, 0xc4c6c3, 0x3f444e, 0x6c7178,
  ];
  const [EAVES, CROWN] = [12.6, 17.3];
  /** Where the flat middle of the roof is, as [u0, u1, v0, v1]. */
  const ROOF_TOP = [10, 12, 5.9, 8];
  /** The middle bays, which stand forward: where they start and end across the front, and metres that they come out. */
  const MIDDLE = { from: 5.7, to: 16.3, out: 0.5 };
  /** Metres out from a wall to each layer of a window, far enough apart for depth to tell them from one another across the river. */
  const LAYER = { surround: 0.07, glass: 0.12, bars: 0.17 };

  const frame = createFrame(origin, right);

  /** Build a sash window from its middle, foot, width and height, with so many panes across and down. */
  function addSash(wall, [middle, foot, width, height], panes, { glass = GLASS } = {}) {
    const [left, margin] = [middle - width / 2, 0.13];
    const [across, down] = panes;
    const surround = [left - margin, foot - margin, width + margin * 2, height + margin * 2];
    addPatch(wall, surround, plain, SHADE, LAYER.surround);
    addPatch(wall, [left, foot, width, height], plain, glass, LAYER.glass);
    const bar = (from, low, wide, tall) =>
      addPatch(wall, [from - wide / 2, low - tall / 2, wide, tall], plain, WHITE, LAYER.bars);
    for (let i = 1; i < across; i++)
      bar(left + (width * i) / across, foot + height / 2, 0.045, height);
    for (let i = 1; i < down; i++)
      bar(middle, foot + (height * i) / down, width, i * 2 === down ? 0.1 : 0.045);
    addBar(wall, [left - 0.2, left + width + 0.2], [foot - 0.24, foot - 0.1], [0, 0.24], WHITE);
  }

  /** Build a window with a round head from its middle, foot, width and height. */
  function addArchedWindow(wall, [middle, foot, width, height]) {
    clad(wall, archOf(middle, foot - 0.1, width + 0.28, height + 0.24), plain, SHADE, 0.07);
    clad(wall, archOf(middle, foot, width, height), plain, BLIND, LAYER.glass);
    addPatch(wall, [middle - 0.03, foot, 0.06, height], plain, WHITE, LAYER.bars);
    for (const share of [0.33, 0.66])
      addPatch(
        wall,
        [middle - width / 2, foot + height * share, width, 0.05],
        plain,
        WHITE,
        LAYER.bars,
      );
  }

  /** Run a sloping moulding between two [along, height] points on a wall, spanning distances out from it. */
  function addRakingMoulding(wall, from, to, thickness, [inner, outer], color) {
    const raised = ([s, y]) => [s, y + thickness];
    const strip = (points, uvs = points.map(([s, y]) => [s, y])) =>
      addPanel(
        plain,
        points.map(([s, y, out]) => wall.at(s, y, out)),
        uvs,
        color,
      );
    const [top0, top1] = [raised(from), raised(to)];
    strip([
      [...from, outer],
      [...to, outer],
      [...top1, outer],
      [...top0, outer],
    ]);
    strip([
      [...top0, outer],
      [...top1, outer],
      [...top1, inner],
      [...top0, inner],
    ]);
    strip([
      [...from, inner],
      [...to, inner],
      [...to, outer],
      [...from, outer],
    ]);
  }

  /** Run the plinth, the string courses between the ground and first floors, and the cornice along a wall. */
  function addMouldings(wall) {
    const { length } = wall;
    addBar(wall, [-0.05, length + 0.05], [0, 0.55], [0, 0.1], STONE);
    addBar(wall, [-0.1, length + 0.1], [4.15, 4.55], [0, 0.12], WHITE);
    addBar(wall, [-0.16, length + 0.16], [4.72, 4.86], [0, 0.2], WHITE);
    addBar(wall, [-0.24, length + 0.24], [11.85, 12.25], [0, 0.26], SHADE);
    addBar(wall, [-0.55, length + 0.55], [12.25, EAVES + 0.08], [0, 0.6], WHITE);
  }

  /** Build the outer bay at one end of the front: an arched window, a tall one, and a small one, which may be painted shut. */
  function addOuterBay(wall, middle, isBlind) {
    addArchedWindow(wall, [middle, 0.95, 1.25, 2.15]);
    addSash(wall, [middle, 5.1, 1.3, 2.75], [3, 4]);
    addSash(wall, [middle, 9.85, 1.15, 1.25], [3, 2], { glass: isBlind ? BLIND : GLASS });
  }

  /** Build the front door: a round arch with a pale door under a dark fanlight, up two steps. */
  function addDoor(wall, middle) {
    clad(wall, archOf(middle, 0.3, 2.5, 3.35), plain, SHADE, 0.08);
    clad(wall, archOf(middle, 0.3, 1.9, 3), plain, WHITE, 0.13);
    clad(wall, archOf(middle, 0.3, 1.5, 2.75), plain, GLASS, 0.16);
    addPatch(wall, [middle - 0.75, 0.3, 1.5, 2], plain, STONE, 0.2);
    addPatch(wall, [middle - 0.02, 0.3, 0.04, 2], plain, SHADE, 0.24);
    for (const [step, out] of [
      [0.3, 0.7],
      [0.15, 1.1],
    ])
      addBar(wall, [middle - 1.6, middle + 1.6], [0, step], [0, out], STONE);
  }

  /** Cap the middle window of the first floor with a small pediment on brackets. */
  function addHood(wall, middle) {
    const [foot, half] = [8.1, 1.05];
    addBar(wall, [middle - half, middle + half], [foot, foot + 0.14], [0, 0.3], WHITE);
    clad(
      wall,
      [
        [middle - half, foot + 0.14],
        [middle + half, foot + 0.14],
        [middle, foot + 0.6],
      ],
      plain,
      SHADE,
      0.12,
    );
    for (const side of [-1, 1]) {
      const ends = [
        [middle + side * half, foot + 0.12],
        [middle, foot + 0.55],
      ];
      addRakingMoulding(wall, ...(side < 0 ? ends : ends.reverse()), 0.12, [0, 0.3], WHITE);
    }
  }

  /** Build the middle bays, their pediment and the little roof that runs back from it into the main one. */
  function addMiddle() {
    const { from, to, out } = MIDDLE;
    const wall = createWall(frame, [from, -out], [to, -out]);
    const { length } = wall;
    const [half, base, tip] = [length / 2, EAVES + 0.08, 14.75];
    addMass(frame, [from, to, -out, 0.3], [0, EAVES], plain, WHITE);
    addMouldings(wall);
    clad(
      wall,
      [
        [0, base],
        [length, base],
        [half, tip],
      ],
      plain,
      WHITE,
    );
    addRakingMoulding(wall, [-0.6, base - 0.05], [half, tip], 0.34, [0, 0.6], WHITE);
    addRakingMoulding(wall, [half, tip], [length + 0.6, base - 0.05], 0.34, [0, 0.6], WHITE);
    addRakingMoulding(wall, [-0.1, base], [half, tip - 0.2], 0.2, [0, 0.3], SHADE);
    addRakingMoulding(wall, [half, tip - 0.2], [length + 0.1, base], 0.2, [0, 0.3], SHADE);
    const ridge = tip + 0.3;
    const meets = ((ridge - EAVES) / (CROWN - EAVES)) * ROOF_TOP[2];
    for (const side of [-1, 1]) {
      const middle = (from + to) / 2;
      const foot = middle + side * (half + 0.6);
      const corners = [
        frame.at(foot, base + 0.24, -out - 0.55),
        frame.at(middle, ridge, -out - 0.55),
        frame.at(middle, ridge, meets),
        frame.at(foot, base + 0.24, 0.2),
      ];
      addPanel(
        plain,
        side < 0 ? corners.reverse() : corners,
        corners.map((_, i) => [i, i]),
        SLATE,
      );
    }
    const bays = [half - 2.95, half, half + 2.95];
    bays.forEach((middle, i) => {
      if (i === 1) addDoor(wall, middle);
      else addSash(wall, [middle, 1, 1.25, 1.95], [3, 4]);
      addSash(wall, [middle, 5.1, 1.3, 2.75], [3, 4]);
      addSash(wall, [middle, 9.95, 1.05, 1.05], [3, 2], { glass: DARK_GLASS });
    });
    addHood(wall, half);
  }

  /** Raise the main roof's four slopes to a small flat top. */
  function addRoof() {
    const [u0, u1, v0, v1] = ROOF_TOP;
    const over = 0.5;
    const eaves = [
      [-over, -over],
      [WIDTH + over, -over],
      [WIDTH + over, DEPTH + over],
      [-over, DEPTH + over],
    ];
    const top = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ];
    eaves.forEach((corner, i) => {
      const next = (i + 1) % 4;
      const corners = [
        [corner, EAVES + 0.08],
        [eaves[next], EAVES + 0.08],
        [top[next], CROWN],
        [top[i], CROWN],
      ].map(([[u, v], y]) => frame.at(u, y, v));
      addPanel(
        plain,
        corners,
        corners.map(([x, y]) => [x, y]),
        SLATE,
      );
    });
    addDeck(frame, top, CROWN, LEAD);
  }

  /** Stand a white dormer with a round-headed window and a small gable on the front slope, by the middle of its width. */
  function addDormer(middle) {
    const [half, face, back, foot, head, tip] = [0.82, 1.6, 4.9, 13.4, 15.55, 16.1];
    addMass(frame, [middle - half, middle + half, face, back], [foot, head], plain, WHITE);
    const wall = createWall(frame, [middle - half, face], [middle + half, face]);
    clad(
      wall,
      [
        [-0.12, head],
        [half * 2 + 0.12, head],
        [half, tip],
      ],
      plain,
      WHITE,
      0.05,
    );
    clad(wall, archOf(half, foot + 0.65, 1.12, 1.45), plain, SHADE, LAYER.surround);
    clad(wall, archOf(half, foot + 0.7, 0.92, 1.3), plain, DARK_GLASS, LAYER.glass);
    addPatch(wall, [half - 0.03, foot + 0.7, 0.06, 1.3], plain, WHITE, LAYER.bars);
    for (const side of [-1, 1]) {
      const eave = middle + side * (half + 0.12);
      const corners = [
        frame.at(eave, head, face - 0.12),
        frame.at(middle, tip + 0.06, face - 0.12),
        frame.at(middle, tip + 0.06, back),
        frame.at(eave, head, back),
      ];
      addPanel(
        plain,
        side < 0 ? corners.reverse() : corners,
        corners.map((_, i) => [i, i]),
        LEAD,
      );
    }
  }

  /** Raise a broad white chimney with a cap and a row of pots, by the middle of its width. */
  function addStack(middle) {
    const [half, v0, v1, top] = [1, 6.3, 7.5, 18.1];
    addMass(frame, [middle - half, middle + half, v0, v1], [14, top], plain, WHITE);
    addMass(
      frame,
      [middle - half - 0.12, middle + half + 0.12, v0 - 0.12, v1 + 0.12],
      [top - 0.4, top - 0.16],
      plain,
      SHADE,
    );
    for (const aside of [-0.66, 0, 0.66]) {
      const [u, v] = [middle + aside, (v0 + v1) / 2];
      const pot = [u - 0.15, u + 0.15, v - 0.15, v + 0.15];
      addMass(frame, pot, [top, top + 0.45], plain, 0xd9c7ae);
    }
  }

  const walls = wallsOf(frame, [0, WIDTH, 0, DEPTH]);
  addMass(frame, [0, WIDTH, 0, DEPTH], [0, EAVES], plain, WHITE);
  for (const wall of [walls.front, walls.left, walls.right]) addMouldings(wall);
  addOuterBay(walls.front, 3.4, false);
  addOuterBay(walls.front, WIDTH - 3.4, true);
  addMiddle();
  for (const wall of [walls.left, walls.right])
    for (const middle of [2.6, wall.length / 2, wall.length - 2.6]) {
      addSash(wall, [middle, 1, 1.25, 1.95], [2, 2]);
      addSash(wall, [middle, 5.1, 1.3, 2.75], [2, 2]);
      addSash(wall, [middle, 9.95, 1.05, 1.05], [2, 2]);
    }
  addRoof();
  for (const middle of [8.15, 13.85]) addDormer(middle);
  for (const middle of [6.9, 15.1]) addStack(middle);
};
