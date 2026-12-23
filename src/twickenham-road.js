/*
 * The Twickenham Road riverside downstream of the lifeboat slipway: Fairwater House, the black and white house on the bank,
 * Marlow House and Winter House behind it, and the villas beyond.
 */

/** Grounds of the riverside buildings, as [x, z] outlines; the landscape keeps its own trees and bank plants off them. */
WeirPool.TWICKENHAM_ROAD_GROUNDS = {
  fairwaterLawn: [
    [-425.5, -178.7],
    [-429.9, -177.4],
    [-433.2, -181.2],
    [-431.4, -186.4],
    [-450.7, -207.2],
    [-460, -192],
    [-477, -178],
    [-453, -160],
    [-428, -172],
  ],
  winterLawn: [
    [-450.7, -207.2],
    [-458.8, -219.8],
    [-473.6, -238],
    [-488.7, -258],
    [-495.4, -267.2],
    [-513, -252],
    [-519.5, -229],
    [-503.9, -207],
    [-488.4, -183.6],
    [-470, -188],
    [-458, -201],
  ],
};

/**
 * List the trees and shrubs of the riverside gardens, for the landscape to plant with its own foliage.
 * @returns {Array<{species: string, x: number, z: number, y: number, height: number}>} Plants with fixed heights in metres.
 */
WeirPool.twickenhamRoadPlants = () => {
  const { ground } = WeirPool.world.LEVELS;
  const { seededRandom, lerp } = WeirPool.util;
  const random = seededRandom(29);
  const trees = [
    ["willow", -421.6, -174.1, 12.2],
    ["ash", -441, -157, 16],
    ["poplar", -471, -184.5, 9.5],
    ["oak", -484, -181.5, 9],
    ["oak", -497, -165, 15],
    ["ash", -497, -230.5, 5.5],
    ["ash", -532, -236, 13],
    ["ash", -538, -231, 15],
    ["oak", -503, -266, 6],
    ["ash", -532, -272, 12],
  ].map(([species, x, z, height]) => ({ species, x, z, y: ground, height, staysGreen: true }));
  const thickets = [
    [[-449, -192.5], [-456.5, -190.5], 9, 2.6],
    [[-451, -197], [-455.5, -199.5], 5, 2.2],
    [[-460.5, -217.5], [-470, -209], 9, 2.4],
    [[-466, -183.5], [-483, -186], 9, 2.8],
    [[-488, -218], [-499, -211], 8, 2.6],
    [[-497, -238], [-506, -232], 7, 2],
    [[-431, -174.5], [-444, -169.5], 7, 1.4],
    [[-486, -248.5], [-512, -238], 12, 2.4],
  ];
  const shrubs = thickets.flatMap(([[ax, az], [bx, bz], count, size]) =>
    Array.from({ length: count }, (_, i) => {
      const along = i / (count - 1);
      return {
        species: "shrub",
        x: lerp(ax, bx, along) + random() - 0.5,
        z: lerp(az, bz, along) + random() - 0.5,
        y: ground - 0.2,
        height: size * (0.65 + random() * 0.6),
        staysGreen: true,
      };
    }),
  );
  return [...trees, ...shrubs];
};

/**
 * Build the riverside buildings and the hard landscaping of their gardens.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createTwickenhamRoad = () => {
  const GROUND = WeirPool.world.LEVELS.ground;
  const {
    group,
    COLOR,
    surfaces,
    pick,
    addPanel,
    createFrame,
    createWall,
    wallsOf,
    clad,
    addDeck,
    addMass,
    addBar,
    addOpening,
    addRailing,
    addParapet,
    addGabledRange,
    addSlopedRoof,
    addMeshes,
  } = WeirPool.createBuildingKit({ name: "twickenham-road", seed: 47 });

  /** Hang a balcony with a solid parapet on a wall, with glazed doors behind it. */
  function addSolidBalcony(wall, [from, to], floor, reach, color, surface = surfaces.timber) {
    addBar(wall, [from, to], [floor - 0.2, floor], [0, reach], COLOR.concrete);
    addBar(wall, [from, to], [floor - 0.28, floor + 0.95], [reach, reach + 0.14], color, surface);
    for (const [s0, s1] of [
      [from, from + 0.14],
      [to - 0.14, to],
    ])
      addBar(wall, [s0, s1], [floor - 0.28, floor + 0.95], [0, reach], color, surface);
    addOpening(wall, "glazing", [from + 0.3, floor + 0.02, to - from - 0.6, 2.25]);
  }

  /** The river front of Fairwater House starts at its upstream corner; one unit is a metre. */
  const FAIRWATER = createFrame([-447.7, -168.7], [-0.589, -0.808]);

  /**
   * Build Fairwater House from stacked brown brick masses, stepping down to the river and downstream, whose storeys wear dark
   * boarding below a white strip of windows.
   */
  function addFairwaterHouse() {
    const storey = 2.68;
    const masses = [
      {
        rect: [0, 10.5, 0, 28.6],
        storeys: [0, 2],
        sides: { front: "brick", right: "strip", left: "strip" },
      },
      {
        rect: [4.6, 14.5, 9, 28.6],
        storeys: [0, 3],
        sides: { front: "strip", right: "strip", left: "strip" },
      },
      {
        rect: [5.6, 14.5, 12.5, 28.6],
        storeys: [3, 4],
        sides: { front: "strip", right: "strip", left: "strip" },
      },
      {
        rect: [8, 14, 16, 27.5],
        storeys: [4, 5],
        sides: { front: "strip", right: "strip", left: "strip" },
      },
      { rect: [-1.3, 11.6, 28.6, 43.2], storeys: [0, 4], sides: { left: "strip", back: "strip" } },
      { rect: [10.5, 21.4, 28.6, 40.7], storeys: [0, 4], sides: { front: "strip", back: "strip" } },
      { rect: [14, 20, 29.8, 39], storeys: [4, 5], sides: { front: "strip", right: "strip" } },
      {
        rect: [21.4, 30.9, 25.7, 40.7],
        storeys: [0, 2],
        sides: { front: "strip", right: "brick", back: "strip" },
      },
      {
        rect: [21.4, 27.4, 25.7, 40.7],
        storeys: [2, 4],
        sides: { front: "strip", right: "brick", back: "strip" },
      },
    ];
    for (const {
      rect,
      storeys: [first, last],
      sides,
    } of masses) {
      addMass(
        FAIRWATER,
        rect,
        [first * storey, last * storey],
        surfaces.brick,
        COLOR.brownBrick,
        COLOR.gravel,
      );
      addParapet(
        FAIRWATER,
        rect,
        [last * storey - 0.3, last * storey + (last === 5 ? 0.3 : 0.95)],
        COLOR.timber,
      );
      const walls = wallsOf(FAIRWATER, rect);
      for (const [side, skin] of Object.entries(sides)) {
        for (let level = first; level < last; level++) {
          if (skin === "strip")
            addBoardedStorey(walls[side], level * storey, storey, level > first);
          else addPlainWindows(walls[side], level * storey, level === 0 && side === "front");
        }
      }
    }
    addBar(
      createWall(FAIRWATER, [20.6, 28.9], [26.2, 28.9]),
      [0, 5.6],
      [4 * storey, 4 * storey + 1.9],
      [-3, 0],
      COLOR.timber,
      surfaces.timber,
    );
    addBar(
      createWall(FAIRWATER, [9.5, 21], [12.5, 21]),
      [0, 3],
      [5 * storey, 5 * storey + 0.7],
      [-3, 0],
      COLOR.timber,
      surfaces.timber,
    );
    addFairwaterGrounds();
  }

  /** Dress one storey with a proud dark band of boarding and, over it, white panels alternating with windows. */
  function addBoardedStorey(wall, floor, storey, isBanded) {
    const [sill, head] = [floor + 0.95, floor + storey - 0.28];
    if (isBanded)
      addBar(
        wall,
        [0, wall.length],
        [floor - 0.28, sill],
        [0, 0.15],
        COLOR.timber,
        surfaces.timber,
      );
    clad(
      wall,
      [
        [0.25, sill],
        [wall.length - 0.25, sill],
        [wall.length - 0.25, head],
        [0.25, head],
      ],
      surfaces.render,
      COLOR.white,
      0.03,
    );
    const bays = Math.max(1, Math.round(wall.length / 3.1));
    const pitch = (wall.length - 0.5) / bays;
    for (let bay = 0; bay < bays; bay++)
      addOpening(
        wall,
        pick(["casement", "casementCurtained"]),
        [0.45 + bay * pitch, sill + 0.04, pitch * 0.62, head - sill - 0.08],
        0.06,
      );
  }

  /** Set separate windows, or tall garden doors, in a brick storey. */
  function addPlainWindows(wall, floor, hasDoors) {
    const bays = Math.max(2, Math.round(wall.length / 3.4));
    const pitch = wall.length / bays;
    for (let bay = 0; bay < bays; bay++) {
      const centre = (bay + 0.5) * pitch;
      if (hasDoors) addOpening(wall, "doors", [centre - 1.15, floor + 0.05, 2.3, 2.25]);
      else
        addOpening(wall, pick(["casement", "casementCurtained"]), [
          centre - 1,
          floor + 0.95,
          2,
          1.25,
        ]);
    }
  }

  /** Lay the terrace beneath Fairwater House and the low railed wall where its lawn meets the river. */
  function addFairwaterGrounds() {
    addDeck(
      FAIRWATER,
      [
        [-1.5, -3.2],
        [11.5, -3.2],
        [11.5, 0.2],
        [-1.5, 0.2],
      ],
      0.06,
      COLOR.paving,
    );
    addDeck(
      FAIRWATER,
      [
        [12, 22.5],
        [31, 22.5],
        [31, 28.7],
        [12, 28.7],
      ],
      0.06,
      COLOR.paving,
    );
    const gangwayGap = [
      [-436.6, -190.6],
      [-438.9, -193],
    ];
    addRiverRailing([[-432.4, -186.6], gangwayGap[0]]);
    addRiverRailing([gangwayGap[1], [-449.4, -205.1]]);
  }

  /** Run a waist-high dark fence of posts and wires along the top of the river wall, given as world [x, z] points. */
  function addRiverRailing(points) {
    const world = { at: (x, y, z) => [x, GROUND + y, z] };
    for (let i = 1; i < points.length; i++) {
      const wall = createWall(world, points[i - 1], points[i]);
      const posts = Math.max(1, Math.round(wall.length / 2.4));
      for (let post = 0; post <= posts; post++) {
        const s = (post / posts) * wall.length;
        addBar(wall, [s - 0.035, s + 0.035], [0, 1], [-0.035, 0.035], COLOR.black);
      }
      for (const y of [0.5, 0.95])
        addBar(wall, [0, wall.length], [y, y + 0.03], [-0.015, 0.015], COLOR.black);
    }
  }

  /** Axes of the house on the bank: u runs downstream along the river front and v inland. */
  const BANK_HOUSE = createFrame([-452.8, -206], [-4.2, -6.8]);

  /** Find the frame of a wing of the house on the bank that faces upstream, from its inland corner's position on the house's axes. */
  function createUpstreamFrame(u, v) {
    const [x, , z] = BANK_HOUSE.at(u, 0, v);
    return createFrame([x, z], [6.8, -4.2]);
  }

  /** Build the black and white house on the bank: a tall gabled range towards the river and two gabled wings facing upstream. */
  function addBankHouse() {
    const [middleWing, inlandWing] = [createUpstreamFrame(-2, 12), createUpstreamFrame(-5.8, 23.7)];
    addGabledRange(BANK_HOUSE, {
      from: 0,
      width: 8.1,
      front: 1.6,
      depth: 21.2,
      eaves: 5.2,
      ridge: 9.4,
    });
    addGabledRange(middleWing, { from: 0, width: 6.1, front: 0, depth: 6, eaves: 5.2, ridge: 9.4 });
    addGabledRange(inlandWing, {
      from: 0,
      width: 11.7,
      front: 0,
      depth: 9.8,
      eaves: 5.1,
      ridge: 9.3,
    });
    addBoathouseStorey();
    addGlazedLink();
    addBankHouseWindows(middleWing, inlandWing);
    addBankHouseTerrace();
  }

  /** Build the dark brick boathouse storey that juts out below the river gable and carries its railed balcony. */
  function addBoathouseStorey() {
    const rect = [-0.2, 9, -0.7, 3];
    addMass(BANK_HOUSE, rect, [-0.3, 2.7], surfaces.brick, COLOR.darkBrick, COLOR.deck);
    const { front } = wallsOf(BANK_HOUSE, rect);
    addBar(front, [-0.1, front.length + 0.1], [2.62, 2.84], [-0.3, 0.12], COLOR.black);
    addOpening(front, "arch", [3.2, 0.1, 3.2, 1.9]);
    addRailing(
      BANK_HOUSE,
      [
        [-0.1, 1.6],
        [-0.1, -0.6],
        [8.9, -0.6],
        [8.9, 3],
      ],
      2.8,
      COLOR.charcoal,
    );
  }

  /** Build the flat-roofed blue-green glazed rooms beside the boathouse storey. */
  function addGlazedLink() {
    for (const [rect, height] of [
      [[-7.4, 0, 5.2, 12], 2.7],
      [[-2.2, -0.2, 0.8, 5.2], 2.45],
    ]) {
      addMass(BANK_HOUSE, rect, [0, height], surfaces.plain, COLOR.teal);
      const { front, left } = wallsOf(BANK_HOUSE, rect);
      for (const wall of [front, left]) {
        addOpening(wall, "teal", [0.1, 0.1, wall.length - 0.2, height - 0.35]);
        addBar(
          wall,
          [-0.25, wall.length + 0.25],
          [height, height + 0.22],
          [-0.3, 0.3],
          COLOR.charcoal,
        );
      }
    }
  }

  /** Glaze the big river gable and put smaller windows in the wings. */
  function addBankHouseWindows(middleWing, inlandWing) {
    const gable = createWall(BANK_HOUSE, [0, 1.6], [8.1, 1.6]);
    addOpening(gable, "gable", [2.15, 2.85, 3.8, 2.75], 0.06);
    addBar(gable, [2, 6.1], [5.6, 5.72], [0, 0.1], COLOR.offWhite);
    addBar(gable, [0, 8.1], [5.25, 5.31], [0, 0.04], COLOR.offWhite);
    const wing = createWall(middleWing, [0, 0], [6.1, 0]);
    addOpening(wing, "casement", [2, 3.1, 2.1, 1.4]);
    const end = createWall(inlandWing, [0, 0], [11.7, 0]);
    addOpening(end, "casement", [4.8, 5.6, 2, 1.5]);
    for (const from of [1.6, 5, 8.4]) addOpening(end, "sash", [from, 2.9, 1, 1.9]);
    const riverSide = createWall(BANK_HOUSE, [-5.8, 12], [-2, 12]);
    addOpening(riverSide, "glazing", [1.1, 2.85, 2, 2], 0.05);
    const downstream = createWall(BANK_HOUSE, [8.1, 1.6], [8.1, 21.2]);
    for (const from of [3, 7.5, 12, 16])
      for (const floor of [0.9, 3.4]) addOpening(downstream, "casement", [from, floor, 1.8, 1.2]);
  }

  /** Pave the riverside terrace upstream of the boathouse storey and face the wall below it in red brick. */
  function addBankHouseTerrace() {
    const terrace = [
      [-450.3, -206.2],
      [-441.8, -196.3],
      [-447, -192.5],
      [-455.5, -203.2],
    ];
    const world = { at: (x, y, z) => [x, GROUND + y, z] };
    addDeck(world, terrace, 0.07, COLOR.paving);
    const riverWall = createWall(world, [-450.7, -207.2], [-437.6, -192]);
    addBar(riverWall, [0.15, 5.85], [-1.5, -0.05], [0, 0.1], COLOR.redBrick, surfaces.brick);
    const lower = createWall(world, [-460.4, -218.4], [-450.7, -207.2]);
    addBar(lower, [7.4, 11.4], [-1.3, -0.05], [0, 0.1], COLOR.redBrick, surfaces.brick);
  }

  /** Build Marlow House: a white slab between brown brick ends, with dark timber balconies at the corners and a dark fascia. */
  function addMarlowHouse() {
    const frame = createFrame([-488.4, -183.6], [-15.5, -23.4]);
    const [storey, levels, length, depth] = [2.68, 5, 28.1, 15.4];
    const roof = storey * levels;
    addMass(frame, [0, length, 0, depth], [0, roof], surfaces.render, COLOR.white, COLOR.gravel);
    addParapet(frame, [0, length, 0, depth], [roof - 0.35, roof + 0.75], COLOR.timber);
    addMass(frame, [3.5, 8.5, 4, 8], [roof, roof + 1.5], surfaces.brick, COLOR.brownBrick);
    addMass(frame, [18, 23, 5, 9], [roof, roof + 1.3], surfaces.plain, COLOR.concrete);
    const { front, right, back, left } = wallsOf(frame, [0, length, 0, depth]);
    addBrickEnd(left, roof);
    addBrickEnd(right, roof);
    addBar(front, [0, 0.9], [0, roof - 0.35], [0, 0.12], COLOR.brownBrick, surfaces.brick);
    for (let level = 0; level < levels; level++) {
      const floor = level * storey;
      const isTop = level === levels - 1;
      if (isTop)
        for (let s = 1; s < length - 1.5; s += 3.35)
          addOpening(front, "ribbon", [s, floor + 0.65, 3.25, 1.65]);
      else
        for (const s of [7.4, 9.3, 13, 16.6, 18.4, 21])
          addOpening(front, pick(["casement", "casementCurtained"]), [s, floor + 0.95, 1.7, 1.25]);
      for (const s of [2, 6.4, 10.8, 15.2, 19.6, 24])
        addOpening(back, pick(["casement", "casementCurtained"]), [s, floor + 0.95, 2.1, 1.25]);
      if (!level) continue;
      if (!isTop)
        addBar(front, [6.4, 23.2], [floor - 0.12, floor - 0.04], [0, 0.03], COLOR.charcoal);
      addSolidBalcony(front, [0.9, 6], floor, 1.2, COLOR.timber);
      addSolidBalcony(front, [23.4, length + 1.1], floor, 1.2, COLOR.timber);
      addSolidBalcony(right, [0, 4.5], floor, 1.1, COLOR.timber);
      addSolidBalcony(left, [depth - 2.4, depth], floor, 0.8, COLOR.timber);
    }
  }

  /** Face an end wall in brown brick with a white strip of staircase windows. */
  function addBrickEnd(wall, roof) {
    const middle = wall.length / 2;
    for (const [from, to] of [
      [0, middle - 1.2],
      [middle + 1.2, wall.length],
    ])
      addBar(wall, [from, to], [0, roof - 0.35], [0, 0.12], COLOR.brownBrick, surfaces.brick);
    for (let y = 1; y < roof - 2; y += 2.68)
      addOpening(wall, "casement", [middle - 0.9, y, 1.8, 1.3]);
  }

  /** Build Winter House: pale panelled walls stepping back to a dark top storey, with deep dark-fronted balconies over the river. */
  function addWinterHouse() {
    const frame = createFrame([-507.4, -219.2], [-5.3, -8.1]);
    const [storey, plinth] = [2.65, 0.55];
    const height = (level) => plinth + level * storey;
    const masses = [
      { rect: [-2.7, 14.8, 5, 22], levels: [0, 3] },
      { rect: [-2.7, 12.6, 5, 19.5], levels: [3, 4] },
      { rect: [0, 9.7, 0.4, 5], levels: [0, 5] },
      { rect: [2, 10.4, 22, 24.4], levels: [0, 4] },
    ];
    for (const {
      rect,
      levels: [from, to],
    } of masses)
      addMass(
        frame,
        rect,
        [from ? height(from) : 0, height(to)],
        surfaces.render,
        COLOR.offWhite,
        COLOR.gravel,
      );
    addMass(
      frame,
      [-2.2, 11, 5, 14],
      [height(4), height(5)],
      surfaces.plain,
      COLOR.charcoal,
      COLOR.gravel,
    );
    addMass(frame, [3, 9, 6, 11], [height(5), height(5) + 0.7], surfaces.plain, COLOR.charcoal);
    addParapet(
      frame,
      [-2.7, 12.6, 5, 19.5],
      [height(4) - 0.1, height(4) + 0.35],
      COLOR.offWhite,
      surfaces.plain,
    );

    const side = createWall(frame, [-2.7, 22], [-2.7, 5]);
    const nose = createWall(frame, [0, 0.4], [9.7, 0.4]);
    const shoulder = createWall(frame, [9.7, 5], [14.8, 5]);
    const downstream = createWall(frame, [14.8, 5], [14.8, 22]);
    const rear = createWall(frame, [10.4, 24.4], [2, 24.4]);
    const top = createWall(frame, [-2.2, 14], [-2.2, 5]);
    for (let level = 0; level < 5; level++) {
      const floor = height(level);
      if (level < 4)
        for (const s of level < 3 ? [2, 6.6, 12.6] : [6.6, 12.6])
          addOpening(side, "square", [s, floor + 0.9, 1.15, 1.25]);
      if (level < 3)
        for (const s of [2.5, 7, 11.5])
          addOpening(downstream, "casement", [s, floor + 0.9, 1.9, 1.25]);
      if (level < 4)
        for (const s of [1, 5.4]) addOpening(rear, "casement", [s, floor + 0.9, 1.9, 1.25]);
      if (level < 2) addOpening(nose, "square", [1.4, floor + 0.9, 1.3, 1.4]);
      const reachLeft = level < 2 ? 4 : 0.3;
      addSolidBalcony(nose, [reachLeft, 9.9], floor, 1.5, COLOR.charcoal, surfaces.plain);
      if (level < 4)
        addSolidBalcony(
          shoulder,
          [0.1, level < 3 ? 4.2 : 2.8],
          floor,
          1.5,
          COLOR.charcoal,
          surfaces.plain,
        );
    }
    for (const s of [0.5, 3.3, 6.1]) addOpening(top, "glazing", [s, height(4) + 0.35, 2.4, 1.9]);
    for (const wall of [nose, shoulder])
      addBar(
        wall,
        [wall.length - 0.35, wall.length],
        [0, wall === nose ? height(5) : height(3)],
        [-0.2, 0.25],
        COLOR.offWhite,
      );
    addBar(
      nose,
      [-0.35, nose.length + 0.35],
      [height(5), height(5) + 0.3],
      [-4.6, 0.5],
      COLOR.charcoal,
    );
    addWinterGarden();
  }

  /** Lay out the clipped hedges and topiary on the lawn in front of Winter House. */
  function addWinterGarden() {
    const garden = createFrame([-468.5, -227.5], [-15.1, -20]);
    addHedge(garden, [2, 27], [16.5, 18], 1.5, COLOR.yew);
    addHedge(garden, [27, 28.4], [3, 18], 1.6, COLOR.yew);
    for (const [us, vs] of [
      [
        [5, 13],
        [7, 7.9],
      ],
      [
        [5, 5.9],
        [7.9, 13],
      ],
      [
        [12.1, 13],
        [7.9, 13],
      ],
      [
        [16, 24],
        [7, 7.9],
      ],
      [
        [16, 16.9],
        [7.9, 13],
      ],
      [
        [23.1, 24],
        [7.9, 13],
      ],
    ])
      addHedge(garden, us, vs, 0.75, COLOR.box);
    for (const [u, v, radius, color] of [
      [9, 10.6, 1, COLOR.gold],
      [20, 10.6, 1.1, COLOR.gold],
      [3, 13.6, 1.25, COLOR.box],
      [14.5, 14, 1.4, COLOR.gold],
      [18, 14.8, 0.9, 0x9a7a35],
      [25.2, 14, 1.2, COLOR.box],
    ])
      addTopiary(garden.at(u, 0, v), radius, color);
    addHedge(BANK_HOUSE, [10.6, 12], [6, 21], 1.9, COLOR.yew);
  }

  /** Clip a box hedge over a range across and inland. */
  function addHedge(frame, [u0, u1], [v0, v1], height, color) {
    const rect = [u0, u1, v0, v1];
    for (const wall of Object.values(wallsOf(frame, rect)))
      clad(
        wall,
        [
          [0, 0],
          [wall.length, 0],
          [wall.length, height],
          [0, height],
        ],
        surfaces.foliage,
        color,
      );
    addDeck(
      frame,
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
      height,
      color,
      surfaces.foliage,
    );
  }

  /** Clip a round bush at a world position. */
  function addTopiary([x, y, z], radius, color) {
    const { position } = new THREE.IcosahedronGeometry(radius, 2).attributes;
    for (let i = 0; i < position.count; i += 3) {
      const corners = [0, 1, 2].map((k) => [
        x + position.getX(i + k),
        y + radius * 0.75 + position.getY(i + k) * 0.95,
        z + position.getZ(i + k),
      ]);
      addPanel(
        surfaces.foliage,
        corners,
        corners.map(([cx, cy, cz]) => [cx + cz * 0.6, cy + cz * 0.3]),
        color,
      );
    }
  }

  /**
   * Build a Victorian villa: brick storeys with sash windows under a slate mansard with dormers and chimneys.
   * @param {object} frame Its frame.
   * @param {object} villa Its [u0, u1, v0, v1] outline, eaves and roof heights, brick, bays across the front, and chimneys as [u, v].
   */
  function addVilla(frame, { rect, eaves, crown, brick, bays, chimneys }) {
    const [u0, u1] = rect;
    const inset = 1.5;
    addMass(frame, rect, [0, eaves], surfaces.brick, brick);
    addSlopedRoof(frame, rect, { eaves, crown, inset, color: COLOR.slate });
    for (const wall of Object.values(wallsOf(frame, rect))) {
      const { length } = wall;
      const count = Math.max(2, Math.round((length / (u1 - u0)) * bays));
      addBar(wall, [-0.25, length + 0.25], [eaves - 0.3, eaves + 0.05], [-0.1, 0.3], COLOR.stone);
      for (let bay = 0; bay < count; bay++) {
        const centre = ((bay + 0.5) / count) * length;
        for (let floor = 0.9; floor < eaves - 2; floor += 3.2) {
          addOpening(wall, "sash", [centre - 0.55, floor, 1.1, 1.95]);
          addBar(wall, [centre - 0.7, centre + 0.7], [floor - 0.18, floor], [0, 0.14], COLOR.stone);
        }
        if (bay % 2 === 1 && bay < count - 1 && count > 3) continue;
        addBar(
          wall,
          [centre - 0.65, centre + 0.65],
          [eaves + 0.35, eaves + 2],
          [-1.4, -0.1],
          COLOR.offWhite,
        );
        addOpening(wall, "dormer", [centre - 0.55, eaves + 0.45, 1.1, 1.4], -0.07);
      }
    }
    for (const [u, v] of chimneys) {
      addMass(
        frame,
        [u - 1.1, u + 1.1, v - 0.45, v + 0.45],
        [crown - 2, crown + 1.7],
        surfaces.brick,
        brick,
      );
      addMass(
        frame,
        [u - 1.2, u + 1.2, v - 0.55, v + 0.55],
        [crown + 1.5, crown + 1.75],
        surfaces.plain,
        COLOR.stone,
      );
      for (const pot of [-0.75, -0.25, 0.25, 0.75])
        addMass(
          frame,
          [u + pot - 0.13, u + pot + 0.13, v - 0.13, v + 0.13],
          [crown + 1.75, crown + 2.3],
          surfaces.plain,
          COLOR.redBrick,
        );
    }
  }

  /** Build the cream pair of villas at 42 and 44, and the low house at number 40 in front of them. */
  function addVillas() {
    const pair = createFrame([-535.9, -253.3], [-9.5, -11.3]);
    addVilla(pair, {
      rect: [0, 14.8, 0, 15.6],
      eaves: 8,
      crown: 11.2,
      brick: COLOR.creamBrick,
      bays: 4,
      chimneys: [
        [1.8, 9],
        [7.4, 6],
      ],
    });

    const low = createFrame([-509, -251.5], [-6.2, -8.2]);
    for (const [rect, crown, inset] of [
      [[0, 10.3, 0, 12.2], 3.9, 4.2],
      [[10.3, 12.8, 6.1, 13.2], 3.1, 1],
    ]) {
      addMass(low, rect, [0, 2.4], surfaces.brick, COLOR.buffBrick);
      addSlopedRoof(low, rect, { eaves: 2.35, crown, inset, color: COLOR.tile });
    }
    const { front, left } = wallsOf(low, [0, 10.3, 0, 12.2]);
    for (const [wall, starts] of [
      [front, [0.9, 4, 7.1]],
      [left, [1.5, 5, 8.5]],
    ])
      for (const s of starts) addOpening(wall, "doors", [s, 0.1, 2.3, 2]);
    addHedge(createFrame([-492, -259], [-10, -14]), [-1, 13], [9.5, 10.6], 1.1, COLOR.yew);
  }

  addFairwaterHouse();
  addBankHouse();
  addMarlowHouse();
  addWinterHouse();
  addVillas();
  addMeshes();
  return group;
};
