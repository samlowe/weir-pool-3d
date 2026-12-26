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
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [reach.chartArea] What the minimap may show of the reach and
   *   around it, if not a wide margin on every side.
   * @param {(sheet: object) => void} [reach.drawObstacles] Draws in black whatever stands in its water besides mapped piers, on
   *   a sheet from src/clearance-field.js.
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
    listed.push({ bounds: data.bounds, map, course: map.centreLine, ...reach });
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
  /* Short of the way into the Thames Young Mariners' lake. */
  limit: [
    [-760, -820],
    [420, -820],
  ],
  chartArea: { minX: -760, maxX: 146, minZ: -940, maxZ: 110 },
});

WeirPool.defineReach({
  id: "radnor",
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
 * towards east. It faces upstream at both, with its bow at the landing: alongside the pontoon that OpenStreetMap has the Twickenham landing
 * on, and slanting in to the bank at the end of the Ham one's jetty. The Ham landing is where OpenStreetMap has steps, at the end of the
 * path from Ham House.
 */
WeirPool.FERRY_LANDINGS = {
  twickenham: { x: 380.8, z: -1879.2, heading: -1.268 },
  ham: { x: 462.6, z: -1828.6, heading: -0.927 },
};

/** Half the length and beam of Hammerton's Ferry in metres, judged from photographs. */
WeirPool.HAMMERTONS_FERRY = { halfLength: 3.8, halfWidth: 1.35 };

WeirPool.defineReach({
  id: "ham-house",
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
});
