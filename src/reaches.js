/*
 * The reaches that the river is described in, each a rectangle of the map. They are listed before the world is built, so
 * nothing here may depend on it.
 */
WeirPool.reaches = (() => {
  const { toPoints } = WeirPool.util;
  const listed = [];

  /**
   * Turn the flat lists of points in a reach's map data, or in the stub past its end, into [x, z] pairs. What only scenery
   * needs is left out.
   */
  const readMap = ({
    water,
    cuts,
    islands,
    centreLine = [],
    piers = [],
    bridges = [],
    woods = [],
    lakes = [],
    stub,
  }) => ({
    water: toPoints(water),
    cuts: cuts.map((cut) => ({ ...cut, points: toPoints(cut.points) })),
    islands: islands.map(({ points }) => toPoints(points)),
    centreLine: toPoints(centreLine),
    piers: piers.map(toPoints),
    bridges: bridges.map((bridge) => ({ ...bridge, points: toPoints(bridge.points) })),
    woods: woods.map(toPoints),
    lakes: lakes.map(({ points }) => toPoints(points)),
    stub: stub && readMap(stub),
  });

  /**
   * Add a reach to the river. Those past the weir's are added in order downstream, and each needs its map data from
   * src/map-data/ to be loaded first: a reach without it is left out, and so are any past it, so the river stops short of there.
   * The data is described in tools/build_reach_data.py, and is kept with the reach as its map, with points as [x, z] pairs.
   * @param {object} reach What it consists of.
   * @param {string} reach.id A short name, unlike any other reach's.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [reach.bounds] The rectangle it covers, in metres, if
   *   not as in its map data.
   * @param {number[][]} reach.limit The ends of a line across the river near the reach's downstream end, the left bank's first
   *   when facing downstream. The lifeboat may not pass it while this is the last reach.
   * @param {number[][]} [reach.course] The middle of the channel that craft take through a reach past the weir's, running
   *   downstream, if not the centre line in its map data.
   * @param {number[][]} [reach.onward] The middle of the channel that craft take past the reach's downstream end, as far as where
   *   they come and go while this is the last reach: further than anyone at the limit would notice them.
   * @param {(pier: number[][]) => boolean} [reach.isPierLeftOut] Tells whether a mapped pier is left out, being one that nothing
   *   is drawn for, so that it stands in no one's way.
   * @param {number[][]} [reach.narrows] Places on the course or past it, such as a bridge's arch, where the passenger boat leaves her
   *   lane for the middle of the channel.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [reach.chartArea] What the minimap may show of the reach and
   *   around it, if not a wide margin on every side.
   * @param {(sheet: object) => void} [reach.drawObstacles] Draws in black whatever stands in its water besides mapped piers, on
   *   a sheet from src/clearance-field.js.
   * @param {() => Array<{line: number[][], halfWidth: number}>} [reach.listQuays] Lists rectangles, as their centre lines and half their
   *   widths, that stand in the water and that no boat can pass through. The current and plants take no notice of them.
   * @param {() => Array<{line: number[][], halfWidth: number}>} [reach.listLifeboatStops] Lists more that stop only the lifeboat, as
   *   smaller craft are drawn up on them.
   */
  WeirPool.defineReach = (reach) => {
    const data = WeirPool.REACH_DATA?.[reach.id];
    if (!data) {
      if (reach.bounds) listed.push(reach);
      return;
    }
    const map = readMap(data);
    const { neighbour } = map.cuts.find(({ direction }) => direction === "upstream");
    if (!listed.some(({ id }) => id === neighbour)) return;
    const piers = map.piers.filter((pier) => !reach.isPierLeftOut?.(pier));
    listed.push({ bounds: data.bounds, map: { ...map, piers }, course: map.centreLine, ...reach });
  };

  /** Tell whether a reach holds a position. The edge between two belongs to the one further east or south, as with tiles. */
  const isIn = ({ bounds: { minX, maxX, minZ, maxZ } }, x, z) =>
    x >= minX && x < maxX && z >= minZ && z < maxZ;

  return {
    /** List every reach, in the order they were defined. */
    all: () => [...listed],
    /** Find a reach by its id, or undefined if there is none. */
    find: (id) => listed.find((reach) => reach.id === id),
    /** Find the reach that holds a map position, or undefined if none does. */
    at: (x, z) => listed.find((reach) => isIn(reach, x, z)),
  };
})();

WeirPool.defineReach({
  id: "weir",
  bounds: { minX: -760, maxX: 420, minZ: -860, maxZ: 420 },
  cutWalled: { downstream: [true, false] },
  /* Short of the way into the Thames Young Mariners' lake. */
  limit: [
    [-760, -820],
    [420, -820],
  ],
  chartArea: { minX: -760, maxX: 146, minZ: -940, maxZ: 110 },
});

WeirPool.defineReach({
  id: "radnor",
  seed: 1717,
  cutWalled: { upstream: [true, false], downstream: [true, false] },
  limit: [
    [-682, -1492],
    [-615, -1420],
  ],
  /* Well clear of Swan Island's pontoon, between it and the Ham bank. */
  course: [
    [-692, -972],
    [-702, -1004],
    [-722, -1050],
    [-731, -1085],
    [-742, -1130],
    [-751, -1185],
    [-753, -1225],
    [-750, -1262],
    [-737, -1300],
    [-713, -1352],
    [-685, -1404],
    [-652, -1452],
    [-612, -1492],
  ],
  onward: [
    [-560, -1524],
    [-494, -1555],
    [-402, -1597],
    [-310, -1638],
    [-186, -1700],
    [-62, -1758],
    [-14, -1778],
    [26, -1784],
  ],
  /**
   * Draw the boats moored about Swan Island, and the gates that shut Ham Lake off at the inner end of the Thames Young Mariners'
   * entrance, thick enough that a boat's bow stops short of the line between their hinges.
   */
  drawObstacles(sheet) {
    const { context, trace } = sheet;
    WeirPool.radnorMoorings.draw(sheet);
    context.lineWidth = 1.8;
    trace([
      [-589.3, -889.9],
      [-592.8, -882.2],
    ]);
    context.stroke();
  },
});

/** The benches along the riverside in Radnor Gardens, from upstream to downstream, as [x, z] in the map's metres. */
WeirPool.RADNOR_GARDENS_BENCHES = [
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

/**
 * The footbridge to Eel Pie Island: its line from Twickenham to the island in the map's metres, half its width, how high its rails are
 * above the deck, how many straight bays it is built in, and the height of its deck by the share of the way over.
 */
WeirPool.EEL_PIE_BRIDGE = {
  line: [
    [-496.4, -1729.2],
    [-459.3, -1697.7],
  ],
  half: 1.15,
  railHeight: 1.175,
  bays: 24,
  profile: [
    [0, 2.75],
    [0.2, 3.45],
    [0.4, 4.25],
    [0.55, 4.85],
    [0.7, 5.2],
    [0.8, 5.05],
    [0.9, 4.45],
    [1, 3.5],
  ],
  /** Find the height of the deck a share of the way over from Twickenham. */
  deckHeight(share) {
    const { profile } = this;
    const next = Math.max(
      1,
      profile.findIndex(([at]) => at >= share),
    );
    const [[from, low], [to, high]] = [profile[next - 1], profile[next]];
    return low + ((high - low) * (share - from)) / (to - from);
  },
  /** Find the height of the deck as it is built, in straight bays. */
  footingAt(share) {
    const { bays } = this;
    const bay = Math.min(bays - 1, Math.max(0, Math.floor(share * bays)));
    const [low, high] = [bay, bay + 1].map((end) => this.deckHeight(end / bays));
    return low + (high - low) * (share * bays - bay);
  },
};

/**
 * The two piers of the footbridge to Eel Pie Island that stand in the water, each as the ends of a line along the middle of it, across
 * the bridge. How far along the bridge they are is judged from photographs.
 */
WeirPool.EEL_PIE_BRIDGE_PIERS = [
  [
    [-474.4, -1712.2],
    [-476.1, -1710.3],
  ],
  [
    [-463.65, -1703.1],
    [-465.35, -1701.1],
  ],
];

WeirPool.defineReach({
  id: "eel-pie",
  seed: 1924,
  cutWalled: { upstream: [true, false], downstream: [true, false] },
  limit: [
    [30, -1850],
    [30, -1720],
  ],
  /* The main channel, along the Ham side of the island. */
  course: [
    [-560, -1524],
    [-494, -1555],
    [-402, -1597],
    [-310, -1638],
    [-186, -1700],
    [-62, -1758],
    [-14, -1778],
    [26, -1784],
  ],
  onward: [
    [80, -1786],
    [160, -1788],
    [270, -1808],
    [400, -1857],
    [507, -1896],
    [620, -1940],
    [700, -1976],
  ],
  /**
   * Draw the footbridge's piers and Twickenham Yacht Club's pontoon, both thicker than they are so that no part of a hull gets into
   * them, and the boats moored about the island if src/eel-pie-moorings.js is loaded.
   */
  drawObstacles(sheet) {
    const { context, trace } = sheet;
    const yachtClubPontoon = [
      [-163.6, -1859.4],
      [-172.7, -1859.2],
      [-185, -1858.6],
      [-198.1, -1858],
      [-209.1, -1856.9],
      [-216.7, -1855.6],
    ];
    context.lineWidth = 3;
    context.lineCap = "square";
    for (const line of [...WeirPool.EEL_PIE_BRIDGE_PIERS, yachtClubPontoon]) {
      trace(line);
      context.stroke();
    }
    context.lineCap = "butt";
    WeirPool.eelPieMoorings?.draw(sheet);
    WeirPool.eelPieRiversideMoorings?.draw(sheet);
  },
});

/**
 * Where Hammerton's Ferry lies at each side of the river, by the middle of the boat and the way its bow points, in radians from south
 * towards east. It faces upstream at both, alongside the pontoon that OpenStreetMap has the Twickenham landing
 * on, and along the foot of the steps that OpenStreetMap has on the Ham side, at the end of the path from Ham House.
 */
WeirPool.FERRY_LANDINGS = {
  twickenham: { x: 380.8, z: -1879.2, heading: -1.268 },
  ham: { x: 460.63, z: -1828.14, heading: -1.256 },
};

/**
 * The steps that the ferry lies at on the Ham side, in the map's metres: the stretch of the water's edge that the reach's design shapes
 * about them, running downstream; the middle of the flight on that edge; half its width; and how far its foot stands out from the edge.
 */
WeirPool.HAM_FERRY_STEPS = {
  edge: [
    [455.6, -1823.6],
    [466.77, -1827.24],
  ],
  middle: [461.1, -1825.39],
  half: 2.1,
  foot: 1.25,
  /** Describe the ground that the flight covers past the bank's edge, as a line and half its width. */
  describeStop() {
    const { edge, middle, half, foot } = this;
    const [[startX, startZ], [endX, endZ]] = edge;
    const length = Math.hypot(endX - startX, endZ - startZ);
    const [dirX, dirZ] = [(endX - startX) / length, (endZ - startZ) / length];
    const inland = 2;
    const back = (inland - foot) / 2;
    const [x, z] = [middle[0] - dirZ * back, middle[1] + dirX * back];
    return {
      line: [
        [x - dirX * half, z - dirZ * half],
        [x + dirX * half, z + dirZ * half],
      ],
      halfWidth: (inland + foot) / 2,
    };
  },
};

/** Half the length and beam of Hammerton's Ferry in metres, judged from photographs. */
WeirPool.HAMMERTONS_FERRY = { halfLength: 3.8, halfWidth: 1.35 };

/**
 * The quay and slipway by Ham House's car park, in the map's metres: the quay by where it starts and ends, its landward edge and its face;
 * and the slipway's foot upstream of it, by the x where its slope meets the water and the z of its outer edge.
 */
WeirPool.HAM_HOUSE_SLIP = {
  quay: { from: 118.4, to: 132.4, near: -1745.6, far: -1750.1 },
  foot: { x: 111.4, outer: -1748.3 },
};

WeirPool.defineReach({
  id: "ham-house",
  seed: 1610,
  cutWalled: { upstream: [true, false], downstream: [false, false] },
  limit: [
    [670, -2030],
    [670, -1890],
  ],
  /* Down the middle, a little to the Ham side of Hammerton's Ferry's pontoon. */
  course: [
    [80, -1786],
    [160, -1788],
    [270, -1808],
    [400, -1851],
    [507, -1893],
    [620, -1938],
  ],
  /* On past Petersham, and to the Surrey side of Glover's Island. */
  onward: [
    [700, -1972],
    [790, -2020],
    [880, -2075],
    [960, -2110],
    [1030, -2175],
    [1080, -2260],
    [1120, -2345],
    [1147, -2430],
    [1158, -2520],
  ],
  drawObstacles: (sheet) => WeirPool.hamHouseMoorings?.draw(sheet),
  /** Describe the quay by the car park, with the ground behind it and the boards before its faces. */
  listQuays() {
    const { from, to, far } = WeirPool.HAM_HOUSE_SLIP.quay;
    const [bank, boards] = [-1741.5, 0.18];
    return [
      {
        line: [
          [from - boards, (bank + far - boards) / 2],
          [to, (bank + far - boards) / 2],
        ],
        halfWidth: (bank - far + boards) / 2,
      },
    ];
  },
  /** Describe the slipway beside it, as far down as the lifeboat would run aground, and the ferry's steps. */
  listLifeboatStops() {
    const { quay, foot } = WeirPool.HAM_HOUSE_SLIP;
    const [bank, afloat] = [-1741, 1.9];
    return [
      {
        line: [
          [foot.x - afloat, (bank + foot.outer) / 2],
          [quay.from, (bank + foot.outer) / 2],
        ],
        halfWidth: (bank - foot.outer) / 2,
      },
      WeirPool.HAM_FERRY_STEPS.describeStop(),
    ];
  },
});

WeirPool.defineReach({
  id: "petersham",
  seed: 1728,
  cutWalled: { upstream: [false, false], downstream: [false, false] },
  /* Beyond River Lane and Glover's Island, but short of the edge of the mapped reach. */
  limit: [
    [1010, -2290],
    [1160, -2190],
  ],
  /* The navigable Surrey channel, east of Glover's Island. */
  course: [
    [700, -1972],
    [790, -2020],
    [880, -2075],
    [960, -2110],
    [1030, -2175],
    [1080, -2260],
    [1120, -2345],
    [1147, -2430],
    [1158, -2520],
  ],
  onward: [
    [1154, -2590],
    [1130, -2670],
    [1095, -2760],
    [1050, -2840],
    [1000, -2910],
    [945, -2980],
  ],
  drawObstacles: (sheet) => WeirPool.petershamMoorings?.draw(sheet),
});

/**
 * Richmond Bridge, in the map's metres. A position on it is start + along*s + upstream*o, where along runs from the Middlesex
 * end to the Surrey one and upstream is square to it. In metres: the s at each bank of the river; half the width of the deck
 * either side of its middle; the s at which the road ends; the clear spans of the five arches from Middlesex to Surrey; the s at
 * the middle of each of the four piers that stand in the water; half a pier's thickness; and how far either side of the middle
 * of the deck the rounded cutwaters reach.
 */
WeirPool.RICHMOND_BRIDGE = {
  start: [844.2, -2994.6],
  along: [0.7324, -0.6809],
  upstream: [0.6809, 0.7324],
  river: { from: 31.3, to: 122.7 },
  halfWidth: 5.3,
  roadTo: 141,
  spans: [13.7, 15.2, 18.3, 15.2, 13.7],
  piers: [46.95, 65.95, 88.05, 107.05],
  pierHalfThickness: 1.9,
  cutwater: 7.3,
  /** Surrey river arch only. Each section gives [s, upstream offset, deck height]. */
  walkway: {
    halfWidth: 1.18,
    path: [
      [125, -16, 2.72],
      [121.5, -12, 2.72],
      [118.3, -7, 2.05],
      [118.3, 0, 2.05],
      [118.3, 7, 2.05],
      [121.5, 12, 2.72],
      [125, 16, 2.72],
    ],
  },
  /**
   * Find the map position of a point on the bridge.
   * @param {number} s Metres along it from its Middlesex end.
   * @param {number} [o] Metres upstream of its middle, negative downstream.
   * @returns {number[]} The position, as [x, z].
   */
  at(s, o = 0) {
    const { start, along, upstream } = this;
    return [start[0] + along[0] * s + upstream[0] * o, start[1] + along[1] * s + upstream[1] * o];
  },
};

Object.assign(
  WeirPool.RICHMOND_BRIDGE,
  (() => {
    /** How far the pavements stand above the road's profile. */
    const PAVEMENT_RISE = 0.14;
    /** Road height as [s, y] points, which are rounded off into the hump. */
    const ROAD_PROFILE = [
      [-48, 2.7],
      [-10, 5.2],
      [10, 6.5],
      [31, 7.5],
      [45, 8.15],
      [60, 8.7],
      [77, 9],
      [94, 8.7],
      [108, 8.2],
      [123, 7.7],
      [140, 7.2],
      [170, 6.8],
      [202, 6.7],
    ];
    const ROUNDING = 6;
    const roadHeights = new Map();

    /** Straight-line height of the road before it is rounded off. */
    function profileAt(s) {
      const next = ROAD_PROFILE.findIndex(([at]) => at >= s);
      if (next === 0) return ROAD_PROFILE[0][1];
      if (next < 0) return ROAD_PROFILE[ROAD_PROFILE.length - 1][1];
      const [s0, y0] = ROAD_PROFILE[next - 1];
      const [s1, y1] = ROAD_PROFILE[next];
      return WeirPool.util.lerp(y0, y1, (s - s0) / (s1 - s0));
    }

    /**
     * Find the height of the road surface at a point along the bridge, worked out once for each.
     * @param {number} s Metres along it from its Middlesex end.
     * @returns {number} Height in metres.
     */
    function roadAt(s) {
      let height = roadHeights.get(s);
      if (height !== undefined) return height;
      let sum = 0;
      for (let k = -ROUNDING; k <= ROUNDING; k++) sum += profileAt(s + k);
      height = sum / (ROUNDING * 2 + 1);
      roadHeights.set(s, height);
      return height;
    }

    /**
     * Find the height of the pavements at any distance along the bridge, between those worked out for whole metres.
     * @param {number} s Metres along it from its Middlesex end.
     * @returns {number} Height in metres.
     */
    function pavementAt(s) {
      const whole = Math.floor(s);
      return WeirPool.util.lerp(roadAt(whole), roadAt(whole + 1), s - whole) + PAVEMENT_RISE;
    }

    /**
     * Make the transform that moves something built along the bridge's own axes to where the bridge stands.
     * @returns {THREE.Matrix4} A new matrix.
     */
    function placement() {
      const { start, along, upstream } = WeirPool.RICHMOND_BRIDGE;
      return new THREE.Matrix4()
        .makeBasis(
          new THREE.Vector3(along[0], 0, along[1]),
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(upstream[0], 0, upstream[1]),
        )
        .setPosition(start[0], 0, start[1]);
    }

    return { pavementRise: PAVEMENT_RISE, roadAt, pavementAt, placement };
  })(),
);

/**
 * The beer garden of the White Cross at Richmond, on its wall above the river, as tableCompany.placePatrons of src/table-company.js takes:
 * places are metres along the row that the pub is in, from its corner by the bridge, and metres inland.
 */
WeirPool.WHITE_CROSS_GARDEN = {
  corner: [873, -3161.2],
  along: [107, 61],
  height: 1,
  tables: [
    [-97.6, 11.4],
    [-94.4, 11.4],
    [-92, 11.4],
    [-96, 14.6],
    [-92.6, 14.6],
  ],
  seatAt: 0.7,
  seats: [
    { table: 0, u: -97.9, side: -1 },
    { table: 0, u: -97.3, side: 1 },
    { table: 1, u: -94.4, side: 1 },
    { table: 2, u: -92.3, side: 1 },
    { table: 2, u: -91.7, side: -1 },
    { table: 3, u: -96.3, side: 1 },
    { table: 3, u: -95.7, side: -1 },
    { table: 4, u: -92.6, side: 1 },
  ],
};

/**
 * The cafe on the quay just upstream of Richmond Bridge: the line along its front, its long tables as [metres along that, metres back
 * from it], which of them are shaded, and who sits where: at which table, how far along the front, and on its near side (-1) or its far
 * one (1). Seats are seatAt metres from the middle of the table, and mugs mugAt.
 */
WeirPool.RICHMOND_BRIDGE_CAFE = {
  line: [WeirPool.RICHMOND_BRIDGE.at(122, 9), WeirPool.RICHMOND_BRIDGE.at(122, 24)],
  tables: [
    [1.8, 8.2],
    [5, 9],
    [8.5, 8],
    [12, 9],
    [10.3, 2],
    [13.5, 2.4],
  ],
  shaded: [1, 3],
  seatAt: 0.75,
  mugAt: 0.24,
  seats: [
    { table: 0, u: 2.2, side: -1 },
    { table: 0, u: 1.4, side: 1 },
    { table: 1, u: 4.54, side: -1 },
    { table: 1, u: 5.46, side: 1 },
    { table: 2, u: 8.9, side: -1 },
    { table: 2, u: 8.1, side: 1 },
    { table: 3, u: 11.54, side: -1 },
    { table: 3, u: 12.46, side: 1 },
    { table: 4, u: 10.7, side: -1 },
    { table: 5, u: 13.04, side: -1 },
    { table: 5, u: 13.96, side: 1 },
  ],
};

WeirPool.defineReach({
  id: "richmond",
  seed: 1777,
  cutWalled: { upstream: [false, false], downstream: [false, true] },
  /* About 25 m upstream of Richmond Bridge. */
  limit: [
    [875.9, -2989.9],
    [960.1, -3068.2],
  ],
  /* Down the middle, to the head of the bridge's centre arch. */
  course: [
    [1154, -2590],
    [1130, -2670],
    [1095, -2760],
    [1050, -2840],
    [1004, -2918],
    [966, -2971],
    [934.6, -3010.6],
  ],
  /* Square through the centre arch, and on down the river behind the bridge. */
  onward: [
    [917.6, -3028.9],
    [900.6, -3047.2],
    [880.2, -3069.2],
    [858, -3090],
    [830, -3106],
  ],
  /* The bridge's centre arch. */
  narrows: [WeirPool.RICHMOND_BRIDGE.at(77)],
  /* The two lines of the Peggy Jean's pontoon below the bridge, which src/peggy-jean.js draws and puts in the way itself. */
  isPierLeftOut: ([[x, z]]) => x > 880 && x < 905 && z < -3090,
  /** Draw the bridge's piers, thicker than they are so that no part of a hull gets into them, and the boats moored about them. */
  drawObstacles(sheet) {
    const { context, trace } = sheet;
    const bridge = WeirPool.RICHMOND_BRIDGE;
    const fattening = 0.6;
    const reachOut = bridge.cutwater + fattening;
    context.lineWidth = 2 * (bridge.pierHalfThickness + fattening);
    for (const s of bridge.piers) {
      trace([bridge.at(s, -reachOut), bridge.at(s, reachOut)]);
      context.stroke();
    }
    const { path, halfWidth } = bridge.walkway;
    const edge = (offset) => path.map(([s, o]) => bridge.at(s + offset, o));
    context.fillStyle = "#000";
    trace([...edge(-halfWidth), ...edge(halfWidth).reverse()]);
    context.fill();
    WeirPool.richmondMoorings?.draw(sheet);
  },
});

WeirPool.defineReach({
  id: "richmond-riverside",
  seed: 1812,
  cutWalled: { upstream: [false, true], downstream: [false, false] },
  seamCoverLines: [
    {
      points: [
        [922, -3092],
        [886, -3131],
        [840, -3180],
        [806, -3199],
        [792, -3204],
        [733, -3241],
        [658, -3278],
      ],
      color: "#b8ae9a",
      width: 17,
      ends: "butt",
    },
  ],
  /* The lifeboat may approach the footbridge but stays upstream of its piers. */
  limit: [-70, 70].map((s) => WeirPool.richmondCrossings.lock.point(s, 10)),
  /* Pick up the previous reach's run through the arch, then keep to the town side of the islands. */
  course: [
    ...(WeirPool.reaches.find("richmond")?.onward.slice(0, -1) ?? []),
    [830, -3121],
    [797, -3151],
    [751, -3185],
    [700, -3215],
    [650, -3244],
    [610, -3271],
    [566, -3297],
    [525, -3311],
    [487, -3319],
    [453, -3338],
    [399, -3382],
    [340, -3429],
    [270, -3509],
    [197, -3582],
    [120, -3659],
    [40, -3753],
  ],
  onward: [
    [0, -3810],
    [-33, -3880],
    [-51, -3960],
  ],
  narrows: WeirPool.richmondCrossings.all.map(({ centre }) => centre),
  drawObstacles(sheet) {
    WeirPool.riversideMoorings.draw(sheet);
    WeirPool.richmondCrossings.draw(sheet);
    WeirPool.peggyJean.draw(sheet);
    WeirPool.richmondBackChannel?.draw(sheet);
  },
});
