/*
 * The Ham bank of the reach past Ham House, after photographs from the bank: the car park with its rows of cars behind timber posts, the
 * towpath with a bench, and the bank about the ferry's landing. The car park, paths and slipway are where OpenStreetMap has them. How many
 * cars there are, and where the posts, bench, bin and small worn path lie, is judged by eye. The slipway, the ice cream van and what grows
 * on the bank are in files of their own.
 */
WeirPool.hamHouseCarPark = (() => {
  const { util, world, hamHouseSlip, hamHouseIceCreamVan, hamHouseBank, hamFerrySteps } = WeirPool;
  const { lerp, boxAt, rodBetween, seededRandom } = util;
  const { standParts } = hamHouseSlip;
  const { ground: GROUND } = world.LEVELS;
  const CAR_PARK = [
    [81, -1722],
    [152, -1727],
    [165, -1688],
    [128, -1680],
    [116, -1675],
    [83, -1689],
  ];
  const SLIPWAY_APPROACH = [
    [110, -1746],
    [122, -1746],
    [122, -1733],
    [110, -1733],
  ];
  /** The bank about the slipway, which is open grass in the photograph. */
  const OPEN_BANK = [
    [57, -1746],
    [110, -1749],
    [136, -1752],
    [136, -1732.5],
    [57, -1733],
  ];
  /** The bank by the ferry's steps, which nothing taller than grass grows on. */
  const STEPS_VIEW = [
    [454.8, -1826],
    [470, -1832],
    [473, -1820],
    [458, -1815],
  ];
  const HAM_LANDING = [
    [456, -1828],
    [465, -1831],
    [472, -1822],
    [460, -1817],
  ];
  /** Where feet and boats have worn the grass away between the towpath and the slipway. */
  const WORN_EARTH = [
    [115.4, -1738.6],
    [131, -1738.2],
    [130.4, -1735.6],
    [127, -1733],
    [114.6, -1732.4],
    [113.8, -1736],
  ];
  /** Small worn paths along the top of the bank, before the slipway and through the ferry's landing. */
  const WORN_PATHS = [
    [
      [84, -1736.4],
      [92, -1736.8],
      [99, -1737],
      [106, -1736.8],
      [114, -1736],
    ],
    [
      [447, -1817.2],
      [453, -1819],
      [457, -1819.4],
      [462, -1819.2],
      [468, -1821.6],
      [474, -1826.2],
    ],
  ];
  const [POST, PLANK, BIN, STEEL] = [0x7b6a55, 0x8f7d66, 0x1f2624, 0x8b9094];
  const PAINT = [
    0x3a4048, 0x8d959b, 0xd9dcdc, 0x23262b, 0x2f4d74, 0x9a2f2c, 0x5e676e, 0xb8bdbf, 0x4a5a52,
    0xe7e6e0,
  ];
  /** Rows of parked cars: the line that their middles stand on, how many bays it has, and which of these are empty. */
  const ROWS = [
    { from: [85.5, -1719.6], to: [148.5, -1724], bays: 25, empty: [4, 11, 19] },
    { from: [100.5, -1709.8], to: [140.5, -1713], bays: 9, empty: [4] },
  ];
  /** Outlines of cars from the side as [metres ahead, height] pairs: the body, and the glass over it from its foot to the roof. */
  const SALOON = { length: 4.5, roof: 1.44, glass: [-1.75, -0.95, 0.55, 1.2] };
  const HATCHBACK = { length: 4, roof: 1.5, glass: [-1.85, -1.5, 0.35, 1.05] };
  const TALL_CAR = { length: 4.4, roof: 1.68, glass: [-2, -1.7, 0.4, 1.05] };

  /** Extrude an outline of [metres ahead, height] pairs across a car, so many metres wide. */
  function acrossCar(outline, width) {
    const shape = new THREE.Shape(outline.map(([ahead, y]) => new THREE.Vector2(ahead, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
      .rotateY(-Math.PI / 2)
      .translate(width / 2, 0, 0);
  }

  /** Build a plain parked car, facing +Z. */
  function plainCarParts({ length, roof, glass: [tail, rear, front, screen] }, color) {
    const half = length / 2;
    const waist = 0.94;
    const body = [
      [-half, 0.28],
      [half, 0.28],
      [half, 0.62],
      [half - 0.2, 0.78],
      [screen, waist],
      [tail, waist + 0.02],
      [-half + 0.04, 0.88],
    ];
    const glass = [
      [tail, waist - 0.02],
      [screen, waist - 0.02],
      [front, roof - 0.05],
      [rear, roof - 0.05],
    ];
    return [
      { geometry: acrossCar(body, 1.78), color },
      { geometry: acrossCar(glass, 1.52), color: 0x222a30 },
      {
        geometry: boxAt(1.46, 0.06, front - rear + 0.1, 0, roof - 0.03, (front + rear) / 2),
        color,
      },
      ...[-0.31, 0.31].flatMap((share) =>
        [-0.8, 0.8].map((x) => ({
          geometry: new THREE.CylinderGeometry(0.31, 0.31, 0.2, 9)
            .rotateZ(Math.PI / 2)
            .translate(x, 0.31, length * share),
          color: 0x17191b,
        })),
      ),
    ];
  }

  /** Park the cars, nose to the posts or tail to them, none of them quite square in its bay. */
  function carParts() {
    const random = seededRandom(1948);
    const pick = (list) => list[Math.floor(random() * list.length)];
    return ROWS.flatMap(({ from, to, bays, empty }) => {
      const square = Math.atan2(to[0] - from[0], to[1] - from[1]) + Math.PI / 2;
      return Array.from({ length: bays }, (_, bay) => {
        const [size, color, isTurned] = [
          pick([SALOON, HATCHBACK, HATCHBACK, TALL_CAR]),
          pick(PAINT),
          random() < 0.3,
        ];
        const [shift, skew] = [random() * 0.7 - 0.35, random() * 0.06 - 0.03];
        if (empty.includes(bay)) return [];
        const along = bay / (bays - 1);
        const spot = {
          x: lerp(from[0], to[0], along),
          z: lerp(from[1], to[1], along) + shift,
          angle: square + skew + (isTurned ? Math.PI : 0),
        };
        return standParts(plainCarParts(size, color), spot);
      }).flat();
    });
  }

  /** Stand low timber posts along the car park's side by the towpath. */
  function postParts() {
    const random = seededRandom(1949);
    const [[fromX, fromZ], [toX, toZ]] = CAR_PARK;
    const count = 40;
    return Array.from({ length: count }, (_, i) => {
      const along = i / (count - 1);
      const [x, z] = [lerp(fromX, toX, along), lerp(fromZ, toZ, along) - 0.7];
      const height = 0.95 + random() * 0.12;
      return {
        geometry: boxAt(0.17, height, 0.17, x, GROUND + height / 2, z, random() * 0.3),
        color: new THREE.Color(POST).offsetHSL(0, 0, random() * 0.08 - 0.04).getHex(),
      };
    });
  }

  /** Build a timber bench with a slatted back, facing +Z. */
  const benchParts = () => [
    ...[-0.15, 0, 0.15].map((z) => ({
      geometry: boxAt(1.8, 0.05, 0.12, 0, 0.46, z),
      color: PLANK,
    })),
    ...[0.64, 0.8].map((y) => ({ geometry: boxAt(1.8, 0.11, 0.04, 0, y, -0.25), color: PLANK })),
    ...[-0.75, 0.75].flatMap((x) => [
      { geometry: boxAt(0.09, 0.9, 0.07, x, 0.45, -0.22), color: POST },
      { geometry: boxAt(0.09, 0.44, 0.07, x, 0.22, 0.17), color: POST },
      { geometry: boxAt(0.07, 0.06, 0.5, x, 0.65, 0), color: POST },
    ]),
  ];

  /** Build a round litter bin with a hooded top. */
  const binParts = () => [
    { geometry: new THREE.CylinderGeometry(0.3, 0.28, 1, 12).translate(0, 0.5, 0), color: BIN },
    {
      geometry: new THREE.CylinderGeometry(0.33, 0.33, 0.07, 12).translate(0, 1.03, 0),
      color: 0x343c39,
    },
    { geometry: boxAt(0.34, 0.16, 0.05, 0, 0.84, 0.28), color: 0x0c0f0e },
  ];

  /** Furnish the towpath: the bench facing the river before the van, a bin by the posts, and bare posts as in the photographs. */
  function furnitureParts() {
    const pole = ([x, z], height) => ({
      geometry: rodBetween([x, GROUND - 0.1, z], [x, GROUND + height, z], 0.045, 6),
      color: STEEL,
    });
    return [
      ...standParts(benchParts(), { x: 110.6, z: -1734.6, angle: Math.PI + 0.05 }),
      ...standParts(binParts(), { x: 106.2, z: -1726.4, angle: Math.PI }),
      pole([108.4, -1734.3], 2.1),
      pole([461.6, -1816.6], 2.4),
    ];
  }

  return {
    /** Ids in OpenStreetMap of the buildings that this file builds in full, which are otherwise plain blocks. */
    builds: [],
    keepClear: [CAR_PARK, SLIPWAY_APPROACH, OPEN_BANK, HAM_LANDING],
    groundCuts: WeirPool.REACH_DATA?.["ham-house"]
      ? [
          hamHouseSlip.outlineLowGround(),
          hamHouseBank.outlinePitching(),
          hamFerrySteps.outlineGround(),
        ]
      : [],
    isBankBuiltAt: (x, z) => hamHouseBank.isBuiltAt(x, z) || hamFerrySteps.isBuiltAt(x, z),
    listOvergrowth: hamHouseBank.listOvergrowth,
    /** Tell whether a plant that chance has placed is on the open bank, or in the way of the ferry's steps. */
    isInTheWay: ({ x, z }) =>
      [OPEN_BANK, STEPS_VIEW].some((place) => util.pointInPolygon(x, z, place)),
    /** The tree beside the Ham landing in the photograph, just upstream of the steps. */
    listPlants: () => [
      { species: "ash", x: 453.5, z: -1821.4, y: GROUND - 0.4, height: 10, breadth: 8 },
    ],
    describeCover: ({ area, line }) => [
      area(CAR_PARK, "#a39a86"),
      area(WORN_EARTH, "#9a8c6e"),
      ...WORN_PATHS.map((path) => line(path, "#8d7d5c", 0.5)),
      line(hamFerrySteps.PATH, "#8a7a5b", 1.3),
    ],
    listParts: () => [
      ...hamHouseSlip.listParts(),
      ...hamHouseIceCreamVan.listParts(),
      ...hamFerrySteps.listParts(),
      ...carParts(),
      ...postParts(),
      ...furnitureParts(),
    ],
    buildLandmarks: () => [
      hamHouseIceCreamVan.buildQueue(),
      ...hamHouseSlip.buildGround(),
      ...hamHouseBank.build(),
      ...hamFerrySteps.buildGround(),
    ],
  };
})();
