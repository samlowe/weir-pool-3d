/*
 * The Lensbury, behind the Middlesex end of the weir: its low brick club building among trees by the weir pool, and the red brick main
 * house with its mansard roof further back. Both stand on their outlines in OpenStreetMap. Their looks and the trees are after
 * photographs from the riverside walk and from the air, and what those do not show is inferred.
 */
WeirPool.lensbury = (() => {
  const { util, world } = WeirPool;
  const { toPoints, seededRandom, lerp } = util;

  /** Which way is right along the river front of both buildings, as seen from the river. */
  const RIGHT = [-0.863, -0.504];
  /** A corner of each building in the map data, which tells it from the rest, and which its own measurements are from. */
  const CLUB_CORNER = [38.9, 100.4];
  const HOUSE_CORNER = [122.8, 239.1];

  const COLOR = {
    clubBrick: 0x77614e,
    hallBrick: 0x9c7757,
    fascia: 0xd3d0c6,
    roofFelt: 0xc3c2bb,
    rail: 0xdfe2e0,
    houseBrick: 0x9d6049,
    stone: 0xddd6c6,
    mansard: 0x75606a,
    lead: 0x63656a,
    white: 0xf1f0ea,
    glass: 0x39464e,
  };

  /** Heights in metres of the club building's walls, and of the hall that rises from its roof. */
  const CLUB = { eaves: 3.5, hallTop: 5.4 };
  /** Where the hall rises, as [u0, u1, v0, v1] in the club building's measurements. */
  const HALL = [3, 21, 16, 36];

  const HOUSE = { storeys: 3, storeyHeight: 3.2, eaves: 9.9, crown: 13, inset: 2.4 };
  /** The ranges of the main house under mansard roofs, as [u0, u1, v0, v1] in its own measurements. */
  const RANGES = [
    [0, 17.1, 0, 43.9],
    [17.1, 53.2, 11.5, 27.9],
    [53.2, 64.7, 0.5, 43.2],
    [64.7, 82, 9.4, 25],
    [82, 92.7, 2.4, 31.5],
    [92.7, 105.4, 4.7, 30.7],
    [105.4, 115.6, 2.4, 32.8],
    [96, 131.6, 41, 70.5],
  ];
  /** Its flat-roofed parts of one storey: the glazed pavilion on the garden, and the link to the range behind. */
  const PAVILION = [20.4, 55.9, -9, 11.5];
  const LINK = [96, 100.7, 30.7, 41];

  /** Tell whether a building in the map data has a corner at a place. */
  const hasCorner = ({ points }, [cornerX, cornerZ]) =>
    toPoints(points).some(([x, z]) => Math.hypot(x - cornerX, z - cornerZ) < 0.1);

  /**
   * Tell whether a building in the map data is one of those built here.
   * @param {{points: number[]}} building The building.
   * @returns {boolean} Whether it is.
   */
  const isBuiltHere = (building) =>
    [CLUB_CORNER, HOUSE_CORNER].some((corner) => hasCorner(building, corner));

  /** Turn a building's outline into its frame's [u, v] measurements, clockwise with v downwards so that its walls face outwards. */
  function outlineFrom([cornerX, cornerZ]) {
    const { points } = MAP_DATA.buildings.find((building) =>
      hasCorner(building, [cornerX, cornerZ]),
    );
    const [rightX, rightZ] = RIGHT;
    const outline = toPoints(points).map(([x, z]) => {
      const [dx, dz] = [x - cornerX, z - cornerZ];
      return [dx * rightX + dz * rightZ, dx * rightZ - dz * rightX];
    });
    const area = outline.reduce((sum, [u, v], i) => {
      const [nextU, nextV] = outline[(i + 1) % outline.length];
      return sum + u * nextV - nextU * v;
    }, 0);
    return area > 0 ? outline : outline.reverse();
  }

  /** Lay a level roof over an outline of any shape. */
  function layRoof(kit, frame, outline, y, color) {
    const contour = outline.map(([u, v]) => new THREE.Vector2(u, v));
    for (const triangle of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [a, b, c] = triangle.map((corner) => outline[corner]);
      const turn = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      kit.addDeck(frame, turn > 0 ? [a, b, c] : [a, c, b], y, color);
    }
  }

  /** Put white-framed windows along a wall of the club building, with a glazed door in the longest. */
  function addClubWindows(kit, wall) {
    if (wall.length < 5) return;
    const count = Math.floor(wall.length / 4.2);
    const look = { frame: COLOR.white, glass: COLOR.glass };
    for (let i = 0; i < count; i++) {
      const middle = ((i + 0.5) * wall.length) / count;
      const isDoor = count > 4 && i === Math.floor(count / 2);
      if (isDoor) kit.addBarredWindow(wall, [middle - 0.9, 0.12, 1.8, 2.3], [2, 1], look);
      else kit.addBarredWindow(wall, [middle - 0.55, 0.85, 1.1, 1.65], [1, 2], look);
    }
  }

  /** Build the low club building: brick walls under a deep pale fascia, a flat roof with rails, and the hall that rises from it. */
  function addClub(kit) {
    const { surfaces, createFrame, createWall, wallsOf, addBar, addMass, addParapet } = kit;
    const frame = createFrame(CLUB_CORNER, RIGHT);
    const outline = outlineFrom(CLUB_CORNER);
    outline.forEach((corner, i) => {
      const wall = createWall(frame, corner, outline[(i + 1) % outline.length]);
      kit.addPatch(wall, [0, 0, wall.length, CLUB.eaves], surfaces.brick, COLOR.clubBrick);
      addBar(
        wall,
        [-0.4, wall.length + 0.4],
        [CLUB.eaves - 0.25, CLUB.eaves + 0.2],
        [-0.3, 0.45],
        COLOR.fascia,
      );
      addClubWindows(kit, wall);
    });
    layRoof(kit, frame, outline, CLUB.eaves + 0.1, COLOR.roofFelt);
    addMass(
      frame,
      HALL,
      [CLUB.eaves, CLUB.hallTop],
      surfaces.brick,
      COLOR.hallBrick,
      COLOR.roofFelt,
    );
    addParapet(
      frame,
      HALL,
      [CLUB.hallTop - 0.2, CLUB.hallTop + 0.15],
      COLOR.fascia,
      surfaces.plain,
    );
    for (const wall of Object.values(wallsOf(frame, HALL)))
      kit.addBarredWindow(
        wall,
        [1.2, CLUB.eaves + 0.55, wall.length - 2.4, 0.8],
        [Math.round(wall.length / 1.6), 1],
        { frame: COLOR.white, glass: COLOR.glass },
      );
    addRoofRails(kit, frame, outline);
  }

  /** Stand two tubular rails on posts round the edge of the club building's roof. */
  function addRoofRails(kit, frame, outline) {
    const [foot, height, setBack] = [CLUB.eaves + 0.1, 1.05, 0.5];
    outline.forEach((corner, i) => {
      const wall = kit.createWall(frame, corner, outline[(i + 1) % outline.length]);
      if (wall.length < 3) return;
      const depth = [-setBack - 0.05, -setBack];
      for (const y of [foot + height * 0.5, foot + height])
        kit.addBar(wall, [0, wall.length], [y - 0.025, y + 0.025], depth, COLOR.rail);
      const spans = Math.ceil(wall.length / 2.4);
      for (let post = 0; post <= spans; post++) {
        const along = lerp(setBack, wall.length - setBack, post / spans);
        kit.addBar(wall, [along - 0.025, along + 0.025], [foot, foot + height], depth, COLOR.rail);
      }
    });
  }

  /** Tell whether a [u, v] point is inside any range of the main house, where a window would be out of sight. */
  const isInHouse = (u, v) =>
    [...RANGES, LINK].some(([u0, u1, v0, v1]) => u > u0 && u < u1 && v > v0 && v < v1);

  /** List the four walls of a rectangle, each with a test of whether a place along it is out in the open. */
  function openWallsOf(kit, frame, rect) {
    const [u0, u1, v0, v1] = rect;
    const { front, right, back, left } = kit.wallsOf(frame, rect);
    const beyond = 0.5;
    return [
      { wall: front, isOpenAt: (along) => !isInHouse(u0 + along, v0 - beyond) },
      { wall: right, isOpenAt: (along) => !isInHouse(u1 + beyond, v0 + along) },
      { wall: back, isOpenAt: (along) => !isInHouse(u1 - along, v1 + beyond) },
      { wall: left, isOpenAt: (along) => !isInHouse(u0 - beyond, v1 - along) },
    ];
  }

  /** Stand a white dormer with a sash window on a mansard slope, by its middle along the wall below. */
  function addDormer(kit, wall, middle) {
    const [foot, head] = [HOUSE.eaves + 0.6, HOUSE.eaves + 2.3];
    const { inset } = HOUSE;
    kit.addBar(wall, [middle - 0.7, middle + 0.7], [foot, head], [-inset, -0.35], COLOR.white);
    const roof = [middle - 0.82, middle + 0.82];
    kit.addBar(wall, roof, [head, head + 0.12], [-inset, -0.22], COLOR.lead);
    kit.addOpening(wall, "sash", [middle - 0.5, foot + 0.2, 1, 1.35], -0.29);
  }

  /** Build one range of the main house: three storeys of sash windows between stone bands, and a mansard roof with dormers. */
  function addRange(kit, frame, rect) {
    const { surfaces, addMass, addBar, addOpening, addSlopedRoof } = kit;
    const { storeys, storeyHeight, eaves, crown, inset } = HOUSE;
    addMass(frame, rect, [0, eaves], surfaces.brick, COLOR.houseBrick);
    for (const { wall, isOpenAt } of openWallsOf(kit, frame, rect)) {
      addBar(wall, [0, wall.length], [storeyHeight, storeyHeight + 0.22], [0, 0.07], COLOR.stone);
      addBar(wall, [-0.3, wall.length + 0.3], [eaves - 0.35, eaves], [0, 0.35], COLOR.stone);
      const bays = Math.max(2, Math.round(wall.length / 2.9));
      for (let bay = 0; bay < bays; bay++) {
        const middle = ((bay + 0.5) * wall.length) / bays;
        if (!isOpenAt(middle)) continue;
        for (let storey = 0; storey < storeys; storey++) {
          const foot = 0.85 + storey * storeyHeight;
          addOpening(wall, "sash", [middle - 0.6, foot, 1.2, 1.85], 0.05);
          addBar(wall, [middle - 0.72, middle + 0.72], [foot - 0.14, foot], [0, 0.14], COLOR.stone);
        }
        const isOverRoof = middle > inset + 0.8 && middle < wall.length - inset - 0.8;
        if (isOverRoof && bay % 2 === 0) addDormer(kit, wall, middle);
      }
    }
    addSlopedRoof(frame, rect, { eaves, crown, inset, color: COLOR.mansard });
  }

  /** Build the main house, with its glazed pavilion on the garden side. */
  function addHouse(kit) {
    const { surfaces, createFrame, wallsOf, addMass, addParapet, addBarredWindow } = kit;
    const frame = createFrame(HOUSE_CORNER, RIGHT);
    for (const range of RANGES) addRange(kit, frame, range);
    for (const rect of [PAVILION, LINK]) {
      addMass(frame, rect, [0, 3.7], surfaces.brick, COLOR.houseBrick, COLOR.roofFelt);
      addParapet(frame, rect, [3.45, 4], COLOR.stone, surfaces.plain);
    }
    const { front, left, right } = wallsOf(frame, PAVILION);
    for (const wall of [front, left, right])
      addBarredWindow(
        wall,
        [0.8, 0.25, wall.length - 1.6, 2.8],
        [Math.round(wall.length / 1.5), 1],
        { frame: COLOR.lead, glass: COLOR.glass },
      );
  }

  /** Leaves unlike those that chance gives, as hue, saturation and lightness. */
  const TINT = {
    copper: [0.96, 0.24, 0.17],
    lime: [0.18, 0.46, 0.4],
    silver: [0.25, 0.14, 0.48],
  };
  /** Trees that photographs pick out: species, x, z, height and any tint. Most stand between the walk and the club building. */
  const NOTABLE_TREES = [
    ["poplar", 84, 102, 26],
    ["poplar", 90, 107, 28],
    ["poplar", 79, 107, 24],
    ["poplar", 73, 101, 22],
    ["pine", 98, 112, 19],
    ["cedar", 66, 112, 17],
    ["willow", 54, 94, 11],
    ["willow", 44, 88.5, 10],
    ["ash", 34, 84.5, 13, TINT.silver],
    ["oak", 26, 81, 14],
    ["ash", 17, 79.5, 15],
    ["oak", 5, 83, 15],
    ["willow", -6, 82, 11],
    ["ash", -16, 90, 16, TINT.lime],
    ["oak", -27, 101, 17],
    ["oak", -36, 118, 16],
    ["oak", 47, 109, 18],
    ["oak", 58, 126, 17, TINT.copper],
    ["cedar", 84, 146, 18],
    ["oak", 96, 137, 16, TINT.copper],
  ];
  /** The woodland between the club building and the main house, and metres between its trees. */
  const WOODLAND = [
    [41, 112],
    [64, 100],
    [104, 112],
    [122, 122],
    [126, 150],
    [112, 186],
    [84, 192],
    [36, 172],
    [28, 150],
  ];
  const WOODLAND_SPACING = 7.5;
  const WOODLAND_TREES = [
    { species: "oak", height: [13, 19] },
    { species: "oak", height: [12, 17], tint: TINT.lime },
    { species: "ash", height: [14, 20] },
    { species: "ash", height: [13, 18] },
    { species: "pine", height: [14, 19] },
  ];

  /** Scatter trees over the woodland, keeping them apart from one another and from any already listed. */
  function scatterWoodland(random, standing) {
    const { ground } = world.LEVELS;
    const [xs, zs] = [0, 1].map((axis) => WOODLAND.map((corner) => corner[axis]));
    const [ends, sides] = [xs, zs].map((values) => [Math.min(...values), Math.max(...values)]);
    const trees = [];
    for (let attempt = 0; attempt < 600; attempt++) {
      const [x, z] = [lerp(...ends, random()), lerp(...sides, random())];
      const { height, ...kind } = WOODLAND_TREES[Math.floor(random() * WOODLAND_TREES.length)];
      const isCrowded = [...standing, ...trees].some(
        (tree) => Math.hypot(tree.x - x, tree.z - z) < WOODLAND_SPACING,
      );
      if (isCrowded || !util.pointInPolygon(x, z, WOODLAND)) continue;
      trees.push({ ...kind, x, z, y: ground, height: lerp(...height, random()) });
    }
    return trees;
  }

  /** Set shrubs along the foot of the club building's river front, under the trees. */
  function plantShrubbery(random) {
    const { ground } = world.LEVELS;
    const line = [
      [58, 91.5],
      [30, 82.5],
      [12, 78],
      [-4, 78.5],
      [-24, 90],
      [-42, 116],
    ];
    return util.walkPolyline(line, 2.6, 1).flatMap(({ x, z }) =>
      random() < 0.72
        ? [
            {
              species: "shrub",
              x: x + (random() - 0.5) * 3,
              z: z + (random() - 0.5) * 3,
              y: ground,
              height: 1.3 + random() * 1.9,
            },
          ]
        : [],
    );
  }

  /**
   * List the trees and shrubs of the grounds, for the landscape to draw with its own species.
   * @param {object[]} standing Plants that are already there, which trees are kept apart from.
   * @param {(x: number, z: number) => boolean} isBlocked Whether planting must keep off a point.
   * @returns {object[]} The plants.
   */
  function listPlants(standing, isBlocked) {
    const random = seededRandom(1920);
    const { ground } = world.LEVELS;
    const trunks = standing.filter(({ species }) => !["shrub", "reeds"].includes(species));
    const notable = NOTABLE_TREES.map(([species, x, z, height, tint]) => ({
      species,
      x,
      z,
      y: ground,
      height,
      ...(tint && { tint }),
      staysGreen: true,
    })).filter(({ x, z }) => trunks.every((tree) => Math.hypot(tree.x - x, tree.z - z) > 3.5));
    return [
      ...notable,
      ...scatterWoodland(random, [...trunks, ...notable]),
      ...plantShrubbery(random),
    ].filter(({ x, z }) => !isBlocked(x, z));
  }

  /**
   * Build the Lensbury's buildings.
   * @returns {THREE.Group} All of them.
   */
  function create() {
    const kit = WeirPool.createBuildingKit({ name: "lensbury", seed: 1938 });
    addClub(kit);
    addHouse(kit);
    kit.addMeshes();
    return kit.group;
  }

  return { create, isBuiltHere, listPlants };
})();
