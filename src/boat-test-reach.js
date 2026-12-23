/*
 * The reach where crews are tested on boat handling: the pair of pontoons with a gap between them, the moorings downstream,
 * and the gardens, half-timbered boathouse, Stoney Deep and Kingfisher Lodge behind.
 */

/** The riverside gardens, as an [x, z] outline; the landscape keeps its own trees off them. */
WeirPool.TEST_REACH_GROUNDS = [
  [-532, -318],
  [-567.5, -384.1],
  [-577.3, -401.5],
  [-592.1, -451.2],
  [-597, -500],
  [-622, -500],
  [-622, -385],
  [-600, -365],
  [-580, -330],
  [-560, -312],
];

/**
 * List the trees and shrubs of the gardens, for the landscape to plant with its own foliage.
 * @returns {Array<{species: string, x: number, z: number, y: number, height: number}>} Plants with fixed heights in metres.
 */
WeirPool.testReachPlants = () => {
  const { ground } = WeirPool.world.LEVELS;
  const { seededRandom, lerp } = WeirPool.util;
  const random = seededRandom(61);
  const trees = [
    ["pine", -559.5, -358.1, 19.5],
    ["pine", -551, -343, 18],
    ["oak", -556, -340, 13],
    ["oak", -565.2, -361.5, 12.5],
    ["oak", -574.5, -374.5, 22],
    ["ash", -580, -378, 19],
    ["willow", -567, -375.5, 11.5],
    ["willow", -587, -380, 9],
    ["ash", -577.5, -391.5, 10.5],
    ["oak", -590, -396, 8],
    ["ash", -601, -394, 20],
    ["oak", -607, -401, 6.5],
    ["oak", -611, -408, 6],
    ["oak", -612, -415, 5.5],
    ["oak", -611, -422, 6],
    ["willow", -597, -434.5, 8.5],
    ["ash", -600.5, -443, 11],
    ["ash", -598, -464, 15],
    ["oak", -603, -472, 14],
    ["ash", -606, -483, 13],
    ["oak", -605, -493, 14],
  ].map(([species, x, z, height]) => ({ species, x, z, y: ground, height, staysGreen: true }));
  const thickets = [
    [[-580, -385], [-584, -392], 7, 3, ground],
    [[-579.5, -401.5], [-582, -405], 6, 3.6, ground],
    [[-587.5, -429.5], [-591, -437], 10, 3, ground],
    [[-592.5, -440], [-594, -449.5], 11, 2.6, ground],
    [[-590.6, -441], [-592, -449.5], 12, 2.3, 0.9],
    [[-594.5, -455], [-598.5, -480], 16, 1.9, ground],
    [[-588.5, -352], [-580, -339.5], 7, 1, ground],
  ];
  const shrubs = thickets.flatMap(([[ax, az], [bx, bz], count, size, y]) =>
    Array.from({ length: count }, (_, i) => {
      const along = i / (count - 1);
      return {
        species: "shrub",
        x: lerp(ax, bx, along) + (random() - 0.5) * 0.8,
        z: lerp(az, bz, along) + (random() - 0.5) * 0.8,
        y: y - 0.2,
        height: size * (0.7 + random() * 0.5),
        staysGreen: true,
      };
    }),
  );
  return [...trees, ...shrubs];
};

/**
 * Build the pontoons, gangways and piles of the reach, and the buildings that overlook it.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createBoatTestReach = () => {
  const { LEVELS, TEST_REACH } = WeirPool.world;
  const { boxAt, rodBetween, gangwayParts, mergeParts, lerp } = WeirPool.util;
  const kit = WeirPool.createBuildingKit({ name: "test-reach", seed: 71 });
  const {
    group,
    COLOR,
    surfaces,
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
  } = kit;

  const DECK_HEIGHT = 0.6;
  const FLOAT_COLORS = {
    boards: 0xa8a297,
    gap: 0x5f5a52,
    edge: 0x7a7468,
    float: 0x3f423f,
    cleat: 0x4a5355,
  };
  const GANGWAY_STYLES = {
    white: { railColor: 0xeceee9, deckColor: 0x8b8f8c, isLatticed: true },
    timber: { railColor: 0x8d8674, deckColor: 0x79705f, isLatticed: false },
    red: { railColor: 0x8a5548, deckColor: 0x79584c, isLatticed: false },
    grey: { railColor: 0xa3a69f, deckColor: 0x7d7f79, isLatticed: false },
  };
  const TIMBER = {
    frame: 0x6b4438,
    panel: 0xe6dcc6,
    infill: 0xc9c7bd,
    tile: 0xc4573a,
    boards: 0x7a5a4a,
  };
  const STONEY_BRICK = 0x7d584a;

  /** Build a floating pontoon: planked deck, edge boards, dark floats and cleats along both sides. */
  function pontoonParts({ line: [[ax, az], [bx, bz]], halfWidth }) {
    const length = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
    const angle = Math.atan2(dx, dz);
    const box = (w, h, d, across, y, along, color) => ({
      geometry: boxAt(
        w,
        h,
        d,
        ax + dx * along - dz * across,
        y,
        az + dz * along + dx * across,
        angle,
      ),
      color,
    });
    const parts = [
      box(
        halfWidth * 2 - 0.12,
        0.06,
        length - 0.12,
        0,
        DECK_HEIGHT - 0.05,
        length / 2,
        FLOAT_COLORS.gap,
      ),
    ];
    const planks = Math.round(length / 0.3);
    for (let plank = 0; plank < planks; plank++)
      parts.push(
        box(
          halfWidth * 2 - 0.14,
          0.04,
          length / planks - 0.03,
          0,
          DECK_HEIGHT - 0.01,
          ((plank + 0.5) * length) / planks,
          FLOAT_COLORS.boards,
        ),
      );
    for (const side of [-1, 1])
      parts.push(
        box(
          0.07,
          0.22,
          length,
          side * (halfWidth - 0.035),
          DECK_HEIGHT - 0.1,
          length / 2,
          FLOAT_COLORS.edge,
        ),
      );
    for (const along of [0.035, length - 0.035])
      parts.push(box(halfWidth * 2, 0.22, 0.07, 0, DECK_HEIGHT - 0.1, along, FLOAT_COLORS.edge));
    const floats = Math.max(2, Math.round(length / 2.6));
    for (let float = 0; float < floats; float++)
      parts.push(
        box(
          halfWidth * 2 - 0.2,
          0.6,
          length / floats - 0.35,
          0,
          0.12,
          ((float + 0.5) * length) / floats,
          FLOAT_COLORS.float,
        ),
      );
    for (const side of [-1, 1])
      for (let along = 0.8; along < length; along += 2.8)
        parts.push(
          box(
            0.07,
            0.09,
            0.3,
            side * (halfWidth - 0.16),
            DECK_HEIGHT + 0.05,
            along,
            FLOAT_COLORS.cleat,
          ),
        );
    return parts;
  }

  /** Build a steel mooring pile, weedy at the waterline, with the collar that holds its pontoon. */
  function pileParts({ x, z, height }) {
    const radius = TEST_REACH.pileRadius;
    return [
      { geometry: rodBetween([x, -2, z], [x, height, z], radius, 10), color: 0x77756c },
      { geometry: rodBetween([x, -0.5, z], [x, 0.45, z], radius + 0.006, 10), color: 0x3b3d2c },
      {
        geometry: new THREE.TorusGeometry(radius + 0.07, 0.04, 6, 14)
          .rotateX(Math.PI / 2)
          .translate(x, DECK_HEIGHT, z),
        color: FLOAT_COLORS.cleat,
      },
    ];
  }

  /** Build the little yellow tender tied up at the landing, open and with a small outboard. */
  function tenderParts() {
    const [[sternX, sternZ], [bowX, bowZ]] = TEST_REACH.tender.line;
    const [x, z] = [(sternX + bowX) / 2, (sternZ + bowZ) / 2];
    const outline = [
      [-0.62, -1.4],
      [0.62, -1.4],
      [0.66, 0.3],
      [0.4, 1.2],
      [0, 1.6],
      [-0.4, 1.2],
      [-0.66, 0.3],
    ];
    const slab = (scale, depth, y, color) => ({
      geometry: new THREE.ExtrudeGeometry(
        new THREE.Shape(
          outline.map(([across, along]) => new THREE.Vector2(across * scale, -along * scale)),
        ),
        { depth, bevelEnabled: false },
      )
        .rotateX(-Math.PI / 2)
        .translate(0, y, 0),
      color,
    });
    const parts = [
      slab(1, 0.45, -0.1, 0xd9a93a),
      slab(0.84, 0.01, 0.352, 0x6d5a2e),
      { geometry: boxAt(1.1, 0.05, 0.26, 0, 0.38, -0.3), color: 0xe8d9a8 },
      { geometry: boxAt(0.24, 0.42, 0.3, 0, 0.52, -1.5), color: 0x24282c },
    ];
    for (const { geometry } of parts)
      geometry.rotateY(Math.atan2(bowX - sternX, bowZ - sternZ)).translate(x, 0, z);
    return parts;
  }

  /** Put everything afloat into one mesh, and the lamp globes on their piles into another that glows a little. */
  function addMoorings() {
    const raised = ([x, z], y) => [x, y, z];
    const parts = TEST_REACH.berths.flatMap(({ pontoon, gangway: { top, foot, width, style } }) => [
      ...pontoonParts(pontoon),
      ...gangwayParts(raised(top, LEVELS.ground + 0.16), raised(foot, DECK_HEIGHT + 0.08), {
        width,
        ...GANGWAY_STYLES[style],
      }),
    ]);
    parts.push(...TEST_REACH.piles.flatMap(pileParts), ...tenderParts());
    const moorings = new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
    );
    moorings.name = "test-reach-moorings";
    moorings.castShadow = moorings.receiveShadow = true;
    const globes = TEST_REACH.piles
      .filter(({ isLit }) => isLit)
      .map(({ x, z, height }) => ({
        geometry: new THREE.SphereGeometry(0.24, 14, 10).translate(x, height + 0.2, z),
      }));
    const lamps = new THREE.Mesh(
      mergeParts(globes),
      new THREE.MeshStandardMaterial({
        color: 0xf6f4ea,
        emissive: 0xfff6df,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      }),
    );
    lamps.name = "test-reach-lamps";
    group.add(moorings, lamps);
  }

  /** Fix a straight timber between two [along, height] points on a wall, at any slope. */
  function addBrace(wall, [s0, y0], [s1, y1], color, thickness = 0.13) {
    const length = Math.hypot(s1 - s0, y1 - y0);
    const [across, up] = [
      ((y0 - y1) / length) * (thickness / 2),
      ((s1 - s0) / length) * (thickness / 2),
    ];
    clad(
      wall,
      [
        [s0 - across, y0 - up],
        [s1 - across, y1 - up],
        [s1 + across, y1 + up],
        [s0 + across, y0 + up],
      ],
      surfaces.plain,
      color,
      0.05,
    );
  }

  /** The boathouse stands end-on to the river; u runs downstream along the river wall and v inland. */
  const BOATHOUSE = createFrame([-584.4, -423.1], [-0.32, -0.948]);

  /** Build the boathouse: a red-tiled timber-framed room over boat stores in the river wall, with a boarded balcony along the front. */
  function addBoathouse() {
    const [width, front, depth, eaves, ridge] = [4.2, 0.4, 8.6, 3.5, 5.9];
    addGabledRange(BOATHOUSE, {
      from: 0,
      width,
      front,
      depth,
      eaves,
      ridge,
      color: TIMBER.panel,
      roof: TIMBER.tile,
    });
    const walls = wallsOf(BOATHOUSE, [0, width, front, depth]);
    for (const wall of [walls.left, walls.right]) frameSideWall(wall, eaves);
    frameGable(walls.front, eaves, ridge);
    addBoathouseBalcony(width);
  }

  /** Divide a side wall into bays of pale panels and windows between reddish posts. */
  function frameSideWall(wall, eaves) {
    const bays = 5;
    for (let post = 0; post <= bays; post++) {
      const s = lerp(0.09, wall.length - 0.09, post / bays);
      addBar(wall, [s - 0.09, s + 0.09], [0, eaves], [0, 0.07], TIMBER.frame);
      if (post < bays)
        addOpening(wall, "casement", [s + 0.16, 1.35, wall.length / bays - 0.32, 1.3]);
    }
    for (const y of [0.05, 1.2, 2.72])
      addBar(wall, [0, wall.length], [y, y + 0.14], [0, 0.08], TIMBER.frame);
  }

  /** Frame the river gable in dark timber, with crossed braces in its peak over a row of windows. */
  function frameGable(wall, eaves, ridge) {
    const { length } = wall;
    const middle = length / 2;
    clad(
      wall,
      [
        [0, eaves],
        [length, eaves],
        [middle, ridge],
      ],
      surfaces.plain,
      TIMBER.infill,
      0.03,
    );
    addOpening(wall, "glazing", [0.45, 0.15, length - 0.9, 2.35]);
    for (const s of [0.1, length - 0.1])
      addBar(wall, [s - 0.1, s + 0.1], [0, eaves], [0, 0.09], COLOR.timber);
    addBar(wall, [0, length], [eaves - 0.55, eaves - 0.35], [0, 0.09], COLOR.timber);
    addBar(wall, [0, length], [eaves - 0.05, eaves + 0.12], [0, 0.09], COLOR.timber);
    const slope = (s) => eaves + (ridge - eaves) * (1 - Math.abs(s - middle) / middle);
    for (const s of [0.28, 0.5, 0.72])
      addBrace(wall, [s * length, eaves], [s * length, slope(s * length) - 0.1], COLOR.timber);
    for (const side of [-1, 1]) {
      addBrace(
        wall,
        side < 0 ? [middle - 1.5, eaves] : [middle, eaves + 1.5],
        side < 0 ? [middle, eaves + 1.5] : [middle + 1.5, eaves],
        COLOR.timber,
      );
      addBrace(
        wall,
        side < 0 ? [middle - 0.95, eaves + 1.05] : [middle, eaves + 0.1],
        side < 0 ? [middle, eaves + 0.1] : [middle + 0.95, eaves + 1.05],
        COLOR.timber,
      );
    }
  }

  /** Hang the balcony over the river wall on posts, close-boarded in front, with dark boat stores opening beneath it. */
  function addBoathouseBalcony(width) {
    const [from, to, reach] = [-0.5, width + 2.3, 1.3];
    const edge = createWall(BOATHOUSE, [from, 0], [to, 0]);
    addBar(edge, [0, edge.length], [0.02, 0.18], [-0.5, reach], TIMBER.boards);
    addBar(
      edge,
      [0, edge.length],
      [0.18, 1.15],
      [reach - 0.07, reach],
      TIMBER.boards,
      surfaces.timber,
    );
    for (const s of [0, edge.length - 0.07])
      addBar(edge, [s, s + 0.07], [0.18, 1.15], [0, reach], TIMBER.boards, surfaces.timber);
    addBar(
      edge,
      [-0.05, edge.length + 0.05],
      [1.15, 1.22],
      [reach - 0.12, reach + 0.05],
      TIMBER.frame,
    );
    for (const s of [0.1, 2.4, 4.7, edge.length - 0.1])
      addBar(
        edge,
        [s - 0.09, s + 0.09],
        [-LEVELS.ground - 1, 0.02],
        [reach - 0.25, reach - 0.07],
        COLOR.timber,
      );
    for (const s of [0.5, 2.9])
      addBar(edge, [s, s + 1.8], [-LEVELS.ground - 0.4, -0.35], [0, 0.04], 0x15130f);
  }

  /** Build Kingfisher Lodge: four storeys of dark brick with rows of white windows, a flat roof and a lift tower. */
  function addKingfisherLodge() {
    const frame = createFrame([-627.5, -442.8], [-4.8, -38.5]);
    const [storey, levels] = [2.8, 4];
    const roof = storey * levels;
    for (const rect of [
      [0, 33.3, 0, 18.9],
      [33.3, 38.8, 0, 5.8],
    ]) {
      addMass(frame, rect, [0, roof], surfaces.brick, COLOR.brownBrick, COLOR.gravel);
      addParapet(frame, rect, [roof - 0.2, roof + 0.6], COLOR.timber);
    }
    addMass(
      frame,
      [4.5, 9, 5, 10],
      [roof, roof + 2.6],
      surfaces.brick,
      COLOR.brownBrick,
      COLOR.gravel,
    );
    const { left, back } = wallsOf(frame, [0, 33.3, 0, 18.9]);
    for (const wall of [createWall(frame, [0, 0], [38.8, 0]), left, back])
      addWindowRows(wall, storey, levels);
  }

  /** Set a white window over a grey panel in every bay of every storey, with a pale band at each floor. */
  function addWindowRows(wall, storey, levels) {
    const bays = Math.round(wall.length / 3.2);
    const pitch = wall.length / bays;
    for (let level = 0; level < levels; level++) {
      const floor = level * storey;
      if (level)
        addBar(wall, [0, wall.length], [floor - 0.09, floor + 0.05], [0, 0.05], COLOR.concrete);
      for (let bay = 0; bay < bays; bay++) {
        const from = (bay + 0.5) * pitch - 1;
        addOpening(wall, (bay + level) % 3 ? "casement" : "casementCurtained", [
          from,
          floor + 0.95,
          2,
          1.35,
        ]);
        addBar(
          wall,
          [from - 0.05, from + 2.05],
          [floor + 0.85, floor + 0.95],
          [0, 0.1],
          COLOR.offWhite,
        );
      }
    }
  }

  /** Build one block of Stoney Deep: two tall storeys of red-brown brick with white windows, under a steep slate roof with gabled bays. */
  function addStoneyDeep(frame) {
    const [width, depth, eaves, ridge] = [16.7, 18.3, 6, 11];
    const rect = [0, width, 0, depth];
    addMass(frame, rect, [0, eaves], surfaces.brick, STONEY_BRICK);
    addSlopedRoof(frame, rect, {
      eaves: eaves - 0.05,
      crown: ridge,
      inset: 4.6,
      color: COLOR.slate,
    });
    const bayStyle = {
      eaves: eaves + 0.6,
      ridge: ridge - 0.9,
      surface: surfaces.brick,
      color: STONEY_BRICK,
      roof: COLOR.slate,
    };
    addGabledRange(frame, { from: 1.2, width: 5.6, front: -0.9, depth: 5, ...bayStyle });
    addGabledRange(frame, { from: 9.9, width: 5.6, front: -0.9, depth: 5, ...bayStyle });
    for (const from of [1.2, 9.9]) {
      const bay = createWall(frame, [from, -0.9], [from + 5.6, -0.9]);
      for (const floor of [0.25, 3.25]) addOpening(bay, "doors", [1.4, floor, 2.8, 2.2], 0.05);
      addOpening(bay, "square", [2.3, 6.7, 1, 1], 0.05);
    }
    const { front, ...others } = wallsOf(frame, rect);
    for (const floor of [0.25, 3.25]) addOpening(front, "doors", [7.3, floor, 2.1, 2.2]);
    for (const wall of Object.values(others))
      for (const s of [2, 6, 10, 14])
        for (const floor of [0.8, 3.7]) addOpening(wall, "sash", [s, floor, 1.2, 1.8]);
    addMass(frame, [-0.35, 0.65, 5.5, 7.5], [0, ridge + 0.8], surfaces.brick, STONEY_BRICK);
    addDeck(
      frame,
      [
        [0, -4],
        [width, -4],
        [width, 0],
        [0, 0],
      ],
      0.05,
      COLOR.paving,
    );
  }

  /** Build the low red-brick outbuilding beside Kingfisher Lodge, with white bargeboards to its gable. */
  function addOutbuilding() {
    const frame = createFrame([-608.6, -454.6], [-0.35, -0.94]);
    const [width, eaves, ridge] = [5.6, 2.5, 3.9];
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth: 7,
      eaves,
      ridge,
      surface: surfaces.brick,
      color: COLOR.redBrick,
      roof: COLOR.tile,
    });
    const gable = createWall(frame, [0, -0.47], [width, -0.47]);
    for (const end of [0, width]) {
      const [low, high] = [
        [end, eaves + 0.15],
        [width / 2, ridge + 0.15],
      ];
      addBrace(gable, ...(end ? [high, low] : [low, high]), COLOR.white, 0.24);
    }
    addOpening(createWall(frame, [0, 0], [width, 0]), "doors", [1.4, 0.05, 2.8, 2.1]);
  }

  /** Fence the river wall between the boathouse balcony and the landing's gangway. */
  function addRiverFence() {
    const world = { at: (x, y, z) => [x, LEVELS.ground + y, z] };
    addRailing(
      world,
      [
        [-586.6, -429.6],
        [-588.9, -435.4],
      ],
      0.1,
      COLOR.charcoal,
    );
  }

  addMoorings();
  addBoathouse();
  addKingfisherLodge();
  for (const frame of [
    createFrame([-579.4, -338.1], [-9.3, -13.9]),
    createFrame([-599.1, -312.6], [-9.3, -13.9]),
  ])
    addStoneyDeep(frame);
  addOutbuilding();
  addRiverFence();
  addMeshes();
  return group;
};
