/* Shared parts for detailed buildings: walls, windows, roofs, railings and the materials that dress them. */

/**
 * Create a kit whose parts gather into one mesh per material.
 * @param {{name: string, seed: number}} options Prefix for the mesh names, and the seed for varied windows and textures.
 * @returns {object} The palette, surfaces and building functions, the group being filled, and addMeshes() to finish it.
 */
WeirPool.createBuildingKit = ({ name: kitName, seed }) => {
  const GROUND = WeirPool.world.LEVELS.ground;
  const { seededRandom, canvasTexture } = WeirPool.util;
  const { settingsFor } = WeirPool.surfaceEffects;
  const random = seededRandom(seed);
  const group = new THREE.Group();

  const COLOR = {
    brownBrick: 0x8a6a52,
    darkBrick: 0x4c4440,
    redBrick: 0x8f5f50,
    creamBrick: 0xd9c592,
    buffBrick: 0xa98f6b,
    timber: 0x4a3a35,
    black: 0x24211f,
    white: 0xf1f1ec,
    offWhite: 0xdedfda,
    concrete: 0xb9b6ac,
    deck: 0x8d8a83,
    gravel: 0x77746d,
    charcoal: 0x3d3e42,
    tile: 0x7a5444,
    slate: 0x5d5c62,
    teal: 0x5b7577,
    stone: 0xcac3af,
    paving: 0xb0a898,
    box: 0x47632c,
    yew: 0x2f4526,
    gold: 0xa3a03a,
  };

  /** Regions of the openings atlas, as [left, top, width, height] in pixels. */
  const ATLAS_SIZE = 1024;
  const ATLAS = {
    casement: [0, 0, 224, 128],
    casementCurtained: [232, 0, 224, 128],
    doors: [464, 0, 224, 256],
    glazing: [696, 0, 320, 256],
    gable: [0, 264, 384, 256],
    teal: [392, 264, 384, 256],
    sash: [784, 264, 112, 200],
    dormer: [904, 264, 112, 128],
    square: [0, 136, 112, 112],
    ribbon: [120, 136, 336, 120],
    arch: [0, 528, 320, 192],
  };

  const createSurface = () => ({ positions: [], normals: [], uvs: [], colors: [] });
  const surfaces = {
    brick: createSurface(),
    render: createSurface(),
    timber: createSurface(),
    roof: createSurface(),
    plain: createSurface(),
    openings: createSurface(),
    rails: createSurface(),
    foliage: createSurface(),
  };
  const tint = new THREE.Color();

  /** Pick a random entry from a list. */
  const pick = (list) => list[Math.floor(random() * list.length)];

  /** Add a flat convex panel to a surface, its corners anticlockwise as seen from outside. */
  function addPanel(surface, corners, uvs, color) {
    const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    tint.set(color);
    for (let i = 2; i < corners.length; i++) {
      for (const index of [0, i - 1, i]) {
        surface.positions.push(...corners[index]);
        surface.normals.push(normal.x, normal.y, normal.z);
        surface.uvs.push(...uvs[index]);
        surface.colors.push(tint.r, tint.g, tint.b);
      }
    }
  }

  /** Create a building's frame, whose at() turns metres to the right, up and inland, as seen from the front, into a world position. */
  function createFrame([x, z], [rightX, rightZ]) {
    const size = Math.hypot(rightX, rightZ);
    const [rx, rz] = [rightX / size, rightZ / size];
    return { at: (u, y, v) => [x + rx * u + rz * v, GROUND + y, z + rz * u - rx * v] };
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

  /** Describe the four walls of a [u0, u1, v0, v1] rectangle, by side. */
  const wallsOf = (frame, [u0, u1, v0, v1]) => ({
    front: createWall(frame, [u0, v0], [u1, v0]),
    right: createWall(frame, [u1, v0], [u1, v1]),
    back: createWall(frame, [u1, v1], [u0, v1]),
    left: createWall(frame, [u0, v1], [u0, v0]),
  });

  /** Clad a polygon of [along, height] points on a wall, its texture laid out in metres. */
  function clad(wall, points, surface, color, out = 0) {
    addPanel(
      surface,
      points.map(([s, y]) => wall.at(s, y, out)),
      points,
      color,
    );
  }

  /** Lay a level polygon of [u, v] points facing upwards, listed clockwise as seen on a plan with v downwards. */
  function addDeck(frame, points, y, color, surface = surfaces.plain) {
    addPanel(
      surface,
      points.map(([u, v]) => frame.at(u, y, v)),
      points,
      color,
    );
  }

  /** Raise a solid rectangular mass over [u0, u1, v0, v1] between two heights, with a flat top of its own colour. */
  function addMass(frame, rect, [low, high], surface, color, top = color) {
    const [u0, u1, v0, v1] = rect;
    for (const wall of Object.values(wallsOf(frame, rect)))
      clad(
        wall,
        [
          [0, low],
          [wall.length, low],
          [wall.length, high],
          [0, high],
        ],
        surface,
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
      high,
      top,
    );
  }

  /** Fix a box to a wall, spanning lengths, heights and distances out from it. */
  function addBar(wall, [s0, s1], [low, high], [inner, outer], color, surface = surfaces.plain) {
    const [a, b, c, d] = [
      [s0, low],
      [s1, low],
      [s1, high],
      [s0, high],
    ].map(([s, y]) => wall.at(s, y, outer));
    const [e, f, g, h] = [
      [s0, low],
      [s1, low],
      [s1, high],
      [s0, high],
    ].map(([s, y]) => wall.at(s, y, inner));
    const [across, deep, tall] = [
      [s0, s1],
      [inner, outer],
      [low, high],
    ];
    const uvs = ([x0, x1], [y0, y1]) => [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    addPanel(surface, [a, b, c, d], uvs(across, tall), color);
    addPanel(surface, [d, c, g, h], uvs(across, deep), color);
    addPanel(surface, [e, f, b, a], uvs(across, deep), color);
    addPanel(surface, [e, a, d, h], uvs(deep, tall), color);
    addPanel(surface, [b, f, g, c], uvs(deep, tall), color);
  }

  /** Add an upright rectangle showing one region of the openings atlas, by its left edge, foot, width and height. */
  function addOpening(wall, region, [from, bottom, width, height], out = 0.04, color = 0xffffff) {
    const [left, top, across, down] = ATLAS[region];
    const [u0, u1, v0, v1] = [
      (left + 1) / ATLAS_SIZE,
      (left + across - 1) / ATLAS_SIZE,
      1 - (top + down - 1) / ATLAS_SIZE,
      1 - (top + 1) / ATLAS_SIZE,
    ];
    const corners = [
      [from, bottom],
      [from + width, bottom],
      [from + width, bottom + height],
      [from, bottom + height],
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

  /** Run a thin metal railing along [u, v] points at a height. */
  function addRailing(frame, points, y, color = COLOR.offWhite, height = 1) {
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

  /** Crown a flat roof with a parapet all round, standing slightly proud of the walls. */
  function addParapet(frame, rect, [low, high], color, surface = surfaces.timber) {
    const [u0, u1, v0, v1] = rect;
    const thickness = 0.35;
    for (const wall of Object.values(
      wallsOf(frame, [u0 - 0.15, u1 + 0.15, v0 - 0.15, v1 + 0.15]),
    )) {
      addBar(wall, [0, wall.length], [low, high], [-thickness, 0], color, surface);
      clad(
        wall,
        [
          [wall.length - thickness, low],
          [thickness, low],
          [thickness, high],
          [wall.length - thickness, high],
        ],
        surface,
        color,
        -thickness,
      );
    }
  }

  /**
   * Raise one range, white unless told otherwise, with a steep tiled roof, its gable end facing front with bargeboards, black
   * unless told otherwise. base sets the bottom of the walls; if isOpenInFront, the front wall is left out for the caller to build.
   */
  function addGabledRange(
    frame,
    {
      from,
      width,
      front,
      depth,
      eaves,
      ridge,
      base = 0,
      surface = surfaces.render,
      color = COLOR.white,
      roof = COLOR.tile,
      trim = COLOR.black,
      isOpenInFront = false,
    },
  ) {
    const rect = [from, from + width, front, depth];
    const { front: gable, right, back, left } = wallsOf(frame, rect);
    if (isOpenInFront)
      for (const wall of [right, back, left]) cladStrip(wall, [base, eaves], surface, color);
    else addMass(frame, rect, [base, eaves], surface, color);
    const half = width / 2;
    for (const wall of isOpenInFront ? [back] : [gable, back])
      clad(
        wall,
        [
          [0, eaves],
          [width, eaves],
          [half, ridge],
        ],
        surface,
        color,
      );
    const pitch = (ridge - eaves) / half;
    const [reach, verge, thickness] = [0.55, 0.45, 0.3];
    const slopes = [-1, 1].map((side) => ({
      foot: from + half + side * (half + reach),
      drop: eaves - reach * pitch,
    }));
    for (const { foot, drop } of slopes) {
      const crest = from + half;
      const run = Math.hypot(half + reach, ridge - drop);
      const corners = [
        [foot, drop, front - verge],
        [crest, ridge, front - verge],
        [crest, ridge, depth + verge],
        [foot, drop, depth + verge],
      ];
      const uvs = [
        [0, 0],
        [0, run],
        [depth - front, run],
        [depth - front, 0],
      ];
      addPanel(
        surfaces.roof,
        corners.map(([u, y, v]) => frame.at(u, y + thickness, v)),
        uvs,
        roof,
      );
      addPanel(
        surfaces.plain,
        corners.map(([u, y, v]) => frame.at(u, y, v)).reverse(),
        uvs,
        COLOR.black,
      );
      for (const v of [front - verge, depth + verge])
        addPanel(
          surfaces.plain,
          [
            [foot, drop - 0.12],
            [crest, ridge - 0.18],
            [crest, ridge + thickness],
            [foot, drop + thickness],
          ].map(([u, y]) => frame.at(u, y, v)),
          uvs,
          trim,
        );
      addPanel(
        surfaces.plain,
        [
          [front - verge, 0],
          [depth + verge, 0],
          [depth + verge, thickness],
          [front - verge, thickness],
        ].map(([v, y]) => frame.at(foot, drop + y, v)),
        uvs,
        trim,
      );
    }
  }

  /** Roof a rectangle with four slopes rising from overhanging eaves to a level top, each running back by the inset. */
  function addSlopedRoof(frame, rect, { eaves, crown, inset, color }) {
    const [u0, u1, v0, v1] = rect;
    const rise = Math.hypot(crown - eaves, inset);
    addDeck(
      frame,
      [
        [u0 + inset, v0 + inset],
        [u1 - inset, v0 + inset],
        [u1 - inset, v1 - inset],
        [u0 + inset, v1 - inset],
      ],
      crown,
      color,
      surfaces.roof,
    );
    for (const { length, at } of Object.values(wallsOf(frame, rect))) {
      const corners = [
        at(-0.25, eaves, 0.25),
        at(length + 0.25, eaves, 0.25),
        at(length - inset, crown, -inset),
        at(inset, crown, -inset),
      ];
      addPanel(
        surfaces.roof,
        corners,
        [
          [0, 0],
          [length, 0],
          [length - inset, rise],
          [inset, rise],
        ],
        color,
      );
    }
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

  /** List the corners of an upright shape with a round head on a wall, by its middle, foot, width and height. */
  function archOf(middle, foot, width, height) {
    const radius = width / 2;
    const crown = Array.from({ length: 9 }, (_, i) => {
      const angle = (i / 8) * Math.PI;
      return [middle + Math.cos(angle) * radius, foot + height - radius + Math.sin(angle) * radius];
    });
    return [[middle - radius, foot], [middle + radius, foot], ...crown];
  }

  /**
   * List points along the crown of an arch that is part of a circle, from right to left.
   * @param {number} middle Metres along the wall to its middle.
   * @param {number} spring Height that it springs from.
   * @param {number} half Half its width.
   * @param {number} rise How far its top is above the spring, up to half the width.
   * @returns {number[][]} Points as [along, height] pairs.
   */
  function crownOf(middle, spring, half, rise) {
    const radius = (half ** 2 + rise ** 2) / (2 * rise);
    const spread = Math.asin(Math.min(1, half / radius));
    return Array.from({ length: 11 }, (_, i) => {
      const angle = spread * (1 - i / 5);
      return [middle + Math.sin(angle) * radius, spring + rise - radius + Math.cos(angle) * radius];
    });
  }

  /** Run a curved roof or ceiling inland between two depths, over a crown of [across, height] points. */
  function addVault(frame, crown, [v0, v1], surface, color) {
    crown.slice(1).forEach(([u1, y1], i) => {
      const [u0, y0] = crown[i];
      addPanel(
        surface,
        [frame.at(u0, y0, v0), frame.at(u0, y0, v1), frame.at(u1, y1, v1), frame.at(u1, y1, v0)],
        [
          [0, 0],
          [v1 - v0, 0],
          [v1 - v0, 0.4],
          [0, 0.4],
        ],
        color,
      );
    });
  }

  /** Glaze an opening, by its left edge, foot, width and height, in so many tall panes between pale frames. */
  function addTallPanes(wall, [from, bottom, width, height], panes, color = COLOR.white) {
    const [top, bar] = [bottom + height, 0.045];
    addOpening(wall, "glazing", [from, bottom, width, height], 0.03);
    for (let i = 0; i <= panes; i++) {
      const s = from + (width * i) / panes;
      addBar(wall, [s - bar, s + bar], [bottom, top], [0.02, 0.09], color);
    }
    for (const y of [bottom, top])
      addBar(wall, [from - bar, from + width + bar], [y - bar, y + bar], [0.02, 0.1], color);
  }

  /** Clad a rectangle on a wall, by its left edge, foot, width and height. */
  const addPatch = (wall, [from, foot, width, height], surface, color, out = 0) =>
    clad(
      wall,
      [
        [from, foot],
        [from + width, foot],
        [from + width, foot + height],
        [from, foot + height],
      ],
      surface,
      color,
      out,
    );

  /**
   * Fix a framed window with glazing bars to a wall.
   * @param {object} wall From createWall.
   * @param {number[]} place Its left edge, foot, width and height in metres.
   * @param {number[]} panes How many across and up.
   * @param {{frame: number, glass: number, edge: number}} [look] Colours, and the width of the frame about the glass.
   */
  function addBarredWindow(
    wall,
    [from, foot, width, height],
    [across, up],
    { frame = 0xf3f2ec, glass = 0x4b5a63, edge = 0.1 } = {},
  ) {
    const { plain } = surfaces;
    const surround = [from - edge, foot - edge, width + edge * 2, height + edge * 2];
    addPatch(wall, surround, plain, frame, 0.06);
    addPatch(wall, [from, foot, width, height], plain, glass, 0.11);
    const bar = 0.07;
    for (let i = 1; i < across; i++) {
      const s = from + (width * i) / across - bar / 2;
      addPatch(wall, [s, foot, bar, height], plain, frame, 0.16);
    }
    for (let i = 1; i < up; i++)
      addPatch(wall, [from, foot + (height * i) / up - bar / 2, width, bar], plain, frame, 0.16);
  }

  /**
   * Set a sash window with small panes into a wall, by the middle of it.
   * @param {object} wall From createWall.
   * @param {number[]} place Its middle, foot, width and height in metres.
   * @param {object} [look] How many panes across and up, the colour of the frame, and the colours of the sill and of a shallow
   *   brick arch over it, if it has them.
   */
  function addPanedSash(
    wall,
    [middle, foot, width, height],
    { panes: [across, up] = [3, 4], frame = 0xffffff, sill = null, head = null } = {},
  ) {
    const [from, top, bar] = [middle - width / 2, foot + height, 0.045];
    const { plain, brick } = surfaces;
    if (head !== null) {
      const outer = crownOf(middle, top + 0.16, width / 2 + 0.14, 0.2);
      const inner = crownOf(middle, top - 0.01, width / 2, 0.1);
      const springs = [
        [middle - width / 2 - 0.08, top - 0.04],
        [middle + width / 2 + 0.08, top - 0.04],
      ];
      clad(wall, [...springs, ...outer], brick, head, 0.02);
      clad(wall, inner, plain, frame, 0.05);
    }
    addOpening(wall, "sash", [from, foot, width, height], 0.06, frame);
    for (let i = 1; i < across; i++)
      addPatch(wall, [from + (width * i) / across - bar / 2, foot, bar, height], plain, frame, 0.1);
    for (let i = 1; i < up; i++)
      if (i * 2 !== up)
        addPatch(wall, [from, foot + (height * i) / up - bar / 2, width, bar], plain, frame, 0.1);
    if (sill !== null)
      addBar(wall, [from - 0.12, from + width + 0.12], [foot - 0.12, foot], [0, 0.18], sill);
  }

  /** Raise a brick chimney with a cap, and so many pots standing in a row on it. */
  function addChimney(
    frame,
    [u0, u1, v0, v1],
    [low, high],
    { pots, color, potColor, surface = surfaces.brick },
  ) {
    const [lip, half] = [0.08, 0.14];
    addMass(frame, [u0, u1, v0, v1], [low, high], surface, color);
    const cap = [u0 - lip, u1 + lip, v0 - lip, v1 + lip];
    addMass(frame, cap, [high - 0.3, high - 0.12], surface, color);
    for (let i = 0; i < pots; i++) {
      const [u, v] = [(u0 + u1) / 2, v0 + ((i + 0.5) / pots) * (v1 - v0)];
      const pot = [u - half, u + half, v - half, v + half];
      addMass(frame, pot, [high, high + 0.6], surfaces.plain, potColor);
    }
  }

  /** Put up a parasol of eight panels at a [u, v] place. */
  function addParasol(frame, [u, v], color) {
    const [rim, crown, radius] = [2.15, 2.75, 1.45];
    const pole = [u - 0.03, u + 0.03, v - 0.03, v + 0.03];
    addMass(frame, pole, [0.05, crown], surfaces.plain, 0x2f3331);
    const cornerAt = (i) => {
      const angle = (i / 8) * Math.PI * 2;
      return frame.at(u + Math.cos(angle) * radius, rim, v + Math.sin(angle) * radius);
    };
    const uvs = [
      [0, 0],
      [1, 0],
      [0, 1],
    ];
    for (let i = 0; i < 8; i++)
      addPanel(surfaces.plain, [cornerAt(i), cornerAt(i + 1), frame.at(u, crown, v)], uvs, color);
  }

  /** Set out a picnic table with its two benches, by the [u, v] of its middle. */
  function addPicnicTable(frame, [u, v], color) {
    for (const [away, half, top] of [
      [0, 0.35, 0.77],
      [-0.7, 0.13, 0.46],
      [0.7, 0.13, 0.46],
    ])
      addMass(
        frame,
        [u - 0.75, u + 0.75, v + away - half, v + away + half],
        [top - 0.07, top],
        surfaces.timber,
        color,
      );
  }

  /** Clad a whole wall from one height to another. */
  const cladStrip = (wall, [low, high], surface, color, out = 0) =>
    clad(
      wall,
      [
        [0, low],
        [wall.length, low],
        [wall.length, high],
        [0, high],
      ],
      surface,
      color,
      out,
    );

  /** Lay a rooflight on a slope, by its middle, the angle that the roof climbs at across the frame and the colour of its glass. */
  function addRooflight(frame, [u, y, v], tilt, color = 0x8b9a94) {
    const [half, rise] = [0.7, 0.7 * Math.tan(tilt)];
    const corners = [
      [u - half, y - rise, v - 0.45],
      [u + half, y + rise, v - 0.45],
      [u + half, y + rise, v + 0.45],
      [u - half, y - rise, v + 0.45],
    ];
    addPanel(
      surfaces.plain,
      corners.map((corner) => frame.at(...corner)),
      corners.map(([across, , along]) => [across, along]),
      color,
    );
  }

  /** Cover a gabled shed's roof tiles with ribbed metal sheet, given the shape that the shed was raised with. */
  function addSheetRoof(
    frame,
    { from = 0, width, front = 0, depth, eaves, ridge },
    color,
    ribColor,
  ) {
    const [half, reach, verge, lift] = [width / 2, 0.57, 0.47, 0.34];
    const drop = eaves - (reach * (ridge - eaves)) / half;
    for (const side of [-1, 1]) {
      const foot = from + half + side * (half + reach);
      const strip = ([v0, v1], raised, tint) => {
        const corners = [
          [foot, drop + raised, v0],
          [from + half, ridge + raised, v0],
          [from + half, ridge + raised, v1],
          [foot, drop + raised, v1],
        ];
        addPanel(
          surfaces.plain,
          corners.map((corner) => frame.at(...corner)),
          corners.map(([u, , v]) => [u, v]),
          tint,
        );
      };
      strip([front - verge, depth + verge], lift, color);
      for (let v = front; v < depth; v += 0.9) strip([v, v + 0.1], lift + 0.025, ribColor);
    }
  }

  /**
   * Fix a painted board to a wall. Its canvas is stretched to a power of two in height, which gathered scenery needs of a texture.
   * @param {object} wall From createWall.
   * @param {number[]} place Its left edge, foot, width and height in metres.
   * @param {function(CanvasRenderingContext2D, number, number): void} paint Paints its face, given the canvas's width and height.
   */
  function addBoard(wall, [from, bottom, width, height], paint) {
    const across = height * 4 > width ? 512 : 1024;
    const down = Math.round((across * height) / width);
    const stored = 2 ** Math.ceil(Math.log2(down));
    const map = canvasTexture(across, stored, (context) => {
      context.scale(1, stored / down);
      paint(context, across, down);
    });
    const surface = createSurface();
    addPanel(
      surface,
      [
        [from, bottom],
        [from + width, bottom],
        [from + width, bottom + height],
        [from, bottom + height],
      ].map(([s, y]) => wall.at(s, y, 0.07)),
      [
        [0.002, 0.01],
        [0.998, 0.01],
        [0.998, 0.99],
        [0.002, 0.99],
      ],
      0xffffff,
    );
    const mesh = createSurfaceMesh(surface, { map, roughness: 0.7 });
    mesh.name = `${kitName}-sign`;
    group.add(mesh);
  }

  /**
   * Fix a name board to a wall, with letters as large as fit without squeezing them.
   * @param {object} wall From createWall.
   * @param {number[]} place Its left edge, foot, width and height in metres.
   * @param {string} text What it says, a line for each row.
   * @param {{board: string, ink: string, font: string}} look Colours of the board and its letters, and the letters' font, with SIZE
   *   where its size goes.
   */
  function addSign(wall, place, text, { board, ink, font }) {
    const lines = text.split("\n");
    addBoard(wall, place, (context, w, h) => {
      const setSize = (size) => (context.font = font.replace("SIZE", `${size}px`));
      const largest = (h / lines.length) * 0.72;
      context.fillStyle = board;
      context.fillRect(0, 0, w, h);
      setSize(largest);
      const widest = Math.max(...lines.map((line) => context.measureText(line).width));
      const size = largest * Math.min(1, (w * 0.9) / widest);
      setSize(size);
      context.fillStyle = ink;
      context.textAlign = "center";
      context.textBaseline = "middle";
      const spacing = Math.min(h / lines.length, size * 1.6);
      lines.forEach((line, i) =>
        context.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * spacing + size * 0.04),
      );
    });
  }

  /** Paint pale brick courses that take their colour from the wall they cover. */
  const createBrickTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#cfcac2";
        context.fillRect(0, 0, w, h);
        const [rows, columns] = [32, 11];
        for (let row = 0; row < rows; row++) {
          for (let column = -1; column < columns; column++) {
            const tone = 195 + random() * 60;
            context.fillStyle = `rgb(${tone},${tone - 3},${tone - 7})`;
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

  /** Paint faintly weathered render. */
  const createRenderTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#f6f6f3";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) {
          context.fillStyle = `rgba(70,75,70,${random() * 0.035})`;
          context.fillRect(random() * w, random() * h * 0.5, 4 + random() * 30, h * 0.5);
        }
        context.fillStyle = "rgba(60,62,62,0.22)";
        context.fillRect(0, h - 3, w, 3);
        context.fillRect(0, 0, 2, h);
      },
      { repeat: true },
    );

  /** Paint horizontal boarding. */
  const createBoardTexture = () =>
    canvasTexture(
      256,
      128,
      (context, w, h) => {
        const boards = 8;
        for (let board = 0; board < boards; board++) {
          const tone = 205 + random() * 50;
          context.fillStyle = `rgb(${tone},${tone},${tone})`;
          context.fillRect(0, (board * h) / boards, w, h / boards);
          context.fillStyle = "rgba(0,0,0,0.5)";
          context.fillRect(0, (board * h) / boards, w, 2);
          context.fillStyle = "rgba(0,0,0,0.12)";
          for (let streak = 0; streak < 4; streak++)
            context.fillRect(
              random() * w,
              (board * h) / boards + random() * 14,
              30 + random() * 90,
              1,
            );
        }
      },
      { repeat: true },
    );

  /** Paint overlapping roof tiles in rows. */
  const createTileTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        const [rows, columns] = [14, 14];
        for (let row = 0; row < rows; row++) {
          for (let column = -1; column < columns; column++) {
            const tone = 165 + random() * 90;
            context.fillStyle = `rgb(${tone},${tone - random() * 14},${tone - random() * 18})`;
            context.fillRect(
              (column + (row % 2) / 2) * (w / columns),
              row * (h / rows),
              w / columns - 1,
              h / rows - 2.5,
            );
          }
        }
      },
      { repeat: true },
    );

  /** Paint a transparent strip of upright rails between a handrail and a kerb. */
  const createRailTexture = () =>
    canvasTexture(
      128,
      128,
      (context, w, h) => {
        context.fillStyle = "#fff";
        for (let bar = 0; bar < 8; bar++) context.fillRect(bar * (w / 8) + 4, 0, 4, h);
        context.fillRect(0, 0, w, 11);
        context.fillRect(0, h - 14, w, 5);
      },
      { repeat: true },
    );

  /** Paint dense small leaves in greys, to be tinted by each hedge. */
  const createLeafTexture = () =>
    canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#54584c";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 2200; i++) {
          const tone = 90 + (i / 2200) * 100 + random() * 60;
          context.fillStyle = `rgb(${tone},${tone},${tone * 0.88})`;
          context.beginPath();
          context.ellipse(
            random() * w,
            random() * h,
            4 + random() * 3,
            2 + random() * 2,
            random() * 3.1,
            0,
            7,
          );
          context.fill();
        }
      },
      { repeat: true },
    );

  /** Fill a rectangle with glass, dark or curtained, reflecting a pale sky at the top. */
  function paintGlass(context, x, y, w, h, isCurtained = false) {
    const shade = context.createLinearGradient(0, y, 0, y + h);
    for (const [stop, color] of isCurtained
      ? [
          [0, "#9fabaf"],
          [0.3, "#ccd0cc"],
          [1, "#adb1ad"],
        ]
      : [
          [0, "#7c8f99"],
          [0.35, "#3f4c54"],
          [1, "#23292d"],
        ])
      shade.addColorStop(stop, color);
    context.fillStyle = shade;
    context.fillRect(x, y, w, h);
    context.fillStyle = isCurtained ? "rgba(60,70,75,0.3)" : "rgba(170,190,200,0.16)";
    for (let i = 0; i < 5; i++) context.fillRect(x + random() * (w - 6), y, 2 + random() * 4, h);
  }

  /** Paint every window and door on one sheet. */
  const createOpeningsTexture = () =>
    canvasTexture(ATLAS_SIZE, ATLAS_SIZE, (context) => {
      /** Paint a framed grid of panes in a region. */
      const framed = (region, frame, columns, rows, margin, isCurtained = () => false) => {
        const [x, y, w, h] = ATLAS[region];
        context.fillStyle = frame;
        context.fillRect(x, y, w, h);
        const [across, down] = [(w - margin) / columns, (h - margin) / rows.length];
        let top = y + margin;
        for (const share of rows) {
          for (let column = 0; column < columns; column++)
            paintGlass(
              context,
              x + margin + column * across,
              top,
              across - margin,
              down * share - margin,
              isCurtained(column),
            );
          top += down * share;
        }
      };
      framed("casement", "#eff0ec", 2, [1], 10);
      framed("casementCurtained", "#eff0ec", 2, [1], 10, (column) => column === 0);
      framed("doors", "#eff0ec", 3, [1], 12, (column) => column === 1);
      framed("glazing", "#4a4f53", 4, [1], 8, (column) => column === 3);
      framed("gable", "#8c989c", 6, [0.45, 1.55], 7, () => true);
      framed("teal", "#5d787a", 5, [0.4, 1.6], 12, (column) => column % 2 === 0);
      framed("sash", "#eeeee8", 1, [1, 1], 11);
      framed("dormer", "#eeeee8", 2, [1], 11);
      framed("square", "#3c4144", 1, [1], 9);
      framed("ribbon", "#e6e8e6", 4, [1], 8, (column) => column % 3 !== 1);
      const [x, y, w, h] = ATLAS.arch;
      context.fillStyle = "#3a3431";
      context.fillRect(x, y, w, h);
      context.fillStyle = "#121212";
      context.beginPath();
      context.ellipse(x + w / 2, y + h * 0.62, w * 0.46, h * 0.56, 0, Math.PI, 0);
      context.lineTo(x + w * 0.96, y + h);
      context.lineTo(x + w * 0.04, y + h);
      context.fill();
    });

  /** Build a mesh from a surface, with the settings of its material. */
  function createSurfaceMesh({ positions, normals, uvs, colors }, settings) {
    const geometry = new THREE.BufferGeometry();
    for (const [attribute, array, size] of [
      ["position", positions, 3],
      ["normal", normals, 3],
      ["uv", uvs, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(attribute, new THREE.Float32BufferAttribute(array, size));
    return new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...settings }),
    );
  }

  /** Merge each surface into one mesh with its own material. */
  function addMeshes() {
    /** Set how many metres one repeat of a texture covers. */
    const spread = (map, across, up = across) => {
      map.repeat.set(1 / across, 1 / up);
      return map;
    };
    const kinds = {
      brick: { map: spread(createBrickTexture(), 2.4), roughness: 0.93, ...settingsFor("brick") },
      render: {
        map: spread(createRenderTexture(), 2.65),
        roughness: 0.88,
        ...settingsFor("render"),
      },
      timber: {
        map: spread(createBoardTexture(), 2.4, 1.1),
        roughness: 0.85,
        ...settingsFor("boards"),
      },
      roof: { map: spread(createTileTexture(), 2.8), roughness: 0.9, ...settingsFor("tiles") },
      plain: { roughness: 0.85 },
      openings: { map: createOpeningsTexture(), roughness: 0.32 },
      rails: { map: createRailTexture(), roughness: 0.6, transparent: true, alphaTest: 0.1 },
      foliage: { map: spread(createLeafTexture(), 1.6), roughness: 1 },
    };
    for (const [name, settings] of Object.entries(kinds)) {
      const mesh = createSurfaceMesh(surfaces[name], settings);
      mesh.name = `${kitName}-${name}`;
      mesh.castShadow = !["openings", "rails"].includes(name);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  return {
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
    addHedge,
    addTopiary,
    addBrace,
    archOf,
    crownOf,
    addVault,
    addTallPanes,
    addPatch,
    addBarredWindow,
    addPanedSash,
    addChimney,
    addParasol,
    addPicnicTable,
    cladStrip,
    addRooflight,
    addSheetRoof,
    addBoard,
    addSign,
    addMeshes,
  };
};
