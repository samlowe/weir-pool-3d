/*
 * The reach from Strawberry Vale to the head of Eel Pie Island: Swan Island and its boatyard, Radnor Gardens, the grounds along
 * Cross Deep, and Ham Lands opposite with the entrance to the Thames Young Mariners' lake. src/reach-scenery.js builds it from
 * OpenStreetMap; this file has what else is known about it, and what has been made up to fill the gaps.
 */
WeirPool.reachDesigns.radnor = (() => {
  const { world, util, pontoons, marinersEntrance } = WeirPool;
  const { LEVELS } = world;
  const { boxAt, rodBetween, gangwayParts, toPoints, lerp, distanceToPolyline } = util;
  const { ground: GROUND } = LEVELS;
  const DATA = WeirPool.REACH_DATA?.radnor;
  if (!DATA) return undefined;

  const COLOR = {
    concrete: 0x9c978b,
    steel: 0x7d8586,
    bridgeRail: 0x3f5a4b,
    timber: 0x6b4f35,
    stone: 0xe4e0d4,
    plaque: 0x55524a,
    bronze: 0x4c4a38,
  };

  /** Shapes from OpenStreetMap that are painted on the ground, as [x, z] outlines. */
  const RADNOR_GARDENS = [
    [-847, -1053],
    [-857, -1047],
    [-871, -1042],
    [-880, -1043],
    [-880, -1080],
    [-876, -1141],
    [-875, -1151],
    [-873, -1182],
    [-867, -1237],
    [-858, -1267],
    [-839, -1298],
    [-790, -1289],
    [-809, -1256],
    [-792, -1186],
    [-777, -1093],
    [-778, -1081],
    [-794, -1061],
    [-804, -1055],
  ];
  const BOWLING_GREEN = [
    [-839.7, -1104.4],
    [-802.1, -1107.3],
    [-799.2, -1070.2],
    [-836.8, -1067.3],
  ];
  const PLAYGROUND = [
    [-870.5, -1101.3],
    [-864.9, -1105.5],
    [-844.3, -1107.2],
    [-841.6, -1065.4],
    [-870.7, -1074.4],
    [-873.3, -1096.8],
  ];
  const SCHOOL_COURTS = [
    [-941.3, -1400.8],
    [-972, -1410],
    [-980.6, -1381.2],
    [-950.1, -1372],
  ];
  const SHIPYARD = [
    [-795, -1004.7],
    [-832, -997.3],
    [-847.3, -1039.2],
    [-840, -1054.2],
    [-804, -1055.5],
    [-805, -1040],
    [-805.4, -1021],
    [-822.5, -1020.2],
    [-822.2, -1012],
    [-803.3, -1013.6],
  ];
  const CAR_SHOWROOM = [
    [-832, -997.3],
    [-859, -991.1],
    [-865.6, -1001.6],
    [-875.9, -1029.5],
    [-847.3, -1039.2],
    [-840.6, -1019.6],
  ];
  const [SWAN_ISLAND] = DATA.islands.map(({ points }) => toPoints(points));

  /** The war memorial in Radnor Gardens, and the benches along the riverside there with the way they face, all as [x, z]. */
  const MEMORIAL = [-816.4, -1135.6];
  const BENCHES = [
    [-786.1, -1094.3],
    [-787.3, -1106.9],
    [-790.3, -1121.7],
    [-796.1, -1157.2],
    [-798.2, -1169.6],
    [-800, -1177.7],
    [-800.8, -1185.8],
    [-802.6, -1196.1],
    [-804.5, -1212.2],
    [-808.7, -1239.9],
  ];

  /** The upstream end of the island, where the yard lies open to the river. */
  const HEAD_OF_SWAN_ISLAND = [
    [-750.2, -977.7],
    [-740.5, -988.4],
    [-749.7, -1008.3],
    [-768, -999],
  ];

  /** The white houses past the school, by the tint of their roof tiles. */
  const [RED_ROOFED, GREEN_ROOFED] = [
    { isRendered: true, roofTint: [1.75, 0.95, 0.7] },
    { isRendered: true, roofTint: [0.75, 1.15, 1.1] },
  ];

  /** What OpenStreetMap leaves out about some buildings, by their ids there. Heights are judged by eye from what each is. */
  const BUILDING_FACTS = {
    43631377: { levels: 1, hasBalconies: false },
    766037869: { isOld: true },
    191464124: { levels: 2, hasBalconies: false },
    191464125: { levels: 2, hasBalconies: false },
    191464126: { levels: 2, hasBalconies: false },
    555454169: { levels: 1 },
    813719212: { levels: 2, isOld: true, ...RED_ROOFED },
  };

  /**
   * The long pontoon off Swan Island, which is mapped as an outline, as the middles of its three parts: the run of moorings, the
   * platform at its downstream end, and the narrow tail off that.
   */
  const SWAN_PONTOON = [
    {
      line: [
        [-718.7, -976.3],
        [-764.9, -1074.4],
      ],
      halfWidth: 0.8,
    },
    {
      line: [
        [-762.2, -1076.4],
        [-763, -1086.6],
      ],
      halfWidth: 3.9,
    },
    {
      line: [
        [-760.2, -1087.4],
        [-763.65, -1095.6],
      ],
      halfWidth: 0.7,
    },
  ];
  const PIER_HALF_WIDTH = 0.9;
  /** Least length in metres of a gangway from a pier to the bank. */
  const GANGWAY_LENGTH = 3.5;

  const water = toPoints(DATA.water);
  const waterEdge = [...water, water[0]];
  const [, downstreamCut] = DATA.cuts;
  const centreLine = toPoints(DATA.centreLine);
  const [swanBridge] = DATA.bridges.map(({ points }) => toPoints(points));

  /** Tell whether a point is on the Middlesex side of the river, from the middle of its channel as far down as it. */
  function isInMiddlesex(x, z) {
    const i = centreLine.findIndex(([, middleZ]) => middleZ < z);
    if (i === 0) return x < centreLine[0][0];
    if (i < 0) return x < centreLine[centreLine.length - 1][0];
    const [[ax, az], [bx, bz]] = [centreLine[i - 1], centreLine[i]];
    return x < lerp(ax, bx, (z - az) / (bz - az));
  }

  /**
   * Tell whether the river's edge is walled: all the Middlesex side, but for the little beach by Radnor Gardens, and on the Ham side
   * the entrance to the lake.
   */
  const isWalledAt = (i, x, z) =>
    (i < downstreamCut.edge && !(z < -1056 && z > -1150 && x > -806)) ||
    marinersEntrance.isWall(x, z);

  /** Tell whether Swan Island's edge is walled: all but the point at its upstream end. */
  const isIslandWalledAt = (x, z) => z < -988;

  /** Tell whether the river's edge past the reach is walled: the Twickenham side. */
  const isStubWalledAt = (i) => i < DATA.stub.cuts[1].edge;

  /** Number the pieces that what is built is drawn in: about the lake's entrance, about Swan Island, and from Radnor Gardens on. */
  const pieceAt = (x, z) => [-960, -1100].filter((end) => z < end).length;

  /** Tell whether a point is among the gardens and houses near the river on the Middlesex side. */
  const isBuiltUp = (x, z) => x > -930 && isInMiddlesex(x, z);

  /** List the lawns, courts and yards to paint. */
  const describeCover = ({ area }) => [
    area(RADNOR_GARDENS, "#75903f"),
    area(BOWLING_GREEN, "#84a552"),
    area(PLAYGROUND, "#8b7a5c"),
    area(SCHOOL_COURTS, "#5c7568"),
    area(CAR_SHOWROOM, "#85827b"),
    area(SHIPYARD, "#969187"),
    area(SWAN_ISLAND, "#969187"),
  ];

  /**
   * Houses made up to fill the gap between Strawberry Vale and its river gardens, where there are some but none is mapped, and past the
   * school, where photographs show white ones: the
   * middle of each and the direction its front runs, as [x, z], with its width and depth.
   */
  const MADE_UP_HOUSES = [
    { middle: [-767, -916], along: [-0.5, -0.87], size: [11, 9] },
    { middle: [-778, -936], along: [-0.55, -0.84], size: [10, 9.5] },
    { middle: [-790, -955], along: [-0.6, -0.8], size: [12, 9] },
    { middle: [-804, -971], along: [-0.62, -0.78], size: [10.5, 9] },
    { middle: [-765.2, -1378.4], along: [0.6, -0.8], size: [11, 9], ...RED_ROOFED },
    { middle: [-757.6, -1390.2], along: [0.6, -0.8], size: [10, 9], ...GREEN_ROOFED },
  ];

  /** Outline a house as the map does its buildings, as a flat list of numbers. */
  const outlineHouse = ({ middle: [x, z], along: [dx, dz], size: [width, depth] }) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([u, v]) => [
      x + (dx * u * width) / 2 - (dz * v * depth) / 2,
      z + (dz * u * width) / 2 + (dx * v * depth) / 2,
    ]);

  /** Add to the mapped buildings what else is known about them and the houses that are made up, and mark those built one by one. */
  const describeBuildings = (buildings) => [
    ...buildings.map((building) => ({
      ...building,
      ...BUILDING_FACTS[building.id],
      landmark: WeirPool.radnorLandmarks.IDS.includes(Number(building.id)),
    })),
    ...MADE_UP_HOUSES.map((house) => ({ ...house, points: outlineHouse(house), levels: 2 })),
  ];

  /** The dark river wall before the school, from its upstream end, as in the reach's map data. */
  const SCHOOL_WALL = [
    [-786.5, -1294.7],
    [-783.5, -1301.4],
    [-781.4, -1301.2],
    [-755.8, -1349.6],
    [-745.5, -1367.6],
  ];
  const isSchoolWall = (x, z) => distanceToPolyline(x, z, SCHOOL_WALL) < 0.05;

  /** Build the school's river wall. */
  const buildSchoolWall = () =>
    marinersEntrance.buildWalls(
      SCHOOL_WALL.slice(1).map((point, i) => [SCHOOL_WALL[i], point, GROUND]),
      0x8f8a7b,
    );

  /**
   * Set plants along a line at random.
   * @param {number[][]} line Its points, as [x, z].
   * @param {() => number} random Random numbers from 0 to 1.
   * @param {object} row What to plant: the species, metres from one to the next (every), and the least and most metres to the right of
   *   the line (aside), height above the river that they stand at (foot), and size (height).
   * @returns {object[]} The plants.
   */
  function plantRow(line, random, { species, every, aside, foot, height }) {
    return line.slice(1).flatMap(([bx, bz], i) => {
      const [ax, az] = line[i];
      const length = Math.hypot(bx - ax, bz - az);
      const [rightX, rightZ] = [(az - bz) / length, (bx - ax) / length];
      return Array.from({ length: Math.round(length / every) }, () => {
        const [along, out] = [random(), lerp(...aside, random())];
        return {
          species,
          x: lerp(ax, bx, along) + rightX * out,
          z: lerp(az, bz, along) + rightZ * out,
          y: lerp(...foot, random()),
          height: lerp(...height, random()),
        };
      });
    });
  }

  /** List the bushes, grasses and reeds that hang thickly down the school's river wall, whose river side is on its right. */
  const schoolWallPlants = (random) =>
    [
      { species: "shrub", every: 0.7, aside: [-0.9, 0], foot: [2, 2.5], height: [1, 1.9] },
      { species: "shrub", every: 0.32, aside: [0.1, 0.35], foot: [1.1, 1.8], height: [1, 1.5] },
      { species: "shrub", every: 0.6, aside: [0.1, 0.25], foot: [0.65, 1.1], height: [0.7, 1.1] },
      { species: "reeds", every: 3.2, aside: [-0.7, 0], foot: [2.4, 2.6], height: [1.1, 1.7] },
      { species: "reeds", every: 2.6, aside: [0.3, 0.55], foot: [1, 1.7], height: [0.8, 1.3] },
    ].flatMap((row) => plantRow(SCHOOL_WALL, random, row));

  /** Banks that bushes hang over in photographs: the gardens across from the back of Swan Island and up from there, and the school's. */
  const OVERGROWN_BANKS = [
    [
      [-803, -1013.6],
      [-795.6, -1004.7],
      [-791.4, -1001.4],
      [-775.9, -986.3],
      [-771, -982.6],
      [-768.4, -978.4],
      [-765, -974],
      [-757.5, -965.5],
      [-748.3, -958.9],
      [-738.3, -946.6],
      [-731.2, -937.9],
      [-723.2, -924.2],
      [-713.5, -899.3],
    ],
    SCHOOL_WALL,
  ];

  /** Hang bushes over the water along the overgrown banks. */
  function overhangingBushes(random) {
    return OVERGROWN_BANKS.flatMap((edge, bank) =>
      edge.slice(1).flatMap(([bx, bz], i) => {
        const [ax, az] = edge[i];
        const length = Math.hypot(bx - ax, bz - az);
        const side = bank ? -1 : 1;
        const [inX, inZ] = [((az - bz) / length) * side, ((bx - ax) / length) * side];
        return Array.from({ length: Math.round(length / (bank ? 0.45 : 0.75)) }, () => {
          const [share, inland] = [random(), random() * (bank ? 1.1 : 2.6) - (bank ? 0.5 : 0.3)];
          return {
            species: "shrub",
            x: lerp(ax, bx, share) + inX * inland,
            z: lerp(az, bz, share) + inZ * inland,
            y: GROUND - 0.9,
            height: (bank ? 1.1 : 1.5) + random() * (bank ? 0.8 : 1.4),
          };
        });
      }),
    );
  }

  /**
   * List the trees of Radnor Gardens, about where an aerial photograph has them, with big willows along the river, and the hedge about
   * the bowling green.
   */
  function listPlants() {
    const random = util.seededRandom(1734);
    const trees = [
      ["willow", -811, -1262, 12],
      ["willow", -814, -1222, 12],
      ["willow", -809, -1181, 11],
      ["willow", -799, -1146, 15],
      ["willow", -806, -1121, 14],
      ["willow", -793, -1106, 16],
      ["willow", -790, -1085, 15],
      ["willow", -799, -1070, 13],
      ["ash", -808, -1061, 10],
      ["willow", -790, -990, 12],
      ["willow", -777, -974, 13],
      ["ash", -801, -999, 9],
      ["willow", -760, -953, 14],
      ["willow", -748, -938, 13],
      ["ash", -738, -926, 12],
      ["willow", -729, -912, 13],
      ["ash", -770.6, -1001.6, 8],
      ["ash", -826, -1268, 13],
      ["oak", -850, -1228, 11],
      ["oak", -851, -1203, 12],
      ["oak", -838, -1121, 10],
      ["oak", -858, -1114, 11],
      ["ash", -868, -1084, 13],
      ["oak", -871, -1154, 8],
      ["oak", -870, -1118, 8],
    ].map(([species, x, z, height]) => ({ species, x, z, y: GROUND, height }));
    const hedge = [...BOWLING_GREEN.slice(1), BOWLING_GREEN[0]].flatMap(([bx, bz], i) => {
      const [ax, az] = BOWLING_GREEN[i];
      const count = Math.round(Math.hypot(bx - ax, bz - az) / 1.4);
      return Array.from({ length: count }, (_, k) => ({
        species: "shrub",
        x: lerp(ax, bx, k / count) + random() * 0.3,
        z: lerp(az, bz, k / count) + random() * 0.3,
        y: GROUND - 0.2,
        height: 1.3 + random() * 0.4,
      }));
    });
    return [...trees, ...hedge, ...overhangingBushes(random), ...marinersEntrance.listPlants()];
  }

  /** List the growth that spills over the school's river wall and the south wall of the Young Mariners' entrance. */
  const listOvergrowth = () => [
    ...schoolWallPlants(util.seededRandom(1735)),
    ...marinersEntrance.listOvergrowth(),
  ];

  /** Turn a line round if need be so that it ends at the bank, and find where the gangway along it to there starts. */
  function describePier(points) {
    const isAshore = ([x, z]) =>
      !util.pointInPolygon(x, z, water) || distanceToPolyline(x, z, waterEdge) < 1.5;
    const last = points[points.length - 1];
    const isOnIsland = ([x, z]) => distanceToPolyline(x, z, SWAN_ISLAND) < 1.5;
    const isLanding = (end) => (isAshore(end) && !isInLake(end)) || isOnIsland(end);
    const line = isLanding(points[0]) && !isLanding(last) ? points.slice().reverse() : points;
    if (!isLanding(line[line.length - 1])) return { floating: line };
    const [endX, endZ] = line[line.length - 1];
    const lastFar = line.findLastIndex(
      ([x, z]) => Math.hypot(x - endX, z - endZ) >= GANGWAY_LENGTH,
    );
    return { floating: line.slice(0, lastFar + 1), gangway: [line[lastFar], [endX, endZ]] };
  }

  /** Tell whether a point is well out on the Young Mariners' lake. */
  const isInLake = ([x, z]) => util.pointInPolygon(x, z, toPoints(DATA.lakes[0].points));

  /** Stand a pile against each end of a pontoon. */
  function pilesFor(line, halfWidth) {
    return [
      [line[0], line[1]],
      [line[line.length - 1], line[line.length - 2]],
    ].flatMap(([[x, z], [inX, inZ]]) => {
      const length = Math.hypot(inX - x, inZ - z);
      const [dx, dz] = [(inX - x) / length, (inZ - z) / length];
      const out = halfWidth + 0.18;
      const place = { x: x + dx - dz * out, z: z + dz + dx * out, height: 4.3 };
      return pontoons.pileParts(place, 0.14);
    });
  }

  /** Build the pontoons and the gangways to them. */
  function pierParts() {
    const isOutline = (pier) =>
      Math.hypot(pier[0][0] - pier.at(-1)[0], pier[0][1] - pier.at(-1)[1]) < 0.1;
    const swan = SWAN_PONTOON.flatMap(({ line, halfWidth }) => [
      ...pontoons.pontoonAlong(line, halfWidth),
      ...pilesFor(line, halfWidth),
    ]);
    const others = DATA.piers
      .map(toPoints)
      .filter((pier) => !isOutline(pier))
      .map(describePier)
      .flatMap(({ floating, gangway }) => [
        ...(floating.length > 1
          ? [
              ...pontoons.pontoonAlong(floating, PIER_HALF_WIDTH),
              ...pilesFor(floating, PIER_HALF_WIDTH),
            ]
          : []),
        ...(gangway ? pontoons.gangwayToBank(...gangway, PIER_HALF_WIDTH - 0.2) : []),
      ]);
    return [...swan, ...others];
  }

  /** Build the flat road bridge over to Swan Island. */
  function swanBridgeParts() {
    const [[ax, az], [bx, bz]] = swanBridge;
    const length = Math.hypot(bx - ax, bz - az);
    const angle = Math.atan2(bx - ax, bz - az);
    const [middleX, middleZ] = [(ax + bx) / 2, (az + bz) / 2];
    return [
      ...gangwayParts([ax, GROUND + 0.12, az], [bx, GROUND + 0.12, bz], {
        width: 4.8,
        railColor: COLOR.bridgeRail,
        deckColor: 0x6f6e6a,
        isLatticed: false,
      }),
      {
        geometry: boxAt(4.4, 0.4, length - 2.5, middleX, GROUND - 0.13, middleZ, angle),
        color: COLOR.steel,
      },
    ];
  }

  /**
   * Build the war memorial: a dark figure on a tall pale plinth with a panel, as in a photograph. That it is a soldier waving his cap is
   * not from a picture that shows it clearly.
   */
  function memorialParts() {
    const [x, z] = MEMORIAL;
    const stone = [
      [4.4, 0.3, 0.05],
      [2.2, 0.35, 0.35],
      [1.25, 2.3, 1.6],
      [1.45, 0.2, 2.8],
    ].map(([width, height, middle]) => ({
      geometry: boxAt(width, height, width, x, GROUND + middle, z, 0.15),
      color: COLOR.stone,
    }));
    const foot = GROUND + 2.9;
    const limbs = [
      [[0.1, 0, 0.28], [0.08, 0.95, 0], 0.09],
      [[-0.1, 0, -0.25], [-0.08, 0.95, 0], 0.09],
      [[0, 0.9, 0], [0, 1.5, 0.03], 0.21],
      [[0.24, 1.45, 0], [0.36, 0.95, 0.18], 0.07],
      [[-0.24, 1.45, 0], [-0.46, 2.1, 0.12], 0.07],
    ].map(([from, to, radius]) => ({
      geometry: rodBetween(from, to, radius, 7).translate(x, foot, z),
      color: COLOR.bronze,
    }));
    const head = new THREE.SphereGeometry(0.15, 10, 8).translate(x, foot + 1.74, z + 0.04);
    const cap = boxAt(0.3, 0.09, 0.26, x - 0.5, foot + 2.18, z + 0.14, 0.4);
    const panels = boxAt(1.29, 0.9, 0.6, x, GROUND + 1.85, z, 0.15);
    return [
      ...stone,
      ...limbs,
      { geometry: head, color: COLOR.bronze },
      { geometry: cap, color: COLOR.bronze },
      { geometry: panels, color: COLOR.plaque },
    ];
  }

  /** Build the timber benches that look over the river from Radnor Gardens. */
  function benchParts() {
    return BENCHES.flatMap(([x, z], i) => {
      const [ax, az] = BENCHES[Math.max(0, i - 1)];
      const [bx, bz] = BENCHES[Math.min(BENCHES.length - 1, i + 1)];
      const angle = Math.atan2(bx - ax, bz - az);
      const [backX, backZ] = [Math.cos(angle), -Math.sin(angle)];
      return [
        [0.5, 0.06, 1.6, 0, 0.45],
        [0.06, 0.45, 1.6, 0.26, 0.75],
        [0.45, 0.42, 0.08, 0, 0.21, -0.65],
        [0.45, 0.42, 0.08, 0, 0.21, 0.65],
      ].map(([across, height, along, back, middle, end = 0]) => ({
        geometry: boxAt(
          across,
          height,
          along,
          x + backX * back + Math.sin(angle) * end,
          GROUND + middle,
          z + backZ * back + Math.cos(angle) * end,
          angle,
        ),
        color: COLOR.timber,
      }));
    });
  }

  return {
    seed: 1717,
    pieceAt,
    isWalledAt,
    isIslandWalledAt,
    isWallBuiltAt: (x, z) => marinersEntrance.isWall(x, z) || isSchoolWall(x, z),
    isIslandWallBuiltAt: WeirPool.swanIslandYard.isSlipEdge,
    fitIsland: WeirPool.swanIslandYard.fitIsland,
    isLakeWalledAt: marinersEntrance.isLakeWalled,
    lakeLevel: marinersEntrance.LAKE_LEVEL,
    fitLake: marinersEntrance.fitLake,
    isStubWalledAt,
    isBuiltUp,
    groundCuts: [...marinersEntrance.groundCuts, WeirPool.swanIslandYard.slip],
    keepClear: [
      ...marinersEntrance.groundCuts,
      ...marinersEntrance.footprints,
      HEAD_OF_SWAN_ISLAND,
      BOWLING_GREEN,
      PLAYGROUND,
      SCHOOL_COURTS,
      CAR_SHOWROOM,
      SHIPYARD,
      ...WeirPool.STRAWBERRY_VALE_GROUNDS,
    ],
    describeCover,
    describeBuildings,
    listPlants,
    listOvergrowth,
    moorBoats: () => [
      ...WeirPool.cruisers.moor([
        ...WeirPool.radnorMoorings.cruisers,
        ...WeirPool.swanIslandYard.cruisers,
      ]),
      WeirPool.houseboats.moor(WeirPool.radnorMoorings.houseboats),
    ],
    buildLandmarks: () => [
      WeirPool.radnorLandmarks.build(),
      buildSchoolWall(),
      marinersEntrance.build(),
      WeirPool.swanIslandYard.build(),
    ],
    listParts: () => [...pierParts(), ...swanBridgeParts(), ...memorialParts(), ...benchParts()],
  };
})();
