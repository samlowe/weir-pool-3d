/*
 * What grows about Eel Pie Island and is planted by hand: the tall trees over its roofs, the wild scrub of its upstream tip, and the
 * shrubs, ivy, hedges and rough grass of its gardens, its yard and the shore by the White Swan. All is after photographs from the water
 * and the banks, in full leaf even where they were taken in winter. Places are judged by eye between the mapped buildings.
 */
WeirPool.eelPieGreenery = (() => {
  const { world, util, planting } = WeirPool;
  const { lerp, toPoints, pointInPolygon, distanceToPolyline } = util;
  const { ground: GROUND } = world.LEVELS;

  /** Colours of leaves as hue, saturation and lightness, for plants whose own should not be left to chance. */
  const TINT = {
    sallow: [0.168, 0.56, 0.43],
    evergreen: [0.31, 0.34, 0.15],
    deep: [0.27, 0.4, 0.23],
    olive: [0.2, 0.32, 0.29],
    bramble: [0.235, 0.32, 0.23],
    fresh: [0.23, 0.46, 0.34],
    ivy: [0.29, 0.44, 0.19],
    grass: [0.2, 0.36, 0.33],
    straw: [0.155, 0.36, 0.42],
    creeper: [0.03, 0.42, 0.27],
    blossom: [0.145, 0.62, 0.47],
    copper: [0.96, 0.3, 0.17],
    heather: [0.92, 0.3, 0.52],
  };
  const { sallow, evergreen, deep, olive, bramble, fresh, ivy, grass, straw, creeper, blossom } =
    TINT;
  const { copper, heather } = TINT;

  /** Describe a plant in full leaf from its kind, place, height, breadth, foot (the ground if left out) and colour. */
  const grow = ([species, x, z, height, breadth, y = GROUND, tint]) => ({
    species,
    x,
    z,
    height,
    breadth,
    y,
    tint,
    staysGreen: true,
  });

  /** The trees behind the boatyard and the rowing club: a wood past the crane, and groups that stand over the roofs. */
  const YARD_TREES = [
    ["oak", -231.5, -1772, 20, 15],
    ["oak", -221, -1781, 19, 14],
    ["oak", -212, -1770, 24, 17],
    ["ash", -203, -1779, 22, 16],
    ["oak", -226, -1753, 24, 17],
    ["ash", -235, -1749.5, 23, 16],
    ["oak", -219, -1750, 25, 17],
    ["ash", -204, -1758, 24, 17],
    ["oak", -262.5, -1727, 21, 15],
    ["ash", -272, -1712.5, 19, 14],
    ["ash", -324, -1722, 24, 7.5],
    ["ash", -320, -1726.5, 21, 6.5],
    ["oak", -331, -1717, 18, 14],
    ["ash", -318, -1706.5, 18, 13],
    ["oak", -372, -1697, 21, 16],
    ["ash", -363, -1701, 19, 13],
    ["oak", -385, -1690, 20, 15],
    ["ash", -411, -1686, 20, 15],
  ];

  /** The trees among and behind the cottages on the Ham side, and those over the wild tip. */
  const COTTAGE_TREES = [
    ["ash", -476.2, -1602.6, 22, 14],
    ["ash", -467, -1626.5, 24, 17],
    ["ash", -452.5, -1618.5, 25, 18],
    ["oak", -458.5, -1632, 21, 15],
    ["ash", -446, -1630, 20, 14],
    ["oak", -479, -1637, 18, 13],
    ["oak", -450, -1662, 19, 15],
    ["cedar", -436.2, -1642, 22, 12],
    ["oak", -428.6, -1659, 18, 14],
    ["ash", -417.2, -1653, 18, 9],
    ["oak", -404.6, -1663, 19, 15],
    ["ash", -394, -1666, 18, 13],
    ["oak", -386.6, -1658.5, 25, 19],
    ["ash", -365.5, -1687, 19, 14],
    ["oak", -347, -1671.5, 16, 13],
    ["ash", -334, -1669, 15, 12],
    ["ash", -484.6, -1598.4, 11, 6.5],
    ["oak", -437.6, -1614.8, 4.6, 5.2, GROUND, deep],
    ["oak", -431.2, -1616.6, 4.8, 4.6],
    ["oak", -422.3, -1621.6, 7, 8.4, GROUND, deep],
    ["ash", -410.2, -1632, 3.4, 3.2],
  ];
  const TIP_TREES = [
    ["ash", -551, -1566, 7.5, 6],
    ["ash", -546, -1568.5, 11, 8.5],
    ["ash", -541, -1572, 14, 10],
    ["ash", -537, -1577.5, 13, 9],
    ["ash", -533, -1575.5, 16, 10],
    ["ash", -527.5, -1579, 24, 15],
    ["ash", -524, -1584, 19, 11],
    ["ash", -521, -1580.6, 18, 9.5],
    ["ash", -518, -1586, 20.5, 11],
    ["ash", -514.6, -1583, 18, 9],
    ["ash", -512, -1589, 19.5, 11],
    ["oak", -506, -1588.6, 21, 18.5],
  ];

  /** The trees about the White Swan: one that hides the bank past it, and the bushy one behind the wall next door. */
  const SWAN_TREES = [
    ["oak", -60.6, -1874.5, 4.4, 5],
    ["ash", -55, -1868, 6, 6.4],
    ["oak", -87, -1886.4, 4.6, 5, GROUND, deep],
  ];

  /**
   * The trees about Thames Eyot: round copper ones on its lawn, as photographs from the river show, and big ones upstream of it,
   * behind the pavilion and over its roof.
   */
  const EYOT_TREES = [
    ["oak", -668.5, -1520.5, 7.6, 9, GROUND, copper],
    ["oak", -631.4, -1579.5, 6.6, 6.4, GROUND, copper],
    ["oak", -611, -1609, 5.8, 5.6, GROUND, copper],
    ["ash", -687, -1524, 18, 10],
    ["oak", -679, -1528, 19, 15],
    ["oak", -662, -1597, 17, 13],
    ["ash", -690, -1550, 18, 13],
    ["oak", -632, -1627, 17, 12],
    ["ash", -650, -1613, 17, 11],
    ["ash", -609, -1645, 15, 11],
    ["oak", -596, -1659, 14, 11],
  ];

  /** Set flowering shrubs in beds along the foot of Thames Eyot and before Eyot Lodge, clear of the towers' doors. */
  function eyotBeds() {
    const random = util.seededRandom(1935);
    const rows = [
      [
        [-671, -1536],
        [-659.6, -1560.4],
      ],
      [
        [-656, -1567],
        [-630, -1602.6],
      ],
      [
        [-625.4, -1607.6],
        [-606.6, -1626.6],
      ],
      [
        [-601.6, -1633.4],
        [-594, -1639.6],
      ],
      [
        [-586.8, -1634.4],
        [-580, -1640.6],
      ],
    ];
    const tints = [fresh, blossom, deep, heather, fresh, olive, blossom, deep];
    return [
      ...rows.flatMap((line) =>
        shrubsAlong(line, random, {
          every: 1.15,
          aside: [-1.8, -0.9],
          foot: [GROUND - 0.1, GROUND],
          height: [0.6, 1.5],
          spread: 1.5,
          tints,
        }),
      ),
      grow(["shrub", -589.6, -1631.6, 2.6, 4.4, GROUND - 0.1, deep]),
      grow(["shrub", -676, -1524, 2.2, 4, GROUND - 0.1, blossom]),
      grow(["shrub", -677.6, -1507.4, 2.2, 3.4, GROUND - 0.1, deep]),
      grow(["shrub", -673, -1512, 1.6, 3, GROUND - 0.1, fresh]),
    ];
  }

  /** Find a height between two, most often near the lower, so that a few stand out from the rest. */
  const ragged = ([low, high], random) => lerp(low, high, random() ** 2.4);

  /**
   * Set shrubs along a line, thick in some places and thin in others.
   * @param {number[][]} line Its points, as [x, z].
   * @param {() => number} random Random numbers from 0 to 1.
   * @param {object} row Metres from one to the next (every), the least and most metres to the right of the line (aside), height that they
   *   stand at (foot), least and most height, how much broader than high they are (spread), the colours to choose from (tints), and
   *   how much whole thickets stand higher or lower than others, from 0 to 1 (wild).
   * @returns {object[]} The shrubs.
   */
  function shrubsAlong(
    line,
    random,
    { every, aside, foot, height, spread = 1.3, tints, wild = 0 },
  ) {
    const row = { species: "shrub", every, aside, foot, height };
    return planting.plantRow(line, random, row).map((plant) => {
      const thicket = Math.sin(plant.x * 0.42 + 1) + Math.sin(plant.x * 0.93 + plant.z * 0.5);
      const tall = ragged(height, random) * (1 + thicket * 0.28 * wild);
      const clump = Math.floor((plant.x * 0.7 + plant.z * 0.45) / 3 + random() * 0.9);
      const tint = tints?.[((clump % tints.length) + tints.length) % tints.length];
      return {
        ...plant,
        height: tall,
        breadth: tall * spread * lerp(0.85, 1.3, random()),
        tint,
        staysGreen: true,
      };
    });
  }

  /** Set tufts of rough grass along a line, as shrubsAlong does shrubs. */
  const grassAlong = (line, random, { every, aside, foot, height }) =>
    planting
      .plantRow(line, random, { species: "reeds", every, aside, foot, height })
      .map((plant) => ({
        ...plant,
        breadth: lerp(0.7, 1.3, random()),
        tint: random() < 0.75 ? grass : straw,
        staysGreen: true,
      }));

  /** The wild tip's edges, and the way over its middle: each runs downstream, so that right of the first is over the water. */
  const TIP_SOUTH = [
    [-552.5, -1556],
    [-503, -1581.8],
  ];
  const TIP_NORTH = [
    [-529, -1616],
    [-546, -1586],
    [-561.5, -1561],
  ];
  const TIP_MIDDLE = [
    [-548, -1563],
    [-512, -1583],
  ];

  /** Let the wild tip run to ragged scrub that hangs over the water, with dark evergreens in it and a yellow-green sallow at the end. */
  function tipScrub() {
    const random = util.seededRandom(1813);
    const scrub = [olive, bramble, olive, fresh, bramble];
    const rows = [
      [
        TIP_SOUTH,
        { every: 0.75, aside: [-0.9, 0.9], foot: [0.1, 0.7], height: [0.9, 3], spread: 1.6 },
      ],
      [TIP_SOUTH, { every: 0.62, aside: [-5, -0.6], foot: [1.2, 2.2], height: [1.6, 5.2] }],
      [TIP_MIDDLE, { every: 0.75, aside: [-6, 4], foot: [2.1, 2.5], height: [2, 6.2] }],
      [
        TIP_NORTH,
        { every: 0.9, aside: [-1.2, 0.6], foot: [0.3, 1], height: [1, 3.4], spread: 1.5 },
      ],
      [TIP_NORTH, { every: 1, aside: [1, 5], foot: [1.8, 2.4], height: [1.8, 5] }],
    ];
    const evergreens = [
      [-543, -1560.4, 5.6, 7.4],
      [-539, -1562.4, 7, 8.6],
      [-535, -1564.4, 5.4, 7.6],
      [-514, -1575.6, 5.4, 7.2],
      [-510, -1577.6, 4, 6],
    ].map(([x, z, height, breadth]) => grow(["shrub", x, z, height, breadth, 1.6, evergreen]));
    const sallows = [
      ["willow", -559.4, -1556.4, 5.4, 8.6, 1.1, sallow],
      ["willow", -554.2, -1558.2, 6.6, 8.6, 1.5, sallow],
      ["shrub", -561.8, -1555.4, 3.2, 5.4, 0.4, sallow],
      ["shrub", -558.2, -1553.8, 3.6, 6, 0.3, sallow],
      ["shrub", -554.6, -1555.6, 3.4, 5.4, 0.6, sallow],
    ].map(grow);
    return [
      ...sallows,
      ...evergreens,
      ...rows.flatMap(([line, row]) =>
        shrubsAlong(line, random, { ...row, tints: scrub, wild: 1 }),
      ),
    ];
  }

  /** The top of the bank on the Ham side, past the wild tip: each stretch runs downstream, with the water on its right. */
  const BUNGALOW_BANK = [
    [-503, -1583.4],
    [-480.6, -1594.2],
  ];
  const CABIN_BANK = [
    [-474.6, -1596.4],
    [-455, -1605.6],
    [-449.5, -1607.6],
  ];
  const TERRACE_BANK = [
    [-441, -1610.4],
    [-415.4, -1619.8],
  ];
  const CHALET_BANK = [
    [-407, -1627.8],
    [-375.6, -1635.8],
  ];
  const SHED_BANK = [
    [-350, -1645.6],
    [-338.6, -1651.6],
  ];

  /** Fill the gardens along the Ham side's low walls with shrubs, ivy over the walls, and rough grass. */
  function hamBank() {
    const random = util.seededRandom(1871);
    const garden = [fresh, bramble, olive, deep, fresh, ivy];
    const slope = { aside: [-1.9, -0.1], foot: [1.75, 2.5] };
    const overWall = { every: 1.1, aside: [0.1, 0.5], foot: [0.9, 1.3], height: [0.6, 1.2] };
    const banks = [BUNGALOW_BANK, CABIN_BANK, CHALET_BANK, SHED_BANK];
    return [
      ...banks.flatMap((line) =>
        shrubsAlong(line, random, { ...slope, every: 0.62, height: [0.6, 2.4], tints: garden }),
      ),
      ...shrubsAlong(TERRACE_BANK, random, {
        every: 0.6,
        aside: [-0.6, 0.6],
        foot: [1.6, 1.9],
        height: [0.4, 0.95],
        spread: 1.7,
        tints: garden,
      }),
      ...[CABIN_BANK.slice(0, 2), CHALET_BANK].flatMap((line) =>
        shrubsAlong(line, random, { ...overWall, spread: 1.9, tints: [ivy, bramble] }),
      ),
      ...banks.flatMap((line) =>
        grassAlong(line, random, {
          every: 0.24,
          aside: [-3.4, 0.4],
          foot: [2.1, 2.55],
          height: [0.45, 0.95],
        }),
      ),
    ];
  }

  /** Where the island's gardens are, with its small houses in them, as an outline. */
  const GARDENS = [
    [-514, -1590],
    [-480, -1601],
    [-440, -1617],
    [-374, -1645],
    [-374, -1690],
    [-425, -1690],
    [-452, -1682],
    [-482, -1660],
    [-524, -1615],
  ];

  /**
   * Scatter shrubs through the island's gardens, clear of the houses and paths, most of them close to a wall.
   * @param {{buildings: object[], paths: object[]}} mapped From the map data.
   * @returns {object[]} The shrubs.
   */
  function gardenShrubs({ buildings, paths }) {
    const random = util.seededRandom(1951);
    const closed = (points) => [...points, points[0]];
    const houses = buildings
      .map(({ points }) => toPoints(points))
      .filter(([[x, z]]) => x > -540 && x < -340 && z > -1720 && z < -1570);
    const ways = paths.map(({ points }) => toPoints(points));
    const shrubs = [];
    for (let i = 0; i < 1100; i++) {
      const [x, z] = [lerp(-524, -374, random()), lerp(-1690, -1590, random())];
      const [roll, size, tone] = [random(), random(), random()];
      if (!pointInPolygon(x, z, GARDENS)) continue;
      if (houses.some((house) => pointInPolygon(x, z, house))) continue;
      const fromHouse = Math.min(...houses.map((house) => distanceToPolyline(x, z, closed(house))));
      const fromPath = Math.min(...ways.map((way) => distanceToPolyline(x, z, way)));
      if (fromHouse < 0.9 || fromPath < 1.9 || roll > (fromHouse < 2.6 ? 0.75 : 0.2)) continue;
      const height = lerp(0.8, 2.6, size ** 2);
      const tints = [fresh, deep, olive, bramble, ivy, fresh, blossom];
      const tint = tints[Math.floor(tone * tints.length * 0.999)];
      shrubs.push(grow(["shrub", x, z, height, height * 1.35, GROUND - 0.1, tint]));
    }
    return shrubs;
  }

  /** Scatter shrubs about the little houses in WeirPool.EEL_PIE_COTTAGES, clear of their walls and of the ways to their doors. */
  function cottageShrubs() {
    const random = util.seededRandom(1967);
    const tints = [fresh, deep, olive, bramble, blossom, fresh, ivy];
    return WeirPool.EEL_PIE_COTTAGES.flatMap(({ corner, right, beds, houses, sheds }) => {
      const taken = [
        ...houses.map(({ at, size, veranda, door }) => ({
          across: [at[0], at[0] + size[0]],
          inland: [at[1] - (veranda?.[2] ?? 0), at[1] + size[1]],
          way: at[0] + (door ? door[0] + 0.45 : size[0] / 2),
        })),
        ...sheds.map(([u, v, width, depth]) => ({
          across: [u, u + width],
          inland: [v, v + depth],
          way: u + width / 2,
        })),
      ];
      const isClear = (u, v, room) =>
        taken.every(({ across, inland, way }) => {
          const [far, deepIn] = [
            Math.max(across[0] - u, u - across[1]),
            Math.max(inland[0] - v, v - inland[1]),
          ];
          const isOnWay = Math.abs(u - way) < room + 0.4 && v < inland[0] && v > inland[0] - 3;
          return Math.max(far, deepIn) > room && !isOnWay;
        });
      return beds.flatMap(([u0, u1, v0, v1]) =>
        Array.from({ length: Math.round((u1 - u0) * (v1 - v0) * 0.45) }, () => {
          const [u, v] = [lerp(u0, u1, random()), lerp(v0, v1, random())];
          const [size, tone] = [random(), random()];
          const height = lerp(0.6, 2, size ** 2);
          if (!isClear(u, v, Math.max(0.35, height * 0.35))) return undefined;
          const x = corner[0] + right[0] * u + right[1] * v;
          const z = corner[1] + right[1] * u - right[0] * v;
          const tint = tints[Math.floor(tone * tints.length)];
          return grow(["shrub", x, z, height, height * 1.3, GROUND - 0.1, tint]);
        }).filter(Boolean),
      );
    });
  }

  /** The quay before Phoenix Wharf, running upstream, with the water on its right. */
  const WHARF_QUAY = [
    [-243, -1786.4],
    [-252.3, -1787.6],
    [-267.2, -1783.4],
    [-285, -1778.2],
  ];

  /** Set shrubs and creepers about the wharf's quay, as thick as in the photograph but for before its doors. */
  function wharfShrubs() {
    const random = util.seededRandom(1893);
    return [
      ...shrubsAlong(WHARF_QUAY, random, {
        every: 1.05,
        aside: [-3.4, -1.1],
        foot: [GROUND - 0.1, GROUND],
        height: [1.2, 3.4],
        tints: [deep, fresh, olive, deep],
      }),
      ...[
        [-260.4, -1777.2, 2.8, 3.6, deep],
        [-262.4, -1779.2, 2.2, 3, fresh],
        [-245.4, -1777.6, 3, 4, deep],
        [-243.4, -1780, 2.4, 3.4, olive],
        [-279.6, -1774.4, 4.6, 4.4, creeper],
        [-281.8, -1776.6, 3.6, 4, creeper],
        [-277.4, -1777, 2.4, 3.2, deep],
        [-284.4, -1778, 1.6, 3, creeper],
      ].map(([x, z, height, breadth, tint]) =>
        grow(["shrub", x, z, height, breadth, GROUND - 0.1, tint]),
      ),
    ];
  }

  /** The foot of the bank past the White Swan's terrace, running downstream with the land on its left, and the garden wall behind it. */
  const SWAN_BANK = [
    [-89.2, -1871.3],
    [-78.5, -1869.8],
    [-68.4, -1868.2],
  ];
  const SWAN_WALL = [
    [-88.8, -1882.6],
    [-73, -1880.2],
  ];
  /** Strips up that bank from the gravel to the road, by metres out from its foot (aside) and the height that each lies at (foot). */
  const SWAN_STRIPS = [
    { aside: [0.3, 1.3], foot: [0.4, 0.5], every: 0.5, height: [0.25, 0.6] },
    { aside: [-0.6, 0.3], foot: [0.6, 0.75], every: 0.24, height: [0.4, 1] },
    { aside: [-1.5, -0.6], foot: [1.1, 1.4], every: 0.21, height: [0.5, 1.15] },
    { aside: [-2.4, -1.5], foot: [1.8, 2.1], every: 0.21, height: [0.5, 1.1] },
    { aside: [-3.6, -2.4], foot: [2.35, 2.6], every: 0.21, height: [0.4, 0.95] },
  ];
  /** Bushes that stand out from the brambles there, clear of the view to the brick wall, and those behind the wall. */
  const SWAN_BUSHES = [
    ["shrub", -75.2, -1871.8, 1.9, 2.8, 1.7, fresh],
    ["shrub", -71.8, -1871.2, 2.3, 3.2, 1.7, olive],
    ["shrub", -69.6, -1869.6, 1.7, 2.6, 1.1, bramble],
    ["shrub", -84.4, -1885.6, 2.7, 3.6, GROUND, deep],
    ["shrub", -81.2, -1884.8, 2.2, 3, GROUND, fresh],
    ["shrub", -76.4, -1884, 2.8, 3.4, GROUND, olive],
  ];

  /** Find how much taller or shorter than most the grass at a place there is, so that it stands in tussocks and lies trodden between. */
  const patchiness = ({ x, z }) => 0.9 + 0.3 * Math.sin(x * 1.3 + z) + 0.25 * Math.sin(x * 2.9);

  /**
   * Overgrow the bank past the White Swan with long grass and brambles, with ivy at the foot of its terrace, bushes past the brick wall
   * next door, and only weeds before that wall.
   */
  function swanBank() {
    const random = util.seededRandom(1690);
    return [
      ...SWAN_BUSHES.map(grow),
      ...shrubsAlong(SWAN_WALL, random, {
        every: 1.5,
        aside: [0.1, 0.5],
        foot: [GROUND - 0.1, GROUND],
        height: [0.3, 0.75],
        spread: 1.8,
        tints: [ivy, deep, fresh, bramble],
      }),
      ...SWAN_STRIPS.flatMap((strip) => grassAlong(SWAN_BANK, random, strip)).map((tuft) => ({
        ...tuft,
        height: tuft.height * patchiness(tuft),
      })),
      ...SWAN_STRIPS.slice(1, 4).flatMap(({ aside, foot }) =>
        shrubsAlong(SWAN_BANK, random, {
          every: 0.9,
          aside,
          foot,
          height: [0.6, 1.45],
          spread: 1.9,
          tints: [ivy, deep, fresh, ivy, bramble],
          wild: 1,
        }),
      ),
      ...shrubsAlong(
        [
          [-89.2, -1867.6],
          [-89.2, -1874],
        ],
        random,
        { every: 0.6, aside: [-1.1, -0.2], foot: [1.4, 2.2], height: [0.7, 1.6], tints: [ivy] },
      ),
    ];
  }

  /**
   * List all that is planted by hand here.
   * @param {{buildings: object[], paths: object[]}} mapped From the map data.
   * @returns {object[]} The plants, for createPlants of src/planting.js.
   */
  const listPlants = (mapped) => [
    ...[...YARD_TREES, ...COTTAGE_TREES, ...TIP_TREES, ...SWAN_TREES].map(grow),
    ...tipScrub(),
    ...hamBank(),
    ...gardenShrubs(mapped),
    ...wharfShrubs(),
    ...swanBank(),
  ];

  /** List what was planted later about the small houses and Thames Eyot, apart so that the looks of the rest stay as they were. */
  const listAddedPlants = () => [...cottageShrubs(), ...EYOT_TREES.map(grow), ...eyotBeds()];

  return { grow, listPlants, listAddedPlants };
})();
