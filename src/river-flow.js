/*
 * The river's flow over the weir and down the tidal river: how fast the water runs at each place for a flow in cumecs
 * (cubic metres a second).
 *
 * Uses per-reach pre-baked current fields when valid against BAKED_MANIFEST, falling back to runtime PDE solving
 * (src/reach-flow.js) from the nearest valid upstream predecessor whenever any reach is missing or stale.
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

  const weirBox = tiles.grow(tiles.around(world.weir), INFLOW.to);
  const allReaches = WeirPool.reaches.all();
  const lastReach = allReaches[allReaches.length - 1];
  const weirBounds = allReaches[0].bounds;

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

  /** Describe deterministic flow-solver inputs for a reach for manifest fingerprinting. */
  function flowInputsFor(id) {
    const reach = WeirPool.reaches.find(id);
    if (id === "weir") {
      const weirSamples = [];
      for (let along = 0; along <= world.weirLength; along += 1)
        weirSamples.push(Math.round(world.weirStrength(along) * 1e4));
      return {
        weir: world.weir,
        weirSamples,
        obstacles: world.bakingInfo.testReachObstacles,
        PATTERN_FLOW,
        OBSTACLE_MARGIN,
        INFLOW,
        ROUGH_WATER,
      };
    }
    return {
      bounds: reach.bounds,
      cuts: reach.map.cuts,
      PATTERN_FLOW,
      LOWER_ACCURACY,
    };
  }

  /** Run the full all-reach boot manifest scan (~6 ms total, zero rasterisation). */
  if (WeirPool.bakedFields) {
    WeirPool.bakedFields.scanManifest(world.bakingInfo.measuredReaches, flowInputsFor);
  }

  /** The velocities in m/s at the flow they are worked out for, with x and z for each cell. Reaches not loaded have none. */
  const pattern = WeirPool.createTiledField(2);
  /** Their average where the last reach ends, for the river beyond. */
  const outflow = { x: 0, z: 0 };
  /** Outflow profiles leaving each reach, kept for single-reach runtime fallback and baking. */
  const leavingProfiles = new Map();

  /** Solve a single reach's flow at runtime given its upstream leaving Map, storing its leaving profile and optionally its tiles. */
  function* solveSingleReach(reach, arriving, { storeTiles = true } = {}) {
    const raster = world.takeRaster(reach.id);
    yield;
    const solved = yield* WeirPool.solveReachFlow(
      arriving ? describeLowerReach(raster, reach, arriving) : describeWeirReach(raster),
    );
    const { velocities } = solved;
    if (storeTiles) {
      pattern.add(velocities, reach.bounds, tilesWithCurrent(velocities), reach.id);
      if (reach === lastReach) Object.assign(outflow, solved.outflow);
      WeirPool.bakedFields?.recordSource(
        reach.id,
        "current",
        WeirPool.BAKED_FIELDS?.[reach.id] ? "worked out (stale)" : "worked out",
      );
    }
    leavingProfiles.set(reach.id, solved.leaving);
    yield;
  }

  /** Try loading a reach's current tiles and leaving profile from its pre-baked payload. */
  function tryLoadBaked(reach, reachIndex, { storeTiles = true } = {}) {
    const bakedFields = WeirPool.bakedFields;
    const prevId = reachIndex > 0 ? allReaches[reachIndex - 1].id : null;
    const baked = WeirPool.BAKED_FIELDS?.[reach.id];
    if (!bakedFields?.isCurrentValid(reach.id, reachIndex, prevId, baked)) return false;
    const expectedLeavingHash = WeirPool.BAKED_MANIFEST?.reaches?.[reach.id]?.leavingHash;
    if (!bakedFields.isValidLeaving(baked.leaving, expectedLeavingHash)) {
      console.warn(`Malformed baked leaving profile for ${reach.id}, recomputing.`);
      return false;
    }
    if (storeTiles) {
      try {
        const span = tiles.SIZE + 2;
        const { columns, rows, minX, minZ, tiles: encoded } = baked.current;
        const decoded = encoded.map(([col, row, text]) => [
          col,
          row,
          bakedFields.decodeCurrent(text, span, span),
        ]);
        pattern.addTiles(reach.id, { area: reach.bounds, columns, rows, minX, minZ }, decoded);
        if (reach === lastReach && baked.outflow) Object.assign(outflow, baked.outflow);
        bakedFields.recordSource(reach.id, "current", "baked");
      } catch (error) {
        console.warn(`Malformed baked current for ${reach.id}, recomputing:`, error.message);
        return false;
      }
    }
    leavingProfiles.set(reach.id, new Map(baked.leaving));
    return true;
  }

  /** Find a validated leaving profile for an upstream reach from memory or its loaded bake payload. */
  function validLeavingFor(reachIndex) {
    const reach = allReaches[reachIndex];
    if (leavingProfiles.has(reach.id)) return leavingProfiles.get(reach.id);
    const bakedFields = WeirPool.bakedFields;
    const prevId = reachIndex > 0 ? allReaches[reachIndex - 1].id : null;
    const baked = WeirPool.BAKED_FIELDS?.[reach.id];
    const expectedHash = WeirPool.BAKED_MANIFEST?.reaches?.[reach.id]?.leavingHash;
    if (
      bakedFields?.isCurrentValid(reach.id, reachIndex, prevId, baked) &&
      bakedFields.isValidLeaving(baked.leaving, expectedHash)
    ) {
      const map = new Map(baked.leaving);
      leavingProfiles.set(reach.id, map);
      return map;
    }
    return null;
  }

  /**
   * Ensure a reach's current tiles are loaded, decoding from baked data when valid or solving from the nearest
   * valid upstream predecessor otherwise.
   * @param {string} id The reach's id.
   * @yields {undefined} Between runtime solve steps if fallback is required.
   */
  function* ensureReach(id) {
    if (pattern.has(id)) return;
    const targetIndex = allReaches.findIndex((reach) => reach.id === id);
    if (targetIndex < 0) return;
    const target = allReaches[targetIndex];
    if (tryLoadBaked(target, targetIndex)) return;
    let startIndex = targetIndex;
    let arriving = null;
    while (startIndex > 0) {
      arriving = validLeavingFor(startIndex - 1);
      if (arriving) break;
      startIndex--;
    }
    for (let i = startIndex; i <= targetIndex; i++) {
      const reach = allReaches[i];
      if (i < targetIndex && leavingProfiles.has(reach.id)) {
        arriving = leavingProfiles.get(reach.id);
        continue;
      }
      if (i < targetIndex && tryLoadBaked(reach, i, { storeTiles: false })) {
        arriving = leavingProfiles.get(reach.id);
        continue;
      }
      yield* solveSingleReach(reach, arriving, { storeTiles: i === targetIndex });
      arriving = leavingProfiles.get(reach.id);
    }
  }

  /** Release a lower reach's current tiles from RAM on eviction. */
  function releaseReach(id) {
    if (id === "weir") return;
    pattern.remove(id);
  }

  util.finishSteps(ensureReach("weir"));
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
    const vx = pattern.read(x, z, 0);
    if (vx !== undefined) return { x: speed * vx, z: speed * (pattern.read(x, z, 1) ?? 0) };
    if (z < weirBounds.minZ && !WeirPool.reaches.at(x, z))
      return { x: speed * outflow.x, z: speed * outflow.z };
    return { x: 0, z: 0 };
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
    ensureReach,
    releaseReach,
    solveDownTo: ensureReach,
    bakingInfo: {
      flowInputsFor,
      leavingProfiles,
      exportCurrent: pattern.exportPart,
    },
    cumecs: () => cumecs,
    setCumecs,
    scale,
    weirVigour,
    currentAt,
    chopAt,
    isStrong: () => cumecs > FLOW.strong,
  };
})();
