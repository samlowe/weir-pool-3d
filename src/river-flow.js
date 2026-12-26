/*
 * The river's flow over the weir and down the tidal river: how fast the water runs at each place for a flow in cumecs
 * (cubic metres a second).
 *
 * The pattern is worked out once, reach by reach, by src/reach-flow.js. It runs fast in deep midstream and in narrows and
 * slowly by the banks, and goes round pontoons and moored boats, leaving slack water behind them. Only its speed then
 * changes with the flow. The weir's reach is worked out at once, and the rest when they are asked for, as few visitors need them all at first.
 */
WeirPool.riverFlow = (() => {
  const { world, util, tiles } = WeirPool;
  const { clamp, closestOnPolyline } = util;

  /**
   * Flows in cumecs. The most is a little over the 507 of February 2014, the highest daily peak from 1990 to 2026 at the
   * Environment Agency's Kingston gauge, just upstream. The usual one is that of a dry spell. Above the strong one, rowers and trippers stay ashore.
   */
  const FLOW = { most: 600, usual: 5, strong: 100 };
  /** The flow that the pattern's speeds are worked out for. */
  const PATTERN_FLOW = 100;
  /** How the river deepens as it rises, which takes up part of a greater flow: the share it adds at a flow, and the curve of it. */
  const RISE = { share: 0.5, at: 300, curve: 0.7 };
  const OBSTACLE_MARGIN = 0.2;
  /** Metres from the weir between which its water joins the river, just clear of the weir's own bank in the clearance field. */
  const INFLOW = { from: 3, to: 6 };
  /** How far the weir's water stays too rough for slack water to form behind anything, in metres. */
  const ROUGH_WATER = 22;
  /** Share of the weir's surface jets that carries a hull along. */
  const JET_SHARE = 0.25;
  /**
   * How accurately to solve the flow through the reaches past the weir's. They have dead ends, where any error would show as a
   * current in water that should lie still.
   */
  const LOWER_ACCURACY = 1e-4;
  /** How the weir's white water grows with the flow: 1 at the usual flow. */
  const VIGOUR = { least: 0.6, curve: 0.3 };
  /** Wave height multiplier added for each m/s of current. */
  const CHOP_PER_SPEED = 0.5;

  /** Every position, for the reach that also answers for the river past its end. */
  const EVERYWHERE = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };

  const weirBox = tiles.grow(tiles.around(world.weir), INFLOW.to);

  /** Find how much of the flow over the weir joins the river at a position: that at its foot, by how hard it discharges there. */
  function weirInflowAt(x, z) {
    const { minX, maxX, minZ, maxZ } = weirBox;
    if (x < minX || x > maxX || z < minZ || z > maxZ) return 0;
    const { distance, along } = closestOnPolyline(x, z, world.weir);
    return distance < INFLOW.from || distance > INFLOW.to ? 0 : world.weirStrength(along);
  }

  /** Tell whether a position is clear of the moorings of the boat test reach, which are too fine to be in the clearance field. */
  const isClear = (x, z) => world.testReachRoom(x, z).distance > OBSTACLE_MARGIN;

  /** Describe the flow through the weir's reach, which leaves over the downstream edge of the map. */
  const describeWeirReach = (raster) => ({
    raster,
    area: { columns: raster.columns, rows: raster.rows, minX: raster.minX, minZ: raster.minZ },
    isClear,
    inflowAt: weirInflowAt,
    flow: PATTERN_FLOW,
    outlet: { side: "north" },
    isTurbulent: (x, z) => closestOnPolyline(x, z, world.weir).distance < ROUGH_WATER,
  });

  /**
   * Describe the flow through a reach further down.
   * @param {object} raster As measured by src/clearance-field.js.
   * @param {object} reach The reach, from WeirPool.reaches.
   * @param {Map<number, number>} arriving What leaves the reach above, by the x or z of each metre of the cut between them.
   */
  function describeLowerReach(raster, { bounds, map }, arriving) {
    const cutOf = (direction) => {
      const { side, points } = map.cuts.find((cut) => cut.direction === direction);
      const along = points.map((point) => point[side === "north" || side === "south" ? 0 : 1]);
      return { side, from: Math.min(...along), to: Math.max(...along) };
    };
    const inlet = cutOf("upstream");
    const isAcross = inlet.side === "north" || inlet.side === "south";
    const edge = { north: bounds.minZ, south: bounds.maxZ, west: bounds.minX, east: bounds.maxX };
    return {
      raster,
      area: {
        columns: bounds.maxX - bounds.minX + 2,
        rows: bounds.maxZ - bounds.minZ + 2,
        minX: bounds.minX - 1,
        minZ: bounds.minZ - 1,
      },
      isClear: () => true,
      inflowAt(x, z) {
        const [along, over] = isAcross ? [x, z] : [z, x];
        return Math.abs(over - edge[inlet.side]) < 1 ? (arriving.get(along) ?? 0) : 0;
      },
      flow: PATTERN_FLOW,
      inlet,
      outlet: cutOf("downstream"),
      accuracy: LOWER_ACCURACY,
      isSplit: true,
    };
  }

  /** List the tiles of a grid of velocities that have any current in them or in their borders. */
  function tilesWithCurrent({ values, columns, rows, minX, minZ }) {
    const whole = { minX, maxX: minX + columns, minZ, maxZ: minZ + rows };
    return tiles.covering(whole).filter((tile) => {
      const ground = tiles.boundsOf(tile);
      const [west, east] = [ground.minX - minX - 1, ground.maxX - minX + 1].map((column) =>
        clamp(column, 0, columns),
      );
      const [north, south] = [ground.minZ - minZ - 1, ground.maxZ - minZ + 1].map((row) =>
        clamp(row, 0, rows),
      );
      for (let row = north; row < south; row++)
        for (let i = (row * columns + west) * 2; i < (row * columns + east) * 2; i++)
          if (values[i]) return true;
      return false;
    });
  }

  /** The velocities in m/s at the flow they are worked out for, with x and z for each cell. Reaches not worked out yet have none. */
  const pattern = WeirPool.createTiledField(2);
  /** Their average where the last reach ends, for the river beyond, or none until that reach is worked out. */
  const outflow = { x: 0, z: 0 };
  /** The ids of the reaches worked out so far. */
  const solved = new Set();

  /**
   * Work out the pattern of the current, reach by reach downstream. What was measured of each reach is let go once it has been used.
   * @yields {undefined} Wherever the work may be broken off, which includes the end of each reach.
   */
  function* solveReaches() {
    const reaches = WeirPool.reaches.all();
    const last = reaches[reaches.length - 1];
    let above = null;
    for (const reach of reaches) {
      const raster = world.takeRaster(reach.id);
      yield;
      above = yield* WeirPool.solveReachFlow(
        above ? describeLowerReach(raster, reach, above.leaving) : describeWeirReach(raster),
      );
      const { velocities } = above;
      pattern.add(
        velocities,
        reach === last ? EVERYWHERE : reach.bounds,
        tilesWithCurrent(velocities),
      );
      if (reach === last) Object.assign(outflow, above.outflow);
      solved.add(reach.id);
      yield;
    }
  }

  const solving = solveReaches();

  /**
   * Work out the pattern a step at a time as far down as a reach. Several callers may take turns, as they share the work.
   * @param {string} id The reach's id.
   * @yields {undefined} Wherever the work may be broken off.
   */
  function* solveDownTo(id) {
    while (!solved.has(id)) {
      solving.next();
      yield;
    }
  }

  util.finishSteps(solveDownTo("weir"));
  let cumecs = FLOW.usual;

  /** Find how fast the river runs now, as a multiple of the pattern's speeds. */
  function scale() {
    const deepening = 1 + RISE.share * (cumecs / RISE.at) ** RISE.curve;
    const patternDeepening = 1 + RISE.share * (PATTERN_FLOW / RISE.at) ** RISE.curve;
    return ((cumecs / PATTERN_FLOW) * patternDeepening) / deepening;
  }

  /** Find how vigorous the weir is now, as a multiple of its usual white water. */
  const weirVigour = () =>
    VIGOUR.least + (1 - VIGOUR.least) * (cumecs / FLOW.usual) ** VIGOUR.curve;

  /**
   * Find the river's current at a point, leaving out the weir's surface jets.
   * @returns {{x: number, z: number}} Metres per second; none on land or in the locks.
   */
  function streamAt(x, z) {
    const speed = scale();
    return { x: speed * (pattern.read(x, z, 0) ?? 0), z: speed * (pattern.read(x, z, 1) ?? 0) };
  }

  /**
   * Find the current that carries a floating hull along at a point: the river's, and the weir's jets near its foot.
   * @returns {{x: number, z: number}} Metres per second.
   */
  function currentAt(x, z) {
    const stream = streamAt(x, z);
    const { flowX, flowZ } = world.turbulence(x, z);
    const jet = JET_SHARE * weirVigour();
    return { x: stream.x + flowX * jet, z: stream.z + flowZ * jet };
  }

  /**
   * Find the wave height multiplier at a point, matching the vertex shader in water.js.
   * @param {number} x Map position.
   * @param {number} z Map position.
   * @param {number} [weirChop] The multiplier that the weir causes there at its usual flow, if already known.
   */
  function chopAt(x, z, weirChop = world.turbulence(x, z).chop) {
    const stream = streamAt(x, z);
    return 1 + (weirChop - 1) * weirVigour() + Math.hypot(stream.x, stream.z) * CHOP_PER_SPEED;
  }

  /** Set the flow in cumecs, kept within what the river can carry. */
  function setCumecs(wanted) {
    cumecs = clamp(wanted, 0, FLOW.most);
  }

  return {
    FLOW,
    CHOP_PER_SPEED,
    pattern,
    outflow,
    solveDownTo,
    cumecs: () => cumecs,
    setCumecs,
    scale,
    weirVigour,
    currentAt,
    chopAt,
    isStrong: () => cumecs > FLOW.strong,
  };
})();
