/*
 * The reach past Ham House: Orleans House and Marble Hill on the Twickenham side, and Ham House at the end of its drive across from them,
 * with the car park's slipway upstream of it and Hammerton's Ferry between. src/reach-scenery.js builds it from OpenStreetMap.
 *
 * So far most of this is only a STAND-IN, so that the reach can be used and what can be seen from the river can be judged. The three houses
 * are plain blocks on their mapped outlines, the slipway and the ferry's floating boathouse are plain slabs, the row of small boats is of
 * ordinary cruisers, and which banks are walled is a guess. The ferry's jetty on the Ham side is after a photograph.
 */
WeirPool.reachDesigns["ham-house"] = (() => {
  const { util, pontoons, world, hamHouseMoorings } = WeirPool;
  const { toPoints, mergeParts, boxAt, rodBetween, frameBetween, seededRandom, lerp } = util;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  const DATA = WeirPool.REACH_DATA?.["ham-house"];
  if (!DATA) return undefined;

  const water = toPoints(DATA.water);
  const downstreamCut = DATA.cuts.find(({ direction }) => direction === "downstream");
  /** Where Orleans Gardens' river wall is taken to end. */
  const WALL_END_X = 292;

  /**
   * The houses that are plain blocks so far, by their ids in OpenStreetMap: metres to the eaves and to the top of the roof, how much of the
   * outline the roof's flat top covers, and colours. Marble Hill's heights are scaled from its width in a photograph, and the others are
   * judged from their storeys.
   */
  const BLOCKS = {
    28410119: { eaves: 13, top: 16.5, crown: 0.6, wall: 0x8a4b3a, roof: 0x5b6066, chimneys: 3 },
    24011012: { eaves: 12.6, top: 17.3, crown: 0.25, wall: 0xf3f1ea, roof: 0x474c54, chimneys: 2 },
    631392416: { eaves: 11, top: 13.5, crown: 0.2, wall: 0x9c5a42, roof: 0x5b6066, chimneys: 0 },
  };

  /** Grounds, as [x, z] outlines, that are kept open. The car park is mapped, and the drive and Marble Hill's lawn lie between mapped woods. */
  const CAR_PARK = [
    [81, -1722],
    [152, -1727],
    [165, -1688],
    [128, -1680],
    [116, -1675],
    [83, -1689],
  ];
  const DRIVE = [
    [313, -1787],
    [323, -1768],
    [330, -1750],
    [364, -1675],
    [376, -1648],
    [394, -1656],
    [381, -1674],
    [357, -1726],
    [348, -1771],
    [340, -1794],
  ];
  const FORECOURT = [
    [379, -1637],
    [408, -1650],
    [427, -1597],
    [391, -1583],
  ];
  const MARBLE_HILL_LAWN = [
    [457, -2151],
    [477, -2160],
    [502, -2127],
    [514, -2106],
    [582, -2090],
    [610, -2041],
    [628, -2020],
    [580, -2018],
    [557, -2003],
    [558, -1985],
    [598, -1992],
    [572, -1973],
    [530, -1955],
    [514, -1982],
    [492, -1984],
    [466, -2030],
    [456, -2076],
  ];
  const SLIPWAY = { x: 115.5, z: -1742.2, width: 6 };
  const SLIPWAY_APPROACH = [
    [110, -1746],
    [122, -1746],
    [122, -1733],
    [110, -1733],
  ];

  /** The ferry's jetty on the Ham side, from the grass by the towpath to its end over the water's edge, as [x, z] pairs. */
  const HAM_JETTY = [
    [462.9, -1819.4],
    [460.2, -1825.2],
  ];
  const HAM_LANDING = [
    [456, -1828],
    [465, -1831],
    [468, -1820],
    [460, -1817],
  ];
  /** The pier that the ferry lies at on the Twickenham side: these many of its points are the jetty out to the pontoon. */
  const TWICKENHAM_JETTY_POINTS = 5;
  const [WEATHERED, POST] = [0x8d857a, 0x5d574d];

  /** Extrude an outline between two heights, its top drawn in towards its middle to a share of its size. */
  function solidPart(outline, from, to, share, color) {
    const [middleX, middleZ] = [0, 1].map(
      (axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length,
    );
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, from, 0);
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++)
      if (position.getY(i) > (from + to) / 2)
        position.setXYZ(
          i,
          middleX + (position.getX(i) - middleX) * share,
          to,
          middleZ + (position.getZ(i) - middleZ) * share,
        );
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Build a house as a plain block with a roof and chimneys. */
  function blockParts({ id, points }) {
    const { eaves, top, crown, wall, roof, chimneys } = BLOCKS[id];
    const outline = toPoints(points);
    const { minX, maxX, minZ, maxZ } = WeirPool.tiles.around(outline);
    return [
      solidPart(outline, GROUND, GROUND + eaves, 1, wall),
      solidPart(outline, GROUND + eaves, GROUND + top, crown, roof),
      ...Array.from({ length: chimneys }, (_, i) => i - (chimneys - 1) / 2).map((aside) => ({
        geometry: boxAt(
          1.6,
          4,
          1.6,
          (minX + maxX) / 2 + aside * 6,
          GROUND + top - 0.5,
          (minZ + maxZ) / 2 + aside * 2.7,
        ),
        color: wall,
      })),
    ];
  }

  /** Build all the plain blocks in one mesh. */
  function buildBlocks() {
    const blocks = DATA.buildings.filter(({ id }) => BLOCKS[id]);
    const mesh = new THREE.Mesh(
      mergeParts(blocks.flatMap(blockParts)),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    );
    mesh.name = "ham-house-stand-ins";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /** Build the slipway as a ramp on top of the bank, which goes on down under the water. */
  function slipwayPart() {
    const { x, z, width } = SLIPWAY;
    const profile = [
      [6, TIDAL - 1.6],
      [6, TIDAL - 0.9],
      [-2.7, GROUND + 0.16],
      [-5, GROUND + 0.09],
      [-5, GROUND - 0.4],
      [-2, GROUND - 1.5],
    ].map(([out, y]) => new THREE.Vector2(out, y));
    const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(profile), {
      depth: width,
      bevelEnabled: false,
    })
      .rotateY(Math.PI / 2)
      .translate(x - width / 2, 0, z);
    return { geometry, color: 0xa9a294 };
  }

  /**
   * Build a low jetty of weathered planks laid lengthways on posts.
   * @param {number[]} from One end, as [x, z].
   * @param {number[]} to The other.
   * @param {{heights: number[], width: number}} size Height of the deck at each end, and its width in metres.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function jettyParts(from, to, { heights, width }) {
    const chance = seededRandom(Math.round(from[0]));
    const { length, at } = frameBetween(from, to);
    const planks = Math.round(width / 0.24);
    const pitch = Math.atan2(heights[1] - heights[0], length);
    const [middleX, , middleZ] = at(0, 0, length / 2);
    const angle = Math.atan2(to[0] - from[0], to[1] - from[1]);
    const parts = Array.from({ length: planks }, (_, i) => ({
      geometry: new THREE.BoxGeometry(0.225, 0.06, length + chance() * 0.25)
        .translate((i - (planks - 1) / 2) * 0.24, 0, 0)
        .rotateX(-pitch)
        .rotateY(angle)
        .translate(middleX, (heights[0] + heights[1]) / 2 - 0.03, middleZ),
      color: new THREE.Color(WEATHERED).offsetHSL(0, 0, chance() * 0.08 - 0.04).getHex(),
    }));
    const bays = Math.max(2, Math.round(length / 2));
    for (let bay = 0; bay <= bays; bay++) {
      const along = lerp(0.15, length - 0.15, bay / bays);
      const deck = lerp(...heights, along / length) - 0.06;
      parts.push({
        geometry: rodBetween(
          at(-width / 2, deck - 0.08, along),
          at(width / 2, deck - 0.08, along),
          0.07,
          4,
        ),
        color: POST,
      });
      for (const side of [-1, 1])
        parts.push({
          geometry: rodBetween(
            at(side * (width / 2 - 0.12), deck, along),
            at(side * (width / 2 - 0.12), TIDAL - 1.2, along),
            0.08,
            6,
          ),
          color: POST,
        });
    }
    return parts;
  }

  /** Build the ferry's jetties: the Ham one, and the way out over the shallows to the Twickenham landing on its pontoon. */
  function listJetties(ferryPier) {
    const points = ferryPier.slice(0, TWICKENHAM_JETTY_POINTS);
    const heightAt = (i) => lerp(GROUND + 0.15, pontoons.DECK_HEIGHT, i / (points.length - 1));
    return [
      ...jettyParts(...HAM_JETTY, { heights: [GROUND + 0.3, GROUND + 0.12], width: 1.5 }),
      ...points
        .slice(1)
        .flatMap((to, i) =>
          jettyParts(points[i], to, { heights: [heightAt(i), heightAt(i + 1)], width: 1.5 }),
        ),
    ];
  }

  /** Build the pontoons, jetties and slipway, and the slab that stands in for the floating boathouse. */
  function listParts() {
    const piers = DATA.piers.map(toPoints);
    const isArea = (pier) => pier[0].join() === pier[pier.length - 1].join();
    const ferryPier = piers.find((pier) => pier.length > 9);
    const lines = piers
      .filter((pier) => !isArea(pier))
      .map((pier) => (pier === ferryPier ? pier.slice(TWICKENHAM_JETTY_POINTS - 1) : pier));
    const { x, z, angle, length, halfBeam } = hamHouseMoorings.BOATHOUSE;
    return [
      ...pontoons.mappedPierParts(lines, { water, islands: [] }),
      ...piers
        .filter(isArea)
        .map((pier) => solidPart(pier.slice(0, -1), TIDAL - 0.2, TIDAL + 0.55, 1, 0xa8a297)),
      ...listJetties(ferryPier),
      { geometry: boxAt(halfBeam * 2, 3, length, x, TIDAL + 1.4, z, angle), color: 0x5a6b62 },
      slipwayPart(),
    ];
  }

  return {
    seed: 1610,
    pieceAt: (x) => [260, 440].filter((end) => x > end).length,
    isWalledAt: (i, x) => i < downstreamCut.edge && x < WALL_END_X,
    isIslandWalledAt: () => false,
    isWallBuiltAt: () => false,
    isIslandWallBuiltAt: () => false,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt: () => false,
    isBuiltUp: () => true,
    groundCuts: [],
    keepClear: [CAR_PARK, DRIVE, FORECOURT, MARBLE_HILL_LAWN, SLIPWAY_APPROACH, HAM_LANDING],
    extraGround: [
      { minX: 361, maxX: 519, minZ: -1659, maxZ: -1501 },
      { minX: 361, maxX: 519, minZ: -2299, maxZ: -2141 },
    ],
    describeCover: ({ area }) => [
      area(MARBLE_HILL_LAWN, "#7d9a4a"),
      area(CAR_PARK, "#a39a86"),
      area(FORECOURT, "#b7a988"),
      area(SLIPWAY_APPROACH, "#a9a294"),
    ],
    describeBuildings: (buildings) =>
      buildings.map((building) => ({ ...building, landmark: Boolean(BLOCKS[building.id]) })),
    /** The tree beside the Ham landing in the photograph, just upstream of the jetty. */
    listPlants: () => [
      { species: "ash", x: 453.5, z: -1821.4, y: GROUND - 0.4, height: 10, breadth: 8 },
    ],
    listOvergrowth: () => [],
    moorBoats: () => WeirPool.cruisers.moor(hamHouseMoorings.boats),
    buildLandmarks: () => [buildBlocks()],
    listParts,
  };
})();
