/* The flats and riverside lawn between Quay West and the Wharf: Duncombe, Bowater and Feversham Houses. */

/** Outline of the flats' grounds and the lawn before Quay West, which choose their own trees; [x, z] pairs. */
WeirPool.MANOR_ROAD_GROUNDS = [
  [-194, -18],
  [-232, -41],
  [-259, -58.8],
  [-300, -82],
  [-311, -62],
  [-308, -28],
  [-285, -12],
  [-264, 3],
  [-252, -4],
  [-207, 0],
];

/** The two planted lengths of river bank, either side of the small inlet by the flats, running downstream; [x, z] pairs on the water's edge. */
WeirPool.MANOR_ROAD_BANKS = [
  [
    [-194.6, -19.2],
    [-205.6, -28.9],
    [-225, -39.1],
    [-231.8, -41.2],
    [-251, -53.6],
  ],
  [
    [-256.4, -57.9],
    [-259.1, -58.8],
    [-278, -68.8],
    [-299, -80.8],
  ],
];

/**
 * List the flats' trees and shrubs, for the landscape to draw with its own species.
 * @returns {Array<{species: string, x: number, z: number, y: number, height: number, staysGreen: boolean}>} Plants with fixed heights.
 */
WeirPool.manorRoadPlants = () => {
  const { world, util } = WeirPool;
  const random = util.seededRandom(83);
  const place = (species, x, z, height, y = world.LEVELS.ground) => ({
    species,
    x,
    z,
    y,
    height,
    staysGreen: true,
  });
  const trees = [
    ["willow", -250.5, -49.3, 9.6],
    ["oak", -285.5, -56, 15.5],
    ["oak", -294.5, -60.5, 16.5],
    ["ash", -260.5, -4, 14.5],
  ].map((tree) => place(...tree));
  const bank = WeirPool.MANOR_ROAD_BANKS.flatMap((edge, stretch) =>
    util.walkPolyline(edge, 0.48, 0.4).flatMap(({ x, z, angle }) => {
      const beside = (out, height, y) =>
        place("shrub", x - Math.cos(angle) * out, z + Math.sin(angle) * out, height, y);
      const slope = random();
      const trailing = beside(
        util.lerp(0.75, 0.4, slope),
        0.75 + random() * 0.45,
        util.lerp(0.95, 2.1, slope),
      );
      const isOvergrown = stretch === 1 || x < -234;
      return isOvergrown && random() < 0.42
        ? [trailing, beside(-0.4 - random() * 1.1, 1 + random() * 0.9, 2.6)]
        : [trailing];
    }),
  );
  const bed = Array.from({ length: 13 }, (_, i) =>
    place("shrub", -238.6 - random() * 2.4, -25.5 - i * 0.6, 1 + random() * 0.8, 2.6),
  );
  const frontage = [
    [-247, -27.5],
    [-249, -30.6],
    [-251.8, -33.4],
    [-255.6, -38.2],
    [-259, -41.6],
    [-265.5, -44.6],
    [-268.6, -48.2],
  ].map(([x, z]) => place("shrub", x + 1, z - 1, 1.1 + random() * 0.8, 2.6));
  return [...trees, ...bank, ...bed, ...frontage];
};

/**
 * Build the three blocks of flats, the lawn, fence and planted bank, and the timber piles along the water's edge.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createManorRoadFlats = () => {
  const { LEVELS } = WeirPool.world;
  const { seededRandom, canvasTexture, lerp, walkPolyline } = WeirPool.util;
  const random = seededRandom(97);
  const group = new THREE.Group();

  const GROUND = LEVELS.ground;
  const RIVERWARD = [0.73, -0.683];
  const DOWNSTREAM = [-0.683, -0.73];
  const FLOORS = [0.12, 2.72, 5.32];
  const TINT = {
    plain: [1, 1, 1],
    white: [0.86, 0.86, 0.83],
    dark: [0.045, 0.047, 0.05],
    lead: [0.26, 0.27, 0.29],
    soffit: [0.6, 0.6, 0.57],
    ridge: [1.9, 1.6, 1.15],
    sill: [0.62, 0.56, 0.45],
    pile: [0.42, 0.37, 0.28],
    board: [0.2, 0.17, 0.11],
    paving: [0.42, 0.38, 0.32],
  };

  /** Start an empty triangle list for one material. */
  const emptySurface = () => ({ positions: [], normals: [], uvs: [], colors: [] });
  const surfaces = {
    brick: emptySurface(),
    roof: emptySurface(),
    glass: emptySurface(),
    plain: emptySurface(),
    railing: emptySurface(),
    grass: emptySurface(),
    hedge: emptySurface(),
  };

  /** Append a flat convex polygon, its corners given anticlockwise as seen from outside. */
  function pushPolygon({ positions, normals, uvs, colors }, corners, cornerUvs, tint = TINT.plain) {
    const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = b.sub(a).cross(c.sub(a)).normalize();
    for (let k = 1; k < corners.length - 1; k++) {
      for (const i of [0, k, k + 1]) {
        positions.push(...corners[i]);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(...cornerUvs[i]);
        colors.push(...tint);
      }
    }
  }

  /** Corner texture coordinates of a rectangle. */
  const uvRect = (u0, v0, u1, v1) => [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ];

  /** Describe a wall by its left end and unit direction to the right as seen from outside; at(s, y, o) goes along, above ground and outwards. */
  function createWall([x, z], [rx, rz], length) {
    return { length, at: (s, y, o = 0) => [x + rx * s - rz * o, GROUND + y, z + rz * s + rx * o] };
  }

  /** Append a vertical panel of a wall, outlined by (along, up) points. */
  function pushPanel(surface, wall, outline, o, tint) {
    pushPolygon(
      surface,
      outline.map(([s, y]) => wall.at(s, y, o)),
      outline,
      tint,
    );
  }

  /** Append a box against a wall: s along it, y up and o outwards. Its hidden back is left out. */
  function pushWallBox(surface, { at }, [s0, s1], [y0, y1], [o0, o1], tint) {
    pushPolygon(
      surface,
      [at(s0, y0, o1), at(s1, y0, o1), at(s1, y1, o1), at(s0, y1, o1)],
      uvRect(s0, y0, s1, y1),
      tint,
    );
    pushPolygon(
      surface,
      [at(s0, y0, o0), at(s0, y0, o1), at(s0, y1, o1), at(s0, y1, o0)],
      uvRect(o0, y0, o1, y1),
      tint,
    );
    pushPolygon(
      surface,
      [at(s1, y0, o1), at(s1, y0, o0), at(s1, y1, o0), at(s1, y1, o1)],
      uvRect(o0, y0, o1, y1),
      tint,
    );
    pushPolygon(
      surface,
      [at(s0, y1, o1), at(s1, y1, o1), at(s1, y1, o0), at(s0, y1, o0)],
      uvRect(s0, o0, s1, o1),
      tint,
    );
    pushPolygon(
      surface,
      [at(s0, y0, o0), at(s1, y0, o0), at(s1, y0, o1), at(s0, y0, o1)],
      uvRect(s0, o0, s1, o1),
      tint,
    );
  }

  /** Append a rod between two world points. */
  function pushRod(start, end, radius, tint, sides = 4) {
    const { position, normal, uv } = WeirPool.util
      .rodBetween(start, end, radius, sides)
      .toNonIndexed().attributes;
    surfaces.plain.positions.push(...position.array);
    surfaces.plain.normals.push(...normal.array);
    surfaces.plain.uvs.push(...uv.array);
    for (let i = 0; i < position.count; i++) surfaces.plain.colors.push(...tint);
  }

  /**
   * Lay out a rectangular block from its upstream river corner.
   * @returns {{front: object, downstream: object, back: object, upstream: object}} Its four walls.
   */
  function layBlock([x, z], width, depth) {
    const [[nx, nz], [rx, rz]] = [RIVERWARD, DOWNSTREAM];
    return {
      front: createWall([x, z], [rx, rz], width),
      downstream: createWall([x + rx * width, z + rz * width], [-nx, -nz], depth),
      back: createWall(
        [x + rx * width - nx * depth, z + rz * width - nz * depth],
        [-rx, -rz],
        width,
      ),
      upstream: createWall([x - nx * depth, z - nz * depth], [nx, nz], depth),
    };
  }

  const GLASS_ROWS = { window: 0, doors: 1, transom: 2, fan: 3 };

  /** Set a white-framed opening on a wall, choosing one of its painted variants. */
  function pushGlass(wall, centre, width, bottom, height, o, kind = "window") {
    const [u, v] = [Math.floor(random() * 4) / 4, 1 - (GLASS_ROWS[kind] + 1) / 4];
    pushPolygon(
      surfaces.glass,
      [
        wall.at(centre - width / 2, bottom, o + 0.03),
        wall.at(centre + width / 2, bottom, o + 0.03),
        wall.at(centre + width / 2, bottom + height, o + 0.03),
        wall.at(centre - width / 2, bottom + height, o + 0.03),
      ],
      uvRect(u + 0.003, v + 0.003, u + 0.247, v + 0.247),
    );
    if (kind === "window")
      pushWallBox(
        surfaces.plain,
        wall,
        [centre - width / 2 - 0.08, centre + width / 2 + 0.08],
        [bottom - 0.1, bottom],
        [o, o + 0.12],
        TINT.white,
      );
  }

  /** Run a railing panel between two (along, outward) points of a wall. */
  function pushRailing(wall, [s0, o0], [s1, o1], bottom) {
    pushPolygon(
      surfaces.railing,
      [
        wall.at(s0, bottom, o0),
        wall.at(s1, bottom, o1),
        wall.at(s1, bottom + 1.05, o1),
        wall.at(s0, bottom + 1.05, o0),
      ],
      uvRect(0, 0, Math.hypot(s1 - s0, o1 - o0), 1),
    );
  }

  /** Hang a dark-railed balcony on a wall, or rail off a terrace at ground level. */
  function pushBalcony(wall, [s0, s1], floor, [o0, o1]) {
    pushWallBox(
      surfaces.plain,
      wall,
      [s0, s1],
      [floor - (floor > 1 ? 0.24 : 0.12), floor],
      [o0, o1],
      floor > 1 ? TINT.dark : TINT.paving,
    );
    pushRailing(wall, [s0, o1 - 0.04], [s1, o1 - 0.04], floor);
    pushRailing(wall, [s0 + 0.03, o0], [s0 + 0.03, o1], floor);
    pushRailing(wall, [s1 - 0.03, o1], [s1 - 0.03, o0], floor);
    for (const [a, b] of [
      [
        [s0, o1],
        [s1, o1],
      ],
      [
        [s0, o0],
        [s0, o1],
      ],
      [
        [s1, o0],
        [s1, o1],
      ],
    ])
      pushRod(
        wall.at(a[0], floor + 1.05, a[1] - 0.04),
        wall.at(b[0], floor + 1.05, b[1] - 0.04),
        0.035,
        TINT.dark,
      );
  }

  /** Stack balcony doors up a bay on all three storeys, with white corner posts under the balconies. */
  function addBalconyBay(wall, [s0, s1], doorCentre, o, posts) {
    FLOORS.forEach((floor, storey) => {
      pushGlass(wall, doorCentre, 2.3, floor, 2.1, o, "doors");
      pushBalcony(wall, [s0, s1], floor, [o, o + (storey ? 1.35 : 1.9)]);
    });
    for (const s of posts)
      pushWallBox(
        surfaces.plain,
        wall,
        [s - 0.07, s + 0.07],
        [0, FLOORS[2] - 0.2],
        [o + 1.2, o + 1.34],
        TINT.white,
      );
  }

  /** Scatter plain windows over a wall, one row to each storey. */
  function addWindowRows(wall, centres, storeys = 3) {
    for (const floor of FLOORS.slice(0, storeys))
      for (const centre of centres) pushGlass(wall, centre, 1.1, floor + 0.85, 1.2, 0);
  }

  /** Append one roof slope with tiles running up it from the first two corners, the eaves. */
  function pushSlope(corners) {
    const [a, b] = corners.map((corner) => new THREE.Vector3(...corner));
    const along = b.clone().sub(a).normalize();
    const uvs = corners.map((corner) => {
      const offset = new THREE.Vector3(...corner).sub(a);
      const u = offset.dot(along);
      return [u, Math.sqrt(Math.max(0, offset.lengthSq() - u * u))];
    });
    pushPolygon(surfaces.roof, corners, uvs);
  }

  /** Cover a block with a hipped roof, its ridge parallel to the river, over white eaves boards. */
  function addHippedRoof(walls, eaves, rise) {
    const { front } = walls;
    const [width, depth, reach] = [front.length, walls.upstream.length, 0.5];
    const lip = eaves - (reach * rise) / (depth / 2);
    const corner = (s, o) => front.at(s, lip, o);
    const [nearLeft, nearRight, farRight, farLeft] = [
      corner(-reach, reach),
      corner(width + reach, reach),
      corner(width + reach, -depth - reach),
      corner(-reach, -depth - reach),
    ];
    const ridge = [
      front.at(depth / 2, eaves + rise, -depth / 2),
      front.at(width - depth / 2, eaves + rise, -depth / 2),
    ];
    pushSlope([nearLeft, nearRight, ridge[1], ridge[0]]);
    pushSlope([nearRight, farRight, ridge[1]]);
    pushSlope([farRight, farLeft, ridge[0], ridge[1]]);
    pushSlope([farLeft, nearLeft, ridge[0]]);
    for (const [from, to] of [
      [nearLeft, ridge[0]],
      [farLeft, ridge[0]],
      [nearRight, ridge[1]],
      [farRight, ridge[1]],
      ridge,
    ])
      pushRod(from, to, 0.11, TINT.lead);
    pushPolygon(
      surfaces.plain,
      [farLeft, farRight, nearRight, nearLeft],
      uvRect(0, 0, 1, 1),
      TINT.soffit,
    );
    const corners = [nearLeft, nearRight, farRight, farLeft];
    corners.forEach((from, i) => pushRod(from, corners[(i + 1) % 4], 0.1, TINT.white));
  }

  /**
   * Cover a span with a pitched roof whose ridge runs inland from a gable on the river.
   * @param {object} wall The wall carrying the gable.
   * @param {number[]} span Where the gable starts and ends along the wall.
   * @param {number[]} heights Eaves and ridge heights.
   * @param {number[]} reach Outward distances of the roof's river end and inland end.
   */
  function addGabledRoof(wall, [s0, s1], [eaves, top], [near, far]) {
    const middle = (s0 + s1) / 2;
    const slope = (top - eaves) / (middle - s0);
    const [left, right, lip] = [s0 - 0.4, s1 + 0.4, eaves - 0.4 * slope];
    pushSlope([
      wall.at(left, lip, far),
      wall.at(left, lip, near),
      wall.at(middle, top, near),
      wall.at(middle, top, far),
    ]);
    pushSlope([
      wall.at(right, lip, near),
      wall.at(right, lip, far),
      wall.at(middle, top, far),
      wall.at(middle, top, near),
    ]);
    pushRod(wall.at(middle, top, near), wall.at(middle, top, far), 0.11, TINT.lead);
    for (const [edge, side] of [
      [left, -1],
      [right, 1],
    ]) {
      pushRod(wall.at(edge, lip, near), wall.at(edge, lip, far), 0.09, TINT.white);
      const board = [
        [edge, lip - 0.26],
        [middle, top - 0.3],
        [middle, top - 0.02],
        [edge, lip - 0.02],
      ];
      pushPanel(surfaces.plain, wall, side < 0 ? board : board.reverse(), near - 0.02, TINT.white);
      const underside = [
        wall.at(edge, lip - 0.04, near),
        wall.at(middle, top - 0.04, near),
        wall.at(middle, top - 0.04, 0),
        wall.at(edge, lip - 0.04, 0),
      ];
      pushPolygon(
        surfaces.plain,
        side < 0 ? underside.reverse() : underside,
        uvRect(0, 0, 1, 1),
        TINT.soffit,
      );
    }
  }

  /** Raise a gabled front, brick below and white render above, standing proud of a wall. */
  function addGableFront(wall, [s0, s1], [eaves, top], renderFrom, proud) {
    if (proud) pushWallBox(surfaces.brick, wall, [s0, s1], [0, renderFrom], [0, proud]);
    else
      pushPanel(
        surfaces.brick,
        wall,
        [
          [s0, 0],
          [s1, 0],
          [s1, renderFrom],
          [s0, renderFrom],
        ],
        0,
      );
    if (proud)
      pushWallBox(
        surfaces.plain,
        wall,
        [s0, s1],
        [renderFrom, eaves],
        [0, proud + 0.05],
        TINT.white,
      );
    const middle = (s0 + s1) / 2;
    pushPanel(
      surfaces.plain,
      wall,
      [
        [s0, renderFrom],
        [s1, renderFrom],
        [s1, eaves],
        [middle, top],
        [s0, eaves],
      ],
      proud + 0.06,
      TINT.white,
    );
  }

  /** Face all four sides of a block with brick up to a height. */
  function addBrickWalls(walls, height) {
    for (const wall of Object.values(walls))
      pushPanel(
        surfaces.brick,
        wall,
        [
          [0, 0],
          [wall.length, 0],
          [wall.length, height],
          [0, height],
        ],
        0,
      );
  }

  /** Run a white downpipe up a wall. */
  const addDownpipe = (wall, s, height, o = 0.07) =>
    pushRod(wall.at(s, 0, o), wall.at(s, height, o), 0.05, TINT.white);

  /** Build Duncombe House: hipped, with a white gable between two brick bays of balconies. */
  function addDuncombeHouse() {
    const walls = layBlock([-247.4, -23.7], 19, 13.3);
    const { front, upstream, downstream, back } = walls;
    const [eaves, top, proud, gable] = [7.75, 10.8, 0.7, [5.3, 14.7]];
    addBrickWalls(walls, eaves);
    addHippedRoof(walls, eaves, top - eaves);
    addGableFront(front, gable, [eaves, top - 0.1], 3.35, proud);
    addGabledRoof(front, gable, [eaves, top], [proud + 0.45, -6.6]);
    addBalconyBay(front, [-0.3, 5.1], 2.4, 0, [0, 4.9]);
    addBalconyBay(front, [14.9, 19.4], 17, 0, [15.1, 19.1]);
    const face = proud + 0.06;
    FLOORS.forEach((floor, storey) => {
      pushGlass(front, 10, 2.1, floor, 2.1, face, "doors");
      pushBalcony(front, storey === 2 ? [8.4, 13.4] : [8.4, 11.7], floor, [face, face + 1.25]);
      if (storey < 2) for (const s of [7, 12.9]) pushGlass(front, s, 1.05, floor + 0.8, 1.2, face);
    });
    for (const s of [7, 12.6]) pushGlass(front, s, 1.05, FLOORS[2], 2.1, face, "transom");
    pushBalcony(front, [6.2, 7.8], FLOORS[2], [face, face + 0.45]);
    pushGlass(front, 10, 2.6, 8.35, 1.15, face, "fan");
    for (const s of [8.5, 11.6])
      pushWallBox(
        surfaces.plain,
        front,
        [s - 0.06, s + 0.06],
        [0, FLOORS[2] - 0.2],
        [face + 1.08, face + 1.2],
        TINT.white,
      );
    pushWallBox(surfaces.brick, upstream, [8.6, 13.3], [0, eaves - 0.2], [0, 0.35]);
    addWindowRows(upstream, [2.2, 6.4]);
    for (const floor of FLOORS) pushGlass(upstream, 10.9, 0.8, floor + 0.85, 1.2, 0.35);
    addWindowRows(downstream, [2.6, 6.6, 10.6]);
    addWindowRows(back, [2.4, 6, 9.5, 13, 16.6]);
    addDownpipe(upstream, 8.4, eaves - 0.2);
    for (const s of [5.15, 14.85]) addDownpipe(front, s, eaves - 0.2);
  }

  /** Set white dormers along both slopes of a roof running inland. */
  function addDormers(wall, [eaves, top], width, distances) {
    const slope = (top - eaves) / (width / 2);
    const [inset, sill, head] = [0.75, eaves + 0.75 * slope, eaves + 0.75 * slope + 1.7];
    const depth = (head - sill) / slope;
    for (const distance of distances) {
      for (const side of [wall.upstream, wall.downstream]) {
        const centre = side === wall.upstream ? side.length - distance : distance;
        pushWallBox(
          surfaces.plain,
          side,
          [centre - 1.1, centre + 1.1],
          [sill - 0.2, head],
          [-inset - depth, -inset],
          TINT.white,
        );
        pushWallBox(
          surfaces.plain,
          side,
          [centre - 1.3, centre + 1.3],
          [head, head + 0.14],
          [-inset - depth - 0.3, -inset + 0.3],
          TINT.lead,
        );
        pushGlass(side, centre, 1.8, sill + 0.2, 1.3, -inset);
      }
    }
  }

  /** Build Bowater House: a long steep roof running inland behind a tall glazed white gable. */
  function addBowaterHouse() {
    const width = 9.7;
    const walls = layBlock([-264, -40.2], width, 29.9);
    const { front, upstream, downstream, back } = walls;
    const heights = [4.75, 9.95];
    for (const wall of [upstream, downstream]) {
      pushPanel(
        surfaces.brick,
        wall,
        [
          [0, 0],
          [wall.length, 0],
          [wall.length, 2.7],
          [0, 2.7],
        ],
        0,
      );
      pushPanel(
        surfaces.plain,
        wall,
        [
          [0, 2.7],
          [wall.length, 2.7],
          [wall.length, heights[0]],
          [0, heights[0]],
        ],
        0,
        TINT.white,
      );
      addWindowRows(wall, [2.5, 7, 11.5, 16, 20.5, 25, 28], 1);
      for (const s of [2.5, 7, 11.5, 16, 20.5, 25, 28]) pushGlass(wall, s, 1.1, 3.2, 1.05, 0);
      for (const s of [0.4, wall.length / 2, wall.length - 0.4])
        addDownpipe(wall, s, heights[0] - 0.4);
    }
    for (const wall of [front, back]) addGableFront(wall, [0, width], heights, 2.7, 0);
    addGabledRoof(front, [0, width], heights, [0.55, -30.4]);
    addDormers(walls, heights, width, [5.8, 12, 18.2, 24.4]);
    const middle = width / 2;
    pushGlass(front, middle, 2.6, FLOORS[2], 2.1, 0.06, "transom");
    pushGlass(front, middle, 1.9, 7.75, 0.85, 0.06, "fan");
    pushBalcony(front, [middle - 1.9, middle + 1.9], FLOORS[2], [0.06, 1.4]);
    pushGlass(front, middle, 2.3, FLOORS[1], 2.1, 0.06, "doors");
    pushBalcony(front, [middle - 1.9, middle + 1.9], FLOORS[1], [0.06, 1.4]);
    pushGlass(front, middle, 2.3, FLOORS[0], 2.1, 0, "doors");
    pushBalcony(front, [middle - 1.9, middle + 1.9], FLOORS[0], [0, 1.9]);
    for (const s of [1.5, width - 1.5]) {
      pushGlass(front, s, 1, 3.15, 1.2, 0.06);
      pushGlass(front, s, 1.2, 0.95, 1.2, 0);
    }
    for (const s of [middle - 1.8, middle + 1.8])
      pushWallBox(
        surfaces.plain,
        front,
        [s - 0.06, s + 0.06],
        [0, FLOORS[2] - 0.2],
        [1.24, 1.36],
        TINT.white,
      );
    for (const s of [2.4, 7.3])
      for (const y of [0.9, 3.15]) pushGlass(back, s, 1.1, y, 1.2, y > 2 ? 0.06 : 0);
    pushGlass(back, middle, 1.4, 5.9, 1.4, 0.06);
  }

  /** Build Feversham House: a smaller hipped block with one projecting white gable. */
  function addFevershamHouse() {
    const walls = layBlock([-290.3, -31.05], 14.5, 7.1);
    const { front, upstream, downstream, back } = walls;
    const [eaves, top, proud, gable] = [7.75, 10.9, 1.6, [5.7, 10.9]];
    addBrickWalls(walls, eaves);
    addHippedRoof(walls, eaves, top - eaves);
    addGableFront(front, gable, [eaves, top - 0.4], 3.35, proud);
    addGabledRoof(front, gable, [eaves, top - 0.3], [proud + 0.45, -3.4]);
    FLOORS.forEach((floor, storey) => {
      pushGlass(front, 8.3, 2.1, floor, 2.1, proud + 0.06, "doors");
      pushBalcony(front, [6.4, 10.2], floor, [proud + 0.06, proud + (storey ? 1.3 : 1.8)]);
    });
    pushGlass(front, 8.3, 1.7, 8.2, 0.9, proud + 0.06, "fan");
    addWindowRows(front, [1.6, 4.1, 12.7]);
    addWindowRows(back, [1.8, 5.4, 9, 12.6]);
    for (const wall of [upstream, downstream]) addWindowRows(wall, [3.5]);
  }

  /** Shift an open line sideways with mitred corners; positive moves to the right of travel seen from above. */
  function offsetLine(points, distance) {
    const normalAt = (i) => {
      const [[ax, az], [bx, bz]] = [points[i], points[i + 1]];
      const length = Math.hypot(bx - ax, bz - az);
      return [-(bz - az) / length, (bx - ax) / length];
    };
    return points.map(([x, z], i) => {
      const [ax, az] = normalAt(Math.max(0, i - 1));
      const [bx, bz] = normalAt(Math.min(points.length - 2, i));
      const scale = distance / (1 + ax * bx + az * bz);
      return [x + (ax + bx) * scale, z + (az + bz) * scale];
    });
  }

  /** Face a length of river wall with boards below an earth slope and a grass verge; outward is to the right of travel. */
  function addPlantedBank(edge) {
    const earth = [0.6, 0.6, 0.34];
    const verge = [0.62, 0.86, 0.42];
    const rows = [
      [0.6, -1.1],
      [0.6, 1.15],
      [0.34, 2.93],
      [-0.75, 2.93],
      [-1.25, GROUND - 0.02],
    ].map(([out, y]) => ({ y, line: offsetLine(edge, out) }));
    const tints = [TINT.board, earth, verge, verge];
    let along = 0;
    edge.slice(1).forEach(([x, z], i) => {
      const length = Math.hypot(x - edge[i][0], z - edge[i][1]);
      rows.slice(1).forEach((upper, row) => {
        const lower = rows[row];
        const corners = [
          [lower, i],
          [lower, i + 1],
          [upper, i + 1],
          [upper, i],
        ].map(([{ line, y }, at]) => [line[at][0], y, line[at][1]]);
        pushPolygon(
          row ? surfaces.grass : surfaces.plain,
          corners,
          uvRect(along / 5, row / 4, (along + length) / 5, (row + 1) / 4),
          tints[row],
        );
      });
      along += length;
    });
    for (const [end, order] of [
      [0, 1],
      [edge.length - 1, -1],
    ]) {
      const profile = rows.map(({ line, y }) => [line[end][0], y, line[end][1]]);
      profile.push([profile[4][0], -1.1, profile[4][2]]);
      pushPolygon(
        surfaces.plain,
        order < 0 ? profile : profile.reverse(),
        profile.map(() => [0, 0]),
        TINT.board,
      );
    }
    const face = offsetLine(edge, 0.62);
    for (const y of [-0.05, 0.35, 0.75, 1.13])
      face
        .slice(1)
        .forEach(([x, z], i) =>
          pushRod(
            [face[i][0], y, face[i][1]],
            [x, y, z],
            y > 1 ? 0.09 : 0.03,
            y > 1 ? TINT.pile : TINT.dark,
          ),
        );
    for (const { x, z } of walkPolyline(face, 2.4, 0.3))
      pushRod([x, -1.2, z], [x, 1.3, z], 0.11, TINT.pile, 5);
  }

  /** Stand tall weathered timber piles hard against the bank in front of the flats. */
  function addPiles() {
    const [upper, lower] = WeirPool.MANOR_ROAD_BANKS.map((edge) => offsetLine(edge, 0.85));
    for (const [line, distances] of [
      [upper, [39.5, 46.5, 54, 61.5]],
      [lower, [6, 14, 22]],
    ]) {
      for (const along of distances) {
        const [{ x, z }] = walkPolyline(line, 1000, along);
        const top = 5 + random() * 0.4;
        pushRod([x, -1.5, z], [x, top, z], 0.19, TINT.pile, 8);
        pushRod([x, top, z], [x, top + 0.05, z], 0.21, TINT.sill, 8);
      }
    }
  }

  /** Run the white post-and-rail fence along the lawn's bank, from the pontoon's gangway to the flats, and back beside the slip. */
  function addFence() {
    const [lawnBank] = WeirPool.MANOR_ROAD_BANKS;
    for (const [line, base] of [
      [[...offsetLine(lawnBank.slice(0, 3), -0.35), [-228, -39.6]], 2.93],
      [
        [
          [-192.9, -16.4],
          [-196.5, -11],
        ],
        GROUND,
      ],
    ]) {
      const length = line
        .slice(1)
        .reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);
      const posts = walkPolyline(line, length / Math.round(length / 3.5) - 1e-4);
      posts.forEach(({ x, z, angle }, i) => {
        const wall = createWall([x, z], [Math.sin(angle), Math.cos(angle)], 1);
        const lift = base - GROUND;
        pushWallBox(
          surfaces.plain,
          wall,
          [-0.15, 0.15],
          [lift - 0.3, lift + 1.12],
          [-0.15, 0.15],
          TINT.white,
        );
        pushPolygon(
          surfaces.plain,
          [
            wall.at(0.15, lift - 0.3, -0.15),
            wall.at(-0.15, lift - 0.3, -0.15),
            wall.at(-0.15, lift + 1.12, -0.15),
            wall.at(0.15, lift + 1.12, -0.15),
          ],
          uvRect(0, 0, 1, 1),
          TINT.white,
        );
        const next = posts[i + 1];
        if (next)
          for (const y of [0.42, 0.86])
            pushRod([x, base + y, z], [next.x, base + y, next.z], 0.065, TINT.white);
      });
    }
  }

  /** Hinge the timber gangway from the corner of the bank down to the head of the pontoon. */
  function addGangway() {
    const [[ax, az], [bx, bz]] = [
      [-193.9, -17.15],
      [-190.1, -21.3],
    ];
    const length = Math.hypot(bx - ax, bz - az);
    const wall = createWall([ax, az], [(bx - ax) / length, (bz - az) / length], length);
    const [high, low] = [0.16, 0.68 - GROUND];
    const deck = [
      wall.at(0, high, 0.55),
      wall.at(length, low, 0.55),
      wall.at(length, low, -0.55),
      wall.at(0, high, -0.55),
    ];
    pushPolygon(surfaces.plain, deck, uvRect(0, 0, 1, 1), TINT.paving);
    pushPolygon(
      surfaces.plain,
      deck.map(([x, y, z]) => [x, y - 0.06, z]).reverse(),
      uvRect(0, 0, 1, 1),
      TINT.dark,
    );
    for (const side of [-0.55, 0.55]) {
      for (const [rise, radius] of [
        [-0.02, 0.09],
        [0.55, 0.025],
        [1.05, 0.035],
      ])
        pushRod(
          wall.at(0, high + rise, side),
          wall.at(length, low + rise, side),
          radius,
          TINT.pile,
        );
      for (const t of [0.02, 0.27, 0.52, 0.77, 0.98])
        pushRod(
          wall.at(length * t, lerp(high, low, t), side),
          wall.at(length * t, lerp(high, low, t) + 1.05, side),
          0.03,
          TINT.pile,
        );
    }
  }

  /** Raise the dry mown lawn before Quay West in a low mound above the riverside path. */
  function addLawn() {
    const outline = [
      [-198.8, -13.4],
      [-209.6, -23.8],
      [-232.2, -36.9],
      [-237, -33],
      [-238.6, -22.6],
      [-221, -12],
      [-206.4, -2.4],
      [-203.4, -3.2],
    ];
    const centre = outline.reduce(
      ([x, z], [px, pz]) => [x + px / outline.length, z + pz / outline.length],
      [0, 0],
    );
    const closed = [outline[outline.length - 1], ...outline, outline[0]];
    const ring = (inset, y) =>
      offsetLine(closed, -inset)
        .slice(1, -1)
        .map(([x, z]) => [x, y, z]);
    const rings = [ring(0, GROUND - 0.03), ring(1.5, GROUND + 0.3), ring(3.6, GROUND + 0.5)];
    const uvOf = ([x, , z]) => [
      (x * DOWNSTREAM[0] + z * DOWNSTREAM[1]) / 9,
      (x * RIVERWARD[0] + z * RIVERWARD[1]) / 9,
    ];
    const push = (corners) =>
      pushPolygon(surfaces.grass, corners, corners.map(uvOf), [1.8, 1.55, 1.25]);
    outline.forEach((_, i) => {
      const next = (i + 1) % outline.length;
      for (const [outer, inner] of [
        [rings[0], rings[1]],
        [rings[1], rings[2]],
      ])
        push([outer[i], inner[i], inner[next], outer[next]].reverse());
      push([rings[2][next], [centre[0], GROUND + 0.52, centre[1]], rings[2][i]]);
    });
  }

  /** Grow a clipped hedge along a line, slightly uneven in height and width. */
  function addHedge(line, height, width) {
    const samples = walkPolyline(line, 0.9);
    const sections = samples.map(({ x, z, angle }) => {
      const [half, tall] = [
        (width / 2) * (0.9 + random() * 0.25),
        height * (0.93 + random() * 0.14),
      ];
      return [
        [-half, -0.05],
        [-half * 1.04, tall * 0.8],
        [-half * 0.7, tall],
        [half * 0.7, tall],
        [half * 1.04, tall * 0.8],
        [half, -0.05],
      ].map(([side, y]) => [x + Math.cos(angle) * side, GROUND + y, z - Math.sin(angle) * side]);
    });
    const shades = [0.62, 0.95, 1.15, 0.95, 0.62];
    sections.slice(1).forEach((section, i) => {
      for (let k = 0; k < 5; k++)
        pushPolygon(
          surfaces.hedge,
          [section[k], sections[i][k], sections[i][k + 1], section[k + 1]].reverse(),
          uvRect(i * 0.6, k * 0.6, (i + 1) * 0.6, (k + 1) * 0.6),
          Array(3).fill(shades[k]),
        );
    });
    const [first, last] = [sections[0], sections[sections.length - 1]];
    for (const end of [first, last.slice().reverse()])
      pushPolygon(
        surfaces.hedge,
        end,
        end.map((_, i) => [i % 3, i % 2]),
        [0.7, 0.7, 0.7],
      );
  }

  /** Paint 1.8 m of tiling yellow stock brick, 24 courses high. */
  function createBrickTexture() {
    const texture = canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#b8a888";
        context.fillRect(0, 0, w, h);
        for (let row = 0; row < 24; row++) {
          for (let column = -1; column < 8; column++) {
            const shade = 0.88 + random() * 0.18 - (random() < 0.06 ? 0.16 : 0);
            context.fillStyle = `rgb(${206 * shade},${166 * shade},${103 * shade})`;
            context.fillRect(
              column * 64 + (row % 2) * 32 + 1,
              (row * h) / 24 + 1,
              62,
              h / 24 - 2.5,
            );
          }
        }
      },
      { repeat: true },
    );
    texture.repeat.set(1 / 1.8, 1 / 1.8);
    return texture;
  }

  /** Paint 2.4 m of tiling dark grey-brown roof tiles. */
  function createRoofTexture() {
    const texture = canvasTexture(
      512,
      512,
      (context, w, h) => {
        for (let row = 0; row < 12; row++) {
          for (let column = -1; column < 12; column++) {
            const shade = 0.86 + random() * 0.26;
            const [x, y] = [(column + (row % 2) / 2) * (w / 12), (row * h) / 12];
            context.fillStyle = `rgb(${106 * shade},${98 * shade},${95 * shade})`;
            context.fillRect(x, y, w / 12 + 1, h / 12 + 1);
            context.fillStyle = "rgba(25,22,22,0.45)";
            context.fillRect(x, y, 2, h / 12);
            context.fillRect(x, y + h / 12 - 5, w / 12 + 1, 5);
          }
        }
      },
      { repeat: true },
    );
    texture.repeat.set(1 / 2.4, 1 / 2.4);
    return texture;
  }

  /** Paint dark glass with a sky reflection, sometimes backed by a pale curtain. */
  function paintPane(context, x, y, width, height) {
    const glass = context.createLinearGradient(x, y, x + width * 0.4, y + height);
    glass.addColorStop(0, "#8d9ca6");
    glass.addColorStop(0.5, "#4a565e");
    glass.addColorStop(1, "#2a3237");
    context.fillStyle = glass;
    context.fillRect(x, y, width, height);
    if (random() < 0.3) {
      context.fillStyle = "rgba(228,224,212,0.6)";
      context.fillRect(x, y, width * (0.3 + random() * 0.4), height);
    }
  }

  /** Paint a gable's fan light: panes rising to a shallow peak, in white render. */
  function paintFanLight(context, size) {
    context.save();
    context.beginPath();
    for (const [x, y] of [
      [0.02, 0.96],
      [0.98, 0.96],
      [0.98, 0.72],
      [0.5, 0.06],
      [0.02, 0.72],
    ])
      context.lineTo(x * size, y * size);
    context.clip();
    paintPane(context, 0, 0, size, size);
    context.restore();
    context.fillStyle = "#f3f3ee";
    for (const x of [0.25, 0.5, 0.75]) context.fillRect((x - 0.025) * size, 0, 0.05 * size, size);
  }

  /** Paint the atlas of white-framed windows, garden doors, tall lights with transoms, and gable fan lights. */
  function createGlassAtlas() {
    return canvasTexture(1024, 1024, (context) => {
      const size = 256;
      const grids = [
        { columns: 2, rows: [1], frame: 20 },
        { columns: 4, rows: [1], frame: 13 },
        { columns: 3, rows: [0.26, 0.74], frame: 14 },
      ];
      context.fillStyle = "#f3f3ee";
      context.fillRect(0, 0, 1024, 1024);
      for (let row = 0; row < 4; row++) {
        for (let variant = 0; variant < 4; variant++) {
          context.save();
          context.translate(variant * size, row * size);
          if (row === 3) paintFanLight(context, size);
          else {
            const { columns, rows, frame } = grids[row];
            const width = (size - frame * (columns + 1)) / columns;
            let y = frame;
            for (const share of rows) {
              const height = (size - frame * (rows.length + 1)) * share;
              for (let column = 0; column < columns; column++)
                paintPane(context, frame + column * (width + frame), y, width, height);
              y += height + frame;
            }
          }
          context.restore();
        }
      }
    });
  }

  /** Paint a metre of thin black vertical-bar railing. */
  function createRailingTexture() {
    const texture = canvasTexture(
      128,
      128,
      (context, w, h) => {
        context.fillStyle = "#17191b";
        for (let bar = 0; bar < 8; bar++) context.fillRect((bar + 0.4) * (w / 8), 0, 4, h);
        context.fillRect(0, 0, w, 7);
        context.fillRect(0, h - 11, w, 6);
      },
      { repeat: true },
    );
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  /** Paint tiling grass with faint mowing stripes, to be tinted dry or green. */
  function createGrassTexture() {
    return canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#8f8a5e";
        context.fillRect(0, 0, w, h);
        for (let stripe = 0; stripe < 6; stripe += 2) {
          context.fillStyle = "rgba(255,240,200,0.12)";
          context.fillRect((stripe * w) / 6, 0, w / 6, h);
        }
        for (let i = 0; i < 9000; i++) {
          context.fillStyle = [
            "rgba(70,72,36,0.22)",
            "rgba(200,186,130,0.24)",
            "rgba(110,120,60,0.2)",
          ][i % 3];
          context.fillRect(random() * w, random() * h, 2 + random() * 5, 2 + random() * 5);
        }
      },
      { repeat: true },
    );
  }

  /** Paint tiling close-clipped hedge leaves. */
  function createHedgeTexture() {
    return canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#3f5422";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          const shade = 0.6 + random() * 0.7;
          context.fillStyle = `rgb(${92 * shade},${122 * shade},${46 * shade})`;
          context.beginPath();
          context.ellipse(random() * w, random() * h, 5, 2.8, random() * 6.28, 0, 7);
          context.fill();
        }
      },
      { repeat: true },
    );
  }

  /** Turn a triangle list into a mesh. */
  function addSurface(name, options, { castShadow = true } = {}) {
    const { positions, normals, uvs, colors } = surfaces[name];
    const geometry = new THREE.BufferGeometry();
    for (const [attribute, values, size] of [
      ["position", positions, 3],
      ["normal", normals, 3],
      ["uv", uvs, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(attribute, new THREE.Float32BufferAttribute(values, size));
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        envMapIntensity: 0.6,
        ...options,
      }),
    );
    Object.assign(mesh, { name: `manor-road-${name}`, castShadow, receiveShadow: true });
    group.add(mesh);
  }

  addDuncombeHouse();
  addBowaterHouse();
  addFevershamHouse();
  WeirPool.MANOR_ROAD_BANKS.forEach(addPlantedBank);
  addPiles();
  addFence();
  addGangway();
  addLawn();
  addHedge(
    [
      [-239.9, -25],
      [-241.2, -34.4],
      [-264.4, -52.5],
      [-268.2, -52.2],
      [-283, -60.6],
    ],
    1.35,
    1.3,
  );
  const { settingsFor } = WeirPool.surfaceEffects;
  addSurface("brick", { map: createBrickTexture(), ...settingsFor("brick") });
  addSurface("roof", { map: createRoofTexture(), ...settingsFor("tiles") });
  addSurface("glass", { map: createGlassAtlas(), roughness: 0.3 }, { castShadow: false });
  addSurface("plain", settingsFor("plain"));
  addSurface(
    "grass",
    { map: createGrassTexture(), roughness: 1, envMapIntensity: 0.4 },
    { castShadow: false },
  );
  addSurface("hedge", { map: createHedgeTexture(), roughness: 1 });
  addSurface(
    "railing",
    { map: createRailingTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide },
    { castShadow: false },
  );
  return group;
};
