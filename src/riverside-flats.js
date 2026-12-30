/* The riverside flats upstream of the Anglers, with their garden and river wall. */

/** Outline of the flats' raised garden, which plants its own trees; [x, z] pairs starting at its downstream river corner. */
WeirPool.RIVERSIDE_GARDEN = [
  [-117, 30],
  [-113.5, 30.1],
  [-104.6, 32.1],
  [-97.6, 35],
  [-77.7, 42.8],
  [-57.4, 50.4],
  [-6, 69.8],
  [-8, 80],
  [-36, 115.5],
  [-52, 137],
  [-68, 160.5],
  [-74, 165.5],
  [-79, 161.5],
  [-98, 151],
  [-106, 150],
  [-113, 153.5],
  [-129.5, 142.5],
  [-133, 128],
  [-150.5, 106],
  [-151.5, 92],
  [-121.5, 38],
];

/**
 * Build the flats, their garden and the piled river wall.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createRiversideFlats = () => {
  const { LEVELS } = WeirPool.world;
  const { seededRandom, canvasTexture, lerp, clamp, rodBetween, walkPolyline } = WeirPool.util;
  const random = seededRandom(61);
  const group = new THREE.Group();

  const STOREY = 3.05;
  const TERRACE = LEVELS.ground + 1;
  const RIVER_EDGE = [
    [-126.3, 27.8],
    [-123.3, 23.5],
    [-112.2, 24.6],
    [-102.9, 26.8],
    [-95.5, 29.8],
    [-90.8, 31.7],
    [-75.6, 37.6],
    [-55.4, 45.2],
    [0.4, 66.3],
    [5.7, 68.3],
  ];
  const STEPS_ALONG = [9.5, 52, 71, 104];
  const TINT = {
    plain: [1, 1, 1],
    shade: [0.72, 0.74, 0.78],
    white: [0.83, 0.82, 0.78],
    slab: [0.55, 0.54, 0.51],
    dark: [0.035, 0.04, 0.045],
    paving: [0.42, 0.39, 0.34],
    plant: [0.4, 0.42, 0.43],
    cap: [0.42, 0.39, 0.33],
  };

  /**
   * The four blocks, measured from the map and a drone photograph. Each has a frame running inland from its
   * downstream river corner, and masses in that frame. A mass is a stack of tiers up to a storey count, each inset on its
   * [near, river, far, back] sides. A tier's walls are metal cladding dressed with sections:
   * [from, to, proud, bottom storey, top storey, skin, window pattern], measured left to right as seen from outside.
   * Patterns: w window pair, n narrow window, g window in a grey strip, d doors, b doors with balcony, W white-framed bay.
   */
  const BLOCKS = [
    {
      origin: [-115.1, 45.8],
      inland: [-0.494, 0.869],
      base: 0.9,
      masses: [
        {
          u: [0.7, 38.6],
          v: [0.7, 17.3],
          tiers: [
            {
              to: 5,
              inset: [0, 0, 0, 0],
              near: [
                [-0.7, 4.2, 0.7, 0, 4, "brick", "w"],
                [4.2, 11.8, 0.45, 0, 4, "brick", ".ww"],
                [-0.7, 11.8, 0.6, 4, 5, "metal", "w.ww"],
                [11.8, 14.4, 0, 0, 5, "none", "w"],
                [14.4, 36.2, 0.9, 0, 5, "brick", "wwbbw"],
                [36.2, 38, 0, 0, 5, "none", "n"],
              ],
              river: [
                [-0.7, 3.6, 0.7, 0, 4, "brick", "n"],
                [3.6, 9.4, 0, 0, 4, "none", "b"],
                [9.4, 17.3, 0.7, 0, 4, "brick", "wb"],
                [-0.7, 17.3, 0.6, 4, 5, "metal", "ddw"],
              ],
            },
            {
              to: 6,
              inset: [0.7, 4.4, 0.7, -0.6],
              near: [[0, 34, 0, 5, 6, "none", "wwn.ddwddwn"]],
              river: [[0, 15, 0, 5, 6, "none", "dddd"]],
            },
          ],
        },
        {
          u: [38, 67],
          v: [-1.5, 16.4],
          tiers: [
            {
              to: 5,
              inset: [0, 0, 0, 0],
              near: [
                [0.6, 27, 0.7, 0, 5, "brick", "bwwbwwn"],
                [27, 29, 0, 0, 5, "none", "n"],
              ],
            },
            { to: 6, inset: [0.8, 0, 0.8, 0.8], near: [[0, 28, 0, 5, 6, "none", "dwdnddwdw"]] },
          ],
        },
      ],
    },
    {
      origin: [-78.4, 61.1],
      inland: [-0.544, 0.838],
      base: 1.3,
      masses: [
        {
          u: [0.7, 22.2],
          v: [0.7, 22.2],
          tiers: [
            {
              to: 5,
              inset: [0, 0, 0, 0],
              near: [
                [0, 2.6, 0, 0, 5, "none", "d"],
                [2.6, 15.4, 0.7, 0, 5, "brick", "ggg"],
                [15.4, 21.5, 0, 0, 5, "none", "b"],
              ],
              river: [
                [-0.7, 15.8, 0.7, 0, 5, "brick", "gggg"],
                [15.8, 21.5, 0, 0, 5, "none", "b"],
              ],
            },
            {
              to: 7,
              inset: [1.3, 1.5, 1.3, 1.3],
              near: [
                [1.4, 4.6, 0, 5, 7, "none", "n"],
                [5, 11.6, 0.6, 5, 7, "white", "WWW"],
                [12.5, 18, 0, 5, 7, "none", "w"],
              ],
              river: [
                [0.6, 7.4, 0.6, 5, 7, "white", "WW"],
                [8, 12, 0, 5, 7, "none", "n"],
                [12, 18.5, 0, 5, 7, "none", "b"],
              ],
            },
          ],
        },
      ],
    },
    {
      origin: [-101, 97.7],
      inland: [-0.541, 0.841],
      base: 1.4,
      masses: [
        {
          u: [0.7, 48.5],
          v: [0.7, 20.7],
          tiers: [
            {
              to: 4,
              inset: [0, 0, 0, 0],
              near: [
                [2.6, 11.4, 0.7, 0, 4, "brick", "ww"],
                [11.4, 17.7, 0.3, 0, 4, "brick", "b"],
                [17.7, 29.7, 0.7, 0, 4, "brick", "www"],
                [29.7, 36, 0.3, 0, 4, "brick", "b"],
                [36, 47, 0.7, 0, 4, "brick", "ww"],
              ],
              river: [
                [-0.7, 15.3, 0.7, 0, 4, "brick", "gwwg"],
                [15.3, 20, 0, 0, 4, "none", "b"],
              ],
            },
            {
              to: 6,
              inset: [0.6, 0.8, 0.8, 0.8],
              near: [
                [1.8, 10.4, 0.7, 4, 6, "white", "WW"],
                [10.6, 17, 0, 4, 6, "none", "wn"],
                [17.3, 29, 0.7, 4, 6, "white", "WWW"],
                [29.4, 35, 0, 4, 6, "none", "wn"],
                [35.3, 44, 0.7, 4, 6, "white", "WW"],
              ],
              river: [
                [4, 14, 0.7, 4, 6, "white", "WW"],
                [14, 18.4, 0, 4, 6, "none", "b"],
              ],
            },
            {
              to: 7,
              inset: [1.8, 2.4, 1.8, 1.8],
              near: [[0, 43, 0, 6, 7, "none", "ddwwdddwwddd"]],
              river: [[0, 16, 0, 6, 7, "none", "dddd"]],
            },
          ],
        },
      ],
    },
    {
      origin: [-32.7, 73.6],
      inland: [-0.57, 0.822],
      base: 1.6,
      masses: [
        {
          u: [0.7, 96],
          v: [0.7, 17.2],
          tiers: [
            {
              to: 5,
              inset: [0, 0, 0, 0],
              near: [
                [-0.7, 4.8, 0.7, 0, 4, "brick", "w"],
                [4.8, 10.9, 0.45, 0, 4, "brick", "ww"],
                [-0.7, 10.9, 0.5, 4, 5, "metal", "www"],
                [10.9, 13.7, 0, 0, 5, "none", "w"],
                [13.7, 23.5, 0.8, 0, 5, "brick", "wbb"],
                [23.5, 35.8, 0.4, 0, 5, "brick", "wwbw"],
                [36.7, 54, 2.2, 0, 5, "brick", "wbwwbw"],
                [54, 57.5, 0, 0, 5, "none", "w"],
                [57.5, 68.5, 2.2, 0, 5, "brick", "wnbn"],
                [68.5, 72, 0, 0, 5, "none", "w"],
                [72, 95.3, 0.7, 0, 5, "brick", "wwbwnbw"],
              ],
              river: [
                [-0.7, 6, 0.7, 0, 4, "brick", "w"],
                [6, 11, 0, 0, 4, "none", "b"],
                [11, 17.2, 0.7, 0, 4, "brick", "w"],
                [-0.7, 17.2, 0.6, 4, 5, "metal", "wdw"],
              ],
            },
            {
              to: 6,
              inset: [0.7, 4, 0.7, 0.8],
              near: [[0, 90, 0, 5, 6, "none", "wwwdwwdwwdwwnwwdwwdwwn"]],
              river: [[0, 15, 0, 5, 6, "none", "dddd"]],
            },
          ],
        },
      ],
    },
  ];

  /** Start an empty triangle list for one material. */
  const emptySurface = () => ({ positions: [], normals: [], uvs: [], colors: [] });
  const surfaces = {
    brick: emptySurface(),
    metal: emptySurface(),
    glass: emptySurface(),
    plain: emptySurface(),
    railing: emptySurface(),
    ground: emptySurface(),
    piling: emptySurface(),
  };
  const terracePlants = [];

  /** Append a flat quad, its corners given anticlockwise from bottom left as seen from outside. */
  function pushQuad({ positions, normals, uvs, colors }, corners, cornerUvs, tint = TINT.plain) {
    const [a, b, , d] = corners;
    const [ex, ey, ez] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [fx, fy, fz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const [nx, ny, nz] = [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx];
    const size = Math.hypot(nx, ny, nz) || 1;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      normals.push(nx / size, ny / size, nz / size);
      uvs.push(...cornerUvs[i]);
      colors.push(...tint);
    }
  }

  /** Corner texture coordinates of a rectangle. */
  const uvRect = (u0, v0, u1, v1) => [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ];

  /** Append a box against a wall: s along it, y up and o outwards. Its hidden back is left out. */
  function pushWallBox(surface, wall, [s0, s1], [y0, y1], [o0, o1], tint) {
    const at = wall.at;
    pushQuad(
      surface,
      [at(s0, y0, o1), at(s1, y0, o1), at(s1, y1, o1), at(s0, y1, o1)],
      uvRect(s0, y0, s1, y1),
      tint,
    );
    pushQuad(
      surface,
      [at(s0, y0, o0), at(s0, y0, o1), at(s0, y1, o1), at(s0, y1, o0)],
      uvRect(o0, y0, o1, y1),
      tint,
    );
    pushQuad(
      surface,
      [at(s1, y0, o1), at(s1, y0, o0), at(s1, y1, o0), at(s1, y1, o1)],
      uvRect(o0, y0, o1, y1),
      tint,
    );
    pushQuad(
      surface,
      [at(s0, y1, o1), at(s1, y1, o1), at(s1, y1, o0), at(s0, y1, o0)],
      uvRect(s0, o0, s1, o1),
      tint,
    );
    pushQuad(
      surface,
      [at(s0, y0, o0), at(s1, y0, o0), at(s1, y0, o1), at(s0, y0, o1)],
      uvRect(s0, o0, s1, o1),
      tint,
    );
  }

  /** Describe a wall by its left end, unit direction to the right as seen from outside, and length. */
  function createWall([x, z], [rx, rz], length) {
    return { length, at: (s, y, o = 0) => [x + rx * s - rz * o, y, z + rz * s + rx * o] };
  }

  /** Lay a rectangle [u0, u1, v0, v1] in a block's frame, giving its corners and its walls in [near, river, far, back] order. */
  function layRectangle({ origin: [ox, oz], inland: [dx, dz] }, [u0, u1, v0, v1]) {
    const at = (u, v) => [ox + dx * u + dz * v, oz + dz * u - dx * v];
    const walls = [
      createWall(at(u0, v0), [dx, dz], u1 - u0),
      createWall(at(u0, v1), [-dz, dx], v1 - v0),
      createWall(at(u1, v1), [-dx, -dz], u1 - u0),
      createWall(at(u1, v0), [dz, -dx], v1 - v0),
    ];
    return { corners: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], walls };
  }

  /** Shrink a rectangle by its [near, river, far, back] insets; negative values grow it. */
  const insetRectangle = ([u0, u1, v0, v1], [near, river, far, back]) => [
    u0 + river,
    u1 - back,
    v0 + near,
    v1 - far,
  ];

  /** Join two rectangles at different heights with sloping or upright sides. */
  function pushRing(surface, block, lower, lowerY, upper, upperY, tint) {
    const uppers = layRectangle(block, upper).walls;
    layRectangle(block, lower).walls.forEach((wall, i) => {
      const top = uppers[i];
      const rise = Math.hypot(upperY - lowerY, (wall.length - top.length) / 2);
      pushQuad(
        surface,
        [
          wall.at(0, lowerY),
          wall.at(wall.length, lowerY),
          top.at(top.length, upperY),
          top.at(0, upperY),
        ],
        uvRect(0, 0, wall.length, rise),
        tint,
      );
    });
  }

  /** Cover a rectangle with a level surface. */
  function pushDeck(surface, block, rectangle, y, tint) {
    const corners = layRectangle(block, rectangle).corners.map(([x, z]) => [x, y, z]);
    pushQuad(
      surface,
      corners,
      surface === surfaces.ground ? corners.map(([x, , z]) => groundUv(x, z)) : uvRect(0, 0, 1, 1),
      tint,
    );
  }

  const gardenXs = WeirPool.RIVERSIDE_GARDEN.map(([x]) => x);
  const gardenZs = WeirPool.RIVERSIDE_GARDEN.map(([, z]) => z);
  const plot = {
    minX: Math.min(...gardenXs) - 1,
    maxX: Math.max(...gardenXs) + 1,
    minZ: Math.min(...gardenZs) - 1,
    maxZ: Math.max(...gardenZs) + 1,
  };

  /** Texture coordinates of a map position in the garden's painted plan. */
  const groundUv = (x, z) => [
    (x - plot.minX) / (plot.maxX - plot.minX),
    1 - (z - plot.minZ) / (plot.maxZ - plot.minZ),
  ];

  const GLASS_KINDS = { window: 0, doors: 1, lattice: 2 };

  /** Set a glazed opening on a wall, choosing one of its painted variants. */
  function pushGlass(wall, centre, width, bottom, height, proud, kind) {
    const [u, v] = [Math.floor(random() * 4) / 4, 1 - (GLASS_KINDS[kind] + 1) / 4];
    const [s0, s1] = [centre - width / 2, centre + width / 2];
    const o = proud + 0.03;
    const tone = 0.8 + random() * 0.35;
    pushQuad(
      surfaces.glass,
      [
        wall.at(s0, bottom, o),
        wall.at(s1, bottom, o),
        wall.at(s1, bottom + height, o),
        wall.at(s0, bottom + height, o),
      ],
      uvRect(u + 0.004, v + 0.004, u + 0.246, v + 0.246),
      [tone, tone, tone],
    );
  }

  /** Run a railing panel between two (along, outward) points of a wall, with a handrail. */
  function pushRailing(wall, [s0, o0], [s1, o1], bottom) {
    const length = Math.hypot(s1 - s0, o1 - o0);
    pushQuad(
      surfaces.railing,
      [
        wall.at(s0, bottom, o0),
        wall.at(s1, bottom, o1),
        wall.at(s1, bottom + 1.08, o1),
        wall.at(s0, bottom + 1.08, o0),
      ],
      uvRect(0, 0, length, 1),
    );
  }

  /** Hang a slab balcony with dark railings on a wall. */
  function pushBalcony(wall, centre, width, floor, proud) {
    const [s0, s1, front] = [centre - width / 2, centre + width / 2, proud + 1.45];
    pushWallBox(surfaces.plain, wall, [s0, s1], [floor - 0.2, floor], [proud, front], TINT.slab);
    pushRailing(wall, [s0, front - 0.05], [s1, front - 0.05], floor);
    pushRailing(wall, [s0 + 0.04, proud], [s0 + 0.04, front], floor);
    pushRailing(wall, [s1 - 0.04, front], [s1 - 0.04, proud], floor);
  }

  /** Fill one cell of a wall, on one storey, with the opening named by a pattern letter. */
  function pushOpening(wall, letter, centre, cell, floor, proud) {
    if (letter === "w")
      pushGlass(wall, centre, Math.min(1.4, cell * 0.8), floor + 0.5, 1.95, proud, "window");
    if (letter === "n") pushGlass(wall, centre, 0.8, floor + 0.5, 1.95, proud, "window");
    if (letter === "g") pushGlass(wall, centre, 1.25, floor + 0.5, 1.95, proud + 0.05, "window");
    if (letter === "d")
      pushGlass(wall, centre, Math.min(2.7, cell * 0.8), floor + 0.08, 2.4, proud, "doors");
    if (letter === "W") pushGlass(wall, centre, cell * 0.8, floor + 0.25, 2.45, proud, "lattice");
    if (letter === "b") {
      pushGlass(wall, centre, Math.min(2.8, cell * 0.8), floor + 0.05, 2.4, proud, "doors");
      if (floor > TERRACE + STOREY * 0.6)
        pushBalcony(wall, centre, Math.min(4.6, cell * 0.95), floor, proud);
    }
  }

  /** Dress part of a wall with a projecting skin, grey strips and openings. */
  function pushSection(wall, base, [from, to, proud, bottom, top, skin, pattern]) {
    const floorOf = (storey) => base + storey * STOREY;
    const foot = bottom === 0 ? LEVELS.ground : floorOf(bottom) - 0.15;
    const crown = floorOf(top) + (skin === "none" ? 0 : 0.4);
    if (skin === "brick") {
      const shade = 0.93 + random() * 0.1;
      pushWallBox(
        surfaces.brick,
        wall,
        [from, to],
        [foot, crown],
        [0, proud],
        [shade, shade, shade],
      );
      pushWallBox(
        surfaces.plain,
        wall,
        [from - 0.03, to + 0.03],
        [crown, crown + 0.08],
        [0, proud + 0.05],
        TINT.slab,
      );
    }
    if (skin === "metal")
      pushWallBox(surfaces.metal, wall, [from, to], [foot, crown], [0, proud], TINT.plain);
    if (skin === "white")
      pushWallBox(surfaces.plain, wall, [from, to], [foot, crown], [0, proud], TINT.white);
    const cell = (to - from) / pattern.length;
    [...pattern].forEach((letter, i) => {
      const centre = from + (i + 0.5) * cell;
      if (letter === "g")
        pushWallBox(
          surfaces.metal,
          wall,
          [centre - 0.8, centre + 0.8],
          [foot, crown - 0.7],
          [proud, proud + 0.04],
          TINT.shade,
        );
      for (let storey = bottom; storey < top; storey++)
        pushOpening(wall, letter, centre, cell, floorOf(storey), proud);
    });
  }

  /** Invent alternating brick and metal sections for a wall that the photograph does not show. */
  function plainSections(length, bottom, top) {
    const bays = Math.max(1, Math.round(length / 13));
    const bay = length / bays;
    return Array.from({ length: bays }, (_, i) => [
      [
        i * bay,
        (i + 0.8) * bay,
        0.6,
        bottom,
        top,
        bottom ? "none" : "brick",
        i % 2 ? "wwbw" : "wbww",
      ],
      [(i + 0.8) * bay, (i + 1) * bay, 0, bottom, top, "none", "w"],
    ]).flat();
  }

  /** Cap a mass with an overhanging fascia, a sloping seamed edge, a sedum bed, plant boxes and vents. */
  function addRoof(block, rectangle, y) {
    const grown = (by) => insetRectangle(rectangle, [-by, -by, -by, -by]);
    pushRing(surfaces.metal, block, grown(0), y - 0.12, grown(0.75), y - 0.05, TINT.shade);
    pushRing(
      surfaces.metal,
      block,
      grown(0.75),
      y - 0.05,
      grown(0.75),
      y + 0.25,
      [1.12, 1.13, 1.15],
    );
    pushRing(
      surfaces.metal,
      block,
      grown(0.75),
      y + 0.25,
      grown(-1.1),
      y + 0.72,
      [1.25, 1.26, 1.28],
    );
    pushDeck(surfaces.ground, block, grown(-1.1), y + 0.72, TINT.plain);
    const [u0, u1, v0, v1] = rectangle;
    const middle = (v0 + v1) / 2;
    for (let u = u0 + 6 + random() * 3; u < u1 - 5; u += 15 + random() * 5) {
      for (const [length, breadth, height, shift] of [
        [6.4, 4, 0.75, 0],
        [2.6, 2, 1.25, 1.2],
        [1, 0.8, 1.6, -1.8],
      ]) {
        const box = [
          u + shift - length / 2,
          u + shift + length / 2,
          middle - breadth / 2,
          middle + breadth / 2,
        ];
        pushRing(surfaces.plain, block, box, y + 0.6, box, y + 0.72 + height, TINT.plant);
        pushDeck(surfaces.plain, block, box, y + 0.72 + height, TINT.slab);
      }
    }
  }

  /** Rail a roof terrace above the wall below and stand planters along its river side. */
  function addTerrace(block, rectangle, y) {
    layRectangle(block, rectangle)
      .walls.slice(0, 3)
      .forEach((wall, side) => {
        pushRailing(wall, [0, 0.3], [wall.length, 0.3], y + 0.25);
        for (let s = 0.8; s < wall.length - 0.6; s += side === 1 ? 1.1 : 6.5) {
          if (random() < 0.3) continue;
          const [x, , z] = wall.at(s + random(), y, -0.35);
          terracePlants.push({ x, z, y: y + 0.1, height: 0.8 + random() * 0.9 });
        }
      });
  }

  /** Raise one block: every mass, tier by tier, then its roof. */
  function addBlock(block) {
    const base = LEVELS.ground + block.base;
    for (const { u, v, tiers } of block.masses) {
      let rectangle = [...u, ...v];
      let storeysBelow = 0;
      tiers.forEach(({ to, inset, near, river, far, back }, level) => {
        rectangle = insetRectangle(rectangle, inset);
        const [bottomY, topY] = [
          level ? base + storeysBelow * STOREY : LEVELS.ground,
          base + to * STOREY,
        ];
        pushRing(surfaces.metal, block, rectangle, bottomY, rectangle, topY, TINT.plain);
        layRectangle(block, rectangle).walls.forEach((wall, side) => {
          const sections =
            [near, river, far, back][side] ?? plainSections(wall.length, storeysBelow, to);
          for (const section of sections) pushSection(wall, base, section);
        });
        if (level < tiers.length - 1) {
          pushDeck(surfaces.plain, block, rectangle, topY + 0.02, TINT.paving);
          addTerrace(block, rectangle, topY);
        } else {
          addRoof(block, rectangle, topY);
        }
        storeysBelow = to;
      });
    }
  }

  /** Shift an open or closed line sideways with mitred corners; positive moves to the right of travel seen from above. */
  function offsetLine(points, distance, isClosed = false) {
    const count = points.length;
    const normalAt = (i) => {
      const [[ax, az], [bx, bz]] = [points[(i + count) % count], points[(i + 1) % count]];
      const length = Math.hypot(bx - ax, bz - az);
      return [-(bz - az) / length, (bx - ax) / length];
    };
    return points.map(([x, z], i) => {
      const [ax, az] = normalAt(isClosed || i > 0 ? i - 1 : 0);
      const [bx, bz] = normalAt(isClosed || i < count - 1 ? i : count - 2);
      const scale = distance / Math.max(0.4, 1 + ax * bx + az * bz);
      return [x + (ax + bx) * scale, z + (az + bz) * scale];
    });
  }

  /** Paint the garden's plan: lawn, sandy gravel, and the sedum and gravel that the roofs above borrow from it. */
  function createGroundTexture() {
    const scale = 7;
    return canvasTexture(
      (plot.maxX - plot.minX) * scale,
      (plot.maxZ - plot.minZ) * scale,
      (context, w, h) => {
        const trace = (points) => {
          context.beginPath();
          for (const [x, z] of points)
            context.lineTo((x - plot.minX) * scale, (z - plot.minZ) * scale);
        };
        const speckle = (colors, count, size) => {
          for (let i = 0; i < count; i++) {
            context.fillStyle = colors[i % colors.length];
            context.fillRect(
              random() * w,
              random() * h,
              size * (0.5 + random()),
              size * (0.5 + random()),
            );
          }
        };
        context.fillStyle = "#66793c";
        context.fillRect(0, 0, w, h);
        speckle(["rgba(140,150,80,0.35)", "rgba(60,80,35,0.4)"], 6000, 9);
        context.lineCap = context.lineJoin = "round";
        const river = RIVER_EDGE.slice(1);
        const paths = [
          [offsetLine(river, 13.5).slice(1, -1), 5.5],
          [
            [
              [-111, 39],
              [-104, 42],
              [-95, 46],
            ],
            9,
          ],
          [
            [
              [-95, 46],
              [-92, 66],
              [-104.3, 80.2],
              [-112, 93],
            ],
            3,
          ],
          [
            [
              [-72, 55.5],
              [-55, 68],
              [-57, 81],
              [-63.5, 95],
              [-77, 113],
              [-104, 149],
            ],
            3,
          ],
          [
            [
              [-46, 60],
              [-24, 71],
            ],
            4,
          ],
        ];
        for (const [points, breadth] of paths) {
          context.strokeStyle = "#c2a67b";
          context.lineWidth = breadth * scale;
          trace(points);
          context.stroke();
        }
        context.fillStyle = "#4a4a26";
        const front = offsetLine(river, 6);
        trace([...front, ...offsetLine(river, 9.6).reverse()]);
        context.fill();
        context.save();
        context.beginPath();
        for (const block of BLOCKS) {
          for (const { u, v } of block.masses)
            layRectangle(block, [u[0] - 1, u[1] + 1, v[0] - 1, v[1] + 1]).corners.forEach(
              ([x, z], i) =>
                context[i ? "lineTo" : "moveTo"]((x - plot.minX) * scale, (z - plot.minZ) * scale),
            );
        }
        context.clip();
        context.fillStyle = "#756b4c";
        context.fillRect(0, 0, w, h);
        speckle(
          [
            "rgba(98,104,58,0.5)",
            "rgba(112,92,64,0.45)",
            "rgba(145,135,104,0.4)",
            "rgba(80,78,50,0.5)",
          ],
          26000,
          7,
        );
        context.restore();
      },
    );
  }

  /** Raise the garden above the riverside walk on a planted slope, with stone steps up from the walk. */
  function addGarden() {
    const outer = WeirPool.RIVERSIDE_GARDEN;
    const inner = offsetLine(outer, 1.5, true);
    const pushFace = (points) =>
      points.forEach(([x, y, z]) => {
        surfaces.ground.positions.push(x, y, z);
        surfaces.ground.normals.push(0, 1, 0);
        surfaces.ground.uvs.push(...groundUv(x, z));
        surfaces.ground.colors.push(...TINT.plain);
      });
    outer.forEach(([x, z], i) => {
      const next = (i + 1) % outer.length;
      const [a, b, c, d] = [
        [x, LEVELS.ground, z],
        [outer[next][0], LEVELS.ground, outer[next][1]],
        [inner[next][0], TERRACE, inner[next][1]],
        [inner[i][0], TERRACE, inner[i][1]],
      ];
      pushFace([a, c, b, a, d, c]);
    });
    const contour = inner.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const corners = [a, b, c].map((i) => [inner[i][0], TERRACE, inner[i][1]]);
      const [[ax, , az], [bx, , bz], [cx, , cz]] = corners;
      pushFace((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0 ? corners.reverse() : corners);
    }
    const walk = offsetLine(RIVER_EDGE.slice(1), 5.2);
    for (const along of STEPS_ALONG) {
      const [{ x, z, angle }] = walkPolyline(walk, 1000, along);
      const wall = createWall([x, z], [-Math.sin(angle), -Math.cos(angle)], 2);
      for (let step = 0; step < 6; step++)
        pushWallBox(
          surfaces.plain,
          wall,
          [-1.1, 1.1],
          [LEVELS.ground, LEVELS.ground + 0.18 * (step + 1)],
          [-3.2, -step * 0.36],
          TINT.cap,
        );
    }
  }

  /** Face the river wall with ribbed piling under a concrete cap, close the walk's railing and hang the noticeboard. */
  function addRiverWall() {
    const RIBS = [
      [0, 0.07],
      [0.28, 0.07],
      [0.4, 0.36],
      [0.78, 0.36],
      [0.9, 0.07],
      [1, 0.07],
    ];
    let along = 0;
    for (let i = 1; i < RIVER_EDGE.length; i++) {
      const [[ax, az], [bx, bz]] = [RIVER_EDGE[i], RIVER_EDGE[i - 1]];
      const length = Math.hypot(bx - ax, bz - az);
      const wall = createWall([ax, az], [(bx - ax) / length, (bz - az) / length], length);
      const ribs = Math.max(1, Math.round(length));
      for (let rib = 0; rib < ribs; rib++) {
        for (let k = 1; k < RIBS.length; k++) {
          const [[t0, o0], [t1, o1]] = [RIBS[k - 1], RIBS[k]];
          const [s0, s1] = [((rib + t0) / ribs) * length, ((rib + t1) / ribs) * length];
          const u = (along + rib) / 8;
          const lit = o1 > 0.2 && o0 > 0.2 ? 1.35 : o0 < 0.1 && o1 < 0.1 ? 0.38 : 0.7;
          pushQuad(
            surfaces.piling,
            [
              wall.at(s0, -1.1, o0),
              wall.at(s1, -1.1, o1),
              wall.at(s1, 2.6, o1),
              wall.at(s0, 2.6, o0),
            ],
            uvRect(u + t0 / 8, 0, u + t1 / 8, 1),
            [lit, lit, lit],
          );
        }
      }
      pushWallBox(
        surfaces.plain,
        wall,
        [-0.12, length + 0.12],
        [2.5, 2.92],
        [-0.32, 0.46],
        TINT.cap,
      );
      along += ribs;
    }
    const railings = offsetLine(RIVER_EDGE.slice(1), 0.55);
    for (let i = 1; i < railings.length; i++) {
      const [[ax, az], [bx, bz]] = [railings[i], railings[i - 1]];
      const length = Math.hypot(bx - ax, bz - az);
      pushRailing(
        createWall([ax, az], [(bx - ax) / length, (bz - az) / length], length),
        [0, 0],
        [length, 0],
        LEVELS.ground,
      );
    }
    const [{ x, z, angle }] = walkPolyline(RIVER_EDGE.slice(1), 1000, 9);
    const board = createWall([x, z], [-Math.sin(angle), -Math.cos(angle)], 1);
    pushWallBox(surfaces.plain, board, [-1.75, 1.75], [2.98, 3.88], [-0.48, -0.42], TINT.dark);
    pushQuad(
      surfaces.glass,
      [
        board.at(-1.7, 3.02, -0.4),
        board.at(1.7, 3.02, -0.4),
        board.at(1.7, 3.84, -0.4),
        board.at(-1.7, 3.84, -0.4),
      ],
      uvRect(0.004, 0.004, 0.996, 0.246),
    );
  }

  /** Paint tiling London stock brick, 3.6 m wide by 2.4 m high. */
  function createBrickTexture() {
    const texture = canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#cbbb98";
        context.fillRect(0, 0, w, h);
        for (let row = 0; row < 32; row++) {
          for (let column = 0; column < 16; column++) {
            const shade = 0.92 + random() * 0.13 - (random() < 0.04 ? 0.12 : 0);
            context.fillStyle = `rgb(${212 * shade},${177 * shade},${114 * shade})`;
            context.fillRect(column * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14);
          }
        }
      },
      { repeat: true },
    );
    texture.repeat.set(1 / 3.6, 1 / 2.4);
    return texture;
  }

  /** Paint tiling grey standing-seam cladding, four trays to 2 m. */
  function createSeamTexture() {
    const texture = canvasTexture(
      256,
      64,
      (context, w, h) => {
        for (let tray = 0; tray < 4; tray++) {
          const shade = 138 + random() * 16;
          context.fillStyle = `rgb(${shade * 0.985},${shade * 0.99},${shade})`;
          context.fillRect(tray * 64, 0, 64, h);
          context.fillStyle = "rgba(35,38,44,0.75)";
          context.fillRect(tray * 64, 0, 6, h);
          context.fillStyle = "rgba(225,228,232,0.7)";
          context.fillRect(tray * 64 + 6, 0, 4, h);
        }
      },
      { repeat: true },
    );
    texture.repeat.set(1 / 2, 1);
    return texture;
  }

  /** Paint one glazed opening of dark-framed panes, some with pale curtains. */
  function paintGlazing(context, size, { frame, thickness, columns, rows, curtain }) {
    context.fillStyle = frame;
    context.fillRect(0, 0, size, size);
    const [left, top] = [thickness, thickness];
    const sum = columns.reduce((a, b) => a + b, 0);
    let x = left;
    for (const column of columns) {
      const breadth = ((size - thickness * (columns.length + 1)) * column) / sum;
      let y = top;
      for (const row of rows) {
        const height = (size - thickness * (rows.length + 1)) * row;
        const glass = context.createLinearGradient(x, y, x + breadth * 0.5, y + height);
        glass.addColorStop(0, "#87959e");
        glass.addColorStop(0.45, "#46525a");
        glass.addColorStop(1, "#262e33");
        context.fillStyle = glass;
        context.fillRect(x, y, breadth, height);
        if (random() < curtain) {
          context.fillStyle = "rgba(214,208,194,0.55)";
          context.fillRect(x, y, breadth * (0.25 + random() * 0.4), height);
        }
        y += height + thickness;
      }
      x += breadth + thickness;
    }
  }

  /** Paint the atlas of windows, balcony doors, white-framed bay lights and the river noticeboard. */
  function createGlassAtlas() {
    return canvasTexture(1024, 1024, (context) => {
      const size = 256;
      const styles = [
        { frame: "#33383c", thickness: 13, columns: [1, 1.5], rows: [0.72, 0.28], curtain: 0.2 },
        { frame: "#33383c", thickness: 10, columns: [1, 1, 1], rows: [1], curtain: 0.22 },
        { frame: "#3f4549", thickness: 11, columns: [1, 1], rows: [1], curtain: 0.3 },
      ];
      styles.forEach((style, row) => {
        for (let variant = 0; variant < 4; variant++) {
          context.save();
          context.translate(variant * size, row * size);
          paintGlazing(context, size, style);
          context.restore();
        }
      });
      context.fillStyle = "#1c2a55";
      context.fillRect(0, size * 3, 1024, size);
      context.fillStyle = "#e6e8ea";
      for (const [y, height, reach] of [
        [40, 26, 720],
        [92, 54, 560],
        [178, 30, 800],
      ]) {
        for (let x = 512 - reach / 2; x < 512 + reach / 2;) {
          const word = 40 + random() * 90;
          context.fillRect(x, size * 3 + y, Math.min(word, 512 + reach / 2 - x), height);
          x += word + 18;
        }
      }
    });
  }

  /** Paint a metre of dark vertical-bar railing. */
  function createRailingTexture() {
    const texture = canvasTexture(
      128,
      128,
      (context, w, h) => {
        context.clearRect(0, 0, w, h);
        context.fillStyle = "#23282b";
        for (let bar = 0; bar < 9; bar++) context.fillRect((bar + 0.3) * (w / 9), 0, 4.5, h);
        context.fillRect(0, 0, w, 8);
        context.fillRect(0, h - 12, w, 6);
      },
      { repeat: true },
    );
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  /** Paint 8 m of weathered piling from cap to river bed, stained dark and green about the waterline. */
  function createPilingTexture() {
    return canvasTexture(
      1024,
      256,
      (context, w, h) => {
        const waterline = h * (2.6 / 3.7);
        const wash = context.createLinearGradient(0, 0, 0, h);
        wash.addColorStop(0, "#a99b7c");
        wash.addColorStop(0.42, "#9a8c6c");
        wash.addColorStop(0.54, "#6d6a45");
        wash.addColorStop(0.62, "#35372a");
        wash.addColorStop(1, "#1d201a");
        context.fillStyle = wash;
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
          const top = random() * waterline * 0.7;
          context.fillStyle = [
            "rgba(70,58,40,0.16)",
            "rgba(196,186,158,0.16)",
            "rgba(92,98,60,0.16)",
          ][i % 3];
          context.fillRect(random() * w, top, 2 + random() * 9, 20 + random() * 130);
        }
      },
      { repeat: true },
    );
  }

  /** Turn a triangle list into a mesh. */
  function addSurface({ positions, normals, uvs, colors }, material, { castShadow = true } = {}) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values, size] of [
      ["position", positions, 3],
      ["normal", normals, 3],
      ["uv", uvs, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    const mesh = new THREE.Mesh(geometry, material);
    Object.assign(mesh, { castShadow, receiveShadow: true });
    group.add(mesh);
  }

  const FOLIAGE = { leaves: 0, blossom: 1, hedge: 2, twigs: 3 };

  /** Paint the two-by-two foliage atlas: leafy spray, white blossom, close clipped hedge and loose twigs. */
  function createFoliageAtlas() {
    const size = 256;
    return canvasTexture(size * 2, size * 2, (context) => {
      const leaf = (x, y, length, breadth, tone = [232, 238, 206]) => {
        const shade = 0.66 + random() * 0.44;
        context.fillStyle = `rgb(${tone.map((channel) => Math.min(255, channel * shade)).join()})`;
        context.beginPath();
        context.ellipse(x, y, length, breadth, random() * 6.28, 0, 7);
        context.fill();
      };
      const spray = (count, reachPower, length, breadth, tone) => {
        for (let i = 0; i < count; i++) {
          const angle = random() * Math.PI * 2;
          const reach = Math.pow(random(), reachPower) * size * (0.37 + 0.08 * Math.sin(angle * 5));
          leaf(
            size / 2 + Math.cos(angle) * reach,
            size / 2 + Math.sin(angle) * reach,
            length * (0.7 + random()),
            breadth * (0.7 + random() * 0.6),
            tone,
          );
        }
      };
      const painters = [
        () => spray(430, 0.6, 5, 3.2),
        () => {
          spray(330, 0.6, 5, 3, [112, 138, 70]);
          spray(210, 0.55, 4.8, 4.2, [330, 318, 280]);
        },
        () => {
          context.fillStyle = "#8f9676";
          context.fillRect(0, 0, size, size);
          for (let i = 0; i < 2200; i++) leaf(random() * size, random() * size, 5, 3);
        },
        () => {
          for (let twig = 0; twig < 26; twig++) {
            const angle = random() * Math.PI * 2;
            const reach = size * (0.25 + random() * 0.22);
            for (let step = 0.1; step < 1; step += 0.07)
              leaf(
                size / 2 + Math.cos(angle) * reach * step + (random() - 0.5) * 16,
                size / 2 + Math.sin(angle) * reach * step + (random() - 0.5) * 16,
                6,
                2.8,
              );
          }
        },
      ];
      painters.forEach((paint, i) => {
        context.save();
        context.translate((i % 2) * size, Math.floor(i / 2) * size);
        context.beginPath();
        context.rect(2, 2, size - 4, size - 4);
        context.clip();
        paint();
        context.restore();
      });
    });
  }

  /** Texture coordinates inside one foliage tile. */
  const foliageUv = (tile, u, v) => [
    ((tile % 2) + 0.02 + u * 0.96) / 2,
    (1 - Math.floor(tile / 2) + 0.02 + v * 0.96) / 2,
  ];

  /**
   * Scatter leaf cards through a crown one unit tall, over an optional forked trunk.
   * @param {object} shape Card count and size, crown centre height, radii, narrowing towards the top, foliage tile and trunk rods.
   */
  function createPlantModel({
    cards,
    size,
    centre,
    radius,
    tall,
    taper = 0,
    lumps = 0.25,
    tile,
    rods = [],
  }) {
    const surface = emptySurface();
    const [corner, turn] = [new THREE.Vector3(), new THREE.Euler()];
    for (let i = 0; i < cards; i++) {
      const up = 1 - ((i + 0.5) / cards) * 1.86;
      const ring = Math.sqrt(1 - up * up) * (1 - taper * up);
      const angle = i * 2.39996;
      const bump = Math.sin(angle * 2 + up * 3) * Math.cos(up * 5 + angle * 3);
      const reach = (0.6 + random() * 0.4) * (1 + bump * lumps);
      const position = new THREE.Vector3(
        Math.cos(angle) * ring * radius * reach,
        centre + up * tall * reach,
        Math.sin(angle) * ring * radius * reach,
      );
      const normal = new THREE.Vector3(
        Math.cos(angle) * ring,
        up * 0.7 + 0.45,
        Math.sin(angle) * ring,
      ).normalize();
      const light =
        lerp(0.5, 1.05, clamp((up + 0.8) / 1.5, 0, 1)) *
        lerp(0.72, 1.08, clamp((reach - 0.6) / 0.5, 0, 1)) *
        (0.9 + random() * 0.2);
      const warmth = (random() - 0.5) * 0.2;
      const half = size * (0.38 + random() * 0.24);
      turn.set((random() - 0.5) * 2.2, random() * 6.28, random() * 6.28, "YXZ");
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) =>
        corner
          .set(x * half, y * half, 0)
          .applyEuler(turn)
          .add(position)
          .toArray(),
      );
      const start = surface.normals.length;
      pushQuad(
        surface,
        corners,
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].map(([u, v]) => foliageUv(tile, u, v)),
        [light * (1 + warmth), light, light * (1 - warmth * 0.6)],
      );
      for (let k = start; k < surface.normals.length; k += 3) normal.toArray(surface.normals, k);
    }
    for (const [from, to, thick, thin] of rods) {
      const { attributes } = rodBetween(from, to, thick, 5, thin).toNonIndexed();
      surface.positions.push(...attributes.position.array);
      surface.normals.push(...attributes.normal.array);
      for (let k = 0; k < attributes.position.count; k++) {
        surface.uvs.push(...foliageUv(FOLIAGE.hedge, 0.5, 0.5));
        surface.colors.push(0.62, 0.4, 0.52);
      }
    }
    return toPlantGeometry(surface);
  }

  /** Build a clipped ball, one unit across, that instances stretch into hedges. */
  function createHedgeModel() {
    const surface = emptySurface();
    const { attributes } = new THREE.IcosahedronGeometry(0.5, 1);
    for (let i = 0; i < attributes.position.count; i++) {
      const [x, y, z] = [
        attributes.position.getX(i),
        attributes.position.getY(i),
        attributes.position.getZ(i),
      ];
      const light = lerp(0.5, 1, clamp(y + 0.5, 0, 1));
      surface.positions.push(x, y + 0.42, z);
      surface.normals.push(x * 2, y * 2, z * 2);
      surface.uvs.push(...foliageUv(FOLIAGE.hedge, 0.5 + x * 0.9, 0.5 + (y + z) * 0.6));
      surface.colors.push(light, light, light);
    }
    return toPlantGeometry(surface);
  }

  /** Wrap a triangle list as geometry for instancing. */
  function toPlantGeometry({ positions, normals, uvs, colors }) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values, size] of [
      ["position", positions, 3],
      ["normal", normals, 3],
      ["uv", uvs, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    return geometry;
  }

  /** Plant one species as a single instanced mesh. Each plant gives position, height, girth, hue, saturation and lightness. */
  function addPlants(model, material, plants) {
    const mesh = new THREE.InstancedMesh(model, material, plants.length);
    const [matrix, turn, up, color] = [
      new THREE.Matrix4(),
      new THREE.Quaternion(),
      new THREE.Vector3(0, 1, 0),
      new THREE.Color(),
    ];
    plants.forEach(({ x, y, z, height, girth, hue = 0, saturation = 0, lightness = 1 }, i) => {
      turn.setFromAxisAngle(up, random() * 6.28);
      mesh.setMatrixAt(
        i,
        matrix.compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(girth, height, girth)),
      );
      mesh.setColorAt(i, color.setHSL(hue, saturation, lightness));
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  /** Lay out the trees, nearest the river first, from their trunks in the photograph; the last few are guesses. */
  function placeTrees() {
    const spreading = [
      [-78, 43.6, 15, 17, 0.2, 0.44, 0.42],
      [-90.5, 39.6, 12.5, 11, 0.27, 0.22, 0.27],
      [-104, 35.4, 10, 10.5, 0.25, 0.46, 0.36],
      [-46.5, 57, 11.5, 13, 0.2, 0.4, 0.36],
      [-100, 48, 7.5, 8, 0.22, 0.4, 0.38],
      [-122.5, 43, 13, 11, 0.21, 0.42, 0.37],
      [-127, 51, 13, 11, 0.27, 0.36, 0.29],
      [-131, 58.5, 14, 13, 0.28, 0.36, 0.3],
      [-136.5, 67, 16.5, 14.5, 0.11, 0.5, 0.33],
      [-143, 80, 11, 10, 0.24, 0.36, 0.34],
      [-94, 63, 7, 6, 0.25, 0.32, 0.31],
      [-54, 90, 8, 7, 0.23, 0.38, 0.35],
      [-28, 64.5, 13, 14, 0.19, 0.42, 0.36],
      [-13, 72, 16, 15, 0.18, 0.44, 0.38],
      [-16, 84, 17, 14, 0.24, 0.38, 0.32],
      [-62, 51.5, 7, 7, 0.23, 0.4, 0.36],
    ];
    const upright = [
      [-114, 35.2, 11.5, 9.5, 0.28, 0.34, 0.27],
      [-36, 61, 9.5, 8, 0.25, 0.26, 0.38],
      [-119, 38.5, 9.5, 9, 0.24, 0.38, 0.31],
      [-20, 70, 12, 9, 0.27, 0.32, 0.28],
      [-84, 58, 6.5, 6, 0.27, 0.3, 0.28],
    ];
    const toPlant = ([x, z, height, girth, hue, saturation, lightness]) => ({
      x,
      z,
      y: TERRACE,
      height,
      girth,
      hue,
      saturation,
      lightness,
    });
    return { spreading: spreading.map(toPlant), upright: upright.map(toPlant) };
  }

  /** Border the slope above the walk with white-flowering shrubs, clipped balls and loose greenery, broken by the steps. */
  function placeBorder() {
    const [blossom, clipped, loose] = [[], [], []];
    const river = RIVER_EDGE.slice(1);
    const at = (along, inland) => {
      const [{ x, z }] = walkPolyline(offsetLine(river, inland), 1000, along);
      return { x, z };
    };
    for (let along = 5; along < 118; along += 1.15) {
      if (STEPS_ALONG.some((steps) => Math.abs(steps - along) < 2.1)) continue;
      const drift = Math.sin(along * 0.31) + Math.sin(along * 0.13 + 1);
      const size = 1.1 + random() * 0.6;
      if (drift > -0.7)
        blossom.push({
          ...at(along, 6.6 + random() * 0.5),
          y: LEVELS.ground + 0.55,
          height: size,
          girth: size * 1.35,
          hue: 0.11,
          saturation: 0.7,
          lightness: 0.93,
        });
      else
        clipped.push({
          ...at(along, 6.6),
          y: LEVELS.ground + 0.45,
          height: 1.1 + random() * 0.4,
          girth: 1.7,
          hue: 0.26,
          saturation: 0.36,
          lightness: 0.24 + random() * 0.07,
        });
      const roll = random();
      const behind = {
        ...at(along, 8.3 + random() * 1.4),
        y: TERRACE - 0.1,
        hue: 0.22 + random() * 0.07,
        saturation: 0.38,
      };
      if (roll < 0.4)
        clipped.push({
          ...behind,
          height: 1 + random() * 0.8,
          girth: 1.4 + random() * 0.8,
          lightness: 0.22 + random() * 0.09,
        });
      else if (roll < 0.8)
        loose.push({
          ...behind,
          height: 1.2 + random() * 1.3,
          girth: 1.6 + random(),
          lightness: 0.28 + random() * 0.12,
        });
    }
    for (const [ax, az, bx, bz] of [
      [-120.5, 40, -134, 64],
      [-112, 44.5, -99, 52],
      [-76, 59.6, -60, 70],
      [-86, 84, -99, 96],
    ]) {
      const count = Math.round(Math.hypot(bx - ax, bz - az) / 1.3);
      for (let i = 0; i < count; i++)
        clipped.push({
          x: lerp(ax, bx, i / count),
          z: lerp(az, bz, i / count),
          y: TERRACE - 0.1,
          height: 1.3 + random() * 0.3,
          girth: 1.8,
          hue: 0.27,
          saturation: 0.36,
          lightness: 0.23 + random() * 0.05,
        });
    }
    loose.push(
      {
        x: -117.4,
        z: 33.4,
        y: LEVELS.ground + 0.4,
        height: 4.4,
        girth: 4.2,
        hue: 0.22,
        saturation: 0.62,
        lightness: 0.42,
      },
      ...terracePlants.map((plant) => ({
        ...plant,
        girth: plant.height,
        hue: 0.2 + random() * 0.1,
        saturation: 0.35,
        lightness: 0.3 + random() * 0.12,
      })),
    );
    return { blossom, clipped, loose };
  }

  /** Plant the whole garden with one shared foliage material, lit alike from both sides as the woods are. */
  function addPlanting() {
    const foliage = new THREE.MeshStandardMaterial({
      map: createFoliageAtlas(),
      vertexColors: true,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.95,
      envMapIntensity: 0.8,
    });
    const bothSidesLit = THREE.ShaderChunk.normal_fragment_begin.replace(
      "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
      "float faceDirection = 1.0;",
    );
    foliage.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        bothSidesLit,
      );
    };
    const spreadingRods = [
      [[0, -0.03, 0], [0.01, 0.42, 0], 0.024, 0.016],
      [[0, 0.28, 0], [0.17, 0.58, 0.08], 0.014, 0.006],
      [[0, 0.3, 0], [-0.16, 0.6, -0.09], 0.013, 0.006],
      [[0, 0.36, 0], [-0.03, 0.68, 0.14], 0.012, 0.005],
    ];
    const { spreading, upright } = placeTrees();
    const { blossom, clipped, loose } = placeBorder();
    addPlants(
      createPlantModel({
        cards: 170,
        size: 0.2,
        centre: 0.66,
        radius: 0.46,
        tall: 0.31,
        lumps: 0.35,
        tile: FOLIAGE.leaves,
        rods: spreadingRods,
      }),
      foliage,
      spreading,
    );
    addPlants(
      createPlantModel({
        cards: 150,
        size: 0.19,
        centre: 0.56,
        radius: 0.3,
        tall: 0.42,
        taper: 0.4,
        lumps: 0.15,
        tile: FOLIAGE.leaves,
        rods: [[[0, -0.03, 0], [0, 0.6, 0], 0.02, 0.008]],
      }),
      foliage,
      upright,
    );
    addPlants(
      createPlantModel({
        cards: 16,
        size: 0.72,
        centre: 0.38,
        radius: 0.42,
        tall: 0.36,
        tile: FOLIAGE.blossom,
      }),
      foliage,
      blossom,
    );
    addPlants(
      createPlantModel({
        cards: 18,
        size: 0.66,
        centre: 0.4,
        radius: 0.46,
        tall: 0.42,
        lumps: 0.35,
        tile: FOLIAGE.twigs,
      }),
      foliage,
      loose,
    );
    addPlants(createHedgeModel(), foliage, clipped);
  }

  const { settingsFor } = WeirPool.surfaceEffects;
  const standard = (options) =>
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      envMapIntensity: 0.6,
      ...options,
    });
  BLOCKS.forEach(addBlock);
  addGarden();
  addRiverWall();
  addSurface(surfaces.brick, standard({ map: createBrickTexture(), ...settingsFor("brick") }));
  addSurface(
    surfaces.metal,
    standard({ map: createSeamTexture(), roughness: 0.6, ...settingsFor("concrete") }),
  );
  addSurface(
    surfaces.glass,
    standard({ map: createGlassAtlas(), roughness: 0.22, envMapIntensity: 0.7 }),
    { castShadow: false },
  );
  addSurface(surfaces.plain, standard(settingsFor("plain")));
  addSurface(
    surfaces.ground,
    standard({ map: createGroundTexture(), roughness: 1, envMapIntensity: 0.4 }),
    { castShadow: false },
  );
  addSurface(surfaces.piling, standard({ map: createPilingTexture(), ...settingsFor("piling") }));
  addPlanting();
  addSurface(
    surfaces.railing,
    standard({
      map: createRailingTexture(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    { castShadow: false },
  );
  return group;
};
