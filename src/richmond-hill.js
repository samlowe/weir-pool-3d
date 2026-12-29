/*
 * Richmond Hill as seen from the river across Petersham Meadows: the slope itself, the woods of Terrace Gardens and Petersham Common,
 * the open grass of Terrace Field and the houses along the ridge. Heights and footprints are those of src/map-data/richmond-hill.js.
 * The Royal Star and Garter Home is in src/star-and-garter.js, and the houses along the Terrace in src/richmond-hill-terrace.js.
 */
WeirPool.richmondHill = (() => {
  const { world, util, eelPieGreenery } = WeirPool;
  const { ground: GROUND } = world.LEVELS;
  const { toPoints, pointInPolygon, closestOnPolyline, seededRandom, clamp, lerp } = util;
  const DATA = WeirPool.RICHMOND_HILL_DATA;
  const NOTHING = {
    heightAt: () => GROUND,
    isRaised: () => false,
    builtIds: new Set(),
    build: () => [],
    listPlants: () => [],
  };
  if (!DATA) return NOTHING;

  const { minX, minZ, step, columns, rows, heights } = DATA;
  const STAR_AND_GARTER_ID = "24864723";
  /** The houses along the Terrace that src/richmond-hill-terrace.js draws, from north to south. */
  const TERRACE_IDS = new Set([
    "477667828",
    "477667827",
    "477667826",
    "477667825",
    "477667822",
    "477667823",
    "477667824",
    "477667820",
    "477667821",
    "477667818",
    "477667819",
    "477667813",
    "477667814",
    "477667815",
    "477667816",
    "477667817",
  ]);
  /** Where the painted ground of the reaches stops: flat land east of here has to be drawn with the hill. */
  const PAINTED_EDGE_X = 1320;
  /** A point out on the river, which walls that can be seen from it face. */
  const VIEWPOINT = [1050, -2300];
  /** Metres between the trees of the woods. */
  const TREE_SPACING = 23.5;
  /** The part of a building's footing and of a tree's foot that goes into the slope, in metres. */
  const FOOTING = 1.5;
  /** The share of a tree's height that goes into the slope, so that its crown comes down to meet the ground. */
  const ROOTING = 0.2;

  const woods = DATA.woods.map(toPoints);
  const gardens = DATA.gardens.map(toPoints);
  const openGrass = DATA.grass.map(toPoints);
  const buildings = DATA.buildings.map((building) => ({
    ...building,
    outline: toPoints(building.points),
  }));

  /** Metres that the grid's corner stands over the flat ground. */
  const riseOfCorner = (i, j) => heights[j * columns + i] / 10;

  /** Height of a corner of the surface, which dips under the painted ground where the hill has not yet begun. */
  function cornerHeight(i, j) {
    const rise = riseOfCorner(i, j);
    const sunk = minX + i * step < PAINTED_EDGE_X ? Math.max(0, 0.3 * (1 - rise)) : 0;
    return GROUND + rise - sunk;
  }

  /**
   * Find the height of the hill's surface, matching the triangles that are drawn.
   * @param {number} x Metres east.
   * @param {number} z Metres south.
   * @returns {number} The height, which is that of the flat ground where there is no hill.
   */
  function heightAt(x, z) {
    const across = (x - minX) / step;
    const down = (z - minZ) / step;
    if (across < 0 || down < 0 || across >= columns - 1 || down >= rows - 1) return GROUND;
    const [i, j] = [Math.floor(across), Math.floor(down)];
    const [s, t] = [across - i, down - j];
    const height =
      s + t <= 1
        ? cornerHeight(i, j) * (1 - s - t) + cornerHeight(i + 1, j) * s + cornerHeight(i, j + 1) * t
        : cornerHeight(i + 1, j + 1) * (s + t - 1) +
          cornerHeight(i + 1, j) * (1 - t) +
          cornerHeight(i, j + 1) * (1 - s);
    return Math.max(height, GROUND);
  }

  /** Tell whether the hill stands more than half a metre over the flat ground at a point. */
  const isRaised = (x, z) => heightAt(x, z) > GROUND + 0.5;

  /**
   * Start a collection of flat faces in plain colours, to be drawn as one mesh.
   * @returns {{face: Function, mesh: Function}} face(corners, color) adds a convex polygon of [x, y, z] corners; mesh(name) returns
   *   all of them as one THREE.Mesh.
   */
  function createSheet() {
    const [positions, colors] = [[], []];
    const tint = new THREE.Color();
    return {
      /** Add a convex polygon. */
      face(corners, color) {
        tint.set(color);
        for (let i = 2; i < corners.length; i++)
          for (const corner of [corners[0], corners[i - 1], corners[i]]) {
            positions.push(...corner);
            colors.push(tint.r, tint.g, tint.b);
          }
      },
      /** Build the mesh. */
      mesh(name) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            side: THREE.DoubleSide,
          }),
        );
        mesh.name = name;
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      },
    };
  }

  /** Metres over the flat ground above which Terrace Field is open, a belt of big trees lying along its foot below. */
  const FIELD_FOOT = 9;

  /** Tell whether a point is within Terrace Field as mapped. */
  const isInField = (x, z) => openGrass.some((outline) => pointInPolygon(x, z, outline));

  /** Tell whether a point is on the open grass of Terrace Field. */
  const isOpenField = (x, z) => heightAt(x, z) > GROUND + FIELD_FOOT && isInField(x, z);

  /** Choose the colour of the ground at a point from what grows there. */
  function groundColor(x, z, chance) {
    /** Tell whether the point is in any of some areas. */
    const isIn = (areas) => areas.some((outline) => pointInPolygon(x, z, outline));
    const base = isIn(woods) ? 0x354a26 : isIn(gardens) ? 0x435c2c : 0x5c7438;
    const field = isOpenField(x, z) ? 0x5f7f35 : 0x435a2c;
    const open = isInField(x, z) ? field : base;
    const color = new THREE.Color(isOnGardenSlope(x, z) ? 0x3b482f : open);
    return color.offsetHSL(0, 0, (chance() - 0.5) * 0.04);
  }

  /** Build the slope as one mesh of the grid's cells that are raised, or that no reach has painted ground under. */
  function createSurface() {
    const chance = seededRandom(1771);
    const positions = [];
    const colors = [];
    const index = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const [x, z] = [minX + i * step, minZ + j * step];
        positions.push(x, cornerHeight(i, j), z);
        const { r, g, b } = groundColor(x, z, chance);
        colors.push(r, g, b);
      }
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < columns - 1; i++) {
        const isWanted =
          minX + i * step >= PAINTED_EDGE_X ||
          [0, 1].some((di) => [0, 1].some((dj) => riseOfCorner(i + di, j + dj) > 0));
        if (!isWanted) continue;
        const a = j * columns + i;
        index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    );
    mesh.name = "richmond-hill-slope";
    mesh.receiveShadow = true;
    return mesh;
  }

  /** How each kind of house is built: storeys, their height, colours and roof. */
  const STYLES = {
    terrace: { levels: 3, wall: 0x9a7259, roof: 0x4f525a, rise: 2.8, attic: true },
    stock: { levels: 3, wall: 0xb59b6e, roof: 0x55575e, rise: 2.6, attic: true },
    cream: { levels: 3, wall: 0xdcd3bc, roof: 0x55575e, rise: 2.6, attic: true },
    red: { levels: 3, wall: 0x9d5540, roof: 0x6d4a3e, rise: 3.2 },
    villa: { levels: 2, wall: 0xb08a68, roof: 0x74503f, rise: 3 },
    white: { levels: 3, wall: 0xcfc5aa, roof: 0x6d4a3e, rise: 3 },
    mansions: { levels: 6, storey: 3, wall: 0xa25a41, roof: 0x5a5254, rise: 2.4, attic: true },
    modern: { levels: 5, storey: 3, wall: 0xbba184, roof: 0x77767a, rise: 0.3 },
  };
  /** Stucco houses along the top of the hill, four storeys under grey mansards, however the map counts them. */
  const CREAM_TERRACE = {
    levels: 4,
    storey: 3.1,
    wall: 0xe8e0c8,
    roof: 0x5c606a,
    rise: 3,
    attic: true,
    isSurveyed: true,
  };
  const BUFF_TERRACE = { ...CREAM_TERRACE, wall: 0xdac79c };
  /** The houses whose looks are known, by their ids in OpenStreetMap. */
  const KNOWN = {
    398309785: { ...STYLES.cream, rise: 3.8 },
    477667811: { ...STYLES.red, levels: 4, wall: 0x9a624a, roof: 0x55575e, attic: true },
    447105441: { ...STYLES.villa, wall: 0xa58c74, rise: 3.6 },
    447105442: { ...STYLES.villa, wall: 0xbcb29c, roof: 0x55575e, rise: 3.6 },
    477667807: STYLES.stock,
    477667808: { ...CREAM_TERRACE, levels: 3 },
    477667809: { ...CREAM_TERRACE, wall: 0xf0ede3, storey: 3.5 },
    477667812: { ...BUFF_TERRACE, wall: 0xbfa57e, banded: true },
    477729142: {
      ...STYLES.mansions,
      levels: 8,
      wall: 0x955842,
      rise: 0.4,
      attic: false,
      banded: true,
    },
    477916340: STYLES.modern,
    477916343: { ...STYLES.mansions, wall: 0xb59678 },
    223966959: STYLES.mansions,
    91030845: { ...STYLES.modern, levels: 4, wall: 0xaaa59a, banded: true },
  };
  const PETERSHAM_HOTEL_ID = "477667804";
  const ROSE_OF_YORK_ID = "477667803";

  /** Choose how a house looks, from what is known of it or else by chance from its id. */
  function styleOf({ id, levels }) {
    const usual = [STYLES.terrace, STYLES.stock, STYLES.red, STYLES.villa, STYLES.cream];
    const style = KNOWN[id] ?? usual[Number(id) % usual.length];
    return levels && !style.isSurveyed ? { ...style, levels } : style;
  }

  /** Describe the walls of an outline: their ends, length, outward direction, how squarely they face the river and whether it sees them. */
  function wallsAround(outline) {
    const turning = outline.reduce((sum, [x, z], i) => {
      const [nextX, nextZ] = outline[(i + 1) % outline.length];
      return sum + x * nextZ - nextX * z;
    }, 0);
    const way = Math.sign(turning);
    return outline.map((from, i) => {
      const to = outline[(i + 1) % outline.length];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
      const out = [along[1] * way, -along[0] * way];
      const toView = [VIEWPOINT[0] - from[0], VIEWPOINT[1] - from[1]];
      const facing = (out[0] * toView[0] + out[1] * toView[1]) / Math.hypot(...toView);
      /** Find a point so far along the wall, at a height, and so far out from it. */
      const at = (s, y, off = 0) => [
        from[0] + along[0] * s + out[0] * off,
        y,
        from[1] + along[1] * s + out[1] * off,
      ];
      return { from, to, length, out, at, facing, isSeen: facing > 0.15 };
    });
  }

  /** Move an outline's corners by so many metres out from its walls, or in if less than zero. */
  function offsetOutline(walls, distance) {
    return walls.map(({ from, out }, i) => {
      const before = walls[(i + walls.length - 1) % walls.length].out;
      const share = Math.max(1 + before[0] * out[0] + before[1] * out[1], 0.6);
      return [
        from[0] + ((before[0] + out[0]) / share) * distance,
        from[1] + ((before[1] + out[1]) / share) * distance,
      ];
    });
  }

  /** Add a rectangle flat against a wall, given by its left edge, foot, width and height, and how far out from the wall it is. */
  const addPatch = (sheet, wall, [from, foot, width, height], color, out = 0) =>
    sheet.face(
      [
        wall.at(from, foot, out),
        wall.at(from + width, foot, out),
        wall.at(from + width, foot + height, out),
        wall.at(from, foot + height, out),
      ],
      color,
    );

  /** Give a wall that the river sees its rows of white-framed windows. */
  function addWindows(sheet, wall, { floor, levels, storey }) {
    const bays = Math.floor((wall.length - 0.6) / 2.8);
    if (!wall.isSeen || bays < 1) return;
    const pitch = wall.length / bays;
    for (let level = 0; level < levels; level++)
      for (let bay = 0; bay < bays; bay++) {
        const middle = (bay + 0.5) * pitch;
        const foot = floor + level * storey + 0.8;
        addPatch(sheet, wall, [middle - 0.72, foot - 0.14, 1.44, storey * 0.62], 0xe8e5da, 0.07);
        addPatch(sheet, wall, [middle - 0.55, foot, 1.1, storey * 0.62 - 0.28], 0x333d45, 0.12);
      }
  }

  /** Roof an outline with slopes rising from its eaves to a level top, set in from the walls. */
  function addRoof(sheet, walls, { eaves, rise, inset, color }) {
    const rim = offsetOutline(walls, 0.35);
    const crown = offsetOutline(walls, -inset);
    rim.forEach((from, i) => {
      const next = (i + 1) % rim.length;
      sheet.face(
        [
          [from[0], eaves, from[1]],
          [rim[next][0], eaves, rim[next][1]],
          [crown[next][0], eaves + rise, crown[next][1]],
          [crown[i][0], eaves + rise, crown[i][1]],
        ],
        color,
      );
    });
    const flat = crown.map(([x, z]) => new THREE.Vector2(x, z));
    for (const corners of THREE.ShapeUtils.triangulateShape(flat, []))
      sheet.face(
        corners.map((k) => [crown[k][0], eaves + rise, crown[k][1]]),
        color,
      );
  }

  /** Stand a box upright about a point, with its sides along the compass turned by an angle. */
  function addBox(sheet, [x, z], [width, depth], [low, high], angle, color) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    /** Find one of the four corners at a height. */
    const corner = (i, y) => {
      const [u, v] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ][i];
      const [a, b] = [(u * width) / 2, (v * depth) / 2];
      return [x + a * cos - b * sin, y, z + a * sin + b * cos];
    };
    for (let i = 0; i < 4; i++)
      sheet.face(
        [corner(i, low), corner((i + 1) % 4, low), corner((i + 1) % 4, high), corner(i, high)],
        color,
      );
    sheet.face(
      [0, 1, 2, 3].map((i) => corner(i, high)),
      color,
    );
  }

  /** Stand a small gabled dormer window on the roof over a wall. */
  function addDormer(sheet, wall, s, eaves, { wallColor, roofColor }) {
    const [low, high, peak] = [eaves + 0.5, eaves + 1.9, eaves + 2.5];
    const [left, right] = [s - 0.75, s + 0.75];
    const [front, back] = [-0.2, -2.6];
    sheet.face(
      [
        wall.at(left, low, front),
        wall.at(right, low, front),
        wall.at(right, high, front),
        wall.at(s, peak, front),
        wall.at(left, high, front),
      ],
      wallColor,
    );
    addPatch(sheet, wall, [s - 0.45, low + 0.2, 0.9, 1], 0x333d45, front + 0.05);
    for (const side of [left, right]) {
      sheet.face(
        [wall.at(side, low, front), wall.at(side, high, front), wall.at(side, high, back)],
        wallColor,
      );
      sheet.face(
        [
          wall.at(side, high, front),
          wall.at(s, peak, front),
          wall.at(s, peak, back),
          wall.at(side, high, back),
        ],
        roofColor,
      );
    }
  }

  /** Find the floor of a building, part way up the slope that it stands on, and the foot of its footings. */
  function footingOf(outline) {
    const under = outline.map(([x, z]) => heightAt(x, z));
    return {
      floor: under.reduce((sum, height) => sum + height, 0) / under.length,
      base: Math.min(...under) - FOOTING,
    };
  }

  /** Build the walls of a house from its footings to its eaves, with windows and a cornice. */
  function addStoreys(sheet, walls, { floor, base, eaves, levels, storey, wall: color }) {
    for (const wall of walls) {
      addPatch(sheet, wall, [0, base, wall.length, eaves - base], color, 0);
      addPatch(sheet, wall, [0, eaves - 0.45, wall.length, 0.45], 0xddd7c6, 0.18);
      addWindows(sheet, wall, { floor, levels, storey });
    }
  }

  /** Build one of the houses on the hill, with its roof, chimneys and any dormers. */
  function addHouse(sheet, building) {
    const style = styleOf(building);
    const { levels, storey = 3.2, roof, rise, attic, wall: color } = style;
    const walls = wallsAround(building.outline);
    const { floor, base } = footingOf(building.outline);
    const eaves = floor + levels * storey + 0.5;
    addStoreys(sheet, walls, { floor, base, eaves, levels, storey, wall: color });
    if (style.banded) addBands(sheet, walls, { floor, levels, storey });
    const area = Math.abs(THREE.ShapeUtils.area(building.outline.map(([x, z]) => ({ x, y: z }))));
    const perimeter = walls.reduce((sum, wall) => sum + wall.length, 0);
    const inset = clamp((area / perimeter) * 0.8, 0.8, 3.2);
    addRoof(sheet, walls, { eaves, rise, inset, color: roof });
    if (rise < 1) return;
    for (const wall of walls) {
      if (!wall.isSeen || wall.length < 6) continue;
      if (attic)
        for (let s = 2.4; s < wall.length - 2; s += 3.6)
          addDormer(sheet, wall, s, eaves, { wallColor: 0xd8d2c2, roofColor: roof });
    }
    const longest = walls.reduce((best, wall) => (wall.length > best.length ? wall : best));
    const angle = Math.atan2(longest.to[1] - longest.from[1], longest.to[0] - longest.from[0]);
    for (const share of [0.08, 0.92]) {
      const [x, , z] = longest.at(longest.length * share, 0, -inset - 0.3);
      addBox(sheet, [x, z], [1, 2.2], [eaves, eaves + rise + 1.6], angle, color);
    }
  }

  /** Run a pale stone band round a building between each pair of storeys. */
  function addBands(sheet, walls, { floor, levels, storey }, color = 0xe2d8bf) {
    for (const wall of walls)
      for (let level = 1; level < levels; level++)
        addPatch(sheet, wall, [0, floor + level * storey - 0.15, wall.length, 0.3], color, 0.09);
  }

  /** The front of the Petersham Hotel that looks over the meadows, from its west corner to its south one. */
  const HOTEL_FRONT = [
    [1402, -2323],
    [1421.4, -2304.4],
  ];
  const HOTEL_COLORS = {
    brick: 0x9f6045,
    buff: 0xc49a6c,
    stone: 0xe4d8bc,
    tile: 0x9b6048,
    spire: 0x925240,
    glass: 0x2f3940,
    white: 0xecebe4,
  };

  /**
   * Build the Petersham Hotel: orange and buff brick banded with stone, steep tiled roofs, a great pointed gable at each end of the
   * front with balconies between, a white conservatory along its foot and a tower with a red spire. After a photograph from the river;
   * the tower's place and the sizes of the parts are judged.
   */
  function addPetershamHotel(sheet, building) {
    const { brick, stone, tile } = HOTEL_COLORS;
    const walls = wallsAround(building.outline);
    const { floor, base } = footingOf(building.outline);
    const [levels, storey] = [4, 3.4];
    const eaves = floor + levels * storey;
    addStoreys(sheet, walls, { floor, base, eaves, levels, storey, wall: brick });
    addBands(sheet, walls, { floor, levels, storey }, stone);
    addRoof(sheet, walls, { eaves, rise: 4, inset: 4.5, color: tile });
    const front = wallsAround([...HOTEL_FRONT, [1423, -2326]])[0];
    for (const middle of [4.5, front.length - 4.5]) addHotelGable(sheet, front, middle, eaves);
    addHotelBalconies(sheet, front, { floor, storey });
    addHotelTower(sheet, { base, eaves });
    for (const place of [
      [1420, -2330],
      [1431, -2322],
      [1428, -2340],
    ])
      addBox(sheet, place, [1.2, 2.4], [eaves + 2, eaves + 6], Math.PI / 4, brick);
  }

  /** Carry an end of the hotel's front up into a pointed buff gable with its own roof. */
  function addHotelGable(sheet, front, middle, eaves) {
    const { buff, stone, tile, glass } = HOTEL_COLORS;
    const [half, rise] = [4, 4.8];
    const foot = [front.at(middle - half, eaves, 0.4), front.at(middle + half, eaves, 0.4)];
    const peak = front.at(middle, eaves + rise, 0.4);
    sheet.face([...foot, peak], buff);
    addPatch(sheet, front, [middle - half, eaves - 13.6, half * 2, 13.6], buff, 0.2);
    for (let level = 1; level <= 4; level++)
      for (const aside of [-2, 0.4]) {
        addPatch(sheet, front, [middle + aside, eaves - level * 3.4 + 0.7, 1.6, 2.2], stone, 0.3);
        addPatch(
          sheet,
          front,
          [middle + aside + 0.25, eaves - level * 3.4 + 0.9, 1.1, 1.8],
          glass,
          0.35,
        );
      }
    addPatch(sheet, front, [middle - 0.9, eaves + 0.6, 1.8, 2.4], stone, 0.5);
    addPatch(sheet, front, [middle - 0.6, eaves + 0.8, 1.2, 2], glass, 0.55);
    for (const side of [-half, half])
      sheet.face(
        [peak, front.at(middle + side, eaves, 0.4), front.at(middle, eaves + rise, -5)],
        tile,
      );
  }

  /** Put stone balconies along the middle of the front, and a glazed conservatory along its foot. */
  function addHotelBalconies(sheet, front, { floor, storey }) {
    const { stone, white, glass } = HOTEL_COLORS;
    const [from, width] = [8.5, front.length - 17];
    for (let level = 2; level < 4; level++) {
      const y = floor + level * storey - 0.1;
      addPatch(sheet, front, [from, y, width, 1], stone, 1.1);
      sheet.face(
        [
          front.at(from, y, 0),
          front.at(from + width, y, 0),
          front.at(from + width, y, 1.1),
          front.at(from, y, 1.1),
        ],
        stone,
      );
    }
    const [low, high, out] = [floor - 1, floor + 3, 3];
    addPatch(sheet, front, [1, low, front.length - 2, high - low], white, out);
    for (let s = 1.6; s < front.length - 2.5; s += 2.2)
      addPatch(sheet, front, [s, floor + 0.3, 1.7, 2.1], glass, out + 0.05);
    sheet.face(
      [
        front.at(1, high, out + 0.3),
        front.at(front.length - 1, high, out + 0.3),
        front.at(front.length - 1, high + 0.5, 0),
        front.at(1, high + 0.5, 0),
      ],
      white,
    );
  }

  /** Raise the hotel's square tower, with arched openings at its head under a steep red spire. */
  function addHotelTower(sheet, { base, eaves }) {
    const { brick, stone, spire, glass } = HOTEL_COLORS;
    const [place, angle, side] = [[1407, -2330], Math.PI / 4, 5.5];
    const head = eaves + 3.5;
    addBox(sheet, place, [side, side], [base, head], angle, brick);
    for (const y of [eaves, head])
      addBox(sheet, place, [side + 0.6, side + 0.6], [y - 0.25, y + 0.25], angle, stone);
    const corners = wallsAround(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) => [
        place[0] + ((u * Math.cos(angle) - v * Math.sin(angle)) * side) / 2,
        place[1] + ((u * Math.sin(angle) + v * Math.cos(angle)) * side) / 2,
      ]),
    );
    for (const wall of corners)
      for (const s of [1.3, 3.2]) {
        addPatch(sheet, wall, [s, eaves + 0.6, 1, 2.4], stone, 0.08);
        addPatch(sheet, wall, [s + 0.18, eaves + 0.75, 0.64, 2.1], glass, 0.12);
      }
    corners.forEach(({ from, to }) =>
      sheet.face(
        [
          [from[0], head + 0.25, from[1]],
          [to[0], head + 0.25, to[1]],
          [place[0], head + 8, place[1]],
        ],
        spire,
      ),
    );
  }

  /**
   * The parts of the Rose of York: how far along the front and back from a corner each starts, its two sides in metres, its storeys
   * and colours. They are judged from a photograph, within the mapped outline.
   */
  const ROSE_OF_YORK = [
    { from: [0, 0], sides: [15, 8], levels: 1.6, wall: 0xdcd9ce, roof: 0x565b64 },
    { from: [2, 8], sides: [11, 6], levels: 1.2, wall: 0xcfccc0, roof: 0x565b64 },
    { from: [0, 14], sides: [15, 8], levels: 1.6, wall: 0xd6d3c8, roof: 0x4f545e },
  ];
  /** The corner of the mapped outline that the parts are set out from. */
  const ROSE_CORNER = [1366, -2285];
  /** The direction along the south front of the Rose of York, from its mapped outline. */
  const ROSE_ALONG = [0.842, -0.539];

  /** Build the low houses of the Rose of York, each with its own gabled roof and a chimney. */
  function addRoseOfYork(sheet, building) {
    const { floor, base } = footingOf(building.outline);
    const [ux, uz] = ROSE_ALONG;
    for (const { from, sides, levels, wall: color, roof } of ROSE_OF_YORK) {
      const [wide, deep] = sides;
      const place = (u, v) => [
        ROSE_CORNER[0] + ux * (from[0] + u) + uz * (from[1] + v),
        ROSE_CORNER[1] + uz * (from[0] + u) - ux * (from[1] + v),
      ];
      const walls = wallsAround([place(0, 0), place(wide, 0), place(wide, deep), place(0, deep)]);
      const eaves = floor + levels * 2.7;
      const storeys = { floor, base, eaves, levels: Math.floor(levels), storey: 2.7 };
      addStoreys(sheet, walls, { ...storeys, wall: color });
      const ridge = [place(wide / 2, -0.3), place(wide / 2, deep + 0.3)];
      const peak = eaves + 2.8;
      const point = ([x, z], y) => [x, y, z];
      for (const [u, end] of [
        [-0.4, 0],
        [wide + 0.4, 1],
      ]) {
        const eavesLine = [place(u, -0.3), place(u, deep + 0.3)];
        sheet.face(
          [
            point(eavesLine[0], eaves),
            point(eavesLine[1], eaves),
            point(ridge[1], peak),
            point(ridge[0], peak),
          ],
          roof,
        );
        const v = end * deep;
        sheet.face(
          [
            point(place(0, v), eaves),
            point(place(wide, v), eaves),
            point(place(wide / 2, v), peak),
          ],
          color,
        );
      }
      addBox(sheet, place(wide / 2, deep * 0.7), [1, 1.4], [eaves + 1, peak + 1.2], 0, 0x935a45);
    }
  }

  /** The wall of the Terrace Walk, from north to south. */
  const TERRACE_WALK = [
    [1432, -2568],
    [1449, -2521],
    [1458, -2499],
    [1476, -2470],
    [1509, -2419],
  ];

  /** Run the pale wall of the Terrace Walk along the top of Terrace Field. */
  function addTerraceWalk(sheet) {
    const line = TERRACE_WALK;
    for (let i = 1; i < line.length; i++) {
      const wall = wallsAround([line[i - 1], line[i]])[0];
      for (let s = 0; s < wall.length; s += 8) {
        const long = Math.min(8, wall.length - s);
        const foot = Math.min(heightAt(...pointOf(wall, s)), heightAt(...pointOf(wall, s + long)));
        addPatch(sheet, wall, [s, foot - 0.5, long, 1.7], 0xcfc7b2, 0);
      }
    }
  }

  /** Find the [x, z] of a point so far along a wall. */
  const pointOf = (wall, s) => {
    const [x, , z] = wall.at(s, 0);
    return [x, z];
  };

  /** The pale fence along the meadow's edge, below the houses at the hotel's foot. */
  const MEADOW_FENCE = [
    [1338, -2346],
    [1347, -2312],
    [1356, -2280],
    [1371, -2246],
  ];
  /** The two paths that climb across Terrace Field. */
  const FIELD_PATHS = [
    [
      [1338, -2430],
      [1390, -2468],
      [1425, -2522],
      [1436, -2556],
    ],
    [
      [1372, -2556],
      [1398, -2505],
      [1438, -2462],
      [1468, -2442],
    ],
  ];

  /** Cut a line of points into pieces of at most a length, as pairs of [x, z] ends. */
  const piecesOf = (line, longest) =>
    line.slice(1).flatMap(([x, z], i) => {
      const [fromX, fromZ] = line[i];
      const count = Math.ceil(Math.hypot(x - fromX, z - fromZ) / longest);
      const at = (k) => [lerp(fromX, x, k / count), lerp(fromZ, z, k / count)];
      return Array.from({ length: count }, (_, k) => [at(k), at(k + 1)]);
    });

  /** Stand the meadow's fence on the ground. */
  function addMeadowFence(sheet) {
    for (const ends of piecesOf(MEADOW_FENCE, 6)) {
      const wall = wallsAround(ends)[0];
      const foot = Math.min(...ends.map(([x, z]) => heightAt(x, z)), GROUND);
      addPatch(sheet, wall, [0, foot, wall.length, 2.2], 0xb3b0a2, 0);
    }
  }

  /** Lay the pale trodden paths just over the grass of Terrace Field. */
  function addFieldPaths(sheet) {
    for (const line of FIELD_PATHS)
      for (const [from, to] of piecesOf(line, 5)) {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [ax, az] = [((from[1] - to[1]) / length) * 1.3, ((to[0] - from[0]) / length) * 1.3];
        const corner = ([x, z], side) => [
          x + ax * side,
          heightAt(x + ax * side, z + az * side) + 0.35,
          z + az * side,
        ];
        sheet.face([corner(from, -1), corner(to, -1), corner(to, 1), corner(from, 1)], 0xc4ba93);
      }
  }

  /** How many drifts of cow parsley grow on Terrace Field, the heads in each, and how far below the Terrace Walk they reach. */
  const PARSLEY = { drifts: 75, heads: 40, reach: 42 };

  /** Tell whether cow parsley may grow at a point: on the open field below the Terrace Walk, clear of the trodden paths. */
  const isParsleyGround = (x, z) =>
    isOpenField(x, z) &&
    closestOnPolyline(x, z, TERRACE_WALK).distance > 2 &&
    FIELD_PATHS.every((line) => closestOnPolyline(x, z, line).distance > 2.2);

  /** Grow drifts of white cow parsley down from the top of Terrace Field, thickest by the Terrace Walk, as one mesh. */
  function createParsley() {
    const sheet = createSheet();
    const chance = seededRandom(1753);
    const starts = piecesOf(TERRACE_WALK, 4).map(([start]) => start);
    for (let drift = 0; drift < PARSLEY.drifts; drift++) {
      const [startX, startZ] = starts[Math.floor(chance() * starts.length)];
      const below = 3 + PARSLEY.reach * chance() ** 1.6;
      const [middleX, middleZ] = [startX - below * 0.88, startZ - below * 0.47];
      const spread = lerp(2.5, 7, chance());
      for (let head = 0; head < PARSLEY.heads; head++) {
        const [angle, out] = [chance() * Math.PI * 2, spread * Math.sqrt(chance())];
        const x = middleX + Math.cos(angle) * out * 0.7;
        const z = middleZ + Math.sin(angle) * out * 1.4;
        const [size, turn, isShaded] = [lerp(0.15, 0.36, chance()), chance() * 2, chance() < 0.4];
        if (!isParsleyGround(x, z)) continue;
        const y = heightAt(x, z) + lerp(0.5, 0.9, chance());
        const [dx, dz] = [Math.sin(turn - 1) * size, Math.cos(turn - 1) * size];
        sheet.face(
          [
            [x - dx, y, z - dz],
            [x, y - size * 0.6, z],
            [x + dx, y, z + dz],
            [x, y + size * 0.5, z],
          ],
          isShaded ? 0xc3cdb0 : 0xe9ebdc,
        );
      }
    }
    const mesh = sheet.mesh("richmond-hill-parsley");
    mesh.castShadow = false;
    return mesh;
  }

  /** Where the great cedar stands, in front of the left half of the Petersham Hotel. */
  const CEDAR = [1374, -2312];
  /** The cedar's flat layers of boughs, as [height over its foot, radius]. */
  const CEDAR_LAYERS = [
    [5, 11],
    [8.2, 12],
    [11.2, 9],
    [14, 10],
    [16, 6],
  ];

  /** Add one ragged, level pad of the cedar's boughs about a point. */
  function addBoughs(sheet, [x, y, z], radius, chance) {
    const rim = Array.from({ length: 9 }, (_, k) => {
      const angle = (k / 9) * Math.PI * 2;
      const reach = radius * lerp(0.6, 1.25, chance());
      return [x + Math.cos(angle) * reach, y + (chance() - 0.5), z + Math.sin(angle) * reach];
    });
    rim.forEach((from, k) => {
      const next = rim[(k + 1) % rim.length];
      sheet.face([from, next, [x, y + 2, z]], 0x2b4233);
      sheet.face([next, from, [x, y - 1.6, z]], 0x1d2f24);
    });
  }

  /** Grow the dark cedar: a trunk hung about with level pads of boughs, three to each height. */
  function addCedar(sheet) {
    const chance = seededRandom(1795);
    const [x, z] = CEDAR;
    const foot = heightAt(x, z);
    addBox(sheet, CEDAR, [1.6, 1.6], [foot - 0.5, foot + 16], 0, 0x4a3b30);
    for (const [height, radius] of CEDAR_LAYERS)
      for (let pad = 0; pad < 3; pad++) {
        const angle = (pad / 3 + chance() * 0.25) * Math.PI * 2 + height;
        const out = radius * 0.45;
        const y = foot + height + (chance() - 0.5) * 2;
        const centre = [x + Math.cos(angle) * out, y, z + Math.sin(angle) * out];
        addBoughs(sheet, centre, radius * 0.65, chance);
      }
  }

  /** Build the slope and everything on it but the Star and Garter and the houses along the Terrace. */
  function build() {
    const sheet = createSheet();
    const special = {
      [PETERSHAM_HOTEL_ID]: addPetershamHotel,
      [ROSE_OF_YORK_ID]: addRoseOfYork,
    };
    for (const building of buildings)
      if (!TERRACE_IDS.has(building.id)) (special[building.id] ?? addHouse)(sheet, building);
    addTerraceWalk(sheet);
    addFieldPaths(sheet);
    addMeadowFence(sheet);
    addCedar(sheet);
    return [createSurface(), sheet.mesh("richmond-hill-houses"), createParsley()];
  }

  /** Where a building stands, for keeping trees off it and low in front of it. */
  function describeSites() {
    return buildings.map(({ id, outline }) => {
      const x = outline.reduce((sum, point) => sum + point[0], 0) / outline.length;
      const z = outline.reduce((sum, point) => sum + point[1], 0) / outline.length;
      const half = Math.max(...outline.map(([px, pz]) => Math.hypot(px - x, pz - z)));
      return { id, outline: [...outline, outline[0]], x, z, half, floor: footingOf(outline).floor };
    });
  }

  /**
   * Find the height that a tree may reach so as not to hide what stands up the slope behind it.
   * @param {number} x Metres east of the tree.
   * @param {number} z Metres south of it.
   * @param {Array<{x: number, z: number, half: number, floor: number, reach: number, show: number}>} views What must stay seen:
   *   where each is, half its width, its floor, how far in front of it trees are held down, and how far over its floor they may go.
   * @returns {number} The greatest height of the tree's top.
   */
  function ceilingAt(x, z, views) {
    let ceiling = Infinity;
    for (const view of views) {
      const [far, wide] = [view.x - x, view.z - z];
      const most = view.reach + view.half + 6;
      if (far * far + wide * wide > most * most) continue;
      const [dx, dz] = [view.x - VIEWPOINT[0], view.z - VIEWPOINT[1]];
      const distance = Math.hypot(dx, dz);
      const before = ((view.x - x) * dx + (view.z - z) * dz) / distance;
      const aside = Math.abs((view.x - x) * dz - (view.z - z) * dx) / distance;
      if (before > 0 && before < view.reach && aside < view.half + 6)
        ceiling = Math.min(ceiling, view.floor + view.show);
    }
    return ceiling;
  }

  /** Colours of crowns as hue, saturation and lightness, the commoner ones listed more often. */
  const CROWNS = [
    [0.29, 0.36, 0.17],
    [0.29, 0.36, 0.17],
    [0.27, 0.38, 0.2],
    [0.27, 0.38, 0.2],
    [0.27, 0.38, 0.2],
    [0.25, 0.36, 0.23],
    [0.25, 0.36, 0.23],
    [0.32, 0.32, 0.14],
    [0.32, 0.32, 0.14],
    [0.3, 0.34, 0.16],
    [0.19, 0.42, 0.3],
  ];

  /** Tell whether a point is so far behind the ridge's buildings that nothing on it can be seen from the river. */
  const isBehindTheRidge = (x, z) => z < -2180 && x > 1690;

  /**
   * Trees set by hand, as [x, z, height, breadth, hue, saturation, lightness]: dark conifers about the slope, those scattered singly
   * and in clumps over Terrace Field, and the line of round street trees in front of the Terrace.
   */
  const SET_TREES = [
    [1334, -2520, 17, 9, 0.34, 0.3, 0.13],
    [1350, -2355, 15, 8, 0.34, 0.3, 0.13],
    [1446, -2290, 18, 10, 0.33, 0.28, 0.14],
    [1490, -2200, 17, 9, 0.34, 0.3, 0.13],
    [1530, -2150, 16, 9, 0.33, 0.28, 0.14],
    [1352, -2282, 8, 10, 0.25, 0.36, 0.2],
    [1347, -2294, 6, 9, 0.22, 0.36, 0.24],
    [1346, -2309, 8, 11, 0.29, 0.34, 0.18],
    [1366, -2268, 10, 12, 0.25, 0.38, 0.2],
    [1352, -2468, 13, 15, 0.29, 0.34, 0.17],
    [1360, -2457, 11, 12, 0.26, 0.38, 0.21],
    [1384, -2522, 11, 13, 0.27, 0.38, 0.2],
    [1396, -2442, 14, 17, 0.31, 0.32, 0.15],
    [1405, -2433, 10, 11, 0.25, 0.36, 0.22],
    [1378, -2414, 14, 15, 0.34, 0.3, 0.13],
    [1416, -2500, 7, 8, 0.25, 0.36, 0.23],
    [1430, -2458, 8, 9, 0.1, 0.4, 0.22],
    [1392, -2562, 12, 13, 0.29, 0.36, 0.17],
    [1404, -2555, 9, 10, 0.25, 0.36, 0.23],
  ];
  /** The pavement in front of the Terrace, from north to south, along which its street trees stand. */
  const TERRACE_PAVEMENT = [
    [1444, -2588],
    [1456, -2530],
    [1465, -2500],
    [1481, -2472],
    [1496, -2447],
  ];

  /** Plant the street trees of the Terrace, of all sizes and with gaps between, as entries like those of SET_TREES. */
  function streetTrees() {
    const chance = seededRandom(1851);
    return piecesOf(TERRACE_PAVEMENT, 10).flatMap(([[x, z]]) => {
      const [size, isGap, hue] = [chance(), chance() < 0.25, chance()];
      if (isGap) return [];
      const height = lerp(5.5, 11, size * size);
      return [[x, z, height, height * 1.1, ...CROWNS[Math.floor(hue * CROWNS.length)]]];
    });
  }

  /** Petersham Road below Terrace Field, whose trees hide the foot of the slope. */
  const ROADSIDE = [
    [1347, -2325],
    [1322, -2374],
    [1295, -2421],
    [1273, -2447],
    [1248, -2508],
  ];

  /** Set two staggered rows of trees up the slope from the road, clear of the buildings. */
  function roadsideTrees(sites, views) {
    const chance = seededRandom(1888);
    return ROADSIDE.slice(1).flatMap(([x, z], i) => {
      const [fromX, fromZ] = ROADSIDE[i];
      return [0.25, 0.75].flatMap((share, row) => {
        const px = lerp(fromX, x, share) + 16 + row * 13 + chance() * 5;
        const pz = lerp(fromZ, z, share) + chance() * 6;
        const size = lerp(10, 15, chance());
        const room = (ceilingAt(px, pz, views) - heightAt(px, pz)) / (1 - ROOTING);
        const height = Math.max(Math.min(size, room), 5);
        const hue = CROWNS[Math.floor(chance() * CROWNS.length)];
        if (isOnSite(sites, px, pz, 4)) return [];
        const y = heightAt(px, pz) - ROOTING * height;
        return [eelPieGreenery.grow(["distant", px, pz, height, height * 1.3, y, hue])];
      });
    });
  }

  /** The middle of the Petersham Hotel, about which woodland comes up to its walls. */
  const HOTEL = [1423, -2324];
  /** Metres about the hotel that are wooded, between the trees of that wood, and over its floor for those in front of it. */
  const [GROVE_REACH, GROVE_SPACING, GROVE_SHOW] = [62, 13, 5];

  /** Set smaller trees close about the Petersham Hotel and in front of the low houses at its foot, leaving its upper storeys seen. */
  function hotelGrove(sites) {
    const chance = seededRandom(1865);
    const hotel = sites.find(({ id }) => id === PETERSHAM_HOTEL_ID);
    if (!hotel) return [];
    const views = [
      { ...hotel, reach: 100, show: GROVE_SHOW },
      ...sites
        .filter(({ id }) => id === ROSE_OF_YORK_ID)
        .map((s) => ({ ...s, reach: 30, show: 4 })),
    ];
    const trees = [];
    const steps = Math.floor(GROVE_REACH / GROVE_SPACING);
    for (let i = -steps; i <= steps; i++)
      for (let j = -steps; j <= steps; j++) {
        const x = HOTEL[0] + i * GROVE_SPACING + (chance() - 0.5) * 7;
        const z = HOTEL[1] + j * GROVE_SPACING + (chance() - 0.5) * 7;
        const [size, hue] = [chance(), chance()];
        if (Math.hypot(x - HOTEL[0], z - HOTEL[1]) > GROVE_REACH || !isRaised(x, z)) continue;
        if (isOnSite(sites, x, z, 4)) continue;
        const foot = heightAt(x, z);
        const room = (ceilingAt(x, z, views) - foot) / (1 - ROOTING);
        const height = Math.min(lerp(9, 14, size), room);
        const tint = CROWNS[Math.floor(hue * CROWNS.length)];
        const y = foot - ROOTING * height;
        trees.push(
          eelPieGreenery.grow(["distant", x, z, height, Math.min(height * 1.6, 17), y, tint]),
        );
      }
    return trees;
  }

  /** Tell whether a point is on a building or within a margin of its walls. */
  const isOnSite = (sites, x, z, margin) =>
    sites.some(
      (site) =>
        (x - site.x) ** 2 + (z - site.z) ** 2 < (site.half + margin) ** 2 &&
        (pointInPolygon(x, z, site.outline) ||
          closestOnPolyline(x, z, site.outline).distance < margin),
    );

  /** Where on the river the trees are looked at from, and the height of the eye. */
  const LOOKOUTS = [
    [985, -2064],
    [1080, -2260],
    [1147, -2430],
    [1158, -2560],
    [1130, -2690],
    [1060, -2850],
    [985, -2960],
    [930, -3010],
  ];
  const EYE = 4;

  /**
   * Leave out the trees that nearer ones hide from every lookout, as they would add to the work of drawing but not to the view.
   * @param {object[]} plants Trees, as listPlants gives.
   * @returns {object[]} Those of which some part of the head is seen from somewhere, in the order given.
   */
  function seenTrees(plants) {
    const bin = THREE.MathUtils.degToRad(0.5);
    const turn = Math.ceil((Math.PI * 2) / bin);
    const horizon = new Float32Array(turn);
    const distance = new Float32Array(plants.length);
    const isSeen = new Uint8Array(plants.length);
    const order = plants.map((plant, k) => k);
    for (const [eyeX, eyeZ] of LOOKOUTS) {
      plants.forEach(({ x, z }, k) => (distance[k] = Math.sqrt((x - eyeX) ** 2 + (z - eyeZ) ** 2)));
      order.sort((a, b) => distance[a] - distance[b]);
      horizon.fill(-Infinity);
      for (const k of order) {
        const { x, y, z, height, breadth } = plants[k];
        const far = distance[k];
        const bearing = Math.atan2(z - eyeZ, x - eyeX) + Math.PI * 2;
        const half = (breadth * 0.3) / far;
        const head = (y + height * 0.85 - EYE) / far;
        const skirt = (y + height * 0.55 - EYE) / far;
        const [first, last] = [
          Math.floor((bearing - half) / bin),
          Math.floor((bearing + half) / bin),
        ];
        let open = 0;
        for (let i = first; i <= last; i++) {
          const hidden = horizon[i % turn];
          if (head > hidden + 0.002) open++;
          if (skirt > hidden) horizon[i % turn] = skirt;
        }
        if (open > (last - first + 1) * 0.2) isSeen[k] = 1;
      }
    }
    return plants.filter((plant, k) => isSeen[k]);
  }

  /** The slope behind Petersham Road and the boathouses, which is all mature gardens and woodland. */
  const GARDEN_SLOPE = { minX: 1180, maxX: 1420, minZ: -2950, maxZ: -2500 };
  /** Metres between the trees there, and how far over the floor of a house beside one it may reach, so that roofs show. */
  const [GARDEN_SPACING, ROOF_SHOW] = [17, 8.5];
  /** Metres of a garden tree that stand above its ground however low the house below it is. */
  const LEAST_SHOWING = 9;

  /** Tell whether a point is on the slope of gardens. */
  const isOnGardenSlope = (x, z) =>
    x > GARDEN_SLOPE.minX &&
    x < GARDEN_SLOPE.maxX &&
    z > GARDEN_SLOPE.minZ &&
    z < GARDEN_SLOPE.maxZ &&
    !isInField(x, z);

  /** Set trees close among the houses of the garden slope, low enough beside each for its roof to show. */
  function gardenTrees(sites) {
    const chance = seededRandom(1887);
    const { minX: west, maxX: east, minZ: north, maxZ: south } = GARDEN_SLOPE;
    const trees = [];
    for (let z = north, row = 0; z < south; z += GARDEN_SPACING * 0.87, row++)
      for (let x = west + (row % 2) * (GARDEN_SPACING / 2); x < east; x += GARDEN_SPACING) {
        const [px, pz] = [x + (chance() - 0.5) * 8, z + (chance() - 0.5) * 8];
        const [size, hue] = [chance(), chance()];
        if (!isOnGardenSlope(px, pz) || !isRaised(px, pz) || isOnSite(sites, px, pz, 2)) continue;
        const beside = sites.filter(
          (site) => (px - site.x) ** 2 + (pz - site.z) ** 2 < (site.half + 10) ** 2,
        );
        const roofs = Math.min(...beside.map((site) => site.floor + ROOF_SHOW));
        const foot = heightAt(px, pz);
        const room = Math.max(roofs - foot, LEAST_SHOWING) / (1 - ROOTING);
        const height = Math.min(lerp(10, 16, size), room);
        if (height < 4) continue;
        const tint = CROWNS[Math.floor(hue * CROWNS.length)];
        const breadth = Math.min(height * 1.8, 21);
        trees.push(
          eelPieGreenery.grow(["distant", px, pz, height, breadth, foot - ROOTING * height, tint]),
        );
      }
    return trees;
  }

  /** The open slope of Terrace Field, in front of which trees are held down so that it shows over them. */
  const FIELD_VIEW = {
    x: 1410,
    z: -2490,
    half: 75,
    floor: GROUND + FIELD_FOOT,
    reach: 210,
    show: 5,
  };

  /** Choose how close together the trees stand at a point: as a wood, as gardens, or not at all. */
  function coverAt(x, z, chance) {
    /** Tell whether the point is in any of some areas. */
    const isIn = (areas) => areas.some((outline) => pointInPolygon(x, z, outline));
    if (isIn(woods) || isIn(gardens)) return true;
    if (isInField(x, z)) return !isOpenField(x, z);
    return heightAt(x, z) > GROUND + 2 && chance < 0.65;
  }

  /**
   * List the trees of the hill, broad crowns that overlap, kept off the buildings and low in front of them.
   * @returns {object[]} The plants, for createPlants of src/planting.js.
   */
  function listPlants() {
    const chance = seededRandom(1902);
    const sites = describeSites();
    const views = sites.map((site) => ({ ...site, reach: 60, show: 6 }));
    const home = WeirPool.starAndGarter?.site;
    if (home) views.push(home);
    views.push(FIELD_VIEW);
    const plants = [];
    const rowStep = TREE_SPACING * 0.87;
    for (let row = 0, z = minZ + 15; z < minZ + (rows - 1) * step - 10; row++, z += rowStep)
      for (let x = minX + (row % 2) * (TREE_SPACING / 2); x < 1760; x += TREE_SPACING) {
        const [px, pz] = [x + (chance() - 0.5) * 9, z + (chance() - 0.5) * 9];
        const [cover, size, spread, hue] = [chance(), chance(), chance(), chance()];
        const breadth = lerp(21, 30, spread);
        const isOnBuilding =
          isOnSite(sites, px, pz, breadth * 0.4) || home?.covers(px, pz, breadth * 0.4);
        const isInGrove = Math.hypot(px - HOTEL[0], pz - HOTEL[1]) < GROVE_REACH;
        if (isOnBuilding || isInGrove || isOnGardenSlope(px, pz) || !coverAt(px, pz, cover))
          continue;
        const foot = heightAt(px, pz);
        const room = (ceilingAt(px, pz, views) - foot) / (1 - ROOTING);
        const height = Math.min(lerp(13, 21, size), room);
        if (height < 5 || isBehindTheRidge(px, pz)) continue;
        const y = foot - ROOTING * height - 0.3;
        plants.push(
          eelPieGreenery.grow([
            "distant",
            px,
            pz,
            height,
            Math.min(breadth, height * 1.8),
            y,
            CROWNS[Math.floor(hue * CROWNS.length)],
          ]),
        );
      }
    plants.push(...roadsideTrees(sites, views), ...hotelGrove(sites), ...gardenTrees(sites));
    for (const [x, z, height, breadth, ...tint] of [...SET_TREES, ...streetTrees()]) {
      const y = heightAt(x, z) - ROOTING * height;
      plants.push(eelPieGreenery.grow(["distant", x, z, height, breadth, y, tint]));
    }
    return seenTrees(plants);
  }

  return {
    heightAt,
    isRaised,
    builtIds: new Set([...buildings.map(({ id }) => id), STAR_AND_GARTER_ID]),
    build,
    listPlants,
    /** The mapped buildings that src/richmond-hill-terrace.js draws. */
    terraceHouses: buildings.filter(({ id }) => TERRACE_IDS.has(id)),
    createSheet,
    addPatch,
    addBox,
    addDormer,
    addRoof,
    wallsAround,
    footingOf,
  };
})();
