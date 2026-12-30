/* The terraced flats around the Wharf and the lifeboat station's slipway, with their paved quays. */

/** Hard ground and shrub beds around the slipway, as [x, z] outlines; the landscape keeps its own trees off them. */
WeirPool.SLIPWAY_GROUNDS = {
  leftQuay: [
    [-379.7, -138.9],
    [-386.8, -144.2],
    [-387.5, -144.7],
    [-391.1, -140],
    [-403.1, -123.7],
    [-399.2, -120.8],
    [-388.4, -134.5],
    [-385.1, -131.9],
  ],
  rightQuay: [
    [-408.6, -127.8],
    [-392.2, -150],
    [-419.1, -175.7],
    [-421.2, -175.9],
    [-425.5, -178.7],
    [-426.8, -171.5],
    [-420.5, -157.6],
    [-408.7, -141.4],
    [-416.8, -135.5],
    [-415.5, -132.9],
  ],
  carPark: [
    [-371.3, -105.5],
    [-386.4, -117.3],
    [-378.8, -126.9],
    [-388.4, -134.5],
    [-399.2, -120.8],
    [-403.1, -123.7],
    [-415.6, -133],
    [-416.7, -133.7],
    [-428.8, -124.8],
    [-419, -114.3],
    [-412.6, -109.6],
    [-407.8, -116.1],
    [-389.8, -102],
    [-381.9, -92],
  ],
  rightCarPark: [
    [-417.7, -158.8],
    [-428.2, -173],
    [-474.1, -139.3],
    [-463.6, -125],
  ],
  leftBed: [
    [-388.4, -99],
    [-385, -92],
    [-389.5, -87],
    [-409.5, -61.5],
    [-416.8, -68.3],
    [-400.4, -89.9],
  ],
  farLeftBed: [
    [-383.3, -78],
    [-387.2, -81],
    [-407.5, -55.5],
    [-403.6, -53.2],
    [-400.4, -53.2],
  ],
  rightBed: [
    [-417.6, -103.5],
    [-433.3, -81.4],
    [-438.6, -85],
    [-446, -98],
    [-437, -118.2],
    [-430, -124.2],
    [-418.5, -112],
  ],
};

/**
 * Build the three blocks of flats, the lifeboat station within one of them, and the quays, beds and river wall between.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createWharfFlats = () => {
  const { LEVELS, slipwayPosition, SLIPWAY } = WeirPool.world;
  const { seededRandom, canvasTexture, mergeParts, boxAt, lerp } = WeirPool.util;
  const { createPavingTexture, createPilingTexture, lampParts } = WeirPool.quayside;
  const GROUND = LEVELS.ground;
  const random = seededRandom(83);
  const group = new THREE.Group();

  const STOREY = 2.8;
  const TYPICAL_WIDTH = 23;
  const COLOR = {
    yellow: 0xf2cc8e,
    salmon: 0xdd9880,
    pier: 0xb8705a,
    white: 0xeeefeb,
    shade: 0xcfd2d0,
    roof: 0x5c6670,
    deck: 0x9a958c,
    gravel: 0x8c8980,
    slab: 0xc9c8c2,
    tarmac: 0x55575a,
    black: 0x1a1c1d,
    timber: 0x6d4433,
    planter: 0xe4d3a0,
    concrete: 0x9d9788,
    soil: 0x4d5a30,
    lawn: 0x6f8c3e,
  };
  const LEAF = [0x5f7f35, 0x4b6b30, 0x7f9a3c, 0x93a640, 0x3f5c2d, 0x56723a, 0x6f8a3a, 0x7a5a3e];

  /**
   * The blocks, measured from the map and fitted to a drone photograph taken from over the river. Each has a frame starting
   * at its river corner on the left as seen from the water: u runs right along the front and v runs inland.
   * terrace is the height of the first set-back above the brick storeys; tiers are [distance inland, apex side] of each
   * salmon step above it; wings are [u from, u to, v from, v to, storeys, side of the high eaves].
   */
  const BLOCKS = [
    {
      origin: [-362.3, -66.3],
      right: [-0.781, -0.624],
      width: 23,
      terrace: 8.4,
      body: [1, 21.8],
      depth: 42,
      frontage: "windows",
      bay: "strip",
      tiers: [
        [9, -1],
        [16, 0],
      ],
      penthouse: "white",
      wings: [[21.4, 25, 34.6, 42.8, 4, 1]],
    },
    {
      origin: [-390.9, -100.4],
      right: [-0.783, -0.622],
      width: 23,
      terrace: 8.4,
      body: [1, 22],
      depth: 58,
      frontage: "station",
      bay: "prow",
      tiers: [
        [9, -1],
        [17.5, 1],
      ],
      penthouse: "wings",
      wings: [
        [-8.2, 1.2, 41.6, 58.2, 5, -1],
        [21, 29.9, 41.8, 58.6, 5, 1],
      ],
    },
    {
      origin: [-404.5, -140.8],
      right: [-0.592, -0.806],
      width: 23.3,
      terrace: 5.6,
      body: [1.4, 21.8],
      depth: 74,
      frontage: "garages",
      bay: "prow",
      tiers: [
        [9, -1],
        [17.5, 1],
        [26, -1],
      ],
      penthouse: "wings",
      wings: [
        [-7.3, 1.6, 57.5, 74.4, 5, -1],
        [21.6, 30.5, 57.6, 74.4, 5, 1],
      ],
    },
  ];

  /** Regions of the openings atlas, as [left, top, width, height] in pixels. */
  const ATLAS_SIZE = 1024;
  const ATLAS = {
    doors: [0, 0, 160, 200],
    doorsCurtained: [160, 0, 160, 200],
    tripleDoors: [320, 0, 224, 200],
    window: [544, 0, 192, 120],
    windowCurtained: [736, 0, 192, 120],
    glass: [0, 208, 256, 192],
    blind: [256, 208, 256, 192],
    garage: [512, 208, 256, 144],
    station: [768, 208, 256, 192],
    sign: [0, 416, 1024, 112],
    board: [0, 544, 160, 128],
    flag: [176, 544, 160, 100],
    notice: [352, 544, 96, 128],
    wide: [464, 544, 256, 112],
  };

  const createSurface = () => ({ positions: [], normals: [], uvs: [], colors: [] });
  const surfaces = {
    walls: createSurface(),
    plain: createSurface(),
    openings: createSurface(),
    rails: createSurface(),
    paving: createSurface(),
    piling: createSurface(),
  };
  const props = [];
  const plants = [];
  const tint = new THREE.Color();

  /** Pick a random entry from a list. */
  const pick = (list) => list[Math.floor(random() * list.length)];

  /** Add a flat convex panel to a surface, its corners anticlockwise as seen from the visible side. */
  function addPanel(surface, corners, uvs, color) {
    const [a, b, c] = corners;
    const [e, f] = [
      [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    ];
    const normal = [
      e[1] * f[2] - e[2] * f[1],
      e[2] * f[0] - e[0] * f[2],
      e[0] * f[1] - e[1] * f[0],
    ];
    const size = Math.hypot(...normal) || 1;
    tint.set(color);
    for (let i = 2; i < corners.length; i++) {
      for (const index of [0, i - 1, i]) {
        surface.positions.push(...corners[index]);
        surface.normals.push(normal[0] / size, normal[1] / size, normal[2] / size);
        surface.uvs.push(...(uvs ? uvs[index] : [0, 0]));
        surface.colors.push(tint.r, tint.g, tint.b);
      }
    }
  }

  /** Create a block's frame, whose at() turns distances along, up and inland into a world position. */
  function createFrame([x, z], [rightX, rightZ]) {
    const [inlandX, inlandZ] = [rightZ, -rightX];
    return {
      at: (u, y, v) => [x + rightX * u + inlandX * v, GROUND + y, z + rightZ * u + inlandZ * v],
    };
  }

  /**
   * Describe an upright wall between two [u, v] points, running left to right as seen from outside.
   * @returns {{length: number, at: (along: number, y: number, out: number) => number[]}} at() gives a world position.
   */
  function createWall(frame, [u0, v0], [u1, v1]) {
    const length = Math.hypot(u1 - u0, v1 - v0);
    const [du, dv] = [(u1 - u0) / length, (v1 - v0) / length];
    return {
      length,
      at: (along, y, out = 0) =>
        frame.at(u0 + du * along + dv * out, y, v0 + dv * along - du * out),
    };
  }

  /** Clad part of a wall in textured masonry whose top may slope. */
  function clad(wall, [from, to], bottom, [topFrom, topTo], color, out = 0) {
    const corners = [
      [from, bottom],
      [to, bottom],
      [to, topTo],
      [from, topFrom],
    ];
    addPanel(
      surfaces.walls,
      corners.map(([s, y]) => wall.at(s, y, out)),
      corners.map(([s, y]) => [s / 2.4, y / 2.4]),
      color,
    );
  }

  /** Clad all four sides of a rectangular mass, given as [u0, u1, v0, v1]. */
  function cladBox(frame, [u0, u1, v0, v1], bottom, top, color) {
    const ring = [
      [u0, v1],
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ];
    for (let i = 1; i < ring.length; i++) {
      const wall = createWall(frame, ring[i - 1], ring[i]);
      clad(wall, [0, wall.length], bottom, [top, top], color);
    }
  }

  /** Add an upright rectangle showing one region of the openings atlas. */
  function addOpening(wall, region, centre, bottom, width, height, out = 0.04, color = 0xffffff) {
    const [left, top, across, down] = ATLAS[region];
    const [u0, u1, v0, v1] = [
      left / ATLAS_SIZE,
      (left + across) / ATLAS_SIZE,
      1 - (top + down) / ATLAS_SIZE,
      1 - top / ATLAS_SIZE,
    ];
    const corners = [
      [centre - width / 2, bottom],
      [centre + width / 2, bottom],
      [centre + width / 2, bottom + height],
      [centre - width / 2, bottom + height],
    ];
    addPanel(
      surfaces.openings,
      corners.map(([s, y]) => wall.at(s, y, out)),
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
      color,
    );
  }

  /** Add a four-sided pane of plain glass or blinds whose top may slope. */
  function glaze(wall, [from, to], bottom, [topFrom, topTo], out, region = "glass") {
    const [left, top, across, down] = ATLAS[region];
    const [u0, u1, v0, v1] = [
      (left + 4) / ATLAS_SIZE,
      (left + across - 4) / ATLAS_SIZE,
      1 - (top + down - 4) / ATLAS_SIZE,
      1 - (top + 4) / ATLAS_SIZE,
    ];
    addPanel(
      surfaces.openings,
      [
        wall.at(from, bottom, out),
        wall.at(to, bottom, out),
        wall.at(to, topTo, out),
        wall.at(from, topFrom, out),
      ],
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
      0xffffff,
    );
  }

  /** Add a painted box against a wall, open at the back, whose top and bottom may slope together. */
  function addBar(wall, [s0, s1], [low, high], [inner, outer], color, slope = 0) {
    const point = (s, isTop, out) => wall.at(s, (isTop ? high : low) + (s === s1 ? slope : 0), out);
    const [a, b, c, d] = [
      point(s0, false, outer),
      point(s1, false, outer),
      point(s1, true, outer),
      point(s0, true, outer),
    ];
    const [e, f, g, h] = [
      point(s0, false, inner),
      point(s1, false, inner),
      point(s1, true, inner),
      point(s0, true, inner),
    ];
    for (const face of [
      [a, b, c, d],
      [d, c, g, h],
      [e, f, b, a],
      [e, a, d, h],
      [b, f, g, c],
    ])
      addPanel(surfaces.plain, face, null, color);
  }

  /** Glaze a wall panel under a straight or sloping head with white mullions, a transom and a thick white border. */
  function addGlazedPanel(
    wall,
    [from, to],
    bottom,
    [topFrom, topTo],
    { out = 0.05, panes = 3, transom = 2.1, border = 0.14, region = "glass" } = {},
  ) {
    glaze(wall, [from, to], bottom, [topFrom, topTo], out, region);
    const depth = [out, out + 0.09];
    for (let i = 0; i <= panes; i++) {
      const s = lerp(from, to, i / panes);
      const half = i % panes ? 0.045 : border;
      addBar(
        wall,
        [s - half, s + half],
        [bottom, lerp(topFrom, topTo, i / panes)],
        depth,
        COLOR.white,
      );
    }
    addBar(
      wall,
      [from - border, to + border],
      [topFrom - border, topFrom + border],
      [out, out + 0.12],
      COLOR.white,
      topTo - topFrom,
    );
    addBar(wall, [from, to], [bottom - 0.06, bottom + 0.12], depth, COLOR.white);
    if (bottom + transom < Math.min(topFrom, topTo) - 0.25)
      addBar(
        wall,
        [from, to],
        [bottom + transom - 0.05, bottom + transom + 0.05],
        depth,
        COLOR.white,
      );
  }

  /** Lay a level polygon of [u, v] points facing upwards; the points run clockwise as seen from above the river side. */
  function addDeck(frame, points, y, color) {
    addPanel(
      surfaces.plain,
      points.map(([u, v]) => frame.at(u, y, v)),
      null,
      color,
    );
  }

  /** Run a white railing along [u, v] points at a height. */
  function addRailing(frame, points, y, color = COLOR.white, height = 1) {
    for (let i = 1; i < points.length; i++) {
      const [[u0, v0], [u1, v1]] = [points[i - 1], points[i]];
      const length = Math.hypot(u1 - u0, v1 - v0);
      addPanel(
        surfaces.rails,
        [
          frame.at(u0, y, v0),
          frame.at(u1, y, v1),
          frame.at(u1, y + height, v1),
          frame.at(u0, y + height, v0),
        ],
        [
          [0, 0],
          [length / 1.2, 0],
          [length / 1.2, 1],
          [0, 1],
        ],
        color,
      );
    }
  }

  /** Add a railed balcony slab between a wall line and an outer edge, both lists of [u, v] running left to right. */
  function addBalcony(frame, inner, outer, y) {
    const thickness = 0.2;
    for (let i = 1; i < outer.length; i++) {
      const [a, b, c, d] = [outer[i - 1], outer[i], inner[i], inner[i - 1]];
      addPanel(
        surfaces.plain,
        [a, b, c, d].map(([u, v]) => frame.at(u, y, v)),
        null,
        COLOR.deck,
      );
      addPanel(
        surfaces.plain,
        [d, c, b, a].map(([u, v]) => frame.at(u, y - thickness, v)),
        null,
        COLOR.shade,
      );
      const edge = createWall(frame, a, b);
      addPanel(
        surfaces.plain,
        [
          edge.at(0, y - thickness),
          edge.at(edge.length, y - thickness),
          edge.at(edge.length, y + 0.04),
          edge.at(0, y + 0.04),
        ],
        null,
        COLOR.white,
      );
    }
    addRailing(frame, outer, y);
  }

  /** Stand a square white post on a pale pad. */
  function addPost(frame, [u, v], height) {
    const post = createWall(frame, [u - 0.08, v - 0.08], [u + 0.08, v - 0.08]);
    addBar(post, [0, 0.16], [0, height], [-0.16, 0], COLOR.white);
    addBar(post, [-0.17, 0.33], [0, 0.35], [-0.33, 0.17], COLOR.planter);
  }

  /** Lay a thin metal roof whose height follows a [u, height] profile, with white fascias and soffit. */
  function addWingRoof(frame, profile, front, back) {
    const thickness = 0.26;
    const strip = (u0, y0, u1, y1, drop) => [
      frame.at(u0, y0 - drop, front),
      frame.at(u1, y1 - drop, front),
      frame.at(u1, y1 - drop, back),
      frame.at(u0, y0 - drop, back),
    ];
    for (let i = 1; i < profile.length; i++) {
      const [[u0, y0], [u1, y1]] = [profile[i - 1], profile[i]];
      const upper = strip(u0, y0, u1, y1, 0);
      const lower = strip(u0, y0, u1, y1, thickness);
      addPanel(surfaces.plain, upper, null, COLOR.roof);
      addPanel(surfaces.plain, [...lower].reverse(), null, COLOR.shade);
      addPanel(surfaces.plain, [lower[0], lower[1], upper[1], upper[0]], null, COLOR.white);
      addPanel(surfaces.plain, [lower[2], lower[3], upper[3], upper[2]], null, COLOR.white);
      if (i === 1)
        addPanel(surfaces.plain, [lower[3], lower[0], upper[0], upper[3]], null, COLOR.white);
      if (i === profile.length - 1)
        addPanel(surfaces.plain, [lower[1], lower[2], upper[2], upper[1]], null, COLOR.white);
    }
  }

  /** Find the height of a [u, height] profile at a distance across the front. */
  function heightOn(profile, u) {
    const next = Math.max(
      1,
      profile.findIndex(([edge], i) => i === profile.length - 1 || edge >= u),
    );
    const [[u0, y0], [u1, y1]] = [profile[next - 1], profile[next]];
    return lerp(y0, y1, (u - u0) / (u1 - u0));
  }

  /** Scatter a leafy clump at a world position, its foot at a height above the ground. */
  const addPlant = ([x, y, z], radius, color = pick(LEAF)) =>
    plants.push({ x, y, z, radius, color });

  /** Fit out the brick storeys at the front of a block: walls, doors, windows, angled balconies and the pier between. */
  function addBrickStoreys({ frame, width, terrace, frontage }) {
    const k = width / TYPICAL_WIDTH;
    const [left, right, front] = [2.2 * k, width - 2.2 * k, 1.4];
    const middle = width / 2;
    cladBox(frame, [left, right, front, 4], 0, terrace, COLOR.yellow);
    const wall = createWall(frame, [0, front], [width, front]);
    for (let floor = STOREY; floor < terrace - 0.1; floor += STOREY) {
      for (const side of [-1, 1]) {
        const across = (offset) => middle + side * offset * k;
        const breadth = Math.max(k, 0.7);
        addOpening(
          wall,
          pick(["doors", "doorsCurtained"]),
          across(8.3),
          floor + 0.02,
          1.7 * breadth,
          2.2,
        );
        if (k > 0.7)
          addOpening(
            wall,
            pick(["window", "windowCurtained"]),
            across(6.3),
            floor + 0.95,
            2.1,
            1.27,
          );
        addOpening(wall, "tripleDoors", across(2.1), floor + 0.02, 2.5 * breadth, 2.2);
        const inner = [
          [side < 0 ? left - 0.9 : right + 0.9, 6],
          [side < 0 ? left - 0.9 : right + 0.9, front],
          [across(4.9), front],
          [across(0.45), front],
        ];
        const outer = [
          [side < 0 ? -0.3 : width + 0.3, 6.3],
          [side < 0 ? -0.3 : width + 0.3, -0.25],
          [across(4.9), 0.2],
          [across(0.45), -0.6],
        ];
        addBalcony(
          frame,
          side < 0 ? inner : inner.reverse(),
          side < 0 ? outer : outer.reverse(),
          floor,
        );
      }
    }
    addBar(wall, [middle - 0.3 * k, middle + 0.3 * k], [0, terrace - 0.9], [0, 1.6], COLOR.pier);
    const topFloor = terrace - STOREY;
    for (const side of [-1, 1])
      for (const [offset, v] of [
        [11.4, 0.05],
        [8.6, 0.05],
        [4.9, 0.4],
        [1, -0.3],
        [11.4, 5.8],
      ])
        addPost(frame, [middle + side * offset * k, v], topFloor - 0.15);
    addGroundFloor({ frame, wall, width, frontage, k });
  }

  /** Dress the ground floor: garage doors, low white windows, or windows on one side and the lifeboat station on the other. */
  function addGroundFloor({ frame, wall, width, frontage, k }) {
    const middle = width / 2;
    if (frontage === "garages") {
      for (const [centre, breadth] of [
        [-6.4, 3.9],
        [-1.8, 2.4],
        [2.9, 3.6],
        [7.2, 3.7],
      ])
        addOpening(wall, "garage", middle + centre, 0.02, breadth, 2.25);
      return;
    }
    addOpening(wall, "wide", middle - 3.4 * k, 0.55, 4 * k, 1.5);
    if (frontage !== "station") {
      addOpening(wall, "wide", middle + 3.4 * k, 0.55, 4 * k, 1.5);
      return;
    }
    for (const offset of [2.9, 6.9]) {
      addBar(
        wall,
        [middle + offset - 1.9, middle + offset + 1.9],
        [0, 2.52],
        [0, 0.06],
        COLOR.white,
      );
      addOpening(wall, "station", middle + offset, 0.02, 3.5, 2.4, 0.08);
    }
    const fascia = createWall(frame, [middle + 0.9, -0.72], [middle + 9.9, -0.72]);
    addBar(fascia, [0, 9], [2.42, 3.52], [-0.12, 0], COLOR.white);
    addOpening(fascia, "sign", 4.5, 2.48, 8.88, 0.98, 0.02);
  }

  /** Build the salmon storey behind the first terrace, its corner glazing, central bay and butterfly roof. */
  function addButterflyStorey({ frame, width, terrace, body, bay, tiers }) {
    const k = width / TYPICAL_WIDTH;
    const middle = width / 2;
    const [[left, right], front, back] = [body, 3.3, tiers[0][0]];
    const half = [
      [-11.6, 5.2],
      [-8.4, 4.25],
      [-5.6, 3.5],
      [-2.9, 3.15],
    ];
    const profile = [...half, ...half.map(([u, y]) => [-u, y]).reverse()].map(([u, y]) => [
      middle + u * k,
      terrace + y,
    ]);
    addWingRoof(frame, profile, 1.9, back + 0.6);

    const wall = createWall(frame, [left, front], [right, front]);
    const stops = [left, ...profile.map(([u]) => u).filter((u) => u > left && u < right), right];
    const under = (u) => heightOn(profile, u) - 0.2;
    for (let i = 1; i < stops.length; i++)
      clad(
        wall,
        [stops[i - 1] - left, stops[i] - left],
        terrace,
        [under(stops[i - 1]), under(stops[i])],
        COLOR.salmon,
      );
    for (const [from, to, edge] of [
      [[left, back], [left, front], left],
      [[right, front], [right, back], right],
    ]) {
      const flank = createWall(frame, from, to);
      clad(flank, [0, flank.length], 0, [under(edge), under(edge)], COLOR.salmon);
      for (const floor of [terrace - STOREY, terrace])
        addOpening(flank, "window", flank.length / 2, floor + 0.9, 1.6, 1.27);
    }

    for (const side of [-1, 1]) {
      const edge = side < 0 ? left : right;
      const [outer, inner] = [edge - side * 0.15, edge - side * 2.75 * k];
      const span = [outer - left, inner - left].sort((a, b) => a - b);
      const tops = span.map((s) => under(s + left) - 0.12);
      addGlazedPanel(wall, span, terrace + 0.1, tops, { panes: 2, transom: 1.35, border: 0.17 });
      if (k > 0.7) {
        addOpening(
          wall,
          pick(["doors", "doorsCurtained"]),
          middle + side * 5.1 - left,
          terrace + 0.05,
          1.6,
          2.1,
        );
        addOpening(wall, "window", middle + side * 6.9 - left, terrace + 0.95, 1.8, 1.2);
      }
    }
    if (bay === "strip") addDormerStrip(frame, middle, front, terrace);
    else addProwBay(frame, middle, front, terrace, k);

    const [railLeft, railRight, edge] = [2.3 * k, width - 2.3 * k, 1.5];
    addDeck(
      frame,
      [
        [railLeft - 0.1, front - 1.95],
        [railRight + 0.1, front - 1.95],
        [railRight + 0.1, front],
        [railLeft - 0.1, front],
      ],
      terrace + 0.02,
      COLOR.deck,
    );
    const break0 = middle - 3 * k;
    const break1 = middle + 3 * k;
    addRailing(
      frame,
      [
        [railLeft, front],
        [railLeft, edge],
        [break0, edge],
      ],
      terrace,
      COLOR.white,
      0.95,
    );
    addRailing(
      frame,
      [
        [break1, edge],
        [railRight, edge],
        [railRight, front],
      ],
      terrace,
      COLOR.white,
      0.95,
    );
    for (const u of [3, 7.3, 15.9, 20.3])
      if (random() < 0.8) addPlant(frame.at(u * k, terrace, 2.1), 0.35 + random() * 0.25);
  }

  /** Build the pointed white bay under the dip of the butterfly roof, with pale blinds and its own grey prow. */
  function addProwBay(frame, middle, front, terrace, k) {
    const [reach, breadth] = [1.9, 2.75 * k];
    const top = terrace + 3.05;
    for (const points of [
      [
        [middle - breadth, front - 0.6],
        [middle, front - reach],
      ],
      [
        [middle, front - reach],
        [middle + breadth, front - 0.6],
      ],
    ]) {
      const wall = createWall(frame, ...points);
      addGlazedPanel(wall, [0, wall.length], terrace + 0.08, [top - 0.2, top - 0.2], {
        panes: 3,
        transom: 1.75,
        border: 0.12,
        region: "blind",
      });
    }
    for (const [from, to] of [
      [
        [middle - breadth, front],
        [middle - breadth, front - 0.6],
      ],
      [
        [middle + breadth, front - 0.6],
        [middle + breadth, front],
      ],
    ]) {
      addBar(createWall(frame, from, to), [0, 0.6], [terrace, top], [-0.1, 0], COLOR.white);
    }
    const rim = [
      [middle - breadth - 0.35, front - 1.38],
      [middle, front - reach - 0.75],
      [middle + breadth + 0.35, front - 1.38],
    ];
    const heights = [top + 0.1, top - 0.2, top + 0.1];
    const corner = (i, drop = 0) => frame.at(rim[i][0], heights[i] - drop, rim[i][1]);
    const behind = (i, drop = 0) => frame.at(rim[i][0], top + 0.1 - drop, front);
    for (const i of [0, 1]) {
      addPanel(
        surfaces.plain,
        [corner(i), corner(i + 1), behind(i + 1), behind(i)],
        null,
        COLOR.roof,
      );
      addPanel(
        surfaces.plain,
        [behind(i, 0.24), behind(i + 1, 0.24), corner(i + 1, 0.24), corner(i, 0.24)],
        null,
        COLOR.shade,
      );
      addPanel(
        surfaces.plain,
        [corner(i, 0.24), corner(i + 1, 0.24), corner(i + 1), corner(i)],
        null,
        COLOR.white,
      );
    }
  }

  /** Build the long white dormer with a lean-to roof that fronts the block behind the Wharf. */
  function addDormerStrip(frame, middle, front, terrace) {
    const [reach, breadth] = [1.1, 5];
    const wall = createWall(
      frame,
      [middle - breadth, front - reach],
      [middle + breadth, front - reach],
    );
    addGlazedPanel(wall, [0, 2 * breadth], terrace + 0.08, [terrace + 2.3, terrace + 2.3], {
      panes: 9,
      transom: 0.8,
    });
    for (const u of [middle - breadth, middle + breadth]) {
      const isLeft = u < middle;
      const end = createWall(
        frame,
        [u, isLeft ? front : front - reach],
        [u, isLeft ? front - reach : front],
      );
      addBar(end, [0, reach], [terrace, terrace + 2.4], [-0.1, 0], COLOR.white);
    }
    const [low, high] = [terrace + 2.4, terrace + 2.95];
    const [u0, u1] = [middle - breadth - 0.4, middle + breadth + 0.4];
    addPanel(
      surfaces.plain,
      [
        frame.at(u0, low, 1.75),
        frame.at(u1, low, 1.75),
        frame.at(u1, high, front),
        frame.at(u0, high, front),
      ],
      null,
      0x5a626c,
    );
    addBar(
      createWall(frame, [u0, 1.75], [u1, 1.75]),
      [0, u1 - u0],
      [low - 0.2, low + 0.02],
      [-0.1, 0],
      COLOR.white,
    );
  }

  /**
   * Raise one salmon step: its wall with a leaning parapet, the angular glazed room in front, and doors on to the terrace below.
   * @param {object} block Block with its frame.
   * @param {number} index Which step, counting from the river.
   */
  function addStep(block, index) {
    const { frame, width, terrace, tiers, body, depth } = block;
    const k = width / TYPICAL_WIDTH;
    const [front, side] = tiers[index];
    const back = tiers[index + 1]?.[0] ?? depth;
    const floor = terrace + STOREY * (index + 1) - 0.15;
    const flat = floor + STOREY;
    const [left, right] = body;
    const length = right - left;
    const wall = createWall(frame, [left, front], [right, front]);
    clad(wall, [0, length], floor - 0.6, [flat, flat], COLOR.salmon);
    addDeck(
      frame,
      [
        [left, front],
        [right, front],
        [right, back],
        [left, back],
      ],
      flat - 0.12,
      index === tiers.length - 1 ? COLOR.gravel : COLOR.deck,
    );
    for (const [from, to] of [
      [
        [left, back],
        [left, front],
      ],
      [
        [right, front],
        [right, back],
      ],
    ])
      addFlank(createWall(frame, from, to), flat);
    if (side) {
      addLeaningParapet(frame, { middle: width / 2, k, side, front, flat });
      addAngledRoom(frame, {
        middle: width / 2,
        k,
        side,
        front,
        floor: index ? floor : floor + 0.45,
      });
    } else {
      for (const offset of [-3, 0, 3])
        addOpening(wall, "tripleDoors", width / 2 + offset - left, floor + 0.05, 2.4, 2.2);
    }
    if (k > 0.7) {
      for (const [offset, region] of [
        [-8.6, "doors"],
        [-6.7, "windowCurtained"],
        [7, "doorsCurtained"],
        [8.9, "window"],
      ]) {
        const isDoor = region.startsWith("doors");
        addOpening(
          wall,
          region,
          width / 2 + offset - left,
          floor + (isDoor ? 0.05 : 0.9),
          1.7,
          isDoor ? 2.1 : 1.2,
        );
      }
    }
    if (index === 0) return;
    const edge = tiers[index - 1][0] + 0.45;
    const below = floor;
    const previousSide = tiers[index - 1][1];
    const gap = previousSide ? [width / 2 - 5 * k, width / 2 + 5 * k] : [width / 2, width / 2];
    addRailing(
      frame,
      [
        [left + 0.1, front],
        [left + 0.1, edge],
        [gap[0], edge],
      ],
      below,
      COLOR.white,
      0.95,
    );
    addRailing(
      frame,
      [
        [gap[1], edge],
        [right - 0.1, edge],
        [right - 0.1, front],
      ],
      below,
      COLOR.white,
      0.95,
    );
    for (let u = left + 0.9; u < right - 0.6; u += 1.3)
      if (random() < 0.42)
        addPlant(frame.at(u, below, edge + 0.6 + random() * 0.7), 0.4 + random() * 0.5);
  }

  /** Raise the asymmetric peak of a step's parapet: a steep edge by the glazed room and a long fall to the other side. */
  function addLeaningParapet(frame, { middle, k, side, front, flat }) {
    const rise = 1.75;
    const [foot, apex, tail] = [-4.3, -3.6, 5.6].map((offset) => middle - side * offset * k);
    const thickness = 0.45;
    const ordered = [foot, apex, tail]
      .map((u, i) => [u, i === 1 ? flat + rise : flat - 0.1])
      .sort((a, b) => a[0] - b[0]);
    const near = ordered.map(([u, y]) => frame.at(u, y, front));
    const far = ordered.map(([u, y]) => frame.at(u, y, front + thickness));
    const uvs = ordered.map(([u, y]) => [u / 2.4, y / 2.4]);
    addPanel(surfaces.walls, [near[0], near[2], near[1]], [uvs[0], uvs[2], uvs[1]], COLOR.salmon);
    addPanel(surfaces.walls, [far[2], far[0], far[1]], [uvs[2], uvs[0], uvs[1]], COLOR.salmon);
    for (const i of [0, 1])
      addPanel(surfaces.plain, [near[i], near[i + 1], far[i + 1], far[i]], null, 0x6f5a55);
  }

  /** Build the white-framed glazed room, taller at one side, that thrusts out of a step towards the river. */
  function addAngledRoom(frame, { middle, k, side, front, floor }) {
    const reach = 1.7;
    const across = (offset) => middle - side * offset * k;
    const [tallFoot, tallHead, lowHead, lowFoot] = [-4.7, -3.5, 4.3, 4.6].map(across);
    const [tall, low] = [floor + 3.75, floor + 1.75];
    const isTallLeft = tallFoot < lowFoot;
    const outline = isTallLeft
      ? [
          [tallFoot, floor],
          [lowFoot, floor],
          [lowHead, low],
          [tallHead, tall],
        ]
      : [
          [lowFoot, floor],
          [tallFoot, floor],
          [tallHead, tall],
          [lowHead, low],
        ];
    const nearV = front - reach;
    const near = outline.map(([u, y]) => frame.at(u, y, nearV));
    const far = outline.map(([u, y]) => frame.at(u, y, front));
    addPanel(surfaces.plain, near, null, COLOR.white);
    for (const [i, j] of [
      [1, 2],
      [2, 3],
      [3, 0],
    ])
      addPanel(
        surfaces.plain,
        [near[i], far[i], far[j], near[j]],
        null,
        i === 2 ? COLOR.shade : COLOR.white,
      );
    const wall = createWall(frame, [outline[0][0], nearV], [outline[1][0], nearV]);
    const local = outline.map(([u]) => u - outline[0][0]);
    const inset = 0.38 * Math.max(k, 0.6);
    const [from, to] = [
      local[3] + inset * (isTallLeft ? 0.6 : 1),
      local[2] - inset * (isTallLeft ? 1 : 0.6),
    ];
    const head = (s) =>
      lerp(outline[3][1], outline[2][1], (s - local[3]) / (local[2] - local[3])) - 0.42;
    glaze(wall, [from, to], floor + 0.2, [head(from), head(to)], 0.03);
    const [cornerFoot, cornerHead] = isTallLeft ? [local[0] + inset, from] : [local[1] - inset, to];
    const corner = [
      wall.at(cornerFoot, floor + 0.2, 0.03),
      wall.at(cornerHead, floor + 0.2, 0.03),
      wall.at(cornerHead, head(cornerHead), 0.03),
    ];
    const [left, top, , down] = ATLAS.glass;
    const uvs = [
      [0, 0.1],
      [0.05, 0.1],
      [0.05, 0.9],
    ].map(([u, v]) => [left / ATLAS_SIZE + u, 1 - (top + down * (1 - v)) / ATLAS_SIZE]);
    addPanel(
      surfaces.openings,
      isTallLeft ? corner : [corner[1], corner[0], corner[2]],
      isTallLeft ? uvs : [uvs[1], uvs[0], uvs[2]],
      0xffffff,
    );
    const panes = k > 0.7 ? 6 : 3;
    for (let i = 0; i <= panes; i++) {
      const s = lerp(from, to, i / panes);
      addBar(wall, [s - 0.05, s + 0.05], [floor + 0.15, head(s)], [0.03, 0.12], COLOR.white);
    }
    addBar(wall, [from, to], [floor + 1.3, floor + 1.4], [0.03, 0.1], COLOR.white);
    addBalcony(
      frame,
      [
        [outline[0][0], nearV],
        [outline[1][0], nearV],
      ],
      [
        [outline[0][0] - 0.2, nearV - 1],
        [outline[1][0] + 0.2, nearV - 1],
      ],
      floor,
    );
  }

  /** Clad one long side of a block and give each storey windows and runs of railed balcony. */
  function addFlank(wall, top) {
    clad(wall, [0, wall.length], 0, [top, top], COLOR.salmon);
    const bays = Math.max(1, Math.round(wall.length / 3.4));
    const pitch = wall.length / bays;
    const storeys = Math.round(top / STOREY);
    const isRailed = (bay) => bay % 4 === 1 || bay % 4 === 2;
    for (let storey = 0; storey < storeys; storey++) {
      const floor = storey * STOREY;
      for (let bay = 0; bay < bays; bay++) {
        const centre = (bay + 0.5) * pitch;
        const isDoor = storey > 0 && isRailed(bay);
        addOpening(
          wall,
          isDoor ? pick(["doors", "doorsCurtained"]) : pick(["window", "windowCurtained"]),
          centre,
          floor + (isDoor ? 0.05 : 0.95),
          isDoor ? 1.7 : 1.9,
          isDoor ? 2.1 : 1.2,
        );
        if (isDoor)
          addFlankBalcony(
            wall,
            [bay * pitch + 0.1, (bay + 1) * pitch],
            floor,
            !isRailed(bay - 1),
            !isRailed(bay + 1) || bay === bays - 1,
          );
      }
    }
  }

  /** Add one bay of balcony along a wall, with end rails and posts where a run starts or stops. */
  function addFlankBalcony(wall, [from, to], floor, isFirst, isLast) {
    const reach = 1.35;
    addBar(wall, [from, to], [floor - 0.18, floor], [0, reach], COLOR.slab);
    const rail = (a, b) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      addPanel(
        surfaces.rails,
        [
          wall.at(a[0], floor, a[1]),
          wall.at(b[0], floor, b[1]),
          wall.at(b[0], floor + 1, b[1]),
          wall.at(a[0], floor + 1, a[1]),
        ],
        [
          [0, 0],
          [length / 1.2, 0],
          [length / 1.2, 1],
          [0, 1],
        ],
        COLOR.white,
      );
    };
    rail([from, reach], [to, reach]);
    if (isFirst) rail([from, 0], [from, reach]);
    if (isLast) rail([to, reach], [to, 0]);
    if (isFirst)
      addBar(
        wall,
        [from, from + 0.12],
        [floor - STOREY, floor],
        [reach - 0.12, reach],
        COLOR.white,
      );
    if (isLast)
      addBar(wall, [to - 0.12, to], [floor - STOREY, floor], [reach - 0.12, reach], COLOR.white);
  }

  /** Raise a cross wing at the back of a block: yellow below, salmon above, one tilted roof and wrap-around corner balconies. */
  function addCrossWing(frame, [u0, u1, v0, v1, storeys, side]) {
    const eaves = storeys * STOREY;
    const [low, high] = [eaves + 1.7, eaves + 3.5];
    const [topLeft, topRight] = side < 0 ? [high, low] : side > 0 ? [low, high] : [low, low];
    cladBox(frame, [u0, u1, v0, v1], 0, STOREY, COLOR.yellow);
    const front = createWall(frame, [u0, v0], [u1, v0]);
    const back = createWall(frame, [u1, v1], [u0, v1]);
    clad(front, [0, front.length], STOREY, [topLeft, topRight], COLOR.salmon);
    clad(back, [0, back.length], STOREY, [topRight, topLeft], COLOR.salmon);
    const flanks = [
      [[u0, v1], [u0, v0], topLeft],
      [[u1, v0], [u1, v1], topRight],
    ].map(([from, to, top]) => {
      const flank = createWall(frame, from, to);
      clad(flank, [0, flank.length], STOREY, [top, top], COLOR.salmon);
      return flank;
    });
    addWingRoof(
      frame,
      [
        [u0 - 0.5, topLeft + 0.25 + (topLeft - topRight) * 0.05],
        [u1 + 0.5, topRight + 0.25 + (topRight - topLeft) * 0.05],
      ],
      v0 - 0.8,
      v1 + 0.5,
    );

    const outer = side < 0 ? 0 : front.length;
    const inward = side < 0 ? 1 : -1;
    for (let storey = 1; storey <= storeys; storey++) {
      const floor = storey * STOREY;
      addOpening(front, "doors", outer + inward * 1.2, floor + 0.05, 1.8, 2.15);
      for (let s = 3.6; s < front.length - 1; s += 2.4)
        addOpening(
          front,
          pick(["window", "windowCurtained"]),
          outer + inward * s,
          floor + 0.9,
          2.1,
          1.25,
        );
      for (const wall of [...flanks, back])
        for (let s = 2.4; s < wall.length - 1.5; s += 3.6)
          addOpening(
            wall,
            pick(["window", "doorsCurtained", "windowCurtained"]),
            s,
            floor + 0.3,
            1.8,
            1.9,
          );
      if (!side) continue;
      const corner = side < 0 ? u0 : u1;
      const inner = [
        [corner, v0 + 7],
        [corner, v0],
        [corner - side * 2.6, v0],
      ];
      const edge = [
        [corner + side * 1.3, v0 + 7],
        [corner + side * 1.3, v0 - 1.2],
        [corner - side * 2.6, v0 - 1.2],
      ];
      addBalcony(
        frame,
        side < 0 ? inner : inner.reverse(),
        side < 0 ? edge : edge.reverse(),
        floor,
      );
    }
    if (!side) return;
    const pane = [outer + inward * 0.2, outer + inward * 2.3].sort((a, b) => a - b);
    const headAt = (s) => lerp(topLeft, topRight, s / front.length) - 0.25;
    addGlazedPanel(front, pane, eaves + 2.2, pane.map(headAt), { panes: 2, border: 0.17 });
    for (const v of [v0 - 1.1, v0 + 6.8])
      addPost(frame, [(side < 0 ? u0 : u1) + side * 1.2, v], eaves);
  }

  /** Top the last step with a pair of small winged roofs over glazed rooms, or the white tower seen behind the Wharf. */
  function addPenthouse({ frame, width, terrace, tiers, penthouse }) {
    if (!penthouse) return;
    const base = terrace + STOREY * (tiers.length + 1) - 0.25;
    const front = tiers[tiers.length - 1][0] + 8;
    const isTower = penthouse === "white";
    const masses = isTower
      ? [
          [2, 8.5, 1, 2.6, 2],
          [13, 19.5, 1.5, 3.6, 10],
        ]
      : [
          [1.6, 8.4, 2, 0.6, 9],
          [width - 8.4, width - 1.6, 0.6, 2, 9],
        ];
    for (const [u0, u1, leftRise, rightRise, length] of masses) {
      const [topLeft, topRight] = [base + leftRise, base + rightRise];
      const far = front + length;
      for (const [from, to, tops] of [
        [
          [u0, front],
          [u1, front],
          [topLeft, topRight],
        ],
        [
          [u1, front],
          [u1, far],
          [topRight, topRight],
        ],
        [
          [u1, far],
          [u0, far],
          [topRight, topLeft],
        ],
        [
          [u0, far],
          [u0, front],
          [topLeft, topLeft],
        ],
      ]) {
        const wall = createWall(frame, from, to);
        addPanel(
          surfaces.plain,
          [
            wall.at(0, base - 0.2),
            wall.at(wall.length, base - 0.2),
            wall.at(wall.length, tops[1]),
            wall.at(0, tops[0]),
          ],
          null,
          COLOR.white,
        );
        addGlazedPanel(
          wall,
          [0.4, wall.length - 0.4],
          base + 0.15,
          tops.map((top) => top - 0.15),
          { panes: Math.max(2, Math.round(wall.length / 1.6)) },
        );
      }
      addWingRoof(
        frame,
        [
          [u0 - 0.4, topLeft + 0.2],
          [u1 + 0.4, topRight + 0.2],
        ],
        front - 0.7,
        far + 0.3,
      );
    }
  }

  /** Build one block of flats. */
  function addBlock(source) {
    const block = { ...source, frame: createFrame(source.origin, source.right) };
    addBrickStoreys(block);
    addButterflyStorey(block);
    block.tiers.forEach((_, index) => addStep(block, index));
    addPenthouse(block);
    const [left, right] = block.body;
    const rear = createWall(block.frame, [right, block.depth], [left, block.depth]);
    const roof = block.terrace + STOREY * (block.tiers.length + 1) - 0.15;
    clad(rear, [0, rear.length], 0, [roof, roof], COLOR.salmon);
    for (const wing of block.wings) addCrossWing(block.frame, wing);
  }

  /** Lay a level outline of [x, z] points as paving or a plain colour. */
  function layGround(outline, y, surface, color) {
    const flat = new THREE.ShapeGeometry(
      new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))),
    );
    const { position } = flat.attributes;
    for (let i = 0; i < flat.index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => [
        position.getX(flat.index.getX(i + k)),
        GROUND + y,
        -position.getY(flat.index.getX(i + k)),
      ]);
      addPanel(
        surface,
        corners,
        corners.map(([x, , z]) => [x / 1.6, z / 1.6]),
        color,
      );
    }
  }

  /** Axes shared with the Wharf: x along the quay towards the slipway and z towards the river. */
  const wharf = createFrame([-349.5, -104.7], [-0.7869, -0.6171]);
  /** Find the world position of a point in the Wharf's axes. */
  const onQuay = (x, z, y = 0) => wharf.at(x, y, -z);
  const wharfAngle = Math.atan2(0.6171, -0.7869);

  /** Add a painted box to the loose furniture at a world position. */
  const addBox = (w, h, d, [x, y, z], color, angle) =>
    props.push({ geometry: boxAt(w, h, d, x, y, z, angle), color });

  /** Add a slatted bench with its back to one side. */
  function addBench([x, y, z], angle) {
    const place = (w, h, d, dy, dz) =>
      addBox(
        w,
        h,
        d,
        [x + Math.sin(angle) * dz, y + dy, z + Math.cos(angle) * dz],
        COLOR.timber,
        angle,
      );
    place(1.8, 0.07, 0.45, 0.45, 0);
    place(1.8, 0.35, 0.06, 0.75, -0.24);
    for (const side of [-0.7, 0.7])
      addBox(
        0.08,
        0.45,
        0.4,
        [x + Math.cos(angle) * side, y + 0.22, z - Math.sin(angle) * side],
        COLOR.timber,
        angle,
      );
  }

  /** Add a round cream planter full of shrubs. */
  function addRoundPlanter([x, y, z], radius = 0.95) {
    props.push({
      geometry: new THREE.CylinderGeometry(radius, radius * 0.82, 0.65, 14).translate(
        x,
        y + 0.33,
        z,
      ),
      color: COLOR.planter,
    });
    for (let i = 0; i < 3; i++)
      addPlant(
        [x + Math.cos(i * 2.1) * radius * 0.4, y + 0.45, z + Math.sin(i * 2.1) * radius * 0.4],
        radius * (0.55 + random() * 0.15),
        pick(LEAF.slice(0, 4)),
      );
  }

  /** Add a lamp post from the quayside set. */
  const addLamp = ([x, , z]) =>
    lampParts(x, z).forEach(({ geometry, color }) =>
      props.push({ geometry: geometry.translate(0, GROUND, 0), color }),
    );

  /** Park a simple saloon or van at a world position. */
  function addCar([x, y, z], angle, paint, isVan = false) {
    const [length, cabin] = isVan ? [4.8, 3.4] : [4.2, 2.2];
    const cabinHeight = isVan ? 1.1 : 0.55;
    addBox(length, 0.62, 1.75, [x, y + 0.6, z], paint, angle);
    addBox(
      cabin,
      cabinHeight,
      1.5,
      [x, y + 0.9 + cabinHeight / 2, z],
      isVan ? paint : 0x20272b,
      angle,
    );
    addBox(cabin * 0.75, 0.05, 1.4, [x, y + 0.92 + cabinHeight, z], paint, angle);
    for (const along of [-1.3, 1.3])
      addBox(
        0.6,
        0.6,
        1.8,
        [x + Math.cos(angle) * along, y + 0.3, z - Math.sin(angle) * along],
        COLOR.black,
        angle,
      );
  }

  /** Run a low yellow wall with a pale coping between two world points. */
  function addLowWall([ax, , az], [bx, , bz], height) {
    const angle = Math.atan2(-(bz - az), bx - ax);
    const length = Math.hypot(bx - ax, bz - az);
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    addBox(length, height, 0.3, [x, GROUND + height / 2, z], COLOR.yellow, angle);
    addBox(length + 0.1, 0.08, 0.42, [x, GROUND + height + 0.04, z], COLOR.slab, angle);
  }

  /** Lay out the quay and car park between the Wharf and the slipway. */
  function addLeftQuay() {
    const { leftQuay, carPark } = WeirPool.SLIPWAY_GROUNDS;
    layGround(leftQuay, 0.05, surfaces.paving, 0xffffff);
    layGround(carPark, 0.045, surfaces.plain, COLOR.tarmac);
    addLowWall(onQuay(24.8, -18.4), onQuay(48.8, -18.1), 0.95);
    addRailing(
      wharf,
      [
        [24.8, 18.3],
        [48.8, 18],
      ],
      1,
      COLOR.black,
      0.9,
    );
    for (let x = 38.5; x < 48; x += 2.7)
      addBox(0.1, 0.02, 4.8, onQuay(x, -3.3, 0.06), COLOR.white, wharfAngle);
    addCar(onQuay(42.6, -3.4), wharfAngle + Math.PI / 2, 0x30363c);
    addCar(onQuay(45.3, -3.3), wharfAngle + Math.PI / 2, 0x55606b);
    addHedge([28, 49.3], -0.25);
    for (const x of [28, 31.7, 42.5, 46]) addRoundPlanter(onQuay(x, 1.8));
    for (const x of [28, 31.8, 42.7, 46.4]) addBench(onQuay(x, 5.2), wharfAngle);
    for (const x of [35.2, 38.8]) addBench(onQuay(x, 0.7), wharfAngle + Math.PI);
    addLamp(onQuay(36.8, -5.2));
    addLamp(onQuay(34.7, -24.7));
    addBox(1.35, 0.5, 0.95, [-387.15, GROUND + 0.04, -144.45], COLOR.concrete, wharfAngle);

    addBox(5.1, 3.7, 0.3, [-388.35, GROUND - 1.75, -142.3], COLOR.concrete, Math.atan2(-3.8, -3.1));

    const board = createWall(wharf, [44.6, 18.05], [46.4, 18.05]);
    addBar(board, [0, 1.8], [1, 2.4], [-0.1, 0], COLOR.white);
    addOpening(board, "board", 0.9, 1.05, 1.7, 1.3, 0.02);
    addFlag(onQuay(50.6, -18.9));
  }

  /** Clip a long box hedge, its top slightly uneven. */
  function addHedge([from, to], z) {
    for (let x = from; x < to; x += 1.5) {
      const width = Math.min(1.5, to - x);
      const height = 0.98 + random() * 0.08;
      plants.push({
        box: [width + 0.02, height, 0.95],
        at: onQuay(x + width / 2, z, height / 2),
        angle: wharfAngle,
        color: 0x76993a,
      });
    }
  }

  /** Raise the institution's flag on a pole beside the slipway. */
  function addFlag([x, y, z]) {
    props.push({
      geometry: new THREE.CylinderGeometry(0.05, 0.09, 10, 7).translate(x, y + 5, z),
      color: 0xf4f4f4,
    });
    const size = { width: 2.6, height: 1.6 };
    const flag = WeirPool.flags.createFlag({ x: 1.35, y: 9, z: 0, ...size, phase: 0.9 });
    const { uv } = flag.geometry.attributes;
    const [left, top, across, down] = ATLAS.flag;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        (left + uv.getX(i) * across) / ATLAS_SIZE,
        1 - (top + (1 - uv.getY(i)) * down) / ATLAS_SIZE,
      );
    const material = new THREE.MeshStandardMaterial({
      map: openingsTexture,
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.8,
    });
    const mesh = WeirPool.flags.createMesh(flag, material, "lifeboat-station-flag");
    mesh.position.set(x, GROUND, z);
    mesh.rotation.y = Math.atan2(0.6, -0.8);
    group.add(mesh);
    group.userData.animateFlags = (time) => WeirPool.flags.fly(flag, time);
  }

  /** Find a world position from metres down the slipway and metres to its left as seen from the river. */
  function besideSlip(along, across) {
    const { top, bottom } = SLIPWAY;
    const { length } = slipwayPosition(...top);
    const [dx, dz] = [(bottom[0] - top[0]) / length, (bottom[1] - top[1]) / length];
    return [top[0] + dx * along - dz * across, GROUND, top[1] + dz * along + dx * across];
  }

  /** Lay out the broad quay in front of the block to the right of the slipway, and its car park. */
  function addRightQuay() {
    const { rightQuay, rightCarPark } = WeirPool.SLIPWAY_GROUNDS;
    layGround(rightQuay, 0.05, surfaces.paving, 0xf4efe8);
    layGround(rightCarPark, 0.045, surfaces.plain, COLOR.tarmac);
    const flats = createFrame([-404.5, -140.8], [-0.592, -0.806]);
    const quayAngle = Math.atan2(25.6, -26.8);
    for (const [u, v] of [
      [1.6, -10.6],
      [3.6, -12.6],
      [2, -13.6],
      [20.6, -9.3],
      [28, -4.2],
    ])
      addRoundPlanter(flats.at(u, 0, v), u > 27 ? 1.3 : 1);
    for (const [u, v] of [
      [5.6, -13.2],
      [10.2, -12.3],
      [15, -11.4],
      [19, -10.6],
      [23, -9.8],
    ])
      addBench(flats.at(u, 0, v), quayAngle);
    for (const [u, v] of [
      [4.7, -13.4],
      [18.9, -10.9],
    ])
      addLamp(flats.at(u, 0, v));
    addLowWall(flats.at(23.6, 0, -0.4), flats.at(37.6, 0, -0.4), 0.9);
    addLowWall(besideSlip(-17.4, 4.2), besideSlip(-17.4, -2.2), 0.9);
    addLowWall(besideSlip(-17.4, -5.6), besideSlip(-17.4, -9.5), 0.9);
    const alongRow = Math.atan2(0.806, -0.592);
    [0xe9eaea, 0x23282d, 0x8c9296, 0x3b444d, 0xd8dadb, 0x6d1f24, 0xf1f1ee].forEach((paint, i) =>
      addCar(flats.at(33.5, 0, 8 + i * 2.8), alongRow, paint),
    );
    addCar(besideSlip(-22, -2.8), alongRow + 0.3, 0xf1f1ee, true);
  }

  /**
   * Fix a small white notice on a backing board to the river wall, just under its cap.
   * @param {{at: Function}} wall Whose at() turns distances along, up from the ground and out into a world position.
   * @param {number} along The middle of the notice.
   * @param {number} face How far out the piling stands there.
   */
  function addNotice(wall, along, face) {
    const [bottom, height, half] = [-0.97, 0.75, 0.3];
    const board = [face - 0.02, face + 0.03];
    addBar(wall, [along - half, along + half], [bottom, bottom + height], board, COLOR.white);
    addOpening(wall, "notice", along, bottom, 2 * half, height, face + 0.04);
  }

  /** Face the wall to the right of the slipway with deep, pale sheet piling under a concrete cap. */
  function addRightRiverWall() {
    const points = [
      [-392.3, -150.1],
      [-419.1, -175.7],
      [-421.2, -175.9],
      [-425.5, -178.7],
    ];
    const pitch = 1.05;
    const wave = [
      [0, 0.1],
      [0.42, 0.1],
      [0.5, 0.42],
      [0.97, 0.42],
      [1.05, 0.1],
    ];
    const shades = [0.95, 1.4, 1.75, 1.3].map((brightness) =>
      new THREE.Color(0xd9ead2).multiplyScalar(brightness),
    );
    const [top, bottom] = [GROUND - 0.1, -1.1];
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      const length = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      const at = (along, out) => [ax + dx * along - dz * out, az + dz * along + dx * out];
      for (let start = 0; start < length; start += pitch) {
        for (let step = 1; step < wave.length; step++) {
          const [from, to] = [
            Math.min(start + wave[step - 1][0], length),
            Math.min(start + wave[step][0], length),
          ];
          if (to - from < 1e-3) continue;
          const [[x0, z0], [x1, z1]] = [at(from, wave[step - 1][1]), at(to, wave[step][1])];
          const [u0, u1] = [(travelled + from) / 9.6, (travelled + to) / 9.6];
          addPanel(
            surfaces.piling,
            [
              [x0, bottom, z0],
              [x1, bottom, z1],
              [x1, top, z1],
              [x0, top, z0],
            ],
            [
              [u0, 0],
              [u1, 0],
              [u1, 1],
              [u0, 1],
            ],
            shades[step - 1],
          );
        }
      }
      if (i === 1) {
        const wall = {
          at: (along, y, out) => {
            const [x, z] = at(along, out);
            return [x, GROUND + y, z];
          },
        };
        for (const sheet of [4, 18]) addNotice(wall, (sheet + 0.7) * pitch, 0.42);
      }
      const [x, z] = at(length / 2, 0.08);
      addBox(length + 0.3, 0.42, 0.92, [x, GROUND + 0.02, z], COLOR.concrete, Math.atan2(-dz, dx));
      travelled += length;
    }
  }

  /** Plant the beds between the blocks with massed shrubs over mulch and lawn. */
  function addBeds() {
    const { leftBed, farLeftBed, rightBed } = WeirPool.SLIPWAY_GROUNDS;
    const beds = [
      [leftBed, COLOR.soil, 34],
      [farLeftBed, COLOR.soil, 18],
      [rightBed, COLOR.lawn, 26],
    ];
    for (const [outline, color, count] of beds) {
      layGround(outline, 0.06, surfaces.plain, color);
      const xs = outline.map(([x]) => x);
      const zs = outline.map(([, z]) => z);
      for (let planted = 0, tries = 0; planted < count && tries < count * 12; tries++) {
        const [x, z] = [
          lerp(Math.min(...xs), Math.max(...xs), random()),
          lerp(Math.min(...zs), Math.max(...zs), random()),
        ];
        if (!WeirPool.util.pointInPolygon(x, z, outline)) continue;
        addPlant([x, GROUND, z], 0.8 + random() * 1.1);
        planted++;
      }
    }
  }

  /** Paint pale brick courses that take their colour from the wall they cover. */
  const createBrickTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#d8d4cc";
        context.fillRect(0, 0, w, h);
        const [rows, columns] = [32, 11];
        for (let row = 0; row < rows; row++) {
          for (let column = -1; column < columns; column++) {
            const tone = 226 + random() * 29;
            context.fillStyle = `rgb(${tone},${tone - 2},${tone - 5})`;
            context.fillRect(
              (column + (row % 2) / 2) * (w / columns) + 1,
              row * (h / rows) + 1,
              w / columns - 1.5,
              h / rows - 1.3,
            );
          }
        }
      },
      { repeat: true },
    );

  /** Paint a transparent strip of upright white rails between a handrail and a kerb. */
  const createRailTexture = () =>
    canvasTexture(
      128,
      128,
      (context, w, h) => {
        context.fillStyle = "rgba(255,255,255,0.16)";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#fff";
        for (let bar = 0; bar < 9; bar++) context.fillRect(bar * (w / 9) + 4, 0, 4, h);
        context.fillRect(0, 0, w, 11);
        context.fillRect(0, h - 14, w, 5);
        context.fillRect(0, 0, 8, h);
      },
      { repeat: true },
    );

  /** Paint dense leaves in greys, to be tinted by each shrub. */
  const createLeafTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#4c4f45";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 1500; i++) {
          const tone = 90 + (i / 1500) * 110 + random() * 55;
          context.fillStyle = `rgb(${tone},${tone},${tone * 0.88})`;
          context.beginPath();
          context.ellipse(
            random() * w,
            random() * h,
            5 + random() * 4,
            2.5 + random() * 2,
            random() * 3.1,
            0,
            7,
          );
          context.fill();
        }
      },
      { repeat: true },
    );

  /** Fill a rectangle with dark glass reflecting a pale sky at the top. */
  function paintGlass(context, x, y, w, h, isCurtained = false) {
    const shade = context.createLinearGradient(0, y, 0, y + h);
    for (const [stop, color] of isCurtained
      ? [
          [0, "#aab4b8"],
          [0.3, "#d5d6d0"],
          [1, "#b7b8b2"],
        ]
      : [
          [0, "#7f929c"],
          [0.3, "#3d4a52"],
          [1, "#22292d"],
        ])
      shade.addColorStop(stop, color);
    context.fillStyle = shade;
    context.fillRect(x, y, w, h);
    context.fillStyle = isCurtained ? "rgba(60,60,55,0.35)" : "rgba(170,190,200,0.16)";
    for (let i = 0; i < 4; i++) context.fillRect(x + random() * w, y, 2 + random() * 5, h);
  }

  /** Paint every opening and sign on one sheet. */
  const createOpeningsTexture = () =>
    canvasTexture(ATLAS_SIZE, ATLAS_SIZE, (context) => {
      /** Paint a white-framed row of panes in a region. */
      const casement = (region, panes, isCurtained, margin = 9) => {
        const [x, y, w, h] = ATLAS[region];
        context.fillStyle = "#eff0ec";
        context.fillRect(x, y, w, h);
        const pane = (w - margin) / panes;
        for (let i = 0; i < panes; i++)
          paintGlass(
            context,
            x + margin + i * pane,
            y + margin,
            pane - margin,
            h - margin * 2,
            isCurtained && i !== 1,
          );
      };
      casement("doors", 2, false, 13);
      casement("doorsCurtained", 2, true, 13);
      casement("tripleDoors", 3, false, 12);
      casement("window", 2, false, 11);
      casement("windowCurtained", 2, true, 11);
      casement("wide", 6, true, 8);
      paintGlass(context, ...ATLAS.glass);
      const [blindX, blindY, blindW, blindH] = ATLAS.blind;
      const blind = context.createLinearGradient(0, blindY, 0, blindY + blindH);
      for (const [stop, color] of [
        [0, "#a9c0c9"],
        [0.45, "#d3dfe0"],
        [0.62, "#e4e7e2"],
        [1, "#b9c3c3"],
      ])
        blind.addColorStop(stop, color);
      context.fillStyle = blind;
      context.fillRect(blindX, blindY, blindW, blindH);

      const [garageX, garageY, garageW, garageH] = ATLAS.garage;
      context.fillStyle = "#4a2523";
      context.fillRect(garageX, garageY, garageW, garageH);
      context.fillStyle = "rgba(0,0,0,0.4)";
      for (let y = 0; y < garageH; y += 18) context.fillRect(garageX, garageY + y, garageW, 3);

      const [doorX, doorY, doorW, doorH] = ATLAS.station;
      context.fillStyle = "#12357e";
      context.fillRect(doorX, doorY, doorW, doorH);
      for (const leaf of [0, 1]) {
        paintGlass(context, doorX + 16 + leaf * 128, doorY + 18, 96, 56);
        context.strokeStyle = "#0a2358";
        context.lineWidth = 4;
        context.strokeRect(doorX + 3 + leaf * 128, doorY + 3, 122, doorH - 6);
        context.strokeRect(doorX + 16 + leaf * 128, doorY + 90, 96, 86);
      }

      const [signX, signY, signW, signH] = ATLAS.sign;
      context.fillStyle = "#12357e";
      context.fillRect(signX, signY, signW, signH);
      context.fillStyle = "#fff";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.font = "bold 82px Arial, Helvetica, sans-serif";
      context.fillText(
        "RNLI  LIFEBOAT  STATION",
        signX + signW / 2,
        signY + signH / 2 + 4,
        signW - 50,
      );

      const [boardX, boardY, boardW, boardH] = ATLAS.board;
      context.fillStyle = "#16398a";
      context.fillRect(boardX, boardY, boardW, boardH);
      context.fillStyle = "#fff";
      context.font = "bold 44px Arial, Helvetica, sans-serif";
      context.fillText("RNLI", boardX + boardW / 2, boardY + 34);
      context.font = "20px Arial, Helvetica, sans-serif";
      context.fillText("Teddington", boardX + boardW / 2, boardY + 76);
      context.fillText("Lifeboat", boardX + boardW / 2, boardY + 102);

      const [flagX, flagY, flagW, flagH] = ATLAS.flag;
      for (const [color, bar] of [
        ["#fff", 0],
        ["#12357e", 17],
        ["#c8202c", 10],
      ]) {
        context.fillStyle = color;
        if (bar) {
          context.fillRect(flagX + flagW / 2 - bar, flagY, bar * 2, flagH);
          context.fillRect(flagX, flagY + flagH / 2 - bar, flagW, bar * 2);
        } else context.fillRect(flagX, flagY, flagW, flagH);
      }

      const [noticeX, noticeY, noticeW, noticeH] = ATLAS.notice;
      context.fillStyle = "#f3f4f2";
      context.fillRect(noticeX, noticeY, noticeW, noticeH);
      context.fillStyle = "#33566f";
      context.font = "bold 24px Arial, Helvetica, sans-serif";
      context.fillText("Private", noticeX + noticeW / 2, noticeY + 50, 84);
      context.fillText("No Mooring", noticeX + noticeW / 2, noticeY + 84, 84);
    });

  /** Shape every shrub and hedge as a lumpy textured solid. */
  function plantParts() {
    return plants.map(({ x, y, z, radius, box, at, angle, color }) => {
      if (box) return { geometry: boxAt(...box, ...at, angle), color };
      const geometry = new THREE.IcosahedronGeometry(radius, 1);
      const { array } = geometry.attributes.position;
      for (let i = 0; i < array.length; i += 3) {
        const ripple =
          1 +
          0.16 *
            Math.sin((array[i] / radius) * 5 + x * 3) *
            Math.cos((array[i + 2] / radius) * 4 + (array[i + 1] / radius) * 3 + z * 3);
        for (let axis = 0; axis < 3; axis++) array[i + axis] *= ripple;
      }
      geometry.attributes.uv.array.forEach(
        (value, i, uvs) => (uvs[i] = value * (i % 2 ? 1 : 2) * Math.max(1, radius)),
      );
      return { geometry: geometry.scale(1, 0.85, 1).translate(x, y + radius * 0.55, z), color };
    });
  }

  /** Turn a surface's lists into a geometry. */
  function toGeometry({ positions, normals, uvs, colors }) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, array, size] of [
      ["position", positions, 3],
      ["normal", normals, 3],
      ["uv", uvs, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
    return geometry;
  }

  /** Merge everything into one mesh per material. */
  function addMeshes() {
    const { settingsFor } = WeirPool.surfaceEffects;
    const kinds = {
      walls: { map: createBrickTexture(), roughness: 0.92, ...settingsFor("brick") },
      plain: { roughness: 0.92, ...settingsFor("plain") },
      openings: { map: openingsTexture, roughness: 0.35 },
      rails: {
        map: createRailTexture(),
        roughness: 0.6,
        side: THREE.DoubleSide,
        transparent: true,
        alphaTest: 0.08,
      },
      paving: { map: createPavingTexture(random), roughness: 0.95 },
      piling: {
        map: createPilingTexture(random),
        roughness: 0.85,
        metalness: 0.1,
        ...settingsFor("piling"),
      },
    };
    const add = (name, geometry, settings, isCasting) => {
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ vertexColors: true, ...settings }),
      );
      mesh.name = `wharf-flats-${name}`;
      mesh.castShadow = isCasting;
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    for (const [name, settings] of Object.entries(kinds))
      add(name, toGeometry(surfaces[name]), settings, name === "walls" || name === "plain");
    const isConcrete = ({ color }) => color === COLOR.concrete;
    add(
      "furniture",
      mergeParts(props.filter((prop) => !isConcrete(prop))),
      { roughness: 0.8 },
      true,
    );
    add(
      "concrete",
      mergeParts(props.filter(isConcrete)),
      { roughness: 0.8, ...settingsFor("plain") },
      true,
    );
    add("plants", mergeParts(plantParts()), { map: createLeafTexture(), roughness: 1 }, true);
  }

  const openingsTexture = createOpeningsTexture();
  BLOCKS.forEach(addBlock);
  addLeftQuay();
  addRightQuay();
  addRightRiverWall();
  addBeds();
  addMeshes();
  return group;
};
