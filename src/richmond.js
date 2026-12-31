/*
 * Richmond, as far as its bridge: Cambridge Gardens on the Middlesex bank, and on the Surrey one the towpath past the boathouses
 * and the landing stages. The hill, the bridge, the tower house past it, the boathouses and the moored boats are
 * built by modules of their own.
 */
WeirPool.reachDesigns.richmond = (() => {
  const { util, planting, shapedBanks, RICHMOND_BRIDGE: bridge } = WeirPool;
  const reach = WeirPool.reaches.find("richmond");
  if (!reach) return undefined;
  const { water, cuts } = reach.map;
  const riverside = WeirPool.reachDesigns["richmond-riverside"];
  const ground = WeirPool.world.LEVELS.ground;
  /* The banks, each running downstream: the water's outline goes down the left one and back up the right one. */
  const lastOfLeft = cuts.find(({ direction }) => direction === "downstream").edge;
  const leftBank = water.slice(0, lastOfLeft + 1);
  const rightBank = water.slice(lastOfLeft + 1).reverse();

  /* The Surrey water's edge by the towpath, without the notches that the map has at the landing stages. */
  const towpathEdge = [
    [1183.3, -2620],
    [1174.5, -2646],
    [1169.2, -2661],
    [1164.7, -2677],
    [1154.3, -2702],
    [1144.5, -2726],
    [1136.4, -2746],
    [1124.5, -2778],
    [1104.8, -2828],
    [1087.8, -2864],
    [1064.2, -2898],
    [1048.7, -2921],
    [1023, -2955],
    [999, -2992],
    [973, -3030],
    [950, -3060],
    [939, -3073],
  ];
  /* The low pale garden wall behind the towpath, upstream of the canoe club. */
  const gardenWall = [
    [1191.5, -2621],
    [1183.2, -2639],
    [1181.2, -2652],
  ];
  /**
   * The brick walls along the landward side of the towpath either side of Stein's, as metres inland of the water and where they run along
   * z: the high one upstream of its terrace, with a gate in it, and the low one with a railing downstream.
   */
  const HIGH_WALL = { inland: 9, from: -2787, to: -2826.5, height: 2.1, gate: -2820 };
  const LOW_WALL = { inland: 9, from: -2860, to: -2890, height: 0.75 };
  /**
   * The black iron rail along the water side of the path by the landing stage, as metres inland of the water and where it runs along z.
   */
  const RAILING = { inland: 1.3, from: -2876, to: -3030 };
  /** The canoe club's ramp from its pontoon up to the towpath, and how far to each side of its middle is kept clear. */
  const CANOE_RAMP = {
    line: [
      [1154.5, -2684.5],
      [1166, -2689.2],
    ],
    halfWidth: 1.8,
  };
  /** Where the big trees along the bank begin, by Gothic Gardens. */
  const GOTHIC_GARDENS_Z = -2868;
  /** Where the Surrey bank turns from rough ground to the embankment by the landing stages and the bridge. */
  const EMBANKMENT_Z = -2940;
  /** Metres along the bridge of the middle of the land arch that the towpath goes through. */
  const TOWPATH_ARCH = 126.8;
  const cambridgeGardens = [
    [900, -2976],
    [911, -2966],
    [951, -2928],
    [992, -2868],
    [954, -2846],
    [905, -2916],
    [872, -2948],
  ];
  const lawnByBoathouses = [
    [1167, -2792],
    [1176, -2766],
    [1187, -2724],
    [1155, -2711],
    [1145, -2735],
    [1130, -2777],
  ];
  const tennisCourts = [
    [
      [973, -2849],
      [963, -2844],
      [974, -2823],
      [984, -2828],
    ],
    [
      [986, -2856],
      [976, -2851],
      [1002, -2800],
      [1012, -2805],
    ],
  ];

  /** Outline a stretch of the ground about the bridge, between two distances along it and as far as this up and down the river. */
  const byBridge = (from, to, out) => [
    bridge.at(from, out),
    bridge.at(to, out),
    bridge.at(to, -out),
    bridge.at(from, -out),
  ];
  /** Where the road starts and ends along the bridge, its approaches included. */
  const ROAD = { from: -52, to: 202 };
  /** The bridge's approaches, and the ground in front of its land arches, which are all kept bare. */
  const bridgeGround = [
    byBridge(ROAD.from, ROAD.to, 9),
    byBridge(21, 30, 26),
    byBridge(123.5, 131, 26),
  ];
  const isAtBridge = (x, z) => bridgeGround.some((outline) => util.pointInPolygon(x, z, outline));
  /** Points across the road every few metres, to find what stands astride it without a corner on it. */
  const roadPoints = Array.from({ length: Math.floor((ROAD.to - ROAD.from) / 3) + 1 }, (_, i) =>
    [-5.3, 0, 5.3].map((o) => bridge.at(ROAD.from + i * 3, o)),
  ).flat();
  /** Tell whether a building's outline reaches into the ground about the bridge or lies across the road. */
  const isAcrossBridge = (points) =>
    points.some(([x, z]) => isAtBridge(x, z)) ||
    roadPoints.some(([x, z]) => util.pointInPolygon(x, z, points));
  /** How far past the middle of the bridge a building has to stand to count as beyond it, and how many of those are kept. */
  const BEYOND_BRIDGE = { from: 10, most: 12 };

  /** List the points of a line this far inland of the water by the towpath. */
  const inland = (metres) =>
    shapedBanks.setOut(towpathEdge, 3).map((point) => {
      const [x, , z] = shapedBanks.pointAt(point, metres, 0);
      return [x, z];
    });
  /** The towpath, and its narrower length through the land arch, which starts this far upstream of the middle of the road. */
  const ARCH_PATH = { from: 13, width: 2.4 };
  const towpath = [
    ...inland(5.8).filter(
      ([x, z]) =>
        util.distanceToPolyline(x, z, [
          bridge.at(TOWPATH_ARCH, -8),
          bridge.at(TOWPATH_ARCH, ARCH_PATH.from),
        ]) > 3,
    ),
    bridge.at(TOWPATH_ARCH + 1, ARCH_PATH.from),
  ];
  const towpathUnderArch = [
    towpath.at(-1),
    bridge.at(TOWPATH_ARCH, 9),
    bridge.at(TOWPATH_ARCH, -8),
  ];
  /** The towpath and the rough bank below it, which chance plants nothing on. */
  const towpathStrip = [...inland(-1), ...inland(8.4).reverse()];

  /** List the part of a line this far inland that lies between two places along z. */
  const between = (metres, from, to) => inland(metres).filter(([, z]) => z <= from && z >= to);
  /** Outline a strip of ground along the bank by the towpath, from and to so far inland, between two places along z. */
  const strip = ([near, far], from, to) => [
    ...between(near, from, to),
    ...between(far, from, to).reverse(),
  ];
  /** The wide pale walk by the landing stages, which goes on under the end of the bridge. */
  const promenade = [...strip([0.8, 11], -2975, -3060), bridge.at(132, 8), bridge.at(132, -9)];
  /** The lawns of the gardens behind it. */
  const riversideLawn = strip([8, 26], EMBANKMENT_Z, -3020);

  /** Tell whether a place is on the Surrey bank, which is the nearer of the two to it. */
  const isSurrey = (x, z) =>
    util.distanceToPolyline(x, z, rightBank) < util.distanceToPolyline(x, z, leftBank);
  /** Where the Middlesex bank across from the landing stage is overgrown with tall weeds, along z. */
  const WEEDY_BANK = { from: -2720, to: -3000 };
  const isOnWeedyBank = (x, z) => z <= WEEDY_BANK.from && z >= WEEDY_BANK.to && !isSurrey(x, z);
  /** Tell whether the river's edge is walled: by the landing stages, at the bridge and on past it. */
  const isWalledAt = (i, x, z) => z < EMBANKMENT_Z && isSurrey(x, z);

  /** Grow the low, dense shrubs, tall grass and weeds between the towpath and the water, in greens and russet. */
  function roughBank() {
    const tints = [
      [0.27, 0.38, 0.26],
      [0.25, 0.42, 0.32],
      [0.22, 0.36, 0.36],
      [0.21, 0.4, 0.3],
      [0.07, 0.42, 0.3],
      [0.11, 0.38, 0.34],
    ];
    const random = util.seededRandom(1777);
    const rows = [
      { species: "reeds", every: 1.6, aside: [0.1, 0.7], foot: [0.3, 0.8], height: [0.8, 1.4] },
      { species: "reeds", every: 1.1, aside: [1.2, 3], foot: [1.9, 2.5], height: [0.7, 1.2] },
      { species: "shrub", every: 0.9, aside: [0.5, 1.6], foot: [0.9, 1.7], height: [0.7, 1.5] },
      { species: "shrub", every: 1.3, aside: [1.6, 2.7], foot: [2.1, 2.4], height: [0.6, 1.2] },
    ];
    return rows
      .flatMap((row) => planting.plantRow(towpathEdge, random, row))
      .filter(
        ({ x, z }) =>
          z > EMBANKMENT_Z &&
          util.distanceToPolyline(x, z, CANOE_RAMP.line) > CANOE_RAMP.halfWidth &&
          (z > RAILING.from || util.distanceToPolyline(x, z, towpathEdge) < RAILING.inland),
      )
      .map((plant) => {
        const isShrub = plant.species === "shrub";
        const tint = isShrub ? tints[Math.floor(random() ** 1.3 * tints.length)] : undefined;
        const breadth = isShrub ? plant.height * (1.2 + random() * 0.5) : plant.height;
        return { ...plant, breadth, tint, staysGreen: true };
      });
  }

  /** Grow the tall weeds of the Middlesex bank, going over to russet and straw as in late summer. */
  function weedyBank() {
    const tints = [
      [0.04, 0.45, 0.3],
      [0.07, 0.48, 0.34],
      [0.12, 0.45, 0.38],
      [0.17, 0.4, 0.33],
      [0.23, 0.4, 0.3],
    ];
    const random = util.seededRandom(1914);
    const rows = [
      { species: "shrub", every: 0.8, aside: [0.2, 1.1], foot: [0.3, 1], height: [0.7, 1.4] },
      { species: "shrub", every: 1.1, aside: [1.1, 2.6], foot: [1.4, 2.4], height: [0.8, 1.5] },
    ];
    return rows
      .flatMap((row) => planting.plantRow(leftBank.toReversed(), random, row))
      .filter(({ x, z }) => isOnWeedyBank(x, z))
      .map((plant) => {
        const tint = tints[Math.floor(random() * tints.length)];
        return { ...plant, breadth: plant.height * 0.9, tint, staysGreen: true };
      });
  }

  /** Grow the low weeds that fringe the walled bank below the railing by the landing stages. */
  function embankmentWeeds() {
    const random = util.seededRandom(1933);
    return between(0.5, EMBANKMENT_Z, -2990).map(([x, z]) => {
      const height = 0.4 + random() * 0.6;
      const tint = [0.14 + random() * 0.14, 0.38, 0.32];
      return { species: "shrub", x, z, y: ground - 0.1, height, breadth: height * 1.5, tint };
    });
  }

  /** Stand the mature trees: dark ones behind the garden wall, great crowns towards the bridge, and those of Cambridge Gardens. */
  function matureTrees() {
    const dark = [0.29, 0.34, 0.17],
      plane = [0.23, 0.36, 0.33],
      olive = [0.2, 0.34, 0.28],
      willow = [0.22, 0.36, 0.4],
      russet = [0.12, 0.34, 0.34],
      copper = [0.99, 0.3, 0.17];
    return [
      ["cedar", 1198, -2627, 17, 13, dark],
      ["oak", 1196, -2640, 16, 15, dark],
      ["oak", 1188.5, -2652, 13, 12, dark],
      ["ash", 1208, -2634, 18, 12, dark],
      /* Along the Surrey bank from Gothic Gardens to the landing stages. */
      ["oak", 1086, GOTHIC_GARDENS_Z - 4, 12, 13, plane],
      ["ash", 1089, -2891, 11, 10, olive],
      ["oak", 1081, -2901, 12, 13, plane],
      /* The copper beech beside the passenger boat, and the great plane behind the landing stage. */
      ["oak", 1071, -2912, 17, 15, copper],
      ["oak", 1056, -2962, 23, 19, dark],
      /* The dense trees of the gardens, which hide most of the town from across the river. */
      ["oak", 1058, -2940, 14, 14, plane],
      ["ash", 1068, -2956, 15, 13, olive],
      ["oak", 1036, -2975, 13, 13, dark],
      ["oak", 1062, -2980, 16, 15, plane],
      ["ash", 1049, -2996, 14, 12, olive],
      ["oak", 1033, -3004, 13, 13, plane],
      ["oak", 1085, -2942, 16, 15, olive],
      ["ash", 1078, -2975, 17, 14, plane],
      ["oak", 1064, -3000, 15, 15, dark],
      ["oak", 1096, -2925, 14, 13, plane],
      ["ash", 1045, -3022, 13, 12, olive],
      ["oak", 1066, -2925, 13, 14, plane],
      ["ash", 1053, -2940, 10, 9, olive],
      ["oak", 1046, -2952, 11, 12, plane],
      /* Landward of the towpath below the boathouses, hiding most of the houses but not Stein's or the boathouses. */
      ["oak", 1151, -2750, 14, 13, plane],
      ["ash", 1140, -2767, 18, 14, olive],
      ["oak", 1153, -2779, 13, 12, plane],
      ["oak", 1134, -2786, 16, 15, olive],
      ["oak", 1132, -2800, 19, 17, plane],
      ["willow", 1124, -2810, 12, 14, willow],
      ["ash", 1126, -2823, 15, 12, olive],
      ["oak", 1117, -2862, 17, 14, plane],
      ["oak", 1104, -2868, 20, 17, olive],
      ["ash", 1108, -2882, 13, 11, olive],
      ["oak", 1095, -2886, 18, 16, plane],
      ["oak", 1099, -2901, 14, 13, plane],
      ["willow", 1086, -2900, 12, 13, willow],
      ["oak", 1091, -2915, 17, 14, olive],
      ["ash", 1041, -2958, 14, 12, olive],
      /* The great dark yew over Stein's. */
      ["cedar", 1120.5, -2834.5, 11, 13, dark],
      /* The tree at the downstream corner of its terrace. */
      ["ash", 1102.5, -2857.5, 14, 12, plane],
      /* Behind the walk by the landing stages. */
      ["oak", 1037, -2975, 11, 11, plane],
      ["oak", 1025, -2992, 12, 12, plane],
      ["oak", 1012, -3008, 10, 11, olive],
      /* The great round crowns that stand together at the Surrey end of the bridge, back from the walk. */
      ...[
        [135, 17, 21, plane],
        [151, 24, 20, olive],
        [138, 31, 18, plane],
        [153, 40, 19, plane],
        [132, 45, 20, olive],
        [163, 16, 16, plane],
        [146, 32, 17, olive],
        [157, 30, 18, plane],
      ].map(([s, o, height, tint]) => ["oak", ...bridge.at(s, o), height, height, tint]),
      /* The leafy end of the bridge on the Middlesex side. */
      ...[
        [-6, 15, 14, olive],
        [6, 23, 16, plane],
        [18, 26, 18, plane],
        [2, 30, 12, russet],
        [12, 43, 14, olive],
      ].map(([s, o, height, tint]) => ["ash", ...bridge.at(s, o), height, height * 0.85, tint]),
      /* Willows that hang over the Middlesex bank, across from the boathouses. */
      ["willow", 1083, -2682, 12, 15, willow],
      ["willow", 1067, -2723, 13, 16, russet],
      ["willow", 1055, -2752, 11, 14, olive],
      ["willow", 1041, -2787, 12, 15, willow],
      /* Cambridge Gardens and on to the bridge. */
      ["willow", 1041, -2812, 11, 13, willow],
      ["oak", 1012, -2790, 16, 16, plane],
      ["oak", 1004, -2846, 17, 18, plane],
      ["willow", 996, -2862, 12, 13, willow],
      ["ash", 981, -2884, 15, 12, olive],
      ["oak", 962, -2893, 16, 17, plane],
      ["oak", 941, -2915, 18, 19, plane],
      ["willow", 950, -2934, 10, 12, willow],
      ["ash", 915, -2929, 14, 11, olive],
      ["oak", 925, -2950, 17, 17, plane],
      ["willow", 913, -2965, 11, 12, willow],
      ["oak", 891, -2957, 15, 16, plane],
      ["oak", 874, -2974, 14, 14, olive],
      ["willow", 893, -2988, 10, 12, russet],
      ["oak", 880, -2968, 15, 16, plane],
    ].map(([species, x, z, height, breadth, tint]) =>
      WeirPool.eelPieGreenery.grow([species, x, z, height, breadth, ground - 0.1, tint]),
    );
  }

  /** Grow tall round bushes among those trees. */
  function towpathBushes() {
    const tint = [0.24, 0.36, 0.26];
    return [
      [1144, -2758, 3.4],
      [1137, -2777, 2.6],
      [1131, -2795, 3.8],
      [1120, -2818, 3],
      [1112, -2859, 3.2],
      [1100, -2877, 3.6],
      [1088, -2893, 2.8],
      ...[1.8, 2.4, 1.5, 2.1, 2.8, 1.6].map((height, i) => [
        ...bridge.at(21 + 1.9 * i, 22.3 + 0.3 * (i % 2)),
        height,
      ]),
    ].map(([x, z, height]) => {
      const breadth = height * 1.3;
      return { species: "shrub", x, z, y: ground - 0.1, height, breadth, tint, staysGreen: true };
    });
  }

  /** Tell whether a plant would be in the bridge's way or in something built by the boathouses. */
  const isInTheWay = (plant) =>
    isAtBridge(plant.x, plant.z) ||
    isReplacedBank(plant.x, plant.z) ||
    util.pointInPolygon(plant.x, plant.z, parking) ||
    Boolean(WeirPool.richmondBoathouses?.isInTheWay(plant));
  /** Keep only the plants that stand clear of both. */
  const clear = (plants) => plants.filter((plant) => !isInTheWay(plant));

  /** Grow climbers and shrubs that show over the top of the high brick wall. */
  function wallGreenery() {
    const random = util.seededRandom(1851);
    return between(HIGH_WALL.inland + 1, HIGH_WALL.from, HIGH_WALL.to).map(([x, z]) => {
      const height = 1.5 + random() * 1.2;
      const tint = [0.25, 0.4, 0.27 + random() * 0.08];
      return { species: "shrub", x, z, y: ground + 1.1, height, breadth: height * 1.7, tint };
    });
  }

  /** Build the brick walls beside the towpath: courses in two shades with a coping, an iron gate in the high one and a railing on the low. */
  function brickWallParts() {
    const [brick, course, coping, iron] = [0xb0946a, 0x9c8059, 0xcdbd9c, 0x222426];
    const parts = [];
    for (const { inland: metres, from, to, height, gate } of [HIGH_WALL, LOW_WALL]) {
      const line = between(metres, from, to);
      line.slice(1).forEach((end, i) => {
        const frame = util.frameBetween(line[i], end);
        const { length } = frame;
        const add = (color, width, tall, long, y, along = length / 2) =>
          parts.push({
            geometry: util.framedBox(frame, width, tall, long, 0, ground + y, along),
            color,
          });
        if (gate <= line[i][1] && gate > end[1]) {
          for (let along = 0.15; along < length; along += 0.22)
            add(iron, 0.04, 1.9, 0.04, 0.95, along);
          for (const y of [0.2, 1.1, 1.8]) add(iron, 0.05, 0.05, length, y);
          return;
        }
        add(brick, 0.3, height + 0.1, length + 0.05, height / 2 - 0.05);
        for (let y = 0.25; y < height - 0.1; y += 0.5) add(course, 0.32, 0.12, length + 0.05, y);
        add(coping, 0.42, 0.1, length + 0.1, height + 0.05);
        if (gate) return;
        for (const y of [0.55, 1]) add(iron, 0.05, 0.05, length, height + y);
        add(iron, 0.05, 1, 0.05, height + 0.5, 0);
      });
    }
    return parts;
  }

  /** Tell whether the rail by the landing stage is left open here, for the ticket office's platform or a gangway. */
  function isRailingOpen(x, z) {
    const moorings = WeirPool.richmondMoorings;
    if (!moorings) return false;
    const [from, to] = moorings.stages.landing.line;
    const frame = util.frameBetween(from, to);
    const along = (x - from[0]) * frame.dirX + (z - from[1]) * frame.dirZ;
    const { platform, lowerGangway } = moorings;
    const isAtPlatform = along > platform.from + 0.5 && along < platform.to - 0.5;
    const hireGangway = [
      [995.3, -2992.8],
      [1001, -2988],
    ];
    return (
      isAtPlatform ||
      Math.abs(along - lowerGangway) < 1.2 ||
      util.distanceToPolyline(x, z, hireGangway) < 1.2
    );
  }

  /** Build the two-barred iron rail by the landing stage, a bay at a time. */
  function towpathRailingParts() {
    const iron = 0x1e2022;
    const line = between(RAILING.inland, RAILING.from, RAILING.to);
    return line.slice(1).flatMap((end, i) => {
      const frame = util.frameBetween(line[i], end);
      const [x, , z] = frame.at(0, 0, frame.length / 2);
      if (isRailingOpen(x, z)) return [];
      const bar = (width, height, depth, y, along) => ({
        geometry: util.framedBox(frame, width, height, depth, 0, ground + y, along),
        color: iron,
      });
      return [
        bar(0.08, 1.15, 0.08, 0.55, 0),
        bar(0.08, 1.15, 0.08, 0.55, frame.length / 2),
        bar(0.06, 0.06, frame.length, 1.1, frame.length / 2),
        bar(0.05, 0.05, frame.length, 0.6, frame.length / 2),
      ];
    });
  }

  /** Face the quay below the walk by the bridge with a timber waling, upright fenders and iron mooring rings. */
  function quayParts() {
    const [timber, iron] = [0x4f4436, 0x2a2c2e];
    const line = between(-0.15, -2975, -3030);
    return line.slice(1).flatMap((end, i) => {
      const frame = util.frameBetween(line[i], end);
      const box = (width, height, depth, y, along, color) => ({
        geometry: util.framedBox(frame, width, height, depth, 0, y, along),
        color,
      });
      return [
        box(0.2, 0.22, frame.length, 1.25, frame.length / 2, timber),
        box(0.3, 2.3, 0.26, 0.9, 0, timber),
        box(0.34, 0.3, 0.08, 1.75, frame.length / 2, iron),
      ];
    });
  }

  /** Build the low pale wall behind the towpath, with its coping. */
  function gardenWallParts() {
    const courses = [
      { width: 0.3, height: 1.2, y: ground + 0.55, color: 0xd8d2c0 },
      { width: 0.42, height: 0.12, y: ground + 1.2, color: 0xb9b29f },
    ];
    return gardenWall.slice(1).flatMap((end, i) => {
      const frame = util.frameBetween(gardenWall[i], end);
      return courses.map(({ width, height, y, color }) => ({
        geometry: util.framedBox(frame, width, height, frame.length + 0.3, 0, y, frame.length / 2),
        color,
      }));
    });
  }

  /**
   * The town near the bridge, whose buildings are of brick under slate: where it lies along z, the Surrey line that its storeys
   * step up from going inland, and tints that turn the red tiles to greys and browns.
   */
  const BRICK_TOWN = {
    from: -2760,
    to: -3120,
    foot: [
      [1020, -3010],
      [1062, -2925],
    ],
    slate: [0.42, 0.55, 0.66],
    roofs: [
      [0.42, 0.55, 0.66],
      [0.3, 0.4, 0.5],
      [0.55, 0.66, 0.74],
      [0.8, 0.72, 0.68],
    ],
  };
  /** The Surrey buildings dressed in brick, for their chimneys and gables. */
  let hillside = [];

  /**
   * Give a building near the bridge or in the terraces of Cambridge Park its brick walls and slate roof, taller the further it stands
   * up the Surrey hillside.
   */
  function dressInBrick(building) {
    const [x, z] = util.toPoints(building.points)[0];
    const isCambridgePark = z > BRICK_TOWN.from && !isSurrey(x, z);
    if (!isCambridgePark && (z > BRICK_TOWN.from || z < BRICK_TOWN.to)) return building;
    const walls = { ...building, isOld: true, isRendered: false, hasBalconies: false };
    if (!isSurrey(x, z)) return { ...walls, builtLevels: 3, roofTint: BRICK_TOWN.slate };
    const inland = util.distanceToPolyline(x, z, BRICK_TOWN.foot);
    const number = Number(building.id);
    const builtLevels = 2 + (number % 3 === 0 ? 0 : 1) + (inland > 60 && number % 2 === 0 ? 1 : 0);
    const isRendered = number % 5 === 0;
    const roofTint = BRICK_TOWN.roofs[number % BRICK_TOWN.roofs.length];
    return { ...walls, isRendered, builtLevels, roofTint };
  }

  /**
   * Leave out the buildings that other modules draw, those that the hill would bury and those in the way of the bridge; and past
   * the bridge keep only the few blocks nearest to it, which show above and beside it from upstream.
   */
  function describeBuildings(buildings) {
    const builders = [
      WeirPool.richmondHill,
      WeirPool.richmondTowerHouse,
      WeirPool.richmondBoathouses,
      WeirPool.richmondCambridgeFlats,
    ];
    const hill = WeirPool.richmondHill;
    const [middleX, middleZ] = bridge.at((bridge.river.from + bridge.river.to) / 2);
    /** Find the middle of a building, and how far it stands upstream of the bridge. */
    const measure = (building) => {
      const points = util.toPoints(building.points);
      const [x, z] = [0, 1].map(
        (axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length,
      );
      const { start, upstream } = bridge;
      return {
        building,
        points,
        upstreamBy: (x - start[0]) * upstream[0] + (z - start[1]) * upstream[1],
        away: Math.hypot(x - middleX, z - middleZ),
      };
    };
    const standing = buildings
      .filter(({ id }) => !builders.some((builder) => builder?.builtIds.has(id)))
      .map(measure)
      .filter(
        ({ points }) =>
          !points.some(([x, z]) => hill?.isRaised(x, z)) &&
          !isAcrossBridge(points) &&
          !points.some(([x, z]) => riverside && util.pointInPolygon(x, z, riverside.promenade)),
      );
    const beyond = standing
      .filter(({ upstreamBy }) => upstreamBy < -BEYOND_BRIDGE.from)
      .sort((a, b) => a.away - b.away)
      .slice(0, BEYOND_BRIDGE.most);
    const dressed = [
      ...standing.filter(({ upstreamBy }) => upstreamBy >= -BEYOND_BRIDGE.from),
      ...beyond,
    ].map(({ building }) => dressInBrick(building));
    hillside = dressed.filter((building) => {
      const [x, z] = util.toPoints(building.points)[0];
      return building.isOld && isSurrey(x, z);
    });
    return dressed;
  }

  /** Build a gable standing on a wall's top: a brick triangle, its ridge running back into the roof. */
  function gableGeometry(frame, width, rise, y, along) {
    const shape = new THREE.Shape(
      [
        [-width / 2, 0],
        [width / 2, 0],
        [0, rise],
      ].map(([u, v]) => new THREE.Vector2(u, v)),
    );
    const [x, , z] = frame.at(0, 0, along);
    return new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false })
      .translate(0, 0, -1.3)
      .rotateY(frame.angle + Math.PI / 2)
      .translate(x, y, z);
  }

  /** Break up the long roof lines up the hillside with tall chimney stacks and, on every other building, gables. */
  function skylineParts() {
    const [brick, stack, pot] = [0x8d5a43, 0x7d5646, 0xb8704c];
    return hillside.flatMap((building) => {
      const points = util.toPoints(building.points);
      const walls = points.map((from, i) =>
        util.frameBetween(from, points[(i + 1) % points.length]),
      );
      const frame = walls.reduce((longest, wall) =>
        wall.length > longest.length ? wall : longest,
      );
      if (frame.length < 5) return [];
      const eaves = ground + building.builtLevels * 2.9;
      const parts = [0.8, frame.length - 0.8].flatMap((along) => [
        { geometry: util.framedBox(frame, 0.7, 2.4, 1.3, 0, eaves + 0.9, along), color: stack },
        { geometry: util.framedBox(frame, 0.3, 0.4, 0.9, 0, eaves + 2.3, along), color: pot },
      ]);
      if (Number(building.id) % 2) return parts;
      const count = Math.max(1, Math.floor(frame.length / 9));
      for (let i = 0; i < count; i++) {
        const along = ((i + 0.5) * frame.length) / count;
        const geometry = gableGeometry(frame, 4.5, 2.4, eaves - 0.1, along);
        parts.push({ geometry: geometry.toNonIndexed(), color: brick });
      }
      return parts;
    });
  }

  const parking = [bridge.at(1, 9), bridge.at(14, 9), bridge.at(14, 21), bridge.at(1, 21)];
  const cutsByBridge = WeirPool.richmondBoathouses?.groundCuts ?? [];
  const quayWall = WeirPool.richmondQuayWall;
  /** Skip only the bank segments faced by the draw dock and the landing steps. */
  const isReplacedBank = (x, z) =>
    cutsByBridge.some((outline) => util.pointInPolygon(x, z, outline));

  const moorings = WeirPool.richmondMoorings;

  return {
    seed: 1777,
    pieceAt: (x, z) => (z > -2800 ? 0 : z > -3000 ? 1 : 2),
    isWalledAt,
    isWallBuiltAt: (x, z) => quayWall.isAt(x, z) || isReplacedBank(x, z),
    isIslandWalledAt: () => false,
    isIslandWallBuiltAt: () => false,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt: isWalledAt,
    isBuiltUp: () => true,
    buildWalls: quayWall.build,
    groundCuts: [...cutsByBridge, quayWall.flightOutline],
    keepClear: [
      ...cutsByBridge,
      towpathStrip,
      ...tennisCourts,
      ...bridgeGround,
      ...(riverside ? [riverside.promenade] : []),
    ],
    isInTheWay: (plant) =>
      Boolean(WeirPool.richmondHill?.isRaised(plant.x, plant.z)) ||
      (plant.species === "reeds" && isOnWeedyBank(plant.x, plant.z)) ||
      isInTheWay(plant),
    describeCover: ({ area, line }) => [
      area(cambridgeGardens, "#5f8a3e"),
      area(lawnByBoathouses, "#638740"),
      ...tennisCourts.map((court) => area(court, "#7d6a58")),
      area(riversideLawn, "#638a3e"),
      area(towpathStrip, "#59713a"),
      area(promenade, "#c2baa8"),
      line(towpath, "#bdb6a6", 4.6, "butt"),
      line(towpathUnderArch, "#bdb6a6", ARCH_PATH.width, "butt"),
    ],
    describePaving: (ground) => [
      ground.area(strip([RAILING.inland - 0.2, 10.5], RAILING.from, RAILING.to), "#66676a"),
      ...(WeirPool.waterLane?.describePaving(ground) ?? []),
    ],
    describeBuildings,
    listPlants: () => [],
    listOvergrowth: () => clear([...roughBank(), ...weedyBank()]),
    listAddedPlants: () => [
      ...clear([...matureTrees(), ...embankmentWeeds(), ...towpathBushes(), ...wallGreenery()]),
      ...(WeirPool.richmondHill?.listPlants() ?? []),
      ...(WeirPool.richmondWaterfront?.listPlants() ?? []),
    ],
    moorBoats:
      moorings &&
      (() => [
        ...WeirPool.cruisers.moor(moorings.boats),
        WeirPool.houseboats.moor([
          ...moorings.houseboats,
          ...moorings.workingCraft,
          ...(WeirPool.richmondWaterfront?.laidUpDinghies ?? []),
        ]),
      ]),
    *buildLandmarks() {
      for (const module of [
        WeirPool.richmondHill,
        WeirPool.richmondHillTerrace,
        WeirPool.starAndGarter,
        WeirPool.richmondBridge,
        WeirPool.richmondTowerHouse,
        WeirPool.richmondBoathouses,
        WeirPool.richmondCambridgeFlats,
      ])
        yield* [module?.build() ?? []].flat();
    },
    listParts: () => [
      ...(WeirPool.richmondBoathouses?.listParts() ?? []),
      ...gardenWallParts(),
      ...brickWallParts(),
      ...quayWall.flightParts(),
      ...(WeirPool.richmondWaterfront?.stepParts() ?? []),
      ...towpathRailingParts(),
      ...skylineParts(),
      ...quayParts(),
    ],
  };
})();
