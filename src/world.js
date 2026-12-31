/* The map: water levels, the navigable-water distance field, and wave heights. */
WeirPool.world = (() => {
  const {
    clamp,
    lerp,
    smoothstep,
    toPoints,
    pointInPolygon,
    closestOnPolyline,
    distanceToPolyline,
    walkPolyline,
    seededRandom,
  } = WeirPool.util;

  const LEVELS = { tidal: 0, lock: 0.9, upper: 2, ground: 2.7 };
  /** Cross-sections of a natural bank, from dry land to river bed, as [metres outside the water's edge, height]. */
  const BANK_PROFILES = {
    tidal: [
      [2.4, LEVELS.ground + 0.05],
      [1.5, 2.35],
      [0.5, 1.15],
      [-0.4, 0.2],
      [-2, -1.1],
    ],
    upper: [
      [1.1, LEVELS.ground + 0.05],
      [0.5, 2.5],
      [-0.1, 2.05],
      [-0.7, 1.6],
      [-1.4, 0.9],
    ],
  };
  /** Metres from the line across the river that the lifeboat may not pass within which it counts. */
  const LIMIT_COUNTS_WITHIN = 150;
  const { tiles, reaches } = WeirPool;
  const { APRON, JOIN_REACH, createSheet, measureCoarsely } = WeirPool.clearanceField;
  const bounds = MAP_DATA.bounds;

  /**
   * The public slipway at the end of Ferry Road and the low foreshore it crosses beside the footbridge.
   * The centre line follows OpenStreetMap, carried on under water, as [x, z, height]. The shore is the
   * line of the low kerb, from the Boathouse quay round the bridge tower to the next river wall. The
   * inland edge is where the foreshore meets level ground, as [x, z, height of the slope's top]: a
   * height below ground level leaves the rest to a retaining wall.
   */
  const FERRY_SLIP = {
    centre: [
      [-171.8, 22.8, 2.3],
      [-168.6, 19.9, 1.95],
      [-155.2, 6, -0.02],
      [-151.9, 2.1, -0.7],
    ],
    halfWidth: { top: 1.9, bottom: 2.6 },
    kerbHeight: 0.62,
    shore: [
      [-179.8, 1.6],
      [-175, -2.9],
      [-155.2, 6],
      [-151.2, 8],
      [-144.3, 10.7],
      [-143.4, 12.4],
      [-145.6, 18.4],
      [-139.6, 21],
      [-137, 17.4],
      [-127.6, 22.8],
      [-129.7, 26.5],
    ],
    inland: [
      [-179.8, 1.6, 1.45],
      [-174.2, 5.8, 1.45],
      [-176.4, 8.7, 2],
      [-179.1, 10.4, 2.7],
      [-182.7, 14.5, 2.7],
      [-175, 20.7, 2.2],
      [-178.6, 25.3, 2.35],
      [-186, 29.3, 2.7],
      [-183.5, 34.3, 2.7],
      [-174.5, 30.4, 2.7],
      [-166.5, 28.2, 2.7],
      [-158, 29.5, 1.9],
      [-150, 31.5, 1.9],
      [-142, 32.5, 2.7],
      [-133, 31, 2.7],
      [-129.7, 26.5, 1.2],
    ],
    gangwayLanding: {
      x: -143.4,
      z: 24.2,
      inland: [-147, 33],
      height: 2.62,
      radius: 1.4,
      reach: 6.5,
    },
    bridgeFoot: [-170.1, 24.6],
  };
  const FERRY_SLIP_LINE = FERRY_SLIP.centre.map(([x, z]) => [x, z]);
  const FERRY_INLAND_LINE = FERRY_SLIP.inland.map(([x, z]) => [x, z]);
  const FERRY_INLAND_SAMPLES = sampleInlandEdge();
  const ferryForeshore = [...FERRY_SLIP.shore, ...FERRY_INLAND_LINE.slice(1, -1).reverse()];

  const tidalWater = reachLaunchGate(followFerryKerb(toPoints(MAP_DATA.tidalWater)));
  /** The river above the weir as mapped, with a strip of bank behind the weir's low end that is really open water. */
  const mappedUpperWater = toPoints(MAP_DATA.upperWater);
  const upperWater = openToWeir(mappedUpperWater);
  /** The steps that the weir's low end falls down: metres out to the edge of each, and its height. */
  const WEIR_STEPS = [
    { edge: 1.1, top: 1.6 },
    { edge: 2.2, top: 1.15 },
    { edge: 3.3, top: 0.7 },
    { edge: 4.3, top: 0.28 },
  ];
  const lockGates = MAP_DATA.lockGates.map(toPoints);
  const isSamePlace = ([ax, az], [bx, bz]) => Math.hypot(ax - bx, az - bz) < 0.1;

  /** Where Mallard Place's timber river wall starts, at its upstream boundary, and ends. */
  const MALLARD_WALL_ENDS = [
    [-608.8, -632],
    [-647.4, -780.5],
  ];
  /**
   * The tidal river's lower reaches: past Mallard Place to the edge of the modelled area, then on round the bend, where it is
   * only seen from afar. They join edge to edge, and are kept apart from tidalWater so that what is laid out along its banks stays put.
   */
  const downstreamWater = withCorner(toPoints(MAP_DATA.downstream.water), MALLARD_WALL_ENDS[0]);
  /** The reaches past the weir's, in order downstream. */
  const lowerReaches = reaches.all().filter(({ map }) => map);
  const lastReach = lowerReaches[lowerReaches.length - 1];
  const beyondWater = lastReach ? lastReach.map.stub.water : toPoints(MAP_DATA.downstream.beyond);
  const beyondArea = tiles.grow(tiles.around(beyondWater), APRON);
  /** The ends of the cut across the river where the last reach stops and what is only seen from afar begins. */
  const beyondCut = lastReach
    ? lastReach.map.stub.cuts.find(({ direction }) => direction === "upstream").points
    : beyondWater.slice(0, 2);
  const lowerIslands = [
    ...lowerReaches.flatMap(({ map }) => map.islands),
    ...(lastReach?.map.stub.islands ?? []),
  ];
  const DOWNSTREAM_SEAM = Math.max(...downstreamWater.map(([, z]) => z));
  /** The line across the river beyond which the lifeboat may not go. */
  const LIMIT_LINE = describeLimit((lastReach ?? reaches.find("weir")).limit);
  const lowerBanks = lastReach
    ? [lastReach.map, lastReach.map.stub].flatMap(listMappedBanks)
    : [downstreamWater, beyondWater].flatMap(listBanks);
  /** Width in metres of the squares that those banks are sorted into. */
  const BANK_SQUARE = 40;
  const banksBySquare = new Map();
  const MALLARD_PLACE = createMallardMoorings();
  /** The gates between the tidal river and the launch and barge locks, which stand open. */
  const tidalGates = lockGates.filter(
    ([first, , last]) =>
      last && [first, last].every((heel) => tidalWater.some((corner) => isSamePlace(corner, heel))),
  );
  const middleGate = lockGates.find(([heel]) => isSamePlace(heel, [-295.1, -209.7]));

  /** Slots in the lock walls that the open gates fold back into: metres upstream from the gate's heel, and their depth. */
  const GATE_RECESS = { from: 0.5, to: 5.7, depth: 0.8 };
  /** Least room in metres that the barge lock's walls leave either side of its centre line, for the Yarmouth Belle. */
  const PASSAGE_HALF_WIDTH = 3.75;
  const [launchLock, bargeLock, skiffLock] = MAP_DATA.locks.map(toPoints);
  const locks = [recessGates(launchLock), widenPassage(recessGates(bargeLock)), skiffLock];
  const lockPools = divideLocks();
  /**
   * The launch lock and lower barge lock as walls for a hull to touch: the leaves of the open gates fill their slots.
   * Each has the outline of its walls and the gate that it is entered through.
   */
  const tidalChambers = [launchLock, lowerPartOf(widenPassage(bargeLock))].map((outline) => ({
    outline,
    gate: tidalGateOf(outline),
  }));
  /**
   * The square timber posts standing in the river off the lock island's nose, which mark the way into the barge lock. The
   * lifeboat just fits between them and the wall. Placed from photographs taken beside the lock; each is [x, z, height of its top].
   */
  const LOCK_POSTS = {
    places: [
      [-400.8, -276, 2.95],
      [-404.2, -276.2, 3.1],
    ],
    halfWidth: 0.23,
  };
  const isTidalPool = ({ level }) => level === LEVELS.tidal;
  const tidalPoolRims = measureTidalPools();
  const tidalShores = listTidalShores();
  /** Outlines of all the water at the tide's level: the river, the locks open to it, and the river past the last reach. */
  const tidalWaters = [
    tidalWater,
    downstreamWater,
    ...lockPools.filter(isTidalPool).map(({ outline }) => outline),
    ...lowerReaches.map(({ map }) => map.water),
    beyondWater,
  ];
  const STILL_WATER_ROOM = 2;
  const weir = toPoints(MAP_DATA.weir);

  /**
   * The long pontoon off the lock island's river edge, and the short railed way down to it from the bank.
   * OpenStreetMap traces the pontoon's outline; the centre line follows its landward edge.
   */
  const LOCK_ISLAND_PONTOON = {
    centre: [
      [-371.7, -220.6],
      [-331.9, -189],
    ],
    halfWidth: 0.95,
    access: [
      [-329.7, -194.1],
      [-332.4, -190],
    ],
  };
  /**
   * The river entrance to the barge lock, from photographs: the line of the lock island's wall round its nose, from the gate to the
   * grassy bank, and of the quay on the Ham bank from its downstream corner to the gate; the stout post at that corner and the
   * railing from there to the towpath; and the fixed walkway below it, which follows the bank, with its link to the towpath.
   */
  const LOCK_ENTRANCE = {
    islandWall: outlineBetween(tidalWater, [-385.9, -264.9], [-387.7, -236.8]),
    hamQuay: outlineBetween(tidalWater, [-394.1, -287.5], [-382, -271.9]),
    cornerPost: [-393.1, -286.7],
    quayRail: [[-386.3, -282.9]],
    walkway: {
      centre: [
        [-395.2, -288.4],
        [-417.8, -308.4],
        [-438.7, -327.4],
      ],
      halfWidth: 1,
      link: [
        [-395.8, -289.1],
        [-391.2, -293.9],
      ],
      linkHalfWidth: 0.8,
    },
  };
  const isLockIslandPontoon = (pier) =>
    closestOnPolyline(...LOCK_ISLAND_PONTOON.centre[0], pier).distance < 1.2;
  /** Tell whether a mapped pier is the lay-by below the barge lock, which is built as a fixed walkway instead. */
  const isLockLayBy = (pier) => closestOnPolyline(-399.2, -286.4, pier).distance < 0.5;
  /** Tell whether a mapped pier is one of the moorings of the boat test reach, which are described separately. */
  const isTestReachPier = (pier) => pier.every(([x, z]) => x < -550 && z < -380 && z > -475);
  const piers = MAP_DATA.piers
    .map(toPoints)
    .filter((pier) => !isTestReachPier(pier))
    .map((pier) => {
      if (isLockIslandPontoon(pier)) return LOCK_ISLAND_PONTOON.centre;
      return isLockLayBy(pier) ? LOCK_ENTRANCE.walkway.centre : pier;
    });
  /** The small private pontoons downstream of Mallard Place. */
  const downstreamPiers = MAP_DATA.downstream.piers.map(toPoints);

  /** The lifeboat station's slipway. Its toe carries on so many metres down the same slope under water, for the trailer. */
  const SLIPWAY = {
    top: [-405.7, -126],
    bottom: [-387, -151.2],
    width: 6,
    topHeight: LEVELS.ground,
    bottomHeight: -0.9,
    toe: 3.5,
  };

  /**
   * The boat rollers between the two lock islands. The origin is the tidal end of their northern edge, along runs
   * upstream and across runs south. The profile lists [along, height] from the tidal toe, over the crest, to the upper river.
   */
  const ROLLERS = {
    origin: [-219.1, -108.6],
    direction: [0.997, -0.078],
    width: 10,
    wallWidth: 0.4,
    awashFrom: -6.5,
    profile: [
      [-9.5, -1.1],
      [-5.2, 0],
      [5.9, 2.95],
      [7.9, 2.95],
      [12.4, LEVELS.upper],
      [17, 1],
    ],
  };
  const LOCK_ISLANDS = createLockIslands();

  /** The low, grassy stretch of the lock island's river edge, and how far off it a row of mooring timbers stands. */
  const LOCK_ISLAND_BANK = {
    edge: outlineBetween(tidalWater, [-387.7, -236.8], [-297, -167.1]),
    timbersOut: 0.9,
    timberWidth: 0.36,
  };
  const CRUISERS_AT_LOCKS = [
    {
      x: -268.6,
      z: -149.6,
      angle: Math.atan2(-0.907, -0.421),
      length: 7.6,
      level: LEVELS.tidal,
      style: 1,
    },
    {
      x: -215.5,
      z: -127.3,
      angle: Math.atan2(-0.9, -0.43),
      length: 7,
      level: LEVELS.upper,
      style: 2,
    },
  ];

  const TEST_REACH = createTestReach();
  const TEST_REACH_OBSTACLES = [
    TEST_REACH.tender,
    ...TEST_REACH.berths.map(({ pontoon }) => pontoon),
    ...TEST_REACH.berths.map(({ gangway: { top, foot, width: span } }) => ({
      line: [top, foot],
      halfWidth: span / 2,
    })),
    ...TEST_REACH.piles.map(({ x, z }) => ({
      line: [
        [x - TEST_REACH.pileRadius, z],
        [x + TEST_REACH.pileRadius, z],
      ],
      halfWidth: TEST_REACH.pileRadius,
    })),
  ].map(describeRectangle);
  /** List the rectangles that the reaches past the weir's describe by one of their functions. */
  const gatherRectangles = (list) =>
    lowerReaches.flatMap((reach) => reach[list]?.() ?? []).map(describeRectangle);
  const QUAYS = gatherRectangles("listQuays");
  const LIFEBOAT_STOPS = [...QUAYS, ...gatherRectangles("listLifeboatStops")];

  const WHARF_GANGWAY = createWharfGangway();
  const BOATHOUSE_GANGWAY = createBoathouseGangway();
  const ISLAND_GANGWAY = createIslandGangway();
  const MIN_MOORING_RUN = 8;

  const WAVES = [
    { x: 0.62, z: 0.31, speed: 1.9, height: 0.018 },
    { x: -0.35, z: 0.78, speed: 2.3, height: 0.014 },
    { x: 1.25, z: -0.72, speed: 3.1, height: 0.009 },
    { x: 0.21, z: 1.71, speed: 3.7, height: 0.007 },
  ];

  /**
   * Describe the Boathouse's gangway: level from the quay for most of its length, so that the lifeboat
   * can pass beneath, then a slope down to the pontoon.
   * @returns {{length: number, levelTo: number, foot: number[][]}} Metres from the quay to the pontoon
   *   and to the top of the slope, and the line of its foot, which is too low to pass under.
   */
  function createBoathouseGangway() {
    const [pontoon, quay] = toPoints(MAP_DATA.boathouseGangway);
    const length = Math.hypot(pontoon[0] - quay[0], pontoon[1] - quay[1]);
    const lowFrom = 14.7 / length;
    return {
      length,
      levelTo: 12.6,
      foot: [[lerp(quay[0], pontoon[0], lowFrom), lerp(quay[1], pontoon[1], lowFrom)], pontoon],
    };
  }

  /**
   * Describe the raised gangway from the Wharf quay to its pontoon: a ramp up along the quay, a level
   * span high enough to drive the lifeboat under, then a slope down to the pontoon.
   * @returns {{foot: number[], corner: number[], pile: number[], pontoon: number[], height: number}}
   *   Map positions of each bend, and the height of the level span.
   */
  function createWharfGangway() {
    const points = toPoints(MAP_DATA.wharfGangway);
    const [pontoon, corner, foot] = [
      points[0],
      points[points.length - 2],
      points[points.length - 1],
    ];
    const levelShare = 0.6;
    const pile = [lerp(corner[0], pontoon[0], levelShare), lerp(corner[1], pontoon[1], levelShare)];
    return { foot, corner, pile, pontoon, height: 3.9 };
  }

  /**
   * Describe the raised walkway beside the suspension footbridge: a ramp up from the natural island, a
   * level span high enough to drive the lifeboat under, then a slope down to the pontoon.
   * @returns {{ground: number[], bank: number[], gate: number[], pile: number[], pontoon: number[], foot: number[][], height: number}}
   *   Map positions of the ramp's start, the bank, the gate and the top of the slope, both on piles, and the
   *   pontoon; the line of the slope's foot, which is too low to pass under; and the height of the level span.
   */
  function createIslandGangway() {
    const [pontoon, pile, gate, bank] = toPoints(MAP_DATA.islandGangway);
    const lowFrom = 0.27;
    const foot = [
      [lerp(pile[0], pontoon[0], lowFrom), lerp(pile[1], pontoon[1], lowFrom)],
      pontoon,
    ];
    return { ground: [-124.9, -60.9], bank, gate, pile, pontoon, foot, height: 3.5 };
  }

  /**
   * Describe the reach where crews are tested on boat handling, and the private moorings downstream of it.
   *
   * The first two pontoons lie end to end, and the boat must enter through the gap between them, turn in the
   * pocket behind and come out again, touching nothing and staying out from under either gangway. Positions
   * follow OpenStreetMap; the gap, piles and boats were measured from a photograph taken on the river.
   * @returns {{berths: object[], piles: object[], pileRadius: number, tender: object, boats: object[], wall: number[][]}} Pontoons as
   *   centre lines running downstream, each with its gangway from bank to water; mooring piles, some
   *   carrying lamps; the small tender at the landing, from stern to bow; the boats alongside; and the walled river edge.
   */
  function createTestReach() {
    const [pairStart, pairEnd, gapStart, gapWidth] = [[-558.1, -386.6], [-568.7, -406], 10.65, 2.7];
    const pair = createMooringLine(pairStart, pairEnd);
    const [first, second, boathouse, landing, last] = [
      [pairStart, pair.at(gapStart)],
      [pair.at(gapStart + gapWidth), pairEnd],
      [
        [-577.6, -420.5],
        [-582.8, -434.5],
      ],
      [
        [-579.2, -436.9],
        [-579.9, -440.3],
      ],
      [
        [-582.7, -450.8],
        [-584.9, -470.1],
      ],
    ];
    const berth = (line, top, foot, style, halfWidth = 0.95) => ({
      pontoon: { line, halfWidth },
      gangway: { top, foot, width: 1.3, style },
    });
    const pile = (line, along, height, isLit = false) => {
      const [x, z] = createMooringLine(...line).at(along, -1.15);
      return { x, z, height, isLit };
    };
    const moored = (line, along, out, length, style) => {
      const { at, angle } = createMooringLine(...line);
      const [x, z] = at(along, out);
      return { x, z, angle: angle + Math.PI, length, level: LEVELS.tidal, style };
    };
    return {
      berths: [
        berth(first, [-567.9, -383.9], [-559.5, -388.6], "white"),
        berth(second, [-575.8, -398.1], [-567.3, -401.8], "timber"),
        berth(boathouse, [-583.9, -419.9], [-578.4, -422.1], "red"),
        berth(landing, [-589.5, -436.6], [-579.8, -438.5], "grey"),
        berth(last, [-592.6, -451.1], [-583.1, -452.6], "grey"),
      ],
      piles: [
        pile(first, 0.35, 4.6),
        pile(first, gapStart - 0.45, 3.7),
        pile(second, 1.1, 3.8, true),
        pile(second, 7.6, 3.8, true),
        pile(boathouse, 0.3, 5.2),
        pile(boathouse, 10, 3.6, true),
        pile(boathouse, 14.4, 4),
        pile(landing, 3.1, 3.8, true),
        pile(last, 0.6, 4),
        pile(last, 18.6, 4),
      ],
      pileRadius: 0.16,
      tender: {
        line: [
          [-578.2, -440.9],
          [-577.6, -437.9],
        ],
        halfWidth: 0.66,
      },
      boats: [moored(second, 6.5, 2.4, 8.6, 4), moored(boathouse, 5.4, 2.35, 7.2, 1)],
      wall: outlineBetween(tidalWater, [-516.7, -293.6], [-598.6, -516.7]),
    };
  }

  /**
   * Measure along and out from a line of moorings that runs downstream.
   * @returns {{angle: number, at: (along: number, out: number) => number[]}} The rotation about Y that turns +Z
   *   to face along the line, and the map position so many metres along it and out towards mid-river.
   */
  function createMooringLine([ax, az], [bx, bz]) {
    const length = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
    return {
      angle: Math.atan2(dx, dz),
      at: (along, out = 0) => [ax + dx * along - dz * out, az + dz * along + dx * out],
    };
  }

  /** Add a corner to an outline on its nearest edge. */
  function withCorner(outline, corner) {
    const distances = outline.map(
      (start, i) =>
        closestOnPolyline(...corner, [start, outline[(i + 1) % outline.length]]).distance,
    );
    const edge = distances.indexOf(Math.min(...distances));
    return [...outline.slice(0, edge + 1), corner, ...outline.slice(edge + 1)];
  }

  /** List a reach's edges as pairs of corners, leaving out the level cuts across the river at its ends. */
  function listBanks(reach) {
    return reach
      .map((start, i) => [start, reach[(i + 1) % reach.length]])
      .filter(([[, startZ], [, endZ]]) => startZ !== endZ || startZ > bounds.minZ + 1);
  }

  /** List the edges of a lower reach's banks and islands as pairs of corners, leaving out the cuts across the river. */
  function listMappedBanks({ water, cuts, islands }) {
    const edgesOf = (outline) =>
      outline.map((start, i) => [start, outline[(i + 1) % outline.length]]);
    const isBank = (_, i) => cuts.every(({ edge }) => edge !== i);
    return [...edgesOf(water).filter(isBank), ...islands.flatMap(edgesOf)];
  }

  /**
   * Describe Mallard Place's river wall and moorings.
   * @returns {{wall: number[][], pontoon: number[][], halfWidth: number, gangway: number[][], piles: object[],
   *   pileRadius: number}} The line of the wall; the pontoon's centre line, running upstream; the gangway from the pontoon to the
   *   bank; and the tall piles on the pontoon's landward side, each with x, z, height and the way along the pontoon.
   */
  function createMallardMoorings() {
    const { mallardPontoon, mallardGangway } = MAP_DATA.downstream;
    const pontoon = toPoints(mallardPontoon);
    const [pileGap, firstPile, pileOffset] = [19.2, 4, 1.16];
    return {
      wall: outlineBetween(downstreamWater, ...MALLARD_WALL_ENDS),
      pontoon,
      halfWidth: 0.95,
      gangway: toPoints(mallardGangway),
      piles: walkPolyline(pontoon, pileGap, firstPile).map(({ x, z, angle }) => ({
        x: x - Math.cos(angle) * pileOffset,
        z: z + Math.sin(angle) * pileOffset,
        angle,
        height: 5,
      })),
      pileRadius: 0.16,
    };
  }

  /** Test whether a point lies on Mallard Place's river wall. */
  const isMallardWall = (x, z) => closestOnPolyline(x, z, MALLARD_PLACE.wall).distance < 0.05;

  /** Test whether a point lies on the walled ends of the gardens downstream of Mallard Place. */
  const isGardenWall = (x, z) =>
    z < MALLARD_WALL_ENDS[1][1] && z > bounds.minZ && x < MALLARD_WALL_ENDS[1][0] + 0.05;

  /** Test whether a point lies on the walled river edge behind the boat test reach. */
  function isTestReachWall(x, z) {
    return closestOnPolyline(x, z, TEST_REACH.wall).distance < 0.05;
  }

  /** Describe a rectangle, given as its centre line and half its width, by its middle, direction and half sizes. */
  function describeRectangle({ line: [[ax, az], [bx, bz]], halfWidth }) {
    const length = Math.hypot(bx - ax, bz - az);
    return {
      x: (ax + bx) / 2,
      z: (az + bz) / 2,
      dirX: (bx - ax) / length,
      dirZ: (bz - az) / length,
      halfLength: length / 2,
      halfWidth,
    };
  }

  /** Metres between a point and a rectangle from describeRectangle, negative inside it. */
  function distanceToRectangle(x, z, rectangle) {
    const { dirX, dirZ } = rectangle;
    const [offX, offZ] = [x - rectangle.x, z - rectangle.z];
    const past = Math.abs(offX * dirX + offZ * dirZ) - rectangle.halfLength;
    const beside = Math.abs(offZ * dirX - offX * dirZ) - rectangle.halfWidth;
    if (past > 0 && beside > 0) return Math.sqrt(past * past + beside * beside);
    return Math.max(past, beside);
  }

  /** Find the unit direction out of or away from a rectangle from describeRectangle. */
  function wayOffRectangle(x, z, rectangle) {
    const { dirX, dirZ } = rectangle;
    const along = (x - rectangle.x) * dirX + (z - rectangle.z) * dirZ;
    const across = (z - rectangle.z) * dirX - (x - rectangle.x) * dirZ;
    const past = Math.abs(along) - rectangle.halfLength;
    const beside = Math.abs(across) - rectangle.halfWidth;
    const distance = Math.hypot(past, beside);
    const [ahead, aside] =
      past > 0 && beside > 0
        ? [past / distance, beside / distance]
        : past > beside
          ? [1, 0]
          : [0, 1];
    const [u, v] = [ahead * (along < 0 ? -1 : 1), aside * (across < 0 ? -1 : 1)];
    return { x: dirX * u - dirZ * v, z: dirZ * u + dirX * v };
  }

  /**
   * Find the room around a point among rectangles from describeRectangle.
   * @returns {{distance: number, x: number, z: number}} Metres to the nearest, infinite if there are none, and the way off it.
   */
  function roomAmong(rectangles, x, z) {
    let distance = Infinity;
    let nearest = null;
    for (const rectangle of rectangles) {
      const room = distanceToRectangle(x, z, rectangle);
      if (room < distance) [distance, nearest] = [room, rectangle];
    }
    return { distance, ...(nearest ? wayOffRectangle(x, z, nearest) : { x: 0, z: 0 }) };
  }

  /**
   * Find the room around a point among the moorings of the boat test reach. Their gap is too tight for the
   * metre-wide cells of the clearance field, so they are measured exactly instead of being drawn into it.
   * @returns {{distance: number, x: number, z: number}} Metres to the nearest pontoon, gangway or pile, and the way off it.
   */
  const testReachRoom = (x, z) => roomAmong(TEST_REACH_OBSTACLES, x, z);

  /** Metres between a point and the nearest quay that stands in the water of a reach past the weir's. */
  const quayRoom = (x, z) => roomAmong(QUAYS, x, z).distance;

  /**
   * Find the room around a point beside those quays, and whatever only the lifeboat has to keep off as well.
   * @returns {{distance: number, x: number, z: number}} Metres to the nearest edge, and the way off it.
   */
  const lifeboatStopRoom = (x, z) => roomAmong(LIFEBOAT_STOPS, x, z);

  /** Metres between a point and the nearer of the posts outside the barge lock. */
  const lockPostRoom = (x, z) =>
    Math.min(...LOCK_POSTS.places.map(([px, pz]) => Math.hypot(x - px, z - pz))) -
    LOCK_POSTS.halfWidth;

  /** Extend the tidal water into the point of the launch lock's mitre gate, which the map leaves out. */
  function reachLaunchGate(water) {
    const isSame = ([ax, az], [bx, bz]) => Math.hypot(ax - bx, az - bz) < 0.1;
    const ends = [water[water.length - 1], water[0]];
    const gate = MAP_DATA.lockGates
      .map(toPoints)
      .find(
        (points) =>
          points.length === 3 &&
          ends.every((end) => isSame(end, points[0]) || isSame(end, points[2])),
      );
    return [...water, gate[1]];
  }

  /**
   * Find which way a lock's wall runs from the heel of its tidal gate.
   * @returns {{along: number[], out: number[], isForward: boolean}} Unit directions upstream along the wall and out from
   *   the water into it, and whether the wall follows the heel in the outline or comes before it.
   */
  function wallFromHeel(outline, [first, meeting, last], heel) {
    const i = outline.findIndex((corner) => isSamePlace(corner, heel));
    const [before, after] = [outline.length - 1, 1].map(
      (step) => outline[(i + step) % outline.length],
    );
    const isForward = ![first, meeting, last].some((point) => isSamePlace(point, after));
    const next = isForward ? after : before;
    const length = Math.hypot(next[0] - heel[0], next[1] - heel[1]);
    const along = [(next[0] - heel[0]) / length, (next[1] - heel[1]) / length];
    const other = isSamePlace(first, heel) ? last : first;
    const side = Math.sign((heel[1] - other[1]) * along[0] - (heel[0] - other[0]) * along[1]);
    return { along, out: [-along[1] * side, along[0] * side], isForward };
  }

  /** Find the tidal gate that closes a lock. */
  function tidalGateOf(outline) {
    return tidalGates.find(([heel]) => outline.some((corner) => isSamePlace(corner, heel)));
  }

  /** Cut slots into a lock's walls beside its tidal gate, for the open leaves to fold back into. */
  function recessGates(outline) {
    const gate = tidalGateOf(outline);
    const { from, to, depth: slotDepth } = GATE_RECESS;
    return outline.flatMap((corner) => {
      if (![gate[0], gate[2]].some((heel) => isSamePlace(heel, corner))) return [corner];
      const { along, out, isForward } = wallFromHeel(outline, gate, corner);
      const slot = [
        [from, 0],
        [from, slotDepth],
        [to, slotDepth],
        [to, 0],
      ].map(([a, o]) => [0, 1].map((axis) => corner[axis] + along[axis] * a + out[axis] * o));
      return isForward ? [corner, ...slot] : [...slot.reverse(), corner];
    });
  }

  /** Find the directions along and into the wall that an open tidal gate's leaf folds back against. */
  const openLeafWall = (gate, heel) =>
    wallFromHeel(
      locks.find((outline) => tidalGateOf(outline) === gate),
      gate,
      heel,
    );

  /** Ease back any corner of the barge lock's outline that crowds the centre line between its open gates and its middle ones. */
  function widenPassage(outline) {
    const [start, end] = [tidalGateOf(outline), middleGate].map(([first, , last]) => [
      (first[0] + last[0]) / 2,
      (first[1] + last[1]) / 2,
    ]);
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const [dx, dz] = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
    return outline.map(([x, z]) => {
      const along = (x - start[0]) * dx + (z - start[1]) * dz;
      const across = (z - start[1]) * dx - (x - start[0]) * dz;
      if (along < 4 || along > length - 1 || Math.abs(across) >= PASSAGE_HALF_WIDTH) return [x, z];
      const push = Math.sign(across) * PASSAGE_HALF_WIDTH - across;
      return [x - dz * push, z + dx * push];
    });
  }

  /** Outline the part of the barge lock below its middle gates, which is open to the tide. */
  function lowerPartOf(barge) {
    const [north, meeting, south] = middleGate;
    return [...outlineBetween(barge, north, south), meeting];
  }

  /**
   * Divide the locks at the barge lock's middle gates, which are shut, into pools with their own water levels.
   * @returns {Array<{outline: number[][], level: number}>} The launch lock and lower barge lock, which are open to the
   *   tide, then the upper barge lock and the skiff lock.
   */
  function divideLocks() {
    const [launch, barge, skiff] = locks;
    const [north, meeting, south] = middleGate;
    return [
      { outline: launch, level: LEVELS.tidal },
      { outline: lowerPartOf(barge), level: LEVELS.tidal },
      { outline: [...outlineBetween(barge, south, north), meeting], level: LEVELS.lock },
      { outline: skiff, level: LEVELS.lock },
    ];
  }

  /** Tell whether the edge between two corners is closed by lock gates or open through them, rather than walled. */
  const isGateway = (a, b) =>
    lockGates.some((gate) =>
      [a, b].every((end) => gate.some((corner) => isSamePlace(corner, end))),
    );

  /** Tell whether a point is on or within a margin of the locks that are open to the tide. */
  const isNearTidalLock = (x, z, margin) =>
    tidalPoolRims.some(
      ({ rim, minX, maxX, minZ, maxZ }) =>
        x > minX - margin &&
        x < maxX + margin &&
        z > minZ - margin &&
        z < maxZ + margin &&
        (pointInPolygon(x, z, rim) || distanceToPolyline(x, z, rim) < margin),
    );

  /** Close the outlines of the lock pools that are open to the tide, and find the box around each. */
  function measureTidalPools() {
    return lockPools
      .filter(isTidalPool)
      .map(({ outline }) => ({ rim: [...outline, outline[0]], ...tiles.around(outline) }));
  }

  /** List the edges of the tidal river as pairs of corners, leaving out the open gates into the locks. */
  function listTidalShores() {
    const isAtOpenGate = (...ends) =>
      tidalGates.some((gate) =>
        ends.every((end) => gate.some((corner) => isSamePlace(corner, end))),
      );
    return tidalWater
      .map((start, i) => [start, tidalWater[(i + 1) % tidalWater.length]])
      .filter(([start, end]) => !isAtOpenGate(start, end));
  }

  /**
   * Measure how far a point is from the edge of the tidal water, for the look of the surface. Unlike clearance, which
   * ends at the locks, it carries on through their open gates. The still water of the locks counts as
   * well away from any edge, so that no froth gathers along their walls.
   * @returns {number} Metres of water around the point; negative on land.
   */
  function surfaceRoom(x, z) {
    if (!isNearTidalLock(x, z, 3)) return clearance(x, z);
    if (pointInPolygon(x, z, tidalWater))
      return Math.min(...tidalShores.map((shore) => distanceToPolyline(x, z, shore)));
    return isNearTidalLock(x, z, 1.5) ? STILL_WATER_ROOM : clearance(x, z);
  }

  /** List a closed outline's corners from one map position forward to another. */
  function outlineBetween(outline, from, to) {
    const nearest = ([px, pz]) =>
      outline.reduce(
        (best, [x, z], i) =>
          Math.hypot(x - px, z - pz) < Math.hypot(outline[best][0] - px, outline[best][1] - pz)
            ? i
            : best,
        0,
      );
    const [first, last] = [nearest(from), nearest(to)];
    const count = ((last - first + outline.length) % outline.length) + 1;
    return Array.from({ length: count }, (_, i) => outline[(first + i) % outline.length]);
  }

  /**
   * Outline the man-made ground around the locks, which is walled all round.
   * @returns {{main: number[][], spur: number[][], rollerSpur: number[][]}} The island between the barge and launch locks,
   *   the spur between the launch and skiff locks, and the one between the skiff lock and the rollers.
   */
  function createLockIslands() {
    const [launch, barge] = locks;
    return {
      main: [
        ...outlineBetween(tidalWater, [-385.9, -264.9], [-284.5, -160.2]),
        ...outlineBetween(launch, [-284.5, -160.2], [-234.2, -137]).slice(1, -1),
        ...outlineBetween(upperWater, [-234.2, -137], [-229.8, -152.9]),
        ...outlineBetween(barge, [-385.9, -264.9], [-229.8, -152.9]).slice(1, -1).reverse(),
      ],
      spur: [
        ...outlineBetween(tidalWater, [-287.7, -153.7], [-260.6, -136.4]),
        ...outlineBetween(upperWater, [-245.5, -129.5], [-237.5, -130.2]),
        ...outlineBetween(launch, [-237.5, -130.2], [-287.7, -153.7]).slice(1, -1),
      ],
      rollerSpur: [
        ...outlineBetween(tidalWater, [-261.1, -134.8], [-219.1, -108.6]),
        ...outlineBetween(upperWater, [-213, -109.1], [-246, -128]),
      ],
    };
  }

  /** Test whether a point lies on the low, unwalled stretch of the lock island's river edge. */
  function isLockIslandBank(x, z) {
    return closestOnPolyline(x, z, LOCK_ISLAND_BANK.edge).distance < 0.05;
  }

  /** Test whether a point lies on the walls either side of the barge lock's entrance. */
  const isLockEntranceWall = (x, z) =>
    [LOCK_ENTRANCE.islandWall, LOCK_ENTRANCE.hamQuay].some(
      (line) => closestOnPolyline(x, z, line).distance < 0.05,
    );

  /** Test whether a point lies on the walled edge of the man-made lock islands. */
  function isLockIslandEdge(x, z) {
    return (
      !isLockIslandBank(x, z) &&
      Object.values(LOCK_ISLANDS).some(
        (outline) => closestOnPolyline(x, z, [...outline, outline[0]]).distance < 0.05,
      )
    );
  }

  /** Find the world position of a point on the rollers from metres upstream and metres south of their origin. */
  function rollerPoint(along, across) {
    const {
      origin,
      direction: [dx, dz],
    } = ROLLERS;
    return [origin[0] + dx * along - dz * across, origin[1] + dz * along + dx * across];
  }

  /** Outline the rollers and their flanking walls between two distances along them. */
  function rollerOutline(from, to) {
    const { width: span, wallWidth } = ROLLERS;
    return [
      [from, -wallWidth],
      [to, -wallWidth],
      [to, span + wallWidth],
      [from, span + wallWidth],
    ].map(([along, across]) => rollerPoint(along, across));
  }

  /** Test whether a point lies on the rollers, or within a margin of them. */
  function isOnRollers(x, z, margin = 0) {
    const {
      origin,
      direction: [dx, dz],
      profile,
      width: span,
    } = ROLLERS;
    const along = (x - origin[0]) * dx + (z - origin[1]) * dz;
    const across = (z - origin[1]) * dx - (x - origin[0]) * dz;
    return (
      along > profile[0][0] - margin &&
      along < profile[profile.length - 1][0] + margin &&
      across > -margin &&
      across < span + margin
    );
  }

  /** Redraw the mapped water's edge along the foreshore's kerb. */
  function followFerryKerb(water) {
    const [first, last] = [FERRY_SLIP.shore[FERRY_SLIP.shore.length - 1], FERRY_SLIP.shore[0]];
    const indexOf = ([px, pz]) => water.findIndex(([x, z]) => Math.hypot(x - px, z - pz) < 0.1);
    return [
      ...water.slice(0, indexOf(first)),
      ...FERRY_SLIP.shore.slice().reverse(),
      ...water.slice(indexOf(last) + 1),
    ];
  }

  /** Sample the foreshore's inland edge about every two metres as [x, z, height]. */
  function sampleInlandEdge() {
    return FERRY_SLIP.inland.slice(1).flatMap(([bx, bz, bh], i) => {
      const [ax, az, ah] = FERRY_SLIP.inland[i];
      const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      return Array.from({ length: count + 1 }, (_, k) => [
        lerp(ax, bx, k / count),
        lerp(az, bz, k / count),
        lerp(ah, bh, k / count),
      ]);
    });
  }

  /**
   * Locate a point relative to the Ferry Road slipway.
   * @returns {{distance: number, along: number, length: number, halfWidth: number, height: number}} Metres
   *   from the centre line and down from the top, the whole length, and the slip's half width and height there.
   */
  function ferrySlipPosition(x, z) {
    const { centre, halfWidth } = FERRY_SLIP;
    const { distance, along } = closestOnPolyline(x, z, FERRY_SLIP_LINE);
    let [travelled, height] = [0, centre[0][2]];
    for (let i = 1; i < centre.length; i++) {
      const run = Math.hypot(centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]);
      if (along >= travelled)
        height = lerp(centre[i - 1][2], centre[i][2], clamp((along - travelled) / run, 0, 1));
      travelled += run;
    }
    return {
      distance,
      along,
      length: travelled,
      halfWidth: lerp(halfWidth.top, halfWidth.bottom, along / travelled),
      height,
    };
  }

  /**
   * Height of the ground on the Ferry Road foreshore, slipway included.
   * It falls away sharply beyond the kerb line, and carries on under level ground behind the retaining walls.
   */
  function ferryForeshoreHeight(x, z) {
    const { shore, kerbHeight, gangwayLanding } = FERRY_SLIP;
    const isAfloat = pointInPolygon(x, z, tidalWater);
    const toShore = closestOnPolyline(x, z, shore).distance * (isAfloat ? -1 : 1);
    const toInland = closestOnPolyline(x, z, FERRY_INLAND_LINE).distance;
    let [weights, heights] = [0, 0];
    for (const [sx, sz, height] of FERRY_INLAND_SAMPLES) {
      const weight = 1 / ((sx - x) ** 2 + (sz - z) ** 2 + 0.3) ** 2;
      weights += weight;
      heights += weight * height;
    }
    const slope = clamp(toShore, 0, 1e3) / (Math.max(toShore, 0) + toInland + 1e-3);
    const bumps =
      (Math.sin(x * 1.1 + z * 0.4) + Math.sin(z * 1.4 - x * 0.5)) * 0.16 * slope * (1 - slope);
    const bank = lerp(kerbHeight, heights / weights, slope) + bumps;
    const besideLanding = closestOnPolyline(x, z, [
      [gangwayLanding.x, gangwayLanding.z],
      gangwayLanding.inland,
    ]).distance;
    const mound = lerp(
      bank,
      Math.max(bank, gangwayLanding.height),
      1 - smoothstep(gangwayLanding.radius, gangwayLanding.reach, besideLanding),
    );
    const ground = lerp(-1.3, mound, smoothstep(-0.1, 0.45, toShore));
    const slip = ferrySlipPosition(x, z);
    return Math.min(
      LEVELS.ground - 0.03,
      lerp(slip.height, ground, smoothstep(slip.halfWidth, slip.halfWidth + 1.7, slip.distance)),
    );
  }

  /**
   * Locate a point relative to the lifeboat station's slipway.
   * @returns {{along: number, across: number, length: number, height: number}} Metres down from the
   *   top, metres from the centre line, the slipway's length, and the ramp's height at that point.
   */
  function slipwayPosition(x, z) {
    const { top, bottom, topHeight, bottomHeight } = SLIPWAY;
    const length = Math.hypot(bottom[0] - top[0], bottom[1] - top[1]);
    const dirX = (bottom[0] - top[0]) / length;
    const dirZ = (bottom[1] - top[1]) / length;
    const along = (x - top[0]) * dirX + (z - top[1]) * dirZ;
    const across = (x - top[0]) * dirZ - (z - top[1]) * dirX;
    return {
      along,
      across,
      length,
      height: lerp(topHeight, bottomHeight, clamp(along / length, 0, 1)),
    };
  }

  /** Test whether a point lies on the slipway, or within a margin of it. */
  function isOnSlipway(x, z, margin = 0) {
    const { along, across, length } = slipwayPosition(x, z);
    return (
      along > -margin && along < length + margin && Math.abs(across) < SLIPWAY.width / 2 + margin
    );
  }

  /** Bring the upper river's outline up to the low end of the weir, in place of the strip of bank that is mapped behind it. */
  function openToWeir(outline) {
    const [start, bend, end] = toPoints(MAP_DATA.weir).slice(-3);
    const from = outline.findIndex(([x, z]) => Math.hypot(x - 116.2, z - 103.8) < 0.1);
    const to = outline.findIndex(
      (point) => Math.hypot(point[0] - start[0], point[1] - start[1]) < 0.1,
    );
    return [...outline.slice(0, from + 1), end, bend, ...outline.slice(to)];
  }

  /** Draw every body of water in white, for cutting holes in the ground. */
  function createWaterMask() {
    const scale = 2;
    const { canvas, context, trace } = createSheet(bounds, scale);
    context.fillStyle = context.strokeStyle = "#fff";
    for (const polygon of [tidalWater, upperWater, ...locks]) {
      trace(polygon);
      context.closePath();
      context.fill();
    }
    trace(weir);
    context.lineWidth = 2;
    context.stroke();
    trace([SLIPWAY.top, SLIPWAY.bottom]);
    context.lineWidth = SLIPWAY.width * scale;
    context.stroke();
    trace(ferrySlipMouth());
    context.lineWidth = FERRY_SLIP.halfWidth.bottom * 2 * scale;
    context.stroke();
    return canvas;
  }

  /** Points along a moored boat's centre line, from stern to bow. */
  const hullPoints = ({ x, z, angle, length }) =>
    [-0.45, -0.22, 0, 0.22, 0.45].map((t) => [
      x + Math.sin(angle) * length * t,
      z + Math.cos(angle) * length * t,
    ]);

  /** Test whether a boat lies alongside its pontoon, clear of the others, the raised gangways and boats already moored. */
  function isMooringFree(boat, pontoon, boats) {
    const gangways = [
      [WHARF_GANGWAY.corner, WHARF_GANGWAY.pontoon],
      [ISLAND_GANGWAY.bank, ISLAND_GANGWAY.pile, ISLAND_GANGWAY.pontoon],
    ];
    return hullPoints(boat).every(
      ([x, z]) =>
        closestOnPolyline(x, z, pontoon).distance < 3.8 &&
        piers.every((pier) => closestOnPolyline(x, z, pier).distance > 2.1) &&
        gangways.every((gangway) => closestOnPolyline(x, z, gangway).distance > 3) &&
        boats.every((other) =>
          hullPoints(other).every(([ox, oz]) => Math.hypot(ox - x, oz - z) > 2.4),
        ),
    );
  }

  /** Lay out cruisers moored either side of the two long pontoons. */
  function placeMooredBoats() {
    const random = seededRandom(7);
    const boats = [];
    for (const pier of piers) {
      const length = pier
        .slice(1)
        .reduce((sum, p, i) => sum + Math.hypot(p[0] - pier[i][0], p[1] - pier[i][1]), 0);
      if (length < 90) continue;
      for (const side of [-1, 1]) {
        for (const spot of walkPolyline(pier, 9.5, 6 + random() * 3)) {
          if (random() < 0.22 || spot.runLength < MIN_MOORING_RUN) continue;
          const boatLength = 5.5 + random() * 3;
          const offset = side * (2.6 + (boatLength - 5.5) * 0.12);
          const boat = {
            x: spot.x + Math.cos(spot.angle) * offset,
            z: spot.z - Math.sin(spot.angle) * offset,
            angle: spot.angle + (random() < 0.5 ? Math.PI : 0),
            length: boatLength,
            level: LEVELS.tidal,
            style: Math.floor(random() * 4),
          };
          if (isMooringFree(boat, pier, boats)) boats.push(boat);
        }
      }
    }
    return [...boats, ...CRUISERS_AT_LOCKS, ...TEST_REACH.boats];
  }

  const mooredBoats = placeMooredBoats();

  /** Moor a narrowboat in the roomiest gap between the cruisers along each of the two long pontoons. */
  function placeNarrowboats() {
    const [length, offset] = [14.2, 2.45];
    const liveries = [
      { color: 0x1f4030, roof: 0x8f2f2a },
      { color: 0x223a63, roof: 0x6b1d22 },
    ];
    const roomRound = (boat) =>
      Math.min(
        ...mooredBoats.flatMap((other) =>
          hullPoints(other).flatMap(([ox, oz]) =>
            hullPoints(boat).map(([x, z]) => Math.hypot(ox - x, oz - z)),
          ),
        ),
      );
    return piers
      .filter((pier) => walkPolyline(pier, 90).length > 1)
      .flatMap((pier, i) => {
        const [roomiest] = [-1, 1]
          .flatMap((side) =>
            walkPolyline(pier, 1, length / 2 + 1).map(({ x, z, angle }) => ({
              x: x + Math.cos(angle) * offset * side,
              z: z - Math.sin(angle) * offset * side,
              angle,
              length,
              kind: "narrowboat",
              ...liveries[i % liveries.length],
            })),
          )
          .filter((boat) => isMooringFree(boat, pier, mooredBoats))
          .map((boat) => ({ boat, room: roomRound(boat) }))
          .toSorted((a, b) => b.room - a.room);
        return roomiest ? [roomiest.boat] : [];
      });
  }

  const mooredNarrowboats = placeNarrowboats();

  /** Outline the tower and trestle that carry the suspension footbridge near the far bank; the near tower stands on the kerb. */
  function farBridgeSupport() {
    const [[ax, az], [bx, bz]] = toPoints(MAP_DATA.suspensionBridge);
    const length = Math.hypot(bx - ax, bz - az);
    const at = (along) => [lerp(ax, bx, along / length), lerp(az, bz, along / length)];
    return [at(length - 14), at(length)];
  }

  /** The centre line of the Ferry Road slip where it is shallow enough for a boat to nose up to it. */
  function ferrySlipMouth() {
    const [, bend, waterline, bottom] = FERRY_SLIP_LINE;
    const reach = 0.08;
    return [
      [lerp(waterline[0], bend[0], reach), lerp(waterline[1], bend[1], reach)],
      waterline,
      bottom,
    ];
  }

  /** Fill outlines on a sheet for measuring clearance: with white for water or black for what stands in it. */
  function fillOutlines({ context, trace }, outlines, color) {
    context.fillStyle = color;
    for (const outline of outlines) {
      trace(outline);
      context.fill();
    }
  }

  /** Draw the water of the weir's reach, apart from its locks. */
  const drawWeirWater = (sheet) => fillOutlines(sheet, [tidalWater, downstreamWater], "#fff");

  /** Draw all the tidal water there is, with the islands of the reaches further down. */
  function drawAllWater(sheet) {
    drawWeirWater(sheet);
    fillOutlines(sheet, [...lowerReaches.map(({ map }) => map.water), beyondWater], "#fff");
    fillOutlines(sheet, lowerIslands, "#000");
  }

  /** Draw the tidal water as it would be if some reaches were all there are past the weir's. */
  function drawWaterAsIf(shownReaches, sheet) {
    const maps = [
      ...shownReaches.map(({ map }) => map),
      shownReaches[shownReaches.length - 1].map.stub,
    ];
    drawWeirWater(sheet);
    fillOutlines(
      sheet,
      maps.map(({ water }) => water),
      "#fff",
    );
    fillOutlines(
      sheet,
      maps.flatMap(({ islands }) => islands),
      "#000",
    );
  }

  /** Draw whatever stands in the way of a boat in the weir's reach. */
  function drawWeirObstacles({ context, trace, square }) {
    context.strokeStyle = "#000";
    context.lineWidth = 2.4;
    for (const pier of [
      ...piers,
      ...downstreamPiers,
      MALLARD_PLACE.pontoon,
      MALLARD_PLACE.gangway,
    ]) {
      trace(pier);
      context.stroke();
    }
    for (const sloping of [
      [WHARF_GANGWAY.pile, WHARF_GANGWAY.pontoon],
      BOATHOUSE_GANGWAY.foot,
      ISLAND_GANGWAY.foot,
    ]) {
      trace(sloping);
      context.stroke();
    }
    context.fillStyle = "#000";
    for (const place of [ISLAND_GANGWAY.gate, ISLAND_GANGWAY.pile]) square(place, 0.8);
    for (const boat of [...mooredBoats, ...mooredNarrowboats]) {
      const dx = (Math.sin(boat.angle) * boat.length) / 2;
      const dz = (Math.cos(boat.angle) * boat.length) / 2;
      trace([
        [boat.x - dx, boat.z - dz],
        [boat.x + dx, boat.z + dz],
      ]);
      context.stroke();
    }
    context.lineWidth = LOCK_ISLAND_BANK.timbersOut * 2 + LOCK_ISLAND_BANK.timberWidth;
    trace(LOCK_ISLAND_BANK.edge);
    context.stroke();
    context.lineWidth = 7;
    trace(weir);
    context.stroke();
    context.lineWidth = 4.6;
    trace(farBridgeSupport());
    context.stroke();
    context.fillStyle = "#000";
    trace(rollerOutline(ROLLERS.awashFrom, 0));
    context.fill();
    context.strokeStyle = "#fff";
    context.lineWidth = FERRY_SLIP.halfWidth.bottom * 2 - 1;
    trace(ferrySlipMouth());
    context.stroke();
  }

  /** Draw whatever stands in the way of a boat in every reach: mapped piers, and anything else that a reach describes. */
  function drawAllObstacles(sheet, shownReaches = lowerReaches) {
    const { context, trace } = sheet;
    drawWeirObstacles(sheet);
    for (const { map, drawObstacles } of shownReaches) {
      context.strokeStyle = context.fillStyle = "#000";
      context.lineWidth = 2.4;
      for (const pier of map.piers) {
        trace(pier);
        if (pier.length > 3 && isSamePlace(pier[0], pier[pier.length - 1])) context.fill();
        context.stroke();
      }
      drawObstacles?.(sheet);
    }
  }

  /** Describe the water of the weir's reach by the next one down, if there is one, for correcting its clearance there. */
  function describeWeirJoin() {
    const [next] = lowerReaches;
    if (!next) return undefined;
    const { points } = next.map.cuts.find(({ direction }) => direction === "upstream");
    const { minX, maxX } = tiles.grow(tiles.around(points), JOIN_REACH);
    return {
      area: {
        minX: Math.floor(minX),
        maxX: Math.ceil(maxX),
        minZ: bounds.minZ,
        maxZ: bounds.minZ + JOIN_REACH,
      },
      drawWater: drawAllWater,
      drawObstacles: drawAllObstacles,
    };
  }

  /**
   * Describe the reaches for measuring their clearance. The weir's is measured without its neighbours, so that nothing added
   * further down can change it, but for its water by the next reach, and keeps every tile. Everywhere south of its downstream
   * edge is its own.
   */
  const listMeasuredReaches = () => [
    {
      id: "weir",
      area: bounds,
      answersFor: { minX: -Infinity, maxX: Infinity, minZ: bounds.minZ, maxZ: Infinity },
      tiles: tiles.covering(bounds),
      drawWater: drawWeirWater,
      drawObstacles: drawWeirObstacles,
      join: describeWeirJoin(),
    },
    ...lowerReaches.map((reach) => ({
      id: reach.id,
      area: tiles.grow(reach.bounds, APRON),
      answersFor: reach.bounds,
      tiles: tiles.neededIn(reach.bounds, { waters: tidalWaters }),
      drawWater: drawAllWater,
      drawObstacles: drawAllObstacles,
    })),
  ];

  const measuredReaches = listMeasuredReaches();
  const coarseAreas = [bounds, ...lowerReaches.map((reach) => reach.bounds), beyondArea];

  /** Check whether a pre-baked coarse grid matches the live coarse drawing fingerprint. */
  function createCoarseClearance() {
    if (!lowerReaches.length) return null;
    const coarseArea = WeirPool.clearanceField.coarseAreaOf(coarseAreas);
    const bakedFields = WeirPool.bakedFields;
    const manifest = WeirPool.BAKED_MANIFEST;
    const baked = WeirPool.BAKED_FIELDS?.coarse;
    if (
      bakedFields &&
      manifest &&
      baked &&
      baked.format === bakedFields.FORMAT &&
      baked.bakeId === manifest.bakeId
    ) {
      const liveFp = bakedFields.fingerprintDrawing(
        coarseArea,
        1 / WeirPool.clearanceField.COARSE_CELL,
        drawAllWater,
        null,
        { kind: "coarse" },
      );
      if (baked.fingerprint === liveFp && manifest.coarseFingerprint === liveFp) {
        const values = bakedFields.decodeClearance(
          baked.data,
          coarseArea.columns,
          coarseArea.rows,
          WeirPool.clearanceField.COARSE_CELL,
        );
        bakedFields.recordSource("coarse", "clearance", "baked");
        return WeirPool.clearanceField.measureCoarsely(coarseAreas, drawAllWater, values);
      }
    }
    const reader = measureCoarsely(coarseAreas, drawAllWater);
    bakedFields?.recordSource("coarse", "clearance", baked ? "worked out (stale)" : "worked out");
    return reader;
  }

  /** Pre-validate weir's clearance fingerprint before clearanceField.create runs so boot uses baked weir immediately. */
  if (WeirPool.bakedFields) {
    const weirDesc = measuredReaches[0];
    WeirPool.bakedFields.scanManifest([weirDesc], () => ({}));
  }
  const clearanceField = WeirPool.clearanceField.create(measuredReaches, { eagerIds: ["weir"] });
  /** Rough clearance for places without a tile. With only the weir's reach there are none short of its downstream edge. */
  const clearanceInland = createCoarseClearance();
  const asLastCache = new Map();
  /** Reaches whose clearance, current, GPU fieldTiles, and tidal water surface are all ready for simulation. */
  const simulatedReaches = new Set(["weir"]);

  /** Build bidirectional per-cut soft barrier descriptors so dynamics holds the boat out of any unready reach in either direction. */
  const cutBarriers = lowerReaches.flatMap((reach, index) => {
    const cut = reach.map.cuts.find(({ direction }) => direction === "upstream");
    const desc = describeLimit(cut.points);
    const midX = (cut.points[0][0] + cut.points[1][0]) / 2;
    const midZ = (cut.points[0][1] + cut.points[1][1]) / 2;
    const centerX = (reach.bounds.minX + reach.bounds.maxX) / 2;
    const centerZ = (reach.bounds.minZ + reach.bounds.maxZ) / 2;
    const dot = (centerX - midX) * desc.upstream.x + (centerZ - midZ) * desc.upstream.z;
    const awayUpstream = dot > 0 ? { x: -desc.upstream.x, z: -desc.upstream.z } : desc.upstream;
    const awayDownstream = { x: -awayUpstream.x, z: -awayUpstream.z };
    const upstreamId = index === 0 ? "weir" : lowerReaches[index - 1].id;
    return [
      {
        id: reach.id,
        start: desc.start,
        length: desc.length,
        along: desc.along,
        away: awayUpstream,
      },
      {
        id: upstreamId,
        start: desc.start,
        length: desc.length,
        along: desc.along,
        away: awayDownstream,
      },
    ];
  });

  /**
   * Measure distance to the upstream cut of any unready lower reach so the boat cannot enter water without clearance/current.
   * @param {number} x Map X.
   * @param {number} z Map Z.
   * @returns {{distance: number, away: {x: number, z: number}|null}} Distance short of the nearest unready cut, or Infinity.
   */
  function barrierAt(x, z) {
    let bestDistance = Infinity;
    let bestAway = null;
    for (const barrier of cutBarriers) {
      if (simulatedReaches.has(barrier.id)) continue;
      const dx = x - barrier.start.x;
      const dz = z - barrier.start.z;
      const room = dx * barrier.away.x + dz * barrier.away.z;
      if (Math.abs(room) > LIMIT_COUNTS_WITHIN) continue;
      const across = dx * barrier.along.x + dz * barrier.along.z;
      const beside = Math.max(-across, across - barrier.length, 0);
      if (Math.hypot(room, beside) > LIMIT_COUNTS_WITHIN) continue;
      const buffered = room - 8;
      if (buffered < bestDistance) {
        bestDistance = buffered;
        bestAway = barrier.away;
      }
    }
    return { distance: bestDistance, away: bestAway };
  }

  /** Ensure a reach's clearance tiles are loaded (decoding baked tiles if valid, otherwise measuring at runtime). */
  const ensureReach = (id) => clearanceField.ensure(id);

  /** Release a lower reach's clearance tiles, simulation readiness, and cached as-last planting clearance on eviction. */
  function releaseReach(id) {
    if (id !== "weir") simulatedReaches.delete(id);
    clearanceField.release(id);
    asLastCache.delete(id);
  }

  /** Mark whether a reach's full simulation state (clearance, current, GPU fieldTiles, tidal surface) is ready. */
  function setReachSimulated(id, isReady) {
    if (id === "weir") return;
    if (isReady) simulatedReaches.add(id);
    else simulatedReaches.delete(id);
  }

  /** Tell whether a reach's full simulation state (clearance, current, and GPU water field) is currently ready. */
  const isReachReady = (id) => simulatedReaches.has(id);

  /** Convert degrees of latitude and longitude to a map position. */
  function fromLatLon(lat, lon) {
    const { originLat, originLon, metresPerLat, metresPerLon } = MAP_DATA.projection;
    return { x: (lon - originLon) * metresPerLon, z: (originLat - lat) * metresPerLat };
  }

  /** Convert a map position to degrees of latitude and longitude. */
  function toLatLon(x, z) {
    const { originLat, originLon, metresPerLat, metresPerLon } = MAP_DATA.projection;
    return { lat: originLat - z / metresPerLat, lon: originLon + x / metresPerLon };
  }

  /** Find the length and directions of the line that the lifeboat may not pass, given from the left bank to the right. */
  function describeLimit([[ax, az], [bx, bz]]) {
    const length = Math.hypot(bx - ax, bz - az);
    const along = { x: (bx - ax) / length, z: (bz - az) / length };
    return { start: { x: ax, z: az }, length, along, upstream: { x: -along.z, z: along.x } };
  }

  /**
   * Measure how far a point is short of the line that the lifeboat may not pass. The line only counts near its own stretch
   * of the river, which may double back past it further up.
   * @returns {number} Metres short of the line, negative past it; infinite where the line does not count.
   */
  function limitRoom(x, z) {
    const { start, length, along, upstream } = LIMIT_LINE;
    const [dx, dz] = [x - start.x, z - start.z];
    const room = dx * upstream.x + dz * upstream.z;
    if (Math.abs(room) > LIMIT_COUNTS_WITHIN) return Infinity;
    const across = dx * along.x + dz * along.z;
    const beside = Math.max(-across, across - length, 0);
    return Math.hypot(room, beside) > LIMIT_COUNTS_WITHIN ? Infinity : room;
  }

  /** Test whether a point lies in one of the reaches, and short of the line that the lifeboat may not pass. */
  const isOnMap = (x, z) => reaches.at(x, z) !== undefined && limitRoom(x, z) > 0;

  /** Tell whether a point is in the river past the last reach, or near it. */
  const isByBeyondWater = (x, z) =>
    x > beyondArea.minX && x < beyondArea.maxX && z > beyondArea.minZ && z < beyondArea.maxZ;

  /** Square of the distance from a point to a stretch of bank, in metres. */
  function squareToBank(x, z, [[ax, az], [bx, bz]]) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
  }

  /**
   * List the stretches of bank past the last reach that may be the nearest to a point, out of all of them, which are too many to
   * search each time. They are found once for each square of the map that is asked about.
   */
  function banksNear(x, z) {
    const [column, row] = [Math.floor(x / BANK_SQUARE), Math.floor(z / BANK_SQUARE)];
    const square = `${column},${row}`;
    if (!banksBySquare.has(square)) {
      const middle = [(column + 0.5) * BANK_SQUARE, (row + 0.5) * BANK_SQUARE];
      const distances = lowerBanks.map((bank) => Math.sqrt(squareToBank(...middle, bank)));
      const furthest = Math.min(...distances) + BANK_SQUARE * Math.SQRT2 + 1;
      banksBySquare.set(
        square,
        lowerBanks.filter((_, i) => distances[i] <= furthest),
      );
    }
    return banksBySquare.get(square);
  }

  /** Metres of water around a point past the downstream edge of the modelled area; negative on land. */
  function clearanceBeyond(x, z) {
    let nearest = Infinity;
    for (const bank of banksNear(x, z)) nearest = Math.min(nearest, squareToBank(x, z, bank));
    const isAfloat =
      pointInPolygon(x, z, beyondWater) &&
      !lowerIslands.some((island) => pointInPolygon(x, z, island));
    return Math.sqrt(nearest) * (isAfloat ? 1 : -1);
  }

  /** Metres of open tidal water around a point; negative on land or inside an obstacle. */
  function clearance(x, z) {
    const room = clearanceField.at(x, z);
    if (room !== undefined) return room;
    return clearanceInland && !isByBeyondWater(x, z)
      ? clearanceInland(x, z)
      : clearanceBeyond(x, z);
  }

  /** Describe the as-if-last clearance area and callbacks for a reach (null for the last reach). */
  function describeAsLast(id) {
    const place = lowerReaches.findIndex((each) => each.id === id);
    const [reach, next] = lowerReaches.slice(place);
    if (!next) return null;
    const shownReaches = lowerReaches.slice(0, place + 1);
    const nearNext = tiles.overlapOf(reach.bounds, tiles.grow(next.bounds, tiles.SIZE));
    return {
      id,
      area: tiles.grow(nearNext, APRON),
      answersFor: nearNext,
      tiles: tiles.covering(nearNext),
      drawWater: (sheet) => drawWaterAsIf(shownReaches, sheet),
      drawObstacles: (sheet) => drawAllObstacles(sheet, shownReaches),
    };
  }

  /**
   * Find the clearance about a reach as it would be were the reach the last one. Where plants grow goes by this, so that those of a
   * reach stay as they are when another is added past it. Uses pre-baked tiles when valid.
   * @param {string} id The reach's name.
   * @returns {(x: number, z: number) => number} As clearance, for positions in the reach.
   */
  function clearanceAsLast(id) {
    if (asLastCache.has(id)) return asLastCache.get(id);
    const desc = describeAsLast(id);
    if (!desc) return clearance;
    const bakedFields = WeirPool.bakedFields;
    const manifest = WeirPool.BAKED_MANIFEST;
    const baked = WeirPool.BAKED_FIELDS?.[id];
    let field = null;
    if (
      bakedFields &&
      manifest &&
      baked &&
      baked.asLast &&
      baked.format === bakedFields.FORMAT &&
      baked.bakeId === manifest.bakeId
    ) {
      const liveFp = bakedFields.fingerprintDrawing(
        desc.area,
        1,
        desc.drawWater,
        desc.drawObstacles,
        {
          id,
          kind: "asLast",
          answersFor: desc.answersFor,
          tiles: desc.tiles,
        },
      );
      if (baked.fingerprints?.asLast === liveFp && manifest.reaches?.[id]?.asLast === liveFp) {
        const span = tiles.SIZE + 2;
        const { columns, rows, minX, minZ, tiles: encoded } = baked.asLast;
        field = WeirPool.createTiledField(1);
        field.addTiles(
          id,
          { area: desc.answersFor, columns, rows, minX, minZ },
          encoded.map(([col, row, text]) => [
            col,
            row,
            bakedFields.decodeClearance(text, span, span, 1),
          ]),
        );
      }
    }
    const at = field ? field.read : WeirPool.clearanceField.create([desc]).at;
    const reader = (x, z) => at(x, z) ?? clearance(x, z);
    asLastCache.set(id, reader);
    return reader;
  }

  /** Unit direction in which open water clearance increases fastest. */
  function clearanceDirection(x, z) {
    const dx = clearance(x + 1, z) - clearance(x - 1, z);
    const dz = clearance(x, z + 1) - clearance(x, z - 1);
    const length = Math.hypot(dx, dz) || 1;
    return { x: dx / length, z: dz / length };
  }

  const weirLength = closestOnPolyline(...weir[weir.length - 1], weir).along;

  /** How hard the weir discharges at a distance along it: gates and the sluice run strongest. */
  function weirStrength(along) {
    const spillway = 1 - smoothstep(98, 106, along);
    const gates =
      smoothstep(98, 106, along) * (1 - smoothstep(weirLength - 46, weirLength - 38, along));
    const sluice = smoothstep(weirLength - 38, weirLength - 22, along);
    return spillway * 0.62 + gates * 0.85 + sluice;
  }

  /**
   * Describe the turbulence the weir causes at a point.
   * @returns {{foam: number, chop: number, flowX: number, flowZ: number}} White water amount,
   *   wave height multiplier and the surface current of the weir's jets in metres per second, all at the usual flow.
   */
  function turbulence(x, z) {
    const { distance, along, dirX, dirZ } = closestOnPolyline(x, z, weir);
    const strength = weirStrength(along);
    const streaks = 0.5 + 0.5 * Math.sin(along * 0.33 + Math.sin(along * 0.11) * 2.4);
    const reach = 5 + strength * (7 + 17 * streaks);
    const foam = strength * Math.exp(-((distance / reach) ** 1.5)) * 1.25;
    const near = Math.exp(-distance / 34);
    return {
      foam: clamp(foam, 0, 1),
      chop: 1 + near * 3.6 * (0.45 + strength * 0.55),
      flowX: -dirZ * 2.6 * (0.4 + strength) * near,
      flowZ: dirX * 2.6 * (0.4 + strength) * near,
    };
  }

  /** Bake turbulence into a coarse grid shared by the water shader and the boat physics. */
  function createTurbulenceField() {
    const area = { minX: -480, minZ: -340, width: 624, depth: 472, cell: 2 };
    const columns = area.width / area.cell;
    const rows = area.depth / area.cell;
    const values = new Float32Array(columns * rows * 4);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const t = turbulence(area.minX + (c + 0.5) * area.cell, area.minZ + (r + 0.5) * area.cell);
        values.set([t.foam, t.chop, t.flowX, t.flowZ], (r * columns + c) * 4);
      }
    }
    return { ...area, columns, rows, values };
  }

  const turbulenceField = createTurbulenceField();

  /** Height of the tidal water surface, matching the vertex shader in water.js. */
  function waveHeight(x, z, time, chop) {
    let height = 0;
    for (const wave of WAVES)
      height += Math.sin(x * wave.x + z * wave.z + time * wave.speed) * wave.height;
    return height * chop;
  }

  return {
    LEVELS,
    BANK_PROFILES,
    SLIPWAY,
    FERRY_SLIP,
    ferryForeshore,
    ROLLERS,
    LOCK_ISLANDS,
    LOCK_ISLAND_BANK,
    LOCK_ISLAND_PONTOON,
    TEST_REACH,
    WHARF_GANGWAY,
    BOATHOUSE_GANGWAY,
    ISLAND_GANGWAY,
    WAVES,
    tidalWater,
    downstreamWater,
    beyondWater,
    beyondCut,
    tidalWaters,
    DOWNSTREAM_SEAM,
    MALLARD_PLACE,
    isMallardWall,
    isGardenWall,
    upperWater,
    mappedUpperWater,
    WEIR_STEPS,
    locks,
    lockPools,
    tidalChambers,
    tidalShores,
    cruisersAtLocks: CRUISERS_AT_LOCKS,
    lockGates,
    tidalGates,
    GATE_RECESS,
    openLeafWall,
    isGateway,
    isNearTidalLock,
    surfaceRoom,
    weir,
    weirLength,
    weirStrength,
    piers,
    downstreamPiers,
    mooredBoats,
    mooredNarrowboats,
    takeRaster: clearanceField.takeRaster,
    clearanceTileAt: clearanceField.tileAt,
    ensureReach,
    releaseReach,
    setReachSimulated,
    isReachReady,
    barrierAt,
    bakingInfo: {
      measuredReaches,
      coarseAreas,
      drawAllWater,
      describeAsLast,
      exportClearance: clearanceField.exportPart,
      testReachObstacles: TEST_REACH_OBSTACLES,
    },
    turbulenceField,
    createWaterMask,
    slipwayPosition,
    isOnSlipway,
    isOnRollers,
    isLockIslandEdge,
    isLockIslandBank,
    isTestReachWall,
    testReachRoom,
    quayRoom,
    lifeboatStopRoom,
    LOCK_ENTRANCE,
    isLockEntranceWall,
    LOCK_POSTS,
    lockPostRoom,
    rollerPoint,
    rollerOutline,
    ferrySlipPosition,
    ferryForeshoreHeight,
    fromLatLon,
    toLatLon,
    isOnMap,
    limitRoom,
    /** The unit direction back upstream from the line that the lifeboat may not pass. */
    wayOffLimit: LIMIT_LINE.upstream,
    clearance,
    clearanceAsLast,
    clearanceDirection,
    turbulence,
    waveHeight,
  };
})();
